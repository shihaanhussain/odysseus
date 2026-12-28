#!/usr/bin/env node
// Mix and check the sound of a video. See guides/sound.md. Needs ffmpeg.
//   node scripts/mix.mjs --check film.mp4 [--for youtube] [--stems sound/stems]
//     a range under 3 LU is refused as flat, unless the mix's own stems (beside it, or --stems) show a steady voice over a living bed
//   node scripts/mix.mjs --voice voice.wav [--music song.mp3] [--sfx effects.wav] [--ambience room.wav] mix.wav [--for reels]
//     [--music-gain -16] [--duck 10] [--sfx-gain 0] [--clean light|normal|off] [--stems sound/stems]
//     --stems <folder>: also writes each layer as it sits in the mix (dialogue.wav, music.wav, effects.wav, room.wav: cleaned, at its
//     level, the music already dipped, before the one final levelling) and a receipt, mix.json, naming every input, every level and
//     the mix by its hash. voiceclear.mjs measures the voice over the music on those; agents.mjs gate finish reads the receipt.
// The voice is cleaned (low cut, light noise cut, de-ess, gentle compression), the music dips under the voice,
// and the whole mix is set to the platform's loudness in two passes, with peaks kept under the limit.
// The parts exactly as they are in the mix are saved beside it in sound/, for soundbed.mjs and voiceclear.mjs: music.wav, effects.wav,
// mixed-voice.wav and mixed-room.wav. A file of yours under one of those names is kept as original-<name> first, and the output says so.
import './oops.js'; // plain-English errors
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';

const argv = process.argv.slice(2), a = { _: [] };
for (let i = 0; i < argv.length; i++) argv[i].startsWith('--') ? a[argv[i].slice(2)] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true : a._.push(argv[i]);

// loudness targets: integrated LUFS and true peak (dBTP)
const TARGET = {
  youtube: [-14, -1], shorts: [-14, -1], reels: [-14, -1], tiktok: [-14, -1], facebook: [-14, -1],
  podcast: [-16, -1], broadcast: [-23, -1], cinema: [-24, -2]
};
const plat = (a.for || 'youtube').toLowerCase();
if (!TARGET[plat]) { console.error('Unknown --for. Use: ' + Object.keys(TARGET).join(', ')); process.exit(1); }
const [TI, TP] = TARGET[plat];

const ff = args => spawnSync('ffmpeg', ['-hide_banner', '-nostats', ...args], { encoding: 'utf8', maxBuffer: 1 << 28 });
const need = f => { if (!f || !fs.existsSync(f)) { console.error('File not found: ' + f); process.exit(1); } };

function measure(file) {
  const r = ff(['-i', file, '-vn', '-af', `loudnorm=I=${TI}:TP=${TP}:LRA=11:print_format=json`, '-f', 'null', '-']);
  const m = r.stderr.match(/\{[\s\S]*?"input_i"[\s\S]*?\}/);
  if (!m) { console.error('ffmpeg could not measure ' + file + '\n' + r.stderr.slice(-400)); process.exit(1); }
  return JSON.parse(m[0]);
}

