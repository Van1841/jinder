import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { ADMIN_JS } from './admin.js';
import { createApp } from './app.js';
import { createApplicationStore, companyKey, type NewApplication } from './applications.js';
import type { ExternalJob } from './jobs/model.js';
import type { Provider } from './jobs/providers.js';
import { createJobSync } from './jobs/sync.js';
import { buildEmail, runOutreach, scheduleDaily } from './outreach.js';

const NOW = new Date(2026, 11, 4, 12, 0, 0).getTime();
const HOUR = 3_600_000;

const app1 = (over: Partial<NewApplication> = {}): NewApplication => ({
  candidateId: 'u1',
  candidateName: 'Asha Rao',
  candidateEmail: 'asha@example.com',
  jobId: 'remotive:1',
  jobTitle: 'Head Chef',
  company: 'Acme Kitchens',
  source: 'Remotive',
  sourceUrl: 'https://remotive.com/j/1',
  ...over,
});

const extJob = (over: Partial<ExternalJob> = {}): ExternalJob => ({
  id: 'remotive:1',
  source: 'remotive',
  sourceName: 'Remotive',
  url: 'https://remotive.com/j/1',
  title: 'Head Chef',
  company: 'Acme Kitchens',
  description: '',
  country: 'IN',
  city: 'Pune',
  remote: false,
  type: 'full_time',
  category: 'kitchen',
  pay: null,
  skills: [],
  postedAt: NOW - HOUR,
  ...over,
});

async function syncWith(jobs: ExternalJob[]) {
  const p: Provider = { id: 'remotive', name: 'Remotive', homepage: 'https://remotive.com', intervalMs: HOUR, load: async () => jobs };
  const s = createJobSync({ providers: [p], now: () => NOW, log: () => undefined });
  await s.refreshDue();
  return s;
}

describe('application store', () => {
  it('saves records newest first, once per candidate and job', () => {
    let t = NOW;
    const s = createApplicationStore({ now: () => t });
    const a = s.add(app1());
    t += 1000;
    const b = s.add(app1({ jobId: 'remotive:2', jobTitle: 'Sous Chef' }));
    expect(a.duplicate).toBe(false);
    expect(s.add(app1()).duplicate).toBe(true);
    expect(s.list().map((r) => r.jobTitle)).toEqual(['Sous Chef', 'Head Chef']);
    expect(b.record.appliedAt).toBe(NOW + 1000);
    expect(s.list()).toHaveLength(2);
  });
  it('is written to the file and read back, and a broken file just starts empty', () => {
    const file = path.join(mkdtempSync(path.join(tmpdir(), 'apps-')), 'sub', 'applications.json');
    const s = createApplicationStore({ file, now: () => NOW });
    s.add(app1());
    expect(JSON.parse(readFileSync(file, 'utf8')).applications).toHaveLength(1);
    expect(createApplicationStore({ file }).list()).toHaveLength(1);
    expect(createApplicationStore({ file: path.join(tmpdir(), 'does-not-exist-xyz', 'a.json') }).list()).toEqual([]);
  });
  it('a company email is only ever the one the admin saved, and bad ones are refused', () => {
    const s = createApplicationStore({ now: () => NOW });
    s.add(app1());
    const key = companyKey('Acme Kitchens');
    expect(s.setCompanyEmail(key, 'not an email')).toBe(false);
    expect(s.setCompanyEmail(key, 'hr@acme.test')).toBe(true);
    expect(s.add(app1({ candidateId: 'u2' })).record.companyEmail).toBe('hr@acme.test');
    expect(s.companies()[0]).toMatchObject({ name: 'Acme Kitchens', email: 'hr@acme.test', applications: 2 });
  });
  it('groups a company however it is spelled', () => {
    const s = createApplicationStore({ now: () => NOW });
    s.add(app1());
    s.add(app1({ candidateId: 'u2', company: '  ACME   kitchens ' }));
    expect(s.companies()).toHaveLength(1);
    expect(s.companies()[0].applications).toBe(2);
  });
});

describe('the email', () => {
  it('counts candidates but never names or contacts them', () => {
    const m = buildEmail({ company: 'Acme Kitchens', items: [{ jobTitle: 'Head Chef', count: 2 }], claimUrl: 'https://x.test/claim' });
    expect(m.subject).toBe('[Jinder Jobs] Candidates interested in your Head Chef role');
    expect(m.text).toContain('Hi Acme Kitchens,');
    expect(m.text).toContain('2 candidates showed interest in your "Head Chef" listing');
    expect(m.text).toContain('https://x.test/claim');
    expect(m.text).not.toMatch(/asha|@example/i);
    expect(buildEmail({ company: 'A', items: [{ jobTitle: 'T', count: 1 }], claimUrl: 'u' }).text).toContain('1 candidate showed');
  });
  it('lists several jobs, and strips line breaks so a title cannot inject headers', () => {
    const m = buildEmail({ company: 'A', items: [{ jobTitle: 'Cook\r\nBcc: evil@x.test', count: 1 }, { jobTitle: 'Waiter', count: 3 }], claimUrl: 'u', address: '1 Road, Pune' });
    expect(m.subject).not.toMatch(/[\r\n]/);
    expect(m.subject).toContain('Waiter');
    expect(m.text).toContain('"Waiter": 3 candidates');
    expect(m.text).toContain('1 Road, Pune');
    expect(m.text).toContain('Reply "stop"');
  });
});

