// The studio's own test: every agent's row, card and hand-off on its normal entry point (agents.mjs brief / gate / go, spend.mjs),
// each with a planted fault, then one brief run twice to a real delivery. Run by agents.mjs test (all of it) and agents.mjs coverage (--rows-only).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';

import { checkCoverage, agentFolder, checkOriginal, rows, handoff } from './studio.mjs';

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-'));
process.env.ODYSSEUS_BRAIN = path.join(temp, 'memory');
// Athena's engine is its own theme. Here its contract stands in for it: "film <project>" exits 0 with the engine's line only when a
// review of that exact file is on record, and refuses the old test-only "judge" as the engine does. A real engine, when the caller
// set ODYSSEUS_ATHENA, is called at the end.
const realEngine = process.env.ODYSSEUS_ATHENA && fs.existsSync(process.env.ODYSSEUS_ATHENA) ? process.env.ODYSSEUS_ATHENA : '';
const stub = path.join(temp, 'athena-stub.mjs');
fs.writeFileSync(stub, `import fs from 'node:fs'; import path from 'node:path'; import { createHash } from 'node:crypto';
const [cmd, d] = process.argv.slice(2);
if (cmd !== 'film') { console.error('Legacy scoring is test-only. Use brief T2 and check T2 with independent readers.'); process.exit(2); }
const out = path.join(d, 'out'), film = fs.readdirSync(out).filter(f => /\\.mp4$/.test(f)).map(f => path.join(out, f)).sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)[0];
const sha = createHash('sha256').update(fs.readFileSync(film)).digest('hex'), note = path.join(d, 'stub-review.json');
if (!fs.existsSync(note) || JSON.parse(fs.readFileSync(note, 'utf8')).sha256 !== sha) { console.error('Missing athena timecoded picture and sound review for ' + sha.slice(0, 12)); process.exit(2); }
console.log('Athena reviewed picture and audio on 1 copies. Owner approval is separate.');
`);
process.env.ODYSSEUS_ATHENA = stub;
const run = (script, args, status = 0, env = {}) => {
  const r = spawnSync(process.execPath, [path.join(import.meta.dirname, script + '.mjs'), ...args], { cwd: temp, encoding: 'utf8', env: { ...process.env, ...env }, maxBuffer: 64 * 1024 * 1024 });
  assert.equal(r.status, status, script + ' ' + args.join(' ') + '\n' + (r.stdout + r.stderr).slice(-1500));
  return r.stdout + r.stderr;
};
const make = title => run('project', ['new', title, '--in', temp]).match(/^Made (.+)$/m)[1];
const ff = (...args) => { const r = spawnSync('ffmpeg', ['-nostdin', '-v', 'error', '-y', ...args], { maxBuffer: 64 * 1024 * 1024 }); assert.equal(r.status, 0, String(r.stderr)); return r.stdout; };
const sha256 = file => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const json = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const sealed = file => { const { digest, ...data } = json(file); assert.equal(createHash('sha256').update(JSON.stringify(data)).digest('hex'), digest, file); return data; };

// ---- every agent has a card, a test and a row; one without is refused
const c = make('Crew cover'), cards = agentFolder(c);
checkCoverage(rows, cards);
for (const [key, r] of Object.entries(rows)) if (r.original) {
  const text = fs.readFileSync(path.join(cards, 'style-' + key + '.md'), 'utf8').replaceAll('\r', '');
  checkOriginal(key, text);
  assert.throws(() => checkOriginal(key, 'name: style-' + key + '\n1. agents.mjs brief ' + key + '\n2. placeholder'), /missing/);
  assert.throws(() => checkOriginal(key, text.replaceAll('agents.mjs brief', 'missing')), /missing/);
}
for (const key of ['ghost', 'agamemnon', 'athena', 'megamind']) {
  const copy = { ...rows };
  delete copy[key];
  assert.throws(() => checkCoverage(copy, cards), /row/);
  for (const field of ['card', 'test']) assert.throws(() => checkCoverage({ ...rows, [key]: { ...rows[key], [field]: '' } }, cards), new RegExp(field));
}

