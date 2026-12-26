import './oops.js'; // plain-English errors
// Stick figures that act: 164 ready actions (walk, climb, sit, type, hammer, bow, cry...) played in order by one or more
// figures, joined smoothly, with planted feet. Drawn by code: free, no AI, no install.
//   node scripts/stickfilm.mjs find "<what they do>" [--limit 8]      node scripts/stickfilm.mjs list
//   node scripts/stickfilm.mjs show <action> --out <folder>            one action as a film, to look at before using it
//   node scripts/stickfilm.mjs check <plan.json>                       feet, joints, times and places, measured on every frame
//   node scripts/stickfilm.mjs make <plan.json> --out <folder>         writes film.html and prints the render command
//   node scripts/stickfilm.mjs test                                    self-test
// The plan: { "size": "1920x1080", "seconds": 12, "paper": "#f6f1e7", "ground": 0.82, "scale": 2.4,
//   "cast": [{ "id": "ana", "x": 0.3, "color": "#1c1c1c", "face": "right" }],
//   "beats": [{ "who": "ana", "do": "walk", "at": 0, "to": 0.5 }, { "who": "ana", "do": "sad-slump", "at": 2.4, "seconds": 2 }],
//   "holds": [{ "who": "ana", "hand": "right", "shape": "box", "at": 3, "until": 6 }] }
// x and to are parts of the frame's width. Guide: guides/style-kits.md, "Ready actions for stick figures".
// Actions and the way a pose becomes a body: vallahrich/stickman-mcp (MIT), only its author-made ones; no motion-capture data.
import fs from 'node:fs';
import path from 'node:path';
import { Refuse, fail, num, oneOf, sizeOf, parseFlags, isMain } from './livefilm.js';
import { sampleClipMotion } from './stickpose.js';

const FILE = JSON.parse(fs.readFileSync(new URL('./stickacts.json', import.meta.url), 'utf8'));
export const ACTS = FILE.acts;
// One walk cycle, cut from the author-made walk-on: its first of three equal strides, moved to start at 0.
{
  const w = ACTS['walk-on'], N = 42, ks = w.keys.filter(k => k.f < N), x0 = ks[0].p.dx, end = w.keys.find(k => k.f === N);
  const move = p => { const q = structuredClone(p); q.dx -= x0; for (const n of ['lFoot', 'rFoot', 'lHand', 'rHand']) if (q[n]) q[n].x -= x0; return q };
  ACTS.walk = { ...w, group: 'Basic (moving & postures)', what: 'Walks at an even, natural pace; repeats for as far as it has to go.', kind: 'loop', loop: true, frames: N, stride: end.p.dx - x0, travel: end.p.dx - x0, marks: {}, keys: ks.map(k => ({ ...k, p: move(k.p) })) };
}
// The library pins the feet of its celebrate-jump to the floor while the body rises: here they leave it.
for (const k of ACTS['celebrate-jump'].keys) if (!k.p.anchor && k.p.dy > 8) for (const n of ['lFoot', 'rFoot']) k.p[n].y = Math.round(k.p.dy * 0.8);
// How far each action really carries the figure, in its own units (a figure is 144 tall), backwards below zero.
for (const a of Object.values(ACTS)) { const e = a.keys[a.keys.length - 1].p; a.goes = a.loop ? a.stride : ((e.dx || 0) - (a.keys[0].p.dx || 0)) * (e.facing ?? 1); if (!a.travel && Math.abs(a.goes) > 100) a.travel = 1 }
const HELP = 'Use: stickfilm.mjs find "<what they do>" | list | show <action> --out <folder> | check <plan.json> | make <plan.json> --out <folder> | test';
const SHAPES = ['box', 'ball', 'cup', 'paper', 'phone', 'stick'];

const words = s => (String(s).toLowerCase().match(/[a-z0-9]+/g) || []).map(w => w.length > 3 ? w.replace(/(ing|ed|es|s)$/, '').replace(/e$/, '') : w);
export function find(q, limit = 8) {
  const w = [...new Set(words(q))].filter(x => !['a', 'the', 'to', 'at', 'and', 'on', 'in', 'he', 'she', 'they', 'is', 'of'].includes(x));
  return Object.entries(ACTS).map(([id, a]) => ({ id, a, s: w.reduce((t, x) => t + (words(id).includes(x) ? 3 : words(a.what).includes(x) ? 1 : 0), 0) })).filter(x => x.s).sort((x, y) => y.s - x.s || x.id.length - y.id.length).slice(0, limit);
}

