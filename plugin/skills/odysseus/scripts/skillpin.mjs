#!/usr/bin/env node
// The version pin: a project names the Odysseus it is made with, and an older copy refuses to work on it. Every chat used to run
// whatever copy it had loaded (a plugin cache, a project copy, a worktree), so one production was checked by different rules in
// different chats (audit of 15 Dec, G13). The pin is written when the project is made and moved only on purpose.
//   node scripts/project.mjs pin [folder]                         pin this project to the copy running now (never moves it down)
//   node scripts/project.mjs pin [folder] --to 3.122.0 --because "the maker's words"   move the pin down, or to a named version
//   node scripts/project.mjs pin [folder] --off --because "..."   the off switch: no pin; --on (or a plain pin) puts it back
//   node scripts/skillpin.mjs check [folder]                      exit 2 when this copy is older than the project's pin
//   node scripts/skillpin.mjs test
// An older copy is refused at: project.mjs next, stage, done, undo, pick, road and log (so agents.mjs go, brief, gate and approve,
// which read the stage through project.mjs, stop too) and wake.mjs prints the refusal in place of the next step. status still reads.
//
// The current copy: the plugin manager leaves every old version beside the new one (<home>/.claude/plugins/cache/odysseus/odysseus/<version>),
// and a remembered path keeps starting the old one. oops.js loads this file first in every script: a script of an older copy says so in one line
// with the right path; one that can refuse stops, and any other is answered by the current copy. Every printed next command goes through SCRIPTS below. A git folder or a project copy is never looked at.
//   node scripts/skillpin.mjs old <folder>                        lists the old paths in a folder's settings, hooks and project files, with the exact
//                                                                 replacement for each; reads only
//   node scripts/skillpin.mjs run <script> [its words]            starts that script of the newest installed copy (the plugin's hooks use it)
import './oops.js'; // plain-English errors
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const V = /^\d+\.\d+\.\d+$/;
// this copy's own version, from the VERSION file beside SKILL.md; '' when the copy has none (then nothing can be compared)
export const skillVersion = (skill = path.join(here, '..')) => { try { const v = fs.readFileSync(path.join(skill, 'VERSION'), 'utf8').trim(); return V.test(v) ? v : ''; } catch { return ''; } };
export const older = (a, b) => { const x = a.split('.').map(n => +n || 0), y = b.split('.').map(n => +n || 0); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] < y[i]; return false; };
const pj = d => path.join(d, 'project.json'), readP = d => JSON.parse(fs.readFileSync(pj(d), 'utf8')), writeP = (d, p) => fs.writeFileSync(pj(d), JSON.stringify(p, null, 2) + '\n');
// '' when this copy may work on the project; else the refusal, in words the maker can act on
export function refusal(dir, mine = skillVersion()) {
  let p; try { p = readP(dir); } catch { return ''; }
  const pin = p.pin && !p.pin.off && V.test(p.pin.skill || '') ? p.pin.skill : '';
  if (!pin) return '';
  if (!mine) return `REFUSED: "${p.title || path.basename(dir)}" is pinned to Odysseus ${pin}, and this copy has no VERSION file, so it cannot be shown to be that one or newer. Use the installed Odysseus (node scripts/update.mjs says which it is).`;
  if (older(mine, pin)) return `REFUSED: "${p.title || path.basename(dir)}" is pinned to Odysseus ${pin} and this copy is ${mine}, which is older: its checks are not the ones this project was made under. Update this copy (node scripts/update.mjs), or open the project in a chat that loads ${pin} or newer. Nothing was changed.`;
  return '';
}
// set, move or switch off the pin. Down, to a named version, or off only with the reason in words; every change is kept in pin.log
export function setPin(dir, { to, off, because, mine = skillVersion() } = {}) {
  const p = readP(dir), was = p.pin && p.pin.skill, why = because && because !== true ? String(because).trim() : '';
  const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ');
  if (off) { if (!why) throw Error('Switching the pin off needs the reason in words: --off --because "..."'); p.pin = { ...(p.pin || {}), off: true, log: [...((p.pin || {}).log || []), { on: stamp, did: 'off', because: why }] }; writeP(dir, p); return `Pin off for "${p.title}": any copy may work on it. Reason kept: ${why}. Back on: project.mjs pin`; }
  const want = to && to !== true ? String(to).trim() : mine;
  if (!V.test(want)) throw Error(to ? `--to is a version such as 3.122.0, not "${to}"` : 'This copy has no VERSION file, so there is nothing to pin to: pin from the installed Odysseus');
  if (!to && was && !p.pin.off && older(want, was)) throw Error(refusal(dir, mine) + ` To move the pin down to ${want} on purpose: project.mjs pin --to ${want} --because "<the maker's words>"`);
  if (was && older(want, was) && !why) throw Error(`Moving the pin down from ${was} to ${want} needs the reason in words: --to ${want} --because "..."`);
  const log = [...((p.pin || {}).log || []), ...(was && was !== want || (p.pin || {}).off || why ? [{ on: stamp, did: `${(p.pin || {}).off ? 'on, ' : ''}${was || 'none'} -> ${want}`, ...(why ? { because: why } : {}) }] : [])];
  p.pin = { skill: want, on: stamp, ...(log.length ? { log } : {}) }; writeP(dir, p);
  return `"${p.title}" is pinned to Odysseus ${want}${was && was !== want ? ` (was ${was})` : ''}. A copy older than that refuses to work on it.`;
}

