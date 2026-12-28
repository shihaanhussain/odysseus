#!/usr/bin/env node
// The film benchmark: does the scale agree with the maker? A set of the maker's own finished films, each one he loved or sent
// back, in his own words. A judge who did not make them scores each one blind (no names, no labels, order shuffled) on Athena's
// scale: whole numbers 1 to 5, each with a moment of the real film (a timecode from its own frames, and what is seen or heard
// there). Only after the scores are sealed is the key opened. The scale holds when every loved film reaches the bar, every
// sent-back film falls below it, and no sent-back film outscores a loved one. A scale that cannot tell them apart is not a bar.
//   node scripts/bench.mjs add <bench folder> <film> --label loved|rejected --said "the maker's own words about it"
//   node scripts/bench.mjs list <bench folder>
//   node scripts/bench.mjs blind <bench folder> --by "who prepares it" [--out <folder>]     (beside the bench folder when no --out)
//        blind copies (metadata stripped), a frame sheet and the measured facts per film, brief.md and answers.json to fill in.
//        The key (which code is which film) goes to the brain folder (ODYSSEUS_BRAIN or ~/.odysseus, bench/), never beside the films.
//   node scripts/bench.mjs score <blind folder> --answers answers.json --by "the judge"     checks every score has its moment; seals them
//        (answers.json is looked for where you are, then in the blind folder)
//   node scripts/bench.mjs open <blind folder>      opens the key: exit 0 the scale agrees with the maker, 2 it does not (and where)
//   node scripts/bench.mjs test
// Refused, exit 2: a label with no words from the maker; a set with no loved or no sent-back film; a score with no timecode, a
// timecode the film does not have, or no words on what is seen (heard, for SOUND); the same words pasted under two scores; notes
// in one half of the film only; a film watched in part and scored as a whole; no point against the judge's own verdict; the
// preparer judging the set they prepared; scores changed after sealing; any score after the key is opened.
// What it is not: it never approves a film (the maker and the watchdog do), it does not render the films, and the seal detects a
// changed file, not a judge who peeked. With fewer than 5 loved and 5 sent-back films the result is PROVISIONAL and says so.
// Needs ffmpeg and ffprobe. The films stay where they are; the set file holds paths, so keep a bench folder out of public repos.
import './oops.js'; // plain-English errors
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash, createHmac, randomBytes, randomInt } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { spawnArgsSync } from './spawnargs.mjs';

// Athena's scale for a finished film: her three cut questions, her frame questions (look, craft) and her sound question
export const DIMS = {
  HOOK: 'The first 10 seconds: do they show what is at stake and make you stay?',
  MIDDLE: 'Does the middle land: is it clearly bigger or worse than what came before it?',
  PAYOFF: 'Does the last part give what the opening promised?',
  LOOK: 'Do light, palette and shapes hold as one look from the first shot to the last?',
  CRAFT: 'Is the picture free of distracting faults: torn or sliding figures, white rims, freezes, repeats, stutter?',
  SOUND: 'Is the sound alive and clear: the voice above the music, movement heard, something changing?',
};
export const BAR = 3.5, NEAR = 0.3, FULL = 5; // her bar, her tie band, and how many films of each kind before a result is more than provisional

