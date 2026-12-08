import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTr } from '@/i18n';
import { colors, radius, shadow } from '@/theme';
import { PressableScale } from './ui';

/** The tapped card, grown to nearly full screen so everything on it can be read. Actions sit under the card. */
export function CardExpanded({
  visible,
  onClose,
  children,
  footer,
}: {
  visible: boolean;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const { t } = useTr();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={[styles.root, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 12 }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={t('common.close')} />
        {visible ? (
          <Animated.View entering={ZoomIn.springify().damping(18)} style={[styles.sheet, shadow.card]}>
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1 }} style={styles.scroll}>
              {children}
            </ScrollView>
            <PressableScale onPress={onClose} accessibilityLabel={t('common.close')} style={styles.close}>
              <Ionicons name="close" size={22} color={colors.text} />
            </PressableScale>
            {footer ? <View style={styles.footer}>{footer}</View> : null}
          </Animated.View>
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: 'rgba(0,0,0,0.78)', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  sheet: {
    width: '100%',
    maxWidth: 520,
    maxHeight: '100%',
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.line,
    overflow: 'hidden',
  },
  scroll: { flexGrow: 0 },
  close: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(11,11,13,0.7)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  footer: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 22, paddingVertical: 14, borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: colors.surface },
});
