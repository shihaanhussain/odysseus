// node scripts/voicestuck.mjs voice.wav [from] [to]     node scripts/voicestuck.mjs test
// Finds a "frozen" voice (the same spectrum held while loud, a stuck or buzzing syllable) and stutters (an 80 to 250 ms slice that
// repeats right after itself). It points, it does not judge: a held vowel in a clean take looks the same in these numbers (its own test
// shows it), so nothing is refused on it alone. Listen at each time it names. The sound is read in blocks, to its last sample.
import './skillpin.mjs'; // an old installed copy says so, and its checks stop
import { ffmpegHas } from './drawtext.mjs';
import './oops.js'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url'; import { sound } from './framestream.mjs';
const SR = 16000, H = 160, N = 512, NB = 48, M = N / 2, KEEP = 64; // 10 ms hop, 32 ms window, 48 log bands
const bands = Array.from({ length: NB }, (_, i) => [Math.floor(2 * Math.pow(128, i / NB)), Math.min(M, Math.floor(2 * Math.pow(128, (i + 1) / NB)) + 1)]);
const hann = Array.from({ length: M }, (_, j) => 0.5 - 0.5 * Math.cos(2 * Math.PI * 2 * j / N)), cs = Array.from({ length: M / 2 }, (_, i) => Math.cos(2 * Math.PI * i / M)), sn = Array.from({ length: M / 2 }, (_, i) => -Math.sin(2 * Math.PI * i / M));
const turn = Array.from({ length: M }, (_, i) => { let r = 0; for (let b = 1; b < M; b <<= 1) r = r << 1 | (i & b ? 1 : 0); return r });
function spectrum(x) { // 48 log bands of one window
  const re = new Float64Array(M), im = new Float64Array(M); for (let j = 0; j < M; j++) re[turn[j]] = x[2 * j] * hann[j];
  for (let L = 2; L <= M; L <<= 1) for (let i = 0, s = M / L; i < M; i += L) for (let k = 0; k < L / 2; k++) { const a = i + k, b = a + L / 2, u = re[b] * cs[k * s] - im[b] * sn[k * s], v = re[b] * sn[k * s] + im[b] * cs[k * s]; re[b] = re[a] - u; im[b] = im[a] - v; re[a] += u; im[a] += v }
  const v = new Float32Array(NB); for (let b = 0; b < NB; b++) { let m = 0; for (let k = bands[b][0]; k < bands[b][1]; k++) m += Math.hypot(re[k], im[k]); v[b] = Math.log(1e-6 + m) } return v;
}
const cor = (p, q) => { let mp = 0, mq = 0; for (let i = 0; i < NB; i++) { mp += p[i]; mq += q[i]; } mp /= NB; mq /= NB; let sxy = 0, sxx = 0, syy = 0; for (let i = 0; i < NB; i++) { const u = p[i] - mp, w = q[i] - mq; sxy += u * w; sxx += u * u; syy += w * w; } return sxy / Math.sqrt(sxx * syy + 1e-12); };
async function* windows(file) { let buf = new Float32Array(0), at = 0, k = 0; for await (const [, x] of sound(file, { rate: SR })) { const b = new Float32Array(buf.length + x.length); b.set(buf); b.set(x, buf.length); let s = k * H - at; for (; s + N < b.length; s += H, k++) yield [k, b.subarray(s, s + N)]; buf = b.slice(s); at += s } }
const power = w => { let e = 0; for (let i = 0; i < N; i++) e += w[i] * w[i]; return Math.sqrt(e / N) };
export async function stuck(file, a = 0, b = 1e9) {
  const inside = t => !(t < a - 1 || t > b + 1); let peak = 0, last = 0; for await (const [k, w] of windows(file)) { last = k * H / SR; if (inside(last)) peak = Math.max(peak, power(w)) } // how loud the voice gets, first
  const ring = new Array(KEEP).fill(null), fr = i => ring[i % KEEP], next = new Map([8, 12, 18, 25].map(L => [L, 0])), out = []; let run = 0, st = 0;
  const frozen = () => { if (run >= 15 && st >= a && st <= b) out.push([st, `FROZEN  ${st.toFixed(2)} s for ${run * 10} ms`]); run = 0 };
  for await (const [k, w] of windows(file)) {
    const t = k * H / SR; ring[k % KEEP] = inside(t) ? { t, e: power(w), v: spectrum(w) } : null;
    // frozen: >= 15 frames (150 ms) in a row, loud, each frame almost the same as the one before
    const p = k ? fr(k - 1) : null, q = fr(k), same = p && q && q.e > peak * 0.12 && Math.abs(q.e - p.e) < 0.15 * p.e && cor(p.v, q.v) > 0.985;
    if (same) { if (!run) st = p.t; run++ } else frozen();
    // stutter: a slice of L frames that matches the next L frames closely (a syllable said twice back to back)
    for (const [L, i] of next) { if (i + 2 * L - 1 > k) continue; next.set(L, i + 2); const A = fr(i); if (!A || A.t < a || A.t > b) continue;
      let c = 0, fine = true; for (let j = 0; j < L && fine; j++) { const x = fr(i + j), y = fr(i + L + j); fine = !!(x && y && x.e >= peak * .1 && y.e >= peak * .1); if (fine) c += cor(x.v, y.v) }
      if (fine && c / L > 0.93) { out.push([A.t, `STUTTER ${A.t.toFixed(2)} s: ${L * 10} ms repeats right after itself (match ${(c / L).toFixed(3)})`]); next.set(L, i + 2 + 2 * L) } }
  }
  frozen(); return { at: out.sort((p, q) => p[0] - q[0]).map(x => x[1]), seconds: last };
}
const main = (() => { try { return fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url)) } catch { return false } })();
if (main && process.argv[2] === 'test') {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'stuck test ')), f = n => path.join(d, n), bad = [], ok = (c, m) => { if (!c) bad.push(m) }, ff = (...a) => { const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...a], { encoding: 'utf8' }); if (r.status) bad.push('ffmpeg: ' + r.stderr.slice(0, 200)) };
  try {
    // a voice-like sound whose tone never rests, then the same with 300 ms of one moment held at 40 s
    const tone = p => `0.25*(sin(2*PI*140*${p}+3*sin(5*${p}))+0.6*sin(2*PI*(700+500*sin(19*${p}))*${p}/3)+0.4*sin(2*PI*(1900+900*sin(23*${p}))*${p}/3))`;
    ff('-f', 'lavfi', '-i', `aevalsrc='${tone('t')}':s=16000:d=60`, f('clean.wav'));
    ff('-f', 'lavfi', '-i', `aevalsrc='if(between(t,40,40.3),0.3*sin(2*PI*180*t)+0.2*sin(2*PI*900*t),${tone('t')})':s=16000:d=60`, f('stuck.wav'));
    const c = await stuck(f('clean.wav')), s = await stuck(f('stuck.wav')); ok(!c.at.some(x => /FROZEN/.test(x)), 'a moving voice is not frozen: ' + c.at[0]); ok(s.at.some(x => /FROZEN  (39\.9|40\.[0-3])/.test(x)), 'a syllable held for 300 ms is named with its time: ' + s.at.join('; ')); ok(s.seconds > 59.9, 'read to the end: ' + s.seconds);
    // why it only warns: a clean take from ffmpeg's own free voice, where there is one, is flagged too
    if (ffmpegHas('flite')) { ff('-f', 'lavfi', '-i', "flite=text='The old bridge held for a hundred years. Then one small crack grew slowly in the cold and nobody saw it.':voice=slt", f('take.wav')); const v = await stuck(f('take.wav')); console.log(`a clean computer take: ${v.at.length} place(s) named in it (${v.at[0] || 'none'}), so this check warns and never refuses`) }
  } finally { fs.rmSync(d, { recursive: true, force: true }) }
  if (bad.length) { console.log('voicestuck self-test: FAILED\n' + bad.join('\n')); process.exit(2) } console.log('voicestuck self-test: ok (a held syllable is named with its time, a moving voice is not, read to the last sample)');
} else if (main) {
  const [f, a = 0, b = 1e9] = process.argv.slice(2); if (!f || !fs.existsSync(f)) { console.error(f ? 'No sound file at ' + f : 'node scripts/voicestuck.mjs voice.wav [from] [to]'); process.exit(1) }
  const r = await stuck(f, +a, +b); console.log(r.at.join('\n') || 'none'); console.log((r.at.length ? `STUCK WARNING ${r.at.length} place(s) to listen to: a held vowel sounds fine, a buzz or a repeat does not` : 'STUCK PASS') + `, read to ${r.seconds.toFixed(1)} s`);
}
