import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import type { Request } from 'express';

/**
 * Admin sign-in with a secret email and password that only the server knows (ADMIN_EMAIL, ADMIN_PASSWORD).
 * A successful login makes a random session id, kept in memory and sent as an HttpOnly cookie that the page cannot
 * read. The app signs in through the normal sign-in screen and gets a one-time ticket instead, which opens the admin
 * page in the browser once (so the password is never put in a link).
 */
export interface AdminAuth {
  check: (email: string, password: string) => boolean;
  newSession: () => string;
  isSession: (token: string | undefined) => boolean;
  endSession: (token: string | undefined) => void;
  newTicket: () => string;
  /** One use, 60 seconds. Returns a session id or null. */
  redeemTicket: (ticket: string | undefined) => string | null;
  sessionSeconds: number;
}

const digest = (s: string) => createHash('sha256').update(s).digest();
const same = (a: string, b: string) => timingSafeEqual(digest(a), digest(b));

export function createAdminAuth(cfg: { email: string; password: string; now?: () => number; sessionMs?: number }): AdminAuth {
  const now = cfg.now ?? Date.now;
  const sessionMs = cfg.sessionMs ?? 8 * 3_600_000;
  const sessions = new Map<string, number>();
  const tickets = new Map<string, number>();
  const prune = (m: Map<string, number>) => {
    const t = now();
    for (const [k, exp] of m) if (exp <= t) m.delete(k);
  };
  const newSession = () => {
    prune(sessions);
    const id = randomBytes(32).toString('base64url');
    sessions.set(id, now() + sessionMs);
    return id;
  };
  return {
    // Both comparisons always run, so the time taken does not reveal which one was wrong.
    check: (email, password) => {
      const a = same(email.trim().toLowerCase(), cfg.email.trim().toLowerCase());
      const b = same(password, cfg.password);
      return a && b;
    },
    newSession,
    isSession: (token) => {
      if (!token) return false;
      const exp = sessions.get(token);
      if (!exp) return false;
      if (exp <= now()) {
        sessions.delete(token);
        return false;
      }
      return true;
    },
    endSession: (token) => {
      if (token) sessions.delete(token);
    },
    newTicket: () => {
      prune(tickets);
      const id = randomBytes(24).toString('base64url');
      tickets.set(id, now() + 60_000);
      return id;
    },
    redeemTicket: (ticket) => {
      if (!ticket) return null;
      const exp = tickets.get(ticket);
      tickets.delete(ticket);
      return exp && exp > now() ? newSession() : null;
    },
    sessionSeconds: Math.floor(sessionMs / 1000),
  };
}

export function readCookie(req: Request, name: string): string | undefined {
  const raw = req.get('cookie');
  if (!raw) return undefined;
  for (const part of raw.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return undefined;
}
