#!/usr/bin/env node
// Big camera moves are planned as a moving rough first, and the finished shot must follow that same path (guides/camera.md, "Plan a big move").
// The fault it stops: a drone, 360 or orbit written in the plan, then made as a slide over a still picture.
//   node scripts/follow.mjs <project> [--make]        every planned drone, orbit and 3D push: is its rough made, and does the finished clip follow it
//        --make makes the missing or out-of-date roughs (Blender when installed, else drawn by blockout.mjs)
//   node scripts/follow.mjs <project> --off --because "the maker's words" [--shot 3]    no rough for this film (or one shot), and --on to bring it back
//   node scripts/follow.mjs clip <final.mp4> --plan <shot.blockout.json> [--from s] [--to s] [--json]     one clip against its plan
//   node scripts/follow.mjs camera <camera-final.json> --plan <shot.blockout.json>    a 3D scene's own camera (camera-rig.py read) against the plan, in metres
//   node scripts/follow.mjs test
// In a project the rough of the third SHOT line is camera/shot03.blockout.json and its finished clip make/shot03*.mp4 (the highest version).
// A shot that only exists inside a whole film says so in its json: "final": "out/film.mp4", "finalFrom": 12, "finalTo": 20 (checked at finish).
// How a clip is read: the plan gives the true motion of every part of the frame (each block's distance is known), the clip gives the
// measured motion of the same blocks. Refused (exit 2) when the clip hardly moves, goes another way, runs at under half or over twice the planned
// speed, is ever more than 15 % of the path away from where the plan has it, or moves as one flat picture where near and far should slide apart.
// Too little to read (a jet on a clear sky): the scene's own camera, read into camera/shot03/camera-final.json, proves the path instead. Any other fault still holds.
// What it cannot tell: exact distances. A picture shows direction, timing and depth; metres come from the scene's camera ("camera" above).
import './oops.js'; // plain-English errors
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { plan, check, wipe, build, caster, viewOf, project as toFrame, planHash, drawRough } from './blockout.mjs';

export const LIMITS = { still: 0.2, slow: 0.5, fast: 2, match: 0.65, part: 0.4, stray: 0.15, flat: 0.35, metres: 0.03, degrees: 2, thin: { seen: 0.2, match: 0.3, slow: 0.3, stray: 0.5 } }; // thin: with under a fifth of the frame to follow the numbers are rough. Measured on a jet in a clear sky, the worst right shots: match 0.38, speed 0.37, stray 0.42; a move over at half time: speed 0.26
const VER = 2, COLS = 16, MW = 256, pct = x => Math.round(x * 100) + ' %';
const J = f => JSON.parse(fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, ''));

// ---- the plan's own motion: where each block of the frame goes from one moment to the next
const grid = (w, h) => { const rows = Math.max(3, Math.round(COLS * h / w)), g = []; for (let j = 0; j < rows; j++) for (let i = 0; i < COLS; i++) g.push([(i + 0.5) / COLS * 2 - 1, 1 - (j + 0.5) / rows * 2]); return g };
// (a block that sees both a near thing and what is behind it has no one move: it is left out)
function plannedField(P, a, b, G, cast) {
  const [w, h] = P.size, ray = viewOf(P.cams[a], P.lens, w, h), asp = h / w, e = 16 / MW;
  const one = (X, Y) => { const d = ray(X, Y), t = cast(P.cams[a].pos, ...d) || 1e4, q = toFrame(P.cams[b], P.cams[a].pos.map((v, i) => v + d[i] * t), P.lens, w, h); return q ? [q[0] - X, (q[1] - Y) * asp] : null }; // in half frame widths, both ways
  return G.map(([X, Y]) => { const m = one(X, Y); return m && [[e, 0], [-e, 0], [0, e / asp], [0, -e / asp]].every(([x, y]) => { const n = one(X + x, Y + y); return n && Math.hypot(n[0] - m[0], n[1] - m[1]) < 0.3 * L(m) + 0.002 }) ? m : null });
}
// one move for the whole frame (x, y, zoom, roll) out of many block moves, a block far from all others counting less. The plan is
// fitted with the clip's own weights, so near and far count the same in both
function fit(F, G, asp, given) {
  let p = [0, 0, 0, 0], w = given || F.map(v => v ? 1 : 0);
  for (let it = 0; it < (given ? 1 : 4); it++) {
    const A = Array.from({ length: 4 }, () => new Float64Array(5));
    F.forEach((v, i) => { if (!v) return; const X = G[i][0], Y = G[i][1] * asp; for (const [r, y] of [[[1, 0, X, -Y], v[0]], [[0, 1, Y, X], v[1]]]) for (let a = 0; a < 4; a++) { for (let b = 0; b < 4; b++) A[a][b] += w[i] * r[a] * r[b]; A[a][4] += w[i] * r[a] * y } });
    for (let a = 0; a < 4; a++) { let m = a; for (let b = a + 1; b < 4; b++) if (Math.abs(A[b][a]) > Math.abs(A[m][a])) m = b; [A[a], A[m]] = [A[m], A[a]]; if (Math.abs(A[a][a]) < 1e-9) return null; for (let b = 0; b < 4; b++) if (b !== a) { const k = A[b][a] / A[a][a]; for (let c = a; c < 5; c++) A[b][c] -= k * A[a][c] } }
    p = A.map((r, a) => r[4] / r[a]);
    const e = F.map((v, i) => v ? off(v, p, G[i], asp) : 0), s = [...e].filter((_, i) => F[i]).sort((x, y) => x - y), md = Math.max(1e-4, s[s.length >> 1] || 0);
    if (!given) { p.w = w; w = e.map((x, i) => F[i] ? 1 / (1 + (x / (5 * md)) ** 4) : 0) }
  }
  return p;
}
const off = (v, p, [X, Y0], asp) => { const Y = Y0 * asp; return Math.hypot(v[0] - (p[0] + p[2] * X - p[3] * Y), v[1] - (p[1] + p[2] * Y + p[3] * X)) };
const L = v => Math.hypot(...v), med = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0 };

