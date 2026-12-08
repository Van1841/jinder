import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useState } from 'react';
import { Modal, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, useAnimatedStyle, useSharedValue, withDelay, withSequence, withTiming } from 'react-native-reanimated';
import { SUPER_APPLIES_PER_DAY } from '@/core/logic';
import { useTr } from '@/i18n';
import { colors, radius, shadow } from '@/theme';
import { Text } from './typography';
import { Button } from './ui';

type Step = 'right' | 'left' | 'up' | 'down' | 'tap';
type IconName = React.ComponentProps<typeof Ionicons>['name'];

const LOOK: Record<Step, { dx: number; dy: number; scale: number; color: string; icon: IconName; key: string; sub?: string }> = {
  right: { dx: 96, dy: 0, scale: 1, color: colors.green, icon: 'checkmark-circle', key: 'tut.apply' },
  left: { dx: -96, dy: 0, scale: 1, color: colors.red, icon: 'close-circle', key: 'tut.reject' },
  up: { dx: 0, dy: -70, scale: 1, color: colors.amber, icon: 'star', key: 'tut.super', sub: 'tut.superSub' },
  down: { dx: 0, dy: 70, scale: 1, color: colors.textDim, icon: 'arrow-down-circle', key: 'tut.pass', sub: 'tut.passSub' },
  tap: { dx: 0, dy: 0, scale: 1.14, color: colors.text, icon: 'finger-print', key: 'tut.tap' },
};

/** A looping demo of every gesture, shown the first time the deck opens (and again from the ? button). */
export function SwipeTutorial({ visible, isCandidate, onClose }: { visible: boolean; isCandidate: boolean; onClose: () => void }) {
  const { t } = useTr();
  const steps: Step[] = isCandidate ? ['right', 'left', 'up', 'down', 'tap'] : ['right', 'left', 'tap'];
  const [i, setI] = useState(0);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const s = useSharedValue(1);
  const step = steps[i % steps.length];
  const look = LOOK[step];

  useEffect(() => {
    if (!visible) return;
    const id = setInterval(() => setI((n) => n + 1), 2100);
    return () => clearInterval(id);
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    const L = LOOK[step];
    const go = (to: number) => withSequence(withTiming(to, { duration: 600 }), withDelay(550, withTiming(step === 'tap' ? 1 : 0, { duration: 400 })));
    x.value = go(L.dx);
    y.value = go(L.dy);
    s.value = withSequence(withTiming(L.scale, { duration: 600 }), withDelay(550, withTiming(1, { duration: 400 })));
  }, [step, visible, x, y, s]);

  const card = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }, { translateY: y.value }, { scale: s.value }, { rotate: `${x.value / 9}deg` }] }));

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.root}>
        <View style={[styles.sheet, shadow.glow]}>
          <LinearGradient colors={[colors.red, colors.redDeep]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.accent} />
          <Text style={styles.title}>{t('tut.title')}</Text>

          <View style={styles.stage}>
            <Animated.View style={[styles.mini, card]}>
              <LinearGradient colors={['#5C1013', '#120708']} style={styles.miniHero} />
              <View style={styles.miniLines}>
                <View style={[styles.line, { width: '70%', backgroundColor: colors.text }]} />
                <View style={[styles.line, { width: '45%' }]} />
                <View style={[styles.line, { width: '85%' }]} />
              </View>
              <Animated.View key={step} entering={FadeIn.duration(250)} style={[styles.stamp, { borderColor: look.color }]}>
                <Ionicons name={look.icon} size={30} color={look.color} />
              </Animated.View>
            </Animated.View>
          </View>

          <Animated.View key={`c${step}`} entering={FadeInDown.duration(300)} style={styles.caption}>
            <Text style={[styles.captionMain, { color: look.color }]}>{isCandidate || step === 'tap' ? t(look.key) : t(step === 'right' ? 'tut.coRight' : 'tut.coLeft')}</Text>
            {isCandidate && look.sub ? <Text style={styles.captionSub}>{t(look.sub, { max: SUPER_APPLIES_PER_DAY })}</Text> : null}
          </Animated.View>

          <View style={styles.dots}>
            {steps.map((st, n) => (
              <View key={st} style={[styles.dot, n === i % steps.length && { backgroundColor: LOOK[st].color, width: 18 }]} />
            ))}
          </View>

          <Button label={t('tut.gotIt')} onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: 'rgba(0,0,0,0.82)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  sheet: { width: '100%', maxWidth: 400, backgroundColor: colors.surface, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.line, padding: 22, paddingTop: 28, gap: 14, overflow: 'hidden' },
  accent: { position: 'absolute', top: 0, left: 0, right: 0, height: 4 },
  title: { color: colors.text, fontSize: 21, fontWeight: '800', textAlign: 'center' },
  stage: { height: 230, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderRadius: radius.lg, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.line },
  mini: { width: 120, height: 160, borderRadius: radius.lg, backgroundColor: colors.surfaceHi, borderWidth: 1, borderColor: colors.line, overflow: 'hidden' },
  miniHero: { height: 74 },
  miniLines: { padding: 12, gap: 8 },
  line: { height: 8, borderRadius: 4, backgroundColor: colors.line },
  stamp: { position: 'absolute', top: 10, alignSelf: 'center', width: 46, height: 46, borderRadius: 23, borderWidth: 2, backgroundColor: 'rgba(11,11,13,0.7)', alignItems: 'center', justifyContent: 'center' },
  caption: { minHeight: 64, alignItems: 'center', justifyContent: 'center', gap: 4 },
  captionMain: { fontSize: 18, fontWeight: '800', textAlign: 'center' },
  captionSub: { color: colors.textDim, fontSize: 13, lineHeight: 18, textAlign: 'center' },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.line },
});
