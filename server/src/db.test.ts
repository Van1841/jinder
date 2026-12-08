import { PGlite } from '@electric-sql/pglite';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { ensureSchema, saveApplication, type Db } from './db.js';
import type { ExternalJob } from './jobs/model.js';
import type { Provider } from './jobs/providers.js';
import { createJobSync } from './jobs/sync.js';

// PGlite is a real Postgres running inside the test, so this exercises the same SQL as production.
let pg: PGlite;
let db: Db;
beforeEach(async () => {
  pg = new PGlite();
  db = { query: async (t, p) => ({ rows: (await pg.query(t, p as unknown[])).rows as Record<string, unknown>[] }) };
  await ensureSchema(db);
});

const NOW = Date.now();
const rec = (over = {}) => ({
  candidateId: 'u1',
  candidateName: 'Asha Rao',
  candidateEmail: 'asha@example.com',
  candidateProfile: { city: 'Pune', skills: ['cooking'] },
  jobId: 'j1',
  jobTitle: 'Head Chef',
  company: 'Acme',
  job: { id: 'j1', pay: { min: 1, max: 2 } },
  kind: 'apply' as const,
  ...over,
});
const rows = async () => (await pg.query('SELECT * FROM applications ORDER BY created_at')).rows as Record<string, unknown>[];

describe('saveApplication (Postgres)', () => {
  it('stores who applied, their profile, the job and the time', async () => {
    const r = await saveApplication(db, rec());
    expect(r).toMatchObject({ duplicate: false, upgraded: false });
    const [row] = await rows();
    expect(row).toMatchObject({ candidate_id: 'u1', candidate_email: 'asha@example.com', job_id: 'j1', job_title: 'Head Chef', company: 'Acme', kind: 'apply', note: null });
    expect(row.candidate_profile).toEqual({ city: 'Pune', skills: ['cooking'] });
    expect(row.job).toEqual({ id: 'j1', pay: { min: 1, max: 2 } });
  });
  it('keeps one row per person and job, so retries are harmless', async () => {
    await saveApplication(db, rec());
    const again = await saveApplication(db, rec());
    expect(again.duplicate).toBe(true);
    expect(await rows()).toHaveLength(1);
  });
  it('upgrades an apply to a super apply with its note, but never downgrades', async () => {
    await saveApplication(db, rec());
    const up = await saveApplication(db, rec({ kind: 'super', note: 'I ran a 40-seat kitchen for 6 years' }));
    expect(up).toMatchObject({ duplicate: false, upgraded: true });
    const back = await saveApplication(db, rec({ kind: 'apply' }));
    expect(back.duplicate).toBe(true);
    const all = await rows();
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({ kind: 'super', note: 'I ran a 40-seat kitchen for 6 years' });
  });
  it('keeps different jobs and different people apart', async () => {
    await saveApplication(db, rec());
    await saveApplication(db, rec({ jobId: 'j2' }));
    await saveApplication(db, rec({ candidateId: 'u2' }));
    expect(await rows()).toHaveLength(3);
  });
});

describe('POST /api/applications with Postgres', () => {
  const ext: ExternalJob = {
    id: 'remotive:1', source: 'remotive', sourceName: 'Remotive', url: 'https://remotive.com/j/1', title: 'Head Chef', company: 'Acme Kitchens',
    description: '', country: 'IN', city: 'Pune', remote: false, type: 'full_time', category: 'kitchen', pay: null, skills: [], postedAt: NOW,
  };
  async function appWith(db2: Db | null) {
    const p: Provider = { id: 'remotive', name: 'Remotive', homepage: 'https://remotive.com', intervalMs: 3_600_000, load: async () => [ext] };
    const jobs = createJobSync({ providers: [p], now: () => NOW, log: () => undefined });
    await jobs.refreshDue();
    return createApp({ llm: null, jobs, db: db2 });
  }
  const who = { candidateId: 'u1', candidateName: 'Asha Rao', candidateEmail: 'asha@example.com' };

  it('saves an outside job from OUR copy, plus the profile and super note the phone sent', async () => {
    const app = await appWith(db);
    const res = await request(app)
      .post('/api/applications')
      .send({ ...who, jobId: 'remotive:1', kind: 'super', note: 'Best fit: 6 years on the line', profile: { city: 'Pune' }, jobTitle: 'Hacked', company: 'Evil' });
    expect(res.status).toBe(201);
    const [row] = await rows();
    expect(row).toMatchObject({ job_title: 'Head Chef', company: 'Acme Kitchens', source: 'Remotive', kind: 'super', note: 'Best fit: 6 years on the line' });
    expect(row.candidate_profile).toEqual({ city: 'Pune' });
  });
  it('saves a job posted inside the app from the snapshot the phone sends', async () => {
    const app = await appWith(db);
    const res = await request(app)
      .post('/api/applications')
      .send({ ...who, jobId: 'job-77', jobTitle: 'Driver', company: 'Fast Co', job: { id: 'job-77', city: 'Delhi' }, profile: { city: 'Delhi' } });
    expect(res.status).toBe(201);
    expect((await rows())[0]).toMatchObject({ job_id: 'job-77', job_title: 'Driver', company: 'Fast Co', kind: 'apply' });
  });
  it('ignores a note on a plain apply, and says duplicate on a retry', async () => {
    const app = await appWith(db);
    const body = { ...who, jobId: 'remotive:1', note: 'sneaky' };
    await request(app).post('/api/applications').send(body);
    const again = await request(app).post('/api/applications').send(body);
    expect(again.status).toBe(200);
    expect(again.body.duplicate).toBe(true);
    expect((await rows())[0].note).toBeNull();
  });
  it('answers 502 when the database fails (the phone retries) and 503 with no database for in-app jobs', async () => {
    const broken: Db = { query: async () => { throw new Error('connection refused'); } };
    const res = await request(await appWith(broken)).post('/api/applications').send({ ...who, jobId: 'remotive:1' });
    expect(res.status).toBe(502);
    const none = await request(await appWith(null)).post('/api/applications').send({ ...who, jobId: 'j9', jobTitle: 'X', company: 'Y', job: { id: 'j9' } });
    expect(none.status).toBe(503);
  });
  it('rejects an in-app job with no snapshot', async () => {
    const res = await request(await appWith(db)).post('/api/applications').send({ ...who, jobId: 'job-1' });
    expect(res.status).toBe(404);
  });
});