// ---- the clip: grey frames, small, and how far each block moved between two of them (coarse to fine)
function readClip(file, { from = 0, to } = {}) {
  const q = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height,r_frame_rate:format=duration', '-of', 'json', file], { encoding: 'utf8' });
  if (q.error) throw new Error('ffmpeg is not installed, so the clip cannot be compared with its plan (node scripts/doctor.mjs says how to get it).');
  let s, dur; try { const j = JSON.parse(q.stdout); s = j.streams[0]; dur = +j.format.duration } catch {} if (!s) throw new Error('ffprobe could not read a picture in ' + file);
  const [a, b] = s.r_frame_rate.split('/'), fps = Math.min(30, +a / (+b || 1)), h = Math.max(32, Math.round(MW * s.height / s.width / 2) * 2);
  if (to === undefined || to > dur) to = dur;
  const r = spawnSync('ffmpeg', ['-nostdin', '-v', 'error', ...(from ? ['-ss', String(from)] : []), '-i', file, '-t', String(to - from), '-vf', `fps=${fps},scale=${MW}:${h}:flags=area,format=gray,gblur=sigma=0.8`, '-f', 'rawvideo', '-'], { maxBuffer: 2 ** 31 });
  const n = Math.floor((r.stdout || '').length / (MW * h)); if (n < 8) throw new Error(`${file}: only ${n} frames could be read (${String(r.stderr || '').trim().slice(0, 200) || 'the clip is too short'}).`);
  return { n, fps, w: MW, h, seconds: n / fps, asp: s.height / s.width, frame: i => pyramid(r.stdout.subarray(i * MW * h, (i + 1) * MW * h), MW, h) };
}
function pyramid(g, w, h) { const P = [{ g: Float32Array.from(g), w, h }]; while (P.length < 4 && P.at(-1).h >= 32) { const a = P.at(-1), W = a.w >> 1, H = a.h >> 1, d = new Float32Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const k = 2 * y * a.w + 2 * x; d[y * W + x] = (a.g[k] + a.g[k + 1] + a.g[k + a.w] + a.g[k + a.w + 1]) / 4 } P.push({ g: d, w: W, h: H }) } return P }
function blockMove(A, B, X, Y) { // half frame widths, or null when the block has nothing to follow
  let vx = 0, vy = 0; const w0 = A[0].w, h0 = A[0].h, px = (X + 1) / 2 * w0, py = (1 - Y) / 2 * h0;
  for (let l = A.length - 1; l >= 0; l--) {
    const a = A[l], b = B[l], k = 1 / (1 << l), cx = Math.round(px * k), cy = Math.round(py * k), R = l ? 5 : 9; vx *= 2; vy *= 2; if (l === A.length - 1) vx = vy = 0;
    let gxx = 0, gxy = 0, gyy = 0, n = 0; const pts = [];
    for (let y = cy - R; y <= cy + R; y++) for (let x = cx - R; x <= cx + R; x++) { if (x < 1 || y < 1 || x > a.w - 2 || y > a.h - 2) continue; const i = y * a.w + x, gx = (a.g[i + 1] - a.g[i - 1]) / 2, gy = (a.g[i + a.w] - a.g[i - a.w]) / 2; gxx += gx * gx; gxy += gx * gy; gyy += gy * gy; n++; pts.push(x, y, gx, gy, a.g[i]) }
    const tr = gxx + gyy, det = gxx * gyy - gxy * gxy, small = (tr - Math.sqrt(Math.max(0, tr * tr - 4 * det))) / 2 / (n || 1);
    if (small < (l ? 0.15 : 0.6)) { if (l) continue; return null }
    let err = 0, used = 0;
    for (let it = 0; it < 8; it++) {
      let bx = 0, by = 0; err = 0; used = 0;
      for (let q = 0; q < pts.length; q += 5) { const x = pts[q] + vx, y = pts[q + 1] + vy; if (x < 0 || y < 0 || x >= b.w - 1 || y >= b.h - 1) continue; const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, i = y0 * b.w + x0, v = (b.g[i] * (1 - fx) + b.g[i + 1] * fx) * (1 - fy) + (b.g[i + b.w] * (1 - fx) + b.g[i + b.w + 1] * fx) * fy, e = v - pts[q + 4]; bx -= e * pts[q + 2]; by -= e * pts[q + 3]; err += Math.abs(e); used++ }
      if (used < n * 0.6) return null;
      const dx = (gyy * bx - gxy * by) / det, dy = (gxx * by - gxy * bx) / det; vx += Math.max(-3, Math.min(3, dx)); vy += Math.max(-3, Math.min(3, dy)); if (Math.hypot(dx, dy) < 0.01) break;
    }
    if (!l && err / used > 3 + 0.6 * Math.sqrt(tr / n)) return null; // it was not found again
  }
  return [vx / w0 * 2, -vy / w0 * 2];
}

// followed there and back again: a block that does not come home (a repeated pattern, something passing in front) is left out
function sure(A, B, X, Y, asp) { const v = blockMove(A, B, X, Y), u = v && blockMove(B, A, X + v[0], Y + v[1] / asp); return u && Math.hypot(u[0] + v[0], u[1] + v[1]) < 1.5 * 2 / MW ? v : null }

