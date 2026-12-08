import { RELATED, countryInfo } from './catalog';
import type {
  CandidateProfile,
  Candidate,
  CategoryId,
  Change,
  Finding,
  Job,
  JobType,
  PayPeriod,
  Proof,
  SearchScope,
} from './types';

/* ------------------------------------------------------------------ */
/* Pay maths                                                           */
/* ------------------------------------------------------------------ */

/** Rough working hours per year (40h x 50 weeks). Good enough for comparing offers, not for payroll. */
const HOURS_PER_YEAR = 2000;

export function annualise(amount: number, period: PayPeriod): number {
  if (period === 'hour') return amount * HOURS_PER_YEAR;
  if (period === 'month') return amount * 12;
  return amount;
}

export function fromAnnual(annual: number, period: PayPeriod): number {
  const raw = period === 'hour' ? annual / HOURS_PER_YEAR : period === 'month' ? annual / 12 : annual;
  if (period === 'hour') return Math.round(raw * 10) / 10;
  return Math.round(raw / 500) * 500;
}

export function median(nums: number[]): number {
  if (!nums.length) return 0;
  const s = [...nums].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** Experience as a decimal number of years (3 years 6 months = 3.5). */
export const totalYears = (c: { experience: number; experienceMonths?: number }): number => c.experience + (c.experienceMonths ?? 0) / 12;

/* ------------------------------------------------------------------ */
/* Who sees which job                                                  */
/* ------------------------------------------------------------------ */

/** Every city a candidate would work in: the main one first, then the others, without blanks or repeats. */
export function workCities(c: Pick<CandidateProfile, 'city' | 'moreCities'>): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of [c.city, ...(c.moreCities ?? [])]) {
    const v = (raw ?? '').trim();
    if (v && !seen.has(v.toLowerCase())) {
      seen.add(v.toLowerCase());
      out.push(v);
    }
  }
  return out;
}

/** Cities that job sources spell in more than one way. */
const CITY_ALIASES: Record<string, string> = { bangalore: 'bengaluru', bombay: 'mumbai', calcutta: 'kolkata', madras: 'chennai', gurgaon: 'gurugram', 'new delhi': 'delhi', poona: 'pune', mysore: 'mysuru' };

/** "Bangalore, Karnataka" and "Bengaluru" are the same place: the part before the comma, in one spelling. */
function cityKey(city: string): string {
  const name = city.split(',')[0].trim().toLowerCase();
  return CITY_ALIASES[name] ?? name;
}

export function jobsVisibleTo(c: CandidateProfile, jobs: Job[], scope: SearchScope = c.scope): Job[] {
  const cats = new Set<CategoryId>([c.category, ...c.alsoOpenTo]);
  const types = c.jobTypes ?? [];
  return jobs.filter((j) => {
    if (!cats.has(j.category)) return false;
    if (types.length && !types.includes(j.type)) return false;
    if (scope === 'anywhere') return true;
    // Remote work open to anyone (country '') is visible wherever you search; one limited to another place is not.
    if (j.remote && j.country === '') return true;
    if (j.country !== c.country) return false;
    if (scope === 'country') return true;
    if (j.remote) return true;
    const jc = cityKey(j.city);
    return workCities(c).some((x) => cityKey(x) === jc);
  });
}

/**
 * The jobs a seeker should be shown: their own field, search area and job types. Anything picked in the filter
 * sheet replaces the profile's choice for that one thing (a picked country means the whole of that country).
 */
export function jobsForSearch(c: CandidateProfile, jobs: Job[], picked: { categories: CategoryId[]; types: JobType[]; country: string }): Job[] {
  const [category, ...alsoOpenTo] = picked.categories.length ? picked.categories : [c.category, ...c.alsoOpenTo];
  const jobTypes = picked.types.length ? picked.types : c.jobTypes;
  const area = picked.country ? { country: picked.country, scope: 'country' as const } : {};
  return jobsVisibleTo({ ...c, ...area, category, alsoOpenTo, jobTypes }, jobs);
}

/** How well a job fits this person (higher is better). Orders the deck; jobsForSearch decides what is in it. */
export function jobRelevance(c: CandidateProfile, j: Job): number {
  let s = 0;
  if (j.category === c.category) s += 40;
  else if (c.alsoOpenTo.includes(j.category)) s += 28;
  if (j.country === c.country) s += 20;
  else if (j.remote && j.country === '') s += 14;
  else if (j.remote) s += 4;
  const city = cityKey(j.city);
  if (city && workCities(c).some((x) => cityKey(x) === city)) s += 10;
  if (!(c.jobTypes ?? []).length || c.jobTypes.includes(j.type)) s += 8;
  return s;
}