// ---- every original agent on its normal entry point, in a real project: the brief itself must save the receipt and the run-log line
run('project', ['road', c, '--add', 'finance,crew,locations,schedule,deliver']); // the film-set stages are cast only when a road adds them
fs.writeFileSync(path.join(c, 'script.txt'), 'SAY: "We never sang that song again." She sings the chorus once, quietly, then a fight: one punch, a fall. They dance in step. Smoke and fire.\nWHO: Mara\n');
{ // the look gate is never skipped, so the maker's brief is reached the normal way: one test still beside a reference, and the yes
  const still = path.join(c, 'still.png'), ref = path.join(c, 'ref.png');
  ff('-f', 'lavfi', '-i', 'testsrc2=size=320x180', '-frames:v', '1', still); ff('-f', 'lavfi', '-i', 'testsrc=size=320x180', '-frames:v', '1', ref);
  run('lookgate', ['test', c, still, '--beside', ref]); run('lookgate', ['approve', c]);
}
{ // package, deliver and publish build on the finished film: their briefs wait for a delivered movie that Athena's engine reviewed
  const film = path.join(c, 'out', 'film.mp4');
  assert.match(run('agents', ['brief', 'package', c, '--force'], 2), /Athena needs a delivered movie/);
  fs.mkdirSync(path.dirname(film), { recursive: true });
  ff('-f', 'lavfi', '-i', 'testsrc2=size=96x64:rate=5', '-f', 'lavfi', '-i', 'sine=frequency=440', '-t', '1', film);
  fs.writeFileSync(path.join(c, 'stub-review.json'), JSON.stringify({ sha256: sha256(film) }));
}
const entry = key => key === 'critic' || key === 'watchdog' ? ['brief', key, 'edit', c] : ['brief', key, c, '--force'];
const receiptOf = key => path.join(c, 'studio/handoffs', key + '.json');
for (const [key, r] of Object.entries(rows)) if (r.original) {
  assert.ok(!fs.existsSync(receiptOf(key)), key + ' has a receipt before its brief');
  run('agents', entry(key), 0, { CLAUDE_CODE_SESSION_ID: 'cover-' + key });
  const saved = sealed(receiptOf(key)); // written by the live brief, never by this test
  assert.deepEqual(saved, { inputs: r.inputs, output: r.output, handoff: r.handoff });
  assert.ok(fs.readFileSync(path.join(c, 'studio/run.log'), 'utf8').split('\n').some(l => l.includes(' ' + r.name + ' brief studio/handoffs/' + key + '.json ')), key + ' has no run-log line');
  const good = fs.readFileSync(receiptOf(key), 'utf8');
  fs.writeFileSync(receiptOf(key), JSON.stringify({ ...json(receiptOf(key)), output: 'wrong.md' }));
  assert.throws(() => handoff(key, c, r), /changed/);
  if (['purpose', 'finish', 'critic', 'watchdog', 'director'].includes(key)) assert.match(run('agents', entry(key), 2, { CLAUDE_CODE_SESSION_ID: 'cover-' + key }), /changed outside the workflow/);
  fs.writeFileSync(receiptOf(key), good);
  assert.throws(() => handoff(key, c, { ...r, output: 'wrong.md' }), /handoff/);
  console.log('PASS + FAULT ' + key);
}
// a stage's row names what the stage really hands in: the live brief compared it with project.mjs above; a drifted list is refused
assert.equal(rows.finish.output, 'out/');
assert.throws(() => handoff('finish', c, rows.finish, ['departments/finish.md']), /hand-in list/);
if (process.argv.includes('--rows-only')) process.exit(0);

