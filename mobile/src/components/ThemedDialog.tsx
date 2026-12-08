import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { create } from 'zustand';
import { colors, radius, shadow } from '@/theme';
import { Text } from './typography';
import { PressableScale } from './ui';

export interface DialogAction {
  label: string;
  /** primary = red gradient, danger = red outline, ghost = plain dark button. */
  style?: 'primary' | 'danger' | 'ghost';
  onPress?: () => void;
}

export interface DialogOptions {
  title: string;
  body?: string;
  actions: DialogAction[];
}

const useDialog = create<{ current: DialogOptions | null }>(() => ({ current: null }));

/** Show an in-app dialog in the app's red and black theme. Works the same on web, Android and iOS. */
export function showDialog(opts: DialogOptions) {
  useDialog.setState({ current: opts });
}

const close = () => useDialog.setState({ current: null });

/** Mount once near the root of the app. Renders whatever showDialog asked for. */
export function DialogHost() {
  const d = useDialog((s) => s.current);
  const run = (a: DialogAction) => {
    close();
    a.onPress?.();
  };
  // Back button / tapping outside = the first "ghost" action if there is one (usually "Not now"), else just close.
  const dismiss = () => {
    const cancel = d?.actions.find((a) => a.style === 'ghost');
    close();
    cancel?.onPress?.();
  };

  return (
    <Modal visible={!!d} transparent animationType="fade" onRequestClose={dismiss} statusBarTranslucent>
      <View style={styles.root}>
        <Pressable style={StyleSheet.absoluteFill} onPress={dismiss} accessibilityLabel="Close" />
        {d && (
          <View style={[styles.card, shadow.glow]} accessibilityViewIsModal>
            <LinearGradient colors={[colors.red, colors.redDeep]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.accent} />
            <Text style={styles.title}>{d.title}</Text>
            {!!d.body && (
              <ScrollView style={styles.bodyScroll} showsVerticalScrollIndicator={false}>
                <Text style={styles.body}>{d.body}</Text>
              </ScrollView>
            )}
            <View style={styles.actions}>
              {d.actions.map((a, i) => (
                <DialogButton key={i} action={a} onPress={() => run(a)} />
              ))}
            </View>
          </View>
        )}
      </View>
    </Modal>
  );
}

function DialogButton({ action, onPress }: { action: DialogAction; onPress: () => void }) {
  const kind = action.style ?? 'ghost';
  if (kind === 'primary') {
    return (
      <PressableScale onPress={onPress} accessibilityLabel={action.label} style={[styles.btnWrap, shadow.glow]}>
        <LinearGradient colors={[colors.red, colors.redDeep]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.btn}>
          <Text style={styles.btnText}>{action.label}</Text>
        </LinearGradient>
      </PressableScale>
    );
  }
  return (
    <PressableScale onPress={onPress} accessibilityLabel={action.label} style={styles.btnWrap}>
      <View style={[styles.btn, styles.btnGhost, kind === 'danger' && { borderColor: 'rgba(229,56,59,0.5)' }]}>
        <Text style={[styles.btnText, kind === 'danger' && { color: colors.red }]}>{action.label}</Text>
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: 'rgba(0,0,0,0.72)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  card: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '85%',
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 22,
    paddingTop: 26,
    overflow: 'hidden',
  },
  accent: { position: 'absolute', top: 0, left: 0, right: 0, height: 4 },
  title: { color: colors.text, fontSize: 20, lineHeight: 26, fontWeight: '800', marginBottom: 10 },
  bodyScroll: { flexGrow: 0, marginBottom: 18 },
  body: { color: colors.textDim, fontSize: 15, lineHeight: 22 },
  actions: { gap: 10 },
  btnWrap: { borderRadius: radius.pill },
  btn: { minHeight: 48, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18 },
  btnGhost: { backgroundColor: colors.surfaceHi, borderWidth: 1, borderColor: colors.line },
  btnText: { color: colors.white, fontSize: 15, fontWeight: '700' },
});
