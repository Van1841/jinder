import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import { ADMIN_HTML, ADMIN_JS } from './admin.js';
import { companyKey, looksLikeEmail, type ApplicationStore } from './applications.js';
import { createAdminAuth, readCookie, type AdminAuth } from './adminAuth.js';
import { createAccount, deleteAccount, endSession, loginAccount, saveAccountProfile, userByToken, type AccountUser } from './accounts.js';
import { adminStats, decideVerification, listApplications, listNotifications, pushCounts, removePushTokens, savePushToken, listVerifications, saveApplication, submitVerification, verificationOf, verifiedAmong, type Db, type VerifyStatus } from './db.js';
import { normalizeLinkedIn } from './linkedin.js';
import { PUSH_TOKEN, sendBroadcast, type PushSender } from './push.js';
import { mountSite } from './site.js';
import type { Llm } from './gemini.js';
import { CATEGORY_IDS } from './jobs/model.js';
import type { JobSync } from './jobs/sync.js';
import { SOURCE } from './source-strings.js';
import { createTranslator, type Translator } from './translate.js';
import { analyzePrompt, chatSystem, SYSTEM } from './prompts.js';
import { analysisOutputSchema, analyzeSchema, applicationSchema, broadcastSchema, chatSchema, loginSchema, profileSaveSchema, pushRegisterSchema, signupSchema, verificationSchema } from './schema.js';

export interface AppOptions {
  /** null when no API key is configured: AI routes then answer 503 and the app falls back to built-in text. */
  llm: Llm | null;
  allowedOrigins?: string[];
  /** requests per minute per client. */
  limitPerMinute?: number;
  trustProxy?: boolean;
  /**
   * If set, /api/jobs needs the header x-jinder-key with this value. A key shipped inside an app can be pulled
   * out by a determined person, so this only stops casual scripts; the rate limits do the rest.
   */
  clientKey?: string;
  /** Folder with the public website (landing page, privacy policy, built web app). Omit for an API-only server. */
  siteDir?: string | null;
  /** Shown in the privacy policy as the address to write to. */
  contactEmail?: string;
  /** Sends push notifications (Expo). Omit and the admin's Send button answers 503. */
  pushSender?: PushSender | null;
  /** Wrong-password tries allowed per address per 15 minutes (default 8). */
  loginPer15Min?: number;
  /** Job requests allowed per client per hour (default 120). */
  jobsPerHour?: number;
  /** Where right-swipes on outside jobs are recorded. Omit and /api/applications answers 503. */
  applications?: ApplicationStore | null;
  /** Postgres. When set, every application is saved there in full (profile, job, note). */
  db?: Db | null;
  /**
   * Protects /api/admin/*. If set, a request must send it as `Authorization: Bearer <token>`. If not set, only
   * requests from this computer are answered (and none at all behind a proxy, where everything looks local).
   */
  adminToken?: string;
  /** The admin's secret email and password. When set, /admin shows a sign-in form and the API needs that session. */
  adminLogin?: { email: string; password: string } | null;
  /** Where translations are remembered between restarts. Omit or null to keep them in memory only. */
  translationCacheFile?: string | null;
  /** Override the translator (tests). */
  translator?: Translator;
  /** Real job postings from outside job sources. Omit and /api/jobs returns an empty list. */
  jobs?: JobSync | null;
}

