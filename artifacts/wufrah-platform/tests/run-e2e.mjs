// One-command E2E: always builds current source, serves dist, tests, and stops its own server.
import { spawn, spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const port = process.env.E2E_PORT || '4173';
const env = { ...process.env, PORT: port, BASE_PATH: '/', NODE_ENV: 'production' };
const vite = join(root, 'node_modules', '.bin', 'vite');
if (process.env.P3_FINAL_GATE && process.env.WUFRAH_E2E_RESUME) throw new Error('Final P3 gate cannot resume.');

// Always test the current source, never a stale dist directory.
const build = spawnSync(vite, ['build', '--config', 'vite.config.ts'], { cwd: root, env, stdio: 'inherit' });
if (build.status !== 0) process.exit(build.status ?? 1);
const assets = join(root, 'dist/public/assets');
const built = readdirSync(assets).filter(f => f.endsWith('.js') || f.endsWith('.css')).sort()
  .map(file => ({ file, sha256: createHash('sha256').update(readFileSync(join(assets, file))).digest('hex') }));
const html = readFileSync(join(root, 'dist/public/index.html'), 'utf8');
const script = html.match(/<script[^>]+src="([^"]+)"/)?.[1];
if (!script) throw new Error('Production module script missing.');
if (process.env.WUFRAH_GATE_DIR) writeFileSync(join(process.env.WUFRAH_GATE_DIR, 'production-manifest.json'), JSON.stringify({ builtAt: new Date().toISOString(), script, assets: built }, null, 2));
const url = `http://127.0.0.1:${port}`;
// رفض التشغيل إن كان المنفذ مشغولاً، حتى لا تُختبر نسخة قديمة من خادم آخر.
try { await fetch(url); console.error(`المنفذ ${port} مشغول بخادم آخر. أوقفه أو عيّن E2E_PORT.`); process.exit(1); } catch { /* port is free */ }
let exited = false;
const server = spawn(vite, ['preview', '--config', 'vite.config.ts', '--host', '127.0.0.1', '--port', port, '--strictPort'], { cwd: root, env, stdio: 'ignore' });
server.on('exit', () => { exited = true; });
let ready = false;
for (let attempt = 0; attempt < 60 && !ready && !exited; attempt++) {
  try { ready = (await fetch(url)).ok; } catch { await new Promise(resolve => setTimeout(resolve, 500)); }
}
if (!ready || exited) { server.kill(); console.error(`الخادم لم يبدأ على ${url}`); process.exit(1); }
for (const asset of built) {
  const response = await fetch(`${url}/assets/${asset.file}`);
  const sha = createHash('sha256').update(Buffer.from(await response.arrayBuffer())).digest('hex');
  if (!response.ok || sha !== asset.sha256) { server.kill(); throw new Error(`Served production bytes differ: ${asset.file}`); }
}
console.log(`FRESH_PRODUCTION_BYTES_VERIFIED assets=${built.length} script=${script}`);
const run = spawnSync(process.execPath, [join(root, 'tests', 'e2e.browser.cjs')], { cwd: root, env: { ...process.env, WUFRAH_URL: url, WUFRAH_EXPECTED_SCRIPT: script }, stdio: 'inherit', timeout: 300000 });
server.kill();
process.exit(run.status ?? 1);
