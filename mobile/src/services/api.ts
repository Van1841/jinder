import Constants from 'expo-constants';
import { MAX_EXTERNAL, toJobs, type ExternalFeed, type ExternalSource } from '@/core/external';
import type { Finding, Job, Lang, Mood } from '@/core/types';

/**
 * Talks to OUR server (never to Gemini directly), so the Gemini API key never ships inside the app.
 * Every call fails soft: if the server is down or has no key, we return null and the UI falls back
 * to built-in text.
 */

export const API_URL: string =
  (process.env.EXPO_PUBLIC_API_URL as string | undefined) ??
  ((Constants.expoConfig?.extra as { apiUrl?: string } | undefined)?.apiUrl as string) ??
  'http://localhost:8787';

/** Optional shared key for /api/jobs (server: APP_CLIENT_KEY). Anything inside an app can be extracted, so it is a speed bump, not a lock. */
const APP_KEY = (process.env.EXPO_PUBLIC_APP_KEY as string | undefined)?.trim() || '';

async function post<T>(path: string, body: unknown, timeoutMs: number): Promise<T | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${API_URL}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export interface AnalyzeRequest {
  lang: Lang;
  mood: Mood;
  profile: Record<string, unknown>;
  findings: Pick<Finding, 'id' | 'severity' | 'params'>[];
  willFix: boolean;
}

export const fetchAnalysis = (req: AnalyzeRequest) => post<{ opening: string; explanation: string }>('/api/thirdwheel/analyze', req, 6000);

export interface ChatRequest {
  lang: Lang;
  profile: Record<string, unknown>;
  messages: { role: 'user' | 'assistant'; text: string }[];
}

export const fetchChat = (req: ChatRequest) => post<{ reply: string }>('/api/thirdwheel/chat', req, 12000);

/** Everything we keep when a job seeker applies (right swipe) or super applies (up swipe). */
export interface ApplyPayload {
  candidateId: string;
  candidateName: string;
  candidateEmail: string;
  /** The candidate's profile at that moment (no file paths from this phone). */
  profile: Record<string, unknown>;
  jobId: string;
  jobTitle: string;
  company: string;
  /** The whole job as it looked when they applied. */
  job: Record<string, unknown>;
  kind: 'apply' | 'super';
  /** Why they are the best fit. Super applies only. */
  note?: string;
  appliedAt: number;
}

/**
 * Send one application to our server, which saves it in Postgres.
 * 'ok' = saved. 'retry' = could not reach it or it had a problem: keep it and try again later.
 * 'drop' = the server will never accept this one (bad data): throw it away rather than retry forever.
 */
export async function sendApplication(a: ApplyPayload): Promise<'ok' | 'retry' | 'drop'> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await fetch(`${API_URL}/api/applications`, {
      method: 'POST',
      signal: ctrl.signal,
      headers: { 'Content-Type': 'application/json', ...(APP_KEY ? { 'x-jinder-key': APP_KEY } : {}) },
      body: JSON.stringify(a),
    });
    if (res.ok) return 'ok';
    // 4xx means the request itself is wrong (except "slow down" and "storage not on yet", which can pass later).
    return res.status >= 400 && res.status < 500 && res.status !== 429 ? 'drop' : 'retry';
  } catch {
    return 'retry';
  } finally {
    clearTimeout(timer);
  }
}

/* ---- Blue tick ---- */

export type VerifyStatus = 'none' | 'pending' | 'verified' | 'rejected';
export interface VerifyState {
  status: VerifyStatus;
  reason?: string | null;
  linkedin?: string;
}

