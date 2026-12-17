// node scripts/motioncheck.mjs film.mp4 [--planned planned.json] [--from s] [--to s] [--json out.json]
// Faults too small to see on a sheet, measured frame by frame. Every number is the mean change between two frames
// (grey, 216x384, 0-255). A shot that moves has a steady change; these faults break that rhythm:
//   CADENCE  a layer that steps on 2s, 3s or 4s (grain, a texture, an overlay, a stepped camera) over a moving shot: every
//            p-th change is 1.5x+ the others for 1 s or more. Reads as flicker on flat walls and judder in moves.
//   REPEAT   one frame shown twice inside a moving shot (change under 0.2x the shot's normal), often followed by a double jump.
//   POP      1-4 frames after a cut, part of the frame (1-60 %) changes 4x+ the shot's normal and stays: the cast or a prop
//            appears after the set (an empty set flashes first).
//   FREEZE   3+ identical frames inside a moving stretch.
//   LIGHT    a cadence or a big change that is brightness only (a glow pulsing on a beat, a lamp flaring): gone on locally
//            normalised frames (lightnorm.mjs), so not a fault and not a cut. Printed, never counted.
//   TWOS     a puppet or stop-motion film (--puppet, or project.json with "puppet": true or a style, look or pipeline naming
//            puppet or stop-motion, found beside the film or up to four folders above it): a CADENCE on 2s or a REPEAT whose
//            stepping sits in under 35 % of the frame is the cast on twos, as meant. Printed, never counted. Stepping over more
//            of the frame (a set that boils, a camera on twos) is still a fault. stopmotion.mjs check proves the scene itself.
// Planned moments (a flash or light change on a strike word, a slow-motion hold) go in planned.json, each with what was
// checked (planned.mjs; a bare time is refused); a flag within 0.15 s of one is accepted. Exit 2 when anything unplanned is found. Needs ffmpeg. Learned on Ramayana Part 1 (2026-12-09):
// grain stepping on 3s flickered the whole film and passed a full-frame flash check, a 1 fps sheet and a 12-frame caption check.
import fs from 'node:fs'; import path from 'node:path'; import { plannedOrExit, plannedFor } from './planned.mjs'; import { realCut, normalise, normChange } from './lightnorm.mjs'; import { spawnSync } from 'node:child_process';
const argv = process.argv.slice(2), opt = k => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : null; };
const src = argv[0]; if (!src || !fs.existsSync(src)) { console.error('usage: node scripts/motioncheck.mjs film.mp4 [--planned planned.json] [--json out.json]'); process.exit(1); }
const W = 216, H = 384, N = W * H, FPS = +(opt('fps') || 30), from = +(opt('from') || 0);
const pre = from ? ['-ss', String(from)] : [], len = opt('to') ? ['-t', String(+opt('to') - from)] : [];
const r = spawnSync('ffmpeg', ['-v', 'error', ...pre, ...len, '-i', src, '-vf', `scale=${W}:${H}:flags=area,format=gray`, '-f', 'rawvideo', '-'], { maxBuffer: 2 ** 31 });
const b = r.stdout, n = Math.floor((b ? b.length : 0) / N); if (!n) { console.error((r.stderr || '').toString()); process.exit(1); }
const d = new Float64Array(n), area = new Float64Array(n);
for (let i = 1; i < n; i++) { let s = 0, c = 0; const o = i * N, p = o - N; for (let k = 0; k < N; k++) { const a = Math.abs(b[o + k] - b[p + k]); s += a; if (a > 24) c++; } d[i] = s / N; area[i] = c / N; }
const diff = (x, y) => { let s = 0; for (let k = 0; k < N; k += 3) s += Math.abs(b[x * N + k] - b[y * N + k]); return s / (N / 3); };
const med = a => { const s = [...a].filter(Number.isFinite).sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };
const t = i => +(from + i / FPS).toFixed(2);
// the puppet look, declared: a flag, or the project the film sits in
const declared = () => { if (argv.includes('--puppet')) return '--puppet'; let d = path.dirname(path.resolve(src));
  for (let k = 0; k < 5; k++) { const f = path.join(d, 'project.json'); if (fs.existsSync(f)) { try { const P = JSON.parse(fs.readFileSync(f, 'utf8')); if (P.puppet === true || /stop.?motion|puppet/i.test([P.style, P.look, P.pipeline].join(' '))) return f; } catch { } return null; } const up = path.dirname(d); if (up === d) break; d = up; } return null; };
