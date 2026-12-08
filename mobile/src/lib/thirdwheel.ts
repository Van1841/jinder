import { countryInfo } from '@/core/catalog';
import { formatAmount } from '@/core/format';
import { INTENTS, detectIntents, parseKeywords, type Intent, type Keywords } from '@/core/localchat';
import type { CandidateProfile, Change, Finding, FindingId, Lang, Proof } from '@/core/types';
import enStrings from '@/i18n/en';
import type { TrFn } from '@/i18n';
import { candTitle, categoryLabel, skillLabel } from './display';

/** Everything ThirdWheel says that does NOT depend on the AI. This is also the offline fallback. */

/** Human-readable lines for one finding. Always grounded in numbers we computed, never invented. */
export function explainFinding(t: TrFn, f: Finding, lang: Lang): string[] {
  const p = f.params;
  switch (f.id) {
    case 'salary_high':
      return [
        t('tw.finding.salary_high', {
          symbol: p.symbol,
          want: formatAmount(Number(p.want), lang),
          market: formatAmount(Number(p.market), lang),
          per: t(`per.${p.period}`),
        }),
      ];
    case 'types_narrow':
      return [
        t('tw.finding.types_narrow', {
          types: String(p.types)
            .split(',')
            .filter(Boolean)
            .map((x) => t(`jobType.${x}`))
            .join(', '),
          now: p.now,
          after: p.after,
        }),
      ];
    case 'hours_low':
      return [t('tw.finding.hours_low', { hours: p.hours, typical: p.typical })];
    case 'no_proof':
      return [
        t('tw.finding.no_proof', {
          missing: [p.noTest ? t('tw.proofItem.test') : '', p.noVideo ? t('tw.proofItem.video') : '', p.noResume ? t('tw.proofItem.resume') : ''].filter(Boolean).join(', '),
        }),
      ];
    case 'location_narrow':
      return [t('tw.finding.location_narrow', { city: String(p.city ?? '').trim() || t('tw.yourArea'), now: p.now, after: p.after })];
    case 'category_narrow':
      return [
        t('tw.finding.category_narrow', {
          cats: String(p.cats)
            .split(',')
            .map((c) => categoryLabel(t, c))
            .join(', '),
          extra: p.extra,
        }),
      ];
    case 'thin_profile': {
      const lines: string[] = [];
      if (p.bioThin) lines.push(t('tw.finding.bio_thin'));
      if (p.skillsThin) lines.push(t('tw.finding.skills_thin', { skills: p.skills }));
      return lines;
    }
    case 'overqualified':
      return [t('tw.finding.overqualified', { exp: p.exp, typical: p.typical })];
    case 'underexperienced':
      return [t('tw.finding.underexperienced', { exp: p.exp, needed: p.needed })];
    default:
      return [t('tw.finding.looks_fine')];
  }
}

/** A bio built only from facts the user already gave us. */
export function makeBio(t: TrFn, p: CandidateProfile): string {
  const role = candTitle(t, p) || categoryLabel(t, p.category);
  const base = { role, city: p.city.trim() || t('tw.yourArea'), years: p.experience };
  if (p.skills.length) {
    return t('tw.bioTemplate', { ...base, skills: p.skills.slice(0, 4).map((s) => skillLabel(t, s)).join(', ') });
  }
  return t('tw.bioTemplateNoSkills', base);
}

/** One line per change, with before and after, for the "here is what I changed" list. */
export function describeChange(t: TrFn, c: Change, profile: CandidateProfile, lang: Lang): { label: string; from: string; to: string } {
  const sym = countryInfo(profile.country).symbol;
  const per = t(`per.${profile.period}`);
  switch (c.fix) {
    case 'set_salary':
      return {
        label: t('tw.label.salary'),
        from: `${sym}${formatAmount(Number(c.from), lang)} ${per}`,
        to: `${sym}${formatAmount(Number(c.to), lang)} ${per}`,
      };
    case 'widen_scope':
      return { label: t('tw.label.scope'), from: t(`scope.${c.from}`), to: t(`scope.${c.to}`) };
    case 'widen_types':
      return {
        label: t('tw.label.jobTypes'),
        from: c.from.split(',').filter(Boolean).map((x) => t(`jobType.${x}`)).join(', ') || t('tw.anyType'),
        to: t('tw.anyType'),
      };
    case 'add_related': {
      const names = (csv: string) => csv.split(',').filter(Boolean).map((x) => categoryLabel(t, x)).join(', ') || '—';
      return { label: t('tw.label.alsoOpenTo'), from: names(c.from), to: names(c.to) };
    }
    default:
      return { label: t('tw.label.bio'), from: c.from || '—', to: c.to };
  }
}

