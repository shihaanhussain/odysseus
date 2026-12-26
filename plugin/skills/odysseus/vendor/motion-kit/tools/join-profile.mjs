// Finds the joins in a clip, soft ones included, and measures how long each lasts.
// A burst of change counts as a join only if the picture before and after it differs over most of the frame;
// otherwise it is motion inside a shot. Numbers only: no pixels are kept. Thresholds are starting values.
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { run, ffprobeJson } from './lib/run.mjs';

const W = 32;
const H = 18;
const SIZE = W * H * 3;
const FPS = 30;
const FLOOR = 0.006; // mean change per frame below this is never part of a burst
const PIXEL = 0.06; // a pixel has changed when a channel average moves by more than this
const COVER = 0.45; // share of the frame that must differ before and after for a burst to be a join
const GAP = 2; // frames below threshold that do not end a burst
const round = (n, k = 1000) => Math.round(n * k) / k;

async function thumbs(input) {
  const dir = mkdtempSync(join(tmpdir(), 'umd-join-'));
  const file = join(dir, 'frames.rgb');
  try {
    const r = await run('ffmpeg', ['-v', 'error', '-i', input, '-an', '-vf', `fps=${FPS},scale=${W}:${H}:flags=area,format=rgb24`, '-f', 'rawvideo', file], { timeoutMs: 600000 });
    if (r.code !== 0) throw new Error(`join-profile could not read ${input}: ${r.stderr.trim()}`);
    const b = readFileSync(file);
    return Array.from({ length: Math.floor(b.length / SIZE) }, (_, i) => b.subarray(i * SIZE, (i + 1) * SIZE));
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

const meanDiff = (a, b) => { let s = 0; for (let i = 0; i < SIZE; i++) s += Math.abs(a[i] - b[i]); return s / SIZE / 255; };
const coverage = (a, b) => {
  let n = 0;
  for (let i = 0; i < SIZE; i += 3) if ((Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2])) / 765 > PIXEL) n++;
  return n / (W * H);
};
const quantile = (arr, q) => { const s = [...arr].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(q * s.length))] : 0; };

// Hard cuts: one frame-to-frame change far above its neighbours, with most of the picture replaced.
// Found first, so a cut inside a moving stretch is not swallowed by a longer burst. Returns frame numbers.
export function findCuts(frames, change = frames.slice(1).map((f, i) => meanDiff(frames[i], f))) {
  const cuts = [];
  change.forEach((v, i) => {
    if (v < 0.05) return;
    const near = [...change.slice(Math.max(0, i - 4), i), ...change.slice(i + 1, i + 5)];
    if (v < 3 * quantile(near, 0.75) || v < 2 * Math.max(0, ...near.filter((_, k) => k !== 0))) return;
    if (coverage(frames[i], frames[i + 1]) >= COVER) cuts.push(i + 1);
  });
  return cuts;
}

export function findJoins(frames) {
  // e[i] is the change between frame i and frame i + 1
  const raw = frames.slice(1).map((f, i) => meanDiff(frames[i], f));
  const cuts = findCuts(frames, raw);
  const e = [...raw];
  for (const c of cuts) e[c - 1] = Math.min(raw[c - 2] ?? 0, raw[c] ?? 0); // the cut itself is not part of any burst
  const limit = e.map((_, i) => Math.max(FLOOR, 2 * quantile(e.slice(Math.max(0, i - 45), i + 46), 0.4)));
  const bursts = [];
  let cur = null;
  e.forEach((v, i) => {
    if (v > limit[i]) { if (cur && i - cur.b <= GAP + 1) cur.b = i; else { if (cur) bursts.push(cur); cur = { a: i, b: i }; } }
  });
  if (cur) bursts.push(cur);
  const joins = cuts.map((c) => ({ kind: 'cut', start: round(c / FPS), seconds: 0, frames: 0, changed: round(coverage(frames[c - 1], frames[c]), 100) }));
  // a burst never runs across a cut
  const pieces = bursts.flatMap(({ a, b }) => {
    const inside = cuts.map((c) => c - 1).filter((x) => x >= a && x <= b);
    const edges = [a - 1, ...inside, b + 1];
    return edges.slice(0, -1).map((x, k) => ({ a: x + 1, b: edges[k + 1] - 1 })).filter((p) => p.b - p.a >= 1);
  });
  for (const { a, b } of pieces) {
    const changed = coverage(frames[a], frames[b + 1]);
    if (changed < COVER) continue;
    const part = e.slice(a, b + 1);
    const total = part.reduce((x, y) => x + y, 0);
    const peak = part.indexOf(Math.max(...part));
    const kind = part[peak] / total > 0.7 ? 'cut' : 'soft';
    let acc = 0;
    const half = part.findIndex((v) => (acc += v) >= total / 2);
    joins.push({
      kind,
      start: round((kind === 'cut' ? a + peak + 1 : a) / FPS),
      seconds: kind === 'cut' ? 0 : round(part.length / FPS),
      frames: kind === 'cut' ? 0 : part.length,
      changed: round(changed, 100),
      ...(kind === 'soft' ? { halfDoneAt: round((half + 0.5) / part.length, 100) } : {}),
    });
  }
  return joins.sort((x, y) => x.start - y.start);
}

export async function cutTimes({ input }) { return findCuts(await thumbs(input)).map((c) => round(c / FPS)); }

export async function joinProfile({ input }) {
  const probe = await ffprobeJson(input);
  if (!probe.streams.some((s) => s.codec_type === 'video')) throw new Error(`no video stream in ${input}`);
  const joins = findJoins(await thumbs(input));
  const soft = joins.filter((j) => j.kind === 'soft');
  const len = soft.map((j) => j.seconds);
  const notes = [];
  if (!joins.length) notes.push('no joins found: one continuous shot, or joins too slow to stand out from the motion around them');
  return {
    duration: round(Number(probe.format.duration)),
    measuredAtFps: FPS,
    summary: {
      cuts: joins.length - soft.length,
      soft: soft.length,
      ...(soft.length ? { softSeconds: { q1: quantile(len, 0.25), median: quantile(len, 0.5), q3: quantile(len, 0.75), max: Math.max(...len) }, halfDoneAtMedian: quantile(soft.map((j) => j.halfDoneAt), 0.5) } : {}),
    },
    joins,
    notes,
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const input = process.argv[2];
  if (!input) { console.error('usage: join-profile.mjs <video>'); process.exit(2); }
  joinProfile({ input }).then((r) => console.log(JSON.stringify(r, null, 1))).catch((e) => { console.error(e.message); process.exit(1); });
}
