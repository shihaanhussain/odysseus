// The sound of a finished film, measured, not judged by ear: is it mastered, does the bed sit right, is there air under every shot,
// do effects land often enough, and does anything clip.
//   node scripts/soundcheck.mjs film.mp4 [--voice | --no-voice] [--words film.mp4.transcript.json] [--for youtube|reels|tiktok|podcast]
//                                       [--json out.json] [--silent-ok] [--pauses "12.3-13.4=music drop before 'gone'"]
//   With a voice (default when a transcript with words is found): the music and effects are BLENDED under it. Measured in the gaps
//     between words (where only the bed plays) against the words themselves: the bed sits 12 to 26 dB under the voice. Closer and it
//     fights the words; further and it has dropped out.
//   Without a voice (--no-voice): the music and effects LEAD. The bed must carry the master loudness itself, and never sag more
//     than 10 LU below it for over 2 s.
//   Always: integrated loudness within 1 LU of the platform target, true peak at or under its limit, no sample at full scale,
//     no digital silence (under -60 dBFS for over 0.25 s: add room tone or air), sound hits (effects, accents) at least 4 per 10 s,
//     no pause (the mix under -40 dB) over 0.3 s unless it is a planned pause in --pauses (a planned.mjs list: what it is for),
//     at most 2 s, with room tone under it (middle -60 dB or louder, no 50 ms under -70): dead air fails even when planned.
//     --talk (talking or filmed footage, passed by the watchdog for those pipelines): a natural pause of up to 1 s with room tone
//     passes unlisted, as tighten.mjs keeps sentence-end pauses; dead air still fails.
//   node scripts/soundcheck.mjs --effects effects.wav --against voice.wav      each effect's peak against this voice, before the mix:
//     refused at over 1.5 dB above the voice (it shouts) or over 22 dB below it (nobody hears it). Aim: clicks and foley 14 under,
//     whooshes 12 under, impacts 8 under, one joke hit 3 under. Levels from kurbaitaev/ghost-editor (MIT).
// Exit 2 on any failure, a file with no sound track included (--silent-ok: silent on purpose, exit 0). Exit 1: no file. Needs ffmpeg.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { readPlanned, plannedFor } from './planned.mjs';

const argv = process.argv.slice(2);
const file = argv.find(a => !a.startsWith('--') && argv[argv.indexOf(a) - 1] !== '--words' && argv[argv.indexOf(a) - 1] !== '--for' && argv[argv.indexOf(a) - 1] !== '--json' && argv[argv.indexOf(a) - 1] !== '--pauses');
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

// 2. raw samples (mono, 8 kHz is enough for level, silence and hits) for silence, clipping and onsets
const raw = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-vn', '-af', 'aresample=async=1:first_pts=0', '-ac', '1', '-ar', '8000', '-f', 'f32le', '-'], { maxBuffer: 1 << 30 }).stdout;
const S = new Float32Array(raw.buffer, raw.byteOffset, Math.floor(raw.length / 4)), SR = 8000, dur = S.length / SR;
const full = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-vn', '-af', 'aresample=async=1:first_pts=0', '-f', 's16le', '-'], { maxBuffer: 1 << 30 }).stdout;
let clipped = 0; for (let i = 0; i + 1 < full.length; i += 2) { const v = full.readInt16LE(i); if (v >= 32766 || v <= -32767) clipped++; }
const hop = 400;   // 50 ms
const env = []; for (let i = 0; i + hop <= S.length; i += hop) { let s = 0; for (let k = 0; k < hop; k++) s += S[i + k] * S[i + k]; env.push(10 * Math.log10(s / hop + 1e-12)); }
let run = 0, worstSilence = 0, silenceAt = 0;
env.forEach((v, i) => { if (v < -60) { run++; if (run > worstSilence) { worstSilence = run; silenceAt = (i - run + 1) * hop / SR; } } else run = 0; });
worstSilence *= hop / SR;
// hits: a rise of 8 dB over the last 150 ms, at least 250 ms apart, loud enough to hear
const hits = []; for (let i = 3; i < env.length; i++) { const before = Math.max(env[i - 3], env[i - 2], env[i - 1]); if (env[i] > -45 && env[i] - before >= 8 && (!hits.length || i * hop / SR - hits.at(-1) >= 0.25)) hits.push(i * hop / SR); }
const hitsPer10 = hits.length / dur * 10;

