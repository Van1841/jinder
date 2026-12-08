import { PGlite } from '@electric-sql/pglite';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { ADMIN_JS } from './admin.js';
import { createApp } from './app.js';
import { createAdminAuth } from './adminAuth.js';
import { decideVerification, ensureSchema, saveApplication, savePushToken, submitVerification, verifiedAmong, type Db } from './db.js';
import { normalizeLinkedIn } from './linkedin.js';

const LOGIN = { email: 'boss@kaamly.test', password: 'correct horse battery staple' };
let pg: PGlite;
let db: Db;
beforeEach(async () => {
  pg = new PGlite();
  db = { query: async (t, p) => ({ rows: (await pg.query(t, p as unknown[])).rows as Record<string, unknown>[] }) };
  await ensureSchema(db);
});
const app = (over = {}) => createApp({ llm: null, db, adminLogin: LOGIN, loginPer15Min: 50, ...over });
const cookieOf = (res: request.Response) => String(res.headers['set-cookie']?.[0] ?? '').split(';')[0];
async function signedIn(a = app()) {
  const res = await request(a).post('/api/admin/login').send(LOGIN);
  return { a, cookie: cookieOf(res), res };
}
const who = { userId: 'u1', role: 'candidate', name: 'Asha Rao', email: 'asha@example.com', linkedin: 'linkedin.com/in/asha-rao', profile: { city: 'Pune' } };

describe('LinkedIn addresses', () => {
  it('cleans links, bare IDs and other-country subdomains', () => {
    expect(normalizeLinkedIn('https://www.linkedin.com/in/asha-rao/?trk=x')).toBe('https://www.linkedin.com/in/asha-rao');
    expect(normalizeLinkedIn('linkedin.com/in/asha-rao')).toBe('https://www.linkedin.com/in/asha-rao');
    expect(normalizeLinkedIn('in.linkedin.com/in/asha-rao')).toBe('https://www.linkedin.com/in/asha-rao');
    expect(normalizeLinkedIn('asha-rao')).toBe('https://www.linkedin.com/in/asha-rao');
    expect(normalizeLinkedIn('acme-co', 'company')).toBe('https://www.linkedin.com/company/acme-co');
    expect(normalizeLinkedIn('https://linkedin.com/company/acme-co')).toBe('https://www.linkedin.com/company/acme-co');
  });
  it('refuses anything that is not a LinkedIn profile', () => {
    for (const bad of ['', 'javascript:alert(1)', 'https://evil.com/in/asha-rao', 'https://linkedin.com.evil.com/in/asha-rao', 'https://user:pw@linkedin.com/in/asha', 'https://linkedin.com/feed', 'ab', 'a b c', '<script>']) {
      expect(normalizeLinkedIn(bad), bad).toBeNull();
    }
  });
});

