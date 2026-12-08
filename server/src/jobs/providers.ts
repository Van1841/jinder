import {
  CURRENCY_BY_COUNTRY,
  clean,
  countryFromText,
  htmlToText,
  inferCategory,
  inferType,
  parseSalary,
  payFromYearly,
  remoteWhere,
  safeUrl,
  tagsToSkills,
  toMillis,
  UNKNOWN_REGION,
  type CategoryId,
  type ExternalJob,
  type ExternalPay,
  type JobType,
} from './model.js';

/**
 * One adapter per job source. Each only asks that source for its newest postings and converts them to
 * ExternalJob. Nothing here runs per phone: sync.ts calls these on a timer and the app reads our cache.
 *
 * Only sources that allow this are used. Naukri, Indeed, Wellfound and LinkedIn have no public job API and
 * forbid scraping, so they are deliberately absent (see README).
 */

export interface Provider {
  id: string;
  name: string;
  /** Home page, shown as the attribution link. */
  homepage: string;
  /** How often we may ask. Never lower this without checking the source's terms. */
  intervalMs: number;
  load: (fetchFn: typeof fetch, now: number) => Promise<ExternalJob[]>;
}

const HOUR = 3_600_000;
const UA = 'JinderJobs/0.1 (job aggregator; server-side cache)';

async function getJson(fetchFn: typeof fetch, url: string, init: RequestInit = {}): Promise<unknown> {
  const res = await fetchFn(url, { ...init, headers: { 'User-Agent': UA, Accept: 'application/json', ...(init.headers as Record<string, string> | undefined) }, signal: AbortSignal.timeout(30_000) });
  // Never put `url` in an error: some contain API keys and errors get logged.
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const str = (v: unknown) => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '');

/* --------------------------------- Remotive --------------------------------- */

const REMOTIVE_CATEGORY: Record<string, CategoryId> = {
  'software development': 'tech',
  'devops / sysadmin': 'tech',
  data: 'tech',
  qa: 'tech',
  product: 'tech',
  design: 'tech',
  'sales / business': 'retail',
  'customer service': 'office',
  marketing: 'office',
  'finance / legal': 'office',
  'human resources': 'office',
  'project management': 'office',
  writing: 'office',
};

export function mapRemotive(raw: unknown, now: number): ExternalJob[] {
  const out: ExternalJob[] = [];
  for (const r of arr(obj(raw).jobs).map(obj)) {
    const url = safeUrl(r.url);
    const title = clean(r.title, 140);
    const id = str(r.id);
    if (!url || !title || !id) continue;
    const where = remoteWhere(str(r.candidate_required_location));
    const jt = str(r.job_type).toLowerCase();
    out.push({
      id: `remotive:${id}`,
      source: 'remotive',
      sourceName: 'Remotive',
      url,
      title,
      company: clean(r.company_name, 80) || 'Company',
      description: htmlToText(r.description),
      country: where.country,
      city: where.label,
      remote: true,
      type: jt === 'part_time' ? 'part_time' : jt === 'internship' ? 'internship' : jt === 'contract' || jt === 'freelance' ? 'contract' : 'full_time',
      category: inferCategory(title, REMOTIVE_CATEGORY[str(r.category).toLowerCase()]),
      pay: parseSalary(r.salary),
      skills: tagsToSkills(r.tags),
      postedAt: toMillis(r.publication_date, now),
    });
  }
  return out;
}

export const remotive: Provider = {
  id: 'remotive',
  name: 'Remotive',
  homepage: 'https://remotive.com',
  // Remotive asks for at most about 4 requests a day.
  intervalMs: 6 * HOUR,
  load: async (f, now) => mapRemotive(await getJson(f, 'https://remotive.com/api/remote-jobs'), now),
};

/* --------------------------------- Arbeitnow --------------------------------- */

export function mapArbeitnow(raw: unknown, now: number): ExternalJob[] {
  const out: ExternalJob[] = [];
  for (const r of arr(obj(raw).data).map(obj)) {
    const url = safeUrl(r.url);
    const title = clean(r.title, 140);
    const id = str(r.slug);
    if (!url || !title || !id) continue;
    const remote = r.remote === true;
    const types = arr(r.job_types).map(str);
    out.push({
      id: `arbeitnow:${id}`,
      source: 'arbeitnow',
      sourceName: 'Arbeitnow',
      url,
      title,
      company: clean(r.company_name, 80) || 'Company',
      description: htmlToText(r.description),
      // Arbeitnow is a German job board, but not every posting is in Germany: trust a country named in the location,
      // and do not guess when there is no location at all. A bare foreign city still reads as Germany.
      country: countryFromText(str(r.location)) ?? (clean(r.location) ? 'DE' : UNKNOWN_REGION),
      city: clean(r.location, 60),
      remote,
      type: inferType(types, title) as JobType,
      category: inferCategory(title, undefined),
      pay: null,
      skills: tagsToSkills(r.tags),
      postedAt: toMillis(r.created_at, now),
    });
  }
  return out;
}

