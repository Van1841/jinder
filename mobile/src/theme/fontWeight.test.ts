import { describe, expect, it } from 'vitest';
import { FAMILY, isLatinText, nearestWeight } from './fontWeight';

describe('font weights', () => {
  it('maps every CSS weight to a font file we ship', () => {
    for (const w of ['100', '200', '300', '400', '500', '600', '700', '800', '900', 'normal', 'bold', 400, 700, undefined]) {
      expect(FAMILY[nearestWeight(w as never)], String(w)).toBeTruthy();
    }
    expect(nearestWeight('bold')).toBe('700');
    expect(nearestWeight('900')).toBe('800');
    expect(nearestWeight('300')).toBe('400');
    expect(nearestWeight('600')).toBe('600');
    expect(nearestWeight('garbage')).toBe('400');
  });
});

describe('which text our font covers', () => {
  it('Latin text, accents, currency and symbols: yes', () => {
    for (const s of ['Real jobs. Real people.', 'Línea de cocina · Sevilla', "Ça va, l’été", '£12.50 – €14', '₹30,000 per month', 'Tiếng Việt', '✓ 80%', '']) {
      expect(isLatinText(s), s).toBe(true);
    }
  });
  it('other scripts and emoji: no, so they keep the phone font and weight', () => {
    for (const s of ['हिन्दी', 'বাংলা', 'मराठी', 'العربية', '日本語', 'Русский', 'ελληνικά', 'Hi 👋', 'Chef – 日本']) {
      expect(isLatinText(s), s).toBe(false);
    }
  });
});