// ---- one clip against its plan
export function follow(spec, file, opt = {}) {
  const P = plan(spec), clip = readClip(file, opt), W = wipe({ ...P }), first = W && P.pillar.when === 'start' ? Math.max(0, W.clear) : 0, last = W && P.pillar.when === 'end' && W.clear > 0 ? W.clear : P.frames - 1; // a planned pillar wipe is not compared
  const asp = P.size[1] / P.size[0], G = grid(...P.size), cast = caster(P), out = { file, plan: planHash(spec), path: P.camera.path, seconds: P.seconds, clipSeconds: +clip.seconds.toFixed(2), faults: [] }, bad = (kind, text) => out.faults.push({ kind, text });
  if (Math.abs(clip.asp - asp) > 0.03 * asp) { bad('shape', `the clip is ${clip.asp > asp ? 'taller' : 'wider'} than its plan (${P.size.join('x')}): plan and clip need the same shape`); return out }
  // steps small enough to follow: about 3 of 256 px each
  let len = 0; const M = 24; for (let i = 0; i < M; i++) { const a = Math.round(first + (last - first) * i / M), b = Math.round(first + (last - first) * (i + 1) / M); len += med(plannedField(P, a, b, G, cast).filter(Boolean).map(L)) }
  const N = Math.max(12, Math.min(96, Math.ceil(len * MW / 2 / 3), last - first, clip.n - 1)), at = i => Math.round(first + (last - first) * i / N), ct = i => Math.min(clip.n - 1, Math.round(at(i) / (P.frames - 1) * (clip.n - 1)));
  const S = []; let A = clip.frame(ct(0)), read = 0;
  for (let i = 0; i < N; i++) {
    const B = clip.frame(ct(i + 1)), pf = plannedField(P, at(i), at(i + 1), G, cast), cf = G.map(([X, Y], k) => pf[k] ? sure(A, B, X, Y, clip.asp) : null); A = B;
    const both = pf.map((v, k) => v && cf[k]), pp = pf.map((v, k) => both[k] ? v : null), nb = both.filter(Boolean).length;
    if (nb < 10) { S.push(null); continue }
    const c = fit(cf.map((v, k) => both[k] ? v : null), G, asp), p = c && fit(pp, G, asp, c.w); if (!p || !c) { S.push(null); continue }
    read++; const spread = (F, q) => med(F.map((v, k) => v ? off(v, q, G[k], asp) : null).filter(x => x !== null).sort((x, y) => y - x).slice(0, Math.ceil(nb / 3))); // the third of the frame that goes its own way most
    // every block's own move, plan against clip: pc is how far the clip goes along the planned moves, pq and cq how much each moves in all
    const top = 4 * Math.max(med(pp.filter(Boolean).map(L)), med(cf.filter((v, k) => both[k]).map(L)), 0.002); let pc = 0, pq = 0, cq = 0;
    pp.forEach((v, k) => { if (!v) return; const c = cf[k], cut = Math.min(1, top / (L(c) || 1)), cut2 = Math.min(1, top / (L(v) || 1)), a = v.map(x => x * cut2), b = c.map(x => x * cut); pc += (a[0] * b[0] + a[1] * b[1]) / nb; pq += (a[0] ** 2 + a[1] ** 2) / nb; cq += (b[0] ** 2 + b[1] ** 2) / nb });
    S.push({ i, pc, pq, cq, pr: spread(pp, p), cr: spread(cf, c), pm: med(pp.filter(Boolean).map(L)), cm: med(cf.filter(Boolean).map(L)), nb });
  }
  out.read = +(read / N).toFixed(2); out.seen = +(med(S.map(x => x ? x.nb : 0)) / G.length).toFixed(2); // the share of the shot, and of the frame, that could be followed
  const ok = S.filter(Boolean), unread = why => bad('unread', `${why} (a clear sky, a plain wall), so the picture proves nothing. Prove it with the scene's own camera (camera-rig.py read, saved as camera-final.json in the shot's camera folder), or put texture or objects in the set`);
  if (read < N * 0.6) { // too little to prove the path; what there is must still be a picture that changes, and must not go against the plan (project() lets the scene's own camera prove the rest)
    unread(`only ${pct(read / N)} of the shot has enough detail to follow`);
    const g = [0, 0.25, 0.5, 0.75, 1].map(t => clip.frame(ct(Math.round(N * t)))[0].g), span = a => { let lo = 255, hi = 0; for (const v of a) { if (v < lo) lo = v; if (v > hi) hi = v } return hi - lo }, apart = Math.max(...g.map(a => span(a.map((v, i) => Math.abs(v - g[0][i])))));
    if (Math.max(...g.map(span)) < 12) { bad('blank', 'the picture is empty: one flat colour, with nothing in it'); return out }
    if (len > 0.03 && apart < 12) { bad('still', 'the picture never changes, and the plan moves the camera'); return out }
    if (ok.length < 4) return out;
  }
  const sum = f => ok.reduce((s, x) => s + f(x), 0);
  const PP = sum(x => x.pq), CC = sum(x => x.cq), PC = sum(x => x.pc), Lp = sum(x => Math.sqrt(x.pq)), Lc = sum(x => Math.sqrt(x.cq));
  out.planned = +(Lp / 2).toFixed(3); out.moved = +(Lc / 2).toFixed(3); // in frame widths
  if (Lp < 0.03) { if (Lc > 0.06) bad('moves', `the plan holds still, but the clip moves by ${pct(Lc / 2)} of the frame width`); return out }
  const near = sum(x => x.pr) / Math.max(1e-9, sum(x => x.pm)), got = sum(x => x.cr) / Math.max(1e-9, sum(x => x.cm)); out.depth = { planned: +near.toFixed(2), clip: +got.toFixed(2) };
  const k = PC / PP, match = PC / Math.sqrt(PP * CC || 1); out.speed = +k.toFixed(2); out.match = +match.toFixed(2);
  if (Lc < LIMITS.still * Lp) { bad('still', `the camera hardly moves: ${pct(Lc / 2)} of the frame width, where the plan moves ${pct(Lp / 2)}`); return out }
  const flat = () => near > 0.2 && got < LIMITS.flat * near && bad('flat', `near and far move as one flat picture (their moves differ by ${got.toFixed(2)}; the plan needs ${near.toFixed(2)}): this is a slide over a still, not a camera in a place`);
  if (out.faults.length) { if (k <= 0) bad('direction', 'the little that can be read goes the other way from the plan'); flat(); return out } // too few moments for the finer limits below
  // how far along the planned path the clip is at each moment, against where the plan is
  let cp = 0, cc = 0, worst = 0, when = 0; for (const x of ok) { const g = Math.sqrt(x.pq); cp += g; cc += g > 1e-6 ? x.pc / g : 0; const e = Math.abs(cc / Math.max(LIMITS.slow, k) - cp) / Lp; if (e > worst) { worst = e; when = at(x.i + 1) / P.fps } }
  // and each third of the path on its own, so a shot that starts right and then goes elsewhere is caught
  const parts = [0, 1, 2].map(j => { let g = 0; const A = ok.filter(x => { const u = g / Lp; g += Math.sqrt(x.pq); return u >= j / 3 && u < (j + 1) / 3 }), z = h => A.reduce((s, x) => s + h(x), 0); return A.length < 2 ? null : { m: z(x => x.pc) / Math.sqrt(z(x => x.pq) * z(x => x.cq) || 1), from: at(A[0].i) / P.fps, to: at(A.at(-1).i + 1) / P.fps } }).filter(Boolean), low = parts.reduce((x, y) => y.m < x.m ? y : x, { m: 1 }); out.worstThird = +low.m.toFixed(2);
  out.stray = +worst.toFixed(2); out.strayAt = +when.toFixed(2);
  const T = LIMITS.thin, fine = k >= LIMITS.slow && k <= LIMITS.fast && match >= LIMITS.match && low.m >= LIMITS.part && worst <= LIMITS.stray;
  if (!fine && out.seen < T.seen && match >= T.match && k >= T.slow && k <= LIMITS.fast && worst <= T.stray) unread(`only ${pct(out.seen)} of the frame has detail to follow`);
  else if (k <= 0) bad('direction', 'the camera goes the other way from the plan');
  else if (match < LIMITS.match) bad('direction', `the camera does not take the planned path (its move matches the plan ${match.toFixed(2)} of 1; ${LIMITS.match} is needed)`);
  else if (k < LIMITS.slow || k > LIMITS.fast) bad('speed', `the camera moves ${k.toFixed(2)} times as far as planned (${LIMITS.slow} to ${LIMITS.fast} is allowed)`);
  else if (low.m < LIMITS.part) bad('direction', `from ${low.from.toFixed(1)} to ${low.to.toFixed(1)} s the camera leaves the planned path (match ${low.m.toFixed(2)} of 1; ${LIMITS.part} is needed in every third)`);
  else if (worst > LIMITS.stray) bad('stray', `the camera is ${pct(worst)} of the path away from where the plan has it at ${when.toFixed(1)} s of the plan (limit ${pct(LIMITS.stray)})`);
  flat(); return out;
}

