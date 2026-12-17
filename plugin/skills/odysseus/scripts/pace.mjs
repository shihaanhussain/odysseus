// node pace.mjs sheet.json : checks the plan (scripts/sheet.mjs makes it)
// node pace.mjs film.mp4   : checks the rendered film. Needs ffmpeg.
// Flags dead stretches (over 4 s with nothing changing), a missing hook or rehook (more than 15 s between turns)
// and shot lengths that are all the same, plus the cheap versions of craft: motion without anticipation or
// follow-through, flat even light, and motion with no sound. Exit code 1 when something needs fixing.
import './oops.js'; // plain-English errors
import fs from 'fs'; import { spawnSync } from 'child_process'; import { need } from './browser.mjs'; import { pace } from './plan.js'; import { spectrum, shift } from './phase.js';
const argv = process.argv.slice(2), opt = k => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : null; }, LONG = argv.includes('--long');
// Long form (12 to 19 minutes, guides/flight.md "Long form"): node pace.mjs film.mp4 --long --scenes scenes.txt [--words film.mp4.transcript.json]
//   scenes.txt, one scene a line: "0:00-0:35 action cold open" (from-to, then action, story or quiet, then any note).
//   Cuts a minute by scene: action 18-24, story 12-15, quiet 8-10 (one cut either way allowed; scenes under 20 s are not judged).
//   The camera moving about 65 % of the time (55 to 75): all four quarters of the frame move (a pan, push or drift), 4 times a second.
//   The narrator at 120 to 160 words a minute of speech (gaps over 2 s, music alone, left out). The Shorts rules for still
//   stretches and a rehook every 15 s give way to these bands: a long film holds on purpose.
const LONG_BANDS = { action: [18, 24], story: [12, 15], quiet: [8, 10] }, CAMERA = [55, 75], WPM = [120, 160];
const f = argv[0]; if (!f) { console.error('node pace.mjs sheet.json   or   node pace.mjs film.mp4'); process.exit(1) } need(f);
const say = bad => { console.log(bad.length ? 'FIX\n- ' + bad.join('\n- ') : 'passes'); process.exitCode = bad.length ? 1 : 0 };
if (f.endsWith('.json')) say(pace(JSON.parse(fs.readFileSync(f, 'utf8'))));
else {
  const run = vf => { const q = spawnSync('ffmpeg', ['-hide_banner', '-i', f, '-vf', vf, '-an', '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 1 << 28 }); if (q.error) throw Error('ffmpeg is needed. Run doctor.mjs.'); return q.stderr };
  const d = +(run('null').match(/Duration: (\d+):(\d+):([\d.]+)/) || [0, 0, 0, 0]).slice(1).reduce((a, b) => a * 60 + +b, 0);
  // a cut is a scene score far above the film's own median: line art on a page scores 0.02 to 0.2 on a cut, filmed or painted video 0.3 and up
  // a big change without a cut (a card pops in, the camera glides to a new place) shows only between frames 0.25 s apart: 3 x that median
  // shortcut: 60 x and 3 x median were tuned on six films (stick figure, painted map explainer, AI-video reels); firm up with more
  const scores = vf => { const s = [...run(vf + "select='gte(scene,0)',metadata=print:key=lavfi.scene_score").matchAll(/pts_time:([\d.]+)[\s\S]*?scene_score=([\d.]+)/g)].map(m => [+m[1], +m[2]]); return [s, s.map(x => x[1]).sort((a, b) => a - b)[s.length >> 1] || 0] };
  const [sc, med] = scores(''), [sc4, med4] = scores('fps=4,'), th = Math.min(.3, Math.max(.03, med * 60)), th4 = Math.min(.3, Math.max(.04, med4 * 3));
  const pick = (S, t0, gap = .5) => { const c = [0]; for (const [t, v] of S) if (v > t0 && t - c[c.length - 1] > gap) c.push(t); c.push(d); return c };
  const cuts = [...new Set([...pick(sc, th), ...pick(sc4, th4, .75)])].sort((a, b) => a - b).filter((t, i, A) => !i || t - A[i - 1] > .5 || t === d);
  const clear = pick(sc, th * 2); // rhythm is judged on clear cuts only: steady motion (a swinging deck) also crosses the low threshold
  const still = [...run('freezedetect=n=0.003:d=4').matchAll(/freeze_start: ([\d.]+)[\s\S]*?freeze_end: ([\d.]+)/g)].map(m => [+m[1], +m[2]]);
  const bad = still.map(([a, b]) => 'dead stretch: the picture is still from ' + a.toFixed(1) + ' s to ' + b.toFixed(1) + ' s');
  for (let i = 1; i < cuts.length; i++) if (cuts[i] - cuts[i - 1] > 15) bad.push('no cut or big change from ' + cuts[i - 1].toFixed(1) + ' s to ' + cuts[i].toFixed(1) + ' s: put a rehook in there');
  const hk = d >= 20 ? 5 : 3; if (d >= 8 && cuts.filter(t => t > 0 && t <= hk).length < 2) bad.push('fewer than 2 picture changes in the first ' + hk + ' s: the triple hook (Context, Lean, Snapback) needs a cut or a big change on each (in a one-take format, a big move, reveal or on-screen line)');
  // flat light: the bright and dark ends of each frame (10th and 90th percentile luma), sampled once a second
  // line art (mostly bright page with dark ink: YLOW high, YMIN low) has its contrast in the ink, so it counts as full span
  const span = [...run('fps=1,signalstats,metadata=print').matchAll(/YMIN=(\d+)[\s\S]*?YLOW=(\d+)[\s\S]*?YHIGH=(\d+)[\s\S]*?YMAX=(\d+)/g)].map(m => +m[2] > 190 && +m[1] < 80 && +m[4] > 200 ? 255 : +m[3] - +m[2]).sort((a, b) => a - b);
  // shortcut: the 80-level threshold is a rough 8-bit guess, tune it once a few films have been measured
  if (span.length && span[span.length >> 1] < 80) bad.push('flat light: most frames have little contrast (middle frame spans ' + span[span.length >> 1] + ' of 255 levels); give each shot one focal spot, darker surroundings and contact shadows');
  const au = spawnSync('ffmpeg', ['-hide_banner', '-i', f, '-af', 'silencedetect=n=-45dB:d=1.5', '-vn', '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 1 << 28 }).stderr;
  if (!/Audio:/.test(au)) bad.push('no sound at all: motion with no sound feels cheap; Foley on every hit, whoosh and arrival');
  else for (const m of au.matchAll(/silence_start: ([\d.]+)[\s\S]*?silence_end: ([\d.]+)/g)) { const a = +m[1], b = +m[2]; if (!still.some(([x, y]) => x <= a + .5 && y >= b - .5)) bad.push('silent motion from ' + a.toFixed(1) + ' s to ' + b.toFixed(1) + ' s: the picture moves but nothing is heard') }
  const len = clear.slice(1).map((t, i) => t - clear[i]);
  for (let i = 0; i + 5 <= len.length; i++) { const w = len.slice(i, i + 5); if (Math.max(...w) / Math.min(...w) < 1.15) { bad.push('shots ' + (i + 1) + ' to ' + (i + 5) + ' are all about the same length: vary the rhythm'); break } }
  if (LONG) {
    // a long film holds still on purpose (the bottom, the quiet scenes): the Shorts rules for stills and rehooks give way to the bands
    for (let k = bad.length - 1; k >= 0; k--) if (/^(dead stretch|no cut or big change)/.test(bad[k])) bad.splice(k, 1);
    longForm(bad, clear.slice(1, -1), d, run);
  }
  console.log(d.toFixed(1) + ' s, ' + (clear.length - 1) + ' clear cuts (average ' + (d / (clear.length - 1)).toFixed(1) + ' s), ' + (cuts.length - 1) + ' picture changes in all. Rehooks are words and motion craft (anticipation, arcs, follow-through) is drawing: check both by eye and ear against the sheet.');
  say(bad);
}

function longForm(bad, cuts, d, run) {
  const sec = s => String(s).split(':').reduce((a, b) => a * 60 + +b, 0), sf = opt('scenes');
  let scenes = [];
  if (sf) {
    if (!fs.existsSync(sf)) { console.error('No scenes list at ' + sf); process.exit(1) }
    for (const [i, l] of fs.readFileSync(sf, 'utf8').split(/\r?\n/).entries()) {
      const s = l.trim(); if (!s || s.startsWith('#')) continue;
      const m = s.match(/^(\d+(?::\d+){1,2}(?:\.\d+)?)\s*-\s*(\d+(?::\d+){1,2}(?:\.\d+)?)\s+(action|story|quiet)\b\s*(.*)$/i);
      if (!m) { console.error(`${sf} line ${i + 1}: "${s}" is not "0:00-0:35 action|story|quiet note" (times as m:ss or h:mm:ss)`); process.exit(3) }
      const sc = { a: sec(m[1]), b: sec(m[2]), type: m[3].toLowerCase(), note: m[4], line: i + 1 };
      if (sc.b <= sc.a) { console.error(`${sf} line ${i + 1}: the scene ends before it starts`); process.exit(3) }
      if (sc.a >= d || sc.b > d + 1) { console.error(`${sf} line ${i + 1}: the scene runs to ${sc.b} s, the film is ${d.toFixed(1)} s`); process.exit(3) }
      sc.b = Math.min(sc.b, d); scenes.push(sc);
    }
    scenes.sort((x, y) => x.a - y.a);
    for (let i = 1; i < scenes.length; i++) if (scenes[i].a < scenes[i - 1].b - .5) { console.error(`${sf} line ${scenes[i].line}: the scene overlaps line ${scenes[i - 1].line}`); process.exit(3) }
  } else { scenes = [{ a: 0, b: d, type: 'story', note: 'whole film (no --scenes list: judged as one story scene)' }]; bad.push('no scene list: write scenes.txt ("0:00-0:35 action cold open", one scene a line) so each scene is judged against its own band') }
  const rows = [];
  for (const s of scenes) {
    const m = (s.b - s.a) / 60, n = cuts.filter(t => t > s.a + .25 && t < s.b - .25).length + 1, [lo, hi] = LONG_BANDS[s.type], rate = n / m; // shots in the scene: the cuts inside it, plus its first
    if (s.b - s.a < 20) { rows.push(`${s.type} ${s.a}-${s.b} s: ${n} shots (under 20 s, not judged)`); continue }
    rows.push(`${s.type} ${s.a}-${s.b} s: ${rate.toFixed(1)} cuts a minute (band ${lo}-${hi})`);
    if (n < lo * m - 1 || n > hi * m + 1) bad.push(`${s.type} scene ${s.a}-${s.b} s${s.note ? ' (' + s.note + ')' : ''}: ${rate.toFixed(1)} cuts a minute, the band is ${lo} to ${hi}: ${n < lo * m ? 'cut more often' : 'hold longer'}`);
  }
  // the camera: frames 0.25 s apart, four 128 px quarters each matched by phase correlation; it moves when every quarter does,
  // there or over the second before (a slow push moves each quarter about 0.1 px in 0.25 s)
  const q = spawnSync('ffmpeg', ['-hide_banner', '-v', 'error', '-i', f, '-vf', 'fps=4,scale=256:256:flags=area,format=gray', '-f', 'rawvideo', '-'], { maxBuffer: 2 ** 31 }).stdout, P = 256 * 256, k = Math.floor((q?.length || 0) / P);
  const quarter = (j, qx, qy) => { const o = new Uint8Array(128 * 128); for (let y = 0; y < 128; y++) o.set(q.subarray(j * P + (qy * 128 + y) * 256 + qx * 128, j * P + (qy * 128 + y) * 256 + qx * 128 + 128), y * 128); return spectrum(o, 0, 128) };
  let moving = 0, judged = 0;
  for (let j = 1; j < k; j++) {
    const t0 = (j - 1) / 4, t1 = j / 4; if (cuts.some(c => c > t0 - .05 && c <= t1 + .05)) continue;
    const pair = i => [[0, 0], [1, 0], [0, 1], [1, 1]].map(([x, y]) => shift(quarter(i, x, y), quarter(j, x, y))), moves = (sh, px = .3) => sh.every(s => s.peak >= .05 && Math.hypot(s.x, s.y) > px);
    const sh = pair(j - 1); if (sh.some(s => s.peak < .05)) continue; // a quarter changed too much to match (a flash, an effect): not judged
    judged++; if (moves(sh) || (j >= 4 && !cuts.some(c => c > (j - 4) / 4 - .05 && c <= t1 + .05) && moves(pair(j - 4), .15))) moving++;
  }
  const cam = judged ? 100 * moving / judged : 0;
  rows.push(`camera moving ${cam.toFixed(0)} % of the time (band ${CAMERA[0]}-${CAMERA[1]}, about 65)`);
  if (judged && (cam < CAMERA[0] || cam > CAMERA[1])) bad.push(`the camera moves ${cam.toFixed(0)} % of the time, the long-form band is ${CAMERA[0]} to ${CAMERA[1]} (about 65): ${cam < CAMERA[0] ? 'add slow pushes and drifts to the held shots' : 'lock off more shots, the quiet and the bottom above all'}`);
  const wf = opt('words') || (fs.existsSync(f + '.transcript.json') ? f + '.transcript.json' : null);
  if (wf) {
    let W = []; try { const t = fs.readFileSync(wf, 'utf8'), j = JSON.parse(t.slice(t.search(/[[{]/))); W = (j.words || j.WORDS || j).map(w => [+(w.start ?? w.s), +(w.end ?? w.e)]).filter(([a, b]) => isFinite(a) && isFinite(b)) } catch { }
    let talk = 0; for (let i = 0; i < W.length; i++) talk += W[i][1] - W[i][0] + (i + 1 < W.length && W[i + 1][0] - W[i][1] <= 2 ? W[i + 1][0] - W[i][1] : 0);
    const wpm = talk ? W.length / (talk / 60) : 0; rows.push(`narrator ${wpm.toFixed(0)} words a minute (band ${WPM[0]}-${WPM[1]})`);
    if (W.length >= 20 && (wpm < WPM[0] || wpm > WPM[1])) bad.push(`the narrator speaks ${wpm.toFixed(0)} words a minute, the long-form band is ${WPM[0]} to ${WPM[1]}: ${wpm < WPM[0] ? 'tighten the read' : 'slow the read, or let the music carry more'}`);
  } else rows.push('narrator pace not measured: give --words (transcript.mjs writes film.mp4.transcript.json)');
  console.log('Long form:\n  ' + rows.join('\n  '));
}