describe('admin sign-in', () => {
  it('keeps every admin route closed until the secret email and password are used', async () => {
    const a = app();
    for (const path of ['/api/admin/overview', '/api/admin/verifications', '/api/admin/db/applications', '/api/admin/db/applications.csv', '/api/admin/applications']) {
      const r = await request(a).get(path);
      expect(r.status, path).toBe(401);
      expect(r.body.mode).toBe('credentials');
    }
    expect((await request(a).post('/api/admin/verifications/decision').send({ userId: 'u1', status: 'verified' })).status).toBe(401);
    expect((await request(a).post('/api/admin/jobs/refresh')).status).toBe(401);
  });
  it('rejects a wrong email or password with the same answer', async () => {
    const a = app();
    const badPw = await request(a).post('/api/admin/login').send({ ...LOGIN, password: 'nope' });
    const badEm = await request(a).post('/api/admin/login').send({ ...LOGIN, email: 'x@y.test' });
    expect(badPw.status).toBe(401);
    expect(badEm.status).toBe(401);
    expect(badPw.body).toEqual(badEm.body);
    expect(badPw.headers['set-cookie']).toBeUndefined();
  });
  it('signs in (email is not case sensitive), sets a safe cookie, and signs out', async () => {
    const a = app();
    const ok = await request(a).post('/api/admin/login').send({ ...LOGIN, email: LOGIN.email.toUpperCase() });
    expect(ok.status).toBe(200);
    const raw = String(ok.headers['set-cookie']);
    expect(raw).toMatch(/HttpOnly/);
    expect(raw).toMatch(/SameSite=Strict/);
    const cookie = cookieOf(ok);
    expect((await request(a).get('/api/admin/overview').set('Cookie', cookie)).status).toBe(200);
    await request(a).post('/api/admin/logout').set('Cookie', cookie);
    expect((await request(a).get('/api/admin/overview').set('Cookie', cookie)).status).toBe(401);
  });
  it('stops password guessing', async () => {
    const a = app({ loginPer15Min: 3 });
    for (let i = 0; i < 3; i++) await request(a).post('/api/admin/login').send({ ...LOGIN, password: `bad${i}` });
    expect((await request(a).post('/api/admin/login').send(LOGIN)).status).toBe(429);
  });
  it('the app signs in with a one-time ticket that opens the admin page once, and never puts the password in a link', async () => {
    const a = app();
    const r = await request(a).post('/api/admin/app-login').send(LOGIN);
    expect(r.status).toBe(200);
    expect(JSON.stringify(r.body)).not.toContain(LOGIN.password);
    const enter = await request(a).get(`/admin/enter?t=${r.body.ticket}`);
    expect(enter.status).toBe(303);
    expect(enter.headers.location).toBe('/admin');
    const cookie = cookieOf(enter);
    expect((await request(a).get('/api/admin/overview').set('Cookie', cookie)).status).toBe(200);
    const again = await request(a).get(`/admin/enter?t=${r.body.ticket}`);
    expect(again.headers['set-cookie']).toBeUndefined();
    expect((await request(a).post('/api/admin/app-login').send({ ...LOGIN, password: 'x' })).status).toBe(401);
  });
  it('tickets and sessions expire', () => {
    let t = 1_000;
    const auth = createAdminAuth({ ...LOGIN, now: () => t, sessionMs: 5_000 });
    const ticket = auth.newTicket();
    t += 61_000;
    expect(auth.redeemTicket(ticket)).toBeNull();
    const s = auth.newSession();
    expect(auth.isSession(s)).toBe(true);
    t += 6_000;
    expect(auth.isSession(s)).toBe(false);
  });
  it('with no admin login set, the old behaviour stays: ADMIN_TOKEN, or this computer only', async () => {
    const withToken = createApp({ llm: null, adminToken: 'tok' });
    expect((await request(withToken).get('/api/admin/overview')).status).toBe(401);
    expect((await request(withToken).get('/api/admin/overview').set('Authorization', 'Bearer tok')).status).toBe(200);
    const open = createApp({ llm: null, trustProxy: true });
    expect((await request(open).get('/api/admin/overview')).status).toBe(403);
  });
  it('the page script never writes HTML and keeps links to https only', () => {
    expect(ADMIN_JS).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML|document\.write/);
    expect(() => new Function(ADMIN_JS)).not.toThrow();
    expect(ADMIN_JS).toContain('https:');
  });
});

