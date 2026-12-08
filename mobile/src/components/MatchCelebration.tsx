import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import React, { useEffect, useMemo } from 'react';
import { Modal, StyleSheet, View } from 'react-native';
import { Text } from '@/components/typography';
import Animated, {
  Easing,
  FadeIn,
  SharedValue,
  ZoomIn,
  interpolate,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { initials } from '@/core/format';
import { Avatar } from './Avatar';
import { useTr } from '@/i18n';
import { colors } from '@/theme';
import { ringPath } from './ringPath';
import { AppText, Button } from './ui';

const AnimatedPath = Animated.createAnimatedComponent(Path);

const PALETTE = [colors.red, '#FFFFFF', '#FF8A8D', colors.amber, '#7A1620'];

function Particle({
  progress,
  angle,
  dist,
  size,
  color,
  spin,
}: {
  progress: SharedValue<number>;
  angle: number;
  dist: number;
  size: number;
  color: string;
  spin: number;
}) {
  const style = useAnimatedStyle(() => {
    const p = progress.value;
    return {
      opacity: interpolate(p, [0, 0.1, 0.75, 1], [0, 1, 1, 0]),
      transform: [
        { translateX: Math.cos(angle) * dist * p },
        { translateY: Math.sin(angle) * dist * p + 160 * p * p },
        { rotate: `${spin * p}deg` },
      ],
    };
  });
  return (
    <Animated.View
      style={[{ position: 'absolute', left: '50%', top: '34%', width: size, height: size * 0.5, borderRadius: 2, backgroundColor: color }, style]}
    />
  );
}

function Confetti() {
  const progress = useSharedValue(0);
  useEffect(() => {
    progress.value = withTiming(1, { duration: 1700, easing: Easing.out(Easing.cubic) });
  }, [progress]);
  const parts = useMemo(
    () =>
      Array.from({ length: 34 }, (_, i) => ({
        id: i,
        angle: Math.random() * Math.PI * 2,
        dist: 110 + Math.random() * 190,
        size: 8 + Math.random() * 8,
        color: PALETTE[i % PALETTE.length],
        spin: (Math.random() - 0.5) * 900,
      })),
    [],
  );
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {parts.map((p) => (
        <Particle key={p.id} progress={progress} {...p} />
      ))}
    </View>
  );
}

const C = 2 * Math.PI * 46;

function CheckRing() {
  const ring = useSharedValue(0);
  const check = useSharedValue(0);
  useEffect(() => {
    ring.value = withTiming(1, { duration: 650, easing: Easing.out(Easing.cubic) });
    check.value = withDelay(500, withTiming(1, { duration: 400, easing: Easing.out(Easing.cubic) }));
  }, [ring, check]);
  const ringProps = useAnimatedProps(() => ({ strokeDashoffset: C * (1 - ring.value) }));
  const checkProps = useAnimatedProps(() => ({ strokeDashoffset: 62 * (1 - check.value) }));
  return (
    <Svg width={110} height={110} viewBox="0 0 110 110">
      <AnimatedPath d={ringPath(55, 55, 46)}
       
       
       
        stroke={colors.red}
        strokeWidth={5}
        fill="rgba(229,56,59,0.12)"
        strokeLinecap="round"
        strokeDasharray={`${C}`}
        animatedProps={ringProps}
       
       
      />
      <AnimatedPath
        d="M36 56 L50 70 L76 40"
        stroke={colors.white}
        strokeWidth={6}
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray="62"
        animatedProps={checkProps}
      />
    </Svg>
  );
}

function Face({ name, from, photo }: { name: string; from: number; photo?: string }) {
  const x = useSharedValue(from);
  useEffect(() => {
    x.value = withDelay(250, withSpring(0, { damping: 13, stiffness: 120 }));
  }, [x]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return (
    <Animated.View style={[styles.face, style]}>
      {photo ? <Avatar name={name} uri={photo} size={86} border="transparent" /> : <Text style={styles.faceText}>{initials(name)}</Text>}
    </Animated.View>
  );
}

export function MatchCelebration({
  visible,
  me,
  other,
  mePhoto,
  otherPhoto,
  onMessage,
  onKeep,
}: {
  visible: boolean;
  me: string;
  other: string;
  mePhoto?: string;
  otherPhoto?: string;
  onMessage: () => void;
  onKeep: () => void;
}) {
  const { t } = useTr();
  useEffect(() => {
    if (visible) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  }, [visible]);
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onKeep} statusBarTranslucent>
      <View style={styles.root}>
        <LinearGradient colors={['#4A0A10', '#0B0B0D']} style={StyleSheet.absoluteFill} />
        {visible ? <Confetti /> : null}
        <Animated.View entering={FadeIn.duration(250)} style={styles.content}>
          {visible ? <CheckRing /> : null}
          <Animated.View entering={ZoomIn.delay(350).springify()}>
            <AppText variant="hero" style={{ textAlign: 'center' }}>
              {t('match.title')}
            </AppText>
          </Animated.View>
          <Animated.View entering={FadeIn.delay(500)}>
            <AppText variant="dim" style={{ textAlign: 'center', marginTop: 6 }}>
              {t('match.body', { name: other })}
            </AppText>
          </Animated.View>
          <View style={styles.faces}>
            <Face name={me} from={-140} />
            <View style={styles.link} />
            <Face name={other} from={140} />
          </View>
          <Animated.View entering={FadeIn.delay(800)} style={styles.buttons}>
            <Button label={t('match.message')} onPress={onMessage} />
            <Button label={t('match.keep')} variant="ghost" onPress={onKeep} />
          </Animated.View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  content: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 6 },
  faces: { flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 26 },
  face: {
    width: 92,
    height: 92,
    borderRadius: 46,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceHi,
    borderWidth: 3,
    borderColor: colors.red,
  },
  faceText: { color: colors.white, fontSize: 32, fontWeight: '800' },
  link: { width: 28, height: 3, borderRadius: 2, backgroundColor: colors.red },
  buttons: { width: '100%', maxWidth: 320, gap: 12 },
});
