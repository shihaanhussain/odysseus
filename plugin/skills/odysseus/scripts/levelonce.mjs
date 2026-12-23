#!/usr/bin/env node
// One level pass for the sound of a film. The gain is found by measuring only (nothing is written while it searches), then the
// caller applies it in the one encode that makes the file. Before this the long-form route levelled a voice up to five times over
// (one loudness pass in light mode, then up to four more encodes) and each pass thinned it a little more (audit of 15 Dec, G3).
//   import { levelFilter, lufs } from './levelonce.mjs'
//   levelFilter(file, { target: -14, pre: 'apad=whole_dur=12.3' })  ->  { af, gain, lufs, was, tries }   af goes in the caller's -af
//   node scripts/levelonce.mjs <file> [--target -14]   prints what the file measures and the filter that brings it to the target
//   node scripts/levelonce.mjs test
import './oops.js'; // plain-English errors
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// the limiter holds sample peaks at -2.5 dB, which leaves the encoded file's true peak under -1 (at -1.5 a real voice came out at
// -0.9 dBTP after the AAC encode and failed delivery, 21 Dec); it takes a little loudness off, which is why the gain is searched and not just worked out
export const LIMIT = 'alimiter=limit=0.75:attack=2:release=60:level=disabled', TARGET = -14, TOL = 0.5;
// integrated loudness of a file's first sound stream, through an optional filter chain; -70 when there is no sound to measure
export function lufs(file, af = '') {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-nostdin', '-i', file, '-map', '0:a:0', '-af', (af ? af + ',' : '') + 'ebur128', '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 1 << 28 });
  if (r.error) throw Error('ffmpeg is needed to measure the sound level: ' + r.error.message);
  return +(((r.stderr || '').match(/I:\s+(-?[\d.]+) LUFS/g) || ['I: -70']).pop().split(/\s+/)[1]);
}
// the one filter that brings the file to the target: a gain and the limiter. `pre` is whatever the caller's chain does first
// (padding to the picture's length); it is measured with it but not returned, so the caller writes it once.
export function levelFilter(file, { target = TARGET, pre = '', tol = TOL } = {}) {
  const chain = g => `volume=${g.toFixed(2)}dB,${LIMIT}`, p = pre ? pre + ',' : '';
  const was = lufs(file, pre); if (was <= -69) throw Error('No sound to level in ' + file + ' (it measures silent)');
  // each try: measure with this gain; the next gain comes from how much the last change really moved the level (the limiter eats part of it)
  let gain = target - was, got = was, tries = 0, lastG = 0, lastM = was;
  while (tries < 6) { got = lufs(file, p + chain(gain)); tries++; if (Math.abs(got - target) <= tol / 2) break;
    const moved = Math.min(1, Math.max(0.25, (got - lastM) / ((gain - lastG) || 1))); lastG = gain; lastM = got; gain += Math.min(6, Math.max(-6, (target - got) / moved)); }
  return { af: chain(gain), gain: +gain.toFixed(2), lufs: got, was, tries, ok: Math.abs(got - target) <= tol };
}

// ---- the finished mix, carried onward (guides/master.md)
//   level(file, I, TP)   the ffmpeg -af for a file on its way out: none when it is already at the target (a mix from mix.mjs is), so its
//                        range is never touched again; otherwise two-pass loudnorm, one plain gain where the peaks allow it.
//   carries(mix, film)   does the film carry this mix? The share of 50 ms steps, in percent, more than 3 dB away from the mix once a plain
//                        difference in level is taken off, at the best offset within half a second. Speech, music and room all count.
const ff = (args, opt = {}) => spawnSync('ffmpeg', ['-nostdin', '-hide_banner', '-nostats', ...args], { encoding: 'utf8', maxBuffer: 1 << 30, ...opt });
export function level(file, I = -14, TP = -1) {
  const m = (ff(['-i', file, '-map', '0:a:0?', '-af', `loudnorm=I=${I}:TP=${TP}:LRA=11:print_format=json`, '-f', 'null', '-']).stderr || '').match(/\{[^{}]*"input_i"[^{}]*\}/);
  if (!m) return []; // no sound track
  const s = JSON.parse(m[0]), i = +s.input_i, tp = +s.input_tp;
  if (!Number.isFinite(i) || (Math.abs(i - I) <= 0.5 && tp <= TP + 0.05)) return []; // nothing to hear, or already levelled
  // half a dB of air for the AAC encode, and room for the film's own range, so the plain gain is not turned into a squash
  return ['-af', `loudnorm=I=${I}:TP=${TP - 0.5}:LRA=${Math.min(50, Math.max(11, Math.ceil(+s.input_lra)))}:measured_I=${s.input_i}:measured_TP=${s.input_tp}:measured_LRA=${s.input_lra}:measured_thresh=${s.input_thresh}:offset=${s.target_offset}:linear=true`];
}

