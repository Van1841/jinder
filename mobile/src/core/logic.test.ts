import { describe, expect, it } from 'vitest';
import {
  SUPER_APPLIES_PER_DAY,
  annualise,
  applyFixes,
  candidateLikesBack,
  companyLikesBack,
  diagnose,
  fromAnnual,
  jobsVisibleTo,
  jobRelevance,
  rankJobs,
  median,
  shouldNudge,
  superLeft,
  workCities,
} from './logic';
import { SEED_CANDIDATES, SEED_JOBS } from './seed';
import type { CandidateProfile } from './types';

const base = (over: Partial<CandidateProfile> = {}): CandidateProfile => ({
  name: 'Test User',
  category: 'kitchen',
  roleKey: 'head_chef',
  country: 'GB',
  city: 'London',
  experience: 8,
  experienceMonths: 0,
  skills: ['menu_planning', 'food_hygiene', 'stock_control'],
  salary: 42000,
  period: 'year',
  bio: 'Head chef with eight years leading busy London kitchens, menu design and tight cost control.',
  scope: 'city',
  alsoOpenTo: [],
  jobTypes: [],
  hoursPerWeek: 0,
  ...over,
});

describe('pay maths', () => {
  it('annualises each period', () => {
    expect(annualise(10, 'hour')).toBe(20000);
    expect(annualise(2000, 'month')).toBe(24000);
    expect(annualise(30000, 'year')).toBe(30000);
  });
  it('converts back and rounds sensibly', () => {
    expect(fromAnnual(26000, 'month')).toBe(2000);
    expect(fromAnnual(26000, 'hour')).toBe(13);
    expect(fromAnnual(41234, 'year')).toBe(41000);
  });
  it('median', () => {
    expect(median([])).toBe(0);
    expect(median([3, 1, 2])).toBe(2);
    expect(median([1, 2, 3, 4])).toBe(2.5);
  });
});

describe('jobsVisibleTo', () => {
  it('city scope shows own city plus remote, same country only', () => {
    const c = base({ category: 'education', roleKey: 'tutor', country: 'IN', city: 'Pune' });
    const ids = jobsVisibleTo(c, SEED_JOBS).map((j) => j.id);
    expect(ids).toContain('sj32'); // Pune, remote
    expect(ids).not.toContain('sj30'); // Birmingham
  });
  it('several cities: jobs in any of them are visible, others are not', () => {
    const one = base({ country: 'GB', city: 'London', alsoOpenTo: ['hospitality'], category: 'kitchen' });
    const many = { ...one, moreCities: ['Manchester', 'birmingham'] };
    const cityOf = (c: CandidateProfile) => new Set(jobsVisibleTo(c, SEED_JOBS).filter((j) => !j.remote).map((j) => j.city));
    expect(cityOf(one).has('Manchester')).toBe(false);
    expect(cityOf(many).has('Manchester')).toBe(true);
    expect(cityOf(many).has('London')).toBe(true);
    expect([...cityOf(many)].every((c) => ['London', 'Manchester', 'Birmingham'].includes(c))).toBe(true);
  });
  it('workCities: main first, no blanks or repeats, old profiles without the field still work', () => {
    expect(workCities({ city: 'Pune' })).toEqual(['Pune']);
    expect(workCities({ city: ' Pune ', moreCities: ['Mumbai', 'pune', '', ' Delhi '] })).toEqual(['Pune', 'Mumbai', 'Delhi']);
    expect(workCities({ city: '', moreCities: ['Delhi'] })).toEqual(['Delhi']);
  });
  it('anywhere scope ignores country', () => {
    const c = base({ category: 'education', scope: 'anywhere' });
    expect(jobsVisibleTo(c, SEED_JOBS).length).toBe(SEED_JOBS.filter((j) => j.category === 'education').length);
  });
  it('alsoOpenTo adds categories', () => {
    const only = jobsVisibleTo(base({ scope: 'country' }), SEED_JOBS).length;
    const more = jobsVisibleTo(base({ scope: 'country', alsoOpenTo: ['hospitality'] }), SEED_JOBS).length;
    expect(more).toBeGreaterThan(only);
  });
});

