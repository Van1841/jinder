/**
 * What a real job posting from outside looks like to the app, plus the small helpers that turn
 * each provider's different data into that one shape. Pure functions, no network: easy to test.
 */

export type JobType = 'full_time' | 'part_time' | 'contract' | 'internship';
export type PayPeriod = 'hour' | 'month' | 'year';

export const CATEGORY_IDS = [
  'kitchen',
  'hospitality',
  'driving',
  'trades',
  'retail',
  'healthcare',
  'cleaning',
  'security',
  'education',
  'office',
  'tech',
  'warehouse',
  'beauty',
] as const;
export type CategoryId = (typeof CATEGORY_IDS)[number];

export interface ExternalPay {
  min: number;
  max: number;
  currency: string;
  period: PayPeriod;
}

export interface ExternalJob {
  /** `${source}:${their id}`, stable between syncs so the app can remember what you swiped. */
  id: string;
  source: string;
  /** Shown to people, and required by every provider's terms ("via Remotive"). */
  sourceName: string;
  /** The posting on the provider's own site. Applying always happens there, never in our app. */
  url: string;
  title: string;
  company: string;
  /** Plain text, shortened. Never HTML. */
  description: string;
  /** ISO 3166-1 alpha-2, or '' for remote work open to anyone. */
  country: string;
  city: string;
  remote: boolean;
  type: JobType;
  category: CategoryId;
  /** null when the posting does not say (we never invent a salary). */
  pay: ExternalPay | null;
  skills: string[];
  /** Milliseconds since epoch. */
  postedAt: number;
}

/* ------------------------------ text ------------------------------ */

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', hellip: '…', euro: '€', pound: '£' };

/** HTML (as sent by job boards) to short plain text. The result is only ever shown as text, never as HTML. */
export function htmlToText(html: unknown, max = 600): string {
  if (typeof html !== 'string') return '';
  let s = html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<\/?(b|i|u|a|em|strong|span|code|small|mark|font)(\s[^>]*)?>/gi, '') // inline tags: no gap inside a sentence
    .replace(/<\/(p|div|li|h[1-6]|ul|ol|tr|br)>|<br\s*\/?>/gi, ' ')
    .replace(/<[^>]*>/g, ' ');
  s = s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === '#') {
      const code = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : ' ';
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
  s = s.replace(/\s+/g, ' ').trim();
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  const at = cut.lastIndexOf(' ');
  return `${cut.slice(0, at > max * 0.6 ? at : max).trimEnd()}…`;
}

/** Only real web links. Anything else (javascript:, data:, file:) is dropped. */
export function safeUrl(u: unknown): string | null {
  if (typeof u !== 'string') return null;
  try {
    const url = new URL(u.trim());
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : null;
  } catch {
    return null;
  }
}

export const clean = (s: unknown, max = 120): string => (typeof s === 'string' ? s.replace(/\s+/g, ' ').trim().slice(0, max) : '');

/* ----------------------------- countries ----------------------------- */

const regionNames = new Intl.DisplayNames(['en'], { type: 'region' });
const NAME_TO_CODE = new Map<string, string>();
for (let a = 65; a <= 90; a++) {
  for (let b = 65; b <= 90; b++) {
    const code = String.fromCharCode(a, b);
    let name: string | undefined;
    try {
      // Retired codes (UK, DD, YU) share names with current ones and must not take their place.
      if (Intl.getCanonicalLocales(`und-${code}`)[0] !== `und-${code}`) continue;
      name = regionNames.of(code);
    } catch {
      continue;
    }
    if (name && name !== code && name.length > 3) NAME_TO_CODE.set(name.toLowerCase(), code);
  }
}
const ALIASES: Record<string, string> = {
  us: 'US',
  usa: 'US',
  'u.s.': 'US',
  'u.s.a.': 'US',
  america: 'US',
  'united states of america': 'US',
  uk: 'GB',
  'u.k.': 'GB',
  england: 'GB',
  scotland: 'GB',
  wales: 'GB',
  'great britain': 'GB',
  britain: 'GB',
  uae: 'AE',
  emirates: 'AE',
  deutschland: 'DE',
  espana: 'ES',
  españa: 'ES',
  türkiye: 'TR',
  holland: 'NL',
};
for (const [k, v] of Object.entries(ALIASES)) NAME_TO_CODE.set(k, v);

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const COUNTRY_RE = new RegExp(`(?<![\\p{L}])(${[...NAME_TO_CODE.keys()].sort((x, y) => y.length - x.length).map(escapeRe).join('|')})(?![\\p{L}])`, 'iu');

export const countryName = (code: string): string => (code ? (regionNames.of(code) ?? code) : '');

/** The first country named in a free-text location such as "US Only" or "Berlin, Germany"; null if none. */
export function countryFromText(text: string): string | null {
  const m = COUNTRY_RE.exec(text);
  return m ? (NAME_TO_CODE.get(m[1].toLowerCase()) ?? null) : null;
}

export const UNKNOWN_REGION = 'XX';
const WORLDWIDE_RE =/\b(worldwide|anywhere|global|world[- ]?wide|any ?where|everywhere)\b/i;

