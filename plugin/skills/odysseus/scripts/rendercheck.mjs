#!/usr/bin/env node
// Strict checks on a render and on an animation, in our own code (the ideas come from wrong-nebula's jolteon and bonedry, MIT).
//   node scripts/rendercheck.mjs frames <still.png | clip.mp4> [--fps 2] [--subject]   (every frame of a clip; --fps to sample)
//       every frame: blank (no spread of light), exposure (median too dark or too bright, more than 55 % crushed black or 25 %
//       blown white), and with --subject (a prop or character preview on a plain ground) the subject under 8 % of the frame or
//       touching the edge. An 8-bit picture cannot hold a NaN pixel; a render that made NaNs shows them as black, caught above.
//   node scripts/rendercheck.mjs sheet <clip.mp4> [--out sheet.png] [--frames 8]      the 8-frame contact sheet of a motion
//   node scripts/rendercheck.mjs anim <shot.blend> [--frames 1-120] [--hands hand.L,hand.R --prop sword [--rig <armature>]] [--pairs "body:table,body:door"]
//       in Blender, every frame, and between frames as finely as the objects move: a twisting joint that collapses the skin (a triangle under 20 % of its rest area
//       on more than 1.5 % of one bone's region), two hands that miss the prop they hold (over 2 cm off its surface), and objects that
//       pass through each other between frames (swept collision). Exit 2 on any fault, with the frame.
import './oops.js'; // plain-English errors
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const argv = process.argv.slice(2), o = {}, pos = [];
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) o[argv[i].slice(2)] = argv[i + 1] === undefined || argv[i + 1].startsWith('--') ? true : argv[++i]; else pos.push(argv[i]);
const [cmd, file] = pos, die = (m, c = 1) => { console.error(m); process.exit(c); };
if (cmd && cmd !== 'help' && (!file || !fs.existsSync(file))) die('File not found: ' + (file || '(none given)'));

