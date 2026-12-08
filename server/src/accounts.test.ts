import { PGlite } from '@electric-sql/pglite';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { ensureSchema, type Db } from './db.js';
import { createApp } from './app.js';

async function setup() {
  const pg = new PGlite();
  const db: Db = { query: async (t, p) => ({ rows: (await pg.query(t, p as unknown[])).rows as Record<string, unknown>[] }) };
  await ensureSchema(db);
  return { db, app: createApp({ db, loginPer15Min: 100 }) };
}
const body = { email: 'Asha@Example.com', password: 'hunter22', role: 'candidate', profile: { name: 'Asha', city: 'Pune' } };

describe('accounts in Postgres', () => {
  it('signs up, stores a hash (not the password), and signs in again', async () => {
    const { app, db } = await setup();
    const up = await request(app).post('/api/auth/signup').send(body);
    expect(up.status).toBe(201);
    expect(up.body.user.email).toBe('asha@example.com');
    expect(up.body.user.candidate.city).toBe('Pune');
    expect(up.body.token.length).toBeGreaterThan(20);
    const row = (await db.query('SELECT pass_hash FROM users')).rows[0];
    expect(String(row.pass_hash)).not.toContain('hunter22');
    expect((await request(app).post('/api/auth/signup').send(body)).status).toBe(409);
    const ok = await request(app).post('/api/auth/login').send({ email: 'asha@example.com', password: 'hunter22' });
    expect(ok.status).toBe(200);
    expect((await request(app).post('/api/auth/login').send({ email: 'asha@example.com', password: 'nope-nope' })).status).toBe(401);
    expect((await request(app).post('/api/auth/login').send({ email: 'x@example.com', password: 'hunter22' })).status).toBe(401);
  });

  it('needs a valid token, saves the profile, and logout kills the token', async () => {
    const { app } = await setup();
    const { token } = (await request(app).post('/api/auth/signup').send(body)).body;
    const auth = { Authorization: `Bearer ${token}` };
    expect((await request(app).get('/api/auth/me')).status).toBe(401);
    expect((await request(app).get('/api/auth/me').set({ Authorization: 'Bearer nope' })).status).toBe(401);
    const saved = await request(app).put('/api/auth/profile').set(auth).send({ candidate: { name: 'Asha R', city: 'Delhi' }, company: { name: 'x' }, onboarded: true });
    expect(saved.body.user.candidate.city).toBe('Delhi');
    expect(saved.body.user.company).toBeUndefined(); // a candidate account never gets company data
    expect((await request(app).get('/api/auth/me').set(auth)).body.user.onboarded).toBe(true);
    await request(app).post('/api/auth/logout').set(auth);
    expect((await request(app).get('/api/auth/me').set(auth)).status).toBe(401);
  });

  it('rejects bad input, and deleting the account removes everything', async () => {
    const { app, db } = await setup();
    expect((await request(app).post('/api/auth/signup').send({ ...body, password: '123' })).status).toBe(400);
    expect((await request(app).post('/api/auth/signup').send({ ...body, email: 'nope' })).status).toBe(400);
    const { token } = (await request(app).post('/api/auth/signup').send(body)).body;
    expect((await request(app).delete('/api/auth/account').set({ Authorization: `Bearer ${token}` })).status).toBe(200);
    expect((await db.query('SELECT 1 FROM users')).rows).toHaveLength(0);
    expect((await db.query('SELECT 1 FROM sessions')).rows).toHaveLength(0);
  });

  it('says accounts are unavailable without a database', async () => {
    const app = createApp({});
    expect((await request(app).post('/api/auth/signup').send(body)).status).toBe(503);
  });
});
