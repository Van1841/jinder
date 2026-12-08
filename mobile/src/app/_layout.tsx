import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { setLanguage } from '@/i18n';
import { DialogHost } from '@/components/ThemedDialog';
import { FONT_ASSETS } from '@/components/typography';
import { useStore } from '@/store';
import { colors } from '@/theme';

export default function RootLayout() {
  const hydrated = useStore((s) => s.hydrated);
  const lang = useStore((s) => s.lang);
  // If the font fails to load we carry on with the phone's own font instead of a blank screen.
  const [fontsLoaded, fontError] = useFonts(FONT_ASSETS);

  useEffect(() => {
    if (lang) setLanguage(lang);
  }, [lang]);

  // Signed in? Refresh the account from the server once the saved state is loaded.
  useEffect(() => {
    if (hydrated) void useStore.getState().refreshAccount();
  }, [hydrated]);

  if (!hydrated || !(fontsLoaded || fontError)) return <View style={{ flex: 1, backgroundColor: colors.bg }} />;

  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg }, animation: 'fade' }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="onboarding" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="chat/[id]" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="test/[category]" options={{ animation: 'slide_from_bottom', gestureEnabled: false }} />
        <Stack.Screen name="post-job" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="edit-profile" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
      </Stack>
      <DialogHost />
    </SafeAreaProvider>
  );
}
