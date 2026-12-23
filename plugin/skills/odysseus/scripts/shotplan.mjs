#!/usr/bin/env node
// The shot plan of a voiced film, made from the times its words are really said (audit of 15 Dec, G1: a long form was one picture, or
// equal slices with no tie to the words). A cut lands just before a line, every shot is 4 to 8 seconds, and each one waits for its own
// picture, named after its words, so a picture can never sit under the wrong line.
//   node scripts/shotplan.mjs plan <folder> --voice vo.wav [--script script.txt] [--fps 24]     writes shots.json and pictures.md
//   node scripts/shotplan.mjs check <folder> [--still a.png,b.png]                              every shot has its picture, or exit 2
//   node scripts/shotplan.mjs test
// An approved screenplay (screenplay.json in the project) is the plan: its beats are the shots, in its order, each on its own words; a
// beat over 8 s is cut into shots on its lines. The voice decides the times, the screenplay decides what is seen.
// Pictures go in <folder>/stills/ (or make/) under the shot's name (01-the-nose-drops.png, or .mp4 for a clip), or in shot order with --still.
import './oops.js'; // plain-English errors
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { wordTimes, timeWords, scriptLines } from './wordtimes.mjs';
import { norm } from './lyrics.mjs';

export const SHOT = { min: 4, best: 6, max: 8 }, LONG = 30; // seconds: a film over LONG needs a picture of its subject for every shot
export const PIC = /\.(png|jpe?g|webp)$/i, CLIP = /\.(mp4|mov|webm|mkv)$/i;
const read = f => JSON.parse(fs.readFileSync(f, 'utf8')), sha = f => createHash('sha1').update(fs.readFileSync(f)).digest('hex');
const slug = t => t.split(/\s+/).map(norm).filter(Boolean).slice(0, 4).join('-').slice(0, 40) || 'shot', mmss = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

// where to cut a run of words between two times: shots near 6 s, inside 4 to 8, on a line start, else at a comma. A short line gets a
// shorter shot (never under 2 s) before a cut lands inside a phrase
export function cuts(W, from, to) {
  const n = W.length; if (to - from <= SHOT.max || n < 2) return [];
  const at = i => i === 0 ? from : i === n ? to : cutAt(W, i), cost = Array(n + 1).fill(Infinity), prev = Array(n + 1).fill(0); cost[0] = 0;
  const edge = i => i === n ? 0 : W[i].para !== W[i - 1].para ? -1 : W[i].line !== W[i - 1].line ? 0 : /[,;:–—]$/.test(W[i - 1].word) ? 5 : 16;
  for (let j = 1; j <= n; j++) for (let i = j - 1; i >= 0; i--) { const len = at(j) - at(i); if (len > SHOT.max && i < j - 1) break;
    const c = cost[i] + .15 * (len - SHOT.best) ** 2 + (len < SHOT.min ? 3 + 5 * (SHOT.min - len) + (len < 2 ? 60 : 0) : 0) + (len > SHOT.max ? 40 * (len - SHOT.max) : 0) + edge(j); if (c < cost[j]) { cost[j] = c; prev[j] = i } }
  const out = []; for (let j = prev[n]; j > 0; j = prev[j]) out.unshift(j); return out;
}
// the cut sits in the pause before a word, at most 0.12 s ahead of it
const cutAt = (W, i) => W[i].start - Math.min(.12, Math.max(0, W[i].start - W[i - 1].end) / 2);

