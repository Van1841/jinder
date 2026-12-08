import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

/**
 * Remembers which candidates showed interest in which outside job (a right-swipe they confirmed), and which
 * companies we have written to. One JSON file, written atomically. Holds names and email addresses, so it is
 * git-ignored and only ever served to the admin routes (see app.ts).
 */

export interface ApplicationRecord {
  id: string;
  candidateId: string;
  candidateName: string;
  candidateEmail: string;
  jobId: string;
  jobTitle: string;
  company: string;
  /** Only ever the address the admin saved for this company, never one sent by a phone. */
  companyEmail?: string;
  source: string;
  sourceUrl: string;
  appliedAt: number;
}

export interface EmailLogEntry {
  at: number;
  /** 'auto' = sent by the daily run, 'manual' = the admin marked it as sent. */
  how: 'auto' | 'manual';
  jobTitles: string[];
  count: number;
}

export interface CompanyRecord {
  name: string;
  email?: string;
  /** Never write to this company again. */
  optedOut?: boolean;
  emails: EmailLogEntry[];
}

interface FileShape {
  applications: ApplicationRecord[];
  companies: Record<string, CompanyRecord>;
}

export type NewApplication = Omit<ApplicationRecord, 'id' | 'appliedAt' | 'companyEmail'>;

const MAX_RECORDS = 20_000;

/** Same company, however the sources spell it. */
export const companyKey = (name: string) => name.trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 120);

export const looksLikeEmail = (s: string) => s.length <= 120 && /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]{2,}$/.test(s);

export interface ApplicationStore {
  /** Returns the saved record; `duplicate` when this candidate already showed interest in this job. */
  add: (a: NewApplication) => { record: ApplicationRecord; duplicate: boolean };
  /** Newest first. */
  list: () => ApplicationRecord[];
  companies: () => (CompanyRecord & { key: string; applications: number; lastApplicationAt: number })[];
  company: (key: string) => CompanyRecord | undefined;
  setCompanyEmail: (key: string, email: string | null) => boolean;
  setOptedOut: (key: string, optedOut: boolean) => boolean;
  logEmail: (key: string, entry: EmailLogEntry) => boolean;
}

export function createApplicationStore(opts: { file?: string | null; now?: () => number; log?: (m: string) => void } = {}): ApplicationStore {
  const now = opts.now ?? Date.now;
  const log = opts.log ?? ((m: string) => console.log(`[applications] ${m}`));
  let data: FileShape = { applications: [], companies: {} };

  if (opts.file) {
    try {
      const raw = JSON.parse(readFileSync(opts.file, 'utf8')) as Partial<FileShape>;
      data = { applications: Array.isArray(raw.applications) ? raw.applications : [], companies: raw.companies && typeof raw.companies === 'object' ? raw.companies : {} };
    } catch {
      /* first run, or unreadable: start empty (the file is created on the first save) */
    }
  }

  const save = () => {
    if (!opts.file) return;
    try {
      mkdirSync(path.dirname(opts.file), { recursive: true });
      const tmp = `${opts.file}.tmp`;
      writeFileSync(tmp, JSON.stringify(data, null, 2));
      renameSync(tmp, opts.file);
    } catch {
      log('could not save applications.json (continuing in memory)');
    }
  };

  const ensureCompany = (name: string): CompanyRecord => {
    const key = companyKey(name);
    return (data.companies[key] ??= { name, emails: [] });
  };

  return {
    add: (a) => {
      const existing = data.applications.find((r) => r.candidateId === a.candidateId && r.jobId === a.jobId);
      if (existing) return { record: existing, duplicate: true };
      const company = ensureCompany(a.company);
      const record: ApplicationRecord = { id: randomUUID(), ...a, ...(company.email ? { companyEmail: company.email } : {}), appliedAt: now() };
      data.applications.push(record);
      if (data.applications.length > MAX_RECORDS) data.applications.splice(0, data.applications.length - MAX_RECORDS);
      save();
      return { record, duplicate: false };
    },
    list: () => [...data.applications].sort((a, b) => b.appliedAt - a.appliedAt),
    companies: () =>
      Object.entries(data.companies)
        .map(([key, c]) => {
          const mine = data.applications.filter((r) => companyKey(r.company) === key);
          return { ...c, key, applications: mine.length, lastApplicationAt: Math.max(0, ...mine.map((r) => r.appliedAt)) };
        })
        .sort((a, b) => b.lastApplicationAt - a.lastApplicationAt),
    company: (key) => data.companies[key],
    setCompanyEmail: (key, email) => {
      const c = data.companies[key];
      if (!c) return false;
      if (email === null || email === '') delete c.email;
      else if (looksLikeEmail(email)) c.email = email.trim();
      else return false;
      save();
      return true;
    },
    setOptedOut: (key, optedOut) => {
      const c = data.companies[key];
      if (!c) return false;
      c.optedOut = optedOut || undefined;
      save();
      return true;
    },
    logEmail: (key, entry) => {
      const c = data.companies[key];
      if (!c) return false;
      c.emails.push(entry);
      save();
      return true;
    },
  };
}
