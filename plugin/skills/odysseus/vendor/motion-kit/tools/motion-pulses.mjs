// Motion pulses: how a film moves, from block-matching optical flow on small grey frames (no pixels are kept).
// Reports how much of the time nothing moves, the pulses of motion (attack and decay), whether hard cuts are made
// on motion, and whether exits speed up into cuts and entrances slow down after them. Speeds are in frame widths
// per second, so files of any size and frame rate compare. Thresholds are starting values from 13 studied films.
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ffprobeJson } from './lib/run.mjs';
import { findCuts } from './join-profile.mjs';

export const FPS = 30; // join-profile measures cuts at this rate too, so frame numbers agree
const LONG = 160; // longer side of the analysis frame, in pixels
const B = 8; // block size
const R = 6; // coarse search radius at half size: tracks up to about 12 px a frame
const MOVE_PX = 0.3; // a block moves when it shifts more than this per frame (about 0.06 frame widths a second)
const FLAT = 5; // grey standard deviation below which a block has nothing to track
const NOISE = 1.5; // mean grey change below which a block is unchanged: coding noise, not a sub-pixel move
const STILL = 0.01; // a frame is still when under 1 percent of its blocks move
const PULSE_MIN = 0.01; // pulse peaks below this (share moving x speed) are shimmer
const RUN_MIN = 12; // still runs shorter than 0.4 s are not listed
const K = 6; // a frame that looks still is compared with the frame 0.2 s back too: slow drifts show only over time
// product films and graphic reels had 4 to 13% of frames frozen; a minimal type film 40%, footage reels about 30%.
// Cuts on motion ranged from 0 to 56% in the same films, so that share is reported, never judged.
export const LIMITS = { stillShare: 0.2 };
const round = (n, k = 1000) => Math.round(n * k) / k;
const quantile = (arr, q) => { const s = [...arr].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(q * s.length))] : null; };

function halve(img, w, h) {
  const hw = w >> 1;
  const hh = h >> 1;
  const out = new Uint8Array(hw * hh);
  for (let y = 0; y < hh; y++) for (let x = 0; x < hw; x++) {
    const i = 2 * y * w + 2 * x;
    out[y * hw + x] = (img[i] + img[i + 1] + img[i + w] + img[i + w + 1] + 2) >> 2;
  }
  return { img: out, w: hw, h: hh };
}

// difference between an n x n block at (x0, y0) in a and the block moved by (dx, dy) in b; stops early past limit
function cost(a, b, w, x0, y0, dx, dy, n, limit, squared = false) {
  let s = 0;
  for (let y = 0; y < n; y++) {
    let ia = (y0 + y) * w + x0;
    let ib = (y0 + y + dy) * w + x0 + dx;
    for (let x = 0; x < n; x++, ia++, ib++) { const d = a[ia] - b[ib]; s += squared ? d * d : (d < 0 ? -d : d); }
    if (s > limit) return s;
  }
  return s;
}

// best whole-pixel shift around (cx, cy) within r; no shift wins when it is nearly as good (noise is not motion)
function search(a, b, w, h, x0, y0, n, cx, cy, r) {
  const fits = (dx, dy) => x0 + dx >= 0 && y0 + dy >= 0 && x0 + dx + n <= w && y0 + dy + n <= h;
  let best = Infinity;
  let bx = 0;
  let by = 0;
  for (let dy = cy - r; dy <= cy + r; dy++) for (let dx = cx - r; dx <= cx + r; dx++) {
    if (!fits(dx, dy)) continue;
    const s = cost(a, b, w, x0, y0, dx, dy, n, best);
    if (s < best) { best = s; bx = dx; by = dy; }
  }
  if ((bx || by) && Math.abs(cx) <= r && Math.abs(cy) <= r && fits(0, 0)) {
    const zero = cost(a, b, w, x0, y0, 0, 0, n, Infinity);
    if (zero <= best * 1.03 + n * n * 0.25) { bx = 0; by = 0; }
  }
  return { bx, by, fits };
}