// Is a mix under 3 LU flat, or only a steady voice? With music held 16 LU under a voice that hardly stops, the range is the voice's
// own, so a normal narrated Short reads 1.6 to 2.6. The stems as mixed say what the mixer did: the bed comes up and is heard in the
// voice's pauses, and effects stand out. Measured on 13 of the owner's real films: 3.5 to 6 pauses in 10 s, the bed up 6.7 to 18 LU,
// 0.9 to 4.5 effects in 10 s. Each number below sits well under the lowest of those.
const LIFE = { pauses: 1, rise: 3, under: 30, hits: 0.5 };
const env = file => { // loudness every 50 ms, in dB
  const r = spawnSync('ffmpeg', ['-nostdin', '-v', 'error', '-i', file, '-ac', '1', '-ar', '16000', '-f', 's16le', '-'], { maxBuffer: 2 ** 31 - 1 }), b = r.stdout, o = [];
  if (r.status) { console.error('ffmpeg could not read ' + file + '\n' + String(r.stderr).slice(-400)); process.exit(1); }
  for (let i = 0; i + 1600 <= b.length; i += 1600) { let s = 0; for (let k = 0; k < 1600; k += 2) s += (b.readInt16LE(i + k) / 32768) ** 2; o.push(10 * Math.log10(s / 800 + 1e-9)); }
  return o;
};
function life(dir, r, without) {
  const at = l => r.stems[l] ? env(path.join(dir, r.stems[l].file)) : [], v = at('dialogue'), m = at('music'), e = at('effects'), room = at('room'), sec = v.length / 20;
  if (!v.length || (without.music && without.effects)) return { bad: ['There is no ' + (v.length ? 'music and no effects' : 'voice') + ' to judge it by.'] };
  const power = x => 10 ** ((x ?? -90) / 10), mean = xs => xs.length ? 10 * Math.log10(xs.reduce((s, x) => s + power(x), 0) / xs.length) : -90;
  const speech = [...v].sort((x, y) => x - y)[Math.floor(v.length * 0.75)], still = v.map(x => x < speech - 20), pause = still.map(() => false), bad = [], good = [];
  let pauses = 0; for (let i = 0; i < v.length;) { let j = i; while (still[j]) j++; if (j - i >= 5) { pauses++; pause.fill(true, i, j); } i = j + 1; } // 0.25 s or longer
  if (pauses / sec * 10 < LIFE.pauses) bad.push(`The voice has ${pauses} pauses of 0.25 s or more in ${sec.toFixed(0)} s, so nothing else is ever heard alone: use the take with its own breaths left in, at least ${LIFE.pauses} in every 10 s, and mix again.`);
  else if (!without.music) {
    const up = mean(m.filter((_, i) => pause[i])), rise = up - mean(m.filter((_, i) => !still[i])), low = speech - LIFE.under - up;
    if (low > 0) bad.push(`The music is ${(speech - up).toFixed(0)} LU under the voice even in its pauses, too low to hear (${LIFE.under} at most): mix again with --music-gain ${Math.ceil(r.levels['music-gain'] + low + 1)}.`);
    else if (rise < LIFE.rise) bad.push(`The music comes up only ${rise.toFixed(1)} LU in the voice's pauses (${LIFE.rise} needed): mix again with --duck ${r.levels.duck + 10}, or use music that does not fade there.`);
    good.push(`the bed comes up ${rise.toFixed(1)} LU in ${pauses} pauses (${LIFE.rise} needed)`);
  }
  if (!without.effects) {
    // an effect stands out when it jumps 6 dB over what came just before and is no more than 6 dB under everything else at that moment (and 30 under the voice)
    const jump = e.map((x, i) => i > 0 && x >= Math.max(...e.slice(Math.max(0, i - 4), Math.max(1, i - 1))) + 6), rest = e.map((_, i) => 10 * Math.log10(power(v[i]) + power(m[i]) + power(room[i])));
    const need = Math.max(1, Math.ceil(LIFE.hits * sec / 10)), heard = g => { let n = 0, last = -9; e.forEach((x, i) => { if (jump[i] && x + g >= Math.max(rest[i] - 6, speech - LIFE.under) && i - last >= 4) { n++; last = i; } }); return n; }, n = heard(0);
    if (n < need) { let g = 1; while (g < 60 && heard(g) < need) g++;
      bad.push(`Only ${n} effects stand out in ${sec.toFixed(0)} s (${need} needed): ` + (g < 60 ? `mix again with --sfx-gain ${(r.levels['sfx-gain'] || 0) + g + 2}.` : 'the effects track has too few sounds. Give the moves on screen theirs (sounddesign.mjs spot) and mix again.')); }
    good.push(`${n} effects stand out (${need} needed)`);
  }
  return { bad, good };
}
// the mix's own receipt, and the maker's own words for it in project.json ("thelxiepeia": {"without": {...}, "flat": "why"})
const sha = file => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const receipt = f => { const dir = typeof a.stems === 'string' ? a.stems : path.join(path.dirname(f), 'stems'), at = path.join(dir, 'mix.json'); if (!fs.existsSync(at)) return null;
  const r = JSON.parse(fs.readFileSync(at, 'utf8')); return r.mix?.sha256 === sha(f) && Object.values(r.stems || {}).every(s => fs.existsSync(path.join(dir, s.file)) && sha(path.join(dir, s.file)) === s.sha256) ? { dir, r } : null; };
