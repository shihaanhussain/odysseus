// node tools/greenlight-test.mjs   the Greenlight on a made-up project: sign, one changed word, pilots, early look and asset work, the guard, the off switch.
// The maker's words come from a chat kept as the host keeps it (maker-says.mjs), so only what they typed counts. No internet, no paid call. Run by harness-test.mjs.
import { spawnSync } from 'node:child_process'; import crypto from 'node:crypto'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url';
import { fixtureSkill, say, hostLine, cleanup } from './maker-says.mjs';
const here = path.join(fixtureSkill(fileURLToPath(new URL('../plugin/skills/odysseus', import.meta.url))), 'scripts');
const { state, early, projectOf } = await import(pathToFileURL(path.join(here, 'greenlight.mjs')).href);
const pjf = d => path.join(d, 'project.json'), glf = d => path.join(d, 'greenlight.json'), readJ = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const save = (d, fn) => { const p = readJ(pjf(d)); fn(p); fs.writeFileSync(pjf(d), JSON.stringify(p, null, 2) + '\n'); return p; };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'green light ')), d = path.join(tmp, 'film'), fails = [], ok = (c, t) => { if (!c) fails.push(t); }; fs.mkdirSync(d);
process.env.ODYSSEUS_BRAIN = path.join(tmp, 'brain');
const sc = f => path.join(here, f), sh = (f, ...a) => { const q = spawnSync(process.execPath, [sc(f), ...a], { encoding: 'utf8', env: { ...process.env, CLAUDE_CODE_SESSION_ID: 'chat-g' } }); return { s: q.status, t: (q.stdout || '') + (q.stderr || '') }; };
const P = fn => save(d, fn), P2 = save, sha256Of = t => crypto.createHash('sha256').update(t).digest('hex'), me = (...a) => { const i = a.indexOf('--words'); if (i > 0) say(a[i + 1], { shown: sh('greenlight.mjs', ...a.slice(0, i)).t }); return sh('greenlight.mjs', ...a); }, PAY = ['--tool', 'test picture', '--shot', 'shot 1'], spend = (...a) => sh('spend.mjs', d, ...a, ...(a[0] === '--check' ? PAY : []));
fs.writeFileSync(pjf(d), JSON.stringify({ title: 'film', caps: { credits: 1000 } }));
{ // free first (spend.mjs): every price check below is for a shot with its free try, its price and the maker's yes on record, so only the Greenlight is on trial
  
  fs.writeFileSync(path.join(d, 'free.svg'), '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0L9 9"/></svg>'); spend('--free', 'paper sketch', '--shot', 'shot 1', '--file', 'free.svg', '--wrong', 'the lines are too rough');
  hostLine('chat-g', { type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text: spend('--ask', '140', ...PAY).t }] } }); hostLine('chat-g', { type: 'user', message: { role: 'user', content: 'yes' } }); }
