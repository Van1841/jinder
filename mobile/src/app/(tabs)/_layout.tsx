import { Ionicons } from '@expo/vector-icons';
import { fontFor } from '@/components/typography';
import { Redirect, Tabs, router } from 'expo-router';
import React from 'react';
import { MatchCelebration } from '@/components/MatchCelebration';
import { ThirdWheelSheet } from '@/components/ThirdWheel';
import { useTr } from '@/i18n';
import { counterpart } from '@/lib/matches';
import { getMe, useStore } from '@/store';
import { useUi } from '@/store/ui';
import { colors } from '@/theme';

type IconName = React.ComponentProps<typeof Ionicons>['name'];
function TabIcon({ name, color, size }: { name: IconName; color: unknown; size: number }) {
  return <Ionicons name={name} size={size} color={color as string} />;
}
const icon = (name: IconName) => {
  const TabBarIcon = ({ color, size }: { color: unknown; size: number }) => <TabIcon name={name} color={color} size={size} />;
  TabBarIcon.displayName = `TabBarIcon(${name})`;
  return TabBarIcon;
};

/** Shown over every tab: the match celebration. */
function MatchHost() {
  const { t } = useTr();
  const id = useUi((s) => s.matchId);
  const hide = useUi((s) => s.hideMatch);
  const me = useStore((s) => getMe(s));
  const users = useStore((s) => s.users);
  const jobs = useStore((s) => s.jobs);
  const match = useStore((s) => s.matches.find((m) => m.id === id));
  if (!me || !match) return null;
  const other = counterpart({ users, jobs }, me, match, t);
  const myName = me.candidate?.name ?? me.company?.name ?? '';
  return (
    <MatchCelebration
      visible
      me={myName}
      other={other.name}
      mePhoto={me.candidate?.photoUri ?? me.company?.photoUri}
      otherPhoto={other.photoUri}
      onKeep={hide}
      onMessage={() => {
        hide();
        router.push(`/chat/${match.id}`);
      }}
    />
  );
}

export default function TabsLayout() {
  const { t } = useTr();
  const me = useStore((s) => getMe(s));
  if (!me) return <Redirect href="/" />;
  if (!me.onboarded) return <Redirect href="/onboarding" />;
  const isCandidate = me.role === 'candidate';

  return (
    <>
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: colors.red,
          tabBarInactiveTintColor: colors.textFaint,
          // No fixed height: the navigator then adds the device's bottom safe-area inset itself.
          tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.line },
          tabBarLabelStyle: { fontSize: 11, fontFamily: fontFor('600') },
          sceneStyle: { backgroundColor: colors.bg },
        }}
      >
        <Tabs.Screen name="discover" options={{ title: t('tabs.discover'), tabBarIcon: icon('compass-outline') }} />
        <Tabs.Screen name="boost" options={{ title: t('tabs.boost'), tabBarIcon: icon('rocket-outline'), href: isCandidate ? undefined : null }} />
        <Tabs.Screen name="jobs" options={{ title: t('tabs.jobs'), tabBarIcon: icon('briefcase-outline'), href: isCandidate ? null : undefined }} />
        <Tabs.Screen name="matches" options={{ title: t('tabs.matches'), tabBarIcon: icon('chatbubbles-outline') }} />
        <Tabs.Screen name="profile" options={{ title: t('tabs.profile'), tabBarIcon: icon('person-outline') }} />
      </Tabs>
      <MatchHost />
      {isCandidate ? <ThirdWheelSheet /> : null}
    </>
  );
}
