import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTr } from '@/i18n';
import { profileSnapshot } from '@/lib/applications';
import { fetchMyVerification, requestVerification } from '@/services/api';
import { useStore } from '@/store';
import type { User } from '@/core/types';
import { colors } from '@/theme';
import { BLUE_TICK } from './VerifiedBadge';
import { AppText, Button, ErrorText, Field, Panel } from './ui';

/** Profile screen: ask for the blue tick by giving a LinkedIn profile. The admin checks it by hand. */
export function VerifyCard({ me }: { me: User }) {
  const { t } = useTr();
  const v = useStore((s) => s.verif?.[me.id]);
  const [linkedin, setLinkedin] = useState(v?.linkedin ?? '');
  const [extra, setExtra] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState(false);
  const status = v?.status ?? 'none';

  // Pick up the admin's decision whenever this screen opens.
  useEffect(() => {
    let off = false;
    void fetchMyVerification(me.id).then((r) => {
      if (!off && r) useStore.getState().setVerif(me.id, r);
    });
    return () => {
      off = true;
    };
  }, [me.id]);

  const submit = async () => {
    if (linkedin.trim().length < 3) return setErr(t('verify.invalid'));
    setBusy(true);
    setErr('');
    const name = me.candidate?.name ?? me.company?.name ?? '';
    const profile = me.candidate
      ? profileSnapshot(me.candidate)
      : { name, industry: me.company?.industry, city: me.company?.city, country: me.company?.country, about: me.company?.about };
    const r = await requestVerification({ userId: me.id, role: me.role, name, email: me.email, linkedin: linkedin.trim(), extra: extra.trim() || undefined, profile });
    setBusy(false);
    if (!r.ok) return setErr(r.error === 'invalid_linkedin' ? t('verify.invalid') : t('verify.offline'));
    useStore.getState().setVerif(me.id, { status: r.status, linkedin: r.linkedin });
    setForm(false);
  };

  const isForm = status === 'none' || form;
  return (
    <Panel style={{ gap: 10 }}>
      <View style={styles.head}>
        <Ionicons name="checkmark-circle" size={22} color={status === 'verified' ? BLUE_TICK : colors.textFaint} />
        <AppText variant="h2">{status === 'verified' ? t('verify.verified') : status === 'rejected' && !form ? t('verify.rejected') : t('verify.title')}</AppText>
      </View>
      {status === 'verified' ? <AppText variant="small">{t('verify.verifiedSub')}</AppText> : null}
      {status === 'pending' && !form ? <AppText variant="small">{t('verify.pending')}</AppText> : null}
      {status === 'rejected' && !form ? (
        <>
          <AppText variant="small">{t('verify.rejectedSub')}</AppText>
          {v?.reason ? <AppText variant="small" style={{ color: colors.red }}>{t('verify.reason', { reason: v.reason })}</AppText> : null}
          <Button label={t('verify.resend')} variant="ghost" onPress={() => setForm(true)} />
        </>
      ) : null}
      {isForm ? (
        <>
          <AppText variant="small">{t('verify.sub')}</AppText>
          <Field label={t('verify.linkedin')} hint={t('verify.linkedinHint')} value={linkedin} onChangeText={setLinkedin} autoCapitalize="none" autoCorrect={false} keyboardType="url" />
          <Field label={t('verify.extra')} value={extra} onChangeText={setExtra} multiline maxLength={500} />
          <ErrorText>{err}</ErrorText>
          <Button label={t('verify.submit')} onPress={submit} disabled={busy} />
        </>
      ) : null}
    </Panel>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
