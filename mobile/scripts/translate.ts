/**
 * Translate the app into more languages with Google's Gemini API (free tier is enough).
 *
 *   1. Get a free key at https://aistudio.google.com/apikey  (no billing needed)
 *   2. In PowerShell:   $env:GEMINI_API_KEY = "<your key>"
 *   3. Run:             npm run translate -- bn ta te mr          (specific languages)
 *                       npm run translate -- --all                (every language in i18n/languages.ts)
 *
 * It translates the English UI text AND the 65 skill-test questions, checks every result (same placeholders,
 * same number of items), writes src/i18n/locales/<code>.json, and refreshes locales/index.ts so the new
 * language appears in the app's language list. Only static app text is sent to Google, never user data.
 *
 * Other options:  --force (redo languages that already exist)   --reindex (just refresh index.ts)
 *                 --mock (no API: tags text with the language code, to test the pipeline offline)
 *                 --out <dir> (write somewhere else)
 * Machine translation is good, not perfect: have a native speaker review each language before launch.
 */
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { LANGUAGES } from '../src/i18n/languages';
import { flatten, placeholders, sourceEntries, unflatten } from '../src/i18n/source';

const BUILT_IN = new Set(['en', 'es', 'hi']);
const MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
const BATCH = 40;

export { flatten, placeholders, sourceEntries, unflatten };

/* ---------------- translators ---------------- */

type Translator = (strings: string[], lang: { code: string; english: string; native: string }) => Promise<string[]>;

const mockTranslator: Translator = async (strings, lang) => strings.map((s) => `[${lang.code}] ${s}`);

const SYSTEM = `You translate user-interface text for a job-matching mobile app from British English.
Rules:
- Keep every {{placeholder}} exactly as written, including the braces and the name inside.
- Keep line breaks (\\n) and punctuation style. Keep the name "ThirdWheel", "CV", and product names unchanged.
- Use natural, friendly, everyday wording that fits a phone app. Do not be formal or literal.
- If a sentence jokes that something is "in God's hands" (including the phrase "bhagwan bharose"), use the natural local equivalent of that joke.
- Do not add notes, quotes or explanations.
- Return a JSON array of strings with exactly the same number of items, in the same order.`;

async function callGemini(strings: string[], lang: { english: string; native: string }, key: string): Promise<string[]> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;
  const body = {
    systemInstruction: { parts: [{ text: SYSTEM }] },
    contents: [{ role: 'user', parts: [{ text: `Translate into ${lang.english} (${lang.native}). Input array:\n${JSON.stringify(strings)}` }] }],
    generationConfig: { temperature: 0.2, responseMimeType: 'application/json', responseSchema: { type: 'ARRAY', items: { type: 'STRING' } } },
  };
  for (let attempt = 0; attempt < 5; attempt++) {
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify(body) });
    if (res.status === 429 || res.status >= 500) {
      await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)));
      continue;
    }
    if (!res.ok) throw new Error(`Gemini returned HTTP ${res.status}. Check the key and the model name (${MODEL}).`);
    const json = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
    const text = json.candidates?.[0]?.content?.parts?.[0]?.text ?? '[]';
    const arr = JSON.parse(text);
    if (!Array.isArray(arr)) throw new Error('Gemini did not return an array.');
    return arr.map(String);
  }
  throw new Error('Gemini kept failing (rate limit or server error). Try again in a minute.');
}

/** Translate everything, retrying batches that come back wrong and falling back to English per item. */
export async function translateAll(entries: [string, string][], lang: { code: string; english: string; native: string }, translate: Translator) {
  const out: [string, string][] = [];
  let fellBack = 0;
  for (let i = 0; i < entries.length; i += BATCH) {
    const batch = entries.slice(i, i + BATCH);
    const src = batch.map(([, v]) => v);
    let result: string[] | null = null;
    for (let attempt = 0; attempt < 3 && !result; attempt++) {
      const r = await translate(src, lang);
      const ok = r.length === src.length && r.every((t, j) => t.trim() !== '' && placeholders(t) === placeholders(src[j]));
      if (ok) result = r;
    }
    batch.forEach(([k, v], j) => {
      if (result) out.push([k, result[j]]);
      else {
        // Salvage the items that are fine; keep English for the ones that are not.
        out.push([k, v]);
        fellBack++;
      }
    });
    process.stdout.write(`  ${lang.code}: ${Math.min(i + BATCH, entries.length)}/${entries.length}\r`);
  }
  process.stdout.write('\n');
  return { entries: out, fellBack };
}

