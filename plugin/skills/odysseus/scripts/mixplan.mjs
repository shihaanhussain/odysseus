#!/usr/bin/env node
// The whole sound of a voiced film, planned from its shots and words and mixed once (audit of 15 Dec, G6: a long form was a voice and
// nothing else, which is the pale sound). Four stems, each as long as the picture: the voice untouched, a music bed that changes with
// the script's paragraphs and stays 16 LU or more under every spoken line, room tone under everything, and a sound on each cut and turn.
//   node scripts/mixplan.mjs build <folder> --voice vo.wav [--style slug] [--music a.mp3,b.mp3]    needs shots.json and words.json (shotplan.mjs)
//   node scripts/mixplan.mjs cues <folder>              the approved screenplay's sounds on the take's times -> sound/spots.json, to find and bind
//   node scripts/mixplan.mjs check <film or mix> [--project folder]     a minute or more with nothing under the voice is refused (exit 2)
//   node scripts/mixplan.mjs test
// Writes sound/voice-stem.wav, music-bed.wav, room.wav, effects.wav, mix.wav (levelled once, -14 LUFS) and mix.json (what plays when, and why).
// It is held to the checks the finished film meets, before the render: the bed is lowered where voiceclear.mjs finds it within 17 LU of the
// voice, and a film with too few sounds gets quiet ones on its cuts and in the pauses between lines; with no place for them it stops and says so.
// A track with long soft parts leaves the pauses empty: its soft parts are ridden up, then the room, until soundcheck.mjs hears the bed there too.
// Sounds bound by sounddesign.mjs (sound/spots.json) are placed on their times; a planned sound with no file stops the mix by name.
// With no --music the bed is made here in code, free and nobody else's. A maker's own track is recorded with its licence row
// (licences.csv beside it) or as "licence not written down", said out loud.
// Off: "voiceOnly": "<the maker's own words>" in project.json, for a film that is a bare voice on purpose; delete the line to turn it on.
import './oops.js'; // plain-English errors
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { lufs, levelFilter } from './levelonce.mjs';
import { screenplayOf } from './shotplan.mjs';