export function arbeitnow(pages = 2): Provider {
  return {
    id: 'arbeitnow',
    name: 'Arbeitnow',
    homepage: 'https://www.arbeitnow.com',
    intervalMs: 3 * HOUR, // they refresh hourly; we need far less
    load: async (f, now) => {
      const all: ExternalJob[] = [];
      for (let p = 1; p <= pages; p++) {
        const got = mapArbeitnow(await getJson(f, `https://www.arbeitnow.com/api/job-board-api?page=${p}`), now);
        all.push(...got);
        if (got.length < 100) break;
      }
      return all;
    },
  };
}

/* --------------------------------- RemoteOK --------------------------------- */

/** Remote OK tags describe the work well; the job title alone often does not. */
function remoteOkHint(tags: string[]): CategoryId {
  const t = tags.map((x) => x.toLowerCase());
  if (t.some((x) => /dev|engineer|software|code|\bjs\b|python|react|cloud|backend|front|data|\bai\b|\bml\b|ops|security|web|mobile|java|ruby|golang|rust|php|typescript|node|design/.test(x))) return 'tech';
  if (t.some((x) => /sales|account/.test(x))) return 'retail';
  return 'office';
}

export function mapRemoteOk(raw: unknown, now: number): ExternalJob[] {
  const out: ExternalJob[] = [];
  for (const r of arr(raw).map(obj)) {
    // The first element is a legal notice, not a job.
    const url = safeUrl(r.url);
    const title = clean(r.position, 140);
    const id = str(r.id);
    if (!url || !title || !id) continue;
    const where = remoteWhere(str(r.location));
    const tags = arr(r.tags).map(str);
    out.push({
      id: `remoteok:${id}`,
      source: 'remoteok',
      sourceName: 'Remote OK',
      url, // the listing page on remoteok.com: they require linking back to it
      title,
      company: clean(r.company, 80) || 'Company',
      description: htmlToText(r.description),
      country: where.country,
      city: where.label,
      remote: true,
      type: inferType(title),
      category: inferCategory(title, remoteOkHint(tags)),
      pay: payFromYearly(r.salary_min, r.salary_max, 'USD'),
      skills: tagsToSkills(tags),
      postedAt: toMillis(r.epoch ?? r.date, now),
    });
  }
  return out;
}

export const remoteOk: Provider = {
  id: 'remoteok',
  name: 'Remote OK',
  homepage: 'https://remoteok.com',
  intervalMs: 6 * HOUR,
  load: async (f, now) => mapRemoteOk(await getJson(f, 'https://remoteok.com/api'), now),
};

/* ---------------------------------- Adzuna ---------------------------------- */

/** Adzuna's own category tags -> ours. Only used when the title gives no clue. Tags other than it/sales/accounting are from memory. */
const ADZUNA_CATEGORY: Record<string, CategoryId> = {
  'it-jobs': 'tech',
  'sales-jobs': 'retail',
  'retail-jobs': 'retail',
  'hospitality-catering-jobs': 'hospitality',
  'healthcare-nursing-jobs': 'healthcare',
  'teaching-jobs': 'education',
  'trade-construction-jobs': 'trades',
  'logistics-warehouse-jobs': 'warehouse',
  'manufacturing-jobs': 'warehouse',
  'domestic-help-cleaning-jobs': 'cleaning',
  'maintenance-jobs': 'trades',
  'engineering-jobs': 'trades',
};

export function mapAdzuna(raw: unknown, country: string, now: number): ExternalJob[] {
  const out: ExternalJob[] = [];
  const currency = CURRENCY_BY_COUNTRY[country] ?? '';
  for (const r of arr(obj(raw).results).map(obj)) {
    const url = safeUrl(r.redirect_url);
    const title = clean(r.title, 140);
    const id = str(r.id);
    if (!url || !title || !id) continue;
    const loc = obj(r.location);
    const area = arr(loc.area).map(str).filter(Boolean);
    const city = clean(area.length > 1 ? area[area.length - 1] : str(loc.display_name), 60);
    // salary_is_predicted: Adzuna's own estimate, not what the employer offers. We do not show estimates as pay.
    const predicted = r.salary_is_predicted === 1 || r.salary_is_predicted === '1' || r.salary_is_predicted === true;
    out.push({
      id: `adzuna:${country}:${id}`,
      source: 'adzuna',
      sourceName: 'Adzuna',
      url,
      title,
      company: clean(obj(r.company).display_name, 80) || 'Company',
      description: htmlToText(r.description),
      country,
      city,
      remote: /\bremote\b/i.test(title),
      type: inferType(str(r.contract_time), str(r.contract_type), title),
      category: inferCategory(title, ADZUNA_CATEGORY[str(obj(r.category).tag)]),
      pay: predicted || !currency ? null : payFromYearly(r.salary_min, r.salary_max, currency),
      skills: [],
      postedAt: toMillis(r.created, now),
    });
  }
  return out;
}