const words = f => { for (let d = path.dirname(path.resolve(f)), i = 0; i < 4; i++, d = path.dirname(d)) if (fs.existsSync(path.join(d, 'project.json'))) try { return JSON.parse(fs.readFileSync(path.join(d, 'project.json'), 'utf8')).thelxiepeia || {}; } catch { return {}; } return {}; };
const why = x => typeof x === 'string' && x.trim() ? x.trim() : '';

if (a.check) {
  const f = a.check === true ? a._[0] : a.check; need(f);
  const m = measure(f), I = +m.input_i, P = +m.input_tp, L = +m.input_lra, problems = [];
  // silence at the start and long gaps
  const s = ff(['-i', f, '-vn', '-af', 'silencedetect=n=-45dB:d=0.6', '-f', 'null', '-']).stderr;
  const starts = [...s.matchAll(/silence_start: ([\d.]+)/g)].map(x => +x[1]), ends = [...s.matchAll(/silence_end: ([\d.]+)/g)].map(x => +x[1]);
  console.log(`${path.basename(f)}: loudness ${I.toFixed(1)} LUFS (target ${TI} for ${plat}), true peak ${P.toFixed(1)} dBTP (limit ${TP}), range ${L.toFixed(1)} LU`);
  if (I < -60) problems.push('No sound found.');
  else {
    if (Math.abs(I - TI) > 1.5) problems.push(`${I > TI ? 'Too loud' : 'Too quiet'} by ${Math.abs(I - TI).toFixed(1)} dB. The platform will turn it ${I > TI ? 'down, squashing the peaks' : 'up only a little, or not at all'}. Run the mix again with --for ${plat}.`);
    if (P > TP) problems.push(`Peaks reach ${P.toFixed(1)} dBTP: they may crackle after upload. Keep them under ${TP}.`);
    if (L > 15 && plat !== 'cinema') problems.push(`Range ${L.toFixed(1)} LU: quiet parts will be lost on a phone speaker. Compress the voice or lift the quiet parts.`);
    // a loudness range is read over 3 s windows: under about 10 s of sound it says 0 to 1 LU whatever the mix does, so it is not judged there
    const dur = (x => x ? x[1] * 3600 + x[2] * 60 + +x[3] : NaN)(s.match(/Duration: (\d+):(\d+):([\d.]+)/));
    if (dur < 10) console.log(`Range not judged: ${dur.toFixed(1)} s of sound is too short for a loudness range to mean anything (it needs about 10 s). Listen for a flat mix yourself.`);
    else if (L < 3) {
      const w = words(f), has = receipt(f), j = has && life(has.dir, has.r, { music: why(w.without?.music), effects: why(w.without?.effects) });
      const flat = `Range ${L.toFixed(1)} LU: flat and tiring. ` + (j ? j.bad.join(' ') : 'A steady voice reads this low too, so judge it on its layers: mix with --stems sound/stems and check that mix (node scripts/mix.mjs --check sound/mix.wav --stems sound/stems).');
      if (j && !j.bad.length) console.log(`Range ${L.toFixed(1)} LU, under 3, but not flat: ${j.good.join(', ')}. The narrator is steady, the mix is alive.`);
      else if (why(w.flat)) console.log(`Range accepted, under 3 LU, the maker says: ${why(w.flat)}. (${flat})`);
      else problems.push(flat + ' A mix flat on purpose is the maker\u2019s to say, in project.json: "thelxiepeia": {"flat": "why"}. Every other check stays on.');
    }
    if (starts[0] === 0 && ends[0] > 0.6) problems.push(`${ends[0].toFixed(1)} s of silence at the start. Vertical video must make sound from the first frame.`);
    const gaps = ends.map((e, i) => e - (starts[i] ?? e)).filter(g => g > 2.5);
    if (gaps.length) problems.push(`${gaps.length} silent gap(s) longer than 2.5 s. Fill with room tone or music, unless the silence is the point.`);
  }
  console.log(problems.length ? 'To fix:\n- ' + problems.join('\n- ') : 'No problems found. Now listen once on a phone speaker and once on headphones.');
  process.exit(problems.length ? 2 : 0);
}

