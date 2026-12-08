// Dev helper: opens a public https tunnel with ngrok, then starts Expo so Expo Go can reach it from anywhere.
//
//   $env:NGROK_AUTHTOKEN = "<your token>"     (PowerShell; see README for a way that hides the token)
//   npm run tunnel
//
// Why this exists: Expo's built-in anonymous tunnel is no longer dependable. This uses your own free ngrok
// account instead. The token is read from the environment only; it is never written to disk or printed.
import { spawn } from 'node:child_process';
import ngrok from '@ngrok/ngrok';

const token = process.env.NGROK_AUTHTOKEN;
const port = Number(process.env.PORT || 8081);

if (!token) {
  console.error('NGROK_AUTHTOKEN is not set. Get your token at https://dashboard.ngrok.com/get-started/your-authtoken');
  process.exit(1);
}

let listener;
try {
  // root_cas: 'host' trusts the Windows certificate store, which is where antivirus HTTPS scanning installs its certificate.
  listener = await ngrok.forward({ addr: port, authtoken: token, root_cas: 'host' });
} catch (e) {
  // Do not start Expo with a broken tunnel. Print the reason (it never contains the token).
  console.error('\nCould not open the ngrok tunnel:\n' + String(e && e.message ? e.message : e).split('\n').slice(0, 6).join('\n'));
  process.exit(1);
}

const url = listener.url();
const host = new URL(url).host;
console.log('\nngrok tunnel is up: ' + url);
console.log('Expo Go: scan the QR below, or choose "Enter URL manually" and type:  exps://' + host + '\n');

// The token must not leak into the Expo process.
const env = { ...process.env, EXPO_PACKAGER_PROXY_URL: url };
delete env.NGROK_AUTHTOKEN;

const child = spawn('npx', ['expo', 'start', '--port', String(port), '--clear'], { stdio: 'inherit', env, shell: true });

const shutdown = async () => {
  try {
    await ngrok.disconnect();
  } catch {
    /* already closed */
  }
  process.exit(0);
};
child.on('exit', shutdown);
process.on('SIGINT', () => {
  child.kill();
  shutdown();
});