export function adzuna(opts: { appId: string; appKey: string; countries: string[]; pages: number }): Provider {
  return {
    id: 'adzuna',
    name: 'Adzuna',
    homepage: 'https://www.adzuna.com',
    // Countries x pages calls per sync: the default 4 x 2 = 8 calls, 12 times a day = 96 a day. Adzuna's free quota
    // was not verified, so if you raise countries or pages, raise this interval with them.
    intervalMs: 2 * HOUR,
    load: async (f, now) => {
      const all: ExternalJob[] = [];
      let lastError: unknown;
      for (const c of opts.countries) {
        for (let page = 1; page <= opts.pages; page++) {
          const q = new URLSearchParams({ app_id: opts.appId, app_key: opts.appKey, results_per_page: '50', sort_by: 'date', 'content-type': 'application/json' });
          try {
            all.push(...mapAdzuna(await getJson(f, `https://api.adzuna.com/v1/api/jobs/${c.toLowerCase()}/search/${page}?${q}`), c.toUpperCase(), now));
          } catch (e) {
            lastError = e; // one unsupported or failing country must not stop the others
            break;
          }
        }
      }
      if (!all.length && lastError) throw lastError;
      return all;
    },
  };
}

/* ---------------------------------- Jooble ---------------------------------- */

/** Ads in French, German, Dutch or Italian turn up under Indian city names. They are not jobs in India. */
const FOREIGN_AD_RE = /\((h\/f|f\/h|m\/w\/d|w\/m\/d|m\/f\/d|m\/v)\)|(?<!\p{L})(und|für|vous|nous|avec|een|voor|wij|jij|vacature|azienda|della)(?!\p{L})/iu;

/** Jooble searches one country's site per key. Request and response shape checked with an India key on 8 Dec 2026. */
export function mapJooble(raw: unknown, location: string, now: number): ExternalJob[] {
  const out: ExternalJob[] = [];
  const country = (location && remoteWhere(location).country) || '';
  for (const r of arr(obj(raw).jobs).map(obj)) {
    const url = safeUrl(r.link);
    const title = clean(r.title, 140);
    const id = str(r.id) || url;
    if (!url || !title || !id) continue;
    if (country === 'IN' && FOREIGN_AD_RE.test(`${title} ${str(r.snippet)}`)) continue;
    // "Beautician / Qatar" is a job abroad even when listed under India. ("Join us" is not the US.)
    const named = countryFromText(title.replace(/\b[Uu]s\b/g, ''));
    out.push({
      id: `jooble:${id}`,
      source: 'jooble',
      sourceName: 'Jooble',
      url,
      title,
      company: clean(r.company, 80) || 'Company',
      description: htmlToText(r.snippet),
      country: named ?? country,
      city: clean(r.location, 60).replace(/\bKolkatta\b/g, 'Kolkata'),
      remote: /\bremote\b/i.test(`${title} ${str(r.location)}`),
      type: inferType(str(r.type), title),
      category: inferCategory(title, undefined),
      pay: parseSalary(str(r.salary)),
      skills: [],
      postedAt: toMillis(r.updated, now),
    });
  }
  return out;
}

/** One search per category, because a blank search returns mostly office and sales work. */
const JOOBLE_SEARCHES = ['cook', 'waiter', 'driver', 'electrician', 'sales', 'nurse', 'housekeeping', 'security guard', 'teacher', 'data entry', 'software developer', 'warehouse', 'beautician'];