// Everything the page and the checks share. Self-contained: its source goes into the film page.
export function stickStage(sample, acts, plan) {
  const FPS = 30, W = plan.w, unit = plan.scale, mix = (a, b, t) => a + (b - a) * t;
  const POINTS = ['lFoot', 'rFoot', 'lHand', 'rHand'];
  const shift = (p, dx) => { const q = JSON.parse(JSON.stringify(p)); q.dx = (q.dx || 0) + dx; for (const n of POINTS) if (q[n]) q[n].x += dx; return q };
  const between = (a, b, t) => { // halfway poses for the join; what only one side has is taken from the nearer side
    const o = {}; for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      const x = a[k], y = b[k];
      if (typeof x === 'number' && typeof y === 'number') o[k] = mix(x, y, t); else if (x && y && typeof x === 'object') o[k] = between(x, y, t); else { const v = t < 0.5 ? x : y; if (v !== undefined) o[k] = v }
    } return o;
  };
  const REST = { anchor: 'both', lean: 1, neck: 0, bob: 0, dx: 0, facing: 1, rLeg: { hip: 5, knee: 12 }, lLeg: { hip: -7, knee: 13 }, rArm: { shoulder: -6, elbow: 28 }, lArm: { shoulder: 7, elbow: 28 }, rFoot: { x: 5, y: 0 }, lFoot: { x: -7, y: 0 } };
  const clipOf = (name, keys, frames, travel) => ({ name, fps: FPS, loop: false, frames: Array.from({ length: frames }, () => ({})), strideLength: 0, markers: {}, rig: {}, poseKeys: keys, meta: { kind: 'oneshot', travel: travel ? 'travel' : 'in-place' } });
  const actors = {};
  for (const c of plan.cast) {
    let pose = JSON.parse(JSON.stringify(REST)), side = c.face === 'left' ? -1 : 1, x = c.x * W; pose.facing = side;
    const spans = [], mine = plan.beats.filter(b => b.who === c.id).sort((p, q) => p.at - q.at);
    const first = mine[0]; if (first && first.at <= 0) pose = null; // starts inside the action
    if (pose) spans.push({ from: 0, len: 1, origin: x, clip: clipOf('rest', [{ frame: 0, pose }, { frame: 1, pose }], 2), what: 'standing' });
    mine.forEach((b, i) => {
      const a = acts[b.do], at = Math.round(b.at * FPS), next = mine[i + 1], room = next ? Math.round(next.at * FPS) - at : Math.round(plan.seconds * FPS) - at;
      const way = b.to !== undefined ? (b.to * W - x) / unit : 0, far = Math.abs(way); // in the figure's own units
      if (far) side = Math.sign(way) * (a.goes < 0 ? -1 : 1); else if (b.face) side = b.face === 'left' ? -1 : 1; // an action that backs away faces the other way
      const start = a.keys[0].p.dx || 0, own = a.keys.map(k => { const p = shift(k.p, -start); p.facing = (p.facing ?? 1) * side; return { frame: k.f, ease: k.e, pose: p } });
      const want = b.seconds ? Math.round(b.seconds * FPS) : a.loop && !far ? room : 0;
      // The join: from the pose the figure is in, over 6 to 36 frames, the further the longer; a foot that has to move lifts.
      let lead = 0, half = null, p0 = null;
      if (pose) {
        p0 = shift(pose, -(pose.dx || 0)); const p1 = own[0].pose, d = Math.max(Math.abs(p0.lean - p1.lean), ...['rArm', 'lArm'].flatMap(n => [Math.abs(p0[n].shoulder - p1[n].shoulder), Math.abs(p0[n].elbow - p1[n].elbow), Math.abs((p0[n].spread || 0) - (p1[n].spread || 0)), Math.abs((p0[n].elbowSpread || 0) - (p1[n].elbowSpread || 0))]), ...['rLeg', 'lLeg'].flatMap(n => [Math.abs(p0[n].knee - p1[n].knee), Math.abs(p0[n].hip - p1[n].hip)]),
          Math.abs((p0.bob || 0) + (p0.dy || 0) - (p1.bob || 0) - (p1.dy || 0)) * 3, ...['lHand', 'rHand'].flatMap(n => [p0[n], p1[n]].map(q => q ? Math.hypot(q.x, q.y - 90) * 1.6 : 0)), Math.abs((p0.facing ?? 1) - (p1.facing ?? 1)) * 60);
        lead = Math.round(Math.max(6, Math.min(36, 4 + d / 8)));
        half = between(p0, p1, 0.5); for (const n of ['lFoot', 'rFoot']) if (p0[n] && p1[n] && Math.abs(p0[n].x - p1[n].x) > 2) { half[n].y += n === 'lFoot' ? 5 : 3; half[n[0] + 'Leg'].lift = 3 }
      }
      // a loop repeats as often as the way needs, or as often as fits its time
      const turns = a.loop ? Math.max(1, Math.round(far && a.stride ? far / a.stride : (want ? want - lead : a.frames) / a.frames)) : 1;
      let keys = []; for (let n = 0; n < turns; n++) for (const k of own) keys.push({ ...k, frame: k.frame + n * a.frames, pose: shift(k.pose, n * a.stride) });
      let frames = a.frames * turns; if (a.loop) { keys.push({ frame: frames, ease: 'linear', pose: shift(own[0].pose, turns * a.stride) }); frames++ }
      const speed = want ? frames / Math.max(1, want - lead) : 1; // asked for a length: the action is played faster or slower
      if (want) { keys = keys.map(k => ({ ...k, frame: Math.round(k.frame / speed) })).filter((k, n, l) => !n || k.frame > l[n - 1].frame); frames = keys[keys.length - 1].frame + 1 }
      if (half) { keys = [{ frame: 0, ease: 'in', pose: p0 }, { frame: Math.round(lead / 2), ease: 'out', pose: half }, ...keys.map(k => ({ ...k, frame: k.frame + lead }))]; frames += lead }
      if (far && !a.loop) { const own0 = (keys[keys.length - 1].pose.dx || 0) * (keys[keys.length - 1].pose.facing ?? 1); if (Math.abs(own0) > 1) keys = keys.map(k => { const p = shift(k.pose, 0), s = far / Math.abs(own0); p.dx *= s; for (const n of POINTS) if (p[n]) p[n].x += p.dx - p.dx / s; return { ...k, pose: p } }) }
      if (far && a.loop && a.stride) { const s = far / (turns * a.stride); keys = keys.map(k => { const p = shift(k.pose, 0), x1 = p.dx * s, d = x1 - p.dx; p.dx = x1; for (const n of ['lHand', 'rHand']) if (p[n]) p[n].x += d; for (const n of ['lFoot', 'rFoot']) if (p[n]) p[n].x *= s; return { ...k, pose: p } }) }
      spans.push({ from: at, len: frames, origin: x, clip: clipOf(b.do + i, keys, frames), what: b.do, speed, lead, room, to: b.to, already: b.to !== undefined && far < 3 });
      pose = keys[keys.length - 1].pose; x += (pose.dx || 0) * unit * (pose.facing ?? 1); spans[spans.length - 1].ends = x / W;
      if (a.loop && a.stride && !a.prop && room - frames > 12) { // nobody freezes in the middle of a step: after a walk or a jog the feet come together
        const p0 = shift(pose, -(pose.dx || 0)), p1 = JSON.parse(JSON.stringify(REST)); p1.facing = side; const half = between(p0, p1, 0.5); half.lFoot.y += 5; half.lLeg.lift = 3;
        const mid = between(p0, p1, 0.8); mid.rFoot.y += 3; mid.rLeg.lift = 3;
        spans.push({ from: at + frames - 1, len: 13, origin: x, clip: clipOf('settle' + i, [{ frame: 0, ease: 'in', pose: p0 }, { frame: 5, ease: 'linear', pose: half }, { frame: 9, ease: 'out', pose: mid }, { frame: 12, pose: p1 }], 13), what: 'standing', lead: 12 }); pose = p1;
      }
    });
    actors[c.id] = { ...c, spans };
  }
  const pick = (id, f) => { const s = actors[id].spans; let k = 0; while (k + 1 < s.length && s[k + 1].from <= f) k++; return s[k] };
  // Where every joint of a figure is at second t, in pixels.
  const joints = (id, t) => {
    const f = t * FPS, s = pick(id, f), local = Math.max(0, Math.min(s.len - 1, f - s.from));
    return { ...sample({ clips: { [s.clip.name]: s.clip } }, { action: s.clip.name, clipId: s.clip.name, progress: s.len > 1 ? local / (s.len - 1) : 0, startX: s.origin, endX: s.origin, groundY: plan.h * plan.ground, facing: 1, scale: unit }), what: s.what, joining: local < s.lead };
  };
  return { joints, actors, FPS };
}

