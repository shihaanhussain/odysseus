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
// Run sign, pilot or off without --words first: it prints the question to put to the maker, word for word. Their whole reply is the --words, and
// it counts only when it is a plain yes the maker typed after that question (makersaid.mjs): an assistant cannot sign, start a pilot or switch the gate off by itself.
// A project with no script stage on its road (skipped with a reason: project.mjs road <project> --skip script --why "...") is signed
// on brief.md instead. A script the maker sent back (agents.mjs gate script --redo) ends the Greenlight until it is approved again.
// The words are the maker's, typed by the maker or copied from what they wrote: an agent never writes them for the maker.
import './oops.js'; // plain-English errors
import { granted, needYes } from './makersaid.mjs'; import { note, noted } from './makernotes.mjs'; import fs from 'node:fs';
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
// what each yes was asked for, word for word: greenlight.json and project.json come with the project and anybody can write them, so each
// counts only when the maker's yes to these very words is in their own record (makersaid.mjs, granted)
const ASK = {
  sign: (locked, h) => `the Greenlight on ${locked} (${h.slice(0, 12)}): paid work may start from these exact words.`,
  off: 'switching the Greenlight gate off for this project: paid work without a yes to the script',
  pilot: x => `a small paid test of "${x.mode}", at most ${x.cap} ${x.unit}`,
};
const isOff = (p, d) => !!p.greenlightOff && granted(ASK.off, d) && !noted('off ended', d); // turned back on: only a new yes switches it off again
const lockedName = p => ((p.skip || {}).script ? 'brief.md' : 'script.txt');
// a paid job with no script (one picture, a thumbnail): a new project still has the script stage on its road, so the refusals name the way
const NOSCRIPT = 'A job with no script (one picture, a thumbnail): node scripts/project.mjs road <project> --skip script --why "<why, in the maker\'s words>", and the Greenlight is then signed on brief.md.';
// Is paid or batch work allowed in this project now? { ok, why, off }
export function state(d) {
  const p = readJ(pjf(d)); if (!p) return { ok: false, why: `No project.json in ${d}.` };
  if (isOff(p, d)) return { ok: true, off: true, why: `The Greenlight gate is off for this project (the maker, ${p.greenlightOff.date}: "${p.greenlightOff.words}").` };
  const g = readJ(glf(d)), S = 'node scripts/greenlight.mjs', NOREC = 'is in the project\'s files but not in the maker\'s own record on this computer (signed on another computer, before the record was kept, the folder was moved, or not by them)';
  if (p.greenlightOff && !g?.sha256) return { ok: false, why: `The off switch for the Greenlight ${NOREC}, so the gate is on. Ask the maker, then: ${S} off <project>, or sign the script: ${S} sign <project>. Each prints the question to put to them.` };
  if (!g || !g.sha256) return { ok: false, why: `No Greenlight yet: the maker has not said yes to this script. Nothing paid and no batch starts before it. Ask for it: ${S} sign <project> prints the question to put to them. A small test first is a pilot: ${S} pilot <project> --mode "<what could fail>" --cap <n>. ${NOSCRIPT}` };
  // the yes was to an approved script: sent back by the maker (or its approval gone), it covers nothing, though no word has changed yet.
  // Several chats work one video, and a chat in the middle of a batch must stop at the maker's no.
  if (lockedName(p) === 'script.txt' && !(p.approved || {}).script) return { ok: false, why: `${(p.redo || {}).script ? `The maker sent the script back after the Greenlight of ${g.signed} ("${p.redo.script}")` : `The script stage is not approved now, so the Greenlight of ${g.signed} does not hold`}. Nothing paid and no batch until the script is through its gate again (node scripts/agents.mjs gate script <project>) and the maker has said yes to it; if a word changed: ${S} sign <project>.` };
  if ((g.locked || 'script.txt') !== lockedName(p)) return { ok: false, why: `The Greenlight of ${g.signed} was a yes to ${g.locked}, and this project now has a script: nothing paid until the maker has read script.txt and said yes: ${S} sign <project>.` };
  const now = sha(path.join(d, g.locked || 'script.txt'));
  if (now !== g.sha256) return { ok: false, why: `The ${g.locked || 'script.txt'} changed after the Greenlight of ${g.signed} (${now ? 'its words are not the ones the maker said yes to' : 'it is empty or gone'}). Nothing paid until the maker has read the new one and said yes again: ${S} sign <project>.` };
  if (!granted(ASK.sign(g.locked || 'script.txt', g.sha256), d)) return { ok: false, why: `The Greenlight of ${g.signed} ${NOREC}. Nothing is lost and the script has not changed: show the maker the script once more and ask again: ${S} sign <project>.` };
  return { ok: true, why: `Greenlight of ${g.signed}: "${g.words}".` };
}
// a pilot the maker allowed: the row, or null. With the project's folder it must be in the maker's own record too, at this cap
export const pilotOf = (p, mode, d) => (p.pilots || []).find(x => x.mode.toLowerCase() === String(mode || '').toLowerCase().trim() && (!d || granted(ASK.pilot(x), d))) || null;
// what a pilot has spent: { spent } or { spent, why }. It only goes up: the project's figure may not be below zero or below this computer's own note
const pot = x => `pilot ${x.mode.toLowerCase()} ${x.unit}`;
export const keepSpent = (x, d) => note(pot(x), d, x.spent);
export function pilotUsed(x, d) {
  const kept = Math.max(0, +noted(pot(x), d) || 0), n = x.spent === undefined ? 0 : x.spent; if (typeof n === 'number' && n >= kept) return { spent: n };
  return { spent: kept, why: `project.json says the pilot "${x.mode}" has spent ${n} ${x.unit}, but ${kept} ${kept ? 'is on record for it on this computer' : 'is the least it can be'}, and a pilot's spending never goes down. Put "spent": ${kept} back for it in project.json, then run this again.` };
}
// before the script is approved, may this (a look test, an asset loop) start? '' = yes, else the refusal. --pilot "<mode>" names an allowed pilot.
export function early(d, pilot) {
  const p = readJ(pjf(d)); if (!p || isOff(p, d)) return '';
  if ((p.skip || {}).script || (p.approved || {}).script) return '';
  if (pilot && pilotOf(p, pilot, d)) return '';
  return `The script is not approved yet, so nothing is built on it: the look and the assets come after the script (${p.title || path.basename(d)}). Finish and hand in the script first (node scripts/agents.mjs gate script <project>). A small test before that is a pilot the maker allows: node scripts/greenlight.mjs pilot <project> --mode "<what could fail>" --cap <n>, then add --pilot "<mode>" here.`;
}

