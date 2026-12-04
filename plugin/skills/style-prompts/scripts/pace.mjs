// node pace.mjs sheet.json : checks the plan (scripts/sheet.mjs makes it)
// node pace.mjs film.mp4   : checks the rendered film. Needs ffmpeg.
// Flags dead stretches (over 4 s with nothing changing), a missing hook or rehook (more than 15 s between turns)
// and shot lengths that are all the same, plus the cheap versions of craft: motion without anticipation or
// follow-through, flat even light, and motion with no sound. Exit code 1 when something needs fixing.
import fs from 'fs'; import { spawnSync } from 'child_process'; import { need } from './browser.mjs'; import { pace } from './plan.js';
const f = process.argv[2]; if (!f) { console.error('node pace.mjs sheet.json   or   node pace.mjs film.mp4'); process.exit(1) } need(f);
const say = bad => { console.log(bad.length ? 'FIX\n- ' + bad.join('\n- ') : 'passes'); process.exitCode = bad.length ? 1 : 0 };
if (f.endsWith('.json')) say(pace(JSON.parse(fs.readFileSync(f, 'utf8'))));
else {
  const run = vf => { const q = spawnSync('ffmpeg', ['-hide_banner', '-i', f, '-vf', vf, '-an', '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 1 << 28 }); if (q.error) throw Error('ffmpeg is needed. Run doctor.mjs.'); return q.stderr };
  const d = +(run('null').match(/Duration: (\d+):(\d+):([\d.]+)/) || [0, 0, 0, 0]).slice(1).reduce((a, b) => a * 60 + +b, 0);
  const cuts = [0, ...[...run("select='gt(scene,0.3)',showinfo").matchAll(/pts_time:([\d.]+)/g)].map(m => +m[1]), d];
  const still = [...run('freezedetect=n=0.003:d=4').matchAll(/freeze_start: ([\d.]+)[\s\S]*?freeze_end: ([\d.]+)/g)].map(m => [+m[1], +m[2]]);
  const bad = still.map(([a, b]) => 'dead stretch: the picture is still from ' + a.toFixed(1) + ' s to ' + b.toFixed(1) + ' s');
  for (let i = 1; i < cuts.length; i++) if (cuts[i] - cuts[i - 1] > 15) bad.push('no cut or big change from ' + cuts[i - 1].toFixed(1) + ' s to ' + cuts[i].toFixed(1) + ' s: put a rehook in there');
  if (d >= 20 && cuts.filter(t => t > 0 && t <= 5).length < 2) bad.push('fewer than 2 cuts in the first 5 s: the triple hook (Context, Lean, Snapback) needs a picture change on each');
  // flat light: the bright and dark ends of each frame (10th and 90th percentile luma), sampled once a second
  const span = [...run('fps=1,signalstats,metadata=print').matchAll(/YLOW=(\d+)[\s\S]*?YHIGH=(\d+)/g)].map(m => +m[2] - +m[1]).sort((a, b) => a - b);
  // shortcut: the 80-level threshold is a rough 8-bit guess, tune it once a few films have been measured
  if (span.length && span[span.length >> 1] < 80) bad.push('flat light: most frames have little contrast (middle frame spans ' + span[span.length >> 1] + ' of 255 levels); give each shot one focal spot, darker surroundings and contact shadows');
  const au = spawnSync('ffmpeg', ['-hide_banner', '-i', f, '-af', 'silencedetect=n=-45dB:d=1.5', '-vn', '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 1 << 28 }).stderr;
  if (!/Audio:/.test(au)) bad.push('no sound at all: motion with no sound feels cheap; Foley on every hit, whoosh and arrival');
  else for (const m of au.matchAll(/silence_start: ([\d.]+)[\s\S]*?silence_end: ([\d.]+)/g)) { const a = +m[1], b = +m[2]; if (!still.some(([x, y]) => x <= a + .5 && y >= b - .5)) bad.push('silent motion from ' + a.toFixed(1) + ' s to ' + b.toFixed(1) + ' s: the picture moves but nothing is heard') }
  const len = cuts.slice(1).map((t, i) => t - cuts[i]);
  for (let i = 0; i + 5 <= len.length; i++) { const w = len.slice(i, i + 5); if (Math.max(...w) / Math.min(...w) < 1.15) { bad.push('shots ' + (i + 1) + ' to ' + (i + 5) + ' are all about the same length: vary the rhythm'); break } }
  console.log(d.toFixed(1) + ' s, ' + (cuts.length - 1) + ' shots, average ' + (d / (cuts.length - 1)).toFixed(1) + ' s. Rehooks are words and motion craft (anticipation, arcs, follow-through) is drawing: check both by eye and ear against the sheet.');
  say(bad);
}
