import { Redirect, router } from 'expo-router';
import React from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { ScreenHeader } from '@/components/chrome';
import { CandidateForm, CompanyForm } from '@/components/forms';
import { useTr } from '@/i18n';
import { getMe, useStore } from '@/store';
import { colors } from '@/theme';

export default function EditProfile() {
  const { t } = useTr();
  const me = useStore((s) => getMe(s));
  const saveCandidate = useStore((s) => s.saveCandidate);
  const saveCompany = useStore((s) => s.saveCompany);
  if (!me) return <Redirect href="/" />;
  return (
    <View style={styles.root}>
      <ScreenHeader title={t('profile.edit')} back />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          {me.role === 'candidate' && me.candidate ? (
            <CandidateForm
              initial={me.candidate}
              submitLabel={t('common.save')}
              onSubmit={(p) => {
                saveCandidate(p);
                router.back();
              }}
            />
          ) : null}
          {me.role === 'company' && me.company ? (
            <CompanyForm
              initial={me.company}
              submitLabel={t('common.save')}
              onSubmit={(p) => {
                saveCompany(p);
                router.back();
              }}
            />
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  body: { padding: 20, paddingBottom: 60 },
});
