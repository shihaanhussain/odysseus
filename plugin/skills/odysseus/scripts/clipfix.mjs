#!/usr/bin/env node
// Fixes for raw footage that the rest of Odysseus did not have: shaky, interlaced, grainy, tilted, letterboxed clips, a face or
// plate to blur, a light proxy to edit with, and a clip played backwards. Each command re-encodes once (H.264, CRF 18, sound copied
// where it can be), never touches the source, and prints what it wrote and how long it is.
//   node scripts/clipfix.mjs steady <in> [--strength 16]          smooths hand shake (ffmpeg deshake; a tripod shot needs none)
//   node scripts/clipfix.mjs deinterlace <in>                     removes the comb lines of old camcorder or TV footage (bwdif)
//   node scripts/clipfix.mjs denoise <in> [--amount 4]            calms low-light grain (hqdn3d; 2 light .. 8 heavy, soft past that)
//   node scripts/clipfix.mjs straighten <in> --deg -1.5           levels a tilted horizon, zoomed just enough to hide the corners
//   node scripts/clipfix.mjs bars <in>                            finds black bars and crops them off (cropdetect, then crop)
//   node scripts/clipfix.mjs blur <in> --box x,y,w,h [--from 2 --to 5]   blurs one area (a face, a number plate) for that span
//   node scripts/clipfix.mjs proxy <in> [--height 540]            a small, fast-to-scrub copy to cut with (never larger than the source); relink to the original
//   node scripts/clipfix.mjs reverse <in>                         plays it backwards, sound too (held in memory: keep it under a minute)
//   node scripts/clipfix.mjs gif <in> [--width 960] [--fps 20] [--from 2 --to 5]   a GIF with its own palette (two passes), never wider than the source
//                            gif <in> --pixel [--times 3]         pixel art: scaled by a whole number with hard edges, no dither
//   node scripts/clipfix.mjs shake <in> [--kind breath|handheld|walk] [--amount 1] [--seed 1]   adds held-camera movement to a locked-off
//                                                                 clip or render, zoomed just enough that no edge shows; no sound change
//                            shake --track 120 --fps 30 [--kind ..] the same movement as numbers (JSON) for a three.js or Blender camera
// Every command takes --out. Times are seconds. Trims, joins and quality-free cuts: scripts/lossless.mjs; resizing and speed: fit.mjs.
// Built from: kajisho5/ffmpeg-skill (MIT, ideas only, our own code): stabilize, deinterlace, denoise, straighten, cropdetect, redact,
// proxy and reverse, the jobs that suite had and Odysseus did not. mattdesl/gifenc (MIT, idea only: a small GIF export with its own
// palette; ffmpeg makes ours) and EatTheFuture/camera_shakify (code GPL-3.0, ideas only, none of its code or data: camera shake as a
// ready track laid over a finished camera). Our shake is three slow sine waves per axis, sized from guides/camera.md.
import './oops.js'; // plain-English errors
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const FF = process.env.ODYSSEUS_FFMPEG || 'ffmpeg', FP = process.env.ODYSSEUS_FFPROBE || 'ffprobe';
const run = (bin, a) => { const r = spawnSync(bin, a, { encoding: 'utf8', maxBuffer: 1 << 28 }); if (r.error) throw Error(`${bin} was not found: install ffmpeg (guides/tools/ffmpeg.md) and run this again`); return r; };
const ENC = ['-c:v', 'libx264', '-crf', '18', '-preset', 'medium', '-pix_fmt', 'yuv420p'];

