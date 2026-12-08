// Starts two Cloudflare Quick Tunnels (no account needed):
//   1. Metro bundler (port 8081) → Expo Go uses this
//   2. API server (port 8787) → phone reaches the jobs backend
// Usage: npm run cf-tunnel
import { spawn } from 'node:child_process';

const metroPort = Number(process.env.PORT || 8081);
const apiPort = 8787;

const urlRegex = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/;

function startTunnel(port) {
  const cf = spawn('cloudflared', ['tunnel', '--url', `http://localhost:${port}`], {
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const url = new Promise((resolve, reject) => {
    const timeout = setTimeout(() => { cf.kill(); reject(new Error(`cloudflared for port ${port} timed out`)); }, 30000);
    const check = (data) => {
      const match = data.toString().match(urlRegex);
      if (match) { clearTimeout(timeout); resolve({ url: match[0], proc: cf }); }
    };
    cf.stdout.on('data', check);
    cf.stderr.on('data', check);
    cf.on('exit', (code) => { clearTimeout(timeout); reject(new Error(`cloudflared (port ${port}) exited with code ${code}`)); });
  });
  return url;
}

console.log('Starting Cloudflare tunnels (Metro + API server)...');
const [metro, api] = await Promise.all([startTunnel(metroPort), startTunnel(apiPort)]);

const metroHost = new URL(metro.url).host;
console.log('\n✓ Metro tunnel:  ' + metro.url);
console.log('✓ API tunnel:    ' + api.url);
console.log('\nExpo Go → "Enter URL manually":  exps://' + metroHost + '\n');

const env = {
  ...process.env,
  EXPO_PACKAGER_PROXY_URL: metro.url,
  EXPO_PUBLIC_API_URL: api.url,
};

const expo = spawn('npx', ['expo', 'start', '--port', String(metroPort), '--clear'], {
  stdio: 'inherit',
  env,
  shell: true,
});

const shutdown = () => { metro.proc.kill(); api.proc.kill(); process.exit(0); };
expo.on('exit', shutdown);
process.on('SIGINT', () => { expo.kill(); shutdown(); });
