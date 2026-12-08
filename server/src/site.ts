import express, { type Express } from 'express';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { looksLikeEmail } from './applications.js';

/**
 * The public website: the landing page at /, the privacy policy at /privacy (needed for the Play Store listing), and
 * the web version of the app, if it has been built, at /app. Everything is plain files in server/public.
 */
export function mountSite(app: Express, opts: { dir: string; contactEmail?: string; today?: () => Date }) {
  const dir = path.resolve(opts.dir);
  if (!existsSync(dir)) return;
  const email =
    opts.contactEmail && looksLikeEmail(opts.contactEmail) ? opts.contactEmail : 'support@skyshine.in';

  const privacy = () => {
    const file = path.join(dir, 'privacy.html');
    if (!existsSync(file)) return null;
    const date = (opts.today?.() ?? new Date()).toISOString().slice(0, 10);
    return readFileSync(file, 'utf8')
      .replace('{{DATE}}', date)
      .replace('{{CONTACT}}', email ? ` at <a href="mailto:${email}">${email}</a>` : '');
  };
  app.get(['/privacy', '/privacy.html'], (_req, res) => {
    const html = privacy();
    if (!html) return void res.status(404).json({ error: 'not_found' });
    res.type('html').send(html);
  });

  // Account/data deletion instructions, required by Google Play's Data safety form.
  app.get(['/delete-account', '/delete-account.html'], (_req, res) => {
    const file = path.join(dir, 'delete-account.html');
    if (!existsSync(file)) return void res.status(404).json({ error: 'not_found' });
    const html = readFileSync(file, 'utf8').replace(
      '{{CONTACT}}',
      email ? ` at <a href="mailto:${email}">${email}</a>` : '',
    );
    res.type('html').send(html);
  });

  // Files first (the landing page, its script and style, and the built web app), never the raw privacy template.
  app.use(express.static(dir, { index: 'index.html', dotfiles: 'ignore', redirect: true }));

  // The web app is a single page: any /app/... address that is not a file opens its index.html.
  const appIndex = path.join(dir, 'app', 'index.html');
  app.get(/^\/app(\/.*)?$/, (req, res, next) => {
    if (path.extname(req.path) || !existsSync(appIndex)) return next();
    res.sendFile(appIndex);
  });
}