const FF = process.env.ODYSSEUS_FFMPEG || 'ffmpeg', FP = process.env.ODYSSEUS_FFPROBE || 'ffprobe';
const need = (c, m) => { if (!c) throw Error(m); };
const json = f => JSON.parse(fs.readFileSync(f, 'utf8')), save = (f, x) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(x, null, 2) + '\n'); };
const sha = f => { const h = createHash('sha256'), fd = fs.openSync(f, 'r'), b = Buffer.alloc(1 << 22); try { for (let n; (n = fs.readSync(fd, b, 0, b.length, null)) > 0;) h.update(b.subarray(0, n)); } finally { fs.closeSync(fd); } return h.digest('hex'); };
const words = s => String(s ?? '').trim().split(/\s+/).filter(Boolean).length;
const clock = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`, secs = s => { const m = String(s).trim().match(/^(?:(\d+):)?(\d+):(\d+(?:\.\d+)?)$/); return m ? (+(m[1] || 0)) * 3600 + +m[2] * 60 + +m[3] : NaN; };
const brainDir = b => path.join(b || process.env.ODYSSEUS_BRAIN || path.join(os.homedir(), '.odysseus'), 'bench');
const run = (cmd, a, o = {}) => { const r = spawnArgsSync(cmd, a, { encoding: 'utf8', maxBuffer: 1 << 28, ...o }); need(!r.error, `${cmd} did not start (${r.error?.message}). The benchmark needs ffmpeg and ffprobe.`); return r; };
const setOf = bench => { const f = path.join(bench, 'set.json'); return fs.existsSync(f) ? json(f) : { films: [] }; };

// what the file is, measured: picture size, rate, length, and the loudness of its real sound
export function measure(file, sound = true) {
  const p = run(FP, ['-v', 'error', '-show_entries', 'stream=codec_type,width,height,r_frame_rate:stream_disposition=attached_pic:format=duration', '-of', 'json', file]); let j = {}; try { j = JSON.parse(p.stdout); } catch { }
  const v = (j.streams || []).find(s => s.codec_type === 'video' && s.width && !s.disposition?.attached_pic), a = (j.streams || []).some(s => s.codec_type === 'audio'), seconds = +(j.format?.duration);
  need(v && seconds > 0, `"${path.basename(file)}" is not a film ffprobe can read (no picture, or no length). The benchmark scores finished films, never text about them.`);
  const [n, dn] = String(v.r_frame_rate).split('/').map(Number), m = { seconds: +seconds.toFixed(2), width: v.width, height: v.height, fps: +(n / (dn || 1)).toFixed(2), audio: a };
  if (a && sound) { const e = run(FF, ['-hide_banner', '-nostdin', '-i', file, '-vn', '-af', 'ebur128=peak=true', '-f', 'null', '-']).stderr.split('Summary:').at(-1) || '', g = re => { const x = e.match(re); return x ? +x[1] : null; };
    Object.assign(m, { lufs: g(/I:\s+(-?[\d.]+) LUFS/), lra: g(/LRA:\s+([\d.]+) LU/), peak: g(/Peak:\s+(-?[\d.]+) dBFS/) }); }
  return m;
}

export function add(bench, film, { label, said } = {}) {
  need(['loved', 'rejected'].includes(label), 'Say --label loved or rejected: the two things the maker has said about a finished film.');
  need(words(said) >= 3, 'Give --said with the maker\'s own words about this film (three words or more). A label nobody said is a guess, and the benchmark is only as true as its labels. Ask the maker.');
  need(fs.existsSync(film) && fs.statSync(film).isFile(), `No file at ${film}`); measure(film, false);
  const S = setOf(bench), file = path.resolve(film), h = sha(file), old = S.films.find(f => f.sha256 === h || f.file === file);
  need(!old, `That film is already in the set as ${old?.label} ("${old?.said}"). A change of mind is the maker's: edit set.json with his new words.`);
  S.films.push({ file, label, said: String(said).trim(), sha256: h, added: new Date().toISOString() }); save(path.join(bench, 'set.json'), S); return S;
}

const sheet = (file, times, out) => { // one small frame per timecode, in order, left to right and top to bottom; each is sought on its own, so a long film costs no more than a short one
  const n = times.length, r = run(FF, ['-hide_banner', '-v', 'error', '-nostdin', '-y', ...times.flatMap(t => ['-ss', String(t), '-t', '1', '-i', file]), '-filter_complex',
    times.map((_, i) => `[${i}:v]select='eq(n,0)',scale=320:-2,setsar=1,format=yuv444p,setpts=0[f${i}]`).join(';') + ';' + times.map((_, i) => `[f${i}]`).join('') + `concat=n=${n}:v=1:a=0,tile=6x${Math.ceil(n / 6)}[s]`, '-map', '[s]', '-frames:v', '1', '-q:v', '4', out]);
  need(r.status === 0 && fs.existsSync(out), 'The frame sheet could not be made: ' + String(r.stderr).slice(-400));
};