export function readPlan(p) {
  if (!p || typeof p !== 'object' || Array.isArray(p)) fail('the plan must be one { } object');
  const [w, h] = sizeOf(p.size), near = id => { const f = find(id, 3).map(x => x.id); return f.length ? ` Close: ${f.join(', ')}.` : ' See: stickfilm.mjs list' };
  const part = (v, n, d) => num(v, n, -0.5, 1.5, d);
  const out = { w, h, seconds: num(p.seconds, 'seconds', 0.2, 600, 10), paper: p.paper || '#f6f1e7', ground: num(p.ground, 'ground', 0.1, 1, 0.82), scale: num(p.scale, 'scale', 0.2, 20, Math.min(w, h) / 450), line: num(p.line, 'line', 1, 20, 6) };
  if (!Array.isArray(p.cast) || !p.cast.length) fail('the plan needs a "cast" list with at least one figure: { "id": "ana", "x": 0.3 }');
  if (!Array.isArray(p.beats)) fail('the plan needs a "beats" list: { "who": "ana", "do": "wave-both", "at": 0 }');
  const obj = (o, n) => { if (!o || typeof o !== 'object' || Array.isArray(o)) fail(`${n} must be one { } object`); return o }, facing = (v, n) => v === undefined ? undefined : oneOf(String(v).toLowerCase(), `${n} face`, ['left', 'right']);
  out.cast = p.cast.map((c, i) => { obj(c, `figure ${i + 1}`); if (!c.id || c.id === '__proto__') fail(`figure ${i + 1} in the cast has no usable id`); return { id: String(c.id), x: part(c.x, `x of ${c.id}`, (i + 1) / (p.cast.length + 1)), color: c.color || '#1c1c1c', face: facing(c.face, c.id) || 'right', head: c.head === 'filled' ? 'filled' : 'open' } });
  const ids = new Set(out.cast.map(c => c.id)); if (ids.size !== out.cast.length) fail('two figures in the cast have the same id');
  const who = (b, n) => { if (!ids.has(String(b.who))) fail(`${n}: there is no "${b.who}" in the cast`); return String(b.who) };
  out.beats = p.beats.map((b, i) => {
    const n = `beat ${i + 1}`; obj(b, n); if (b.to !== undefined && typeof b.to !== 'number') fail(`${n} to must be a number, a part of the width such as 0.5`); if (!Object.hasOwn(ACTS, b.do)) fail(`${n}: there is no action "${b.do}".${near(String(b.do))}`);
    if (b.to !== undefined && !ACTS[b.do].travel) fail(`${n}: "${b.do}" stays on the spot, so it cannot go to ${b.to}. Use walk, jog, skip or crawl to get there`);
    return { who: who(b, n), do: b.do, at: num(b.at, `${n} at`, 0, 600, 0), ...(b.seconds !== undefined && { seconds: num(b.seconds, `${n} seconds`, 0.2, 600) }), ...(b.to !== undefined && { to: part(b.to, `${n} to`) }), ...(b.face !== undefined && { face: facing(b.face, n) }) };
  });
  if (p.holds !== undefined && !Array.isArray(p.holds)) fail('"holds" must be a list: [{ "who": "ana", "hand": "right", "shape": "box" }]');
  const seen = (h, n) => { if (h.until <= h.at) fail(`${n} ends at ${h.until} s, before it starts at ${h.at}`); if (h.at >= out.seconds) fail(`${n} starts at ${h.at} s, after the film ends at ${out.seconds}`); return h };
  out.holds = (p.holds || []).map((o, i) => { obj(o, `hold ${i + 1}`); if (!SHAPES.includes(o.shape)) fail(`hold ${i + 1}: shape must be ${SHAPES.join(', ')}`); return seen({ who: who(o, `hold ${i + 1}`), hand: o.hand === 'left' ? 'left' : o.hand === 'both' ? 'both' : 'right', shape: o.shape, color: o.color || '#d9622b', at: num(o.at, `hold ${i + 1} at`, 0, 600, 0), until: num(o.until, `hold ${i + 1} until`, 0, 600, Math.max(out.seconds, num(o.at, `hold ${i + 1} at`, 0, 600, 0) + 1)) }, `hold ${i + 1}`) });
  return out;
}

