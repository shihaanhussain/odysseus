// node beats.mjs track.mp3 [--hits 8] [--json beats.json] : finds the tempo, the beat grid and the strongest hits of a song,
// so cuts and big moves can land on the music instead of on round numbers. Needs ffmpeg.
import './oops.js'; // plain-English errors
import { spawnSync } from 'child_process'; import fs from 'fs';
const args = process.argv.slice(2), file = args.find(x => !x.startsWith('--') && !/^\d+$/.test(x)), opt = k => { const i = args.indexOf('--' + k); return i < 0 ? null : args[i + 1] };
if (!file || !fs.existsSync(file)) { console.error('node beats.mjs track.mp3 [--hits 8] [--json beats.json]'); process.exit(1) }
const SR = 11025, HOP = 256, r = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 30 });
if (r.error || r.status) { console.error('ffmpeg could not read', file); process.exit(1) }
const pcm = new Float32Array(r.stdout.buffer, r.stdout.byteOffset, r.stdout.length >> 2), seconds = pcm.length / SR, fps = SR / HOP;
// loudness per hop, then the rise in loudness: a hit is a sudden jump above what came just before
const n = Math.floor(pcm.length / HOP), env = new Float32Array(n);
for (let i = 0; i < n; i++) { let s = 0; for (let j = 0; j < HOP; j++) { const v = pcm[i * HOP + j]; s += v * v } env[i] = Math.log(1e-6 + Math.sqrt(s / HOP)) }
const on = new Float32Array(n); for (let i = 1; i < n; i++) { let m = 0; for (let k = 1; k <= 6; k++) m += env[Math.max(0, i - k)]; on[i] = Math.max(0, env[i] - m / 6) }
// tempo: the beat length (60-180 bpm) at which the onset curve repeats best
let best = 0, lag = 0; for (let L = Math.round(fps * 60 / 180); L <= Math.round(fps * 60 / 60); L++) { let s = 0; for (let i = L; i < n; i++) s += on[i] * on[i - L]; s /= (n - L); if (s > best) { best = s; lag = L } }
let bpm = 60 * fps / lag; while (bpm < 80) bpm *= 2; while (bpm > 160) bpm /= 2; const beat = 60 / bpm;
// phase: where the grid sits best on the onsets
let ph = 0, pb = -1; for (let p = 0; p < beat; p += 1 / fps) { let s = 0; for (let t = p; t < seconds; t += beat) s += on[Math.round(t * fps)] || 0; if (s > pb) { pb = s; ph = p } }
const grid = []; for (let t = ph; t < seconds; t += beat) grid.push(+t.toFixed(2));
// hits: the strongest onsets, at least one beat apart, each snapped to the nearest beat if it is close
const mean = on.reduce((a, b) => a + b, 0) / n, sd = Math.sqrt(on.reduce((a, b) => a + (b - mean) ** 2, 0) / n), peaks = [];
for (let i = 2; i < n - 2; i++) if (on[i] > mean + 1.5 * sd && on[i] >= on[i - 1] && on[i] >= on[i + 1] && on[i] >= on[i - 2] && on[i] >= on[i + 2]) peaks.push([i / fps, on[i]]);
peaks.sort((a, b) => b[1] - a[1]); const want = +(opt('hits') || 8), hits = [];
for (const [t, s] of peaks) { if (hits.length >= want) break; if (hits.every(h => Math.abs(h.t - t) > beat * .9)) { const g = grid.reduce((a, b) => Math.abs(b - t) < Math.abs(a - t) ? b : a, grid[0] ?? t); hits.push({ t: +(Math.abs(g - t) < .07 ? g : t).toFixed(2), strength: +(s / (mean + 1.5 * sd)).toFixed(2) }) } }
hits.sort((a, b) => a.t - b.t);
const out = { file, seconds: +seconds.toFixed(2), bpm: +bpm.toFixed(1), beat: +beat.toFixed(3), firstBeat: +ph.toFixed(2), bars: grid.filter((_, i) => i % 4 === 0), hits };
if (opt('json')) fs.writeFileSync(opt('json'), JSON.stringify({ ...out, grid }, null, 1));
console.log(`${out.seconds} s, ${out.bpm} bpm, a beat every ${out.beat} s, first beat at ${out.firstBeat} s`);
console.log('bars (cut here):', out.bars.slice(0, 24).join(' ') + (out.bars.length > 24 ? ' …' : ''));
console.log('hits (put the big moves here):', hits.map(h => `${h.t}${h.strength >= 2 ? '!' : ''}`).join(' '));
