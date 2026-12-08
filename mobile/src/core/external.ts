import type { CategoryId, Job, JobType, PayPeriod } from './types';

/** One posting as our server sends it (server/src/jobs/model.ts ExternalJob). Untrusted: validated below. */
export interface ExternalJobDto {
  id: string;
  source: string;
  sourceName: string;
  url: string;
  title: string;
  company: string;
  description: string;
  country: string;
  city: string;
  remote: boolean;
  type: string;
  category: string;
  pay: { min: number; max: number; currency: string; period: string } | null;
  skills: string[];
  postedAt: number;
}

export interface ExternalSource {
  id: string;
  name: string;
  homepage: string;
  count: number;
  fetchedAt: number | null;
  error?: string;
}

export interface ExternalFeed {
  updatedAt: number | null;
  sources: ExternalSource[];
  jobs: ExternalJobDto[];
  /** How many jobs the server holds for this request (we read them in pages). */
  total?: number;
}

const TYPES: JobType[] = ['full_time', 'part_time', 'contract', 'internship'];
const PERIODS: PayPeriod[] = ['hour', 'month', 'year'];
const CATEGORIES: CategoryId[] = ['kitchen', 'hospitality', 'driving', 'trades', 'retail', 'healthcare', 'cleaning', 'security', 'education', 'office', 'tech', 'warehouse', 'beauty'];

const isStr = (v: unknown): v is string => typeof v === 'string';
const web = (u: unknown): u is string => isStr(u) && /^https?:\/\//i.test(u);

/** The fictional sample jobs that ship with the app (see config DEMO_DATA). */
export const isDemoJob = (j: Pick<Job, 'companyId'>): boolean => j.companyId === 'seed';

/** Pay is "not listed" when both numbers are 0. We never invent a salary. */
export const hasPay = (j: Pick<Job, 'pay'>): boolean => j.pay.max > 0;

/**
 * Turn a server posting into the app's Job. Returns null for anything malformed, so a bad row can never crash
 * the deck. External jobs have no company account: `companyId` is a marker that matches no user.
 */
export function toJob(d: unknown): Job | null {
  if (!d || typeof d !== 'object') return null;
  const x = d as Partial<ExternalJobDto>;
  if (!isStr(x.id) || !isStr(x.title) || !x.title.trim() || !web(x.url) || !isStr(x.source) || !isStr(x.sourceName)) return null;
  const category = CATEGORIES.includes(x.category as CategoryId) ? (x.category as CategoryId) : 'office';
  const type = TYPES.includes(x.type as JobType) ? (x.type as JobType) : 'full_time';
  const p = x.pay;
  const pay =
    p && typeof p.min === 'number' && typeof p.max === 'number' && p.max >= p.min && p.min > 0 && isStr(p.currency) && PERIODS.includes(p.period as PayPeriod)
      ? { min: p.min, max: p.max, currency: p.currency, period: p.period as PayPeriod }
      : { min: 0, max: 0, currency: 'USD', period: 'year' as PayPeriod };
  return {
    id: x.id,
    companyId: `ext:${x.source}`,
    company: isStr(x.company) && x.company.trim() ? x.company : x.sourceName,
    customTitle: x.title,
    // Kept short: the whole list is saved on the phone, and the full text is on the source's own page.
    about: isStr(x.description) ? x.description.slice(0, 500) : undefined,
    category,
    country: isStr(x.country) ? x.country : '',
    city: isStr(x.city) ? x.city : '',
    remote: x.remote === true,
    type,
    pay,
    skills: Array.isArray(x.skills) ? x.skills.filter(isStr).slice(0, 6) : [],
    minExp: 0,
    external: { source: x.source, sourceName: x.sourceName, url: x.url, postedAt: typeof x.postedAt === 'number' ? x.postedAt : 0 },
  };
}

export function toJobs(list: unknown): Job[] {
  return Array.isArray(list) ? list.map(toJob).filter((j): j is Job => j !== null) : [];
}

/** Keeps the saved copy small and drops postings older than the server keeps them. */
export const MAX_EXTERNAL = 1500;
const MAX_AGE_MS = 45 * 24 * 3_600_000;
export const pruneExternal = (jobs: Job[], now = Date.now()): Job[] =>
  jobs.filter((j) => !j.external || !j.external.postedAt || now - j.external.postedAt <= MAX_AGE_MS).slice(0, MAX_EXTERNAL);

/**
 * What to ask the server for: everything. The phone narrows it to the person's search (see jobsForSearch), so
 * there is nothing to refresh when a profile or filter changes.
 */
export function feedQuery(): { country?: string; categories: string[]; key: string } {
  return { categories: [], key: 'all' };
}

/** "2 days ago", in the person's language. Empty when the date is unknown. */
export function postedAgo(postedAt: number, lang: string, now = Date.now()): string {
  if (!postedAt) return '';
  const days = Math.max(0, Math.round((now - postedAt) / 86_400_000));
  try {
    const rtf = new Intl.RelativeTimeFormat(lang, { numeric: 'auto' });
    if (days < 1) return rtf.format(0, 'day');
    if (days < 31) return rtf.format(-days, 'day');
    return rtf.format(-Math.round(days / 30), 'month');
  } catch {
    return '';
  }
}