describe('blue tick', () => {
  const submit = (a: ReturnType<typeof app>, over = {}) => request(a).post('/api/verification').send({ ...who, ...over });

  it('a request waits for the admin, who sees the LinkedIn and profile, and only then does the tick exist', async () => {
    const { a, cookie } = await signedIn();
    const r = await submit(a);
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ status: 'pending', linkedin: 'https://www.linkedin.com/in/asha-rao' });
    expect((await request(a).get('/api/verification/verified?ids=u1')).body.verified).toEqual([]);
    const list = await request(a).get('/api/admin/verifications?status=pending').set('Cookie', cookie);
    expect(list.body.verifications).toHaveLength(1);
    expect(list.body.verifications[0]).toMatchObject({ user_id: 'u1', name: 'Asha Rao', linkedin: 'https://www.linkedin.com/in/asha-rao', status: 'pending' });
    expect(list.body.verifications[0].profile).toEqual({ city: 'Pune' });
    const ok = await request(a).post('/api/admin/verifications/decision').set('Cookie', cookie).send({ userId: 'u1', status: 'verified' });
    expect(ok.body.ok).toBe(true);
    expect((await request(a).get('/api/verification/verified?ids=u1,u2')).body.verified).toEqual(['u1']);
    expect((await request(a).get('/api/verification/mine?userId=u1')).body.status).toBe('verified');
  });
  it('a rejection carries its reason, and trying again goes back to pending', async () => {
    const { a, cookie } = await signedIn();
    await submit(a);
    await request(a).post('/api/admin/verifications/decision').set('Cookie', cookie).send({ userId: 'u1', status: 'rejected', reason: 'Name does not match' });
    expect((await request(a).get('/api/verification/mine?userId=u1')).body).toMatchObject({ status: 'rejected', reason: 'Name does not match' });
    expect((await request(a).get('/api/verification/verified?ids=u1')).body.verified).toEqual([]);
    expect((await submit(a, { linkedin: 'asha-rao-2' })).body.status).toBe('pending');
    expect((await request(a).get('/api/verification/mine?userId=u1')).body.reason).toBeNull();
  });
  it('keeps the tick on a resend of the same LinkedIn, but a new LinkedIn needs a new check', async () => {
    await submitVerification(db, { userId: 'u1', role: 'candidate', name: 'A', email: 'a@x.co', linkedin: 'https://www.linkedin.com/in/asha-rao' });
    await decideVerification(db, 'u1', 'verified');
    expect(await submitVerification(db, { userId: 'u1', role: 'candidate', name: 'A', email: 'a@x.co', linkedin: 'https://www.linkedin.com/in/asha-rao' })).toBe('verified');
    expect(await submitVerification(db, { userId: 'u1', role: 'candidate', name: 'A', email: 'a@x.co', linkedin: 'https://www.linkedin.com/in/someone-else' })).toBe('pending');
    expect(await verifiedAmong(db, ['u1'])).toEqual([]);
  });
  it('refuses bad LinkedIn links and bad input, and nobody can approve themselves', async () => {
    const a = app();
    expect((await submit(a, { linkedin: 'https://evil.com/in/asha' })).body.error).toBe('invalid_linkedin');
    expect((await submit(a, { email: 'nope' })).status).toBe(400);
    expect((await request(a).post('/api/verification').send({ ...who, status: 'verified' })).body.status).toBe('pending');
    expect((await request(a).post('/api/admin/verifications/decision').send({ userId: 'u1', status: 'verified' })).status).toBe(401);
  });
  it('is off (503) without a database', async () => {
    const a = createApp({ llm: null });
    expect((await request(a).post('/api/verification').send(who)).status).toBe(503);
    expect((await request(a).get('/api/verification/verified?ids=u1')).body.verified).toEqual([]);
  });
});

describe('admin overview and applications export', () => {
  it('shows counts, and the CSV cannot run formulas in a spreadsheet', async () => {
    const { a, cookie } = await signedIn();
    await saveApplication(db, { candidateId: 'u1', candidateName: '=HYPERLINK("http://evil")', candidateEmail: 'a@x.co', candidateProfile: {}, jobId: 'j1', jobTitle: 'Chef', company: 'Acme', job: {}, kind: 'super', note: 'Best, "fit"' });
    await submitVerification(db, { userId: 'u1', role: 'candidate', name: 'A', email: 'a@x.co', linkedin: 'https://www.linkedin.com/in/asha-rao' });
    const o = (await request(a).get('/api/admin/overview').set('Cookie', cookie)).body;
    expect(o).toMatchObject({ db: true, applications: { total: 1, super: 1 }, verifications: { pending: 1, verified: 0 } });
    const csv = await request(a).get('/api/admin/db/applications.csv').set('Cookie', cookie);
    expect(csv.headers['content-type']).toMatch(/text\/csv/);
    expect(csv.text).toContain(`"'=HYPERLINK(""http://evil"")"`);
    expect(csv.text).toContain('"Best, ""fit"""');
    const list = await request(a).get('/api/admin/db/applications').set('Cookie', cookie);
    expect(list.body.applications[0]).toMatchObject({ job_title: 'Chef', kind: 'super', note: 'Best, "fit"' });
  });
});