// ---- a 3D scene's own camera against the plan, in metres and degrees
export function followCamera(spec, cam) {
  const P = plan(spec), C = cam && cam.cams, out = { frames: (C || []).length, faults: [] }, T = P.target; if (!Array.isArray(C) || !C.length) { out.faults.push({ kind: 'unread', text: 'the camera file has no frames in it' }); return out }
  if (Math.abs(C.length / (cam.fps || P.fps) - P.seconds) > 0.1) out.faults.push({ kind: 'length', text: `the scene's shot is ${(C.length / (cam.fps || P.fps)).toFixed(2)} s, the plan ${P.seconds} s` });
  let pos = 0, pa = 0, ang = 0, aa = 0, lens = 0, lim = 0.1;
  P.cams.forEach((c, i) => { const q = C[Math.round(i / Math.max(1, P.cams.length - 1) * (C.length - 1))], d = c.look.map((v, j) => v - c.pos[j]), l = L(d), e = L(q.pos.map((v, j) => v - c.pos[j])), m = Math.max(0.1, LIMITS.metres * L(T.map((v, j) => v - c.pos[j]))), g = Math.acos(Math.max(-1, Math.min(1, d.reduce((s, v, j) => s + v / l * q.dir[j], 0) / (L(q.dir) || 1)))) * 180 / Math.PI; if (e / m > pos / lim) { pos = e; lim = m; pa = i } if (g > ang) { ang = g; aa = i } lens = Math.max(lens, Math.abs(q.lens - P.lens)) });
  Object.assign(out, { metres: +pos.toFixed(3), limit: +lim.toFixed(3), degrees: +ang.toFixed(2) });
  if (pos > lim) out.faults.push({ kind: 'position', text: `the scene's camera is ${pos.toFixed(2)} m off the planned path at ${(pa / P.fps).toFixed(1)} s (limit ${lim.toFixed(2)} m)` });
  if (ang > LIMITS.degrees) out.faults.push({ kind: 'aim', text: `the scene's camera points ${ang.toFixed(1)} degrees away from the plan at ${(aa / P.fps).toFixed(1)} s (limit ${LIMITS.degrees})` });
  if (lens > 0.5) out.faults.push({ kind: 'lens', text: `the scene's lens is ${lens.toFixed(1)} mm off the planned ${P.lens} mm` });
  return out;
}

