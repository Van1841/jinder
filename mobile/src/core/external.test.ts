import { describe, expect, it } from 'vitest';
import { MAX_EXTERNAL, feedQuery, hasPay, postedAgo, pruneExternal, toJob, toJobs } from './external';
import { diagnose, jobsVisibleTo } from './logic';
import { SEED_JOBS } from './seed';
import type { CandidateProfile, Job } from './types';

const dto = (over: Record<string, unknown> = {}) => ({
  id: 'remotive:1',
  source: 'remotive',
  sourceName: 'Remotive',
  url: 'https://remotive.com/remote-jobs/x-1',
  title: 'Full-Stack Developer',
  company: 'Fluence',
  description: 'Build things',
  country: '',
  city: '',
  remote: true,
  type: 'contract',
  category: 'tech',
  pay: { min: 3500, max: 5000, currency: 'USD', period: 'month' },
  skills: ['api', 'AWS'],
  postedAt: Date.now(),
  ...over,
});

const me: CandidateProfile = {
  name: 'A',
  category: 'tech',
  country: 'IN',
  city: 'Pune',
  experience: 2,
  experienceMonths: 0,
  skills: [],
  salary: 0,
  period: 'year',
  bio: '',
  scope: 'city',
  alsoOpenTo: [],
  jobTypes: [],
  hoursPerWeek: 0,
};

describe('toJob', () => {
  it('turns a server posting into a Job that remembers where it came from', () => {
    const j = toJob(dto())!;
    expect(j).toMatchObject({ id: 'remotive:1', customTitle: 'Full-Stack Developer', company: 'Fluence', category: 'tech', type: 'contract', remote: true, minExp: 0 });
    expect(j.external).toMatchObject({ source: 'remotive', sourceName: 'Remotive', url: 'https://remotive.com/remote-jobs/x-1' });
    expect(j.pay).toEqual({ min: 3500, max: 5000, currency: 'USD', period: 'month' });
    expect(j.companyId.startsWith('ext:')).toBe(true); // matches no real user
  });
  it('shows "pay not listed" instead of inventing a salary', () => {
    expect(hasPay(toJob(dto({ pay: null }))!)).toBe(false);
    expect(hasPay(toJob(dto({ pay: { min: 0, max: 0, currency: 'USD', period: 'year' } }))!)).toBe(false);
    expect(hasPay(toJob(dto({ pay: { min: 5, max: 1, currency: 'USD', period: 'year' } }))!)).toBe(false); // nonsense range
    expect(hasPay(toJob(dto({ pay: { min: 1, max: 2, currency: 'USD', period: 'fortnight' } }))!)).toBe(false);
    expect(hasPay(toJob(dto())!)).toBe(true);
    expect(hasPay(SEED_JOBS[0])).toBe(true);
  });
  it('rejects malformed rows and unsafe links instead of crashing', () => {
    for (const bad of [null, 5, 'x', {}, dto({ id: 3 }), dto({ title: '  ' }), dto({ url: 'javascript:alert(1)' }), dto({ url: 'file:///etc/passwd' }), dto({ source: undefined })]) {
      expect(toJob(bad), JSON.stringify(bad)).toBeNull();
    }
    expect(toJobs('nope')).toEqual([]);
    expect(toJobs([dto(), { junk: 1 }, dto({ id: 'remotive:2' })])).toHaveLength(2);
  });
  it('falls back to safe defaults for unknown category and type', () => {
    expect(toJob(dto({ category: 'astronaut', type: 'forever' }))).toMatchObject({ category: 'office', type: 'full_time' });
  });
  it('uses the source name when the company is missing', () => {
    expect(toJob(dto({ company: ' ' }))!.company).toBe('Remotive');
  });
});

describe('what the person sees', () => {
  const worldwide = toJob(dto())!;
  const usOnly = toJob(dto({ id: 'r:us', country: 'US' }))!;
  const europe = toJob(dto({ id: 'r:eu', country: 'XX', city: 'Europe' }))!;
  const india = toJob(dto({ id: 'r:in', country: 'IN', city: 'Pune', remote: false }))!;
  const otherCity = toJob(dto({ id: 'r:blr', country: 'IN', city: 'Bengaluru', remote: false }))!;
  const all: Job[] = [worldwide, usOnly, europe, india, otherCity];
  const ids = (scope: 'city' | 'country' | 'anywhere') => jobsVisibleTo({ ...me, scope }, all).map((j) => j.id);

  it('remote work open to anyone is visible in every search; one limited to another place is not', () => {
    expect(ids('city')).toEqual(['remotive:1', 'r:in']);
    expect(ids('country')).toEqual(['remotive:1', 'r:in', 'r:blr']);
  });
  it('everything is visible when searching anywhere', () => expect(ids('anywhere')).toHaveLength(5));
  it('postings without a stated salary do not skew the salary advice', () => {
    const noPay = (n: number): Job[] => Array.from({ length: n }, (_, i) => toJob(dto({ id: `n${i}`, country: 'IN', remote: false, city: 'Pune', pay: null }))!);
    const hungry = { ...me, salary: 100000, period: 'year' as const };
    expect(diagnose(hungry, noPay(8)).some((f) => f.id === 'salary_high')).toBe(false);
  });
});

describe('saved copy and search', () => {
  it('drops very old postings and caps the size', () => {
    const now = Date.now();
    const old = toJob(dto({ id: 'old', postedAt: now - 60 * 86_400_000 }))!;
    const fresh = toJob(dto({ id: 'fresh', postedAt: now - 86_400_000 }))!;
    expect(pruneExternal([old, fresh], now).map((j) => j.id)).toEqual(['fresh']);
    const many = Array.from({ length: MAX_EXTERNAL + 50 }, (_, i) => toJob(dto({ id: `j${i}` }))!);
    expect(pruneExternal(many)).toHaveLength(MAX_EXTERNAL);
  });
  it('asks the server for everything, whatever the profile, so nobody gets an empty deck for their category', () => {
    expect(feedQuery()).toEqual({ categories: [], key: 'all' });
  });
  it('keeps the saved description short', () => {
    expect(toJob(dto({ description: 'x'.repeat(2000) }))!.about).toHaveLength(500);
  });
});

describe('postedAgo', () => {
  const now = Date.parse('2026-12-03T10:00:00Z');
  it('says how long ago, and nothing when the date is unknown', () => {
    expect(postedAgo(now - 2 * 86_400_000, 'en', now)).toBe('2 days ago');
    expect(postedAgo(now, 'en', now)).toBe('today');
    expect(postedAgo(0, 'en', now)).toBe('');
    expect(postedAgo(now - 5 * 86_400_000, 'not a lang!', now)).toBe('');
  });
});

describe('real vs demo', () => {
  it('tells the fictional sample jobs from real ones', async () => {
    const { isDemoJob } = await import('./external');
    expect(isDemoJob(SEED_JOBS[0])).toBe(true);
    expect(isDemoJob(toJob(dto())!)).toBe(false);
    expect(isDemoJob({ companyId: 'a1b2c3d4-real-user' })).toBe(false);
  });
});