// beats of an approved screenplay on the words of the take: [{ from, to, words, beat }]
function onBeats(P, W, T) {
  const B = P.beats.map(b => ({ b, say: norm(b.words || '') === 'none' ? [] : String(b.words || '').split(/\s+/).filter(w => norm(w)) })); let k = 0;
  const spoken = B.reduce((s, x) => s + x.say.length, 0); if (spoken !== W.length) throw Error(`The screenplay says ${spoken} words and the script ${W.length}: they must be the same words before the shots are planned`);
  for (const x of B) { x.words = W.slice(k, k + x.say.length); x.say.forEach((w, i) => { if (norm(w) !== norm(x.words[i].word)) throw Error(`The screenplay and the script differ at "${x.say.slice(Math.max(0, i - 2), i + 3).join(' ')}": the script says "${x.words[i].word}"`) }); if (x.words.length) x.at = k ? cutAt(W, k) : 0; k += x.say.length }
  // a beat with no words shares the time of the words around it, by the lengths the screenplay gave them
  if (!spoken) B[0].at = 0;
  for (let i = 0; i < B.length;) { let j = i + 1; while (j < B.length && B[j].at === undefined) j++; const a = B[i].at ?? 0, end = j < B.length ? B[j].at : T, sum = B.slice(i, j).reduce((s, x) => s + x.b.frames, 0); let t = a; for (let q = i; q < j; q++) { B[q].from = t; t += (end - a) * B[q].b.frames / sum; B[q].to = t } i = j }
  return B;
}
export function planShots(words, T, { fps = 24, screenplay = null } = {}) {
  const runs = screenplay ? onBeats(screenplay, words, T) : [{ from: 0, to: T, words }], shots = [], f = t => Math.round(t * fps);
  // a beat is cut only where its words carry it: a phrase, or a line with a long silence round it, stays the one shot the screenplay asked for
  const inside = r => { const c = cuts(r.words, r.from, r.to), e = [r.from, ...c.map(i => cutAt(r.words, i)), r.to]; return r.b && (e.some((x, i) => i && x - e[i - 1] > SHOT.max + .05) || c.some(i => r.words[i].line === r.words[i - 1].line && !/[,;:–—]$/.test(r.words[i - 1].word))) ? [] : c };
  for (const r of runs) { const C = [0, ...inside(r), r.words.length].filter((x, i, a) => !i || x > a[i - 1]);
    for (let i = 0; i < Math.max(1, C.length - 1); i++) { const W = r.words.slice(C[i], C[i + 1] ?? r.words.length), a = i ? cutAt(r.words, C[i]) : r.from, first = W[0], b = r.b;
      shots.push({ start: f(a), words: W.map(w => w.word).join(' '), turn: !!first && first.para !== (words[words.indexOf(first) - 1]?.para ?? first.para), ...(b ? { beat: screenplay.beats.indexOf(b) + 1, action: b.action, move: b.move, framing: [b.framing, b.angle, b.lens].filter(Boolean).join(', ') } : {}) }) } }
  shots[0].start = 0; return shots.map((s, i) => { const end = shots[i + 1] ? shots[i + 1].start : f(T); return { id: String(i + 1).padStart(2, '0') + '-' + slug(s.words || s.action || ''), n: i + 1, ...s, frames: end - s.start, from: s.start / fps, to: end / fps } });
}
// the picture of each shot: by its name in stills/ (the number may change when the script does, the words may not), or by order
export function pictures(plan, dir, list = null) {
  const files = ['stills', 'make'].map(x => path.join(dir, x)).filter(x => fs.existsSync(x)).flatMap(x => fs.readdirSync(x).filter(f => PIC.test(f) || CLIP.test(f)).map(f => path.join(x, f))), stem = f => path.basename(f).replace(/\.\w+$/, '').toLowerCase(), key = s => s.replace(/^\d+-/, ''), why = [];
  if (list) { if (list.length !== plan.shots.length) why.push(`${list.length} picture${list.length === 1 ? '' : 's'} given for ${plan.shots.length} shots: give one per shot, in the order of pictures.md`); const gone = list.filter(f => !fs.existsSync(f)); if (gone.length) why.push('not found: ' + gone.join(', ')) }
  const shots = plan.shots.map((s, i) => { let f = null; if (list) f = list[i] && fs.existsSync(list[i]) ? path.resolve(list[i]) : null; else { const same = plan.shots.filter(x => key(x.id) === key(s.id)).length === 1, hit = files.find(x => stem(x) === s.id) || (same && files.filter(x => key(stem(x)) === key(s.id)).length === 1 && files.find(x => key(stem(x)) === key(s.id))); f = hit || null } return { ...s, ...(f ? { file: f } : {}) } });
  const miss = shots.filter(s => !s.file); if (!list && miss.length) why.push(`${miss.length} of ${shots.length} shots have no picture (first: ${miss.slice(0, 3).map(s => s.id).join(', ')})`);
  if (!why.length) { const h = shots.map(s => sha(s.file)), kinds = new Set(h).size, need = Math.min(shots.length, Math.ceil(plan.seconds / SHOT.max)), held = shots.filter(s => PIC.test(s.file) && s.to - s.from > SHOT.max + .5), twice = shots.filter((s, i) => i && h[i] === h[i - 1]);
    if (held.length) why.push(`one still held for ${(held[0].to - held[0].from).toFixed(0)} s under ${held[0].id}: that shot needs a clip`);
    if (twice.length) why.push(`the same picture under two shots in a row at ${twice.slice(0, 3).map(s => mmss(s.from)).join(', ')}: that is one long hold`); if (kinds < need) why.push(`${kinds} different picture${kinds === 1 ? '' : 's'} for ${Math.round(plan.seconds)} s: at least ${need} are needed, one for every ${SHOT.max} s`) }
  return { shots, why };
}
export const ask = plan => `# Pictures to make: one per shot\n\nMake each picture (or clip) of what its words say, in the film's style, and save it in stills/ under the name shown.\n\n| Shot | Time | Save as | What is said${plan.shots.some(s => s.action) ? ' | What is seen (screenplay)' : ''} |\n|---|---|---|---${plan.shots.some(s => s.action) ? '|---' : ''}|\n` + plan.shots.map(s => `| ${s.n} | ${mmss(s.from)} to ${mmss(s.to)} | ${s.id}.png | ${(s.words || '(no words)').replace(/\|/g, '/')}${plan.shots.some(x => x.action) ? ` | ${[s.action, s.framing].filter(Boolean).join('; ').replace(/\|/g, '/')}` : ''} |`).join('\n') + '\n';

