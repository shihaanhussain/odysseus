// node scripts/pathcheck.mjs film.mp4 [--planned planned.json] [--from s] [--to s] [--trace]
// The camera's path, measured to a tenth of a pixel, for the one-frame faults no sheet shows and no size-of-change check sees:
//   STOP   the camera stops for one frame in a move (a frame shown twice), even in a fast, busy shot
//   JUMP   the camera moves about double for one frame (a frame missing)
//   KICK   the camera nudges off its path for one frame (a clamp letting go, two eases meeting, a 1 px pop)
// How: per frame pair inside a shot, shift x, y and zoom are fitted by least squares on the image gradients (Lucas-Kanade,
// 240 px wide, blurred, a second pass that down-weights type and flicker), in pixels of the full frame. A smooth move changes
// speed gradually, so each frame is compared with the median of its two neighbours each side (carried on in a line at a shot's
// first and last frames, so an ease to a stop at a cut is fine). Flagged when off by more than max(0.35 px, 10 % of the speed):
// a smooth ease is off by under 0.1 px. Every shot's worst break is printed, so a pass is a number, not a look.
// Learned on the BTK Short (2026-12-09): a 1-frame hitch at 0.65 s passed frames.mjs and motioncheck.mjs; a planted repeat in a
// fast zoom and a planted 1 px kick passed motioncheck too. Exit 2 when anything unplanned is found. Needs ffmpeg and ffprobe.
import fs from 'node:fs'; import { spawnSync } from 'node:child_process';
const argv = process.argv.slice(2), opt = k => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : null; };
const src = argv[0]; if (!src || !fs.existsSync(src)) { console.error('usage: node scripts/pathcheck.mjs film.mp4 [--planned planned.json] [--trace]'); process.exit(1); }
const pr = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height,r_frame_rate', '-of', 'csv=p=0', src], { encoding: 'utf8' });
const [FW, FH, fr] = (pr.stdout || '1080,1920,30/1').trim().split(','), [fa, fb] = (fr || '30/1').split('/');
const FPS = +(opt('fps') || (+fa / (+fb || 1)) || 30), from = +(opt('from') || 0);
const pre = from ? ['-ss', String(from)] : [], len = opt('to') ? ['-t', String(+opt('to') - from)] : [];
const MW = 240, MH = Math.max(2, Math.round(MW * +FH / +FW / 2) * 2), mp = MW * MH, K = +FW / MW, cx = (MW - 1) / 2, cy = (MH - 1) / 2;
const r = spawnSync('ffmpeg', ['-v', 'error', ...pre, ...len, '-i', src, '-vf', `scale=${MW}:${MH}:flags=area,gblur=sigma=1.2,format=gray`, '-f', 'rawvideo', '-'], { maxBuffer: 2 ** 31 });
const M = r.stdout, n = Math.floor((M ? M.length : 0) / mp); if (!n) { console.error('ffmpeg could not read', src, (r.stderr || '').toString()); process.exit(1); }
const t = i => +(from + i / FPS).toFixed(2);
// change and changed area per frame; a cut is a big change over a quarter of the frame or more
const d = new Float64Array(n), area = new Float64Array(n);
for (let i = 1; i < n; i++) { let s = 0, c = 0; for (let k = 0; k < mp; k++) { const a = Math.abs(M[i * mp + k] - M[(i - 1) * mp + k]); s += a; if (a > 24) c++; } d[i] = s / mp; area[i] = c / mp; }
const cuts = [0]; for (let i = 1; i < n; i++) if (d[i] > 14 && area[i] > 0.25) cuts.push(i); cuts.push(n);
// motion from frame i-1 to i: [x, y, zoom at the frame edge], full-frame px. Gauss-Newton: frame i is sampled where the
// current guess says each pixel went, the leftover difference refines the guess, 6 rounds; so moves of several px stay exact
const bil = (o, x, y) => { const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, k = o + y0 * MW + x0;
  return (M[k] * (1 - fx) + M[k + 1] * fx) * (1 - fy) + (M[k + MW] * (1 - fx) + M[k + MW + 1] * fx) * fy; };
