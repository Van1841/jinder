import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  FadeInDown,
  ZoomIn,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AnimatedBackdrop } from '@/components/AnimatedBackdrop';
import { LanguageButton } from '@/components/chrome';
import { BrandMark } from '@/components/Mascot';
import { AppText, Button } from '@/components/ui';
import { APP_NAME } from '@/brand';
import { useTr } from '@/i18n';
import { colors } from '@/theme';

const HERO = 300;
const CENTER = HERO / 2;
const MARK = 150;

const ICONS: { name: React.ComponentProps<typeof MaterialCommunityIcons>['name']; angle: number; r: number }[] = [
  { name: 'silverware-fork-knife', angle: -1.9, r: 118 },
  { name: 'truck-delivery', angle: -0.9, r: 128 },
  { name: 'hammer-wrench', angle: 0.1, r: 122 },
  { name: 'medical-bag', angle: 1.0, r: 128 },
  { name: 'laptop', angle: 2.0, r: 120 },
  { name: 'broom', angle: 3.0, r: 126 },
  { name: 'content-cut', angle: 4.0, r: 120 },
];

function Ring({ delay }: { delay: number }) {
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withDelay(delay, withRepeat(withTiming(1, { duration: 3400, easing: Easing.out(Easing.quad) }), -1, false));
  }, [p, delay]);
  const style = useAnimatedStyle(() => ({
    opacity: interpolate(p.value, [0, 1], [0.45, 0]),
    transform: [{ scale: interpolate(p.value, [0, 1], [0.5, 1.8]) }],
  }));
  return <Animated.View style={[styles.ring, style]} pointerEvents="none" />;
}

function Floater({ name, angle, r, delay }: { name: (typeof ICONS)[number]['name']; angle: number; r: number; delay: number }) {
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withDelay(delay, withRepeat(withTiming(1, { duration: 2600 + (delay % 5) * 180, easing: Easing.inOut(Easing.sin) }), -1, true));
  }, [p, delay]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: interpolate(p.value, [0, 1], [-7, 7]) }] }));
  return (
    <Animated.View
      entering={ZoomIn.delay(350 + delay).springify()}
      style={{ position: 'absolute', left: CENTER + Math.cos(angle) * r - 24, top: CENTER + Math.sin(angle) * r - 24 }}
    >
      <Animated.View style={[styles.floater, style]}>
        <MaterialCommunityIcons name={name} size={22} color={colors.red} />
      </Animated.View>
    </Animated.View>
  );
}

function Hero() {
  const bob = useSharedValue(0);
  useEffect(() => {
    bob.value = withRepeat(withTiming(1, { duration: 2400, easing: Easing.inOut(Easing.sin) }), -1, true);
  }, [bob]);
  const markStyle = useAnimatedStyle(() => ({ transform: [{ translateY: interpolate(bob.value, [0, 1], [0, -8]) }, { rotate: `${interpolate(bob.value, [0, 1], [-2, 2])}deg` }] }));
  return (
    <View style={styles.hero}>
      <Ring delay={0} />
      <Ring delay={1100} />
      <Ring delay={2200} />
      {ICONS.map((i, idx) => (
        <Floater key={i.name} {...i} delay={idx * 140} />
      ))}
      <Animated.View entering={ZoomIn.springify().damping(12)} style={{ position: 'absolute', left: CENTER - MARK / 2, top: CENTER - MARK / 2 }}>
        <Animated.View style={markStyle}>
          <BrandMark size={MARK} />
        </Animated.View>
      </Animated.View>
    </View>
  );
}

export default function Welcome() {
  const { t } = useTr();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.root, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 18 }]}>
      <AnimatedBackdrop />
      <Animated.View entering={FadeInDown.delay(100)} style={styles.top}>
        <AppText variant="h2" style={{ letterSpacing: 0.5, flex: 1 }} numberOfLines={1}>
          {APP_NAME}
        </AppText>
        <LanguageButton compact />
      </Animated.View>
      <View style={styles.heroBox}>
        <Hero />
      </View>
      <View style={styles.bottom}>
        <Animated.View entering={FadeInDown.delay(300)}>
          <AppText variant="hero">{t('welcome.title')}</AppText>
        </Animated.View>
        <Animated.View entering={FadeInDown.delay(420)}>
          <AppText variant="dim">{t('welcome.sub')}</AppText>
        </Animated.View>
        <Animated.View entering={FadeInDown.delay(560)} style={{ gap: 12, marginTop: 8 }}>
          <Button label={t('welcome.getStarted')} onPress={() => router.push('/(auth)/sign-up')} />
          <Button label={t('welcome.haveAccount')} variant="ghost" onPress={() => router.push('/(auth)/sign-in')} />
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: 24 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  heroBox: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 260 },
  hero: { width: HERO, height: HERO, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', width: 150, height: 150, borderRadius: 75, borderWidth: 2, borderColor: colors.red },
  floater: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottom: { gap: 12 },
});