// the approved screenplay of the project this folder belongs to, or null when it has none; an unapproved one stops the plan
export async function screenplayOf(dir) {
  for (const d of [dir, path.dirname(path.resolve(dir))]) { const f = path.join(d, 'screenplay.json'); if (!fs.existsSync(f)) continue; const Q = fs.existsSync(path.join(d, 'project.json')) ? read(path.join(d, 'project.json')) : {}, m = fileURLToPath(new URL('./screenplay.mjs', import.meta.url));
    if (d !== dir && path.basename(path.resolve(dir)) === 'short') return null; // the Short is its own cut with its own words, not the film's beats
    const bad = fs.existsSync(m) ? (await import(pathToFileURL(m).href)).check(d, Q) : Q.directorDecision?.by && Q.screenplay && Q.directorDecision.revision === Q.screenplay ? '' : 'the director has not approved this screenplay';
    if (bad) throw Error(`The shots are planned from the approved screenplay only: ${bad.replace(/^Screenplay: /, '')}`); return read(f) } return null;
}
// where the plan's own take is, from the project folder when it is inside it (so the folder can be moved)
const takePath = (dir, voice) => { const r = path.relative(path.resolve(dir), path.resolve(voice)); return (/^\.\.|^\w:|^\//.test(r) ? path.resolve(voice) : r).replace(/\\/g, '/') };
// was the plan made from another take? The take it names is compared; when that file is gone, only files beside the plan that are a voice by
// their name count: never the mix's own stems (mixplan.mjs), a bound door sound or the music
export function otherTake(plan, dir) {
  const own = plan.take && path.resolve(dir, plan.take); if (own && fs.existsSync(own)) return sha(own) !== plan.voice;
  const near = [dir, path.join(dir, 'sound')].filter(x => fs.existsSync(x)).flatMap(x => fs.readdirSync(x).filter(f => /\.(wav|mp3|m4a|flac|aac|ogg)$/i.test(f) && /voice|narrat|take|(^|[^a-z])vo([^a-z]|$)/i.test(f) && !/^voice-stem\./i.test(f)).map(f => path.join(x, f)));
  return near.length > 0 && !near.some(f => sha(f) === plan.voice);
}
// voice and script to shots.json, words.json and pictures.md
export async function plan(dir, voice, text, { fps = 24, seconds, words } = {}) {
  const W = words || wordTimes(voice, text); if (W.why) return { why: W.why };
  const T = +(seconds || W.seconds + .8), P = { fps, seconds: Math.round(T * fps) / fps, voice: sha(voice), take: takePath(dir, voice), screenplay: false, shots: [] }, S = await screenplayOf(dir);
  if (S) { const page = S.beats.reduce((n, b) => n + b.frames, 0) / S.fps; if (Math.abs(T - page) / page > .1) return { why: `The take makes a film of ${T.toFixed(1)} s and the approved screenplay is ${page.toFixed(1)} s, more than 10 % apart. The page and the take must agree: one whole new take at the screenplay's pace, its pauses included, or the screenplay's lengths changed and approved again. A take is never stretched or cut up to fit.` } }
  P.screenplay = !!S; P.shots = planShots(W.words, T, { fps, screenplay: S });
  fs.writeFileSync(path.join(dir, 'words.json'), JSON.stringify(W, null, 1)); fs.writeFileSync(path.join(dir, 'shots.json'), JSON.stringify(P, null, 1)); fs.writeFileSync(path.join(dir, 'pictures.md'), ask(P));
  return { plan: P, words: W };
}

async function selfTest() {
  const fail = [], ok = (c, m) => { if (!c) fail.push(m) }, d = fs.mkdtempSync(path.join(os.tmpdir(), 'shotplan test '));
  try {
    // nine minutes of words at an uneven pace: every shot inside 4 to 8 s, nearly all on a line start, no gap, nothing over the end
    const text = Array.from({ length: 110 }, (_, i) => (i % 9 === 0 && i ? '\n' : '') + Array.from({ length: 5 + (i * 7) % 13 }, (_, k) => 'word' + i + 'x' + k).join(' ') + (i % 4 ? '.' : ', and more of it here.')).join('\n'), L = scriptLines(text);
    let t = .3; const H = L.flatMap((l, i) => { t += .45; return l.text.split(' ').map((w, k) => { const s = t; t += .24 + .14 * ((i * 5 + k * 3) % 7) / 7; return { w: norm(w), s, e: t - .03 } }) }), T = t + .8, W = timeWords(L, H, t);
    const S = planShots(W.words, T, { fps: 24 }), len = S.map(s => s.to - s.from), onLine = S.slice(1).filter(s => { const w = W.words.find(w => w.start >= s.from - .03); return !W.words.some(x => x.line === w.line && x.start < w.start) });
    ok(S.length > T / 8 && len.every(x => x <= 8.05), `every shot is 8 s or less over ${T.toFixed(0)} s: longest ${Math.max(...len).toFixed(2)}`); ok(Math.min(...len) >= 1.95 && len.filter(x => x < 3.95).length <= len.length * .1, `at most one in ten is under 4 s: ${len.filter(x => x < 3.95).length} of ${len.length}, shortest ${Math.min(...len).toFixed(2)}`);
    ok(onLine.length / (S.length - 1) > .8, `the cuts sit on line starts: ${onLine.length} of ${S.length - 1}`); ok(S.every((s, i) => (i ? s.start === S[i - 1].start + S[i - 1].frames : s.start === 0)) && Math.abs(S.at(-1).to - T) < .05, 'the shots join with no gap and end with the film');
    // the hook line of the Concorde film: its own short shot, not a cut inside "the pilots could / not see the runway"
    { const A = scriptLines('The nose of this jet could move.\nConcorde landed with its body tilted up so steeply that the pilots could not see the runway.\nA long, thin nose was right for flying at twice the speed of sound, and wrong for every landing.'); let x = .1; const AH = A.flatMap(l => { x += .3; return l.text.split(' ').map(w => { const s = x; x += .37; return { w: norm(w), s, e: x - .03 } }) }), C = planShots(timeWords(A, AH, x).words, x + .8, { fps: 24 }); ok(C[0].words === 'The nose of this jet could move.' && C.every(s => /[.,]$/.test(s.words)), 'no cut inside a phrase: ' + C.map(s => s.words).join(' | ')) }
    // every shot's words are the words said while it is on screen
    { let k = 0; const off = S.filter(s => { const ws = s.words.split(' '), at = W.words.slice(k, k += ws.length); return at.map(w => w.word).join(' ') !== s.words || at.some(w => w.start < s.from - .05 || w.start > s.to + .05) }); ok(!off.length && k === W.words.length, 'every shot carries the words said in it, and no word is lost: ' + off.map(s => s.id)) }
    // the real failure (16 Dec): a film about Concorde, no pictures of it, made anyway from the style's sample
    const p = { fps: 24, seconds: 54.3, shots: S.slice(0, 9).map((s, i) => ({ ...s, id: `0${i + 1}-concorde-${i}` })) };
    ok(/9 of 9 shots have no picture/.test(pictures(p, d).why.join()), 'Concorde with no stills is refused: ' + pictures(p, d).why.join());
    const sd = path.join(d, 'stills'); fs.mkdirSync(sd); p.shots.forEach((s, i) => fs.writeFileSync(path.join(sd, s.id + '.png'), 'picture ' + i));
    const good = pictures(p, d); ok(!good.why.length && good.shots.every(s => path.basename(s.file) === s.id + '.png'), 'with a picture per shot each shot gets its own: ' + good.why.join());
    // the script gains a line at the front: the numbers move, the pictures stay on their words
    const later = { ...p, shots: [{ ...p.shots[0], id: '01-new-line' }, ...p.shots.map((s, i) => ({ ...s, id: `${String(i + 2).padStart(2, '0')}-concorde-${i}` }))] }, mv = pictures(later, d); ok(mv.shots.slice(1).every((s, i) => s.file && path.basename(s.file) === `0${i + 1}-concorde-${i}.png`) && !mv.shots[0].file, 'pictures follow their words when a line is added, and the new line is named: ' + mv.why.join());
    const one = path.join(sd, '01-concorde-0.png'); ok(/two shots in a row/.test(pictures(p, d, Array(9).fill(one)).why.join()) && /different picture/.test(pictures(p, d, Array(9).fill(one)).why.join()), 'one picture nine times over is refused');
    ok(/3 pictures given for 9 shots/.test(pictures(p, d, [one, one, one]).why.join()), 'too few pictures in a list are refused with the count');
    // an approved screenplay is the plan: its beats in order, each on its own words, a silent beat between, a long beat cut
    const X = scriptLines('The nose drops.\nTwelve degrees down so that the pilots can finally see the whole runway in front of them, and then it holds there while the wheels reach for the ground below.\nIt lands.'); let q = .2; const XH = X.flatMap(l => { q += .4; return l.text.split(' ').map(w => { const s = q; q += .36; return { w: norm(w), s, e: q - .04 } }) }), XW = timeWords(X, XH, q);
    const sp = { fps: 24, beats: [{ words: 'The nose drops.', frames: 40, action: 'the nose tilts down', framing: 'close up' }, { words: 'none', frames: 40, action: 'the visor slides' }, { words: X[1].text, frames: 200, action: 'the runway fills the glass' }, { words: 'It lands.', frames: 40, action: 'tyres smoke' }] };
    const B = planShots(XW.words, q + .8, { fps: 24, screenplay: sp }); ok(B[0].action === 'the nose tilts down' && B[1].action === 'the visor slides' && B[1].words === '' && B[1].frames > 12 && B.filter(s => s.beat === 3).length === 2 && B.at(-1).words === 'It lands.' && B.at(-1).beat === 4, 'the beats are the shots: ' + B.map(s => s.beat + ':' + s.frames).join(' '));
    // three words in a 24-second beat of watching: one shot, and a clip, never a picture for each word
    { const A = scriptLines('It knocks three times. Hi, Dad.'), AW = timeWords(A, ['it', 'knocks', 'three', 'times', 'hi', 'dad'].map((w, i) => ({ w, s: i < 4 ? .2 + i * .3 : 24 + i * .3, e: (i < 4 ? .2 + i * .3 : 24 + i * .3) + .25 })), 28).words, C = planShots(AW, 30, { fps: 24, screenplay: { beats: [{ words: 'It knocks three times.', frames: 576, action: 'taps' }, { words: 'Hi, Dad.', frames: 144, action: 'whistles' }] } }), cd = path.join(d, 'sparse'); fs.mkdirSync(path.join(cd, 'stills'), { recursive: true }); C.forEach((s, i) => fs.writeFileSync(path.join(cd, 'stills', s.id + '.png'), 'p' + i));
      ok(C.length === 2, 'a beat of mostly silence stays one shot: ' + C.map(s => s.words).join(' | ')); ok(/one still held for 2\d s/.test(pictures({ fps: 24, seconds: 30, shots: C }, cd).why.join()), 'and one still held that long is refused') }
    // the take kept in a folder of its own, or outside the project: the mix's own files, a door sound and a piece of music are not takes
    { const pd = path.join(d, 'kept away'), vd = path.join(pd, 'voice'), tk = path.join(vd, 'voice.wav'), sh = () => { const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url), 'check', pd], { encoding: 'utf8' }); return [r.status, (r.stdout + r.stderr).trim()] }; for (const x of [vd, path.join(pd, 'sound'), path.join(pd, 'stills')]) fs.mkdirSync(x, { recursive: true }); fs.writeFileSync(tk, 'take one');
      const r = await plan(pd, tk, '', { seconds: q + .8, words: XW }); r.plan.shots.forEach((s, i) => fs.writeFileSync(path.join(pd, 'stills', s.id + '.png'), 'p' + i)); for (const f of ['voice-stem.wav', 'music-bed.wav', 'room.wav', 'effects.wav', 'mix.wav', 'mix.before-12.wav', 'door.wav']) fs.writeFileSync(path.join(pd, 'sound', f), f);
      let c = sh(); ok(c[0] === 0, 'a take in its own folder is still the take once the mix exists: ' + c[1]); fs.writeFileSync(tk, 'take two'); c = sh(); ok(c[0] === 2 && /another voice take/.test(c[1]), 'and a new take in its place is refused: ' + c[1]);
      fs.renameSync(tk, path.join(d, 'gone.wav')); c = sh(); ok(c[0] === 0, 'a take that was moved away does not lock the stage: ' + c[1]); fs.writeFileSync(path.join(pd, 'voice-2.wav'), 'take two'); c = sh(); ok(c[0] === 2, 'but a different take beside the plan does: ' + c[1]) }
    let e = ''; try { planShots(XW.words, q, { screenplay: { beats: [{ words: 'The nose rises. ' + X[1].text + ' It lands.', frames: 9, action: 'x' }] } }) } catch (x) { e = x.message } ok(/differ at/.test(e), 'a screenplay whose words are not the script\'s stops: ' + e);
    fs.writeFileSync(path.join(d, 'screenplay.json'), JSON.stringify(sp)); e = ''; try { await screenplayOf(d) } catch (x) { e = x.message } ok(/approved screenplay only/.test(e), 'an unapproved screenplay stops the plan: ' + e);
  } finally { fs.rmSync(d, { recursive: true, force: true }) }
  if (fail.length) { console.log('shotplan self-test: FAILED\n' + fail.join('\n')); process.exit(2) } console.log('shotplan self-test: ok (shots of 4 to 8 s on the words, a picture per shot by name, no stills refused, the approved screenplay is the plan)');
}
const MAIN = (() => { try { return fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url)) } catch { return false } })();
if (MAIN) {
  const v = process.argv.slice(2), a = {}, pos = []; for (let i = 0; i < v.length; i++) v[i].startsWith('--') ? a[v[i].slice(2)] = v[++i] : pos.push(v[i]);
  const [cmd, dir] = pos, sf = dir && path.join(dir, 'shots.json');
  if (cmd === 'test') await selfTest();
  else if (cmd === 'plan' && dir && a.voice) { const s = a.script || path.join(dir, 'script.txt'); for (const f of [a.voice, s]) if (!fs.existsSync(f)) throw Error('Not found: ' + f);
    const r = await plan(dir, a.voice, fs.readFileSync(s, 'utf8'), { fps: +(a.fps || 24) }); if (r.why) { console.error(r.why); process.exit(1) } console.log(`${r.plan.shots.length} shots over ${r.plan.seconds.toFixed(1)} s, ${r.plan.screenplay ? 'from the approved screenplay' : 'cut on the words'}. One picture each: ${path.join(dir, 'pictures.md')}`) }
  else if (cmd === 'check' && dir) { if (!fs.existsSync(sf)) { console.log(`REFUSED: no shot plan (${sf}). Make it from the voice: node scripts/shotplan.mjs plan ${dir} --voice <voice file>`); process.exit(2) }
    const p = read(sf);
    if (otherTake(p, dir)) { console.log('REFUSED: the shot plan was made from another voice take. Plan again on this one: node scripts/shotplan.mjs plan ' + dir + ' --voice <voice file>'); process.exit(2) }
    const r = pictures(p, dir, a.still ? a.still.split(',').filter(Boolean) : null); if (r.why.length) { console.log(`REFUSED: ${r.why.join('; ')}. The list is in ${path.join(dir, 'pictures.md')}.`); process.exit(2) } console.log(`Shot plan: ${p.shots.length} shots, every one has its own picture.`) }
  else { console.error('node scripts/shotplan.mjs plan <folder> --voice vo.wav | check <folder> | test'); process.exit(1) }
}
