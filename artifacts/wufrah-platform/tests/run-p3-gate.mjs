// One indivisible P3 gate: types -> all units -> fresh production -> complete browser journey.
// Only isolated browser fixtures are mutated. No app storage, database, secrets or deployment commands.
import { spawnSync, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const workspace = resolve(root, '../..');
if (process.env.WUFRAH_E2E_RESUME) throw new Error('P3 final gate refuses partial/resumed browser tests.');
const startedAt = new Date().toISOString();
const dir = join(workspace, '.local/wufrah-verification', `p3-gate-${startedAt.replace(/[:.]/g, '-')}`);
mkdirSync(dir, { recursive: true });
const git = (...args) => execFileSync('git', args, { cwd: workspace, encoding: 'utf8' }).trim();
function manifest() {
  const files = [];
  const walk = path => {
    for (const entry of readdirSync(path, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const name = join(path, entry.name);
      if (entry.isDirectory()) walk(name);
      else files.push({ path: relative(workspace, name), sha256: createHash('sha256').update(readFileSync(name)).digest('hex') });
    }
  };
  for (const folder of ['src', 'public', 'tests']) walk(join(root, folder));
  for (const file of ['package.json', 'tsconfig.json', 'vite.config.ts'])
    files.push({ path: relative(workspace, join(root, file)), sha256: createHash('sha256').update(readFileSync(join(root, file))).digest('hex') });
  for (const file of ['pnpm-lock.yaml', 'pnpm-workspace.yaml', 'package.json', 'tsconfig.base.json', 'tsconfig.json'])
    files.push({ path: file, sha256: createHash('sha256').update(readFileSync(join(workspace, file))).digest('hex') });
  return { files, sha256: createHash('sha256').update(JSON.stringify(files)).digest('hex') };
}
const frozen = manifest();
writeFileSync(join(dir, 'source-manifest.json'), JSON.stringify(frozen, null, 2));
const report = { startedAt, finishedAt: null, sourceCommit: git('rev-parse', 'HEAD'),
  sourceFingerprint: frozen.sha256, sourceUnchanged: true,
  environment: { node: process.version, platform: process.platform, arch: process.arch,
    pnpm: execFileSync('pnpm', ['--version'], { encoding: 'utf8' }).trim(), chromium: process.env.CHROMIUM_PATH ?? 'Playwright default' },
  mode: 'complete-from-start-no-resume', stages: [], status: 'running' };
const save = () => writeFileSync(join(dir, 'gate-result.json'), JSON.stringify(report, null, 2));
save();
console.log(`GATE_EVIDENCE_DIR=${dir}\nFROZEN_SOURCE_SHA256=${frozen.sha256}`);
for (const [stage, args] of [
  ['types', ['--filter', '@workspace/wufrah-platform', 'run', 'typecheck']],
  ['units', ['--filter', '@workspace/wufrah-platform', 'run', 'test']],
  ['production-and-browser', ['--filter', '@workspace/wufrah-platform', 'run', 'test:e2e']],
]) {
  const start = new Date().toISOString();
  const result = spawnSync('pnpm', args, { cwd: workspace, encoding: 'utf8', timeout: 360000,
    env: { ...process.env, P3_FINAL_GATE: '1', WUFRAH_GATE_DIR: dir, WUFRAH_E2E_RESUME: '' }, maxBuffer: 16 * 1024 * 1024 });
  const output = `${result.stdout ?? ''}${result.stderr ?? ''}`;
  writeFileSync(join(dir, `${stage}.log`), `${start}\n${output}\nEXIT=${result.status}\nFINISHED=${new Date().toISOString()}\n`);
  process.stdout.write(output);
  report.stages.push({ stage, startedAt: start, finishedAt: new Date().toISOString(), exit: result.status, signal: result.signal, error: result.error?.message ?? null });
  report.sourceUnchanged = manifest().sha256 === frozen.sha256;
  save();
  if (result.status !== 0 || !report.sourceUnchanged) {
    report.status = 'failed'; report.finishedAt = new Date().toISOString(); save();
    console.error('P3 GATE FAILED. Original logs retained. No partial pass grants closure.');
    process.exit(1);
  }
}
report.status = 'passed'; report.finishedAt = new Date().toISOString(); save();
console.log(`P3 UNIFIED GATE PASSED\nEVIDENCE=${dir}`);