/**
 * Where a remote job may be done from. A named country restricts it ("US Only"); "Worldwide" and empty mean
 * anyone. Regions we cannot map ("Europe", "LATAM") are kept apart (see UNKNOWN_REGION).
 */
export function remoteWhere(text: string): { country: string; label: string } {
  const label = clean(text, 60);
  const worldwide = WORLDWIDE_RE.test(label) || !label;
  const cc = countryFromText(label);
  if (cc && !worldwide) return { country: cc, label };
  if (worldwide) return { country: '', label: '' };
  // A region or city we cannot map ("Europe", "EMEA"). 'XX' matches no one's country, so it is shown only to
  // people searching anywhere, and the text stays on the card.
  return { country: UNKNOWN_REGION, label };
}

/** Currency used by each Adzuna market (from Adzuna's country list as we know it). */
export const CURRENCY_BY_COUNTRY: Record<string, string> = {
  IN: 'INR', GB: 'GBP', US: 'USD', CA: 'CAD', AU: 'AUD', NZ: 'NZD', SG: 'SGD', ZA: 'ZAR', MX: 'MXN', BR: 'BRL', PL: 'PLN', CH: 'CHF',
  ES: 'EUR', DE: 'EUR', FR: 'EUR', NL: 'EUR', IT: 'EUR', AT: 'EUR', BE: 'EUR',
};

/* ---------------------------- category / type ---------------------------- */

const TECH_RE =
  /\b(software|developer|devops|programmer|programmierer|data (scientist|engineer|analyst)|machine learning|ml engineer|front[- ]?end|back[- ]?end|full[- ]?stack|qa|test automation|sre|site reliability|cloud|sysadmin|system ?administrator|it[- ]?(system|support|administrator|consultant|security)|helpdesk|help desk|ios|android|web developer|ux|ui designer|product designer|entwickler|softwareentwickl|informatiker|(?<!civil |mechanical |structural |chief )engineer|solutions? architect|technical (program|project) manager|cyber ?security|data science)\w*/i;

