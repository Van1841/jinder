import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useState } from 'react';
import {
  Pressable,
  StyleProp,
  StyleSheet,
  TextInputProps,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native';
import { Text, TextInput } from '@/components/typography';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { colors, radius, shadow, space } from '@/theme';

export const tap = () => {
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
};

/* ---------- text ---------- */

type Variant = 'hero' | 'title' | 'h2' | 'body' | 'dim' | 'small' | 'label';

const textStyles: Record<Variant, TextStyle> = {
  hero: { fontSize: 38, lineHeight: 42, fontWeight: '800', letterSpacing: -1, color: colors.text },
  title: { fontSize: 26, lineHeight: 31, fontWeight: '800', letterSpacing: -0.5, color: colors.text },
  h2: { fontSize: 19, lineHeight: 24, fontWeight: '700', color: colors.text },
  body: { fontSize: 16, lineHeight: 23, color: colors.text },
  dim: { fontSize: 15, lineHeight: 22, color: colors.textDim },
  small: { fontSize: 13, lineHeight: 18, color: colors.textDim },
  label: { fontSize: 12, lineHeight: 16, fontWeight: '700', letterSpacing: 1, color: colors.textFaint, textTransform: 'uppercase' },
};

export function AppText({ variant = 'body', style, ...rest }: React.ComponentProps<typeof Text> & { variant?: Variant }) {
  return <Text {...rest} style={[textStyles[variant], style]} />;
}

/* ---------- pressable with a soft scale ---------- */

export function PressableScale({
  children,
  onPress,
  disabled,
  style,
  haptic = true,
  accessibilityLabel,
  hitSlop,
  selected,
}: {
  children: React.ReactNode;
  onPress?: () => void;
  disabled?: boolean;
  selected?: boolean;
  style?: StyleProp<ViewStyle>;
  haptic?: boolean;
  accessibilityLabel?: string;
  hitSlop?: number;
}) {
  const s = useSharedValue(1);
  const a = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={selected === undefined ? undefined : { selected }}
      aria-selected={selected}
      disabled={disabled}
      hitSlop={hitSlop}
      onPressIn={() => {
        s.value = withTiming(0.96, { duration: 90 });
      }}
      onPressOut={() => {
        s.value = withSpring(1, { damping: 12, stiffness: 220 });
      }}
      onPress={() => {
        if (haptic) tap();
        onPress?.();
      }}
    >
      <Animated.View style={[style, a, disabled && { opacity: 0.5 }]}>{children}</Animated.View>
    </Pressable>
  );
}

/* ---------- buttons ---------- */

export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled,
  style,
  icon,
}: {
  label: string;
  onPress?: () => void;
  variant?: 'primary' | 'ghost' | 'danger';
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  icon?: React.ReactNode;
}) {
  if (variant === 'primary') {
    return (
      <PressableScale onPress={onPress} disabled={disabled} style={[styles.btnWrap, shadow.glow, style]} accessibilityLabel={label}>
        <LinearGradient colors={[colors.red, colors.redDeep]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.btn}>
          {icon}
          <Text style={styles.btnText}>{label}</Text>
        </LinearGradient>
      </PressableScale>
    );
  }
  return (
    <PressableScale onPress={onPress} disabled={disabled} style={[styles.btnWrap, style]} accessibilityLabel={label}>
      <View style={[styles.btn, styles.btnGhost, variant === 'danger' && { borderColor: 'rgba(229,56,59,0.5)' }]}>
        {icon}
        <Text style={[styles.btnText, variant === 'danger' && { color: colors.red }]}>{label}</Text>
      </View>
    </PressableScale>
  );
}

/* ---------- inputs ---------- */

export function Field({
  label,
  hint,
  error,
  style,
  ...input
}: TextInputProps & { label: string; hint?: string; error?: string; style?: StyleProp<ViewStyle> }) {
  const [focus, setFocus] = useState(false);
  return (
    <View style={[{ gap: 6 }, style]}>
      <AppText variant="small" style={{ marginLeft: 4 }}>
        {label}
      </AppText>
      <TextInput
        {...input}
        placeholderTextColor={colors.textFaint}
        onFocus={(e) => {
          setFocus(true);
          input.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocus(false);
          input.onBlur?.(e);
        }}
        style={[
          styles.input,
          input.multiline && { minHeight: 96, textAlignVertical: 'top', paddingTop: 14 },
          focus && { borderColor: colors.red },
          !!error && { borderColor: colors.red },
        ]}
      />
      {hint ? (
        <AppText variant="small" style={{ marginLeft: 4, color: colors.textFaint }}>
          {hint}
        </AppText>
      ) : null}
    </View>
  );
}

export function Chip({
  label,
  selected,
  onPress,
  icon,
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  icon?: React.ReactNode;
}) {
  return (
    <PressableScale onPress={onPress} style={[styles.chip, selected && styles.chipOn]} accessibilityLabel={label} selected={!!selected}>
      {selected ? <Text style={{ color: colors.white, fontSize: 14, lineHeight: 16 }}>✓</Text> : icon}
      <Text style={[styles.chipText, selected && { color: colors.white }]}>{label}</Text>
    </PressableScale>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <View style={styles.seg}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="button"
            onPress={() => {
              tap();
              onChange(o.value);
            }}
            style={[styles.segItem, on && styles.segOn]}
          >
            <Text style={[styles.segText, on && { color: colors.white }]} numberOfLines={1}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function ErrorText({ children }: { children?: string }) {
  if (!children) return null;
  return (
    <AppText variant="small" style={{ color: '#FF7A82', textAlign: 'center' }} accessibilityLiveRegion="polite">
      {children}
    </AppText>
  );
}

export function Panel({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.panel, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  btnWrap: { borderRadius: radius.pill },
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    paddingVertical: 16,
    paddingHorizontal: 22,
    borderRadius: radius.pill,
    minHeight: 52,
  },
  btnGhost: { borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  btnText: { color: colors.white, fontSize: 16, fontWeight: '700', letterSpacing: 0.2 },
  input: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.md,
    paddingHorizontal: 16,
    paddingVertical: 14,
    color: colors.text,
    fontSize: 16,
    minHeight: 52,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  chipOn: { backgroundColor: colors.red, borderColor: colors.red },
  chipText: { color: colors.textDim, fontSize: 14, fontWeight: '600' },
  seg: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: 4,
    borderWidth: 1,
    borderColor: colors.line,
  },
  segItem: { flex: 1, paddingVertical: 11, paddingHorizontal: 6, borderRadius: radius.md - 4, alignItems: 'center' },
  segOn: { backgroundColor: colors.red },
  segText: { color: colors.textDim, fontWeight: '700', fontSize: 14 },
  panel: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.lg,
    padding: space.lg,
  },
});
