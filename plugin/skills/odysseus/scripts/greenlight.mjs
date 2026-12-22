#!/usr/bin/env node
// The Greenlight: the maker's logged yes, tied to the exact script, before any paid call or any batch. Without it
// spend.mjs --check exits 2, the guard hook denies a paid tool inside the project, and assetloop.mjs init and lookgate.mjs test
// refuse. One changed word of the script after the yes ends it: the maker signs again on the new script.
//   node scripts/greenlight.mjs sign <project> --words "the maker's own words" [--when "their words about when"]
//        refused while the script stage is not approved, the script is empty, or a look test exists that the look gate refuses.
//        Writes greenlight.json: the words, the sha256 of the script, the look, the test still, the caps as they stood.
//   node scripts/greenlight.mjs check <project>          valid, or why not (exit 2)
//   node scripts/greenlight.mjs pilot <project> --mode "<what could fail>" --cap <n> [--unit credits] --words "the maker's own words"
//        the one exception: a small test before the Greenlight (a voice take, one test still). One pilot per failure mode, capped,
//        logged in project.json. Spend against it with spend.mjs <project> --check <n> --tool "<tool>" --shot "<shot>" --pilot "<mode>", then log it with --add:
//        a spend logged after a pilot's price check counts against that pilot's cap, with or without --pilot. A pilot is still a
//        paid call: its shot needs the free try, the price and the yes too (spend.mjs, "Free first").
//   node scripts/greenlight.mjs off <project> --words "the maker's own words"    the off switch: this project runs without the gate; logged
//   node scripts/greenlight.mjs on <project>                                     the way back
//   node scripts/greenlight.mjs test
// A project with no script stage on its road (skipped with a reason: project.mjs road <project> --skip script --why "...") is signed
// on brief.md instead. A script the maker sent back (agents.mjs gate script --redo) ends the Greenlight until it is approved again.
// The words are the maker's, typed by the maker or copied from what they wrote: an agent never writes them for the maker.
import './oops.js'; // plain-English errors
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { forGreenlight as contractCopy } from './contract.mjs'; // the channel's rules the yes was given under