// 3. the bed against the voice: momentary loudness inside words versus inside the gaps between words
let words = null; const wf = opt('words') || (fs.existsSync(file + '.transcript.json') ? file + '.transcript.json' : null);
// word times: transcript.mjs JSON ({words:[{start,end}]}), whisper-style [{start,end}], or a words.js (window.WORDS=[{w,s,e}])
if (wf) { try { const t = fs.readFileSync(wf, 'utf8'); const j = JSON.parse(t.slice(t.search(/[[{]/)).replace(/;s*$/, '')); words = (j.words || j.WORDS || j).map(w => [+(w.start ?? w.s), +(w.end ?? w.e)]).filter(([a, b]) => isFinite(a) && isFinite(b)); } catch { words = null; } }
const voiced = argv.includes('--no-voice') ? false : argv.includes('--voice') || !!(words && words.length);
const res = [];
const add = (name, ok, val, want) => res.push({ name, ok, val, want });
add('integrated loudness LUFS', Math.abs(I - TARGET[0]) <= 1, I, `${TARGET[0]} ± 1`);
add('true peak dBTP', TP <= TARGET[1], TP, `<= ${TARGET[1]}`);
add('samples at full scale', clipped === 0, clipped, '0');
add('longest digital silence s', worstSilence <= 0.25, +worstSilence.toFixed(2), `<= 0.25 (room tone or air under every shot)${worstSilence > 0.25 ? `, at ${silenceAt.toFixed(1)} s` : ''}`);
// pauses: the mix under -40 dB for over 0.3 s is an awkward pause (guides/audit.md). A planned pause (the music drops for
// 0.5 to 1.5 s before a big line) passes only when it is listed with what it is for AND room tone stays under it: its middle 50 ms step
// at -60 dB or louder and none under -70. Dead air (digital silence) fails even when planned. The line is -40 dB or 26 LU under the
// mix's own loudness, whichever is lower, so a bed held under a quiet (broadcast) mix is no pause; a fade in the first or last
// 0.5 s is the head and tail, not a pause.
let planned = []; try { planned = readPlanned(opt('pauses')); } catch (e) { console.error(e.message); process.exit(1); }
const GAP = Math.min(-40, (Number.isFinite(I) ? I : -14) - 26), pauses = []; { let s = -1; env.forEach((v, i) => { if (v < GAP) { if (s < 0) s = i; } else { if (s >= 0 && (i - s) * hop / SR > 0.3) pauses.push([s, i]); s = -1; } }); if (s >= 0 && (env.length - s) * hop / SR > 0.3) pauses.push([s, env.length]); }
for (let k = pauses.length - 1; k >= 0; k--) { const [a, b] = pauses[k]; if (b * hop / SR <= 0.5 || a * hop / SR >= dur - 0.5) pauses.splice(k, 1); } // the head and the tail
const pauseBad = [], pauseOk = [];
for (const [a, b] of pauses) {
  const t0 = a * hop / SR, t1 = b * hop / SR, len = t1 - t0, p = plannedFor(planned, t0, t1, 0.1), lv_ = env.slice(a, b).sort((x, y) => x - y), floor = lv_[lv_.length >> 1], low = lv_[0], at_ = `${t0.toFixed(2)}-${t1.toFixed(2)} s`;
  if (!p && argv.includes('--talk') && len <= 1 && floor >= -60 && low >= -70) pauseOk.push(`${at_} (a natural pause in talking footage, room tone at ${floor.toFixed(0)} dB: tighten.mjs judges these)`);
  else if (!p) pauseBad.push(`${at_}: ${len.toFixed(2)} s of near silence, not a planned pause (list it with --pauses "${t0.toFixed(1)}-${t1.toFixed(1)}=music drop before <the line>", with room tone under it, or close the gap)`);
  else if (floor < -60 || low < -70) pauseBad.push(`${at_}: planned (${p.why}) but dead air under it (middle ${floor.toFixed(0)} dB, lowest ${low.toFixed(0)} dB): lay room tone under the drop`);
  else if (len > 2) pauseBad.push(`${at_}: planned (${p.why}) but ${len.toFixed(1)} s long: a planned pause is 0.5 to 1.5 s`);
  else pauseOk.push(`${at_} (${p.why}, room tone at ${floor.toFixed(0)} dB)`);
}
add('unplanned or dead pauses over 0.3 s', !pauseBad.length, pauseBad.length, `0${pauseOk.length ? `; ${pauseOk.length} kept, room tone under each` : ''}`);
add('sound hits per 10 s', hitsPer10 >= 4, +hitsPer10.toFixed(1), '>= 4 (about 8 in a busy cartoon)');
const at = t => { let lo = 0, hi = mom.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (mom[m][0] < t) lo = m + 1; else hi = m; } return mom[lo]?.[1] ?? -120; };
if (voiced) {
  if (!words || words.length < 5) add('bed under the voice dB', false, null, 'needs word times: run transcript.mjs film.mp4 script.txt first, or pass --words');
  else {
    // level in 25 ms steps straight from the samples: a word's loudest part against the quietest middle of each gap
    const lv = (t0, t1) => { const out = []; for (let t = t0; t + 0.025 <= t1; t += 0.025) { const i0 = Math.floor(t * SR), n = Math.floor(0.025 * SR); let e = 0; for (let k = 0; k < n; k++) e += (S[i0 + k] || 0) ** 2; out.push(10 * Math.log10(e / n + 1e-12)); } return out; };
    const inWord = [], inGap = [];
    words.forEach(([a, b]) => { const l = lv(a, b); if (l.length) inWord.push(Math.max(...l)); });
    for (let i = 1; i < words.length; i++) { const g0 = words[i - 1][1] + 0.06, g1 = words[i][0] - 0.06; if (g1 - g0 >= 0.1) { const l = lv(g0, g1); if (l.length) inGap.push(Math.min(...l)); } }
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
for (const l of pauseBad.slice(0, 12)) console.log(`  pause ${l}`); for (const l of pauseOk) console.log(`  pause kept ${l}`);
if (fails) console.log('\nFix: master with mix.mjs (loudness and peaks), lay room tone or air under every shot, add the small sounds the picture shows (footsteps, cloth, doors, set-downs) and an accent on each move; with a voice, keep the bed 12 to 26 dB down.');
if (opt('json')) fs.writeFileSync(opt('json'), JSON.stringify({ file, voiced, I, TP, LRA, hits: hits.map(h => +h.toFixed(2)), results: res }, null, 1));
process.exit(fails ? 2 : 0);
