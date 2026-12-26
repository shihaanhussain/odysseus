#!/usr/bin/env node
// Shapes that teach themselves to move: soft bodies with muscles try, fail and get better, then race each other. Nobody animates
// a step: every letter is its own body, finds its own way to hop, roll or crawl, and the attempt numbers on screen are the real ones.
//   node scripts/learn.mjs make [--word RACE | --shapes shapes.json] [--attempts 500] [--race 14] [--shape 9:16] [--seed 1] [--out <folder>]
//        trains each letter, then writes
//        tracks.json   every point of every body on every frame, for the attempts shown and for the race, with the finishing order
//        film.html     a film page that plays it (window.film, render.mjs): first tries, getting better, the race
//        cues.json     one sound cue per hard landing: { t, what, loud 0 to 1 } for sounddesign.mjs or the edit
//        learned.json  each body's best distance after every attempt that beat the last: the real learning curve, for a chart
//        exit 2 when a body learned nothing, or nobody reached the line: that film would have to lie
//   node scripts/learn.mjs test
// shapes.json: { "crab": { "rows": ["#...#", ".###.", "#.#.#"], "colour": "#e2543a" } }   one # is one soft cell, up to 9 by 9, all joined
// The same word, seed and attempts always give the same film. Ideas from Karl Sims' evolved creatures (1994); written fresh, no library.
import './oops.js'; // plain-English errors
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';

const CELL = 0.2, H = 1 / 120, IT = 8, G = 9.81, MU = 0.9, FPS = 30, TRY = 5; // metres, seconds
const FONT = { 0: '####|#..#|#..#|#..#|#..#|####', 1: '##.|##.|.#.|.#.|.#.|###', 2: '####|...#|####|#...|#...|####', 3: '####|...#|####|...#|...#|####', 4: '#..#|#..#|####|...#|...#|...#', 5: '####|#...|####|...#|...#|####', 6: '####|#...|####|#..#|#..#|####', 7: '#####|...##|..##.|..#..|.##..|.#...', 8: '####|#..#|####|#..#|#..#|####', 9: '####|#..#|####|...#|...#|####', A: '#####|#...#|#...#|#####|#...#|#...#', B: '####.|#..#.|#####|#...#|#...#|#####', C: '#####|#....|#....|#....|#....|#####', D: '####.|#..##|#...#|#...#|#..##|####.', E: '#####|#....|####.|#....|#....|#####', F: '#####|#....|####.|#....|#....|#....', G: '#####|#....|#.###|#...#|#...#|#####', H: '#...#|#...#|#####|#...#|#...#|#...#', I: '###|.#.|.#.|.#.|.#.|###', J: '..###|...#.|...#.|...#.|#..#.|####.', K: '#..##|#.##.|###..|###..|#.##.|#..##', L: '#...|#...|#...|#...|#...|####', M: '##.##|#####|#.#.#|#...#|#...#|#...#', N: '##..#|##..#|###.#|#.###|#..##|#..##', O: '#####|#...#|#...#|#...#|#...#|#####', P: '#####|#...#|#...#|#####|#....|#....', Q: '#####|#...#|#...#|#...#|#####|...##', R: '#####|#...#|#####|#.##.|#..##|#...#', S: '#####|#....|#####|....#|....#|#####', T: '#####|..#..|..#..|..#..|..#..|..#..', U: '#...#|#...#|#...#|#...#|#...#|#####', V: '#...#|#...#|##.##|.#.#.|.###.|..#..', W: '#...#|#...#|#...#|#.#.#|#####|##.##', X: '##.##|.###.|..#..|..#..|.###.|##.##', Y: '#...#|##.##|.###.|..#..|..#..|..#..', Z: '#####|...##|..##.|.##..|##...|#####' };
const PAINT = ['#e2432e', '#1f6fd6', '#f0a202', '#149a63', '#c2378a', '#7046c9', '#0f97a8', '#e86a1c'];
const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 };