const here = path.dirname(fileURLToPath(import.meta.url));
const pjf = d => path.join(d, 'project.json'), glf = d => path.join(d, 'greenlight.json');
const readJ = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
// the script as the maker read it: line endings and the blank edges do not count as a change, every word does
export const sha = f => { try { const t = fs.readFileSync(f, 'utf8').replace(/\r/g, '').trim(); return t ? crypto.createHash('sha256').update(t).digest('hex') : ''; } catch { return ''; } };
// the folder of the Odysseus project a path is in (itself or up to four folders up), or ''; another tool's project.json does not count
export function projectOf(from) {
  let x = path.resolve(from || '.');
  for (let i = 0; i < 5; i++) { const p = readJ(pjf(x)); if (p && typeof p === 'object' && ((p.title && (p.created || p.done)) || p.caps || p.approved || p.spend || p.pilots)) return x; const up = path.dirname(x); if (up === x) break; x = up; }
  return '';
}
const lockedName = p => ((p.skip || {}).script ? 'brief.md' : 'script.txt');
// a paid job with no script (one picture, a thumbnail): a new project still has the script stage on its road, so the refusals name the way
const NOSCRIPT = 'A job with no script (one picture, a thumbnail): node scripts/project.mjs road <project> --skip script --why "<why, in the maker\'s words>", and the Greenlight is then signed on brief.md.';
// Is paid or batch work allowed in this project now? { ok, why, off }
export function state(d) {
  const p = readJ(pjf(d)); if (!p) return { ok: false, why: `No project.json in ${d}.` };
  if (p.greenlightOff) return { ok: true, off: true, why: `The Greenlight gate is off for this project (the maker, ${p.greenlightOff.date}: "${p.greenlightOff.words}").` };
  const g = readJ(glf(d)), S = 'node scripts/greenlight.mjs';
  if (!g || !g.sha256) return { ok: false, why: `No Greenlight yet: the maker has not said yes to this script. Nothing paid and no batch starts before it. After their yes: ${S} sign <project> --words "their own words". A small test first is a pilot: ${S} pilot <project> --mode "<what could fail>" --cap <n> --words "their own words". ${NOSCRIPT}` };
  // the yes was to an approved script: sent back by the maker (or its approval gone), it covers nothing, though no word has changed yet.
  // Several chats work one video, and a chat in the middle of a batch must stop at the maker's no.
  if (lockedName(p) === 'script.txt' && !(p.approved || {}).script) return { ok: false, why: `${(p.redo || {}).script ? `The maker sent the script back after the Greenlight of ${g.signed} ("${p.redo.script}")` : `The script stage is not approved now, so the Greenlight of ${g.signed} does not hold`}. Nothing paid and no batch until the script is through its gate again (node scripts/agents.mjs gate script <project>) and the maker has said yes to it; if a word changed: ${S} sign <project> --words "their own words".` };
  if ((g.locked || 'script.txt') !== lockedName(p)) return { ok: false, why: `The Greenlight of ${g.signed} was a yes to ${g.locked}, and this project now has a script: nothing paid until the maker has read script.txt and said yes: ${S} sign <project> --words "their own words".` };
  const now = sha(path.join(d, g.locked || 'script.txt'));
  if (now !== g.sha256) return { ok: false, why: `The ${g.locked || 'script.txt'} changed after the Greenlight of ${g.signed} (${now ? 'its words are not the ones the maker said yes to' : 'it is empty or gone'}). Nothing paid until the maker has read the new one and said yes again: ${S} sign <project> --words "their own words".` };
  return { ok: true, why: `Greenlight of ${g.signed}: "${g.words}".` };
}
// a pilot the maker allowed: the row, or null
export const pilotOf = (p, mode) => (p.pilots || []).find(x => x.mode.toLowerCase() === String(mode || '').toLowerCase().trim()) || null;
// before the script is approved, may this (a look test, an asset loop) start? '' = yes, else the refusal. --pilot "<mode>" names an allowed pilot.
export function early(d, pilot) {
  const p = readJ(pjf(d)); if (!p || p.greenlightOff) return '';
  if ((p.skip || {}).script || (p.approved || {}).script) return '';
  if (pilot && pilotOf(p, pilot)) return '';
  return `The script is not approved yet, so nothing is built on it: the look and the assets come after the script (${p.title || path.basename(d)}). Finish and hand in the script first (node scripts/agents.mjs gate script <project>). A small test before that is a pilot the maker allows: node scripts/greenlight.mjs pilot <project> --mode "<what could fail>" --cap <n> --words "their own words", then add --pilot "<mode>" here.`;
}

