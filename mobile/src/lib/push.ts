import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { API_URL } from '@/services/api';
import { useStore } from '@/store';

/**
 * Push notifications. The admin sends them from the admin page; this only gets the phone's address (an Expo push
 * token) to our server, and shows notifications that arrive while the app is open. Everything here fails soft:
 * no permission, no project id, a simulator, the web, or Expo Go on Android simply means "no notifications".
 */

const APP_KEY = (process.env.EXPO_PUBLIC_APP_KEY as string | undefined)?.trim() || '';
const post = (path: string, body: unknown) =>
  fetch(`${API_URL}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(APP_KEY ? { 'x-jinder-key': APP_KEY } : {}) }, body: JSON.stringify(body) });

let handlerSet = false;
/** Show a notification as a banner even when the app is open. */
export function setupNotificationHandler() {
  if (handlerSet || Platform.OS === 'web') return;
  handlerSet = true;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldPlaySound: true, shouldSetBadge: false, shouldShowBanner: true, shouldShowList: true }),
  });
}

async function currentToken(askPermission: boolean): Promise<string | null> {
  if (Platform.OS === 'web' || !Device.isDevice) return null;
  const projectId = (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (!projectId) return null;
  // Android needs a channel before it will ask for permission.
  if (Platform.OS === 'android') {
    // 5 = AndroidImportance.DEFAULT (enum is not re-exported on the package namespace for lint).
    await Notifications.setNotificationChannelAsync('default', { name: 'Jinder Jobs', importance: 5, lightColor: '#E5383B' });
  }
  let { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted' && askPermission) status = (await Notifications.requestPermissionsAsync()).status;
  if (status !== 'granted') return null;
  return (await Notifications.getExpoPushTokenAsync({ projectId })).data;
}

/** Tell our server where to send this person's notifications. Safe to call every time the app opens. */
export async function registerForPush(userId: string, role: 'candidate' | 'company', askPermission = true): Promise<void> {
  try {
    const token = await currentToken(askPermission);
    if (!token) return;
    const res = await post('/api/push/register', { token, userId, role, platform: Platform.OS === 'ios' ? 'ios' : 'android' });
    if (res.ok) useStore.getState().setPushToken(token);
  } catch {
    /* no server, no network: try again next time */
  }
}

/** Switched off in the app: stop the server sending to this phone. */
export async function unregisterFromPush(): Promise<void> {
  const token = useStore.getState().pushToken;
  if (!token) return;
  try {
    const res = await post('/api/push/unregister', { token });
    if (res.ok) useStore.getState().setPushToken(null);
  } catch {
    /* try again next time */
  }
}