const CATEGORY_KEYWORDS: [CategoryId, RegExp][] = [
  ["healthcare", /\b(nurse|nursing|carer|care assistant|caregiver|care worker|doctor|physician|pharmac\w*|dental|dentist|medical|clinic\w*|physiotherap\w*|midwife|paramedic|health ?care|pflege\w*|krankenschwester|arzt|ärztin|altenpfleg\w*)\b/i],
  ["kitchen", /\b(chef(?! de (?!partie|cuisine)| d['‘’])|cook|kitchen|baker|bakery|commis|koch|köchin|küche|konditor|pastry|halwai|tiffin|dabba|canteen (worker|staff|helper|cook)|mess (worker|helper|staff|cook)|food (handler|preparer))\b/i],
  ["hospitality", /\b(waiter|waitress|barista|bartender|barkeeper|hotel|hospitality|restaurant|front of house|housekeeping supervisor|concierge|receptionist at|service ?kraft|servicekraft|kellner\w*|gastronomie|room (attendant|service|boy)|bell (boy|hop|man)|steward|banquet (server|staff|captain)|floor (supervisor|steward)|f ?& ?b|food (&|and) beverage|busser|hostess)\b/i],
  ["driving", /\b(driver|delivery (driver|rider|partner|executive|boy|agent|associate|personnel)|courier|chauffeur|truck|lkw|fahrer\w*|taxi|rider|van driver|forklift driver|cab driver|bike (rider|courier|delivery|pilot)|two[- ]?wheeler|dispatch rider)\b/i],
  ["trades", /\b(electrician|plumber|carpenter|painter|welder|mechanic|construction|mason|tiler|roofer|installer|elektriker|monteur|schreiner|tischler|maler|handwerker|hvac|fitter|bricklayer|plasterer|site manager|bauleiter|techniker|wireman|lineman|civil (worker|labour\w*|helper)|site (engineer|supervisor|foreman)|maintenance (technician|worker|staff))\b/i],
  ["cleaning", /\b(cleaner|cleaning|janitor|housekeeper|housekeeping|reinigung\w*|hausmeister|caretaker|maid|house ?maid|domestic (help\w*|worker|helper|servant|staff|service|assistant)|aaya|babysitter|nanny|au pair|child ?minder|dhobi|laundry (worker|assistant|attendant)|sweeper|floor cleaner|home care worker)\b/i],
  ["security", /\b(security (guard|officer|personnel|staff|supervisor)|guard|cctv|watchman|sicherheits\w*|doorman|bouncer|gateman|gatekeeper|access control)\b/i],
  ["education", /\b(teacher|tutor|lecturer|instructor|teaching|nursery|lehrer\w*|erzieher\w*|educator|professor|trainer|school|kindergarten|creche|day care|after[- ]?school|tgt|pgt|prt)\b/i],
  ["warehouse", /\b(warehouse|forklift|picker|packer|factory|production (operator|worker|assistant)|lager\w*|logistik\w*|stapler\w*|fulfil?lment|machine operator|stock ?(room|man|keeper)|inventory|logistics (coordinator|specialist|executive)|loading|unloading|store(man|keeper))\b/i],
  ["beauty", /\b(hair ?dress\w*|barber|beautician|stylist|salon|nail (tech(nician)?|artist)|cosmetologist|esthetician|masseur|massage|spa therapist|friseur\w*|kosmetik\w*|makeup artist|aesthetic\w*|threading|mehendi|mehndi|beauty (parlour|parlor)|parlour (assistant|staff)|waxing)\b/i],
  ["retail", /\b(retail|cashier|shop assistant|store (manager|assistant|associate)|sales (associate|assistant|executive|representative|rep|manager)|account executive|business development|verkäufer\w*|verkauf|sdr|bdr|sales|counter (staff|assistant)|showroom)\b/i],
];

/** Pick one of our categories from the job title (and, as a fallback, the provider's own hint). */
export function inferCategory(title: string, hint?: CategoryId): CategoryId {
  if (TECH_RE.test(title)) return 'tech';
  for (const [id, re] of CATEGORY_KEYWORDS) if (re.test(title)) return id;
  return hint ?? 'office';
}

export function inferType(...texts: (string | string[] | undefined)[]): JobType {
  const s = texts.flat().filter(Boolean).join(' ').toLowerCase();
  if (/part[- _]?time|teilzeit|minijob|halbtags/.test(s)) return 'part_time';
  if (/intern(ship)?\b|praktikum|werkstudent|trainee|ausbildung|apprentice/.test(s)) return 'internship';
  if (/contract|freelance|temporary|zeitarbeit|(?<!un)befristet|\btemp\b|fixed[- ]term/.test(s)) return 'contract';
  return 'full_time';
}

/* ------------------------------- salary ------------------------------- */

const SYMBOLS: Record<string, string> = { $: 'USD', '€': 'EUR', '£': 'GBP', '₹': 'INR' };
const CODES = new Set(['USD', 'EUR', 'GBP', 'INR', 'CAD', 'AUD', 'CHF', 'SGD', 'NZD']);

/** "$3.5k–$5k/month", "£40,000 - £50,000", "€20/hour" -> pay. Returns null when unsure; never guesses. */
export function parseSalary(text: unknown): ExternalPay | null {
  if (typeof text !== 'string') return null;
  const m = text.match(/(\$|€|£|₹|\b[A-Z]{3}\b)?\s*(\d[\d,]*(?:\.\d+)?)\s*(k)?\s*(?:[-–—]|to)\s*(\$|€|£|₹|\b[A-Z]{3}\b)?\s*(\d[\d,]*(?:\.\d+)?)\s*(k)?/i);
  if (!m) return null;
  const cur = (m[1] ?? m[4] ?? '').toUpperCase();
  const currency = SYMBOLS[cur] ?? (CODES.has(cur) ? cur : '');
  if (!currency) return null;
  const num = (s: string) => parseFloat(s.replace(/,/g, ''));
  let min = num(m[2]);
  let max = num(m[5]);
  const k1 = !!m[3];
  const k2 = !!m[6];
  if (k1) min *= 1000;
  if (k2) max *= 1000;
  if (!k1 && k2 && min < 1000) min *= 1000; // "$80-100k"
  if (!(min > 0) || !(max >= min)) return null;
  if (/\bOTE\b|on[- ]target/i.test(text)) return null; // includes commission, not a salary
  const lower = text.toLowerCase();
  const period: PayPeriod | null = /hour|\/hr|\bhr\b/.test(lower) ? 'hour' : /month|\/mo\b/.test(lower) ? 'month' : /year|annum|annual|\/yr|\byr\b/.test(lower) ? 'year' : null;
  if (period) return { min: Math.round(min), max: Math.round(max), currency, period };
  // No period given: a large number is a yearly salary; a small one is too ambiguous to show.
  return max >= 5000 ? { min: Math.round(min), max: Math.round(max), currency, period: 'year' } : null;
}

export function payFromYearly(min: unknown, max: unknown, currency: string): ExternalPay | null {
  const lo = Number(min);
  const hi = Number(max);
  // Under 3,000 a year is almost certainly a data error (sources sometimes send thousands, or hourly rates, here).
  if (!(lo >= 3000) || !(hi >= lo)) return null;
  return { min: Math.round(lo), max: Math.round(hi), currency, period: 'year' };
}

/* -------------------------------- time -------------------------------- */

/** Accepts ISO strings (no zone means UTC) or epoch seconds/milliseconds. */
export function toMillis(v: unknown, fallback: number): number {
  if (typeof v === 'number' && Number.isFinite(v) && v > 0) return v < 1e12 ? v * 1000 : v;
  if (typeof v === 'string' && v) {
    const iso = /^\d{4}-\d{2}-\d{2}T[\d:.]+$/.test(v) ? `${v}Z` : v;
    const t = Date.parse(iso);
    if (Number.isFinite(t)) return t;
  }
  return fallback;
}

export const tagsToSkills = (tags: unknown, max = 6): string[] =>
  Array.isArray(tags)
    ? [...new Set(tags.map((t) => clean(t, 30)).filter((t) => t.length > 1))].slice(0, max)
    : [];
