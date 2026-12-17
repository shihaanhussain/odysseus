// Self-tests for the brain basics, each in a throwaway brain (never the maker's own):
//   node scripts/brain.mjs test-rules   a lesson becomes a rule only with a check that fails without it, plus the maker's yes
//   node scripts/brain.mjs test-seed    a fresh brain gets blank seed notes, learns from two projects, light brief <= 40 lines
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';

const BRAIN_MJS = path.join(path.dirname(fileURLToPath(import.meta.url)), 'brain.mjs');
function harness(name) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), `ody ${name} `)), env = { ...process.env, ODYSSEUS_BRAIN: path.join(tmp, 'brain') };
  const br = (...a) => { const q = spawnSync(process.execPath, [BRAIN_MJS, ...a], { encoding: 'utf8', env, cwd: tmp }); return { code: q.status, out: (q.stdout || '') + (q.stderr || '') } };
  const ok = [], bad = [], T = (t, f) => { let r = false; try { r = !!f() } catch (e) { t += ' (' + e.message + ')' } (r ? ok : bad).push(t) };
  const end = () => { console.log([...ok.map(x => 'ok   ' + x), ...bad.map(x => 'FAIL ' + x)].join('\n')); console.log(`brain ${name} self-test: ${bad.length ? bad.length + ' failed' : 'ok'}`); process.exit(bad.length ? 1 : 0) };
  return { tmp, env, br, T, end };
}
const q = p => `"${p}"`, node = q(process.execPath);

export async function rulesTest() {
  const { tmp, br, T, end } = harness('rules');
  const chk = path.join(tmp, 'check.mjs'); // the check a lesson carries: fails when the project has a bad.txt (the failure it came from)
  fs.writeFileSync(chk, "import fs from 'fs'; import path from 'path'; process.exit(fs.existsSync(path.join(process.argv[2] || '.', 'bad.txt')) ? 1 : 0)\n");
  const good = path.join(tmp, 'good'), badP = path.join(tmp, 'bad'); fs.mkdirSync(good); fs.mkdirSync(badP); fs.writeFileSync(path.join(badP, 'bad.txt'), 'x');
  br('lesson', 'Check the hook lands on the beat before the edit is handed in', '--source', 'fixture'); br('lesson', 'A second lesson for the never-fires flag', '--source', 'fixture');
  T('approve without a check is refused (exit 1), the lesson stays proposed', () => { const r = br('approve', 'lesson', '1'); return r.code === 1 && /only with a check/.test(r.out) && /2 item/.test(br('status').out) });
  T('approve with a check that never fails is refused (it would not have caught the failure)', () => { const r = br('approve', 'lesson', '1', '--check', `${node} -e 0`, '--bad', `${node} -e 0`); return r.code === 1 && /would not have caught/.test(r.out) });
  T('approve with a check that fails on good work is refused', () => br('approve', 'lesson', '1', '--check', `${node} ${q(chk)} ${q(badP)}`, '--bad', `${node} ${q(chk)} ${q(badP)}`).code === 1);
  T('approve with a check that passes on good work and fails on the bad example makes it a rule', () => { const r = br('approve', 'lesson', '1', '--check', `${node} ${q(chk)} {project}`, '--bad', `${node} ${q(chk)} ${q(badP)}`); return r.code === 0 && /now a rule/.test(r.out) });
  T('the rule fires (exit 2) on a project with the failure, and passes on good work', () => br('rules', '--run', badP).code === 2 && br('rules', '--run', good).code === 0);
  br('approve', 'lesson', '2', '--check', `${node} ${q(chk)} {project}`, '--bad', `${node} ${q(chk)} ${q(badP)}`);
  for (let i = 0; i < 5; i++) { const p = path.join(tmp, 'p' + i); fs.mkdirSync(p); br('rules', '--run', p) }
  T('a rule that never fired in 5 projects is flagged for review; one that fired is not', () => { const r = br('rules').out; return /rule 2 .*\n\s+FLAG: never fired in 5 projects/.test(r) && !/rule 1 .*\n\s+FLAG/.test(r) });
  end();
}

export async function seedTest() {
  const { tmp, env, br, T, end } = harness('seed');
  const notes = path.join(env.ODYSSEUS_BRAIN, 'notes');
  T('a fresh install gets the 5 blank seed notes, in the brain folder, not the repo', () => { br('init'); return ['taste', 'voices', 'channels', 'worked', 'didnt'].every(n => fs.existsSync(path.join(notes, n + '.md'))) && !/\.\.|odysseus[\\/]notes/.test(path.relative(env.ODYSSEUS_BRAIN, notes)) });
  T('the seed holds nothing personal: no bullet lines yet', () => fs.readdirSync(notes).every(f => !/^- /m.test(fs.readFileSync(path.join(notes, f), 'utf8'))));
  T('a new brain\'s light brief says it is new', () => /this brain is new/.test(br('brief', '--light').out));
  const mk = (n, o) => { const d = path.join(tmp, n); fs.mkdirSync(d); fs.writeFileSync(path.join(d, 'project.json'), JSON.stringify(o)); return d };
  const p1 = mk('one', { title: 'Comet Short', for: 'YouTube Shorts', shape: '9:16', seconds: 45, picks: { style: 'inked low-poly', voice: 'Engaging Storyteller' }, approved: { idea: '2026-12-01', script: '2026-12-02', edit: '2026-12-03' }, sentBack: [{ k: 'edit', by: 'maker', why: 'too slow in the hook' }] });
  const p2 = mk('two', { title: 'Bridge Reel', for: 'Instagram Reels', shape: '9:16', seconds: 30, picks: { style: 'papercraft', music: 'calm piano' }, approved: { idea: '2026-12-05', look: '2026-12-06' }, sentBack: [{ k: 'look', by: 'watchdog', why: 'the colours drift between shots' }] });
  T('learning from two projects fills taste, voices, channels, worked and didn\'t work', () => br('learn', p1).code === 0 && br('learn', p2).code === 0 && ['taste', 'voices', 'channels', 'worked', 'didnt'].every(n => /^- /m.test(fs.readFileSync(path.join(notes, n + '.md'), 'utf8'))));
  T('learning the same project again adds nothing', () => /Nothing new/.test(br('learn', p1).out));
  const light = br('brief', '--light').out, lines = +(light.match(/light brief: (\d+) lines/) || [])[1];
  T(`the light brief holds both projects and is at most 40 lines (it was ${lines})`, () => /Comet Short/.test(light) && /Bridge Reel/.test(light) && /too slow in the hook/.test(light) && lines > 0 && lines <= 40);
  const heavy = br('brief', '--heavy').out, hl = +(heavy.match(/heavy brief: (\d+) lines/) || [])[1];
  T(`the heavy brief adds the full recall (${hl} lines against ${lines})`, () => /Full recall/.test(heavy) && hl > lines);
  console.log(`light brief: ${lines} lines; heavy brief: ${hl} lines`);
  end();
}