// a body from rows of cells: shared corner points, an edge per cell side, two diagonals per cell. All cells must hang together by their sides
export function body(rows, name = 'shape') {
  if (!Array.isArray(rows) || !rows.length || rows.length > 9 || rows.some(r => typeof r !== 'string' || r.length > 9 || /[^#. ]/.test(r))) throw Error(`${name}: rows are up to 9 lines of up to 9 characters, # for a soft cell and . for nothing.`);
  const cells = []; rows.forEach((r, j) => [...r].forEach((c, i) => { if (c === '#') cells.push([i, rows.length - 1 - j]) })); if (!cells.length) throw Error(`${name} has no cells: draw it with #.`);
  const seen = new Set([0]), todo = [0]; while (todo.length) { const [x, y] = cells[todo.pop()]; cells.forEach(([a, b], k) => { if (!seen.has(k) && Math.abs(a - x) + Math.abs(b - y) === 1) { seen.add(k); todo.push(k) } }) }
  if (seen.size < cells.length) throw Error(`${name} is in pieces: every cell must touch another by a side, not only a corner.`);
  const id = new Map(), pts = [], P = (x, y) => { const k = x + ',' + y; if (!id.has(k)) { id.set(k, pts.length); pts.push([x * CELL, y * CELL]) } return id.get(k) }, E = new Map(), quads = [];
  const edge = (a, b, c, up) => { const k = a < b ? a + '-' + b : b + '-' + a; if (!E.has(k)) E.set(k, { a, b, up, own: [] }); E.get(k).own.push(c) };
  cells.forEach(([x, y], c) => { const q = [P(x, y), P(x + 1, y), P(x + 1, y + 1), P(x, y + 1)]; quads.push(q); edge(q[0], q[1], c, 0); edge(q[3], q[2], c, 0); edge(q[0], q[3], c, 1); edge(q[1], q[2], c, 1) });
  return { pts, quads, edges: [...E.values()], genes: cells.length * 3 + 1 };
}
// one life: the muscles (each cell stretches and shrinks sideways and upward on its own beat) against gravity and a rough floor
export function live(B, g, seconds, { every = 0, line = Infinity } = {}) {
  const n = B.pts.length, x = new Float64Array(n), y = new Float64Array(n), u = new Float64Array(n), v = new Float64Array(n), px = new Float64Array(n), py = new Float64Array(n), C = B.quads.length, W = Math.PI * 2 * (0.6 + 1.6 * g[C * 3]);
  B.pts.forEach(([a, b], i) => { x[i] = a; y[i] = b }); const frames = [], hits = [], N = Math.round(seconds / H), sx = new Float64Array(C), sy = new Float64Array(C), x0 = x.reduce((a, b) => a + b) / n; let bad = false, done = null, lastHit = -1;
  const pull = (a, b, L, k) => { const dx = px[b] - px[a], dy = py[b] - py[a], d = Math.hypot(dx, dy) || 1e-9, m = (d - L) / d * .5 * k; px[a] += dx * m; py[a] += dy * m; px[b] -= dx * m; py[b] -= dy * m };
  for (let s = 0; s <= N; s++) {
    const t = s * H; if (every && s % every === 0) { const f = new Array(n * 2); for (let i = 0; i < n; i++) { f[i * 2] = Math.round(x[i] * 1000); f[i * 2 + 1] = Math.round(y[i] * 1000) } frames.push(f) }
    if (done === null && Math.max(...x) >= line) done = t; if (s === N) break;
    const on = Math.min(1, t / .4); for (let c = 0; c < C; c++) { const p = g[c * 3 + 2] * Math.PI * 2; sx[c] = 1 + on * (g[c * 3] - .5) * .8 * Math.sin(W * t + p); sy[c] = 1 + on * (g[c * 3 + 1] - .5) * .8 * Math.sin(W * t + p + 1.3) }
    for (let i = 0; i < n; i++) { v[i] -= G * H; px[i] = x[i] + u[i] * H; py[i] = y[i] + v[i] * H }
    for (let k = 0; k < IT; k++) {
      for (const e of B.edges) { let r = 0; for (const c of e.own) r += e.up ? sy[c] : sx[c]; pull(e.a, e.b, CELL * r / e.own.length, .9) }
      for (let c = 0; c < C; c++) { const q = B.quads[c], L = CELL * Math.hypot(sx[c], sy[c]); pull(q[0], q[2], L, .7); pull(q[1], q[3], L, .7) }
      for (let i = 0; i < n; i++) if (py[i] < 0) { const deep = -py[i], dx = px[i] - x[i], hold = Math.min(Math.abs(dx), MU * deep + (k ? 0 : MU * G * H * H)); px[i] -= Math.sign(dx) * hold; py[i] = 0 }
    }
    let hard = 0; for (let i = 0; i < n; i++) { if (py[i] === 0 && y[i] > 1e-6) hard = Math.max(hard, -v[i]); u[i] = (px[i] - x[i]) / H * .9985; v[i] = (py[i] - y[i]) / H * .9985; x[i] = px[i]; y[i] = py[i] }
    if (every && hard > 1.2 && t - lastHit > .12) { hits.push([+t.toFixed(2), +hard.toFixed(2)]); lastHit = t }
    if (s % 12 === 0) for (const q of B.quads) { const a = (x[q[2]] - x[q[0]]) * (y[q[3]] - y[q[1]]) - (x[q[3]] - x[q[1]]) * (y[q[2]] - y[q[0]]); if (!(a > CELL * CELL * .35)) { bad = true; break } } // a cell turned inside out: not a body any more
    if (bad && !every) break;
  }
  return { dist: x.reduce((a, b) => a + b) / n - x0, bad, frames, hits, done };
}
// try, keep what went further, change it a little, try again. Every try is counted, and a try that broke the body scores nothing
export function train(B, attempts, seed, race = 0) {
  const R = rng(seed), gauss = () => Math.sqrt(-2 * Math.log(1 - R())) * Math.cos(R() * Math.PI * 2), pool = [], curve = [], kept = []; let best = -Infinity;
  for (let a = 1; a <= attempts; a++) {
    let g; if (a <= Math.min(40, attempts * .15) || !pool.length) { g = Array.from({ length: B.genes }, R) }
    else { const p = pool[Math.floor(R() * R() * pool.length)], q = pool[Math.floor(R() * pool.length)], step = .28 * (1 - a / attempts) + .03, mix = R() < .3; g = p.g.map((v, i) => { let w = mix && R() < .5 ? q.g[i] : v; if (R() < .35) w += gauss() * step; if (i % 3 === 2 && i < B.genes - 1) return w - Math.floor(w); return Math.max(0, Math.min(1, w)) }) }
    const r = live(B, g, TRY), score = r.bad ? -1 : r.dist; if (a === 1) kept.push({ a, g, dist: +r.dist.toFixed(2), bad: r.bad });
    if (!r.bad) { pool.push({ g, score }); pool.sort((m, n) => n.score - m.score); if (pool.length > 14) pool.pop() }
    if (score > best) { best = score; curve.push([a, +score.toFixed(2)]); if (a > 1) kept.push({ a, g, dist: +score.toFixed(2), bad: false }) }
  }
  // a sprinter can fall over later: the best few rehearse the whole race, and the one that gets furthest runs it
  let racer = null; if (race) for (const p of pool) { const r = live(B, p.g, race); if (!r.bad && (!racer || r.dist > racer.dist)) racer = { g: p.g, dist: r.dist } }
  return { best: pool[0], racer, curve, kept };
}
// each body learns in its own worker, two cores left free: the same answer as one after the other, sooner
async function trainAll(shapes, attempts, seed, race) {
  const out = [], todo = shapes.map((s, i) => i), one = async () => { while (todo.length) { const i = todo.shift(); out[i] = await new Promise((ok, no) => { const w = new Worker(fileURLToPath(import.meta.url), { workerData: { learn: true, rows: shapes[i].rows, name: shapes[i].name, attempts, race, seed: seed * 1000 + i * 77 + 5 } }); w.once('message', ok); w.once('error', no) }) } };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(shapes.length, os.cpus().length - 2, 8)) }, one)); return out;
}
if (!isMainThread && workerData?.learn) parentPort.postMessage(train(body(workerData.rows, workerData.name), workerData.attempts, workerData.seed, workerData.race));
export async function make({ shapes, attempts = 500, race = 14, seed = 1, size = [1080, 1920], log = () => {} }) {
  for (const s of shapes) body(s.rows, s.name); // a broken shape is refused before any learning
  const every = Math.round(1 / FPS / H), faults = [], learned = await trainAll(shapes, attempts, seed, race), runs = shapes.map((s, i) => { const B = body(s.rows, s.name), T = learned[i], first = T.kept[0].dist, best = T.best ? T.best.score : 0; log(`${s.name}: attempt 1 went ${first} m, the best of ${attempts} went ${best.toFixed(1)} m`);
    if (best < 1 || best < first * 1.5) faults.push(`${s.name} learned nothing worth showing (${first} m, then ${best.toFixed(1)} m in ${attempts} attempts): more --attempts, another --seed, or a shape with legs to push on`); return { ...s, B, T, best } });
  // the line is set by the bodies themselves: three in four of them can reach it before the race ends
  const top = runs.map(r => r.T.racer?.dist || 0).sort((a, b) => b - a), line = +(Math.max(2, top[Math.ceil(top.length * .75) - 1] * .85)).toFixed(1), lanes = runs.map(r => { const L = live(r.B, (r.T.racer || r.T.best || r.T.kept[0]).g, race, { every, line }); return { name: r.name, frames: L.frames, hits: L.hits, done: L.done, bad: L.bad } });
  const order = lanes.map((l, i) => i).filter(i => lanes[i].done !== null).sort((a, b) => lanes[a].done - lanes[b].done); if (!order.length) faults.push('nobody reached the line in the race: a longer --race, or more --attempts');
  for (const l of lanes) if (l.bad) faults.push(`${l.name} folded inside out during the race: another --seed`);
  // what is shown before the race: the first body's first try in full, then quick cuts, early tries first, each with its real number
  const clips = [], add = (i, k, sec) => { const r = runs[i], m = r.T.kept[k]; if (!m) return; const L = live(r.B, m.g, sec, { every }); clips.push({ i, attempt: m.a, dist: m.dist, seconds: sec, frames: L.frames, hits: L.hits }) };
  add(0, 0, 3.2); const mid = f => r => Math.max(1, Math.round((r.T.kept.length - 1) * f)); [[.25, 1.5], [.6, 1.6], [1, 1.9]].forEach(([f, sec], n) => { const m = Math.min(3, runs.length); for (let k = 0; k < m; k++) { const i = (1 + n * m + k) % runs.length; add(i, mid(f)(runs[i]), sec) } });
  const intro = clips.reduce((a, c) => a + c.seconds, 0), end = order.length ? Math.min(race, lanes[order.at(-1)].done + 1.6) : race;
  return { fps: FPS, seconds: +(intro + end + 1.2).toFixed(3), size, cell: CELL * 1000, line: line * 1000, attempts, intro: +intro.toFixed(3), race: end, bodies: runs.map(r => ({ name: r.name, colour: r.colour, quads: r.B.quads })), clips, lanes: lanes.map(l => ({ ...l, frames: l.frames.slice(0, Math.ceil(end * FPS) + 2) })), order, curves: Object.fromEntries(runs.map((r, i) => [i + ' ' + r.name, r.T.curve])), faults };
}
export function cuesOf(T) { const all = []; let t0 = 0; for (const c of T.clips) { for (const [t, v] of c.hits) all.push({ t: t0 + t, what: `${T.bodies[c.i].name} lands`, v }); t0 += c.seconds } T.lanes.forEach((l, i) => l.hits.forEach(([t, v]) => { if (t < T.race) all.push({ t: T.intro + t, what: `${T.bodies[i].name} lands`, v: v * .7 }) }));
  for (const i of T.order) all.push({ t: T.intro + T.lanes[i].done, what: `${T.bodies[i].name} crosses the line`, v: 9 }); const top = Math.max(1, ...all.map(c => c.v)), out = []; for (const c of all.sort((a, b) => a.t - b.t)) { const q = { t: +c.t.toFixed(2), what: c.what, loud: +(c.v / top).toFixed(2) }, last = out.at(-1); if (last && q.t - last.t < .09) { if (q.loud > last.loud) out[out.length - 1] = q; continue } out.push(q) } return out }