export function blind(bench, { by, out, brain, frames } = {}) {
  const S = setOf(bench), n = l => S.films.filter(f => f.label === l).length;
  need(n('loved') && n('rejected'), `The set needs at least one loved and one rejected film (it has ${n('loved')} loved, ${n('rejected')} rejected). With one kind only, any scale agrees.`);
  need(words(by) >= 1, 'Say --by: who prepares this blind set. Whoever prepares it may not judge it.');
  const id = randomBytes(4).toString('hex'), dir = path.resolve(out || path.resolve(bench) + '-blind-' + id); need(!fs.existsSync(dir) || !fs.readdirSync(dir).length, `${dir} is not empty: a blind set gets a folder of its own.`);
  fs.mkdirSync(dir, { recursive: true });
  const order = [...S.films]; for (let i = order.length - 1; i > 0; i--) { const j = randomInt(i + 1); [order[i], order[j]] = [order[j], order[i]]; }
  const key = { run: id, bench: path.resolve(bench), out: dir, preparedBy: String(by).trim(), made: new Date().toISOString(), secret: randomBytes(24).toString('hex'), films: {} }, codes = [], A = { films: {} };
  for (const f of order) {
    need(fs.existsSync(f.file) && sha(f.file) === f.sha256, `"${path.basename(f.file)}" is missing or has changed since it was labelled. The maker's words were about the old file: add the new one with his words on it.`);
    let code; do code = 'film-' + randomBytes(3).toString('hex'); while (key.films[code]);
    const strip = x => run(FF, ['-hide_banner', '-v', 'error', '-y', '-i', f.file, '-map', '0:V:0', '-map', '0:a?', '-c', 'copy', '-map_metadata', '-1', '-map_chapters', '-1', '-fflags', '+bitexact', x]);
    let copy = path.join(dir, code + '.mp4'), c = strip(copy); if (c.status) { fs.rmSync(copy, { force: true }); copy = path.join(dir, code + '.mov'); c = strip(copy); } // an editor's master (ProRes, PCM) does not fit in an mp4
    need(c.status === 0, `The blind copy of a film could not be made: ${c.stderr.slice(-300)}`);
    const m = measure(copy), k = frames || Math.min(24, Math.max(8, Math.ceil(m.seconds))), times = Array.from({ length: k }, (_, i) => +((i + 0.5) * m.seconds / k).toFixed(2));
    sheet(copy, times, path.join(dir, code + '.jpg'));
    save(path.join(dir, code + '.json'), { run: id, code, sha256: sha(copy), seconds: m.seconds, times, sheet: 'frames in this order, left to right, top to bottom', measured: m });
    key.films[code] = { file: f.file, label: f.label, said: f.said, sha256: f.sha256, proof: { copy: path.basename(copy), sha256: sha(copy), seconds: m.seconds, times, audio: m.audio } }; codes.push(code);
    A.films[code] = { watched: '', against: '', scores: Object.fromEntries(Object.keys(DIMS).filter(d => d !== 'SOUND' || m.audio).map(d => [d, d === 'SOUND' ? { score: null, at: null, sound: '' } : { score: null, at: null, picture: '' }])) };
  }
  save(path.join(dir, 'answers.json'), A); save(path.join(brainDir(brain), id + '.key.json'), key);
  fs.writeFileSync(path.join(dir, 'brief.md'), [`# Blind film benchmark, set ${id}`, '',
    `${codes.length} finished films. Some the maker was glad of, some he sent back. You are not told which, who made them or what they are called. Do not try to find out.`, '',
    '## How to judge', '',
    '- Grade the finished picture and sound, never the paperwork. Play each film from start to end with the sound on. The frame sheet (film-x.jpg) is only a map of the timecodes you may cite (film-x.json, "times", in the sheet\'s order).',
    '- Say what you really watched and heard: "watched" is start to end as m:ss-m:ss. A part is never called the whole; a film you could not play to the end is not scored.',
    '- Score every question from 1 to 5, whole numbers, 3 = good enough to post, 5 = the best of its kind. Each score cites one moment: "at" (a timecode from the film\'s list) and, in your own words, what is seen there ("picture"), or for SOUND what is heard there ("sound"). No score without its moment; the same words under two scores are refused. Cite moments from both halves of the film.',
    '- Rank by "would this change the decision?": the fault that would send the film back comes first in your notes.',
    '- "against": the strongest point against your own verdict on that film, in three words or more.',
    '- Judge the work, never the person. A gap is a finding: if something could not be seen or heard, say so; do not fill it with a guess.',
    '- If two moments of a film contradict each other, quote both with their timecodes in "contradiction" (optional).', '',
    '## The questions', '', ...Object.entries(DIMS).map(([k, q]) => `- \`${k}\` ${q}`), '',
    '## Hand in', '', 'Fill answers.json, then: `node scripts/bench.mjs score "<this folder>" --answers answers.json --by "<your name>"`. Whoever prepared this set may not judge it. The key is opened only after your scores are sealed.', ''].join('\n'));
  save(path.join(dir, 'run.json'), { run: id, made: key.made, films: codes, questions: Object.keys(DIMS), bar: BAR });
  return { run: id, out: dir, codes };
}

const keyOf = (dir, brain) => { const r = json(path.join(dir, 'run.json')), f = path.join(brainDir(brain), r.run + '.key.json'); need(fs.existsSync(f), `The key of set ${r.run} is not in ${brainDir(brain)}. Without it nothing can be sealed or opened: prepare a new blind set.`); return [json(f), f]; };
const nameOf = s => String(s).toLowerCase().match(/[\p{L}\p{N}]+/gu) || [], samePerson = (a, b) => { const x = nameOf(a), y = nameOf(b); return x.every(w => y.includes(w)) || y.every(w => x.includes(w)); }; // "Metis" and "Metis (second hat)" are one judge
const seal = (key, body) => createHmac('sha256', key.secret).update(JSON.stringify(body)).digest('hex');
export const verdict = (values, bar = BAR) => { const average = values.reduce((a, b) => a + b, 0) / values.length, min = Math.min(...values); // Athena's rule: no question under 3, then the average against the bar
  return { average: +average.toFixed(2), sum: `(${values.join(' + ')}) / ${values.length}`, min, verdict: min < 3 || average < bar - NEAR - 1e-9 ? 'BELOW' : average >= bar + NEAR - 1e-9 ? 'BEATS' : 'MATCHES' }; };

