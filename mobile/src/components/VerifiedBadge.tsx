import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { useTr } from '@/i18n';
import { useStore } from '@/store';

/** The blue tick. Hand-checked by the admin, so it only shows for people the server says are verified. */
export const BLUE_TICK = '#1D9BF0';

export function VerifiedBadge({ id, size = 18 }: { id?: string; size?: number }) {
  const { t } = useTr();
  const on = useStore((s) => !!id && (!!s.verified?.[id] || s.verif?.[id]?.status === 'verified'));
  if (!on) return null;
  return <Ionicons name="checkmark-circle" size={size} color={BLUE_TICK} accessibilityLabel={t('verify.verified')} style={{ marginLeft: 5 }} />;
}
