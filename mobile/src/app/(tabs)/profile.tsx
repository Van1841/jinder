import { router } from 'expo-router';
import React from 'react';
import { ScrollView, StyleSheet, Switch, View } from 'react-native';
import { LanguageButton, ScreenHeader } from '@/components/chrome';
import { AppText, Button, Panel } from '@/components/ui';
import { Avatar } from '@/components/Avatar';
import { VerifiedBadge } from '@/components/VerifiedBadge';
import { VerifyCard } from '@/components/VerifyCard';
import { DEMO_DATA } from '@/config';
import { useTr } from '@/i18n';
import { confirmAction, notify } from '@/lib/confirm';
import { countryName } from '@/core/countries';
import { workCities } from '@/core/logic';
import { candTitle, experienceLabel, expectedPayLine } from '@/lib/display';
import { getMe, useStore } from '@/store';
import { registerForPush, unregisterFromPush } from '@/lib/push';
import { useUi } from '@/store/ui';
import { colors } from '@/theme';

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <AppText variant="small">{label}</AppText>
      <AppText variant="body" style={{ flexShrink: 1, textAlign: 'right' }}>
        {value}
      </AppText>
    </View>
  );
}

export default function Profile() {
  const { t, lang } = useTr();
  const me = useStore((s) => getMe(s));
  const signOut = useStore((s) => s.signOut);
  const resetAll = useStore((s) => s.resetAll);
  const pushEnabled = useStore((s) => s.pushEnabled);
  if (!me) return null;
  const c = me.candidate;
  const co = me.company;
  const name = c?.name ?? co?.name ?? '';

  return (
    <View style={styles.root}>
      <ScreenHeader title={t('profile.title')} />
      <ScrollView contentContainerStyle={styles.body}>
        <Panel style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <Avatar name={name} uri={c?.photoUri ?? co?.photoUri} size={60} border={colors.red} />
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <AppText variant="h2" numberOfLines={1} style={{ flexShrink: 1 }}>
                {name}
              </AppText>
              <VerifiedBadge id={me.id} size={20} />
            </View>
            <AppText variant="small" numberOfLines={1}>
              {me.email}
            </AppText>
            <AppText variant="small" style={{ color: colors.red, fontWeight: '700' }}>
              {me.role === 'candidate' ? t('profile.seeker') : t('profile.employer')}
            </AppText>
          </View>
        </Panel>

        <VerifyCard me={me} />

        {c ? (
          <Panel style={{ gap: 12 }}>
            <Row label={t('onboarding.role')} value={candTitle(t, c)} />
            <Row label={t('onboarding.category')} value={t(`categories.${c.category}`)} />
            <Row label={t('onboarding.city')} value={`${workCities(c).join(', ')}, ${countryName(c.country, lang)}`} />
            <Row label={t('onboarding.experience')} value={experienceLabel(t, c.experience, c.experienceMonths)} />
            <Row label={t('onboarding.expectedPay')} value={expectedPayLine(t, c, lang)} />
            <Row label={t('profile.searchArea')} value={t(`scope.${c.scope}`)} />
            {c.resumeName ? <Row label={t('profile.resume')} value={c.resumeName} /> : null}
            <Row label={t('onboarding.workType')} value={(c.jobTypes ?? []).length ? c.jobTypes.map((x) => t(`jobType.${x}`)).join(', ') : t('tw.anyType')} />
            {c.hoursPerWeek ? <Row label={t('onboarding.hoursPerWeek')} value={t('onboarding.hoursUnit', { count: c.hoursPerWeek })} /> : null}
          </Panel>
        ) : null}
        {co ? (
          <Panel style={{ gap: 12 }}>
            <Row label={t('onboarding.industry')} value={co.industry || '—'} />
            <Row label={t('onboarding.city')} value={`${co.city}, ${countryName(co.country, lang)}`} />
          </Panel>
        ) : null}

        <Panel style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <AppText variant="h2">{t('notif.title')}</AppText>
            <AppText variant="small">{t('notif.sub')}</AppText>
          </View>
          <Switch
            value={pushEnabled}
            accessibilityLabel={t('notif.title')}
            trackColor={{ false: colors.line, true: colors.red }}
            onValueChange={(on) => {
              useStore.getState().setPushEnabled(on);
              if (on) void registerForPush(me.id, me.role);
              else void unregisterFromPush();
            }}
          />
        </Panel>

        <Button label={t('profile.edit')} onPress={() => router.push('/edit-profile')} />
        {me.role === 'candidate' ? <Button label={t('discover.helpTitle')} variant="ghost" onPress={() => useUi.getState().openTw('chat')} /> : null}

        <View style={{ gap: 10, marginTop: 6 }}>
          <LanguageButton />
        </View>

        <Button
          label={t('profile.logout')}
          variant="ghost"
          onPress={() => {
            signOut();
            router.replace('/');
          }}
        />
        <Button
          label={t('profile.reset')}
          variant="danger"
          onPress={() =>
            confirmAction({
              title: t('profile.resetTitle'),
              body: t('profile.resetBody'),
              yes: t('common.delete'),
              no: t('common.cancel'),
              onYes: () => {
                void (async () => {
                  const ok = await resetAll();
                  if (!ok) {
                    notify(t('profile.resetFailedTitle'), t('profile.resetFailedBody'));
                    return;
                  }
                  router.replace('/');
                })();
              },
            })
          }
        />
        {DEMO_DATA ? (
          <AppText variant="small" style={{ color: colors.textFaint, textAlign: 'center' }}>
            {t('profile.demoNote')}
          </AppText>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  body: { padding: 20, gap: 14, paddingBottom: 48 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 16 },
  avatar: { width: 60, height: 60, borderRadius: 30, backgroundColor: colors.redSoft, borderWidth: 1, borderColor: colors.red, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: colors.white, fontSize: 22, fontWeight: '800' },
});