export function createApp(opts: AppOptions) {
  const app = express();
  app.disable('x-powered-by');
  if (opts.trustProxy) app.set('trust proxy', 1);

  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  // Dev: no ALLOWED_ORIGINS set → allow all (React Native ignores CORS anyway; web dev needs it open).
  app.use(cors({ origin: opts.allowedOrigins?.length ? opts.allowedOrigins : true }));
  app.use(express.json({ limit: '20kb' }));

  // Log method, path and status only. Never log request bodies: they contain what users typed.
  app.use((req, res, next) => {
    const start = Date.now();
    res.on('finish', () => console.log(`${req.method} ${req.path} ${res.statusCode} ${Date.now() - start}ms`));
    next();
  });

  app.get('/health', (_req, res) => {
    res.json({ ok: true, ai: Boolean(opts.llm) });
  });

  const limiter = rateLimit({
    windowMs: 60_000,
    limit: opts.limitPerMinute ?? 20,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'rate_limited' },
  });

  const needLlm = (_req: Request, res: Response, next: NextFunction) => {
    if (!opts.llm) return void res.status(503).json({ error: 'ai_unavailable' });
    next();
  };

  // Translate the app into any language, one piece at a time. See translate.ts for why this is safe.
  const translator = opts.translator ?? (opts.llm ? createTranslator({ llm: opts.llm, source: SOURCE, cacheFile: opts.translationCacheFile ?? null }) : null);
  const translateLimiter = rateLimit({
    windowMs: 60_000,
    limit: (opts.limitPerMinute ?? 20) * 4,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'rate_limited' },
  });
  app.get('/api/translate/:lang', translateLimiter, async (req, res) => {
    if (!translator) return void res.status(503).json({ error: 'ai_unavailable' });
    const part = Number(req.query.part ?? 0);
    const name = typeof req.query.name === 'string' ? req.query.name : '';
    try {
      const r = await translator.part(String(req.params.lang), name, part);
      if (!r) return void res.status(400).json({ error: 'invalid_request' });
      res.json({ version: translator.version, parts: translator.parts, part, entries: r.entries, missing: r.missing });
    } catch {
      res.status(502).json({ error: 'ai_failed' });
    }
  });

  // Real job postings. Read from our own cache (see jobs/sync.ts): a phone never makes a job source get hit.
  // Hard to scrape in bulk: capped page size (500), a per-minute AND a per-hour limit, noindex, and an
  // optional shared key. It cannot be made impossible (anything the app can read, a script can read).
  const hourly = rateLimit({
    windowMs: 3_600_000,
    limit: opts.jobsPerHour ?? 120,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'rate_limited' },
  });
  const needKey = (req: Request, res: Response, next: NextFunction) => {
    if (opts.clientKey && req.get('x-jinder-key') !== opts.clientKey) return void res.status(401).json({ error: 'unauthorized' });
    next();
  };
  app.get('/api/jobs', needKey, limiter, hourly, (req, res) => {
    res.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
    const one = (v: unknown) => (typeof v === 'string' ? v : '');
    const country = one(req.query.country).toUpperCase();
    const limit = Number(req.query.limit);
    const offset = Number(req.query.offset);
    res.set('Cache-Control', 'public, max-age=300');
    res.json(
      opts.jobs
        ? opts.jobs.list({
            country: /^[A-Z]{2}$/.test(country) ? country : undefined,
            categories: one(req.query.category).split(',').filter(Boolean).slice(0, 13),
            q: one(req.query.q).slice(0, 60),
            limit: Number.isFinite(limit) && limit > 0 ? limit : undefined,
            offset: Number.isFinite(offset) && offset > 0 ? Math.floor(offset) : undefined,
          })
        : { updatedAt: null, sources: [], jobs: [], total: 0 },
    );
  });

  // A confirmed right-swipe on an outside job. We take the job's details from OUR copy, not from the phone, so a
  // forged request cannot invent a company. The company's email is never taken from a phone either.
  const applyLimiter = rateLimit({ windowMs: 60_000, limit: opts.limitPerMinute ?? 20, standardHeaders: 'draft-8', legacyHeaders: false, message: { error: 'rate_limited' } });
  app.post('/api/applications', needKey, applyLimiter, async (req, res) => {
    if (!opts.applications && !opts.db) return void res.status(503).json({ error: 'applications_unavailable' });
    const parsed = applicationSchema.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: 'invalid_request' });
    const d = parsed.data;
    const ours = opts.jobs?.find(d.jobId);
    // An outside job comes from OUR copy. Any other job (posted inside the app) must come with a snapshot.
    if (!ours && !(d.job && d.jobTitle && d.company)) return void res.status(404).json({ error: 'unknown_job' });
    // A job from inside the app lives only in the database: with no database there is nowhere to keep it.
    if (!ours && !opts.db) return void res.status(503).json({ error: 'applications_unavailable' });
    const jobTitle = ours?.title ?? (d.jobTitle as string);
    const company = ours?.company ?? (d.company as string);
    const note = d.kind === 'super' ? d.note : undefined;
    try {
      let duplicate = false;
      let id = '';
      // The outreach list (companies to email) only ever holds outside jobs.
      if (ours && opts.applications) {
        const r = opts.applications.add({ candidateId: d.candidateId, candidateName: d.candidateName, candidateEmail: d.candidateEmail, jobId: ours.id, jobTitle, company, source: ours.sourceName, sourceUrl: ours.url });
        duplicate = r.duplicate;
        id = r.record.id;
      }
      if (opts.db) {
        const r = await saveApplication(opts.db, {
          candidateId: d.candidateId,
          candidateName: d.candidateName,
          candidateEmail: d.candidateEmail,
          candidateProfile: d.profile ?? {},
          jobId: ours?.id ?? d.jobId,
          jobTitle,
          company,
          job: ours ? (ours as unknown as Record<string, unknown>) : (d.job as Record<string, unknown>),
          source: ours?.sourceName,
          sourceUrl: ours?.url,
          kind: d.kind,
          note,
          appliedAt: d.appliedAt,
        });
        duplicate = r.duplicate && !r.upgraded;
        id = r.id || id;
      }
      res.status(duplicate ? 200 : 201).json({ ok: true, id, duplicate });
    } catch (err) {
      // Never log the request (it holds personal details). The phone keeps the application and tries again later.
      console.error('[applications] could not save:', err instanceof Error ? err.message : 'unknown error');
      res.status(502).json({ error: 'save_failed' });
    }
  });

  /* ---------------------------------- Blue tick ---------------------------------- */

  // ---- Accounts: stored in Postgres. The phone keeps only a sign-in token. ----
  const authLimiter = rateLimit({ windowMs: 15 * 60_000, limit: 30, standardHeaders: 'draft-8', legacyHeaders: false, message: { error: 'rate_limited' } });
  const accountBearer = (req: Request) => {
    const h = req.get('authorization') ?? '';
    return h.startsWith('Bearer ') ? h.slice(7).trim() : '';
  };
  const withUser = async (req: Request, res: Response): Promise<{ user: AccountUser; token: string } | null> => {
    if (!opts.db) {
      res.status(503).json({ error: 'accounts_unavailable' });
      return null;
    }
    const token = accountBearer(req);
    const user = await userByToken(opts.db, token).catch(() => null);
    if (!user) {
      res.status(401).json({ error: 'unauthorized' });
      return null;
    }
    return { user, token };
  };
  app.post('/api/auth/signup', needKey, authLimiter, async (req, res) => {
    if (!opts.db) return void res.status(503).json({ error: 'accounts_unavailable' });
    const parsed = signupSchema.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: 'invalid_request' });
    try {
      const made = await createAccount(opts.db, parsed.data);
      if (made === 'exists') return void res.status(409).json({ error: 'exists' });
      res.status(201).json(made);
    } catch (err) {
      console.error('[auth] signup failed:', err instanceof Error ? err.message : 'unknown error');
      res.status(502).json({ error: 'save_failed' });
    }
  });
  app.post('/api/auth/login', needKey, authLimiter, async (req, res) => {
    if (!opts.db) return void res.status(503).json({ error: 'accounts_unavailable' });
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: 'invalid_request' });
    try {
      const r = await loginAccount(opts.db, parsed.data.email, parsed.data.password);
      if (!r) return void res.status(401).json({ error: 'wrong' });
      res.set('Cache-Control', 'no-store').json(r);
    } catch {
      res.status(502).json({ error: 'lookup_failed' });
    }
  });
  app.get('/api/auth/me', needKey, limiter, async (req, res) => {
    const a = await withUser(req, res);
    if (a) res.set('Cache-Control', 'no-store').json({ user: a.user });
  });
  app.put('/api/auth/profile', needKey, limiter, async (req, res) => {
    const a = await withUser(req, res);
    if (!a || !opts.db) return;
    const parsed = profileSaveSchema.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: 'invalid_request' });
    try {
      res.json({ user: await saveAccountProfile(opts.db, a.user.id, parsed.data) });
    } catch {
      res.status(502).json({ error: 'save_failed' });
    }
  });
  app.post('/api/auth/logout', needKey, limiter, async (req, res) => {
    if (opts.db) await endSession(opts.db, accountBearer(req)).catch(() => undefined);
    res.json({ ok: true });
  });
  app.delete('/api/auth/account', needKey, authLimiter, async (req, res) => {
    const a = await withUser(req, res);
    if (!a || !opts.db) return;
    try {
      await deleteAccount(opts.db, a.user.id);
      res.json({ ok: true });
    } catch {
      res.status(502).json({ error: 'delete_failed' });
    }
  });

  const verifyLimiter = rateLimit({ windowMs: 60_000, limit: 10, standardHeaders: 'draft-8', legacyHeaders: false, message: { error: 'rate_limited' } });
  // A person asks for a blue tick: they give a LinkedIn link/ID, and the admin checks it by hand.
  app.post('/api/verification', needKey, verifyLimiter, async (req, res) => {
    if (!opts.db) return void res.status(503).json({ error: 'verification_unavailable' });
    const parsed = verificationSchema.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: 'invalid_request' });
    const d = parsed.data;
    const linkedin = normalizeLinkedIn(d.linkedin, d.role);
    if (!linkedin) return void res.status(400).json({ error: 'invalid_linkedin' });
    try {
      const status = await submitVerification(opts.db, { userId: d.userId, role: d.role, name: d.name, email: d.email, linkedin, extra: d.extra, profile: d.profile });
      res.status(201).json({ ok: true, status, linkedin });
    } catch (err) {
      console.error('[verification] could not save:', err instanceof Error ? err.message : 'unknown error');
      res.status(502).json({ error: 'save_failed' });
    }
  });
  // Your own request: its status, and the reason if it was turned down.
  app.get('/api/verification/mine', needKey, limiter, async (req, res) => {
    if (!opts.db) return void res.status(503).json({ error: 'verification_unavailable' });
    const id = typeof req.query.userId === 'string' ? req.query.userId.slice(0, 80) : '';
    if (!id) return void res.status(400).json({ error: 'invalid_request' });
    try {
      const v = await verificationOf(opts.db, id);
      res.set('Cache-Control', 'no-store').json(v ? { status: v.status, reason: v.reason, linkedin: v.linkedin } : { status: 'none' });
    } catch {
      res.status(502).json({ error: 'lookup_failed' });
    }
  });
  // Which of these people have a blue tick? Answers only yes or no, nothing else about them.
  app.get('/api/verification/verified', needKey, limiter, async (req, res) => {
    if (!opts.db) return void res.json({ verified: [] });
    const ids = (typeof req.query.ids === 'string' ? req.query.ids : '').split(',').map((x) => x.trim().slice(0, 80)).filter(Boolean).slice(0, 60);
    try {
      res.set('Cache-Control', 'no-store').json({ verified: await verifiedAmong(opts.db, ids) });
    } catch {
      res.status(502).json({ error: 'lookup_failed' });
    }
  });

  /* ---------------------------------- Push notifications ---------------------------------- */

  const pushLimiter = rateLimit({ windowMs: 60_000, limit: 20, standardHeaders: 'draft-8', legacyHeaders: false, message: { error: 'rate_limited' } });
  // A phone says where to send its notifications.
  app.post('/api/push/register', needKey, pushLimiter, async (req, res) => {
    if (!opts.db) return void res.status(503).json({ error: 'notifications_unavailable' });
    const parsed = pushRegisterSchema.safeParse(req.body);
    if (!parsed.success || !PUSH_TOKEN.test(parsed.data.token)) return void res.status(400).json({ error: 'invalid_request' });
    try {
      await savePushToken(opts.db, parsed.data);
      res.json({ ok: true });
    } catch {
      res.status(502).json({ error: 'save_failed' });
    }
  });
  // Turned off in the app: stop sending to this phone.
  app.post('/api/push/unregister', needKey, pushLimiter, async (req, res) => {
    if (!opts.db) return void res.status(503).json({ error: 'notifications_unavailable' });
    const token = typeof req.body?.token === 'string' ? req.body.token.trim().slice(0, 100) : '';
    if (!PUSH_TOKEN.test(token)) return void res.status(400).json({ error: 'invalid_request' });
    try {
      await removePushTokens(opts.db, [token]);
      res.json({ ok: true });
    } catch {
      res.status(502).json({ error: 'save_failed' });
    }
  });

  /* ---------------------------------- Admin ---------------------------------- */

  // Names and email addresses live here, so never open to the network by accident.
  const LOCAL = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
  const adminAuth: AdminAuth | null = opts.adminLogin ? createAdminAuth(opts.adminLogin) : null;
  const COOKIE = 'admin_session';
  const bearer = (req: Request) => (req.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  const setSession = (req: Request, res: Response, id: string) => {
    res.append('Set-Cookie', `${COOKIE}=${id}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${adminAuth?.sessionSeconds ?? 28800}${req.secure ? '; Secure' : ''}`);
  };
  const adminMode = adminAuth ? 'credentials' : opts.adminToken ? 'token' : 'local';
  const adminOnly = (req: Request, res: Response, next: NextFunction) => {
    if (adminAuth) {
      if (adminAuth.isSession(readCookie(req, COOKIE))) return next();
      if (opts.adminToken && bearer(req) === opts.adminToken) return next();
      return void res.status(401).json({ error: 'unauthorized', mode: adminMode });
    }
    if (opts.adminToken) {
      const sent = bearer(req);
      return sent && sent === opts.adminToken ? next() : void res.status(401).json({ error: 'unauthorized', mode: adminMode });
    }
    if (!opts.trustProxy && LOCAL.has(req.socket.remoteAddress ?? '')) return next();
    res.status(403).json({ error: 'admin_is_local_only' });
  };
  // Guessing the password: a few tries per quarter hour per address.
  const loginLimiter = rateLimit({ windowMs: 15 * 60_000, limit: opts.loginPer15Min ?? 8, standardHeaders: 'draft-8', legacyHeaders: false, message: { error: 'rate_limited' } });
  const credentials = (req: Request) => {
    const b = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    return { email: typeof b.email === 'string' ? b.email.slice(0, 200) : '', password: typeof b.password === 'string' ? b.password.slice(0, 200) : '' };
  };
  // The admin page's own sign-in form.
  app.post('/api/admin/login', loginLimiter, (req, res) => {
    if (!adminAuth) return void res.status(404).json({ error: 'not_found' });
    const c = credentials(req);
    if (!adminAuth.check(c.email, c.password)) return void res.status(401).json({ error: 'wrong_credentials' });
    setSession(req, res, adminAuth.newSession());
    res.set('Cache-Control', 'no-store').json({ ok: true });
  });
  // The app's normal sign-in screen: same secret credentials, answered with a one-time ticket that opens the admin page.
  app.post('/api/admin/app-login', loginLimiter, (req, res) => {
    if (!adminAuth) return void res.status(404).json({ error: 'not_found' });
    const c = credentials(req);
    if (!adminAuth.check(c.email, c.password)) return void res.status(401).json({ error: 'wrong_credentials' });
    res.set('Cache-Control', 'no-store').json({ ok: true, ticket: adminAuth.newTicket() });
  });
  app.get('/admin/enter', (req, res) => {
    const id = adminAuth?.redeemTicket(typeof req.query.t === 'string' ? req.query.t : undefined);
    if (id) setSession(req, res, id);
    res.set({ 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' }).redirect(303, '/admin');
  });
  app.post('/api/admin/logout', (req, res) => {
    adminAuth?.endSession(readCookie(req, COOKIE));
    res.append('Set-Cookie', `${COOKIE}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0`);
    res.json({ ok: true });
  });
  app.get('/admin', (_req, res) => {
    res.set({ 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' }).type('html').send(ADMIN_HTML);
  });
  app.get('/admin.js', (_req, res) => {
    res.set('Cache-Control', 'no-store').type('js').send(ADMIN_JS);
  });

  const guard = (fn: (req: Request, res: Response) => Promise<unknown>) => (req: Request, res: Response) => {
    fn(req, res).catch((err) => {
      console.error('[admin] request failed:', err instanceof Error ? err.message : 'unknown error');
      if (!res.headersSent) res.status(502).json({ error: 'failed' });
    });
  };
  app.get('/api/admin/overview', adminOnly, guard(async (_req, res) => {
    const sources = opts.jobs?.list({ limit: 1 }).sources ?? [];
    // Count jobs per category across everything we hold (the list endpoint is capped, so ask once per category).
    const byCategory: Record<string, number> = {};
    for (const c of CATEGORY_IDS) {
      const n = opts.jobs?.list({ categories: [c], limit: 200 }).jobs.length ?? 0;
      if (n) byCategory[c] = n;
    }
    const stats = opts.db ? await adminStats(opts.db) : null;
    res.set('Cache-Control', 'no-store').json({
      db: Boolean(opts.db),
      applications: stats?.applications ?? { total: 0, super: 0, last7days: 0 },
      verifications: stats?.verifications ?? { pending: 0, verified: 0, rejected: 0 },
      jobs: { total: sources.reduce((n, s) => n + s.count, 0), sources, byCategory },
    });
  }));
  app.post('/api/admin/jobs/refresh', adminOnly, guard(async (_req, res) => {
    await opts.jobs?.refreshAll();
    res.json({ ok: true });
  }));
  app.get('/api/admin/verifications', adminOnly, guard(async (req, res) => {
    if (!opts.db) return void res.status(503).json({ error: 'verification_unavailable' });
    const st = typeof req.query.status === 'string' && ['pending', 'verified', 'rejected'].includes(req.query.status) ? (req.query.status as VerifyStatus) : undefined;
    res.set('Cache-Control', 'no-store').json({ verifications: await listVerifications(opts.db, st) });
  }));
  app.post('/api/admin/verifications/decision', adminOnly, guard(async (req, res) => {
    if (!opts.db) return void res.status(503).json({ error: 'verification_unavailable' });
    const b = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const status = b.status;
    if (typeof b.userId !== 'string' || (status !== 'verified' && status !== 'rejected' && status !== 'pending')) return void res.status(400).json({ error: 'invalid_request' });
    const ok = await decideVerification(opts.db, b.userId.slice(0, 80), status, typeof b.reason === 'string' ? b.reason : undefined);
    res.status(ok ? 200 : 404).json({ ok });
  }));
  app.get('/api/admin/db/applications', adminOnly, guard(async (_req, res) => {
    if (!opts.db) return void res.status(503).json({ error: 'applications_unavailable' });
    res.set('Cache-Control', 'no-store').json({ applications: await listApplications(opts.db, { limit: 500 }) });
  }));
  app.get('/api/admin/db/applications.csv', adminOnly, guard(async (_req, res) => {
    if (!opts.db) return void res.status(503).json({ error: 'applications_unavailable' });
    const rows = await listApplications(opts.db, { limit: 2000 });
    // A cell starting with = + - @ would run as a formula in Excel: put a quote in front.
    const cell = (v: unknown) => {
      let t = v == null ? '' : String(v);
      if (/^[=+\-@\t\r]/.test(t)) t = `'${t}`;
      return `"${t.replace(/"/g, '""')}"`;
    };
    const cols = ['applied_at', 'candidate_name', 'candidate_email', 'job_title', 'company', 'kind', 'note', 'source', 'source_url', 'job_id', 'candidate_id'];
    const body = [cols.join(','), ...rows.map((r) => cols.map((c) => cell(r[c] instanceof Date ? (r[c] as Date).toISOString() : r[c])).join(','))].join('\r\n');
    res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="applications.csv"', 'Cache-Control': 'no-store' }).send(body);
  }));
  app.get('/api/admin/notifications', adminOnly, guard(async (_req, res) => {
    if (!opts.db) return void res.status(503).json({ error: 'notifications_unavailable' });
    res.set('Cache-Control', 'no-store').json({ counts: await pushCounts(opts.db), history: await listNotifications(opts.db), canSend: Boolean(opts.pushSender) });
  }));
  app.post('/api/admin/notifications/send', adminOnly, guard(async (req, res) => {
    if (!opts.db || !opts.pushSender) return void res.status(503).json({ error: 'notifications_unavailable' });
    const parsed = broadcastSchema.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: 'invalid_request' });
    res.json({ ok: true, ...(await sendBroadcast(opts.db, opts.pushSender, parsed.data)) });
  }));
  app.get('/api/admin/session', adminOnly, (_req, res) => void res.json({ ok: true, mode: adminMode }));
  app.get('/api/admin/applications', adminOnly, (_req, res) => {
    if (!opts.applications) return void res.status(503).json({ error: 'applications_unavailable' });
    const applications = opts.applications.list();
    res.set('Cache-Control', 'no-store').json({ total: applications.length, applications, companies: opts.applications.companies() });
  });
  const companyAction = (handler: (store: ApplicationStore, key: string, body: Record<string, unknown>) => boolean) =>
    (req: Request, res: Response) => {
      if (!opts.applications) return void res.status(503).json({ error: 'applications_unavailable' });
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      const key = typeof body.key === 'string' ? companyKey(body.key) : '';
      res.status(key && handler(opts.applications, key, body) ? 200 : 400).json({ ok: Boolean(key) });
    };
  app.post('/api/admin/companies/email', adminOnly, companyAction((s, key, b) => (typeof b.email === 'string' && (b.email === '' || looksLikeEmail(b.email.trim())) ? s.setCompanyEmail(key, b.email.trim() || null) : false)));
  app.post('/api/admin/companies/mark-emailed', adminOnly, companyAction((s, key) => s.logEmail(key, { at: Date.now(), how: 'manual', jobTitles: [], count: 0 })));
  app.post('/api/admin/companies/opt-out', adminOnly, companyAction((s, key, b) => s.setOptedOut(key, b.optedOut === true)));

  app.post('/api/thirdwheel/analyze', limiter, needLlm, async (req, res) => {
    const parsed = analyzeSchema.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: 'invalid_request' });
    try {
      const raw = await opts.llm!.analysis({ system: SYSTEM, prompt: analyzePrompt(parsed.data) });
      const json = analysisOutputSchema.safeParse(JSON.parse(raw));
      if (!json.success) return void res.status(502).json({ error: 'bad_model_output' });
      res.json(json.data);
    } catch {
      res.status(502).json({ error: 'ai_failed' });
    }
  });

  app.post('/api/thirdwheel/chat', limiter, needLlm, async (req, res) => {
    const parsed = chatSchema.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: 'invalid_request' });
    try {
      const reply = (await opts.llm!.chat({ system: chatSystem(parsed.data), turns: parsed.data.messages })).trim();
      if (!reply) return void res.status(502).json({ error: 'empty_reply' });
      res.json({ reply: reply.slice(0, 1000) });
    } catch {
      res.status(502).json({ error: 'ai_failed' });
    }
  });

  if (opts.siteDir) mountSite(app, { dir: opts.siteDir, contactEmail: opts.contactEmail });

  app.use((_req, res) => void res.status(404).json({ error: 'not_found' }));

  // Malformed JSON and anything unexpected: generic message, no stack traces.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const status = typeof err === 'object' && err && 'status' in err && typeof (err as { status: unknown }).status === 'number' ? (err as { status: number }).status : 500;
    res.status(status >= 400 && status < 500 ? status : 500).json({ error: status === 413 ? 'too_large' : 'bad_request' });
  });

  return app;
}
