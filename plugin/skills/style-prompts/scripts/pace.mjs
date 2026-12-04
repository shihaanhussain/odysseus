// node pace.mjs sheet.json : checks the plan (scripts/sheet.mjs makes it)
// node pace.mjs film.mp4   : checks the rendered film. Needs ffmpeg.
// Flags dead stretches (over 4 s with nothing changing), a missing hook or rehook (more than 15 s between turns)
// and shot lengths that are all the same. Exit code 1 when something needs fixing.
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
  const len = cuts.slice(1).map((t, i) => t - cuts[i]);
  for (let i = 0; i + 5 <= len.length; i++) { const w = len.slice(i, i + 5); if (Math.max(...w) / Math.min(...w) < 1.15) { bad.push('shots ' + (i + 1) + ' to ' + (i + 5) + ' are all about the same length: vary the rhythm'); break } }
  console.log(d.toFixed(1) + ' s, ' + (cuts.length - 1) + ' shots, average ' + (d / (cuts.length - 1)).toFixed(1) + ' s. Rehooks themselves are words: check them by ear against the sheet.');
  say(bad);
}