// ---- a project: which shots need a rough, and where each stands
const BIG = /\b(orbit\w*|arc(?:s|ing)?\b|circl\w+|360|drone|aerial|fl(?:y|ies|ying)[ -]?(?:over|through|by|past|around|in|out|up|down|along)\b)/i, PUSH = /\b(push\w*|dolly|dollies|pull(?:s|ing)?[ -](?:back|out|away)|crane|jib)\b/i, IN3D = /\b(3d|blender|godot|unreal|unity|three\.?js|cgi)\b/i;
export function bigMoves(script, way = '') {
  const out = []; let n = 0;
  for (const line of String(script).split(/\r?\n/)) { if (line.trim().startsWith('#')) continue; const m = line.match(/\bSHOT:\s*(.*?)(?=\b(?:SEE|HEAR|TEXT|SOUND|CUT|AT|WHO):|$)/i); if (!m) continue; n++;
    const s = m[1].replace(/\b(?:no|not an?|never an?|without an?)\s+[\w-]+/gi, ''), b = s.match(BIG), p = s.match(PUSH); if (/\b(still|static|locked|hovering)\b/i.test(s)) continue;
    if (b) out.push({ n, move: b[1].toLowerCase(), shot: m[1].trim() }); else if (p && (IN3D.test(s) || IN3D.test(way))) out.push({ n, move: p[1].toLowerCase(), shot: m[1].trim() }); }
  return out;
}
const id = n => 'shot' + String(n).padStart(2, '0'), read = (d, f) => { try { return fs.readFileSync(path.join(d, f), 'utf8') } catch { return '' } };
const wayOf = d => (read(d, 'brief.md').replace(/<!--[\s\S]*?-->/g, '').match(/\*\*Way of making:\*\*([^\n]*)/) || [])[1] || '';
const VID = /\.(mp4|mov|webm|mkv)$/i;
function finalOf(d, n, spec) {
  if (spec.final) return { f: String(spec.final), from: +spec.finalFrom || 0, to: spec.finalTo === undefined ? undefined : +spec.finalTo };
  const re = new RegExp(`^shot0*${n}(?!\\d)`, 'i'), ver = f => +((f.match(/v(\d+)/i) || [])[1] || 0), dir = path.join(d, 'make'), l = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => re.test(f) && VID.test(f)).sort((a, b) => ver(b) - ver(a) || b.localeCompare(a)) : [];
  return { f: l.length ? 'make/' + l[0] : null, from: 0 };
}
// stage 'camera': the rough exists, is of this plan and has no faults; 'make': the clips in make/ follow it; 'finish': every one does
export function project(d, stage = 'finish') {
  const p = (() => { try { return J(path.join(d, 'project.json')) } catch { return {} } })(), offs = p.roughOff || {}; if (offs.all) return { off: offs.all.because, shots: [] };
  const shots = bigMoves(read(d, 'script.txt'), wayOf(d)).map(s => {
    const x = { ...s, id: id(s.n) }, sf = path.join(d, 'camera', x.id + '.blockout.json'), dir = path.join(d, 'camera', x.id), no = (state, why) => ({ ...x, state, why });
    if (offs[s.n]) return { ...x, state: 'off', why: offs[s.n].because };
    if (!fs.existsSync(sf)) return no('plan', `no moving rough yet: camera/${x.id}.blockout.json is missing`);
    let spec, c; try { spec = J(sf); c = check(spec) } catch (e) { return no('plan', `camera/${x.id}.blockout.json: ${String(e.message).replace(/\s*\n\s*/g, ' ')}`) }
    if (String(spec.why || '').trim().split(/\s+/).length < 3 || /^storybook test/i.test(spec.about || '')) return no('plan', `camera/${x.id}.blockout.json ${/^storybook test/i.test(spec.about || '') ? 'is still the example' : 'does not say why the camera moves ("why": one line)'}`);
    const kind = spec.camera && spec.camera.path || 'orbit'; if (['static', 'pan'].includes(kind)) return no('plan', `the script says ${s.move}, the rough is ${kind === 'pan' ? 'a pan' : 'a still camera'}`);
    if (c.faults.length) return no('plan', `the rough's path has ${c.faults.length} fault(s), first: ${c.faults[0].what}. Fix: ${c.faults[0].fix}`);
    let made = {}; try { made = J(path.join(dir, 'camera-path.json')) } catch {} const hash = planHash(spec);
    if (!made.madeBy || !fs.existsSync(path.join(dir, 'camera-move.mp4'))) return no('rough', 'the plan is good, the moving rough is not made yet');
    if (made.plan !== hash) return no('rough', 'the plan changed after its rough was made');
    if (stage === 'camera') return { ...x, state: 'ok', why: `rough made (${made.madeBy}): camera/${x.id}/camera-move.mp4` };
    const F = finalOf(d, s.n, spec); if (!F.f) return no('final', `no finished clip: name it make/${x.id}_v01.mp4, or write "final" in camera/${x.id}.blockout.json`);
    if (stage === 'make' && !/^(\.\/)?make[\\/]/.test(F.f)) return { ...x, state: 'later', why: `checked at finish, in ${F.f}` };
    const ff = path.resolve(d, F.f); if (!fs.existsSync(ff)) return no('final', `${F.f} is not there`);
    const st = fs.statSync(ff), key = [VER, hash, F.f, st.size, Math.round(st.mtimeMs), F.from, F.to].join('|'), kf = path.join(dir, 'follow.json'); let r; try { r = J(kf); if (r.key !== key) r = null } catch {}
    if (!r) { try { r = { key, ...follow(spec, ff, F), file: F.f } } catch (e) { return no('unread', e.message) } fs.writeFileSync(kf, JSON.stringify(r, null, 2)) }
    const cf = path.join(dir, 'camera-final.json'); if (fs.existsSync(cf)) { let m; try { m = followCamera(spec, J(cf)) } catch { m = { faults: [{ text: `camera/${x.id}/camera-final.json cannot be read` }] } } const only = r.faults.length === 1 && r.faults[0].kind === 'unread' && !m.faults.length; r = { ...r, camera: m, faults: only ? [] : [...r.faults, ...m.faults] };
      if (only) return { ...x, state: 'ok', why: `${F.f}: proved by the scene's camera, not by the picture (at most ${m.metres} m and ${m.degrees} degrees off its plan). Only ${pct(r.read || 0)} of the shot has enough detail to read; nothing read in it goes against the plan. Watch it once beside its rough`, r } }
    return r.faults.length ? { ...no('strays', `${F.f}: ${r.faults.map(f => f.text).join('; ')}`), r } : { ...x, state: 'ok', why: `${F.f} follows its plan (path match ${r.match ?? '-'}, strays ${pct(r.stray || 0)}, limit ${pct(LIMITS.stray)}; ${pct(r.read)} of the shot read${r.camera ? `; scene camera within ${r.camera.metres} m` : ''})`, r };
  });
  return { shots };
}
export const open = R => R.shots.filter(s => !['ok', 'off', 'later'].includes(s.state));

