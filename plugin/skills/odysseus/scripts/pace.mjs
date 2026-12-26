// node pace.mjs sheet.json : checks the plan (scripts/sheet.mjs makes it)
// node pace.mjs film.mp4   : checks the rendered film. Needs ffmpeg.
// Flags dead stretches (over 4 s with nothing changing), a missing hook or rehook (more than 15 s between turns)
// and shot lengths that are all the same, plus the cheap versions of craft: motion without anticipation or
// follow-through, flat even light, and motion with no sound. Exit code 1 when something needs fixing.
import './oops.js'; // plain-English errors
import fs from 'fs'; import { spawn } from 'child_process'; import { probe } from './framestream.mjs'; import { need } from './browser.mjs'; import { pace } from './plan.js';
const f = process.argv[2]; if (!f) { console.error('node pace.mjs sheet.json   or   node pace.mjs film.mp4'); process.exit(1) } need(f);
const say = bad => { console.log(bad.length ? 'FIX\n- ' + bad.join('\n- ') : 'passes'); process.exitCode = bad.length ? 1 : 0 };
if (f.endsWith('.json')) say(pace(JSON.parse(fs.readFileSync(f, 'utf8'))));
else {
  // ffmpeg's own printed numbers, read line by line as they come, so an hour's film needs no more memory than a minute's
  const run = (opts, line) => new Promise((yes, no) => { const p = spawn('ffmpeg', ['-hide_banner', '-nostats', '-i', f, ...opts, '-f', 'null', '-'], { stdio: ['ignore', 'ignore', 'pipe'] }); let rest = '', last = '';
    p.on('error', () => no(Error('ffmpeg is needed, so the pace was not checked. Run doctor.mjs.'))); p.stderr.setEncoding('utf8'); p.stderr.on('data', c => { const L = (rest + c).split('\n'); rest = L.pop(); for (const l of L) { if (l.trim()) last = l; line(l) } });
    p.on('close', code => { if (rest) line(rest); code ? no(Error('ffmpeg could not read ' + f + ', so the pace was not checked: ' + last.trim())) : yes() }) });
  const V = probe(f), d = V.frames / V.fps;
  // a cut is a scene score far above the film's own median: line art on a page scores 0.02 to 0.2 on a cut, filmed or painted video 0.3 and up
  // a big change without a cut (a card pops in, the camera glides to a new place) shows only between frames 0.25 s apart: 3 x that median
  // shortcut: 60 x and 3 x median were tuned on six films (stick figure, painted map explainer, AI-video reels); firm up with more
  const scores = async vf => { const s = []; let t = null; await run(['-vf', vf + "select='gte(scene,0)',metadata=print:key=lavfi.scene_score", '-an'], l => { let m; if (m = l.match(/pts_time:([\d.]+)/)) t = +m[1]; else if ((m = l.match(/scene_score=([\d.]+)/)) && t !== null) s.push([t, +m[1]]) }); return [s, s.map(x => x[1]).sort((a, b) => a - b)[s.length >> 1] || 0] };
  const spans = async (opts, name) => { const L = []; let a = null; await run(opts, l => { let m; if (m = l.match(new RegExp(name + '_start: (-?[\\d.]+)'))) a = +m[1]; else if ((m = l.match(new RegExp(name + '_end: ([\\d.]+)'))) && a !== null) { L.push([a, +m[1]]); a = null } if (/Stream.*Audio:/.test(l)) L.audio = true }); if (a !== null) L.push([a, d]); return L }; // still going at the last frame counts too
  const [sc, med] = await scores(''), [sc4, med4] = await scores('fps=4,'), th = Math.min(.3, Math.max(.03, med * 60)), th4 = Math.min(.3, Math.max(.04, med4 * 3));
  const pick = (S, t0, gap = .5) => { const c = [0]; for (const [t, v] of S) if (v > t0 && t - c[c.length - 1] > gap) c.push(t); c.push(d); return c };
  const cuts = [...new Set([...pick(sc, th), ...pick(sc4, th4, .75)])].sort((a, b) => a - b).filter((t, i, A) => !i || t - A[i - 1] > .5 || t === d);
  const clear = pick(sc, th * 2); // rhythm is judged on clear cuts only: steady motion (a swinging deck) also crosses the low threshold
  const still = await spans(['-vf', 'freezedetect=n=0.003:d=4', '-an'], 'freeze');
  const bad = still.map(([a, b]) => 'dead stretch: the picture is still from ' + a.toFixed(1) + ' s to ' + b.toFixed(1) + ' s');
  for (let i = 1; i < cuts.length; i++) if (cuts[i] - cuts[i - 1] > 15) bad.push('no cut or big change from ' + cuts[i - 1].toFixed(1) + ' s to ' + cuts[i].toFixed(1) + ' s: put a rehook in there');
  const hk = d >= 20 ? 5 : 3; if (d >= 8 && cuts.filter(t => t > 0 && t <= hk).length < 2) bad.push('fewer than 2 picture changes in the first ' + hk + ' s: the triple hook (Context, Lean, Snapback) needs a cut or a big change on each (in a one-take format, a big move, reveal or on-screen line)');
  // flat light: the bright and dark ends of each frame (10th and 90th percentile luma), sampled once a second
  // line art (mostly bright page with dark ink: YLOW high, YMIN low) has its contrast in the ink, so it counts as full span
  const span = [], lum = {}; await run(['-vf', 'fps=1,signalstats,metadata=print', '-an'], l => { const m = l.match(/signalstats\.(YMIN|YLOW|YHIGH|YMAX)=(\d+)/); if (!m) return; lum[m[1]] = +m[2]; if (m[1] === 'YMAX') span.push(lum.YLOW > 190 && lum.YMIN < 80 && lum.YMAX > 200 ? 255 : lum.YHIGH - lum.YLOW) }); span.sort((a, b) => a - b);
  // shortcut: the 80-level threshold is a rough 8-bit guess, tune it once a few films have been measured
  if (span.length && span[span.length >> 1] < 80) bad.push('flat light: most frames have little contrast (middle frame spans ' + span[span.length >> 1] + ' of 255 levels); give each shot one focal spot, darker surroundings and contact shadows');
  const au = await spans(['-af', 'silencedetect=n=-45dB:d=1.5', '-vn'], 'silence').catch(() => []);
  if (!au.audio) bad.push('no sound at all: motion with no sound feels cheap; Foley on every hit, whoosh and arrival');
  else for (const [a, b] of au) if (!still.some(([x, y]) => x <= a + .5 && y >= b - .5)) bad.push('silent motion from ' + a.toFixed(1) + ' s to ' + b.toFixed(1) + ' s: the picture moves but nothing is heard');
  const len = clear.slice(1).map((t, i) => t - clear[i]);
  for (let i = 0; i + 5 <= len.length; i++) { const w = len.slice(i, i + 5); if (Math.max(...w) / Math.min(...w) < 1.15) { bad.push('shots ' + (i + 1) + ' to ' + (i + 5) + ' are all about the same length: vary the rhythm'); break } }
  console.log(d.toFixed(1) + ' s read to the end, ' + (clear.length - 1) + ' clear cuts (average ' + (d / (clear.length - 1)).toFixed(1) + ' s), ' + (cuts.length - 1) + ' picture changes in all. Rehooks are words and motion craft (anticipation, arcs, follow-through) is drawing: check both by eye and ear against the sheet.');
  say(bad);
}