/** All the jobs, best match first. Equal matches keep their incoming order (newest first from the server). */
export function rankJobs(c: CandidateProfile, jobs: Job[]): Job[] {
  return jobs
    .map((j, i) => ({ j, i, s: jobRelevance(c, j) }))
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .map((x) => x.j);
}

/** Does the candidate's weekly availability cover what the job asks? 'na' when either side is unset. */
export function hoursFit(c: Pick<CandidateProfile, 'hoursPerWeek'>, j: Pick<Job, 'hours'>): 'na' | 'ok' | 'low' {
  if (!j.hours || !c.hoursPerWeek) return 'na';
  return c.hoursPerWeek >= j.hours.min ? 'ok' : 'low';
}

/**
 * The same expected pay shown per hour, month and year, assuming full-time hours (40 h x 50 weeks).
 * Lets a candidate who thinks in hourly rates see what that means as a salary, and vice versa.
 */
export function payEquivalents(amount: number, period: PayPeriod): { hour: number; month: number; year: number } {
  const year = annualise(amount, period);
  // Exact-ish rounding for display (fromAnnual rounds coarsely because it sets a target, not a label).
  return { hour: Math.round((year / HOURS_PER_YEAR) * 10) / 10, month: Math.round(year / 12), year: Math.round(year) };
}

/* ------------------------------------------------------------------ */
/* Demo matching: how likely a fictional counterpart is to "like back" */
/* ------------------------------------------------------------------ */

/**
 * Probability that a (fictional) company swipes right on this candidate for this job.
 * Passed skill tests and a video intro raise the odds, which is the point of the Boost tab.
 */
export function companyLikesBack(c: CandidateProfile, j: Job, proof?: Proof): number {
  let p = 0.62;
  if (hoursFit(c, j) === 'low') p *= 0.3;
  if (proof?.passed.includes(j.category)) p *= 1.3;
  if (proof?.hasVideo) p *= 1.1;
  if (c.country === j.country) {
    const want = annualise(c.salary, c.period);
    const max = annualise(j.pay.max, j.pay.period);
    if (want > max * 1.25) p *= 0.1;
    else if (want > max * 1.08) p *= 0.4;
  }
  if (totalYears(c) < j.minExp) p *= j.minExp - totalYears(c) >= 2 ? 0.1 : 0.45;
  if (j.maxExp !== undefined && totalYears(c) > j.maxExp + 2) p *= 0.3;
  if (c.bio.trim().length < 40) p *= 0.65;
  if (c.skills.length < 2) p *= 0.7;
  const overlap = j.skills.filter((s) => c.skills.includes(s)).length / Math.max(1, j.skills.length);
  p *= 0.8 + overlap * 0.5;
  if (c.category !== j.category) p *= 0.6;
  return clamp(p, 0.02, 0.92);
}

/** Probability that a (fictional) candidate swipes right on a real company's job. */
export function candidateLikesBack(c: Candidate, j: Job): number {
  let p = 0.6;
  if (hoursFit(c, j) === 'low') p *= 0.3;
  if (c.jobTypes.length && !c.jobTypes.includes(j.type)) p *= 0.3;
  const want = annualise(c.salary, c.period);
  const max = annualise(j.pay.max, j.pay.period);
  if (c.country === j.country) {
    if (want > max * 1.1) p *= 0.2;
    else if (max >= want) p *= 1.15;
  } else if (!j.remote) {
    p *= 0.3;
  }
  if (c.category !== j.category) p *= 0.4;
  if (totalYears(c) < j.minExp) p *= 0.4;
  return clamp(p, 0.02, 0.92);
}

/* ------------------------------------------------------------------ */
/* ThirdWheel: diagnosis                                               */
/* ------------------------------------------------------------------ */