const isMain = process.argv[1] && ((a, b) => { try { return fs.realpathSync(path.resolve(a)) === fs.realpathSync(b); } catch { return path.resolve(a) === b; } })(process.argv[1], fileURLToPath(import.meta.url));
if (isMain) {
  const argv = process.argv.slice(2), o = {}, pos = [];
  for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) o[argv[i].slice(2)] = argv[i + 1] === undefined || argv[i + 1].startsWith('--') ? true : argv[++i]; else pos.push(argv[i]);
  const [cmd, dir] = pos, str = k => (o[k] && o[k] !== true ? String(o[k]).trim() : ''), stop = (m, c = 2) => { console.error(m); process.exit(c); };
  const today = () => new Date().toISOString().slice(0, 10);
  // the words are held against what the maker typed (makersaid.mjs, the one reader): an assistant cannot sign, start a pilot or open the gate by itself
  // easy: the words that belong to this one question, the only ones a reply may hold beside a plain yes
  const words = (d, what, easy, since = Date.now() - 36e5) => needYes(str('words'), what, { folder: d, since, ask: easy, flag: '--words' }).said;
  const need = () => { const d = path.resolve(dir || '.'); if (!fs.existsSync(pjf(d))) stop(`No project.json in ${d}.`, 1); return d; };
  const save = (d, fn) => { const p = readJ(pjf(d)); fn(p); fs.writeFileSync(pjf(d), JSON.stringify(p, null, 2) + '\n'); return p; };

  if (cmd === 'sign') {
    const d = need(), p = readJ(pjf(d)), locked = lockedName(p);
    if (locked === 'script.txt' && !(p.approved || {}).script) stop(`Not signed: the script stage is not approved${(p.redo || {}).script ? ' (it was sent back: ' + p.redo.script + ')' : ''}. Its check and the watchdog come first: node scripts/agents.mjs gate script ${d}\n${NOSCRIPT}`);
    const h = sha(path.join(d, locked)); if (!h) stop(`Not signed: ${locked} is empty or missing. The Greenlight is a yes to words the maker has read.`);
    // the last gate before a paid voice: the exact words signed are checked against the fact sheet (a script changed after its stage was approved too)
    if (locked === 'script.txt') { const f = spawnSync(process.execPath, [path.join(here, 'facts.mjs'), '--before-voice', path.join(d, locked), '--facts', path.join(d, 'facts.md'), '--timeless'], { encoding: 'utf8' }); if (f.status) stop(`Not signed: ${(f.stdout + f.stderr).trim()}`); }
    // the look: when a test still was made, the look gate must pass on it (plan clean, the maker's yes on that exact still)
    const hasTest = fs.existsSync(path.join(d, 'look', 'look-test.jpg')); let look = 'no test still yet';
    if (hasTest) { const r = spawnSync(process.execPath, [path.join(here, 'lookgate.mjs'), 'check', d], { encoding: 'utf8' }); if (r.status) stop(`Not signed: the look gate refuses the test still.\n${(r.stdout + r.stderr).trim()}`); look = 'the look gate passes on the test still'; }
    const still = hasTest ? fs.readdirSync(path.join(d, 'look')).find(f => /^test-still\./.test(f)) : '';
    const g = { words: '', ...(str('when') ? { when: str('when') } : {}), signed: new Date().toISOString().slice(0, 16).replace('T', ' '), locked, sha256: h, lookSlug: (p.picks || {}).look || p.look || '', look, ...(still ? { testStill: still, testStillSha256: crypto.createHash('sha256').update(fs.readFileSync(path.join(d, 'look', still))).digest('hex') } : {}), caps: p.caps || {} };
    try { const c = contractCopy(d); if (c) g.contract = c; } catch (e) { stop('Not signed: ' + e.message + '. The Greenlight names the channel rules it was given under; fix the file or ask the maker.'); }
    g.words = words(d, ASK.sign(locked, h), 'sign signed start the greenlight script brief paid work', fs.statSync(path.join(d, locked)).mtimeMs - 1000); // last, so a refusal above never uses their yes up
    const old = readJ(glf(d)); if (old) g.earlier = [...(old.earlier || []), { signed: old.signed, sha256: old.sha256, words: old.words }]; // an earlier yes is kept, never dropped
    fs.writeFileSync(glf(d), JSON.stringify(g, null, 2) + '\n');
    console.log(`Greenlight signed on ${locked} (${h.slice(0, 12)}): "${g.words}". Look: ${look}.${g.contract ? ` Under the channel contract version ${g.contract.version} (${g.contract.rules.length} rule${g.contract.rules.length > 1 ? 's' : ''}, copied in).` : ''}${Object.keys(g.caps).length ? '' : ' No cap is set yet: spend.mjs <project> --cap <n> before the first paid call.'}\nThe price is still said and a yes waited for before every spend (spend.mjs --check). One changed word of ${locked} ends this Greenlight.`);
    process.exit(0);
  }
  if (cmd === 'check') { const s = state(need()); console.log(s.why); process.exit(s.ok ? 0 : 2); }
  if (cmd === 'pilot') {
    const d = need(), mode = str('mode'), cap = +str('cap').replace(/[,$£€]/g, ''), unit = str('unit') || 'credits';
    if (!mode) stop('Name what could fail: --mode "the voice take" (one pilot per failure mode).');
    if (!(cap > 0)) stop('A pilot has a cap: --cap <n> (the most it may cost).');
    if (pilotOf(readJ(pjf(d)), mode, d)) stop(`There is already a pilot for "${mode}" on this project: one pilot per failure mode. If it failed again, that is a new decision for the maker, not a second pilot.`);
    const w = words(d, ASK.pilot({ mode, cap, unit }), `allow a small paid test at most ${cap} ${unit}`), spent = pilotUsed({ mode, unit }, d).spent; keepSpent({ mode, unit, spent }, d); // allowed again, it goes on from what it has spent
    save(d, p => { p.pilots = [...(p.pilots || []).filter(x => x.mode.toLowerCase() !== mode.toLowerCase()), { mode, cap, unit, words: w, date: today(), spent }]; });
    console.log(`Pilot allowed: "${mode}", at most ${cap} ${unit} ("${w}")${spent ? `, of which ${spent} is already spent` : ''}. Before its paid call: node scripts/spend.mjs ${d} --check <n> --pilot "${mode}" --tool "<tool>" --shot "<shot>"${unit === 'credits' ? '' : ' --unit ' + unit} (its free try and price go on record first: --free, --ask).\nAfter it, log it: node scripts/spend.mjs ${d} --add <n> --tool "<tool>" --shot "<shot>"${unit === 'credits' ? '' : ' --unit ' + unit} (it counts against this pilot's cap).`); process.exit(0);
  }
  if (cmd === 'off') { const d = need(), w = words(d, ASK.off, 'switch switched turn turned off the greenlight gate', Math.max(Date.now() - 36e5, +noted('off ended', d) || 0)); note('off ended', d, false); /* only a yes typed since the last "on" */ save(d,p => { p.greenlightOff = { words: w, date: today() }; p.overrides = [...(p.overrides || []), { date: today(), stage: 'greenlight', by: 'greenlight.mjs off', because: w }]; }); console.log(`The Greenlight gate is off for this project ("${w}"). It is listed in project.mjs status. Back on: node scripts/greenlight.mjs on ${d}`); process.exit(0); }
  if (cmd === 'on') { const d = need(); const kept = note('off ended', d, Date.now()); save(d, p => { delete p.greenlightOff; }); if (!kept) stop('The gate is on again, but ~/.odysseus cannot be written, so an old off put back into project.json by hand would count again. Free that folder and run this once more.', 1); const s = state(d); console.log(`The Greenlight gate is on again. ${s.why}`); process.exit(0); }

  console.log(fs.readFileSync(new URL(import.meta.url), 'utf8').split('\n').filter(l => l.startsWith('//')).map(l => l.slice(3)).join('\n'));
}