/* ---------------- files ---------------- */

export function writeIndex(dir: string) {
  const codes = readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => f.replace('.json', ''))
    .sort();
  const body = codes.map((c) => `  ${/^[a-z]+$/.test(c) ? c : `'${c}'`}: () => require('./${c}.json'),`).join('\n');
  writeFileSync(
    path.join(dir, 'index.ts'),
    `// GENERATED by scripts/translate.ts (run \`npm run translate -- --reindex\`). Do not edit by hand.\n// Each entry loads lazily, so an unused language costs nothing at start-up.\n/* eslint-disable @typescript-eslint/no-require-imports */\nexport const BUNDLES: Record<string, () => Record<string, unknown>> = {\n${body}\n};\n`,
  );
  return codes;
}

/* ---------------- main ---------------- */

async function main() {
  const args = process.argv.slice(2);
  const flag = (n: string) => args.includes(n);
  const outIdx = args.indexOf('--out');
  const dir = outIdx >= 0 ? path.resolve(args[outIdx + 1]) : path.resolve(__dirname, '../src/i18n/locales');
  mkdirSync(dir, { recursive: true });

  if (flag('--reindex')) {
    console.log('Languages in index:', writeIndex(dir).join(', '));
    return;
  }

  const wanted = flag('--all')
    ? LANGUAGES.map((l) => l.code)
    : args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--out');
  const targets = wanted.filter((c) => !BUILT_IN.has(c) && (flag('--force') || !existsSync(path.join(dir, `${c}.json`))));
  const unknown = wanted.filter((c) => !LANGUAGES.some((l) => l.code === c));
  if (unknown.length) console.warn('Not in i18n/languages.ts (add it there first):', unknown.join(', '));
  if (!targets.length) {
    console.log('Nothing to do. (Use --force to redo existing languages, or name a language code such as: bn ta te mr)');
    writeIndex(dir);
    return;
  }

  const mock = flag('--mock');
  const key = process.env.GEMINI_API_KEY;
  if (!mock && !key) {
    console.error('GEMINI_API_KEY is not set.\nGet a free key at https://aistudio.google.com/apikey, then in PowerShell:\n  $env:GEMINI_API_KEY = "<your key>"');
    process.exit(1);
  }
  const translator: Translator = mock ? mockTranslator : (s, l) => callGemini(s, l, key as string);

  const entries = sourceEntries();
  console.log(`Translating ${entries.length} strings into ${targets.length} language(s) ${mock ? '[MOCK]' : `with ${MODEL}`}`);
  for (const code of targets.filter((c) => LANGUAGES.some((l) => l.code === c))) {
    const info = LANGUAGES.find((l) => l.code === code)!;
    try {
      const { entries: done, fellBack } = await translateAll(entries, info, translator);
      writeFileSync(path.join(dir, `${code}.json`), JSON.stringify(unflatten(done), null, 1) + '\n');
      console.log(`  wrote ${code}.json${fellBack ? `  (${fellBack} strings kept in English because the model's answer failed validation)` : ''}`);
    } catch (e) {
      console.error(`  ${code} FAILED: ${(e as Error).message}`);
    }
  }
  console.log('Languages now available:', writeIndex(dir).join(', '));
  console.log('Next: have a native speaker review each language, then rebuild the app.');
}

// Run only when executed directly (the tests import the helpers above).
if (process.argv[1] && path.resolve(process.argv[1]).includes('translate')) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
