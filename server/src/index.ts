import { Resend } from 'resend';
import { createApp } from './app.js';
import { createApplicationStore } from './applications.js';
import { createPgDb, type Db } from './db.js';
import { expoSender } from './push.js';
import { createGemini } from './gemini.js';
import { providersFromEnv } from './jobs/providers.js';
import { createJobSync } from './jobs/sync.js';
import { runOutreach, scheduleDaily, type SendEmail } from './outreach.js';

const key = process.env.GEMINI_API_KEY?.trim();
const model = process.env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash';
const port = Number(process.env.PORT || 8787);
const host = process.env.HOST || '0.0.0.0';
const allowedOrigins = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

const providers = process.env.JOBS_SYNC === '0' ? [] : providersFromEnv(process.env);
const jobs = providers.length ? createJobSync({ providers, cacheFile: process.env.JOBS_CACHE?.trim() || '.cache/jobs.json' }) : null;
const applications = createApplicationStore({ file: process.env.APPLICATIONS_FILE?.trim() || 'data/applications.json' });
// Postgres: set DATABASE_URL to save every application in full. Without it applications are not kept in a database.
let db: Db | null = null;
const dbUrl = process.env.DATABASE_URL?.trim();
if (dbUrl) {
  const pg = await createPgDb(dbUrl);
  db = pg;
  try {
    await pg.ready();
    console.log('Postgres connected: applications are saved to the database.');
  } catch (err) {
    console.error('Postgres is configured but could not be reached:', err instanceof Error ? err.message : 'unknown error');
    console.error('Applications answer 502 until it is back (phones keep them and retry).');
  }
}
// Admin sign-in: a secret email and password that only this server knows. Without both, the admin page falls back to
// ADMIN_TOKEN, or to this computer only.
const adminEmail = process.env.ADMIN_EMAIL?.trim();
const adminPassword = process.env.ADMIN_PASSWORD ?? '';
if ((adminEmail && !adminPassword) || (!adminEmail && adminPassword)) console.warn('Set BOTH ADMIN_EMAIL and ADMIN_PASSWORD to turn on the admin sign-in.');
if (adminPassword && adminPassword.length < 12) console.warn('ADMIN_PASSWORD is short. Use at least 12 characters.');
const adminLogin = adminEmail && adminPassword ? { email: adminEmail, password: adminPassword } : null;
const adminToken = process.env.ADMIN_TOKEN?.trim() || undefined;
const trustProxy = process.env.TRUST_PROXY === '1';

const app = createApp({
  jobs,
  applications,
  db,
  siteDir: process.env.SITE_DIR?.trim() || 'public',
  contactEmail: process.env.CONTACT_EMAIL?.trim() || undefined,
  pushSender: expoSender(process.env.EXPO_ACCESS_TOKEN?.trim() || undefined),
  adminLogin,
  adminToken,
  llm: key ? createGemini(key, model, process.env.GEMINI_TRANSLATE_MODEL?.trim() || model) : null,
  translationCacheFile: process.env.TRANSLATION_CACHE?.trim() || '.cache/translations.json',
  allowedOrigins,
  trustProxy,
  clientKey: process.env.APP_CLIENT_KEY?.trim() || undefined,
});

// Email outreach: needs a Resend key. Without one the server runs normally and simply does not write to anyone.
const resendKey = process.env.RESEND_API_KEY?.trim();
const outreachHour = Math.min(23, Math.max(0, Number(process.env.OUTREACH_HOUR ?? 9) || 9));
let nextOutreach: number | null = null;
if (resendKey) {
  const resend = new Resend(resendKey);
  const send: SendEmail = async (m) => {
    const { error } = await resend.emails.send({ from: m.from, to: m.to, subject: m.subject, text: m.text, ...(m.replyTo ? { replyTo: m.replyTo } : {}) });
    if (error) throw new Error(error.message || 'Resend refused the email');
  };
  const run = () =>
    runOutreach({
      store: applications,
      send,
      from: process.env.RESEND_FROM?.trim() || 'Jinder Jobs <noreply@jinder.jobs>',
      replyTo: process.env.RESEND_REPLY_TO?.trim() || undefined,
      claimUrl: process.env.COMPANY_CLAIM_URL?.trim() || 'https://jinder.jobs/companies/claim',
      address: process.env.OUTREACH_ADDRESS?.trim() || undefined,
    });
  nextOutreach = scheduleDaily(run, outreachHour).nextAt;
}

app.listen(port, host, () => {
  jobs?.start();
  console.log(providers.length ? `Real jobs from: ${providers.map((p) => p.name).join(', ')} (refreshed on a timer, served from cache)` : 'No job sources on: /api/jobs returns an empty list.');
  console.log(`Jinder Jobs server listening on http://${host}:${port}`);
  console.log(key ? `Gemini enabled (model: ${model})` : 'No GEMINI_API_KEY set: AI routes will return 503 and the app will use built-in text.');
  console.log(`Admin page: http://localhost:${port}/admin (${adminToken ? 'needs ADMIN_TOKEN' : trustProxy ? 'locked: behind a proxy, set ADMIN_TOKEN to use it' : 'this computer only'})`);
  console.log(nextOutreach ? `Email outreach on: next run ${new Date(nextOutreach).toLocaleString()}` : 'Email outreach disabled (no RESEND_API_KEY).');
});
