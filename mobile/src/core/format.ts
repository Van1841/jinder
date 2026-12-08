import { currencySymbol } from './catalog';
import type { Lang, Pay } from './types';

const LOCALES: Record<Lang, string> = { en: 'en-GB', es: 'es-ES', hi: 'hi-IN' };

export function formatAmount(n: number, lang: Lang): string {
  const decimals = Number.isInteger(n) ? 0 : 2;
  try {
    return n.toLocaleString(LOCALES[lang], { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  } catch {
    return String(n);
  }
}

/** "£12.50–£14.00" style range without the period label (the UI adds a translated "per hour"). */
export function formatPayRange(pay: Pay, lang: Lang): string {
  const s = currencySymbol(pay.currency);
  const a = `${s}${formatAmount(pay.min, lang)}`;
  const b = `${s}${formatAmount(pay.max, lang)}`;
  return pay.min === pay.max ? a : `${a} – ${b}`;
}

export function initials(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0] ?? '')
      .join('')
      .toUpperCase() || '?'
  );
}

/** Stable hash -> index, used to pick a card gradient per name. */
export function hashIndex(s: string, mod: number): number {
  let h = 0;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h % mod;
}
