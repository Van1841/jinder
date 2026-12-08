import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

export const MAX_RESUME_MB = 5;
const TYPES = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
];

export type ResumeResult =
  | { ok: true; uri: string; name: string }
  | { ok: false; error: 'cancelled' | 'tooBig' | 'badType' | 'failed' };

/** Copy the picked file out of the cache into the app's document folder so it survives a restart. */
function keep(uri: string, name: string): string {
  if (Platform.OS === 'web') return uri;
  try {
    const dest = new File(Paths.document, `cv-${Date.now()}-${name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-40)}`);
    new File(uri).copy(dest);
    return dest.uri;
  } catch {
    return uri;
  }
}

export async function pickResume(): Promise<ResumeResult> {
  try {
    const res = await DocumentPicker.getDocumentAsync({ type: TYPES, copyToCacheDirectory: true, multiple: false });
    if (res.canceled || !res.assets?.[0]) return { ok: false, error: 'cancelled' };
    const a = res.assets[0];
    if (a.mimeType && !TYPES.includes(a.mimeType)) return { ok: false, error: 'badType' };
    if (typeof a.size === 'number' && a.size > MAX_RESUME_MB * 1024 * 1024) return { ok: false, error: 'tooBig' };
    return { ok: true, uri: keep(a.uri, a.name), name: a.name };
  } catch {
    return { ok: false, error: 'failed' };
  }
}

/** Open a CV: share sheet / viewer on a phone, a new tab on the web. Returns false if nothing could open it. */
export async function openResume(uri: string, name: string): Promise<boolean> {
  try {
    if (Platform.OS === 'web') {
      window.open(uri, '_blank');
      return true;
    }
    if (!(await Sharing.isAvailableAsync())) return false;
    await Sharing.shareAsync(uri, { dialogTitle: name });
    return true;
  } catch {
    return false;
  }
}