export function jooble(opts: { key: string }): Provider {
  return {
    id: 'jooble',
    name: 'Jooble',
    homepage: 'https://in.jooble.org',
    // 13 calls a sync, 4 syncs a day = 52. The key allows 100 a day.
    intervalMs: 6 * HOUR,
    load: async (f, now) => {
      const all: ExternalJob[] = [];
      for (const keywords of JOOBLE_SEARCHES) {
        try {
          const raw = await getJson(f, `https://in.jooble.org/api/${encodeURIComponent(opts.key)}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ keywords, location: 'India', page: 1 }) });
          all.push(...mapJooble(raw, 'India', now));
        } catch (e) {
          if (!all.length) throw e; // a bad key or used-up limit: do not spend 12 more calls finding out
          break;
        }
      }
      return all;
    },
  };
}

/* --------------------------------- Jobicy --------------------------------- */

const JOBICY_CATEGORY: [RegExp, CategoryId][] = [
  [/software|devops|infrastructure|cyber|data|web, ui|design|technical support|engineering|product/i, 'tech'],
  [/health|medical/i, 'healthcare'],
  [/education|teach/i, 'education'],
  [/sales|marketing|business development|retail/i, 'retail'],
];

/** One region ("USA", "Germany") restricts the job; several regions or a region we cannot map are kept apart. */
function jobicyWhere(geo: string): { country: string; label: string } {
  const parts = geo.split(',').map((x) => clean(x, 40)).filter(Boolean);
  if (parts.length <= 1) return remoteWhere(parts[0] ?? '');
  if (parts.some((x) => /anywhere|worldwide/i.test(x))) return { country: '', label: '' };
  return { country: UNKNOWN_REGION, label: parts.join(', ').slice(0, 60) };
}

export function mapJobicy(raw: unknown, now: number): ExternalJob[] {
  const out: ExternalJob[] = [];
  for (const r of arr(obj(raw).jobs).map(obj)) {
    // The free feed's url is the listing on jobicy.com, which is what their terms say apply buttons must open.
    const url = safeUrl(r.url);
    const title = clean(r.jobTitle, 140);
    const id = str(r.id);
    if (!url || !title || !id) continue;
    const where = jobicyWhere(str(r.jobGeo));
    const industry = arr(r.jobIndustry).map(str).join(' ');
    const slugs = arr(r.jobTypeSlugs).map(str);
    const hint = JOBICY_CATEGORY.find(([re]) => re.test(industry))?.[1] ?? 'office';
    const period = str(r.salaryPeriod);
    const lo = Number(r.salaryMin);
    const hi = Number(r.salaryMax);
    const currency = str(r.salaryCurrency).toUpperCase().slice(0, 3);
    let pay: ExternalPay | null = null;
    if (currency && hi >= lo && lo > 0) {
      if (period === 'yearly') pay = payFromYearly(lo, hi, currency);
      else if (period === 'monthly' && lo >= 100) pay = { min: Math.round(lo), max: Math.round(hi), currency, period: 'month' };
      else if (period === 'hourly' && lo >= 1) pay = { min: Math.round(lo), max: Math.round(hi), currency, period: 'hour' };
    }
    out.push({
      id: `jobicy:${id}`,
      source: 'jobicy',
      sourceName: 'Jobicy',
      url,
      title,
      company: clean(r.companyName, 80) || 'Company',
      description: htmlToText(r.jobDescription || r.jobExcerpt),
      country: where.country,
      city: where.label,
      remote: true,
      type: slugs.includes('part-time') ? 'part_time' : slugs.includes('contract') ? 'contract' : slugs.includes('internship') ? 'internship' : 'full_time',
      category: inferCategory(title, hint),
      pay,
      skills: [],
      postedAt: toMillis(r.pubDate, now),
    });
  }
  return out;
}

export const jobicy: Provider = {
  id: 'jobicy',
  name: 'Jobicy',
  homepage: 'https://jobicy.com',
  // Their terms allow caching and showing listings if Jobicy is credited and the apply link goes to their page.
  // The feed holds only the last 7 days, so a few times a day is plenty.
  intervalMs: 3 * HOUR,
  load: async (f, now) => mapJobicy(await getJson(f, 'https://jobicy.com/api/jobs?count=100'), now),
};

/* ------------------------------ We Work Remotely ------------------------------ */

/** Pulls the text of <tag> out of one RSS <item>. Handles CDATA and the five basic XML entities. */
function xmlTag(item: string, tag: string): string {
  const m = item.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'i'));
  if (!m) return '';
  const raw = m[1].replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, '$1');
  return raw.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&');
}

const WWR_CATEGORY: [RegExp, CategoryId][] = [
  [/programming|devops|sysadmin|design|product|data/i, 'tech'],
  [/sales|marketing/i, 'retail'],
  [/support|management|finance|legal|human|admin/i, 'office'],
];

export function mapWeWorkRemotely(xml: unknown, now: number): ExternalJob[] {
  if (typeof xml !== 'string') return [];
  const out: ExternalJob[] = [];
  for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const item = m[1];
    const url = safeUrl(xmlTag(item, 'link').trim() || xmlTag(item, 'guid').trim());
    const full = clean(xmlTag(item, 'title'), 200);
    if (!url || !full) continue;
    // "Company: Job title"
    const colon = full.indexOf(': ');
    const company = colon > 0 ? clean(full.slice(0, colon), 80) : 'Company';
    const title = clean(colon > 0 ? full.slice(colon + 2) : full, 140);
    const category = xmlTag(item, 'category');
    const hint = WWR_CATEGORY.find(([re]) => re.test(category))?.[1] ?? 'office';
    const where = remoteWhere(clean(xmlTag(item, 'region'), 60) || clean(xmlTag(item, 'country'), 60));
    const type = xmlTag(item, 'type');
    out.push({
      id: `wwr:${url.replace(/^https?:\/\/(www\.)?weworkremotely\.com\//, '').replace(/[^a-z0-9]+/gi, '-').slice(0, 100)}`,
      source: 'weworkremotely',
      sourceName: 'We Work Remotely',
      url,
      title,
      company,
      description: htmlToText(xmlTag(item, 'description')),
      country: where.country,
      city: where.label,
      remote: true,
      type: /part/i.test(type) ? 'part_time' : /contract|freelance/i.test(type) ? 'contract' : /intern/i.test(type) ? 'internship' : 'full_time',
      category: inferCategory(title, hint),
      pay: null,
      skills: [],
      postedAt: toMillis(xmlTag(item, 'pubDate'), now),
    });
  }
  return out;
}

export const weWorkRemotely: Provider = {
  id: 'weworkremotely',
  name: 'We Work Remotely',
  homepage: 'https://weworkremotely.com',
  // Their public RSS feed, the newest ~100 remote jobs. Credit them and link to the listing (the feed's own link).
  intervalMs: 6 * HOUR,
  load: async (f, now) => {
    const res = await f('https://weworkremotely.com/remote-jobs.rss', { headers: { 'User-Agent': UA, Accept: 'application/rss+xml, application/xml' }, signal: AbortSignal.timeout(30_000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return mapWeWorkRemotely(await res.text(), now);
  },
};

/* ------------------------------ Working Nomads ------------------------------ */

export function mapWorkingNomads(raw: unknown, now: number): ExternalJob[] {
  const out: ExternalJob[] = [];
  for (const r of arr(raw).map(obj)) {
    const url = safeUrl(r.url);
    const title = clean(r.title, 140);
    const id = str(r.url).match(/\/job\/go\/(\d+)/)?.[1];
    if (!url || !title || !id) continue;
    const category = str(r.category_name);
    const hint: CategoryId = /development|devops|data|design|product|it |sysadmin/i.test(category) ? 'tech' : /sales|marketing/i.test(category) ? 'retail' : 'office';
    const where = remoteWhere(clean(r.location, 60));
    out.push({
      id: `workingnomads:${id}`,
      source: 'workingnomads',
      sourceName: 'Working Nomads',
      url,
      title,
      company: clean(r.company_name, 80) || 'Company',
      description: htmlToText(r.description),
      country: where.country,
      city: where.label,
      remote: true,
      type: inferType(title, str(r.tags)),
      category: inferCategory(title, hint),
      pay: null,
      skills: tagsToSkills(typeof r.tags === 'string' ? r.tags.split(',') : r.tags),
      postedAt: toMillis(r.pub_date, now),
    });
  }
  return out;
}

export const workingNomads: Provider = {
  id: 'workingnomads',
  name: 'Working Nomads',
  homepage: 'https://www.workingnomads.com',
  // Their open JSON feed of current remote jobs. Credit them and keep the link to their listing.
  intervalMs: 6 * HOUR,
  load: async (f, now) => mapWorkingNomads(await getJson(f, 'https://www.workingnomads.com/api/exposed_jobs/'), now),
};

/* ------------------------------ Himalayas (free, no key) ------------------------------ */

export function mapHimalayas(raw: unknown, now: number): ExternalJob[] {
  const out: ExternalJob[] = [];
  for (const r of arr(obj(raw).jobs).map(obj)) {
    const url = safeUrl(r.applicationLink) ?? safeUrl(r.guid);
    const title = clean(r.title, 140);
    const id = str(r.guid) || url;
    if (!url || !title || !id) continue;
    const where = jobicyWhere(arr(r.locationRestrictions).map(str).join(','));
    const lo = Number(r.minSalary);
    const hi = Number(r.maxSalary) || lo;
    const currency = str(r.currency).toUpperCase().slice(0, 3);
    const pay: ExternalPay | null = currency && lo > 0 && hi >= lo && str(r.salaryPeriod).toLowerCase().startsWith('year') ? payFromYearly(lo, hi, currency) : null;
    const type = str(r.employmentType).toLowerCase();
    const posted = Number(r.pubDate);
    out.push({
      id: `himalayas:${id}`,
      source: 'himalayas',
      sourceName: 'Himalayas',
      url,
      title,
      company: clean(r.companyName, 80) || 'Company',
      description: htmlToText(r.description || r.excerpt),
      country: where.country,
      city: where.label,
      remote: true,
      type: type.includes('part') ? 'part_time' : type.includes('contract') ? 'contract' : type.includes('intern') ? 'internship' : 'full_time',
      category: inferCategory(title),
      pay,
      skills: [],
      postedAt: posted > 0 ? (posted < 1e12 ? posted * 1000 : posted) : now,
    });
  }
  return out;
}

export const himalayas: Provider = {
  id: 'himalayas',
  name: 'Himalayas',
  homepage: 'https://himalayas.app',
  // Public API: 20 jobs per request. We take the newest ones, politely, and link back to their listing.
  intervalMs: 6 * HOUR,
  load: async (f, now) => {
    const out: ExternalJob[] = [];
    for (let page = 0; page < 20; page++) {
      try {
        out.push(...mapHimalayas(await getJson(f, `https://himalayas.app/jobs/api?limit=20&offset=${page * 20}`), now));
      } catch (e) {
        if (page === 0) throw e;
        break; // rate limited part way: keep what we have
      }
      await new Promise((r) => setTimeout(r, 400));
    }
    return out;
  },
};

/* ------------------------------ Reed (UK, free key) ------------------------------ */

/** Reed dates look like "04/12/2026". */
const reedDate = (v: unknown, fallback: number): number => {
  const m = str(v).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  return m ? Date.UTC(Number(m[3]), Number(m[2]) - 1, Number(m[1])) : fallback;
};

export function mapReed(raw: unknown, now: number): ExternalJob[] {
  const out: ExternalJob[] = [];
  for (const r of arr(obj(raw).results).map(obj)) {
    const url = safeUrl(r.jobUrl);
    const title = clean(r.jobTitle, 140);
    const id = str(r.jobId);
    if (!url || !title || !id) continue;
    const lo = Number(r.minimumSalary);
    const hi = Number(r.maximumSalary) || lo;
    const currency = str(r.currency).toUpperCase().slice(0, 3) || 'GBP';
    let pay: ExternalPay | null = null;
    if (lo > 0 && hi >= lo) pay = hi <= 200 ? { min: Math.round(lo), max: Math.round(hi), currency, period: 'hour' } : payFromYearly(lo, hi, currency);
    const text = `${title} ${str(r.jobDescription)}`;
    out.push({
      id: `reed:${id}`,
      source: 'reed',
      sourceName: 'Reed',
      url,
      title,
      company: clean(r.employerName, 80) || 'Company',
      description: htmlToText(r.jobDescription),
      country: 'GB',
      city: clean(r.locationName, 60),
      remote: /\bremote\b/i.test(text),
      type: inferType(title, str(r.jobDescription)),
      category: inferCategory(title),
      pay,
      skills: [],
      postedAt: reedDate(r.date, now),
    });
  }
  return out;
}

export function reed(opts: { apiKey: string; pages: number }): Provider {
  return {
    id: 'reed',
    name: 'Reed',
    homepage: 'https://www.reed.co.uk',
    intervalMs: 3 * HOUR,
    load: async (f, now) => {
      const auth = `Basic ${Buffer.from(`${opts.apiKey}:`).toString('base64')}`;
      const out: ExternalJob[] = [];
      for (let p = 0; p < opts.pages; p++) {
        const page = mapReed(await getJson(f, `https://www.reed.co.uk/api/1.0/search?resultsToTake=100&resultsToSkip=${p * 100}`, { headers: { Authorization: auth } }), now);
        out.push(...page);
        if (page.length < 100) break;
      }
      return out;
    },
  };
}

/* ------------------------------ USAJobs (US government, free key) ------------------------------ */

export function mapUsaJobs(raw: unknown, now: number): ExternalJob[] {
  const out: ExternalJob[] = [];
  for (const item of arr(obj(obj(raw).SearchResult).SearchResultItems).map(obj)) {
    const d = obj(item.MatchedObjectDescriptor);
    const url = safeUrl(d.PositionURI);
    const title = clean(d.PositionTitle, 140);
    const id = str(item.MatchedObjectId);
    if (!url || !title || !id) continue;
    const loc = obj(arr(d.PositionLocation)[0]);
    const rem = obj(arr(d.PositionRemuneration)[0]);
    const lo = Number(rem.MinimumRange);
    const hi = Number(rem.MaximumRange) || lo;
    const interval = str(rem.RateIntervalCode).toLowerCase();
    let pay: ExternalPay | null = null;
    if (lo > 0 && hi >= lo) {
      if (/year|pa/.test(interval)) pay = payFromYearly(lo, hi, 'USD');
      else if (/hour|ph/.test(interval)) pay = { min: Math.round(lo), max: Math.round(hi), currency: 'USD', period: 'hour' };
    }
    const sched = str(obj(arr(d.PositionSchedule)[0]).Name);
    const summary = str(obj(obj(d.UserArea).Details).JobSummary) || str(d.QualificationSummary);
    out.push({
      id: `usajobs:${id}`,
      source: 'usajobs',
      sourceName: 'USAJobs',
      url,
      title,
      company: clean(d.OrganizationName, 80) || clean(d.DepartmentName, 80) || 'US Government',
      description: htmlToText(summary),
      country: 'US',
      city: clean(loc.CityName || loc.LocationName, 60),
      remote: /remote|telework/i.test(`${title} ${str(loc.LocationName)}`),
      type: /part/i.test(sched) ? 'part_time' : /intern/i.test(title) ? 'internship' : 'full_time',
      category: inferCategory(title),
      pay,
      skills: [],
      postedAt: toMillis(d.PublicationStartDate, now),
    });
  }
  return out;
}

export function usaJobs(opts: { apiKey: string; email: string; pages: number }): Provider {
  return {
    id: 'usajobs',
    name: 'USAJobs',
    homepage: 'https://www.usajobs.gov',
    intervalMs: 6 * HOUR,
    load: async (f, now) => {
      const out: ExternalJob[] = [];
      for (let p = 1; p <= opts.pages; p++) {
        const page = mapUsaJobs(
          await getJson(f, `https://data.usajobs.gov/api/search?ResultsPerPage=500&Page=${p}&SortField=opendate&SortDirection=desc`, { headers: { Host: 'data.usajobs.gov', 'User-Agent': opts.email, 'Authorization-Key': opts.apiKey } }),
          now,
        );
        out.push(...page);
        if (page.length < 500) break;
      }
      return out;
    },
  };
}

/* ------------------------------ Findwork (free key) ------------------------------ */

export function mapFindwork(raw: unknown, now: number): ExternalJob[] {
  const out: ExternalJob[] = [];
  for (const r of arr(obj(raw).results).map(obj)) {
    const url = safeUrl(r.url);
    const title = clean(r.role, 140);
    const id = str(r.id);
    if (!url || !title || !id) continue;
    const remote = r.remote === true;
    const where = remote ? remoteWhere(clean(r.location, 60)) : { country: countryFromText(str(r.location)) ?? UNKNOWN_REGION, label: clean(r.location, 60) };
    const kind = str(r.employment_type).toLowerCase();
    out.push({
      id: `findwork:${id}`,
      source: 'findwork',
      sourceName: 'Findwork',
      url,
      title,
      company: clean(r.company_name, 80) || 'Company',
      description: htmlToText(r.text),
      country: where.country,
      city: where.label,
      remote,
      type: /part/.test(kind) ? 'part_time' : /contract|freelance/.test(kind) ? 'contract' : /intern/.test(kind) ? 'internship' : 'full_time',
      category: inferCategory(title, 'tech'),
      pay: null,
      skills: tagsToSkills(r.keywords),
      postedAt: toMillis(r.date_posted, now),
    });
  }
  return out;
}

export function findwork(opts: { apiKey: string; pages: number }): Provider {
  return {
    id: 'findwork',
    name: 'Findwork',
    homepage: 'https://findwork.dev',
    intervalMs: 6 * HOUR,
    load: async (f, now) => {
      const out: ExternalJob[] = [];
      for (let p = 1; p <= opts.pages; p++) {
        const page = mapFindwork(await getJson(f, `https://findwork.dev/api/jobs/?page=${p}`, { headers: { Authorization: `Token ${opts.apiKey}` } }), now);
        out.push(...page);
        if (!page.length) break;
      }
      return out;
    },
  };
}

/* ------------------------------ Careerjet India ------------------------------ */

/** Careerjet date fields: "5 days ago", "just now", or an ISO string. */
function careerjetDate(v: unknown, now: number): number {
  if (typeof v !== 'string') return now;
  if (/just now/i.test(v)) return now;
  const m = v.match(/(\d+)\s+(minute|hour|day|week)s?\s+ago/i);
  if (m) {
    const n = Number(m[1]);
    const unit = m[2].toLowerCase();
    const ms = unit === 'minute' ? 60_000 : unit === 'hour' ? 3_600_000 : unit === 'day' ? 86_400_000 : 604_800_000;
    return now - n * ms;
  }
  const t = Date.parse(v);
  return Number.isFinite(t) ? t : now;
}

export function mapCareerjet(raw: unknown, now: number): ExternalJob[] {
  const out: ExternalJob[] = [];
  for (const r of arr(obj(raw).jobs).map(obj)) {
    const url = safeUrl(r.url);
    const title = clean(r.title, 140);
    if (!url || !title) continue;
    const locationStr = clean(r.locations, 60);
    const city = clean(locationStr.split(',')[0] ?? locationStr, 60);
    const country = countryFromText(locationStr) ?? 'IN';
    out.push({
      id: `careerjet:${url.replace(/^https?:\/\//, '').slice(0, 100)}`,
      source: 'careerjet',
      sourceName: 'Careerjet',
      url,
      title,
      company: clean(r.company, 80) || 'Company',
      description: clean(r.description, 600),
      country,
      city,
      remote: /\bremote\b/i.test(`${title} ${locationStr}`),
      type: inferType(title, str(r.description)),
      category: inferCategory(title),
      pay: parseSalary(str(r.salary)),
      skills: [],
      postedAt: careerjetDate(r.date, now),
    });
  }
  return out;
}

/**
 * Careerjet India — aggregates listings from Naukri, Shine, TimesJobs, Monster India, etc.
 * Affiliate ID: free registration at https://www.careerjet.co.in/partners/api/
 * We run two searches per sync: all India jobs + a household/trades keyword pass.
 */
export function careerjet(opts: { affId: string; pages: number }): Provider {
  const searches = [
    '',
    'cook driver maid domestic cleaner security guard electrician plumber carpenter helper',
  ];
  return {
    id: 'careerjet',
    name: 'Careerjet',
    homepage: 'https://www.careerjet.co.in',
    intervalMs: 3 * HOUR,
    load: async (f, now) => {
      const all: ExternalJob[] = [];
      for (const keywords of searches) {
        for (let page = 1; page <= opts.pages; page++) {
          const q = new URLSearchParams({ keywords, location: 'India', affid: opts.affId, user_ip: '1.1.1.1', url: 'https://kaamly.app', user_agent: UA, pagesize: '20', page: String(page) });
          try {
            const raw = await getJson(f, `http://public.api.careerjet.net/search?${q}`);
            const jobs = mapCareerjet(raw, now);
            all.push(...jobs);
            if (jobs.length < 20) break;
          } catch (e) {
            if (page === 1 && !all.length) throw e;
            break;
          }
        }
      }
      return all;
    },
  };
}

/* ------------------------------ which are on ------------------------------ */

const list = (v: string | undefined, fallback: string[]) => {
  const items = (v ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  return items.length ? items : fallback;
};

/** Builds the providers that are switched on. Key-based ones appear only when their keys are set. */
export function providersFromEnv(env: Record<string, string | undefined>): Provider[] {
  const wanted = new Set(list(env.JOBS_PROVIDERS, ['remotive', 'arbeitnow', 'remoteok', 'jobicy', 'weworkremotely', 'adzuna', 'jooble', 'careerjet', 'reed', 'usajobs', 'findwork']));
  const out: Provider[] = [];
  if (wanted.has('remotive')) out.push(remotive);
  if (wanted.has('arbeitnow')) out.push(arbeitnow());
  if (wanted.has('remoteok')) out.push(remoteOk);
  if (wanted.has('jobicy')) out.push(jobicy);
  if (wanted.has('weworkremotely')) out.push(weWorkRemotely);
  if (wanted.has('workingnomads')) out.push(workingNomads);
  if (wanted.has('himalayas')) out.push(himalayas);
  const appId = env.ADZUNA_APP_ID?.trim();
  const appKey = env.ADZUNA_APP_KEY?.trim();
  if (wanted.has('adzuna') && appId && appKey) {
    out.push(adzuna({ appId, appKey, countries: list(env.ADZUNA_COUNTRIES, ['in', 'gb', 'es', 'us']), pages: Math.min(5, Math.max(1, Number(env.ADZUNA_PAGES) || 2)) }));
  }
  const joobleKey = env.JOOBLE_KEY?.trim();
  if (wanted.has('jooble') && joobleKey) out.push(jooble({ key: joobleKey }));
  const reedKey = env.REED_API_KEY?.trim();
  if (wanted.has('reed') && reedKey) out.push(reed({ apiKey: reedKey, pages: Math.min(10, Math.max(1, Number(env.REED_PAGES) || 5)) }));
  const usaKey = env.USAJOBS_API_KEY?.trim();
  const usaEmail = env.USAJOBS_EMAIL?.trim();
  if (wanted.has('usajobs') && usaKey && usaEmail) out.push(usaJobs({ apiKey: usaKey, email: usaEmail, pages: Math.min(6, Math.max(1, Number(env.USAJOBS_PAGES) || 3)) }));
  const fwKey = env.FINDWORK_API_KEY?.trim();
  if (wanted.has('findwork') && fwKey) out.push(findwork({ apiKey: fwKey, pages: Math.min(10, Math.max(1, Number(env.FINDWORK_PAGES) || 5)) }));
  const cjAffId = env.CAREERJET_AFFID?.trim();
  if (wanted.has('careerjet') && cjAffId) out.push(careerjet({ affId: cjAffId, pages: Math.min(5, Math.max(1, Number(env.CAREERJET_PAGES) || 3)) }));
  return out;
}