export const page = T => `<!DOCTYPE html><meta charset="utf-8"><title>learn</title><style>html,body{margin:0;background:#cfe0e6;overflow:hidden}canvas{display:block}</style><canvas></canvas><script>
// made by scripts/learn.mjs: the moves, the attempt numbers and the finishing order are data from the simulation; change the drawing, not those
const T = ${JSON.stringify(T).replace(/</g, '\\u003c')};
const cv = document.querySelector('canvas'), c = cv.getContext('2d'), INK = '#17242b', W = T.size[0], Q = T.size[1], F = Q * .72, TALL = Q > W;
const at = (R, t) => { const f = Math.max(0, Math.min(R.length - 1.001, t * T.fps)), i = Math.floor(f), u = f - i, a = R[i], b = R[i + 1] || a; return a.map((v, k) => v + (b[k] - v) * u) };
const dark = (h, k) => '#' + [1, 3, 5].map(i => Math.round(parseInt(h.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');
const midX = P => { let s = 0; for (let i = 0; i < P.length; i += 2) s += P[i]; return s / (P.length / 2) };
function shape(b, P, X, Y, k) { // X, Y: where metre 0 on the floor is drawn; k pixels a millimetre
  const go = () => { c.beginPath(); for (const q of b.quads) { q.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](X + P[p * 2] * k, Y - P[p * 2 + 1] * k)); c.closePath() } }, d = T.cell * k;
  c.save(); c.lineJoin = 'round'; c.lineWidth = d * .42; let lo = 1e9, hi = -1e9; for (let i = 0; i < P.length; i += 2) { lo = Math.min(lo, P[i]); hi = Math.max(hi, P[i]) }
  c.fillStyle = 'rgba(40,30,20,.22)'; c.beginPath(); c.ellipse(X + (lo + hi) / 2 * k + d * .3, Y + d * .28, (hi - lo) / 2 * k + d * .4, d * .3, 0, 0, 7); c.fill();
  for (let i = 5; i > 0; i--) { c.save(); c.translate(i * d * .07, -i * d * .05); c.fillStyle = c.strokeStyle = dark(b.colour, .62); go(); c.fill(); c.stroke(); c.restore() }
  c.fillStyle = c.strokeStyle = b.colour; go(); c.fill(); c.stroke(); c.restore() }
function room(cam, k, far) { // a school gym: a painted wall band and a boarded floor that slide with the camera, so speed can be read
  c.fillStyle = '#dbe8ea'; c.fillRect(0, 0, W, F); c.fillStyle = '#5b98a8'; c.fillRect(0, F - Q * .17 - far, W, Q * .17 + far); c.fillStyle = '#c98f57'; c.fillRect(0, F - far, W, Q); const m = 1000 * k, o = (((-cam * k) % m) + m) % m;
  c.fillStyle = 'rgba(255,255,255,.16)'; for (let x = o - m; x < W + m; x += m) c.fillRect(x, F - Q * .17 - far, m * .5, Q * .17);
  c.strokeStyle = 'rgba(90,50,20,.35)'; c.lineWidth = 3; for (let x = o - 2 * m; x < W + 3 * m; x += m) { c.beginPath(); c.moveTo(x, F - far); c.lineTo(x + (x - W / 2) * .5, Q); c.stroke() } }
const say = (s, x, y, px, o = {}) => { c.font = (o.w || 800) + ' ' + px + 'px "Arial Narrow", Arial, sans-serif'; c.textAlign = o.al || 'left'; c.textBaseline = 'middle'; c.fillStyle = o.fill || INK; c.fillText(s, x, y); return c.measureText(s).width };
const draw = t => { cv.width = innerWidth; cv.height = innerHeight; const z = Math.min(cv.width / W, cv.height / Q); c.fillStyle = '#cfe0e6'; c.fillRect(0, 0, cv.width, cv.height); c.translate((cv.width - W * z) / 2, (cv.height - Q * z) / 2); c.scale(z, z); c.beginPath(); c.rect(0, 0, W, Q); c.clip();
  const U = Math.min(W, Q) / 1080; t = Math.max(0, Math.min(T.seconds, t));
  if (t < T.intro) { let n = 0, s = t; while (n < T.clips.length - 1 && s >= T.clips[n].seconds) s -= T.clips[n++].seconds; const q = T.clips[n], b = T.bodies[q.i], P = at(q.frames, s), k = Math.min(W * .56, Q * .42) / 1200, x0 = midX(q.frames[0]), gone = midX(P) - x0, cam = x0 + Math.max(gone * .55, gone - W * .16 / k); room(cam, k, 0); shape(b, P, W / 2 - cam * k, F, k);
    const y = Q * .13; say(b.name + ', attempt ' + q.attempt.toLocaleString('en-GB'), 70 * U, y, 78 * U); say(Math.max(0, (midX(P) - midX(q.frames[0])) / 1000).toFixed(1) + ' m', 70 * U, y + 84 * U, 60 * U, { w: 600 }); return }
  const s = Math.min(t - T.intro, T.race), n = T.lanes.length, P = T.lanes.map(l => at(l.frames, s)), X = P.map(midX), lead = [...X].sort((a, b) => b - a), k = Math.min(W * .32, Q * .26) / 1200 * (n > 8 ? .7 : 1), gap = Math.min(Q * (TALL ? .3 : .2) / n, 150 * U), far = gap * (n - 1), cam = Math.min(T.line + 200, Math.max(lead[0] - W * .2 / k, W * .3 / k)); room(cam, k, far);
  const lx = W / 2 + (T.line - cam) * k; for (let i = 0; i < 12; i++) { c.fillStyle = i % 2 ? '#fff' : INK; c.fillRect(lx, F - far + (far + 30 * U) / 12 * i, 22 * U, (far + 30 * U) / 12 + 1) }
  for (let i = n - 1; i >= 0; i--) shape(T.bodies[i], P[i], W / 2 - cam * k, F - i * gap, k);
  const got = T.order.filter(i => T.lanes[i].done <= s), px = Math.min(120 * U, W * .84 / Math.max(1, T.order.length) * 1.35); let x = 70 * U; say(got.length ? 'finished' : 'the race', x, Q * .1, 52 * U, { w: 600 }); for (const i of got) x += say(T.bodies[i].name, x, Q * .1 + px * .95, px, { fill: dark(T.bodies[i].colour, .8) }) + px * .14 };
window.film = { seconds: T.seconds, ready: Promise.resolve(), draw }; draw(0);
</script>
`;
export function shapesOf({ word, file }) {
  if (file) { const j = JSON.parse(fs.readFileSync(file, 'utf8')), L = Object.entries(j); if (!L.length) throw Error(`${file} has no shapes in it.`); return L.map(([name, s], i) => { if (s.colour && !/^#[0-9a-f]{6}$/i.test(s.colour)) throw Error(`${name}: colour is six digits, like #e2543a.`); return { name, rows: s.rows, colour: s.colour || PAINT[i % PAINT.length] } }) }
  const w = [...String(word).toUpperCase()].filter(c => c !== ' '), no = w.filter(c => !FONT[c]); if (no.length) throw Error(`No body for ${[...new Set(no)].join(' ')}: letters A to Z and digits only. Draw your own with --shapes.`); if (w.length < 2 || w.length > 26) throw Error('A race needs 2 to 26 letters.');
  return w.map((c, i) => ({ name: c, rows: FONT[c].split('|'), colour: PAINT[i % PAINT.length] }));
}

async function selfTest() {
  let bad = 0; const T = (ok, name, got) => { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok ? '' : '\n     ' + JSON.stringify(got)?.slice(0, 400))) }, no = f => { try { f(); return '' } catch (e) { return e.message } };
  for (const [k, r] of Object.entries(FONT)) { const e = no(() => body(r.split('|'), k)); if (e) T(false, 'letter ' + k, e) }
  T(true, 'every letter and digit is one whole body');
  const A = body(FONT.A.split('|')), still = Array(A.genes).fill(.5), s = live(A, still, 3, { every: 4 });
  T(!s.bad && Math.abs(s.dist) < .02, 'with no muscles a letter stands still: nothing moves by itself', s.dist);
  const top = Math.max(...s.frames.at(-1).filter((_, i) => i % 2)); T(top > 1080 && top <= 1200 && Math.min(...s.frames.at(-1).filter((_, i) => i % 2)) >= 0, 'it keeps its height and never sinks into the floor', top);
  const B = body(['##']), fall = { ...B, pts: B.pts.map(([x, y]) => [x, y + 2]) }, d = live(fall, Array(B.genes).fill(.5), 1, { every: 1 }), land = d.frames.findIndex(f => f[1] <= 0) * H; T(Math.abs(land - Math.sqrt(4 / G)) < .02, 'a 2 m drop takes 0.64 s', land);
  const X = train(A, 160, 3), Y = train(A, 160, 3); T(JSON.stringify(X.curve) === JSON.stringify(Y.curve), 'the same seed learns the same way', 0);
  T(X.best.score > 1 && X.best.score > X.kept[0].dist * 1.5 && X.curve.every((c, i) => !i || c[1] > X.curve[i - 1][1] && c[0] > X.curve[i - 1][0]), 'it gets better, and the curve only holds tries that did', X.curve);
  const again = live(A, X.best.g, TRY); T(Math.abs(again.dist - X.best.score) < 1e-9, 'the best try, run again, goes exactly as far: the number on screen is real', [again.dist, X.best.score]);
  const M = await make({ shapes: shapesOf({ word: 'AH' }), attempts: 160, race: 10, seed: 3 }); T(!M.faults.length && M.order.length && M.order.every((i, k) => !k || M.lanes[i].done >= M.lanes[M.order[k - 1]].done), 'the finishing order is the order they crossed', [M.faults, M.order]);
  T(M.clips[0].attempt === 1 && M.clips.every(c => M.curves[c.i + ' ' + M.bodies[c.i].name].some(q => q[0] === c.attempt) || c.attempt === 1), 'every attempt number shown is one that happened', M.clips.map(c => c.attempt));
  const Z = await make({ shapes: shapesOf({ word: 'AH' }), attempts: 2, race: 2, seed: 3 }); T(Z.faults.some(f => /learned nothing/.test(f)), 'planted fault: two attempts teach nothing, and it says so', Z.faults);
  T(/pieces/.test(no(() => body(['#.', '.#']))) && /No body for !/.test(no(() => shapesOf({ word: 'HI!' }))) && /2 to 26/.test(no(() => shapesOf({ word: 'A' }))) && /up to 9/.test(no(() => body(['##########']))), 'broken shapes and words are refused in plain words', 0);
  const cues = cuesOf(M); T(cues.length > 2 && cues.every((c, i) => c.loud <= 1 && c.t <= M.seconds && (!i || c.t - cues[i - 1].t >= .089)), 'sound cues come one at a time', cues.slice(0, 5));
  if (bad) { console.log(`learn self-test: ${bad} failed`); process.exit(1) } console.log('learn self-test: ok');
}
if (isMainThread && process.argv[1] && ((a, b) => { try { return fs.realpathSync(path.resolve(a)) === fs.realpathSync(b) } catch { return path.resolve(a) === b } })(process.argv[1], fileURLToPath(import.meta.url))) {
  const a = process.argv.slice(2), opt = k => { const i = a.indexOf('--' + k); return i < 0 ? null : a.splice(i, 2)[1] }, num = (k, d, lo, hi) => { const v = opt(k); if (v === null) return d; if (!(+v >= lo && +v <= hi)) { console.error(`--${k} is a number from ${lo} to ${hi}.`); process.exit(1) } return +v };
  const cmd = a[0]; if (cmd === 'test') await selfTest();
  else if (cmd === 'make') {
    const word = opt('word'), file = opt('shapes'), shape = opt('shape') || '9:16', size = { '9:16': [1080, 1920], '16:9': [1920, 1080], '1:1': [1080, 1080] }[shape], attempts = Math.round(num('attempts', 500, 2, 20000)), race = num('race', 14, 2, 60), seed = Math.round(num('seed', 1, 0, 1e6)), d = path.resolve(opt('out') || 'learn'); if (!size) { console.error('--shape is 9:16, 16:9 or 1:1.'); process.exit(1) }
    const M = await make({ shapes: shapesOf({ word: word || 'RACE', file }), attempts, race, seed, size, log: m => console.log(m) }), { faults, curves, ...data } = M, cues = cuesOf(M); fs.mkdirSync(d, { recursive: true });
    fs.writeFileSync(path.join(d, 'tracks.json'), JSON.stringify(data)); fs.writeFileSync(path.join(d, 'cues.json'), JSON.stringify(cues, null, 1)); fs.writeFileSync(path.join(d, 'learned.json'), JSON.stringify(curves, null, 1)); fs.writeFileSync(path.join(d, 'film.html'), page(data));
    for (const f of faults) console.log('REFUSED ' + f);
    console.log(`Learned: ${M.bodies.length} bodies, ${attempts} attempts each. Finishing order: ${M.order.map(i => M.bodies[i].name).join(' ') || 'nobody'}${M.order.length < M.bodies.length ? ` (${M.bodies.length - M.order.length} never got there)` : ''}. ${M.seconds} s, ${cues.length} sound cues. Wrote film.html, tracks.json, cues.json and learned.json in ${d}. Look: node scripts/render.mjs ${path.join(d, 'film.html')} look.jpg --shape ${size.join('x')} --still 1,5,9,${Math.round(M.intro + 4)}`);
    process.exit(faults.length ? 2 : 0);
  } else { console.log('node scripts/learn.mjs make [--word RACE | --shapes shapes.json] [--attempts 500] [--race 14] [--shape 9:16] [--seed 1] [--out <folder>] | test'); process.exit(1) }
}
