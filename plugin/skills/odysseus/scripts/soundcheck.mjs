// The sound of a finished film, measured, not judged by ear: is it mastered, does the bed sit right, is there air under every shot,
// do effects land often enough, and does anything clip.
//   node scripts/soundcheck.mjs film.mp4 [--voice | --no-voice] [--words film.mp4.transcript.json] [--for youtube|reels|tiktok|podcast]
//                                       [--json out.json] [--silent-ok]
//   With a voice (default when a transcript with words is found): the music and effects are BLENDED under it. Measured in the gaps
//     between words (where only the bed plays) against the words themselves: the bed sits 12 to 26 dB under the voice. Closer and it
//     fights the words; further and it has dropped out.
//   Without a voice (--no-voice): the music and effects LEAD. The bed must carry the master loudness itself, and never sag more
//     than 10 LU below it for over 2 s.
//   Always: integrated loudness within 1 LU of the platform target, true peak at or under its limit, no sample at full scale,
//     no digital silence (under -60 dBFS for over 0.25 s: add room tone or air), sound hits (effects, accents) at least 4 per 10 s.
//   node scripts/soundcheck.mjs --effects effects.wav --against voice.wav      each effect's peak against this voice, before the mix:
//     refused at over 1.5 dB above the voice (it shouts) or over 22 dB below it (nobody hears it). Aim: clicks and foley 14 under,
//     whooshes 12 under, impacts 8 under, one joke hit 3 under. Levels from kurbaitaev/ghost-editor (MIT).
// Exit 2 on any failure, a file with no sound track included (--silent-ok: silent on purpose, exit 0). Exit 1: no file. Needs ffmpeg.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs'; import { sound } from './framestream.mjs';

const argv = process.argv.slice(2);
const file = argv.find(a => !a.startsWith('--') && argv[argv.indexOf(a) - 1] !== '--words' && argv[argv.indexOf(a) - 1] !== '--for' && argv[argv.indexOf(a) - 1] !== '--json');
const opt = k => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : undefined; };
if (opt('effects')) {
  const fx = opt('effects'), vo = opt('against'); if (!vo || !fs.existsSync(fx) || !fs.existsSync(vo)) { console.error('node scripts/soundcheck.mjs --effects effects.wav --against voice.wav (the effects track alone, and the voice alone)'); process.exit(1); }
  const peaks = f => { const r = spawnSync('ffmpeg', ['-v', 'error', '-i', f, '-vn', '-ac', '1', '-ar', '16000', '-f', 'f32le', '-'], { maxBuffer: 1 << 30 }); const n = r.stdout.length >> 2, out = []; for (let i = 0; i + 800 <= n; i += 800) { let m = 0; for (let k = 0; k < 800; k++) m = Math.max(m, Math.abs(r.stdout.readFloatLE((i + k) * 4))); out.push(20 * Math.log10(m + 1e-6)); } return out; }; // 50 ms steps
  const v = peaks(vo).filter(x => x > -45).sort((a, b) => a - b), e = peaks(fx); if (v.length < 10) { console.error(`No voice heard in ${vo}`); process.exit(1); }
  const voice = v[Math.floor(v.length * 0.95)], hits = []; let on = null;
  e.forEach((x, i) => { if (x > -60) { if (!on || x > on.last + 12) hits.push(on = { t: i * 0.05, peak: x }); on.peak = Math.max(on.peak, x); on.last = x; } else on = null; }); // a new effect: sound after silence, or a jump of 12 dB
  const rows = hits.map(h => ({ t: h.t, d: h.peak - voice })), bad = rows.filter(h => h.d > 1.5 || h.d < -22);
  bad.forEach(h => console.log(`REFUSED ${h.t.toFixed(2)} s: ${h.d > 0 ? h.d.toFixed(1) + ' dB over the voice: turn it down' : (-h.d).toFixed(1) + ' dB under the voice: nobody will hear it'}`));
  const s = rows.map(h => h.d).sort((a, b) => a - b); console.log(`${rows.length} effects against a voice peaking at ${voice.toFixed(1)} dB${rows.length ? `: from ${s[0].toFixed(0)} to ${s.at(-1).toFixed(0)} dB of it, middle ${s[s.length >> 1].toFixed(0)}` : ''}. ${bad.length} to fix.`); process.exit(bad.length || !rows.length ? 2 : 0);
}
if (!file || !fs.existsSync(file)) { console.error('Usage: node scripts/soundcheck.mjs film.mp4 [--voice|--no-voice] [--words transcript.json] [--for youtube]'); process.exit(1); }
const TARGET = { youtube: [-14, -1], reels: [-14, -1], tiktok: [-14, -1], shorts: [-14, -1], podcast: [-16, -1], broadcast: [-23, -1] }[opt('for') || 'youtube'] || [-14, -1];