// Measured on every frame. bad = stop; notes = look at it.
export function check(plan) {
  const S = stickStage(sampleClipMotion, ACTS, plan), bad = [], notes = [], u = plan.scale, gy = plan.h * plan.ground, N = Math.round(plan.seconds * S.FPS);
  for (const id in S.actors) {
    const sp = S.actors[id].spans, seen = new Set(), say = (list, k, m) => { if (!seen.has(k)) { seen.add(k); list.push(m) } };
    sp.forEach((s, i) => {
      if (s.what === 'standing') return; const end = (s.from + s.len) / S.FPS, name = `${id}: ${s.what} at ${(s.from / S.FPS).toFixed(1)} s`;
      if (sp[i + 1] && s.len > s.room + 6) bad.push(`${name} needs ${(s.len / S.FPS).toFixed(1)} s but the next action starts after ${(s.room / S.FPS).toFixed(1)} s: start that one at ${end.toFixed(1)} or give this one "seconds"`);
      else if (s.from >= N) bad.push(`${name} never happens: the film ends at ${plan.seconds} s`);
      else if (!sp[i + 1] && end > plan.seconds + 0.2) notes.push(`${name} is cut off by the end of the film (it ends at ${end.toFixed(1)} s)`);
      if (s.speed > 2 || s.speed < 0.5) bad.push(`${name} would play at ${s.speed.toFixed(1)} times its speed, which looks wrong: give it ${((s.lead + (s.len - s.lead) * s.speed / 1.9) / S.FPS).toFixed(1)} to ${((s.lead + (s.len - s.lead) * s.speed / 0.55) / S.FPS).toFixed(1)} s`);
      if (s.already) bad.push(`${name} is sent to ${s.to}, where it already stands: leave the beat out, or send it somewhere else`);
      else if (s.to !== undefined && Math.abs(s.ends - s.to) > 0.01) bad.push(`${name} is sent to ${s.to} but ends at ${s.ends.toFixed(2)}`);
      else if (s.to === undefined && Math.abs(s.ends - s.origin / plan.w) > 0.04) notes.push(`${name} carries the figure from ${(s.origin / plan.w).toFixed(2)} to ${s.ends.toFixed(2)} of the width`);
      const last = S.joints(id, (s.from + s.len - 1) / S.FPS).joints, up = (gy - Math.max(last.leftAnkle.y, last.rightAnkle.y)) / u;
      if (sp[i + 1] && up > 12) notes.push(`${name} ends ${up.toFixed(0)} units above the ground, and ${sp[i + 1].what} brings the figure back down to it`);
      const prop = ACTS[s.what]?.prop; if (prop) notes.push(`${name} is acted round a ${prop.replace('-', ' ')}: draw one there (film.joints gives the hands), or the hands work on nothing`);
    });
    let old = null;
    for (let f = 0; f < N; f++) {
      const j = S.joints(id, f / S.FPS), t = (f / S.FPS).toFixed(2), P = j.joints;
      if (Object.values(P).some(p => !Number.isFinite(p.x + p.y))) { say(bad, 'nan', `${id}: a joint has no place at ${t} s`); break }
      if (old) {
        for (const k in P) { const d = Math.hypot(P[k].x - old.P[k].x, P[k].y - old.P[k].y) / u, lim = j.joining || old.joining ? 22 : 34; if (d > lim) say(bad, 'jump' + j.what, `${id}: the ${k.replace(/([A-Z])/g, ' $1').toLowerCase()} jumps ${d.toFixed(0)} units in one frame at ${t} s, in ${j.what}`) }
        for (const k of ['leftAnkle', 'rightAnkle']) { const d = Math.abs(P[k].x - old.P[k].x) / u, down = p => gy - p.y < 0.6 * u; if (down(P[k]) && down(old.P[k]) && d > 2.5 && Math.abs(j.facing) > 0.95 && Math.abs(old.facing) > 0.95) say(notes, 'slide' + j.what, `${id}: a foot on the ground slides ${d.toFixed(1)} units at ${t} s, in ${j.what}`) }
      }
      if (P.head.x < 0 || P.head.x > plan.w) say(notes, 'out', `${id} is outside the picture at ${t} s`);
      if (P.head.y - 20 * u < 0) say(notes, 'high', `${id}'s head is cut off by the top of the picture at ${t} s: a smaller "scale" fits`);
      old = { P, joining: j.joining, facing: j.facing };
    }
  }
  return { bad, notes, S };
}