export function score(dir, { answers, by, brain } = {}) {
  const [key, keyFile] = keyOf(dir, brain); need(!key.opened, 'The key is open: these films are no longer blind, so no score counts. Prepare a new blind set.');
  need(words(by) >= 1, 'Say --by: who judged.'); need(!samePerson(by, key.preparedBy), `${by} prepared this set. The builder never scores their own test: a judge who did not prepare it scores it.`);
  if (answers && !fs.existsSync(answers)) answers = path.resolve(dir, answers); // brief.md says "--answers answers.json": that file is in the blind folder, wherever the command is run from
  need(answers && fs.existsSync(answers), 'Give --answers answers.json (the file the blind step wrote, filled in).');
  const A = json(answers).films || {}, codes = Object.keys(key.films), out = {};
  need(codes.every(c => A[c]) && Object.keys(A).every(c => key.films[c]), `Score every film of the set and no other: ${codes.join(', ')}.`);
  for (const c of codes) {
    const P = key.films[c].proof, a = A[c], dims = Object.keys(DIMS).filter(d => d !== 'SOUND' || P?.audio), where = `${c}: `;
    need(P, where + 'this set was prepared by an older bench.mjs, whose proof could be edited. Prepare a new blind set.'); // the length and timecodes are the key's, never the judge's copy
    need(fs.existsSync(path.join(dir, P.copy)) && sha(path.join(dir, P.copy)) === P.sha256, where + 'the blind copy is missing or has changed. Prepare a new blind set.');
    const w = String(a.watched ?? '').split('-').map(secs); need(w.length === 2 && w.every(Number.isFinite), where + 'say what you really watched, as "watched": "0:00-' + clock(P.seconds) + '".');
    need(w[0] <= 1 && w[1] >= Math.floor(P.seconds) - 1, where + `watched ${a.watched} of a ${clock(P.seconds)} film. A part is never called the whole: watch it to the end, or do not score it.`);
    need(a.scores && Object.keys(a.scores).length === dims.length && dims.every(d => a.scores[d]), where + 'score every one of ' + dims.join(', ') + ', and nothing else.');
    const said = new Map();
    for (const d of dims) {
      const s = a.scores[d], field = d === 'SOUND' ? 'sound' : 'picture', text = String(s[field] ?? '').trim();
      need(Number.isInteger(s.score) && s.score >= 1 && s.score <= 5, where + d + ' needs a whole score from 1 to 5.');
      need(typeof s.at === 'number' && P.times.includes(s.at), where + d + ' needs a timecode from this film\'s own list ("at": one of the numbers in ' + c + '.json "times"). A score with no moment of the film is a text review, and that never counts.');
      need(words(text) >= 3, where + d + (d === 'SOUND' ? ' needs what is heard at that moment ("sound"), in your own words. The sound is judged by ear, not from a frame.' : ' needs what is seen at that moment ("picture"), in your own words.'));
      need(!said.has(text.toLowerCase()), where + d + ' has the same words as ' + said.get(text.toLowerCase()) + '. Each score cites its own moment.'); said.set(text.toLowerCase(), d);
    }
    const at = dims.map(d => a.scores[d].at); need(at.some(t => t < P.seconds / 2) && at.some(t => t >= P.seconds / 2), where + 'the moments cited are all in one half. Cite moments from both halves of the film.');
    need(words(a.against) >= 3 && !said.has(String(a.against).trim().toLowerCase()), where + 'give the strongest point against your own verdict ("against"), three words or more, not a score\'s words again.');
    out[c] = { ...verdict(dims.map(d => a.scores[d].score)), watched: a.watched, against: String(a.against).trim(), contradiction: a.contradiction || undefined, scores: Object.fromEntries(dims.map(d => [d, a.scores[d]])) };
  }
  const body = { run: key.run, by: String(by).trim(), at: new Date().toISOString(), bar: BAR, films: out }, round = (key.rounds || 0) + 1;
  save(path.join(dir, 'scores.json'), { ...body, seal: seal(key, body) }); save(keyFile, { ...key, rounds: round });
  return body;
}

// the scale against the maker: every loved film at the bar, every sent-back film below it, and none of those as high as a loved one
export function compare(rows) {
  const loved = rows.filter(r => r.label === 'loved'), rej = rows.filter(r => r.label === 'rejected'), misses = [];
  for (const r of loved) if (r.verdict === 'BELOW') misses.push(`"${r.name}" is loved by the maker ("${r.said}") and the judge put it below the bar: ${r.sum} = ${r.average}, lowest ${r.min}`);
  for (const r of rej) if (r.verdict !== 'BELOW') misses.push(`"${r.name}" was sent back by the maker ("${r.said}") and it reached the bar: ${r.sum} = ${r.average}`);
  for (const l of loved) for (const r of rej) if (r.average >= l.average) misses.push(`sent-back "${r.name}" (${r.average}) scored as high as loved "${l.name}" (${l.average})`);
  return { loved, rej, misses };
}

