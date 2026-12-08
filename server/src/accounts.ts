import { createHash, randomBytes, randomUUID, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import type { Db } from './db.js';

const scrypt = promisify(scryptCb) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;

/** Accounts live in Postgres: the phone keeps only a sign-in token. Passwords are stored as scrypt hashes, never as text. */
export const ACCOUNT_SCHEMA: string[] = [
  `CREATE TABLE IF NOT EXISTS users (
  id         uuid PRIMARY KEY,
  email      text NOT NULL UNIQUE,
  pass_salt  text NOT NULL,
  pass_hash  text NOT NULL,
  role       text NOT NULL CHECK (role IN ('candidate', 'company')),
  onboarded  boolean NOT NULL DEFAULT false,
  candidate  jsonb,
  company    jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
)`,
  `CREATE TABLE IF NOT EXISTS sessions (
  token_hash text PRIMARY KEY,
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_used  timestamptz NOT NULL DEFAULT now()
)`,
  `CREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions (user_id)`,
];

export interface AccountUser {
  id: string;
  email: string;
  role: 'candidate' | 'company';
  onboarded: boolean;
  candidate?: Record<string, unknown>;
  company?: Record<string, unknown>;
}

const sha = (s: string) => createHash('sha256').update(s).digest('hex');

async function hash(password: string, salt: string): Promise<string> {
  return (await scrypt(password, Buffer.from(salt, 'hex'), 64)).toString('hex');
}

function toUser(r: Record<string, unknown>): AccountUser {
  const u: AccountUser = { id: String(r.id), email: String(r.email), role: r.role === 'company' ? 'company' : 'candidate', onboarded: r.onboarded === true };
  if (r.candidate && typeof r.candidate === 'object') u.candidate = r.candidate as Record<string, unknown>;
  if (r.company && typeof r.company === 'object') u.company = r.company as Record<string, unknown>;
  return u;
}

async function newSession(db: Db, userId: string): Promise<string> {
  const token = randomBytes(32).toString('base64url');
  await db.query(`INSERT INTO sessions (token_hash, user_id) VALUES ($1, $2)`, [sha(token), userId]);
  return token;
}

export async function createAccount(
  db: Db,
  a: { email: string; password: string; role: 'candidate' | 'company'; profile: Record<string, unknown> },
): Promise<{ user: AccountUser; token: string } | 'exists'> {
  const salt = randomBytes(16).toString('hex');
  const id = randomUUID();
  const res = await db.query(
    `INSERT INTO users (id, email, pass_salt, pass_hash, role, candidate, company)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb)
     ON CONFLICT (email) DO NOTHING RETURNING *`,
    [id, a.email, salt, await hash(a.password, salt), a.role, a.role === 'candidate' ? JSON.stringify(a.profile) : null, a.role === 'company' ? JSON.stringify(a.profile) : null],
  );
  if (!res.rows[0]) return 'exists';
  return { user: toUser(res.rows[0]), token: await newSession(db, id) };
}

// A made-up salt/hash so an unknown email takes as long to reject as a wrong password.
const DUMMY_SALT = randomBytes(16).toString('hex');

export async function loginAccount(db: Db, email: string, password: string): Promise<{ user: AccountUser; token: string } | null> {
  const res = await db.query(`SELECT * FROM users WHERE email = $1`, [email]);
  const row = res.rows[0];
  const got = Buffer.from(await hash(password, row ? String(row.pass_salt) : DUMMY_SALT), 'hex');
  if (!row) return null;
  const want = Buffer.from(String(row.pass_hash), 'hex');
  if (got.length !== want.length || !timingSafeEqual(got, want)) return null;
  return { user: toUser(row), token: await newSession(db, String(row.id)) };
}

export async function userByToken(db: Db, token: string): Promise<AccountUser | null> {
  if (!token || token.length > 100) return null;
  const res = await db.query(
    `UPDATE sessions SET last_used = now() WHERE token_hash = $1
     RETURNING (SELECT row_to_json(u) FROM users u WHERE u.id = sessions.user_id) AS u`,
    [sha(token)],
  );
  const u = res.rows[0]?.u;
  return u && typeof u === 'object' ? toUser(u as Record<string, unknown>) : null;
}

export async function saveAccountProfile(db: Db, userId: string, p: { candidate?: Record<string, unknown>; company?: Record<string, unknown>; onboarded?: boolean }): Promise<AccountUser | null> {
  const res = await db.query(
    `UPDATE users SET
       candidate = CASE WHEN role = 'candidate' AND $2::jsonb IS NOT NULL THEN $2::jsonb ELSE candidate END,
       company   = CASE WHEN role = 'company'   AND $3::jsonb IS NOT NULL THEN $3::jsonb ELSE company END,
       onboarded = COALESCE($4::boolean, onboarded),
       updated_at = now()
     WHERE id = $1 RETURNING *`,
    [userId, p.candidate ? JSON.stringify(p.candidate) : null, p.company ? JSON.stringify(p.company) : null, p.onboarded ?? null],
  );
  return res.rows[0] ? toUser(res.rows[0]) : null;
}

export async function endSession(db: Db, token: string): Promise<void> {
  await db.query(`DELETE FROM sessions WHERE token_hash = $1`, [sha(token)]);
}

/** Deleting the account removes its sessions (cascade), its applications and its blue-tick request. */
export async function deleteAccount(db: Db, userId: string): Promise<void> {
  await db.query(`DELETE FROM applications WHERE candidate_id = $1`, [userId]);
  await db.query(`DELETE FROM verifications WHERE user_id = $1`, [userId]);
  await db.query(`DELETE FROM push_tokens WHERE user_id = $1`, [userId]);
  await db.query(`DELETE FROM users WHERE id = $1`, [userId]);
}

export async function accountCount(db: Db): Promise<number> {
  const r = await db.query(`SELECT count(*)::int AS n FROM users`);
  return Number(r.rows[0]?.n ?? 0);
}