export function diagnose(c: CandidateProfile, jobs: Job[], proof?: Proof): Finding[] {
  const out: Finding[] = [];
  const visible = jobsVisibleTo(c, jobs);
  // Only jobs that state a salary say anything about what the market pays (real postings often do not).
  const market = jobs.filter((j) => j.category === c.category && j.country === c.country && j.pay.max > 0);
  const sym = countryInfo(c.country).symbol;

  // 1. Asking for more than the market pays
  if (market.length >= 2 && c.salary > 0) {
    const want = annualise(c.salary, c.period);
    const medMax = median(market.map((j) => annualise(j.pay.max, j.pay.period)));
    const medMid = median(market.map((j) => annualise((j.pay.min + j.pay.max) / 2, j.pay.period)));
    if (want > medMax * 1.1) {
      out.push({
        id: 'salary_high',
        severity: want > medMax * 1.4 ? 3 : 2,
        fix: 'set_salary',
        params: {
          symbol: sym,
          period: c.period,
          want: c.salary,
          market: fromAnnual(medMid, c.period),
        },
      });
    }
  }

  // 1b. Only accepting some kinds of work, and that hides most jobs
  const types = c.jobTypes ?? [];
  if (types.length > 0 && types.length < 4 && visible.length < 6) {
    const wider = jobsVisibleTo({ ...c, jobTypes: [] }, jobs);
    if (wider.length > visible.length) {
      out.push({
        id: 'types_narrow',
        severity: visible.length === 0 ? 3 : visible.length <= 2 ? 2 : 1,
        fix: 'widen_types',
        params: { types: types.join(','), now: visible.length, after: wider.length },
      });
    }
  }

  // 1c. Weekly hours too low for the part-time jobs on offer (advice only)
  if (c.hoursPerWeek > 0 && (types.length === 0 || types.includes('part_time'))) {
    const part = market.filter((j) => j.type === 'part_time' && j.hours);
    const fit = part.filter((j) => (j.hours as { min: number }).min <= c.hoursPerWeek);
    if (part.length >= 2 && fit.length / part.length < 0.5) {
      out.push({
        id: 'hours_low',
        severity: 2,
        params: { hours: c.hoursPerWeek, typical: median(part.map((j) => (j.hours as { min: number }).min)) },
      });
    }
  }

  // 1d. Nothing to prove their skills: no passed test, no video, no CV (advice only: we can't do those for them)
  if (proof) {
    const missing = { noTest: proof.passed.length === 0 ? 1 : 0, noVideo: proof.hasVideo ? 0 : 1, noResume: proof.hasResume ? 0 : 1 };
    const count = missing.noTest + missing.noVideo + missing.noResume;
    if (count > 0) out.push({ id: 'no_proof', severity: count >= 2 ? 2 : 1, params: missing });
  }

  // 2. Search area too small
  if (c.scope !== 'anywhere' && visible.length < 6) {
    const next: SearchScope = c.scope === 'city' ? 'country' : 'anywhere';
    const wider = jobsVisibleTo(c, jobs, next);
    if (wider.length > visible.length) {
      out.push({
        id: 'location_narrow',
        severity: visible.length === 0 ? 3 : visible.length <= 2 ? 2 : 1,
        fix: 'widen_scope',
        params: { city: c.city, now: visible.length, after: wider.length, next },
      });
    }
  }

  // 3. Only one kind of job selected
  if (c.alsoOpenTo.length === 0 && visible.length < 8) {
    const rel = RELATED[c.category];
    const extra = jobsVisibleTo({ ...c, alsoOpenTo: rel }, jobs).length - visible.length;
    if (extra > 0) {
      out.push({
        id: 'category_narrow',
        severity: visible.length < 4 ? 2 : 1,
        fix: 'add_related',
        params: { cats: rel.join(','), extra },
      });
    }
  }

  // 4. Profile looks empty
  const bioThin = c.bio.trim().length < 60;
  const skillsThin = c.skills.length < 3;
  if (bioThin || skillsThin) {
    out.push({
      id: 'thin_profile',
      severity: bioThin && skillsThin ? 3 : 2,
      fix: bioThin ? 'improve_bio' : undefined,
      params: { bioThin: bioThin ? 1 : 0, skillsThin: skillsThin ? 1 : 0, skills: c.skills.length },
    });
  }

  // 5. Experience mismatch (advice only: we never change experience)
  if (market.length >= 2) {
    const medMin = median(market.map((j) => j.minExp));
    const capped = market.filter((j) => j.maxExp !== undefined);
    const over = capped.filter((j) => totalYears(c) > (j.maxExp as number) + 2).length;
    if (totalYears(c) >= 5 && capped.length >= 2 && over / market.length >= 0.5) {
      out.push({
        id: 'overqualified',
        severity: 2,
        params: { exp: c.experience, typical: median(capped.map((j) => j.maxExp as number)) },
      });
    } else if (totalYears(c) + 1 < medMin) {
      out.push({ id: 'underexperienced', severity: 2, params: { exp: c.experience, needed: medMin } });
    }
  }

  if (!out.length) out.push({ id: 'looks_fine', severity: 1, params: {} });
  return out.sort((a, b) => b.severity - a.severity);
}