describe('diagnose', () => {
  it('flags salary far above market as the main problem', () => {
    const f = diagnose(base({ salary: 70000 }), SEED_JOBS);
    const sal = f.find((x) => x.id === 'salary_high');
    expect(sal?.severity).toBe(3);
    expect(sal?.fix).toBe('set_salary');
    expect(f[0].id).toBe('salary_high'); // most severe first
  });

  it('flags a search area that is too small', () => {
    const f = diagnose(base({ category: 'hospitality', roleKey: 'waiter', country: 'ES', city: 'Seville', salary: 20000 }), SEED_JOBS);
    const loc = f.find((x) => x.id === 'location_narrow');
    expect(loc?.fix).toBe('widen_scope');
    expect(loc?.params.next).toBe('country');
  });

  it('flags a thin profile and offers a bio fix', () => {
    const f = diagnose(base({ bio: 'chef', skills: ['food_hygiene'] }), SEED_JOBS);
    const t = f.find((x) => x.id === 'thin_profile');
    expect(t?.fix).toBe('improve_bio');
    expect(t?.severity).toBe(3);
  });

  it('flags overqualification as advice with no automatic fix', () => {
    const f = diagnose(base({ country: 'IN', city: 'Mumbai', experience: 10, salary: 26000, period: 'month', scope: 'country', alsoOpenTo: ['hospitality', 'warehouse'] }), SEED_JOBS);
    const o = f.find((x) => x.id === 'overqualified');
    expect(o).toBeDefined();
    expect(o?.fix).toBeUndefined();
  });

  it('flags too little experience', () => {
    const f = diagnose(base({ experience: 0, salary: 30000, scope: 'country', alsoOpenTo: ['hospitality', 'warehouse'] }), SEED_JOBS);
    expect(f.some((x) => x.id === 'underexperienced')).toBe(true);
  });

  it('says looks_fine when nothing is wrong', () => {
    const c = base({
      category: 'tech',
      roleKey: 'software_developer',
      country: 'IN',
      city: 'Bengaluru',
      experience: 3,
      salary: 90000,
      period: 'month',
      alsoOpenTo: ['office'],
      bio: 'Frontend developer with three years building React dashboards for retail and logistics clients.',
    });
    const f = diagnose(c, SEED_JOBS);
    expect(f.map((x) => x.id)).toEqual(['looks_fine']);
  });
});

describe('applyFixes', () => {
  const makeBio = (p: CandidateProfile) => `Experienced ${p.roleKey} in ${p.city}.`;

  it('lowers an unrealistic salary toward the market, never raises it', () => {
    const p = base({ salary: 70000 });
    const { profile, changes } = applyFixes(p, diagnose(p, SEED_JOBS), { jobs: SEED_JOBS, makeBio });
    expect(profile.salary).toBeLessThan(70000);
    expect(changes.some((c) => c.fix === 'set_salary')).toBe(true);

    const cheap = base({ salary: 20000 });
    const r = applyFixes(cheap, [{ id: 'salary_high', severity: 3, fix: 'set_salary', params: {} }], { jobs: SEED_JOBS, makeBio });
    expect(r.profile.salary).toBe(20000);
  });

  it('widens scope one step at a time', () => {
    const p = base({ category: 'hospitality', country: 'ES', city: 'Seville', salary: 20000 });
    const r1 = applyFixes(p, [{ id: 'location_narrow', severity: 3, fix: 'widen_scope', params: {} }], { jobs: SEED_JOBS, makeBio });
    expect(r1.profile.scope).toBe('country');
    const r2 = applyFixes(r1.profile, [{ id: 'location_narrow', severity: 3, fix: 'widen_scope', params: {} }], { jobs: SEED_JOBS, makeBio });
    expect(r2.profile.scope).toBe('anywhere');
  });

  it('NEVER changes experience or skills (no fabricated qualifications)', () => {
    const p = base({ salary: 70000, bio: 'chef', skills: ['food_hygiene'], experience: 2, country: 'ES', city: 'Seville', category: 'hospitality' });
    const { profile } = applyFixes(p, diagnose(p, SEED_JOBS), { jobs: SEED_JOBS, makeBio });
    expect(profile.experience).toBe(2);
    expect(profile.skills).toEqual(['food_hygiene']);
  });

  it('does not mutate the input profile', () => {
    const p = base({ salary: 70000 });
    const snapshot = JSON.stringify(p);
    applyFixes(p, diagnose(p, SEED_JOBS), { jobs: SEED_JOBS, makeBio });
    expect(JSON.stringify(p)).toBe(snapshot);
  });

  it('fixing the findings actually raises demo match odds', () => {
    const p = base({ salary: 70000, bio: 'chef', skills: ['food_hygiene'] });
    const job = SEED_JOBS.find((j) => j.id === 'sj01')!;
    const before = companyLikesBack(p, job);
    const { profile } = applyFixes(p, diagnose(p, SEED_JOBS), { jobs: SEED_JOBS, makeBio: () => 'A'.repeat(80) });
    expect(companyLikesBack(profile, job)).toBeGreaterThan(before);
  });
});

