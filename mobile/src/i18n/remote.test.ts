import { readFileSync } from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LANGUAGES, isRtl } from './languages';
import { cachedCodes, downloadLanguage, loadCached } from './remote';
import { placeholders, sourceEntries, sourceVersion } from './source';

const store = new Map<string, string>();
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (k: string) => store.get(k) ?? null,
    setItem: async (k: string, v: string) => void store.set(k, v),
    getAllKeys: async () => [...store.keys()],
  },
}));
vi.mock('@/services/api', () => ({ API_URL: 'http://test' }));

const SRC = sourceEntries();
const PART = 100;
const PARTS = Math.ceil(SRC.length / PART);

/** A pretend server that translates by tagging, with switches for the failure cases. */
function serve(opts: { version?: string; breakPlaceholders?: boolean; missingPart?: number; status?: number; reject?: boolean } = {}) {
  const fetchMock = vi.fn(async (url: string) => {
    if (opts.reject) throw new Error('network down');
    if (opts.status) return { ok: false, status: opts.status, json: async () => ({}) };
    const part = Number(new URL(url).searchParams.get('part'));
    const slice = SRC.slice(part * PART, (part + 1) * PART);
    const entries: Record<string, string> = {};
    let missing = 0;
    for (const [k, v] of slice) {
      if (opts.missingPart === part) {
        missing++;
        continue;
      }
      entries[k] = opts.breakPlaceholders ? v.replace(/\{\{\w+\}\}/g, 'X') : `«${v}»`;
    }
    return { ok: true, status: 200, json: async () => ({ version: opts.version ?? sourceVersion(), parts: PARTS, part, entries, missing }) };
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

beforeEach(() => {
  store.clear();
  vi.unstubAllGlobals();
});

describe('downloadLanguage', () => {
  it('fetches every part, saves the language, and it can be loaded back', async () => {
    const f = serve();
    const progress: number[] = [];
    const r = await downloadLanguage('sw', (d) => progress.push(d));
    expect(r).toEqual({ ok: true });
    expect(f).toHaveBeenCalledTimes(PARTS);
    expect(Math.max(...progress)).toBe(PARTS);
    const tree = (await loadCached('sw')) as { welcome: { title: string } };
    expect(tree.welcome.title).toBe('«Real jobs.\nReal people.»');
    expect(await cachedCodes()).toEqual(['sw']);
  });

  it('asks for the English name of the language, never anything the user typed', async () => {
    const f = serve();
    await downloadLanguage('sw');
    const url = new URL(f.mock.calls[0][0] as string);
    expect(url.pathname).toBe('/api/translate/sw');
    expect(url.searchParams.get('name')).toBe('Swahili');
  });

  it('reports offline when the network is down, and saves nothing', async () => {
    serve({ reject: true });
    expect(await downloadLanguage('sw')).toEqual({ ok: false, error: 'offline' });
    expect(await cachedCodes()).toEqual([]);
  });

  it('reports unavailable when the server has no translation service', async () => {
    serve({ status: 503 });
    expect(await downloadLanguage('sw')).toEqual({ ok: false, error: 'unavailable' });
  });

  it('refuses a half-translated language and saves nothing', async () => {
    serve({ missingPart: 3 });
    expect(await downloadLanguage('sw')).toEqual({ ok: false, error: 'incomplete' });
    expect(await loadCached('sw')).toBeNull();
  });

  it('throws away answers that lost a {{placeholder}} instead of showing broken text', async () => {
    serve({ breakPlaceholders: true });
    expect(await downloadLanguage('sw')).toEqual({ ok: false, error: 'incomplete' });
    expect(await loadCached('sw')).toBeNull();
  });

  it('does not mix in a translation made from different English text', async () => {
    serve({ version: 'deadbeef' });
    expect(await downloadLanguage('sw')).toEqual({ ok: false, error: 'unavailable' });
  });

  it('ignores a saved translation made from older English', async () => {
    store.set('tr:sw', JSON.stringify({ v: 'old', tree: { welcome: { title: 'stale' } } }));
    expect(await loadCached('sw')).toBeNull();
  });
});

describe('language list', () => {
  it('offers well over a hundred languages, each once, with names', () => {
    expect(LANGUAGES.length).toBeGreaterThan(120);
    const codes = LANGUAGES.map((l) => l.code);
    expect(new Set(codes).size).toBe(codes.length);
    for (const l of LANGUAGES) {
      expect(l.native.trim(), l.code).not.toBe('');
      expect(l.english.trim(), l.code).not.toBe('');
      // the server accepts only plain names and codes
      expect(l.english, l.code).toMatch(/^[\p{L}\p{M} ()'’.,-]{2,50}$/u);
      expect(l.code, l.code).toMatch(/^[a-z]{2,3}(-[A-Za-z]{2,4})?$/);
    }
  });
  it('knows which languages read right to left', () => {
    for (const c of ['ar', 'ur', 'fa', 'he', 'ps', 'sd']) expect(isRtl(c), c).toBe(true);
    for (const c of ['en', 'hi', 'sw', 'zh', 'ja']) expect(isRtl(c), c).toBe(false);
  });
  it('covers the big world languages and many Indian ones', () => {
    for (const c of ['zh', 'ar', 'sw', 'ur', 'bn', 'ta', 'te', 'mr', 'gu', 'kn', 'ml', 'pa', 'ru', 'ja', 'de', 'tr', 'vi', 'am', 'ha', 'yo', 'zu', 'qu', 'mi']) {
      expect(LANGUAGES.some((l) => l.code === c), c).toBe(true);
    }
  });
});

describe('server source file', () => {
  it('is up to date with the English text (run: npm run export-source)', () => {
    const file = readFileSync(path.resolve(__dirname, '../../../server/src/source-strings.ts'), 'utf8');
    const m = file.match(/= (\{.*\});\s*$/s);
    expect(m).not.toBeNull();
    const data = JSON.parse(m![1]) as { version: string; entries: [string, string][] };
    expect(data.version).toBe(sourceVersion());
    expect(data.entries).toEqual(SRC);
  });
  it('keeps {{placeholders}} intact in the shared helper', () => {
    expect(placeholders('Hi {{b}} {{ a }}')).toBe('{{a}}|{{b}}');
  });
});
