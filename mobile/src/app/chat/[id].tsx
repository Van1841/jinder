import { Redirect, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, ScrollViewInstance, StyleSheet, View } from 'react-native';
import { Text, TextInput } from '@/components/typography';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Avatar } from '@/components/Avatar';
import { ScreenHeader } from '@/components/chrome';
import { AppText, PressableScale } from '@/components/ui';
import { useTr } from '@/i18n';
import { counterpart } from '@/lib/matches';
import { getMe, useStore } from '@/store';
import { colors, radius } from '@/theme';

export default function Chat() {
  const { t } = useTr();
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const me = useStore((s) => getMe(s));
  const users = useStore((s) => s.users);
  const jobs = useStore((s) => s.jobs);
  const match = useStore((s) => s.matches.find((m) => m.id === id));
  const send = useStore((s) => s.sendMessage);
  const [text, setText] = useState('');
  const scroller = useRef<ScrollViewInstance>(null);
  const count = match?.messages.length ?? 0;

  useEffect(() => {
    const timer = setTimeout(() => scroller.current?.scrollToEnd({ animated: true }), 80);
    return () => clearTimeout(timer);
  }, [count]);

  if (!me || !match) return <Redirect href="/" />;
  const other = counterpart({ users, jobs }, me, match, t);

  const submit = () => {
    const v = text.trim();
    if (!v) return;
    send(match.id, v);
    setText('');
  };

  return (
    <View style={styles.root}>
      <ScreenHeader title={other.name} back />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView ref={scroller} contentContainerStyle={styles.msgs} keyboardShouldPersistTaps="handled">
          <View style={{ alignItems: 'center' }}>
            <Avatar name={other.name} uri={other.photoUri} size={64} />
          </View>
          <AppText variant="small" style={{ textAlign: 'center', color: colors.textFaint }}>
            {other.line}
          </AppText>
          {match.messages.length === 0 ? (
            <AppText variant="dim" style={{ textAlign: 'center', marginTop: 20 }}>
              {t('chat.hello')}
            </AppText>
          ) : null}
          {match.messages.map((m, i) => (
            <Animated.View key={`${m.at}-${i}`} entering={FadeInDown} style={[styles.bubble, m.from === 'me' ? styles.mine : styles.theirs]}>
              <Text style={styles.text}>{m.text}</Text>
            </Animated.View>
          ))}
        </ScrollView>
        <View style={[styles.composer, { paddingBottom: insets.bottom + 10 }]}>
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder={t('chat.placeholder')}
            placeholderTextColor={colors.textFaint}
            style={styles.input}
            maxLength={1000}
            onSubmitEditing={submit}
            returnKeyType="send"
          />
          <PressableScale onPress={submit} disabled={!text.trim()} style={styles.send} accessibilityLabel={t('chat.send')}>
            <Text style={styles.sendText}>↑</Text>
          </PressableScale>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  msgs: { padding: 16, gap: 8, flexGrow: 1 },
  bubble: { maxWidth: '80%', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 18 },
  mine: { alignSelf: 'flex-end', backgroundColor: colors.red, borderBottomRightRadius: 6 },
  theirs: { alignSelf: 'flex-start', backgroundColor: colors.surfaceHi, borderBottomLeftRadius: 6 },
  text: { color: colors.text, fontSize: 15, lineHeight: 21 },
  composer: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: colors.surface },
  input: { flex: 1, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.line, borderRadius: radius.pill, paddingHorizontal: 16, paddingVertical: 12, color: colors.text, fontSize: 15 },
  send: { width: 46, height: 46, borderRadius: 23, backgroundColor: colors.red, alignItems: 'center', justifyContent: 'center' },
  sendText: { color: '#fff', fontSize: 22, fontWeight: '800' },
});
