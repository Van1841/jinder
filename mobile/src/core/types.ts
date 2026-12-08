/** Pure domain types. No React / React Native imports here so this folder is unit-testable. */

export type Role = 'candidate' | 'company';
/** BCP-47-style language code, for example 'en', 'hi', 'pt'. The set of supported codes lives in i18n/languages.ts. */
export type Lang = string;
/** ISO 3166-1 alpha-2 code. Full list in core/countries.ts. */
export type CountryCode = string;
/** ISO 4217 code, for example 'GBP'. */
export type Currency = string;
export type PayPeriod = 'hour' | 'month' | 'year';
export type JobType = 'full_time' | 'part_time' | 'contract' | 'internship';
export type SearchScope = 'city' | 'country' | 'anywhere';

export type CategoryId =
  | 'kitchen'
  | 'hospitality'
  | 'driving'
  | 'trades'
  | 'retail'
  | 'healthcare'
  | 'cleaning'
  | 'security'
  | 'education'
  | 'office'
  | 'tech'
  | 'warehouse'
  | 'beauty';

export interface Pay {
  min: number;
  max: number;
  currency: Currency;
  period: PayPeriod;
}

export interface Job {
  id: string;
  companyId: string;
  company: string;
  /** Key into i18n `roles.*`. Used for seeded jobs and role picker. */
  roleKey?: string;
  /** Free-text title when the employer chose "Other". Takes priority over roleKey. */
  customTitle?: string;
  /** Free-text description written by an employer. Seeds use a localised category template instead. */
  about?: string;
  category: CategoryId;
  country: CountryCode;
  city: string;
  remote: boolean;
  type: JobType;
  pay: Pay;
  /** Skill keys (i18n `skills.*`) or free text. */
  skills: string[];
  minExp: number;
  maxExp?: number;
  /** Weekly hours on offer. Set for part-time and contract jobs. */
  hours?: { min: number; max: number };
  /**
   * Set for postings that come from outside job sources (Remotive, Adzuna...). There is no company account
   * here to match with: the person applies on the source's own website.
   */
  external?: { source: string; sourceName: string; url: string; postedAt: number };
}

export interface CandidateProfile {
  name: string;
  category: CategoryId;
  roleKey?: string;
  customTitle?: string;
  country: CountryCode;
  /** Main city (shown on the profile). */
  city: string;
  /** Other cities they would also work in. Optional, so older saved profiles still load. */
  moreCities?: string[];
  /** Whole years of experience. Add `experienceMonths` for the extra months (0 to 11). */
  experience: number;
  experienceMonths: number;
  skills: string[];
  /** Expected pay, in the currency of `country`, per `period`. */
  salary: number;
  period: PayPeriod;
  bio: string;
  scope: SearchScope;
  alsoOpenTo: CategoryId[];
  /** Which kinds of work they will accept. Empty means any. */
  jobTypes: JobType[];
  /** Hours per week they can give. 0 = not set. Matters for part-time and contract work. */
  hoursPerWeek: number;
  /** Local file URI of a short intro video (stored on this device in the demo build). */
  videoUri?: string;
  /** Local file URI and display name of an uploaded CV (device-only in the demo build). */
  resumeUri?: string;
  resumeName?: string;
  /** Local file URI of a profile photo. Other people see it only blurred until a match. */
  photoUri?: string;
}

export interface CompanyProfile {
  name: string;
  industry: string;
  country: CountryCode;
  city: string;
  about: string;
  /** Logo or photo (device-only in the demo). Candidates see it only blurred until a match. */
  photoUri?: string;
}

export interface Candidate extends CandidateProfile {
  id: string;
}

export interface User {
  id: string;
  email: string;
  salt: string;
  passHash: string;
  role: Role;
  onboarded: boolean;
  candidate?: CandidateProfile;
  company?: CompanyProfile;
}

/** left = reject, right = apply / interested, up = super apply (job seekers only, 3 a day). */
export type SwipeDir = 'left' | 'right' | 'up';

export interface Swipe {
  userId: string;
  targetId: string;
  jobId: string;
  dir: SwipeDir;
  at: number;
  /** Why a job seeker is the best fit. Only on super applies. */
  note?: string;
}

export interface ChatMessage {
  from: 'me' | 'them';
  text: string;
  at: number;
}

export interface Match {
  id: string;
  candidateId: string;
  companyId: string;
  jobId: string;
  createdAt: number;
  messages: ChatMessage[];
}

/* ---- ThirdWheel ---- */

export type FindingId =
  | 'salary_high'
  | 'types_narrow'
  | 'hours_low'
  | 'no_proof'
  | 'location_narrow'
  | 'category_narrow'
  | 'thin_profile'
  | 'overqualified'
  | 'underexperienced'
  | 'looks_fine';

export type FixId = 'set_salary' | 'widen_scope' | 'add_related' | 'improve_bio' | 'widen_types';

export interface Finding {
  id: FindingId;
  /** 1 = minor, 3 = likely the main reason. */
  severity: 1 | 2 | 3;
  fix?: FixId;
  /** Numbers/text used to fill the localised explanation. */
  params: Record<string, string | number>;
}

export interface Change {
  fix: FixId;
  field: keyof CandidateProfile;
  from: string;
  to: string;
}

export type Mood = 'frustrated' | 'tired' | 'hopeful' | 'browsing';

/* ---- Skill tests ---- */

export type Grade = 'A' | 'B' | 'C' | 'F';

export interface TestResult {
  userId: string;
  category: CategoryId;
  correct: number;
  total: number;
  /** 0 to 100. */
  pct: number;
  grade: Grade;
  passed: boolean;
  at: number;
}

/** What a candidate can show employers besides their profile text. */
export interface Proof {
  /** Categories where the candidate has a passing test result. */
  passed: CategoryId[];
  /** Best score (percent) per tested category, passing or not. */
  best: Partial<Record<CategoryId, number>>;
  hasVideo: boolean;
  hasResume: boolean;
}
