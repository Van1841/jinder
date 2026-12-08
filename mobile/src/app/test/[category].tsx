import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '@/components/typography';
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  ZoomIn,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import { categoryIcon } from '@/components/Cards';
import { ringPath } from '@/components/ringPath';
import { GradeBadge, gradeColor } from '@/components/GradeBadge';
import { AppText, Button, PressableScale } from '@/components/ui';
import { CATEGORY_IDS } from '@/core/catalog';
import { QUESTIONS } from '@/core/questions';
import { PASS_PCT, QUESTIONS_PER_TEST, SECONDS_PER_QUESTION, buildSession, scoreSession } from '@/core/skilltest';
import type { CategoryId, TestResult } from '@/core/types';
import type { TestSession } from '@/core/skilltest';
import { useTr } from '@/i18n';
import { confirmAction } from '@/lib/confirm';
import { optionText, questionText } from '@/lib/display';
import { goReplace } from '@/lib/nav';
import { getMe, getRetakeWait, useStore } from '@/store';
import { colors, radius } from '@/theme';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const R = 58;
const C = 2 * Math.PI * R;

function ScoreRing({ pct, color }: { pct: number; color: string }) {
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withTiming(pct / 100, { duration: 1100, easing: Easing.out(Easing.cubic) });
  }, [pct, p]);
  const props = useAnimatedProps(() => ({ strokeDashoffset: C * (1 - p.value) }));
  return (
    <View style={{ width: 140, height: 140, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={140} height={140} viewBox="0 0 140 140" style={StyleSheet.absoluteFill}>
        <Circle cx={70} cy={70} r={R} stroke={colors.line} strokeWidth={11} fill="none" />
        <AnimatedPath d={ringPath(70, 70, R)} stroke={color} strokeWidth={11} fill="none" strokeLinecap="round" strokeDasharray={`${C}`} animatedProps={props} />
      </Svg>
      <Text style={styles.ringText}>{pct}%</Text>
    </View>
  );
}

function TimeBar({ resetKey }: { resetKey: number }) {
  const w = useSharedValue(1);
  useEffect(() => {
    w.value = 1;
    w.value = withTiming(0, { duration: SECONDS_PER_QUESTION * 1000, easing: Easing.linear });
  }, [resetKey, w]);
  const style = useAnimatedStyle(() => ({ width: `${w.value * 100}%`, backgroundColor: w.value < 0.25 ? '#FF7A82' : colors.red }));
  return (
    <View style={styles.barTrack}>
      <Animated.View style={[styles.barFill, style]} />
    </View>
  );
}

type Phase = 'intro' | 'running' | 'done';

export default function SkillTest() {
  const { t, lang } = useTr();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ category: string }>();
  const me = useStore((s) => getMe(s));
  const cat = params.category as CategoryId;

  const [phase, setPhase] = useState<Phase>('intro');
  const [session, setSession] = useState<TestSession | null>(null);
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<(number | null)[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [left, setLeft] = useState(SECONDS_PER_QUESTION);
  const [result, setResult] = useState<(TestResult & { missed: number[] }) | null>(null);
  const lock = useRef(false);
  const recorded = useRef(false);
  const pickedRef = useRef<(number | null)[]>([]);
  const indexRef = useRef(0);
  pickedRef.current = picked;
  indexRef.current = index;

  const wait = useMemo(() => (me ? getRetakeWait(useStore.getState(), me.id, cat) : 0), [me, cat]);
  const valid = CATEGORY_IDS.includes(cat);
  const total = Math.min(QUESTIONS_PER_TEST, QUESTIONS.filter((q) => q.category === cat).length);

  const finish = useCallback(
    (finalPicked: (number | null)[]) => {
      if (!session || !me || recorded.current) return;
      recorded.current = true;
      const r = scoreSession(session, finalPicked, me.id, Date.now());
      useStore.getState().recordTest({ userId: r.userId, category: r.category, correct: r.correct, total: r.total, pct: r.pct, grade: r.grade, passed: r.passed, at: r.at });
      setResult(r);
      setPhase('done');
    },
    [session, me],
  );

  const answer = useCallback(
    (choice: number | null) => {
      if (!session || lock.current) return;
      lock.current = true;
      setSelected(choice);
      const next = [...pickedRef.current];
      next[indexRef.current] = choice;
      setPicked(next);
      setTimeout(() => {
        if (indexRef.current >= session.items.length - 1) {
          finish(next);
        } else {
          setIndex((i) => i + 1);
          setSelected(null);
          setLeft(SECONDS_PER_QUESTION);
          lock.current = false;
        }
      }, choice === null ? 700 : 380);
    },
    [session, finish],
  );

  // Per-question countdown.
  useEffect(() => {
    if (phase !== 'running') return;
    const id = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(id);
  }, [phase, index]);

  // Time ran out: count the question as unanswered and move on.
  useEffect(() => {
    if (phase === 'running' && left === 0) answer(null);
  }, [phase, left, answer]);

  const quit = useCallback(() => {
    confirmAction({
      title: t('test.quitTitle'),
      body: t('test.quitBody'),
      yes: t('test.quit'),
      no: t('test.stay'),
      onYes: () => {
        const filled = Array.from({ length: session?.items.length ?? 0 }, (_, i) => pickedRef.current[i] ?? null);
        finish(filled);
      },
    });
  }, [t, session, finish]);

  // Hardware back button during a test asks before leaving.
  useEffect(() => {
    if (phase !== 'running') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      quit();
      return true;
    });
    return () => sub.remove();
  }, [phase, quit]);

  if (!me || !valid) return <Redirect href="/" />;

  const start = () => {
    const s = buildSession(cat);
    useStore.getState().startTest(cat); // the wait starts now, so leaving midway cannot dodge it
    recorded.current = false;
    lock.current = false;
    setSession(s);
    setPicked(Array(s.items.length).fill(null));
    setIndex(0);
    setSelected(null);
    setLeft(SECONDS_PER_QUESTION);
    setPhase('running');
  };

  const catName = t(`categories.${cat}`);

  /* ---------------- intro ---------------- */
  if (phase === 'intro') {
    const mins = Math.ceil(wait / 60000);
    return (
      <View style={[styles.root, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 16 }]}>
        <PressableScale onPress={() => router.back()} style={styles.backBtn} accessibilityLabel={t('common.back')}>
          <Ionicons name="chevron-back" size={22} color={colors.text} />
        </PressableScale>
        <Animated.View entering={ZoomIn.springify()} style={styles.introIcon}>
          <MaterialCommunityIcons name={categoryIcon(cat)} size={54} color={colors.red} />
        </Animated.View>
        <Animated.View entering={FadeInDown.delay(120)} style={{ gap: 10, alignItems: 'center' }}>
          <AppText variant="title" style={{ textAlign: 'center' }}>
            {t('test.title', { category: catName })}
          </AppText>
          <AppText variant="h2" style={{ color: colors.red, textAlign: 'center' }}>
            {t('test.info', { count: total, sec: SECONDS_PER_QUESTION, pass: PASS_PCT })}
          </AppText>
          <AppText variant="dim" style={{ textAlign: 'center' }}>
            {t('test.rules')}
          </AppText>
        </Animated.View>
        <View style={{ flex: 1 }} />
        {wait > 0 ? (
          <AppText variant="dim" style={{ textAlign: 'center', marginBottom: 12 }}>
            {t('test.locked', { min: mins })}
          </AppText>
        ) : null}
        <Button label={t('test.start')} onPress={start} disabled={wait > 0 || total === 0} />
      </View>
    );
  }

  /* ---------------- running ---------------- */
  if (phase === 'running' && session) {
    const item = session.items[index];
    const q = QUESTIONS.find((x) => x.id === item.qid)!;
    return (
      <View style={[styles.root, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 16 }]}>
        <View style={styles.topRow}>
          <AppText variant="label">{t('test.question', { n: index + 1, total: session.items.length })}</AppText>
          <View style={{ flex: 1 }} />
          <Text style={[styles.clock, left <= 8 && { color: '#FF7A82' }]}>0:{String(left).padStart(2, '0')}</Text>
          <PressableScale onPress={quit} style={styles.quitBtn} accessibilityLabel={t('test.quit')}>
            <Ionicons name="close" size={20} color={colors.textDim} />
          </PressableScale>
        </View>
        <TimeBar resetKey={index} />
        <ScrollView contentContainerStyle={{ gap: 12, paddingTop: 22, paddingBottom: 20 }} key={index}>
          <Animated.View entering={FadeIn.duration(250)}>
            <AppText variant="title">{questionText(t, q, lang)}</AppText>
          </Animated.View>
          {item.order.map((orig, pos) => {
            const on = selected === orig;
            return (
              <Animated.View key={orig} entering={FadeInDown.delay(70 * pos)}>
                <PressableScale onPress={() => answer(orig)} disabled={selected !== null} style={[styles.option, on && styles.optionOn]} accessibilityLabel={optionText(t, q, orig, lang)}>
                  <View style={[styles.letter, on && { backgroundColor: colors.red, borderColor: colors.red }]}>
                    <Text style={[styles.letterText, on && { color: '#fff' }]}>{String.fromCharCode(65 + pos)}</Text>
                  </View>
                  <Text style={styles.optionText}>{optionText(t, q, orig, lang)}</Text>
                </PressableScale>
              </Animated.View>
            );
          })}
          {selected === null && left === 0 ? <AppText variant="dim">{t('test.timeUp')}</AppText> : null}
        </ScrollView>
      </View>
    );
  }

  /* ---------------- done ---------------- */
  if (!result) return null;
  const color = gradeColor(result.grade);
  return (
    <View style={[styles.root, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 16 }]}>
      <ScrollView contentContainerStyle={{ alignItems: 'center', gap: 14, paddingBottom: 20 }}>
        <AppText variant="label">{t('test.resultTitle')}</AppText>
        <ScoreRing pct={result.pct} color={color} />
        <Animated.View entering={ZoomIn.delay(500).springify()} style={{ alignItems: 'center', gap: 6 }}>
          <AppText variant="small">{t('test.gradeLabel')}</AppText>
          <GradeBadge grade={result.grade} size="lg" />
          <AppText variant="dim">{t(`grade.${result.grade}`)}</AppText>
        </Animated.View>
        <Animated.View entering={FadeInDown.delay(700)} style={{ alignItems: 'center', gap: 8 }}>
          <AppText variant="title" style={{ color: result.passed ? colors.green : '#FF7A82', textAlign: 'center' }}>
            {result.passed ? t('test.passedTitle') : t('test.failedTitle')}
          </AppText>
          <AppText variant="dim" style={{ textAlign: 'center' }}>
            {t('test.correct', { correct: result.correct, total: result.total })}
          </AppText>
          <AppText variant="dim" style={{ textAlign: 'center' }}>
            {result.passed ? t('test.passedSub') : t('test.failedSub')}
          </AppText>
          {result.missed.length > 0 ? (
            <AppText variant="small" style={{ textAlign: 'center' }}>
              {t('test.review', { list: result.missed.map((i) => i + 1).join(', ') })}
            </AppText>
          ) : null}
        </Animated.View>
      </ScrollView>
      <Button label={t('test.back')} onPress={() => (router.canGoBack() ? router.back() : goReplace('/(tabs)/boost'))} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: 22 },
  backBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center', marginBottom: 20 },
  introIcon: { alignSelf: 'center', width: 110, height: 110, borderRadius: 55, backgroundColor: colors.redSoft, alignItems: 'center', justifyContent: 'center', marginVertical: 24 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 },
  clock: { color: colors.text, fontSize: 18, fontWeight: '800', fontVariant: ['tabular-nums'] },
  quitBtn: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  barTrack: { height: 6, borderRadius: 3, backgroundColor: colors.line, overflow: 'hidden' },
  barFill: { height: 6, borderRadius: 3 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  optionOn: { borderColor: colors.red, backgroundColor: colors.redSoft },
  letter: { width: 32, height: 32, borderRadius: 16, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  letterText: { color: colors.textDim, fontWeight: '800' },
  optionText: { color: colors.text, fontSize: 16, lineHeight: 22, flex: 1 },
  ringText: { color: colors.text, fontSize: 34, fontWeight: '900' },
});
