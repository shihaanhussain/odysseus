#!/usr/bin/env node
// The sound cue gate: does the sound land where the picture moves? Every cut in the film is matched against the sound's own hits
// (sudden rises in level); a cut with nothing landing near it is a cut the ear does not feel.
//   node scripts/cues.mjs film.mp4 [--window 4] [--min 0.5] [--rise 8]
//       window: frames either side of a cut a hit may land in; min: the share of cuts that need a hit (films with more than 4 cuts);
//       rise: the level jump, in dB over the last 50 ms, that counts as a hit. Writes film.mp4.cues.json. Exit 2 when the share is under --min,
//       when the film has no sound, or when it has no hits at all (music alone, or the model's own hum).
import './oops.js'; // plain-English errors
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2), o = {}, pos = [];
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) o[argv[i].slice(2)] = argv[i + 1] === undefined || argv[i + 1].startsWith('--') ? true : argv[++i]; else pos.push(argv[i]);
const film = pos[0]; if (!film || !fs.existsSync(film)) { console.log('node scripts/cues.mjs film.mp4 [--window 4] [--min 0.5] [--rise 8]'); process.exit(1); }
const W = +(o.window || 4), MIN = +(o.min || 0.5), RISE = +(o.rise || 8), SR = 8000, STEP = 80; // 10 ms windows

const pr = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=r_frame_rate', '-of', 'csv=p=0', film], { encoding: 'utf8' });
const [a, b] = (pr.stdout || '30/1').trim().split('/').map(Number), fps = a / (b || 1) || 30;
const au = spawnSync('ffmpeg', ['-v', 'error', '-i', film, '-vn', '-ac', '1', '-ar', String(SR), '-f', 's16le', '-'], { maxBuffer: 1 << 30 });
if (au.status || !au.stdout || au.stdout.length < SR) { console.log('REFUSED the film has no sound track to check.'); process.exit(2); }
const pcm = new Int16Array(au.stdout.buffer, au.stdout.byteOffset, Math.floor(au.stdout.length / 2)), n = Math.floor(pcm.length / STEP), db = new Float64Array(n);
for (let i = 0; i < n; i++) { let s = 0; for (let k = 0; k < STEP; k++) { const v = pcm[i * STEP + k] / 32768; s += v * v; } db[i] = 10 * Math.log10(s / STEP + 1e-10); }
const hits = []; for (let i = 5; i < n; i++) { let prev = -100; for (let k = 1; k <= 5; k++) prev = Math.max(prev, db[i - k]); if (db[i] - prev >= RISE && db[i] > -40 && (!hits.length || i - hits[hits.length - 1] > 10)) hits.push(i); }
const hitT = hits.map(i => i * STEP / SR);
// the picture's cuts, from the frame gate's scan
const fg = spawnSync(process.execPath, [path.join(here, 'framegate.mjs'), 'audit', film], { encoding: 'utf8' });
let cuts = []; try { cuts = JSON.parse(fs.readFileSync(film + '.audit.json', 'utf8')).cutFrames || []; } catch { }
const cutT = cuts.map(f => f / fps), tol = W / fps;
const matched = cutT.filter(t => hitT.some(h => Math.abs(h - t) <= tol)), silent = cutT.filter(t => !hitT.some(h => Math.abs(h - t) <= tol));
const res = { file: path.resolve(film), fps: +fps.toFixed(3), hits: hitT.map(t => +t.toFixed(2)), cuts: cutT.map(t => +t.toFixed(2)), cutsWithSound: matched.length, cutsWithout: silent.map(t => +t.toFixed(2)), window: W, ran: new Date().toISOString() };
fs.writeFileSync(film + '.cues.json', JSON.stringify(res, null, 2) + '\n');
const P = [];
if (!hitT.length) P.push('no hits in the sound at all: music alone or a flat hum. Every move on screen needs its sound, landing on the frame it happens.');
if (cutT.length > 4 && matched.length / cutT.length < MIN) P.push(`only ${matched.length} of ${cutT.length} cuts have a sound within ${W} frames (needs ${Math.round(MIN * 100)}%). Silent cuts at: ${silent.slice(0, 12).map(t => t.toFixed(2)).join(', ')} s`);
for (const p of P) console.log('REFUSED ' + p);
console.log(`Sound cues: ${hitT.length} hits, ${cutT.length} cuts, ${matched.length} cuts with a sound within ${W} frames${silent.length && !P.length ? ` (none at ${silent.slice(0, 8).map(t => t.toFixed(2)).join(', ')} s: meant?)` : ''}. Written: ${film}.cues.json`);
process.exit(P.length ? 2 : 0);
