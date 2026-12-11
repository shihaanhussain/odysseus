// node tools/harness-test.mjs [--offline yes] : copies the skill alone to a folder with a space in its name and makes one of everything, as any assistant would
import { spawnSync } from 'child_process'; import { createRequire } from 'module'; import fs from 'fs'; import os from 'os'; import path from 'path'; import { fileURLToPath } from 'url';
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'any harness ')), skill = path.join(root, 'odysseus'), S = f => path.join(skill, 'scripts', f);
fs.cpSync(new URL('../plugin/skills/odysseus', import.meta.url), skill, { recursive: true });
process.env.ODYSSEUS_BRAIN = path.join(root, 'brain'); // a throwaway brain: the harness never writes to the maker's own
let bad = 0;
const run = (name, want, ...a) => { const q = spawnSync(process.execPath, a, { cwd: root, encoding: 'utf8', timeout: 240000 }), t = q.stdout + q.stderr, ok = q.status === 0 && want.test(t); if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', name, ok ? '' : '\n' + t.slice(-800)) };
const refuse = (name, want, ...a) => { const q = spawnSync(process.execPath, a, { cwd: root, encoding: 'utf8', timeout: 240000 }), t = q.stdout + q.stderr, ok = q.status !== 0 && want.test(t) && !/\n\s+at /.test(t); if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', name, ok ? '' : '\n' + t.slice(-800)) };
run('doctor', /MP4 films: yes/, S('doctor.mjs'));
run('search', /warli/i, S('find.mjs'), 'warli');
run('misspelt search', /clay/i, S('find.mjs'), 'claymaton');
run('prompt', /NEGATIVE/, S('find.mjs'), '--prompt', 'warli', '--subject', 'a "quoted" lighthouse & the sea');
run('mix', /NEGATIVE/, S('find.mjs'), '--prompt', 'warli', '--mix', 'film-noir', '--subject', 'a market');
run('plan', /Accept it only/i, S('find.mjs'), '--video', 'stick-figure', '--subject', 'why the sky is blue', '--seconds', '30', '--shape', '9:16');
// Megamind and the Lab need Node 22.5 (node:sqlite); on older Node they must refuse plainly, not crash
const sqliteOk = (([a, b]) => a > 22 || (a === 22 && b >= 5))(process.versions.node.split('.').map(Number));
if (!sqliteOk) { refuse('megamind on old Node: a plain refusal', /needs Node 22\.5/, S('megamind.mjs'), 'test'); refuse('the Lab on old Node: a plain refusal', /needs Node 22\.5/, S('lab.mjs'), 'test-self'); }
else {
run('megamind: capture, tray till the yes, broken promise sent back, recall, ladder, graph', /megamind self-test: ok/, S('megamind.mjs'), 'test');
// the Lab renders and studies a dozen clips (about 2 min alone), so it gets 10 min, not run()'s 4
{ const q = spawnSync(process.execPath, [S('lab.mjs'), 'test-self'], { cwd: root, encoding: 'utf8', timeout: 600000 }), t = q.stdout + q.stderr, ok = q.status === 0 && /lab self-test: ok/.test(t); if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', 'lab: ease-in read, grade, hit offset, wrong attempt exits 2, tray till the yes, layers, tool pick', ok ? '' : '\n' + t.slice(-800)) }
}
run('humanize: every AI tell caught, clean lines pass, hook contrast and dialogue allowed', /humanize self-test: ok/, S('humanize.mjs'), 'test');
{ // the taste check: a blind critic's scores, each with a quoted line that must really be in the script
  const td = path.join(root, 'taste test'), sc = path.join(td, 'script.txt'), an = path.join(td, 'taste', 'answers.md');
  fs.mkdirSync(path.join(td, 'taste'), { recursive: true });
  fs.writeFileSync(sc, 'The keeper locks the lighthouse door for the last time.\nHe hangs the brass key on a nail by the stove.\nThe council sends a letter. Two lines. No thanks.\nIn spring, a girl finds the key on the nail.\nShe climbs the stairs. The lamp still turns.\n');
  run('taste: brief numbers the lines for a blind critic', /Wrote .*brief\.md/, S('taste.mjs'), 'brief', sc);
  { const pg = path.join(td, 'para.txt'); fs.writeFileSync(pg, 'One long paragraph. Two sentences in it. Three.\n'); run('taste: a paragraph script is numbered one sentence per line', /Wrote/, S('taste.mjs'), 'brief', pg, '--out', path.join(td, 'para', 'brief.md')); if (!/L3  Three\./.test(fs.readFileSync(path.join(td, 'para', 'brief.md'), 'utf8'))) { bad++; console.log('FAIL taste: paragraph not split into sentences'); } }
  const good = ['HOOK: 4 | "The keeper locks the lighthouse door for the last time." | mid-moment', 'SPECIFIC: 4 | "He hangs the brass key on a nail by the stove." | concrete', 'SURPRISE: 3 | "In spring, a girl finds the key on the nail." | a turn', 'VOICE: 4 | "Two lines. No thanks." | human', 'EARNED: 4 | "She climbs the stairs. The lamp still turns." | earned', 'TIGHT: 4 | "The council sends a letter." | first to cut', 'STOP: none', 'BEST: "Two lines. No thanks."', 'WORST: "The council sends a letter." -> "A letter comes."', 'VERDICT: SHIP | give the girl a detail'];
  fs.writeFileSync(an, good.join('\n') + '\n');
  run('taste: an honest review with real quotes passes', /the critic would post it/, S('taste.mjs'), 'check', sc);
  fs.writeFileSync(an, good.map(l => l.startsWith('HOOK') ? 'HOOK: 4 | "The sea was angry that night." | invented' : l).join('\n') + '\n');
  refuse('taste: a quote that is not in the script is refused', /not in the script/, S('taste.mjs'), 'check', sc);
  fs.writeFileSync(an, good.map(l => l.startsWith('STOP') ? 'STOP: L1' : l.startsWith('VERDICT') ? 'VERDICT: REWRITE | flat' : l).join('\n') + '\n');
  refuse('taste: a swipe in the first fifth and a REWRITE are refused', /first fifth[\s\S]*REWRITE/, S('taste.mjs'), 'check', sc);
  { // a rewrite that keeps the opening: the hook is a tie, the new draft needs three of the other five
    const old = path.join(td, 'old.txt'); fs.writeFileSync(old, 'The keeper locks the lighthouse door for the last time.\nHe hangs the brass key on a nail by the stove.\nIt was very sad and really amazing.\nThe end.\n');
    run('taste: an A/B with the same opening makes the hook a tie', /Wrote/, S('taste.mjs'), 'brief', sc, '--against', old);
    const key = JSON.parse(fs.readFileSync(path.join(td, 'taste', 'key.json'), 'utf8')), N = key.A === 'new' ? 'A' : 'B';
    if (!key.sameOpen) { bad++; console.log('FAIL taste: same opening not detected'); }
    fs.writeFileSync(an, ['HOOK: tie', `SPECIFIC: ${N} | "In spring, a girl finds the key on the nail." | x`, `SURPRISE: ${N} | "She climbs the stairs. The lamp still turns." | x`, `VOICE: ${N} | "Two lines. No thanks." | x`, `EARNED: ${N === 'A' ? 'B' : 'A'} | "The end." | x`, `TIGHT: ${N === 'A' ? 'B' : 'A'} | "It was very sad and really amazing." | x`, 'VERDICT: ' + N].join('\n') + '\n');
    run('taste: a rewrite that wins three of five with a tied hook passes', /wins 3 of 5[\s\S]*hook a tie/, S('taste.mjs'), 'check', sc);
  }
}
run('rebuild: only changed steps and what follows them run, hand patches and failures caught', /rebuild self-test: ok/, S('rebuild.mjs'), 'test');
run('blender kit: the tools load and planted faults are caught (or Blender is absent)', /bkit self-test: ok/, S('bkit.mjs'), 'test');
run('planned lists: a bare time or a vague reason is refused, checked moments are read', /planned self-test: ok/, S('planned.mjs'), 'test');
run('pathcheck --source: a misread is proven against the source, a real slip and a source fault are not', /pathcheck self-test: ok/, S('pathcheck.mjs'), 'test');
run('grain hold: held on slow runs, moving on mid-film freezes, held on the end card', /grainhold self-test: ok/, S('grainhold.mjs'), 'test');
run('rigid check: a steady pan passes, a one-frame kick fails', /rigidcheck self-test: ok/, S('rigidcheck.mjs'), 'test');
run('camera: signature shots load, dolly-zoom math, sig: names read', /camera self-test: ok/, S('camera.mjs'), '--test');
run('camera: dolly-zoom end distance', /end 70 mm at 5\.83 m/, S('camera.mjs'), '--shot', 'dolly-zoom', '--from', '24mm@2m', '--to', '70mm');
run('scroll: window, duplicates, seen links, 40/40/20 score, --add with nulls and provider shapes, routes, treg estimate and gate, YouTube skipped without a key', /scroll self-test: ok/, S('scroll.mjs'), '--test');
run('scroll plan: time words left out of the searches', /searches: +blender animation \|(?![^\n]*week)/, S('scroll.mjs'), 'plan', 'blender animation this week', '--out', path.join(root, 'scroll plan'));
{ // the doomscroll end to end with no network: vidIQ-shaped posts in by --add, every fetcher left out; a second run hides what was shown
  const sd = path.join(root, 'scroll run'), af = path.join(root, 'vidiq posts.json'), ago = h => new Date(Date.now() - h * 36e5).toISOString();
  fs.writeFileSync(af, JSON.stringify([{ platform: 'tiktok', url: 'https://www.tiktok.com/@a/video/1', text: 'walk cycle in 60 seconds', author: '@a', date: ago(5), likes: '12K', comments: 300, views: '1.1M' }, { platform: 'instagram', url: 'https://www.instagram.com/reel/x', title: 'geometry nodes rain', date: ago(30), likes: 800, views: 40000 }, { platform: 'x', url: 'https://x.com/b/status/2', text: 'too old', date: ago(24 * 9), likes: 5 }]));
  run('scroll run: --add merged, old post dropped, scroll.md written, cost 0', /1 too old[\s\S]*Cost: 0[\s\S]*Wrote .*scroll\.md/, S('scroll.mjs'), 'run', 'blender animation', '--since', '7d', '--sources', 'none', '--add', af, '--out', sd);
  run('scroll run again: links already shown are left out', /2 already shown/, S('scroll.mjs'), 'run', 'blender animation', '--since', '7d', '--sources', 'none', '--add', af, '--out', sd);
  refuse('scroll run with no topic is refused plainly', /Usage: scroll\.mjs run/, S('scroll.mjs'), 'run');
  // TikTok, Instagram and X routes: treg is never called without the maker's yes to the estimate (no network: the gate stops first)
  const tw = process.env.TREG_TOKEN; process.env.TREG_TOKEN = 'harness-offline';
  run('scroll plan: treg picked when TREG_TOKEN is set and no browser yes', /TikTok: treg/, S('scroll.mjs'), 'plan', 'blender animation', '--out', sd);
  run('scroll run: treg refused without --yes-spend, nothing spent', /Not run: treg: 3 calls planned[\s\S]*--yes-spend 0\.06/, S('scroll.mjs'), 'run', 'blender animation', '--sources', 'tiktok', '--out', sd);
  if (tw === undefined) delete process.env.TREG_TOKEN; else process.env.TREG_TOKEN = tw;
  refuse('scroll browse: refused until the maker says yes to the browser risk', /may go against their terms/, S('scroll.mjs'), 'browse', 'blender animation', '--out', sd);
  run('scroll browse: after the yes, the pages to read and the read-only rules', /tiktok\.com\/search[\s\S]*never like, follow/, S('scroll.mjs'), 'browse', 'blender animation', '--i-accept-browser-risk', '--out', sd);
  run('scroll plan: the signed-in browser comes first once the yes is kept', /TikTok: browser/, S('scroll.mjs'), 'plan', 'blender animation', '--out', sd); }
{ const sp = path.join(root, 'sig plan.txt'); fs.writeFileSync(sp, '[1] SHOT: WS, still SEE: a hall\n[2] SHOT: MCU, sig: dolly-zoom SEE: her face\n[3] SHOT: CU, orbit, sig: 360 SEE: the kiss\n[4] SHOT: ECU, still, sig: moonwalk-cam SEE: a key\n');
  refuse('camera --check: an unknown signature shot and two big ones without a reason are refused', /no signature shot called "moonwalk-cam"[\s\S]*2 big signature shots/, S('camera.mjs'), '--check', sp); }
{ // 3.85.0: one take, four methods (guides/talking-head-ai.md)
  run('multicam: planner rules, refusals, supers, collage, prompts, free render and measure', /multicam self-test: ok/, S('multicam.mjs'), 'test');
  run('lookbook: the 10.00 s timeline, the worn-product gate and the dossier gates', /lookbook self-test: ok/, S('lookbook.mjs'), 'test');
  const mw = (name, parts) => { let t = 0.3; const W = []; for (const [s, g] of parts) { for (const w of s.split(' ')) { W.push({ word: w, start: +t.toFixed(2), end: +(t + 0.28).toFixed(2) }); t += 0.34 } t += g } fs.writeFileSync(path.join(root, name), JSON.stringify(W)) };
  mw('mc words.json', [['Stop editing like', 0.05], ['this.', 0.35], ['One take is enough', 0.4], ['when the cuts land', 0.3], ['on your breaths.', 0.4], ['Try it today.', 0]]);
  run('multicam plan: cuts in breaths, opening held, last cut back to the original', /MULTICAM PLAN[\s\S]*original[\s\S]*Plan passes/, S('multicam.mjs'), 'plan', 'mc words.json', '--blocks', '4', '--out', 'mc plan.json');
  const P = JSON.parse(fs.readFileSync(path.join(root, 'mc plan.json'), 'utf8')); P.shots[1].at = 0.5; P.shots[2].at = 2.5; P.shots[P.shots.length - 1].angle = 'wide'; P.shots[1].text = 'a slow zoom in';
  fs.writeFileSync(path.join(root, 'mc bad.json'), JSON.stringify(P));
  refuse('multicam check: a short opening, a mid-word cut, a zoom and an ending off the original are refused', /^(?=[\s\S]*held 0\.5 s)(?=[\s\S]*describes a move)(?=[\s\S]*mid-word)(?=[\s\S]*return to the original)/, S('multicam.mjs'), 'check', 'mc bad.json', '--words', 'mc words.json');
  mw('mc pills.json', [['Every single morning', 0.4], ['take these pills', 0.4], ['and feel better', 0]]);
  run('kinetic plan for the supers', /KINETIC PLAN/, S('multicam.mjs'), 'plan', 'mc pills.json', '--kinetic', '--blocks', '2', '--out', 'mc kplan.json');
  refuse('supers: a word models block is flagged before anything is generated', /BLOCKED WORD: pills/, S('multicam.mjs'), 'supers', 'mc pills.json', 'mc kplan.json');
  fs.writeFileSync(path.join(root, 'mc dense.json'), JSON.stringify([0, 0.5, 1, 1.5, 2, 2.5].map(() => ({ from: 0, to: 3.4, text: 'EVERY SINGLE MORNING' }))));
  refuse('supers --check: one every half second is too dense', /one every 0\.\d s/, S('multicam.mjs'), 'supers', '--check', 'mc dense.json', '--words', 'mc pills.json');
  run('lookbook check: 15 cuts on the 120 BPM grid sum to exactly 10.00 s', /15 hard cuts[\s\S]*10\.00 s in all/, S('lookbook.mjs'), 'check');
  refuse('lookbook fits: a carried bag does not fit', /does not fit/, S('lookbook.mjs'), 'fits', 'mini', 'crossbody', 'bag');
  for (const [q, id] of [['make my talking head look multicam', 'multicam'], ['add kinetic text', 'supers'], ['collage reel from my video', 'collage'], ['lookbook ad from this product photo', 'lookbook']]) run(`routing: "${q}" reaches ${id}`, new RegExp(`\\[${id}\\]`), S('ways.mjs'), '--ask', q);
}
run('loops: due in the maker\'s timezone, breaker, cadence floor, clean stop, held credit and post steps, finish', /loops self-test: ok/, S('loops.mjs'), '--test');
{ // standing loops from the command line: offered not made, refused when too fast or not a skill script, a clean stop, a printed (never installed) schedule
  const lc = path.join(root, 'loop channel'); fs.mkdirSync(lc);
  run('loops: starters are offered, not made', /trend-digest[\s\S]*--starter trends/, S('loops.mjs'), 'starters', lc);
  if (fs.existsSync(path.join(lc, 'loops.json'))) { bad++; console.log('FAIL loops: starters made a loop without the maker'); }
  refuse('loops: faster than daily is refused without the maker', /at most daily/, S('loops.mjs'), 'add', lc, '--name', 'busy', '--every', '6h', '--job', 'loop.mjs test');
  refuse('loops: only the skill\'s own scripts run', /this skill's scripts/, S('loops.mjs'), 'add', lc, '--name', 'other', '--every', '1d', '--job', 'rm -rf .');
  run('loops: a results check-in is added', /Added results-check-in/, S('loops.mjs'), 'add', lc, '--starter', 'results');
  run('loops: due lists it', /DUE  results-check-in/, S('loops.mjs'), 'due', lc);
  run('loops: nothing owed is a clean stop', /results-check-in: nothing new/, S('loops.mjs'), 'run', 'results-check-in', '--in', lc);
  refuse('loops: evolve cannot go faster than daily', /cannot reschedule itself/, S('loops.mjs'), 'evolve', 'results-check-in', '--in', lc, '--every', '2h');
  run('loops: the scheduler line is printed, never installed', /installs none[\s\S]*schtasks[\s\S]*crontab/, S('loops.mjs'), 'schedule', lc);
  // the guarded heartbeat and the lease on a loop (guides/long-runs.md)
  fs.writeFileSync(path.join(lc, 'notes.txt'), 'one');
  run('loops: a guarded loop is added', /Added watched/, S('loops.mjs'), 'add', lc, '--name', 'watched', '--every', '1d', '--watch', 'notes.txt', '--job', 'guard.mjs card {folder}');
  run('loops: a guarded loop runs the first time', /watched: done/, S('loops.mjs'), 'run', 'watched', '--in', lc);
  run('loops: then skips when nothing changed', /skip: nothing changed \(watched\)/, S('loops.mjs'), 'run', 'watched', '--in', lc);
  fs.writeFileSync(path.join(lc, 'notes.txt'), 'one and two');
  run('loops: a changed watched file runs it', /watched: done/, S('loops.mjs'), 'run', 'watched', '--in', lc);
  run('loops: --force runs it unchanged', /watched: done/, S('loops.mjs'), 'run', 'watched', '--in', lc, '--force');
  run('loops: a held job is added', /Added spender/, S('loops.mjs'), 'add', lc, '--name', 'spender', '--every', '1d', '--job', 'spend.mjs {folder} --add 5');
  run('loops: the credit step is held, not run', /held for the maker/, S('loops.mjs'), 'run', 'spender', '--in', lc);
  run('loops: then it waits on the maker', /skip: waiting on the maker for the job spends credits/, S('loops.mjs'), 'run', 'spender', '--in', lc);
  run('loops: the card says so', /Waiting on:\*\* the maker for the job spends credits/, S('guard.mjs'), 'card', lc, '--loop', 'spender');
  run('loops: a loop lease is taken by another chat', /Took loop-watched for other-chat/, S('guard.mjs'), 'lease', 'take', lc, 'loop-watched', '--holder', 'other-chat');
  refuse('loops: a second run is refused while another chat runs it', /other-chat holds loop-watched until/, S('loops.mjs'), 'run', 'watched', '--in', lc);
  run('loops: the other chat releases it', /Released loop-watched/, S('guard.mjs'), 'lease', 'release', lc, 'loop-watched', '--holder', 'other-chat');
}
run('guard: leases refused, renewed, taken over when expired and logged; heartbeat skips; the card', /guard self-test: ok/, S('guard.mjs'), '--test');
run('design: motion tokens, fonts with substitutes, the 4/8 grid, directions not colours, replicate first', /design self-test: ok/, S('design.mjs'), 'test');
{ // design.md from a project's look, refused while blank; versions by direction, never by colour
  const dp = path.join(root, 'design projects'); fs.mkdirSync(dp);
  run('design: a project for the page', /Made/, S('project.mjs'), 'new', 'Film page', '--for', 'youtube', '--seconds', '60', '--in', dp);
  const pd = path.join(dp, fs.readdirSync(dp)[0]);
  run('design: init takes the look\'s palette', /Wrote .*design\.md/, S('design.mjs'), 'init', pd);
  refuse('design: check refuses blanks and fonts with no substitute', /blanks left/, S('design.mjs'), 'check', pd);
  refuse('design: a colour is not a direction', /picks a colour/, S('design.mjs'), 'vary', pd, '--for', 'thumbnail', '--directions', 'red, blue');
  run('design: three versions by direction', /v1 dark editorial, v2 brutalist, v3 minimal/, S('design.mjs'), 'vary', pd, '--for', 'thumbnail', '--directions', 'dark editorial, brutalist, minimal');
  refuse('design: a vague motion word is refused', /not a motion token/, S('design.mjs'), 'motion', 'smooth fade');
}
run('camera: the FPV fly-through names the splat route for a real place', /Real place: A real location: a Gaussian splat/, S('camera.mjs'), '--shot', 'fpv');
run('engines: routing rules, machine guess, bench override and unverified licences (self-test)', /engines self-test: ok/, S('engines.mjs'), '--test');
run('engines: a fly-through of a real place on a strong card trains, cleans, then renders the splat', /Picked: nerfstudio[\s\S]*then: SuperSplat[\s\S]*then: Spark/, S('engines.mjs'), 'route', 'fpv fly-through of a real place', '--machine', 'strong');
run('engines: a weak machine is not offered splat training, only the viewer', /Picked: SuperSplat[\s\S]*Held back: nerfstudio[^\n]*needs an NVIDIA card/, S('engines.mjs'), 'route', '360 orbit of a real location', '--machine', 'weak');
run('engines: a 3D model from concept art routes to the steered asset loop', /Picked: The steered asset loop[\s\S]*then: AnyMachine[\s\S]*then: AnyPainter/, S('engines.mjs'), 'route', 'build a 3D robot from one piece of concept art', '--machine', 'weak');
run('asset loop: every gate on tiny pictures (self-test)', /assetloop self-test: ok/, S('assetloop.mjs'), '--test');
{ // the steered asset loop, step by step as an orchestrator runs it: 64 px colour frames from ffmpeg, nothing installed, nothing paid
  const A = path.join(root, 'asset loop', 'bot'), AL = S('assetloop.mjs'), ff = (...a) => spawnSync('ffmpeg', ['-v', 'error', '-y', ...a]);
  const pic = (f, part, body) => { fs.mkdirSync(path.dirname(f), { recursive: true }); ff('-f', 'lavfi', '-i', `color=c=${body}:s=64x64`, '-vf', `drawbox=x=0:y=0:w=24:h=24:color=${part}:t=fill`, '-frames:v', '1', f); };
  const cams = ['c01-hero', 'c02-front', 'c03-right'], shoot = (r, part, body, skip) => cams.filter(c => c !== skip).forEach(c => pic(path.join(A, 'rounds', r, c + '.png'), part, body));
  const answer = (r, who, overall) => { const f = path.join(A, 'reviews', r + '-cold.md'), head = fs.readFileSync(f, 'utf8').split(/^## Review\s*$/m)[0]; fs.writeFileSync(f, head + `## Review\nReviewer: ${who}\nPART head: 5 | flat\nPART arm: 4 | plates\nOVERALL: ${overall}\nFIX 1: [GEOMETRY] arm: wrap the plates round the arm\nFIX 2: [GEOMETRY] arm: cut the chains back\nFIX 3: [TEXTURE] head: dust toward the cutter\n`); };
  const round = (r, who, overall, part = 'red', body = 'blue') => { shoot(r, part, body); spawnSync(process.execPath, [AL, 'round', A, r, '--builder', who]); spawnSync(process.execPath, [AL, 'review', A, r]); answer(r, 'fresh-' + r, overall); spawnSync(process.execPath, [AL, 'review', A, r, '--read']); };
  pic(path.join(root, 'asset loop', 'concept.png'), 'orange', 'gray');
  run('asset loop: init saves the fixed cameras once', /3 fixed cameras saved/, AL, 'init', A, '--concept', path.join(root, 'asset loop', 'concept.png'), '--cams', '3', '--parts', 'head, arm');
  shoot('r01', 'red', 'blue', 'c03-right');
  refuse('asset loop: a round that misses a camera is refused', /does not cover every camera[\s\S]*c03-right/, AL, 'round', A, 'r01', '--builder', 'builder-1');
  shoot('r01', 'red', 'blue'); run('asset loop: a round with every camera registers', /all 3 cameras rendered/, AL, 'round', A, 'r01', '--builder', 'builder-1');
  run('asset loop: the sheet puts each render beside the concept', /Sheet: /, AL, 'sheet', A, 'r01');
  run('asset loop: the cold brief is written', /Cold review brief/, AL, 'review', A, 'r01');
  answer('r01', 'builder-1', 4); refuse('asset loop: the builder reviewing its own round is refused', /never scores its own round/, AL, 'review', A, 'r01', '--read');
  answer('r01', 'fresh-r01', 4); run('asset loop: a fresh reviewer\'s scores are read', /overall 4/, AL, 'review', A, 'r01', '--read');
  run('asset loop: take carries only the picked fixes', /Taken from r01: 1, 3/, AL, 'take', A, 'r01', '--fixes', '1,3');
  { const b = fs.readFileSync(path.join(A, 'briefs', 'after-r01-builder.md'), 'utf8'), ok = /wrap the plates/.test(b) && /dust toward the cutter/.test(b) && !/cut the chains/.test(b); if (!ok) bad++; console.log((ok ? 'ok  ' : 'FAIL') + ' asset loop: the builder brief has fixes 1 and 3, not 2'); }
  run('asset loop: the maker accepts the head (frozen)', /Frozen: head/, AL, 'accept', A, 'head', '--round', 'r01', '--box', 'c01-hero:0,0,24,24 c02-front:0,0,24,24');
  round('r02', 'builder-2', 5, 'red', 'green'); run('asset loop: a round that leaves the frozen head alone passes', /all unchanged in r02/, AL, 'check', A, 'r02');
  round('r03', 'builder-3', 5, 'yellow', 'green'); refuse('asset loop: a round that changed the frozen head is refused', /head changed on c01-hero/, AL, 'check', A, 'r03');
  round('r04', 'builder-4', 4.5); run('asset loop: two rounds without a rise flag a STALL and suggest a paint-over', /STALL[\s\S]*paint over the concept/, AL, 'scores', A);
  shoot('r05', 'red', 'white'); refuse('asset loop: a texture pass with no world-logic note is refused', /world-logic note/, AL, 'round', A, 'r05', '--builder', 'builder-5', '--pass', 'texture');
  refuse('asset loop: wear placed by noise is refused', /by noise/, AL, 'wear-note', A, '--does', 'breaks rock with a drum cutter', '--been', 'a hundred years in open-pit mines', '--causes', 'random grime -> everywhere; soot -> above the vents');
  run('asset loop: a world-logic note with causes passes', /World-logic note: ready/, AL, 'wear-note', A, '--does', 'breaks rock with a drum cutter', '--been', 'a hundred years in open-pit mines', '--causes', 'rock dust -> faces toward the cutter; rubs -> shoulder pivots');
  run('asset loop: then the texture pass registers', /\(texture\) by builder-5/, AL, 'round', A, 'r05', '--builder', 'builder-5', '--pass', 'texture');
  refuse('asset loop: a paint-over with no legend rule is refused', /green = plane change/, AL, 'paintover', A, path.join(root, 'asset loop', 'concept.png'), '--legend', 'red = forearm shell');
}
run('engines: the pick on a weak machine is three.js, with the reason', /Suggested for this machine[^\n]*three\.js in software[^\n]*no usable graphics card/, S('engines.mjs'), 'pick', '--machine', 'weak');
run('engines: the bench skips an engine that is not installed and gives it no number', /Blender Cycles: skipped: Blender is not installed[\s\S]*Blender Eevee: skipped/, S('engines.mjs'), 'bench', '--engines', 'cycles,eevee', '--blender', path.join(root, 'no blender.exe'), '--save', 'no');
run('ways: a job for acting it yourself picks MediaPipe', /PICKED FOR "act it yourself"[\s\S]*Picked: MediaPipe/, S('ways.mjs'), '--job', 'act it yourself');
run('code board: one frame per shot from cutouts, a sheet and board.html', /cutboard self-test: ok/, S('cutboard.mjs'), 'test');
{ // rhythm: four long lines in a row are flat; the long, short, long, short rewrite passes (guides/script.md, "Rhythm")
  fs.writeFileSync(path.join(root, 'rh flat.txt'), 'Is it possible to study for 24 hours in a public library?\nI first have to find a local library that opens for 24 hours.\nSo I searched on Google Maps to find one near my house.\nBut the problem was all the libraries closed at 10pm.\n');
  fs.writeFileSync(path.join(root, 'rh beat.txt'), 'Is it possible to study for 24 hours in a public library?\nLet\'s find out.\nI first have to find a local library that opens for 24 hours.\nBut there was a problem.\nAll the libraries around me closed at 10pm.\n');
  refuse('script rhythm: four long sentences in a row are flat', /Rhythm LLLL[\s\S]*Flat rhythm/, S('script.mjs'), '--check', 'rh flat.txt');
  run('script pick: a crime Short gets the mystery shape, a stakes hook and the always-on list', /Shape: mystery[\s\S]*Hook: Stakes[\s\S]*Chekhov's gun[\s\S]*rhythm/, S('script.mjs'), '--pick', 'the man who disappeared from a cruise ship', '--seconds', '60');
  run('script pick: a makeover gets before-after and result first', /Shape: before-after[\s\S]*Hook: Result first/, S('script.mjs'), '--pick', 'kitchen makeover for 80 dollars', '--seconds', '45');
  run('script pick: no clear kind and short falls back to the modern arc', /Shape: modern-arc/, S('script.mjs'), '--pick', 'my grandmother', '--seconds', '60');
  refuse('script rhythm: long, short, long, short is not flagged', /^(?![\s\S]*Flat rhythm)(?![\s\S]*Choppy)[\s\S]*Rhythm LSLSM/, S('script.mjs'), '--check', 'rh beat.txt');
}
refuse('a gate refuses a bare planned time', /no reason/, S('framegate.mjs'), 'audit', S('planned.mjs'), '--planned', '12.3');
run('drawn film page', /wrote/, S('film.mjs'), 'warli', 'a film', '--draw', 'yes', '--seconds', '2');
run('still sheet', /wrote/, S('render.mjs'), 'a film/film.html', 'sheet.jpg', '--still', '0.5,1', '--shape', '640x360');
run('film', /wrote/, S('render.mjs'), 'a film/film.html', 'p.mp4', '--fps', '12', '--shape', '640x360');
run('sound', /wrote/, S('sound.mjs'), 'a film/film.html', 's.wav');
run('finish', /wrote/, S('finish.mjs'), 'p.mp4', 'o.mp4', '--style', 'warli', '--audio', 's.wav', '--keepmotion', 'yes');
run('review', /sound: yes/, S('review.mjs'), 'o.mp4');
run('frame check', /\d+ frames, \d+ cuts, \d+ flags/, S('frames.mjs'), 'o.mp4', '--sheet', 'flags.jpg');
// review sheets label frames with drawtext; an ffmpeg without it (Homebrew's on a Mac) still makes them, unlabelled
run('colour sheet (labelled, or unlabelled where ffmpeg has no drawtext)', /wrote .*shot/, S('grade.mjs'), '--sheet', 'o.mp4', 'grade sheet.jpg');
run('study frame grid (labelled, or unlabelled where ffmpeg has no drawtext)', /pages [1-9]/, '--input-type=module', '-e', `const u = await import('node:url'), { frameGrids } = await import(u.pathToFileURL(${JSON.stringify(S('study.js'))}).href), r = frameGrids('o.mp4', 'study out', 2, 12); console.log('pages ' + r.pages)`);
{ // 3.87.0: the frame study (ported from reanimate): a white box eases out from 0.5 s for 1 s; the numbers must come back to the frame
  const ff = (...a) => spawnSync('ffmpeg', ['-v', 'error', '-y', ...a], { cwd: root });
  const box = (n, curve, delay) => { const p = `clip((t-${delay})/1\\,0\\,1)`; ff('-f', 'lavfi', '-i', 'color=c=black:s=320x180:r=25:d=2.5', '-f', 'lavfi', '-i', 'color=c=white:s=40x40:r=25:d=2.5', '-filter_complex', `[0][1]overlay=x='${curve === 'out' ? `20+240*(1-pow(1-${p}\\,3))` : `20+240*${p}`}':y=70:shortest=1,format=yuv420p`, '-c:v', 'libx264', '-crf', '12', n) };
  box('ease ref.mp4', 'out', 0.5); box('ease late.mp4', 'out', 0.62); box('ease linear.mp4', 'linear', 0.5);
  run('frame study: activity reads the move start (0.48-0.52 s), length (about 1 s) and ease-out from the frames alone', /starts 0\.(4[89]|5[0-2]) s, lasts (0\.9[2-9]|1\.0\d|1\.1[0-2]) s[\s\S]*frames rule: ease-out/, S('framestudy.mjs'), 'activity', 'ease ref.mp4', '--quiet');
  run('frame study: track writes the box every frame', /63 frames at 25 fps/, S('framestudy.mjs'), 'track', 'ease ref.mp4', '--out', 'ease track.json');
  run('frame study: ease fits an ease-out curve over about 1000 ms starting about 500 ms, travel 40 -> 280 px', /40 -> 280[\s\S]*family \(frames rule\): ease-out[\s\S]*best fit: \S+ easeOut\w+ over ~(9[5-9]\d|10[0-4]\d) ms from ~(4[89]\d|5[0-2]\d) ms/, S('framestudy.mjs'), 'ease', '--track', 'ease track.json', '--prop', 'cx');
  refuse('frame study: compare refuses a rebuild 3 frames late, offset +3 frames (+0.12 s)', /3 frames \(\+0\.12 s\) late[\s\S]*start \+0\.12 s[\s\S]*FAIL/, S('framestudy.mjs'), 'compare', 'ease ref.mp4', 'ease late.mp4', '--quiet');
  refuse('frame study: compare refuses a linear rebuild of an ease-out (easing family)', /Easing family: ease-out against linear: FAIL/, S('framestudy.mjs'), 'compare', 'ease ref.mp4', 'ease linear.mp4', '--quiet');
  run('frame study: compare passes the reference against itself', /Timing error[\s\S]*PASS[\s\S]*MATCH: timing and easing agree/, S('framestudy.mjs'), 'compare', 'ease ref.mp4', 'ease ref.mp4', '--quiet', '--sheet', 'ease cmp.jpg');
  run('frame study: spec.md is written with a measured row and the pattern list', /wrote ease spec\.md/, S('framestudy.mjs'), 'spec', 'ease spec.md', '--from', 'ease ref.mp4');
  { const t = fs.existsSync(path.join(root, 'ease spec.md')) ? fs.readFileSync(path.join(root, 'ease spec.md'), 'utf8') : ''; if (!/centre x \(px\) \| 40(\.\d+)? -> 280[^|]*\| (4[89]\d|5[0-2]\d) \| (9[5-9]\d|10[0-4]\d) \| ease-out/.test(t) || !/## Timeline/.test(t)) { bad++; console.log('FAIL frame study: spec.md row\n' + t.slice(0, 1200)) } else console.log('ok   frame study: spec.md row reads 40 -> 280 px, about 500 ms, about 1000 ms, ease-out') }
  run('frame study self-test: sheets, compare sheet, and a web page on a virtual clock (or no browser)', /framestudy self-test: ok/, S('framestudy.mjs'), 'test');
}
{ // 3.50.0: four eye rows of guides/numbers.md, measured; each refuses a bad fixture in plain words and passes a good one
  const ff = (...a) => spawnSync('ffmpeg', ['-v', 'error', '-y', ...a], { cwd: root });
  ff('-f', 'lavfi', '-i', 'color=c=gray:s=108x192:d=1', '-pix_fmt', 'yuv420p', 'talk.mp4');
  fs.writeFileSync(path.join(root, 'talk script.txt'), 'HEAR: So the bridge fell in nineteen forty.\nHEAR: Nobody saw it coming.\n');
  const words = (name, parts) => { let t = 0.5; const W = []; for (const [s, g] of parts) { for (const w of s.split(' ')) { W.push({ word: w, start: t, end: t + 0.3 }); t += 0.4 } t += g } fs.writeFileSync(path.join(root, name), JSON.stringify(W)) };
  words('talk bad.json', [['So the bridge.', 0.5], ['um', 0.1], ['So the bridge fell in', 0.9], ['nineteen forty.', 1.2], ['Nobody saw it coming.', 0]]);
  words('talk good.json', [['So the bridge fell in', 0.9], ['nineteen forty.', 0.3], ['Nobody saw it coming.', 0]]);
  refuse('tighten refuses a retake, a filler and a gap in talking footage', /REFUSED[\s\S]*retake[\s\S]*Tighten:/, S('tighten.mjs'), 'talk.mp4', 'talk script.txt', '--words', 'talk bad.json', '--check');
  run('tighten passes a tight cut and keeps the pause before a number', /nothing to cut[\s\S]*1 pause before a number/, S('tighten.mjs'), 'talk.mp4', 'talk script.txt', '--words', 'talk good.json', '--check');
  for (const [n, s] of [['loop good.mp4', '2'], ['loop bad.mp4', '1.5']]) ff('-f', 'lavfi', '-i', `color=c=black:s=128x128:r=30:d=${s}`, '-f', 'lavfi', '-i', `color=c=white:s=20x20:r=30:d=${s}`, '-filter_complex', "[0][1]overlay=x='54+40*sin(2*PI*t/2)':y=54:format=yuv444", '-pix_fmt', 'yuv444p', n);
  refuse('the loop seam refuses a jump', /jumps at the seam/, S('review.mjs'), 'loop bad.mp4', '--loop');
  run('the loop seam joins a true loop', /Loop seam:.*joins/, S('review.mjs'), 'loop good.mp4', '--loop');
  const cue = (n, ex) => ff('-f', 'lavfi', '-i', 'color=c=red:s=64x36:r=30:d=7', '-f', 'lavfi', '-i', 'color=c=blue:s=64x36:r=30:d=7', '-f', 'lavfi', '-i', `aevalsrc='${ex}':s=16000:d=7`, '-filter_complex', "[0][1]overlay=enable='gte(mod(t,2),1)'[v]", '-map', '[v]', '-map', '2:a', '-c:a', 'pcm_s16le', '-pix_fmt', 'yuv420p', n);
  cue('beat good.mkv', '0.9*random(0)*lt(mod(t,1),0.03)*gte(t,0.5)'); cue('beat bad.mkv', '0.9*random(0)*(lt(mod(t,1),0.03)*gte(t,0.5)*lt(t,4.5)+between(t,4.05,4.08))+0.2*random(1)*between(t,1.9,1.999)*(t-1.9)/0.1');
  refuse('a music-led cut refuses missing hits, a short whoosh and a smear', /needs 70%[\s\S]*swells in under 0\.2 s[\s\S]*two hits within 80 ms/, S('cues.mjs'), 'beat bad.mkv', '--music-led');
  run('a music-led cut with a hit on every cut passes', /6 cuts with a sound/, S('cues.mjs'), 'beat good.mkv', '--music-led');
  // a font file this runner really has (macOS has no DejaVu); ffmpeg's filter syntax needs a drive colon escaped
  const font = ['C:/Windows/Fonts/arial.ttf', '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', '/System/Library/Fonts/Supplemental/Arial.ttf', '/System/Library/Fonts/Helvetica.ttc', '/Library/Fonts/Arial Unicode.ttf'].find(p => fs.existsSync(p));
  const drawtext = /\bdrawtext\b/.test(String(spawnSync('ffmpeg', ['-hide_banner', '-filters'], { encoding: 'utf8' }).stdout)); // Homebrew's ffmpeg is built without it
  if (!drawtext) console.log('skip the stricter app safe zone: this ffmpeg has no drawtext filter to draw the test caption');
  else if (!font) console.log('skip the stricter app safe zone: no known font file on this machine to draw the test caption');
  else {
    const drawn = [['safe good.mp4', 1000], ['safe bad.mp4', 1500]].map(([n, y]) => ff('-f', 'lavfi', '-i', 'color=c=0x334455:s=1080x1920:r=30:d=2', '-vf', `drawtext=fontfile='${font.replace(':', '\\:')}':text='Bridges fall slowly':fontsize=80:fontcolor=white:x=(w-text_w)/2:y=${y}`, '-pix_fmt', 'yuv420p', n));
    if (drawn.some(q => q.status !== 0)) { bad++; console.log('FAIL the stricter app safe zone: ffmpeg could not draw the test caption with ' + font + '\n' + drawn.map(q => String(q.stderr)).join('')) }
    else {
      const qs = f => spawnSync(process.execPath, [S('qc.mjs'), f, '--strict-safe'], { cwd: root, encoding: 'utf8', timeout: 600000 }), g = qs('safe good.mp4'), b = qs('safe bad.mp4');
      // with no OCR the check did not run, so it fails both files and says so: a check that did not run is not a pass
      const ok = ((g.status === 0 && b.status === 2 && /below y 1426/.test(b.stdout)) || (g.status === 2 && b.status === 2 && /strict-safe NOT RUN: no OCR/.test(g.stdout) && /strict-safe NOT RUN: no OCR/.test(b.stdout))) && !/\n\s+at /.test(b.stdout + b.stderr); if (!ok) bad++;
      console.log((ok ? 'ok   ' : 'FAIL ') + 'the stricter app safe zone refuses a caption on the bottom rail (or fails as NOT RUN when the OCR is missing)' + (ok ? '' : '\n' + g.stdout + b.stdout + b.stderr));
    }
  }
  // the purpose check: a first sentence that names the audience while Who is still a guess
  const made = spawnSync(process.execPath, [S('project.mjs'), 'new', 'cat brief', '--in', root], { cwd: root, encoding: 'utf8' }), cat = ((made.stdout || '').match(/^Made (.+)$/m) || [])[1];
  if (cat) fs.writeFileSync(path.join(cat.trim(), 'brief.md'), 'A short for cat owners.\n\n**Who:** cat owners (guess)\n');
  run('the purpose check catches an audience named in the first sentence while Who is a guess', /first sentence/, S('project.mjs'), 'stage', 'purpose', (cat || 'none').trim());
}
fs.mkdirSync(path.join(root, 'light one'), { recursive: true }); fs.writeFileSync(path.join(root, 'light one', 'script.txt'), 'Bridges rarely fall.\nOne small crack does it.\n');
if (/\bsubtitles\b/.test(String(spawnSync('ffmpeg', ['-hide_banner', '-filters'], { encoding: 'utf8' }).stdout))) run('light mode', /Done:[\s\S]*captions: bold[\s\S]*Package: title\.txt/, S('light.mjs'), 'light one', '--style', 'warli', '--voice', 'none', '--shape', '1:1');
else { refuse('light mode refuses to ship without the captions it promised (no libass)', /captions cannot be burned in/, S('light.mjs'), 'light one', '--style', 'warli', '--voice', 'none', '--shape', '1:1'); run('light mode, no captions on purpose', /Done:[\s\S]*captions: none[\s\S]*Package: title\.txt/, S('light.mjs'), 'light one', '--style', 'warli', '--voice', 'none', '--shape', '1:1', '--captions', 'none'); }
fs.writeFileSync(path.join(root, 'logic ok.md'), '0-2 s: a hand lifts the cup | pass\n3 s: the cup lands on the table | pass\n');
fs.writeFileSync(path.join(root, 'logic bad.md'), '0 s: a switch | pass\n1 s: the switch turns into a chair | fail: cut before it\n');
run('logic gate passes', /pass|every second/i, S('logic.mjs'), 'logic ok.md', '--seconds', '4');
refuse('logic gate catches a failing second', /fail|1 s/i, S('logic.mjs'), 'logic bad.md', '--seconds', '3');
run('action sheet', /Pace check: passes/, S('sheet.mjs'), 'stick-figure', '--subject', 'why bridges fall', '--seconds', '120', '--json', 'sheet.json');
run('short arc sheet', /SNAPBACK[\s\S]*PAYOFF/, S('sheet.mjs'), 'stick-figure', '--subject', 'x', '--seconds', '15');
run('directed sheet', /directed like Christopher Nolan/, S('sheet.mjs'), 'stick-figure', '--subject', 'x', '--seconds', '60', '--director', 'nolan', '--json', 'nolan.json');
{ // a voice: 9 lines, word times made up at 2.5 words a second
  const L = ['Why do bridges *fall*?', 'Too many trucks.', 'Wrong. Weight is fine.', 'You cross them every day.', 'So what breaks one?', 'Not age. One tiny crack.', 'And nobody looked.', 'Bridges fall over years.', 'Next: the crack still standing.'], W = []; let t = .2;
  for (const l of L) { for (const w of l.replace(/\*/g, '').split(' ')) { W.push({ word: w, start: t, end: t + .3 }); t += .4 } t += .5 }
  fs.writeFileSync(path.join(root, 'lines.txt'), L.join('\n')); fs.writeFileSync(path.join(root, 'words.json'), JSON.stringify(W));
}
run('sheet timed to a voice', /wrote voiced\.json: 9 shots/, S('sheet.mjs'), 'stick-figure', '--lines', 'lines.txt', '--words', 'words.json', '--json', 'voiced.json');
run('pace of a sheet', /passes/, S('pace.mjs'), 'sheet.json');
{ const q = spawnSync(process.execPath, [S('pace.mjs'), 'o.mp4'], { cwd: root, encoding: 'utf8', timeout: 240000 }), ok = /picture changes[\s\S]*(passes|FIX)/.test(q.stdout); if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + 'pace of a film (runs and reports; a 2 s test clip may be flagged)' + (ok ? '' : '\n' + q.stdout + q.stderr)) }
run('director treatment', /SIGNATURE:[\s\S]*Accept it only if/, S('treat.mjs'), '--director', 'wes-anderson', '--idea', 'why bridges fall', '--seconds', '45');
refuse('unknown director is refused in plain words', /No director/, S('sheet.mjs'), 'stick-figure', '--director', 'nobody-at-all');
run('picture film page', /wrote/, S('film.mjs'), 'warli', 'pic film', '--still', 'sheet.jpg', '--seconds', '2');
run('picture film', /wrote/, S('render.mjs'), 'pic film/film.html', 'q.png', '--still', '1', '--shape', '640x360');
// no browser (ChatGPT, bare containers): films drawn with kit.js play on a canvas from npm
if ((() => { try { createRequire(path.join(os.homedir(), '.odysseus', 'x.js'))('@napi-rs/canvas'); return true } catch { return false } })()) {
  process.env.FILM_ENGINE = 'canvas';
  run('no-browser doctor', /kit\.js \(2D\)/, S('doctor.mjs'));
  run('no-browser film', /wrote/, S('render.mjs'), path.join(skill, 'examples', 'watercolor.html'), 'c.mp4', '--fps', '12', '--shape', '640x360');
  run('no-browser sound', /wrote/, S('sound.mjs'), path.join(skill, 'examples', 'watercolor.html'), 'c.wav');
  refuse('no-browser WebGL page is refused in plain words', /WebGL/, S('render.mjs'), 'a film/film.html', 'c.jpg', '--still', '1');
  delete process.env.FILM_ENGINE;
} else console.log('skip no-browser renderer: npm install --prefix ~/.odysseus @napi-rs/canvas');
{ const v = path.join(root, 'my videos'); fs.mkdirSync(v);
  for (const [t, look, views] of [['a', 'film-noir', 900], ['b', 'film-noir', 1400], ['c', 'film-noir', 1100], ['d', 'stick-figure', 300], ['e', 'watercolor', 500], ['f', 'stick-figure', 400]]) {
    spawnSync(process.execPath, [S('project.mjs'), 'new', 'video ' + t, '--post', '2027-01-0' + (t.charCodeAt(0) - 96), '--in', v]);
    const d = path.join(v, '2027-01-0' + (t.charCodeAt(0) - 96) + '-video-' + t);
    spawnSync(process.execPath, [S('project.mjs'), 'pick', 'look', look, d]); spawnSync(process.execPath, [S('project.mjs'), 'log', d, '--views', String(views)]);
  }
  run('second brain learns a rule', /film-noir.*rule: keep it/, S('project.mjs'), 'learn', '--in', v);
  const d = path.join(v, '2027-01-01-video-a');
  run('agents list', /analyst/, S('agents.mjs'), 'list');
  run('agent brief', /Your job/, S('agents.mjs'), 'brief', 'purpose', d);
  refuse('agent cannot run ahead of the maker', /not approved/, S('agents.mjs'), 'brief', 'script', d);
  { const bf = path.join(d, 'brief.md'), F = { Who: 'night drivers', Where: 'shorts', 'After watching they will': 'check their tyres', 'Length and shape': '60 s, 9:16', 'What we already have': 'my voice' }; let t = fs.readFileSync(bf, 'utf8'); for (const [k, v] of Object.entries(F)) t = t.replace(new RegExp('\\*\\*' + k + ':\\*\\*[^\\n]*'), '**' + k + ':** ' + v); fs.writeFileSync(bf, t); }
  refuse('the maker cannot approve before the watchdog', /watchdog has not approved/, S('agents.mjs'), 'gate', 'purpose', d, '--approve');
  refuse('a blank department sheet is refused', /department sheet/, S('agents.mjs'), 'gate', 'purpose', d);
  run('department sheet', /4 roles/, S('agents.mjs'), 'department', 'purpose', d);
  { const f = path.join(d, 'departments', 'purpose.md'); fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace(/^(\s*)Done: $/gm, '$1Done: checked against brief.md')); }
  run('hand-in goes to the watchdog', /Handed to the watchdog/, S('agents.mjs'), 'gate', 'purpose', d);
  fs.appendFileSync(path.join(d, 'watchdog', 'purpose.md'), '\n## Notes\nWho: specific. Length: honest.\n');
  run('watchdog verdict', /approved purpose/, S('watchdog.mjs'), 'verdict', 'purpose', d, '--approve');
  run('gate approve', /approved/, S('agents.mjs'), 'gate', 'purpose', d, '--approve');
  run('next agent after approval', /idea .ideas. works next/, S('agents.mjs'), 'run', d);
  { // leases, the guarded heartbeat and the recovery card (guides/long-runs.md); two chats told apart by ODYSSEUS_HOLDER
    const env0 = process.env.ODYSSEUS_HOLDER; process.env.ODYSSEUS_HOLDER = 'chat-a';
    run('card: go rewrites card.md', /next  idea/, S('agents.mjs'), 'go', d);
    { const c = fs.readFileSync(path.join(d, 'card.md'), 'utf8'), ok = ['Goal', 'Done when', 'Last evidence', 'Next step', 'Waiting on', 'Lease'].every(f => c.includes(`**${f}:**`)) && c.trim().split('\n').length <= 15 && /Last evidence:\*\* purpose: approved/.test(c) && /Next step:\*\* the ideas works the idea stage/.test(c); if (!ok) bad++; console.log((ok ? 'ok  ' : 'FAIL') + ' card: every field, under 15 lines' + (ok ? '' : '\n' + c)); }
    run('heartbeat: go --wake skips when nothing changed', /skip: nothing changed/, S('agents.mjs'), 'go', d, '--wake');
    run('lease: a brief takes the stage and prints the card first', /Where the project stands[\s\S]*Goal:[\s\S]*Lease:\*\* idea by chat-a[\s\S]*# Agent 1: ideas/, S('agents.mjs'), 'brief', 'idea', d);
    process.env.ODYSSEUS_HOLDER = 'chat-b';
    refuse('lease: a second chat on the same stage is refused with who and until when', /chat-a holds idea until/, S('agents.mjs'), 'brief', 'idea', d);
    run('heartbeat: go --wake skips while another chat holds a stage', /skip: chat-a is working idea until/, S('agents.mjs'), 'go', d, '--wake');
    { const lf = path.join(d, '.leases', 'idea.json'), L = JSON.parse(fs.readFileSync(lf, 'utf8')); L.expires = new Date(Date.now() - 6e4).toISOString(); fs.writeFileSync(lf, JSON.stringify(L)); }
    run('lease: an expired lease is taken over', /Took over the idea lease from chat-a/, S('agents.mjs'), 'brief', 'idea', d);
    { const ok = /chat-b took over idea from chat-a/.test(fs.readFileSync(path.join(d, '.leases', 'log.txt'), 'utf8')); if (!ok) bad++; console.log((ok ? 'ok  ' : 'FAIL') + ' lease: the takeover is logged'); }
    process.env.ODYSSEUS_HOLDER = 'chat-a'; refuse('lease: only the holder releases a live lease', /chat-b holds idea/, S('guard.mjs'), 'lease', 'release', d, 'idea');
    process.env.ODYSSEUS_HOLDER = 'chat-b'; run('lease: release', /Released idea/, S('guard.mjs'), 'lease', 'release', d, 'idea');
    run('lease: none left', /No leases/, S('guard.mjs'), 'lease', 'list', d);
    fs.writeFileSync(path.join(d, 'notes.txt'), 'a new note');
    run('heartbeat: a changed file runs go --wake', /next  idea/, S('agents.mjs'), 'go', d, '--wake');
    run('heartbeat: then it skips again', /skip: nothing changed/, S('agents.mjs'), 'go', d, '--wake');
    run('heartbeat: --force runs', /next  idea/, S('agents.mjs'), 'go', d, '--wake', '--force');
    if (env0 === undefined) delete process.env.ODYSSEUS_HOLDER; else process.env.ODYSSEUS_HOLDER = env0;
  }
  // 3.0.0: the intake, and the four stages most makers skip
  run('intake questions with links', /better than the rest[\s\S]*Not sure\? https:/, S('project.mjs'), 'questions');
  run('intake answers fill the brief', /Made /, S('project.mjs'), 'new', 'intake test', '--in', v, '--who', 'night drivers', '--will', 'check their tyres', '--have', 'my voice', '--earns', 'yes', '--post', '2027-02-01');
  const it = path.join(v, '2027-02-01-intake-test');
  run('stage 0 done from the answers', / 0 {2}done {5}What is it for[\s\S]*of 21 stages/, S('project.mjs'), 'status', it);
  fs.writeFileSync(path.join(it, 'rights.md'), '| Asset | Kind | Source | Licence | Proof | Credit |\n|---|---|---|---|---|---|\n| song.mp3 | music | a video | no copyright intended | - | - |\n| pic.jpg | image | Commons | CC BY-NC 4.0 | link | x |\n\n**AI made or changed something that looks real:** no\n\n**Paid promotion, free product or affiliate links:** no\n');
  refuse('rights check catches a bad licence and NC with money', /not a permission[\s\S]*forbids commercial use/, S('rights.mjs'), '--check', path.join(it, 'rights.md'), '--money', 'yes');
  run('rights labels per platform', /paid promotion/i, S('rights.mjs'), '--disclose', '--for', 'tiktok');
  { // decisions and credit lines; then a cue bound to a real file in a library, heard on its time, and a name the library lacks
    const rc = path.join(it, 'rights-credits.md'); fs.writeFileSync(rc, '| Asset | Kind | Source | Licence | Proof | Credit | Decision |\n|---|---|---|---|---|---|---|\n| bed.mp3 | music | a library | CC BY 4.0 | link | Bed by Ann Lee | cleared |\n| boom.wav | sound | a site | unknown | - | - | unresolved |\n\n**AI made or changed something that looks real:** no\n\n**Paid promotion, free product or affiliate links:** no\n');
    refuse('rights: an unresolved asset fails the check', /unresolved/, S('rights.mjs'), '--check', rc);
    run('rights: credit lines for the description', /1 credit line/, S('rights.mjs'), '--credits', rc, '--out', path.join(it, 'out', 'credits.md'));
    const sd = path.join(it, 'sd'), lib = path.join(sd, 'lib', 'impacts'); fs.mkdirSync(lib, { recursive: true });
    spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', "aevalsrc='if(gt(t\\,0.25)\\,0.8*sin(2*PI*120*t)*exp(-(t-0.25)*12)\\,0)':d=1", path.join(lib, 'door_slam_wood.wav')]);
    fs.writeFileSync(path.join(sd, 'spots.json'), JSON.stringify({ fps: 30, spots: [{ t: 1.5, kind: 'impact', what: 'door slam' }, { t: 3, kind: 'impact', what: 'glass shatter', name: 'glass shatter' }] }));
    run('sound script: cause, place and material per cue, pending alignment', /pending alignment/, S('sounddesign.mjs'), 'script', path.join(sd, 'spots.json'), '--text', (fs.writeFileSync(path.join(sd, 'lines.txt'), 'The door slams.\n'), path.join(sd, 'lines.txt')), '--out', path.join(sd, 'script.md'));
    run('bind: a cue finds its file and its hit inside it, a missing name says no match', /bound\s+c01[\s\S]*hit 0\.2\d s into the file[\s\S]*no match\s+c02/, S('sounddesign.mjs'), 'bind', path.join(sd, 'spots.json'), '--library', path.join(sd, 'lib'));
    spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=gray:size=160x120:rate=30', '-i', path.join(lib, 'door_slam_wood.wav'), '-filter_complex', '[1]adelay=1250:all=1,apad[a]', '-map', '0', '-map', '[a]', '-t', '4', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', path.join(sd, 'film.mp4')]);
    run('verify: the bound hit is heard on its time', /present\s+c01/, S('sounddesign.mjs'), 'verify', path.join(sd, 'spots.json'), path.join(sd, 'film.mp4'));
    refuse('check: a cue name the library does not know fails', /FAIL\s+cue names resolve/, S('sounddesign.mjs'), 'check', path.join(sd, 'spots.json'), path.join(sd, 'film.mp4'));
    refuse('fit: the voice is never retimed', /never slowed/, S('fit.mjs'), path.join(lib, 'door_slam_wood.wav'), '--to', '2');
  }
  fs.writeFileSync(path.join(it, 'script.txt'), '[0:00] SEE: a tyre\nHEAR: Your tyres are lying.\n[0:05] SEE: a gauge\nHEAR: The gauge reads cold.\n');
  run('screening sheet', /wrote/, S('screen.mjs'), '--sheet', path.join(it, 'screening.md'), '--script', path.join(it, 'script.txt'));
  fs.writeFileSync(path.join(it, 'screening.md'), fs.readFileSync(path.join(it, 'screening.md'), 'utf8').replace('|---|---|---|---|---|---|', '|---|---|---|---|---|---|\n| A | 0:05 | | tyres | gauge | yes |\n| B | 6 | | tyres lie | tyres | yes |\n| C | | | cold tyres | cold | no |'));
  refuse('screening finds where two viewers drifted', /2 viewers drifted at 0:05: "The gauge reads cold\."/, S('screen.mjs'), '--read', path.join(it, 'screening.md'), '--script', path.join(it, 'script.txt'));
  run('promote plan never posts the main platform twice', /Also on: Instagram Reels\.\n/, S('promote.mjs'), '--plan', it, '--for', 'shorts', '--post', '2027-01-15', '--also', 'shorts,reels');
  run('money: how far from the programme', /NOT YET[\s\S]*ad share: 200 more subscribers/, S('money.mjs'), '--check', '--subs', '800', '--hours', '4500');
  run('money: sponsor price', /\$80 to \$400/, S('money.mjs'), '--sponsor', '--views', '8000');
  run('archive pack', /wrote .*archive\.json/, S('archive.mjs'), '--pack', it);
  run('archive keeps a part with its folder', /kept Tyre as sound/, S('archive.mjs'), '--keep', path.join(it, 'script.txt'), '--as', 'sound', '--name', 'Tyre', it);
  run('archive next videos', /Part 2/, S('archive.mjs'), '--next', it); }
refuse('unknown style is refused in plain words', /Find a style|no style/i, S('film.mjs'), 'not-a-style', 'x');
refuse('unknown style prompt is refused', /./, S('find.mjs'), '--prompt', 'not-a-style', '--subject', 'x');
refuse('missing picture is refused in plain words', /not found|no file|cannot find/i, S('film.mjs'), 'warli', 'y', '--still', 'gone.png');
refuse('missing film page is refused in plain words', /not found|no file|cannot find/i, S('render.mjs'), 'gone.html', 'z.mp4');
refuse('missing clip is refused in plain words', /./, S('finish.mjs'), 'gone.mp4', 'z.mp4', '--style', 'warli');
refuse('missing film to review is refused in plain words', /not found|no file|cannot find/i, S('review.mjs'), 'gone.mp4');
{ // local AI: a ComfyUI workflow run end to end against a stand-in server (no graphics card needed), and its refusals
  const { spawn } = await import('child_process');
  const mockFiles = path.join(root, 'mock files'); fs.mkdirSync(mockFiles, { recursive: true });
  const m = spawn(process.execPath, [fileURLToPath(new URL('./mock-comfy.mjs', import.meta.url)), '0'], { env: { ...process.env, MOCK_FILES: mockFiles } });
  const port = await new Promise((ok, no) => { m.stdout.on('data', d => { const p = /port (\d+)/.exec(String(d)); if (p) ok(p[1]) }); m.on('exit', () => no(Error('stand-in ComfyUI did not start'))); setTimeout(() => no(Error('stand-in ComfyUI did not start')), 15000) });
  const wf = { 3: { class_type: 'KSampler', inputs: { seed: 1, steps: 20 } }, 4: { class_type: 'CheckpointLoaderSimple', inputs: { ckpt_name: 'sdxl_base.safetensors' } }, 6: { class_type: 'CLIPTextEncode', inputs: { text: '' } }, 10: { class_type: 'LoadImage', inputs: { image: 'x.png' } }, 9: { class_type: 'SaveImage', inputs: {} } };
  fs.writeFileSync(path.join(root, 'wf.json'), JSON.stringify(wf)); fs.writeFileSync(path.join(root, 'screen wf.json'), '{"nodes":[],"links":[]}'); fs.writeFileSync(path.join(root, 'start.png'), 'PNG');
  const url = 'http://127.0.0.1:' + port;
  run('local AI: a ComfyUI workflow runs with its prompt, seed and start picture set, and the models are recorded', /wrote 2 files[\s\S]*sdxl_base\.safetensors/, S('local.mjs'), 'run', 'wf.json', '--out', 'local out', '--set', '6.text=a lighthouse', '--seed', '42', '--upload', '10.image=start.png', '--url', url, '--poll', '100');
  const clip = path.join(root, 'local out', 'clip.mp4'), rec = path.join(root, 'local out', 'local-run.json');
  const sent = fs.existsSync(clip) && /seed=42:img=start\.png/.test(fs.readFileSync(clip, 'utf8')) && fs.existsSync(rec) && JSON.parse(fs.readFileSync(rec, 'utf8')).models.includes('sdxl_base.safetensors');
  if (!sent) bad++; console.log((sent ? 'ok  ' : 'FAIL') + ' local AI: the seed and the uploaded picture reached ComfyUI, and local-run.json was written');
  refuse('local AI: ComfyUI\'s refusal names the node in plain words', /node 6 \(CLIPTextEncode\): text missing/, S('local.mjs'), 'run', 'wf.json', '--out', 'local out 2', '--url', url, '--poll', '100');
  refuse('local AI: the screen format is refused with how to export the right one', /Export \(API\)/, S('local.mjs'), 'run', 'screen wf.json', '--out', 'local out 3');
  refuse('local AI: a --set for a node the workflow lacks is refused', /no node 77/, S('local.mjs'), 'run', 'wf.json', '--out', 'local out 3', '--set', '77.text=x');
  run('local AI: the built-in templates are listed with their slots', /sdxl-still[\s\S]*prompt/, S('local.mjs'), 'templates');
  run('local AI: a template runs with its slots filled from plain options', /wrote 2 files/, S('local.mjs'), 'run', '--template', 'sdxl-still', '--prompt', 'a lighthouse at dusk', '--seed', '7', '--out', 'tpl out', '--url', url, '--poll', '100');
  { const tc = path.join(root, 'tpl out', 'clip.mp4'), ok = fs.existsSync(tc) && /seed=7/.test(fs.readFileSync(tc, 'utf8')); if (!ok) bad++; console.log((ok ? 'ok  ' : 'FAIL') + ' local AI: the template seed slot reached ComfyUI'); }
  refuse('local AI: an unknown template is refused with the ones there are', /sdxl-still/, S('local.mjs'), 'run', '--template', 'nope', '--out', 'x');
  fs.writeFileSync(path.join(root, 'shots.json'), JSON.stringify([{ shot: '01', prompt: 'a keeper climbs' }, { shot: '02', prompt: 'the lamp turns', seed: 99 }, { shot: '03', prompt: 'dawn', approved: true }]));
  run('local AI: a batch makes every shot not yet approved, one folder each', /2 shots made[\s\S]*1 already approved/, S('local.mjs'), 'batch', 'shots.json', '--template', 'sdxl-still', '--out', 'batch out', '--url', url, '--poll', '100');
  { const r1 = path.join(root, 'batch out', '01', 'local-run.json'), r2 = path.join(root, 'batch out', '02', 'local-run.json');
    const ok = fs.existsSync(r1) && fs.existsSync(r2) && !fs.existsSync(path.join(root, 'batch out', '03')) && JSON.parse(fs.readFileSync(r2, 'utf8')).seed === 99 && Number.isInteger(JSON.parse(fs.readFileSync(r1, 'utf8')).seed);
    if (!ok) bad++; console.log((ok ? 'ok  ' : 'FAIL') + ' local AI: batch keeps each shot\'s seed, records a new one, and leaves the approved shot alone'); }
  run('local AI: a batch run again keeps the seed it recorded for a shot', /2 shots made/, S('local.mjs'), 'batch', 'shots.json', '--template', 'sdxl-still', '--out', 'batch out', '--url', url, '--poll', '100');
  run('local AI: a sweep makes one labelled folder per setting', /steps-4[\s\S]*steps-8/, S('local.mjs'), 'sweep', '--template', 'sdxl-still', '--prompt', 'a lighthouse', '--vary', '3.steps=4,8', '--out', 'sweep out', '--url', url, '--poll', '100');
  run('local AI: check --url reads a rented card and says what fits it', /RTX 4090[\s\S]*24\.0 GB[\s\S]*every open model/, S('local.mjs'), 'check', '--url', url);
  { const cd = path.join(root, 'comfy fixture'); for (const d of ['models/checkpoints', 'custom_nodes/ComfyUI-nunchaku', 'custom_nodes/ComfyUI-GGUF', '.venv/Lib/site-packages/sageattention']) fs.mkdirSync(path.join(cd, d), { recursive: true });
    run('local AI: check lists the speed add-ons a ComfyUI folder has', /speed add-ons[^\n]*nunchaku[^\n]*GGUF[^\n]*SageAttention/i, S('local.mjs'), 'check', '--dir', cd); }
  fs.writeFileSync(path.join(root, 'stop.mjs'), "require('fs').appendFileSync('stopped.txt', 'x')".replace('require', "(await import('node:fs')).default.appendFileSync('stopped.txt','x');//"));
  fs.writeFileSync(path.join(root, 'one shot.json'), JSON.stringify([{ shot: 's1', prompt: 'a gull' }])); fs.writeFileSync(path.join(root, 'bad shot.json'), JSON.stringify([{ shot: 's1', prompt: '' }]));
  run('local AI: batch --stop runs the stop command after a batch', /stop command ran/, S('local.mjs'), 'batch', 'one shot.json', '--template', 'sdxl-still', '--out', 'stop out', '--stop', 'node stop.mjs', '--url', url, '--poll', '100');
  refuse('local AI: batch --stop still runs the stop command when the batch fails', /refused/, S('local.mjs'), 'batch', 'bad shot.json', '--template', 'sdxl-still', '--out', 'stop out 2', '--stop', 'node stop.mjs', '--url', url, '--poll', '100');
  { const t = fs.existsSync(path.join(root, 'stopped.txt')) ? fs.readFileSync(path.join(root, 'stopped.txt'), 'utf8') : ''; const ok = t === 'xx'; if (!ok) bad++; console.log((ok ? 'ok  ' : 'FAIL') + ' local AI: the stop command ran exactly once per batch, success and failure (' + JSON.stringify(t) + ')'); }
  { // face repair: only the frames that failed the face gate go through the maker's restore template, the clip keeps its timing and sound
    process.env.ODYSSEUS_HOME = path.join(root, 'ody home');
    fs.writeFileSync(path.join(root, 'restore wf.json'), JSON.stringify({ 9: { class_type: 'SaveImage', inputs: { filename_prefix: 'fix' } }, 10: { class_type: 'LoadImage', inputs: { image: 'a.png' } }, 11: { class_type: 'LoadImage', inputs: { image: 'b.png' } } }));
    run('face repair: the maker adds a restore template with a frame slot and a reference slot', /added template face-restore/, S('local.mjs'), 'templates', 'add', 'face-restore', 'restore wf.json', '--slots', 'image=10.image,ref=11.image');
    spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=size=320x240:rate=24', '-f', 'lavfi', '-i', 'sine=frequency=440', '-t', '2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', path.join(root, 'face clip.mp4')]);
    const orig = fs.readFileSync(path.join(root, 'face clip.mp4'));
    fs.writeFileSync(path.join(root, 'face report.json'), JSON.stringify({ fps: 2, min: 0.45, clips: { 'face clip.mp4': { scores: [0.7, 0.2, 0.7, 0.7].map((score, i) => ({ frame: `f000${i + 1}.jpg`, score })) } } }));
    const gate = path.join(root, 'gate stub.mjs'); fs.writeFileSync(gate, "(await import('node:fs')).default.appendFileSync('gate.txt','g')"); process.env.ODYSSEUS_FACE_SCRIPT = gate;
    const before = (await (await fetch(url + '/count')).json()).prompts;
    run('face repair: the failing moment is repaired and the face gate runs again', /repaired (\d+) frames[\s\S]*face gate/, S('facefix.mjs'), 'face clip.mp4', '--report', 'face report.json', '--ref', 'start.png', '--template', 'face-restore', '--url', url, '--poll', '50');
    const sent = (await (await fetch(url + '/count')).json()).prompts - before, fixed = path.join(root, 'face clip.fixed.mp4');
    const pr = spawnSync('ffprobe', ['-v', 'error', '-count_frames', '-show_entries', 'stream=codec_type,nb_read_frames', '-of', 'csv=p=0', fixed], { encoding: 'utf8' }).stdout;
    const ok = sent > 0 && sent < 48 && /video,48/.test(pr) && /audio/.test(pr) && orig.equals(fs.readFileSync(path.join(root, 'face clip.mp4'))) && fs.readFileSync(path.join(root, 'gate.txt'), 'utf8') === 'g';
    if (!ok) bad++; console.log((ok ? 'ok  ' : 'FAIL') + ` face repair: only the failing frames were sent (${sent}), the clip keeps 48 frames and its sound, the original is untouched, the gate ran once`);
    const rp = path.join(root, 'real project'); fs.mkdirSync(path.join(rp, 'cast', 'M1-sam'), { recursive: true }); fs.writeFileSync(path.join(rp, 'cast', 'M1-sam.md'), '- Look: a real person\n');
    refuse('face repair: a real person with no consent row is refused', /real person/, S('facefix.mjs'), 'face clip.mp4', '--report', 'face report.json', '--ref', 'start.png', '--template', 'face-restore', '--project', rp, '--cast', 'M1', '--url', url);
    delete process.env.ODYSSEUS_FACE_SCRIPT; delete process.env.ODYSSEUS_HOME;
  }
  { // upscale last: the result must keep every frame, the frame rate and real frames, at a higher resolution
    const mk = (f, size, rate, extra = []) => spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', `testsrc2=size=${size}:rate=${rate}`, '-t', '2', ...extra, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', f]);
    mk(path.join(root, 'draft.mp4'), '160x120', 30);
    fs.writeFileSync(path.join(root, 'up wf.json'), JSON.stringify({ 1: { class_type: 'LoadVideo', inputs: { file: 'x.mp4' } }, 12: { class_type: 'SaveVideo', inputs: { filename_prefix: 'up' } } }));
    process.env.ODYSSEUS_HOME = path.join(root, 'ody home');
    run('upscale: the maker adds an upscale template with a video slot', /added template upscale-video/, S('local.mjs'), 'templates', 'add', 'upscale-video', 'up wf.json', '--slots', 'video=1.file');
    mk(path.join(mockFiles, 'clip.mp4'), '320x240', 30);
    run('upscale: a result with every frame at twice the size is accepted', /320x240[\s\S]*60 frames/, S('local.mjs'), 'upscale', 'draft.mp4', '--out', 'draft.up.mp4', '--url', url, '--poll', '50');
    mk(path.join(mockFiles, 'clip.mp4'), '320x240', 30, ['-t', '2.1']);
    refuse('upscale: a result with a different frame count is refused', /63 frames/, S('local.mjs'), 'upscale', 'draft.mp4', '--out', 'bad.mp4', '--url', url, '--poll', '50');
    spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', "color=black:size=320x240:rate=5,format=gray,geq=lum='if(mod(N\\,2)\\,220\\,30)'", '-t', '2', '-vf', 'framerate=fps=30', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', path.join(mockFiles, 'clip.mp4')]); // a flicker upsampled by blending
    refuse('upscale: a result with blended frames is refused', /blended/, S('local.mjs'), 'upscale', 'draft.mp4', '--out', 'bad2.mp4', '--url', url, '--poll', '50');
    fs.rmSync(path.join(mockFiles, 'clip.mp4')); delete process.env.ODYSSEUS_HOME;
  }
  { // local voices: a voice saved as audio, a clone refused without the speaker's consent, a take too short for its line, a mix split three ways
    process.env.ODYSSEUS_HOME = path.join(root, 'ody home');
    const sine = (f, s) => spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', `sine=frequency=330:duration=${s}`, path.join(mockFiles, f)]);
    const extra = o => fetch(url + '/mock/extra', { method: 'POST', body: JSON.stringify(o) });
    sine('voice.wav', 6); await extra({ 13: { audio: [{ filename: 'voice.wav', subfolder: '', type: 'output' }] } });
    fs.writeFileSync(path.join(root, 'voice wf.json'), JSON.stringify({ 6: { class_type: 'TTS', inputs: { text: 'x' } }, 10: { class_type: 'LoadAudio', inputs: { audio: 'a.wav' } }, 13: { class_type: 'SaveAudio', inputs: { filename_prefix: 'vo' } } }));
    run('voices: the maker adds a voice template and a clone template', /added template voice-clone/, S('local.mjs'), 'templates', 'add', 'voice-clone', 'voice wf.json', '--slots', 'prompt=6.text,voice=10.audio');
    run('voices: a narration line is saved as audio', /voice\.wav/, S('local.mjs'), 'run', '--template', 'voice-clone', '--prompt', 'The lighthouse keeper woke at four.', '--out', 'vo', '--url', url, '--poll', '50');
    { const f = path.join(root, 'vo', 'voice.wav'), ok = fs.existsSync(f) && fs.statSync(f).size > 100000; if (!ok) bad++; console.log((ok ? 'ok  ' : 'FAIL') + ' voices: the saved take is the real audio file'); }
    sine('ref.wav', 3); fs.copyFileSync(path.join(mockFiles, 'ref.wav'), path.join(root, 'sam.wav'));
    refuse('voices: a cloned voice with no consent is refused', /consent/, S('local.mjs'), 'run', '--template', 'voice-clone', '--prompt', 'Hello.', '--voice', 'sam.wav', '--out', 'vo2', '--url', url, '--poll', '50');
    const vp = path.join(root, 'voice project'); fs.mkdirSync(vp, { recursive: true }); fs.writeFileSync(path.join(vp, 'rights.md'), '## People and voices\n\n| Who | Shot | Consent |\n|---|---|---|\n| Sam Hale | narration | signed release 2026-12-10 |\n');
    run('voices: the same clone with a consent row is made', /voice\.wav/, S('local.mjs'), 'run', '--template', 'voice-clone', '--prompt', 'Hello.', '--voice', 'sam.wav', '--project', vp, '--who', 'Sam Hale', '--out', 'vo3', '--url', url, '--poll', '50');
    // a singing voice: a guide vocal fed to a singer or voice-conversion model is the singer's voice, so the same consent applies
    fs.writeFileSync(path.join(root, 'sing wf.json'), JSON.stringify({ 6: { class_type: 'DiffSingerInference', inputs: { lyrics: 'x' } }, 10: { class_type: 'LoadAudio', inputs: { audio: 'a.wav' } }, 13: { class_type: 'SaveAudio', inputs: { filename_prefix: 'vo' } } }));
    run('voices: the maker adds a singer template', /added template singer/, S('local.mjs'), 'templates', 'add', 'singer', 'sing wf.json', '--slots', 'prompt=6.lyrics,guide=10.audio');
    refuse('voices: a guide vocal sung through a singer model with no consent is refused', /consent/, S('local.mjs'), 'run', '--template', 'singer', '--prompt', 'la la', '--guide', 'sam.wav', '--out', 'vo5', '--url', url, '--poll', '50');
    run('voices: with the singer\'s consent row the song is made', /voice\.wav/, S('local.mjs'), 'run', '--template', 'singer', '--prompt', 'la la', '--guide', 'sam.wav', '--project', vp, '--who', 'Sam Hale', '--out', 'vo6', '--url', url, '--poll', '50');
    refuse('voices: a 6 s take for a 30-word line is flagged short', /short/, S('local.mjs'), 'run', '--template', 'voice-clone', '--prompt', 'x', '--line', Array(30).fill('word').join(' '), '--out', 'vo4', '--url', url, '--poll', '50');
    for (const s of ['dialogue', 'music', 'effects']) sine(s + '.wav', 2);
    await extra({ 13: { audio: ['dialogue', 'music', 'effects'].map(s => ({ filename: s + '.wav', subfolder: '', type: 'output' })) } });
    fs.writeFileSync(path.join(root, 'split wf.json'), JSON.stringify({ 10: { class_type: 'LoadAudio', inputs: { audio: 'a.wav' } }, 13: { class_type: 'SaveAudio', inputs: { filename_prefix: 'stem' } } }));
    run('voices: the maker adds a split template', /added template split/, S('local.mjs'), 'templates', 'add', 'split', 'split wf.json', '--slots', 'audio=10.audio');
    run('voices: a mix is split into dialogue, music and effects', /dialogue\.wav[\s\S]*music\.wav[\s\S]*effects\.wav/, S('local.mjs'), 'run', '--template', 'split', '--audio', 'sam.wav', '--out', 'stems', '--url', url, '--poll', '50');
    await extra({}); delete process.env.ODYSSEUS_HOME;
  }
  { // talking heads: a long voice is cut at its pauses into pieces the model can take, each piece starts on the last frame before it, the join keeps the voice
    process.env.ODYSSEUS_HOME = path.join(root, 'ody home');
    spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', "aevalsrc='if(between(t\\,5.7\\,6.3)+between(t\\,12.7\\,13.3)\\,0\\,0.5*sin(2*PI*220*t))':d=20", path.join(root, 'long voice.wav')]);
    spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=size=320x240:rate=25', '-t', '10', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', path.join(mockFiles, 'clip.mp4')]);
    fs.writeFileSync(path.join(root, 'talk wf.json'), JSON.stringify({ 10: { class_type: 'LoadImage', inputs: { image: 'a.png' } }, 11: { class_type: 'LoadAudio', inputs: { audio: 'a.wav' } }, 12: { class_type: 'SaveVideo', inputs: { filename_prefix: 'talk' } }, 20: { class_type: 'Length', inputs: { seconds: 5 } } }));
    run('talk: the maker adds a talking-head template', /added template talk/, S('local.mjs'), 'templates', 'add', 'talk', 'talk wf.json', '--slots', 'image=10.image,audio=11.audio,seconds=20.seconds');
    const sy = path.join(root, 'sync stub.mjs'); fs.writeFileSync(sy, "(await import('node:fs')).default.writeFileSync('sync.txt', process.argv.slice(2).join(' '))"); process.env.ODYSSEUS_SYNC_SCRIPT = sy;
    run('talk: a 20 s voice is cut at its two pauses into three pieces', /3 pieces[\s\S]*6\.0[\s\S]*13\.0/, S('local.mjs'), 'talk', '--still', 'start.png', '--voice', 'long voice.wav', '--max', '10', '--mouth', '0.4,0.3,0.2,0.1', '--out', 'talk.mp4', '--url', url, '--poll', '50');
    const pr = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration:stream=codec_type', '-of', 'csv=p=0', path.join(root, 'talk.mp4')], { encoding: 'utf8' }).stdout;
    const dur = Number((pr.match(/^[\d.]+$/m) || [0])[0]), synced = fs.existsSync(path.join(root, 'sync.txt')) && /--mouth 0\.4,0\.3,0\.2,0\.1/.test(fs.readFileSync(path.join(root, 'sync.txt'), 'utf8'));
    const ok = Math.abs(dur - 20) <= 0.05 && /audio/.test(pr) && synced; if (!ok) bad++; console.log((ok ? 'ok  ' : 'FAIL') + ` talk: the joined clip lasts 20 s (${dur}), carries the voice and went through the lip-sync check`);
    fs.rmSync(path.join(mockFiles, 'clip.mp4')); delete process.env.ODYSSEUS_SYNC_SCRIPT; delete process.env.ODYSSEUS_HOME;
  }
  { // consented swap: a person in the maker's own footage recast shot by shot, keeping the motion; refused without consent or rights
    process.env.ODYSSEUS_HOME = path.join(root, 'ody home');
    const sp = path.join(root, 'swap project'); fs.mkdirSync(sp, { recursive: true });
    spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=red:size=320x240:rate=25:d=2', '-f', 'lavfi', '-i', 'color=c=blue:size=320x240:rate=25:d=2', '-f', 'lavfi', '-i', 'sine=frequency=300:duration=4', '-filter_complex', '[0][1]concat=n=2:v=1:a=0[v]', '-map', '[v]', '-map', '2:a', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', path.join(sp, 'dance.mp4')]);
    spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=size=320x240:rate=25', '-t', '3', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', path.join(mockFiles, 'clip.mp4')]);
    fs.writeFileSync(path.join(root, 'swap wf.json'), JSON.stringify({ 10: { class_type: 'LoadVideo', inputs: { file: 'a.mp4' } }, 11: { class_type: 'LoadImage', inputs: { image: 'a.png' } }, 12: { class_type: 'SaveVideo', inputs: { filename_prefix: 'swap' } } }));
    run('swap: the maker adds a swap template', /added template swap/, S('local.mjs'), 'templates', 'add', 'swap', 'swap wf.json', '--slots', 'video=10.file,image=11.image');
    const args = ['swap', path.join(sp, 'dance.mp4'), '--image', 'start.png', '--project', sp, '--who', 'Dee Mara', '--out', path.join(sp, 'dance.swap.mp4'), '--url', url, '--poll', '50'];
    refuse('swap: footage not listed in the rights sheet is refused', /rights sheet/, S('local.mjs'), ...args);
    fs.writeFileSync(path.join(sp, 'rights.md'), '## Assets\n\n| Asset | Kind | Source | Licence | Proof | Credit |\n|---|---|---|---|---|---|\n| dance.mp4 | footage | shot by the maker | my own | - | - |\n');
    refuse('swap: the person in the footage with no consent row is refused', /consent for Dee Mara/, S('local.mjs'), ...args);
    fs.appendFileSync(path.join(sp, 'rights.md'), '\n## People and voices\n\n| Who | Shot | Consent |\n|---|---|---|\n| Dee Mara | dance | signed release 2026-12-10 |\n');
    run('swap: with rights and consent, two shots are recast and joined with a cost report', /2 shots[\s\S]*cost/, S('local.mjs'), ...args);
    const pr = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration:stream=codec_type', '-of', 'csv=p=0', path.join(sp, 'dance.swap.mp4')], { encoding: 'utf8' }).stdout, dur = Number((pr.match(/^[\d.]+$/m) || [0])[0]);
    const ok = Math.abs(dur - 4) <= 0.05 && /audio/.test(pr) && fs.existsSync(path.join(sp, 'dance.swap.mp4.shots', 'swap-report.json')); if (!ok) bad++; console.log((ok ? 'ok  ' : 'FAIL') + ` swap: the recast film keeps its 4 s (${dur}) and its sound, with a report`);
    fs.rmSync(path.join(mockFiles, 'clip.mp4')); delete process.env.ODYSSEUS_HOME;
  }
  { // checked model download: everything listed before anything comes down, unsafe formats and wrong licences refused, the hash checked
    process.env.CIVITAI_API = url + '/api/v1'; const cd = path.join(root, 'comfy for fetch'); fs.mkdirSync(path.join(cd, 'models'), { recursive: true });
    run('fetch: a model is listed with its file, format, licence, uploader and scan, and nothing comes down without a yes', /a\.safetensors[\s\S]*SafeTensor[\s\S]*uploader123[\s\S]*scanned clean[\s\S]*Nothing downloaded/, S('local.mjs'), 'fetch', '123', '--dir', cd);
    refuse('fetch: a pickle file that can run code is refused', /can run code/, S('local.mjs'), 'fetch', '124', '--dir', cd, '--yes', 'yes');
    refuse('fetch: a model that forbids commercial use is refused for a channel that earns', /commercial/, S('local.mjs'), 'fetch', '125', '--dir', cd, '--money', 'yes', '--yes', 'yes');
    run('fetch: with the maker\'s yes it is saved in the right folder and its hash checked', /hash matches/, S('local.mjs'), 'fetch', '123', '--dir', cd, '--yes', 'yes');
    { const ok = fs.existsSync(path.join(cd, 'models', 'loras', 'a.safetensors')); if (!ok) bad++; console.log((ok ? 'ok  ' : 'FAIL') + ' fetch: the LoRA landed in models/loras'); }
    fs.rmSync(path.join(cd, 'models', 'loras'), { recursive: true, force: true });
    refuse('fetch: a file whose hash does not match is refused and not kept', /hash/, S('local.mjs'), 'fetch', '126', '--dir', cd, '--yes', 'yes');
    { const ok = !fs.existsSync(path.join(cd, 'models', 'loras', 'a.safetensors')); if (!ok) bad++; console.log((ok ? 'ok  ' : 'FAIL') + ' fetch: the bad file was not kept'); }
    delete process.env.CIVITAI_API;
  }
  { // long takes: segments chained on each other's last frame, only a failed segment made again, every join measured, a loop closed
    process.env.ODYSSEUS_HOME = path.join(root, 'ody home'); const L = path.join(root, 'long take'); fs.mkdirSync(L, { recursive: true });
    spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=0x406080:size=160x120:rate=25', '-t', '3', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', path.join(mockFiles, 'clip.mp4')]);
    fs.writeFileSync(path.join(root, 'extend wf.json'), JSON.stringify({ 3: { class_type: 'KSampler', inputs: { seed: 1 } }, 6: { class_type: 'CLIPTextEncode', inputs: { text: 'x' } }, 10: { class_type: 'LoadImage', inputs: { image: 'a.png' } }, 11: { class_type: 'LoadImage', inputs: { image: 'b.png' } }, 12: { class_type: 'SaveVideo', inputs: { filename_prefix: 'ext' } } }));
    run('long take: the maker adds an extend template', /added template extend/, S('local.mjs'), 'templates', 'add', 'extend', 'extend wf.json', '--slots', 'prompt=6.text,seed=3.seed,image=10.image,end=11.image');
    fs.writeFileSync(path.join(L, 'plan.json'), JSON.stringify([{ prompt: 'she walks to the door', seconds: 2 }, { prompt: 'she opens it', seconds: 2 }, { prompt: 'she steps out', seconds: 2 }]));
    const cnt = async () => (await (await fetch(url + '/count')).json()).prompts;
    let c0 = await cnt();
    run('long take: three segments chained into one 6 s take, every join measured', /3 segments[\s\S]*joins: 2 measured, none jumps/, S('local.mjs'), 'chain', path.join(L, 'plan.json'), '--image', 'start.png', '--out', path.join(L, 'take.mp4'), '--url', url, '--poll', '50');
    const sent = (await cnt()) - c0, ch = fs.existsSync(path.join(L, 'take.mp4.parts', 'chain.json')) ? JSON.parse(fs.readFileSync(path.join(L, 'take.mp4.parts', 'chain.json'), 'utf8')) : {};
    const d = Number(spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path.join(L, 'take.mp4')], { encoding: 'utf8' }).stdout);
    { const ok = sent === 3 && Math.abs(d - 6) <= 0.05 && ch.segments?.length === 3 && ch.segments.every(x => Number.isFinite(x.seed)); if (!ok) bad++; console.log((ok ? 'ok  ' : 'FAIL') + ` long take: 3 runs (${sent}), 6 s (${d}), each segment's seed kept`); }
    c0 = await cnt();
    run('long take: --redo 3 makes only the third segment again', /segment 3 made again/, S('local.mjs'), 'chain', path.join(L, 'plan.json'), '--image', 'start.png', '--out', path.join(L, 'take.mp4'), '--redo', '3', '--url', url, '--poll', '50');
    { const ok = (await cnt()) - c0 === 1; if (!ok) bad++; console.log((ok ? 'ok  ' : 'FAIL') + ' long take: one run for one redone segment'); }
    run('long take: --loop closes the take on its first frame', /loops back to the first frame/, S('local.mjs'), 'chain', path.join(L, 'plan.json'), '--image', 'start.png', '--out', path.join(L, 'loop.mp4'), '--loop', 'yes', '--url', url, '--poll', '50');
    spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=red:size=160x120:rate=25:d=2', '-f', 'lavfi', '-i', 'color=c=blue:size=160x120:rate=25:d=2', '-filter_complex', '[0][1]concat=n=2:v=1:a=0', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', path.join(L, 'jump.mp4')]);
    refuse('long take: a join that jumps is caught', /jumps at 2\.0/, S('local.mjs'), 'seams', path.join(L, 'jump.mp4'), '--at', '2');
    fs.rmSync(path.join(mockFiles, 'clip.mp4')); delete process.env.ODYSSEUS_HOME;
  }
  { // fixing one part of a still: a mask box written in code at the right pixels and uploaded with the still
    process.env.ODYSSEUS_HOME = path.join(root, 'ody home');
    spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=size=200x100', '-frames:v', '1', path.join(root, 'still.png')]);
    fs.writeFileSync(path.join(root, 'inpaint wf.json'), JSON.stringify({ 6: { class_type: 'CLIPTextEncode', inputs: { text: 'x' } }, 10: { class_type: 'LoadImage', inputs: { image: 'a.png' } }, 11: { class_type: 'LoadImageMask', inputs: { image: 'm.png' } }, 9: { class_type: 'SaveImage', inputs: { filename_prefix: 'fix' } } }));
    run('inpaint: the maker adds an inpaint template', /added template inpaint/, S('local.mjs'), 'templates', 'add', 'inpaint', 'inpaint wf.json', '--slots', 'prompt=6.text,image=10.image,mask=11.image');
    run('inpaint: a mask box is written and sent with the still', /wrote/, S('local.mjs'), 'run', '--template', 'inpaint', '--prompt', 'a red mug', '--image', 'still.png', '--mask', '0.25,0.5,0.5,0.5', '--out', 'inpainted', '--url', url, '--poll', '50');
    const rec = JSON.parse(fs.readFileSync(path.join(root, 'inpainted', 'local-run.json'), 'utf8')), up = (rec.uploads || []).find(u => u.startsWith('11.image=')), mf = up && up.slice(9);
    const px = mf && fs.existsSync(mf) ? spawnSync('ffmpeg', ['-v', 'error', '-i', mf, '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], { maxBuffer: 1 << 24 }).stdout : Buffer.alloc(0), at = (x, y) => px[y * 200 + x];
    { const ok = px.length === 20000 && at(100, 75) === 255 && at(10, 10) === 0 && at(49, 75) === 0 && at(50, 75) === 255 && at(100, 49) === 0; if (!ok) bad++; console.log((ok ? 'ok  ' : 'FAIL') + ' inpaint: the mask is the still\'s size, white exactly inside the box'); }
    delete process.env.ODYSSEUS_HOME;
  }
  { // acting it yourself and camera control: a driving clip only from footage the rights sheet clears, a camera move sent to its control node, a region moved with its mask
    process.env.ODYSSEUS_HOME = path.join(root, 'ody home'); const A = path.join(root, 'acting'); fs.mkdirSync(A, { recursive: true });
    spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=size=160x120:rate=25', '-t', '1', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', path.join(A, 'me dancing.mp4')]);
    fs.copyFileSync(path.join(A, 'me dancing.mp4'), path.join(A, 'found online.mp4')); fs.copyFileSync(path.join(A, 'me dancing.mp4'), path.join(A, 'camera-move.mp4'));
    fs.writeFileSync(path.join(root, 'recast wf.json'), JSON.stringify({ 9: { class_type: 'SaveImage', inputs: { filename_prefix: 'r' } }, 10: { class_type: 'LoadVideo', inputs: { file: 'a.mp4' } }, 11: { class_type: 'LoadImage', inputs: { image: 'a.png' } }, 12: { class_type: 'LoadImageMask', inputs: { image: 'm.png' } } }));
    run('acting: the maker adds a recast template and a camera template', /added template recast/, S('local.mjs'), 'templates', 'add', 'recast', 'recast wf.json', '--slots', 'motion=10.file,image=11.image');
    spawnSync(process.execPath, [S('local.mjs'), 'templates', 'add', 'camera', 'recast wf.json', '--slots', 'camera=10.file,image=11.image,mask=12.image'], { cwd: root, env: process.env });
    const go = (...x) => [S('local.mjs'), 'run', '--template', 'recast', '--image', 'still.png', '--url', url, '--poll', '50', ...x];
    refuse('acting: a driving clip with no project is refused', /rights/, ...go('--motion', path.join(A, 'me dancing.mp4'), '--out', 'r1'));
    fs.writeFileSync(path.join(A, 'rights.md'), '## Assets\n\n| Asset | Kind | Source | Licence | Proof | Credit |\n|---|---|---|---|---|---|\n| me dancing.mp4 | footage | filmed by the maker | my own | - | - |\n');
    refuse('acting: a clip the rights sheet does not list is refused', /found online\.mp4/, ...go('--motion', path.join(A, 'found online.mp4'), '--project', A, '--out', 'r2'));
    run('acting: the maker\'s own clip drives the character', /wrote/, ...go('--motion', path.join(A, 'me dancing.mp4'), '--project', A, '--out', 'r3'));
    run('camera: a blockout camera move and a region mask go with the still', /wrote/, S('local.mjs'), 'run', '--template', 'camera', '--image', 'still.png', '--camera', path.join(A, 'camera-move.mp4'), '--mask', '0,0,0.5,1', '--out', 'cam', '--url', url, '--poll', '50');
    { const r = JSON.parse(fs.readFileSync(path.join(root, 'cam', 'local-run.json'), 'utf8')), u = r.uploads || [], ok = u.some(x => x.startsWith('10.file=') && x.endsWith('camera-move.mp4')) && u.some(x => x.startsWith('12.image=')) && u.some(x => x.startsWith('11.image=')); if (!ok) bad++; console.log((ok ? 'ok  ' : 'FAIL') + ' camera: the camera move, the still and the mask each reached their node'); }
    delete process.env.ODYSSEUS_HOME;
  }
  { // prompts, takes and provenance: settings read back from a ComfyUI picture, takes side by side, one approved, a sentence per frame
    const T = path.join(root, 'takes'), crc32 = buf => { let c = ~0; for (const x of buf) { c ^= x; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xEDB88320 & -(c & 1)) } return ~c >>> 0 }, ff = (...x) => spawnSync('ffmpeg', ['-v', 'error', '-y', ...x]);
    const withText = (png, pairs) => { const b = fs.readFileSync(png), end = 8 + 8 + b.readUInt32BE(8) + 4, chunks = pairs.map(([k, v]) => { const d = Buffer.from(k + '\0' + v, 'latin1'), h = Buffer.alloc(8); h.writeUInt32BE(d.length, 0); h.write('tEXt', 4); const c = Buffer.alloc(4); c.writeUInt32BE(crc32(Buffer.concat([h.subarray(4), d])) >>> 0, 0); return Buffer.concat([h, d, c]) }); return Buffer.concat([b.subarray(0, end), ...chunks, b.subarray(end)]) };
    for (const d of ['shotA/t1', 'shotA/t2', 'shotB']) fs.mkdirSync(path.join(T, d), { recursive: true });
    ff('-f', 'lavfi', '-i', 'testsrc2=size=64x64', '-frames:v', '1', path.join(T, 'plain.png'));
    fs.writeFileSync(path.join(T, 'shotB', 'made.png'), withText(path.join(T, 'plain.png'), [['prompt', JSON.stringify({ 3: { class_type: 'KSampler', inputs: { seed: 4242, steps: 20 } }, 6: { class_type: 'CLIPTextEncode', inputs: { text: 'a lighthouse at dusk' } }, 4: { class_type: 'CheckpointLoaderSimple', inputs: { ckpt_name: 'zimage.safetensors' } } })], ['workflow', '{"nodes":[]}']]));
    fs.unlinkSync(path.join(T, 'plain.png'));
    run('provenance: a ComfyUI picture\'s seed, prompt and model read back', /seed 4242, model zimage\.safetensors[\s\S]*a lighthouse at dusk/, S('refs.mjs'), 'match', path.join(T, 'shotB', 'made.png'));
    fs.writeFileSync(path.join(T, 'shotA', 't1', 'local-run.json'), JSON.stringify({ when: '2026-12-10T10:00:00Z', seed: 11, workflow: 'template still', changes: ['6.text=first try'], files: [] }));
    fs.writeFileSync(path.join(T, 'shotA', 't2', 'local-run.json'), JSON.stringify({ when: '2026-12-10T11:00:00Z', seed: 22, workflow: 'template still', changes: ['6.text=second try'], files: [] }));
    run('takes: every take found, grouped by shot, oldest first', /3 takes of 2 shots/, S('local.mjs'), 'takes', T);
    { const md = fs.existsSync(path.join(T, 'takes.md')) ? fs.readFileSync(path.join(T, 'takes.md'), 'utf8') : '', ok = md.indexOf('first try') > 0 && md.indexOf('first try') < md.indexOf('second try') && /4242/.test(md); if (!ok) bad++; console.log((ok ? 'ok  ' : 'FAIL') + ' takes: takes.md lists each take\'s seed and prompt in order'); }
    run('takes: one take approved', /approved: shotA/, S('local.mjs'), 'takes', T, '--promote', path.join(T, 'shotA', 't2'));
    { const r = f => JSON.parse(fs.readFileSync(path.join(T, 'shotA', f, 'local-run.json'), 'utf8')), ok = r('t2').approved === true && !r('t1').approved; if (!ok) bad++; console.log((ok ? 'ok  ' : 'FAIL') + ' takes: only the promoted take is approved in its shot'); }
    refuse('prompts: an H3 prompt with no subject block is flagged', /Subject/, S('make.mjs'), '--lint', 'Camera: slow push in. Action: she opens the door.', '--model', 'h3');
    run('prompts: a full H3 prompt passes', /ok/, S('make.mjs'), '--lint', 'Subject: a woman in a grey coat. Action: she opens the door. Camera: slow push in.', '--model', 'h3');
    process.env.ODYSSEUS_HOME = path.join(root, 'ody home');
    fs.writeFileSync(path.join(root, 'describe wf.json'), JSON.stringify({ 10: { class_type: 'LoadImage', inputs: { image: 'a.png' } }, 13: { class_type: 'ShowText', inputs: { text: '' } } }));
    spawnSync(process.execPath, [S('local.mjs'), 'templates', 'add', 'describe', 'describe wf.json', '--slots', 'image=10.image'], { cwd: root, env: process.env });
    ff('-f', 'lavfi', '-i', 'testsrc2=size=160x120:rate=25', '-t', '2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', path.join(T, 'walk.mp4'));
    await fetch(url + '/mock/extra', { method: 'POST', body: JSON.stringify({ 13: { text: ['a man walks to the door'] } }) });
    run('describe: one sentence per sampled frame', /2 frames described/, S('local.mjs'), 'describe', path.join(T, 'walk.mp4'), '--every', '1', '--out', path.join(T, 'desc'), '--url', url, '--poll', '50');
    await fetch(url + '/mock/extra', { method: 'POST', body: '{}' });
    { const f = path.join(T, 'desc', 'describe.txt'), l = fs.existsSync(f) ? fs.readFileSync(f, 'utf8').trim().split(/\r?\n/) : [], ok = l.length === 2 && /^0\.0 s: a man walks to the door$/.test(l[0]) && /^1\.0 s:/.test(l[1]); if (!ok) bad++; console.log((ok ? 'ok  ' : 'FAIL') + ' describe: describe.txt has a timed line per frame'); }
    delete process.env.ODYSSEUS_HOME;
  }
  { // review fixes: rights rows read cell by cell (a row saying no is no), guards that see the whole graph, batch takes, a mask with nowhere to go
    const { pathToFileURL } = await import('node:url'), R = path.join(root, 'rights check'); fs.mkdirSync(R, { recursive: true });
    fs.writeFileSync(path.join(R, 'rights.md'), ['## People and voices', '', '| Person | Use | Consent |', '|---|---|---|', '| Ann | voice | email: refused |', '| Joanna | voice | yes |', '| Bea | voice | release pending |', '| Cy | voice | signed |', '', '## Assets', '', '| Asset | Kind | Source | Licence |', '|---|---|---|---|', '| clip.mp4 | footage | TikTok | unlicensed |', '| myclip2.mp4 | footage | me | my own |', '| me.mp4 | footage | filmed by the maker | my own |', '| theirs.mp4 | footage | a friend | not my own, no permission yet |'].join('\n'));
    const L = await import(pathToFileURL(S('lora.mjs')).href), C = await import(pathToFileURL(S('local.mjs')).href);
    const want = { Ann: false, Joanna: true, Bea: false, Cy: true, Jo: false }, got = Object.fromEntries(Object.keys(want).map(k => [k, L.consented(R, k)]));
    { const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) bad++; console.log((ok ? 'ok  ' : 'FAIL') + ' rights: consent needs the exact name and a yes (refused, pending and part-names do not count) ' + JSON.stringify(got)); }
    const fw = { 'clip.mp4': false, 'clip2.mp4': false, 'me.mp4': true, 'theirs.mp4': false }, fg = Object.fromEntries(Object.keys(fw).map(k => [k, C.footageCleared(R, path.join(root, 'x', k))]));
    { const ok = JSON.stringify(fg) === JSON.stringify(fw); if (!ok) bad++; console.log((ok ? 'ok  ' : 'FAIL') + ' rights: footage needs its exact file and a clear yes (unlicensed, not my own do not count) ' + JSON.stringify(fg)); }
    process.env.ODYSSEUS_HOME = path.join(root, 'ody home');
    spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'sine=d=1', path.join(R, 'someone.wav')]);
    fs.writeFileSync(path.join(root, 'clone wf.json'), JSON.stringify({ 5: { class_type: 'LoadAudio', inputs: { audio: 'a.wav' } }, 6: { class_type: 'VibeVoiceTTS', inputs: { text: 'x' } }, 9: { class_type: 'SaveAudio', inputs: { filename_prefix: 'v' } } }));
    spawnSync(process.execPath, [S('local.mjs'), 'templates', 'add', 'clone2', 'clone wf.json', '--slots', 'prompt=6.text,audio=5.audio'], { cwd: root, env: process.env });
    refuse('guards: a voice model fed a recording through any audio slot needs consent', /consent/, S('local.mjs'), 'run', '--template', 'clone2', '--prompt', 'hello', '--audio', path.join(R, 'someone.wav'), '--out', 'cl', '--url', url, '--poll', '50');
    fs.writeFileSync(path.join(root, 'animate wf.json'), JSON.stringify({ 10: { class_type: 'LoadVideo', inputs: { file: 'a.mp4' } }, 11: { class_type: 'LoadImage', inputs: { image: 'a.png' } }, 12: { class_type: 'WanAnimateToVideo', inputs: {} }, 9: { class_type: 'SaveImage', inputs: { filename_prefix: 'a' } } }));
    spawnSync(process.execPath, [S('local.mjs'), 'templates', 'add', 'animate2', 'animate wf.json', '--slots', 'video=10.file,image=11.image'], { cwd: root, env: process.env });
    fs.copyFileSync(path.join(root, 'acting', 'found online.mp4'), path.join(R, 'found online.mp4'));
    refuse('guards: a motion model fed a clip through the video slot needs the clip cleared', /rights/, S('local.mjs'), 'run', '--template', 'animate2', '--image', 'still.png', '--video', path.join(R, 'found online.mp4'), '--out', 'an', '--url', url, '--poll', '50');
    fs.writeFileSync(path.join(root, 'plain wf.json'), JSON.stringify({ 6: { class_type: 'CLIPTextEncode', inputs: { text: 'x' } }, 10: { class_type: 'LoadImage', inputs: { image: 'a.png' } }, 9: { class_type: 'SaveImage', inputs: { filename_prefix: 'p' } } }));
    spawnSync(process.execPath, [S('local.mjs'), 'templates', 'add', 'nomask', 'plain wf.json', '--slots', 'prompt=6.text,image=10.image'], { cwd: root, env: process.env });
    refuse('mask: a template with no mask slot refuses --mask instead of remaking the whole picture', /mask slot/, S('local.mjs'), 'run', '--template', 'nomask', '--prompt', 'x', '--image', 'still.png', '--mask', '0,0,0.5,0.5', '--out', 'nm', '--url', url, '--poll', '50');
    const B = path.join(root, 'batch takes'); for (const sh of ['01', '02']) { fs.mkdirSync(path.join(B, sh), { recursive: true }); fs.writeFileSync(path.join(B, sh, 'local-run.json'), JSON.stringify({ when: '2026-12-10T10:00:00Z', seed: 1, changes: [], approved: sh === '02' })) }
    run('takes: a batch folder (one run per shot folder) is one shot per folder', /2 takes of 2 shots/, S('local.mjs'), 'takes', B);
    spawnSync(process.execPath, [S('local.mjs'), 'takes', B, '--promote', path.join(B, '01')], { cwd: root, env: process.env });
    { const ok = JSON.parse(fs.readFileSync(path.join(B, '02', 'local-run.json'), 'utf8')).approved === true; if (!ok) bad++; console.log((ok ? 'ok  ' : 'FAIL') + ' takes: approving shot 01 leaves shot 02 approved'); }
    { // joins start on the true last frame; talk cuts land on whole frames; a redo really makes something new; face repair needs the clip's own scores
      const J = path.join(root, 'joins'); fs.mkdirSync(J, { recursive: true }); const ff2 = (...x) => spawnSync('ffmpeg', ['-v', 'error', '-y', ...x]);
      ff2('-f', 'lavfi', '-i', 'color=c=red:s=32x32:r=25:d=0.96', '-f', 'lavfi', '-i', 'color=c=blue:s=32x32:r=25:d=0.04', '-filter_complex', '[0][1]concat=n=2:v=1', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-qp', '0', path.join(J, 'rb.mp4'));
      C.lastFrame(path.join(J, 'rb.mp4'), path.join(J, 'last.png'));
      { const px = spawnSync('ffmpeg', ['-v', 'error', '-i', path.join(J, 'last.png'), '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1 << 20 }).stdout, ok = px && px.length >= 3 && px[2] > 200 && px[0] < 60; if (!ok) bad++; console.log((ok ? 'ok  ' : 'FAIL') + ' joins: the next segment starts on the very last frame'); }
      ff2('-f', 'lavfi', '-i', 'sine=d=2.31', '-f', 'lavfi', '-i', 'anullsrc=d=0.53', '-f', 'lavfi', '-i', 'sine=d=2.37', '-filter_complex', '[0][1][2]concat=n=3:v=0:a=1', path.join(J, 'line.wav'));
      { const p = C.talkPlan(path.join(J, 'line.wav'), 3, 25), ok = p.cuts.length > 0 && p.cuts.every(c => Math.abs(c * 25 - Math.round(c * 25)) < 1e-6); if (!ok) bad++; console.log((ok ? 'ok  ' : 'FAIL') + ' talk: every cut lands on a whole frame ' + JSON.stringify(p.cuts)); }
      ff2('-f', 'lavfi', '-i', 'color=c=0x406080:size=160x120:rate=25', '-t', '3', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', path.join(mockFiles, 'clip.mp4'));
      fs.writeFileSync(path.join(J, 'plan.json'), JSON.stringify([{ prompt: 'a', seconds: 1, seed: 7 }, { prompt: 'b', seconds: 1, seed: 7 }]));
      spawnSync(process.execPath, [S('local.mjs'), 'chain', path.join(J, 'plan.json'), '--image', 'start.png', '--out', path.join(J, 'take.mp4'), '--url', url, '--poll', '50'], { cwd: root, env: process.env });
      spawnSync(process.execPath, [S('local.mjs'), 'chain', path.join(J, 'plan.json'), '--image', 'start.png', '--redo', '2', '--out', path.join(J, 'take.mp4'), '--url', url, '--poll', '50'], { cwd: root, env: process.env });
      { const f = path.join(J, 'take.mp4.parts', 'chain.json'), r = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null, ok = r && r.segments[0].seed === 7 && r.segments[1].seed !== 7; if (!ok) bad++; console.log((ok ? 'ok  ' : 'FAIL') + ' chain: a redone segment gets a new seed (the kept one stays) ' + JSON.stringify(r && r.segments.map(x => x.seed))); }
      fs.writeFileSync(path.join(J, 'face.json'), JSON.stringify({ clips: { 'other.mp4': { scores: [0.2], fps: 2 } } }));
      refuse('face repair: a report without this clip\'s scores is refused, not borrowed from another clip', /no scores for rb\.mp4/, S('facefix.mjs'), path.join(J, 'rb.mp4'), '--report', path.join(J, 'face.json'), '--ref', 'still.png', '--template', 'x');
    }
    delete process.env.ODYSSEUS_HOME;
  }
  run('local AI: the check says what this computer can run', /THIS COMPUTER, FOR LOCAL AI[\s\S]*NEXT:/, S('local.mjs'), 'check');
  m.kill();
}
{ // the summit coverage file: every gap-report find and the ability that covers it (tools/coverage.mjs)
  const C = decodeURIComponent(new URL('./coverage.mjs', import.meta.url).pathname).replace(/^\/(\w:)/, '$1'), cf = path.join(root, 'coverage test.json'), seed = JSON.parse(fs.readFileSync(new URL('../data/coverage.json', import.meta.url), 'utf8'));
  const put = f => { const r = structuredClone(seed); f(r.rows); fs.writeFileSync(cf, JSON.stringify(r)); };
  const row = (o) => ({ repo: 'test/row', stars: 1, licence: 'MIT', tier: 'gap', theme: 'test', missing: 'x', status: 'built', abilities: [{ name: 'x', where: 'scripts/find.mjs' }], use: 'code', ...o });
  put(() => {}); run('coverage: the seed is valid and every find is counted', /2416 finds: \d+ open/, C, '--file', cf, '--skill', skill);
  refuse('coverage: summit mode fails while finds are open', /open/, C, '--file', cf, '--skill', skill, '--summit');
  put(r => r.push(row({ abilities: [{ name: 'x', where: 'scripts/nope.mjs' }] }))); refuse('coverage: a built find pointing at a missing file fails', /nope\.mjs/, C, '--file', cf, '--skill', skill);
  put(r => r.push(row({ abilities: [{ name: 'x', where: 'guides/models.md#No Such Heading' }] }))); refuse('coverage: a built find pointing at a missing guide heading fails', /No Such Heading/, C, '--file', cf, '--skill', skill);
  put(r => r.push(row({ licence: 'GPL-3.0' }))); refuse('coverage: code taken from a GPL repo fails', /GPL/, C, '--file', cf, '--skill', skill);
  put(r => r.push(row({ status: 'skipped', reason: 'breaks the service terms', abilities: [] }))); refuse('coverage: a skip without the maker\'s signoff fails', /signoff/, C, '--file', cf, '--skill', skill);
  put(r => r.push(row({}), row({}))); refuse('coverage: a find listed twice fails', /twice/, C, '--file', cf, '--skill', skill);
  put(r => r.push(row({ abilities: [] }))); refuse('coverage: a built find with no ability fails', /no ability/, C, '--file', cf, '--skill', skill);
}
{ // character LoRA: a dataset from a character's pictures (repeats and blurred ones dropped), a config sized to the card, the face check
  const pj = path.join(root, 'lora project'), pics = path.join(pj, 'cast', 'M1-mara-vell'); fs.mkdirSync(pics, { recursive: true });
  const ff = (...a) => spawnSync('ffmpeg', ['-v', 'error', '-y', ...a]);
  for (let i = 0; i < 18; i++) ff('-f', 'lavfi', '-i', 'testsrc2=size=256x256:rate=1', '-frames:v', '1', '-vf', `hue=h=${i * 19},rotate=${i * 0.05}`, path.join(pics, `front-${i}.png`));
  fs.copyFileSync(path.join(pics, 'front-0.png'), path.join(pics, 'copy-a.png')); fs.copyFileSync(path.join(pics, 'front-1.png'), path.join(pics, 'copy-b.png'));
  ff('-i', path.join(pics, 'front-2.png'), '-vf', 'boxblur=8', path.join(pics, 'soft.png'));
  fs.writeFileSync(path.join(pj, 'cast', 'M1-mara-vell.md'), '# Mara Vell\n\n- Name: Mara Vell\n- ID: M1\n');
  run('lora: the dataset keeps 18 of 21 pictures, captioned with the trigger word', /18 pictures kept, 3 dropped[\s\S]*trigger word "maravell"/, S('lora.mjs'), 'dataset', pj, 'M1', '--trigger', 'maravell');
  { const d = path.join(pj, 'lora', 'M1', 'dataset'), caps = fs.existsSync(d) ? fs.readdirSync(d).filter(f => f.endsWith('.txt')) : [];
    const ok = caps.length === 18 && caps.every(f => fs.readFileSync(path.join(d, f), 'utf8').startsWith('maravell, ')); if (!ok) bad++; console.log((ok ? 'ok  ' : 'FAIL') + ' lora: one caption per kept picture, each starting with the trigger word'); }
  run('lora: the config is sized to a 16 GB card', /rank 16, 2000 steps, 768 px/, S('lora.mjs'), 'config', pj, 'M1', '--base', 'flux-schnell', '--vram', '16');
  { const y = fs.existsSync(path.join(pj, 'lora', 'M1', 'config.yaml')) ? fs.readFileSync(path.join(pj, 'lora', 'M1', 'config.yaml'), 'utf8') : '';
    const ok = /linear: 16/.test(y) && /steps: 2000/.test(y) && /resolution: \[768\]/.test(y) && /trigger_word: "maravell"/.test(y); if (!ok) bad++; console.log((ok ? 'ok  ' : 'FAIL') + ' lora: the config carries the rank, steps, resolution and trigger word'); }
  run('lora: training is only printed without the maker\'s yes', /not installed|Ask the maker/, S('lora.mjs'), 'train', pj, 'M1');
  const few = path.join(root, 'lora few'); fs.mkdirSync(path.join(few, 'cast', 'M2-tom'), { recursive: true });
  for (let i = 0; i < 10; i++) fs.copyFileSync(path.join(pics, `front-${i}.png`), path.join(few, 'cast', 'M2-tom', `p${i}.png`));
  refuse('lora: ten pictures are refused, a LoRA needs fifteen', /Only 10 usable pictures/, S('lora.mjs'), 'dataset', few, 'M2');
  fs.writeFileSync(path.join(pj, 'cast', 'M1-mara-vell.md'), '# Mara Vell\n\n- Look: a real person, the maker\'s friend\n');
  refuse('lora: a real person with no consent row is refused', /real person[\s\S]*People and voices/, S('lora.mjs'), 'dataset', pj, 'M1');
  fs.writeFileSync(path.join(pj, 'rights.md'), '## People and voices\n\n| Who | Shot | Consent |\n|---|---|---|\n| mara vell | all | yes, email 2026-12-10 |\n');
  run('lora: the same real person with a consent row is accepted', /18 pictures kept/, S('lora.mjs'), 'dataset', pj, 'M1');
  const stub = path.join(root, 'face stub.mjs'); fs.writeFileSync(stub, 'process.exit(process.argv[3].includes("drift") ? 2 : 0)');
  fs.mkdirSync(path.join(root, 'tests good'), { recursive: true }); fs.mkdirSync(path.join(root, 'tests drift'), { recursive: true });
  process.env.ODYSSEUS_FACE_SCRIPT = stub;
  run('lora: test stills that hold the face pass', /holds M1's face/, S('lora.mjs'), 'check', pj, 'M1', '--ref', path.join(pics, 'front-0.png'), '--stills', path.join(root, 'tests good'));
  refuse('lora: test stills where the face drifts fail', /does not hold M1's face/, S('lora.mjs'), 'check', pj, 'M1', '--ref', path.join(pics, 'front-0.png'), '--stills', path.join(root, 'tests drift'));
  delete process.env.ODYSSEUS_FACE_SCRIPT;
}
{ // special masters: VR side by side from a depth clip, a flat shot from a 360 clip, an HDR10 master with its SDR copy, ACES/EXR frames to video
  const ff = (...a) => spawnSync('ffmpeg', ['-v', 'error', '-y', ...a]), M = path.join(root, 'masters'); fs.mkdirSync(M, { recursive: true });
  const probe = f => spawnSync('ffprobe', ['-v', 'error', '-count_frames', '-select_streams', 'v:0', '-show_entries', 'stream=width,height,nb_read_frames,color_transfer,color_primaries,pix_fmt', '-of', 'json', f], { encoding: 'utf8' }).stdout;
  ff('-f', 'lavfi', '-i', 'testsrc2=size=320x180:rate=25', '-t', '1', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', path.join(M, 'film.mp4'));
  ff('-f', 'lavfi', '-i', 'gradients=size=320x180:rate=25:c0=black:c1=white:x0=0:y0=0:x1=320:y1=0:nb_colors=2', '-t', '1', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', path.join(M, 'depth.mp4'));
  run('masters: a VR side-by-side copy from a depth clip', /side by side: 640x180, 25 frames/, S('masters.mjs'), 'vr', path.join(M, 'film.mp4'), '--depth', path.join(M, 'depth.mp4'), '--out', path.join(M, 'film.vr.mp4'));
  refuse('masters: VR without a depth clip says how to make one', /depth/, S('masters.mjs'), 'vr', path.join(M, 'film.mp4'), '--out', path.join(M, 'x.mp4'));
  ff('-f', 'lavfi', '-i', 'testsrc2=size=1024x512:rate=25', '-t', '1', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', path.join(M, 'pano.mp4'));
  run('masters: a 360 clip reframed into a flat 9:16 shot', /flat shot: 540x960/, S('masters.mjs'), '360', path.join(M, 'pano.mp4'), '--view', '90,0,80', '--size', '540x960', '--out', path.join(M, 'flat.mp4'));
  refuse('masters: a clip that is not 2:1 is not taken for 360', /not a 360/, S('masters.mjs'), '360', path.join(M, 'film.mp4'), '--out', path.join(M, 'y.mp4'));
  const zs = / zscale /.test(spawnSync('ffmpeg', ['-hide_banner', '-filters'], { encoding: 'utf8' }).stdout || '');
  if (!zs) { refuse('masters: an ffmpeg without zscale is named plainly (HDR and ACES need it)', /zscale/, S('masters.mjs'), 'hdr', path.join(M, 'film.mp4'), '--out', path.join(M, 'film.hdr.mp4')); console.log('NOT RUN: HDR and ACES masters (this ffmpeg has no zscale)') }
  else {
  run('masters: an HDR10 master and its SDR copy', /HDR10 master[\s\S]*SDR copy/, S('masters.mjs'), 'hdr', path.join(M, 'film.mp4'), '--out', path.join(M, 'film.hdr.mp4'), '--sdr', path.join(M, 'film.sdr.mp4'));
  { const p = probe(path.join(M, 'film.hdr.mp4')), ok = /smpte2084/.test(p) && /bt2020/.test(p) && /10le/.test(p) && /"nb_read_frames": "25"/.test(p); if (!ok) bad++; console.log((ok ? 'ok  ' : 'FAIL') + ' masters: the HDR master is 10-bit, BT.2020, PQ, every frame kept'); }
  fs.mkdirSync(path.join(M, 'exr'), { recursive: true }); ff('-f', 'lavfi', '-i', 'testsrc2=size=320x180:rate=25', '-t', '0.4', '-pix_fmt', 'gbrpf32le', path.join(M, 'exr', 'f%04d.exr'));
  run('masters: linear EXR frames become a Rec. 709 film', /10 frames[\s\S]*Rec\. 709/, S('masters.mjs'), 'aces', path.join(M, 'exr'), '--fps', '25', '--out', path.join(M, 'from exr.mp4'));
  }
}
{ // game look: frames packed into a sprite sheet and cut back, pixel art raised into voxels, a square tile turned isometric
  const ff = (...a) => spawnSync('ffmpeg', ['-v', 'error', '-y', ...a]), G = path.join(root, 'game look'); fs.mkdirSync(path.join(G, 'run'), { recursive: true });
  for (let i = 0; i < 8; i++) ff('-f', 'lavfi', '-i', `color=c=0x${(i * 30 + 16).toString(16).padStart(2, '0')}4080:size=32x24`, '-frames:v', '1', path.join(G, 'run', `run${i + 1}.png`));
  run('game look: eight frames packed into a 4-wide sprite sheet with its map', /sprite sheet: 128x48, 8 frames/, S('sprites.mjs'), 'sheet', path.join(G, 'run'), '--cols', '4', '--out', path.join(G, 'run.png'));
  { const j = fs.existsSync(path.join(G, 'run.json')) ? JSON.parse(fs.readFileSync(path.join(G, 'run.json'), 'utf8')) : {}, ok = j.frames?.length === 8 && j.frames[5].x === 32 && j.frames[5].y === 24; if (!ok) bad++; console.log((ok ? 'ok  ' : 'FAIL') + ' game look: the sheet map gives each frame its place'); }
  run('game look: a sheet cut back into its frames', /8 frames/, S('sprites.mjs'), 'slice', path.join(G, 'run.png'), '--size', '32x24', '--out', path.join(G, 'cut'));
  { const raw = Buffer.alloc(64); for (let k = 0; k < 16; k++) raw.set([255, 0, 0, (k % 4) + Math.floor(k / 4) < 2 ? 0 : 255], k * 4); fs.writeFileSync(path.join(G, 'px.rgba'), raw); ff('-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', '4x4', '-i', path.join(G, 'px.rgba'), '-frames:v', '1', path.join(G, 'px.png')); } // 3 see-through pixels in a corner
  run('game look: pixel art raised into voxels, one cube per solid pixel', /13 cubes/, S('sprites.mjs'), 'voxel', path.join(G, 'px.png'), '--out', path.join(G, 'px.obj'));
  { const o = fs.existsSync(path.join(G, 'px.obj')) ? fs.readFileSync(path.join(G, 'px.obj'), 'utf8') : '', v = (o.match(/^v /gm) || []).length, f = (o.match(/^f /gm) || []).length, ok = v === 13 * 8 && f === 13 * 6; if (!ok) bad++; console.log((ok ? 'ok  ' : 'FAIL') + ` game look: the voxel model has 8 corners and 6 faces per cube (${v}, ${f})`); }
  ff('-f', 'lavfi', '-i', 'testsrc2=size=64x64', '-frames:v', '1', path.join(G, 'tile.png'));
  run('game look: a square tile turned into an isometric diamond twice as wide as tall', /isometric tile: 9\d+x45/, S('sprites.mjs'), 'iso', path.join(G, 'tile.png'), '--out', path.join(G, 'tile-iso.png'));
}
{ // made-up in-between frames: refused by default, made only with a stated reason, and the reason becomes the planned list the ghost check reads
  const I = path.join(root, 'smooth'); fs.mkdirSync(I, { recursive: true });
  spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=size=160x120:rate=25', '-t', '1', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', path.join(I, 'shot.mp4')]);
  refuse('smooth: made-up frames without a reason are refused', /--why/, S('fit.mjs'), 'smooth', path.join(I, 'shot.mp4'), '--fps', '50');
  refuse('smooth: a vague reason is refused', /why|reason|vague|say/i, S('fit.mjs'), 'smooth', path.join(I, 'shot.mp4'), '--fps', '50', '--why', 'ok');
  run('smooth: with a real reason the shot is made at 50 fps and its planned list written', /50 frames[\s\S]*planned/, S('fit.mjs'), 'smooth', path.join(I, 'shot.mp4'), '--fps', '50', '--at', '12', '--why', 'slow-motion splash in the rain beat, the maker asked for smooth motion, strip checked', '--out', path.join(I, 'shot.smooth.mp4'));
  { const p = path.join(I, 'shot.smooth.mp4.planned.txt'), ok = fs.existsSync(p) && /^12(\.0+)?-13(\.0+)? .*slow-motion/m.test(fs.readFileSync(p, 'utf8')); if (!ok) bad++; console.log((ok ? 'ok  ' : 'FAIL') + ' smooth: the planned list covers the shot where it sits in the film'); }
}
{ // panels: one grid picture cut into exact panels, one panel replaced without touching the rest, panels laid out as a page
  const ff = (...a) => spawnSync('ffmpeg', ['-v', 'error', '-y', ...a]), P = path.join(root, 'panels'); fs.mkdirSync(P, { recursive: true });
  ff('-f', 'lavfi', '-i', 'testsrc2=size=1024x1024', '-frames:v', '1', path.join(P, 'grid.png'));
  run('panels: a 2x2 grid cut into four 512x512 panels', /4 panels of 512x512/, S('panels.mjs'), 'cut', path.join(P, 'grid.png'), '--grid', '2x2', '--out', path.join(P, 'cut'));
  ff('-f', 'lavfi', '-i', 'color=c=red:size=512x512', '-frames:v', '1', path.join(P, 'new3.png'));
  run('panels: panel 3 replaced', /panel 3 replaced/, S('panels.mjs'), 'paste', path.join(P, 'grid.png'), '--grid', '2x2', '--panel', '3', '--from', path.join(P, 'new3.png'), '--out', path.join(P, 'grid2.png'));
  { const rd = f => spawnSync('ffmpeg', ['-v', 'error', '-i', f, '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], { maxBuffer: 1 << 24 }).stdout, A = rd(path.join(P, 'grid.png')), B = rd(path.join(P, 'grid2.png'));
    let inside = 0, outside = 0; for (let y = 0; y < 1024; y++) for (let x = 0; x < 1024; x++) { const d = A[y * 1024 + x] !== B[y * 1024 + x]; if (x < 512 && y >= 512) inside += d; else outside += d; }
    const ok = A.length === B.length && inside > 100000 && outside === 0; if (!ok) bad++; console.log((ok ? 'ok  ' : 'FAIL') + ` panels: only the bottom-left quarter changed (${inside} inside, ${outside} outside)`); }
  run('panels: four panels laid out as a page with gutters', /page: 1060x1060/, S('panels.mjs'), 'page', ...[1, 2, 3, 4].map(i => path.join(P, 'cut', `panel${i}.png`)), '--layout', '2x2', '--gutter', '12', '--out', path.join(P, 'page.png'));
}
{ // local 3D props: a GLB read without any library (meshes, triangles, bounds, open edges), sized to the prop card, a bad file refused
  const D = path.join(root, '3d'); fs.mkdirSync(D, { recursive: true });
  const glb = (pos, idx) => { // a minimal binary glTF: one mesh, float positions, 16-bit indices
    const p = Buffer.from(new Float32Array(pos).buffer), i = Buffer.from(new Uint16Array(idx).buffer), pad = b => Buffer.concat([b, Buffer.alloc((4 - b.length % 4) % 4)]), bin = Buffer.concat([pad(p), pad(i)]);
    const mn = [0, 1, 2].map(k => Math.min(...pos.filter((_, j) => j % 3 === k))), mx = [0, 1, 2].map(k => Math.max(...pos.filter((_, j) => j % 3 === k)));
    const j = pad(Buffer.from(JSON.stringify({ asset: { version: '2.0' }, buffers: [{ byteLength: bin.length }], bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: p.length }, { buffer: 0, byteOffset: pad(p).length, byteLength: i.length }],
      accessors: [{ bufferView: 0, componentType: 5126, count: pos.length / 3, type: 'VEC3', min: mn, max: mx }, { bufferView: 1, componentType: 5123, count: idx.length, type: 'SCALAR' }], meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1, mode: 4 }] }], nodes: [{ mesh: 0 }], scenes: [{ nodes: [0] }], scene: 0 })));
    const head = Buffer.alloc(12), cj = Buffer.alloc(8), cb = Buffer.alloc(8); head.write('glTF', 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + j.length + 8 + bin.length, 8);
    cj.writeUInt32LE(j.length, 0); cj.write('JSON', 4); cb.writeUInt32LE(bin.length, 0); cb.write('BIN\0', 4); return Buffer.concat([head, cj, j, cb, bin]); };
  fs.writeFileSync(path.join(D, 'tri.glb'), glb([0, 0, 0, 1, 0, 0, 0, 2, 0], [0, 1, 2]));
  fs.writeFileSync(path.join(D, 'tetra.glb'), glb([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1], [0, 2, 1, 0, 1, 3, 1, 2, 3, 0, 3, 2]));
  { const V = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]], F = [[0, 2, 1], [0, 1, 3], [1, 2, 3], [0, 3, 2]]; fs.writeFileSync(path.join(D, 'split.glb'), glb(F.flat().flatMap(k => V[k]), F.flat().map((_, k) => k))); }
  run('3d: a closed shape split at its seams (every corner its own vertex) is still closed', /4 triangles[\s\S]*closed/, S('glb.mjs'), 'info', path.join(D, 'split.glb'));
  { const g = fs.readFileSync(path.join(D, 'tri.glb')), jl = g.readUInt32LE(12), j = JSON.parse(g.toString('utf8', 20, 20 + jl).replace(/\s+$/, '')); j.nodes[0].scale = [1, 3, 1]; const nj = Buffer.from(JSON.stringify(j)), pad = Buffer.alloc((4 - nj.length % 4) % 4, 32), J = Buffer.concat([nj, pad]), rest = g.subarray(20 + jl), h = Buffer.alloc(20); h.write('glTF', 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(20 + J.length + rest.length, 8); h.writeUInt32LE(J.length, 12); h.write('JSON', 16); fs.writeFileSync(path.join(D, 'tall.glb'), Buffer.concat([h, J, rest])); }
  run('3d: a node\'s scale counts in the size', /1\.00 x 6\.00 x 0\.00/, S('glb.mjs'), 'info', path.join(D, 'tall.glb'));
  run('3d: one triangle read: 1 mesh, 1 triangle, its bounds, 3 open edges', /1 mesh, 1 triangle[\s\S]*1\.00 x 2\.00 x 0\.00[\s\S]*3 open edges/, S('glb.mjs'), 'info', path.join(D, 'tri.glb'));
  run('3d: a closed shape has no open edges, and is sized to the prop card', /4 triangles[\s\S]*closed[\s\S]*scale 0\.9/, S('glb.mjs'), 'info', path.join(D, 'tetra.glb'), '--height', '0.9');
  fs.writeFileSync(path.join(D, 'bad.glb'), 'not a model');
  refuse('3d: a file that is not a GLB is refused', /not a GLB/, S('glb.mjs'), 'info', path.join(D, 'bad.glb'));
}
{ // a score in notes: MIDI and WAV on built-in instruments, stems, a hit accented, the key read, a melody heard back
  const Q = path.join(root, 'compose'); fs.mkdirSync(Q, { recursive: true });
  const wavPcm = f => { const b = fs.readFileSync(f); let at = 12, d = null, ch = 1, sr = 48000; while (at < b.length) { const id = b.toString('latin1', at, at + 4), n = b.readUInt32LE(at + 4); if (id === 'fmt ') { ch = b.readUInt16LE(at + 10); sr = b.readUInt32LE(at + 12) } if (id === 'data') { d = b.subarray(at + 8, at + 8 + n); break } at += 8 + n + (n & 1) } const x = new Float32Array(d.length / 2 / ch); for (let i = 0; i < x.length; i++) x[i] = d.readInt16LE(i * 2 * ch) / 32768; return { x, sr } };
  const rms = (w, a, b) => { let s = 0, n = 0; for (let i = Math.floor(a * w.sr); i < b * w.sr && i < w.x.length; i++) { s += w.x[i] ** 2; n++ } return Math.sqrt(s / Math.max(1, n)) };
  const score = { tempo: 120, beats: 4, parts: [{ name: 'chords', wave: 'triangle', chords: ['C', 'G', 'Am', 'F'] }, { name: 'melody', wave: 'square', notes: 'C5 1, D5 1, E5 1, F5 1, G5 1, A5 1, B5 1, C6 1, G5 2, E5 2, C5 4' }, { name: 'drums', drums: 'k.s.k.s.' }] };
  fs.writeFileSync(path.join(Q, 'score.json'), JSON.stringify(score));
  run('compose: a score becomes MIDI, a WAV and a stem per part', /4 bars at 120 bpm: 8\.0 s[\s\S]*3 stems/, S('compose.mjs'), 'make', path.join(Q, 'score.json'), '--out', path.join(Q, 'out'));
  { const w = fs.existsSync(path.join(Q, 'out', 'score.wav')) ? wavPcm(path.join(Q, 'out', 'score.wav')) : { x: [], sr: 1 }, d = w.x.length / w.sr, ok = Math.abs(d - 8) < 0.05 && ['chords', 'melody', 'drums'].every(p => fs.existsSync(path.join(Q, 'out', 'stems', p + '.wav'))); if (!ok) bad++; console.log((ok ? 'ok  ' : 'FAIL') + ` compose: the WAV is exactly 4 bars (${d.toFixed(2)} s) and every stem is there`); }
  run('compose: the MIDI file reads back with its notes and tempo', /tempo 120[\s\S]*notes: 23\b/, S('compose.mjs'), 'read', path.join(Q, 'out', 'score.mid'));
  run('compose: the key of a C major melody is C major', /key: C major/, S('compose.mjs'), 'read', path.join(Q, 'out', 'score.mid'));
  fs.writeFileSync(path.join(Q, 'hit.json'), JSON.stringify({ ...score, hits: [3] }));
  run('compose: a film hit is accented on its time', /accent at 3\.0 s/, S('compose.mjs'), 'make', path.join(Q, 'hit.json'), '--out', path.join(Q, 'hit'));
  { const a = wavPcm(path.join(Q, 'out', 'score.wav')), b = fs.existsSync(path.join(Q, 'hit', 'score.wav')) ? wavPcm(path.join(Q, 'hit', 'score.wav')) : a, ok = rms(b, 3, 3.25) > rms(a, 3, 3.25) * 1.3 && Math.abs(rms(b, 5, 5.25) - rms(a, 5, 5.25)) < 0.01; if (!ok) bad++; console.log((ok ? 'ok  ' : 'FAIL') + ' compose: louder at the hit, unchanged elsewhere'); }
  spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'sine=f=440:d=0.5', '-f', 'lavfi', '-i', 'sine=f=523.25:d=0.5', '-f', 'lavfi', '-i', 'sine=f=659.26:d=0.5', '-filter_complex', '[0][1][2]concat=n=3:v=0:a=1', path.join(Q, 'hum.wav')]);
  run('compose: a hummed line is heard back as notes', /3 notes: A4 C5 E5/, S('compose.mjs'), 'hear', path.join(Q, 'hum.wav'), '--out', path.join(Q, 'hum.mid'));
}
{ // songs on your own machine: takes from any music engine ranked, stems split, a song card; a licence-safe track picked from the maker's library
  const Mu = path.join(root, 'music'); fs.mkdirSync(Mu, { recursive: true });
  // a stand-in music engine: seed 3k+0 a steady 120 bpm track, 3k+1 half silent, 3k+2 too short
  fs.writeFileSync(path.join(Mu, 'engine.mjs'), `import { spawnSync } from 'node:child_process'; const [,, out, secs, seed] = process.argv; const k = Number(seed) % 3, d = k === 2 ? Number(secs) / 3 : Number(secs);
const beat = "if(lt(mod(t\\\\,0.5)\\\\,0.05)\\\\,0.8*sin(2*PI*80*t)\\\\,0)+0.2*sin(2*PI*220*t)", e = k === 1 ? \`if(lt(t\\\\,\${d / 2})\\\\,\${beat}\\\\,0)\` : beat;
spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', \`aevalsrc=\${e}:s=44100:d=\${d}\`, out]);`);
  process.env.ODYSSEUS_MUSIC_CMD = JSON.stringify([process.execPath, path.join(Mu, 'engine.mjs'), '{out}', '{seconds}', '{seed}']);
  fs.writeFileSync(path.join(Mu, 'demucs.mjs'), "import fs from 'node:fs'; import path from 'node:path'; const a = process.argv.slice(2), o = a[a.indexOf('-o') + 1], f = a.at(-1), d = path.join(o, 'htdemucs', path.basename(f, path.extname(f))); fs.mkdirSync(d, { recursive: true }); for (const s of ['vocals', 'no_vocals']) fs.copyFileSync(f, path.join(d, s + '.wav'));");
  process.env.ODYSSEUS_DEMUCS = JSON.stringify([process.execPath, path.join(Mu, 'demucs.mjs')]);
  run('music: three takes made and ranked, the steady full one first', /3 takes[\s\S]*best: take 3 \(seed 3\)/, S('music.mjs'), 'make', '--prompt', 'warm lo-fi bed, soft drums', '--seconds', '6', '--takes', '3', '--seed', '1', '--out', path.join(Mu, 'bed'));
  { const card = fs.existsSync(path.join(Mu, 'bed', 'song-card.md')) ? fs.readFileSync(path.join(Mu, 'bed', 'song-card.md'), 'utf8') : '', ok = /warm lo-fi bed/.test(card) && /half silent|silent/.test(card) && /too short/.test(card) && fs.existsSync(path.join(Mu, 'bed', 'best.wav')); if (!ok) bad++; console.log((ok ? 'ok  ' : 'FAIL') + ' music: the song card says why each take lost, and best.wav is kept'); }
  run('music: stems split when a splitter is set up', /stems: vocals, no_vocals/, S('music.mjs'), 'stems', path.join(Mu, 'bed', 'best.wav'));
  delete process.env.ODYSSEUS_MUSIC_CMD; delete process.env.ODYSSEUS_DEMUCS;
  const lib = path.join(Mu, 'library'); fs.mkdirSync(lib, { recursive: true });
  for (const [f, bpm] of [['a.wav', 90], ['b.wav', 120], ['c.wav', 120], ['d.wav', 120]]) spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', `aevalsrc=if(lt(mod(t\\,${60 / bpm})\\,0.05)\\,0.8*sin(2*PI*80*t)\\,0):s=44100:d=40`, path.join(lib, f)]);
  fs.writeFileSync(path.join(lib, 'licences.csv'), 'file,licence,source,commercial\na.wav,CC-BY 4.0 (credit: Ann),freemusicarchive.org,yes\nb.wav,CC0,pixabay.com,yes\nc.wav,personal use only,a friend,no\n');
  run('music: a licence-safe track picked from the library for the tempo and length', /pick: b\.wav[\s\S]*CC0[\s\S]*1 track has no licence row/, S('music.mjs'), 'find', lib, '--bpm', '120', '--seconds', '30', '--money', 'yes');
  refuse('music: nothing picked when no listed track may be used', /no track/, S('music.mjs'), 'find', lib, '--bpm', '120', '--seconds', '60', '--money', 'yes');
}
{ // song sections and cutting to the beat: intro, chorus and verse marked from each bar's energy; clips cut on the beats, the most moving on the loudest part
  const B = path.join(root, 'sections'); fs.mkdirSync(path.join(B, 'clips'), { recursive: true }); const ff = (...x) => spawnSync('ffmpeg', ['-v', 'error', '-y', ...x]);
  const part = (amp, d) => `aevalsrc=${amp}*if(lt(mod(t\\,0.5)\\,0.06)\\,sin(2*PI*90*t)\\,0)+${amp / 3}*sin(2*PI*330*t):s=22050:d=${d}`;
  ff('-f', 'lavfi', '-i', part(0.05, 8), '-f', 'lavfi', '-i', part(0.8, 8), '-f', 'lavfi', '-i', part(0.05, 8), '-f', 'lavfi', '-i', part(0.8, 8), '-filter_complex', '[0][1][2][3]concat=n=4:v=0:a=1', path.join(B, 'song.wav'));
  run('sections: quiet and loud halves marked, the loud repeat named chorus', /4 sections: intro 0\.0, chorus 8\.0, verse 16\.0, chorus 24\.0[\s\S]*chorus at 8\.0 s/, S('beats.mjs'), path.join(B, 'song.wav'), '--sections');
  ff('-f', 'lavfi', '-i', part(0.05, 8), '-f', 'lavfi', '-i', part(0.8, 8), '-filter_complex', '[0][1]concat=n=2:v=0:a=1', path.join(B, 'short.wav'));
  ff('-f', 'lavfi', '-i', 'color=c=gray:s=160x90:r=30:d=6', '-pix_fmt', 'yuv420p', path.join(B, 'clips', 'still.mp4'));
  ff('-f', 'lavfi', '-i', 'testsrc2=s=160x90:r=30:d=6', '-pix_fmt', 'yuv420p', path.join(B, 'clips', 'slow.mp4'));
  ff('-f', 'lavfi', '-i', 'color=c=gray:s=160x90:r=30:d=6', '-vf', 'noise=alls=90:allf=t', '-pix_fmt', 'yuv420p', path.join(B, 'clips', 'fast.mp4'));
  run('cut: clips cut on the beats, the most moving on the loud half', /8 cuts[\s\S]*0\.0 s: still\.mp4[\s\S]*8\.0 s: fast\.mp4/, S('beats.mjs'), 'cut', path.join(B, 'short.wav'), path.join(B, 'clips'), '--every', '4', '--out', path.join(B, 'cut.mp4'));
  { const d = Number(spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path.join(B, 'cut.mp4')], { encoding: 'utf8' }).stdout), ok = Math.abs(d - 16) < 0.15; if (!ok) bad++; console.log((ok ? 'ok  ' : 'FAIL') + ` cut: the cut is as long as the song (${d} s)`); }
}
{ // music you can see: per-frame loudness, bands and hits as data; visualiser videos; a falling-notes piano from MIDI; note keys for Blender
  const V = path.join(root, 'viz'); fs.mkdirSync(V, { recursive: true });
  spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'aevalsrc=if(lt(mod(t\\,0.5)\\,0.06)\\,0.9*sin(2*PI*90*t)\\,0.02*sin(2*PI*2000*t)):s=22050:d=4', path.join(V, 'beat.wav')]);
  run('viz: per-frame data with bands and hits', /120 frames at 30 fps, 8 bands, [6-9] hits/, S('viz.mjs'), 'data', path.join(V, 'beat.wav'), '--out', path.join(V, 'energy.json'));
  { let ok = false; try { const d = JSON.parse(fs.readFileSync(path.join(V, 'energy.json'), 'utf8')), on = d.frames[1], off = d.frames[9]; ok = d.frames.length === 120 && on.level > 0.5 && off.level < 0.2 && Math.max(on.bands[0], on.bands[1]) === Math.max(...on.bands) && d.onsets.every(t => Math.abs(t / 0.5 - Math.round(t / 0.5)) < 0.08); } catch {} if (!ok) bad++; console.log((ok ? 'ok  ' : 'FAIL') + ' viz: loud on the beat, quiet between, the low bands carry the kick, hits on the half seconds'); }
  run('viz: a bars visualiser video', /bars visualiser, 360x640/, S('viz.mjs'), 'video', path.join(V, 'beat.wav'), '--size', '360x640', '--out', path.join(V, 'bars.mp4'));
  refuse('viz: an unknown style is refused', /not a style/, S('viz.mjs'), 'video', path.join(V, 'beat.wav'), '--style', 'lasers', '--out', path.join(V, 'x.mp4'));
  fs.writeFileSync(path.join(V, 'tune.json'), JSON.stringify({ tempo: 120, beats: 4, parts: [{ name: 'melody', notes: 'C4 1, E4 1, G4 1, C5 1' }, { name: 'drums', drums: 'k...' }] }));
  spawnSync(process.execPath, [S('compose.mjs'), 'make', path.join(V, 'tune.json'), '--out', path.join(V, 'tune')]);
  run('viz: a falling-notes piano video from MIDI', /4 notes, A#3 to D5/, S('viz.mjs'), 'piano', path.join(V, 'tune', 'score.mid'), '--size', '320x180', '--audio', path.join(V, 'tune', 'score.wav'), '--out', path.join(V, 'piano.mp4'));
  { const d = Number(spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path.join(V, 'piano.mp4')], { encoding: 'utf8' }).stdout), ok = Math.abs(d - 2) < 0.15; if (!ok) bad++; console.log((ok ? 'ok  ' : 'FAIL') + ` viz: the piano video runs as long as its audio (${d} s)`); }
  run('viz: note keys for Blender at the frame rate asked', /5 notes at 24 fps/, S('viz.mjs'), 'keys', path.join(V, 'tune', 'score.mid'), '--out', path.join(V, 'keys.json'));
  { let ok = false; try { const k = JSON.parse(fs.readFileSync(path.join(V, 'keys.json'), 'utf8')).notes, g = k.find(n => n.name === 'G4'), kick = k.find(n => n.name === 'kick'); ok = g.frame_on === 24 && g.frame_off === 36 && kick && kick.frame_on === 0; } catch {} if (!ok) bad++; console.log((ok ? 'ok  ' : 'FAIL') + ' viz: G4 keyed on at frame 24 and off at 36, the kick named'); }
}
{ // sung lyrics: the known words aligned to what a recogniser heard, missing words timed by their neighbours, a line with nothing heard flagged
  const Y = path.join(root, 'lyrics'); fs.mkdirSync(Y, { recursive: true });
  fs.writeFileSync(path.join(Y, 'lyrics.txt'), 'The sun is rising slow\nOver the silver sea\n\n[chorus]\nHold on to me tonight\n');
  const w = (t, s, d = 0.3) => { const f = x => `00:00:${String(Math.floor(x)).padStart(2, '0')},${String(Math.round((x % 1) * 1000)).padStart(3, '0')}`; return { text: ' ' + t, timestamps: { from: f(s), to: f(s + d) } } };
  // heard: "son" for "sun", "is" missed, line 2 heard with an extra word, line 3 never heard (only a hum)
  fs.writeFileSync(path.join(Y, 'heard.json'), JSON.stringify({ transcription: [w('The', 1.0), w('son', 1.4), w('rising', 2.2), w('slow', 2.8, 0.6), w('oh', 4.0), w('Over', 5.0), w('the', 5.5), w('silver', 6.0), w('sea', 6.6, 0.8), w('mm', 9.0)] }));
  run('lyrics: timed to the voice, the unheard line flagged', /3 lines, 14 words: 8 heard, 6 timed by their neighbours[\s\S]*line 3 \("Hold on to me tonight"\): nothing heard/, S('lyrics.mjs'), 'time', path.join(Y, 'lyrics.txt'), '--words', path.join(Y, 'heard.json'), '--out', path.join(Y, 'song.ass'), '--srt', path.join(Y, 'song.srt'));
  { const a = fs.existsSync(path.join(Y, 'song.ass')) ? fs.readFileSync(path.join(Y, 'song.ass'), 'utf8') : '', d = a.split('\n').filter(l => l.startsWith('Dialogue:')), srt = fs.existsSync(path.join(Y, 'song.srt')) ? fs.readFileSync(path.join(Y, 'song.srt'), 'utf8') : '';
    const ok = d.length === 3 && /^Dialogue: 0,0:00:01\.00,/.test(d[0]) && /\\k\d+\}sun/.test(d[0]) && /\\k\d+\}is/.test(d[0]) && /^Dialogue: 0,0:00:05\.00,/.test(d[1]) && !/chorus/.test(a) && /00:00:01,000 --> /.test(srt);
    if (!ok) bad++; console.log((ok ? 'ok  ' : 'FAIL') + ' lyrics: an ASS with a karaoke beat per word from the true lyrics, and an SRT'); }
  refuse('lyrics: no words heard and no recogniser is a plain refusal', /whisper|words/, S('lyrics.mjs'), 'time', path.join(Y, 'lyrics.txt'), '--words', path.join(Y, 'none.json'));
}
{ // music prompt craft: a song prompt with lyrics but no section tags, or one that names an artist, is flagged; a full one passes
  const P = path.join(root, 'musicprompt'); fs.mkdirSync(P, { recursive: true });
  fs.writeFileSync(path.join(P, 'bad.txt'), 'pop song in the style of Taylor Swift, piano\nI walked the road alone\nthe night was cold and long\nI kept your letter close\nand sang our only song\n');
  fs.writeFileSync(path.join(P, 'good.txt'), 'warm indie pop, 120 bpm, piano and soft drums, breathy female voice\n[Verse]\nI walked the road alone\nthe night was cold and long\n[Chorus]\nI kept your letter close\nand sang our only song\n');
  refuse('music prompt: lyrics with no section tags and an artist name are flagged', /section tags[\s\S]*artist[\s\S]*tempo/, S('make.mjs'), '--lint', path.join(P, 'bad.txt'), '--model', 'suno');
  run('music prompt: a full Suno prompt passes', /ok/, S('make.mjs'), '--lint', path.join(P, 'good.txt'), '--model', 'suno');
  run('music prompt: a full ACE-Step prompt passes', /ok/, S('make.mjs'), '--lint', path.join(P, 'good.txt'), '--model', 'acestep');
  fs.writeFileSync(path.join(P, 'nocomma.txt'), 'a warm indie pop song at 120 bpm with piano\n');
  refuse('music prompt: ACE-Step wants comma tags', /comma/, S('make.mjs'), '--lint', path.join(P, 'nocomma.txt'), '--model', 'acestep');
}
{ // music review fixes: each a failing case the fresh review found
  const R = path.join(root, 'music fixes'); fs.mkdirSync(R, { recursive: true }); const ff = (...x) => spawnSync('ffmpeg', ['-v', 'error', '-y', ...x]), T = (t, f) => { let ok = false; try { ok = !!f() } catch {} if (!ok) bad++; console.log((ok ? 'ok  ' : 'FAIL') + ' ' + t) };
  // 1. hear never overwrites a recording with no extension
  ff('-f', 'lavfi', '-i', 'sine=frequency=440:duration=0.6', '-f', 'wav', path.join(R, 'humnoext'));
  spawnSync(process.execPath, [S('compose.mjs'), 'hear', path.join(R, 'humnoext')], { encoding: 'utf8' });
  T('fix: hear keeps a recording with no extension and writes beside it', () => fs.readFileSync(path.join(R, 'humnoext')).toString('latin1', 0, 4) === 'RIFF' && fs.existsSync(path.join(R, 'humnoext.mid')));
  // 2. a silent song is refused, not a hang
  ff('-f', 'lavfi', '-i', 'anullsrc=r=22050:cl=mono', '-t', '5', path.join(R, 'silent.wav'));
  { const q = spawnSync(process.execPath, [S('beats.mjs'), path.join(R, 'silent.wav')], { encoding: 'utf8', timeout: 20000 }); T('fix: beats on a silent song says so instead of hanging', () => q.status && !q.error && /beat/i.test(q.stderr + q.stdout)) }
  // 3 + 4. a tempo change and overlapping notes of one pitch in a hand-made type-0 MIDI
  { const v = n => { const b = [n & 0x7f]; while ((n >>= 7)) b.unshift((n & 0x7f) | 0x80); return b }, ev = [];
    const at = (d, ...b) => ev.push(...v(d), ...b);
    at(0, 0xff, 0x51, 3, 0x07, 0xa1, 0x20);               // 120 bpm
    at(0, 0x90, 60, 90); at(480, 0x80, 60, 0);             // C4 beat 0-1  -> 0-0.5 s
    at(960, 0xff, 0x51, 3, 0x0f, 0x42, 0x40);              // beat 3: 60 bpm
    at(0, 0x90, 64, 90); at(240, 0x90, 64, 90); at(240, 0x80, 64, 0); at(480, 0x80, 64, 0); // two overlapping E4s from beat 3
    at(0, 0xff, 0x2f, 0);
    const trk = Buffer.from(ev), h = Buffer.alloc(14); h.write('MThd'); h.writeUInt32BE(6, 4); h.writeUInt16BE(0, 8); h.writeUInt16BE(1, 10); h.writeUInt16BE(480, 12);
    const th = Buffer.alloc(8); th.write('MTrk'); th.writeUInt32BE(trk.length, 4); fs.writeFileSync(path.join(R, 'tempo.mid'), Buffer.concat([h, th, trk])); }
  spawnSync(process.execPath, [S('viz.mjs'), 'keys', path.join(R, 'tempo.mid'), '--fps', '10', '--out', path.join(R, 'keys.json')]);
  { let k = []; try { k = JSON.parse(fs.readFileSync(path.join(R, 'keys.json'), 'utf8')).notes } catch {}
    const e = k.filter(n => n.name === 'E4');
    T('fix: a tempo change moves the later notes (E4 at 1.5 s, not 3 s)', () => e.length && Math.abs(e[0].start - 1.5) < 0.01 && Math.abs(k.find(n => n.name === 'C4').end - 0.5) < 0.01);
    T('fix: two overlapping notes of one pitch are both kept', () => e.length === 2 && Math.abs(e[1].start - 2.0) < 0.01); }
  // 5. hear names pure tones right
  ff('-f', 'lavfi', '-i', 'sine=frequency=164.81:duration=0.5', '-f', 'lavfi', '-i', 'sine=frequency=174.61:duration=0.5', '-f', 'lavfi', '-i', 'sine=frequency=329.63:duration=0.5', '-filter_complex', '[0][1][2]concat=n=3:v=0:a=1', path.join(R, 'tones.wav'));
  { const q = spawnSync(process.execPath, [S('compose.mjs'), 'hear', path.join(R, 'tones.wav')], { encoding: 'utf8' }); T('fix: hear names E3 F3 E4', () => /3 notes: E3 F3 E4/.test(q.stdout)) }
  // 6. the beat tempo is exact enough, and a cut adds up to the song
  ff('-f', 'lavfi', '-i', 'aevalsrc=if(lt(mod(t\\,60/128)\\,0.05)\\,0.9*sin(2*PI*90*t)\\,0):s=22050:d=40', path.join(R, 'click128.wav'));
  { const q = spawnSync(process.execPath, [S('beats.mjs'), path.join(R, 'click128.wav')], { encoding: 'utf8' }), b = Number((/([\d.]+) bpm/.exec(q.stdout) || [])[1]); T(`fix: a 128 bpm click reads 128 (${b})`, () => Math.abs(b - 128) < 0.3) }
  fs.mkdirSync(path.join(R, 'clips'), { recursive: true }); ff('-f', 'lavfi', '-i', 'testsrc2=s=96x54:r=30:d=4', '-pix_fmt', 'yuv420p', path.join(R, 'clips', 'a.mp4'));
  spawnSync(process.execPath, [S('beats.mjs'), 'cut', path.join(R, 'click128.wav'), path.join(R, 'clips'), '--every', '1', '--out', path.join(R, 'cut.mp4')], { encoding: 'utf8' });
  { const d = Number(spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=duration', '-of', 'csv=p=0', path.join(R, 'cut.mp4')], { encoding: 'utf8' }).stdout); T(`fix: the cut's picture is as long as the song (${d} s)`, () => Math.abs(d - 40) < 0.05) }
  // 7. data on a long file with many bands does not overflow
  ff('-f', 'lavfi', '-i', 'sine=frequency=200:duration=90', path.join(R, 'long.wav'));
  { const q = spawnSync(process.execPath, [S('viz.mjs'), 'data', path.join(R, 'long.wav'), '--bands', '64', '--out', path.join(R, 'long.json')], { encoding: 'utf8' }); T('fix: viz data on 90 s with 64 bands', () => !q.status && /2700 frames/.test(q.stdout)) }
  // 8. a music engine that writes nothing is refused, even when an old take is lying there
  fs.mkdirSync(path.join(R, 'stale'), { recursive: true }); fs.copyFileSync(path.join(R, 'tones.wav'), path.join(R, 'stale', 'take1.wav'));
  { const env = { ...process.env, ODYSSEUS_MUSIC_CMD: JSON.stringify([process.execPath, '-e', '']) }, q = spawnSync(process.execPath, [S('music.mjs'), 'make', '--prompt', 'x', '--seconds', '2', '--takes', '1', '--out', path.join(R, 'stale')], { encoding: 'utf8', env }); T('fix: an engine that writes nothing is not passed off as a take', () => q.status && /made no file/.test(q.stderr + q.stdout)) }
  // 9. the music lint reads only the style line for artists, any case; wider genres
  const lintM = (txt, m) => { const f = path.join(R, 'p' + Math.random().toString(36).slice(2) + '.txt'); fs.writeFileSync(f, txt); return spawnSync(process.execPath, [S('make.mjs'), '--lint', f, '--model', m], { encoding: 'utf8' }) };
  T('fix: a lyric with "like I\'m" is not an artist', () => !lintM('soft acoustic folk, 90 bpm, guitar and voice\n[Verse]\nYou hold me like I\'m made of glass\nand I hold on\n[Chorus]\nhold on\n', 'suno').status);
  T('fix: "in the style of taylor swift" in lower case is flagged', () => /artist/.test(lintM('pop in the style of taylor swift, 120 bpm, piano\n', 'suno').stdout));
  T('fix: dubstep is a genre', () => !lintM('dubstep, 140 bpm\n', 'acestep').status);
  // 10. a lyric word not heard before the first heard word sits just before it, not across the intro
  fs.writeFileSync(path.join(R, 'l.txt'), 'Hello darkness my old friend\n');
  const wd = (t, s) => ({ text: ' ' + t, timestamps: { from: `00:00:${String(Math.floor(s)).padStart(2, '0')},000`, to: `00:00:${String(Math.floor(s)).padStart(2, '0')},400` } });
  fs.writeFileSync(path.join(R, 'h.json'), JSON.stringify({ transcription: [wd('darkness', 30), wd('my', 31), wd('old', 32), wd('friend', 33)] }));
  spawnSync(process.execPath, [S('lyrics.mjs'), 'time', path.join(R, 'l.txt'), '--words', path.join(R, 'h.json'), '--out', path.join(R, 'l.ass')], { encoding: 'utf8' });
  T('fix: an unheard first word sits just before the first heard one', () => /^Dialogue: 0,0:00:29\.\d\d,/m.test(fs.readFileSync(path.join(R, 'l.ass'), 'utf8')));
}
{ // 3.67.0: a skill folder reached through a link (a home folder moved to another drive, a symlinked ~/.claude) must still talk.
  // A start check that compared the path as typed with the real path made toolbox, captions, edit and ways exit silently there.
  const linked = path.join(root, 'linked odysseus'), L = f => path.join(linked, 'scripts', f);
  let made = true; try { fs.symlinkSync(skill, linked, process.platform === 'win32' ? 'junction' : 'dir') } catch { made = false }
  if (made) {
    // the picker needs Node 22.5 (node:sqlite); on older Node it must still speak, with its plain refusal, not exit silently
    const [nmaj, nmin] = process.versions.node.split('.').map(Number);
    if (nmaj > 22 || (nmaj === 22 && nmin >= 5)) run('through a linked folder: the tool picker talks', /One skill per department|What a professional decides/, L('toolbox.mjs'), 'pick', 'a stick figure short');
    else refuse('through a linked folder: the tool picker talks (its Node refusal)', /needs Node 22.5/, L('toolbox.mjs'), 'pick', 'a stick figure short');
    run('through a linked folder: captions talk', /captions\.mjs|style/i, L('captions.mjs'), '--styles');
    run('through a linked folder: the editor talks', /./, L('edit.mjs'), '--list');
    run('through a linked folder: ways talks', /./, L('ways.mjs'));
  } else console.log('skip  linked folder (this system will not make a link)');
  // and no script may bring the bug back: a start check has to compare real paths
  const unresolved = fs.readdirSync(path.join(skill, 'scripts')).filter(f => /\.m?js$/.test(f)).filter(f => fs.readFileSync(S(f), 'utf8').split('\n').some(l => /path\.resolve\(process\.argv\[1\]\)/.test(l) && /import\.meta\.url/.test(l) && !/realpathSync/.test(l)));
  if (unresolved.length) bad++; console.log((unresolved.length ? 'FAIL' : 'ok  ') + ' every start check compares real paths' + (unresolved.length ? ': ' + unresolved.join(', ') : ''));
  if (made) fs.rmSync(linked, { recursive: false, force: true });
}
fs.rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