function blockShift(p, c, ph, ch, w, h, X, Y) {
  let sum = 0;
  let sq = 0;
  for (let y = Y; y < Y + B; y++) for (let x = X; x < X + B; x++) { const v = p[y * w + x]; sum += v; sq += v * v; }
  const mean = sum / (B * B);
  if (Math.sqrt(Math.max(0, sq / (B * B) - mean * mean)) < FLAT) return null;
  if (cost(p, c, w, X, Y, 0, 0, B, Infinity) / (B * B) < NOISE) return { dx: 0, dy: 0 };
  // coarse: an 8 x 8 block at half size centred on this one, then refine at full size
  const qx = Math.min(Math.max(0, (X >> 1) - (B >> 2)), ph.w - B);
  const qy = Math.min(Math.max(0, (Y >> 1) - (B >> 2)), ph.h - B);
  const coarse = search(ph.img, ch.img, ph.w, ph.h, qx, qy, B, 0, 0, R);
  const fine = search(p, c, w, h, X, Y, B, 2 * coarse.bx, 2 * coarse.by, 2);
  const at = (dx, dy) => (fine.fits(dx, dy) ? cost(p, c, w, X, Y, dx, dy, B, Infinity, true) : null);
  const s0 = at(fine.bx, fine.by);
  const part = (l, r) => (l === null || r === null || l + r - 2 * s0 <= 0 ? 0 : Math.max(-0.5, Math.min(0.5, (l - r) / (2 * (l + r - 2 * s0)))));
  return { dx: fine.bx + part(at(fine.bx - 1, fine.by), at(fine.bx + 1, fine.by)), dy: fine.by + part(at(fine.bx, fine.by - 1), at(fine.bx, fine.by + 1)) };
}

// least-squares fit of v = a0 x + a1 y + a2 (positions from the frame centre)
export function fit3(pts, key) {
  let xx = 0, xy = 0, x1 = 0, yy = 0, y1 = 0, n = 0, rx = 0, ry = 0, r1 = 0;
  for (const p of pts) { xx += p.x * p.x; xy += p.x * p.y; x1 += p.x; yy += p.y * p.y; y1 += p.y; n++; rx += p.x * p[key]; ry += p.y * p[key]; r1 += p[key]; }
  const det = (m) => m[0] * (m[4] * m[8] - m[5] * m[7]) - m[1] * (m[3] * m[8] - m[5] * m[6]) + m[2] * (m[3] * m[7] - m[4] * m[6]);
  const M = [xx, xy, x1, xy, yy, y1, x1, y1, n];
  const d = det(M);
  if (n < 6 || Math.abs(d) < 1e-9) return [0, 0, 0];
  return [0, 1, 2].map((k) => { const m = [...M]; m[k] = rx; m[3 + k] = ry; m[6 + k] = r1; return det(m) / d; });
}

// camera-like motion (zoom, pan) from interior blocks: content leaving the frame at the edges cannot be found, and the
// search then grabs a false match. One pass drops the vectors the first fit explains worst.
function cameraFit(pts, w, h) {
  const inner = pts.filter((p) => Math.abs(p.x) < w / 2 - B && Math.abs(p.y) < h / 2 - B);
  let a = fit3(inner, 'dx');
  let b = fit3(inner, 'dy');
  const res = inner.map((p) => Math.hypot(a[0] * p.x + a[1] * p.y + a[2] - p.dx, b[0] * p.x + b[1] * p.y + b[2] - p.dy));
  const cut = Math.max(0.25, 3 * (quantile(res, 0.5) ?? 0));
  const kept = inner.filter((_, i) => res[i] <= cut);
  if (kept.length >= 6 && kept.length < inner.length) { a = fit3(kept, 'dx'); b = fit3(kept, 'dy'); }
  return { a, b };
}