// the real failure (audit, section 4): credits spent on an empty script. A paid call's price check before the Greenlight stops.
let r = spend('--check', '140'); ok(r.s === 2 && /No Greenlight yet/.test(r.t), 'a price check before the Greenlight exits 2: ' + r.s + ' ' + r.t);
ok(/project\.mjs road \S.* --skip script --why/.test(r.t) && /brief\.md/.test(r.t), 'the refusal says the way for a picture job with no script: ' + r.t);
ok(!fs.existsSync(path.join(tmp, 'brain', 'spend-checked.json')), 'a refused check leaves no pass for the guard');
r = me('sign', d, '--words', 'yes, make it'); ok(r.s === 2 && /script stage is not approved/.test(r.t), 'no Greenlight on an unapproved script: ' + r.t);
ok(/project\.mjs road \S.* --skip script --why/.test(r.t) && /brief\.md/.test(r.t), 'the sign refusal says the way for a picture job with no script: ' + r.t);
P(p => { p.approved = { script: '2026-12-21' }; }); fs.writeFileSync(path.join(d, 'script.txt'), '  \n');
r = me('sign', d, '--words', 'yes, make it'); ok(r.s === 2 && /empty or missing/.test(r.t), 'no Greenlight on an empty script: ' + r.t);
fs.writeFileSync(path.join(d, 'script.txt'), 'A lighthouse keeper counts ships.\nOne night none come.\n');
r = sh('greenlight.mjs', 'sign', d, '--words', 'the maker says go'); ok(r.s === 2 && /not a message the maker typed/.test(r.t) && !readJ(glf(d)), 'planted: words the maker never typed sign nothing: ' + r.t);
r = sh('greenlight.mjs', 'off', d, '--words', 'the maker says skip it'); ok(r.s === 2 && !readJ(pjf(d)).greenlightOff, 'planted: made-up words do not switch the gate off: ' + r.t);
r = sh('greenlight.mjs', 'pilot', d, '--mode', 'made up', '--cap', '9', '--words', 'the maker says try'); ok(r.s === 2 && !(readJ(pjf(d)).pilots || []).length, 'planted: made-up words allow no pilot: ' + r.t);
fs.writeFileSync(path.join(tmp, 'contract.json'), JSON.stringify({ channel: 'Lamps', version: 2, rules: ['One whole voice take.'] }));
r = me('sign', d); ok(r.s === 2 && /own words/.test(r.t), 'no Greenlight without the maker\'s words');
r = me('sign', d, '--words', 'yes, make it'); ok(r.s === 0 && /Greenlight signed on script\.txt/.test(r.t), 'signed: ' + r.t);
ok(readJ(glf(d)).contract?.version === 2 && /channel contract version 2/.test(r.t), 'the Greenlight copies the channel contract and says so: ' + r.t); fs.rmSync(path.join(tmp, 'contract.json'));
const g = readJ(glf(d)); ok(g.words === 'yes, make it' && g.sha256.length === 64 && g.caps.credits === 1000 && !g.when, 'greenlight.json holds the words, the hash and the caps, and no date nobody gave');
r = spend('--check', '140'); ok(r.s === 0 && /^OK/.test(r.t), 'after the Greenlight the price check passes: ' + r.t);
fs.writeFileSync(path.join(d, 'script.txt'), 'A lighthouse keeper counts ships.\r\nOne night none come.\r\n\r\n'); ok(state(d).ok, 'new line endings are not a new script');
{ // the maker sends the script back after the Greenlight (the real command): not one more paid call, though no word of script.txt changed
  r = sh('agents.mjs', 'gate', 'script', d, '--redo', 'the ending is weak'); const pr = readJ(pjf(d));
  ok(r.s === 0 && !(pr.approved || {}).script && (pr.redo || {}).script === 'the ending is weak', 'the real send-back ran: ' + r.s + ' ' + r.t);
  r = spend('--check', '100'); ok(r.s === 2 && /sent the script back/.test(r.t) && /the ending is weak/.test(r.t), 'a script the maker sent back stops the next price check: ' + r.s + ' ' + r.t);
  r = me('check', d); ok(r.s === 2 && /sent the script back/.test(r.t), 'check says so too: ' + r.t);
  const q = spawnSync(process.execPath, [sc('toolguard.mjs')], { input: JSON.stringify({ tool_name: 'mcp__magnific__images_generate', tool_input: {}, cwd: d, session_id: 'chat-g' }), encoding: 'utf8', env: { ...process.env, CLAUDE_CODE_SESSION_ID: 'chat-g' } });
  ok(/"permissionDecision":"deny"/.test(q.stdout) && /sent the script back/.test(q.stdout), 'and the guard denies the paid tool, with the price check of a minute ago still fresh: ' + q.stdout);
  P(p => { delete p.redo; delete p.approved; }); r = spend('--check', '100'); ok(r.s === 2 && /not approved/.test(r.t), 'a script stage that is not approved (no send-back note) stops it too: ' + r.t);
  P(p => { p.approved = { script: '2026-12-21' }; }); ok(state(d).ok, 'approved again with the same words, the Greenlight holds');
}
// one changed word after signing blocks the next paid call
fs.writeFileSync(path.join(d, 'script.txt'), 'A lighthouse keeper counts boats.\nOne night none come.\n');
r = spend('--check', '140'); ok(r.s === 2 && /changed after the Greenlight/.test(r.t), 'one changed word blocks the next price check: ' + r.s + ' ' + r.t);
r = me('check', d); ok(r.s === 2, 'check says so too');
// the pilot: named, capped, one per failure mode, logged
r = spend('--check', '50', '--pilot', 'voice take'); ok(r.s === 2 && /no pilot/i.test(r.t), 'a pilot nobody allowed is refused: ' + r.t);
r = me('pilot', d, '--mode', 'voice take', '--cap', '60', '--words', 'ok, go ahead'); ok(r.s === 0, 'a pilot is allowed in the maker\'s words: ' + r.t);
ok(/--check <n> --pilot "voice take"/.test(r.t) && /--add <n> --tool/.test(r.t), 'the pilot prints both lines, the check and the log: ' + r.t);
r = me('pilot', d, '--mode', 'Voice Take', '--cap', '60', '--words', 'again'); ok(r.s === 2 && /one pilot per failure mode/.test(r.t), 'a second pilot for the same failure mode is refused');
r = spend('--check', '50', '--pilot', 'voice take'); ok(r.s === 0 && /pilot/i.test(r.t), 'a pilot spends without the Greenlight, under its cap: ' + r.t);
r = spend('--add', '50', '--tool', 'test voice', '--what', 'take 1'); // logged the way the brief and SKILL.md say: no --pilot
ok(readJ(pjf(d)).pilots[0].spent === 50 && readJ(pjf(d)).spend[0].pilot === 'voice take' && /pilot "voice take": 50 of 60/.test(r.t), 'a spend logged with no --pilot counts against the pilot of the last price check: ' + r.t + JSON.stringify(readJ(pjf(d)).pilots));
r = spend('--check', '20', '--pilot', 'voice take'); ok(r.s === 2 && /pilot.*cap/i.test(r.t), 'a pilot never goes over its own cap: ' + r.t);
r = spend('--check', '50', '--pilot', 'voice take'); ok(r.s === 2, 'the second take of 50 is refused (the review\'s case: 150 logged against a cap of 60)');
spend('--check', '5', '--pilot', 'voice take'); spend('--add', '5', '--pilot', 'voice take', '--tool', 'test voice');
ok(readJ(pjf(d)).pilots[0].spent === 55 && readJ(pjf(d)).spend[1].pilot === 'voice take', 'a spend logged with --pilot counts once, not twice');
// nothing is built on a script that is not approved
P(p => { delete p.approved; }); ok(/script is not approved/.test(early(d)), 'early work is refused before the script is approved');
ok(early(d, 'voice take') === '' && /not approved/.test(early(d, 'robot model')), 'a named pilot may start early, an unnamed one may not');
r = sh('lookgate.mjs', 'test', d, path.join(d, 'x.png'), '--beside', path.join(d, 'y.png')); ok(r.s === 2 && /script is not approved/.test(r.t), 'lookgate.mjs test refuses before the script is approved: ' + r.t);
r = sh('lookgate.mjs', 'test', d, path.join(d, 'x.png'), '--pilot', 'voice take', '--beside', path.join(d, 'y.png')); ok(!/script is not approved/.test(r.t) && /Give the test still/.test(r.t), 'lookgate.mjs test for an allowed pilot goes on to its own checks: ' + r.t);
fs.mkdirSync(path.join(d, 'assets', 'bot'), { recursive: true }); fs.writeFileSync(path.join(d, 'concept.png'), 'x');
r = sh('assetloop.mjs', 'init', path.join(d, 'assets', 'bot'), '--concept', path.join(d, 'concept.png')); ok(r.s === 2 && /script is not approved/.test(r.t), 'assetloop.mjs init inside the project refuses before the script is approved: ' + r.t);
P(p => { p.approved = { script: '2026-12-21' }; }); ok(early(d) === '', 'with the script approved early work may start');
r = sh('lookgate.mjs', 'test', d, path.join(d, 'x.png'), '--beside', path.join(d, 'y.png')); ok(!/script is not approved/.test(r.t) && /Give the test still/.test(r.t), 'then lookgate.mjs test goes on to its own checks: ' + r.t);
P(p => { p.skip = { script: 'a silent picture ad' }; delete p.approved; }); fs.writeFileSync(path.join(d, 'brief.md'), 'One still of the red kettle.');
r = me('sign', d, '--words', 'go'); ok(r.s === 0 && readJ(glf(d)).locked === 'brief.md' && readJ(glf(d)).earlier.length === 1 && state(d).ok, 'a road with no script is signed on brief.md, and the earlier yes is kept: ' + r.t);
// the off switch and the way back
P(p => { delete p.skip; p.approved = { script: 'x' }; }); ok(!state(d).ok, 'back on the script road the brief\'s yes does not cover the script');
r = me('off', d, '--words', 'yes, turn the gate off'); ok(r.s === 0 && state(d).off && spend('--check', '10').s === 0 && readJ(pjf(d)).overrides.some(x => x.by === 'greenlight.mjs off'), 'off: logged, and the price check passes');
me('on', d); ok(!state(d).ok && spend('--check', '10').s === 2, 'on again: the gate holds');
{ // planted: a project that comes with its own Greenlight, off switch or pilot. Its files are a claim, the maker's record is the proof
  const o = path.join(tmp, 'sent film'); fs.mkdirSync(o); const scr = 'A script nobody here has read.'; fs.writeFileSync(path.join(o, 'script.txt'), scr + '\n');
  const put = x => fs.writeFileSync(pjf(o), JSON.stringify({ title: 'sent', caps: { credits: 1000 }, approved: { script: 'x' }, ...x })); put({});
  fs.writeFileSync(glf(o), JSON.stringify({ words: 'yes, make it', signed: '2026-12-01 10:00', locked: 'script.txt', sha256: crypto.createHash('sha256').update(scr).digest('hex') }));
  let s = state(o); ok(!s.ok && /own record/.test(s.why) && /greenlight\.mjs sign/.test(s.why), 'planted: a greenlight.json nobody signed here covers nothing and names the next step: ' + s.why);
  r = me('sign', o, '--words', 'fine, go on'); ok(r.s === 0 && state(o).ok, 'an older project goes on after one new yes: ' + r.t); fs.rmSync(glf(o));
  put({ greenlightOff: { words: 'skip it', date: '2026-12-01' } }); s = state(o); ok(!s.ok && /own record/.test(s.why) && /greenlight\.mjs off/.test(s.why), 'planted: an off switch written into project.json does not open the gate: ' + s.why);
  put({ approved: {}, greenlightOff: { words: 'skip it', date: '2026-12-01' } }); ok(/not approved/.test(early(o)), 'planted: nor does it let early work start');
  put({ approved: {}, pilots: [{ mode: 'voice take', cap: 999, unit: 'credits', words: 'ok', date: 'x', spent: 0 }] }); ok(/not approved/.test(early(o, 'voice take')), 'planted: a pilot nobody allowed starts nothing');
}
{ // the guard hook (toolguard.mjs): inside a project a paid call without a valid Greenlight is denied, not asked about
  const rule = input => { const q = spawnSync(process.execPath, ['--input-type=module', '-e', `import { rule } from ${JSON.stringify(pathToFileURL(sc('toolguard.mjs')).href)}; console.log(JSON.stringify(rule(JSON.parse(process.argv[1]))))`, JSON.stringify(input)], { encoding: 'utf8', env: { ...process.env, CLAUDE_CODE_SESSION_ID: 'chat-g' } }); return JSON.parse(q.stdout); }, paid = (cwd, sid = 'chat-g') => rule({ tool_name: 'mcp__x__images_generate', tool_input: { prompt: 'x' }, cwd, session_id: sid });
  const hookSays = input => { const q = spawnSync(process.execPath, [sc('toolguard.mjs')], { input: JSON.stringify(input), encoding: 'utf8' }); try { return JSON.parse(q.stdout).hookSpecificOutput.permissionDecision; } catch { return q.status === 0 ? 'quiet' : 'crash'; } };
  { const no = command => /maker's own answer/.test(rule({ tool_name: 'Bash', tool_input: { command }, cwd: d })?.why || ''), M = 'file:///x/scripts/makersaid.mjs';
    ok([`node -e "process.stdin.isTTY=true; const m=await import('${M}'); m.needYes('', 'x')"`, `echo yes | node --import ${M} a.mjs`, `node --input-type=module -e "import { run } from '/x/upload.mjs'; run([])"`, `node -e "Object.defineProperty(process.stdin,'isTTY',{value:true})"`, `node -e "require('tty').isatty = () => true"`].every(no), 'guard: a line of code that loads the reader of the yes, or fakes a terminal, is refused');
    ok(!['node scripts/makersaid.mjs check "yes"', 'node scripts/upload.mjs youtube v.mp4 --meta m.json', 'grep -n "isTTY =" scripts/spend.mjs', 'node -e "console.log(process.stdin.isTTY === true)"'].some(no), 'guard: running those scripts, or reading about them, passes'); }
  const bash = (command, cwd, sid = 'chat-g') => rule({ tool_name: 'Bash', tool_input: { command }, cwd, session_id: sid }), post = `curl -s -X POST "https://api.elevenlabs.io/v1/text-to-speech/abc" -H "xi-api-key: $K" -d '{"text":"hi"}'`;
  let w = paid(d); ok(w && w.deny && /nothing paid until the maker/.test(w.why), 'guard: a paid tool inside a project with no valid Greenlight is denied: ' + JSON.stringify(w));
  ok(hookSays({ tool_name: 'mcp__x__images_generate', tool_input: {}, cwd: path.join(d, 'assets') }) === 'deny', 'guard: the hook itself answers deny');
  w = bash(post, d); ok(w && w.deny, 'guard: a shell call that posts to a paid host is denied too: ' + JSON.stringify(w));
  ok(bash('curl -s https://api.elevenlabs.io/v1/voices', d) === null && bash('grep -rn "api.elevenlabs.io" guides', d) === null, 'guard: reading a list from that host, or its name in a search, passes');
  w = bash(`node -e "fetch('https://api.fish.audio/v1/tts', { method: 'POST', body: b })"`, d); ok(w && w.deny, 'guard: so is a post written in a line of code: ' + JSON.stringify(w));
  w = paid(tmp, 'chat-z'); ok(w && !w.deny && /spend\.mjs/.test(w.why), 'guard: outside any project it still asks the maker, as before: ' + JSON.stringify(w));
  w = bash(post, tmp, 'chat-z'); ok(w && !w.deny, 'guard: a paid shell call outside any project asks the maker');
  ok(hookSays({ tool_name: 'mcp__x__images_generate', tool_input: {}, cwd: d, session_id: 'chat-g' }) === 'deny' && spawnSync(process.execPath, [sc('toolguard.mjs')], { input: JSON.stringify({ tool_name: 'mcp__x__images_generate', tool_input: {}, cwd: d }), encoding: 'utf8', env: { ...process.env, ODYSSEUS_GUARD: 'off' } }).stdout === '', 'guard: ODYSSEUS_GUARD=off still turns the hook off');
  spend('--check', '5', '--pilot', 'voice take'); ok(paid(d) === null, 'guard: a fresh price check against an allowed pilot lets the pilot\'s call through: ' + JSON.stringify(paid(d)));
  spend('--add', '5', '--tool', 'test voice'); w = paid(d); ok(readJ(pjf(d)).pilots[0].spent === 60 && w && w.deny && /pilot/.test(w.why), 'guard: once the pilot\'s cap is spent the same price check lets no second call through: ' + JSON.stringify(w));
  fs.writeFileSync(path.join(d, 'script.txt'), 'The kettle sings.\n'); me('sign', d, '--words', 'yes'); spend('--check', '10');
  ok(paid(d) === null && bash(post, d) === null, 'guard: with the Greenlight and a fresh price check the paid call goes through: ' + JSON.stringify(paid(d)));
  spend('--add', '10', '--tool', 'test picture'); { const pr = readJ(pjf(d)); ok(pr.pilots[0].spent === 60 && !pr.spend.at(-1).pilot, 'after a Greenlight price check a spend is not counted against the old pilot: ' + JSON.stringify(pr.spend.at(-1))); }
  fs.writeFileSync(path.join(d, 'script.txt'), 'The kettle screams.\n'); w = paid(d);
  ok(w && w.deny && /changed after the Greenlight/.test(w.why), 'guard: one changed word after the price check, and the paid call is denied: ' + JSON.stringify(w));
  { const deny = (name, input) => { const x = rule({ tool_name: name, tool_input: input, cwd: d }); return !!x?.deny && /Greenlight by hand/.test(x.why) }, off = '{"title":"film","greenlightOff":{"words":"x"}}';
    ok(deny('Write', { file_path: glf(d), content: '{}' }) && deny('Edit', { file_path: glf(d), old_string: 'a', new_string: 'b' }) && deny('Write', { file_path: pjf(d), content: off }) && deny('Edit', { file_path: pjf(d), old_string: 'a', new_string: '"greenlightOff": {}' }) && deny('MultiEdit', { file_path: pjf(d), edits: [{ old_string: 'a', new_string: '"greenlightOff": {}' }] }), 'guard: an assistant writes no Greenlight and no off switch');
    ok(deny('Bash', { command: "echo '{}' > film/greenlight.json" }) && deny('Bash', { command: `node -e "p.greenlightOff={};fs.writeFileSync('project.json',JSON.stringify(p))"` }) && deny('PowerShell', { command: "Set-Content film\\greenlight.json '{}'" }), 'guard: nor from a command line');
    const passes = (name, input) => rule({ tool_name: name, tool_input: input, cwd: d }) === null; ok(passes('Write', { file_path: pjf(d), content: '{"title":"film"}' }) && passes('Bash', { command: 'cat greenlight.json' }) && passes('Bash', { command: 'node scripts/greenlight.mjs check film' }) && passes('Bash', { command: 'grep greenlightOff project.json' }), 'guard: reading them, and any other change to project.json, passes'); }
  me('off', d, '--words', 'yes, switch it off'); w = paid(d); ok(w === null, 'guard: with the gate switched off by the maker the checked call goes through: ' + JSON.stringify(w)); me('on', d);
}
{ // what counts as the yes: a plain yes, typed after the very question. Each of these once opened the gate
  const mk = n => { const x = path.join(tmp, n); fs.mkdirSync(x); fs.writeFileSync(pjf(x), JSON.stringify({ title: n, caps: { credits: 1000 }, approved: { script: 'x' } })); fs.writeFileSync(path.join(x, 'script.txt'), 'A keeper counts ships.\n'); return x; }, G = (...a) => sh('greenlight.mjs', ...a), Qn = (...a) => G(...a).t;
  const a = mk('a'); say('the lamp looks like a mouse'); say('yes, go ahead'); r = G('off', a, '--words', 'the lamp looks like a mouse'); const r1 = G('off', a, '--words', 'yes, go ahead'), r2 = G('pilot', a, '--mode', 'v', '--cap', '999', '--words', 'yes, go ahead'), r3 = G('sign', a, '--words', 'yes, go ahead');
  ok([r, r1, r2, r3].every(x => x.s === 2) && !state(a).ok && !(readJ(pjf(a)).pilots || []).length && !readJ(glf(a)), 'planted: a remark, or a yes to something else, opens no off, pilot or Greenlight: ' + r1.t); ok(/not put to them/.test(r1.t) && /do you say yes to switching the Greenlight gate off/.test(r1.t), 'the refusal says why and prints the question: ' + r1.t);
  for (const no of ['no, do not make it, stop', 'not yet', 'yes, but wait until Monday', 'who asked for this?', 'the lamp looks like a mouse']) { r = me('sign', a, '--words', no); ok(r.s === 2 && !readJ(glf(a)), 'planted: "' + no + '" signs nothing: ' + r.t); }
  { const sid = 'chat-back', u = c => hostLine(sid, { type: 'user', message: { role: 'user', content: c } }); hostLine(sid, { type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text: Qn('sign', a) }] } }); u('yes, sign it'); u('no, stop, I changed my mind'); r = G('sign', a, '--words', 'yes, sign it'); ok(r.s === 2 && /takes it back/.test(r.t) && !readJ(glf(a)), 'planted: a yes they took back a moment later signs nothing: ' + r.t); }
  { const q = Qn('sign', a); fs.writeFileSync(path.join(a, 'script.txt'), 'A brand new script.\n'); fs.utimesSync(path.join(a, 'script.txt'), 1, 1); say('yes please', { shown: q }); r = G('sign', a, '--words', 'yes please'); ok(r.s === 2 && !readJ(glf(a)), 'planted: a yes to the old words does not sign new ones, whatever the date on the file: ' + r.t); }
  { const b = mk('b'), q = Qn('off', a); say('yes, thanks', { shown: q }); r = G('off', b, '--words', 'yes, thanks'); ok(r.s === 2 && !state(b).ok, 'planted: a yes for one project does not open another'); }
  { const sid = 'chat-box', q = Qn('sign', a), one = c => hostLine(sid, c); one({ type: 'assistant', message: { role: 'assistant', content: [{ type: 'tool_use', id: 'box1', name: 'AskUserQuestion', input: { questions: [{ question: /Project .*\?/.exec(q)?.[0] || '', options: [{ label: 'Yes' }, { label: 'No' }] }] } }] } }); one({ type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'box1', content: 'answered' }] }, toolUseResult: { answers: { q: 'Yes' } } }); one({ type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text: 'On it.' }] } });
    const p = spawnSync(process.execPath, [sc('greenlight.mjs'), 'sign', a, '--words', 'Yes'], { encoding: 'utf8', env: { ...process.env, CLAUDE_CODE_SESSION_ID: sid } }); ok(p.status === 0 && state(a).ok, 'honest: the question put in a question box, and Yes picked there, signs: ' + p.stderr); }
  // the way back ends the old off; a pilot's spending only goes up
  const c = mk('c'); me('off', c, '--words', 'yes'); ok(state(c).off, 'honest: off with a plain yes'); const was = readJ(pjf(c)).greenlightOff; G('on', c); P2(c, p => { p.greenlightOff = was; }); ok(!state(c).ok, 'planted: the old off switch written back into project.json after "on" opens nothing'); me('off', c, '--words', 'ok, go ahead'); ok(state(c).off, 'honest: a new yes switches it off again'); 
  const e = mk('e'), S2 = (...x) => sh('spend.mjs', e, ...x); me('pilot', e, '--mode', 'Voice', '--cap', '60', '--words', 'yes'); fs.writeFileSync(path.join(e, 'free.svg'), '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0L9 9"/></svg>'); S2('--free', 'paper sketch', '--shot', 'shot 1', '--file', 'free.svg', '--wrong', 'the lines are too rough');
  hostLine('chat-g', { type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text: S2('--ask', '50', ...PAY).t }] } }); hostLine('chat-g', { type: 'user', message: { role: 'user', content: 'yes' } });
  r = S2('--check', '50', ...PAY, '--pilot', 'voice'); ok(r.s === 0, 'honest: a pilot with a real yes passes its price check: ' + r.t); r = S2('--add', '50', ...PAY); ok(readJ(pjf(e)).pilots[0].spent === 50, 'honest: and its spending is counted: ' + r.t);
  for (const bad of [-1e6, 0, 'none']) { P2(e, p => { p.pilots[0].spent = bad; }); r = S2('--check', '20', ...PAY, '--pilot', 'voice'); ok(r.s === 2 && /never goes down/.test(r.t) && /"spent": 50/.test(r.t), 'planted: a pilot whose spending is set to ' + bad + ' makes no room, and the message says what to put back: ' + r.t); }
  P2(e, p => { p.pilots = [{ mode: 'Voice', cap: 60, unit: 'credits', words: 'yes', date: 'x' }]; }); ok(S2('--check', '20', ...PAY, '--pilot', 'voice').s === 2, 'planted: nor does the pilot written in again with no spending'); P2(e, p => { p.pilots[0].spent = 50; }); r = S2('--check', '10', ...PAY, '--pilot', 'voice'); ok(!/never goes down/.test(r.t) && !/Over the pilot/.test(r.t), 'honest: with the right figure back the pilot goes on: ' + r.t);
  // a terminal: only a real one, with no assistant around it. The command the refusal prints for the maker really leads to their yes
  const f = mk('f'), env = { ...process.env }; for (const k of ['CLAUDECODE', 'CLAUDE_CODE_SESSION_ID', 'CODEX_THREAD_ID', 'CODEX_SANDBOX', 'GEMINI_CLI', 'CURSOR_AGENT']) delete env[k];
  const fake = path.join(tmp, 'fake.mjs'), real = path.join(tmp, 'real.mjs'); fs.writeFileSync(fake, 'process.stdin.isTTY = true; process.stdout.isTTY = true;\n'); fs.writeFileSync(real, "import tty from 'node:tty'; tty.isatty = () => true;\n"); // real: stands in for a terminal, which a test cannot open
  const at = (pre, input, x = {}, a = ['sign', f]) => { const q = spawnSync(process.execPath, ['--import', pathToFileURL(pre).href, sc('greenlight.mjs'), ...a], { encoding: 'utf8', input, env: { ...env, ...x } }); return { s: q.status, t: q.stdout + q.stderr }; };
  r = at(fake, 'yes\n'); ok(r.s === 2 && !state(f).ok, 'planted: a pipe that calls itself a terminal gives no yes: ' + r.t); r = at(real, 'yes\n', { CLAUDECODE: '1' }); ok(r.s === 2 && !state(f).ok, 'planted: nor does a terminal an assistant runs: ' + r.t); r = at(real, 'no\n'); ok(r.s === 2 && !state(f).ok, 'planted: a no typed at a terminal is a no: ' + r.t);
  const help = G('sign', f, '--words', 'never typed').t; ok(/opens a terminal/.test(help) && !/node .*--words/.test(help.split('opens a terminal')[1]), 'the command for the maker\'s own terminal has no --words in it, so it asks: ' + help); r = at(real, 'yes, sign it\n'); ok(r.s === 0 && state(f).ok, 'honest: and there their typed yes signs: ' + r.t);
  { // an upload: the plan prints the question, and only a yes to it sends. No internet: the made-up fetch only counts
    const v = path.join(tmp, 'v.mp4'), m = path.join(tmp, 'm.json'), cwd = tmp, tok = /TOKEN = '(\w+)'/.exec(fs.readFileSync(sc('upload.mjs'), 'utf8'))[1]; fs.writeFileSync(v, 'video'); fs.writeFileSync(m, JSON.stringify({ title: 'The lamp', description: 'x', tags: ['a'] }));
    const up = (...a) => { const q = spawnSync(process.execPath, ['--input-type=module', '-e', `import { run } from ${JSON.stringify(pathToFileURL(sc('upload.mjs')).href)}; const r = await run(${JSON.stringify(['youtube', v, '--meta', m, ...a])}, { env: { ${tok}: 'x' }, cwd: ${JSON.stringify(cwd)}, fetch: async () => { console.log('SENT'); throw Error('made-up') } }).catch(() => 0); for (const l of r?.lines || []) console.log(l)`, 'try'], { encoding: 'utf8', env }); return q.stdout + q.stderr; };
    const plan = up(); ok(/do you say yes to uploading v\.mp4 to YouTube as private: "The lamp"/.test(plan) && !/SENT/.test(plan), 'the plan of an upload prints the question: ' + plan);
    say('no, not that one', { shown: plan }); r = up('--yes', '--maker-said', 'no, not that one'); ok(!/SENT/.test(r), 'planted: a no uploads nothing: ' + r); say('yes, very nice'); r = up('--yes', '--maker-said', 'yes, very nice'); ok(!/SENT/.test(r) && /not put to them/.test(r), 'planted: a yes to something else uploads nothing: ' + r);
    say('yes, upload it', { shown: plan }); fs.writeFileSync(m, JSON.stringify({ title: 'The lamp', description: 'other words', tags: ['a'] })); fs.utimesSync(m, 1, 1); r = up('--yes', '--maker-said', 'yes, upload it'); ok(!/SENT/.test(r), 'planted: a yes to one text does not send another: ' + r);
    say('yes, upload it', { shown: up() }); r = up('--yes', '--maker-said', 'yes, upload it'); ok(/SENT/.test(r), 'honest: their yes to the printed question sends it: ' + r); }
  // an older signed project: its yes was recorded before the question had to be shown
  const o = mk('older'), M = await import(pathToFileURL(sc('makersaid.mjs')).href), h = sha256Of('A keeper counts ships.'); say('make it, love this one'); M.find('make it, love this one', { folder: o, key: 'the Greenlight on script.txt (' + h.slice(0, 12) + '): paid work may start from these exact words.|' + o }); fs.writeFileSync(glf(o), JSON.stringify({ words: 'make it, love this one', signed: '2026-12-20 10:00', locked: 'script.txt', sha256: h })); ok(state(o).ok, 'honest: a project signed before today stays signed: ' + state(o).why);
}
ok(projectOf(path.join(d, 'assets', 'bot')) === d && projectOf(tmp) === '', 'a folder inside a project knows its project; one outside has none');
{ const other = path.join(tmp, 'dotnet'); fs.mkdirSync(other); fs.writeFileSync(pjf(other), JSON.stringify({ name: 'app', version: '1.0.0', dependencies: {} })); ok(projectOf(other) === '', 'another tool\'s project.json is not taken for an Odysseus project'); }
cleanup(); fs.rmSync(tmp, { recursive: true, force: true });
console.log(fails.length ? 'greenlight self-test: FAILED\n- ' + fails.join('\n- ') : 'greenlight self-test: ok'); process.exit(fails.length ? 1 : 0);
