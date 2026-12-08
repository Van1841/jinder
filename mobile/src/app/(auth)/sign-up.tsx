import { router } from 'expo-router';
import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { AnimatedBackdrop } from '@/components/AnimatedBackdrop';
import { ScreenHeader } from '@/components/chrome';
import { Ionicons } from '@expo/vector-icons';
import { AppText, Button, ErrorText, Field, Segmented } from '@/components/ui';
import { LOCAL_ACCOUNTS } from '@/config';
import type { Role } from '@/core/types';
import { useTr } from '@/i18n';
import { useStore } from '@/store';
import { colors } from '@/theme';

export default function SignUp() {
  const { t } = useTr();
  const signUp = useStore((s) => s.signUp);
  const [role, setRole] = useState<Role>('candidate');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    const res = await signUp({ email, password, name, role });
    setBusy(false);
    if (!res.ok) return setErr(t(`auth.${res.error}`));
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
            <AppText variant="title">{t('auth.signUp')}</AppText>
          </Animated.View>
          {LOCAL_ACCOUNTS ? (
            <Animated.View entering={FadeInDown.delay(120)} style={styles.banner} accessibilityRole="alert">
              <Ionicons name="information-circle" size={20} color={colors.amber} />
              <AppText variant="small" style={{ flex: 1, color: colors.text }}>
                {t('auth.demoBanner')}
              </AppText>
            </Animated.View>
          ) : null}
          <Animated.View entering={FadeInDown.delay(160)}>
            <Segmented<Role>
              options={[
                { value: 'candidate', label: t('auth.iAmCandidate') },
                { value: 'company', label: t('auth.iAmCompany') },
              ]}
              value={role}
              onChange={setRole}
            />
          </Animated.View>
          <Animated.View entering={FadeInDown.delay(240)} style={{ gap: 14 }}>
            <Field label={role === 'company' ? t('auth.companyName') : t('auth.fullName')} value={name} onChangeText={setName} autoComplete="name" maxLength={60} />
            <Field label={t('auth.email')} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
            <Field label={t('auth.password')} hint={t('auth.passwordHint')} value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoComplete="new-password" />
            <ErrorText>{err}</ErrorText>
            <Button label={t('auth.createAccount')} onPress={submit} disabled={busy} />
          </Animated.View>
          <AppText variant="small" style={{ textAlign: 'center' }} onPress={() => router.replace('/(auth)/sign-in')}>
            {t('auth.toLogIn')}
          </AppText>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  body: { padding: 24, gap: 18, paddingBottom: 48 },
  banner: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: 'rgba(245,184,65,0.45)', backgroundColor: 'rgba(245,184,65,0.10)' },
});
