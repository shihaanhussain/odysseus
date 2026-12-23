// node scripts/motioncheck.mjs film.mp4 [--planned planned.json] [--from s] [--to s] [--json out.json]
// Faults too small to see on a sheet, measured frame by frame. Every number is the mean change between two frames
// (grey, 216x384, 0-255). A shot that moves has a steady change; these faults break that rhythm:
//   CADENCE  a layer that steps on 2s, 3s or 4s (grain, a texture, an overlay, a stepped camera) over a moving shot: every
//            p-th change is 1.5x+ the others for 1 s or more. Reads as flicker on flat walls and judder in moves.
//   REPEAT   one frame shown twice inside a moving shot (change under 0.2x the shot's normal), often followed by a double jump.
//   POP      1-4 frames after a cut, part of the frame (1-60 %) changes 4x+ the shot's normal and stays: the cast or a prop
//            appears after the set (an empty set flashes first).
//   FREEZE   3+ identical frames inside a moving stretch.
// --hold 2: a style drawn on twos (its step is not a fault, a longer hold is). --step 2: the same style under a camera that moves on every
// frame: its rhythm is not a fault, and every frame is judged. --skip 0.8-0.95: the caption band left out. The film's own
// frame rate is read from the file, and it is read to the last frame, one frame at a time.
// Planned moments (a flash or light change on a strike word, a slow-motion hold) go in planned.json, each with what was
// checked (planned.mjs; a bare time is refused); a flag within 0.15 s of one is accepted. Exit 2 when anything unplanned is found. Needs ffmpeg. Learned on Ramayana Part 1 (2026-12-09):
// grain stepping on 3s flickered the whole film and passed a full-frame flash check, a 1 fps sheet and a 12-frame caption check.
import './skillpin.mjs'; // an old installed copy says so, and its checks stop
import fs from 'node:fs'; import { plannedOrExit, plannedFor } from './planned.mjs'; import { probe, grayFrames, drawings, band } from './framestream.mjs';
const argv = process.argv.slice(2), opt = k => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : null; };
const src = argv[0]; if (!src || !fs.existsSync(src)) { console.error('usage: node scripts/motioncheck.mjs film.mp4 [--planned planned.json] [--json out.json]'); process.exit(1); }
const stop = e => { console.error(e.message); process.exit(1); };
let P0; try { P0 = probe(src); } catch (e) { stop(e); }
const W = 216, H = 384, N = W * H, FPS = +(opt('fps') || P0.fps), from = +(opt('from') || 0), to = opt('to') ? +opt('to') : null, HOLD = Math.max(1, Math.round(+(opt('hold') || 1))), STEP = Math.max(HOLD, Math.round(+(opt('step') || 1)));
const out = band(opt('skip')), rows = Array.from({ length: H }, (_, y) => y).filter(y => !out((y + .5) / H)), px = rows.length * W;
// four frames are held at a time. near[k]: how far frame k is from the ones two and three before it, kept for the first frames of a shot
const d = [], area = [], cuts = [0], two = [], three = [], keep = Array.from({ length: 4 }, () => Buffer.alloc(N)), fr = i => keep[i % 4], D = drawings(HOLD); let n = 0, read = 0;
const diff = (A, B) => { let s = 0; for (const y of rows) for (let k = y * W, e = k + W; k < e; k += 3) s += Math.abs(A[k] - B[k]); return s / (px / 3); };
try {
  for await (const [f, at] of grayFrames(src, { w: W, h: H, from, to, expect: from || to ? null : P0.frames })) {
    const B = at(f), A = n ? fr(n - 1) : B; let s = 0, c = 0; read = f + 1;
    if (f) for (const y of rows) for (let k = y * W, e = k + W; k < e; k++) { const a = Math.abs(B[k] - A[k]); s += a; if (a > 24) c++; }
    s /= px; if (!D.keep(f, s)) continue;
    const i = n++; d[i] = s; area[i] = c / px; if (i && s > 14 && area[i] > 0.25) cuts.push(i); B.copy(fr(i));
    if (i > 2 && i - cuts.at(-1) <= 6) { two[i] = diff(fr(i - 2), B); three[i] = diff(fr(i - 3), B); }
  }
} catch (e) { stop(e); }
cuts.push(n); const RATE = Math.max(4, Math.round(FPS * n / read)); // the pictures a second that are really new
const med = a => { const s = [...a].filter(Number.isFinite).sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };
const t = i => +(from + (D.at[i] ?? read) / FPS).toFixed(2);
const flags = [];
for (let c = 0; c + 1 < cuts.length; c++) {
  const a = cuts[c], z = cuts[c + 1], shot = Array.from(d.slice(a + 1, z)), normal = med(shot.slice(5));
  // POP
  if (c > 0) for (let k = a + 1; k <= Math.min(a + 4, z - 3); k++)
    if (d[k] > Math.max(2.5, normal * 4) && area[k] > 0.01 && area[k] < 0.6 && two[k + 2] < three[k + 2] * 0.5)
      flags.push({ kind: 'POP', t: t(k), note: `${k - a} frame(s) of set after the cut, then ${(area[k] * 100).toFixed(0)} % of the frame changes (normal ${normal.toFixed(2)}, here ${d[k].toFixed(2)})` });
  // REPEAT and FREEZE
  let run = 0;
  for (let i = a + 3; i < z - 3; i++) {
    const m = med([d[i - 3], d[i - 2], d[i - 1], d[i + 1], d[i + 2], d[i + 3]]);
    if (d[i] < 0.02 && m > 0.35) run++; else { if (run >= 2) flags.push({ kind: 'FREEZE', t: t(i - run), note: `${run + 1} identical frames in a moving stretch` }); run = 0; }
    if (m >= 0.35 && m < 10 && d[i] < m * 0.2 && d[i] >= 0.02) flags.push({ kind: 'REPEAT', t: t(i), note: `change ${d[i].toFixed(2)} vs normal ${m.toFixed(2)}${d[i + 1] > m * 1.6 ? ', then a double jump' : ''}` });
  }
  // CADENCE: per 1 s window, the strongest phase of period 2, 3 or 4 against the rest
  for (let w = a + 1; w + RATE <= z; w += Math.round(RATE / 2)) {
    const seg = d.slice(w, w + RATE); if (med(seg) < 0.3) continue;
    for (const p of RATE >= 48 ? [2, 3, 4, 5] : [2, 3, 4]) {
      const ph = Array.from({ length: p }, (_, q) => med(seg.filter((_, i) => (i % p) === q)));
      const hi = Math.max(...ph), rest = med(ph.filter(x => x !== hi).concat(ph.length === 2 ? [Math.min(...ph)] : []));
      if (rest > 0 && hi > rest * 1.5 && hi - rest > 0.4) { if (p === STEP) break; /* the style's own step under a smooth camera */ flags.push({ kind: 'CADENCE', t: t(w), note: `every ${p}th frame changes ${(hi / rest).toFixed(1)}x the others (${hi.toFixed(2)} vs ${rest.toFixed(2)}): a layer steps on ${p}s` }); break; }
    }
  }
}
// merge neighbours of the same kind (within 1 s) so one fault is one line
const merged = []; for (const f of flags.sort((x, y) => x.t - y.t)) { const l = merged.findLast(m => m.kind === f.kind); if (l && f.t - l.to <= 1) { l.to = f.t; l.count++; } else merged.push({ ...f, to: f.t, count: 1 }); }
const pf = opt('planned'), planned = plannedOrExit(pf);
const isPlanned = f => !!plannedFor(planned, f.t, f.to);
const bad = merged.filter(f => !isPlanned(f));
console.log(`${read} frames${n < read ? ` (${n} drawings)` : ''}, read to ${(from + read / FPS).toFixed(2)} s, ${cuts.length - 2} cuts. ${merged.length} motion flags, ${bad.length} unplanned.`);
for (const f of merged) console.log(`${isPlanned(f) ? 'planned ' : ''}${f.kind}  ${f.t}${f.to > f.t ? '-' + f.to : ''} s${f.count > 1 ? ` (${f.count}x)` : ''}: ${f.note}`);
const by = k => bad.filter(f => f.kind === k).length;
if (bad.length) console.log(`\nFix: CADENCE ${by('CADENCE')} (make every overlay layer change every frame, or not at all), REPEAT ${by('REPEAT')} (re-render or retime the frame; never blend), POP ${by('POP')} (start the shot after the cast is in), FREEZE ${by('FREEZE')}.`);
if (opt('json')) fs.writeFileSync(opt('json'), JSON.stringify({ frames: n, flags: merged, unplanned: bad }, null, 1));
process.exitCode = bad.length ? 2 : 0; // not process.exit(): exiting at once with output still in a pipe can hang the process (seen nested under rigidcheck)