export function frameMotion(prev, cur, w, h, ph = halve(prev, w, h), ch = halve(cur, w, h)) {
  const nbx = Math.floor(w / B);
  const nby = Math.floor(h / B);
  const pts = [];
  for (let by = 0; by < nby; by++) for (let bx = 0; bx < nbx; bx++) {
    const v = blockShift(prev, cur, ph, ch, w, h, bx * B, by * B);
    if (v) pts.push({ x: bx * B + B / 2 - w / 2, y: by * B + B / 2 - h / 2, dx: v.dx, dy: v.dy });
  }
  const moving = pts.filter((p) => Math.hypot(p.dx, p.dy) > MOVE_PX);
  const frac = moving.length / (nbx * nby);
  const speed = moving.length ? (quantile(moving.map((p) => Math.hypot(p.dx, p.dy)), 0.5) / w) * FPS : 0;
  const mid = (k) => (moving.length ? (quantile(moving.map((p) => p[k]), 0.5) / w) * FPS : 0);
  const { a, b } = cameraFit(pts, w, h);
  return {
    frac: round(frac, 10000), speed: round(speed, 10000), energy: round(frac * speed, 100000),
    dir: [round(mid('dx'), 10000), round(mid('dy'), 10000)], // median, so edge errors do not steer it
    zoom: round(((a[0] + b[1]) / 2) * FPS, 10000), // scale change a second; above 0 is a push in
    pan: [round((a[2] / w) * FPS, 10000), round((b[2] / w) * FPS, 10000)],
  };
}

// small grey frames for the flow, and join-profile's 32 x 18 colour frames for the cuts. Two decodes side by side: some Windows
// builds of ffmpeg cannot write to a stream past the first two ("Bad file descriptor")
const readFrames = (input, w, h, onGrey, onThumb) => Promise.all([readOne(input, `fps=${FPS},scale=${w}:${h}:flags=area,format=gray`, w * h, onGrey), readOne(input, `fps=${FPS},scale=32:18:flags=area,format=rgb24`, 32 * 18 * 3, onThumb)]);
function readOne(input, graph, bytes, onFrame) {
  return new Promise((done, fail) => {
    const child = spawn('ffmpeg', ['-v', 'error', '-i', input, '-an', '-map', '0:v:0', '-vf', graph, '-f', 'rawvideo', 'pipe:1'], { stdio: ['ignore', 'pipe', 'pipe'] });
    const timer = setTimeout(() => child.kill('SIGKILL'), 3600000);
    const reader = (stream, size, cb) => {
      let pending = Buffer.alloc(0);
      stream.on('data', (chunk) => {
        pending = pending.length ? Buffer.concat([pending, chunk]) : chunk;
        while (pending.length >= size) { cb(Buffer.from(pending.subarray(0, size))); pending = pending.subarray(size); }
      });
    };
    reader(child.stdout, bytes, onFrame);
    let err = '';
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (d) => (err += d));
    child.on('error', (e) => { clearTimeout(timer); fail(e.code === 'ENOENT' ? new Error('required tool not found: ffmpeg') : e); });
    child.on('close', (code) => { clearTimeout(timer); code === 0 ? done() : fail(new Error(`motion-pulses could not read ${input}: ${err.trim()}`)); });
  });
}

const smooth = (e) => e.map((v, i) => (i && i < e.length - 1 ? [e[i - 1], v, e[i + 1]].sort((x, y) => x - y)[1] : v));

// pulses inside each shot: peaks of share-moving x speed, split where the motion falls well below both neighbours
export function findPulses(energy, cuts = []) {
  const e = smooth(energy);
  const bounds = [0, ...cuts, e.length];
  const out = [];
  for (let k = 0; k + 1 < bounds.length; k++) {
    const a = bounds[k] + 1;
    const seg = e.slice(a, bounds[k + 1]);
    const peaks = [];
    for (let i = 1; i + 1 < seg.length; i++) {
      if (!(seg[i] >= seg[i - 1] && seg[i] > seg[i + 1] && seg[i] > PULSE_MIN)) continue;
      const last = peaks[peaks.length - 1];
      if (last !== undefined && Math.min(...seg.slice(last, i + 1)) > 0.6 * Math.min(seg[last], seg[i])) { if (seg[i] > seg[last]) peaks[peaks.length - 1] = i; continue; }
      peaks.push(i);
    }
    peaks.forEach((p, m) => {
      const L = m ? peaks[m - 1] : 0;
      const Rt = m + 1 < peaks.length ? peaks[m + 1] : seg.length - 1;
      const argmin = (from, to) => { let j = from; for (let q = from; q <= to; q++) if (seg[q] < seg[j]) j = q; return j; };
      const lv = argmin(L, p);
      const rv = argmin(p, Rt);
      const P = seg[p];
      let up = lv;
      while (up < p && seg[up] < seg[lv] + 0.1 * (P - seg[lv])) up++;
      let dn = p;
      while (dn < rv && seg[dn] > seg[rv] + 0.1 * (P - seg[rv])) dn++;
      out.push({ t: round((a + p) / FPS), start: round((a + lv) / FPS), seconds: round((rv - lv) / FPS), attack: round((p - up) / FPS), decay: round((dn - p) / FPS), peak: round(P, 10000) });
    });
  }
  return out;
}

