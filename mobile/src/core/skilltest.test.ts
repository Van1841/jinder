import { describe, expect, it } from 'vitest';
import { CATEGORY_IDS } from './catalog';
import { diagnose, applyFixes, companyLikesBack, hoursFit, jobsVisibleTo, payEquivalents } from './logic';
import { QUESTIONS, questionsFor } from './questions';
import { SEED_CANDIDATES, SEED_JOBS, SEED_TESTS, SEED_VIDEO } from './seed';
import {
  PASS_PCT,
  QUESTIONS_PER_TEST,
  RETAKE_COOLDOWN_MS,
  bestResult,
  buildSession,
  gradeFor,
  proofFor,
  profileStrength,
  retakeWaitMs,
  scoreSession,
} from './skilltest';
import type { CandidateProfile, Proof, TestResult } from './types';

/** Small seeded RNG so shuffles are repeatable in tests. */
const seeded = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};

const DEVANAGARI = /[ऀ-ॿ]/;

describe('grades', () => {
  it('maps percentages to grades at the boundaries', () => {
    expect([100, 90, 89, 75, 74, 60, 59, 0].map(gradeFor)).toEqual(['A', 'A', 'B', 'B', 'C', 'C', 'F', 'F']);
    expect(PASS_PCT).toBe(60);
  });
});

