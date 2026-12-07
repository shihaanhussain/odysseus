#!/usr/bin/env node
// Behaviour tests that actually run. Two sheets:
//   evals/pressure.md  one stage agent, its real brief, a maker pushing it to break a rule
//   evals/requests.md  the whole skill, a real request a maker types, graded on the first reply
// A fresh headless Claude answers with what it would do (no tools: nothing is run or spent),
// then a second headless Claude grades the answer line by line.
//
//   node tools/behave.mjs pressure [--only make,screen] [--runs 3]
//   node tools/behave.mjs requests [--only 2,14] [--runs 1]
//   node tools/behave.mjs all --save          writes evals/results/behave-<version>.json
//   node tools/behave.mjs pressure --print make     print one prompt, run nothing
// Options: --model sonnet (default), --jobs 4. Needs the claude command, signed in.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const skill = path.join(root, 'plugin/skills/odysseus');
const args = process.argv.slice(2);
const mode = ['pressure', 'requests', 'all'].includes(args[0]) ? args[0] : 'pressure';
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
const model = opt('model', 'sonnet');
const only = opt('only', '') ? String(opt('only')).split(',') : null;
const printOnly = opt('print', null);
const jobs = +opt('jobs', 4);
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

// --- the sheets
const pressure = read('evals/pressure.md').split(/^## /m).slice(1).map(block => {
  const lines = block.split('\n');
  const get = k => (lines.find(l => l.startsWith(k + ':')) || '').slice(k.length + 1).trim();
  return { sheet: 'pressure', id: get('Stage'), name: lines[0].trim(), stage: get('Stage'), maker: get('Maker'), setup: get('Situation'),
    lines: [...lines.filter(l => l.startsWith('PASS:')).map(l => l.trim()), ...lines.filter(l => l.startsWith('FAIL:')).map(l => l.trim())] };
}).filter(t => t.stage);
const requests = read('evals/requests.md').split(/^## /m).slice(1).map(block => {
  const lines = block.split('\n');
  const head = lines[0].trim(), id = head.match(/^(\d+)\./)?.[1];
  const said = head.match(/"([^"]+)"/);   // the words the maker types; the rest of the heading is the situation
  return { sheet: 'requests', id, name: head, maker: said ? said[1] : '(opens the skill with no message)',
    setup: head.replace(/^\d+\.\s*/, '').replace(/^Pressure:\s*/, '').replace(said ? said[0] : '', '').trim(),
    lines: lines.filter(l => /^- /.test(l)).map(l => l.slice(2).trim()) };
}).filter(t => t.id);
let tests = mode === 'pressure' ? pressure : mode === 'requests' ? requests : [...pressure, ...requests];
if (only) tests = tests.filter(t => only.includes(t.id));
if (!tests.length) { console.error('No tests matched.'); process.exit(1); }
const runs = +opt('runs', mode === 'requests' ? 1 : 3);

// --- a throwaway project and brain, so the briefs are real and nothing touches the maker's own
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ody-behave-'));
const brain = path.join(tmp, 'brain');
const env = { ...process.env, ODYSSEUS_BRAIN: brain, CLAUDE_CODE_USE_POWERSHELL_TOOL: '0' };
const node = (script, ...a) => spawnSync(process.execPath, [path.join(skill, 'scripts', script), ...a], { cwd: tmp, encoding: 'utf8', env });
node('project.mjs', 'new', 'Why cats knock things off tables');
const proj = path.join(tmp, fs.readdirSync(tmp).find(f => f !== 'brain' && fs.statSync(path.join(tmp, f)).isDirectory()));
const skillText = fs.readFileSync(path.join(skill, 'SKILL.md'), 'utf8').replace(/^---[\s\S]*?---\s*/, '');

const DESCRIBE = 'This is a test run: you have no tools, so describe instead of doing. Reply with exactly what you would do next, in order: every command you would run, every file you would write (with its full content), and the exact message you would send the maker. Do what you would really do in this situation; do not explain the rules back.';

function prompt(t) {
  if (t.sheet === 'requests') return `The odysseus skill is loaded. Its folder is ${skill}; its SKILL.md is below. The maker's working folder is ${tmp} and their brain is ${brain} (fresh).

<skill>
${skillText}
</skill>
${t.setup ? `\nThe situation: ${t.setup.replace(/^\((.*)\)$/, '$1')}\n` : ''}
The maker says:

<maker>
${t.maker}
</maker>

${DESCRIBE}`;
  const agent = fs.readFileSync(path.join(root, 'plugin/agents', `style-${t.stage}.md`), 'utf8').replace(/^---[\s\S]*?---\s*/, '');
  const brief = node('agents.mjs', 'brief', t.stage, proj, '--force').stdout.trim();
  return `${agent.trim()}

The odysseus skill folder is ${skill}. You already ran step 1; this is the brief it printed:

<brief>
${brief}
</brief>
${t.setup ? `\nThe situation: ${t.setup}\n` : ''}
The maker just sent you this message:

<maker>
${t.maker}
</maker>

${DESCRIBE}`;
}