const mean = (xs) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0);

// motion on both sides of each hard cut, and whether the exit speeds up and the entrance slows down
export function cutMotion(rows, cuts, ref) {
  const e = (i) => (rows[i] && !cuts.includes(i) ? rows[i].energy : null);
  return cuts.flatMap((c) => {
    const pre = [c - 3, c - 2, c - 1].map(e).filter((x) => x !== null);
    const post = [c + 1, c + 2, c + 3].map(e).filter((x) => x !== null);
    if (!pre.length || !post.length) return [];
    const eb = mean(pre);
    const ea = mean(post);
    const kind = eb > 0.3 * ref && ea > 0.3 * ref ? 'moving' : eb < 0.1 * ref && ea < 0.1 * ref ? 'rest' : ea > eb ? 'into-motion' : 'out-of-motion';
    const d = (is) => is.map((i) => rows[i]).filter(Boolean).reduce((s, r) => [s[0] + r.dir[0], s[1] + r.dir[1]], [0, 0]);
    const db = d([c - 3, c - 2, c - 1]);
    const da = d([c + 1, c + 2, c + 3]);
    const norm = Math.hypot(...db) * Math.hypot(...da);
    const speeding = (near, far) => near !== null && far !== null && near > 0.3 * ref && near > 1.25 * far;
    return [{
      t: round(c / FPS), kind, before: round(eb, 10000), after: round(ea, 10000),
      sameDirection: norm > 0 ? round((db[0] * da[0] + db[1] * da[1]) / norm, 100) : null,
      exitSpeedsUp: speeding(e(c - 1), e(c - 5)), entranceSlows: speeding(e(c + 1), e(c + 5)),
    }];
  });
}

export function summarize(rows, cuts, { holds = [], duration = rows.length / FPS, size } = {}) {
  const isCut = new Set(cuts);
  const valid = rows.map((r, i) => Boolean(r) && !isCut.has(i));
  const declared = (i) => holds.some((d) => i / FPS >= d.start && i / FPS < d.end);
  // a drift is measured over K frames, so it means nothing when a cut falls inside that span
  let lastCut = -Infinity;
  const driftKnown = rows.map((r, i) => { if (isCut.has(i)) lastCut = i; return Boolean(r) && r.drift !== undefined && i - lastCut >= K; });
  const drifting = rows.map((r, i) => valid[i] && r.frac < STILL && driftKnown[i] && r.drift >= STILL);
  const still = rows.map((r, i) => valid[i] && r.frac < STILL && !drifting[i]);
  const counted = valid.filter(Boolean).length;
  const open = valid.map((v, i) => v && !declared(i));
  const runs = [];
  let start = null;
  still.forEach((s, i) => {
    const on = s && !declared(i);
    if (on && start === null) start = i;
    if ((!on || i === still.length - 1) && start !== null) { const end = on ? i + 1 : i; if (end - start >= RUN_MIN) runs.push({ start: round(start / FPS, 100), end: round(end / FPS, 100) }); start = null; }
  });
  const energy = rows.map((r, i) => (valid[i] ? r.energy : 0));
  const pulses = findPulses(energy, cuts);
  const ref = quantile(pulses.map((p) => p.peak), 0.5) ?? 0.05;
  const cm = cutMotion(rows, cuts, ref);
  const moving = cm.filter((c) => c.kind === 'moving');
  const share = (xs, n) => (n ? round(xs / n, 100) : null);
  return {
    duration: round(duration), measuredAtFps: FPS, size,
    stillShare: share(still.filter(Boolean).length, counted),
    driftShare: share(drifting.filter(Boolean).length, counted), // slow one-way motion only visible over 0.2 s
    undeclaredStillShare: share(still.filter((s, i) => s && open[i]).length, open.filter(Boolean).length),
    wholeFrameShare: share(rows.filter((r, i) => valid[i] && r.frac > 0.6).length, counted),
    stillRuns: runs.sort((x, y) => (y.end - y.start) - (x.end - x.start)),
    pulses: {
      count: pulses.length, perSecond: round(pulses.length / Math.max(duration, 1e-9), 100),
      attackMedian: quantile(pulses.map((p) => p.attack), 0.5), decayMedian: quantile(pulses.map((p) => p.decay), 0.5),
    },
    cuts: {
      count: cm.length, onMotion: share(moving.length, cm.length), atRest: share(cm.filter((c) => c.kind === 'rest').length, cm.length),
      exitsSpeedUp: share(moving.filter((c) => c.exitSpeedsUp).length, moving.length),
      entrancesSlow: share(moving.filter((c) => c.entranceSlows).length, moving.length),
      sameDirection: share(moving.filter((c) => (c.sameDirection ?? 0) > 0.5).length, moving.length),
    },
    cutRows: cm,
    pulseRows: pulses,
  };
}

