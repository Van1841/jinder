import { randomUUID } from 'node:crypto';
import { ACCOUNT_SCHEMA } from './accounts.js';

/**
 * Postgres storage for applications: one row each time a job seeker applies (right swipe) or super applies (up swipe),
 * with a full copy of who applied (profile at that moment), the job as it looked, and the "why I'm the best fit" note.
 * Names and emails live here, so never expose this table to the public; only the server touches it.
 *
 * `Db` is the small slice of node-postgres we use, so tests can run the same SQL on an in-memory Postgres (PGlite).
 */
export interface Db {
  query: (text: string, params?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }>;
}

export const SCHEMA_STATEMENTS: string[] = [
  `CREATE TABLE IF NOT EXISTS applications (
  id                uuid PRIMARY KEY,
  candidate_id      text NOT NULL,
  candidate_name    text NOT NULL,
  candidate_email   text NOT NULL,
  candidate_profile jsonb NOT NULL DEFAULT '{}'::jsonb,
  job_id            text NOT NULL,
  job_title         text NOT NULL,
  company           text NOT NULL,
  job               jsonb NOT NULL DEFAULT '{}'::jsonb,
  source            text,
  source_url        text,
  kind              text NOT NULL CHECK (kind IN ('apply', 'super')),
  note              text,
  applied_at        timestamptz NOT NULL DEFAULT now(),
  created_at        timestamptz NOT NULL DEFAULT now(),
  UNIQUE (candidate_id, job_id)
)`,
  `CREATE INDEX IF NOT EXISTS applications_job_idx ON applications (job_id)`,
  `CREATE INDEX IF NOT EXISTS applications_applied_idx ON applications (applied_at DESC)`,
  `CREATE TABLE IF NOT EXISTS verifications (
  user_id      text PRIMARY KEY,
  role         text NOT NULL,
  name         text NOT NULL,
  email        text NOT NULL,
  linkedin     text NOT NULL,
  extra        text,
  profile      jsonb NOT NULL DEFAULT '{}'::jsonb,
  status       text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'verified', 'rejected')),
  reason       text,
  submitted_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at  timestamptz
)`,
  `CREATE INDEX IF NOT EXISTS verifications_status_idx ON verifications (status, submitted_at)`,
  `CREATE TABLE IF NOT EXISTS push_tokens (
  token      text PRIMARY KEY,
  user_id    text NOT NULL,
  role       text NOT NULL,
  platform   text,
  updated_at timestamptz NOT NULL DEFAULT now()
)`,
  `CREATE INDEX IF NOT EXISTS push_tokens_user_idx ON push_tokens (user_id)`,
  `CREATE TABLE IF NOT EXISTS notifications (
  id         uuid PRIMARY KEY,
  title      text NOT NULL,
  body       text NOT NULL,
  audience   text NOT NULL,
  devices    int NOT NULL DEFAULT 0,
  delivered  int NOT NULL DEFAULT 0,
  failed     int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
)`,
];

export async function ensureSchema(db: Db): Promise<void> {
  // One statement per query: some Postgres drivers refuse several in one.
  for (const sql of [...SCHEMA_STATEMENTS, ...ACCOUNT_SCHEMA]) await db.query(sql);
}

export interface ApplyRecord {
  candidateId: string;
  candidateName: string;
  candidateEmail: string;
  /** The candidate's profile when they applied (no device file paths). */
  candidateProfile: Record<string, unknown>;
  jobId: string;
  jobTitle: string;
  company: string;
  /** The whole job as it was when they applied. */
  job: Record<string, unknown>;
  source?: string;
  sourceUrl?: string;
  kind: 'apply' | 'super';
  note?: string;
  appliedAt?: number;
}

/**
 * Save one application. A person applies to a job once: sending the same one again changes nothing, except that a
 * plain apply can be upgraded to a super apply (which adds the note). Safe to retry.
 */
export async function saveApplication(db: Db, a: ApplyRecord): Promise<{ id: string; duplicate: boolean; upgraded: boolean }> {
  const id = randomUUID();
  const at = new Date(a.appliedAt ?? Date.now());
  const res = await db.query(
    `INSERT INTO applications
       (id, candidate_id, candidate_name, candidate_email, candidate_profile, job_id, job_title, company, job, source, source_url, kind, note, applied_at)
     VALUES ($1,$2,$3,$4,$5::jsonb,$6,$7,$8,$9::jsonb,$10,$11,$12,$13,$14)
     ON CONFLICT (candidate_id, job_id) DO UPDATE
       SET kind = 'super', note = EXCLUDED.note, candidate_profile = EXCLUDED.candidate_profile, applied_at = EXCLUDED.applied_at
       WHERE applications.kind = 'apply' AND EXCLUDED.kind = 'super'
     RETURNING id, (xmax = 0) AS inserted`,
    [id, a.candidateId, a.candidateName, a.candidateEmail, JSON.stringify(a.candidateProfile), a.jobId, a.jobTitle, a.company, JSON.stringify(a.job), a.source ?? null, a.sourceUrl ?? null, a.kind, a.note ?? null, at.toISOString()],
  );
  const row = res.rows[0];
  if (!row) return { id: '', duplicate: true, upgraded: false };
  return { id: String(row.id), duplicate: false, upgraded: row.inserted === false };
}

