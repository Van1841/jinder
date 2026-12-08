import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CATEGORY_IDS, countryName } from '@/core/catalog';
import { activeFilterCount, countriesWithJobs, NO_FILTERS, type JobFilters } from '@/core/filters';
import type { CategoryId, Job, JobType } from '@/core/types';
import { useTr } from '@/i18n';
import { colors, radius, shadow } from '@/theme';
import { Text, TextInput } from './typography';
import { AppText, Button, Chip } from './ui';

const TYPES: JobType[] = ['full_time', 'part_time', 'contract', 'internship'];

function toggle<T>(list: T[], v: T): T[] {
  return list.includes(v) ? list.filter((x) => x !== v) : [...list, v];
}

/** Filter sheet for the job deck (mount it only while open, so the draft starts from the saved filters): category, job type, remote, country and a word search. */
export function JobFilterSheet({
  visible,
  value,
  jobs,
  count,
  onChange,
  onClose,
}: {
  visible: boolean;
  value: JobFilters;
  /** Every job the person could see before filtering (to offer only countries that have jobs). */
  jobs: Job[];
  /** How many jobs the current (draft) filters leave. */
  count: (f: JobFilters) => number;
  onChange: (f: JobFilters) => void;
  onClose: () => void;
}) {
  const { t, lang } = useTr();
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState(value);
  const countries = useMemo(() => countriesWithJobs(jobs), [jobs]);
  const left = useMemo(() => count(draft), [count, draft]);
  const set = (p: Partial<JobFilters>) => setDraft((d) => ({ ...d, ...p }));

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.root}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={t('common.close')} />
        <View style={[styles.sheet, shadow.card, { paddingBottom: insets.bottom + 14 }]}>
          <View style={styles.head}>
            <AppText variant="h2" style={{ flex: 1 }}>
              {t('filters.title')}
            </AppText>
            {activeFilterCount(draft) ? (
              <Text style={styles.reset} onPress={() => setDraft(NO_FILTERS)} accessibilityRole="button">
                {t('filters.reset')}
              </Text>
            ) : null}
            <Pressable onPress={onClose} hitSlop={10} accessibilityLabel={t('common.close')}>
              <Ionicons name="close" size={24} color={colors.textDim} />
            </Pressable>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 16, paddingBottom: 8 }}>
            <View style={styles.searchBox}>
              <Ionicons name="search" size={18} color={colors.textFaint} />
              <TextInput
                value={draft.text}
                onChangeText={(text: string) => set({ text: text.slice(0, 60) })}
                placeholder={t('filters.searchPlaceholder')}
                placeholderTextColor={colors.textFaint}
                style={styles.search}
                accessibilityLabel={t('filters.search')}
                returnKeyType="search"
              />
            </View>

            <Group label={t('filters.category')}>
              {CATEGORY_IDS.map((c: CategoryId) => (
                <Chip key={c} label={t(`categories.${c}`)} selected={draft.categories.includes(c)} onPress={() => set({ categories: toggle(draft.categories, c) })} />
              ))}
            </Group>

            <Group label={t('filters.type')}>
              {TYPES.map((x) => (
                <Chip key={x} label={t(`jobType.${x}`)} selected={draft.types.includes(x)} onPress={() => set({ types: toggle(draft.types, x) })} />
              ))}
              <Chip label={t('filters.remoteOnly')} selected={draft.remote} onPress={() => set({ remote: !draft.remote })} />
            </Group>

            {countries.length ? (
              <Group label={t('filters.where')}>
                {countries.map(({ code }) => (
                  <Chip key={code} label={countryName(code, lang)} selected={draft.country === code} onPress={() => set({ country: draft.country === code ? '' : code })} />
                ))}
              </Group>
            ) : null}
          </ScrollView>
          <Button
            label={left > 0 ? t('filters.show', { n: left }) : t('filters.none')}
            disabled={left === 0}
            onPress={() => {
              onChange(draft);
              onClose();
            }}
          />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function Group({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      <AppText variant="small" style={{ marginLeft: 2 }}>
        {label}
      </AppText>
      <View style={styles.wrap}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'flex-end', alignItems: 'center' },
  sheet: {
    width: '100%',
    maxWidth: 560,
    maxHeight: '88%',
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 20,
    gap: 14,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  reset: { color: colors.red, fontWeight: '700', fontSize: 14 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.surfaceHi, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, paddingHorizontal: 12 },
  search: { flex: 1, color: colors.text, fontSize: 15, paddingVertical: 11 },
});