export function page(plan) {
  const used = Object.fromEntries([...new Set(plan.beats.map(b => b.do))].map(k => [k, { keys: ACTS[k].keys, loop: ACTS[k].loop, frames: ACTS[k].frames, stride: ACTS[k].stride, travel: ACTS[k].travel }]));
  const js = o => JSON.stringify(o).replace(/</g, '\\u003c'), pose = fs.readFileSync(new URL('./stickpose.js', import.meta.url), 'utf8').replace(/^export /gm, '');
  return `<!doctype html><meta charset="utf-8"><title>stick figures</title><style>html,body{margin:0;background:#222}canvas{display:block;max-width:100vw;max-height:100vh}</style><canvas id="c" width="${plan.w}" height="${plan.h}"></canvas><script type="module">
${pose}
const plan = ${js(plan)};
const stage = (${stickStage.toString()})(sampleClipMotion, ${js(used)}, plan);
const c = document.getElementById('c'), g = c.getContext('2d'), u = plan.scale;
const line = (pts, w, col) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)); g.stroke() };
const SHAPE = {
  box: (s) => { g.strokeRect(-s, -s, 2 * s, 2 * s); g.beginPath(); g.moveTo(-s, -s * .3); g.lineTo(s, -s * .3); g.stroke() }, ball: s => { g.beginPath(); g.arc(0, 0, s * .8, 0, 7); g.stroke() },
  cup: s => { g.beginPath(); g.moveTo(-s * .5, -s * .7); g.lineTo(-s * .4, s * .5); g.lineTo(s * .4, s * .5); g.lineTo(s * .5, -s * .7); g.stroke() }, paper: s => g.strokeRect(-s * .6, -s * .8, s * 1.2, s * 1.6),
  phone: s => g.strokeRect(-s * .35, -s * .65, s * .7, s * 1.3), stick: s => { g.beginPath(); g.moveTo(0, -s * 2.6); g.lineTo(0, s); g.stroke() } };
function figure(a, t) {
  const j = stage.joints(a.id, t), S = Object.fromEntries(j.segments.map(s => [s.id, s])), P = j.joints, w = plan.line * u, far = j.facing < -0.05 ? 'right' : 'left', near = far === 'left' ? 'right' : 'left';
  const limb = (side, up, low, pw) => { const A = S[side + '-' + up], B = S[side + '-' + low]; line([{ x: A.x1, y: A.y1 }, { x: A.x2, y: A.y2 }, { x: B.x2, y: B.y2 }], pw, a.color) };
  g.lineCap = g.lineJoin = 'round';
  limb(far, 'upper-arm', 'forearm', w * .8); limb(far, 'thigh', 'shin', w * .88);
  line([P.pelvis, P.chest, P.head], w, a.color); limb(near, 'thigh', 'shin', w);
  g.beginPath(); g.arc(P.head.x, P.head.y, 16.5 * u, 0, 7); g.fillStyle = a.head === 'filled' ? a.color : plan.paper; g.fill(); g.lineWidth = w; g.strokeStyle = a.color; g.stroke();
  limb(near, 'upper-arm', 'forearm', w);
  for (const o of plan.holds) if (o.who === a.id && t >= o.at && t < o.until) { const h = o.hand === 'both' ? { x: (P.leftHand.x + P.rightHand.x) / 2, y: (P.leftHand.y + P.rightHand.y) / 2 } : P[o.hand + 'Hand']; g.save(); g.translate(h.x, h.y); g.strokeStyle = o.color; g.lineWidth = w * .8; SHAPE[o.shape](13 * u); g.restore() }
}
// film.under(g, t) and film.over(g, t): your own set and props, behind and in front of the figures. film.joints(id, t): where the hands are.
window.film = { seconds: plan.seconds, ready: Promise.resolve(), under: null, over: null, joints: (id, t) => stage.joints(id, t).joints,
  draw(t) {
    g.fillStyle = plan.paper; g.fillRect(0, 0, c.width, c.height);
    if (film.under) film.under(g, t); else line([{ x: 0, y: plan.h * plan.ground + plan.line * u / 2 }, { x: plan.w, y: plan.h * plan.ground + plan.line * u / 2 }], Math.max(1, u), '#00000022');
    for (const id in stage.actors) figure(stage.actors[id], t);
    if (film.over) film.over(g, t);
    return c;
  } };
film.draw(0);
</script>
`;
}

