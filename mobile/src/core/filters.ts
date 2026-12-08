import type { CategoryId, Job, JobType } from './types';

/** What a job seeker narrows the deck down to. Every empty field means "any". */
export interface JobFilters {
  categories: CategoryId[];
  types: JobType[];
  /** Only jobs that can be done remotely. */
  remote: boolean;
  /** Two-letter country code, or '' for any. */
  country: string;
  /** Words to look for in the title, company and city. */
  text: string;
}

export const NO_FILTERS: JobFilters = { categories: [], types: [], remote: false, country: '', text: '' };

export function activeFilterCount(f: JobFilters): number {
  return (f.categories.length ? 1 : 0) + (f.types.length ? 1 : 0) + (f.remote ? 1 : 0) + (f.country ? 1 : 0) + (f.text.trim() ? 1 : 0);
}

/** `title` is the job's title in the person's language (roles are stored as keys). */
export function matchesFilters(j: Job, f: JobFilters, title: string): boolean {
  if (f.categories.length && !f.categories.includes(j.category)) return false;
  if (f.types.length && !f.types.includes(j.type)) return false;
  if (f.remote && !j.remote) return false;
  if (f.country && j.country !== f.country) return false;
  const words = f.text.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length) {
    const hay = `${title} ${j.company} ${j.city}`.toLowerCase();
    if (!words.every((w) => hay.includes(w))) return false;
  }
  return true;
}

/** Countries that have jobs, most jobs first, so the picker only offers places with something to show. */
export function countriesWithJobs(jobs: Job[], max = 14): { code: string; count: number }[] {
  const n = new Map<string, number>();
  for (const j of jobs) if (/^[A-Z]{2}$/.test(j.country)) n.set(j.country, (n.get(j.country) ?? 0) + 1);
  return [...n].map(([code, count]) => ({ code, count })).sort((a, b) => b.count - a.count || a.code.localeCompare(b.code)).slice(0, max);
}
