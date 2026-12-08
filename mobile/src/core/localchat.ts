/**
 * ThirdWheel's chat when no AI is connected (no Gemini key, no server, or no internet).
 *
 * It does not pretend to understand: it spots a few topics in what the person typed (pay, location, proof,
 * "no matches", feelings...) and answers from the same plain-code diagnosis the rest of ThirdWheel uses, so every
 * number it says is real. The keyword lists are translatable strings, so each language can have its own words.
 */

export const INTENTS = ['feelings', 'salary', 'location', 'proof', 'nomatch', 'thanks', 'hello', 'help'] as const;
export type Intent = (typeof INTENTS)[number];
export type Keywords = Record<Intent, string[]>;

/** Split a comma-separated translated list into clean lowercase keywords. */
export const parseKeywords = (csv: string): string[] =>
  csv
    .split(',')
    .map((k) => k.trim().toLowerCase())
    .filter(Boolean);

const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const SPLIT = /[\s.,!?;:'"()\-/]+/;

/**
 * Which topics the message touches. Short keywords (3 letters or fewer, like "hi" or "cv") must be a whole word,
 * so "hi" does not match "this". Longer ones match inside words, so "salar" finds "salary" and "salaries".
 * Accents are ignored for Latin text only: stripping marks would damage Devanagari and Bengali.
 */
export function detectIntents(text: string, kw: Keywords): Intent[] {
  const plain = fold(text);
  const tokens = plain.split(SPLIT).filter(Boolean);
  return INTENTS.filter((intent) =>
    kw[intent].some((raw) => {
      const k = fold(raw);
      if (!k) return false;
      return [...k].length <= 3 ? tokens.includes(k) : plain.includes(k);
    }),
  );
}