function make(plan, dir) {
  const r = check(plan); r.notes.forEach(n => console.log('LOOK  ' + n)); r.bad.forEach(n => console.log('FIX   ' + n));
  if (r.bad.length) fail(`${r.bad.length} thing(s) to fix in the plan first`);
  if (!dir) fail('give --out <folder>'); fs.mkdirSync(dir, { recursive: true });
  const f = path.join(dir, 'film.html'); fs.writeFileSync(f, page(plan)); return f;
}
const one = id => { const a = ACTS[id], way = a.loop && a.stride ? a.stride * 3 : 0, secs = way ? a.frames * 3 / 30 + 0.6 : a.frames / 30 + 1.2; return readPlan({ size: '720x720', seconds: secs, scale: 2, cast: [{ id: 'a', x: a.travel ? 0.15 : 0.5 }], beats: [{ who: 'a', do: id, at: way ? 0 : 0.4, ...(way && { to: 0.15 + Math.min(0.7, way * 2 / 720) }) }] }) };

export function selfTest() {
  const out = []; const ok = (n, v) => out.push([n, !!v]), no = (n, f, re) => { try { f(); ok(n, false) } catch (e) { ok(n, e instanceof Refuse && re.test(e.message)) } };
  const CAPTURED = 'balance bow cheer clap climb-ladder crouch hang-swing hop hurdle kick lift-carry look-around open-door present pull push run-start run shrug sidestep sit-down sneak stand-up step-up think turn-90 turn-around walk-backwards walk-turn wave idle jump point static-pose stop throw'.split(' ');
  ok('164 actions, and none of the ones the library took from motion capture', Object.keys(ACTS).length === 164 && !CAPTURED.some(k => k in ACTS));
  ok('find', find('hammering a nail')[0].id === 'hammer-build' && find('she waves')[0].id === 'wave-both');
  const worst = []; for (const id in ACTS) { const r = check(one(id)); const j = r.bad.filter(x => /jump|no place/.test(x)); if (j.length) worst.push(j[0]) }
  ok('every action plays from standing with no jump' + (worst.length ? ': ' + worst.join('; ') : ''), !worst.length);
  { const w = [], lost = []; for (const id in ACTS) for (const face of ['right', 'left']) { const a = ACTS[id], len = a.frames / 30 + 2; const r = check(readPlan({ size: '1920x1080', scale: 2, seconds: len + 3, cast: [{ id: 'a', x: 0.5, face }], beats: [{ who: 'a', do: id, at: 0.3, face }, { who: 'a', do: 'nod', at: len }] })); const j = r.bad.find(x => /jumps|no place/.test(x)); if (j) w.push(j);
      if (a.travel) { const to = face === 'left' ? 0.25 : 0.75, q = readPlan({ size: '1920x1080', scale: 2, seconds: 20, cast: [{ id: 'a', x: 0.5 }], beats: [{ who: 'a', do: id, at: 0, to }] }), S = check(q).S, e = S.joints('a', 19).joints.pelvis.x / 1920; if (Math.abs(e - to) > 0.03) lost.push(`${id} to ${to} ends at ${e.toFixed(2)}`) } }
    ok('every action, facing both ways, hands over to the next with no jump' + (w.length ? ': ' + w.slice(0, 4).join('; ') : ''), !w.length); ok('every travelling action goes where it is sent, both ways' + (lost.length ? ': ' + lost.join('; ') : ''), !lost.length) }
  { const miss = []; for (let g = 2; g <= 8; g += 0.5) for (const id of ['type-at-desk', 'walk', 'jog', 'seated-idle']) { const r = check(readPlan({ size: '3840x1080', scale: 1, seconds: 12, cast: [{ id: 'a', x: 0.1 }], beats: [{ who: 'a', do: id, at: 1 }, { who: 'a', do: 'nod', at: 1 + g }] })); if (r.bad.length && ACTS[id].frames / 30 / 1.8 + 1.3 < g) miss.push(id + ' ' + g + ': ' + r.bad[0]) } ok('a repeating action fits the time it has' + (miss.length ? ': ' + miss.slice(0, 3).join('; ') : ''), !miss.length) }
  const bads = (b, more = {}) => check(readPlan({ size: '1920x1080', scale: 2, seconds: 12, cast: [{ id: 'a', x: 0.3 }], beats: b, ...more }));
  ok('sent to where it stands is refused', bads([{ who: 'a', do: 'walk', at: 0, to: 0.3 }]).bad.some(x => /already stands/.test(x)));
  ok('seconds quickens a walk that has a place to reach', Math.abs(bads([{ who: 'a', do: 'walk', at: 0, to: 0.6, seconds: 3 }]).S.joints('a', 3).joints.pelvis.x / 1920 - 0.6) < 0.01);
  ok('leaving the picture and standing taller than it are both said', bads([{ who: 'a', do: 'walk', at: 0, to: 1.3 }]).notes.some(x => /outside the picture/.test(x)) && bads([], { scale: 9 }).notes.some(x => /cut off by the top/.test(x)));
  no('a broken cast is refused in words', () => readPlan({ cast: [null], beats: [] }), /figure 1 must be one/);
  no('a broken place is refused in words', () => readPlan({ cast: [{ id: 'a' }], beats: [{ who: 'a', do: 'walk', to: null }] }), /to must be a number/);
  const walk = readPlan({ size: '1920x1080', seconds: 9, scale: 2.4, cast: [{ id: 'a', x: 0.2 }], beats: [{ who: 'a', do: 'walk', at: 0.2, to: 0.6 }, { who: 'a', do: 'sad-slump', at: 7 }] }), rw = check(walk), S = rw.S;
  ok('walk ends where it was sent', Math.abs(S.joints('a', 6.15).joints.pelvis.x / 1920 - 0.6) < 0.01);
  const end = S.joints('a', 6.9).joints; ok('and stands there, feet together, not in the middle of a step', Math.abs(end.leftAnkle.x - end.rightAnkle.x) / 2.4 < 16);
  { const J = check(one('celebrate-jump')).S, up = Math.max(...Array.from({ length: 90 }, (_, k) => { const j = J.joints('a', k / 30).joints; return 720 * 0.82 - Math.max(j.leftAnkle.y, j.rightAnkle.y) })); ok('a jump leaves the ground', up > 30) }
  ok('walking feet do not slide', !rw.notes.some(n => /slides/.test(n) && /in walk/.test(n)));
  const back = check(readPlan({ size: '1920x1080', seconds: 5, scale: 2.4, cast: [{ id: 'a', x: 0.8 }], beats: [{ who: 'a', do: 'walk', at: 0, to: 0.5 }] }));
  ok('and the other way', Math.abs(back.S.joints('a', 4.9).joints.pelvis.x / 1920 - 0.5) < 0.01 && !back.bad.length);
  no('an unknown action is refused with a hint', () => readPlan({ cast: [{ id: 'a' }], beats: [{ who: 'a', do: 'waving' }] }), /no action "waving".*wave/);
  no('an action on the spot cannot travel', () => readPlan({ cast: [{ id: 'a' }], beats: [{ who: 'a', do: 'nod', to: 0.5 }] }), /stays on the spot/);
  no('a stranger is refused', () => readPlan({ cast: [{ id: 'a' }], beats: [{ who: 'b', do: 'nod' }] }), /no "b"/);
  ok('actions that run into each other are caught', check(readPlan({ seconds: 6, cast: [{ id: 'a' }], beats: [{ who: 'a', do: 'sad-slump', at: 0 }, { who: 'a', do: 'cheer' in ACTS ? 'cheer' : 'wave-both', at: 0.5 }] })).bad.some(b => /next action starts/.test(b)));
  ok('a frame alone is the frame in a run', JSON.stringify(S.joints('a', 2.5)) === (S.joints('a', 0), S.joints('a', 4), JSON.stringify(S.joints('a', 2.5))));
  return out;
}

