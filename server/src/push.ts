import { randomUUID } from 'node:crypto';
import { pushTokensFor, recordNotification, removePushTokens, type Audience, type Db } from './db.js';

/**
 * Push notifications through Expo's push service. The admin writes a message and picks who gets it; this sends it
 * to every phone that has registered for that audience, 100 at a time, and forgets phones that have uninstalled.
 */

export const PUSH_TOKEN = /^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,60}\]$/;

export interface PushMessage {
  to: string;
  title: string;
  body: string;
  sound: 'default';
  channelId: 'default';
  data?: Record<string, unknown>;
}
export interface PushTicket {
  status: 'ok' | 'error';
  details?: { error?: string };
}
export type PushSender = (messages: PushMessage[]) => Promise<PushTicket[]>;

/** Talks to https://exp.host. EXPO_ACCESS_TOKEN is only needed if "enhanced push security" is switched on for the project. */
export function expoSender(accessToken?: string, fetchFn: typeof fetch = fetch): PushSender {
  return async (messages) => {
    const res = await fetchFn('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}) },
      body: JSON.stringify(messages),
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) throw new Error(`Expo push HTTP ${res.status}`);
    const body = (await res.json()) as { data?: PushTicket[] };
    return Array.isArray(body.data) ? body.data : [];
  };
}

export interface BroadcastResult {
  id: string;
  devices: number;
  delivered: number;
  failed: number;
  removed: number;
}

export async function sendBroadcast(db: Db, send: PushSender, input: { title: string; body: string; audience: Audience; url?: string }): Promise<BroadcastResult> {
  const tokens = await pushTokensFor(db, input.audience);
  const id = randomUUID();
  let delivered = 0;
  let failed = 0;
  const dead: string[] = [];
  for (let i = 0; i < tokens.length; i += 100) {
    const chunk = tokens.slice(i, i + 100);
    try {
      const tickets = await send(chunk.map((to) => ({ to, title: input.title, body: input.body, sound: 'default' as const, channelId: 'default' as const, data: { id, ...(input.url ? { url: input.url } : {}) } })));
      chunk.forEach((token, k) => {
        const t = tickets[k];
        if (t?.status === 'ok') delivered++;
        else {
          failed++;
          if (t?.details?.error === 'DeviceNotRegistered') dead.push(token);
        }
      });
    } catch {
      failed += chunk.length;
    }
  }
  await removePushTokens(db, dead);
  await recordNotification(db, { id, title: input.title, body: input.body, audience: input.audience, devices: tokens.length, delivered, failed });
  return { id, devices: tokens.length, delivered, failed, removed: dead.length };
}