const SR = 8000, HOP = 80, WIN = 400; // 10 ms steps, 50 ms windows
const envelope = file => {
  const raw = ff(['-v', 'error', '-i', file, '-map', '0:a:0', '-af', 'aresample=async=1:first_pts=0', '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { encoding: 'buffer' }).stdout;
  const n = raw.length >> 2, sum = new Float64Array(n + 1), out = [];
  for (let i = 0; i < n; i++) sum[i + 1] = sum[i] + raw.readFloatLE(i * 4) ** 2;
  for (let i = 0; i + WIN <= n; i += HOP) out.push(Math.max(-60, 10 * Math.log10((sum[i + WIN] - sum[i]) / WIN + 1e-12)));
  return out;
};
export function carries(mix, film) {
  const A = envelope(mix), B = envelope(film);
  let best = 100;
  for (let lag = -50; lag <= 50; lag++) {
    const d = [];
    for (let i = 0; i < B.length; i += 5) d.push(B[i] - (A[i + lag] ?? -60)); // past the end of the mix there is only silence to match
    if (!d.length) return 100;
    const mid = [...d].sort((a, b) => a - b)[d.length >> 1];
    best = Math.min(best, d.filter(x => Math.abs(x - mid) > 3).length / d.length * 100);
  }
  return Math.round(best);
}

// run as a command, not imported (an import under node -e has a non-path in argv[1])
const MAIN = (() => { try { return fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url)); } catch { return false; } })();
if (MAIN) {
  const v = process.argv.slice(2);
  if (v[0] === 'test') {
    const fail = [], ok = (c, m) => { if (!c) fail.push(m) }, d = fs.mkdtempSync(path.join(os.tmpdir(), 'levelonce test '));
    const ff = (...a) => { const r = spawnSync('ffmpeg', ['-hide_banner', '-v', 'error', '-y', ...a], { encoding: 'utf8' }); if (r.status) throw Error(r.stderr) };
    try {
      // a voice-like sound: bursts with gaps and tall peaks, far too quiet (the case a plain gain overshoots and a limiter undershoots)
      const quiet = path.join(d, 'quiet.wav'), out = path.join(d, 'out.m4a');
      ff('-f', 'lavfi', '-i', "aevalsrc='0.02*sin(2*PI*(180+40*sin(3*t))*t)*(0.4+0.6*gt(sin(2*PI*1.7*t),0))*(1+4*gt(sin(2*PI*0.9*t),0.97))':s=48000:d=12", quiet);
      const before = lufs(quiet), L = levelFilter(quiet);
      ok(before < -25, 'the test sound starts far too quiet: ' + before);
      ok(L.ok && /^volume=-?[\d.]+dB,alimiter=/.test(L.af), 'the filter is one gain and one limiter, and its measured result is on target: ' + JSON.stringify(L));
      ff('-i', quiet, '-af', L.af, '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', out);
      const after = lufs(out); ok(Math.abs(after + 14) <= 0.5, `one encode with that filter lands within 0.5 of -14: ${after}`);
      const tp = +(((spawnSync('ffmpeg', ['-hide_banner', '-nostdin', '-i', out, '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 1 << 28 }).stderr || '').match(/Peak:\s+(-?[\d.]+) dBFS/g) || ['Peak: 9 dBFS']).pop().split(/\s+/)[1]);
      ok(tp <= -1, `the encoded file's true peak stays under -1 dB (a real voice came out at -0.9 with the limiter at -1.5): ${tp}`);
      // the good piece: a file already on target gets a gain near nothing
      const again = levelFilter(out); ok(Math.abs(again.gain) <= 0.6, 'a file already at the level is left almost untouched: gain ' + again.gain);
      // padding to the picture is measured with it, and written once by the caller
      const P = levelFilter(quiet, { pre: 'apad=whole_dur=14' }); ok(!/apad/.test(P.af) && P.ok, 'the caller\'s padding is not repeated in the filter');
      // silence is said, not levelled into noise
      const sil = path.join(d, 'sil.wav'); ff('-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=mono', '-t', '3', sil);
      let e = ''; try { levelFilter(sil) } catch (x) { e = x.message } ok(/silent/.test(e), 'a silent file is refused, not turned up: ' + e);
    } finally { fs.rmSync(d, { recursive: true, force: true }) }
    if (fail.length) { console.log('levelonce self-test: FAILED\n' + fail.join('\n')); process.exit(2) }
    console.log('levelonce self-test: ok (the gain found by measuring, one encode on target, a levelled file left alone, silence refused)');
  } else if (v[0]) {
    const t = v.indexOf('--target'), L = levelFilter(v[0], { target: t > 0 ? +v[t + 1] : TARGET });
    console.log(`${path.basename(v[0])} measures ${L.was} LUFS. One pass to ${t > 0 ? +v[t + 1] : TARGET}: -af "${L.af}" (measured ${L.lufs} with it, found in ${L.tries} measurements).`);
  } else { console.error('node scripts/levelonce.mjs <file> [--target -14] | test'); process.exit(1) }
}
