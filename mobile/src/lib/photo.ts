import { File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

/** Profile photos stay small: it keeps storage cheap and makes moderation easier. */
export const MAX_PHOTO_MB = 5;

export type PhotoResult = { ok: true; uri: string } | { ok: false; error: 'cancelled' | 'denied' | 'tooBig' | 'failed' };

/** Move the picked file out of the cache (which the OS may clear) into the app's document folder. */
function keep(uri: string): string {
  if (Platform.OS === 'web') return uri;
  try {
    const dest = new File(Paths.document, `photo-${Date.now()}.jpg`);
    new File(uri).copy(dest);
    return dest.uri;
  } catch {
    return uri;
  }
}

export async function pickPhoto(source: 'camera' | 'library'): Promise<PhotoResult> {
  try {
    if (source === 'camera') {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) return { ok: false, error: 'denied' };
    }
    const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], allowsEditing: false, quality: 0.6 };
    // No crop screen: picking a photo saves it straight away. Photos are shown cropped to fit by the screens.
    const res = source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
    if (res.canceled || !res.assets?.[0]) return { ok: false, error: 'cancelled' };
    const a = res.assets[0];
    if (typeof a.fileSize === 'number' && a.fileSize > MAX_PHOTO_MB * 1024 * 1024) return { ok: false, error: 'tooBig' };
    return { ok: true, uri: keep(a.uri) };
  } catch {
    return { ok: false, error: 'failed' };
  }
}
