#!/usr/bin/env node
// The per-shot log of a character replaced in footage (guides/local-ai.md, "Recast a person"): every shot the swap touched is
// accepted or rejected by eye, each with its reason, and a rejected shot says what happens to it. The log lives in the project
// (replace-log.json) and the watchdog reads it: no recast film goes on while a shot is undecided.
//   node scripts/replacelog.mjs init <project> --from <clip.swap.mp4.shots/swap-report.json>   one row per shot (local.mjs swap does this)
//   node scripts/replacelog.mjs mark <project> <shot> accept "<why>" [--clip dance.mp4]         the face, hands and moves hold (--clip with two recast clips)
//   node scripts/replacelog.mjs mark <project> <shot> reject "<why>" --then retake|cut|original   what is wrong, and what is done
//   node scripts/replacelog.mjs check <project>                                                 exit 2 while a shot is undecided or unexplained
//   node scripts/replacelog.mjs test
// Idea from lshhhhhhh/ai-school-op (accept or reject each replaced shot); none of its code or footage is used.
import './oops.js'; // plain-English errors
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const THEN = ['retake', 'cut', 'original'];
// one file per project, one log per recast clip in it: { clips: { <clip>: { who, as, report, shots } } }
const file = p => path.join(p, 'replace-log.json');
const all = p => { if (!fs.existsSync(file(p))) throw Error(`No replace log in ${p}: node scripts/replacelog.mjs init ${p} --from <swap-report.json>`); return JSON.parse(fs.readFileSync(file(p), 'utf8')); };
const save = (p, A) => fs.writeFileSync(file(p), JSON.stringify(A, null, 1) + '\n');
const load = (p, clip) => { const A = all(p), keys = Object.keys(A.clips || {}); const k = clip ? keys.find(c => c === path.resolve(clip) || path.basename(c) === path.basename(clip)) : keys.length === 1 ? keys[0] : null;
  if (!k) throw Error(clip ? `No log for ${clip} (logged: ${keys.map(c => path.basename(c)).join(', ')})` : `${keys.length} recast clips are logged: name one with --clip (${keys.map(c => path.basename(c)).join(', ')})`); return { A, k, L: A.clips[k] }; };

export function init(project, report) {
  const R = JSON.parse(fs.readFileSync(report, 'utf8'));
  if (!Array.isArray(R.shots) || !R.shots.length) throw Error(`${report} lists no shots`);
  const A = fs.existsSync(file(project)) ? all(project) : { clips: {} }, clip = path.resolve(R.clip || report), old = A.clips[clip], keep = new Map((old?.shots || []).map(s => [s.shot, s]));
  // a verdict stays only for the very same take: same clip, same shot, same start and end, same seed (a new swap re-renders every shot)
  const same = (o, s) => o && o.from === s.from && o.to === s.to && o.seed !== undefined && o.seed === s.seed;
  const L = { who: R.who, as: R.as || null, report: path.resolve(report), shots: R.shots.map(s => ({ shot: s.shot, from: s.from, to: s.to, seed: s.seed, verdict: '', why: '', ...(same(keep.get(s.shot), s) ? pick(keep.get(s.shot)) : {}) })) };
  A.clips[clip] = L; save(project, A); return L;
}
const pick = s => ({ verdict: s.verdict || '', why: s.why || '', ...(s.then ? { then: s.then } : {}), ...(s.on ? { on: s.on } : {}) });

export function mark(project, shot, verdict, why, then, clip) {
  const { A, L } = load(project, clip), s = L.shots.find(x => x.shot === String(shot).padStart(2, '0') || x.shot === String(shot));
  if (!s) throw Error(`No shot ${shot} in the log (shots ${L.shots.map(x => x.shot).join(', ')})`);
  if (!['accept', 'reject'].includes(verdict)) throw Error('The verdict is accept or reject');
  if (!why || why.trim().split(/\s+/).length < 3) throw Error('Say why in a few words: what was looked at and what was seen (the face against the reference, the hands, the moves)');
  if (verdict === 'reject' && !THEN.includes(then)) throw Error(`A rejected shot says what happens to it: --then ${THEN.join('|')}`);
  Object.assign(s, { verdict, why: why.trim(), on: new Date().toISOString().slice(0, 10) }); if (verdict === 'reject') s.then = then; else delete s.then;
  save(project, A); return s;
}

export function check(L) {
  const bad = [];
  for (const s of L.shots) {
    const at = `shot ${s.shot} (${(+s.from).toFixed(1)}-${(+s.to).toFixed(1)} s)`;
    if (!s.verdict) bad.push(`${at}: not decided; watch it against the reference face and mark it accept or reject`);
    else if (!s.why) bad.push(`${at}: ${s.verdict}ed with no reason`);
    else if (s.verdict === 'reject' && !THEN.includes(s.then)) bad.push(`${at}: rejected, but nothing says what happens to it (retake, cut or original)`);
  }
  return bad;
}

