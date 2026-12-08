import { describe, expect, it } from 'vitest';
import { INTENTS, detectIntents, parseKeywords } from '@/core/localchat';
import { diagnose } from '@/core/logic';
import { SEED_JOBS } from '@/core/seed';
import type { CandidateProfile } from '@/core/types';
import en from '@/i18n/en';
import es from '@/i18n/es';
import hi from '@/i18n/hi';
import { chatKeywords, localReply } from './thirdwheel';

type Tree = { [k: string]: string | Tree };
/** A tiny translator over the real English/Spanish/Hindi text, with {{placeholders}}. */
const makeT = (tree: Tree) => (key: string, opts?: Record<string, unknown>) => {
  let v: string | Tree | undefined = tree;
  for (const part of key.split('.')) v = typeof v === 'object' ? v[part] : undefined;
  if (typeof v !== 'string') {
    v = en as unknown as Tree;
    for (const part of key.split('.')) v = typeof v === 'object' ? v[part] : undefined;
  }
  return String(v ?? key).replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k: string) => String(opts?.[k] ?? ''));
};
const t = makeT(en as unknown as Tree);

const profile: CandidateProfile = {
  name: 'A',
  category: 'kitchen',
  roleKey: 'line_cook',
  country: 'GB',
  city: 'London',
  experience: 3,
  experienceMonths: 0,
  skills: ['baking'],
  salary: 500000,
  period: 'year',
  bio: '',
  scope: 'city',
  alsoOpenTo: [],
  jobTypes: [],
  hoursPerWeek: 0,
};
const findings = diagnose(profile, SEED_JOBS);

describe('detectIntents', () => {
  const kw = chatKeywords(t);
  it('spots topics in plain English', () => {
    expect(detectIntents('my salary is too low?', kw)).toContain('salary');
    expect(detectIntents('I feel so tired and hopeless', kw)).toContain('feelings');
    expect(detectIntents('should I add a CV or video?', kw)).toContain('proof');
    expect(detectIntents('nobody replies, why no matches', kw)).toContain('nomatch');
    expect(detectIntents('is my city the problem', kw)).toContain('location');
    expect(detectIntents('thanks!', kw)).toEqual(['thanks']);
  });
  it('short keywords must be whole words: "hi" is not inside "this"', () => {
    expect(detectIntents('this is which', kw)).not.toContain('hello');
    expect(detectIntents('hi there', kw)).toContain('hello');
  });
  it('ignores Latin accents and case', () => {
    expect(detectIntents('¿Cuál es mi SALÁRIO?', chatKeywords(makeT(es as unknown as Tree)))).toContain('salary');
  });
  it('works in other languages and with romanised Hindi', () => {
    const hk = chatKeywords(makeT(hi as unknown as Tree));
    expect(detectIntents('मेरी सैलरी कम है', hk)).toContain('salary');
    expect(detectIntents('mujhe bahut pareshan lag raha hai', hk)).toContain('feelings');
    expect(detectIntents('koi jawab nahi aata', hk)).toContain('nomatch');
  });
  it('every keyword list is filled in', () => {
    for (const i of INTENTS) expect(parseKeywords(t(`tw.local.kw.${i}`)).length, i).toBeGreaterThan(2);
  });
});

describe('localReply (ThirdWheel without any AI)', () => {
  it('uses the real diagnosis: it quotes the real market pay when you ask about salary', () => {
    expect(findings.some((f) => f.id === 'salary_high')).toBe(true);
    const r = localReply(t, 'en', findings, 'is my salary too high?');
    const f = findings.find((x) => x.id === 'salary_high')!;
    expect(r).toContain(String(Math.round(Number(f.params.market)).toLocaleString('en-GB')));
    expect(r).toContain('Analyse my profile'); // the fix is offered
  });
  it('answers "why no matches" with the biggest real problems, not generic fluff', () => {
    const r = localReply(t, 'en', findings, 'nobody replies to me, why?');
    expect(r).toContain(t('tw.local.lead'));
    expect(r.length).toBeGreaterThan(80);
  });
  it('is kind first when someone is struggling, and points to human help', () => {
    const r = localReply(t, 'en', findings, 'I feel hopeless and tired');
    expect(r.startsWith(t('tw.local.empathy'))).toBe(true);
    expect(r).toContain('helpline');
  });
  it('says so honestly when a topic is not actually a problem', () => {
    const fine = diagnose({ ...profile, salary: 1000 }, SEED_JOBS).filter((f) => f.id !== 'salary_high');
    expect(localReply(t, 'en', fine, 'is my salary ok')).toContain(t('tw.local.salaryOk'));
  });
  it('says the profile looks fine when there is nothing to fix, instead of inventing problems', () => {
    expect(localReply(t, 'en', [], 'what do you think?')).toBe(t('tw.local.fine'));
  });
  it('greets and thanks without dumping the diagnosis', () => {
    expect(localReply(t, 'en', findings, 'hey')).toBe(t('tw.local.hello'));
    expect(localReply(t, 'en', findings, 'thank you')).toBe(t('tw.local.thanks'));
  });
  it('never returns an empty message, whatever is typed', () => {
    for (const text of ['', '???', 'asdf qwer', '😀', 'a'.repeat(500)]) expect(localReply(t, 'en', findings, text).trim().length, text).toBeGreaterThan(0);
  });
  it('answers in the person’s language', () => {
    const r = localReply(makeT(es as unknown as Tree), 'es', findings, 'mi sueldo es muy alto?');
    expect(r).toContain('Pides');
    expect(r).toContain('Analizar mi perfil');
    expect(r).not.toContain('Analyse');
  });
});

describe('older profiles with no city', () => {
  it('never says "limited to , so" or "in —"', async () => {
    const { explainFinding, makeBio } = await import('./thirdwheel');
    const line = explainFinding(t, { id: 'location_narrow', severity: 2, params: { city: '', now: 0, after: 2 } }, 'en').join(' ');
    expect(line).not.toMatch(/to ,/);
    expect(line).toContain('your area');
    expect(makeBio(t, { ...profile, city: '' })).not.toContain('—');
    expect(makeBio(t, { ...profile, city: '' })).toContain('your area');
  });
});