/* ---------------------------------- Blue tick ---------------------------------- */

export type VerifyStatus = 'pending' | 'verified' | 'rejected';

export interface VerificationInput {
  userId: string;
  role: 'candidate' | 'company';
  name: string;
  email: string;
  /** Already cleaned by normalizeLinkedIn. */
  linkedin: string;
  extra?: string;
  profile?: Record<string, unknown>;
}

/**
 * A person asks to be verified. Sending the same LinkedIn again after being verified changes nothing (the tick stays).
 * Anything else (first request, a new LinkedIn, or trying again after a rejection) goes back to "pending" for review.
 */
export async function submitVerification(db: Db, v: VerificationInput): Promise<VerifyStatus> {
  const res = await db.query(
    `INSERT INTO verifications (user_id, role, name, email, linkedin, extra, profile, status)
     VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,'pending')
     ON CONFLICT (user_id) DO UPDATE SET
       role = EXCLUDED.role, name = EXCLUDED.name, email = EXCLUDED.email, extra = EXCLUDED.extra, profile = EXCLUDED.profile,
       linkedin = EXCLUDED.linkedin,
       status = CASE WHEN verifications.status = 'verified' AND verifications.linkedin = EXCLUDED.linkedin THEN 'verified' ELSE 'pending' END,
       reason = CASE WHEN verifications.status = 'verified' AND verifications.linkedin = EXCLUDED.linkedin THEN verifications.reason ELSE NULL END,
       submitted_at = CASE WHEN verifications.status = 'verified' AND verifications.linkedin = EXCLUDED.linkedin THEN verifications.submitted_at ELSE now() END,
       reviewed_at = CASE WHEN verifications.status = 'verified' AND verifications.linkedin = EXCLUDED.linkedin THEN verifications.reviewed_at ELSE NULL END
     RETURNING status`,
    [v.userId, v.role, v.name, v.email, v.linkedin, v.extra ?? null, JSON.stringify(v.profile ?? {})],
  );
  return res.rows[0].status as VerifyStatus;
}

/** One person's own status (and the reason if it was turned down). */
export async function verificationOf(db: Db, userId: string): Promise<{ status: VerifyStatus; reason: string | null; linkedin: string } | null> {
  const res = await db.query('SELECT status, reason, linkedin FROM verifications WHERE user_id = $1', [userId]);
  const r = res.rows[0];
  return r ? { status: r.status as VerifyStatus, reason: (r.reason as string | null) ?? null, linkedin: r.linkedin as string } : null;
}

/** Which of these people have a blue tick. */
export async function verifiedAmong(db: Db, ids: string[]): Promise<string[]> {
  if (!ids.length) return [];
  const res = await db.query(`SELECT user_id FROM verifications WHERE status = 'verified' AND user_id = ANY($1::text[])`, [ids]);
  return res.rows.map((r) => String(r.user_id));
}

export async function listVerifications(db: Db, status?: VerifyStatus): Promise<Record<string, unknown>[]> {
  const res = await db.query(
    `SELECT user_id, role, name, email, linkedin, extra, profile, status, reason, submitted_at, reviewed_at FROM verifications
     ${status ? 'WHERE status = $1' : ''} ORDER BY (status = 'pending') DESC, submitted_at DESC LIMIT 500`,
    status ? [status] : [],
  );
  return res.rows;
}

/** The admin's decision. Returns false if there is no such request. */
export async function decideVerification(db: Db, userId: string, status: VerifyStatus, reason?: string): Promise<boolean> {
  const res = await db.query(
    `UPDATE verifications SET status = $2, reason = $3, reviewed_at = CASE WHEN $2 = 'pending' THEN NULL ELSE now() END WHERE user_id = $1 RETURNING user_id`,
    [userId, status, status === 'rejected' ? (reason?.trim().slice(0, 300) || null) : null],
  );
  return res.rows.length > 0;
}

/* ---------------------------------- Admin reads ---------------------------------- */

export async function listApplications(db: Db, opts: { limit?: number; kind?: 'apply' | 'super' } = {}): Promise<Record<string, unknown>[]> {
  const limit = Math.min(2000, Math.max(1, opts.limit ?? 300));
  const res = await db.query(
    `SELECT id, candidate_id, candidate_name, candidate_email, candidate_profile, job_id, job_title, company, source, source_url, kind, note, applied_at
     FROM applications ${opts.kind ? 'WHERE kind = $2' : ''} ORDER BY applied_at DESC LIMIT $1`,
    opts.kind ? [limit, opts.kind] : [limit],
  );
  return res.rows;
}

