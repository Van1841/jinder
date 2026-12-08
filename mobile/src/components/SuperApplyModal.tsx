import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { SUPER_APPLIES_PER_DAY } from '@/core/logic';
import { useTr } from '@/i18n';
import { colors, radius, shadow } from '@/theme';
import { Text, TextInput } from './typography';
import { Button } from './ui';

const MAX = 400;

/** Super apply: the job seeker says in a few lines why they are the best fit. Give it a `key` per job so the text starts empty. */
export function SuperApplyModal({
  visible,
  jobTitle,
  left,
  onSend,
  onCancel,
}: {
  visible: boolean;
  jobTitle: string;
  /** Super applies left today (including this one). */
  left: number;
  onSend: (note: string) => void;
  onCancel: () => void;
}) {
  const { t } = useTr();
  const [note, setNote] = useState('');
  const ready = note.trim().length > 0;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.root}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onCancel} accessibilityLabel={t('common.cancel')} />
        <View style={[styles.card, shadow.glow]}>
          <LinearGradient colors={[colors.red, colors.redDeep]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.accent} />
          <View style={styles.titleRow}>
            <Ionicons name="star" size={20} color={colors.amber} />
            <Text style={styles.title}>{t('discover.superTitle')}</Text>
          </View>
          <Text style={styles.job} numberOfLines={2}>
            {jobTitle}
          </Text>
          <Text style={styles.ask}>{t('discover.superAsk')}</Text>
          <TextInput
            value={note}
            onChangeText={(v: string) => setNote(v.slice(0, MAX))}
            placeholder={t('discover.superPlaceholder')}
            placeholderTextColor={colors.textFaint}
            multiline
            autoFocus
            maxLength={MAX}
            style={styles.input}
            accessibilityLabel={t('discover.superAsk')}
          />
          <View style={styles.metaRow}>
            <Text style={styles.meta}>{t('discover.superLeft', { count: left, max: SUPER_APPLIES_PER_DAY })}</Text>
            <Text style={styles.meta}>
              {note.length}/{MAX}
            </Text>
          </View>
          <View style={{ gap: 10, marginTop: 14 }}>
            <Button label={t('discover.superSend')} onPress={() => ready && onSend(note.trim())} disabled={!ready} />
            <Button label={t('common.cancel')} variant="ghost" onPress={onCancel} />
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: 'rgba(0,0,0,0.78)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  card: {
    width: '100%',
    maxWidth: 440,
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 22,
    paddingTop: 26,
    overflow: 'hidden',
  },
  accent: { position: 'absolute', top: 0, left: 0, right: 0, height: 4 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { color: colors.text, fontSize: 20, fontWeight: '800' },
  job: { color: colors.textDim, fontSize: 14, marginTop: 4 },
  ask: { color: colors.text, fontSize: 16, fontWeight: '700', marginTop: 14, marginBottom: 8 },
  input: {
    minHeight: 110,
    maxHeight: 200,
    textAlignVertical: 'top',
    color: colors.text,
    fontSize: 15,
    lineHeight: 21,
    backgroundColor: colors.surfaceHi,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.md,
    padding: 12,
  },
  metaRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
  meta: { color: colors.textFaint, fontSize: 12, fontWeight: '600' },
});
