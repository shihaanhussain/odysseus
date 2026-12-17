#!/usr/bin/env node
// The per-shot log of a character replaced in footage (guides/local-ai.md, "Recast a person"): every shot the swap touched is
// accepted or rejected by eye, each with its reason, and a rejected shot says what happens to it. The log lives in the project
// (replace-log.json) and the watchdog reads it: no recast film goes on while a shot is undecided.
//   node scripts/replacelog.mjs init <project> --from <clip.swap.mp4.shots/swap-report.json>   one row per shot (local.mjs swap does this)
//   node scripts/replacelog.mjs mark <project> <shot> accept "<why>"                            the face, hands and moves hold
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
const file = p => path.join(p, 'replace-log.json');
const load = p => { if (!fs.existsSync(file(p))) throw Error(`No replace log in ${p}: node scripts/replacelog.mjs init ${p} --from <swap-report.json>`); return JSON.parse(fs.readFileSync(file(p), 'utf8')); };
const save = (p, L) => fs.writeFileSync(file(p), JSON.stringify(L, null, 1) + '\n');

export function init(project, report) {
  const R = JSON.parse(fs.readFileSync(report, 'utf8'));
  if (!Array.isArray(R.shots) || !R.shots.length) throw Error(`${report} lists no shots`);
  const old = fs.existsSync(file(project)) ? load(project) : null, keep = new Map((old?.shots || []).map(s => [s.shot, s]));
  const L = { clip: R.clip, who: R.who, as: R.as || null, report: path.resolve(report), shots: R.shots.map(s => ({ shot: s.shot, from: s.from, to: s.to, verdict: '', why: '', ...(keep.has(s.shot) && keep.get(s.shot).from === s.from ? pick(keep.get(s.shot)) : {}) })) };
  save(project, L); return L;
}
const pick = s => ({ verdict: s.verdict || '', why: s.why || '', ...(s.then ? { then: s.then } : {}), ...(s.on ? { on: s.on } : {}) });

export function mark(project, shot, verdict, why, then) {
  const L = load(project), s = L.shots.find(x => x.shot === String(shot).padStart(2, '0') || x.shot === String(shot));
  if (!s) throw Error(`No shot ${shot} in the log (shots ${L.shots.map(x => x.shot).join(', ')})`);
  if (!['accept', 'reject'].includes(verdict)) throw Error('The verdict is accept or reject');
  if (!why || why.trim().split(/\s+/).length < 3) throw Error('Say why in a few words: what was looked at and what was seen (the face against the reference, the hands, the moves)');
  if (verdict === 'reject' && !THEN.includes(then)) throw Error(`A rejected shot says what happens to it: --then ${THEN.join('|')}`);
  Object.assign(s, { verdict, why: why.trim(), on: new Date().toISOString().slice(0, 10) }); if (verdict === 'reject') s.then = then; else delete s.then;
  save(project, L); return s;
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
    const rep = path.join(d, 'swap-report.json'); fs.writeFileSync(rep, JSON.stringify({ clip: 'dance.mp4', who: 'Dee Mara', shots: [{ shot: '01', from: 0, to: 2.5 }, { shot: '02', from: 2.5, to: 4 }] }));
    init(d, rep); ok(check(load(d)).length === 2, 'a new log has every shot undecided');
    mark(d, 1, 'accept', 'face matches the reference, hands hold'); ok(check(load(d)).length === 1, 'an accepted shot is decided');
    let threw = false; try { mark(d, 2, 'reject', 'eyes drift at 3.1 s') } catch { threw = true } ok(threw, 'a rejection without --then is refused');
    threw = false; try { mark(d, 2, 'accept', 'ok') } catch { threw = true } ok(threw, 'a one-word reason is refused');
    mark(d, 2, 'reject', 'eyes drift at 3.1 s', 'retake'); ok(check(load(d)).length === 0, 'a rejection with its reason and what happens next is decided');
    init(d, rep); ok(load(d).shots[0].verdict === 'accept' && load(d).shots[1].then === 'retake', 'a new swap of the same shots keeps the verdicts');
    const L = load(d); L.shots[0].why = ''; ok(/accepted with no reason/.test(check(L).join()), 'a verdict with no reason is refused');
  } finally { fs.rmSync(d, { recursive: true, force: true }) }
  if (fail.length) { console.log('replacelog self-test: FAILED\n' + fail.join('\n')); process.exit(2) }
  console.log('replacelog self-test: ok (undecided refused, reasons and what happens next required, verdicts kept across a new swap)');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const a = process.argv.slice(2), opt = k => { const i = a.indexOf(k); return i < 0 ? undefined : a.splice(i, 2)[1] };
  const then = opt('--then'), from = opt('--from'), [cmd, project, ...rest] = a;
  if (cmd === 'test') selfTest();
  else if (cmd === 'init' && project && from) { const L = init(project, from); console.log(`Replace log: ${L.shots.length} shots to decide in ${file(project)}. Watch each against the reference face, then: node scripts/replacelog.mjs mark ${project} 01 accept "<what you saw>"`); }
  else if (cmd === 'mark' && project && rest.length >= 2) { const s = mark(project, rest[0], rest[1], rest.slice(2).join(' '), then); console.log(`shot ${s.shot}: ${s.verdict}${s.then ? ', then ' + s.then : ''} (${s.why})`); }
  else if (cmd === 'check' && project) {
    const L = load(project), bad = check(L), n = L.shots.length, acc = L.shots.filter(s => s.verdict === 'accept').length, rej = L.shots.filter(s => s.verdict === 'reject');
    console.log(`Replace log: ${n} shots, ${acc} accepted, ${rej.length} rejected (${rej.map(s => s.shot + ' ' + s.then).join(', ') || 'none'}), ${bad.length} open.`);
    for (const b of bad) console.log('- ' + b);
    process.exitCode = bad.length ? 2 : 0;
  } else { console.error('node scripts/replacelog.mjs init|mark|check <project> ... | test   (see the top of this file)'); process.exit(1) }
}