export async function adminStats(db: Db): Promise<{ applications: { total: number; super: number; last7days: number }; verifications: Record<VerifyStatus, number> }> {
  const a = (await db.query(`SELECT count(*)::int AS total, count(*) FILTER (WHERE kind = 'super')::int AS sup, count(*) FILTER (WHERE applied_at > now() - interval '7 days')::int AS week FROM applications`)).rows[0];
  const v = await db.query('SELECT status, count(*)::int AS n FROM verifications GROUP BY status');
  const verifications: Record<VerifyStatus, number> = { pending: 0, verified: 0, rejected: 0 };
  for (const r of v.rows) verifications[r.status as VerifyStatus] = Number(r.n);
  return { applications: { total: Number(a.total), super: Number(a.sup), last7days: Number(a.week) }, verifications };
}

/* ---------------------------------- Notifications ---------------------------------- */

export type Audience = 'all' | 'candidates' | 'companies' | 'verified';
export const AUDIENCES: Audience[] = ['all', 'candidates', 'companies', 'verified'];

/** A phone says "send my notifications here". One row per phone; signing in as someone else moves it. */
export async function savePushToken(db: Db, t: { token: string; userId: string; role: 'candidate' | 'company'; platform?: string }): Promise<void> {
  await db.query(
    `INSERT INTO push_tokens (token, user_id, role, platform) VALUES ($1,$2,$3,$4)
     ON CONFLICT (token) DO UPDATE SET user_id = EXCLUDED.user_id, role = EXCLUDED.role, platform = EXCLUDED.platform, updated_at = now()`,
    [t.token, t.userId, t.role, t.platform ?? null],
  );
}

export async function removePushTokens(db: Db, tokens: string[]): Promise<void> {
  if (tokens.length) await db.query('DELETE FROM push_tokens WHERE token = ANY($1::text[])', [tokens]);
}

const AUDIENCE_SQL: Record<Audience, string> = {
  all: 'TRUE',
  candidates: `role = 'candidate'`,
  companies: `role = 'company'`,
  verified: `user_id IN (SELECT user_id FROM verifications WHERE status = 'verified')`,
};

export async function pushTokensFor(db: Db, audience: Audience): Promise<string[]> {
  const res = await db.query(`SELECT token FROM push_tokens WHERE ${AUDIENCE_SQL[audience]}`);
  return res.rows.map((r) => String(r.token));
}

export async function pushCounts(db: Db): Promise<Record<Audience, number>> {
  const out = {} as Record<Audience, number>;
  for (const a of AUDIENCES) out[a] = Number((await db.query(`SELECT count(*)::int AS n FROM push_tokens WHERE ${AUDIENCE_SQL[a]}`)).rows[0].n);
  return out;
}

export async function recordNotification(db: Db, n: { id: string; title: string; body: string; audience: Audience; devices: number; delivered: number; failed: number }): Promise<void> {
  await db.query('INSERT INTO notifications (id, title, body, audience, devices, delivered, failed) VALUES ($1,$2,$3,$4,$5,$6,$7)', [n.id, n.title, n.body, n.audience, n.devices, n.delivered, n.failed]);
}

export async function listNotifications(db: Db): Promise<Record<string, unknown>[]> {
  return (await db.query('SELECT id, title, body, audience, devices, delivered, failed, created_at FROM notifications ORDER BY created_at DESC LIMIT 100')).rows;
}

/**
 * Connect to Postgres with a connection string (DATABASE_URL). `pg` is loaded only when this is called, and nothing
 * connects until the first query. The table is created on first use and retried if the database was down.
 */
export async function createPgDb(url: string): Promise<Db & { ready: () => Promise<void>; close: () => Promise<void> }> {
  const { default: pg } = await import('pg');
  const pool = new pg.Pool({
    connectionString: url,
    max: 5,
    connectionTimeoutMillis: 5000,
    // Hosted Postgres usually needs TLS. Add ?sslmode=require to the URL; for local Postgres leave it off.
    ...(/sslmode=require/.test(url) ? { ssl: { rejectUnauthorized: false } } : {}),
  });
  let ensured = false;
  const ready = async () => {
    if (ensured) return;
    for (const sql of [...SCHEMA_STATEMENTS, ...ACCOUNT_SCHEMA]) await pool.query(sql);
    ensured = true;
  };
  return {
    ready,
    query: async (text, params) => {
      await ready();
      return pool.query(text, params as unknown[]) as Promise<{ rows: Record<string, unknown>[] }>;
    },
    close: () => pool.end(),
  };
}