const out = a._[0];
if (!a.voice && !a.music) {
  console.log('node scripts/mix.mjs --voice voice.wav [--music song.mp3] [--sfx effects.wav] [--ambience room.wav] mix.wav [--music-gain -16] [--duck 10] [--sfx-gain 0] [--stems sound/stems] [--for ' + Object.keys(TARGET).join('|') + ']\nnode scripts/mix.mjs --check film.mp4 [--for youtube]');
  process.exit(1);
}
if (!out) { console.error('Give the output file, for example mix.wav'); process.exit(1); }
for (const k of ['voice', 'music', 'sfx', 'ambience']) if (a[k]) need(a[k]);

// The stems this run will leave behind, and which of them the last run wrote (so that no file of the maker's is ever taken for one of ours).
const home = path.basename(path.dirname(path.resolve(out))) === 'sound' ? path.dirname(path.resolve(out)) : path.join(path.dirname(path.resolve(out)), 'sound');
const NAMES = { music: 'music.wav', sfx: 'effects.wav', voice: 'mixed-voice.wav', ambience: 'mixed-room.wav' };
const book = path.join(home, 'mix-stems.json');
let last = {}; try { last = JSON.parse(fs.readFileSync(book, 'utf8')) || {}; } catch {}
const ours = k => { const f = path.join(home, NAMES[k]); return !!last[k]?.sha256 && fs.existsSync(f) && sha(f) === last[k].sha256; };
const notes = [];
for (const k of Object.keys(NAMES)) if (a[k]) {
  // Mixing our own bed again would lower it twice: go back to the file it was made from.
  const stem = Object.keys(NAMES).find(n => fs.existsSync(path.join(home, NAMES[n])) && fs.realpathSync(path.join(home, NAMES[n])) === fs.realpathSync(a[k]) && ours(n));
  if (!stem) continue;
  const from = path.resolve(home, last[stem].from || '');
  if (!last[stem].from || !fs.existsSync(from)) { console.error(a[k] + ' is the part mix.mjs saved from the last mix, already lowered. Give the original file' + (last[stem].from ? ' (it was ' + from + ')' : '') + '.'); process.exit(1); }
  notes.push('used ' + from + ' for --' + k + ': ' + a[k] + ' is the part saved from the last mix');
  a[k] = from;
}

