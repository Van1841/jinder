// Builds the web version of the app into ../server/public/app, so the server serves it at /app.
// The app talks to the same server it is served from, so no API address is baked in.
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.resolve(here, '../../server/public/app');
// Run through the shell (npx is a .cmd file on Windows), with the path quoted because folders can contain spaces.
const r = spawnSync(`npx expo export --platform web --output-dir "${out}" --clear`, {
  cwd: path.resolve(here, '..'),
  stdio: 'inherit',
  shell: true,
  env: { ...process.env, WEB_BASE_URL: '/app', EXPO_PUBLIC_API_URL: process.env.WEB_API_URL ?? '', CI: '1' },
});
if (r.error) console.error(r.error.message);
process.exit(r.status ?? 1);
