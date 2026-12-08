import { Ionicons } from '@expo/vector-icons';
import React, { useDeferredValue, useMemo, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { Text, TextInput } from '@/components/typography';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTr } from '@/i18n';
import { colors, radius } from '@/theme';
import { AppText, PressableScale } from './ui';

export interface PickItem {
  value: string;
  label: string;
  /** Smaller grey text on the right, for example a currency code or a language's English name. */
  hint?: string;
  /** Extra text that should also match the search box (for example the English name). */
  keywords?: string;
}

/** Lowercase and strip accents so "Sao Paulo" finds "São Paulo". */
const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** A full-screen searchable list in a modal. Used for countries and languages (200+ items). */
export function PickerSheet({
  visible,
  title,
  items,
  selected,
  onSelect,
  onClose,
}: {
  visible: boolean;
  title: string;
  items: PickItem[];
  selected?: string;
  onSelect: (value: string) => void;
  onClose: () => void;
}) {
  const { t } = useTr();
  const insets = useSafeAreaInsets();
  const [q, setQ] = useState('');
  const query = useDeferredValue(q);
  const shown = useMemo(() => {
    const f = fold(query.trim());
    if (!f) return items;
    return items.filter((i) => fold(`${i.label} ${i.hint ?? ''} ${i.keywords ?? ''}`).includes(f));
  }, [items, query]);

  const close = () => {
    setQ('');
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={close} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.root, { paddingTop: insets.top + 8 }]}>
        <View style={styles.head}>
          <AppText variant="h2" style={{ flex: 1 }} numberOfLines={1}>
            {title}
          </AppText>
          <PressableScale onPress={close} accessibilityLabel={t('common.close')} style={styles.close}>
            <Ionicons name="close" size={22} color={colors.text} />
          </PressableScale>
        </View>
        <View style={styles.searchRow}>
          <Ionicons name="search" size={18} color={colors.textFaint} />
          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder={t('common.search')}
            placeholderTextColor={colors.textFaint}
            style={styles.search}
            autoCorrect={false}
            autoCapitalize="none"
            accessibilityLabel={t('common.search')}
          />
        </View>
        <FlatList
          data={shown}
          keyExtractor={(i) => i.value}
          keyboardShouldPersistTaps="handled"
          initialNumToRender={20}
          windowSize={9}
          contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
          ListEmptyComponent={<AppText variant="dim" style={{ textAlign: 'center', marginTop: 40 }}>{t('common.noResults')}</AppText>}
          renderItem={({ item }) => {
            const on = item.value === selected;
            return (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={item.label}
                onPress={() => {
                  setQ('');
                  onSelect(item.value);
                }}
                style={({ pressed }) => [styles.row, on && styles.rowOn, pressed && { backgroundColor: colors.surfaceHi }]}
              >
                <Text style={[styles.label, on && { color: colors.red }]} numberOfLines={1}>
                  {item.label}
                </Text>
                {item.hint ? <Text style={styles.hint}>{item.hint}</Text> : null}
                {on ? <Ionicons name="checkmark" size={20} color={colors.red} /> : null}
              </Pressable>
            );
          }}
        />
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** A form field that looks like the text inputs but opens a PickerSheet. */
export function PickerField({ label, value, onPress }: { label: string; value: string; onPress: () => void }) {
  return (
    <View style={{ gap: 6 }}>
      <AppText variant="small" style={{ marginLeft: 4 }}>
        {label}
      </AppText>
      <PressableScale onPress={onPress} style={styles.field} accessibilityLabel={`${label}: ${value}`}>
        <Text style={styles.fieldText} numberOfLines={1}>
          {value}
        </Text>
        <Ionicons name="chevron-down" size={18} color={colors.textDim} />
      </PressableScale>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingBottom: 10 },
  close: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 20, marginBottom: 8, paddingHorizontal: 14, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  search: { flex: 1, paddingVertical: 12, color: colors.text, fontSize: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 22, paddingVertical: 15, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  rowOn: { backgroundColor: colors.redSoft },
  label: { flex: 1, color: colors.text, fontSize: 16 },
  hint: { color: colors.textFaint, fontSize: 13 },
  field: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, paddingHorizontal: 16, paddingVertical: 14, minHeight: 52 },
  fieldText: { color: colors.text, fontSize: 16, flex: 1 },
});
