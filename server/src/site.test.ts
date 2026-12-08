import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from './app.js';

function site(withApp: boolean) {
  const dir = mkdtempSync(path.join(tmpdir(), 'site-'));
  writeFileSync(path.join(dir, 'index.html'), '<h1>landing</h1>');
  writeFileSync(path.join(dir, 'privacy.html'), '<p>Updated {{DATE}}. Write to us{{CONTACT}}.</p>');
  if (withApp) {
    mkdirSync(path.join(dir, 'app'));
    writeFileSync(path.join(dir, 'app', 'index.html'), '<div id="root">the app</div>');
    writeFileSync(path.join(dir, 'app', 'x.js'), 'console.log(1)');
  }
  return dir;
}

describe('public website', () => {
  it('serves the landing page and fills the privacy policy with the date and contact', async () => {
    const app = createApp({ llm: null, siteDir: site(false), contactEmail: 'privacy@kaamly.test' });
    expect((await request(app).get('/')).text).toContain('landing');
    const p = await request(app).get('/privacy');
    expect(p.status).toBe(200);
    expect(p.text).toMatch(/Updated \d{4}-\d{2}-\d{2}/);
    expect(p.text).toContain('<a href="mailto:privacy@kaamly.test">privacy@kaamly.test</a>');
    expect(p.text).not.toContain('{{');
  });
  it('never shows the raw template, and falls back when a contact is not an email', async () => {
    const app = createApp({ llm: null, siteDir: site(false), contactEmail: '"><script>x</script>' });
    const raw = await request(app).get('/privacy.html');
    expect(raw.text).not.toContain('{{');
    expect(raw.text).not.toContain('<script>');
    expect(raw.text).toContain('mailto:support@skyshine.in');
  });
  it('serves the web app at /app, opening its index for any in-app address', async () => {
    const app = createApp({ llm: null, siteDir: site(true) });
    expect((await request(app).get('/app/')).text).toContain('the app');
    expect((await request(app).get('/app/discover')).text).toContain('the app');
    expect((await request(app).get('/app/x.js')).text).toContain('console.log');
    expect((await request(app).get('/app/missing.js')).status).toBe(404);
  });
  it('keeps the API working, and without a site folder everything else is a JSON 404', async () => {
    const withSite = createApp({ llm: null, siteDir: site(false) });
    expect((await request(withSite).get('/health')).body.ok).toBe(true);
    const bare = createApp({ llm: null });
    expect((await request(bare).get('/')).status).toBe(404);
  });
  it('the app is not open at /app when it has not been built', async () => {
    const app = createApp({ llm: null, siteDir: site(false) });
    expect((await request(app).get('/app/')).status).toBe(404);
  });
});