describe('daily outreach', () => {
  const setup = (over: { email?: string | null; at?: number } = {}) => {
    const s = createApplicationStore({ now: () => over.at ?? NOW - 2 * HOUR });
    s.add(app1());
    s.add(app1({ candidateId: 'u2', candidateName: 'Ben' }));
    if (over.email !== null) s.setCompanyEmail(companyKey('Acme Kitchens'), over.email ?? 'hr@acme.test');
    return s;
  };
  const run = (store: ReturnType<typeof setup>, send = vi.fn(async () => undefined), extra = {}) =>
    runOutreach({ store, send, from: 'Jinder Jobs <a@b.test>', claimUrl: 'https://x.test/claim', now: () => NOW, log: () => undefined, ...extra }).then((r) => ({ r, send }));

  it('writes to a company that has an email and recent interest, once, and records it', async () => {
    const store = setup();
    const { r, send } = await run(store);
    expect(r.sent).toBe(1);
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ to: 'hr@acme.test', from: 'Jinder Jobs <a@b.test>' }));
    expect(store.company(companyKey('Acme Kitchens'))?.emails[0]).toMatchObject({ how: 'auto', count: 2, jobTitles: ['Head Chef'] });
    const again = await run(store);
    expect(again.send).not.toHaveBeenCalled();
    expect(again.r.skipped[0].why).toBe('already emailed today');
  });
  it('skips companies with no email, opted out, interest older than a day, or marked as emailed', async () => {
    expect((await run(setup({ email: null }))).r.skipped[0].why).toBe('no company email');
    const optOut = setup();
    optOut.setOptedOut(companyKey('Acme Kitchens'), true);
    expect((await run(optOut)).r.skipped[0].why).toBe('opted out');
    expect((await run(setup({ at: NOW - 30 * HOUR }))).send).not.toHaveBeenCalled();
    const marked = setup();
    marked.logEmail(companyKey('Acme Kitchens'), { at: NOW - HOUR, how: 'manual', jobTitles: [], count: 0 });
    expect((await run(marked)).send).not.toHaveBeenCalled();
  });
  it('keeps going and records nothing when the email provider fails', async () => {
    const store = setup();
    const { r } = await run(store, vi.fn(async () => { throw new Error('domain not verified'); }));
    expect(r).toMatchObject({ sent: 0, failed: 1 });
    expect(store.company(companyKey('Acme Kitchens'))?.emails).toEqual([]);
  });
  it('stops at the daily limit', async () => {
    const store = createApplicationStore({ now: () => NOW - HOUR });
    for (const c of ['A', 'B', 'C']) {
      store.add(app1({ company: c, jobId: `j${c}` }));
      store.setCompanyEmail(companyKey(c), `${c.toLowerCase()}@x.test`);
    }
    const { r, send } = await run(store, undefined, { maxPerDay: 2 });
    expect(send).toHaveBeenCalledTimes(2);
    expect(r.skipped.map((x) => x.why)).toEqual(['daily limit reached']);
  });
  it('is scheduled for the next 9 AM, today if it is earlier than that', () => {
    const early = scheduleDaily(async () => undefined, 9, () => new Date(2026, 11, 4, 8, 0, 0).getTime());
    const late = scheduleDaily(async () => undefined, 9, () => new Date(2026, 11, 4, 10, 0, 0).getTime());
    early.stop();
    late.stop();
    expect(new Date(early.nextAt)).toEqual(new Date(2026, 11, 4, 9, 0, 0));
    expect(new Date(late.nextAt)).toEqual(new Date(2026, 11, 5, 9, 0, 0));
  });
});