/** Privacy-minimised summary sent to the AI. No name, no email, no bio text. */
export function profileSummary(p: CandidateProfile, proof?: Proof) {
  return {
    jobTypes: p.jobTypes ?? [],
    hoursPerWeek: p.hoursPerWeek ?? 0,
    passedTestCount: proof?.passed.length ?? 0,
    hasVideo: proof?.hasVideo ?? false,
    category: p.category,
    role: p.roleKey ?? p.customTitle ?? null,
    country: p.country,
    city: p.city,
    experienceYears: p.experience,
    skillCount: p.skills.length,
    expectedPay: { amount: p.salary, period: p.period },
    bioLength: p.bio.trim().length,
    searchScope: p.scope,
    alsoOpenToCount: p.alsoOpenTo.length,
  };
}

export const closingKeys = ['tw.closing1', 'tw.closing2', 'tw.closing3'] as const;

/* ---------------- chat without an AI ---------------- */

const TOPIC_FINDINGS: Partial<Record<Intent, FindingId[]>> = {
  salary: ['salary_high'],
  location: ['location_narrow', 'category_narrow', 'types_narrow'],
  proof: ['no_proof', 'thin_profile'],
};

const topFindings = (findings: Finding[], n: number) =>
  [...findings].filter((f) => f.id !== 'looks_fine').sort((a, b) => b.severity - a.severity).slice(0, n);

/** The keyword lists in the person's language, plus English (people often type English words in any language). */
export function chatKeywords(t: TrFn): Keywords {
  const en = (enStrings as unknown as { tw: { local: { kw: Record<Intent, string> } } }).tw.local.kw;
  return Object.fromEntries(INTENTS.map((i) => [i, [...new Set([...parseKeywords(t(`tw.local.kw.${i}`)), ...parseKeywords(en[i])])]])) as Keywords;
}

/**
 * A reply to a typed message when no AI is available. Everything concrete in it (pay, job counts) comes from the
 * diagnosis of the real profile and real jobs, never from a guess.
 */
export function localReply(t: TrFn, lang: Lang, findings: Finding[], text: string): string {
  const intents = detectIntents(text, chatKeywords(t));
  const out: string[] = [];
  const has = (i: Intent) => intents.includes(i);

  if (has('feelings')) out.push(t('tw.local.empathy'));

  const chosen: Finding[] = [];
  for (const topic of ['salary', 'location', 'proof'] as const) {
    if (!has(topic)) continue;
    const hit = findings.filter((f) => TOPIC_FINDINGS[topic]!.includes(f.id));
    if (hit.length) chosen.push(...topFindings(hit, 1));
    else out.push(t(`tw.local.${topic}Ok`));
  }
  const asked = intents.some((i) => i === 'salary' || i === 'location' || i === 'proof');
  // Only a greeting or thanks (an empty list must not count: `[].every` is true).
  const social = intents.length > 0 && intents.every((i) => i === 'hello' || i === 'thanks');

  if (!asked && !has('feelings') && !social) {
    // "why no matches", "help", or something we do not recognise: the two biggest real problems.
    const top = topFindings(findings, 2);
    if (top.length) {
      out.push(t('tw.local.lead'));
      chosen.push(...top);
    } else out.push(t('tw.local.fine'));
  }
  if (has('hello') && !asked) out.push(t('tw.local.hello'));
  if (has('thanks') && !asked) out.push(t('tw.local.thanks'));

  const seen = new Set<string>();
  for (const f of chosen) {
    if (seen.has(f.id)) continue;
    seen.add(f.id);
    out.push(explainFinding(t, f, lang).join(' '));
  }
  if (seen.has('no_proof')) out.push(t('tw.local.proofTip'));
  if (chosen.some((f) => f.fix)) out.push(t('tw.local.analyse'));
  return out.join('\n\n');
}