async function main(argv) {
  const [cmd, what, ...rest] = argv;
  if (cmd === 'test') { const r = selfTest(); for (const [n, v] of r) console.log((v ? 'ok   ' : 'FAIL ') + n); const bad = r.filter(x => !x[1]).length; console.log(bad ? `${bad} failed` : `${r.length} passed`); process.exitCode = bad ? 1 : 0; return }
  if (cmd === 'list') { const g = {}; for (const [k, a] of Object.entries(ACTS)) (g[a.group] ??= []).push(k); for (const k of Object.keys(g).sort()) console.log(`${k}: ${g[k].sort().join(', ')}`); return }
  const a = parseFlags(rest, ['out', 'limit']);
  if (cmd === 'find') { const l = find(what || '', num(a.limit, '--limit', 1, 50, 8, true)); if (!l.length) fail('nothing like that. All of them: stickfilm.mjs list'); for (const { id, a: x } of l) console.log(`${id}  ${(x.frames / 30).toFixed(1)} s${x.loop ? ', repeats' : ''}${x.travel ? ', travels' : ''}${x.prop ? ', needs a ' + x.prop : ''}: ${x.what}`); return }
  if (cmd === 'show' || cmd === 'make') {
    if (cmd === 'show' && !Object.hasOwn(ACTS, what)) fail(`there is no action "${what}": stickfilm.mjs find "<what they do>"`);
    const plan = cmd === 'show' ? one(what) : load(what), f = make(plan, a.out);
    console.log(`Wrote ${f}\nNext: node scripts/render.mjs "${f}" "${path.join(path.dirname(f), 'film.mp4')}" --shape ${plan.w}x${plan.h}  (silent; add the voice and sound after)`); return;
  }
  if (cmd === 'check') { const r = check(load(what)); r.notes.forEach(n => console.log('LOOK  ' + n)); r.bad.forEach(n => console.log('FIX   ' + n)); console.log(r.bad.length ? `NOT PASSED: ${r.bad.length} to fix` : 'PASSED: every joint moves smoothly and every action has its time. Now look at the picture.'); process.exitCode = r.bad.length ? 2 : 0; return }
  fail(HELP);
}
function load(f) { if (!f || !fs.existsSync(f)) fail('give the plan file: stickfilm.mjs make plan.json --out <folder>'); let p; try { p = JSON.parse(fs.readFileSync(f, 'utf8')) } catch (e) { fail(`${f} is not valid JSON: ${e.message}`) } return readPlan(p) }
if (isMain(process.argv[1], import.meta.url)) main(process.argv.slice(2)).catch(e => { if (!(e instanceof Refuse)) throw e; console.error(e.message); process.exitCode = 2 });