const PUPPET = declared(), BW = 18, BH = 24, NB = (W / BW) * (H / BH);
// mean change of each 18x24 block between frames x and y
const bdiff = (x, y) => { const o = new Float64Array(NB); for (let yy = 0; yy < H; yy++) for (let xx = 0; xx < W; xx++) o[((yy / BH) | 0) * (W / BW) + ((xx / BW) | 0)] += Math.abs(b[x * N + yy * W + xx] - b[y * N + yy * W + xx]); for (let k = 0; k < NB; k++) o[k] /= BW * BH; return o; };
// the share of the frame that steps: blocks whose change on the stepping frames is well over their change on the held ones
const stepShare = (steps, holds) => { let c = 0; for (let k = 0; k < NB; k++) { const s = med(steps.map(v => v[k])), h = med(holds.map(v => v[k])); if (s > h * 1.5 + 1) c++; } return c / NB; };
const cuts = [0]; for (let i = 1; i < n; i++) if (d[i] > 14 && area[i] > 0.25 && realCut(j => b.subarray(j * N, (j + 1) * N), i, n, W, H)) cuts.push(i); cuts.push(n); // a light flare is not a cut (lightnorm.mjs)
const flags = [], NF = new Map(), nf = j => { if (!NF.has(j)) NF.set(j, normalise(b.subarray(j * N, (j + 1) * N), W, H, 5, false)); return NF.get(j); }; // grain stays grain: only the local mean goes (lightnorm.mjs)
for (let c = 0; c + 1 < cuts.length; c++) {
  const a = cuts[c], z = cuts[c + 1], shot = Array.from(d.slice(a + 1, z)), normal = med(shot.slice(5));
  // POP
  if (c > 0) for (let k = a + 1; k <= Math.min(a + 4, z - 3); k++)
    if (d[k] > Math.max(2.5, normal * 4) && area[k] > 0.01 && area[k] < 0.6 && diff(k, k + 2) < diff(k - 1, k + 2) * 0.5)
      flags.push({ kind: 'POP', t: t(k), note: `${k - a} frame(s) of set after the cut, then ${(area[k] * 100).toFixed(0)} % of the frame changes (normal ${normal.toFixed(2)}, here ${d[k].toFixed(2)})` });
  // REPEAT and FREEZE
  let run = 0;
  for (let i = a + 3; i < z - 3; i++) {
    const m = med([d[i - 3], d[i - 2], d[i - 1], d[i + 1], d[i + 2], d[i + 3]]);
    if (d[i] < 0.02 && m > 0.35) run++; else { if (run >= 2) flags.push({ kind: 'FREEZE', t: t(i - run), note: `${run + 1} identical frames in a moving stretch` }); run = 0; }
    if (m >= 0.35 && m < 10 && d[i] < m * 0.2 && d[i] >= 0.02) flags.push({ kind: 'REPEAT', i, t: t(i), note:`change ${d[i].toFixed(2)} vs normal ${m.toFixed(2)}${d[i + 1] > m * 1.6 ? ', then a double jump' : ''}` });
  }
  // CADENCE: per 1 s window, the strongest phase of period 2, 3 or 4 against the rest
  for (let w = a + 1; w + FPS <= z; w += Math.round(FPS / 2)) {
    const seg = Array.from(d.slice(w, w + FPS)); if (med(seg) < 0.3) continue;
    for (const p of [2, 3, 4]) {
      const ph = Array.from({ length: p }, (_, q) => med(seg.filter((_, i) => (i % p) === q)));
      const hi = Math.max(...ph), rest = med(ph.filter(x => x !== hi).concat(ph.length === 2 ? [Math.min(...ph)] : []));
      if (rest > 0 && hi > rest * 1.5 && hi - rest > 0.4) {
        // a light that pulses on a beat steps the brightness only: on normalised frames (lightnorm.mjs) the cadence is gone
        const nd = Array.from({ length: FPS }, (_, i) => w + i >= 1 ? normChange(nf(w + i - 1), nf(w + i)) : 0);
        const nph = Array.from({ length: p }, (_, q) => med(nd.filter((_, i) => (i % p) === q))), nhi = Math.max(...nph), nrest = med(nph.filter(x => x !== nhi).concat(nph.length === 2 ? [Math.min(...nph)] : []));
        if (!(nhi > nrest * 1.5 && nhi - nrest > 0.4)) { flags.push({ kind: 'LIGHT', t: t(w), note: `every ${p}th frame changes ${(hi / rest).toFixed(1)}x the others, but only in brightness (${(nhi / (nrest || 1)).toFixed(1)}x on normalised frames): a light pulsing, not a layer stepping` }); break; }
        flags.push({ kind: 'CADENCE', w, p, t: t(w), note:`every ${p}th frame changes ${(hi / rest).toFixed(1)}x the others (${hi.toFixed(2)} vs ${rest.toFixed(2)}): a layer steps on ${p}s` }); break; }
    }
  }
}
// a puppet film: stepping on twos that stays inside the cast's part of the frame is the look; over the set or the camera it is not
if (PUPPET) for (const f of flags) {
  let share = null;
  if (f.kind === 'CADENCE' && f.p === 2) { const s = [], h = []; for (let i = 1; i < FPS && f.w + i < n; i++) (d[f.w + i] >= d[f.w + i - 1] ? s : h).push(bdiff(f.w + i - 1, f.w + i)); if (s.length && h.length) share = stepShare(s, h); }
  if (f.kind === 'REPEAT' && f.i + 1 < n) share = stepShare([bdiff(f.i, f.i + 1)], [bdiff(f.i - 1, f.i)]);
  if (share === null) continue;
  if (share < 0.35) { f.kind = 'TWOS'; f.note += `; the stepping covers ${(share * 100).toFixed(0)} % of the frame: the cast on twos, the puppet look (${PUPPET})`; }
  else f.note += `; the stepping covers ${(share * 100).toFixed(0)} % of the frame: the set or the camera steps, not only the cast`;
}
// merge neighbours of the same kind (within 1 s) so one fault is one line
const merged = []; for (const f of flags.sort((x, y) => x.t - y.t)) { const l = merged.findLast(m => m.kind === f.kind); if (l && f.t - l.to <= 1) { l.to = f.t; l.count++; } else merged.push({ ...f, to: f.t, count: 1 }); }
const pf = opt('planned'), planned = plannedOrExit(pf);
const isPlanned = f => !!plannedFor(planned, f.t, f.to);
const bad = merged.filter(f => f.kind !== 'LIGHT' && f.kind !== 'TWOS' && !isPlanned(f));
console.log(`${n} frames, ${cuts.length - 2} cuts. ${merged.length} motion flags, ${bad.length} unplanned.`);
for (const f of merged) console.log(`${isPlanned(f) ? 'planned ' : ''}${f.kind}  ${f.t}${f.to > f.t ? '-' + f.to : ''} s${f.count > 1 ? ` (${f.count}x)` : ''}: ${f.note}`);
const by = k => bad.filter(f => f.kind === k).length;
if (bad.length) console.log(`\nFix: CADENCE ${by('CADENCE')} (make every overlay layer change every frame, or not at all), REPEAT ${by('REPEAT')} (re-render or retime the frame; never blend), POP ${by('POP')} (start the shot after the cast is in), FREEZE ${by('FREEZE')}.`);
if (opt('json')) fs.writeFileSync(opt('json'), JSON.stringify({ frames: n, flags: merged, unplanned: bad }, null, 1));
process.exitCode = bad.length ? 2 : 0; // not process.exit(): exiting at once with output still in a pipe can hang the process (seen nested under rigidcheck)
