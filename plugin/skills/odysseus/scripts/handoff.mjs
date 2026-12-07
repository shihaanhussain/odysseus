#!/usr/bin/env node
// Hand the cut to an editor app: an EDL (CMX 3600) that DaVinci Resolve, Premiere Pro and most editors open with every shot
// in place, so a code or Blender film can be finished by hand without rendering it all again.
//   node scripts/handoff.mjs <project> [--from make] [--fps 24] [--sound sound/mix.wav]
//     takes the shots in <project>/<from> in name order (shot01_v02.mp4: the newest version of each shot), writes edit/cut.edl
//   node scripts/handoff.mjs test
// In the editor: import the shot files and the sound first, then the EDL (Resolve: File > Import > Timeline; Premiere: File > Import).
// shortcut: one picture track and one sound track, cuts only; upgrade to OpenTimelineIO when films need layers or transitions
import './oops.js'; // plain-English errors
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

export const tc = (f, fps) => [f / fps / 3600, f / fps / 60 % 60, f / fps % 60, f % fps].map(x => String(Math.floor(x)).padStart(2, '0')).join(':');
// the newest version of each shot, in order: shot03_v01 and shot03_v04 give shot03_v04
export const latest = files => { const by = {}; for (const f of files.sort()) { const k = f.replace(/_v\d+(?=\.\w+$)/i, ''); by[k] = f; } return Object.keys(by).sort().map(k => by[k]); };
export function edl(title, clips, fps, sound) {
  const L = [`TITLE: ${title}`, 'FCM: NON-DROP FRAME', ''];
  let rec = 0;
  clips.forEach(({ name, frames }, i) => {
    L.push(`${String(i + 1).padStart(3, '0')}  AX       V     C        ${tc(0, fps)} ${tc(frames, fps)} ${tc(rec, fps)} ${tc(rec + frames, fps)}`, `* FROM CLIP NAME: ${name}`, '');
    rec += frames;
  });
  if (sound) L.push(`${String(clips.length + 1).padStart(3, '0')}  AX       A     C        ${tc(0, fps)} ${tc(rec, fps)} ${tc(0, fps)} ${tc(rec, fps)}`, `* FROM CLIP NAME: ${sound}`, '');
  return L.join('\n');
}

const argv = process.argv.slice(2), o = {}, pos = [];
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) o[argv[i].slice(2)] = argv[++i]; else pos.push(argv[i]);
if (pos[0] === 'test') {
  const ok = (c, t) => { if (!c) { console.error('FAIL ' + t); process.exit(1); } };
  ok(tc(24 * 3661 + 5, 24) === '01:01:01:05', 'timecode');
  ok(latest(['shot02_v01.mp4', 'shot01_v02.mp4', 'shot01_v01.mp4']).join() === 'shot01_v02.mp4,shot02_v01.mp4', 'newest version of each shot');
  const e = edl('T', [{ name: 'a.mp4', frames: 48 }, { name: 'b.mp4', frames: 24 }], 24, 'mix.wav');
  ok(/002 {2}AX {7}V {5}C {8}00:00:00:00 00:00:01:00 00:00:02:00 00:00:03:00/.test(e) && /FROM CLIP NAME: mix\.wav/.test(e), 'events in order with the sound');
  console.log('handoff self-test: ok'); process.exit(0);
}
const d = pos[0]; if (!d || !fs.existsSync(path.join(d, 'project.json'))) { console.error('node scripts/handoff.mjs <project folder> [--from make] [--fps 24] [--sound sound/mix.wav]'); process.exit(1); }
const p = JSON.parse(fs.readFileSync(path.join(d, 'project.json'), 'utf8')), fps = +(o.fps || 24), src = path.join(d, o.from || 'make');
const files = latest(fs.existsSync(src) ? fs.readdirSync(src).filter(f => /\.(mp4|mov|mkv|webm)$/i.test(f)) : []);
if (!files.length) { console.error(`No shots in ${src}. Name them shot01_v01.mp4 and so on, or point --from at the folder that has them.`); process.exit(1); }
const secs = f => +spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path.join(src, f)], { encoding: 'utf8' }).stdout.trim();
const clips = files.map(f => ({ name: f, frames: Math.round(secs(f) * fps) }));
const sound = o.sound || (fs.existsSync(path.join(d, 'sound/mix.wav')) ? 'mix.wav' : '');
fs.mkdirSync(path.join(d, 'edit'), { recursive: true });
fs.writeFileSync(path.join(d, 'edit', 'cut.edl'), edl(p.title, clips, fps, sound && path.basename(sound)));
console.log(`wrote ${path.join(d, 'edit', 'cut.edl')}: ${clips.length} shots, ${(clips.reduce((a, c) => a + c.frames, 0) / fps).toFixed(1)} s at ${fps} fps${sound ? ', with the mix' : ''}.\nIn the editor, import the shot files from ${src}${sound ? ' and the mix' : ''} first, then the EDL (Resolve: File > Import > Timeline; Premiere: File > Import).`);