const ins = [], fc = [];
let n = 0, mix = [];
const clean = a.clean || 'normal';
if (a.voice) {
  ins.push('-i', a.voice); const v = n++;
  const chain = clean === 'off' ? 'anull' : [
    'highpass=f=80', // rumble, handling noise, air conditioning
    clean === 'normal' ? 'afftdn=nf=-25' : 'afftdn=nf=-35', // steady hiss, gently
    'deesser=i=0.4', // harsh s sounds
    'acompressor=threshold=-20dB:ratio=3:attack=8:release=180:makeup=3' // even level
  ].join(',');
  fc.push(`[${v}:a]aformat=sample_rates=48000:channel_layouts=stereo,${chain}${a.music ? ',asplit=2[vo][vk]' : '[vo]'}`);
  mix.push('[vo]');
}
if (a.music) {
  ins.push('-i', a.music); const m = n++;
  const g = a['music-gain'] ?? -16, duck = +(a.duck ?? 10);
  fc.push(`[${m}:a]aformat=sample_rates=48000:channel_layouts=stereo,volume=${g}dB,asplit=2[mu][song]`); // the song before the duck, to write down what the duck did
  if (a.voice) {
    // the music dips by about --duck dB whenever the voice speaks, and comes back in the pauses
    const ratio = Math.max(2, Math.min(20, 1 + duck / 2));
    fc.push(`[mu][vk]sidechaincompress=threshold=0.02:ratio=${ratio}:attack=25:release=450:makeup=1[md]`);
    mix.push('[md]');
  } else mix.push('[mu]');
}
for (const k of ['sfx', 'ambience']) if (a[k]) {
  ins.push('-i', a[k]); const s = n++;
  fc.push(`[${s}:a]aformat=sample_rates=48000:channel_layouts=stereo${k === 'ambience' ? ',volume=-10dB' : a['sfx-gain'] ? `,volume=${+a['sfx-gain']}dB` : ''}[${k}]`);
  mix.push(`[${k}]`);
}
// the layers as mixed, each split off just before the sum
const LAYER = { vo: 'dialogue', md: 'music', mu: 'music', sfx: 'effects', ambience: 'room' }, stemDir = typeof a.stems === 'string' ? a.stems : '', stems = [];
if (a.stems && !stemDir) { console.error('Give the folder for the stems, for example --stems sound/stems'); process.exit(1); }
if (stemDir) { fs.mkdirSync(stemDir, { recursive: true }); mix = mix.map(l => { const k = l.slice(1, -1); fc.push(`${l}asplit=2[${k}0][${k}1]`); stems.push([k, path.join(stemDir, LAYER[k] + '.wav')]); return `[${k}0]`; }); }
// Each part goes to the mix and, untouched, to a file of its own.
const keys = ['voice', 'music', 'sfx', 'ambience'].filter(k => a[k]);
mix.forEach((label, i) => fc.push(`${label}asplit=2[m${i}][s${i}]`));
mix = mix.map((label, i) => `[m${i}]`);
fc.push(`${mix.join('')}amix=inputs=${mix.length}:duration=longest:normalize=0[pre]`);

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mix-')), raw = k => path.join(tmp, k + '.f32'), pre = path.join(tmp, 'pre.wav');
process.on('exit', () => fs.rmSync(tmp, { recursive: true, force: true }));
const RAW = ['-ar', '48000', '-ac', '2', '-c:a', 'pcm_f32le', '-f', 'f32le'];
let r = ff(['-y', '-v', 'error', ...ins, '-filter_complex', fc.join(';'), '-map', '[pre]', '-ar', '48000', '-c:a', 'pcm_s24le', pre, ...keys.flatMap((k, i) => ['-map', `[s${i}]`, ...RAW, raw(k)]), ...(a.music ? ['-map', '[song]', ...RAW, raw('song')] : []), ...stems.flatMap(([k, f]) => ['-map', `[${k}1]`, '-ar', '48000', '-c:a', 'pcm_s24le', f])]);
if (r.status) { console.error(r.stderr); process.exit(1); }
const m = measure(pre);
// half a dB under the peak limit, so the AAC encode of the master does not push a peak over it; a .wav mix is a 24-bit master
r = ff(['-y', '-v', 'error', '-i', pre, '-filter_complex', `[0:a]loudnorm=I=${TI}:TP=${TP - 0.5}:LRA=11:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true,asplit=2[o][g]`, '-map', '[o]', '-ar', '48000', ...(/\.wav$/i.test(out) ? ['-c:a', 'pcm_s24le'] : []), out, '-map', '[g]', ...RAW, raw('after'), '-map', '0:a', ...RAW, raw('before')]);
if (r.status) { console.error(r.stderr); process.exit(1); }
const f = measure(out);

// loudnorm rides the level when one gain cannot reach the target, so the parts get the very same ride: its gain, read off every 10 ms from
// the mix before and after it. That way they add up to the mix that is delivered. Read in pieces: a podcast may run for hours.
const BLOCK = 480, SECOND = 48000 * 2;
const floats = (fd, at, n) => { const b = Buffer.alloc(n * 4); fs.readSync(fd, b, 0, n * 4, at * 4); return new Float32Array(b.buffer, b.byteOffset, n); };
const total = Math.floor(fs.statSync(raw('before')).size / 8) * 2, curve = [];
{
  const x = fs.openSync(raw('before')), y = fs.openSync(raw('after'));
  let g = NaN;
  for (let at = 0; at < total; at += SECOND) {
    const n = Math.min(SECOND, total - at), p = floats(x, at, n), q = floats(y, at, n);
    for (let i = 0; i < n; i += BLOCK * 2) {
      let dot = 0, own = 0;
      for (let k = i; k < Math.min(n, i + BLOCK * 2); k++) { dot += p[k] * q[k]; own += p[k] * p[k]; }
      if (own / BLOCK > 1e-10 && dot > 0) g = dot / own; // through silence the last gain holds
      curve.push(g);
    }
  }
  fs.closeSync(x); fs.closeSync(y);
  const first = curve.find(v => v > 0) || 1;
  for (let i = 0; i < curve.length && !(curve[i] > 0); i++) curve[i] = first;
}
const levels = {}; // of each part as mixed, in dB, every 100 ms, both channels together
const ridden = k => {
  levels[k] = [];
  const x = fs.openSync(raw(k)), y = fs.openSync(raw(k + '-as-mixed'), 'w');
  for (let at = 0; at < total; at += SECOND) {
    const p = floats(x, at, Math.min(SECOND, total - at));
    for (let i = 0; i < p.length; i++) {
      const c = Math.max(0, Math.min(curve.length - 1, ((at + i) >> 1) / BLOCK - 0.5)), j = Math.floor(c), w = c - j;
      p[i] *= curve[j] * (1 - w) + curve[Math.min(j + 1, curve.length - 1)] * w;
    }
    fs.writeSync(y, Buffer.from(p.buffer, p.byteOffset, p.byteLength));
    for (let i = 0; i < p.length; i += 9600) {
      let e = 0; const to = Math.min(p.length, i + 9600);
      for (let j = i; j < to; j += 2) e += ((p[j] + p[j + 1]) / 2) ** 2;
      levels[k].push(+(10 * Math.log10(e / ((to - i) / 2) + 1e-14)).toFixed(1));
    }
  }
  fs.closeSync(x); fs.closeSync(y);
  return raw(k + '-as-mixed');
};