// the zoom that hides the empty corners after turning a w x h picture by deg degrees
export function rotZoom(w, h, deg) { const a = Math.abs(deg) * Math.PI / 180; return +Math.max((w * Math.cos(a) + h * Math.sin(a)) / w, (w * Math.sin(a) + h * Math.cos(a)) / h).toFixed(4); }
// "x,y,w,h" -> numbers, or null
export function box(s) { const p = String(s ?? '').split(',').map(Number); return p.length === 4 && p.every(n => Number.isInteger(n) && n >= 0) && p[2] > 0 && p[3] > 0 ? p : null; }
// the crop most frames agree on, from cropdetect's lines
export function commonCrop(text) { const n = {}; for (const m of String(text).matchAll(/crop=(\d+:\d+:\d+:\d+)/g)) n[m[1]] = (n[m[1]] || 0) + 1; const best = Object.entries(n).sort((a, b) => b[1] - a[1])[0]; return best ? best[0] : null; }
// GIF: a frame lasts a whole number of hundredths of a second, so only these rates play evenly
export const GIF_FPS = [10, 20, 25, 50];
export function gifFilter(o, info) {
  const pal = o.pixel ? ['palettegen=max_colors=256:reserve_transparent=0', 'paletteuse=dither=none'] : ['palettegen=stats_mode=diff', 'paletteuse=dither=bayer:bayer_scale=5:diff_mode=rectangle'];
  const size = o.pixel ? `scale=iw*${o.times}:ih*${o.times}:flags=neighbor` : `scale=${Math.min(o.width, info.w)}:-2:flags=lanczos`;
  return `fps=${o.fps},${size},split[a][b];[a]${pal[0]}[p];[b][p]${pal[1]}`;
}
// Held-camera movement. amp: the largest move as a share of the frame height; roll in degrees; hz: the three waves of each axis.
// Handheld follows guides/camera.md (a cycle every 18 to 26 frames at 24 fps: 0.9 to 1.3 Hz); breath is a tripod with a person behind it.
export const SHAKES = { breath: { amp: 0.0025, roll: 0.08, hz: [0.23, 0.41, 0.67] }, handheld: { amp: 0.007, roll: 0.25, hz: [0.93, 1.31, 2.17] }, walk: { amp: 0.015, roll: 0.5, hz: [1.83, 0.97, 2.89] } };
const WEIGHT = [0.6, 0.3, 0.1]; // sums to 1, so a wave sum never passes its amplitude
// nine phases from the seed (three per axis: x, y, roll), the same on every machine
export function phases(seed) { let v = (Math.floor(seed) * 2654435761 + 12345) >>> 0; return Array.from({ length: 9 }, () => { v = (Math.imul(v, 1664525) + 1013904223) >>> 0; return +(v / 4294967296 * 2 * Math.PI).toFixed(4); }); }
const AXIS = [1, 1.13, 0.71]; // x, y and roll run at slightly different speeds, so the path never repeats as a circle
// where the camera is at t seconds: x and y as shares of the frame height, roll in degrees
export function shakeAt(kind, t, seed = 1, amount = 1) {
  const k = SHAKES[kind], ph = phases(seed), wave = a => WEIGHT.reduce((sum, w, i) => sum + w * Math.sin(2 * Math.PI * k.hz[i] * AXIS[a] * t + ph[a * 3 + i]), 0);
  return { x: +(k.amp * amount * wave(0)).toFixed(6), y: +(k.amp * amount * wave(1)).toFixed(6), roll: +(k.roll * amount * wave(2)).toFixed(5) };
}
// the same waves as an ffmpeg expression in t (no commas, so it needs no escaping inside a filter)
const waveExpr = (k, a, ph) => WEIGHT.map((w, i) => `${w}*sin(${+(2 * Math.PI * k.hz[i] * AXIS[a]).toFixed(5)}*t+${ph[a * 3 + i]})`).join('+');
// the crop that follows the track inside the turned picture: small enough that neither the move nor the turn reaches an edge
export function shakePlan(kind, info, seed = 1, amount = 1) {
  const k = SHAKES[kind], px = k.amp * amount * info.h, roll = k.roll * amount, zr = rotZoom(info.w, info.h, roll);
  const ch = Math.floor((info.h / zr - 2 * px * Math.max(1, info.h / info.w) - 2) / 2) * 2, cw = Math.floor(ch * info.w / info.h / 2) * 2; // 2 px spare for rounding
  return { px: +px.toFixed(2), roll, cw, ch, zoom: +(info.h / ch).toFixed(3) };
}
export function shakeFilter(kind, info, seed = 1, amount = 1) {
  const k = SHAKES[kind], ph = phases(seed), p = shakePlan(kind, info, seed, amount);
  return `rotate=a='${+(p.roll * Math.PI / 180).toFixed(6)}*(${waveExpr(k, 2, ph)})':ow=iw:oh=ih,crop=w=${p.cw}:h=${p.ch}:x='(iw-ow)/2+${p.px}*(${waveExpr(k, 0, ph)})':y='(ih-oh)/2+${p.px}*(${waveExpr(k, 1, ph)})',scale=${info.w}:${info.h}:flags=lanczos`;
}
// the filter each command runs (pure, so the self-test can check it)
export function filter(cmd, o, info) {
  if (cmd === 'steady') return `deshake=rx=${o.strength}:ry=${o.strength}`;
  if (cmd === 'deinterlace') return 'bwdif=mode=send_frame';
  if (cmd === 'denoise') return `hqdn3d=${o.amount}:${o.amount}:${o.amount * 1.5}:${o.amount * 1.5}`;
  if (cmd === 'straighten') { const z = rotZoom(info.w, info.h, o.deg); return `rotate=${o.deg}*PI/180,scale=iw*${z}:-2,crop=${info.w}:${info.h}`; }
  if (cmd === 'proxy') return `scale=-2:'min(ih,${o.height})'`;
  if (cmd === 'reverse') return 'reverse';
  if (cmd === 'blur') { const [x, y, w, h] = o.box, en = o.to > o.from ? `:enable='between(t,${o.from},${o.to})'` : ''; return `[0:v]split[a][b];[b]crop=${w}:${h}:${x}:${y},boxblur=lr='min(w,h)/5':lp=3:cr='min(cw,ch)/5':cp=3[c];[a][c]overlay=${x}:${y}${en}[v]`; }
  return null;
}

