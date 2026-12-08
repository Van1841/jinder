import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useMemo } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { ScreenHeader } from '@/components/chrome';
import { AppText, PressableScale } from '@/components/ui';
import { Avatar } from '@/components/Avatar';
import { hashIndex } from '@/core/format';
import { useTr } from '@/i18n';
import { notify } from '@/lib/confirm';
import { openPosting, postedAgo } from '@/lib/external';
import { jobTitle } from '@/lib/display';
import { counterpart } from '@/lib/matches';
import { getMe, useStore } from '@/store';
import { cardGradients, colors, radius } from '@/theme';

export default function Matches() {
  const { t, lang } = useTr();
  const me = useStore((s) => getMe(s));
  const users = useStore((s) => s.users);
  const jobs = useStore((s) => s.jobs);
  const matches = useStore((s) => s.matches);
  const saved = useStore((s) => s.saved);

  const mine = useMemo(() => {
    if (!me) return [];
    return matches
      .filter((m) => (me.role === 'candidate' ? m.candidateId === me.id : m.companyId === me.id))
      .sort((a, b) => b.createdAt - a.createdAt);
  }, [matches, me]);

  if (!me) return null;
  const savedJobs = me.role === 'candidate' ? saved : [];

  return (
    <View style={styles.root}>
      <ScreenHeader title={t('matches.title')} />
      {mine.length === 0 && savedJobs.length === 0 ? (
        <Animated.View entering={FadeInDown} style={styles.empty}>
          <Ionicons name="chatbubbles-outline" size={54} color={colors.red} />
          <AppText variant="title">{t('matches.emptyTitle')}</AppText>
          <AppText variant="dim" style={{ textAlign: 'center' }}>
            {t('matches.emptySub')}
          </AppText>
        </Animated.View>
      ) : (
        <ScrollView contentContainerStyle={styles.body}>
          {mine.map((m, i) => {
            const o = counterpart({ users, jobs }, me, m, t);
            const last = m.messages[m.messages.length - 1];
            const [a] = cardGradients[hashIndex(o.name, cardGradients.length)];
            return (
              <Animated.View key={m.id} entering={FadeInDown.delay(50 * i)}>
                <PressableScale onPress={() => router.push(`/chat/${m.id}`)} style={styles.item} accessibilityLabel={o.name}>
                  <Avatar name={o.name} uri={o.photoUri} size={52} bg={a} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <AppText variant="h2" numberOfLines={1}>
                      {o.name}
                    </AppText>
                    <AppText variant="small" numberOfLines={1}>
                      {last ? last.text : o.line}
                    </AppText>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={colors.textFaint} />
                </PressableScale>
              </Animated.View>
            );
          })}
          {savedJobs.length ? (
            <View style={{ gap: 10, marginTop: mine.length ? 14 : 0 }}>
              <AppText variant="h2">{t('ext.savedTitle')}</AppText>
              <AppText variant="small">{t('ext.savedHint')}</AppText>
              {savedJobs.map((j) => (
                <View key={j.id} style={styles.item}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <AppText variant="h2" numberOfLines={2}>
                      {jobTitle(t, j)}
                    </AppText>
                    <AppText variant="small" numberOfLines={1}>
                      {[j.company, j.city].filter(Boolean).join(' · ')}
                    </AppText>
                    <AppText variant="small" numberOfLines={1}>
                      {[t('ext.via', { source: j.external?.sourceName ?? '' }), postedAgo(j.external?.postedAt ?? 0, lang)].filter(Boolean).join(' · ')}
                    </AppText>
                  </View>
                  <PressableScale
                    onPress={async () => {
                      if (j.external && !(await openPosting(j.external.url))) notify(t('ext.openFailedTitle'), t('ext.openFailed'));
                    }}
                    style={styles.openBtn}
                    accessibilityLabel={t('ext.open', { source: j.external?.sourceName ?? '' })}
                  >
                    <Ionicons name="open-outline" size={20} color="#fff" />
                  </PressableScale>
                  <PressableScale onPress={() => useStore.getState().unsaveExternal(j.id)} style={styles.removeBtn} accessibilityLabel={t('ext.remove')}>
                    <Ionicons name="close" size={20} color={colors.textDim} />
                  </PressableScale>
                </View>
              ))}
            </View>
          ) : null}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  body: { padding: 20, gap: 10, paddingBottom: 40 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 32 },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 14,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
  },
  openBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.red, alignItems: 'center', justifyContent: 'center' },
  removeBtn: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  avatar: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)' },
  avatarText: { color: '#fff', fontWeight: '800', fontSize: 18 },
});