// the verdict on one frame of grey values (0..1); exported so the numbers can be tested without a picture
export function judge(px, w, h, { subject = false } = {}) {
  const n = px.length, s = Float64Array.from(px).sort(), q = p => s[Math.min(n - 1, Math.floor(p * n))];
  let sum = 0, sq = 0, black = 0, blown = 0; for (const v of px) { sum += v; sq += v * v; if (v < 0.02) black++; if (v > 0.98) blown++; }
  const mean = sum / n, sd = Math.sqrt(Math.max(0, sq / n - mean * mean)), faults = [];
  if (sd <= 0.01 || q(0.99) - q(0.01) <= 0.05) faults.push('BLANK: the frame is one flat value (nothing rendered, or the camera inside a wall)');
  else {
    if (q(0.5) < 0.04) faults.push(`DARK: half the frame is under 4 % brightness (median ${(q(0.5) * 100).toFixed(1)} %)`);
    if (q(0.5) > 0.85) faults.push(`BRIGHT: the median is ${(q(0.5) * 100).toFixed(0)} %, washed out`);
    if (black / n > 0.55) faults.push(`CRUSHED: ${(100 * black / n).toFixed(0)} % of the frame is black`);
    if (blown / n > 0.25) faults.push(`BLOWN: ${(100 * blown / n).toFixed(0)} % of the frame is pure white`);
  }
  if (subject && !faults.some(f => f.startsWith('BLANK'))) { // the ground is the corners' colour; the subject is what differs from it
    const c = [px[0], px[w - 1], px[(h - 1) * w], px[n - 1]].sort((a, b) => a - b), bg = (c[1] + c[2]) / 2; let fill = 0, edge = 0, border = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const on = Math.abs(px[y * w + x] - bg) > 0.08, b = x === 0 || y === 0 || x === w - 1 || y === h - 1; if (on) fill++; if (b) { border++; if (on) edge++; } }
    if (fill / n < 0.08) faults.push(`SMALL: the subject fills ${(100 * fill / n).toFixed(1)} % of the frame (under 8 %): move the camera in`);
    if (edge / border > 0.02) faults.push('CUT: the subject touches the frame edge: move the camera out or reframe');
  }
  return faults;
}
const W = 160;
if (cmd === 'frames') {
  const still = /\.(png|jpe?g|webp|exr|tiff?)$/i.test(file), probe = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', file], { encoding: 'utf8' });
  const [w0, h0] = probe.stdout.trim().split(',').map(Number); if (!w0) die('ffmpeg cannot read ' + file);
  const h = Math.max(2, Math.round(W * h0 / w0 / 2) * 2), r = spawnSync('ffmpeg', ['-v', 'error', '-i', file, ...(still ? ['-frames:v', '1'] : []), '-vf', `${still || !o.fps ? '' : `fps=${+o.fps},`}scale=${W}:${h}:flags=area,format=gray`, '-f', 'rawvideo', '-'], { maxBuffer: 1 << 30 });
  if (r.status) die('ffmpeg stopped: ' + String(r.stderr).trim().split('\n').pop());
  const size = W * h, frames = Math.floor(r.stdout.length / size); let bad = 0;
  for (let f = 0; f < frames; f++) { const px = Array.from(r.stdout.subarray(f * size, (f + 1) * size), v => v / 255), faults = judge(px, W, h, { subject: !!o.subject });
    if (faults.length) { bad++; console.log(`${still ? 'still' : o.fps ? `${(f / +o.fps).toFixed(1)} s` : `frame ${f + 1}`}: ${faults.join('; ')}`); } }
  console.log(bad ? `${bad} of ${frames} frames failed the render checks.` : `${frames} frame${frames === 1 ? '' : 's'} checked: lit, exposed and framed.`);
  process.exit(bad ? 2 : 0);
}
if (cmd === 'sheet') {
  const n = Math.max(2, +o.frames || 8), out = o.out && o.out !== true ? String(o.out) : file.replace(/\.\w+$/, `-${n}f.png`);
  const d = +spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], { encoding: 'utf8' }).stdout.trim(); if (!d) die('ffmpeg cannot read the length of ' + file);
  const cols = n <= 4 ? n : Math.ceil(n / 2), r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', file, '-vf', `fps=${n / d},scale=480:-2,tile=${cols}x${Math.ceil(n / cols)}`, '-frames:v', '1', out], { encoding: 'utf8' });
  if (r.status || !fs.existsSync(out)) die('ffmpeg could not make the sheet: ' + String(r.stderr).trim().split('\n').pop());
  console.log(`${n} frames, evenly spaced, in ${path.resolve(out)}: read the motion left to right (a pose that pops, a foot that slides, a hand off the prop).`); process.exit(0);
}
if (cmd === 'anim') {
  const blender = process.env.BLENDER || [spawnSync(process.platform === 'win32' ? 'where' : 'which', ['blender'], { encoding: 'utf8' }).stdout.split(/\r?\n/)[0].trim(), ...(process.platform === 'win32' ? fs.existsSync('C:/Program Files/Blender Foundation') ? fs.readdirSync('C:/Program Files/Blender Foundation').sort().reverse().map(v => `C:/Program Files/Blender Foundation/${v}/blender.exe`) : [] : [])].find(p => p && fs.existsSync(p));
  if (!blender) die('Blender is needed for the animation checks and was not found (set BLENDER to its path).');
  const py = fileURLToPath(new URL('./blender/animcheck.py', import.meta.url)), args = ['-b', file, '--python', py, '--', JSON.stringify({ frames: o.frames || '', hands: o.hands || '', prop: o.prop || '', rig: o.rig || '', pairs: o.pairs || '' })];
  const r = spawnSync(blender, args, { encoding: 'utf8', maxBuffer: 1 << 26, timeout: 30 * 60e3 }), line = (r.stdout || '').split(/\r?\n/).find(l => l.startsWith('ANIMCHECK '));
  if (!line) die('Blender did not finish the animation checks: ' + String(r.stderr || r.stdout).trim().split('\n').slice(-3).join(' '));
  const res = JSON.parse(line.slice(10)); for (const f of res.faults) console.log(`frame ${f.frame}: ${f.say}`);
  if (!res.ran.length && !res.faults.length) die('Nothing to check: no skinned mesh, and no --hands/--prop or --pairs given.');
  console.log(res.faults.length ? `${res.faults.length} animation faults in ${res.checked} frames and substeps (checks run: ${res.ran.join(', ') || 'none'}).` : `${res.checked} frames and substeps checked, all clean: ${res.ran.join(', ')}.`);
  process.exit(res.faults.length ? 2 : 0);
}
console.log('node scripts/rendercheck.mjs frames <still|clip> [--subject] | sheet <clip> [--frames 8] | anim <shot.blend> [--hands L,R --prop name] [--pairs "a:b"]');
process.exit(cmd ? 1 : 0);
