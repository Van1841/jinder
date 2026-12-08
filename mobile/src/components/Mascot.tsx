import React, { useEffect } from 'react';
import { View } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { SvgXml } from 'react-native-svg';
import {
  LOGO_SVG,
  MASCOT_BACK_SVG,
  MASCOT_BODY_SVG,
  MASCOT_EYES_SVG,
  MASCOT_SHELL_L_SVG,
  MASCOT_SHELL_R_SVG,
  MASCOT_WHEEL_SVG,
} from '@/brand/svg';
import { colors } from '@/theme';

/** The app logo: a red briefcase with a check in front of two swipe cards. */
export function BrandMark({ size = 96 }: { size?: number }) {
  return <SvgXml xml={LOGO_SVG} width={size} height={size} />;
}

/**
 * ThirdWheel, the mascot: a red ladybug riding a little third wheel.
 * It bobs, blinks, glances left and right, flaps its wings now and then, and its wheel rolls. `size` is the width; height is 1.1x.
 */
export function TwMascot({ size = 96, glow = true }: { size?: number; glow?: boolean }) {
  const u = size / 200; // one SVG unit in pixels
  const bob = useSharedValue(0);
  const spin = useSharedValue(0);
  const look = useSharedValue(0);
  const blink = useSharedValue(1);
  const pulse = useSharedValue(0);
  const flap = useSharedValue(0);

  useEffect(() => {
    bob.value = withRepeat(withTiming(1, { duration: 1900, easing: Easing.inOut(Easing.sin) }), -1, true);
    spin.value = withRepeat(withTiming(360, { duration: 3200, easing: Easing.linear }), -1, false);
    pulse.value = withRepeat(withTiming(1, { duration: 2200, easing: Easing.out(Easing.quad) }), -1, false);
    flap.value = withRepeat(
      withSequence(withDelay(3600, withTiming(1, { duration: 280 })), withDelay(650, withTiming(0, { duration: 320 }))),
      -1,
      false,
    );
    look.value = withRepeat(
      withSequence(
        withDelay(1100, withTiming(1, { duration: 360 })),
        withDelay(1400, withTiming(-1, { duration: 520 })),
        withDelay(1000, withTiming(0, { duration: 360 })),
      ),
      -1,
      false,
    );
    blink.value = withRepeat(
      withSequence(
        withDelay(2700, withTiming(0.08, { duration: 80 })),
        withTiming(1, { duration: 120 }),
        withDelay(3300, withTiming(0.08, { duration: 80 })),
        withTiming(1, { duration: 120 }),
      ),
      -1,
      false,
    );
  }, [bob, spin, look, blink, pulse, flap]);

  const bodyStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: interpolate(bob.value, [0, 1], [0, -5 * u]) }, { rotate: `${interpolate(bob.value, [0, 1], [-1.5, 1.5])}deg` }],
  }));
  // The wing cases swing open about the neck (like a ladybug taking off), then close again.
  const pivot = -22 * u;
  const shellL = useAnimatedStyle(() => ({ transform: [{ translateY: pivot }, { rotate: `${flap.value * 34}deg` }, { translateY: -pivot }] }));
  const shellR = useAnimatedStyle(() => ({ transform: [{ translateY: pivot }, { rotate: `${flap.value * -34}deg` }, { translateY: -pivot }] }));
  const wheelStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${spin.value}deg` }] }));
  const eyeStyle = useAnimatedStyle(() => ({ transform: [{ scaleY: blink.value }] }));
  const pupilStyle = useAnimatedStyle(() => ({ transform: [{ translateX: look.value * 2.5 * u }] }));
  const ringStyle = useAnimatedStyle(() => ({
    opacity: interpolate(pulse.value, [0, 1], [0.35, 0]),
    transform: [{ scale: interpolate(pulse.value, [0, 1], [0.9, 1.45]) }],
  }));

  const layer = { position: 'absolute' as const, left: 0, top: 0, width: size, height: size };

  return (
    <View style={{ width: size, height: size * 1.1 }}>
      {glow ? (
        <Animated.View
          pointerEvents="none"
          style={[{ position: 'absolute', left: size * 0.1, top: size * 0.04, width: size * 0.8, height: size * 0.8, borderRadius: size, backgroundColor: colors.red }, ringStyle]}
        />
      ) : null}
      <Animated.View style={[{ position: 'absolute', left: 58 * u, top: 134 * u, width: 84 * u, height: 84 * u }, wheelStyle]}>
        <SvgXml xml={MASCOT_WHEEL_SVG} width={84 * u} height={84 * u} />
      </Animated.View>
      <Animated.View style={[layer, bodyStyle]}>
        <SvgXml xml={MASCOT_BACK_SVG} width={size} height={size} />
        <Animated.View style={[layer, shellL]}>
          <SvgXml xml={MASCOT_SHELL_L_SVG} width={size} height={size} />
        </Animated.View>
        <Animated.View style={[layer, shellR]}>
          <SvgXml xml={MASCOT_SHELL_R_SVG} width={size} height={size} />
        </Animated.View>
        <SvgXml xml={MASCOT_BODY_SVG} width={size} height={size} />
        <Animated.View style={[layer, eyeStyle]}>
          <Animated.View style={[layer, pupilStyle]}>
            <SvgXml xml={MASCOT_EYES_SVG} width={size} height={size} />
          </Animated.View>
        </Animated.View>
      </Animated.View>
    </View>
  );
}
