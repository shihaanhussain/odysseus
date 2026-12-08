// node scripts/frames.mjs <film.mp4 or frames folder> [--sheet out.jpg] [--fps 30] : frame-by-frame check of a finished film (reads only; --sheet writes one image).
// Finds what a viewer feels as a jitter or a skip and the 1-second checks miss:
//   FLASH  one odd frame between two that match (a stray frame inside a shot)
//   STUB   a "shot" of 1-11 frames between two cuts (a stray frame or tail at a cut)
//   FREEZE 3+ identical frames inside a moving stretch (a held or duplicated frame)
//   JITTER 4+ frames that rock back and forth (a shaky hold, two eases fighting)
//   DUP    one frame repeated inside motion (a dropped or doubled frame, felt as a skip); skipped for films that hold drawings
//   LAZY   a shot held over 2.5 s with nothing moving (a slide, not a film)
// Every flag is a place to LOOK, not a verdict: lightning, explosions and hit shakes are fine. With --sheet it makes a picture
// of each flagged frame with its neighbours (before, frame, after) so you can judge them all at once.
// Learned on the Odyssey Short (2026-12-08): the eye found more than the numbers (a cast that pops in one frame late,
// an actor washed see-through by haze, the dead crew back on deck). Always also read a 1-per-second sheet against the script.
import './oops.js';
import fs from 'fs'; import { spawnSync } from 'child_process';
const f = process.argv[2]; if (!f) { console.log('usage: node scripts/frames.mjs <film.mp4 or frames folder> [--sheet out.jpg] [--fps 30]'); process.exit(1) }
const si = process.argv.indexOf('--sheet'), sheet = si > 0 ? process.argv[si + 1] : null;
const W = 64, H = 112, fa = process.argv.indexOf('--fps');
const probe = () => { const p = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=r_frame_rate', '-of', 'csv=p=0', f], { encoding: 'utf8' }); const [a, b] = (p.stdout || '30/1').trim().split('/'); return +a / (+b || 1) || 30 };
const FPS = fa > 0 ? +process.argv[fa + 1] : fs.existsSync(f) && fs.statSync(f).isDirectory() ? 30 : probe();
// a folder of rendered frames (0001.jpg / 0001.png ...) works too: check before the finish pass, where fixes are cheap
let src = ['-i', f];
if (fs.existsSync(f) && fs.statSync(f).isDirectory()) {
  const one = fs.readdirSync(f).filter(x => /^\d+\.(jpg|png)$/.test(x)).sort()[0];
  if (!one) { console.log('no numbered frames in', f); process.exit(1) }
  const [num, ext] = one.split('.');
  src = ['-framerate', String(FPS), '-start_number', String(+num), '-i', f + '/%0' + num.length + 'd.' + ext];
}
const r = spawnSync('ffmpeg', ['-v', 'error', ...src, '-vf', `scale=${W}:${H},format=gray`, '-f', 'rawvideo', '-'], { maxBuffer: 1 << 30 });
if (r.status !== 0) { console.log('ffmpeg could not read', f); process.exit(1) }
const B = r.stdout, N = Math.floor(B.length / (W * H)), px = W * H;
const diff = (i, j) => { let s = 0; for (let k = 0; k < px; k++) s += Math.abs(B[i * px + k] - B[j * px + k]); return s / px };
const D = [0]; for (let i = 1; i < N; i++) D.push(diff(i, i - 1));
const CUT = 30;                                   // a change this big is a cut
const cuts = [0]; for (let i = 1; i < N; i++) if (D[i] > CUT) cuts.push(i); cuts.push(N);
const out = [], at = [];
const tc = i => (i / FPS).toFixed(2) + ' s (frame ' + i + ')';
for (let i = 1; i < N - 1; i++) if (D[i] > 12 && D[i + 1] > 12 && diff(i + 1, i - 1) < .35 * Math.min(D[i], D[i + 1])) { out.push('FLASH  ' + tc(i)); at.push(i) }
for (let c = 0; c < cuts.length - 1; c++) { const a = cuts[c], b = cuts[c + 1]; if (b - a < 12 && a > 0 && b < N) { out.push('STUB   ' + tc(a) + ': ' + (b - a) + ' frames between two cuts'); at.push(a) } }
for (let i = 3, run = 0; i < N; i++) {
  run = D[i] < .02 ? run + 1 : 0;
  const lo = Math.max(1, i - 30), hi = Math.min(N, i + 30); let m = 0; for (let k = lo; k < hi; k++) m += D[k]; m /= hi - lo;
  if (run === 3 && m > .8) { out.push('FREEZE ' + tc(i - 2) + ' inside a moving stretch'); at.push(i - 2) }
}
// JITTER: the picture rocks back and forth frame to frame (each frame undoes the last) for 4 frames or more: a shaky hold, a fighting ease
for (let i = 2, run = 0; i < N - 1; i++) { const rock = D[i] > 3 && D[i + 1] > 3 && diff(i + 1, i - 1) < .3 * Math.min(D[i], D[i + 1]) && D[i] < CUT; run = rock ? run + 1 : 0; if (run === 4) { out.push('JITTER ' + tc(i - 4) + ': the frame rocks back and forth'); at.push(i - 2) } }
// DUP: one frame repeated inside motion (a dropped or doubled frame the eye feels as a skip); not for films that hold every drawing two frames or more
let singles = 0; for (let i = 2; i < N - 1; i++) if (D[i] < .02 && D[i - 1] >= .02 && D[i + 1] >= .02) singles++; const heldFilm = singles > N * .3;
if (!heldFilm) for (let i = 2; i < N - 1; i++) if (D[i] < .02 && D[i - 1] > 1 && D[i + 1] > 1 && D[i - 1] < CUT && D[i + 1] < CUT) { out.push('DUP    ' + tc(i) + ': one frame repeated inside motion'); at.push(i) }
// LAZY: a shot held still longer than 2.5 s with nothing moving (a slide, not a film); name it in the notes if it is meant
for (let i = 1, s = -1; i <= N; i++) { const still = i < N && D[i] < .05; if (still && s < 0) s = i - 1; if ((!still || i === N) && s >= 0) { if (i - s > FPS * 2.5) { out.push('LAZY   ' + tc(s) + ': ' + ((i - s) / FPS).toFixed(1) + ' s with nothing moving'); at.push(s + 1) } s = -1 } }
console.log(N, 'frames,', cuts.length - 2, 'cuts,', out.length, 'flags');
for (const o of out) console.log(o);
if (sheet && at.length) {
  const pick = [...new Set(at)].slice(0, 24).flatMap(i => [Math.max(0, i - 1), i, Math.min(N - 1, i + 1)]);
  const sel = pick.map(i => `eq(n\\,${i})`).join('+');
  spawnSync('ffmpeg', ['-v', 'error', '-y', ...src, '-vf', `select='${sel}',scale=180:-2,tile=9x${Math.ceil(pick.length / 9)}`, '-frames:v', '1', '-fps_mode', 'vfr', sheet]);
  console.log('sheet:', sheet, '(each row of three: before, flagged frame, after)');
}
if (!out.length) console.log('PASS: no stray, stub or frozen frames found. Still read the 1-per-second sheet against the script.');