function selfTest() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'replacelog test ')), fail = [], ok = (c, m) => { if (!c) fail.push(m) };
  try {
    const rep = path.join(d, 'swap-report.json'), put = (seed, clip = 'dance.mp4') => fs.writeFileSync(rep, JSON.stringify({ clip: path.join(d, clip), who: 'Dee Mara', shots: [{ shot: '01', from: 0, to: 2.5, seed }, { shot: '02', from: 2.5, to: 4, seed: seed + 1 }] }));
    const L0 = () => load(d).L;
    put(5); init(d, rep); ok(check(L0()).length === 2, 'a new log has every shot undecided');
    mark(d, 1, 'accept', 'face matches the reference, hands hold'); ok(check(L0()).length === 1, 'an accepted shot is decided');
    let threw = false; try { mark(d, 2, 'reject', 'eyes drift at 3.1 s') } catch { threw = true } ok(threw, 'a rejection without --then is refused');
    threw = false; try { mark(d, 2, 'accept', 'ok') } catch { threw = true } ok(threw, 'a one-word reason is refused');
    mark(d, 2, 'reject', 'eyes drift at 3.1 s', 'retake'); ok(check(L0()).length === 0, 'a rejection with its reason and what happens next is decided');
    init(d, rep); ok(L0().shots[0].verdict === 'accept' && L0().shots[1].then === 'retake', 'the same takes logged again keep their verdicts');
    put(9); init(d, rep); ok(check(L0()).length === 2, 'a new swap (new seeds) is decided again: the old verdicts were about other frames');
    put(3, 'other.mp4'); init(d, rep); ok(Object.keys(all(d).clips).length === 2, 'a second recast clip gets its own log');
    threw = false; try { mark(d, 1, 'accept', 'face matches the reference') } catch (e) { threw = /name one with --clip/.test(e.message) } ok(threw, 'with two clips, mark asks which');
    mark(d, 1, 'accept', 'face matches the reference', undefined, 'other.mp4'); ok(load(d, 'other.mp4').L.shots[0].verdict === 'accept' && load(d, 'dance.mp4').L.shots[0].verdict === '', 'each clip keeps its own verdicts');
    const L = load(d, 'other.mp4').L; L.shots[0].why = ''; ok(/accepted with no reason/.test(check(L).join()), 'a verdict with no reason is refused');
  } finally { fs.rmSync(d, { recursive: true, force: true }) }
  if (fail.length) { console.log('replacelog self-test: FAILED\n' + fail.join('\n')); process.exit(2) }
  console.log('replacelog self-test: ok (undecided refused, reasons and what happens next required, verdicts kept only for the same takes, one log per clip)');
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  const a = process.argv.slice(2), opt = k => { const i = a.indexOf(k); return i < 0 ? undefined : a.splice(i, 2)[1] };
  const then = opt('--then'), from = opt('--from'), clip = opt('--clip'), [cmd, project, ...rest] = a;
  if (cmd === 'test') selfTest();
  else if (cmd === 'init' && project && from) { const L = init(project, from); console.log(`Replace log: ${L.shots.length} shots to decide in ${file(project)}. Watch each against the reference face, then: node scripts/replacelog.mjs mark ${project} 01 accept "<what you saw>"`); }
  else if (cmd === 'mark' && project && rest.length >= 2) { const s = mark(project, rest[0], rest[1], rest.slice(2).join(' '), then, clip); console.log(`shot ${s.shot}: ${s.verdict}${s.then ? ', then ' + s.then : ''} (${s.why})`); }
  else if (cmd === 'check' && project) {
    const A = all(project), C = Object.entries(A.clips || {}), shots = C.flatMap(([, L]) => L.shots), bad = C.flatMap(([c, L]) => check(L).map(b => `(${path.basename(c)}) ${b}`)), acc = shots.filter(s => s.verdict === 'accept').length, rej = shots.filter(s => s.verdict === 'reject');
    console.log(`Replace log: ${C.length} clip(s), ${shots.length} shots, ${acc} accepted, ${rej.length} rejected (${rej.map(s => s.shot + ' ' + s.then).join(', ') || 'none'}), ${bad.length} open.`);
    for (const b of bad) console.log('- ' + b);
    process.exitCode = bad.length ? 2 : 0;
  } else { console.error('node scripts/replacelog.mjs init|mark|check <project> ... | test   (see the top of this file)'); process.exit(1) }
}