// 1. loudness: integrated, range, true peak, and momentary loudness every 100 ms
const eb = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-vn', '-af', 'ebur128=peak=true:framelog=verbose', '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 1 << 28 });
const log = eb.stderr || '';
if (!/Stream.*Audio/.test(log)) { if (argv.includes('--silent-ok')) { console.log(`${file}: no sound track, silent on purpose (--silent-ok).`); process.exit(0); } console.log(`${file}: no sound track. FAIL: a film with no sound is not passed; pass --silent-ok only when it is silent on purpose.`); process.exit(2); }
const sum = log.slice(log.lastIndexOf('Summary:'));
const num = re => { const m = sum.match(re); return m ? +m[1] : NaN; };
const I = num(/I:\s+(-?[\d.]+) LUFS/), LRA = num(/LRA:\s+(-?[\d.]+) LU/), TP = num(/Peak:\s+(-?[\d.]+) dBFS/);
const mom = [];
for (const m of log.matchAll(/t:\s*([\d.]+)\s+TARGET:[^M]*M:\s*(-?[\d.]+|-inf)/g)) mom.push([+m[1], m[2] === '-inf' ? -120 : +m[2]]);

// the word times, wanted before the samples go by
let words = null; const wf = opt('words') || (fs.existsSync(file + '.transcript.json') ? file + '.transcript.json' : null);
// word times: transcript.mjs JSON ({words:[{start,end}]}), whisper-style [{start,end}], or a words.js (window.WORDS=[{w,s,e}])
if (wf) { try { const t = fs.readFileSync(wf, 'utf8'); const j = JSON.parse(t.slice(t.search(/[[{]/)).replace(/;s*$/, '')); words = (j.words || j.WORDS || j).map(w => [+(w.start ?? w.s), +(w.end ?? w.e)]).filter(([a, b]) => isFinite(a) && isFinite(b)); } catch { words = null; } }
// 2. samples (mono, 8 kHz is enough for level, silence and hits) for silence, clipping and onsets, read in blocks to the last one
const SR = 8000, hop = 400, env = [];   // 50 ms
// level in 25 ms steps straight from the samples: a word's loudest part, a gap's quietest middle. Each stretch is measured as it goes by
const STEP = Math.floor(0.025 * SR), stretches = [];
for (const [i, [a, b]] of (words || []).entries()) { stretches.push({ a, b, word: true }); if (i) { const g0 = words[i - 1][1] + 0.06, g1 = a - 0.06; if (g1 - g0 >= 0.1) stretches.push({ a: g0, b: g1 }); } }
for (const s of stretches) { s.steps = 0; for (let t = s.a; t + 0.025 <= s.b; t += 0.025) s.steps++; s.k = 0; s.e = 0; s.n = 0; } stretches.sort((x, y) => x.a - y.a);
let total = 0, acc = 0, open = [], nx = 0;
for await (const [n0, x] of sound(file, { rate: SR, af: 'aresample=async=1:first_pts=0' })) {
  for (let i = 0; i < x.length; i++) { acc += x[i] * x[i]; if ((n0 + i + 1) % hop === 0) { env.push(10 * Math.log10(acc / hop + 1e-12)); acc = 0; } }
  while (nx < stretches.length && stretches[nx].a * SR < n0 + x.length) open.push(stretches[nx++]);
  for (const s of open) while (s.k < s.steps) {
    let i = Math.floor((s.a + s.k * 0.025) * SR) + s.n; for (; s.n < STEP && i < n0 + x.length; s.n++, i++) { const v = i >= n0 ? x[i - n0] : 0; s.e += v * v; } if (s.n < STEP) break;
    const lv = 10 * Math.log10(s.e / STEP + 1e-12); s.best = s.best === undefined ? lv : s.word ? Math.max(s.best, lv) : Math.min(s.best, lv); s.k++; s.n = 0; s.e = 0; }
  open = open.filter(s => s.k < s.steps); total = n0 + x.length;
}
const dur = total / SR; let clipped = 0; for await (const [, x] of sound(file, { rate: 0, channels: 0, af: 'aresample=async=1:first_pts=0,aformat=sample_fmts=s16' })) for (const v of x) if (v >= 32766 / 32768 || v <= -32767 / 32768) clipped++;
let run = 0, worstSilence = 0, silenceAt = 0;
env.forEach((v, i) => { if (v < -60) { run++; if (run > worstSilence) { worstSilence = run; silenceAt = (i - run + 1) * hop / SR; } } else run = 0; });
worstSilence *= hop / SR;
// hits: a rise of 8 dB over the last 150 ms, at least 250 ms apart, loud enough to hear
const hits = []; for (let i = 3; i < env.length; i++) { const before = Math.max(env[i - 3], env[i - 2], env[i - 1]); if (env[i] > -45 && env[i] - before >= 8 && (!hits.length || i * hop / SR - hits.at(-1) >= 0.25)) hits.push(i * hop / SR); }
const hitsPer10 = hits.length / dur * 10;

// 3. the bed against the voice: momentary loudness inside words versus inside the gaps between words
const voiced = argv.includes('--no-voice') ? false : argv.includes('--voice') || !!(words && words.length);
const res = [];
const add = (name, ok, val, want) => res.push({ name, ok, val, want });
add('integrated loudness LUFS', Math.abs(I - TARGET[0]) <= 1, I, `${TARGET[0]} ± 1`);
add('true peak dBTP', TP <= TARGET[1], TP, `<= ${TARGET[1]}`);
add('samples at full scale', clipped === 0, clipped, '0');
add('longest digital silence s', worstSilence <= 0.25, +worstSilence.toFixed(2), `<= 0.25 (room tone or air under every shot)${worstSilence > 0.25 ? `, at ${silenceAt.toFixed(1)} s` : ''}`);
add('sound hits per 10 s', hitsPer10 >= 4, +hitsPer10.toFixed(1), '>= 4 (about 8 in a busy cartoon)');
const at = t => { let lo = 0, hi = mom.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (mom[m][0] < t) lo = m + 1; else hi = m; } return mom[lo]?.[1] ?? -120; };
if (voiced) {
  if (!words || words.length < 5) add('bed under the voice dB', false, null, 'needs word times: run transcript.mjs film.mp4 script.txt first, or pass --words');
  else {
    const inWord = stretches.filter(s => s.word && s.best !== undefined).map(s => s.best), inGap = stretches.filter(s => !s.word && s.best !== undefined).map(s => s.best);
    const med = a => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
    if (inGap.length < 3) add('bed under the voice dB', true, null, 'too few gaps between words to measure (the bed is never alone)');
    else { const d = med(inWord) - med(inGap); add('bed under the voice dB', d >= 12 && d <= 26, +d.toFixed(1), '12 to 26 (blended: heard, never fighting the words)'); }
  }
} else {
  let sag = 0, worst = 0; for (const [, v] of mom) { if (v < I - 10) { sag += 0.1; worst = Math.max(worst, sag); } else sag = 0; }
  add('longest sag below the master s', worst <= 2, +worst.toFixed(1), '<= 2 (no voice: the music and effects lead)');
}
console.log(`${file}: ${dur.toFixed(1)} s, ${voiced ? 'with a voice: the bed is blended under it' : 'no voice: the bed leads'}. Loudness range ${LRA} LU.`);
let fails = 0;
for (const r of res) { if (!r.ok) fails++; console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name.padEnd(30)} ${String(r.val ?? '-').padStart(7)}   (target ${r.want})`); }
if (fails) console.log('\nFix: master with mix.mjs (loudness and peaks), lay room tone or air under every shot, add the small sounds the picture shows (footsteps, cloth, doors, set-downs) and an accent on each move; with a voice, keep the bed 12 to 26 dB down.');
if (opt('json')) fs.writeFileSync(opt('json'), JSON.stringify({ file, voiced, I, TP, LRA, hits: hits.map(h => +h.toFixed(2)), results: res }, null, 1));
process.exit(fails ? 2 : 0);
