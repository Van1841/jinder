import { router } from 'expo-router';
import React, { useState } from 'react';
import { KeyboardAvoidingView, Linking, Platform, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { AnimatedBackdrop } from '@/components/AnimatedBackdrop';
import { ScreenHeader } from '@/components/chrome';
import { AppText, Button, ErrorText, Field } from '@/components/ui';
import { useTr } from '@/i18n';
import { API_URL, adminAppLogin } from '@/services/api';
import { useStore } from '@/store';
import { colors } from '@/theme';

export default function SignIn() {
  const { t } = useTr();
  const signIn = useStore((s) => s.signIn);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');

  const submit = async () => {
    setBusy(true);
    const res = await signIn(email, password);
    if (!res.ok) {
      // Not a user on this phone: it may be the admin. Those secret credentials are checked by our server (never
      // sent for emails that are accounts on this phone, so ordinary users' passwords are not sent anywhere).
      const known = useStore.getState().users.some((u) => u.email === email.trim().toLowerCase());
      const ticket = !known && email.includes('@') && password ? await adminAppLogin(email.trim(), password) : null;
      setBusy(false);
      if (ticket) {
        setErr('');
        setNote(t('auth.adminOpening'));
        const url = `${API_URL}/admin/enter?t=${encodeURIComponent(ticket)}`;
        if (Platform.OS === 'web') window.location.assign(url);
        else void Linking.openURL(url);
        return;
      }
      return setErr(t(`auth.${res.error}`));
    }
    setBusy(false);
    setErr('');
    router.replace('/');
  };

  return (
    <View style={styles.root}>
      <AnimatedBackdrop />
      <ScreenHeader back />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <Animated.View entering={FadeInDown.delay(80)}>
            <AppText variant="title">{t('auth.logIn')}</AppText>
          </Animated.View>
          <Animated.View entering={FadeInDown.delay(200)} style={{ gap: 14 }}>
            <Field label={t('auth.email')} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
            <Field label={t('auth.password')} value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoComplete="current-password" />
            <ErrorText>{err}</ErrorText>
            {note ? <AppText variant="small" style={{ color: colors.green }}>{note}</AppText> : null}
            <Button label={t('auth.submitLogIn')} onPress={submit} disabled={busy} />
          </Animated.View>
          <AppText variant="small" style={{ textAlign: 'center' }} onPress={() => router.replace('/(auth)/sign-up')}>
            {t('auth.toSignUp')}
          </AppText>
          <AppText variant="small" style={{ textAlign: 'center', color: colors.textFaint }}>
            {t('auth.demoNote')}
          </AppText>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  body: { padding: 24, gap: 18, paddingBottom: 48 },
});
