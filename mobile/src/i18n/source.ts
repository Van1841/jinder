import { QUESTIONS } from '@/core/questions';
import en from './en';

/**
 * The English text that gets translated: every UI string plus the skill-test questions, as one flat list of
 * ["dotted.key", "text"]. Pure functions only (no Node or React imports) so the app, the translate script and
 * the tests can all share them.
 */
type Tree = { [k: string]: string | Tree };

export function flatten(obj: Tree, prefix = ''): [string, string][] {
  return Object.entries(obj).flatMap(([k, v]) => (typeof v === 'string' ? [[prefix + k, v] as [string, string]] : flatten(v, `${prefix}${k}.`)));
}

export function unflatten(entries: [string, string][]): Tree {
  const root: Tree = {};
  for (const [key, value] of entries) {
    const parts = key.split('.');
    let node = root;
    parts.slice(0, -1).forEach((p) => {
      node[p] = (node[p] as Tree) ?? {};
      node = node[p] as Tree;
    });
    node[parts[parts.length - 1]] = value;
  }
  return root;
}

export function sourceEntries(): [string, string][] {
  const ui = flatten(en as unknown as Tree);
  const questions: [string, string][] = QUESTIONS.flatMap((q) => [
    [`questions.${q.id}.q`, q.text[0]] as [string, string],
    ...q.options.map((o, i) => [`questions.${q.id}.o.${i}`, o[0]] as [string, string]),
  ]);
  return [...ui, ...questions];
}

/** {{placeholders}} in a string, sorted, so two strings can be compared. */
export const placeholders = (s: string): string =>
  (s.match(/\{\{\s*\w+\s*\}\}/g) ?? [])
    .map((p) => p.replace(/\s/g, ''))
    .sort()
    .join('|');

/** Small stable hash of the source text, so a cached translation can tell when the English has changed. */
export function sourceVersion(entries: [string, string][] = sourceEntries()): string {
  let h = 5381;
  for (const [k, v] of entries) {
    const s = `${k}\u0000${v}\u0001`;
    for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}
