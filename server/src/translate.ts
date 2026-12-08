import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { Llm } from './gemini.js';

/**
 * On-demand translation of the app's OWN text into any language.
 *
 * Safety design: the server only ever translates strings from its own fixed list (source-strings.ts, generated
 * from the app), picked by key. Users cannot send text, so this endpoint cannot be used as a free general
 * translator, and nothing a user typed ever reaches this code.
 *
 * Every answer is checked: same number of items, same {{placeholders}}. Items that fail are NOT cached and are
 * reported as `missing`, so a retry only redoes what failed.
 */

export interface Source {
  version: string;
  entries: [string, string][];
}

export const PART_SIZE = 100;

const placeholders = (s: string): string =>
  (s.match(/\{\{\s*\w+\s*\}\}/g) ?? [])
    .map((p) => p.replace(/\s/g, ''))
    .sort()
    .join('|');

/** A language name we are willing to put in a prompt: letters, spaces and a little punctuation only. */
export const LANG_NAME_RE = /^[\p{L}\p{M} ()'’.,-]{2,50}$/u;
export const LANG_CODE_RE = /^[a-z]{2,3}(-[A-Za-z]{2,4})?$/;

export const TRANSLATE_SYSTEM = `You translate user-interface text for a job-matching mobile app from British English.
Rules:
- Keep every {{placeholder}} exactly as written, including the braces and the name inside.
- Keep line breaks (\\n) and the style of punctuation. Keep the names "ThirdWheel", "CV" and "Jinder Jobs" unchanged.
- Use natural, friendly, everyday wording that fits a phone app. Do not be formal or literal.
- If a sentence jokes that something is "in God's hands" (including the phrase "bhagwan bharose"), use the natural local equivalent of that joke.
- Do not add notes, quotes or explanations.
- Return a JSON array of strings with exactly the same number of items, in the same order.`;

export const translatePrompt = (langName: string, strings: string[]): string =>
  `Translate into ${langName}. Input array:\n${JSON.stringify(strings)}`;

export interface Translator {
  version: string;
  parts: number;
  /** Returns the translations for one part, or null when the language/part is invalid. */
  part(lang: string, langName: string, part: number): Promise<{ entries: Record<string, string>; missing: number } | null>;
}

export function createTranslator(opts: { llm: Llm; source: Source; cacheFile?: string | null }): Translator {
  const { llm, source } = opts;
  const parts = Math.ceil(source.entries.length / PART_SIZE);
  /** lang -> key -> translation (only validated items). */
  const cache = new Map<string, Record<string, string>>();
  const inflight = new Map<string, Promise<{ entries: Record<string, string>; missing: number }>>();

  // Load what earlier runs already translated, as long as the English text has not changed since.
  if (opts.cacheFile && existsSync(opts.cacheFile)) {
    try {
      const saved = JSON.parse(readFileSync(opts.cacheFile, 'utf8')) as { version: string; langs: Record<string, Record<string, string>> };
      if (saved.version === source.version) for (const [l, v] of Object.entries(saved.langs)) cache.set(l, v);
    } catch {
      /* a corrupt cache just means we translate again */
    }
  }
  let saveTimer: NodeJS.Timeout | undefined;
  const save = () => {
    if (!opts.cacheFile) return;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      try {
        mkdirSync(path.dirname(opts.cacheFile!), { recursive: true });
        writeFileSync(opts.cacheFile!, JSON.stringify({ version: source.version, langs: Object.fromEntries(cache) }));
      } catch {
        /* cache is an optimisation only */
      }
    }, 1500);
    saveTimer.unref?.();
  };

  async function run(lang: string, langName: string, part: number) {
    const slice = source.entries.slice(part * PART_SIZE, (part + 1) * PART_SIZE);
    const have = cache.get(lang) ?? {};
    const todo = slice.filter(([k]) => have[k] === undefined);
    if (todo.length) {
      const src = todo.map(([, v]) => v);
      for (let attempt = 0; attempt < 3; attempt++) {
        let out: unknown;
        try {
          out = JSON.parse(await llm.translate({ system: TRANSLATE_SYSTEM, prompt: translatePrompt(langName, src) }));
        } catch {
          continue;
        }
        if (!Array.isArray(out) || out.length !== src.length) continue;
        // Keep the good items even if some are bad; only redo what is missing on the next attempt/request.
        const fresh = cache.get(lang) ?? {};
        todo.forEach(([k, v], i) => {
          const t = out[i];
          if (typeof t === 'string' && t.trim() !== '' && placeholders(t) === placeholders(v)) fresh[k] = t;
        });
        cache.set(lang, fresh);
        save();
        if (todo.every(([k]) => fresh[k] !== undefined)) break;
      }
    }
    const now = cache.get(lang) ?? {};
    const entries: Record<string, string> = {};
    let missing = 0;
    for (const [k] of slice) {
      if (now[k] !== undefined) entries[k] = now[k];
      else missing++;
    }
    return { entries, missing };
  }

  return {
    version: source.version,
    parts,
    async part(lang, langName, part) {
      if (!LANG_CODE_RE.test(lang) || lang === 'en' || !LANG_NAME_RE.test(langName) || !Number.isInteger(part) || part < 0 || part >= parts) return null;
      const id = `${lang}:${part}`;
      // If two phones ask for the same piece at once, only one model call is made.
      let p = inflight.get(id);
      if (!p) {
        p = run(lang, langName, part).finally(() => inflight.delete(id));
        inflight.set(id, p);
      }
      return p;
    },
  };
}
