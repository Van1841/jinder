import { Redirect, router } from 'expo-router';
import React, { useRef } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, ScrollViewInstance, StyleSheet, View } from 'react-native';
import { ScreenHeader } from '@/components/chrome';
import { CandidateWizard, CompanyForm } from '@/components/forms';
import { AppText } from '@/components/ui';
import { countryForLang } from '@/lib/country';
import { useTr } from '@/i18n';
import { getMe, useStore } from '@/store';
import { colors } from '@/theme';
import { countryInfo } from '@/core/catalog';

export default function Onboarding() {
  const { t, lang } = useTr();
  const me = useStore((s) => getMe(s));
  const saveCandidate = useStore((s) => s.saveCandidate);
  const saveCompany = useStore((s) => s.saveCompany);
  const scroller = useRef<ScrollViewInstance>(null);
  if (!me) return <Redirect href="/" />;

  const country = countryForLang(lang);
  const isCand = me.role === 'candidate';

  return (
    <View style={styles.root}>
      <ScreenHeader />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView ref={scroller} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          {!isCand ? (
            <View style={{ gap: 6 }}>
              <AppText variant="title">{t('onboarding.companyTitle')}</AppText>
              <AppText variant="dim">{t('onboarding.companySub')}</AppText>
            </View>
          ) : null}
          {isCand && me.candidate ? (
            <CandidateWizard
              initial={{ ...me.candidate, country, period: countryInfo(country).defaultPeriod }}
              onStepChange={() => scroller.current?.scrollTo({ y: 0, animated: false })}
              onSubmit={(p) => {
                saveCandidate(p);
                router.replace('/');
              }}
            />
          ) : null}
          {!isCand && me.company ? (
            <CompanyForm
              initial={{ ...me.company, country }}
              submitLabel={t('onboarding.start')}
              onSubmit={(p) => {
                saveCompany(p);
                router.replace('/');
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
  body: { padding: 20, gap: 22, paddingBottom: 60 },
});
