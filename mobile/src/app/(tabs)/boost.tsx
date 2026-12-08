import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '@/components/typography';
import Animated, {
  Easing,
  FadeInDown,
  useAnimatedProps,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';
import { categoryIcon } from '@/components/Cards';
import { ringPath } from '@/components/ringPath';
import { ScreenHeader } from '@/components/chrome';
import { GradeBadge } from '@/components/GradeBadge';
import { VideoModal } from '@/components/VideoModal';
import { AppText, Button, ErrorText, Panel, PressableScale } from '@/components/ui';
import { CATEGORY_IDS } from '@/core/catalog';
import { profileStrength } from '@/core/skilltest';
import type { CategoryId } from '@/core/types';
import { useTr } from '@/i18n';
import { goTo } from '@/lib/nav';
import { MAX_RESUME_MB, openResume, pickResume } from '@/lib/resume';
import { MAX_VIDEO_MB, MAX_VIDEO_SECONDS, pickVideo } from '@/lib/video';
import { getBest, getMe, getProof, getRetakeWait, useStore } from '@/store';
import { colors, radius } from '@/theme';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const R = 52;
const C = 2 * Math.PI * R;

function StrengthRing({ pct }: { pct: number }) {
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withTiming(pct / 100, { duration: 900, easing: Easing.out(Easing.cubic) });
  }, [pct, p]);
  const props = useAnimatedProps(() => ({ strokeDashoffset: C * (1 - p.value) }));
  return (
    <View style={{ width: 124, height: 124, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={124} height={124} viewBox="0 0 124 124" style={StyleSheet.absoluteFill}>
        <Circle cx={62} cy={62} r={R} stroke={colors.line} strokeWidth={10} fill="none" />
        <AnimatedPath d={ringPath(62, 62, R)}
         
         
         
          stroke={colors.red}
          strokeWidth={10}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${C}`}
          animatedProps={props}
         
         
        />
      </Svg>
      <Text style={styles.pct}>{pct}%</Text>
    </View>
  );
}

export default function Boost() {
  const { t } = useTr();
  const me = useStore((s) => getMe(s));
  const users = useStore((s) => s.users);
  const testResults = useStore((s) => s.testResults);
  const testStarts = useStore((s) => s.testStarts);
  const setVideo = useStore((s) => s.setVideo);
  const setResume = useStore((s) => s.setResume);
  const [rmsg, setRmsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [watching, setWatching] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  const p = me?.candidate;
  const state = useMemo(() => ({ users, testResults, testStarts }), [users, testResults, testStarts]);
  const proof = useMemo(() => (me ? getProof(state, me.id) : null), [state, me]);
  const strength = useMemo(() => (p && proof ? profileStrength(p, proof) : null), [p, proof]);

  if (!me || !p || !proof || !strength) return null;

  const mine: CategoryId[] = [p.category, ...p.alsoOpenTo];
  const others = CATEGORY_IDS.filter((c) => !mine.includes(c));
  const list = showAll ? [...mine, ...others] : mine;

  const add = async (source: 'camera' | 'library') => {
    setBusy(true);
    setMsg(null);
    const res = await pickVideo(source);
    setBusy(false);
    if (res.ok) {
      setVideo(res.uri);
      return setMsg({ text: t('boost.videoAdded'), ok: true });
    }
    if (res.error === 'cancelled') return;
    const text =
      res.error === 'tooBig' ? t('boost.videoTooBig', { mb: MAX_VIDEO_MB })
      : res.error === 'tooLong' ? t('boost.videoTooLong', { sec: MAX_VIDEO_SECONDS })
      : res.error === 'denied' ? t('boost.cameraDenied')
      : t('boost.videoFailed');
    setMsg({ text, ok: false });
  };

  const addResume = async () => {
    setBusy(true);
    setRmsg(null);
    const res = await pickResume();
    setBusy(false);
    if (res.ok) {
      setResume(res.uri, res.name);
      return setRmsg({ text: t('boost.resumeAdded'), ok: true });
    }
    if (res.error === 'cancelled') return;
    const text = res.error === 'tooBig' ? t('boost.resumeTooBig', { mb: MAX_RESUME_MB }) : res.error === 'badType' ? t('boost.resumeBadType') : t('boost.resumeFailed');
    setRmsg({ text, ok: false });
  };

  return (
    <View style={styles.root}>
      <ScreenHeader title={t('boost.title')} />
      <ScrollView contentContainerStyle={styles.body}>
        <AppText variant="dim">{t('boost.sub')}</AppText>

        {/* strength */}
        <Animated.View entering={FadeInDown.delay(60)}>
          <Panel style={{ flexDirection: 'row', alignItems: 'center', gap: 18 }}>
            <StrengthRing pct={strength.pct} />
            <View style={{ flex: 1, gap: 6 }}>
              <AppText variant="h2">{t('boost.strength')}</AppText>
              {strength.todo.length ? (
                <>
                  <AppText variant="small">{t('boost.todoTitle')}</AppText>
                  {strength.todo.map((k) => (
                    <View key={k} style={styles.todoRow}>
                      <Ionicons name="add-circle-outline" size={16} color={colors.red} />
                      <AppText variant="small" style={{ color: colors.text, flex: 1 }}>
                        {t(`boost.todo.${k}`)}
                      </AppText>
                    </View>
                  ))}
                </>
              ) : (
                <AppText variant="small" style={{ color: colors.green }}>
                  100%
                </AppText>
              )}
            </View>
          </Panel>
        </Animated.View>

        {/* video */}
        <Animated.View entering={FadeInDown.delay(140)}>
          <Panel style={{ gap: 12 }}>
            <View style={styles.rowHead}>
              <MaterialCommunityIcons name="video-outline" size={22} color={colors.red} />
              <AppText variant="h2">{t('boost.videoTitle')}</AppText>
              {proof.hasVideo ? <Ionicons name="checkmark-circle" size={20} color={colors.green} /> : null}
            </View>
            <AppText variant="dim">{t('boost.videoSub')}</AppText>
            {proof.hasVideo ? (
              <View style={{ gap: 10 }}>
                <Button label={t('discover.watchVideo')} onPress={() => setWatching(true)} icon={<Ionicons name="play" size={18} color="#fff" />} />
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <Button label={t('boost.replace')} variant="ghost" onPress={() => add('library')} disabled={busy} style={{ flex: 1 }} />
                  <Button label={t('boost.remove')} variant="danger" onPress={() => { setVideo(undefined); setMsg(null); }} style={{ flex: 1 }} />
                </View>
              </View>
            ) : (
              <View style={{ gap: 10 }}>
                <Button label={t('boost.recordNow')} onPress={() => add('camera')} disabled={busy} icon={<Ionicons name="videocam" size={18} color="#fff" />} />
                <Button label={t('boost.fromGallery')} variant="ghost" onPress={() => add('library')} disabled={busy} />
              </View>
            )}
            {msg ? msg.ok ? <AppText variant="small" style={{ color: colors.green, textAlign: 'center' }}>{msg.text}</AppText> : <ErrorText>{msg.text}</ErrorText> : null}
            <AppText variant="small" style={{ color: colors.textFaint }}>
              {t('boost.consent')}
            </AppText>
          </Panel>
        </Animated.View>

        {/* resume */}
        <Animated.View entering={FadeInDown.delay(180)}>
          <Panel style={{ gap: 12 }}>
            <View style={styles.rowHead}>
              <Ionicons name="document-text-outline" size={22} color={colors.red} />
              <AppText variant="h2">{t('boost.resumeTitle')}</AppText>
              {proof.hasResume ? <Ionicons name="checkmark-circle" size={20} color={colors.green} /> : null}
            </View>
            <AppText variant="dim">{t('boost.resumeSub')}</AppText>
            {proof.hasResume ? (
              <View style={{ gap: 10 }}>
                <AppText variant="body" numberOfLines={1} style={{ fontWeight: '700' }}>
                  {p.resumeName}
                </AppText>
                <Button
                  label={t('discover.viewResume')}
                  icon={<Ionicons name="open-outline" size={18} color="#fff" />}
                  onPress={async () => {
                    const ok = await openResume(p.resumeUri as string, p.resumeName ?? 'CV');
                    if (!ok) setRmsg({ text: t('discover.resumeFailed'), ok: false });
                  }}
                />
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <Button label={t('boost.resumeReplace')} variant="ghost" onPress={addResume} disabled={busy} style={{ flex: 1 }} />
                  <Button label={t('boost.resumeRemove')} variant="danger" onPress={() => { setResume(undefined); setRmsg(null); }} style={{ flex: 1 }} />
                </View>
              </View>
            ) : (
              <Button label={t('boost.resumeUpload')} onPress={addResume} disabled={busy} icon={<Ionicons name="cloud-upload-outline" size={18} color="#fff" />} />
            )}
            {rmsg ? rmsg.ok ? <AppText variant="small" style={{ color: colors.green, textAlign: 'center' }}>{rmsg.text}</AppText> : <ErrorText>{rmsg.text}</ErrorText> : null}
            <AppText variant="small" style={{ color: colors.textFaint }}>
              {t('boost.resumeConsent')}
            </AppText>
          </Panel>
        </Animated.View>

        {/* tests */}
        <Animated.View entering={FadeInDown.delay(220)} style={{ gap: 10 }}>
          <View style={styles.rowHead}>
            <MaterialCommunityIcons name="clipboard-check-outline" size={22} color={colors.red} />
            <AppText variant="h2">{t('boost.testsTitle')}</AppText>
          </View>
          <AppText variant="dim">{t('boost.testsSub')}</AppText>
          {list.map((cat, i) => {
            const best = getBest(state, me.id, cat);
            const wait = getRetakeWait(state, me.id, cat);
            const mins = Math.ceil(wait / 60000);
            return (
              <View key={cat} style={styles.testRow}>
                <View style={styles.testIcon}>
                  <MaterialCommunityIcons name={categoryIcon(cat)} size={22} color={colors.red} />
                </View>
                <View style={{ flex: 1, gap: 3 }}>
                  <AppText variant="body" style={{ fontWeight: '700' }} numberOfLines={1}>
                    {t(`categories.${cat}`)}
                  </AppText>
                  {i === 0 && !showAll ? <AppText variant="small" style={{ color: colors.red }}>{t('boost.yourField')}</AppText> : null}
                  {best ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <GradeBadge grade={best.grade} pct={best.pct} size="sm" />
                      <AppText variant="small" style={{ color: best.passed ? colors.green : '#FF7A82' }}>
                        {best.passed ? t('boost.passed') : t('boost.notPassed')}
                      </AppText>
                    </View>
                  ) : (
                    <AppText variant="small">{t('boost.notTaken')}</AppText>
                  )}
                  {wait > 0 ? <AppText variant="small" style={{ color: colors.textFaint }}>{t('boost.wait', { min: mins })}</AppText> : null}
                </View>
                <Button
                  label={best ? t('boost.retake') : t('boost.take')}
                  variant={best?.passed ? 'ghost' : 'primary'}
                  disabled={wait > 0}
                  onPress={() => goTo(`/test/${cat}`)}
                  style={{ minWidth: 104 }}
                />
              </View>
            );
          })}
          <PressableScale onPress={() => setShowAll((v) => !v)} style={{ alignSelf: 'center', padding: 8 }}>
            <AppText variant="small" style={{ color: colors.red, fontWeight: '700' }}>
              {showAll ? '−' : `+ ${t('boost.otherFields')}`}
            </AppText>
          </PressableScale>
          <AppText variant="small" style={{ color: colors.textFaint }}>
            {t('boost.about')}
          </AppText>
        </Animated.View>
      </ScrollView>
      <VideoModal visible={watching} uri={p.videoUri} name={p.name} onClose={() => setWatching(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  body: { padding: 20, gap: 16, paddingBottom: 48 },
  pct: { color: colors.text, fontSize: 30, fontWeight: '900' },
  todoRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  rowHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  testRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
  testIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.redSoft, alignItems: 'center', justifyContent: 'center' },
});