export const UNDER = { music: 19, least: 16, spare: 1, room: 27, hit: 9, cut: 14 }; // LU or dB under the voice
const BED = { least: 12, most: 26, aim: 25 }; // dB the pauses sit under the words: soundcheck.mjs refuses outside 12 to 26, and the film's own encode may move it a little
const HITS = { least: 4, aim: 4.4 }; // sounds that land per 10 s: soundcheck.mjs refuses under 4, and the film's own encode may lose one
const HERE = path.dirname(fileURLToPath(import.meta.url)), R = 48000, MIN = 60;
const read = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')) } catch { return d } }, sha = f => createHash('sha1').update(fs.readFileSync(f)).digest('hex');
const ff = (...a) => { const r = spawnSync('ffmpeg', ['-hide_banner', '-v', 'error', '-y', ...a], { encoding: 'utf8' }); if (r.error || r.status) throw Error('ffmpeg: ' + (r.stderr || r.error?.message || '').trim().split('\n').pop()) };
const pcm = (file, rate = R, ch = 2, pre = []) => { const b = spawnSync('ffmpeg', ['-v', 'error', ...pre, '-i', file, '-vn', '-ac', String(ch), '-ar', String(rate), '-f', 'f32le', '-'], { maxBuffer: 1 << 30 }); if (b.error || b.status || !b.stdout.length) throw Error('ffmpeg could not read the sound of ' + file); return new Float32Array(b.stdout.buffer.slice(b.stdout.byteOffset, b.stdout.byteOffset + (b.stdout.length & ~3))) };
const peakOf = S => { let m = 0; for (const x of S) m = Math.max(m, Math.abs(x)); return m }, dB = x => 10 ** (x / 20), clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const make = (plan, out) => { const f = out + '.json'; fs.writeFileSync(f, JSON.stringify(plan)); const r = spawnSync(process.execPath, [path.join(HERE, 'sound.mjs'), f, out], { encoding: 'utf8' }); fs.rmSync(f, { force: true }); if (r.status) throw Error('sound.mjs: ' + (r.stderr || '').trim().split('\n').pop()); return out };
// a stereo stem written a minute at a time, so an hour of film never has to fit in memory
function stem(file, T, paint) {
  const N = Math.round(T * R), h = Buffer.alloc(44), fd = fs.openSync(file, 'w'); h.write('RIFF', 0); h.writeUInt32LE(36 + N * 4, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22); h.writeUInt32LE(R, 24); h.writeUInt32LE(R * 4, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(N * 4, 40); fs.writeSync(fd, h);
  for (let a = 0; a < N; a += R * 60) { const n = Math.min(R * 60, N - a), S = new Float32Array(n * 2), o = Buffer.alloc(n * 4); paint(S, a, n); for (let i = 0; i < n * 2; i++) o.writeInt16LE(Math.round(clamp(S[i], -1, 1) * 32767), i * 2); fs.writeSync(fd, o) }
  fs.closeSync(fd); return file;
}
// a stem written by stem(), its level ridden: gain(a, b) gives, for the chunk from a to b seconds, the dB at each time
function ride(file, T, gain, tmp) {
  const src = path.join(tmp, 'dip.wav'); fs.copyFileSync(file, src); const fd = fs.openSync(src, 'r');
  try { stem(file, T, (S, a, n) => { const b = Buffer.alloc(n * 4), up = gain(a / R, (a + n) / R); fs.readSync(fd, b, 0, n * 4, 44 + a * 4); for (let i = 0; i < n; i++) { const d = up((a + i) / R), g = d ? dB(d) : 1; S[i * 2] = b.readInt16LE(i * 4) / 32767 * g; S[i * 2 + 1] = b.readInt16LE(i * 4 + 2) / 32767 * g } }) } finally { fs.closeSync(fd); fs.rmSync(src) }
}
// turned down where dips say ({ a, b, d }: d dB from a to b, half a second in and out)
const dip = (file, T, dips, tmp) => ride(file, T, (a, b) => { const D = dips.filter(x => x.b + .5 > a && x.a - .5 < b); return t => { let d = 0; for (const x of D) d = Math.max(d, x.d * clamp((t - x.a + .5) / .5) * clamp((x.b + .5 - t) / .5)); return -d } }, tmp);
// how far each window of voiceclear.mjs may come up to sit `want` LU under the voice, in a slow line from middle to middle. A window with no
// words, or with the music planned silent, takes the smaller lift of its neighbours, so nothing jumps up in a pause
export function lifts(rows, win, want) {
  const own = rows.map(r => r.speech && r.music > -60 ? clamp(r.lead - want, 0, 14) : null), P = own.map((u, i) => u ?? Math.min(own.slice(0, i).findLast(x => x !== null) ?? 14, own.slice(i).find(x => x !== null) ?? 14)); if (own.every(u => u === null)) P.fill(0);
  return t => { const x = clamp(t / win - .5, 0, P.length - 1), i = Math.floor(x); return P[i] + ((P[i + 1] ?? P[i]) - P[i]) * (x - i) };
}
// places for one more quiet sound: a cut that has none, a pause between lines, then a pause inside a line. Never in a planned silence
export function places(words, shots, silences, taken) {
  const c = shots.slice(1).map(s => ({ t: s.from, rank: 0, why: 'the cut to shot ' + s.n })); words.forEach((w, i) => { const p = words[i - 1], g = p ? w.start - p.end : 0; if (g >= .4) c.push({ t: p.end + g * .4, rank: w.line !== p.line ? 1 : 2, why: w.line !== p.line ? 'the pause before "' + w.word + '"' : 'a pause inside the line' }) });
  return c.filter(x => !silences.some(s => x.t > s.t - .4 && x.t < s.t + s.dur + .1) && !taken.some(t => Math.abs(t - x.t) < .3)).sort((a, b) => a.t - b.t);
}
// lay stereo samples into a chunk at time t with a gain
const lay = (S, a, n, src, t, gain, env) => { const s0 = Math.round(t * R), len = src.length / 2; for (let i = Math.max(0, s0 - a); i < Math.min(n, s0 + len - a); i++) { const k = i + a - s0, g = env ? gain * env((i + a) / R) : gain; S[i * 2] += src[k * 2] * g; S[i * 2 + 1] += src[k * 2 + 1] * g } };

// the bed's sections: a new one at a paragraph, 25 to 90 s each, a long paragraph turned at a line
export function sections(words, T) {
  const turns = words.filter((w, i) => i && w.para !== words[i - 1].para).map(w => w.start), lines = words.filter((w, i) => i && w.line !== words[i - 1].line).map(w => w.start), out = [0];
  for (;;) { const a = out.at(-1); if (T - a <= 90) { const t = turns.find(t => t - a >= 25 && T - t >= 25); if (t === undefined) break; out.push(t); continue }
    out.push(turns.find(t => t - a >= 25 && t - a <= 90) ?? lines.filter(t => t - a >= 25 && t - a <= 90).pop() ?? a + 75) }
  return out.map((a, i) => ({ from: a, to: out[i + 1] ?? T }));
}
const K = { C: 0, 'C#': 1, D: 2, Eb: 3, E: 4, F: 5, 'F#': 6, G: 7, Ab: 8, A: 9, Bb: 10, B: 11 };
const hz = n => { const m = /^([A-G][#b]?)(\d)$/.exec(n); return m ? 440 * 2 ** ((K[m[1]] + (m[2] - 4) * 12 - 9) / 12) : null };
// one section of the bed made in code: held chords from the style's own notes, moved to another key each section, a few soft plucks
function bed(sec, i, notes) {
  const len = sec.to - sec.from + 1.5, N = [...new Set(notes.map(hz).filter(Boolean))].sort((a, b) => a - b).slice(0, 5), up = 2 ** ([0, 5, -3, 2, -5, 3][i % 6] / 12), B = N.length > 2 ? N : [220, 262, 330, 392], sounds = [];
  for (let t = 0, k = 0; t < len - 2; t += 8, k++) { const c = [0, 1, 2].map(q => B[(q + [0, 1, 0, 2][(k + i) % 4] * (q ? 1 : 0)) % B.length] * up); sounds.push({ t, type: 'pad', dur: Math.min(9.4, len - t), hz: c }); for (const [q, d] of [[0, 1.5], [2, 3.5], [1, 5.5]]) if (t + d < len - 1 && (k + q) % 2) sounds.push({ t: t + d, type: 'pluck', pitch: c[q] / 220, gain: .16 }) }
  return { seconds: len, sounds };
}

// sounds of an approved screenplay on the take's own times: its cues, its rooms and its silences
export function cuesOf(sp, shots) {
  const span = shots.reduce((m, s) => { const b = m[s.beat] ||= { a: s.from, b: s.to }; b.b = s.to; return m }, {}), out = []; let room = '';
  sp.beats.forEach((b, i) => { const x = span[i + 1]; if (!x) return; const at = f => +(x.a + (x.b - x.a) * f / b.frames).toFixed(3), base = { fps: sp.fps, beat: i + 1 };
    if (b.room && !/^none$/i.test(b.room) && b.room !== room) out.push({ t: at(0), kind: 'ambience', what: b.room, why: 'the room of beat ' + (i + 1), ...base }); room = b.room || room;
    for (const c of b.cues || []) out.push({ t: at(c.frame), kind: 'hard', what: c.source, why: c.purpose, ...base });
    const m = /^(all|music|ambience) (\d+)-(\d+)$/.exec(b.silence || ''); if (m) out.push({ t: at(+m[2]), dur: +(at(+m[3]) - at(+m[2])).toFixed(3), kind: 'silence', layer: m[1], what: 'silence', why: 'planned in beat ' + (i + 1), back: 'the next sound' });
    if (/^none$/i.test(b.music || '')) out.push({ t: at(0), dur: +(x.b - x.a).toFixed(3), kind: 'silence', layer: 'music', what: 'no music', why: 'beat ' + (i + 1) + ' has none', back: 'the next beat' }) });
  return out.map(s => ({ ...s, frame: Math.round(s.t * sp.fps) })).sort((a, b) => a.t - b.t);
}

export async function build(dir, voice, { style, music = [], look } = {}) {
  const P = read(path.join(dir, 'shots.json')), W = read(path.join(dir, 'words.json')); if (!P || !W) throw Error(`No shot plan in ${dir}: node scripts/shotplan.mjs plan ${dir} --voice ${voice}`);
  if (P.voice !== sha(voice)) throw Error('The shot plan was made from another voice take: run shotplan.mjs plan again with this one');
  const T = P.seconds, sd = path.join(dir, 'sound'); let V; fs.mkdirSync(sd, { recursive: true });
  const sp = await screenplayOf(dir), spotsFile = path.join(sd, 'spots.json');
  if (sp && !fs.existsSync(spotsFile)) { const c = cuesOf(sp, P.shots); if (c.some(x => x.kind !== 'silence')) { fs.writeFileSync(spotsFile, JSON.stringify({ fps: P.fps, from: 'screenplay', spots: c }, null, 1)) } }
  const spots = read(spotsFile, { spots: [] }).spots, asset = s => s.asset && (path.isAbsolute(s.asset) ? s.asset : [path.join(sd, s.asset), path.join(dir, s.asset), s.asset].find(f => fs.existsSync(f)) || s.asset);
  const open = spots.filter(s => s.kind !== 'silence' && !(s.asset && fs.existsSync(asset(s)))); if (open.length) throw Error(`${open.length} planned sound${open.length > 1 ? 's have' : ' has'} no file yet (${open.slice(0, 4).map(s => `${s.t.toFixed(1)} s ${s.what}`).join('; ')}). Find and bind them, free: node scripts/sounddesign.mjs find ${spotsFile} --project ${dir}, then bind. Or take a sound out of the plan`);
  const quiet = layer => { const q = spots.filter(s => s.kind === 'silence' && s.dur && ['all', layer, undefined].includes(s.layer)); return t => q.reduce((g, s) => g * (1 - clamp((t - s.t) / .15) * clamp((s.t + s.dur - t) / .15)), 1) };
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mixplan-')), log = { seconds: T, voice: { file: path.resolve(voice) }, sections: [], effects: [], made: new Date().toISOString() };
  try {
    // 1. the voice, only padded to the picture
    const vs = path.join(sd, 'voice-stem.wav'); ff('-i', voice, '-af', `apad=whole_dur=${T.toFixed(3)}`, '-t', T.toFixed(3), '-ac', '2', '-ar', String(R), '-c:a', 'pcm_s24le', vs); V = lufs(vs); if (V <= -60) throw Error('The voice is silent: ' + voice); log.voice.lufs = V; // in both channels, as it sits in the mix: one channel alone measures 3 LU low
    // how loud each line is said: under a quietly said line the music comes down by as much, so it never catches up with the voice
    const M = pcm(vs, 8000, 1), rms = (a, b) => { let s = 0, n = 0; for (let i = Math.floor(a * 8000); i < Math.min(M.length, b * 8000); i++) { s += M[i] * M[i]; n++ } return 10 * Math.log10(s / (n || 1) + 1e-12) };
    const lines = Object.values(W.words.reduce((m, w) => { const l = m[w.line] ||= { a: w.start, b: w.end }; l.b = w.end; return m }, {})).map(l => ({ ...l, v: rms(l.a, l.b) })), mid = [...lines].map(l => l.v).sort((a, b) => a - b)[lines.length >> 1];
    const low = lines.filter(l => l.v < mid - .5).map(l => ({ ...l, d: Math.min(14, mid - l.v) })), muMute = quiet('music'); let li = 0;
    const under = t => { let d = 0; while (li && low[li - 1].b + .5 > t) li--; for (let i = li; i < low.length && low[i].a - .5 < t; i++) { const l = low[i]; if (l.b + .5 < t) { li = i; continue } d = Math.max(d, l.d * clamp((t - l.a + .5) / .5) * clamp((l.b + .5 - t) / .5)) } return dB(-d) * muMute(t) };
    // 2. the music bed, section by section, each brought to its level under the voice before the envelope
    const secs = sections(W.words, T), notes = String(look?.music?.notes || 'A3 C4 E4 G4').split(/\s+/); let cur = null;
    const load = i => { const s = secs[i], len = s.to - s.from + 1.5, f = path.join(tmp, `m${i}.wav`), own = music.length ? music[i % music.length] : null; if (own) ff('-stream_loop', '-1', '-i', own, '-vn', '-t', String(len), '-ac', '2', '-ar', String(R), f); else make(bed(s, i, notes), f);
      const L = lufs(f); if (L <= -60) throw Error('This music is silent: ' + own); s.gain = V - UNDER.music - L; s.plays = own ? path.basename(own) : 'made in code'; const x = pcm(f), n = x.length / 2, e = R * 1.5; for (let k = 0; k < n; k++) { const g = Math.min(1, k / e, (n - k) / e); x[k * 2] *= g; x[k * 2 + 1] *= g } fs.rmSync(f); return x };
    const mf = stem(path.join(sd, 'music-bed.wav'), T, (S, a, n) => { for (let i = 0; i < secs.length; i++) { const s = secs[i]; if (s.to + 1.5 <= a / R || s.from >= (a + n) / R) continue; if (cur?.i !== i) cur = { i, x: load(i) }; li = 0; lay(S, a, n, cur.x, s.from, dB(s.gain), under) } });
    // 2b. measured with the check the finished film meets (voiceclear.mjs), and lowered where a few quiet words let it come too close
    let n = 0; const vj = path.join(tmp, 'clear.json'), clear = () => { const r = spawnSync(process.execPath, [path.join(HERE, 'voiceclear.mjs'), '--voice', vs, '--music', mf, '--words', path.join(dir, 'words.json'), '--lead', String(UNDER.least), '--out', vj], { encoding: 'utf8' }), j = read(vj); if (!j) throw Error('voiceclear.mjs could not measure the bed: ' + (r.stderr || '').trim().split('\n').pop()); return j };
    const keepClear = () => { let j = clear(); const near = () => j.rows.filter(r => r.speech && r.lead < UNDER.least + UNDER.spare); for (let k = 0; k < 6 && near().length; k++) { n = Math.max(n, near().length); dip(mf, T, near().map(r => ({ a: r.t - .5, b: r.t + j.window, d: UNDER.least + UNDER.spare + .3 - r.lead })), tmp); j = clear() }
      const bad = near().filter(r => r.lead < UNDER.least); if (bad.length) throw Error(`The music cannot be brought ${UNDER.least} LU under the voice at ${bad.slice(0, 3).map(r => r.t + ' s').join(', ')}: record those words louder, or give another piece with --music`);
      log.bed = { ...log.bed, lead: Math.min(...j.rows.filter(r => r.speech).map(r => r.lead)), lowered: n }; return j }; let J = keepClear();
    log.sections = secs.map(s => ({ from: +s.from.toFixed(2), to: +s.to.toFixed(2), plays: s.plays }));
    // 3. room tone from the first frame to the last (a bound ambience where the plan has one)
    const amb = spots.filter(s => s.kind === 'ambience').map(s => ({ t: s.t, f: asset(s) })), rooms = amb.length ? [...(amb[0].t > .05 ? [{ t: 0, f: amb[0].f }] : []), ...amb] : [{ t: 0, f: make({ seconds: 60, sounds: [{ t: -2, type: 'wind', dur: 64 }] }, path.join(tmp, 'air.wav')) }], roMute = quiet('ambience'), bank = {};
    const rf = stem(path.join(sd, 'room.wav'), T, (S, a, n) => rooms.forEach((r, i) => { const end = rooms[i + 1]?.t ?? T; if (end <= a / R || r.t >= (a + n) / R) return; const b = bank[r.f] ||= (() => { const x = pcm(r.f), L = lufs(r.f); return { x, g: dB(V - UNDER.room - Math.max(L, -60)) } })(), len = b.x.length / 2;
      for (let k = Math.max(0, Math.round(r.t * R) - a); k < Math.min(n, Math.round(end * R) - a); k++) { const q = (k + a) % len, t = (k + a) / R, g = b.g * Math.min(1, i ? (t - r.t) / .3 : 1) * roMute(t); S[k * 2] += b.x[q * 2] * g; S[k * 2 + 1] += b.x[q * 2 + 1] * g } }));
    // 4. effects: the bound cues on their times, or a soft sound on each cut and a low one where a paragraph turns
    const top = (() => { const p = []; for (let i = 0; i + 400 <= M.length; i += 400) { let m = 0; for (let k = 0; k < 400; k++) m = Math.max(m, Math.abs(M[i + k])); if (m > .006) p.push(m) } p.sort((a, b) => a - b); return p[Math.floor(p.length * .95)] || .3 })();
    let E; const bound = spots.filter(s => !['silence', 'ambience'].includes(s.kind));
    const kit = make({ seconds: 15, sounds: [{ t: 0, type: 'whoosh', dur: .55 }, { t: 3, type: 'tick', pitch: .6 }, { t: 6, type: 'thud' }, { t: 9, type: 'hit' }, { t: 12, type: 'thud', pitch: 1.5 }] }, path.join(tmp, 'kit.wav')), A = pcm(kit), k4 = [0, 1, 2, 3, 4].map(i => A.slice(i * 3 * R * 2, (i * 3 + 1.6) * R * 2));
    if (bound.length) E = bound.map(s => ({ t: Math.max(0, s.t - (s.onset || 0)), x: pcm(asset(s)), down: s.kind === 'impact' ? UNDER.hit : UNDER.cut, what: s.what, why: s.why }));
    else if (spots.length) E = []; else E = P.shots.slice(1).map((s, i) => { const k = s.turn ? 3 : i % 3; return { t: Math.max(0, s.from - (k === 0 ? .28 : 0)), x: k4[k], down: k === 3 ? UNDER.hit : UNDER.cut, what: ['air', 'tick', 'thud', 'low hit'][k], why: s.turn ? 'a new paragraph' : 'the cut to shot ' + s.n } });
    // 5. mixed once and levelled once, then counted by the check the finished film meets (soundcheck.mjs): with too few sounds a second,
    // quiet ones are added where the film has gone longest without one, and the mix is made again from the stems
    const pre = path.join(tmp, 'pre.wav'), done = path.join(tmp, 'mix.wav'), xf = path.join(sd, 'effects.wav'), hush = spots.filter(s => s.kind === 'silence' && s.dur); let L, added = 0;
    // too empty between the words: the soft parts of the music come up first, never nearer the voice than the check allows, then the room
    const fuller = [...[18.5, UNDER.least + UNDER.spare + .3].map(want => () => { const up = lifts(J.rows, J.window, want); ride(mf, T, () => up, tmp); J = keepClear() }), ...[2, 2].map(d => () => ride(rf, T, () => () => d, tmp))];
    for (let k = 0; ; k++) {
      for (const e of E) e.g = top * dB(-e.down) / (peakOf(e.x) || 1);
      stem(xf, T, (S, a, n) => { for (const e of E) lay(S, a, n, e.x, e.t, e.g) });
      ff('-i', vs, '-i', mf, '-i', rf, '-i', xf, '-filter_complex', '[0:a][1:a][2:a][3:a]amix=inputs=4:duration=first:normalize=0', '-ar', String(R), '-c:a', 'pcm_f32le', pre);
      L = levelFilter(pre); ff('-i', pre, '-af', L.af, '-c:a', 'pcm_s24le', done);
      const sj = path.join(tmp, 'sound.json'), r = spawnSync(process.execPath, [path.join(HERE, 'soundcheck.mjs'), done, '--voice', '--words', path.join(dir, 'words.json'), '--json', sj], { encoding: 'utf8', maxBuffer: 1 << 26 }), j = read(sj); if (!j) throw Error('soundcheck.mjs could not measure the mix: ' + (r.stderr || '').trim().split('\n').pop());
      const under = j.results.find(r => r.name.startsWith('bed under the voice'))?.val; if (under != null) { log.bed.under = under; if (under > BED.aim && fuller.length) { fuller.shift()(); log.bed.raised = true; k--; continue }
        if (T >= MIN && under > BED.most) throw Error(`Stopped before the render: between the words the sound falls ${under} dB under the voice, a film needs ${BED.least} to ${BED.most}, and the bed cannot come up further with the voice still ${UNDER.least} LU clear. Give a steadier piece with --music, or leave --music out and the bed is made in code${hush.length ? `; or shorten the planned silences in ${spotsFile}` : ''}. Then run this again`);
        if (T >= MIN && under < BED.least) throw Error(`Stopped before the render: between the words the sound sits only ${under} dB under the voice, a film needs ${BED.least} to ${BED.most}. Listen to the voice alone in its pauses: a hum or a noisy room there is cleaned or recorded again. If the pauses are clean, give a calmer piece with --music, or leave --music out`) }
      let need = Math.ceil(HITS.aim * T / 10) - j.hits.length; log.hits = +(j.hits.length / T * 10).toFixed(1); if (need <= 0) break;
      const faint = E.filter(e => e.soft && e.down > UNDER.hit && !j.hits.some(t => Math.abs(t - e.t) < .15)); if (k < 8 && faint.length) { for (const e of faint) e.down = Math.max(UNDER.hit, e.down - 2.5); continue } // one the bed covers comes up, never past a cut's low hit
      const heard = [...j.hits, ...E.map(e => e.t)], free = k < 8 ? places(W.words, P.shots, hush, E.map(e => e.t)) : [];
      if (!free.length) { if (j.hits.length / T * 10 >= HITS.least || T < MIN) break;
        const h = [0, ...j.hits, T], gaps = h.slice(1).map((b, i) => [h[i], b]).sort((x, y) => y[1] - y[0] - x[1] + x[0]).slice(0, 4).sort((x, y) => x[0] - y[0]).map(([a, b]) => `${a.toFixed(0)} to ${b.toFixed(0)} s`);
        throw Error(`Stopped before the render: only ${log.hits} sounds per 10 s land in this mix, a film needs ${HITS.least}, and the voice leaves no more pauses to put a quiet one in. Add about ${need} sounds of what the picture shows (longest without one: ${gaps.join(', ')}). Write each into ${spotsFile} as {"spots":[{"t":12.5,"kind":"hard","what":"a door shuts"}]}, then node scripts/sounddesign.mjs find ${spotsFile} --project ${dir}, bind them, and run this again. Or record one whole new take with a short pause between its lines`) }
      while (need-- > 0 && free.length) { const far = x => Math.min(9, ...heard.map(t => Math.abs(t - x.t))) - x.rank * .5, b = free.reduce((m, x) => far(x) > far(m) ? x : m); free.splice(free.indexOf(b), 1); heard.push(b.t); E.push({ t: b.t, x: k4[added++ % 2 ? 2 : 4], down: UNDER.cut, soft: true, what: 'soft thud', why: b.why + ', added: too few sounds without it' }) }
    }
    E.sort((a, b) => a.t - b.t); log.added = added; log.effects = E.map(e => ({ t: +e.t.toFixed(2), what: e.what, why: e.why }));
    const out = path.join(sd, 'mix.wav'), old = read(path.join(dir, 'mix.json')); if (fs.existsSync(out) && old?.sha1 !== sha(out)) fs.renameSync(out, path.join(sd, `mix.before-${Date.now()}.wav`)); // a mix someone made by hand is kept
    fs.copyFileSync(done, out);
    log.level = { lufs: L.lufs, gain: L.gain }; log.sha1 = sha(out); log.music = music.map(f => { const rows = fs.existsSync(path.join(path.dirname(f), 'licences.csv')) ? fs.readFileSync(path.join(path.dirname(f), 'licences.csv'), 'utf8').split(/\r?\n/) : [], r = rows.find(l => l.split(',')[0].trim() === path.basename(f)); return { file: path.basename(f), licence: r ? r.split(',')[1].trim() : 'licence not written down' } });
    fs.writeFileSync(path.join(dir, 'mix.json'), JSON.stringify(log, null, 1)); return { mix: out, voice: vs, music: mf, log };
  } finally { fs.rmSync(tmp, { recursive: true, force: true }) }
}

// is anything under the voice? The share of the film whose sound falls away to nothing between the words (100 ms steps, against the voice's own level)
export function bare(file) {
  const S = pcm(file, 8000, 1), L = []; for (let i = 0; i + 800 <= S.length; i += 800) { let s = 0; for (let k = 0; k < 800; k++) s += S[i + k] * S[i + k]; L.push(10 * Math.log10(s / 800 + 1e-12)) }
  const o = [...L].sort((a, b) => a - b), voice = o[Math.floor(o.length * .9)], gone = L.filter(x => x < voice - 30).length / L.length; return { seconds: S.length / 8000, gone };
}
export function check(file, project) {
  const pj = (project && read(path.join(project, 'project.json'), {})) || {}, off = pj.voiceOnly, b = bare(file);
  if (b.seconds < MIN) return { ok: true, say: `${b.seconds.toFixed(0)} s: under a minute, the bed is judged by soundcheck.mjs.` };
  if (typeof off === 'string' && off.trim()) return { ok: true, say: `A voice alone, on the maker's word: "${off}".` };
  if (['talk', 'footage'].includes(pj.pipeline)) return { ok: true, say: 'Someone talking on camera: the place is heard in the take, so the bed is not judged here (soundcheck.mjs measures it).' };
  return b.gone > .02 ? { ok: false, say: `REFUSED: this film is a voice with nothing under it: for ${(b.gone * 100).toFixed(0)} % of it (limit 2 %) the sound falls away to nothing between the words. Lay the bed, the room and the cues under it: node scripts/mixplan.mjs build <folder> --voice <voice file>` } : { ok: true, say: `Something is under the voice all the way: the sound falls away for ${(b.gone * 100).toFixed(1)} % of it (limit 2 %).` };
}

async function selfTest() {
  const fail = [], ok = (c, m) => { if (!c) fail.push(m) }, d = fs.mkdtempSync(path.join(os.tmpdir(), 'mixplan test '));
  try {
    // 70 s of a voice-like sound: 14 lines with pauses, one of them said 9 dB quieter, one that starts 11 dB quieter than it ends (the line's own level hides it)
    const words = [], line = i => i * 5 + .4; for (let i = 0; i < 14; i++) for (let k = 0; k < 8; k++) words.push({ word: 'w' + i + k, start: line(i) + k * .5, end: line(i) + k * .5 + .25, line: i, para: i < 7 ? 0 : 1, heard: true });
    const v = path.join(d, 'vo.wav'), T = 70.8, on = 'lt(mod(t-0.4,5),3.9)*gt(t,0.4)*lt(mod(mod(t-0.4,5),0.5),0.25)'; ff('-f', 'lavfi', '-i', `aevalsrc='(0.25*sin(2*PI*180*t)+0.12*sin(2*PI*900*t)+0.06*sin(2*PI*2600*t))*${on}*(1-0.65*between(t,20.4,25.3))*(1-0.72*between(t,45.3,48.2))':s=48000:d=70`, v);
    const shots = [0, 6, 12, 18, 24, 30, 35.3, 42, 48, 54, 60, 66].map((a, i, A) => ({ id: '0' + i, n: i + 1, from: a, to: A[i + 1] ?? T, start: a * 24, frames: 1, turn: a === 35.3 }));
    fs.writeFileSync(path.join(d, 'words.json'), JSON.stringify({ seconds: 70, heard: 1, words })); fs.writeFileSync(path.join(d, 'shots.json'), JSON.stringify({ fps: 24, seconds: T, voice: sha(v), shots }));
    const lone = check(v); ok(!lone.ok && /nothing under it/.test(lone.say), 'a voice-only film of over a minute is refused: ' + lone.say);
    fs.writeFileSync(path.join(d, 'project.json'), '{"voiceOnly":"a radio monologue, keep it bare"}'); ok(check(v, d).ok, 'off only with the maker\'s own words'); fs.rmSync(path.join(d, 'project.json'));
    const m = await build(d, v), len = f => +spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f], { encoding: 'utf8' }).stdout;
    const c = check(m.mix); ok(c.ok, 'the mixed film passes: ' + c.say); ok(['voice-stem', 'music-bed', 'room', 'effects', 'mix'].every(k => Math.abs(len(path.join(d, 'sound', k + '.wav')) - T) < .02), 'every stem is as long as the picture');
    ok(Math.abs(lufs(m.mix) + 14) <= .5, 'levelled once to -14: ' + lufs(m.mix)); ok(m.log.sections.length === 2 && Math.abs(m.log.sections[1].from - 35.4) < .1, 'the bed changes at the paragraph: ' + JSON.stringify(m.log.sections));
    ok(m.log.effects.length === 11 && m.log.effects[5].what === 'low hit', 'a sound on each cut, a low one at the turn');
    const vc = spawnSync(process.execPath, [path.join(HERE, 'voiceclear.mjs'), '--voice', m.voice, '--music', m.music, '--lead', String(UNDER.least), '--words', path.join(d, 'words.json')], { encoding: 'utf8' }); ok(vc.status === 0, 'the voice stays 16 LU over the music on every line, the quiet one too: ' + vc.stdout.trim());
    ok(vc.status === 0 && +(vc.stdout.match(/lowest lead ([\d.]+)/) || [])[1] >= UNDER.least + .5, 'and with room to spare: ' + vc.stdout.trim());
    const sc = spawnSync(process.execPath, [path.join(HERE, 'soundcheck.mjs'), m.mix, '--voice', '--words', path.join(d, 'words.json')], { encoding: 'utf8' }); ok(sc.status === 0, 'the finished sound passes soundcheck: ' + sc.stdout.trim());
    // a normal project meets it by itself: its own stages refuse the voice alone, a plan with no pictures, and say so in the briefs
    { const env = { ...process.env, ODYSSEUS_BRAIN: path.join(d, 'brain') }, sh = (...a) => { const r = spawnSync(process.execPath, [path.join(HERE, a[0]), ...a.slice(1)], { encoding: 'utf8', env, cwd: d }); return r.stdout + r.stderr }, mk = sh('project.mjs', 'new', 'bed film', '--in', d), p = (mk.match(/^Made (.+)$/m) || [])[1]?.trim(); ok(p, 'a project is made: ' + mk.slice(0, 200));
      fs.mkdirSync(path.join(p, 'sound'), { recursive: true }); fs.copyFileSync(v, path.join(p, 'sound', 'mix.wav')); let o = sh('project.mjs', 'stage', 'sound', p); ok(/nothing under it/.test(o), 'the project\'s sound stage refuses the voice alone: ' + o.trim().slice(0, 300));
      fs.copyFileSync(m.mix, path.join(p, 'sound', 'mix.wav')); o = sh('project.mjs', 'stage', 'sound', p); ok(!/nothing under it/.test(o), 'and takes the mixed one: ' + o.trim().slice(0, 200));
      for (const f of ['voice-stem.wav', 'music-bed.wav']) fs.copyFileSync(path.join(d, 'sound', f), path.join(p, 'sound', f)); fs.copyFileSync(path.join(d, 'words.json'), path.join(p, 'words.json')); sh('watchdog.mjs', 'review', 'sound', p);
      { const wj = path.join(p, 'sound', 'voice-stem.wav.voiceclear.json'), w = read(wj, {}); ok(w.words && w.rows?.length && w.rows.every(r => !r.speech || r.lead >= w.lead), 'the project\'s watchdog measures the voice on the words as said, and takes the mix: ' + JSON.stringify(w.rows ? { words: w.words, low: w.rows.filter(r => r.speech && r.lead < w.lead) } : w)) }
      fs.copyFileSync(v, path.join(p, 'sound', 'voice.wav')); fs.copyFileSync(path.join(d, 'shots.json'), path.join(p, 'shots.json')); fs.mkdirSync(path.join(p, 'edit'), { recursive: true }); fs.writeFileSync(path.join(p, 'edit', 'notes.txt'), 'x'); o = sh('project.mjs', 'stage', 'edit', p); ok(/12 of 12 shots have no picture/.test(o), 'its edit stage refuses a shot plan with no pictures: ' + o.trim().slice(0, 300));
      const be = sh('agents.mjs', 'brief', 'edit', p, '--force'), bs = sh('agents.mjs', 'brief', 'sound', p, '--force'); ok(/shotplan\.mjs plan/.test(be) && /assemble\.mjs/.test(be), 'the editor\'s brief names the plan and the assembler: ' + be.slice(0, 200)); ok(/mixplan\.mjs build/.test(bs) && /16 LU/.test(bs), 'the sound designer\'s brief names the mix and the 16 LU') }
    // a calm film: 14 lines, a long pause between them and a breath in every second one. The cuts and the voice alone give too few sounds
    { const calm = (name, brk, cues) => { const c = path.join(d, name), cw = []; fs.mkdirSync(path.join(c, 'sound'), { recursive: true }); for (let i = 0; i < 14; i++) for (let k = 0; k < 8; k++) cw.push({ word: 'w' + i + k, start: line(i) + k * .5 + (brk && i % 2 === 0 && k === 4 ? .4 : 0), end: line(i) + k * .5 + (!brk ? .5 : k === 7 ? .4 : k === 3 && i % 2 === 0 ? .45 : .5), line: i, para: 0, heard: true }); if (!brk) for (let i = 1; i < cw.length; i++) cw[i - 1].end = cw[i].start;
        const cv = path.join(c, 'vo.wav'), len = brk ? '3.9' : '9'; ff('-f', 'lavfi', '-i', `aevalsrc='0.7*sin(2*PI*700*mod(t,0.008))*exp(-400*mod(t,0.008))*gt(t,0.4)*lt(mod(t-0.4,5),${len})${brk ? '*(1-between(mod(t-0.4,10),1.95,2.4))' : ''}':s=48000:d=70`, cv);
        fs.writeFileSync(path.join(c, 'words.json'), JSON.stringify({ seconds: 70, heard: 1, words: cw })); fs.writeFileSync(path.join(c, 'shots.json'), JSON.stringify({ fps: 24, seconds: T, voice: sha(cv), shots: shots.map(s => ({ ...s, turn: false })) })); if (cues) fs.writeFileSync(path.join(c, 'sound', 'spots.json'), JSON.stringify({ spots: cues(c) })); return [c, cv] };
      const hits = (c, m) => { const r = spawnSync(process.execPath, [path.join(HERE, 'soundcheck.mjs'), m.mix, '--voice', '--words', path.join(c, 'words.json')], { encoding: 'utf8' }); return [r.status, (r.stdout.match(/^\w+  sound hits.*$/m) || [r.stdout + r.stderr])[0]] };
      const [c1, v1] = calm('calm', true), h1 = hits(c1, await build(c1, v1)); ok(h1[0] === 0, 'a calm film gets enough quiet sounds to pass the check: ' + h1[1]);
      const door = path.join(d, 'door.wav'); ff('-f', 'lavfi', '-i', "aevalsrc='0.6*sin(2*PI*700*t)*exp(-20*t)':s=48000:d=0.5", door);
      const [c2, v2] = calm('calm bound', true, () => [{ t: 12, kind: 'hard', what: 'a door', asset: door }, { t: 24.4, dur: .9, kind: 'silence', layer: 'music', what: 'hush' }]), m2 = await build(c2, v2), h2 = hits(c2, m2); ok(h2[0] === 0 && m2.log.effects.some(x => x.what === 'a door') && !m2.log.effects.some(x => x.t > 24.3 && x.t < 25.3), 'so does one with a single bound sound, and its planned silence stays empty: ' + h2[1]);
      const [c3, v3] = calm('no pause', false); let e3 = ''; try { await build(c3, v3) } catch (x) { e3 = x.message } ok(/sounds per 10 s/.test(e3) && /spots\.json/.test(e3) && !fs.existsSync(path.join(c3, 'sound', 'mix.wav')), 'with no pause to put one in it stops before the render and says the step: ' + (e3 || 'it did not stop')) }
    // the maker's own music with long soft and loud parts: its soft parts leave the pauses empty, so they are ridden up; what cannot be filled stops before the render
    { const tune = path.join(d, 'soft and loud.wav'); ff('-f', 'lavfi', '-i', "aevalsrc='(0.3*sin(2*PI*220*t)+0.2*sin(2*PI*330*t))*(0.04+0.96*gt(mod(t,40),29))':s=48000:d=80", tune);
      const own = (name, spots) => { const c = path.join(d, name); fs.mkdirSync(path.join(c, 'sound'), { recursive: true }); for (const f of ['words.json', 'shots.json']) fs.copyFileSync(path.join(d, f), path.join(c, f)); if (spots) fs.writeFileSync(path.join(c, 'sound', 'spots.json'), JSON.stringify({ spots })); return c };
      const run = (...a) => spawnSync(process.execPath, a.map((x, i) => i ? x : path.join(HERE, x)), { encoding: 'utf8' }).stdout, c4 = own('own music'), m4 = await build(c4, v, { music: [tune] }), wf = path.join(c4, 'words.json'), row = (run('soundcheck.mjs', m4.mix, '--voice', '--words', wf).match(/^(\w+)  bed under the voice dB +([\d.]+).*$/m) || []), clear = run('voiceclear.mjs', '--voice', m4.voice, '--music', m4.music, '--words', wf);
      ok(row[1] === 'PASS' && +row[2] <= 25.2, 'music with long soft and loud parts passes the bed line with room to spare: ' + row[0]); ok(/, the voice stays on top/.test(clear), 'and the voice is still 16 LU clear of it: ' + clear.trim());
      const c5 = own('no bed', [{ t: 0, dur: 62, kind: 'silence', layer: 'all', what: 'nothing' }]); let e5 = ''; try { await build(c5, v, { music: [tune] }) } catch (x) { e5 = x.message } ok(/before the render/.test(e5) && /under the voice/.test(e5) && /--music/.test(e5) && !fs.existsSync(path.join(c5, 'sound', 'mix.wav')), 'a bed that cannot be brought up stops before the render and says the step: ' + (e5 || 'it did not stop')) }
    // planned sounds: one with no file stops the mix by name; bound ones land on their times and a planned silence empties the bed
    const sf = path.join(d, 'sound', 'spots.json'); fs.writeFileSync(sf, JSON.stringify({ spots: [{ t: 10, kind: 'impact', what: 'a door slams' }] })); let e = ''; try { await build(d, v) } catch (x) { e = x.message } ok(/10.0 s a door slams/.test(e), 'a planned sound with no file is named: ' + e);
    const bang = path.join(d, 'bang.wav'); ff('-f', 'lavfi', '-i', "aevalsrc='0.6*sin(2*PI*700*t)*exp(-20*(t-0.2))*gt(t,0.2)':s=48000:d=0.6", bang); fs.writeFileSync(sf, JSON.stringify({ spots: [{ t: 19.6, kind: 'impact', what: 'a door slams', asset: bang, onset: .2 }, { t: 44.5, dur: .8, kind: 'silence', what: 'nothing' }] }));
    const b2 = await build(d, v), X = pcm(path.join(d, 'sound', 'effects.wav'), 1000, 1), first = X.findIndex(x => Math.abs(x) > .005) / 1000, Mu = pcm(b2.music, 1000, 1), lv = (a, b) => { let s = 0; for (let i = a * 1000; i < b * 1000; i++) s += Mu[Math.floor(i)] ** 2; return 10 * Math.log10(s / ((b - a) * 1000) + 1e-12) };
    ok(Math.abs(first - 19.6) < .03, 'its hit lands on its time: ' + first); ok(lv(44.8, 45.1) < lv(43, 44) - 25, `the planned silence empties the bed: ${lv(44.8, 45.1).toFixed(0)} dB against ${lv(43, 44).toFixed(0)}`);
    // the screenplay's sounds take the voice's times, not the page's
    const C = cuesOf({ fps: 24, beats: [{ frames: 48, room: 'a cold hangar', music: 'low strings', silence: 'none', cues: [] }, { frames: 48, room: 'a cold hangar', music: 'none', silence: 'all 24-48', cues: [{ frame: 24, source: 'a visor clunk', purpose: 'the nose locks' }] }] }, [{ beat: 1, from: 0, to: 5 }, { beat: 2, from: 5, to: 8 }, { beat: 2, from: 8, to: 11 }]);
    ok(C.filter(x => x.kind === 'ambience').length === 1 && C.find(x => x.kind === 'hard').t === 8 && C.some(x => x.kind === 'silence' && x.layer === 'all' && x.t === 8 && x.dur === 3), 'the screenplay\'s cues on the take: ' + JSON.stringify(C.map(x => [x.kind, x.t, x.dur])));
  } finally { fs.rmSync(d, { recursive: true, force: true }) }
  if (fail.length) { console.log('mixplan self-test: FAILED\n' + fail.join('\n')); process.exit(2) } console.log('mixplan self-test: ok (voice-only refused, bed, room and cues mixed once, the voice 16 LU clear on every line, soft music brought up in the pauses, bound cues on time, a planned silence kept)');
}
const MAIN = (() => { try { return fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url)) } catch { return false } })();
if (MAIN) {
  const v = process.argv.slice(2), a = {}, pos = []; for (let i = 0; i < v.length; i++) v[i].startsWith('--') ? a[v[i].slice(2)] = v[++i] : pos.push(v[i]);
  const [cmd, x] = pos, list = (a.music || '').split(',').filter(Boolean); for (const f of list) if (!fs.existsSync(f)) throw Error('Not found: ' + f);
  if (cmd === 'test') await selfTest();
  else if (cmd === 'build' && x && a.voice) { const look = a.style ? (await import('./looks.mjs')).look(a.style) : null, m = await build(x, a.voice, { music: list, look }); console.log(`Mixed once: ${m.mix}, ${m.log.level.lufs} LUFS, ${m.log.sections.length} music section${m.log.sections.length === 1 ? '' : 's'}, ${m.log.effects.length} effects (${m.log.hits} sounds land per 10 s${m.log.added ? `, ${m.log.added} quiet ones added on cuts and in pauses to reach the ${HITS.least} a film needs; mix.json says where` : ''}), room tone throughout. The voice is ${m.log.bed.lead} LU or more over the music${m.log.bed.raised ? `; the soft parts of the bed were brought up, so the pauses sit ${m.log.bed.under} dB under the words` : ''}.${m.log.music.map(q => ` ${q.file}: ${q.licence}.`).join('')}`) }
  else if (cmd === 'cues' && x) { const sp = await screenplayOf(x), P = read(path.join(x, 'shots.json')); if (!sp || !P) throw Error('This needs an approved screenplay.json and shots.json (shotplan.mjs plan)'); const f = path.join(x, 'sound', 'spots.json'); if (fs.existsSync(f)) throw Error(f + ' is there already: move it away first'); fs.mkdirSync(path.dirname(f), { recursive: true }); const c = cuesOf(sp, P.shots); fs.writeFileSync(f, JSON.stringify({ fps: P.fps, from: 'screenplay', spots: c }, null, 1)); console.log(`${c.length} sounds and silences on the take's times: ${f}. Next: sounddesign.mjs find, then bind.`) }
  else if (cmd === 'check' && x) { if (!fs.existsSync(x)) throw Error('Not found: ' + x); const r = check(x, a.project); console.log(r.say); process.exitCode = r.ok ? 0 : 2 }
  else { console.error('node scripts/mixplan.mjs build <folder> --voice vo.wav | cues <folder> | check <film> | test'); process.exit(1) }
}