describe('demo like-back odds', () => {
  const job = SEED_JOBS.find((j) => j.id === 'sj01')!;
  it('are always valid probabilities', () => {
    for (const c of SEED_CANDIDATES) {
      for (const j of SEED_JOBS) {
        const p = candidateLikesBack(c, j);
        expect(p).toBeGreaterThanOrEqual(0.02);
        expect(p).toBeLessThanOrEqual(0.92);
      }
    }
    const p = companyLikesBack(base(), job);
    expect(p).toBeGreaterThan(0);
    expect(p).toBeLessThanOrEqual(0.92);
  });
  it('drop when the candidate asks far above the pay band', () => {
    expect(companyLikesBack(base({ salary: 90000 }), job)).toBeLessThan(companyLikesBack(base({ salary: 42000 }), job));
  });
});

describe('shouldNudge', () => {
  const o = { swipeCount: 0, rightCount: 0, matchCount: 0, deckEmpty: false, lastNudgeAt: null as number | null };
  it('stays quiet early', () => expect(shouldNudge({ ...o, swipeCount: 3, rightCount: 2 })).toBe(false));
  it('speaks after 8 swipes, 3 right, no matches', () => expect(shouldNudge({ ...o, swipeCount: 8, rightCount: 3 })).toBe(true));
  it('does not speak if user is just passing on everything', () => expect(shouldNudge({ ...o, swipeCount: 12, rightCount: 0 })).toBe(false));
  it('never nags someone who has a match', () => expect(shouldNudge({ ...o, swipeCount: 20, rightCount: 10, matchCount: 1 })).toBe(false));
  it('speaks when the deck is empty', () => expect(shouldNudge({ ...o, deckEmpty: true })).toBe(true));
  it('respects the cooldown', () => {
    expect(shouldNudge({ ...o, swipeCount: 12, rightCount: 6, lastNudgeAt: 8 })).toBe(false);
    expect(shouldNudge({ ...o, swipeCount: 16, rightCount: 8, lastNudgeAt: 8 })).toBe(true);
  });
});

describe('super applies', () => {
  const noon = new Date(2026, 11, 4, 12, 0).getTime();
  it('start at 3 a day', () => {
    expect(SUPER_APPLIES_PER_DAY).toBe(3);
    expect(superLeft([], 'u1', noon)).toBe(3);
  });
  it('count down with each one used today, per person', () => {
    const log = [
      { userId: 'u1', at: noon - 3_600_000 },
      { userId: 'u1', at: noon - 7_200_000 },
      { userId: 'u2', at: noon - 1_000 },
    ];
    expect(superLeft(log, 'u1', noon)).toBe(1);
    expect(superLeft(log, 'u2', noon)).toBe(2);
  });
  it('never go below zero', () => {
    const log = [1, 2, 3, 4, 5].map((i) => ({ userId: 'u1', at: noon - i * 1000 }));
    expect(superLeft(log, 'u1', noon)).toBe(0);
  });
  it('refill the next calendar day', () => {
    const log = [1, 2, 3].map((i) => ({ userId: 'u1', at: noon - i * 1000 }));
    expect(superLeft(log, 'u1', new Date(2026, 11, 5, 0, 5).getTime())).toBe(3);
  });
});

describe('ranking jobs (nothing is hidden)', () => {
  const cook = base({ category: 'kitchen', country: 'IN', city: 'Pune', alsoOpenTo: [], jobTypes: [] });
  const jobs = [
    { ...SEED_JOBS[0], id: 'tech-remote', category: 'tech' as const, country: '', city: '', remote: true },
    { ...SEED_JOBS[0], id: 'kitchen-pune', category: 'kitchen' as const, country: 'IN', city: 'Pune', remote: false },
    { ...SEED_JOBS[0], id: 'kitchen-berlin', category: 'kitchen' as const, country: 'DE', city: 'Berlin', remote: false },
    { ...SEED_JOBS[0], id: 'office-de', category: 'office' as const, country: 'DE', city: 'Berlin', remote: false },
  ];
  it('puts the best fit first and keeps every job', () => {
    const ranked = rankJobs(cook, jobs);
    expect(ranked.map((j) => j.id)).toEqual(['kitchen-pune', 'kitchen-berlin', 'tech-remote', 'office-de']);
    expect(ranked).toHaveLength(jobs.length);
  });
  it('a job outside their category still gets a score, just lower', () => {
    expect(jobRelevance(cook, jobs[1])).toBeGreaterThan(jobRelevance(cook, jobs[0]));
    expect(jobRelevance(cook, jobs[0])).toBeGreaterThan(0);
  });
  it('keeps the incoming order between equal matches', () => {
    const same = [{ ...jobs[3], id: 'a' }, { ...jobs[3], id: 'b' }, { ...jobs[3], id: 'c' }];
    expect(rankJobs(cook, same).map((j) => j.id)).toEqual(['a', 'b', 'c']);
  });
});