const main = !!process.argv[1] && (() => { try { return fs.realpathSync(path.resolve(process.argv[1])) === fs.realpathSync(fileURLToPath(import.meta.url)) } catch { return false } })();
if (main) {
  const o = {}, pos = [], av = process.argv.slice(2); for (let i = 0; i < av.length; i++) if (av[i].startsWith('--')) o[av[i].slice(2)] = av[i + 1] === undefined || av[i + 1].startsWith('--') ? true : av[++i]; else pos.push(av[i]);
  const die = m => { console.error(m); process.exit(1) }, num = k => { if (o[k] === undefined) return undefined; if (!Number.isFinite(+o[k]) || o[k] === true || +o[k] < 0) die(`--${k} is a time in seconds, such as 12.5`); return +o[k] };
  if (pos[0] === 'test') await selfTest();
  else if (pos[0] === 'clip' || pos[0] === 'camera') {
    const f = pos[1], pf = o.plan; if (!f || !pf || pf === true) die(`Use: node scripts/follow.mjs ${pos[0]} <${pos[0] === 'clip' ? 'final.mp4' : 'camera-final.json'}> --plan <shot.blockout.json>`);
    for (const x of [f, pf]) if (!fs.existsSync(x)) die('follow: file not found: ' + x);
    const spec = J(pf), r = pos[0] === 'clip' ? follow(spec, f, { from: num('from'), to: num('to') }) : followCamera(spec, J(f));
    if (o.json) console.log(JSON.stringify(r, null, 2));
    else if (pos[0] === 'camera') console.log(r.faults.length ? 'Leaves the plan: ' + r.faults.map(x => x.text).join('; ') : `Follows the plan: at most ${r.metres} m off (limit ${r.limit}) and ${r.degrees} degrees, over ${r.frames} frames.`);
    else console.log(`${r.faults.length ? 'Leaves the plan: ' + r.faults.map(x => x.text).join('; ') : 'Follows the plan.'}\nMeasured: path match ${r.match ?? '-'}, speed ${r.speed ?? '-'} times the plan, strays ${r.stray === undefined ? '-' : pct(r.stray)}, near and far ${r.depth ? `${r.depth.clip} (plan ${r.depth.planned})` : '-'}, ${r.read === undefined ? 'nothing' : pct(r.read)} of the shot read. A picture shows direction, timing and depth, not metres.`);
    process.exitCode = r.faults.length ? 2 : 0;
  } else {
    const d = pos[0]; if (!d || !fs.existsSync(path.join(d, 'project.json'))) die('Use: node scripts/follow.mjs <project folder> [--make] | clip <final.mp4> --plan <shot.blockout.json> | camera <camera-final.json> --plan <shot.blockout.json> | test');
    if (o.off || o.on) {
      const f = path.join(d, 'project.json'), p = J(f), k = o.shot === undefined ? 'all' : String(+o.shot); if (k === 'NaN') die('--shot is the number of a SHOT line');
      if (o.off && (!o.because || o.because === true)) die('Say why, in the maker\'s words: --off --because "a flat paper film, the orbit is drawn by hand"');
      p.roughOff = { ...(p.roughOff || {}) }; if (o.off) p.roughOff[k] = { because: String(o.because), date: new Date().toISOString().slice(0, 10) }; else if (k === 'all') p.roughOff = {}; else delete p.roughOff[k]; if (!Object.keys(p.roughOff).length) delete p.roughOff;
      fs.writeFileSync(f, JSON.stringify(p, null, 2) + '\n'); console.log(o.off ? `No moving rough for ${k === 'all' ? 'this film' : 'shot ' + k}: ${o.because}. Back on: --on` : 'The moving rough is needed again.'); process.exit(0);
    }
    if (o.make) for (const s of project(d, 'camera').shots.filter(s => s.state === 'rough')) { const r = build(J(path.join(d, 'camera', s.id + '.blockout.json')), path.join(d, 'camera', s.id)); console.log(`${s.id}: rough made ${r.by === 'Blender' ? 'in Blender' : 'by this script (Blender was not found)'}: ${r.mp4}`) }
    const stage = o.stage && o.stage !== true ? o.stage : 'finish', R = project(d, stage); if (o.json) console.log(JSON.stringify(R, null, 2));
    else if (R.off) console.log(`Moving roughs are off for this film: ${R.off}.`);
    else { console.log(R.shots.length ? R.shots.map(s => `shot ${s.n} (${s.move}): ${s.state === 'ok' ? 'ok, ' : s.state === 'off' ? 'off, ' : s.state === 'later' ? '' : 'NOT YET, '}${s.why}`).join('\n') : 'No drone, orbit or 3D push in the plan: no rough needed.'); if (open(R).some(s => s.state === 'plan')) console.log('\nStart a rough: node scripts/blockout.mjs example (and paths), save it as camera/<shot>.blockout.json with "why", then follow.mjs <project> --make.') }
    process.exitCode = open(R).length ? 2 : 0;
  }
}