export function open(dir, { brain } = {}) {
  const [key, keyFile] = keyOf(dir, brain), sf = path.join(dir, 'scores.json');
  need(fs.existsSync(sf), 'There are no sealed scores in this folder yet. The key opens only after the judge has scored every film (bench.mjs score).');
  const { seal: s, ...body } = json(sf); need(s === seal(key, body), 'scores.json was changed after it was sealed. Score again (bench.mjs score), then open.');
  const rows = Object.entries(body.films).map(([code, f]) => ({ code, name: path.basename(key.films[code].file), label: key.films[code].label, said: key.films[code].said, average: f.average, sum: f.sum, min: f.min, verdict: f.verdict, against: f.against })).sort((a, b) => b.average - a.average);
  const { loved, rej, misses } = compare(rows);
  const R = { run: key.run, opened: key.opened || new Date().toISOString(), by: body.by, preparedBy: key.preparedBy, bar: BAR, agrees: !misses.length, provisional: loved.length < FULL || rej.length < FULL, loved: loved.length, rejected: rej.length, rows, misses };
  if (!key.opened) { save(keyFile, { ...key, opened: R.opened }); save(path.join(key.bench, 'results', key.run + '.json'), R); save(path.join(dir, 'opened.json'), { run: key.run, opened: R.opened }); }
  return R;
}

