import { Redirect, router } from 'expo-router';
import React from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { ScreenHeader } from '@/components/chrome';
import { JobForm } from '@/components/forms';
import { useTr } from '@/i18n';
import { getMe, useStore } from '@/store';
import { colors } from '@/theme';

export default function PostJob() {
  const { t } = useTr();
  const me = useStore((s) => getMe(s));
  const postJob = useStore((s) => s.postJob);
  if (!me || me.role !== 'company' || !me.company) return <Redirect href="/" />;
  return (
    <View style={styles.root}>
      <ScreenHeader title={t('jobs.postTitle')} back />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <JobForm
            defaults={{ country: me.company.country, city: me.company.city }}
            onSubmit={(j) => {
              postJob(j);
              router.back();
            }}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  body: { padding: 20, paddingBottom: 60 },
});
