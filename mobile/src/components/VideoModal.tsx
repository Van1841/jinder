import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { VideoView, useVideoPlayer } from 'expo-video';
import React from 'react';
import { Modal, StyleSheet, View } from 'react-native';
import { useTr } from '@/i18n';
import { colors, radius } from '@/theme';
import { AppText, Button, PressableScale } from './ui';

function RealPlayer({ uri }: { uri: string }) {
  const player = useVideoPlayer(uri, (p) => {
    p.loop = true;
    p.play();
  });
  return <VideoView player={player} style={styles.video} contentFit="contain" nativeControls />;
}

/** Plays a candidate's intro video. Fictional demo candidates have no file, so they get a placeholder. */
export function VideoModal({ visible, uri, name, onClose }: { visible: boolean; uri?: string; name: string; onClose: () => void }) {
  const { t } = useTr();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.root}>
        <View style={styles.bar}>
          <AppText variant="h2" numberOfLines={1} style={{ flex: 1 }}>
            {name}
          </AppText>
          <PressableScale onPress={onClose} accessibilityLabel={t('common.close')} style={styles.close}>
            <Ionicons name="close" size={22} color={colors.text} />
          </PressableScale>
        </View>
        {uri ? (
          <RealPlayer uri={uri} />
        ) : (
          <View style={styles.placeholder}>
            <LinearGradient colors={['#5C1013', '#120708']} style={StyleSheet.absoluteFill} />
            <Ionicons name="play-circle-outline" size={72} color="rgba(255,255,255,0.7)" />
            <AppText variant="h2">{t('discover.videoDemo')}</AppText>
            <AppText variant="dim" style={{ textAlign: 'center', paddingHorizontal: 28 }}>
              {t('discover.videoDemoBody')}
            </AppText>
          </View>
        )}
        <View style={{ padding: 20 }}>
          <Button label={t('common.close')} variant="ghost" onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000', paddingTop: 44 },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingBottom: 12 },
  close: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  video: { flex: 1, backgroundColor: '#000' },
  placeholder: { flex: 1, margin: 16, borderRadius: radius.xl, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', gap: 10 },
});