/* ------------------------------------------------------------------ */
/* ThirdWheel: fixes                                                   */
/* ------------------------------------------------------------------ */

export interface FixContext {
  jobs: Job[];
  /** Builds a bio from facts the user already gave us. Must not invent skills or experience. */
  makeBio: (p: CandidateProfile) => string;
}

/**
 * Applies the automatic fixes for the given findings. By design this never changes `experience`
 * or `skills`: it only adjusts preferences and wording, using facts the user already provided.
 */
export function applyFixes(
  profile: CandidateProfile,
  findings: Finding[],
  ctx: FixContext,
): { profile: CandidateProfile; changes: Change[] } {
  let p: CandidateProfile = { ...profile, alsoOpenTo: [...profile.alsoOpenTo] };
  const changes: Change[] = [];
  const fixes = new Set(findings.map((f) => f.fix).filter(Boolean));

  if (fixes.has('set_salary')) {
    const market = ctx.jobs.filter((j) => j.category === p.category && j.country === p.country && j.pay.max > 0);
    if (market.length) {
      const mid = median(market.map((j) => annualise((j.pay.min + j.pay.max) / 2, j.pay.period)));
      const target = fromAnnual(mid * 1.05, p.period);
      if (target > 0 && target < p.salary) {
        changes.push({ fix: 'set_salary', field: 'salary', from: String(p.salary), to: String(target) });
        p = { ...p, salary: target };
      }
    }
  }
  if (fixes.has('widen_types') && (p.jobTypes ?? []).length > 0) {
    changes.push({ fix: 'widen_types', field: 'jobTypes', from: p.jobTypes.join(','), to: '' });
    p = { ...p, jobTypes: [] };
  }
  if (fixes.has('widen_scope') && p.scope !== 'anywhere') {
    const next: SearchScope = p.scope === 'city' ? 'country' : 'anywhere';
    changes.push({ fix: 'widen_scope', field: 'scope', from: p.scope, to: next });
    p = { ...p, scope: next };
  }
  if (fixes.has('add_related')) {
    const add = RELATED[p.category].filter((c) => !p.alsoOpenTo.includes(c));
    if (add.length) {
      const to = [...p.alsoOpenTo, ...add];
      changes.push({ fix: 'add_related', field: 'alsoOpenTo', from: p.alsoOpenTo.join(','), to: to.join(',') });
      p = { ...p, alsoOpenTo: to };
    }
  }
  if (fixes.has('improve_bio')) {
    const bio = ctx.makeBio(p);
    if (bio && bio !== p.bio) {
      changes.push({ fix: 'improve_bio', field: 'bio', from: p.bio, to: bio });
      p = { ...p, bio };
    }
  }
  return { profile: p, changes };
}

/* ------------------------------------------------------------------ */
/* ThirdWheel: when to speak up                                        */
/* ------------------------------------------------------------------ */

export interface NudgeInput {
  swipeCount: number;
  rightCount: number;
  matchCount: number;
  deckEmpty: boolean;
  /** swipeCount at the moment we last nudged, or null if never. */
  lastNudgeAt: number | null;
}

export function shouldNudge(i: NudgeInput): boolean {
  if (i.matchCount > 0) return false;
  if (i.lastNudgeAt !== null && i.swipeCount - i.lastNudgeAt < 8) return false;
  if (i.deckEmpty) return true;
  return i.swipeCount >= 8 && i.rightCount >= 3;
}

/* ---- Super apply ---- */

/** Super applies every job seeker gets per day. */
export const SUPER_APPLIES_PER_DAY = 3;

const sameDay = (a: number, b: number) => new Date(a).toDateString() === new Date(b).toDateString();

/** How many super applies this person still has today. The day is their local calendar day, so it refills at midnight. */
export function superLeft(log: { userId: string; at: number }[], userId: string, now: number = Date.now()): number {
  const used = log.filter((e) => e.userId === userId && sameDay(e.at, now)).length;
  return Math.max(0, SUPER_APPLIES_PER_DAY - used);
}