// ---- Mentes and Agamemnon
const d = make('Studio proof');
const agents = (...args) => run('agents', args);
const read = file => fs.readFileSync(path.join(d, file), 'utf8');
const write = (file, data) => fs.writeFileSync(path.join(d, file), JSON.stringify(data));
const log = () => read('studio/run.log');
agents('go', d);
assert.match(log(), /Mentes.*Agamemnon/s);
const plan = sealed(path.join(d, 'studio/plan.json'));
assert.deepEqual(plan.road[0], 'purpose');
assert.equal(plan.tokens, 0);
assert.deepEqual(plan.schedule.flatMap(day => day.stages), plan.road);
assert.ok(plan.schedule.every(day => day.date === null), 'Agamemnon set a date the maker never gave');
for (const file of ['limits', 'plan']) {
  const f = 'studio/' + file + '.json', original = read(f);
  write(f, { spend: 'unlimited' });
  assert.match(run('agents', ['brief', 'purpose', d], 2), /changed/);
  fs.writeFileSync(path.join(d, f), original);
}
// Mentes has the last word on budget: the paid-call preflight holds to the lower of the maker's cap and the limit Mentes set
const pj = json(path.join(d, 'project.json'));
const checked = path.join(process.env.ODYSSEUS_BRAIN, 'spend-checked.json');
pj.caps = { credits: 10 }; pj.mentes = { caps: { credits: 2 } };
write('project.json', pj);
assert.match(run('spend', [d, '--check', '3'], 2), /Over the cap.*the cap is 2 \(the limit Mentes set; the maker's cap is 10\)/);
assert.ok(!fs.existsSync(checked), 'a refused spend left a spend-check receipt');
assert.match(run('spend', [d, '--check', '2']), /brings it to 2 of 2/);
assert.equal(json(checked).amount, 2);
agents('go', d);
assert.equal(sealed(path.join(d, 'studio/limits.json')).caps.credits, 2);
console.log('PASS + FAULT ghost');
console.log('PASS + FAULT agamemnon');
delete pj.mentes; delete pj.caps;
write('project.json', pj);

// ---- one brief, run twice, each to a real delivery through the normal tools: export.mjs, delivercheck.mjs (the spec check), qc.mjs,
// the finish stage's own check, then the finish gate, where Athena is asked
const movie = path.join(d, 'out', 'shorts.mp4');
// the maker's yes at the gate. Forced, and logged in watchdog/overrides.md: the watchdog's own review wants a whole film (script, board, a voice), which this two-second bench is not
const yes1 = () => run('agents', ['gate', 'finish', d, '--approve', '--force', '--because', 'bench: the finish stage passes its own check; the watchdog review needs a whole film']);
const gate = (status = 0, env) => run('agents', ['gate', 'finish', d], status, env);
assert.match(gate(2), /Athena needs a delivered movie/);
const deliver = (brief, version) => {
  const x = Number(brief.match(/Opening marker left margin (\d+) px/)?.[1] ?? -80), raw = path.join(d, 'make', 'bench-' + version + '.mp4');
  fs.mkdirSync(path.dirname(raw), { recursive: true });
  ff('-f', 'lavfi', '-i', 'color=black:s=1080x1920:r=30,drawbox=x=' + x + ':y=240:w=200:h=200:c=white:t=fill',
    '-f', 'lavfi', '-i', 'aevalsrc=0.05*sin(2*PI*220*t)+0.5*sin(2*PI*880*t)*lt(mod(t\\,0.5)\\,0.06):s=48000', '-t', '2', '-ac', '2', raw);
  run('export', [raw, path.join(d, 'out'), '--for', 'shorts']);
  const spec = run('delivercheck', [movie, '--size', '1080x1920', '--fps', '30', '--seconds', '2', '--lufs', '-14']);
  assert.match(spec, /DELIVERY PASS/);
  assert.match(run('qc', [movie, '--project', d]), /RESULT: PASS/);
  assert.equal(JSON.parse(run('project', ['stage', 'finish', d])).stage.state, 'done');
  console.log('Delivery ' + version + ': ' + spec.trim().split(/\r?\n/).at(-1).replace(/:.*/, '') + ', finish stage done, ' + sha256(movie).slice(0, 12));
  return ff('-i', movie, '-frames:v', '1', '-pix_fmt', 'gray', '-f', 'rawvideo', '-').filter(b => b > 200).length;
};
const near = (got, want) => assert.ok(Math.abs(got - want) <= want * 0.03, got + ' is not about ' + want);
const first = agents('brief', 'purpose', d);
const before = deliver(first, 1);
near(before, 24000);
// Athena at the normal finish gate: no engine, no review, then a review of this exact file
assert.match(gate(2, { ODYSSEUS_ATHENA: '' }), /Athena needs her engine/);
assert.match(gate(2), /Athena has not watched and heard this export: Missing athena timecoded picture and sound review/);
const review = () => write('stub-review.json', { sha256: sha256(movie) }); // stands in for the engine's prepare, note and signed decision
review();
assert.match(agents('review', d), /Athena, advice only, never the maker.s approval: Athena reviewed picture and audio/);
assert.ok(!json(path.join(d, 'project.json')).approved?.finish, 'Athena approved for the maker');
const handed = yes1();
assert.doesNotMatch(handed, /Athena (needs|has not)/);
assert.match(handed, /Athena reviewed picture and audio[^]*finish approved/);
assert.match(log(), /Athena finish studio\/taste\.json \S+ "Athena reviewed picture and audio on 1 copies/);
const tasted = sealed(path.join(d, 'studio/taste.json'));
assert.deepEqual(tasted.reviews, [{ file: 'shorts.mp4', hash: sha256(movie), sound: 'heard' }]);
// the hand-in on record is the real export, by name and hash, never a route to a department sheet
const handins = () => sealed(path.join(d, 'studio/handins/finish.json')).files.filter(f => f.file === 'out/shorts.mp4');
assert.deepEqual(handins(), [{ file: 'out/shorts.mp4', sha256: sha256(movie) }]);
assert.equal(json(path.join(d, 'project.json')).approved.finish, new Date().toISOString().slice(0, 10)); // the maker's own yes, never Athena's
const run1 = sha256(movie);

// ---- Megamind: the named lesson reaches the second run's brief, a waiting one does not, and the second delivery beats the first
const B = await import('./brain-store.js'), db = await B.open();
agents('lesson', d, '--note', 'Keep the opening hand in view. Opening marker left margin 80 px');
B.propose(db, 'Unverified shortcut', 'bench');
db.prepare("UPDATE lessons SET status='approved' WHERE text LIKE 'Keep%'").run();
const brief = agents('brief', 'purpose', d);
assert.match(brief, /Keep the opening hand/);
assert.doesNotMatch(brief, /Unverified shortcut/);
const after = deliver(brief, 2);
near(after, 40000);
assert.ok(after > before * 1.5 && sha256(movie) !== run1);
agents('lesson', d, '--note', 'Keep the opening hand in view improved visible marker area from ' + before + ' to ' + after + ' pixels');
assert.match(log(), /Megamind.*purpose/);
agents('lesson', d, '--note', 'Leave room around the wrist');
assert.ok(B.lessons(db, 'proposed').some(l => l.text === 'Leave room around the wrist'));
console.log('PASS + FAULT megamind');
// the second delivery is a new file: the first review does not cover it
assert.match(gate(2), /Athena has not watched and heard this export/);
review();
assert.match(yes1(), /Athena reviewed picture and audio[^]*finish approved/);
assert.deepEqual(handins(), [{ file: 'out/shorts.mp4', sha256: sha256(movie) }]);

// ---- A blind critic must not receive the owner's studio notes; tokens, credits, the date and Mentes's notes reach the plan
Object.assign(pj, json(path.join(d, 'project.json')));
pj.notes = [{ note: 'Do not prime the critic', done: false }];
pj.caps = { credits: 10 };
pj.spend = [{ unit: 'credits', amount: 4 }];
pj.tokens = { purpose: { fresh: 11, reread: 2, out: 3 } };
write('project.json', pj);
const blind = agents('brief', 'critic', 'purpose', d);
assert.doesNotMatch(blind, /Do not prime the critic|Keep the opening hand/);
const updated = sealed(path.join(d, 'studio/plan.json'));
assert.equal(updated.tokens, 16);
assert.equal(updated.spent.credits, 4);
assert.equal(updated.caps.credits, 10);
pj.mentes = { caps: { credits: 2 }, notes: ['Keep the wide shot'] };
write('project.json', pj);
assert.match(run('agents', ['brief', 'purpose', d], 2), /Mentes.*credits/);
pj.mentes.caps.credits = 5;
pj.post = { date: '2031-03-02' };
write('project.json', pj);
assert.match(agents('brief', 'purpose', d), /Keep the wide shot/);
const daily = sealed(path.join(d, 'studio/plan.json'));
assert.equal(daily.caps.credits, 5);
assert.equal(daily.schedule.at(-1).date, pj.post.date);
assert.ok(daily.schedule.length > 1);
pj.caps.credits = 2;
write('project.json', pj);
assert.match(run('agents', ['go', d], 2), /Mentes/);
pj.caps.credits = 10;
write('project.json', pj);
for (const proof of [run('agents', ['tree', 'finish', d], 2), read('studio/production.jsonl')]) {
  for (const name of ['Mentes', 'Agamemnon', 'Megamind', 'Athena', before + ' to ' + after]) assert.ok(proof.includes(name), name);
}

// ---- Athena and sound: a film silent on purpose is not blocked; a missing or empty track is, unless the maker says so; her off switch
const q = make('Quiet film'), quiet = path.join(q, 'out', 'film.mp4'), qj = json(path.join(q, 'project.json'));
const set = change => fs.writeFileSync(path.join(q, 'project.json'), JSON.stringify({ ...qj, ...change }));
const yes = (status = 0) => run('agents', ['gate', 'finish', q, '--approve', '--force', '--because', 'bench'], status);
fs.mkdirSync(path.dirname(quiet), { recursive: true });
ff('-f', 'lavfi', '-i', 'testsrc2=size=96x64:rate=5', '-t', '1', quiet); // picture only
assert.match(yes(2), /Athena needs sound to judge: film\.mp4 has no sound track.*"silent": true/s);
set({ silent: true });
assert.match(yes(), /silent on purpose.*finish approved/s);
assert.match(fs.readFileSync(path.join(q, 'studio/run.log'), 'utf8'), /Athena finish studio\/taste\.json \S+ "silent on purpose: not sent to the engine/);
ff('-f', 'lavfi', '-i', 'testsrc2=size=96x64:rate=5', '-f', 'lavfi', '-i', 'anullsrc', '-t', '1', quiet); // a track with nothing in it
set({});
assert.match(yes(2), /the sound track of film\.mp4 has nothing to hear/);
set({ athena: { off: '' } });
assert.match(yes(2), /nothing to hear/);
set({ athena: { off: 'a client film, judged by the client' } });
assert.match(yes(), /Athena is switched off for this project by the maker \(a client film, judged by the client\)/);
assert.match(fs.readFileSync(path.join(q, 'studio/run.log'), 'utf8'), /Athena finish studio\/taste\.json \S+ "off by the maker: a client film/);
console.log('PASS + FAULT athena');
console.log('Bench evidence', d);

// ---- a skill installed alone (no plugin/agents beside it) makes its own cards; a missing or failing test file is refused;
// and with the live hand-off call taken out of agents.mjs, coverage goes red
const standalone = path.join(temp, 'skill alone', 'odysseus', 'scripts');
fs.mkdirSync(standalone, { recursive: true });
for (const name of fs.readdirSync(import.meta.dirname)) {
  if (/\.(mjs|js|json)$/.test(name)) fs.copyFileSync(path.join(import.meta.dirname, name), path.join(standalone, name));
}
const alone = cmd => spawnSync(process.execPath, [path.join(standalone, 'agents.mjs'), cmd], { cwd: temp, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const isolated = alone('coverage');
assert.equal(isolated.status, 0, (isolated.stdout + isolated.stderr).slice(-1500));
{
  const file = path.join(standalone, 'agents.mjs'), source = fs.readFileSync(file, 'utf8'), call = /^\s*handoff\(role,s\.folder,.*\n/m;
  assert.match(source, call);
  fs.writeFileSync(file, source.replace(call, ''));
  const cut = alone('coverage');
  assert.notEqual(cut.status, 0, 'coverage stayed green with the live hand-off removed');
  assert.match(cut.stdout + cut.stderr, /has a receipt before its brief|ENOENT.*handoffs/);
  fs.writeFileSync(file, source);
}
for (const [source, code] of [['// empty', 2], ['process.exitCode=1', 1]]) {
  fs.writeFileSync(path.join(standalone, 'studio-test.mjs'), source);
  for (const cmd of ['test', 'coverage']) {
    const result = alone(cmd);
    assert.equal(result.status, code, result.stdout + result.stderr);
  }
}
// ---- the README's own install paths (~/.claude/skills, ~/.agents/skills, ~/.config/opencode/skills): the skill sits under a folder
// named "skills" with no plugin beside it. The folder next to "skills" is then the maker's own, never ours: with none there, with only
// the maker's own agent in it, or with an older release's cards in it, every command still runs on the project's own cards and
// leaves that folder alone. A real plugin (its manifest beside "skills") is still held to its shipped cards.
{ // installPaths
  const install = (root, ...at) => {
    const scripts = path.join(temp, root, ...at, 'skills', 'odysseus', 'scripts');
    fs.mkdirSync(scripts, { recursive: true });
    for (const name of fs.readdirSync(import.meta.dirname)) if (/\.(mjs|js|json)$/.test(name)) fs.copyFileSync(path.join(import.meta.dirname, name), path.join(scripts, name));
    return (args, status = 0) => {
      const r = spawnSync(process.execPath, [path.join(scripts, 'agents.mjs'), ...args], { cwd: temp, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
      assert.equal(r.status, status, root + ': agents ' + args.join(' ') + '\n' + (r.stdout + r.stderr).slice(-1500));
      return r.stdout + r.stderr;
    };
  };
  const sets = p => fs.existsSync(path.join(p, 'studio/agents')) ? fs.readdirSync(path.join(p, 'studio/agents')).filter(x => !/-/.test(x)) : []; // one finished set of cards per skill version
  const ownCards = p => sets(p).length > 0;
  // 1. no agents folder at all
  const bare = install('home bare', '.claude'), p1 = make('Install bare');
  bare(['go', p1]); bare(['brief', 'purpose', p1]);
  assert.ok(ownCards(p1), 'no cards made for the project');
  assert.ok(!fs.existsSync(path.join(temp, 'home bare', '.claude', 'agents')), 'the skill wrote into the folder beside "skills"');
  // 2. the maker's own agent lives beside "skills"
  const mine = path.join(temp, 'home own', '.agents', 'agents');
  fs.mkdirSync(mine, { recursive: true }); fs.writeFileSync(path.join(mine, 'my-agent.md'), 'mine');
  const own = install('home own', '.agents'), p2 = make('Install own');
  own(['go', p2]);
  assert.deepEqual(fs.readdirSync(mine), ['my-agent.md']);
  // 3. an older release's cards live beside "skills"
  const old = install('home old', '.config', 'opencode'), released = path.join(temp, 'home old', '.config', 'opencode', 'agents'), p3 = make('Install old');
  old(['write', released]);
  const stale = path.join(released, 'style-ghost.md');
  fs.writeFileSync(stale, 'name: style-ghost\nan older release');
  old(['brief', 'purpose', p3]);
  assert.equal(fs.readFileSync(stale, 'utf8'), 'name: style-ghost\nan older release');
  // 4. the skill was updated after the project was made: a new set of cards is made beside the old one, never a stop
  const [before] = sets(p3), oldSkill = path.join(temp, 'home old', '.config', 'opencode', 'skills', 'odysseus', 'scripts', 'agents.mjs');
  fs.writeFileSync(path.join(p3, 'studio/agents', before, 'style-ghost.md'), 'name: style-ghost\nan older release');
  fs.appendFileSync(oldSkill, '\n// a later release\n');
  old(['go', p3]);
  assert.equal(sets(p3).length, 2);
  checkCoverage(rows, path.join(p3, 'studio/agents', sets(p3).find(x => x !== before)));
  // 5. a real plugin: its own cards are used, nothing is made in the project, and a stale shipped card is still refused
  const plug = install('plug'), shipped = path.join(temp, 'plug', 'agents'), p5 = make('Install plugin');
  fs.mkdirSync(path.join(temp, 'plug', '.claude-plugin'), { recursive: true });
  fs.writeFileSync(path.join(temp, 'plug', '.claude-plugin', 'plugin.json'), '{"name":"odysseus"}');
  plug(['write', shipped]);
  plug(['go', p5]);
  assert.ok(!ownCards(p5), 'a real plugin made project cards');
  fs.writeFileSync(path.join(shipped, 'style-ghost.md'), 'name: style-ghost\nstale');
  assert.match(plug(['go', p5], 2), /ghost missing or stale card/);
  console.log('PASS + FAULT install paths');
}
const { spawn } = await import('node:child_process');
for (let i = 0; i < 3; i++) {
  const project = make('race film ' + i);
  fs.writeFileSync(path.join(project, 'script.txt'), 'SAY: "We never sang that song again." She sings the chorus once, quietly.\n');
  await Promise.all([['brief', 'voice'], ['brief', 'song'], ['team', 'sound']].map(([cmd, k]) => new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(standalone, 'agents.mjs'), cmd, k, project], { cwd: temp, env: { ...process.env, CLAUDE_CODE_SESSION_ID: k } });
    let err = '';
    child.stdout.resume();
    child.stderr.on('data', chunk => err += chunk);
    child.on('close', code => code === 0 ? resolve() : reject(Error(k + ': ' + err)));
  })));
  const p = json(path.join(project, 'project.json'));
  assert.ok(p.deptWork?.voice && p.deptWork?.song && p.team?.sound);
  assert.ok(!fs.existsSync(path.join(project, 'project.json.lock')));
}

// ---- the real engine, when the caller connected one: the same gate reaches its supported "film" command, never the test-only "judge"
if (realEngine) {
  const said = gate(2, { ODYSSEUS_ATHENA: realEngine });
  assert.match(said, /Athena has not watched and heard this export: /);
  assert.doesNotMatch(said, /Legacy scoring|Use brief T2 PROJECT/);
  console.log('Real Athena engine reached: ' + said.match(/Athena has not watched and heard this export: (.*)/)[1]);
} else console.log('Real Athena engine not connected (ODYSSEUS_ATHENA unset): her contract was proven on the stand-in only');

console.log('Studio integration passed');
