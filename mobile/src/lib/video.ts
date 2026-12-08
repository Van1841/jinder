import { File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

/** Rules for the intro video. Short and small keeps storage cost and moderation effort down. */
export const MAX_VIDEO_SECONDS = 30;
export const MAX_VIDEO_MB = 30;
/** Some gallery pickers cannot trim, so allow a little slack before rejecting. */
const DURATION_SLACK_SECONDS = 5;

export type VideoResult =
  | { ok: true; uri: string }
  | { ok: false; error: 'cancelled' | 'denied' | 'tooBig' | 'tooLong' | 'failed' };

/** Move the picked file out of the cache (which the OS may clear) into the app's document folder. */
function keep(uri: string): string {
  if (Platform.OS === 'web') return uri;
  try {
    const dest = new File(Paths.document, `intro-${Date.now()}.mp4`);
    new File(uri).copy(dest);
    return dest.uri;
  } catch {
    return uri;
  }
}

export async function pickVideo(source: 'camera' | 'library'): Promise<VideoResult> {
  try {
    if (source === 'camera') {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) return { ok: false, error: 'denied' };
    }
    const options: ImagePicker.ImagePickerOptions = {
      mediaTypes: ['videos'],
      videoMaxDuration: MAX_VIDEO_SECONDS,
      allowsEditing: false,
      quality: 0.5,
    };
    const res = source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
    if (res.canceled || !res.assets?.[0]) return { ok: false, error: 'cancelled' };
    const a = res.assets[0];
    if (typeof a.fileSize === 'number' && a.fileSize > MAX_VIDEO_MB * 1024 * 1024) return { ok: false, error: 'tooBig' };
    if (typeof a.duration === 'number' && a.duration / 1000 > MAX_VIDEO_SECONDS + DURATION_SLACK_SECONDS) return { ok: false, error: 'tooLong' };
    return { ok: true, uri: keep(a.uri) };
  } catch {
    return { ok: false, error: 'failed' };
  }
}
