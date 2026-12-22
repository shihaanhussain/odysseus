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
import './oops.js'; // plain-English errors
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const V = /^\d+\.\d+\.\d+$/;
// this copy's own version, from the VERSION file beside SKILL.md; '' when the copy has none (then nothing can be compared)
export const skillVersion = (skill = path.join(here, '..')) => { try { const v = fs.readFileSync(path.join(skill, 'VERSION'), 'utf8').trim(); return V.test(v) ? v : ''; } catch { return ''; } };
export const older = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] < y[i]; return false; };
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
  const log = [...((p.pin || {}).log || []), ...(was && was !== want || (p.pin || {}).off ? [{ on: stamp, did: `${(p.pin || {}).off ? 'on, ' : ''}${was || 'none'} -> ${want}`, ...(why ? { because: why } : {}) }] : [])];
  p.pin = { skill: want, on: stamp, ...(log.length ? { log } : {}) }; writeP(dir, p);
  return `"${p.title}" is pinned to Odysseus ${want}${was && was !== want ? ` (was ${was})` : ''}. A copy older than that refuses to work on it.`;
}

// run as a command, not imported (an import under node -e has a non-path in argv[1])
const MAIN = (() => { try { return fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url)); } catch { return false; } })();
if (MAIN) {
  const [cmd, dir] = process.argv.slice(2);
  if (cmd === 'check') { const r = refusal(path.resolve(dir || '.')); console.log(r || `This copy (Odysseus ${skillVersion() || 'with no version'}) may work on this project.`); process.exit(r ? 2 : 0); }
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
    } finally { fs.rmSync(t, { recursive: true, force: true }); }
    if (fail.length) { console.log('skillpin self-test: FAILED\n' + fail.join('\n')); process.exit(2); }
    console.log('skillpin self-test: ok (a new project is pinned, an older copy is refused at every stage command and changes nothing, down or off only with words, an unpinned project untouched)'); process.exit(0);
    function d0(t, v) { const x = path.join(t, 'p' + v); fs.mkdirSync(x); fs.writeFileSync(pj(x), JSON.stringify({ title: 'P', pin: { skill: v } })); return x; }
  }
  console.error('node scripts/skillpin.mjs check [folder] | test   (set it with: node scripts/project.mjs pin [folder])'); process.exit(1);
}
