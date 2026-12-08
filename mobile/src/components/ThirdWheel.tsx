import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, ScrollViewInstance, StyleSheet, View } from 'react-native';
import { Text, TextInput } from '@/components/typography';
import Animated, {
  FadeIn,
  FadeInDown,
  SlideInDown,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { applyFixes, diagnose } from '@/core/logic';
import type { Change, Finding, Mood } from '@/core/types';
import { tr, useTr } from '@/i18n';
import { closingKeys, describeChange, explainFinding, localReply, makeBio, profileSummary } from '@/lib/thirdwheel';
import { fetchAnalysis, fetchChat } from '@/services/api';
import { allJobs, getMe, getProof, useStore } from '@/store';
import { useUi } from '@/store/ui';
import { colors, radius, shadow } from '@/theme';
import { TwMascot } from './Mascot';
import { AppText, Button, Chip, PressableScale, tap } from './ui';

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** The mascot (see Mascot.tsx). Kept under the old name so the rest of this file reads the same. */
export const TwOrb = ({ size = 72 }: { size?: number }) => <TwMascot size={size} />;

function Dot({ delay }: { delay: number }) {
  const v = useSharedValue(0);
  useEffect(() => {
    v.value = withDelay(delay, withRepeat(withSequence(withTiming(1, { duration: 360 }), withTiming(0.25, { duration: 360 })), -1, false));
  }, [v, delay]);
  const style = useAnimatedStyle(() => ({ opacity: 0.25 + v.value * 0.75, transform: [{ translateY: -v.value * 3 }] }));
  return <Animated.View style={[styles.dot, style]} />;
}

function TypingDots() {
  return (
    <View style={styles.typing}>
      <Dot delay={0} />
      <Dot delay={140} />
      <Dot delay={280} />
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Floating button                                                     */
/* ------------------------------------------------------------------ */

export function TwFab() {
  const { t } = useTr();
  const openTw = useUi((s) => s.openTw);
  return (
    <Animated.View entering={FadeIn.delay(700)} style={styles.fab}>
      <PressableScale accessibilityLabel={t('discover.helpTitle')} onPress={() => openTw('chat')} style={styles.fabInner}>
        <TwOrb size={46} />
      </PressableScale>
    </Animated.View>
  );
}

/* ------------------------------------------------------------------ */
/* The sheet                                                           */
/* ------------------------------------------------------------------ */

type Step = 'nudge' | 'mood' | 'thinking' | 'result' | 'fixing' | 'done' | 'chat';
const MOODS: Mood[] = ['frustrated', 'tired', 'hopeful', 'browsing'];

interface ChatMsg {
  id: number;
  from: 'bot' | 'me';
  text: string;
  reported?: boolean;
}

export function ThirdWheelSheet() {
  const { t, lang } = useTr();
  const open = useUi((s) => s.twOpen);
  const mode = useUi((s) => s.twMode);
  const close = useUi((s) => s.closeTw);
  const me = useStore((s) => getMe(s));
  const swipeCount = useStore((s) => s.swipes.filter((x) => x.userId === s.session).length);
  const profile = me?.candidate;

  const [step, setStep] = useState<Step>('nudge');
  const [mood, setMood] = useState<Mood | null>(null);
  const [findings, setFindings] = useState<Finding[]>([]);
  const [aiText, setAiText] = useState<string | null>(null);
  const [changes, setChanges] = useState<Change[]>([]);
  const [shown, setShown] = useState(0);
  const [undone, setUndone] = useState(false);
  const [chat, setChat] = useState<ChatMsg[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const closing = useRef(0);
  const msgId = useRef(1);
  const simpleNoted = useRef(false);
  const scroller = useRef<ScrollViewInstance>(null);
  const undoAvailable = useStore((s) => !!s.tw.undo);

  // Reset whenever the sheet opens.
  useEffect(() => {
    if (!open) return;
    closing.current = Math.floor(Math.random() * closingKeys.length);
    setMood(null);
    setFindings([]);
    setAiText(null);
    setChanges([]);
    setShown(0);
    setUndone(false);
    setInput('');
    setSending(false);
    simpleNoted.current = false;
    if (mode === 'nudge') useStore.getState().twMarkNudged(); // cooldown starts as soon as we speak up
    if (mode === 'chat') {
      setStep('chat');
      setChat([{ id: msgId.current++, from: 'bot', text: tr('tw.chatGreeting') }]);
    } else {
      setStep('nudge');
    }
  }, [open, mode]);

  const jobs = useCallback(() => allJobs(useStore.getState()), []);

  const dismiss = useCallback(() => {
    useStore.getState().twMarkNudged();
    close();
  }, [close]);

  const analyse = useCallback(
    async (m: Mood) => {
      if (!profile) return;
      setMood(m);
      setStep('thinking');
      const proof = getProof(useStore.getState(), me?.id ?? '');
      const f = diagnose(profile, jobs(), proof);
      setFindings(f);
      const willFix = f.some((x) => x.fix);
      const [ai] = await Promise.all([
        fetchAnalysis({
          lang,
          mood: m,
          profile: profileSummary(profile, proof),
          findings: f.map(({ id, severity, params }) => ({ id, severity, params })),
          willFix,
        }),
        wait(1700),
      ]);
      setAiText(ai ? `${ai.opening}\n\n${ai.explanation}` : null);
      setStep('result');
    },
    [profile, jobs, lang, me?.id],
  );

  const fixIt = useCallback(async () => {
    if (!profile) return;
    const { profile: next, changes: ch } = applyFixes(profile, findings, {
      jobs: jobs(),
      makeBio: (p) => makeBio(tr, p),
    });
    setChanges(ch);
    if (!ch.length) {
      setStep('done');
      return;
    }
    setStep('fixing');
    setShown(0);
    for (let i = 1; i <= ch.length; i++) {
      await wait(750);
      setShown(i);
    }
    await wait(650);
    useStore.getState().twApply(next, ch);
    setUndone(false);
    setStep('done');
  }, [profile, findings, jobs]);

  const sendChat = useCallback(async () => {
    const text = input.trim();
    if (!text || sending || !profile) return;
    const mine: ChatMsg = { id: msgId.current++, from: 'me', text };
    const history = [...chat, mine];
    setChat(history);
    setInput('');
    setSending(true);
    const res = await fetchChat({
      lang,
      profile: profileSummary(profile, getProof(useStore.getState(), me?.id ?? '')),
      messages: history.slice(-10).map((m) => ({ role: m.from === 'me' ? ('user' as const) : ('assistant' as const), text: m.text })),
    });
    let reply = res?.reply;
    if (!reply) {
      // No AI available (no key, no server, no internet): answer from the real diagnosis instead of giving up.
      const proof = getProof(useStore.getState(), me?.id ?? '');
      reply = localReply(tr, lang, diagnose(profile, jobs(), proof), text);
      if (!simpleNoted.current) {
        simpleNoted.current = true;
        reply = [tr('tw.local.simple'), reply].join('\n\n');
      }
    }
    setChat((c) => [...c, { id: msgId.current++, from: 'bot', text: reply! }]);
    setSending(false);
  }, [input, sending, profile, chat, lang, me?.id, jobs]);

  useEffect(() => {
    const id = setTimeout(() => scroller.current?.scrollToEnd({ animated: true }), 120);
    return () => clearTimeout(id);
  }, [chat, step, shown, sending]);

  const canFix = useMemo(() => findings.some((f) => f.fix), [findings]);
  const closingText = t(closingKeys[closing.current]);

  if (!open || !profile) return null;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={dismiss} statusBarTranslucent>
      <View style={styles.modalRoot}>
        <Pressable style={StyleSheet.absoluteFill} onPress={step === 'nudge' ? dismiss : close} accessibilityLabel={t('common.close')}>
          <View style={styles.dim} />
        </Pressable>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.kav} pointerEvents="box-none">
          <Animated.View entering={SlideInDown.springify().damping(18)} style={styles.sheet}>
            <View style={styles.grab} />
            {step === 'nudge' ? (
              <View style={styles.center}>
                <TwOrb size={96} />
                <Animated.View entering={FadeInDown.delay(150)} style={{ alignItems: 'center', gap: 8 }}>
                  <AppText variant="title" style={{ textAlign: 'center' }}>
                    {t('tw.nudgeTitle')}
                  </AppText>
                  <AppText variant="dim" style={{ textAlign: 'center' }}>
                    {swipeCount > 0 ? t('tw.nudgeBody', { swipes: swipeCount }) : t('tw.nudgeEmpty')}
                  </AppText>
                </Animated.View>
                <View style={styles.actions}>
                  <Button label={t('tw.tellMe')} onPress={() => setStep('mood')} />
                  <Button label={t('tw.notNow')} variant="ghost" onPress={dismiss} />
                </View>
                <AppText variant="small" style={styles.ai}>
                  {t('tw.aiNote')}
                </AppText>
              </View>
            ) : (
              <>
                <View style={styles.head}>
                  <TwOrb size={44} />
                  <View style={{ flex: 1 }}>
                    <AppText variant="h2">{t('tw.name')}</AppText>
                    <AppText variant="small">{t('tw.tagline')}</AppText>
                  </View>
                  <PressableScale onPress={close} accessibilityLabel={t('common.close')} style={styles.closeBtn}>
                    <Text style={styles.closeX}>×</Text>
                  </PressableScale>
                </View>

                <ScrollView ref={scroller} style={styles.body} contentContainerStyle={{ gap: 12, paddingBottom: 16 }} keyboardShouldPersistTaps="handled">
                  {step === 'mood' && (
                    <Animated.View entering={FadeInDown} style={{ gap: 14 }}>
                      <Bubble text={t('tw.moodQuestion')} />
                      <View style={styles.wrap}>
                        {MOODS.map((m) => (
                          <Chip key={m} label={t(`tw.mood.${m}`)} onPress={() => analyse(m)} />
                        ))}
                      </View>
                    </Animated.View>
                  )}

                  {(step === 'thinking' || step === 'result' || step === 'fixing' || step === 'done') && mood && <Bubble text={t(`tw.moodReply.${mood}`)} />}

                  {step === 'thinking' && (
                    <Animated.View entering={FadeIn} style={{ gap: 10 }}>
                      <TypingDots />
                      <AppText variant="small">{t('tw.analysing')}</AppText>
                    </Animated.View>
                  )}

                  {(step === 'result' || step === 'fixing' || step === 'done') && (
                    <Animated.View entering={FadeInDown} style={{ gap: 12 }}>
                      <Bubble text={aiText ?? (findings[0]?.id === 'looks_fine' ? t('tw.introFine') : t('tw.intro'))} />
                      <AppText variant="label">{t('tw.foundTitle')}</AppText>
                      {findings.map((f, i) => (
                        <Animated.View key={f.id} entering={FadeInDown.delay(120 * i)} style={styles.finding}>
                          <View style={[styles.sev, { backgroundColor: f.severity === 3 ? colors.red : f.severity === 2 ? colors.amber : colors.textFaint }]} />
                          <View style={{ flex: 1, gap: 6 }}>
                            {explainFinding(t, f, lang).map((line, j) => (
                              <AppText key={j} variant="dim" style={{ color: colors.text }}>
                                {line}
                              </AppText>
                            ))}
                          </View>
                        </Animated.View>
                      ))}
                    </Animated.View>
                  )}

                  {step === 'result' && (
                    <Animated.View entering={FadeInDown.delay(300)} style={{ gap: 12 }}>
                      {canFix ? (
                        <>
                          <Bubble text={t('tw.fixOffer')} />
                          <Button label={t('tw.fixYes')} onPress={fixIt} />
                          <Button
                            label={t('tw.fixNo')}
                            variant="ghost"
                            onPress={() => {
                              setChanges([]);
                              setStep('done');
                            }}
                          />
                        </>
                      ) : (
                        <>
                          <Bubble text={findings[0]?.id === 'looks_fine' ? closingText : `${t('tw.adviceOnly')}\n\n${closingText}`} />
                          <Button label={t('tw.back')} onPress={close} />
                        </>
                      )}
                    </Animated.View>
                  )}

                  {step === 'fixing' && (
                    <Animated.View entering={FadeIn} style={{ gap: 10 }}>
                      <AppText variant="label">{t('tw.applying')}</AppText>
                      {changes.slice(0, shown).map((c) => (
                        <ChangeRow key={c.fix} change={c} />
                      ))}
                      {shown < changes.length && <TypingDots />}
                    </Animated.View>
                  )}

                  {step === 'done' && (
                    <Animated.View entering={FadeInDown} style={{ gap: 12 }}>
                      {changes.length > 0 && !undone && (
                        <>
                          <AppText variant="label">{t('tw.changedTitle')}</AppText>
                          {changes.map((c) => (
                            <ChangeRow key={c.fix} change={c} />
                          ))}
                          <AppText variant="small">{t('tw.onlyPrefs')}</AppText>
                          {undoAvailable ? (
                            <Button
                              label={t('tw.undo')}
                              variant="ghost"
                              onPress={() => {
                                useStore.getState().twUndo();
                                setUndone(true);
                              }}
                            />
                          ) : null}
                        </>
                      )}
                      {undone && <Bubble text={t('tw.undone')} />}
                      <Bubble text={closingText} />
                      <Button label={t('tw.back')} onPress={close} />
                    </Animated.View>
                  )}

                  {step === 'chat' && (
                    <View style={{ gap: 10 }}>
                      {chat.map((m) => (
                        <Animated.View key={m.id} entering={FadeInDown} style={{ gap: 4 }}>
                          <Bubble text={m.text} mine={m.from === 'me'} />
                          {m.from === 'bot' && m.id !== 1 && (
                            <Pressable
                              onPress={() => {
                                useStore.getState().twReport(m.text);
                                setChat((c) => c.map((x) => (x.id === m.id ? { ...x, reported: true } : x)));
                              }}
                              disabled={m.reported}
                              accessibilityRole="button"
                            >
                              <AppText variant="small" style={{ color: colors.textFaint, marginLeft: 6 }}>
                                {m.reported ? t('tw.reported') : t('tw.report')}
                              </AppText>
                            </Pressable>
                          )}
                        </Animated.View>
                      ))}
                      {sending && <TypingDots />}
                      <View style={styles.wrap}>
                        <Chip
                          label={t('tw.analyseMe')}
                          onPress={() => {
                            tap();
                            setStep('mood');
                          }}
                        />
                      </View>
                      <AppText variant="small" style={{ color: colors.textFaint }}>
                        {t('tw.aiNote')}
                      </AppText>
                    </View>
                  )}
                </ScrollView>

                {step === 'chat' && (
                  <View style={styles.composer}>
                    <TextInput
                      value={input}
                      onChangeText={setInput}
                      placeholder={t('tw.chatPlaceholder')}
                      placeholderTextColor={colors.textFaint}
                      style={styles.chatInput}
                      maxLength={500}
                      onSubmitEditing={sendChat}
                      returnKeyType="send"
                    />
                    <PressableScale onPress={sendChat} disabled={!input.trim() || sending} style={styles.sendBtn} accessibilityLabel={t('chat.send')}>
                      <Text style={styles.sendText}>↑</Text>
                    </PressableScale>
                  </View>
                )}
              </>
            )}
          </Animated.View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

function Bubble({ text, mine }: { text: string; mine?: boolean }) {
  return (
    <View style={[styles.bubble, mine ? styles.bubbleMine : styles.bubbleBot]}>
      <Text style={styles.bubbleText}>{text}</Text>
    </View>
  );
}

function ChangeRow({ change }: { change: Change }) {
  const { t, lang } = useTr();
  const me = useStore((s) => getMe(s));
  const undo = useStore((s) => s.tw.undo);
  // `describeChange` needs the profile for currency/period; use the pre-change one if we have it.
  const p = undo?.profile ?? me?.candidate;
  if (!p) return null;
  const d = describeChange(t, change, p, lang);
  const long = d.to.length > 60;
  return (
    <Animated.View entering={FadeInDown} style={styles.change}>
      <View style={styles.tick}>
        <Text style={styles.tickText}>✓</Text>
      </View>
      <View style={{ flex: 1, gap: 4 }}>
        <AppText variant="small" style={{ color: colors.textFaint, fontWeight: '700' }}>
          {d.label}
        </AppText>
        {!long && <AppText variant="small">{d.from}</AppText>}
        <AppText variant="body" numberOfLines={long ? 4 : 2}>
          {long ? d.to : `→ ${d.to}`}
        </AppText>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  modalRoot: { flex: 1, justifyContent: 'flex-end' },
  dim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.62)' },
  kav: { justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.xl + 6,
    borderTopRightRadius: radius.xl + 6,
    borderTopWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 20,
    paddingBottom: 24,
    maxHeight: '90%',
    minHeight: 300,
  },
  grab: { alignSelf: 'center', width: 42, height: 5, borderRadius: 3, backgroundColor: colors.line, marginTop: 10, marginBottom: 6 },
  center: { alignItems: 'center', gap: 18, paddingTop: 18, paddingBottom: 6 },
  actions: { alignSelf: 'stretch', gap: 10, marginTop: 6 },
  ai: { color: colors.textFaint, textAlign: 'center' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  closeBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.surfaceHi, alignItems: 'center', justifyContent: 'center' },
  closeX: { color: colors.textDim, fontSize: 22, lineHeight: 24 },
  body: { flexGrow: 0 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  bubble: { paddingHorizontal: 14, paddingVertical: 11, borderRadius: 18, maxWidth: '92%' },
  bubbleBot: { backgroundColor: colors.surfaceHi, alignSelf: 'flex-start', borderTopLeftRadius: 6 },
  bubbleMine: { backgroundColor: colors.red, alignSelf: 'flex-end', borderTopRightRadius: 6 },
  bubbleText: { color: colors.text, fontSize: 15, lineHeight: 22 },
  typing: { flexDirection: 'row', gap: 5, backgroundColor: colors.surfaceHi, alignSelf: 'flex-start', paddingHorizontal: 14, paddingVertical: 14, borderRadius: 18 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.textDim },
  finding: { flexDirection: 'row', gap: 12, backgroundColor: colors.bg, borderRadius: radius.md, padding: 14, borderWidth: 1, borderColor: colors.line },
  sev: { width: 4, borderRadius: 2 },
  change: { flexDirection: 'row', gap: 12, backgroundColor: colors.bg, borderRadius: radius.md, padding: 14, borderWidth: 1, borderColor: colors.line },
  tick: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  tickText: { color: '#06281A', fontWeight: '900', fontSize: 14 },
  composer: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 8 },
  chatInput: {
    flex: 1,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.pill,
    paddingHorizontal: 16,
    paddingVertical: 12,
    color: colors.text,
    fontSize: 15,
  },
  sendBtn: { width: 46, height: 46, borderRadius: 23, backgroundColor: colors.red, alignItems: 'center', justifyContent: 'center' },
  sendText: { color: '#fff', fontSize: 22, fontWeight: '800' },
  fab: { position: 'absolute', right: 18, bottom: 14 },
  fabInner: { padding: 6, borderRadius: 40, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, ...shadow.card },
});