fs.mkdirSync(home, { recursive: true });
const record = {};
for (const [k, name] of Object.entries(NAMES)) {
  const file = path.join(home, name), exists = fs.existsSync(file);
  if (exists && ours(k)) { if (!a[k]) { fs.rmSync(file); notes.push('removed ' + file + ', a part of the last mix that is not in this one'); } }
  else if (exists && a[k]) {
    let kept = path.join(home, 'original-' + name);
    for (let i = 2; fs.existsSync(kept); i++) kept = path.join(home, 'original-' + name.replace('.wav', '-' + i + '.wav'));
    const given = Object.keys(NAMES).filter(x => a[x] && fs.realpathSync(a[x]) === fs.realpathSync(file));
    fs.renameSync(file, kept);
    for (const x of given) a[x] = kept;
    notes.push('kept your own ' + file + ' as ' + kept);
  }
}
for (const k of keys) {
  const file = path.join(home, NAMES[k]);
  r = ff(['-y', '-v', 'error', '-f', 'f32le', '-ar', '48000', '-ac', '2', '-i', ridden(k), '-c:a', 'pcm_f32le', '-bitexact', file]);
  if (r.status) { console.error(r.stderr); process.exit(1); }
  record[k] = { file: NAMES[k], sha256: sha(file), from: path.relative(home, path.resolve(a[k])).replaceAll('\\', '/') };
}
// What the bed should be at every moment: the song's own level in this mix, and how far the voice ducked it (soundbed.mjs reads these).
if (a.music) {
  ridden('song');
  record.music.undipped = levels.song;
  record.music.duck = levels.song.map((v, i) => +Math.max(0, v - (levels.music[i] ?? -140)).toFixed(1));
}
fs.writeFileSync(book, JSON.stringify(record) + '\n');
console.log(`wrote ${out}: ${(+f.input_i).toFixed(1)} LUFS, peak ${(+f.input_tp).toFixed(1)} dBTP (target ${TI} / ${TP} for ${plat})`);
if (stemDir) {
  const named = file => ({ file: path.basename(file), sha256: sha(file) });
  fs.writeFileSync(path.join(stemDir, 'mix.json'), JSON.stringify({ by: 'mix.mjs', for: plat, inputs: Object.fromEntries(['voice', 'music', 'sfx', 'ambience'].filter(k => a[k]).map(k => [k, named(a[k])])),
    levels: { 'music-gain': +(a['music-gain'] ?? -16), duck: +(a.duck ?? 10), 'sfx-gain': +(a['sfx-gain'] ?? 0), clean }, stems: Object.fromEntries(stems.map(([k, file]) => [LAYER[k], named(file)])),
    mix: { ...named(out), lufs: +f.input_i, peak: +f.input_tp, range: +f.input_lra } }, null, 1));
  console.log(`Stems as mixed and the receipt: ${stemDir} (${stems.map(x => path.basename(x[1])).join(', ')}, mix.json)`);
}
console.log('saved its parts as mixed in ' + home + ': ' + keys.map(k => NAMES[k]).join(', '));
for (const x of notes) console.log(x);
console.log(`Put it on the video: node scripts/finish.mjs picture.mp4 film.mp4 --audio ${out}   Then check: node scripts/mix.mjs --check film.mp4 --for ${plat}`);
