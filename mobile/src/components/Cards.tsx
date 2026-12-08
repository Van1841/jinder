import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/typography';
import { CATEGORIES } from '@/core/catalog';
import { hashIndex, initials } from '@/core/format';
import { DEMO_DATA } from '@/config';
import { hasPay, isDemoJob } from '@/core/external';
import { confirmAction } from '@/lib/confirm';
import type { Candidate, CategoryId, Job } from '@/core/types';
import { useTr } from '@/i18n';
import { openPosting, postedAgo } from '@/lib/external';
import { getBadges, getProof, useStore } from '@/store';
import { candBio, candTitle, experienceLabel, expectedPayLine, jobAbout, jobTitle, payLine, skillLabel } from '@/lib/display';
import { cardGradients, colors, radius } from '@/theme';
import { Avatar } from './Avatar';
import { VerifiedBadge } from './VerifiedBadge';
import { GradeBadge } from './GradeBadge';
import { AppText } from './ui';

type IconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

export const categoryIcon = (id: CategoryId): IconName =>
  (CATEGORIES.find((c) => c.id === id)?.icon ?? 'briefcase') as IconName;

function Hero({ seed, category, avatarText, round, photoUri, expanded }: { seed: string; category: CategoryId; avatarText: string; round?: boolean; photoUri?: string; expanded?: boolean }) {
  const { t } = useTr();
  const [a, b] = cardGradients[hashIndex(seed, cardGradients.length)];
  return (
    <LinearGradient colors={[a, b]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.hero, expanded && styles.heroExpanded]}>
      <MaterialCommunityIcons name={categoryIcon(category)} size={190} color="rgba(255,255,255,0.07)" style={styles.heroIcon} />
      {photoUri ? (
        <Avatar name={avatarText} uri={photoUri} blurred size={96} radius={round ? 48 : 26} bg="rgba(255,255,255,0.08)" border="rgba(255,255,255,0.16)" hiddenLabel={t('photo.hidden')} />
      ) : (
        <View style={[styles.avatar, round && { borderRadius: 48 }]}>
          <Text style={styles.avatarText}>{avatarText}</Text>
        </View>
      )}
      <LinearGradient colors={['transparent', colors.surface]} style={styles.heroFade} />
    </LinearGradient>
  );
}

function Skills({ items, all }: { items: string[]; all?: boolean }) {
  const { t } = useTr();
  return (
    <View style={styles.chips}>
      {(all ? items : items.slice(0, 5)).map((s) => (
        <View key={s} style={styles.skill}>
          <Text style={styles.skillText}>{skillLabel(t, s)}</Text>
        </View>
      ))}
    </View>
  );
}

