import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
} from '@expo-google-fonts/plus-jakarta-sans';
import React from 'react';
import { FAMILY, isLatinText, nearestWeight } from '@/theme/fontWeight';
import { StyleSheet, Text as RNText, TextInput as RNTextInput, type StyleProp, type TextInputProps, type TextProps, type TextStyle } from 'react-native';

/**
 * The app's typeface: Plus Jakarta Sans for Latin text (English, Spanish, French, Portuguese...).
 *
 * Phones ignore `fontWeight` for a custom font, so each weight is a separate font file and `Text` below turns
 * `fontWeight: '700'` into the right file. Other scripts (Hindi, Bengali, Arabic, Chinese...) are not in this font,
 * so they keep the phone's own font with the weight you asked for, which is what looks right for those scripts.
 */

export const FONT_ASSETS = {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
};

function collect(node: React.ReactNode, out: string[]) {
  if (typeof node === 'string') out.push(node);
  else if (typeof node === 'number') out.push(String(node));
  else if (Array.isArray(node)) node.forEach((n) => collect(n, out));
  else if (React.isValidElement(node)) collect((node.props as { children?: React.ReactNode }).children, out);
}

/** The style with the right font file for its weight, or untouched when the text needs the phone's own font. */
export function withFont(style: StyleProp<TextStyle>, samples: (string | undefined)[]): StyleProp<TextStyle> {
  const flat = (StyleSheet.flatten(style) ?? {}) as TextStyle;
  if (flat.fontFamily) return style;
  if (samples.some((s) => s && !isLatinText(s))) return style;
  return [flat, { fontFamily: FAMILY[nearestWeight(flat.fontWeight)], fontWeight: 'normal' as const }];
}

// React 19 passes `ref` as an ordinary prop, so these are plain function components.
export function Text({ style, children, ...rest }: TextProps) {
  const samples: string[] = [];
  collect(children, samples);
  return (
    <RNText {...rest} style={withFont(style, samples)}>
      {children}
    </RNText>
  );
}

export function TextInput({ style, ...rest }: TextInputProps) {
  return <RNTextInput {...rest} style={withFont(style, [rest.value, rest.defaultValue, rest.placeholder])} />;
}

export const fontFor = (weight: TextStyle['fontWeight']) => FAMILY[nearestWeight(weight)];
