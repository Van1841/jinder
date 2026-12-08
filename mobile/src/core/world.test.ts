import { describe, expect, it } from 'vitest';
import en from '../i18n/en';
import { flatten, placeholders, sourceEntries, translateAll, unflatten } from '../../scripts/translate';
import { CATEGORY_IDS, ROLES_BY_CATEGORY, SKILLS_BY_CATEGORY } from './catalog';
import { COUNTRIES, countryForLang, countryInfo, countryName, currencySymbol, isCountryCode } from './countries';
import { companyLikesBack, totalYears } from './logic';
import { SEED_CANDIDATES, SEED_JOBS } from './seed';
import type { CandidateProfile } from './types';

describe('countries', () => {
  it('covers the whole world, not three countries', () => {
    expect(COUNTRIES.length).toBeGreaterThan(190);
    const codes = COUNTRIES.map((c) => c.code);
    expect(new Set(codes).size).toBe(codes.length);
    for (const code of ['IN', 'GB', 'ES', 'US', 'BR', 'NG', 'JP', 'AU', 'ZA', 'PK', 'BD', 'AE']) expect(isCountryCode(code), code).toBe(true);
  });
  it('gives every country a 3-letter currency and a pay period', () => {
    for (const c of COUNTRIES) {
      expect(c.currency, c.code).toMatch(/^[A-Z]{3}$/);
      expect(['month', 'year']).toContain(c.defaultPeriod);
    }
  });
  it('knows common symbols and never crashes on an unknown code', () => {
    expect(currencySymbol('GBP')).toBe('£');
    expect(currencySymbol('INR')).toBe('₹');
    expect(currencySymbol('EUR')).toBe('€');
    expect(countryInfo('ZZ').currency).toBeTruthy();
    expect(countryName('ZZ', 'en').length).toBeGreaterThan(0);
    expect(countryName('IN', 'en')).toBe('India');
  });
  it('picks a sensible default country for a language', () => {
    expect(countryForLang('hi')).toBe('IN');
    expect(countryForLang('pt')).toBe('BR');
    expect(countryForLang('xx')).toBe('GB');
  });
});

describe('experience in years and months', () => {
  it('adds months as a fraction of a year', () => {
    expect(totalYears({ experience: 3, experienceMonths: 6 })).toBe(3.5);
    expect(totalYears({ experience: 0, experienceMonths: 9 })).toBe(0.75);
    expect(totalYears({ experience: 2 })).toBe(2); // older saved profiles have no months
  });
  it('lets 1 year 11 months miss a 2-year requirement but 2 years 0 months meet it', () => {
    const job = SEED_JOBS.find((j) => j.minExp === 2 && j.category === 'trades' && j.country === 'ES')!; // plumber, min 2 yrs
    const base: CandidateProfile = {
      name: 'T', category: 'trades', roleKey: 'plumber', country: 'ES', city: 'Seville', experience: 1, experienceMonths: 11,
      skills: ['pipework', 'safety_certified', 'measuring'], salary: 21000, period: 'year',
      bio: 'Plumber who fixes leaks quickly and keeps the customer informed at every step of the job.',
      scope: 'country', alsoOpenTo: [], jobTypes: [], hoursPerWeek: 0,
    };
    expect(companyLikesBack(base, job)).toBeLessThan(companyLikesBack({ ...base, experience: 2, experienceMonths: 0 }, job));
  });
});

describe('demo data and the skill list', () => {
  it('has demo jobs in many countries, with the right local currency', () => {
    const countries = new Set(SEED_JOBS.map((j) => j.country));
    expect(countries.size).toBeGreaterThanOrEqual(20);
    for (const j of SEED_JOBS) {
      expect(isCountryCode(j.country), j.id).toBe(true);
      expect(j.pay.currency, j.id).toBe(countryInfo(j.country).currency);
      expect(j.pay.max, j.id).toBeGreaterThanOrEqual(j.pay.min);
    }
  });
  it('translates every skill and role key it uses (so nothing shows as raw text)', () => {
    const skills = en.skills as Record<string, string>;
    const roles = en.roles as Record<string, string>;
    const used = new Set<string>([...Object.values(SKILLS_BY_CATEGORY).flat(), ...SEED_JOBS.flatMap((j) => j.skills), ...SEED_CANDIDATES.flatMap((c) => c.skills)]);
    expect([...used].filter((k) => !(k in skills))).toEqual([]);
    const roleKeys = new Set<string>([...Object.values(ROLES_BY_CATEGORY).flat(), ...SEED_JOBS.map((j) => j.roleKey!), ...SEED_CANDIDATES.map((c) => c.roleKey!)]);
    expect([...roleKeys].filter((k) => !(k in roles))).toEqual([]);
  });
  it('offers plenty of quick-add skills in every field', () => {
    for (const c of CATEGORY_IDS) expect(SKILLS_BY_CATEGORY[c].length, c).toBeGreaterThanOrEqual(7);
  });
});

describe('translation pipeline (offline)', () => {
  it('flattens and rebuilds a tree without losing anything', () => {
    const tree = { a: { b: 'x', c: { d: 'y' } }, e: 'z' };
    expect(unflatten(flatten(tree))).toEqual(tree);
  });
  it('covers the UI text and every test question', () => {
    const keys = sourceEntries().map(([k]) => k);
    expect(keys).toContain('welcome.title');
    expect(keys).toContain('questions.k1.q');
    expect(keys).toContain('questions.bt5.o.3');
    expect(keys.length).toBeGreaterThan(700);
  });
  it('compares placeholders regardless of order and spacing', () => {
    expect(placeholders('Hi {{b}} and {{ a }}')).toBe(placeholders('{{a}} y {{b}}'));
    expect(placeholders('no tokens')).toBe('');
  });
  const lang = { code: 'xx', english: 'Testish', native: 'Testish' };
  const entries: [string, string][] = [['a', 'Hello {{name}}'], ['b', 'Plain'], ['c', 'Count {{n}}']];

  it('accepts a good translation', async () => {
    const good = async (s: string[]) => s.map((x) => `[xx] ${x}`);
    const r = await translateAll(entries, lang, good);
    expect(r.fellBack).toBe(0);
    expect(r.entries[0]).toEqual(['a', '[xx] Hello {{name}}']);
  });
  it('rejects answers that drop a placeholder and keeps English instead', async () => {
    const bad = async (s: string[]) => s.map((x) => x.replace(/\{\{\w+\}\}/g, 'X'));
    const r = await translateAll(entries, lang, bad);
    expect(r.fellBack).toBe(entries.length);
    expect(r.entries.map(([, v]) => v)).toEqual(entries.map(([, v]) => v));
  });
  it('rejects answers with the wrong number of items', async () => {
    const short = async (s: string[]) => s.slice(1);
    const r = await translateAll(entries, lang, short);
    expect(r.fellBack).toBe(entries.length);
  });
});
