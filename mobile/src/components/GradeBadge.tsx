import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/typography';
import type { Grade } from '@/core/types';
import { colors } from '@/theme';

export const gradeColor = (g: Grade): string => (g === 'A' ? colors.green : g === 'B' ? '#8BE0A8' : g === 'C' ? colors.amber : '#FF7A82');

/** Small coloured pill: the grade letter, optionally with the percentage. */
export function GradeBadge({ grade, pct, size = 'md' }: { grade: Grade; pct?: number; size?: 'sm' | 'md' | 'lg' }) {
  const c = gradeColor(grade);
  const fs = size === 'lg' ? 28 : size === 'md' ? 15 : 12;
  return (
    <View style={[styles.pill, { borderColor: c, backgroundColor: `${c}22`, paddingHorizontal: size === 'lg' ? 18 : 10, paddingVertical: size === 'lg' ? 8 : 3 }]}>
      <Text style={[styles.letter, { color: c, fontSize: fs }]}>{grade === 'F' ? '–' : grade}</Text>
      {pct !== undefined ? <Text style={[styles.pct, { color: c, fontSize: fs - 2 }]}>{pct}%</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, borderWidth: 1, alignSelf: 'flex-start' },
  letter: { fontWeight: '900' },
  pct: { fontWeight: '700' },
});
