import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Image, Platform, StyleSheet, View, type ViewStyle } from 'react-native';
import { Text } from '@/components/typography';
import { initials } from '@/core/format';
import { colors } from '@/theme';

/**
 * A person's or company's picture. With `blurred` the photo is heavily blurred (and cannot be recognised) until
 * the two sides match; without a photo it falls back to initials.
 * NOTE: this blur happens on the phone. In a real launch the server must send a blurred copy until a match,
 * otherwise anyone who inspects network traffic could still fetch the sharp original.
 */
export function Avatar({
  name,
  uri,
  blurred = false,
  size = 52,
  radius,
  bg = colors.redSoft,
  border = 'rgba(255,255,255,0.14)',
  style,
  hiddenLabel,
}: {
  name: string;
  uri?: string;
  blurred?: boolean;
  size?: number;
  /** Corner radius. Defaults to a circle. */
  radius?: number;
  bg?: string;
  border?: string;
  style?: ViewStyle;
  /** Accessibility text for a blurred photo, for example "Photo hidden until you match". */
  hiddenLabel?: string;
}) {
  const r = radius ?? size / 2;
  const blur = Math.max(14, Math.round(size * 0.3));
  return (
    <View
      accessible
      accessibilityLabel={uri && blurred ? hiddenLabel ?? name : name}
      style={[{ width: size, height: size, borderRadius: r, backgroundColor: bg, borderWidth: 1, borderColor: border, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }, style]}
    >
      {uri ? (
        <Image
          source={{ uri }}
          resizeMode="cover"
          blurRadius={blurred ? blur : 0}
          style={[
            { width: size, height: size },
            // Scale up a little so the soft edges of a blurred image never show inside the frame.
            blurred ? { transform: [{ scale: 1.3 }] } : null,
            // react-native-web ignores blurRadius, so use the CSS filter there.
            Platform.OS === 'web' && blurred ? ({ filter: `blur(${blur * 0.6}px)` } as object) : null,
          ]}
        />
      ) : (
        <Text style={{ color: colors.white, fontWeight: '800', fontSize: Math.round(size * 0.34) }}>{initials(name)}</Text>
      )}
      {uri && blurred ? (
        <View style={[styles.lock, { width: Math.max(18, size * 0.28), height: Math.max(18, size * 0.28), borderRadius: size }]}>
          <Ionicons name="lock-closed" size={Math.max(10, size * 0.16)} color="#fff" />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  lock: { position: 'absolute', right: 3, bottom: 3, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center' },
});
