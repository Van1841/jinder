import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { Provider } from './providers.js';
import { CATEGORY_IDS, type ExternalJob } from './model.js';

/**
 * Keeps a local copy of real job postings and refreshes it on a timer, so phones read OUR copy and the
 * job sources are asked only a few times a day no matter how many people use the app.
 */

const MAX_AGE_MS = 45 * 24 * 3_600_000;
const MAX_PER_PROVIDER = 1500;
/** One response never carries more than this, so nobody can pull the whole list in one request. */
const MAX_LIMIT = 500;
const RETRY_AFTER_FAILURE_MS = 15 * 60_000;

interface ProviderState {
  fetchedAt: number;
  lastAttempt: number;
  error?: string;
  jobs: ExternalJob[];
}

export interface JobQuery {
  /** ISO country. Returns that country's jobs plus remote jobs open to anyone. Omit for everywhere. */
  country?: string;
  categories?: string[];
  q?: string;
  limit?: number;
  /** Skip this many (after filtering), to read the list in pages of up to 500. */
  offset?: number;
}

export interface SourceInfo {
  id: string;
  name: string;
  homepage: string;
  count: number;
  fetchedAt: number | null;
  error?: string;
}

export interface JobSync {
  /** Refresh every source whose time has come. Safe to call often. Resolves when finished. */
  refreshDue: () => Promise<void>;
  /** Refresh every source right now, whether or not its time has come (the admin's button). */
  refreshAll: () => Promise<void>;
  start: () => void;
  stop: () => void;
  /** One job from our own copy by id, or undefined. Used to trust OUR data rather than what a phone says about a job. */
  find: (id: string) => ExternalJob | undefined;
  list: (q: JobQuery) => { updatedAt: number | null; sources: SourceInfo[]; jobs: ExternalJob[]; /** How many matched before paging. */ total: number };
}

export interface SyncOptions {
  providers: Provider[];
  cacheFile?: string | null;
  fetchFn?: typeof fetch;
  now?: () => number;
  log?: (msg: string) => void;
}

const dedupeKey = (j: ExternalJob) => `${j.title}|${j.company}|${j.city}`.toLowerCase().replace(/\s+/g, ' ');

export function createJobSync(opts: SyncOptions): JobSync {
  const now = opts.now ?? Date.now;
  const log = opts.log ?? ((m: string) => console.log(`[jobs] ${m}`));
  const fetchFn = opts.fetchFn ?? fetch;
  const state = new Map<string, ProviderState>();
  const running = new Set<string>();
  let timer: ReturnType<typeof setInterval> | null = null;

  if (opts.cacheFile) {
    try {
      const saved = JSON.parse(readFileSync(opts.cacheFile, 'utf8')) as Record<string, ProviderState>;
      for (const p of opts.providers) if (saved[p.id] && Array.isArray(saved[p.id].jobs)) state.set(p.id, saved[p.id]);
    } catch {
      /* no cache yet */
    }
  }

  const save = () => {
    if (!opts.cacheFile) return;
    try {
      mkdirSync(path.dirname(opts.cacheFile), { recursive: true });
      const tmp = `${opts.cacheFile}.tmp`;
      writeFileSync(tmp, JSON.stringify(Object.fromEntries(state)));
      renameSync(tmp, opts.cacheFile);
    } catch {
      log('could not save the job cache (continuing in memory)');
    }
  };

  const due = (p: Provider) => {
    const s = state.get(p.id);
    if (!s) return true;
    const wait = s.error && s.lastAttempt > s.fetchedAt ? Math.min(RETRY_AFTER_FAILURE_MS, p.intervalMs) : p.intervalMs;
    return now() - s.lastAttempt >= wait;
  };

  async function refreshOne(p: Provider) {
    if (running.has(p.id)) return;
    running.add(p.id);
    const prev = state.get(p.id);
    const attempt = now();
    try {
      const jobs = await p.load(fetchFn, attempt);
      // An empty answer from a source that normally has jobs means something is wrong: keep what we have.
      if (!jobs.length) throw new Error('no jobs returned');
      state.set(p.id, { fetchedAt: attempt, lastAttempt: attempt, jobs: jobs.slice(0, MAX_PER_PROVIDER) });
      log(`${p.name}: ${Math.min(jobs.length, MAX_PER_PROVIDER)} jobs`);
      save();
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'failed';
      state.set(p.id, { fetchedAt: prev?.fetchedAt ?? 0, lastAttempt: attempt, error: msg, jobs: prev?.jobs ?? [] });
      log(`${p.name}: failed (${msg}); ${prev?.jobs.length ? 'serving the previous copy' : 'nothing cached yet'}`);
    } finally {
      running.delete(p.id);
    }
  }

  const refreshDue = async () => {
    await Promise.all(opts.providers.filter(due).map(refreshOne));
  };

  const refreshAll = async () => {
    await Promise.all(opts.providers.map(refreshOne));
  };

  return {
    refreshDue,
    refreshAll,
    start: () => {
      if (timer) return;
      void refreshDue();
      timer = setInterval(() => void refreshDue(), 60_000);
      timer.unref();
    },
    stop: () => {
      if (timer) clearInterval(timer);
      timer = null;
    },
    find: (id) => {
      for (const p of opts.providers) {
        const hit = state.get(p.id)?.jobs.find((j) => j.id === id);
        if (hit) return hit;
      }
      return undefined;
    },
    list: (q) => {
      const t = now();
      const cats = new Set((q.categories ?? []).filter((c) => (CATEGORY_IDS as readonly string[]).includes(c)));
      const country = q.country?.toUpperCase();
      const needle = q.q?.trim().toLowerCase();
      const seen = new Set<string>();
      const jobs: ExternalJob[] = [];
      const all = opts.providers.flatMap((p) => state.get(p.id)?.jobs ?? []).sort((a, b) => b.postedAt - a.postedAt);
      for (const j of all) {
        if (t - j.postedAt > MAX_AGE_MS) continue;
        if (country && j.country !== country && j.country !== '') continue;
        if (cats.size && !cats.has(j.category)) continue;
        if (needle && !`${j.title} ${j.company}`.toLowerCase().includes(needle)) continue;
        const k = dedupeKey(j);
        if (seen.has(k)) continue;
        seen.add(k);
        jobs.push(j);
      }
      const sources: SourceInfo[] = opts.providers.map((p) => {
        const s = state.get(p.id);
        return { id: p.id, name: p.name, homepage: p.homepage, count: s?.jobs.length ?? 0, fetchedAt: s?.fetchedAt || null, ...(s?.error ? { error: s.error } : {}) };
      });
      const times = sources.map((s) => s.fetchedAt).filter((x): x is number => !!x);
      return { updatedAt: times.length ? Math.max(...times) : null, sources, jobs: jobs.slice(Math.max(0, q.offset ?? 0), Math.max(0, q.offset ?? 0) + Math.min(MAX_LIMIT, Math.max(1, q.limit ?? 200))), total: jobs.length };
    },
  };
}