// ---- the current copy
const TAIL = ['skills', 'odysseus', 'scripts'], fwd = p => p.replace(/\\/g, '/');
// the newest whole copy in a folder of versions (one with its scripts folder: a download that never finished does not count), or null
export function newestCopy(root) {
  let names; try { names = fs.readdirSync(root); } catch { return null; }
  for (const v of names.filter(n => V.test(n)).sort((a, b) => older(a, b) ? 1 : -1)) { const s = path.join(root, v, ...TAIL); if (fs.existsSync(s)) return { version: v, scripts: s }; }
  return null;
}
// the maker chose, in words, to keep this project on an older version (or switched its pin off). The pin a new project gets by itself is no choice
const chosen = p => { const g = p && p.pin, l = g && (g.log || []).at(-1); return !!(l && l.because && (g.off ? l.did === 'off' : String(l.did).endsWith('-> ' + g.skill))); };
const projectAt = d => { for (let i = 0; i < 6; i++, d = path.dirname(d)) if (fs.existsSync(pj(d))) return d; return ''; };
const keeps = (d, mine) => { try { const p = readP(d); return chosen(p) && !refusal(d, mine) ? p : null; } catch { return null; } };

// What stops from an old copy: every script whose own code can end with exit 2 (REFUSES), so a new one is found by what it does and nobody has to
// name it. Reading words (READS) go on, answered by the current copy. The lists add what refuses in another way (exit 1, a child's answer) and a
// word that judges though it reads like one that does not (PART).
const CHECKS = new Set('adcheck assemble bakecheck bandcheck bodies bpycheck captime cardreel changed coldread colourmatch critic cues cycles dailies delivercheck face film flight framecite framegate frames gate handkeep hands levelonce light logic longform lookgate makersaid match motioncheck notes ocr pace pageshots pathcheck physics picturecheck popin previs publish purecheck qc real review rigcheck rigidcheck savecheck say score screen sfxcheck shopcheck slopcheck soundcheck sources steady sync taste textfit textstory toon transcript upload voicecheck voiceclear voicestuck watchdog wobblecheck worldcheck writegate'.split(' '));
const PART = { agents: ['go', 'run', 'gate', 'brief'], project: ['stage', 'done'], oversee: ['close', 'decide'], framestudy: ['compare'], lab: ['test', 'better'], play: ['test'], bench: ['score', 'open'], multicam: ['measure'], lookbook: ['fit'], rights: ['--scan'], shoot: ['--dcp'], translate: ['--dub'] };
const WORD = /^(--)?(check|verify|verdict|audit|gate|approve|handover|release|sign|judge)$/, READS = /^(--)?(status|list|show|log|next|recall|due|ask|questions|card|road|pin|old|specs|styles|test|test-self|help)$|^-h$/;
// an exit 2, written out or handed on as a code; a line that is only a comment does not count
const REFUSES = /exit(Code ?= ?|\()[^;\n]*\b2\b|\breturn 2 ?[;}]|[)'"`], 2\) ?[;}]|\b(code|exit): [^,;{}\n]*\b2 ?\}/;
const canRefuse = n => { try { return fs.readFileSync(path.join(here, n + '.mjs'), 'utf8').split('\n').some(l => REFUSES.test(l) && !/^\s*\/\//.test(l)); } catch { return false; } };
export function isCheck(file, args) {
  const n = String(file).replace(/\.m?js$/, ''), first = args[0] || '', part = PART[n] || [];
  if (part.includes(first) || args.some(a => a.startsWith('--') && (WORD.test(a) || part.includes(a)))) return true;
  return !READS.test(first) && (CHECKS.has(n) || WORD.test(first) || canRefuse(n));
}

const AT = here.match(/^(.*[\\/]plugins[\\/]cache[\\/][^\\/]+[\\/]odysseus)[\\/](\d+\.\d+\.\d+)[\\/]skills[\\/]odysseus[\\/]scripts$/); // null outside the plugin manager's folder: all it costs there is this match
const NEW = AT && newestCopy(AT[1]), git = v => fs.existsSync(path.join(AT[1], v, '.git'));
const STALE = !!NEW && older(AT[2], NEW.version) && !(git(AT[2]) && !git(NEW.version));
let KEPT = null;
if (STALE) {
  let file = ''; try { const m = fs.realpathSync(process.argv[1]); if (path.dirname(m) === fs.realpathSync(here)) file = path.basename(m); } catch { }
  const args = process.argv.slice(2), b = args.indexOf('--brain'); if (b >= 0) args.splice(b, 2);
  const proj = args.filter(a => !a.startsWith('-') && fs.existsSync(a)).map(a => projectAt(path.resolve(a))).find(Boolean) || projectAt(process.cwd());
  KEPT = proj ? keeps(proj, AT[2]) : null;
  const target = path.join(NEW.scripts, file), handing = file === 'skillpin.mjs' && args[0] === 'run', instead = !KEPT && !handing && file && fs.existsSync(target), right = 'node "' + fwd(fs.existsSync(target) ? target : NEW.scripts) + '"', two = `Odysseus ${AT[2]}, and ${NEW.version} is installed beside it`;
  if (!KEPT && !handing && isCheck(file, args)) { console.error(`REFUSED: ${file} did not run. It was started from an old copy, ${two}. Run it from the current copy, with the same words after it: ${right}`); process.exit(2); }
  if (!process.env.ODYSSEUS_OLD_SAID && !handing) console.error(`Old copy: this is ${two}. ${KEPT ? `"${KEPT.title}" is ${KEPT.pin.off ? 'open to any copy' : 'kept on Odysseus ' + KEPT.pin.skill} on purpose, so the work goes on here.` : (instead ? 'The current copy answers instead; start that one next time: ' : 'Use the current copy: ') + right}`);
  process.env.ODYSSEUS_OLD_SAID = '1'; // the scripts this one starts do not say it again; their checks still stop
  // the answer comes from the current copy: this one would start its own old checks, be refused by them, and call finished work unfinished
  if (instead) { const r = spawnSync(process.execPath, [...process.execArgv, target, ...process.argv.slice(2)], { stdio: 'inherit' }); if (!r.error) process.exit(r.status ?? 1); }
}
// the scripts folder for every command this copy prints or saves: the newest installed copy's, or its own (the newest one, a git folder, a project kept here on purpose)
export const SCRIPTS = STALE && !KEPT ? NEW.scripts : here;
// how many older copies sit beside the newest one (0 outside the plugin manager's folder)
export const olderBeside = () => { try { return NEW ? fs.readdirSync(AT[1]).filter(v => V.test(v) && older(v, NEW.version)).length : 0; } catch { return 0; } };

// a remembered path (a card, a recipe) read back with the current version in it; a project kept on an old version on purpose is left as it is
const PATHS = /([\\/]+plugins[\\/]+cache[\\/]+[^\\/\s"']+[\\/]+odysseus[\\/]+)(\d+\.\d+\.\d+)(?![\w.-])/g;
const HOME = () => path.join(os.homedir(), '.claude', 'plugins', 'cache', 'odysseus', 'odysseus');
export function freshen(text, dir) {
  if (!/plugins[\\/]+cache/.test(text)) return text;
  const to = (NEW || newestCopy(HOME()) || {}).version; let p; try { p = dir && readP(projectAt(path.resolve(dir))); } catch { } if (!to || chosen(p)) return text;
  return text.replace(PATHS, (all, a, v) => older(v, to) ? a + to : all);
}

// For a line that outlives this version (the status line in the maker's settings, a scheduler): the words after "node" that start a script of
// whichever copy is newest on that day. An installed copy keeps a small starter in the brain folder; a git folder names its own script.
export function lasting(file) {
  if (!AT) return [path.join(here, file)];
  const run = path.join(process.env.ODYSSEUS_BRAIN || path.join(os.homedir(), '.odysseus'), 'run.mjs');
  const text = `// Written by Odysseus (skillpin.mjs): starts a script of the newest installed copy, so a saved command never names a version.
//   node run.mjs <script> [its words]
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const V = ${V}, TAIL = ${JSON.stringify(TAIL)}, ROOT = ${JSON.stringify(AT[1])};
const older = ${older};
${newestCopy}
const top = newestCopy(ROOT), file = top && process.argv[2] ? path.join(top.scripts, path.basename(process.argv[2])) : '';
if (!file || !fs.existsSync(file)) { console.error(top ? 'Say which Odysseus script to start: node run.mjs <script>. This one is not in ' + top.scripts : 'No installed Odysseus in ' + ROOT + ': install it again, or remove the line that starts this file.'); process.exit(1); }
process.argv.splice(1, 2, file); import(pathToFileURL(file).href);
`;
  let was = ''; try { was = fs.readFileSync(run, 'utf8'); } catch { }
  if (was !== text) { fs.mkdirSync(path.dirname(run), { recursive: true }); fs.writeFileSync(run, text); }
  return [run, file];
}

// every old path in a folder, as it is written there, with its replacement. Reads only
export function oldPaths(dir) {
  const hits = [], left = []; let files = 0;
  const top = r => newestCopy(r) || NEW || newestCopy(HOME());
  (function walk(d) {
    let L; try { L = fs.readdirSync(d, { withFileTypes: true }); } catch { left.push(d); return; }
    for (const e of L) {
      const p = path.join(d, e.name); let st; try { st = fs.statSync(p); } catch { continue; }
      if (st.isDirectory()) { if (e.isSymbolicLink() || e.name === 'node_modules' || /[\\/]plugins[\\/]cache$/.test(p) || path.basename(d) === '.git' && e.name !== 'hooks') continue; walk(p); continue; }
      if (!st.isFile() || /\.(jsonl|mp4|mov|mkv|webm|wav|mp3|ogg|flac|png|jpe?g|webp|gif|glb|blend|zip|gz|db|sqlite)$/i.test(e.name)) continue; // chat logs, pictures and sound start nothing
      if (st.size > 20e6) { left.push(p); continue; }
      let b; try { b = fs.readFileSync(p); } catch { left.push(p); continue; }
      files++; const text = b[0] === 0xff && b[1] === 0xfe ? b.toString('utf16le') : b.toString('utf8'); if (!/plugins[\\/]+cache/.test(text)) continue;
      const home = projectAt(d), kept = home && (() => { try { return chosen(readP(home)); } catch { return false; } })();
      text.split('\n').forEach((line, i) => { for (const m of line.matchAll(PATHS)) {
        const at = m.index, end = at + m[0].length, pre = line.slice(0, at), q = Math.max(...['"', "'", '`'].map(c => pre.lastIndexOf(c))) + 1, seg = pre.slice(q);
        const s = [...seg.matchAll(/(?:^|[\s=(])(?=(?:[A-Za-z]:|~|\$env:\w+|\$\{?\w+\}?|%\w+%|file:\/\/)?[\\/])/g)].at(-1), from = q + (s ? s.index + s[0].length : 0);
        const tail = line.slice(end).match(/^[^\s"'`)<>,;|]*/)[0].replace(/[\\.]+$/, ''), was = line.slice(from, end) + tail, cur = top(path.normalize(line.slice(from, at) + m[1].replace(/[\\/]+$/, '')));
        if (!cur || !older(m[2], cur.version)) continue;
        const there = path.join(cur.scripts, '..', '..', '..', ...tail.split(/[\\/]+/).filter(Boolean));
        hits.push({ file: p, line: i + 1, was, now: line.slice(from, end - m[2].length) + cur.version + tail, version: cur.version, missing: !fs.existsSync(there), kept, manager: e.name === 'installed_plugins.json' });
      } });
    }
  })(path.resolve(dir));
  return { hits, files, left, current: top('') };
}

// run as a command, not imported (an import under node -e has a non-path in argv[1])
const MAIN = (() => { try { return fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url)); } catch { return false; } })();
if (MAIN) {
  const [cmd, dir] = process.argv.slice(2);
  if (cmd === 'check') { const r = refusal(path.resolve(dir || '.')); console.log(r || `This copy (Odysseus ${skillVersion() || 'with no version'}) may work on this project.`); process.exit(r ? 2 : 0); }
  if (cmd === 'old') {
    const d = path.resolve(dir || '.'); if (!dir || !fs.existsSync(d) || !fs.statSync(d).isDirectory()) { console.error(dir ? `There is no folder ${d}. Name the folder with the settings, hooks or project files: node scripts/skillpin.mjs old <folder>` : 'Name the folder to look in: node scripts/skillpin.mjs old <folder>'); process.exit(1); }
    const { hits, files, left, current } = oldPaths(d); if (!current) { console.error('No installed Odysseus was found in ' + HOME() + ', so nobody can say which copy is current. Nothing was checked.'); process.exit(1); }
    for (const h of hits) console.log(`${h.file}:${h.line}\n  old: ${h.was}\n  new: ${h.manager ? 'leave it: this is the plugin manager\'s own list; claude plugin update odysseus@odysseus moves it' : h.kept ? 'leave it: this project is kept on an older version on purpose (project.json, pin)' : h.now + (h.missing ? `   (this file is not in ${h.version}: find what took its place first)` : '')}`);
    if (left.length) console.log(`Not read (too big, or not allowed): ${left.join(', ')}`);
    const n = new Set(hits.map(h => h.file)).size;
    console.log(hits.length ? `${hits.length} old path${hits.length > 1 ? 's' : ''} in ${n} file${n > 1 ? 's' : ''}, ${files} read. Nothing was changed: with the maker's yes, put each new path where its old one stands.` : `No old paths in ${d} (${files} files read; the current copy is ${current.version}).`); process.exit(0);
  }
  else if (cmd === 'run') { // the newest copy's script, in this process; when that copy cannot be loaded, this copy's own
    const name = path.basename(dir || ''), own = path.join(here, name), top = NEW && path.join(NEW.scripts, name), words = process.argv.slice(4);
    if (!name || !fs.existsSync(own) && !(top && fs.existsSync(top))) { console.error('Name one of the scripts: node scripts/skillpin.mjs run <script> [its words]'); process.exit(1); }
    const go = f => { process.argv = [process.argv[0], f, ...words]; return import(pathToFileURL(f).href); }, first = top && fs.existsSync(top) ? top : own;
    go(first).catch(e => { if (first !== own && fs.existsSync(own) && (e instanceof SyntaxError || /^ERR_/.test(e?.code || ''))) return go(own); throw e; });
  } else {
  if (cmd === 'test') {
    const fail = [], ok = (c, m) => { if (!c) fail.push(m) }, t = fs.mkdtempSync(path.join(os.tmpdir(), 'skillpin test ')), mine = skillVersion();
    const env = { ...process.env, ODYSSEUS_BRAIN: path.join(t, 'brain') }; // a throwaway brain: a self-test never writes to the maker's own
    const P = (...a) => { const r = spawnSync(process.execPath, [path.join(here, 'project.mjs'), ...a], { encoding: 'utf8', cwd: t, env }); return { s: r.status, o: (r.stdout || '') + (r.stderr || '') }; };
    try {
      ok(V.test(mine), 'this copy knows its own version: ' + mine);
      ok(older('3.119.0', '3.122.0') && !older('3.122.0', '3.119.0') && !older('3.122.0', '3.122.0') && older('3.9.9', '3.10.0'), 'versions compare as numbers');
      const made = P('new', 'Pin film', '--in', t), d = (made.o.match(/^Made (.+)$/m) || [])[1];
      ok(d && readP(d).pin?.skill === mine, 'a new project is pinned to the copy that made it: ' + JSON.stringify(d && readP(d).pin));
      ok(refusal(d) === '' && P('next', d).s === 0, 'the copy that made it works on it');
      // the real failure: a stage run by a copy older than the pin (the audit's case: a 3.119 chat on a project pinned at 3.122)
      ok(/pinned to Odysseus 3\.122\.0 and this copy is 3\.119\.0, which is older/.test(refusal(d0(t, '3.122.0'), '3.119.0')), 'a 3.119 copy is refused on a project pinned at 3.122');
      const up = mine.replace(/^(\d+)/, m => +m + 1), p = readP(d); p.pin = { skill: up, on: 'x' }; writeP(d, p);
      for (const c of [['next', d], ['stage', 'script', d], ['done', 'publish', d], ['pick', 'look', 'warli', d], ['road', d]]) { const r = P(...c); ok(r.s === 2 && /REFUSED: "Pin film" is pinned to Odysseus/.test(r.o) && /Nothing was changed/.test(r.o), `project.mjs ${c[0]} from an older copy is refused: exit ${r.s} ${r.o.trim().slice(0, 80)}`); }
      ok(!readP(d).done.publish && !(readP(d).picks || {}).look, 'and nothing was written by the refused commands');
      { const r = spawnSync(process.execPath, [path.join(here, 'agents.mjs'), 'brief', 'script', d], { encoding: 'utf8', cwd: t, env }); ok(r.status === 2 && /REFUSED: "Pin film" is pinned/.test(r.stdout + r.stderr), 'agents.mjs brief from an older copy is refused too: exit ' + r.status); }
      { const r = P('status', d); ok(r.s === 0 && /REFUSED: "Pin film" is pinned/.test(r.o) && /Script/.test(r.o), 'status still reads, with the refusal on top'); }
      { const r = P('pin', d); ok(r.s !== 0 && /--to .* --because/.test(r.o) && readP(d).pin.skill === up, 'a plain pin from an older copy does not move the pin down: ' + r.o.trim().slice(-90)); }
      { const r = P('pin', d, '--to', mine); ok(r.s !== 0 && /needs the reason in words/.test(r.o), 'down without a reason is refused'); }
      { const r = P('pin', d, '--to', mine, '--because', 'the maker said use the old one for this film'); ok(r.s === 0 && readP(d).pin.skill === mine && readP(d).pin.log?.[0]?.because, 'down with the maker\'s words moves it, and the reason is kept: ' + r.o.trim()); ok(P('next', d).s === 0, 'and the copy works again'); }
      // the off switch and the way back
      p.pin = { skill: up, on: 'x' }; writeP(d, p);
      { const r = P('pin', d, '--off'); ok(r.s !== 0 && readP(d).pin.skill === up && !readP(d).pin.off, 'off without a reason is refused'); }
      { const r = P('pin', d, '--off', '--because', 'testing an old copy on purpose'); ok(r.s === 0 && P('next', d).s === 0, 'off with a reason: any copy works: ' + r.o.trim()); }
      { const r = P('pin', d, '--to', up, '--because', 'back on'); ok(r.s === 0 && !readP(d).pin.off && P('next', d).s === 2, 'on again: the older copy is refused again'); }
      // the good piece: a project made before pins existed is untouched and still works
      const o = path.join(t, 'old'); fs.mkdirSync(o); fs.writeFileSync(pj(o), JSON.stringify({ title: 'Old film', done: {} })); fs.writeFileSync(path.join(o, 'brief.md'), '');
      ok(refusal(o) === '' && P('next', o).s === 0 && !readP(o).pin, 'a project with no pin works as before and is not pinned behind the maker\'s back');
      { const r = P('pin', o); ok(r.s === 0 && readP(o).pin.skill === mine, 'pin puts one on it: ' + r.o.trim()); }
      // what stops from an old copy (tools/old-copies.mjs runs it on real copies): every script that can refuse is named a check, or named here with no film to judge
      const NO_FILM = 'adsets archive cutboard cutout diagram distill earthdata engines estimate facefix fit grainhold load make pick rebuild scroll stock sun vet watch wordtimes'.split(' ');
      for (const f of fs.readdirSync(here).filter(f => f.endsWith('.mjs'))) { const n = f.slice(0, -4), src = fs.readFileSync(path.join(here, f), 'utf8').split('\n').filter(l => !/^\s*\/\//.test(l)).join('\n');
        ok(!/(exit\([^;\n]{0,60}\b2\b[^;\n]{0,20}\)|exitCode ?= ?[^;\n]*\b2\b)/.test(src) || CHECKS.has(n) || PART[n] || NO_FILM.includes(n) || /\b(check|verify|verdict|audit|gate|approve|handover|release|sign|judge)\b/.test(src), `${f} can refuse (exit 2) but is in none of CHECKS, PART or NO_FILM in skillpin.mjs: add its name to the one that fits`); }
      { const free = fs.readdirSync(here).filter(f => f.endsWith('.mjs') && canRefuse(f.slice(0, -4)) && !isCheck(f, ['film.mp4'])); ok(!free.length && canRefuse('facts') && !canRefuse('grade'), 'every script whose code can end with exit 2 stops from an old copy, in a list or not: ' + free.join(' ')); }
      ok(isCheck('facts.mjs', ['--before-voice', 'script.txt']) && isCheck('fit.mjs', ['ghosts', 'film.mp4']) && isCheck('agents.mjs', ['tree', 'costume', '.']) && !isCheck('megamind.mjs', ['recall', 'x']), 'the gate before the voice, the blended frames and the proof tree stop; recalling does not');
      ok([...CHECKS, ...Object.keys(PART), ...NO_FILM].every(n => fs.existsSync(path.join(here, n + '.mjs'))), 'every name in the lists is a script');
      ok(isCheck('qc.mjs', ['film.mp4']) && isCheck('grade.mjs', ['film.mp4', '--check']) && isCheck('lab.mjs', ['test', 'x']) && !isCheck('qc.mjs', ['test']) && !isCheck('grade.mjs', ['film.mp4', '--cube', 'x']) && !isCheck('project.mjs', ['status']) && !isCheck('project.mjs', ['next']), 'a check is told from reading and making');
    } finally { fs.rmSync(t, { recursive: true, force: true }); }
    if (fail.length) { console.log('skillpin self-test: FAILED\n' + fail.join('\n')); process.exit(2); }
    console.log('skillpin self-test: ok (a new project is pinned, an older copy is refused at every stage command and changes nothing, down or off only with words, an unpinned project untouched)'); process.exit(0);
    function d0(t, v) { const x = path.join(t, 'p' + v); fs.mkdirSync(x); fs.writeFileSync(pj(x), JSON.stringify({ title: 'P', pin: { skill: v } })); return x; }
  }
  console.error('node scripts/skillpin.mjs check [folder] | old <folder> | run <script> | test   (set a pin with: node scripts/project.mjs pin [folder])'); process.exit(1);
  }
}