const fit = i => {
  const oa = (i - 1) * mp, ob = i * mp; let p = [0, 0, 0];
  for (let it = 0; it < 6; it++) {
    let A11 = 0, A12 = 0, A13 = 0, A22 = 0, A23 = 0, A33 = 0, r1 = 0, r2 = 0, r3 = 0, used = 0;
    for (let y = 3; y < MH - 3; y += 1) for (let x = 3; x < MW - 3; x += 1) {
      const X = x + p[0] + p[2] * (x - cx), Y = y + p[1] + p[2] * (y - cy);
      if (X < 1 || Y < 1 || X > MW - 2 || Y > MH - 2) continue;          // gone out of frame: no evidence
      const k = oa + y * MW + x, gx = (M[k + 1] - M[k - 1]) / 2, gy = (M[k + MW] - M[k - MW]) / 2;
      const res = bil(ob, X, Y) - M[k], gz = gx * (x - cx) + gy * (y - cy), w = it > 1 ? 1 / (1 + (res / 4) ** 2) : 1;
      A11 += w * gx * gx; A12 += w * gx * gy; A13 += w * gx * gz; A22 += w * gy * gy; A23 += w * gy * gz; A33 += w * gz * gz; r1 -= w * gx * res; r2 -= w * gy * res; r3 -= w * gz * res; used++;
    }
    const det = A11 * (A22 * A33 - A23 * A23) - A12 * (A12 * A33 - A23 * A13) + A13 * (A12 * A23 - A22 * A13); if (!det || used < mp / 4) return null;
    const q = [(r1 * (A22 * A33 - A23 * A23) - A12 * (r2 * A33 - A23 * r3) + A13 * (r2 * A23 - A22 * r3)) / det,
               (A11 * (r2 * A33 - A23 * r3) - r1 * (A12 * A33 - A23 * A13) + A13 * (A12 * r3 - r2 * A13)) / det,
               (A11 * (A22 * r3 - r2 * A23) - A12 * (A12 * r3 - r2 * A13) + r1 * (A12 * A23 - A22 * A13)) / det];
    p = p.map((v, j) => v + q[j]);
    if (Math.abs(q[0]) + Math.abs(q[1]) + Math.abs(q[2]) * cx < 0.002) break;
  }
  return [p[0] * K, p[1] * K, p[2] * cx * K];
};
const cutAt = new Set(cuts), V = new Array(n).fill(null);
for (let i = 1; i < n; i++) if (!cutAt.has(i) && d[i] < 30) V[i] = fit(i);   // a cut or a whip is not a camera path
if (argv.includes('--trace')) for (let i = 1; i < n; i++) console.log('trace', t(i), 'change', d[i].toFixed(2), V[i] ? 'x y zoom ' + V[i].map(x => x.toFixed(2)).join(' ') : cutAt.has(i) ? 'cut' : 'not measured');
const L = v => Math.hypot(...v), mid = vs => [0, 1, 2].map(j => { const s = vs.map(v => v[j]).sort((x, y) => x - y), h = s.length >> 1; return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; });
const flags = [], shots = [];
for (let c = 0; c + 1 < cuts.length; c++) {
  const a = cuts[c] + 1, z = cuts[c + 1] - 1, ok = j => j >= a && j <= z && V[j]; let worst = 0, last = -9;
  for (let i = a; i <= z; i++) {
    if (!V[i]) continue;
    const e = ok(i - 1) && ok(i + 1) ? mid(ok(i - 2) && ok(i + 2) ? [V[i - 2], V[i - 1], V[i + 1], V[i + 2]] : [V[i - 1], V[i + 1]])
      : ok(i - 1) && ok(i - 2) ? V[i - 1].map((x, j) => 2 * x - V[i - 2][j]) : ok(i + 1) && ok(i + 2) ? V[i + 1].map((x, j) => 2 * x - V[i + 2][j]) : null;
    if (!e) continue;
    const s = L(e), off = L(V[i].map((x, j) => x - e[j])); worst = Math.max(worst, off);
    if (off > Math.max(0.35, 0.1 * s) && i - last > 1) {
      last = i; const along = s > 0.35 ? V[i].reduce((q, x, j) => q + x * e[j], 0) / (s * s) : 1;
      flags.push({ kind: along < .4 ? 'STOP' : along > 1.6 ? 'JUMP' : 'KICK', t: t(i), off, s });
    }
  }
  if (z > a) shots.push(`${t(a)}s ${worst.toFixed(2)}`);
}
const pf = opt('planned'), planned = pf && fs.existsSync(pf) ? JSON.parse(fs.readFileSync(pf, 'utf8')) : [];
const isPlanned = f => planned.some(p => Math.abs(p - f.t) <= 0.15), bad = flags.filter(f => !isPlanned(f));
console.log(`Camera path, worst one-frame break per shot (px of the full frame; flagged above 0.35 or 10 % of the speed): ${shots.join(', ')}`);
console.log(`${n} frames, ${cuts.length - 2} cuts. ${flags.length} path flags, ${bad.length} unplanned.`);
for (const f of flags) console.log(`${isPlanned(f) ? 'planned ' : ''}${f.kind}  ${f.t} s: ${f.off.toFixed(2)} px off a move of ${f.s.toFixed(2)} px a frame`);
if (bad.length) console.log('\nFix the move, never hide it with speed or a blend: find what changes course on that frame (a clamp, two eases meeting, a dropped or doubled frame) and render it again. --trace prints every frame\'s measured move.');
process.exit(bad.length ? 2 : 0);