const isMain = process.argv[1] && ((a, b) => { try { return fs.realpathSync(path.resolve(a)) === fs.realpathSync(b); } catch { return path.resolve(a) === b; } })(process.argv[1], fileURLToPath(import.meta.url));
if (isMain) {
  const argv = process.argv.slice(2), o = {}, pos = [];
  for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) o[argv[i].slice(2)] = argv[i + 1] === undefined || argv[i + 1].startsWith('--') ? true : argv[++i]; else pos.push(argv[i]);
  const [cmd, dir] = pos, str = k => (o[k] && o[k] !== true ? String(o[k]).trim() : ''), stop = (m, c = 2) => { console.error(m); process.exit(c); };
  const today = () => new Date().toISOString().slice(0, 10);
  const words = () => { const w = str('words'); if (w.length < 2) stop('Give the maker\'s own words: --words "yes, make it" (what they wrote or said, not a summary).'); return w; };
  const need = () => { const d = path.resolve(dir || '.'); if (!fs.existsSync(pjf(d))) stop(`No project.json in ${d}.`, 1); return d; };
  const save = (d, fn) => { const p = readJ(pjf(d)); fn(p); fs.writeFileSync(pjf(d), JSON.stringify(p, null, 2) + '\n'); return p; };

  if (cmd === 'sign') {
    const d = need(), p = readJ(pjf(d)), locked = lockedName(p), w = words();
    if (locked === 'script.txt' && !(p.approved || {}).script) stop(`Not signed: the script stage is not approved${(p.redo || {}).script ? ' (it was sent back: ' + p.redo.script + ')' : ''}. Its check and the watchdog come first: node scripts/agents.mjs gate script ${d}\n${NOSCRIPT}`);
    const h = sha(path.join(d, locked)); if (!h) stop(`Not signed: ${locked} is empty or missing. The Greenlight is a yes to words the maker has read.`);
    // the last gate before a paid voice: the exact words signed are checked against the fact sheet (a script changed after its stage was approved too)
    if (locked === 'script.txt') { const f = spawnSync(process.execPath, [path.join(here, 'facts.mjs'), '--before-voice', path.join(d, locked), '--facts', path.join(d, 'facts.md'), '--timeless'], { encoding: 'utf8' }); if (f.status) stop(`Not signed: ${(f.stdout + f.stderr).trim()}`); }
    // the look: when a test still was made, the look gate must pass on it (plan clean, the maker's yes on that exact still)
    const hasTest = fs.existsSync(path.join(d, 'look', 'look-test.jpg')); let look = 'no test still yet';
    if (hasTest) { const r = spawnSync(process.execPath, [path.join(here, 'lookgate.mjs'), 'check', d], { encoding: 'utf8' }); if (r.status) stop(`Not signed: the look gate refuses the test still.\n${(r.stdout + r.stderr).trim()}`); look = 'the look gate passes on the test still'; }
    const still = hasTest ? fs.readdirSync(path.join(d, 'look')).find(f => /^test-still\./.test(f)) : '';
    const g = { words: w, ...(str('when') ? { when: str('when') } : {}), signed: new Date().toISOString().slice(0, 16).replace('T', ' '), locked, sha256: h, lookSlug: (p.picks || {}).look || p.look || '', look, ...(still ? { testStill: still, testStillSha256: crypto.createHash('sha256').update(fs.readFileSync(path.join(d, 'look', still))).digest('hex') } : {}), caps: p.caps || {} };
    try { const c = contractCopy(d); if (c) g.contract = c; } catch (e) { stop('Not signed: ' + e.message + '. The Greenlight names the channel rules it was given under; fix the file or ask the maker.'); }
    const old = readJ(glf(d)); if (old) g.earlier = [...(old.earlier || []), { signed: old.signed, sha256: old.sha256, words: old.words }]; // an earlier yes is kept, never dropped
    fs.writeFileSync(glf(d), JSON.stringify(g, null, 2) + '\n');
    console.log(`Greenlight signed on ${locked} (${h.slice(0, 12)}): "${w}". Look: ${look}.${g.contract ? ` Under the channel contract version ${g.contract.version} (${g.contract.rules.length} rule${g.contract.rules.length > 1 ? 's' : ''}, copied in).` : ''}${Object.keys(g.caps).length ? '' : ' No cap is set yet: spend.mjs <project> --cap <n> before the first paid call.'}\nThe price is still said and a yes waited for before every spend (spend.mjs --check). One changed word of ${locked} ends this Greenlight.`);
    process.exit(0);
  }
  if (cmd === 'check') { const s = state(need()); console.log(s.why); process.exit(s.ok ? 0 : 2); }
  if (cmd === 'pilot') {
    const d = need(), mode = str('mode'), cap = +str('cap').replace(/[,$£€]/g, ''), unit = str('unit') || 'credits', w = words();
    if (!mode) stop('Name what could fail: --mode "the voice take" (one pilot per failure mode).');
    if (!(cap > 0)) stop('A pilot has a cap: --cap <n> (the most it may cost).');
    if (pilotOf(readJ(pjf(d)), mode)) stop(`There is already a pilot for "${mode}" on this project: one pilot per failure mode. If it failed again, that is a new decision for the maker, not a second pilot.`);
    save(d, p => { p.pilots = [...(p.pilots || []), { mode, cap, unit, words: w, date: today(), spent: 0 }]; });
    console.log(`Pilot allowed: "${mode}", at most ${cap} ${unit} ("${w}"). Before its paid call: node scripts/spend.mjs ${d} --check <n> --pilot "${mode}" --tool "<tool>" --shot "<shot>"${unit === 'credits' ? '' : ' --unit ' + unit} (its free try and price go on record first: --free, --ask).\nAfter it, log it: node scripts/spend.mjs ${d} --add <n> --tool "<tool>" --shot "<shot>"${unit === 'credits' ? '' : ' --unit ' + unit} (it counts against this pilot's cap).`); process.exit(0);
  }
  if (cmd === 'off') { const d = need(), w = words(); save(d, p => { p.greenlightOff = { words: w, date: today() }; p.overrides = [...(p.overrides || []), { date: today(), stage: 'greenlight', by: 'greenlight.mjs off', because: w }]; }); console.log(`The Greenlight gate is off for this project ("${w}"). It is listed in project.mjs status. Back on: node scripts/greenlight.mjs on ${d}`); process.exit(0); }
  if (cmd === 'on') { const d = need(); save(d, p => { delete p.greenlightOff; }); const s = state(d); console.log(`The Greenlight gate is on again. ${s.why}`); process.exit(0); }

  if (cmd === 'test') {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'green light ')), d = path.join(tmp, 'film'), fails = [], ok = (c, t) => { if (!c) fails.push(t); }; fs.mkdirSync(d);
    process.env.ODYSSEUS_BRAIN = path.join(tmp, 'brain');
    const sc = f => path.join(here, f), sh = (f, ...a) => { const q = spawnSync(process.execPath, [sc(f), ...a], { encoding: 'utf8', env: { ...process.env, CLAUDE_CODE_SESSION_ID: 'chat-g' } }); return { s: q.status, t: (q.stdout || '') + (q.stderr || '') }; };
    const P = fn => save(d, fn), me = (...a) => sh('greenlight.mjs', ...a), PAY = ['--tool', 'test picture', '--shot', 'shot 1'], spend = (...a) => sh('spend.mjs', d, ...a, ...(a[0] === '--check' ? PAY : []));
    fs.writeFileSync(pjf(d), JSON.stringify({ title: 'film', caps: { credits: 1000 } }));
    { // free first (spend.mjs): every price check below is for a shot with its free try, its price and the maker's yes on record, so only the Greenlight is on trial
      const cfg = path.join(tmp, 'cfg'), chat = path.join(cfg, 'projects', 'films', 'chat-g.jsonl'); fs.mkdirSync(path.dirname(chat), { recursive: true }); fs.writeFileSync(chat, ''); process.env.CLAUDE_CONFIG_DIR = cfg;
      fs.writeFileSync(path.join(d, 'free.svg'), '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0L9 9"/></svg>'); spend('--free', 'paper sketch', '--shot', 'shot 1', '--file', 'free.svg', '--wrong', 'the lines are too rough');
      const line = (type, content) => fs.appendFileSync(chat, JSON.stringify({ type, uuid: type, timestamp: new Date().toISOString(), message: { content } }) + '\n'); line('assistant', spend('--ask', '140', ...PAY).t); line('user', 'yes'); }
    // the real failure (audit, section 4): credits spent on an empty script. A paid call's price check before the Greenlight stops.
    let r = spend('--check', '140'); ok(r.s === 2 && /No Greenlight yet/.test(r.t), 'a price check before the Greenlight exits 2: ' + r.s + ' ' + r.t);
    ok(/project\.mjs road \S.* --skip script --why/.test(r.t) && /brief\.md/.test(r.t), 'the refusal says the way for a picture job with no script: ' + r.t);
    ok(!fs.existsSync(path.join(tmp, 'brain', 'spend-checked.json')), 'a refused check leaves no pass for the guard');
    r = me('sign', d, '--words', 'yes, make it'); ok(r.s === 2 && /script stage is not approved/.test(r.t), 'no Greenlight on an unapproved script: ' + r.t);
    ok(/project\.mjs road \S.* --skip script --why/.test(r.t) && /brief\.md/.test(r.t), 'the sign refusal says the way for a picture job with no script: ' + r.t);
    P(p => { p.approved = { script: '2026-12-21' }; }); fs.writeFileSync(path.join(d, 'script.txt'), '  \n');
    r = me('sign', d, '--words', 'yes, make it'); ok(r.s === 2 && /empty or missing/.test(r.t), 'no Greenlight on an empty script: ' + r.t);
    fs.writeFileSync(path.join(d, 'script.txt'), 'A lighthouse keeper counts ships.\nOne night none come.\n');
    r = me('sign', d); ok(r.s === 2 && /own words/.test(r.t), 'no Greenlight without the maker\'s words');
    r = me('sign', d, '--words', 'yes, make it'); ok(r.s === 0 && /Greenlight signed on script\.txt/.test(r.t), 'signed: ' + r.t);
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
    r = me('pilot', d, '--mode', 'voice take', '--cap', '60', '--words', 'try one take first'); ok(r.s === 0, 'a pilot is allowed in the maker\'s words: ' + r.t);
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
    r = me('off', d, '--words', 'skip the gate on this one'); ok(r.s === 0 && state(d).off && spend('--check', '10').s === 0 && readJ(pjf(d)).overrides.some(x => x.by === 'greenlight.mjs off'), 'off: logged, and the price check passes');
    me('on', d); ok(!state(d).ok && spend('--check', '10').s === 2, 'on again: the gate holds');
    { // the guard hook (toolguard.mjs): inside a project a paid call without a valid Greenlight is denied, not asked about
      const rule = input => { const q = spawnSync(process.execPath, ['--input-type=module', '-e', `import { rule } from ${JSON.stringify(pathToFileURL(sc('toolguard.mjs')).href)}; console.log(JSON.stringify(rule(JSON.parse(process.argv[1]))))`, JSON.stringify(input)], { encoding: 'utf8', env: { ...process.env, CLAUDE_CODE_SESSION_ID: 'chat-g' } }); return JSON.parse(q.stdout); }, paid = (cwd, sid = 'chat-g') => rule({ tool_name: 'mcp__x__images_generate', tool_input: { prompt: 'x' }, cwd, session_id: sid });
      const hookSays = input => { const q = spawnSync(process.execPath, [sc('toolguard.mjs')], { input: JSON.stringify(input), encoding: 'utf8' }); try { return JSON.parse(q.stdout).hookSpecificOutput.permissionDecision; } catch { return q.status === 0 ? 'quiet' : 'crash'; } };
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
      me('off', d, '--words', 'off for this one'); w = paid(d); ok(w === null, 'guard: with the gate switched off by the maker the checked call goes through: ' + JSON.stringify(w)); me('on', d);
    }
    ok(projectOf(path.join(d, 'assets', 'bot')) === d && projectOf(tmp) === '', 'a folder inside a project knows its project; one outside has none');
    { const other = path.join(tmp, 'dotnet'); fs.mkdirSync(other); fs.writeFileSync(pjf(other), JSON.stringify({ name: 'app', version: '1.0.0', dependencies: {} })); ok(projectOf(other) === '', 'another tool\'s project.json is not taken for an Odysseus project'); }
    fs.rmSync(tmp, { recursive: true, force: true });
    console.log(fails.length ? 'greenlight self-test: FAILED\n- ' + fails.join('\n- ') : 'greenlight self-test: ok'); process.exit(fails.length ? 1 : 0);
  }
  console.log(fs.readFileSync(new URL(import.meta.url), 'utf8').split('\n').filter(l => l.startsWith('//')).map(l => l.slice(3)).join('\n'));
}
