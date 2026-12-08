import { countryInfo } from '@/core/catalog';
import { formatAmount, formatPayRange } from '@/core/format';
import { pickText, type Question } from '@/core/questions';
import type { CandidateProfile, Job, Lang, Pay } from '@/core/types';
import type { TrFn } from '@/i18n';

/** Turn stored keys into text in the current language. Free-text values pass through untouched. */

export const roleLabel = (t: TrFn, roleKey?: string, custom?: string): string =>
  custom || (roleKey ? t(`roles.${roleKey}`, { defaultValue: roleKey }) : '');

export const jobTitle = (t: TrFn, j: Job): string => roleLabel(t, j.roleKey, j.customTitle);

export const jobAbout = (t: TrFn, j: Job): string =>
  j.about || t(`jobAbout.${j.category}`, { company: j.company, city: j.city });

export const candTitle = (t: TrFn, c: CandidateProfile): string => roleLabel(t, c.roleKey, c.customTitle);

export const candBio = (t: TrFn, c: CandidateProfile): string =>
  c.bio.trim() || t('candBio', { role: candTitle(t, c), city: c.city, years: c.experience });

export const skillLabel = (t: TrFn, key: string): string => t(`skills.${key}`, { defaultValue: key });

export const categoryLabel = (t: TrFn, id: string): string => t(`categories.${id}`);

export const payLine = (t: TrFn, pay: Pay, lang: Lang): string => `${formatPayRange(pay, lang)} ${t(`per.${pay.period}`)}`;

export const expectedPayLine = (t: TrFn, c: Pick<CandidateProfile, 'country' | 'salary' | 'period'>, lang: Lang): string =>
  `${countryInfo(c.country).symbol}${formatAmount(c.salary, lang)} ${t(`per.${c.period}`)}`;

const BUILT_IN_QUESTION_LANGS = new Set(['en', 'es', 'hi']);

/** Question text: built in for en/es/hi; for other languages from the bundle (questions.<id>.q), else English. */
export const questionText = (t: TrFn, q: Question, lang: Lang): string =>
  BUILT_IN_QUESTION_LANGS.has(lang) ? pickText(q.text, lang) : t(`questions.${q.id}.q`, { defaultValue: q.text[0] });

/** Answer text. `idx` is the ORIGINAL option index (0 = correct), not the shuffled position. */
export const optionText = (t: TrFn, q: Question, idx: number, lang: Lang): string =>
  BUILT_IN_QUESTION_LANGS.has(lang) ? pickText(q.options[idx], lang) : t(`questions.${q.id}.o.${idx}`, { defaultValue: q.options[idx][0] });

export const isSeedCandidate = (c: { id: string }) => c.id.startsWith('sc');

/** "3 yrs 4 mos experience", "5 mos experience" or "2 yrs experience", in the user's language. */
export const experienceLabel = (t: TrFn, years: number, months = 0): string =>
  years > 0 && months > 0 ? t('card.expBoth', { years, months }) : months > 0 && years === 0 ? t('card.expMonths', { count: months }) : t('card.yearsExp', { count: years });
