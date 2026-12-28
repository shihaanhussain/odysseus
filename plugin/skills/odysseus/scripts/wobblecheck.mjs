// node scripts/wobblecheck.mjs film.mp4 [--planned planned.json] [--from s] [--to s] [--grid 4x6] [--px 0.25] [--skip 0.66-0.84] [--hold 2]
// Run it on the render before captions (the clean picture) AND on the final with --skip over the caption band.
// Wobble: ONE object or region jittering while the whole frame looks smooth (a stool whose outline boils on twos, a prop
// nudged by a clamp, a texture stepping). pathcheck.mjs fits one move to the whole frame at 240 px, so a corner can wobble
// unseen; this splits the frame into a grid of tiles and checks each one alone, at 480 px wide:
//   TILE-KICK  a tile's own move leaves its smooth path for one frame (off the median of its 2 neighbours each side)
//   TILE-TWOS  after the tile is moved back into place, what is left over (its shape changing) is bigger every second frame:
//              lines or texture redrawn on twos against a camera on ones. Reads as jitter on rigid things. A redraw keeps its beat:
//              the encoder also favours every second frame for a few frames, then loses the beat and picks it up on the other one.
// Zero tolerance (user rule 2026-12-09: "even the tiniest should be fixed"): default limit 0.25 px of the full frame, and a
// two-frame residual pattern of 1.3x or more held for 8+ frames. Tiles with too little texture (flat sky) are skipped.
// Calibrated on Ramayana P1 0:38 (kings' stools, outline boil on twos) against the same frames rendered without the boil.
// Exit 2 when anything unplanned is found. Needs ffmpeg and ffprobe.
import './skillpin.mjs'; // an old installed copy says so, and its checks stop
import fs from 'node:fs'; import { plannedOrExit, plannedFor } from './planned.mjs'; import { probe, grayFrames, drawings } from './framestream.mjs';
const argv = process.argv.slice(2), opt = k => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : null; };
const src = argv[0]; if (!src || !fs.existsSync(src)) { console.error('usage: node scripts/wobblecheck.mjs film.mp4 [--planned planned.json] [--grid 4x6] [--px 0.25] [--trace]'); process.exit(1); }
const stop = e => { console.error(e.message); process.exit(1); };
let P0; try { P0 = probe(src); } catch (e) { stop(e); }
const FW = P0.w, FH = P0.h, FPS = +(opt('fps') || P0.fps), from = +(opt('from') || 0), to = opt('to') ? +opt('to') : null, LIM = +(opt('px') || 0.25), HOLD = Math.max(1, Math.round(+(opt('hold') || 1)));
const SKIP = opt('skip') ? opt('skip').split('-').map(Number) : null;   // --skip 0.66-0.84: tiles whose middle is in that band of the height (captions)
const [GX, GY] = (opt('grid') || (+FH > +FW ? '4x6' : '6x4')).split('x').map(Number);
const MW = 480, MH = Math.max(2, Math.round(MW * FH / FW / 2) * 2), mp = MW * MH, K = FW / MW;
// the slopes of a frame, worked out once and used by every round of every fit on it
let of = null, seen = -1; const GXs = new Float32Array(mp), GYs = new Float32Array(mp);
const slopes = (M, id) => { if (of === M && seen === id) return; of = M; seen = id; for (let k = MW; k < mp - MW; k++) { GXs[k] = (M[k + 1] - M[k - 1]) / 2; GYs[k] = (M[k + MW] - M[k - MW]) / 2; } };
const TW = Math.floor(MW / GX), TH = Math.floor(MH / GY);
// one tile, frame i-1 -> i: shift [x, y] (tile px), the residual after the shift, and the texture strength
const fit = (M, B, id, tx, ty, sub) => {   // sub = [sx, sy] fits one quarter of the tile
  slopes(M, id); let p = [0, 0], tex = 0, cnt = 0;
  let x0 = tx * TW + 4, x1 = (tx + 1) * TW - 4, y0 = ty * TH + 4, y1 = (ty + 1) * TH - 4;
  if (sub) { const hw = (x1 - x0) / 2, hh = (y1 - y0) / 2; x0 = Math.round(x0 + sub[0] * hw); x1 = Math.round(x0 + hw); y0 = Math.round(y0 + sub[1] * hh); y1 = Math.round(y0 + hh); }
  for (let it = 0; it < 5; it++) {
    let A11 = 0, A12 = 0, A22 = 0, r1 = 0, r2 = 0; tex = 0; cnt = 0;
    const p0 = p[0], p1 = p[1], w0 = MW, xe = MW - 2, ye = MH - 2, gX = GXs, gY = GYs, soft = it > 1;
    for (let y = y0; y < y1; y++) for (let x = x0, k = y * w0 + x0; x < x1; x++, k++) {
      const X = x + p0, Y = y + p1; if (X < 1 || Y < 1 || X > xe || Y > ye) continue;
      const gx = gX[k], gy = gY[k], xi = X | 0, yi = Y | 0, fx = X - xi, fy = Y - yi, q0 = yi * w0 + xi, res = (B[q0] * (1 - fx) + B[q0 + 1] * fx) * (1 - fy) + (B[q0 + w0] * (1 - fx) + B[q0 + w0 + 1] * fx) * fy - M[k], w = soft ? 1 / (1 + res * res / 16) : 1, wx = w * gx, wy = w * gy;
      A11 += wx * gx; A12 += wx * gy; A22 += wy * gy; r1 -= wx * res; r2 -= wy * res; tex += gx * gx + gy * gy; cnt++;
    }
    const det = A11 * A22 - A12 * A12; if (!cnt || det < 1e-6 * (A11 + A22) ** 2 || tex / cnt < 4) return null;   // flat, or one edge direction only
    const q = [(r1 * A22 - A12 * r2) / det, (A11 * r2 - A12 * r1) / det]; p = [p[0] + q[0], p[1] + q[1]];
    if (Math.abs(q[0]) + Math.abs(q[1]) < 0.002) break;
  }
  let res = 0, c2 = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const X = x + p[0], Y = y + p[1]; if (X < 1 || Y < 1 || X > MW - 2 || Y > MH - 2) continue; const k = y * MW + x, x0i = X | 0, y0i = Y | 0, fx = X - x0i, fy = Y - y0i, q0 = y0i * MW + x0i, r = (B[q0] * (1 - fx) + B[q0 + 1] * fx) * (1 - fy) + (B[q0 + MW] * (1 - fx) + B[q0 + MW + 1] * fx) * fy - M[k]; res += Math.abs(r); c2++; }
  return { v: [p[0] * K, p[1] * K], res: res / Math.max(1, c2) };
};
// Six frames are held at a time: every tile's move is measured as the frame comes in, and a kick is confirmed in the tile's quarters
// while its neighbours are still at hand. What stays is a few numbers a tile and frame.
let room = P0.frames + 8; const col = () => new Float32Array(room), grown = A => { const B = new Float32Array(room); B.set(A); return B; }; // plain numbers, so an hour of film stays small
const tiles = []; for (let ty = 0; ty < GY; ty++) for (let tx = 0; tx < GX; tx++) if (!(SKIP && (ty + .5) / GY >= SKIP[0] && (ty + .5) / GY <= SKIP[1])) tiles.push({ tx, ty, x: col(), y: col(), res: col(), kind: new Map() });   // --skip: the caption band of a final
const cuts = [0], keep = Array.from({ length: 6 }, () => Buffer.alloc(mp)), fr = i => keep[i % 6], D = drawings(HOLD); let n = 0, read = 0;
const away = (T, i) => { const S = [i - 2, i - 1, i + 1, i + 2], m = A => { const s = S.map(k => A[k]).sort((x, y) => x - y); return (s[1] + s[2]) / 2; }, e = [m(T.x), m(T.y)]; return { off: Math.hypot(T.x[i] - e[0], T.y[i] - e[1]), sp: Math.hypot(...e) }; };
try {
  for await (const [f, at] of grayFrames(src, { w: MW, h: MH, vf: 'gblur=sigma=0.8', from, to, expect: from || to ? null : P0.frames })) {
    const B = at(f), A = n ? fr(n - 1) : B; let s = 0, c = 0; read = f + 1;
    if (f) for (let k = 0; k < mp; k += 2) { const a = Math.abs(B[k] - A[k]); s += a; if (a > 24) c++; }
    s /= mp / 2; if (!D.keep(f, s)) continue;
    const j = n++, cut = j > 0 && s > 14 && c / (mp / 2) > 0.25; if (j >= room) { room *= 2; for (const T of tiles) for (const k of ['x', 'y', 'res']) T[k] = grown(T[k]); }
    if (cut) cuts.push(j); B.copy(fr(j));
    for (const T of tiles) {
      const v = j && !cut && s < 30 ? fit(A, B, j, T.tx, T.ty) : null; T.x[j] = v ? v.v[0] : NaN; T.y[j] = v ? v.v[1] : NaN; T.res[j] = v ? v.res : NaN;
      const i = j - 2; if (i < 3 || [i - 2, i - 1, i, i + 1, i + 2].some(k => Number.isNaN(T.x[k]))) continue;
      const { off, sp } = away(T, i); if (!(off > Math.max(LIM, 0.1 * HOLD * sp))) continue;
      // confirm in the tile's quarters: one rigid thing jumping moves every textured quarter; two layers at different depths
      // (a globe rim against space, a near leaf against far ones) fool one fit but not four (Ramayana P1 2026-12-09)
      const qk = []; for (const sub of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        const W5 = [-2, -1, 0, 1, 2].map(o => fit(fr(i + o - 1), fr(i + o), i + o, T.tx, T.ty, sub)); if (W5.some(w => !w)) continue;
        const eq = [0, 1].map(q => { const s = [W5[0], W5[1], W5[3], W5[4]].map(w => w.v[q]).sort((x, y) => x - y); return (s[1] + s[2]) / 2; });
        qk.push(Math.hypot(W5[2].v[0] - eq[0], W5[2].v[1] - eq[1]) > Math.max(LIM, 0.1 * HOLD * Math.hypot(...eq)));
      }
      T.kind.set(i, [qk.length >= 2 ? (qk.every(Boolean) ? 'TILE-KICK' : null) : 'TILE-EDGE', qk.length]);   // EDGE: too little texture in the quarters to confirm: look at it
    }
  }
} catch (e) { stop(e); }
cuts.push(n); const t = i => +(from + (D.at[i] ?? read) / FPS).toFixed(2), flags = [], worst = {};
for (let c = 0; c + 1 < cuts.length; c++) {
  const a = cuts[c] + 1, z = cuts[c + 1] - 1; if (z - a < 6) continue;
  for (const T of tiles) {
    const { tx, ty } = T, ok = j => j >= a && j <= z && !Number.isNaN(T.x[j]);
    let last = -9;
    for (let i = a + 2; i <= z - 2; i++) {          // TILE-KICK
      if (!ok(i) || !ok(i - 1) || !ok(i + 1) || !ok(i - 2) || !ok(i + 2)) continue;
      const { off, sp } = away(T, i), key = `${tx},${ty}`;
      worst[key] = Math.max(worst[key] || 0, off);
      if (off > Math.max(LIM, 0.1 * HOLD * sp) && i - last > 1) {
        const [kind, quarters] = T.kind.get(i) || [];
        if (kind) { last = i; flags.push({ kind, t: t(i), tile: key, txt: `${off.toFixed(2)} px off a move of ${sp.toFixed(2)} px a frame` + (kind === 'TILE-EDGE' ? ' (quarters too plain to confirm: step through these frames by eye)' : ` (all ${quarters} quarters agree)`) }); }
      }
    }
    // TILE-TWOS: residual high on alternate frames, held. beat: 1 when the odd frames are the high ones, -1 the even ones, 0 neither
    const R = T.res, beat = i => {
      if (i <= a || i >= z || !ok(i) || !ok(i - 1) || !ok(i + 1)) return 0;
      const nb = (R[i - 1] + R[i + 1]) / 2, sign = R[i] > 1.3 * nb && R[i] - nb > 0.25 ? 1 : R[i] * 1.3 < nb && nb - R[i] > 0.25 ? -1 : 0; return i % 2 ? sign : -sign;
    };
    for (let i = a + 1; i < z; i++) {
      const b = beat(i); if (!b) continue;
      const i0 = i; while (beat(i + 1) === b) i++; const run = i - i0 + 1; if (run < 8) continue;
      // a second either side: a redraw is on this beat or still. Off the beat for a quarter of the hits is the encoder; twice the run needs no second look
      let on = run, off = 0; if (run < 16) for (let k = Math.round(FPS); k > 0; k--) for (const q of [beat(i0 - k), beat(i + k)]) if (q === b) on++; else if (q) off++;
      if (off * 3 <= on) flags.push({ kind: 'TILE-TWOS', t: t(i0), tile: `${tx},${ty}`, txt: `what is left after the move flips high/low every frame for 8+ frames: lines or texture redrawn on twos` });
    }
  }
}
// one line per moment: tiles flagged within 2 frames of each other are one event
flags.sort((x, y) => x.t - y.t); const ev = [];
for (const f of flags) { const l = ev[ev.length - 1]; if (l && l.kind === f.kind && f.t - l.t <= 2 / FPS + 1e-6) { l.tiles.add(f.tile); l.t2 = f.t; } else ev.push({ ...f, tiles: new Set([f.tile]), t2: f.t }); }
const pf = opt('planned'), planned = plannedOrExit(pf);
const isPlanned = f => !!plannedFor(planned, f.t, f.t2 ?? f.t), bad = ev.filter(f => !isPlanned(f));
console.log(`Wobble, worst one-frame break per tile (px of the full frame, limit ${LIM}): ${Object.entries(worst).sort((x, y) => y[1] - x[1]).slice(0, 6).map(([k, v]) => k + ' ' + v.toFixed(2)).join(', ')}`);
console.log(`${read} frames${n < read ? ` (${n} drawings)` : ''}, read to ${(from + read / FPS).toFixed(2)} s, ${cuts.length - 2} cuts, ${GX}x${GY} tiles. ${ev.length} wobble flags, ${bad.length} unplanned.`);
for (const f of ev) console.log(`${isPlanned(f) ? 'planned ' : ''}${f.kind}  ${f.t} s${f.t2 !== f.t ? '-' + f.t2 : ''} tiles ${[...f.tiles].join(' ')}: ${f.txt}`);
if (bad.length) console.log('\nFix it where it is made (an outline or texture on twos over a camera on ones, a clamp, a per-object ease), never hide it. Tile x,y counts from the top left.');
process.exitCode = bad.length ? 2 : 0; // not process.exit(): exiting at once with output still in a pipe can hang the process (seen nested under rigidcheck)