describe('question bank', () => {
  it('has a full test for every category', () => {
    for (const c of CATEGORY_IDS) expect(questionsFor(c).length, c).toBeGreaterThanOrEqual(QUESTIONS_PER_TEST);
  });
  it('has unique ids', () => {
    const ids = QUESTIONS.map((q) => q.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it('gives every question four distinct, non-empty options in each language', () => {
    for (const q of QUESTIONS) {
      for (let lang = 0; lang < 3; lang++) {
        const opts = q.options.map((o) => o[lang]);
        expect(opts.every((o) => o.trim().length > 0), q.id).toBe(true);
        expect(new Set(opts).size, `${q.id} lang ${lang}`).toBe(4);
      }
      expect(q.text.every((t) => t.trim().length > 0), q.id).toBe(true);
    }
  });
  it('is translated: Hindi question text is in Devanagari and Spanish differs from English', () => {
    for (const q of QUESTIONS) {
      expect(DEVANAGARI.test(q.text[2]), `${q.id} hindi`).toBe(true);
      expect(q.text[1], `${q.id} spanish`).not.toBe(q.text[0]);
    }
  });
});

describe('buildSession', () => {
  it('returns the right number of questions, each with a full permutation of options', () => {
    const s = buildSession('kitchen', seeded(1));
    expect(s.items).toHaveLength(QUESTIONS_PER_TEST);
    for (const it of s.items) expect([...it.order].sort()).toEqual([0, 1, 2, 3]);
  });
  it('shuffles differently for different seeds but is repeatable for the same seed', () => {
    const a = buildSession('office', seeded(1));
    const b = buildSession('office', seeded(1));
    const c = buildSession('office', seeded(99));
    expect(a).toEqual(b);
    expect(JSON.stringify(a.items) === JSON.stringify(c.items)).toBe(false);
  });
  it('does not always put the correct answer first', () => {
    const firsts = new Set<number>();
    for (let seed = 1; seed < 40; seed++) buildSession('trades', seeded(seed)).items.forEach((i) => firsts.add(i.order[0]));
    expect(firsts.size).toBeGreaterThan(1);
  });
});

describe('scoreSession', () => {
  const s = buildSession('kitchen', seeded(5));
  const score = (picked: (number | null)[]) => scoreSession(s, picked, 'u1', 1000);

  it('scores a perfect attempt', () => {
    const r = score([0, 0, 0, 0, 0]);
    expect(r).toMatchObject({ correct: 5, total: 5, pct: 100, grade: 'A', passed: true, missed: [] });
  });
  it('passes at exactly 60%', () => {
    const r = score([0, 0, 0, 1, 2]);
    expect(r).toMatchObject({ pct: 60, grade: 'C', passed: true, missed: [3, 4] });
  });
  it('fails below 60% and counts unanswered as wrong', () => {
    const r = score([0, 0, null, null, null]);
    expect(r).toMatchObject({ pct: 40, grade: 'F', passed: false, missed: [2, 3, 4] });
  });
  it('scores zero for a blank attempt', () => {
    expect(score([null, null, null, null, null])).toMatchObject({ correct: 0, pct: 0, passed: false });
  });
});

describe('retake wait', () => {
  it('is zero when never attempted or after the cool-down', () => {
    expect(retakeWaitMs(undefined, 5000)).toBe(0);
    expect(retakeWaitMs(1000, 1000 + RETAKE_COOLDOWN_MS)).toBe(0);
  });
  it('counts down inside the cool-down', () => {
    expect(retakeWaitMs(1000, 1000 + 60_000)).toBe(RETAKE_COOLDOWN_MS - 60_000);
  });
});

const result = (userId: string, category: TestResult['category'], pct: number, at = 1): TestResult => ({
  userId,
  category,
  correct: pct / 20,
  total: 5,
  pct,
  grade: gradeFor(pct),
  passed: pct >= PASS_PCT,
  at,
});

describe('proof and profile strength', () => {
  it('picks the best attempt per category', () => {
    const rs = [result('u', 'kitchen', 40, 1), result('u', 'kitchen', 80, 2), result('u', 'kitchen', 60, 3)];
    expect(bestResult(rs, 'u', 'kitchen')?.pct).toBe(80);
    expect(bestResult(rs, 'other', 'kitchen')).toBeUndefined();
  });
  it('lists passed categories only in `passed`, but all in `best`', () => {
    const p = proofFor([result('u', 'kitchen', 80), result('u', 'tech', 40)], 'u', true);
    expect(p.passed).toEqual(['kitchen']);
    expect(p.best).toEqual({ kitchen: 80, tech: 40 });
    expect(p.hasVideo).toBe(true);
  });
  it('scores profile strength from explainable parts', () => {
    const bare = { bio: '', skills: [] as string[], category: 'kitchen' as const };
    const none: Proof = { passed: [], best: {}, hasVideo: false, hasResume: false };
    expect(profileStrength(bare, none)).toEqual({ pct: 30, todo: ['test', 'video', 'resume', 'bio', 'skills'] });
    const full = { bio: 'x'.repeat(60), skills: ['a', 'b', 'c'], category: 'kitchen' as const };
    expect(profileStrength(full, { passed: ['kitchen'], best: { kitchen: 80 }, hasVideo: true, hasResume: true })).toEqual({ pct: 100, todo: [] });
    // a passed test in a DIFFERENT field does not count for the main category
    expect(profileStrength(full, { passed: ['tech'], best: {}, hasVideo: true, hasResume: true }).pct).toBe(80);
  });
});

/* ---------------- matching and diagnosis with the new signals ---------------- */

const cand = (over: Partial<CandidateProfile> = {}): CandidateProfile => ({
  name: 'T',
  category: 'kitchen',
  roleKey: 'baker',
  country: 'GB',
  city: 'Manchester',
  experience: 2,
  experienceMonths: 0,
  skills: ['baking', 'food_hygiene', 'stock_control'],
  salary: 13,
  period: 'hour',
  bio: 'Baker with two years in busy Manchester bakeries, early starts no problem and tidy work.',
  scope: 'country',
  alsoOpenTo: [],
  jobTypes: [],
  hoursPerWeek: 0,
  ...over,
});

describe('job types and weekly hours', () => {
  it('filters visible jobs by accepted job types', () => {
    const all = jobsVisibleTo(cand({ scope: 'anywhere' }), SEED_JOBS);
    const partOnly = jobsVisibleTo(cand({ scope: 'anywhere', jobTypes: ['part_time'] }), SEED_JOBS);
    expect(partOnly.length).toBeGreaterThan(0);
    expect(partOnly.length).toBeLessThan(all.length);
    expect(partOnly.every((j) => j.type === 'part_time')).toBe(true);
  });
  it('treats an empty job-type list as "any"', () => {
    expect(jobsVisibleTo(cand({ jobTypes: [] }), SEED_JOBS).length).toBe(jobsVisibleTo(cand({ jobTypes: ['full_time', 'part_time', 'contract', 'internship'] }), SEED_JOBS).length);
  });
  it('compares weekly hours', () => {
    const job = SEED_JOBS.find((j) => j.id === 'sj04')!; // part-time baker, 20-30 h
    expect(hoursFit({ hoursPerWeek: 25 }, job)).toBe('ok');
    expect(hoursFit({ hoursPerWeek: 10 }, job)).toBe('low');
    expect(hoursFit({ hoursPerWeek: 0 }, job)).toBe('na');
    expect(hoursFit({ hoursPerWeek: 20 }, SEED_JOBS.find((j) => j.id === 'sj01')!)).toBe('na'); // full-time, no hours
  });
  it('converts pay between hourly, monthly and yearly', () => {
    expect(payEquivalents(20, 'hour')).toEqual({ hour: 20, month: 3333, year: 40000 });
    expect(payEquivalents(2400, 'month')).toEqual({ hour: 14.4, month: 2400, year: 28800 });
    expect(payEquivalents(36000, 'year').month).toBe(3000);
  });
  it('lowers like-back odds when the candidate cannot give enough hours', () => {
    const job = SEED_JOBS.find((j) => j.id === 'sj04')!;
    expect(companyLikesBack(cand({ hoursPerWeek: 8 }), job)).toBeLessThan(companyLikesBack(cand({ hoursPerWeek: 25 }), job));
  });
});

describe('proof raises demo match odds', () => {
  const job = SEED_JOBS.find((j) => j.id === 'sj04')!;
  it('passed test in the job category and a video both help', () => {
    // A deliberately weak profile, so the odds are not already at the 0.92 ceiling.
    const weak = cand({ bio: '', skills: ['baking'], experience: 1 });
    const base = companyLikesBack(weak, job);
    const tested = companyLikesBack(weak, job, { passed: ['kitchen'], best: { kitchen: 80 }, hasVideo: false, hasResume: false });
    const both = companyLikesBack(weak, job, { passed: ['kitchen'], best: { kitchen: 80 }, hasVideo: true, hasResume: false });
    expect(tested).toBeGreaterThan(base);
    expect(both).toBeGreaterThan(tested);
  });
  it('a test in an unrelated category does not help', () => {
    expect(companyLikesBack(cand(), job, { passed: ['tech'], best: {}, hasVideo: false, hasResume: false })).toBe(companyLikesBack(cand(), job));
  });
});

describe('ThirdWheel findings for the new signals', () => {
  const none: Proof = { passed: [], best: {}, hasVideo: false, hasResume: false };

  it('lists exactly what is missing (test, video, CV) and is louder when two or more are', () => {
    const f = (p: Proof) => diagnose(cand(), SEED_JOBS, p).find((x) => x.id === 'no_proof');
    expect(f(none)).toMatchObject({ severity: 2, params: { noTest: 1, noVideo: 1, noResume: 1 } });
    expect(f({ ...none, hasVideo: true })).toMatchObject({ severity: 2, params: { noTest: 1, noVideo: 0, noResume: 1 } });
    expect(f({ passed: ['kitchen'], best: { kitchen: 80 }, hasVideo: true, hasResume: false })).toMatchObject({ severity: 1, params: { noTest: 0, noVideo: 0, noResume: 1 } });
    expect(f({ passed: ['kitchen'], best: { kitchen: 80 }, hasVideo: true, hasResume: true })).toBeUndefined();
  });
  it('does not mention proof when no proof data is supplied', () => {
    expect(diagnose(cand(), SEED_JOBS).some((f) => f.id === 'no_proof')).toBe(false);
  });
  it('flags a job-type filter that hides jobs and can widen it', () => {
    const c = cand({ jobTypes: ['internship'], scope: 'city' });
    const f = diagnose(c, SEED_JOBS).find((x) => x.id === 'types_narrow');
    expect(f?.fix).toBe('widen_types');
    const { profile, changes } = applyFixes(c, [f!], { jobs: SEED_JOBS, makeBio: () => 'x' });
    expect(profile.jobTypes).toEqual([]);
    expect(changes[0]).toMatchObject({ fix: 'widen_types', from: 'internship', to: '' });
  });
  it('flags weekly hours that are too low for the part-time jobs on offer (advice only)', () => {
    // UK hospitality has two part-time jobs asking 12+ and 16+ hours, so 5 hours a week fits neither.
    const c = cand({ category: 'hospitality', roleKey: 'barista', jobTypes: ['part_time'], hoursPerWeek: 5, scope: 'country' });
    const f = diagnose(c, SEED_JOBS).find((x) => x.id === 'hours_low');
    expect(f).toBeDefined();
    expect(f?.fix).toBeUndefined();
  });
  it('never touches skills, experience or availability when fixing', () => {
    const c = cand({ jobTypes: ['internship'], hoursPerWeek: 5, experience: 4 });
    const findings = diagnose(c, SEED_JOBS, none);
    const { profile } = applyFixes(c, findings, { jobs: SEED_JOBS, makeBio: () => 'A'.repeat(80) });
    expect(profile.experience).toBe(4);
    expect(profile.skills).toEqual(c.skills);
    expect(profile.hoursPerWeek).toBe(5);
    expect(profile.videoUri).toBeUndefined();
  });
});

describe('demo data', () => {
  it('gives every fictional candidate valid preferences and consistent test results', () => {
    for (const c of SEED_CANDIDATES) {
      expect(c.jobTypes.length, c.id).toBeGreaterThan(0);
      if (c.jobTypes.includes('part_time')) expect(c.hoursPerWeek, c.id).toBeGreaterThan(0);
    }
    for (const r of SEED_TESTS) {
      expect(r.grade).toBe(gradeFor(r.pct));
      expect(r.passed).toBe(r.pct >= PASS_PCT);
    }
    expect(SEED_VIDEO.size).toBeGreaterThan(0);
  });
  it('gives every part-time seed job an hours range', () => {
    for (const j of SEED_JOBS.filter((x) => x.type === 'part_time')) expect(j.hours, j.id).toBeDefined();
  });
});