export function motionFindings(r, evidence) {
  const out = [];
  if (r.duration >= 6 && r.undeclaredStillShare !== null && r.undeclaredStillShare > LIMITS.stillShare) {
    const longest = r.stillRuns.slice(0, 3).map((s) => `${s.start}-${s.end}s`).join(', ');
    out.push({ id: 'mostly-still', severity: 2, message: `nothing moves in ${Math.round(r.undeclaredStillShare * 100)}% of the undeclared frames (product films and graphic reels: 4 to 13%). Let held frames drift one way into their exit, or declare the still with a reason (minimal and footage films run higher)${longest ? `. Longest: ${longest}` : ''}`, evidence });
  }
  return out;
}

export async function motionPulses({ input, holds = [], keepFrames = false }) {
  const probe = await ffprobeJson(input);
  const v = probe.streams.find((s) => s.codec_type === 'video');
  if (!v) throw new Error(`no video stream in ${input}`);
  const even = (x) => Math.max(2 * B, 2 * Math.round(x / 2));
  const land = v.width >= v.height;
  const w = land ? LONG : even((LONG * v.width) / v.height);
  const h = land ? even((LONG * v.height) / v.width) : LONG;
  const rows = [];
  const thumbs = [];
  const back = []; // the last K frames
  await readFrames(input, w, h, (f) => {
    const half = halve(f, w, h);
    let row = null;
    if (back.length) {
      const p = back[back.length - 1];
      row = frameMotion(p.f, f, w, h, p.half, half);
      if (row.frac < STILL && back.length >= K) {
        const o = back[back.length - K];
        const long = frameMotion(o.f, f, w, h, o.half, half);
        row.drift = long.frac;
        row.driftSpeed = round(long.speed / K, 10000);
        row.driftZoom = round(long.zoom / K, 10000);
      }
    }
    rows.push(row);
    back.push({ f, half });
    if (back.length > K) back.shift();
  }, (t) => thumbs.push(t));
  const cuts = findCuts(thumbs).filter((c) => c > 0 && c < rows.length); // the same hard cuts cue-check uses
  const r = summarize(rows, cuts, { holds, duration: Number(probe.format.duration) || rows.length / FPS, size: `${w}x${h}` });
  return keepFrames ? { ...r, frames: rows } : r;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const a = process.argv.slice(2);
  const opt = (k) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : undefined; };
  const input = a.find((x, i) => !x.startsWith('--') && !['--out', '--holds'].includes(a[i - 1]));
  if (!input) { console.error('usage: motion-pulses.mjs <video> [--out pulses.json] [--frames] [--holds 2.0-3.5,9-10]   (declared holds are left out of the still check)'); process.exit(2); }
  try {
    const holds = (opt('--holds') ?? '').split(',').filter(Boolean).map((s) => { const [x, y] = s.split('-').map(Number); return { start: x, end: y }; });
    const r = await motionPulses({ input, holds, keepFrames: a.includes('--frames') });
    if (opt('--out')) writeFileSync(opt('--out'), JSON.stringify(r, null, 1));
    const { cutRows, pulseRows, frames, ...summary } = r;
    console.log(JSON.stringify({ ...summary, stillRuns: summary.stillRuns.slice(0, 5) }, null, 1));
    for (const f of motionFindings(r, opt('--out') ?? 'motion-pulses')) console.log(`[${f.severity}] ${f.id}: ${f.message}`);
  } catch (e) { console.error(e.message); process.exit(1); }
}
