/** Which font file to use for a weight, and whether a piece of text is one our font covers. Pure: unit-tested. */

export const FAMILY: Record<string, string> = {
  '400': 'PlusJakartaSans_400Regular',
  '500': 'PlusJakartaSans_500Medium',
  '600': 'PlusJakartaSans_600SemiBold',
  '700': 'PlusJakartaSans_700Bold',
  '800': 'PlusJakartaSans_800ExtraBold',
};

/** The nearest weight we ship: 100-400 -> 400, 800-900 -> 800, words -> numbers. */
export function nearestWeight(w: string | number | undefined): keyof typeof FAMILY {
  if (w === undefined || w === 'normal') return '400';
  if (w === 'bold') return '700';
  const n = Number(w);
  if (!Number.isFinite(n)) return '400';
  if (n <= 400) return '400';
  if (n >= 800) return '800';
  return String(Math.round(n / 100) * 100);
}

/**
 * True when every character is Latin (including accents and Vietnamese), digits, punctuation, symbols or a
 * currency sign. Other scripts (Devanagari, Bengali, Arabic, Chinese...) and emoji are not in our font.
 */
export function isLatinText(s: string): boolean {
  for (const ch of s) {
    const c = ch.codePointAt(0)!;
    const ok = c <= 0x02ff || (c >= 0x1e00 && c <= 0x1eff) || (c >= 0x2000 && c <= 0x2bff) || (c >= 0x20a0 && c <= 0x20cf) || c === 0xfe0f;
    if (!ok) return false;
  }
  return true;
}
