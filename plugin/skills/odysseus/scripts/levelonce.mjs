// The sound of a film is levelled once, on the final mix (guides/master.md). Two helpers for the scripts that carry that mix onward:
//   level(file, I, TP)   the ffmpeg -af for a file on its way out: none when it is already at the target (a mix from mix.mjs is), so its
//                        range is never touched again; otherwise two-pass loudnorm, one plain gain where the peaks allow it.
//   carries(mix, film)   does the film carry this mix? The share of 50 ms steps, in percent, more than 3 dB away from the mix once a plain
//                        difference in level is taken off, at the best offset within half a second. Speech, music and room all count.
import { spawnSync } from 'node:child_process';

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