export function JobCardBody({ job, expanded }: { job: Job; expanded?: boolean }) {
  const { t, lang } = useTr();
  const companyPhoto = useStore((s) => s.users.find((u) => u.id === job.companyId)?.company?.photoUri);
  return (
    <View style={[styles.card, expanded && styles.cardExpanded]}>
      <Hero seed={job.company} category={job.category} avatarText={initials(job.company)} photoUri={companyPhoto} expanded={expanded} />
      <View style={styles.info}>
        {job.external || isDemoJob(job) ? (
          <View style={styles.badgeRow}>
            {DEMO_DATA ? (
              <View style={[styles.badge, job.external ? styles.badgeReal : styles.badgeDemo]}>
                <Text style={[styles.badgeText, job.external ? { color: colors.green } : { color: colors.textDim }]}>{job.external ? t('ext.badgeReal') : t('ext.badgeDemo')}</Text>
              </View>
            ) : (
              <View />
            )}
            {job.external ? (
              <Pressable
                onPress={() =>
                  confirmAction({
                    title: t('ext.reportTitle'),
                    body: t('ext.reportBody'),
                    yes: t('ext.reportYes'),
                    no: t('tw.notNow'),
                    onYes: () => useStore.getState().reportJob(job.id),
                  })
                }
                accessibilityRole="button"
                accessibilityLabel={t('ext.report')}
                style={styles.reportBtn}
              >
                <Ionicons name="flag-outline" size={13} color={colors.textFaint} />
                <Text style={styles.reportText}>{t('ext.report')}</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
        <AppText variant="label" style={{ color: colors.red }}>
          {t(`categories.${job.category}`)}
        </AppText>
        <AppText variant="title" numberOfLines={expanded ? undefined : 2}>
          {jobTitle(t, job)}
        </AppText>
        <View style={styles.nameRow}>
          <AppText variant="dim" numberOfLines={expanded ? undefined : 1} style={{ flexShrink: 1 }}>
            {[job.company, job.city, job.remote ? t('card.remote') : ''].filter(Boolean).join(' · ')}
          </AppText>
          <VerifiedBadge id={job.companyId} size={16} />
        </View>
        {job.external ? (
          <Pressable
            onPress={() => void openPosting(job.external!.url)}
            accessibilityRole="link"
            accessibilityLabel={t('ext.via', { source: job.external.sourceName })}
            style={styles.via}
          >
            <Ionicons name="globe-outline" size={13} color={colors.textDim} />
            <Text style={styles.viaText} numberOfLines={1}>
              {[t('ext.via', { source: job.external.sourceName }), postedAgo(job.external.postedAt, lang)].filter(Boolean).join(' · ')}
            </Text>
          </Pressable>
        ) : null}
        <View style={styles.row}>
          <Text style={[styles.pay, !hasPay(job) && styles.payNone]}>{hasPay(job) ? payLine(t, job.pay, lang) : t('ext.payNotListed')}</Text>
          <View style={styles.tag}>
            <Text style={styles.tagText}>
              {t(`jobType.${job.type}`)}
              {job.hours ? ` · ${t('card.hoursWeek', { min: job.hours.min, max: job.hours.max })}` : ''}
            </Text>
          </View>
        </View>
        <Skills items={job.skills} all={expanded} />
        <AppText variant="dim" numberOfLines={expanded ? undefined : 3} style={{ marginTop: 10 }}>
          {jobAbout(t, job)}
        </AppText>
      </View>
    </View>
  );
}

export function CandidateCardBody({ c, expanded }: { c: Candidate; expanded?: boolean }) {
  const { t, lang } = useTr();
  const testResults = useStore((s) => s.testResults);
  const users = useStore((s) => s.users);
  const badges = getBadges({ testResults }, c.id);
  const proof = getProof({ users, testResults }, c.id);
  const types = (c.jobTypes ?? []).map((x) => t(`jobType.${x}`)).join(', ');
  return (
    <View style={[styles.card, expanded && styles.cardExpanded]}>
      <Hero seed={c.name} category={c.category} avatarText={initials(c.name)} round photoUri={c.photoUri} expanded={expanded} />
      <View style={styles.info}>
        <AppText variant="label" style={{ color: colors.red }}>
          {t(`categories.${c.category}`)}
        </AppText>
        <View style={styles.nameRow}>
          <AppText variant="title" numberOfLines={expanded ? undefined : 1} style={{ flexShrink: 1 }}>
            {c.name}
          </AppText>
          <VerifiedBadge id={c.id} size={22} />
        </View>
        <AppText variant="dim" numberOfLines={expanded ? undefined : 1}>
          {candTitle(t, c)} · {c.city}
        </AppText>
        <View style={styles.row}>
          <Text style={styles.pay}>{t('card.expects', { pay: expectedPayLine(t, c, lang) })}</Text>
          <View style={styles.tag}>
            <Text style={styles.tagText}>{experienceLabel(t, c.experience, c.experienceMonths)}</Text>
          </View>
        </View>
        {badges.length > 0 || proof.hasVideo || proof.hasResume ? (
          <View style={styles.proofRow}>
            {badges.map((b) => (
              <View key={b.category} style={styles.proofChip}>
                <Ionicons name="ribbon-outline" size={14} color={colors.green} />
                <Text style={styles.proofText}>{t('card.badge', { category: t(`categories.${b.category}`), score: b.pct, grade: b.grade })}</Text>
                <GradeBadge grade={b.grade} size="sm" />
              </View>
            ))}
            {proof.hasVideo ? (
              <View style={styles.proofChip}>
                <Ionicons name="videocam-outline" size={14} color={colors.red} />
                <Text style={styles.proofText}>{t('card.video')}</Text>
              </View>
            ) : null}
            {proof.hasResume ? (
              <View style={styles.proofChip}>
                <Ionicons name="document-text-outline" size={14} color={colors.red} />
                <Text style={styles.proofText}>{t('card.resume')}</Text>
              </View>
            ) : null}
          </View>
        ) : null}
        <Skills items={c.skills} all={expanded} />
        {types || c.hoursPerWeek ? (
          <AppText variant="small" style={{ marginTop: 8 }} numberOfLines={expanded ? undefined : 2}>
            {[types ? t('card.lookingFor', { types }) : '', c.hoursPerWeek ? t('card.available', { count: c.hoursPerWeek }) : ''].filter(Boolean).join(' · ')}
          </AppText>
        ) : null}
        <AppText variant="dim" numberOfLines={expanded ? undefined : 2} style={{ marginTop: 8 }}>
          {candBio(t, c)}
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flex: 1, backgroundColor: colors.surface, borderRadius: radius.xl, overflow: 'hidden', borderWidth: 1, borderColor: colors.line },
  nameRow: { flexDirection: 'row', alignItems: 'center' },
  cardExpanded: { flex: undefined },
  heroExpanded: { flex: undefined, height: 190 },
  hero: { flex: 1, minHeight: 110, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  heroIcon: { position: 'absolute', right: -30, bottom: -30 },
  heroFade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 80 },
  avatar: {
    width: 96,
    height: 96,
    borderRadius: 26,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: colors.white, fontSize: 34, fontWeight: '800', letterSpacing: 1 },
  info: { paddingHorizontal: 20, paddingBottom: 22, paddingTop: 6, gap: 4 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8, gap: 8 },
  pay: { color: colors.red, fontSize: 16, fontWeight: '800', flexShrink: 1 },
  payNone: { color: colors.textDim, fontSize: 14, fontWeight: '600' },
  badgeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
  badge: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: radius.pill, borderWidth: 1 },
  badgeReal: { borderColor: colors.green, backgroundColor: 'rgba(61,220,151,0.10)' },
  badgeDemo: { borderColor: colors.line, backgroundColor: colors.surfaceHi },
  badgeText: { fontSize: 11, fontWeight: '800', letterSpacing: 0.6, textTransform: 'uppercase' },
  reportBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 2, paddingHorizontal: 4 },
  reportText: { color: colors.textFaint, fontSize: 12, fontWeight: '600' },
  via: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', paddingVertical: 2 },
  viaText: { color: colors.textDim, fontSize: 12, fontWeight: '600', textDecorationLine: 'underline' },
  tag: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.line },
  tagText: { color: colors.textDim, fontSize: 12, fontWeight: '600' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  skill: { paddingHorizontal: 11, paddingVertical: 5, borderRadius: radius.pill, backgroundColor: colors.redSoft },
  skillText: { color: '#FF9DA0', fontSize: 12, fontWeight: '600' },
  proofRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  proofChip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surfaceHi },
  proofText: { color: colors.text, fontSize: 12, fontWeight: '700' },
});