async function getJson<T>(path: string, timeoutMs = 8000): Promise<T | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${API_URL}${path}`, { signal: ctrl.signal, headers: APP_KEY ? { 'x-jinder-key': APP_KEY } : undefined });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Ask for a blue tick. The admin checks the LinkedIn by hand. */
export async function requestVerification(v: {
  userId: string;
  role: 'candidate' | 'company';
  name: string;
  email: string;
  linkedin: string;
  extra?: string;
  profile?: Record<string, unknown>;
}): Promise<{ ok: true; status: VerifyStatus; linkedin: string } | { ok: false; error: 'invalid_linkedin' | 'offline' }> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 10000);
  try {
    const res = await fetch(`${API_URL}/api/verification`, {
      method: 'POST',
      signal: ctrl.signal,
      headers: { 'Content-Type': 'application/json', ...(APP_KEY ? { 'x-jinder-key': APP_KEY } : {}) },
      body: JSON.stringify(v),
    });
    if (res.ok) {
      const b = (await res.json()) as { status?: VerifyStatus; linkedin?: string };
      return { ok: true, status: b.status ?? 'pending', linkedin: b.linkedin ?? v.linkedin };
    }
    const b = (await res.json().catch(() => ({}))) as { error?: string };
    return { ok: false, error: b.error === 'invalid_linkedin' || res.status === 400 ? 'invalid_linkedin' : 'offline' };
  } catch {
    return { ok: false, error: 'offline' };
  } finally {
    clearTimeout(timer);
  }
}

/** Where my own request stands (and why it was turned down). Null when the server cannot be reached. */
export const fetchMyVerification = (userId: string) => getJson<VerifyState>(`/api/verification/mine?userId=${encodeURIComponent(userId)}`);

/** Which of these people have a blue tick. Null when the server cannot be reached. */
export async function fetchVerified(ids: string[]): Promise<string[] | null> {
  if (!ids.length) return [];
  const r = await getJson<{ verified?: string[] }>(`/api/verification/verified?ids=${ids.map(encodeURIComponent).join(',')}`);
  return r && Array.isArray(r.verified) ? r.verified : null;
}

/**
 * The admin signs in on the normal sign-in screen. Only used when the email is not an account on this phone.
 * Returns a one-time ticket that opens the admin page in the browser, or null if the credentials are not the admin's.
 */
export async function adminAppLogin(email: string, password: string): Promise<string | null> {
  const r = await post<{ ticket?: string }>('/api/admin/app-login', { email, password }, 8000);
  return r?.ticket ?? null;
}

/**
 * Real job postings from outside job sources. We ask OUR server, which keeps a cache refreshed on a timer,
 * so this never makes a job site get hit by every phone. Returns null when offline or the server is down.
 */
export async function fetchExternalJobs(q: { country?: string; categories: string[]; limit?: number }): Promise<{ updatedAt: number | null; sources: ExternalSource[]; jobs: Job[] } | null> {
  const want = q.limit ?? MAX_EXTERNAL;
  const PAGE = 500;
  const jobs: Job[] = [];
  let updatedAt: number | null = null;
  let sources: ExternalSource[] = [];
  // The server hands out at most 500 per request, so read the list in pages until we have it all (or enough).
  for (let offset = 0; offset < want; offset += PAGE) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 15000);
    try {
      const params = new URLSearchParams();
      if (q.country) params.set('country', q.country);
      if (q.categories.length) params.set('category', q.categories.join(','));
      params.set('limit', String(Math.min(PAGE, want - offset)));
      if (offset) params.set('offset', String(offset));
      const res = await fetch(`${API_URL}/api/jobs?${params}`, { signal: ctrl.signal, headers: APP_KEY ? { 'x-jinder-key': APP_KEY } : undefined });
      if (!res.ok) return offset === 0 ? null : { updatedAt, sources, jobs };
      const body = (await res.json()) as Partial<ExternalFeed>;
      const page = toJobs(body.jobs);
      if (offset === 0) {
        updatedAt = typeof body.updatedAt === 'number' ? body.updatedAt : null;
        sources = Array.isArray(body.sources) ? body.sources.filter((s) => s && typeof s.name === 'string' && typeof s.homepage === 'string') : [];
      }
      jobs.push(...page);
      const total = typeof body.total === 'number' ? body.total : 0;
      if (!page.length || (total && offset + PAGE >= total)) break;
    } catch {
      return offset === 0 ? null : { updatedAt, sources, jobs };
    } finally {
      clearTimeout(timer);
    }
  }
  return { updatedAt, sources, jobs };
}

/* ---------------- Accounts (stored in the server's Postgres; the phone keeps only a sign-in token) ---------------- */

export interface ServerUser {
  id: string;
  email: string;
  role: 'candidate' | 'company';
  onboarded: boolean;
  candidate?: Record<string, unknown>;
  company?: Record<string, unknown>;
}

export type AuthReply<T> = { ok: true; data: T } | { ok: false; status: number };

async function authCall<T>(method: string, path: string, body?: unknown, token?: string | null): Promise<AuthReply<T>> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  try {
    const res = await fetch(`${API_URL}${path}`, {
      method,
      headers: {
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(APP_KEY ? { 'x-jinder-key': APP_KEY } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: ctrl.signal,
    });
    if (!res.ok) return { ok: false, status: res.status };
    return { ok: true, data: (await res.json()) as T };
  } catch {
    return { ok: false, status: 0 }; // offline or the server is down
  } finally {
    clearTimeout(timer);
  }
}

export const authSignup = (b: { email: string; password: string; role: 'candidate' | 'company'; profile: Record<string, unknown> }) =>
  authCall<{ user: ServerUser; token: string }>('POST', '/api/auth/signup', b);
export const authLogin = (email: string, password: string) => authCall<{ user: ServerUser; token: string }>('POST', '/api/auth/login', { email, password });
export const authMe = (token: string) => authCall<{ user: ServerUser }>('GET', '/api/auth/me', undefined, token);
export const authSaveProfile = (token: string, b: { candidate?: Record<string, unknown>; company?: Record<string, unknown>; onboarded?: boolean }) =>
  authCall<{ user: ServerUser }>('PUT', '/api/auth/profile', b, token);
export const authLogout = (token: string) => authCall<{ ok: boolean }>('POST', '/api/auth/logout', {}, token);
export const authDeleteAccount = (token: string) => authCall<{ ok: boolean }>('DELETE', '/api/auth/account', undefined, token);