async function selfTest() {
  if (spawnSync('ffmpeg', ['-version']).error) { console.error('follow self-test: FAILED, ffmpeg is not installed (node scripts/doctor.mjs)'); process.exit(1) }
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'follow test ')), bad = [], ok = (c, t, r) => { if (!c) bad.push(t + (r ? ': ' + JSON.stringify(r) : '')); if (process.env.FOLLOW_DEBUG) console.log(c ? 'ok  ' : 'FAIL', t, JSON.stringify(r)) }, kinds = r => r.faults.map(f => f.kind).join();
  const base = { size: [1280, 720], seconds: 4, room: { w: 14, d: 14, h: 4, walls: ['back', 'left', 'right'] }, boxes: [{ name: 'bench', at: [0.2, -0.6, 0.45], size: [1.8, 0.7, 0.9], colour: '#664d33' }], standins: [{ name: 'maker', at: [0.3, 0.6], height: 1.7 }] };
  const shot = (o, cam) => ({ ...base, ...o, camera: cam }), V = { orbit: shot({}, { path: 'orbit', from: -35, to: 30, radius: 4 }), push: shot({}, { path: 'push-in', from: 5.5, to: 2.4 }), drone: shot({ room: null, seconds: 5 }, { path: 'drone', from: { angle: -30, distance: 14, height: 3 }, to: { angle: 25, distance: 20, height: 9 } }), tall: shot({ size: [720, 1280] }, { path: 'orbit', from: -30, to: 30, radius: 4.5 }) };
  // the "finished" shot: the same camera in a dressed set (more furniture, other colours, grain in every surface)
  const dress = s => ({ ...s, boxes: [...s.boxes, { name: 'shelf', at: [-2.4, 3.2, 1.1], size: [1.2, 0.5, 2.2], colour: '#7a3b2e' }, { name: 'crate', at: [2.2, -0.9, 0.3], size: [0.6, 0.6, 0.6], colour: '#39576b' }, { name: 'lamp', at: [1.6, 2.4, 0.9], size: [0.3, 0.3, 1.8], colour: '#c9a227' }] });
  const film = (name, spec, cams) => { const f = path.join(d, name + '.mp4'), P = plan(dress(spec)); drawRough(P, f, { grain: 0.9, long: 400, cams: cams || P.cams }); return f };
  try {
    for (const [k, s] of Object.entries(V)) { const r = follow(s, film(k, s)); ok(!r.faults.length, `${k}: a dressed set shot on the planned path passes`, r) }
    const O = V.orbit, n = plan(O).cams, half = n.map((_, i) => n[Math.min(n.length - 1, i * 2)]), rev = [...n].reverse();
    let r = follow(O, film('reverse', O, rev)); ok(/direction/.test(kinds(r)), 'an orbit the other way is refused', r);
    r = follow(O, film('early', O, half)); ok(r.faults.length, 'an orbit that is over at half time is refused', r);
    { const m = n.length >> 1, o = n[m]; r = follow(O, film('turns', O, n.map((c, i) => { if (i <= m) return c; const t = (i - m) / m; return { look: o.look, pos: o.pos.map((v, j) => v + (o.look[j] - v) * 0.6 * t) } }))); ok(r.faults.length, 'an orbit that turns into a push halfway is refused', r) }
    { const w = n.map(c => ({ ...c, pos: [c.pos[0] * 1.06, c.pos[1] * 1.06, c.pos[2] + 0.1] })); r = follow(O, film('near', O, w)); ok(!r.faults.length, 'a path a few percent off still passes', r) }
    r = follow(O, film('held', O, n.map(() => n[0]))); ok(/still/.test(kinds(r)), 'a held picture for a planned orbit is refused', r);
    r = follow(O, film('other', O, plan(V.push).cams)); ok(/direction/.test(kinds(r)), 'a push where an orbit was planned is refused', r);
    // the real failure: the orbit and the drone made as a slide and a zoom over one still picture
    const slide = (name, spec, vf) => { const a = film(name + '-src', spec), p = path.join(d, name + '.png'), f = path.join(d, name + '.mp4'), [w, h] = [480, 270], t = spec.seconds; for (const x of [['-i', a, '-vf', `select=eq(n\\,${Math.round(t * 12)}),scale=${w * 4}:${h * 4}:flags=bicubic`, '-frames:v', '1', p], ['-loop', '1', '-framerate', '24', '-i', p, '-t', String(t), '-vf', vf(t * 24 - 1, w, h) + ',format=yuv420p', f]]) { const q = spawnSync('ffmpeg', ['-nostdin', '-v', 'error', '-y', ...x], { encoding: 'utf8' }); if (q.status) bad.push('ffmpeg: ' + q.stderr.slice(0, 300)) } return f };
    r = follow(O, slide('slide-left', O, (N, w, h) => `crop=${w * 3}:${h * 3}:x='(iw-ow)*(1-n/${N})':y=(ih-oh)/2,scale=${w}:${h}`)); ok(r.faults.length, 'a planned orbit made as a slide over a still is refused', r);
    r = follow(O, slide('slide-right', O, (N, w, h) => `crop=${w * 3}:${h * 3}:x='(iw-ow)*n/${N}':y=(ih-oh)/2,scale=${w}:${h}`)); ok(r.faults.length, 'the slide the other way is refused too', r);
    r = follow(V.drone, slide('drone-still', V.drone, (N, w, h) => `crop=${w * 2}:${h * 2}:x='(iw-ow)*n/${N}':y=(ih-oh)/2,scale=${w}:${h}`)); ok(r.faults.length, 'a planned drone made from a still is refused', r);
    { const f = path.join(d, 'flat.mp4'); spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=gray:s=480x270:r=24:d=4', '-pix_fmt', 'yuv420p', f]); r = follow(O, f); ok(/unread/.test(kinds(r)), 'a clip with nothing to follow is never called a pass', r) }
    r = follow(O, film('tall-orbit', V.tall)); ok(/shape/.test(kinds(r)), 'another frame shape is refused', r);
    // the scene's own camera, in metres
    const cam = f => ({ fps: 24, cams: n.map((c, i) => { const q = f(c, i), v = q.look.map((x, j) => x - q.pos[j]); return { pos: q.pos, dir: v.map(x => x / L(v)), lens: 35 } }) });
    r = followCamera(O, cam(c => c)); ok(!r.faults.length && r.metres === 0, 'the planned camera in the scene passes', r);
    r = followCamera(O, cam((c, i) => i > 48 ? { ...c, pos: [c.pos[0], c.pos[1], c.pos[2] + 0.5] } : c)); ok(/position/.test(kinds(r)), 'a scene camera half a metre off is refused', r);
    // a jet against a clear sky: most of the frame has nothing to follow, so the scene's own camera proves the path; what was read must still agree
    { const J1 = { why: 'to show the shape of the jet', size: [1280, 720], seconds: 4, target: [0, 0, 200], boxes: [{ name: 'body', at: [0, 0, 200], size: [18, 2.2, 2] }, { name: 'wing', at: [-2, 0, 200.4], size: [5, 13, 0.3] }, { name: 'tail', at: [-8, 0, 202], size: [2, 0.3, 3] }], camera: { path: 'drone', from: { angle: -35, distance: 24, height: 201 }, to: { angle: 25, distance: 36, height: 211 } } };
      const P = plan(J1), pd = path.join(d, 'jet'), cd = path.join(pd, 'camera', 'shot01'), clip = path.join(pd, 'make', 'shot01_v01.mp4'), cf = path.join(cd, 'camera-final.json'); fs.mkdirSync(cd, { recursive: true }); fs.mkdirSync(path.dirname(clip));
      fs.writeFileSync(path.join(pd, 'project.json'), '{}'); fs.writeFileSync(path.join(pd, 'script.txt'), '[0:00] SEE: a jet in the clear sky  SHOT: WS, drone, to show its shape\n'); fs.writeFileSync(cd + '.blockout.json', JSON.stringify(J1)); fs.writeFileSync(path.join(cd, 'camera-path.json'), JSON.stringify({ madeBy: 'test', plan: planHash(J1) })); fs.writeFileSync(path.join(cd, 'camera-move.mp4'), '');
      const own = (lift = 0) => fs.writeFileSync(cf, JSON.stringify({ fps: P.fps, cams: P.cams.map(c => { const v = c.look.map((x, j) => x - c.pos[j]); return { pos: [c.pos[0], c.pos[1], c.pos[2] + lift], dir: v.map(x => x / L(v)), lens: P.lens } }) })), see = src => { fs.rmSync(path.join(cd, 'follow.json'), { force: true }); if (src) fs.copyFileSync(src, clip); return project(pd, 'make').shots[0] };
      const jet = (name, cams) => { const f = path.join(d, name + '.mp4'); drawRough(P, f, { long: 640, cams: cams || P.cams }); return f }, good = jet('jet');
      r = see(good); ok(r.state === 'strays' && kinds(r.r) === 'unread' && /camera-final\.json/.test(r.why), 'a jet on a clear sky is unread, and the message names the file that proves it', r);
      own(); r = see(); ok(r.state === 'ok' && /proved by the scene's camera/.test(r.why), 'with the scene\'s own camera on the plan it goes through, and says what proved it', r);
      own(3); r = see(); ok(r.state === 'strays', 'a scene camera off the plan does not help it', r); own();
      { const J2 = { ...J1, camera: { path: 'drone', from: { angle: 60, distance: 18, height: 201 }, to: { angle: 110, distance: 25, height: 209 } } }, Q = plan(J2), film2 = (name, cams) => { const f = path.join(d, name + '.mp4'); drawRough(Q, f, { long: 640, cams }); return f }, a = follow(J2, film2('jet-near', Q.cams)), b = follow(J2, film2('jet-near-half', Q.cams.map((_, i) => Q.cams[Math.min(Q.cams.length - 1, i * 3)])));
        ok(kinds(a) === 'unread' && a.read > 0.6, 'a jet nearer the camera is seen most of the time but fills a tenth of the frame: not proven, never called wrong', a); ok(b.faults.length && kinds(b) !== 'unread', 'the same jet with the move over far too early is refused', b) }
      r = see(jet('jet-back', [...P.cams].reverse())); ok(r.state === 'strays' && /direction/.test(kinds(r.r)), 'the jet shot the other way is refused all the same', r);
      r = see(jet('jet-held', P.cams.map(() => P.cams[0]))); ok(r.state === 'strays' && /still/.test(kinds(r.r)), 'a held picture of the jet is refused all the same', r);
      r = see(slide('jet-slide', { ...J1, boxes: J1.boxes }, (N, w, h) => `crop=${w * 3}:${h * 3}:x='(iw-ow)*n/${N}':y=(ih-oh)/2,scale=${w}:${h}`)); ok(r.state === 'strays' && kinds(r.r) !== 'unread', 'a slide over a still of the jet is refused all the same', r);
      { const f = path.join(d, 'sky.mp4'); spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=skyblue:s=640x360:r=24:d=4', '-pix_fmt', 'yuv420p', f]); r = see(f); ok(r.state === 'strays' && /blank/.test(kinds(r.r)), 'an empty sky with no jet in it is refused all the same', r) } }
    // which shots need a rough
    const m = bigMoves('[1] SHOT: WS, orbit, 35mm SEE: a jet\n[2] SHOT: MS, slow push in SEE: him\n# SHOT: drone\n[3] SHOT: EWS, drone rises SEE: town\n[4] SHOT: CU, no orbit, still SEE: a fly around a lamp\n[5] SHOT: MS, sig: 360 SEE: x'); ok(m.map(x => x.n).join() === '1,3,5' && bigMoves('SHOT: MS, slow push in', 'Blender 3D').length === 1, 'drone, orbit and 360 always need a rough, a push only in 3D', m);
  } finally { fs.rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) }
  if (bad.length) { console.log('follow self-test: FAILED\n' + bad.join('\n')); process.exit(2) }
  console.log('follow self-test: ok (four planned moves pass in a dressed set; the other way, over early, held, another move, slides over a still, a blank clip and a camera half a metre off are refused)');
}
