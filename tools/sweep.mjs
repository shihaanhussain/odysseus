#!/usr/bin/env node
// The model sweep: run each stage agent's pressure tests (evals/pressure.md) on several models, and keep, per stage, the
// cheapest model that passed every run. agents.mjs write then puts that model in the stage's agent file (model: ...).
//   node tools/sweep.mjs --models opus,sonnet,haiku [--runs 3] [--only make,script]   says how many calls it would make; runs nothing
//   node tools/sweep.mjs ... --yes                  runs them (tools/behave.mjs pressure per model, on the maker's plan), then decides
//   node tools/sweep.mjs --from <folder>             decides from saved runs (sweep-<model>.json files), no calls
//   [--sheet evals/pressure.md]                     the stage tests counted (default: the repo's pressure sheet)
//   [--to scripts/models.json]                    where the choice is written (default: the skill's scripts/models.json)
// Cheapest is by the model's price tier (haiku, then sonnet, then opus). A stage no model passed every time gets the heavy/light
// default of agents.mjs write instead, and is listed: its rules need work, not a bigger model. Fixed cases, several runs, the pass rate against cost: the
// method of anthropics/claude-cookbooks (MIT), its cost and model-choice recipes; this code is our own.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TIER = ['haiku', 'sonnet', 'opus'];
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true) };
const fail = m => { console.error(m); process.exit(1) };

export function choose(runs) { // runs: [{model, tests:[{id, passed, runs}]}] -> {stage: model}, and the stages none passed
  const stages = [...new Set(runs.flatMap(r => r.tests.filter(t => (t.sheet || 'pressure') === 'pressure').map(t => t.id)))], pick = {}, none = [], table = [];
  for (const s of stages) {
    const row = {}; for (const r of runs) { const ts = r.tests.filter(t => t.id === s); if (ts.length) row[r.model] = { passed: ts.reduce((n, t) => n + t.passed, 0), runs: ts.reduce((n, t) => n + t.runs, 0) } }
    const best = TIER.find(m => row[m] && row[m].runs > 0 && row[m].passed === row[m].runs);
    if (best) pick[s] = best; else none.push(s); table.push({ stage: s, row, best });
  }
  return { pick, none, table };
}

const models = String(opt('models', 'opus,sonnet,haiku')).split(',').map(s => s.trim()).filter(Boolean), runsN = +opt('runs', 3), only = opt('only', '');
const from = opt('from', ''), to = path.resolve(typeof opt('to', '') === 'string' && opt('to', '') ? opt('to') : path.join(root, 'plugin/skills/odysseus/scripts/models.json'));
if (models.some(m => !TIER.includes(m))) fail(`--models takes ${TIER.join(', ')}`);
let dir = typeof from === 'string' && from ? path.resolve(from) : '';
if (!dir) {
  const sheet = typeof opt('sheet', '') === 'string' && opt('sheet', '') ? path.resolve(opt('sheet')) : path.join(root, 'evals/pressure.md');
  if (!fs.existsSync(sheet)) fail(`No pressure sheet at ${sheet}: run the sweep from a full clone of the repo, or pass --sheet <file>`);
  const stages = fs.readFileSync(sheet, 'utf8').split('\n').filter(l => /^## /.test(l)).map(l => l.slice(3).split(':')[0].trim()).filter(s => !only || String(only).split(',').includes(s));
  const calls = models.length * stages.length * runsN * 2;
  if (!opt('yes', false)) { console.log(`A sweep of ${stages.length} stage tests x ${models.length} models x ${runsN} runs is about ${calls} calls on the maker's plan (one answer and one grade each). Say the number to the maker; on their yes add --yes.`); process.exit(0) }
  dir = path.join(root, 'evals/results'); fs.mkdirSync(dir, { recursive: true });
  for (const m of TIER) fs.rmSync(path.join(dir, `sweep-${m}.json`), { force: true }); // only this sweep's runs are read
  for (const m of models) { const q = spawnSync(process.execPath, [path.join(root, 'tools/behave.mjs'), 'pressure', '--model', m, '--runs', String(runsN), ...(only ? ['--only', String(only)] : []), '--out', path.join(dir, `sweep-${m}.json`)], { stdio: 'inherit' }); if (q.error) fail('behave.mjs could not run: ' + q.error.message) }
}
const runs = fs.readdirSync(dir).filter(f => /^sweep-(haiku|sonnet|opus)\.json$/.test(f)).map(f => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')));
if (!runs.length) fail(`no sweep-<model>.json files in ${dir}`);
const { pick, none, table } = choose(runs);
console.log(table.map(t => `${t.stage.padEnd(10)} ${TIER.filter(m => t.row[m]).map(m => `${m} ${t.row[m].passed}/${t.row[m].runs}`).join('   ')}   -> ${t.best || 'none passed every run: fix the rules, keep the host model'}`).join('\n'));
let old = {}; try { old = JSON.parse(fs.readFileSync(to, 'utf8')) } catch { }
fs.mkdirSync(path.dirname(to), { recursive: true });
const stages = { ...(old.stages || {}), ...pick }; for (const s of none) delete stages[s]; // no model passed: the heavy/light default, not an old pick
fs.writeFileSync(to, JSON.stringify({ about: 'Per stage, the cheapest model that passed every pressure run (tools/sweep.mjs). agents.mjs write reads it.', date: new Date().toISOString().slice(0, 10), stages }, null, 2) + '\n');
console.log(`\nWrote ${to}.${none.length ? ` No model passed every run for: ${none.join(', ')}.` : ''} Then: node plugin/skills/odysseus/scripts/agents.mjs write plugin/agents`);
