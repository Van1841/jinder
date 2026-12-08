import { MaterialCommunityIcons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Platform, Pressable, StyleSheet, Switch, View } from 'react-native';
import { CATEGORIES, CITIES, JOB_TYPES, PAY_PERIODS, ROLES_BY_CATEGORY, SKILLS_BY_CATEGORY, countryInfo } from '@/core/catalog';
import type { CandidateProfile, CategoryId, CompanyProfile, CountryCode, Job, JobType, PayPeriod, SearchScope } from '@/core/types';
import { useTr } from '@/i18n';
import { formatAmount } from '@/core/format';
import { payEquivalents, workCities } from '@/core/logic';
import { skillLabel } from '@/lib/display';
import { MAX_PHOTO_MB, pickPhoto } from '@/lib/photo';
import { colors } from '@/theme';
import { Avatar } from './Avatar';
import { categoryIcon } from './Cards';
import { CountryField } from './CountryField';
import { AppText, Button, Chip, ErrorText, Field, Segmented } from './ui';

type IconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

/* ---------------- shared pieces ---------------- */

const HOUR_CHOICES = [5, 10, 15, 20, 25, 30, 35, 40];

const num = (s: string) => {
  const n = parseFloat(s.replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? n : 0;
};

/** Optional profile photo. The owner always sees it sharp; everyone else sees it blurred until a match. */
function PhotoField({ uri, name, onChange }: { uri?: string; name: string; onChange: (uri: string | undefined) => void }) {
  const { t } = useTr();
  const [err, setErr] = useState('');
  const pick = async (source: 'camera' | 'library') => {
    const r = await pickPhoto(source);
    if (r.ok) {
      setErr('');
      onChange(r.uri);
    } else if (r.error !== 'cancelled') {
      setErr(t(r.error === 'tooBig' ? 'photo.tooBig' : r.error === 'denied' ? 'photo.denied' : 'photo.failed', { mb: MAX_PHOTO_MB }));
    }
  };
  return (
    <View style={{ alignItems: 'center', gap: 10 }}>
      <Avatar name={name} uri={uri} size={96} bg={colors.surfaceHi} />
      <AppText variant="small" style={{ textAlign: 'center' }}>
        {t('photo.hint')}
      </AppText>
      <View style={[styles.wrap, { justifyContent: 'center' }]}>
        <Chip label={uri ? t('photo.change') : t('photo.add')} selected={false} onPress={() => pick('library')} />
        {Platform.OS !== 'web' ? <Chip label={t('photo.take')} selected={false} onPress={() => pick('camera')} /> : null}
        {uri ? <Chip label={t('photo.remove')} selected={false} onPress={() => onChange(undefined)} /> : null}
      </View>
      <ErrorText>{err}</ErrorText>
    </View>
  );
}

function Group({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      <AppText variant="small" style={{ marginLeft: 4 }}>
        {title}
      </AppText>
      {children}
      {hint ? (
        <AppText variant="small" style={{ marginLeft: 4, color: colors.textFaint }}>
          {hint}
        </AppText>
      ) : null}
    </View>
  );
}

function CategoryChips({ value, onChange }: { value: CategoryId; onChange: (c: CategoryId) => void }) {
  const { t } = useTr();
  return (
    <View style={styles.wrap}>
      {CATEGORIES.map((c) => (
        <Chip
          key={c.id}
          label={t(`categories.${c.id}`)}
          selected={value === c.id}
          onPress={() => onChange(c.id)}
          icon={<MaterialCommunityIcons name={categoryIcon(c.id) as IconName} size={16} color={value === c.id ? '#fff' : colors.textDim} />}
        />
      ))}
    </View>
  );
}

function RoleChips({
  category,
  roleKey,
  custom,
  onPick,
}: {
  category: CategoryId;
  roleKey?: string;
  custom?: string;
  onPick: (roleKey: string | undefined, custom: string | undefined) => void;
}) {
  const { t } = useTr();
  const isOther = !roleKey && custom !== undefined;
  return (
    <View style={{ gap: 10 }}>
      <View style={styles.wrap}>
        {ROLES_BY_CATEGORY[category].map((r) => (
          <Chip key={r} label={t(`roles.${r}`)} selected={roleKey === r} onPress={() => onPick(r, undefined)} />
        ))}
        <Chip label={t('onboarding.otherRole')} selected={isOther} onPress={() => onPick(undefined, custom ?? '')} />
      </View>
      {isOther ? (
        <Field label={t('onboarding.customTitle')} value={custom ?? ''} onChangeText={(v) => onPick(undefined, v)} maxLength={60} />
      ) : null}
    </View>
  );
}

const MAX_CITIES = 6;

/**
 * Country plus one or more cities. The text box is the main city; the suggestion chips switch cities on and
 * off (several can be on), and "Add another city" takes any other name. One list underneath: the main city is
 * the first, `more` holds the rest.
 */
function CountryCity({
  country,
  city,
  more = [],
  multi = false,
  onCountry,
  onCities,
}: {
  country: CountryCode;
  city: string;
  more?: string[];
  multi?: boolean;
  onCountry: (c: CountryCode) => void;
  onCities: (city: string, more: string[]) => void;
}) {
  const { t } = useTr();
  const [extra, setExtra] = useState('');
  const list = workCities({ city, moreCities: more });
  const has = (c: string) => list.some((x) => x.toLowerCase() === c.toLowerCase());
  const commit = (next: string[]) => onCities(next[0] ?? '', next.slice(1));
  const toggle = (c: string) => {
    if (!multi) return commit([c]);
    if (has(c)) return commit(list.filter((x) => x.toLowerCase() !== c.toLowerCase()));
    if (list.length < MAX_CITIES) commit([...list, c]);
  };
  const addExtra = () => {
    const v = extra.trim();
    if (v && !has(v) && list.length < MAX_CITIES) commit([...list, v]);
    setExtra('');
  };
  return (
    <View style={{ gap: 12 }}>
      <CountryField label={t('onboarding.country')} value={country} onChange={onCountry} />
      <Field label={t('onboarding.city')} value={city} onChangeText={(v) => onCities(v, more)} maxLength={40} />
      {multi ? <AppText variant="small">{t('onboarding.citiesHint', { n: MAX_CITIES })}</AppText> : null}
      <View style={styles.wrap}>
        {(CITIES[country] ?? []).map((c) => (
          <Chip key={c} label={c} selected={has(c)} onPress={() => toggle(c)} />
        ))}
      </View>
      {multi && more.length > 0 ? (
        <View style={styles.wrap}>
          {workCities({ city: '', moreCities: more })
            .filter((x) => !(CITIES[country] ?? []).some((c) => c.toLowerCase() === x.toLowerCase()))
            .map((x) => (
              <Chip key={x} label={`${x}  ×`} selected onPress={() => toggle(x)} />
            ))}
        </View>
      ) : null}
      {multi ? (
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-end' }}>
        <Field label={t('onboarding.addCity')} value={extra} onChangeText={setExtra} onSubmitEditing={addExtra} style={{ flex: 1 }} maxLength={40} />
        <Button label={t('common.add')} variant="ghost" onPress={addExtra} style={{ marginBottom: 0 }} />
      </View>
      ) : null}
    </View>
  );
}

function SkillPicker({ category, value, onChange }: { category: CategoryId; value: string[]; onChange: (v: string[]) => void }) {
  const { t } = useTr();
  const [text, setText] = useState('');
  const suggestions = SKILLS_BY_CATEGORY[category].filter((s) => !value.includes(s));
  const add = () => {
    const v = text.trim();
    if (v && !value.includes(v) && value.length < 12) onChange([...value, v]);
    setText('');
  };
  return (
    <View style={{ gap: 10 }}>
      {value.length > 0 && (
        <View style={styles.wrap}>
          {value.map((s) => (
            <Chip key={s} label={`${skillLabel(t, s)}  ×`} selected onPress={() => onChange(value.filter((x) => x !== s))} />
          ))}
        </View>
      )}
      <View style={styles.wrap}>
        {suggestions.map((s) => (
          <Chip key={s} label={`+ ${skillLabel(t, s)}`} onPress={() => value.length < 12 && onChange([...value, s])} />
        ))}
      </View>
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-end' }}>
        <Field label={t('onboarding.skillsHint')} value={text} onChangeText={setText} onSubmitEditing={add} style={{ flex: 1 }} maxLength={30} />
        <Button label={t('common.add')} variant="ghost" onPress={add} style={{ marginBottom: 0 }} />
      </View>
    </View>
  );
}

function PeriodSegment({ value, onChange }: { value: PayPeriod; onChange: (p: PayPeriod) => void }) {
  const { t } = useTr();
  return <Segmented options={PAY_PERIODS.map((p) => ({ value: p, label: t(`periodName.${p}`) }))} value={value} onChange={onChange} />;
}

/* ---------------- candidate ---------------- */

export function CandidateForm({
  initial,
  submitLabel,
  onSubmit,
}: {
  initial: CandidateProfile;
  submitLabel: string;
  onSubmit: (p: CandidateProfile) => void;
}) {
  const { t, lang } = useTr();
  const [p, setP] = useState<CandidateProfile>(initial);
  const [exp, setExp] = useState(String(initial.experience || ''));
  const [expMonths, setExpMonths] = useState(String(initial.experienceMonths || ''));
  const [pay, setPay] = useState(initial.salary ? String(initial.salary) : '');
  const [err, setErr] = useState('');
  const set = <K extends keyof CandidateProfile>(k: K, v: CandidateProfile[K]) => setP((x) => ({ ...x, [k]: v }));
  const types = p.jobTypes ?? [];
  const needsHours = types.includes('part_time') || types.includes('contract');
  const sym = countryInfo(p.country).symbol;
  const eq = payEquivalents(num(pay), p.period);
  const money = (n: number) => `${sym}${formatAmount(n, lang)}`;

  const submit = () => {
    if (!p.name.trim()) return setErr(t('onboarding.errName'));
    if (!p.city.trim()) return setErr(t('onboarding.errCity'));
    if (!p.roleKey && !(p.customTitle ?? '').trim()) return setErr(t('onboarding.errRole'));
    if (types.includes('part_time') && !(p.hoursPerWeek > 0)) return setErr(t('onboarding.errHours'));
    setErr('');
    onSubmit({
      ...p,
      name: p.name.trim(),
      customTitle: p.roleKey ? undefined : (p.customTitle ?? '').trim(),
      city: p.city.trim(),
      moreCities: workCities(p).slice(1),
      experience: Math.min(50, Math.round(num(exp))),
      experienceMonths: Math.min(11, Math.round(num(expMonths))),
      salary: num(pay),
      bio: p.bio.trim(),
      jobTypes: types,
      hoursPerWeek: needsHours ? p.hoursPerWeek : 0,
    });
  };

  return (
    <View style={{ gap: 18 }}>
      <PhotoField uri={p.photoUri} name={p.name} onChange={(u) => set('photoUri', u)} />
      <Field label={t('auth.fullName')} value={p.name} onChangeText={(v) => set('name', v)} maxLength={60} />
      <Group title={t('onboarding.category')}>
        <CategoryChips
          value={p.category}
          onChange={(c) => setP((x) => ({ ...x, category: c, roleKey: undefined, customTitle: undefined, alsoOpenTo: x.alsoOpenTo.filter((a) => a !== c) }))}
        />
      </Group>
      <Group title={t('onboarding.role')}>
        <RoleChips
          category={p.category}
          roleKey={p.roleKey}
          custom={p.customTitle}
          onPick={(r, c) => setP((x) => ({ ...x, roleKey: r, customTitle: c }))}
        />
      </Group>
      <CountryCity
        country={p.country}
        city={p.city}
        onCountry={(c) => setP((x) => ({ ...x, country: c, period: countryInfo(c).defaultPeriod }))}
        more={p.moreCities}
        multi
        onCities={(c, m) => setP((x) => ({ ...x, city: c, moreCities: m }))}
      />
      <Group title={t('onboarding.experience')}>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Field label={t('onboarding.experienceYears')} value={exp} onChangeText={setExp} keyboardType="number-pad" maxLength={2} style={{ flex: 1 }} />
          <Field label={t('onboarding.experienceMonths')} value={expMonths} onChangeText={setExpMonths} keyboardType="number-pad" maxLength={2} placeholder="0-11" style={{ flex: 1 }} />
        </View>
      </Group>
      <Group title={t('onboarding.workType')} hint={t('onboarding.workTypeHint')}>
        <View style={styles.wrap}>
          {JOB_TYPES.map((jt) => (
            <Chip
              key={jt}
              label={t(`jobType.${jt}`)}
              selected={types.includes(jt)}
              onPress={() => set('jobTypes', types.includes(jt) ? types.filter((x) => x !== jt) : [...types, jt])}
            />
          ))}
        </View>
      </Group>
      {needsHours ? (
        <Group title={t('onboarding.hoursPerWeek')} hint={t('onboarding.hoursHint')}>
          <View style={styles.wrap}>
            {HOUR_CHOICES.map((h) => (
              <Chip key={h} label={t('onboarding.hoursUnit', { count: h })} selected={p.hoursPerWeek === h} onPress={() => set('hoursPerWeek', h)} />
            ))}
          </View>
        </Group>
      ) : null}
      <Group title={`${t('onboarding.expectedPay')} (${sym})`}>
        <Field label={t('onboarding.expectedPay')} value={pay} onChangeText={setPay} keyboardType="decimal-pad" maxLength={9} />
        <PeriodSegment value={p.period} onChange={(v) => set('period', v)} />
        {num(pay) > 0 ? (
          <AppText variant="small" style={{ marginLeft: 4 }}>
            {t('onboarding.payEquiv', { hour: money(eq.hour), month: money(eq.month), year: money(eq.year) })}
          </AppText>
        ) : null}
      </Group>
      <Group title={t('onboarding.skills')}>
        <SkillPicker category={p.category} value={p.skills} onChange={(v) => set('skills', v)} />
      </Group>
      <Field label={t('onboarding.bio')} hint={t('onboarding.bioHint')} value={p.bio} onChangeText={(v) => set('bio', v)} multiline maxLength={400} />
      <Group title={t('onboarding.searchArea')}>
        <Segmented<SearchScope>
          options={(['city', 'country', 'anywhere'] as SearchScope[]).map((s) => ({ value: s, label: t(`scope.${s}`) }))}
          value={p.scope}
          onChange={(v) => set('scope', v)}
        />
      </Group>
      <ErrorText>{err}</ErrorText>
      <Button label={submitLabel} onPress={submit} />
    </View>
  );
}

/* ---------------- candidate onboarding in short steps ---------------- */

const STEP_TITLES = ['stepRole', 'stepPlace', 'stepPay', 'stepAbout'] as const;

/**
 * The same profile as CandidateForm, asked 4 short steps at a time with a progress bar. Only the role and the
 * city are required, so after step 2 anyone can "Skip for now" and start swiping; the rest can be added later.
 */
export function CandidateWizard({
  initial,
  onSubmit,
  onStepChange,
}: {
  initial: CandidateProfile;
  onSubmit: (p: CandidateProfile) => void;
  onStepChange?: () => void;
}) {
  const { t, lang } = useTr();
  const [step, setStep] = useState(0);
  const [p, setP] = useState<CandidateProfile>(initial);
  const [exp, setExp] = useState(String(initial.experience || ''));
  const [expMonths, setExpMonths] = useState(String(initial.experienceMonths || ''));
  const [pay, setPay] = useState(initial.salary ? String(initial.salary) : '');
  const [err, setErr] = useState('');
  const set = <K extends keyof CandidateProfile>(k: K, v: CandidateProfile[K]) => setP((x) => ({ ...x, [k]: v }));
  const types = p.jobTypes ?? [];
  const needsHours = types.includes('part_time') || types.includes('contract');
  const sym = countryInfo(p.country).symbol;
  const eq = payEquivalents(num(pay), p.period);
  const money = (n: number) => `${sym}${formatAmount(n, lang)}`;
  const total = STEP_TITLES.length;

  const go = (n: number) => {
    setErr('');
    setStep(n);
    onStepChange?.();
  };
  const build = (): CandidateProfile => ({
    ...p,
    name: p.name.trim(),
    customTitle: p.roleKey ? undefined : (p.customTitle ?? '').trim(),
    city: p.city.trim(),
    moreCities: workCities(p).slice(1),
    experience: Math.min(50, Math.round(num(exp))),
    experienceMonths: Math.min(11, Math.round(num(expMonths))),
    salary: num(pay),
    bio: p.bio.trim(),
    jobTypes: types,
    hoursPerWeek: needsHours ? p.hoursPerWeek : 0,
  });
  const problem = (s: number): string => {
    if (s === 0 && !p.roleKey && !(p.customTitle ?? '').trim()) return t('onboarding.errRole');
    if (s === 1 && !p.city.trim()) return t('onboarding.errCity');
    if (s === 2 && types.includes('part_time') && !(p.hoursPerWeek > 0)) return t('onboarding.errHours');
    return '';
  };
  const next = () => {
    const e = problem(step);
    if (e) return setErr(e);
    if (step < total - 1) go(step + 1);
    else onSubmit(build());
  };

  return (
    <View style={{ gap: 18 }}>
      <View style={{ gap: 8 }}>
        <View style={styles.stepTop}>
          <AppText variant="small">{t('onboarding.step', { n: step + 1, total })}</AppText>
          {step > 0 ? (
            <Pressable onPress={() => go(step - 1)} accessibilityRole="button" accessibilityLabel={t('onboarding.backStep')} hitSlop={10}>
              <AppText variant="small" style={{ color: colors.red }}>
                {t('onboarding.backStep')}
              </AppText>
            </Pressable>
          ) : null}
        </View>
        <View style={styles.track} accessibilityRole="progressbar" accessibilityValue={{ min: 1, max: total, now: step + 1 }}>
          <View style={[styles.fill, { width: `${((step + 1) / total) * 100}%` }]} />
        </View>
      </View>

      <AppText variant="title">{t(`onboarding.${STEP_TITLES[step]}`)}</AppText>
      {step === total - 1 ? <AppText variant="dim">{t('onboarding.stepOptional')}</AppText> : null}

      {step === 0 ? (
        <>
          <Group title={t('onboarding.category')}>
            <CategoryChips
              value={p.category}
              onChange={(c) => setP((x) => ({ ...x, category: c, roleKey: undefined, customTitle: undefined, alsoOpenTo: x.alsoOpenTo.filter((a) => a !== c) }))}
            />
          </Group>
          <Group title={t('onboarding.role')}>
            <RoleChips category={p.category} roleKey={p.roleKey} custom={p.customTitle} onPick={(r, c) => setP((x) => ({ ...x, roleKey: r, customTitle: c }))} />
          </Group>
        </>
      ) : null}

      {step === 1 ? (
        <>
          <CountryCity
            country={p.country}
            city={p.city}
            onCountry={(c) => setP((x) => ({ ...x, country: c, period: countryInfo(c).defaultPeriod }))}
            more={p.moreCities}
            multi
            onCities={(c, m) => setP((x) => ({ ...x, city: c, moreCities: m }))}
          />
          <Group title={t('onboarding.searchArea')}>
            <Segmented<SearchScope>
              options={(['city', 'country', 'anywhere'] as SearchScope[]).map((s) => ({ value: s, label: t(`scope.${s}`) }))}
              value={p.scope}
              onChange={(v) => set('scope', v)}
            />
          </Group>
        </>
      ) : null}

      {step === 2 ? (
        <>
          <Group title={t('onboarding.experience')}>
            <View style={{ flexDirection: 'row', gap: 12 }}>
              <Field label={t('onboarding.experienceYears')} value={exp} onChangeText={setExp} keyboardType="number-pad" maxLength={2} style={{ flex: 1 }} />
              <Field label={t('onboarding.experienceMonths')} value={expMonths} onChangeText={setExpMonths} keyboardType="number-pad" maxLength={2} placeholder="0-11" style={{ flex: 1 }} />
            </View>
          </Group>
          <Group title={t('onboarding.workType')} hint={t('onboarding.workTypeHint')}>
            <View style={styles.wrap}>
              {JOB_TYPES.map((jt) => (
                <Chip key={jt} label={t(`jobType.${jt}`)} selected={types.includes(jt)} onPress={() => set('jobTypes', types.includes(jt) ? types.filter((x) => x !== jt) : [...types, jt])} />
              ))}
            </View>
          </Group>
          {needsHours ? (
            <Group title={t('onboarding.hoursPerWeek')} hint={t('onboarding.hoursHint')}>
              <View style={styles.wrap}>
                {HOUR_CHOICES.map((h) => (
                  <Chip key={h} label={t('onboarding.hoursUnit', { count: h })} selected={p.hoursPerWeek === h} onPress={() => set('hoursPerWeek', h)} />
                ))}
              </View>
            </Group>
          ) : null}
          <Group title={`${t('onboarding.expectedPay')} (${sym})`}>
            <Field label={t('onboarding.expectedPay')} value={pay} onChangeText={setPay} keyboardType="decimal-pad" maxLength={9} />
            <PeriodSegment value={p.period} onChange={(v) => set('period', v)} />
            {num(pay) > 0 ? (
              <AppText variant="small" style={{ marginLeft: 4 }}>
                {t('onboarding.payEquiv', { hour: money(eq.hour), month: money(eq.month), year: money(eq.year) })}
              </AppText>
            ) : null}
          </Group>
        </>
      ) : null}

      {step === 3 ? (
        <>
          <PhotoField uri={p.photoUri} name={p.name} onChange={(u) => set('photoUri', u)} />
          <Group title={t('onboarding.skills')}>
            <SkillPicker category={p.category} value={p.skills} onChange={(v) => set('skills', v)} />
          </Group>
          <Field label={t('onboarding.bio')} hint={t('onboarding.bioHint')} value={p.bio} onChangeText={(v) => set('bio', v)} multiline maxLength={400} />
        </>
      ) : null}

      <ErrorText>{err}</ErrorText>
      <Button
        label={step === total - 1 ? t('onboarding.start') : t('onboarding.next')}
        onPress={next}
      />
      {step >= 2 ? (
        <>
          {step === 2 ? <Button label={t('onboarding.skip')} variant="ghost" onPress={() => onSubmit(build())} /> : null}
          <AppText variant="small" style={{ textAlign: 'center', color: colors.textFaint }}>
            {t('onboarding.skipHint')}
          </AppText>
        </>
      ) : null}
    </View>
  );
}

/* ---------------- company ---------------- */

export function CompanyForm({
  initial,
  submitLabel,
  onSubmit,
}: {
  initial: CompanyProfile;
  submitLabel: string;
  onSubmit: (p: CompanyProfile) => void;
}) {
  const { t } = useTr();
  const [p, setP] = useState<CompanyProfile>(initial);
  const [err, setErr] = useState('');
  const set = <K extends keyof CompanyProfile>(k: K, v: CompanyProfile[K]) => setP((x) => ({ ...x, [k]: v }));
  return (
    <View style={{ gap: 18 }}>
      <PhotoField uri={p.photoUri} name={p.name} onChange={(u) => set('photoUri', u)} />
      <Field label={t('auth.companyName')} value={p.name} onChangeText={(v) => set('name', v)} maxLength={60} />
      <Field label={t('onboarding.industry')} value={p.industry} onChangeText={(v) => set('industry', v)} maxLength={40} />
      <CountryCity country={p.country} city={p.city} onCountry={(c) => set('country', c)} onCities={(c) => set('city', c)} />
      <Field label={t('onboarding.about')} value={p.about} onChangeText={(v) => set('about', v)} multiline maxLength={400} />
      <ErrorText>{err}</ErrorText>
      <Button
        label={submitLabel}
        onPress={() => {
          if (!p.name.trim()) return setErr(t('onboarding.errName'));
          if (!p.city.trim()) return setErr(t('onboarding.errCity'));
          setErr('');
          onSubmit({ ...p, name: p.name.trim(), city: p.city.trim(), industry: p.industry.trim(), about: p.about.trim() });
        }}
      />
    </View>
  );
}

/* ---------------- job posting ---------------- */

export function JobForm({
  defaults,
  onSubmit,
}: {
  defaults: { country: CountryCode; city: string };
  onSubmit: (j: Omit<Job, 'id' | 'companyId' | 'company'>) => void;
}) {
  const { t } = useTr();
  const [category, setCategory] = useState<CategoryId>('kitchen');
  const [roleKey, setRoleKey] = useState<string | undefined>();
  const [custom, setCustom] = useState<string | undefined>();
  const [country, setCountry] = useState<CountryCode>(defaults.country);
  const [city, setCity] = useState(defaults.city);
  const [type, setType] = useState<JobType>('full_time');
  const [period, setPeriod] = useState<PayPeriod>(countryInfo(defaults.country).defaultPeriod);
  const [min, setMin] = useState('');
  const [max, setMax] = useState('');
  const [remote, setRemote] = useState(false);
  const [minExp, setMinExp] = useState('0');
  const [hMin, setHMin] = useState('');
  const [hMax, setHMax] = useState('');
  const [skills, setSkills] = useState<string[]>([]);
  const [about, setAbout] = useState('');
  const [err, setErr] = useState('');

  const submit = () => {
    if (!roleKey && !(custom ?? '').trim()) return setErr(t('jobs.errTitle'));
    const lo = num(min);
    const hi = num(max);
    if (hi < lo) return setErr(t('jobs.errPay'));
    const hasHours = type === 'part_time' || type === 'contract';
    const hlo = Math.round(num(hMin));
    const hhi = Math.round(num(hMax));
    if (hasHours && hhi > 0 && hhi < hlo) return setErr(t('jobs.errHours'));
    setErr('');
    onSubmit({
      roleKey,
      customTitle: roleKey ? undefined : (custom ?? '').trim(),
      about: about.trim() || undefined,
      category,
      country,
      city: city.trim() || '—',
      remote,
      type,
      pay: { min: lo, max: hi, currency: countryInfo(country).currency, period },
      skills,
      minExp: Math.min(50, Math.round(num(minExp))),
      hours: hasHours && hhi > 0 ? { min: hlo || hhi, max: hhi } : undefined,
    });
  };

  return (
    <View style={{ gap: 18 }}>
      <Group title={t('onboarding.category')}>
        <CategoryChips
          value={category}
          onChange={(c) => {
            setCategory(c);
            setRoleKey(undefined);
            setCustom(undefined);
          }}
        />
      </Group>
      <Group title={t('onboarding.role')}>
        <RoleChips
          category={category}
          roleKey={roleKey}
          custom={custom}
          onPick={(r, c) => {
            setRoleKey(r);
            setCustom(c);
          }}
        />
      </Group>
      <CountryCity
        country={country}
        city={city}
        onCountry={(c) => {
          setCountry(c);
          setPeriod(countryInfo(c).defaultPeriod);
        }}
        onCities={(c) => setCity(c)}
      />
      <Group title={t('jobs.type')}>
        <View style={styles.wrap}>
          {JOB_TYPES.map((jt) => (
            <Chip key={jt} label={t(`jobType.${jt}`)} selected={type === jt} onPress={() => setType(jt)} />
          ))}
        </View>
      </Group>
      {type === 'part_time' || type === 'contract' ? (
        <Group title={t('jobs.hours')}>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <Field label={t('jobs.hoursMin')} value={hMin} onChangeText={setHMin} keyboardType="number-pad" style={{ flex: 1 }} maxLength={2} />
            <Field label={t('jobs.hoursMax')} value={hMax} onChangeText={setHMax} keyboardType="number-pad" style={{ flex: 1 }} maxLength={2} />
          </View>
        </Group>
      ) : null}
      <Group title={`${t('jobs.minPay')} / ${t('jobs.maxPay')} (${countryInfo(country).symbol})`}>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Field label={t('jobs.minPay')} value={min} onChangeText={setMin} keyboardType="decimal-pad" style={{ flex: 1 }} maxLength={9} />
          <Field label={t('jobs.maxPay')} value={max} onChangeText={setMax} keyboardType="decimal-pad" style={{ flex: 1 }} maxLength={9} />
        </View>
        <PeriodSegment value={period} onChange={setPeriod} />
      </Group>
      <View style={styles.switchRow}>
        <AppText variant="body">{t('jobs.remote')}</AppText>
        <Switch value={remote} onValueChange={setRemote} trackColor={{ true: colors.red, false: colors.line }} thumbColor="#fff" />
      </View>
      <Field label={t('jobs.minExp')} value={minExp} onChangeText={setMinExp} keyboardType="number-pad" maxLength={2} />
      <Group title={t('onboarding.skills')}>
        <SkillPicker category={category} value={skills} onChange={setSkills} />
      </Group>
      <Field label={t('jobs.description')} value={about} onChangeText={setAbout} multiline maxLength={600} />
      <ErrorText>{err}</ErrorText>
      <Button label={t('jobs.post')} onPress={submit} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  stepTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 4 },
  track: { height: 6, borderRadius: 3, backgroundColor: colors.surfaceHi, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3, backgroundColor: colors.red },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 4 },
});
