import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import en from './en';
import es from './es';
import hi from './hi';
import { LANGUAGES } from './languages';

type Tree = { [k: string]: string | Tree };

const flat = (o: Tree, prefix = ''): Record<string, string> =>
  Object.entries(o).reduce<Record<string, string>>((acc, [k, v]) => {
    if (typeof v === 'string') acc[prefix + k] = v;
    else Object.assign(acc, flat(v, `${prefix}${k}.`));
    return acc;
  }, {});

const ph = (s: string) => (s.match(/\{\{\s*\w+\s*\}\}/g) ?? []).map((p) => p.replace(/\s/g, '')).sort().join('|');

const dir = path.resolve(__dirname, 'locales');
const jsonBundles = readdirSync(dir)
  .filter((f) => f.endsWith('.json'))
  .map((f) => ({ code: f.replace('.json', ''), data: JSON.parse(readFileSync(path.join(dir, f), 'utf8')) as Tree }));

const all = [
  { code: 'es', data: es as unknown as Tree },
  { code: 'hi', data: hi as unknown as Tree },
  ...jsonBundles,
];
const enFlat = flat(en as unknown as Tree);

describe.each(all)('translation: $code', ({ code, data }) => {
  const f = flat(data);
  // `questions.*` (skill-test text) is allowed to be absent: those fall back to English.
  const uiKeys = Object.keys(enFlat);

  it('has every UI string the English file has', () => {
    const missing = uiKeys.filter((k) => !(k in f));
    expect(missing).toEqual([]);
  });
  it('has no keys that English does not have (typos)', () => {
    const extra = Object.keys(f).filter((k) => !(k in enFlat) && !k.startsWith('questions.'));
    expect(extra).toEqual([]);
  });
  it('keeps the same {{placeholders}} in every string', () => {
    const bad = uiKeys.filter((k) => k in f && ph(f[k]) !== ph(enFlat[k]));
    expect(bad).toEqual([]);
  });
  it('has no empty strings', () => {
    expect(Object.entries(f).filter(([, v]) => v.trim() === '')).toEqual([]);
  });
  it('is a language the registry knows about', () => {
    expect(LANGUAGES.some((l) => l.code === code)).toBe(true);
  });
});

describe('language registry', () => {
  it('has unique codes and non-empty names', () => {
    const codes = LANGUAGES.map((l) => l.code);
    expect(new Set(codes).size).toBe(codes.length);
    for (const l of LANGUAGES) {
      expect(l.native.trim()).not.toBe('');
      expect(l.english.trim()).not.toBe('');
    }
  });
  it('lists more than three languages', () => {
    expect(LANGUAGES.length).toBeGreaterThan(30);
  });
});
