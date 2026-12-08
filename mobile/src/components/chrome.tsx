import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, StyleSheet, View } from 'react-native';
import { Text } from '@/components/typography';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { availableLanguages, isReady, markDownloaded, setLanguage, useTr } from '@/i18n';
import { cachedCodes, downloadLanguage } from '@/i18n/remote';
import { notify } from '@/lib/confirm';
import { languageInfo } from '@/i18n/languages';
import { useStore } from '@/store';
import { colors } from '@/theme';
import { PickItem, PickerField, PickerSheet } from './PickerSheet';
import { AppText, PressableScale } from './ui';

export function ScreenHeader({
  title,
  back,
  right,
}: {
  title?: string;
  back?: boolean;
  right?: React.ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const { t } = useTr();
  return (
    <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
      {back ? (
        <PressableScale onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} style={styles.back} accessibilityLabel={t('common.back')}>
          <Ionicons name="chevron-back" size={22} color={colors.text} />
        </PressableScale>
      ) : null}
      <AppText variant="h2" style={{ flex: 1 }} numberOfLines={1}>
        {title}
      </AppText>
      {right}
    </View>
  );
}

/**
 * Language chooser. Opens a searchable full-screen list of every language that has a translation, so the
 * list can grow to dozens without crowding the screen. `compact` is a small pill (for the welcome screen);
 * otherwise it looks like a form field (for Profile).
 */
export function LanguageButton({ compact = false }: { compact?: boolean }) {
  const { t, lang } = useTr();
  const setLang = useStore((s) => s.setLang);
  const [open, setOpen] = useState(false);
  const [dl, setDl] = useState<{ code: string; done: number; total: number } | null>(null);
  const [, bump] = useState(0);
  // Learn which languages are already saved on this phone, so the list can mark the ones that need a download.
  useEffect(() => {
    if (!open) return;
    cachedCodes().then((codes) => {
      markDownloaded(codes);
      bump((n) => n + 1);
    });
  }, [open]);
  const items: PickItem[] = availableLanguages().map((l) => ({
    value: l.code,
    label: l.native,
    hint: isReady(l.code) ? (l.english === l.native ? undefined : l.english) : `${l.english} ↓`,
    keywords: l.english,
  }));
  const current = languageInfo(lang).native;

  const choose = async (code: string) => {
    setOpen(false);
    if (!isReady(code)) {
      const name = languageInfo(code).english;
      setDl({ code, done: 0, total: 0 });
      const r = await downloadLanguage(code, (done, total) => setDl({ code, done, total }));
      setDl(null);
      if (!r.ok) {
        notify(t('common.language'), t('language.failed', { lang: name }));
        return;
      }
    }
    setLang(code);
    const r = await setLanguage(code);
    if (r.needsRestart) notify(languageInfo(code).native, t('language.restart'));
  };
  return (
    <>
      {compact ? (
        <PressableScale onPress={() => setOpen(true)} style={styles.pill} accessibilityLabel={`${t('common.language')}: ${current}`}>
          <Ionicons name="globe-outline" size={16} color={colors.text} />
          <Text style={styles.pillText} numberOfLines={1}>
            {current}
          </Text>
          <Ionicons name="chevron-down" size={14} color={colors.textDim} />
        </PressableScale>
      ) : (
        <PickerField label={t('common.language')} value={current} onPress={() => setOpen(true)} />
      )}
      <PickerSheet
        visible={open}
        title={t('common.language')}
        items={items}
        selected={lang}
        onSelect={choose}
        onClose={() => setOpen(false)}
      />
      <Modal visible={dl !== null} transparent animationType="fade" onRequestClose={() => {}}>
        <View style={styles.dlRoot}>
          <View style={styles.dlBox}>
            <ActivityIndicator color={colors.red} size="large" />
            <AppText variant="h2" style={{ textAlign: 'center' }}>
              {t('language.downloading', { lang: dl ? languageInfo(dl.code).native : '' })}
            </AppText>
            {dl && dl.total > 0 ? <AppText variant="small">{`${dl.done} / ${dl.total}`}</AppText> : null}
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 20, paddingBottom: 10 },
  back: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.line },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', paddingHorizontal: 14, paddingVertical: 9, borderRadius: 999, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, maxWidth: 220 },
  dlRoot: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', alignItems: 'center', justifyContent: 'center', padding: 30 },
  dlBox: { backgroundColor: colors.surface, borderRadius: 20, borderWidth: 1, borderColor: colors.line, padding: 28, gap: 14, alignItems: 'center', minWidth: 240 },
  pillText: { color: colors.text, fontSize: 14, fontWeight: '600', flexShrink: 1 },
});