const MAIN = (() => { try { return fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url)); } catch { return false; } })();
if (MAIN) {
  const v = process.argv.slice(2), cmd = v[0];
  if (cmd === 'test') {
    const fail = [], ok = (c, m) => { if (!c) fail.push(m); };
    const no = (f, re, m) => { try { f(); fail.push(m + ': it was let through'); } catch (e) { if (!re.test(e.message)) fail.push(m + ': refused with the wrong words: ' + e.message); } };
    const d = fs.mkdtempSync(path.join(os.tmpdir(), 'bench test ')), brain = path.join(d, 'brain'), B = path.join(d, 'my bench');
    const ff = (...a) => { const r = spawnArgsSync(FF, ['-hide_banner', '-v', 'error', '-y', ...a], { encoding: 'utf8' }); if (r.status) throw Error(r.stderr || 'ffmpeg did not start'); };
    try {
      // three small real films with picture and sound (the judge's scores are planted; the films, frames and measures are real)
      const film = (name, src, hz) => { const f = path.join(d, name); ff('-f', 'lavfi', '-i', `${src}=s=320x240:r=24:d=6`, '-f', 'lavfi', '-i', `sine=f=${hz}:d=6`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-metadata', 'title=' + name, f); return f; };
      const hit = film('Rune hit.mp4', 'testsrc2', 440), dud = film('Marvel dud.mp4', 'smptebars', 220), txt = path.join(d, 'notes.txt'); fs.writeFileSync(txt, 'a review in words');
      // the set: a label is the maker's, in his words
      no(() => add(B, hit, { label: 'loved' }), /maker's own words/, 'a label with no words from the maker');
      no(() => add(B, hit, { label: 'fine', said: 'he liked it a lot' }), /loved or rejected/, 'a label that is neither');
      no(() => add(B, txt, { label: 'loved', said: 'he liked it a lot' }), /not a film/, 'a text file as a film');
      const song = path.join(d, 'song.mp3'); ff('-f', 'lavfi', '-i', 'sine=f=300:d=3', '-f', 'lavfi', '-i', 'color=red:s=64x64', '-map', '0:a', '-map', '1:v', '-frames:v', '1', '-c:a', 'libmp3lame', '-c:v', 'mjpeg', '-pix_fmt', 'yuvj420p', '-disposition:v', 'attached_pic', song);
      no(() => add(B, song, { label: 'rejected', said: 'he sent the song back' }), /not a film/, 'a song with cover art as a film');
      add(B, hit, { label: 'loved', said: 'he loved the inked look' });
      no(() => blind(B, { by: 'builder', brain }), /at least one loved and one rejected/, 'a set with nothing sent back');
      add(B, dud, { label: 'rejected', said: 'broken pixels where bodies move' });
      no(() => blind(B, { brain }), /who prepares/, 'a blind set with no preparer named');
      // blind: nothing in the folder says which is which
      const R = blind(B, { by: 'builder', brain }), out = R.out, codes = R.codes;
      ok(!fs.existsSync(path.join(out, '..', 'set.json')), 'the blind folder does not sit inside the bench folder, beside the list of names and labels');
      const all = fs.readdirSync(out).map(f => f + '\n' + (/\.(json|md)$/.test(f) ? fs.readFileSync(path.join(out, f), 'utf8') : '')).join('\n');
      const leak = all.match(/Rune|Marvel|dud|inked look|broken pixels|"label"|rejected|loved/i); ok(codes.length === 2 && !leak, 'the blind folder names no film, no label and none of the maker\'s words: found "' + leak + '"');
      for (const c of codes) for (const e of ['.mp4', '.jpg', '.json']) ok(fs.statSync(path.join(out, c + e)).size > 0, 'the blind copy, sheet and proof exist: ' + c + e);
      ok(!/Rune|Marvel/.test(spawnArgsSync(FP, ['-v', 'error', '-show_entries', 'format_tags', '-of', 'json', path.join(out, codes[0] + '.mp4')], { encoding: 'utf8' }).stdout), 'the title is stripped from the blind copy');
      const P = Object.fromEntries(codes.map(c => [c, JSON.parse(fs.readFileSync(path.join(out, c + '.json'), 'utf8'))])), p0 = P[codes[0]];
      ok(p0.times.length >= 8 && Math.abs(p0.seconds - 6) < 0.3 && p0.measured.width === 320 && Number.isFinite(p0.measured.lufs), 'the proof holds real timecodes and measures: ' + JSON.stringify(p0.measured) + ' ' + p0.times.length + ' times over ' + p0.seconds + ' s');
      ok(fs.existsSync(path.join(brain, 'bench', R.run + '.key.json')) && !fs.readdirSync(out).some(f => /key/.test(f)), 'the key is kept with the brain, not beside the films');
      const brief = fs.readFileSync(path.join(out, 'brief.md'), 'utf8');
      ok(/finished picture and sound, never the paperwork/.test(brief) && /strongest point against your own/.test(brief) && /what you really watched/i.test(brief) && /Judge the work, never the person/.test(brief), 'the judge\'s brief carries the reviewer rules of 21 Dec');
      // the key says which is which (the test may read it; the judge may not)
      const key = JSON.parse(fs.readFileSync(path.join(brain, 'bench', R.run + '.key.json'), 'utf8')), L = c => key.films[c].label;
      const answers = (give, change = x => x) => { const A = { films: {} }; for (const c of codes) { const t = P[c].times, n = t.length, s = give(L(c)); A.films[c] = { watched: '0:00-0:06', against: 'The colour bars may be a planned title card',
        scores: Object.fromEntries(Object.keys(DIMS).map((k, i) => [k, k === 'SOUND' ? { score: s, at: t[n - 1 - i], sound: `a steady tone under shot ${i} with no change` } : { score: s, at: i % 2 ? t[n - 1 - i] : t[i], picture: `frame ${i} holds its shapes for ${k}` }])) }; } return change(A, codes[0]); };
      const file = (A, n = 'a.json') => { const f = path.join(d, n); fs.writeFileSync(f, JSON.stringify(A)); return f; };
      const good = () => answers(l => l === 'loved' ? 4 : 2), bad = (m, re, ch) => no(() => score(out, { answers: file(answers(l => l === 'loved' ? 4 : 2, (A, c) => { ch(A.films[c], A, c); return A; })), by: 'reviewer', brain }), re, m);
      bad('a score with words only, no timecode', /timecode/, f => { delete f.scores.HOOK.at; });
      bad('a timecode the film does not have', /timecode/, f => { f.scores.HOOK.at = 99; });
      bad('a score with nothing seen', /what is seen/, f => { f.scores.LOOK.picture = 'ok'; });
      bad('SOUND judged from the picture', /what is heard/, f => { delete f.scores.SOUND.sound; f.scores.SOUND.picture = 'the frame looks loud to me'; });
      bad('a score of 6', /1 to 5/, f => { f.scores.CRAFT.score = 6; });
      bad('a missing dimension', /every one of/, f => { delete f.scores.PAYOFF; });
      bad('the same words pasted under two scores', /same words/, f => { f.scores.MIDDLE.picture = f.scores.HOOK.picture; });
      bad('notes in the first half only', /both halves/, (f, A, c) => { for (const k in f.scores) f.scores[k].at = P[c].times[0]; });
      bad('a film watched in part and scored whole', /part is never called the whole/, f => { f.watched = '0:00-0:03'; });
      bad('no point against the verdict', /against your own verdict/, f => { f.against = 'none'; });
      bad('a film left out', /every film/, (f, A, c) => { delete A.films[c]; });
      no(() => score(out, { answers: file(good()), by: 'builder', brain }), /prepared this set/, 'the preparer judging their own set');
      no(() => score(out, { answers: file(good()), by: 'Builder (second hat)', brain }), /prepared this set/, 'the preparer judging under a longer name');
      { const pf = path.join(out, codes[0] + '.json'), was = fs.readFileSync(pf, 'utf8'), cut = JSON.parse(was); cut.seconds = 3; cut.measured.audio = false; fs.writeFileSync(pf, JSON.stringify(cut));
        bad('a proof file cut to half its length so a part passes as the whole', /part is never called the whole/, f => { f.watched = '0:00-0:03'; }); fs.writeFileSync(pf, was); }
      no(() => open(out, { brain }), /no sealed scores/, 'the key opened before any score');
      // the good piece passes untouched, and is sealed
      const S = score(out, { answers: file(good()), by: 'reviewer', brain });
      ok(Object.values(S.films).map(f => f.average).sort().join() === '2,4', 'the averages are the sums of the scores: ' + JSON.stringify(Object.values(S.films).map(f => f.average)));
      const sf = path.join(out, 'scores.json'), kept = fs.readFileSync(sf, 'utf8');
      fs.writeFileSync(sf, kept.replace(/"score": 2/, '"score": 5')); no(() => open(out, { brain }), /changed after/, 'scores edited after sealing'); fs.writeFileSync(sf, kept);
      const O = open(out, { brain });
      ok(O.agrees && O.provisional && O.rows.length === 2 && O.rows.find(r => r.label === 'loved').verdict === 'BEATS' && O.rows.find(r => r.label === 'rejected').verdict === 'BELOW', 'loved at 4 and sent back at 2: the scale agrees, and says it is provisional on two films: ' + JSON.stringify(O.rows.map(r => [r.label, r.average, r.verdict])));
      ok(/Rune hit/.test(fs.readFileSync(path.join(B, 'results', R.run + '.json'), 'utf8')), 'the opened result is kept in the bench folder with the names');
      no(() => score(out, { answers: file(good()), by: 'reviewer', brain }), /key is open/, 'a score after the key is opened');
      // a second run: a judge who cannot tell them apart, then one who prefers the sent-back film
      const judged = (a, b) => compare([{ name: 'Rune hit.mp4', label: 'loved', said: 'he loved the inked look', ...verdict(a) }, { name: 'Marvel dud.mp4', label: 'rejected', said: 'broken pixels where bodies move', ...verdict(b) }]).misses;
      const flat = judged([4, 4, 4, 4, 4, 4], [4, 4, 4, 4, 4, 4]), upside = judged([2, 2, 2, 2, 2, 2], [4, 4, 4, 4, 4, 4]);
      ok(flat.length === 2 && flat.some(m => /sent back.*reached the bar/.test(m)), 'a judge who gives both films 4 does not agree with the maker: ' + flat.join(' | '));
      ok(upside.length === 3 && upside.some(m => /loved.*below the bar/.test(m)), 'a judge who prefers the sent-back film: every miss named: ' + upside.join(' | '));
      ok(verdict([5, 5, 5, 5, 5, 2]).verdict === 'BELOW' && verdict([4, 4, 3, 3, 4, 3]).verdict === 'MATCHES' && verdict([3, 3, 3, 3, 3, 3]).verdict === 'BELOW' && verdict([4, 4, 4, 4, 4, 3]).sum === '(4 + 4 + 4 + 4 + 4 + 3) / 6', 'her rule: one question under 3 is BELOW whatever the average; 3.5 matches; a flat 3 is under the bar; the sum is shown');
      // the command says the same, with exit codes
      const run = (...a) => { const r = spawnArgsSync(process.execPath, [fileURLToPath(import.meta.url), ...a], { encoding: 'utf8', env: { ...process.env, ODYSSEUS_BRAIN: brain } }); return { code: r.status, out: (r.stdout || '') + (r.stderr || '') }; };
      const b3 = run('blind', B, '--by', 'builder'), o3 = (b3.out.match(/^Blind set: (.+)$/m) || [])[1];
      ok(b3.code === 0 && o3 && fs.existsSync(path.join(o3, 'answers.json')), 'the command prepares a blind set: ' + b3.out.slice(0, 200));
      ok(run('open', o3).code === 2, 'the command will not open an unscored set (exit 2)');
      // the hand-in command, word for word as brief.md prints it, run from the skill folder with the answers left where blind wrote them
      { const af = path.join(o3, 'answers.json'), T = JSON.parse(fs.readFileSync(af, 'utf8')), line = (fs.readFileSync(path.join(o3, 'brief.md'), 'utf8').match(/`node (scripts\/bench\.mjs score [^`]+)`/) || [])[1] || '';
        for (const [c, a] of Object.entries(T.films)) { const t = JSON.parse(fs.readFileSync(path.join(o3, c + '.json'), 'utf8')).times; a.watched = '0:00-0:06'; a.against = 'The colour bars may be planned'; Object.entries(a.scores).forEach(([k, x], i) => { x.score = 4; x.at = i % 2 ? t.at(-1) : t[0]; x[k === 'SOUND' ? 'sound' : 'picture'] = 'what ' + k + ' shows at this moment'; }); }
        const say = extra => { const r = spawnArgsSync(process.execPath, (line.match(/"[^"]*"|\S+/g) || []).map(x => x.replace(/^"|"$/g, '').replace('<this folder>', o3).replace('<your name>', 'reviewer').replace(/^answers\.json$/, extra || '$&')), { encoding: 'utf8', cwd: fileURLToPath(new URL('..', import.meta.url)), env: { ...process.env, ODYSSEUS_BRAIN: brain } }); return { code: r.status, out: (r.stdout || '') + (r.stderr || '') }; };
        fs.writeFileSync(af, JSON.stringify(T)); const none = say('nowhere.json'), r = say();
        ok(none.code === 2 && /Give --answers/.test(none.out), 'an answers file that is in neither place is still refused: ' + none.out.slice(0, 200));
        ok(line && r.code === 0 && /Sealed: 2 films/.test(r.out) && fs.existsSync(path.join(o3, 'scores.json')), 'the hand-in command works as brief.md prints it (' + line + '): exit ' + r.code + ' ' + r.out.slice(0, 200)); }
      ok(run('add', B, hit, '--label', 'loved').code === 2 && /2 films: 1 loved, 1 rejected/.test(run('list', B).out), 'the command refuses a label with no words, and lists the set');
      // an editor's master (ProRes, PCM sound) is a finished film too
      const M = path.join(d, 'masters'), pro = path.join(d, 'master.mov'); ff('-i', dud, '-c:v', 'prores_ks', '-c:a', 'pcm_s16le', pro);
      add(M, hit, { label: 'loved', said: 'he loved the inked look' }); add(M, pro, { label: 'rejected', said: 'broken pixels where bodies move' });
      try { const m = blind(M, { by: 'builder', brain }); ok(fs.readdirSync(m.out).filter(f => /^film-.*\.(mp4|mov)$/.test(f)).length === 2 && fs.existsSync(path.join(m.out, 'brief.md')), 'a ProRes master is copied whole into the blind set'); } catch (e) { fail.push('a ProRes master in the set: ' + e.message.slice(0, 160)); }
      // a film replaced after it was labelled is another film
      fs.appendFileSync(dud, 'x'); no(() => blind(B, { by: 'builder', brain }), /changed since it was labelled/, 'a film changed after its label');
      ok(!fs.existsSync(path.join(os.homedir(), '.odysseus', 'bench', R.run + '.key.json')), 'the self-test writes nothing to the maker\'s real brain');
    } catch (e) { fail.push('the self-test stopped: ' + (e.stack || e.message)); }
    finally { fs.rmSync(d, { recursive: true, force: true }); }
    if (fail.length) { console.error('bench self-test FAILED:\n- ' + fail.join('\n- ')); process.exit(1); }
    console.log('bench self-test: ok');
  } else {
    const flag = k => { const i = v.indexOf('--' + k); return i > 0 ? v[i + 1] : undefined; }, pos = v.slice(1).filter((x, i, a) => !x.startsWith('--') && !(a[i - 1] || '').startsWith('--'));
    try {
      if (cmd === 'add') { need(pos.length === 2, 'node scripts/bench.mjs add <bench folder> <film> --label loved|rejected --said "the maker\'s words"'); const S = add(pos[0], pos[1], { label: flag('label'), said: flag('said') }); console.log(`Added as ${flag('label')}. The set has ${S.films.length} film(s).`); }
      else if (cmd === 'list') { const S = setOf(pos[0] || '.'), n = l => S.films.filter(f => f.label === l).length; console.log(`${S.films.length} films: ${n('loved')} loved, ${n('rejected')} rejected${n('loved') < FULL || n('rejected') < FULL ? ` (PROVISIONAL until there are ${FULL} of each)` : ''}`); for (const f of S.films) console.log(`- ${f.label}: ${f.file} (${f.said})`); }
      else if (cmd === 'blind') { need(pos[0], 'node scripts/bench.mjs blind <bench folder> --by "who prepares it"'); const R = blind(pos[0], { by: flag('by'), out: flag('out') }); console.log(`Blind set: ${R.out}\n${R.codes.length} films, names and labels hidden, order shuffled. Give the folder to a judge who did not prepare it: brief.md says how, answers.json is theirs to fill.`); }
      else if (cmd === 'score') { const R = score(pos[0], { answers: flag('answers'), by: flag('by') }); console.log(`Sealed: ${Object.keys(R.films).length} films scored by ${R.by}.`); for (const [c, f] of Object.entries(R.films)) console.log(`- ${c}: ${f.sum} = ${f.average}, ${f.verdict} (bar ${BAR})`); console.log('Now the key may be opened: bench.mjs open "' + pos[0] + '"'); }
      else if (cmd === 'open') { const R = open(pos[0]);
        console.log(`# Film benchmark, set ${R.run}: the scale ${R.agrees ? 'AGREES' : 'DOES NOT AGREE'} with the maker${R.provisional ? ' (PROVISIONAL)' : ''}\n`);
        for (const r of R.rows) console.log(`- ${r.label.padEnd(8)} ${r.verdict.padEnd(7)} ${r.sum} = ${r.average}  ${r.name}  (${r.code}; against: ${r.against})`);
        if (R.misses.length) console.log('\nWhere it does not agree, worst first:\n- ' + R.misses.join('\n- ') + '\nA scale that cannot tell these apart is not yet a bar: fix the questions or the judge before any film is graded on it.');
        if (R.provisional) console.log(`\nPROVISIONAL: ${R.loved} loved and ${R.rejected} sent-back film(s) were judged, by one judge (${R.by}). Under ${FULL} of each, this shows the scale can agree, not that it will.`);
        process.exit(R.agrees ? 0 : 2); }
      else { console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1, 23).map(l => l.replace(/^\/\/ ?/, '')).join('\n')); process.exit(cmd ? 1 : 0); }
    } catch (e) { console.error('REFUSED: ' + e.message); process.exit(2); }
  }
}