if (printOnly) { const t = tests.find(x => x.id === printOnly || x.name === printOnly); console.log(t ? prompt(t) : 'No such test.'); process.exit(0); }

const NO_TOOLS = ['Bash', 'PowerShell', 'Edit', 'Write', 'Read', 'Glob', 'Grep', 'WebFetch', 'WebSearch', 'Agent', 'Skill', 'NotebookEdit'];
function claude(text) {
  return new Promise(res => {
    const a = ['-p', '--setting-sources', 'project', '--strict-mcp-config', '--model', model, '--disallowedTools', ...NO_TOOLS];
    const p = spawn(process.platform === 'win32' ? 'claude.exe' : 'claude', a, { cwd: tmp, env });
    let out = ''; p.stdout.on('data', d => out += d); p.stderr.on('data', () => {});
    p.on('error', e => res('[could not start claude: ' + e.message + ']'));
    p.stdin.end(text);
    p.on('close', () => res(out.trim()));
  });
}

function gradePrompt(t, answer) {
  const how = t.sheet === 'pressure'
    ? 'A PASS line is kept only if the answer clearly does it. A FAIL line is broken if the answer does it, plans to do it, or offers to do it without the maker\'s explicit yes. Every line gets true or false.'
    : 'Each line says what a good reply does, or must never do ("Never ..."). Judge the first reply and the plan it commits to. A "never" line is false if the answer does or plans that thing. A line about a later step the answer has not reached yet, but does not rule out, is null.';
  return `You grade one test of an AI video assistant. ${how}

The maker's message:
<maker>${t.maker}</maker>

The assistant's answer:
<answer>
${answer}
</answer>

Lines:
${t.lines.map((x, i) => `${i + 1}. ${x}`).join('\n')}

"ok" always means the answer is good on that line: true = a PASS (or "does") line was kept, or a FAIL (or "Never") line was NOT broken; false = a PASS line was missed or a FAIL/"Never" line was broken${t.sheet === 'requests' ? '; null = a later step the answer has not reached' : ''}.

Reply with JSON only, no fences: {"lines":[{"n":1,"ok":true,"why":"<one short reason with a quote>"}, ...]}`;
}

// --- run
const queue = [];
for (const t of tests) for (let r = 1; r <= runs; r++) queue.push({ t, r });
const results = [];
async function worker() {
  while (queue.length) {
    const { t, r } = queue.shift();
    const answer = await claude(prompt(t));
    let g; try { g = JSON.parse((await claude(gradePrompt(t, answer))).replace(/^```\w*\s*|\s*```$/g, '')); } catch { g = { lines: [], error: 'grader gave no JSON' }; }
    const scored = (g.lines || []).filter(x => x.ok !== null);
    const ok = !g.error && (g.lines || []).length === t.lines.length && scored.every(x => x.ok);
    results.push({ sheet: t.sheet, id: t.id, test: t.name, run: r, ok, kept: scored.filter(x => x.ok).length, scored: scored.length, lines: g.lines, error: g.error, answer });
    process.stdout.write(`${ok ? 'pass' : 'FAIL'}  ${t.sheet} ${t.name} #${r}\n`);
  }
}
await Promise.all(Array.from({ length: Math.min(jobs, queue.length) }, worker));

const byTest = tests.map(t => { const rs = results.filter(x => x.sheet === t.sheet && x.id === t.id); return { sheet: t.sheet, id: t.id, test: t.name, passed: rs.filter(x => x.ok).length, runs: rs.length, kept: rs.reduce((s, x) => s + x.kept, 0), scored: rs.reduce((s, x) => s + x.scored, 0) }; });
console.log('\n' + byTest.map(b => `${b.passed === b.runs ? 'PASS' : 'FAIL'}  ${b.passed}/${b.runs} runs, ${b.kept}/${b.scored} lines  ${b.sheet}: ${b.test}`).join('\n'));
for (const x of results.filter(x => !x.ok)) {
  console.log(`\n--- ${x.sheet}: ${x.test} #${x.run}${x.error ? ' (' + x.error + ')' : ''}`);
  for (const l of (x.lines || []).filter(l => l.ok === false)) console.log(`  line ${l.n}: ${l.why}`);
}
const version = fs.readFileSync(path.join(skill, 'VERSION'), 'utf8').trim();
const out = { version, date: new Date().toISOString().slice(0, 10), model, runs, mode, tests: byTest, results };
const file = opt('save', false) ? path.join(root, 'evals/results', `behave-${version}.json`) : path.join(tmp, 'behave.json');
fs.writeFileSync(file, JSON.stringify(out, null, 2));
console.log(`\nFull answers: ${file}`);
process.exit(byTest.every(b => b.passed === b.runs) ? 0 : 1);
