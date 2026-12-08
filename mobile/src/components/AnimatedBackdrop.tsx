import React, { useEffect, useId } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';
import { colors } from '@/theme';

/** Soft red light blobs that drift slowly behind content. Purely decorative. */

function Blob({
  size,
  x,
  y,
  dx,
  dy,
  duration,
  opacity,
}: {
  size: number;
  x: number;
  y: number;
  dx: number;
  dy: number;
  duration: number;
  opacity: number;
}) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withRepeat(withTiming(1, { duration, easing: Easing.inOut(Easing.sin) }), -1, true);
  }, [p, duration]);
  const style = useAnimatedStyle(() => ({
    transform: [
      { translateX: interpolate(p.value, [0, 1], [0, dx]) },
      { translateY: interpolate(p.value, [0, 1], [0, dy]) },
      { scale: interpolate(p.value, [0, 1], [1, 1.18]) },
    ],
  }));
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: x, top: y, width: size, height: size }, style]}>
      <Svg width={size} height={size}>
        <Defs>
          <RadialGradient id={`g${id}`} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={colors.red} stopOpacity={opacity} />
            <Stop offset="1" stopColor={colors.red} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx={size / 2} cy={size / 2} r={size / 2} fill={`url(#g${id})`} />
      </Svg>
    </Animated.View>
  );
}

export function AnimatedBackdrop() {
  const { width, height } = useWindowDimensions();
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Blob size={width * 1.2} x={-width * 0.4} y={-height * 0.12} dx={50} dy={40} duration={7000} opacity={0.5} />
      <Blob size={width * 0.9} x={width * 0.35} y={height * 0.45} dx={-60} dy={-30} duration={9000} opacity={0.32} />
      <Blob size={width * 0.7} x={-width * 0.2} y={height * 0.72} dx={40} dy={-50} duration={8000} opacity={0.24} />
    </View>
  );
}