describe('push notifications', () => {
  const token = (n: number) => `ExponentPushToken[abcdefghij${String(n).padStart(4, '0')}]`;
  const reg = (a: ReturnType<typeof app>, over = {}) => request(a).post('/api/push/register').send({ token: token(1), userId: 'u1', role: 'candidate', platform: 'android', ...over });
  const fake = () => {
    const calls: { to: string; title: string; body: string }[][] = [];
    const sender: import('./push.js').PushSender = async (msgs) => {
      calls.push(msgs.map((m) => ({ to: m.to, title: m.title, body: m.body })));
      return msgs.map((m) => (m.to === token(99) ? { status: 'error' as const, details: { error: 'DeviceNotRegistered' } } : { status: 'ok' as const }));
    };
    return { calls, sender };
  };

  it('only real Expo tokens are accepted, one row per phone', async () => {
    const a = app();
    expect((await reg(a)).status).toBe(200);
    expect((await reg(a, { token: 'junk' })).status).toBe(400);
    expect((await reg(a, { token: "ExponentPushToken[x']; DROP TABLE push_tokens;--]" })).status).toBe(400);
    await reg(a, { userId: 'u2', role: 'company' });
    expect(((await pg.query('SELECT * FROM push_tokens')).rows as { user_id: string }[]).map((r) => r.user_id)).toEqual(['u2']);
    expect((await request(createApp({ llm: null })).post('/api/push/register').send({ token: token(1), userId: 'u1', role: 'candidate' })).status).toBe(503);
  });
  it('turning notifications off in the app removes the phone', async () => {
    const a = app();
    await reg(a);
    expect((await request(a).post('/api/push/unregister').send({ token: token(1) })).status).toBe(200);
    expect((await pg.query('SELECT * FROM push_tokens')).rows).toHaveLength(0);
  });
  it('the admin sends to the chosen group only, and it is recorded', async () => {
    const { calls, sender } = fake();
    const { a, cookie } = await signedIn(app({ pushSender: sender }));
    await reg(a, { token: token(1), userId: 'c1', role: 'candidate' });
    await reg(a, { token: token(2), userId: 'c2', role: 'candidate' });
    await reg(a, { token: token(3), userId: 'co1', role: 'company' });
    await submitVerification(db, { userId: 'c2', role: 'candidate', name: 'B', email: 'b@x.co', linkedin: 'https://www.linkedin.com/in/bbb' });
    await decideVerification(db, 'c2', 'verified');
    const info = await request(a).get('/api/admin/notifications').set('Cookie', cookie);
    expect(info.body.counts).toEqual({ all: 3, candidates: 2, companies: 1, verified: 1 });
    const r = await request(a).post('/api/admin/notifications/send').set('Cookie', cookie).send({ title: 'New jobs', body: '50 new jobs near you', audience: 'verified' });
    expect(r.body).toMatchObject({ ok: true, devices: 1, delivered: 1, failed: 0 });
    expect(calls[0].map((m) => m.to)).toEqual([token(2)]);
    const hist = await request(a).get('/api/admin/notifications').set('Cookie', cookie);
    expect(hist.body.history[0]).toMatchObject({ title: 'New jobs', audience: 'verified', devices: 1, delivered: 1 });
  });
  it('sends in batches of 100 and forgets phones that uninstalled', async () => {
    const { calls, sender } = fake();
    const { a, cookie } = await signedIn(app({ pushSender: sender, limitPerMinute: 1000 }));
    for (let i = 1; i <= 120; i++) await savePushToken(db, { token: token(i), userId: `u${i}`, role: 'candidate' });
    const r = await request(a).post('/api/admin/notifications/send').set('Cookie', cookie).send({ title: 'Hi', body: 'All', audience: 'all' });
    expect(calls.map((c) => c.length)).toEqual([100, 20]);
    expect(r.body.removed).toBe(1);
    expect(r.body.failed).toBe(1);
    expect(((await pg.query('SELECT count(*)::int AS n FROM push_tokens')).rows[0] as { n: number }).n).toBe(119);
  });
  it('only the signed-in admin can send, and empty or oversized messages are refused', async () => {
    const { sender } = fake();
    const a = app({ pushSender: sender });
    expect((await request(a).post('/api/admin/notifications/send').send({ title: 'x', body: 'y', audience: 'all' })).status).toBe(401);
    const { cookie } = await signedIn(a);
    const send = (b: object) => request(a).post('/api/admin/notifications/send').set('Cookie', cookie).send(b);
    expect((await send({ title: '', body: 'y', audience: 'all' })).status).toBe(400);
    expect((await send({ title: 'x', body: 'y'.repeat(300), audience: 'all' })).status).toBe(400);
    expect((await send({ title: 'x', body: 'y', audience: 'everyone-and-more' })).status).toBe(400);
    expect((await request(app()).post('/api/admin/notifications/send').set('Cookie', (await signedIn(app())).cookie).send({ title: 'x', body: 'y', audience: 'all' })).status).toBe(401);
  });
});
