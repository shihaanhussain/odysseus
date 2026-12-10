// node tools/ready.mjs           rebuild every generated file (docs/, plugin files, README, the home page) and run the checks
// node tools/ready.mjs --hook    the same, then refuse (exit 1) if a rebuilt file differs from what is committed (the pre-push hook)
// node tools/ready.mjs --full    also run the harness test, as the pull request checks do
// One command so a branch never reaches main with stale generated files: that was most of the red checks in December 2026.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const hook = process.argv.includes('--hook'), full = process.argv.includes('--full');
const run = (what, cmd, args, cwd = root) => {
  process.stdout.write(what + '... ');
  const viaShell = process.platform === 'win32' && cmd === 'npm'; // npm is a .cmd file on Windows
  const r = viaShell ? spawnSync([cmd, ...args].join(' '), { cwd, encoding: 'utf8', shell: true }) : spawnSync(cmd, args, { cwd, encoding: 'utf8' });
  if (r.status !== 0) { console.log('FAILED\n' + (r.stdout || '') + (r.stderr || '')); process.exit(1); }
  console.log('ok');
};
run('Building the gallery, guides and plugin files', process.execPath, ['tools/build.mjs']);
if (fs.existsSync(path.join(root, 'site/node_modules'))) run('Building the home page', 'npm', ['run', 'build'], path.join(root, 'site'));
else console.log('Home page not rebuilt: run "npm ci" in site/ once, then this again. (The site check on the pull request will catch it otherwise.)');
run('Checking the styles and links', process.execPath, ['tools/check.mjs']);
run('Checking the summit coverage', process.execPath, ['tools/coverage.mjs']);
if (full) run('Running the harness test', process.execPath, ['tools/harness-test.mjs']);
const changed = spawnSync('git', ['status', '--porcelain', '--', 'docs', 'plugin', 'README.md', '.claude-plugin'], { cwd: root, encoding: 'utf8' }).stdout.trimEnd();
if (!changed) { console.log('\nReady: every generated file matches what is committed.'); process.exit(0); }
console.log('\nThese generated files changed when rebuilt:\n' + changed.split('\n').slice(0, 15).join('\n') + (changed.split('\n').length > 15 ? '\n...' : ''));
if (hook) { console.log('\nPush stopped: commit the rebuilt files, then push again. (The checks on GitHub would fail on them.)'); process.exit(1); }
console.log('\nCommit them with your change.');
