import { Redirect } from 'expo-router';
import React from 'react';
import { getMe, useStore } from '@/store';

/** Entry gate: decides where to send the user based on session and onboarding state. */
export default function Index() {
  const me = useStore((s) => getMe(s));
  if (!me) return <Redirect href="/(auth)/welcome" />;
  if (!me.onboarded) return <Redirect href="/onboarding" />;
  return <Redirect href="/(tabs)/discover" />;
}