function probe(f) {
  const q = run(FP, ['-v', 'error', '-show_entries', 'stream=codec_type,width,height:format=duration', '-of', 'json', f]);
  if (q.status) throw Error(`ffprobe could not read ${f}: ${String(q.stderr).trim().split('\n').pop()}`);
  const j = JSON.parse(q.stdout), v = j.streams.find(s => s.codec_type === 'video');
  if (!v) throw Error(`${f} has no picture`);
  return { w: v.width, h: v.height, secs: +j.format.duration || 0, sound: j.streams.some(s => s.codec_type === 'audio') };
}

if (process.argv[1] && ((a, b) => { try { return fs.realpathSync(path.resolve(a)) === fs.realpathSync(b) } catch { return path.resolve(a) === b } })(process.argv[1], fileURLToPath(import.meta.url))) {
  const argv = process.argv.slice(2), o = {}, pos = [];
  for (let i = 0; i < argv.length; i++) if (argv[i] === '--pixel') o.pixel = true; else if (argv[i].startsWith('--')) o[argv[i].slice(2)] = argv[++i]; else pos.push(argv[i]);
  const CMDS = ['steady', 'deinterlace', 'denoise', 'straighten', 'bars', 'blur', 'proxy', 'reverse', 'gif', 'shake'];
  const USE = `node scripts/clipfix.mjs <${CMDS.join('|')}> <in> [options] [--out x.mp4]   (top of the file lists each command's options)`;
  const [cmd, f] = pos, fail = m => { console.error(m); process.exit(1); };
  if (cmd === 'test') {
    const ok = (c, t) => { if (!c) fail('FAIL ' + t); };
    ok(rotZoom(1920, 1080, 0) === 1 && rotZoom(1920, 1080, 2) > 1.03 && rotZoom(1920, 1080, -2) === rotZoom(1920, 1080, 2), 'straighten zoom');
    ok(box('10,20,100,50').join() === '10,20,100,50' && box('1,2,3') === null && box('1,2,0,4') === null && box('a,b,c,d') === null, 'box');
    ok(commonCrop('x crop=1920:800:0:140 y crop=1920:800:0:140 crop=1920:1080:0:0') === '1920:800:0:140' && commonCrop('nothing') === null, 'common crop');
    ok(/between\(t,2,5\)/.test(filter('blur', { box: [1, 2, 3, 4], from: 2, to: 5 })) && !/enable/.test(filter('blur', { box: [1, 2, 3, 4], from: 0, to: 0 })), 'blur span');
    ok(/palettegen=stats_mode=diff/.test(gifFilter({ fps: 20, width: 960 }, { w: 320, h: 240 })) && /scale=320:-2/.test(gifFilter({ fps: 20, width: 960 }, { w: 320, h: 240 })), 'a GIF is never wider than its source');
    ok(/flags=neighbor/.test(gifFilter({ fps: 20, pixel: true, times: 3 }, { w: 64, h: 64 })) && /dither=none/.test(gifFilter({ fps: 20, pixel: true, times: 3 }, { w: 64, h: 64 })), 'pixel art: hard edges, no dither');
    ok(GIF_FPS.every(f => Number.isInteger(100 / f)) && !Number.isInteger(100 / 30), 'GIF rates are whole hundredths of a second');
    for (const kind of Object.keys(SHAKES)) { // the planted fault: a track that leaves the margin would bring a black edge in
      const k = SHAKES[kind], pts = Array.from({ length: 600 }, (_, i) => shakeAt(kind, i / 30, 7)), mean = pts.reduce((a, p) => a + p.x, 0) / pts.length;
      ok(pts.every(p => Math.abs(p.x) <= k.amp && Math.abs(p.y) <= k.amp && Math.abs(p.roll) <= k.roll), `${kind}: the track stays inside its amplitude`);
      ok(Math.abs(mean) < k.amp * 0.2 && new Set(pts.map(p => p.x)).size > 500, `${kind}: it moves, around the centre`);
      for (const [w, h] of [[1920, 1080], [1080, 1920], [320, 240]]) { const p = shakePlan(kind, { w, h }, 7, 3), slackY = h / rotZoom(w, h, p.roll) - p.ch, slackX = w / rotZoom(w, h, p.roll) - p.cw; ok(slackY >= 2 * p.px && slackX >= 2 * p.px && p.cw % 2 === 0 && p.ch % 2 === 0, `${kind} ${w}x${h}: the crop never reaches an edge, even at --amount 3`); }
    }
    ok(JSON.stringify(shakeAt('handheld', 1.5, 4)) === JSON.stringify(shakeAt('handheld', 1.5, 4)) && shakeAt('handheld', 1.5, 4).x !== shakeAt('handheld', 1.5, 5).x, 'the same seed gives the same track, another seed another');
    ok(!/,/.test(shakeFilter('walk', { w: 320, h: 240 }).replace(/,crop=|,scale=/g, '')), 'the shake expressions hold no comma');
    console.log('clipfix self-test: ok'); process.exit(0);
  }
  if (!CMDS.includes(cmd)) fail(USE);
  const kind = o.kind || 'handheld', numOf = (k, d, lo, hi) => { const v = o[k] === undefined ? d : Number(o[k]); if (!Number.isFinite(v) || v < lo || v > hi) fail(`--${k} is a number from ${lo} to ${hi}`); return v; };
  if (cmd === 'shake' && !SHAKES[kind]) fail(`--kind is breath, handheld or walk (not "${kind}")`);
  if (cmd === 'shake' && o.track !== undefined) { // the track as numbers, for a camera in code
    const n = numOf('track', 0, 1, 100000), fps = numOf('fps', 30, 1, 240), seed = numOf('seed', 1, 0, 1e9), amount = numOf('amount', 1, 0.1, 3);
    console.log(JSON.stringify({ kind, seed, amount, fps, unit: 'x and y are shares of the frame height (three.js: times the visible height at the subject), roll is degrees; add them to the finished camera, never feed them back into it', frames: Array.from({ length: n }, (_, i) => shakeAt(kind, i / fps, seed, amount)) }, null, 1)); process.exit(0);
  }
  if (!f || !fs.existsSync(f)) fail(f ? `No file ${f}` : USE);
  const info = probe(f), out = o.out || (cmd === 'gif' ? f.replace(/(\.\w+)?$/, '.gif') : f.replace(/(\.\w+)?$/, `-${cmd}.mp4`));
  if (path.resolve(out) === path.resolve(f)) fail('--out is the source: clipfix never writes over the original');
  const num = (k, d, lo, hi) => { const v = o[k] === undefined ? d : Number(o[k]); if (!Number.isFinite(v) || v < lo || v > hi) fail(`--${k} is a number from ${lo} to ${hi}`); return v; };
  const opt = { strength: num('strength', 16, 1, 64), amount: cmd === 'denoise' ? num('amount', 4, 0.5, 20) : 4, height: num('height', 540, 144, 2160), from: num('from', 0, 0, 1e6), to: num('to', 0, 0, 1e6) };
  if (cmd === 'straighten') { if (o.deg === undefined) fail('straighten needs --deg, the tilt to undo (negative turns it clockwise), e.g. --deg -1.5'); opt.deg = num('deg', 0, -45, 45); }
  if (cmd === 'blur') { opt.box = box(o.box); if (!opt.box) fail('blur needs --box x,y,w,h in pixels of the picture, e.g. --box 820,300,160,160 (frames.mjs or a still shows where)'); const [x, y, w, h] = opt.box; if (x + w > info.w || y + h > info.h) fail(`--box runs off the ${info.w}x${info.h} picture`); if (o.to !== undefined && opt.to <= opt.from) fail('--to must be after --from'); }
  if (cmd === 'reverse' && info.secs > 60) fail(`${f} is ${info.secs.toFixed(0)} s long: reverse holds every frame in memory, so trim it under a minute first (scripts/lossless.mjs trim)`);
  if (cmd === 'gif') {
    const g = { fps: o.fps === undefined ? 20 : Number(o.fps), pixel: !!o.pixel, times: 3, width: 960 };
    if (!GIF_FPS.includes(g.fps)) fail(`--fps ${o.fps}: a GIF counts time in hundredths of a second, so only some rates hold every frame for the same time. Use 10, 20, 25 or 50`);
    if (g.pixel) { if (o.width !== undefined) fail('--pixel scales by a whole number, never to a fixed width: use --times 2, 3 or 4 instead of --width'); g.times = num('times', 3, 1, 8); if (!Number.isInteger(g.times)) fail('--times is a whole number from 1 to 8'); } else { if (o.times !== undefined) fail('--times belongs to --pixel'); g.width = num('width', 960, 16, 3840); }
    if (o.to !== undefined && opt.to <= opt.from) fail('--to must be after --from');
    const span = [...(opt.from ? ['-ss', String(opt.from)] : []), ...(o.to !== undefined ? ['-t', String(opt.to - opt.from)] : [])];
    const r = run(FF, ['-v', 'error', '-y', ...span, '-i', f, '-filter_complex', gifFilter(g, info), '-loop', '0', out]); if (r.status) fail('ffmpeg: ' + String(r.stderr).trim().split('\n').pop());
    const q = probe(out), mb = fs.statSync(out).size / 1048576;
    console.log(`wrote ${out}: gif, ${q.w}x${q.h}, ${g.fps} fps, ${q.secs.toFixed(2)} s, ${mb.toFixed(2)} MB${g.pixel ? `; pixel art: scaled ${g.times}x with hard edges, no dither` : ''} (source untouched; no sound in a GIF)`); process.exit(0);
  }
  let vf = filter(cmd, opt, info), shook = '', moved = '';
  if (cmd === 'shake') { const seed = num('seed', 1, 0, 1e9), amount = num('amount', 1, 0.1, 3), p = shakePlan(kind, info, seed, amount); if (p.ch < info.h / 2) fail(`--amount ${amount} would zoom this ${info.w}x${info.h} picture past 2x: lower it`); vf = shakeFilter(kind, info, seed, amount); shook = ` (${kind}, seed ${seed})`; moved = `\nit moves up to ${p.px} px and turns up to ${p.roll} degrees, zoomed ${p.zoom}x so no edge shows; the sound is copied as it was`; }
  if (cmd === 'bars') {
    const d = run(FF, ['-hide_banner', '-i', f, '-t', String(Math.min(info.secs || 10, 60)), '-vf', 'cropdetect=24:2:0', '-f', 'null', '-']);
    const c = commonCrop(d.stderr); if (!c) fail(`ffmpeg found no crop in ${f}`);
    const [cw, ch] = c.split(':').map(Number); if (cw === info.w && ch === info.h) { console.log(`no black bars in ${f}: nothing to crop`); process.exit(0); }
    vf = `crop=${c}`; console.log(`black bars found: keeping ${cw}x${ch} of ${info.w}x${info.h}`);
  }
  const a = ['-v', 'error', '-y', '-i', f, ...(cmd === 'blur' ? ['-filter_complex', vf, '-map', '[v]', '-map', '0:a?'] : ['-vf', vf]), ...ENC];
  if (info.sound) a.push(...(cmd === 'reverse' ? ['-af', 'areverse', '-c:a', 'aac', '-b:a', '192k'] : cmd === 'proxy' ? ['-c:a', 'aac', '-b:a', '128k'] : ['-c:a', 'copy']));
  if (cmd === 'proxy') a.splice(a.indexOf('-crf') + 1, 1, '26');
  const r = run(FF, [...a, out]); if (r.status) fail('ffmpeg: ' + String(r.stderr).trim().split('\n').pop());
  const g = probe(out); console.log(`wrote ${out}: ${cmd}${shook}, ${g.w}x${g.h}, ${g.secs.toFixed(2)} s (source ${info.w}x${info.h}, ${info.secs.toFixed(2)} s, untouched)${moved}`);
}
