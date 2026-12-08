import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useMemo } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { ScreenHeader } from '@/components/chrome';
import { AppText, Button, PressableScale } from '@/components/ui';
import { useTr } from '@/i18n';
import { confirmAction } from '@/lib/confirm';
import { jobTitle, payLine } from '@/lib/display';
import { getMe, useStore } from '@/store';
import { colors, radius } from '@/theme';

export default function Jobs() {
  const { t, lang } = useTr();
  const me = useStore((s) => getMe(s));
  const jobs = useStore((s) => s.jobs);
  const deleteJob = useStore((s) => s.deleteJob);
  const mine = useMemo(() => jobs.filter((j) => j.companyId === me?.id), [jobs, me?.id]);

  return (
    <View style={styles.root}>
      <ScreenHeader title={t('jobs.myJobs')} />
      <ScrollView contentContainerStyle={styles.body}>
        <Button label={t('jobs.postTitle')} onPress={() => router.push('/post-job')} />
        {mine.length === 0 ? (
          <AppText variant="dim" style={{ textAlign: 'center', marginTop: 24 }}>
            {t('jobs.none')}
          </AppText>
        ) : (
          mine.map((j, i) => (
            <Animated.View key={j.id} entering={FadeInDown.delay(60 * i)} style={styles.item}>
              <View style={{ flex: 1, gap: 2 }}>
                <AppText variant="h2" numberOfLines={1}>
                  {jobTitle(t, j)}
                </AppText>
                <AppText variant="small">
                  {t(`categories.${j.category}`)} · {j.city}
                </AppText>
                <AppText variant="small" style={{ color: colors.red, fontWeight: '700' }}>
                  {payLine(t, j.pay, lang)}
                </AppText>
              </View>
              <PressableScale
                accessibilityLabel={t('common.delete')}
                onPress={() =>
                  confirmAction({
                    title: t('jobs.deleteTitle'),
                    body: t('jobs.deleteBody'),
                    yes: t('common.delete'),
                    no: t('common.cancel'),
                    onYes: () => deleteJob(j.id),
                  })
                }
                style={styles.del}
              >
                <Ionicons name="trash-outline" size={20} color={colors.textDim} />
              </PressableScale>
            </Animated.View>
          ))
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  body: { padding: 20, gap: 12, paddingBottom: 40 },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 16,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
  },
  del: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceHi },
});
