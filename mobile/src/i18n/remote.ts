import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_URL } from '@/services/api';
import { languageInfo } from './languages';
import { placeholders, sourceEntries, sourceVersion, unflatten } from './source';

/**
 * Languages that are not bundled in the app are downloaded the first time someone picks them. Our server
 * translates the app's own text (never anything the user typed) and the phone keeps the result, so the
 * second time, and offline, it is instant.
 */

const KEY = (code: string) => `tr:${code}`;
const CONCURRENCY = 3;
const REQUEST_TIMEOUT_MS = 120_000;

export type DownloadResult = { ok: true } | { ok: false; error: 'offline' | 'unavailable' | 'incomplete' };

/** Translations saved on this phone for `code`, if they match the current English text. */
export async function loadCached(code: string): Promise<Record<string, unknown> | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY(code));
    if (!raw) return null;
    const saved = JSON.parse(raw) as { v: string; tree: Record<string, unknown> };
    return saved.v === sourceVersion() ? saved.tree : null;
  } catch {
    return null;
  }
}

/** Codes of languages already saved on this phone. */
export async function cachedCodes(): Promise<string[]> {
  try {
    return (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith('tr:')).map((k) => k.slice(3));
  } catch {
    return [];
  }
}

interface PartResponse {
  version: string;
  parts: number;
  entries: Record<string, string>;
  missing: number;
}

async function getPart(code: string, name: string, part: number): Promise<PartResponse | 'unavailable' | 'offline'> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(`${API_URL}/api/translate/${encodeURIComponent(code)}?name=${encodeURIComponent(name)}&part=${part}`, { signal: ctrl.signal });
    if (res.status === 503 || res.status === 400 || res.status === 404) return 'unavailable';
    if (!res.ok) return 'offline';
    return (await res.json()) as PartResponse;
  } catch {
    return 'offline';
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Fetch every part from the server, check each string (same {{placeholders}} as the English), and save the
 * language on the phone. Any string that fails the check is dropped, so the app shows English for it instead
 * of something broken.
 */
export async function downloadLanguage(code: string, onProgress?: (done: number, total: number) => void): Promise<DownloadResult> {
  const name = languageInfo(code).english;
  const local = new Map(sourceEntries());
  const first = await getPart(code, name, 0);
  if (first === 'offline' || first === 'unavailable') return { ok: false, error: first };
  if (first.version !== sourceVersion()) return { ok: false, error: 'unavailable' }; // server has different English: do not mix
  const total = first.parts;
  const results: PartResponse[] = [first];
  onProgress?.(1, total);

  let next = 1;
  let failed: 'offline' | 'unavailable' | null = null;
  const worker = async () => {
    while (failed === null) {
      const p = next++;
      if (p >= total) return;
      const r = await getPart(code, name, p);
      if (r === 'offline' || r === 'unavailable') {
        failed = r;
        return;
      }
      results.push(r);
      onProgress?.(results.length, total);
    }
  };
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, Math.max(1, total - 1)) }, worker));
  if (failed) return { ok: false, error: failed };

  const good: [string, string][] = [];
  let missing = 0;
  for (const r of results) {
    missing += r.missing;
    for (const [k, v] of Object.entries(r.entries)) {
      const en = local.get(k);
      if (en !== undefined && typeof v === 'string' && v.trim() !== '' && placeholders(v) === placeholders(en)) good.push([k, v]);
    }
  }
  // Be strict: a half-translated app is confusing. The server keeps what it finished, so a retry is quick.
  if (missing > 0 || good.length < local.size) return { ok: false, error: 'incomplete' };

  await AsyncStorage.setItem(KEY(code), JSON.stringify({ v: sourceVersion(), tree: unflatten(good) }));
  return { ok: true };
}