describe('POST /api/applications', () => {
  const body = { candidateId: 'u1', candidateName: 'Asha Rao', candidateEmail: 'asha@example.com', jobId: 'remotive:1' };

  it('records the swipe using OUR copy of the job, ignoring whatever the phone says about it', async () => {
    const applications = createApplicationStore({ now: () => NOW });
    const app = createApp({ llm: null, jobs: await syncWith([extJob()]), applications });
    const res = await request(app).post('/api/applications').send({ ...body, jobTitle: 'Hacked', company: 'Evil Inc', companyEmail: 'victim@x.test' });
    expect(res.status).toBe(201);
    expect(applications.list()[0]).toMatchObject({ jobTitle: 'Head Chef', company: 'Acme Kitchens', source: 'Remotive', sourceUrl: 'https://remotive.com/j/1', candidateEmail: 'asha@example.com' });
    expect(applications.list()[0].companyEmail).toBeUndefined();
    expect(applications.companies()[0].email).toBeUndefined();
  });
  it('does not record the same swipe twice', async () => {
    const applications = createApplicationStore({ now: () => NOW });
    const app = createApp({ llm: null, jobs: await syncWith([extJob()]), applications });
    await request(app).post('/api/applications').send(body);
    const again = await request(app).post('/api/applications').send(body);
    expect(again.status).toBe(200);
    expect(again.body.duplicate).toBe(true);
    expect(applications.list()).toHaveLength(1);
  });
  it('refuses jobs we do not have, bad input, and works only when storage is on', async () => {
    const applications = createApplicationStore({ now: () => NOW });
    const app = createApp({ llm: null, jobs: await syncWith([extJob()]), applications });
    expect((await request(app).post('/api/applications').send({ ...body, jobId: 'remotive:999' })).status).toBe(404);
    expect((await request(app).post('/api/applications').send({ ...body, candidateEmail: 'nope' })).status).toBe(400);
    expect((await request(app).post('/api/applications').send({ ...body, candidateName: '' })).status).toBe(400);
    expect((await request(createApp({ llm: null })).post('/api/applications').send(body)).status).toBe(503);
    expect(applications.list()).toHaveLength(0);
  });
});

describe('admin', () => {
  const seeded = () => {
    const applications = createApplicationStore({ now: () => NOW });
    applications.add(app1());
    return applications;
  };

  it('lists everything, newest first, with the companies, to this computer', async () => {
    const applications = seeded();
    applications.add(app1({ candidateId: 'u2', jobId: 'remotive:2', jobTitle: 'Sous Chef' }));
    const res = await request(createApp({ llm: null, applications })).get('/api/admin/applications');
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(2);
    expect(res.body.applications[0]).toMatchObject({ candidateName: 'Asha Rao', candidateEmail: 'asha@example.com', jobTitle: expect.any(String), company: 'Acme Kitchens' });
    expect(res.body.companies[0]).toMatchObject({ name: 'Acme Kitchens', applications: 2, emails: [] });
    expect(res.headers['cache-control']).toBe('no-store');
  });
  it('with a token set, wants it; behind a proxy with no token, it stays locked', async () => {
    const withToken = createApp({ llm: null, applications: seeded(), adminToken: 'secret-token' });
    expect((await request(withToken).get('/api/admin/applications')).status).toBe(401);
    expect((await request(withToken).get('/api/admin/applications').set('Authorization', 'Bearer nope')).status).toBe(401);
    expect((await request(withToken).get('/api/admin/applications').set('Authorization', 'Bearer secret-token')).status).toBe(200);
    expect((await request(createApp({ llm: null, applications: seeded(), trustProxy: true })).get('/api/admin/applications')).status).toBe(403);
  });
  it('saves a company email, marks it emailed, opts out; refuses a bad address', async () => {
    const applications = seeded();
    const app = createApp({ llm: null, applications });
    const key = companyKey('Acme Kitchens');
    expect((await request(app).post('/api/admin/companies/email').send({ key, email: 'bad' })).status).toBe(400);
    expect((await request(app).post('/api/admin/companies/email').send({ key, email: 'hr@acme.test' })).status).toBe(200);
    expect((await request(app).post('/api/admin/companies/mark-emailed').send({ key })).status).toBe(200);
    expect((await request(app).post('/api/admin/companies/opt-out').send({ key, optedOut: true })).status).toBe(200);
    expect((await request(app).post('/api/admin/companies/opt-out').send({ key: 'unknown' })).status).toBe(400);
    expect(applications.company(key)).toMatchObject({ email: 'hr@acme.test', optedOut: true });
    expect(applications.company(key)?.emails[0]).toMatchObject({ how: 'manual' });
  });
  it('serves the page and its script, and the script never writes user text as HTML', async () => {
    const app = createApp({ llm: null });
    const page = await request(app).get('/admin');
    expect(page.status).toBe(200);
    expect(page.text).toContain('<script src="/admin.js"></script>');
    expect(page.text).not.toMatch(/<script>[^<]/);
    expect((await request(app).get('/admin.js')).status).toBe(200);
    expect(ADMIN_JS).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML|document\.write/);
    expect(ADMIN_JS).toContain('textContent');
    expect(() => new Function(ADMIN_JS)).not.toThrow();
  });
});
