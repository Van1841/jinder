import { describe, expect, it } from 'vitest';
import { activeFilterCount, countriesWithJobs, matchesFilters, NO_FILTERS } from './filters';
import { jobsForSearch } from './logic';
import type { CandidateProfile, Job } from './types';

const job = (o: Partial<Job> = {}): Job =>
  ({ id: 'a', companyId: 'c', company: 'Acme Kitchens', category: 'kitchen', country: 'IN', city: 'Pune', remote: false, type: 'full_time', pay: { min: 1, max: 2, period: 'month' }, skills: [], minExp: 0, ...o }) as Job;

describe('job filters', () => {
  it('lets everything through when nothing is chosen', () => {
    expect(matchesFilters(job(), NO_FILTERS, 'Chef')).toBe(true);
    expect(activeFilterCount(NO_FILTERS)).toBe(0);
  });
  it('filters by category, type, remote and country', () => {
    expect(matchesFilters(job(), { ...NO_FILTERS, categories: ['tech'] }, 'Chef')).toBe(false);
    expect(matchesFilters(job(), { ...NO_FILTERS, categories: ['tech', 'kitchen'] }, 'Chef')).toBe(true);
    expect(matchesFilters(job(), { ...NO_FILTERS, types: ['part_time'] }, 'Chef')).toBe(false);
    expect(matchesFilters(job(), { ...NO_FILTERS, remote: true }, 'Chef')).toBe(false);
    expect(matchesFilters(job({ remote: true }), { ...NO_FILTERS, remote: true }, 'Chef')).toBe(true);
    expect(matchesFilters(job(), { ...NO_FILTERS, country: 'GB' }, 'Chef')).toBe(false);
  });
  it('searches title, company and city; every word must match', () => {
    expect(matchesFilters(job(), { ...NO_FILTERS, text: 'head chef' }, 'Head Chef')).toBe(true);
    expect(matchesFilters(job(), { ...NO_FILTERS, text: 'chef pune' }, 'Head Chef')).toBe(true);
    expect(matchesFilters(job(), { ...NO_FILTERS, text: 'chef delhi' }, 'Head Chef')).toBe(false);
    expect(matchesFilters(job(), { ...NO_FILTERS, text: '  ' }, 'x')).toBe(true);
  });
  it('counts active filters and lists countries by job count', () => {
    expect(activeFilterCount({ categories: ['tech'], types: [], remote: true, country: 'IN', text: ' ' })).toBe(3);
    const list = countriesWithJobs([job(), job(), job({ country: 'GB' }), job({ country: '' })]);
    expect(list).toEqual([{ code: 'IN', count: 2 }, { code: 'GB', count: 1 }]);
  });
});

describe('the deck follows the profile unless the filter sheet says otherwise', () => {
  const cook = { category: 'kitchen', alsoOpenTo: [], jobTypes: [], country: 'IN', city: 'Pune', scope: 'country' } as unknown as CandidateProfile;
  const all = [
    job({ id: 'in-cook', city: 'Pune, Maharashtra' }),
    job({ id: 'fr-cook', country: 'FR', city: 'Paris' }),
    job({ id: 'in-dev', category: 'tech' }),
    job({ id: 'remote-cook', country: '', remote: true }),
  ];
  const ids = (c: CandidateProfile, f = NO_FILTERS) => jobsForSearch(c, all, f).map((j) => j.id);
  it('shows only their field and country, plus remote work open to anyone', () => {
    expect(ids(cook)).toEqual(['in-cook', 'remote-cook']);
    expect(ids({ ...cook, scope: 'city' })).toEqual(['in-cook', 'remote-cook']);
  });
  it('matches a city whichever way it is spelled', () => {
    const there = jobsForSearch({ ...cook, city: 'Bengaluru', scope: 'city' }, [job({ id: 'blr', city: 'Bangalore' })], NO_FILTERS);
    expect(there.map((j) => j.id)).toEqual(['blr']);
  });
  it('lets a picked category or country replace the profile choice', () => {
    expect(ids(cook, { ...NO_FILTERS, categories: ['tech'] })).toEqual(['in-dev']);
    expect(ids(cook, { ...NO_FILTERS, country: 'FR' })).toEqual(['fr-cook', 'remote-cook']);
  });
});
