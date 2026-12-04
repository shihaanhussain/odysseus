// node tools/harness-test.mjs [--offline yes] : copies the skill alone to a folder with a space in its name and makes one of everything, as any assistant would
import { spawnSync } from 'child_process'; import { createRequire } from 'module'; import fs from 'fs'; import os from 'os'; import path from 'path';
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'any harness ')), skill = path.join(root, 'style-prompts'), S = f => path.join(skill, 'scripts', f);
fs.cpSync(new URL('../plugin/skills/style-prompts', import.meta.url), skill, { recursive: true });
let bad = 0;
const run = (name, want, ...a) => { const q = spawnSync(process.execPath, a, { cwd: root, encoding: 'utf8', timeout: 240000 }), t = q.stdout + q.stderr, ok = q.status === 0 && want.test(t); if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', name, ok ? '' : '\n' + t.slice(-800)) };
const refuse = (name, want, ...a) => { const q = spawnSync(process.execPath, a, { cwd: root, encoding: 'utf8', timeout: 60000 }), t = q.stdout + q.stderr, ok = q.status !== 0 && want.test(t) && !/\n\s+at /.test(t); if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', name, ok ? '' : '\n' + t.slice(-800)) };
run('doctor', /MP4 films: yes/, S('doctor.mjs'));
run('search', /warli/i, S('find.mjs'), 'warli');
run('misspelt search', /clay/i, S('find.mjs'), 'claymaton');
run('prompt', /NEGATIVE/, S('find.mjs'), '--prompt', 'warli', '--subject', 'a "quoted" lighthouse & the sea');
run('mix', /NEGATIVE/, S('find.mjs'), '--prompt', 'warli', '--mix', 'film-noir', '--subject', 'a market');
run('plan', /Accept it only/i, S('find.mjs'), '--video', 'stick-figure', '--subject', 'why the sky is blue', '--seconds', '30', '--shape', '9:16');
run('drawn film page', /wrote/, S('film.mjs'), 'warli', 'a film', '--draw', 'yes', '--seconds', '2');
run('still sheet', /wrote/, S('render.mjs'), 'a film/film.html', 'sheet.jpg', '--still', '0.5,1', '--shape', '640x360');
run('film', /wrote/, S('render.mjs'), 'a film/film.html', 'p.mp4', '--fps', '12', '--shape', '640x360');
run('sound', /wrote/, S('sound.mjs'), 'a film/film.html', 's.wav');
run('finish', /wrote/, S('finish.mjs'), 'p.mp4', 'o.mp4', '--style', 'warli', '--audio', 's.wav', '--keepmotion', 'yes');
run('review', /sound: yes/, S('review.mjs'), 'o.mp4');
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
if ((() => { try { createRequire(path.join(os.homedir(), '.style-bible', 'x.js'))('@napi-rs/canvas'); return true } catch { return false } })()) {
  process.env.FILM_ENGINE = 'canvas';
  run('no-browser doctor', /kit\.js \(2D\)/, S('doctor.mjs'));
  run('no-browser film', /wrote/, S('render.mjs'), path.join(skill, 'examples', 'watercolor.html'), 'c.mp4', '--fps', '12', '--shape', '640x360');
  run('no-browser sound', /wrote/, S('sound.mjs'), path.join(skill, 'examples', 'watercolor.html'), 'c.wav');
  refuse('no-browser WebGL page is refused in plain words', /WebGL/, S('render.mjs'), 'a film/film.html', 'c.jpg', '--still', '1');
  delete process.env.FILM_ENGINE;
} else console.log('skip no-browser renderer: npm install --prefix ~/.style-bible @napi-rs/canvas');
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
  run('gate approve', /approved/, S('agents.mjs'), 'gate', 'purpose', d, '--approve');
  run('next agent after approval', /idea .ideas. works next/, S('agents.mjs'), 'run', d); }
refuse('unknown style is refused in plain words', /Find a style|no style/i, S('film.mjs'), 'not-a-style', 'x');
refuse('unknown style prompt is refused', /./, S('find.mjs'), '--prompt', 'not-a-style', '--subject', 'x');
refuse('missing picture is refused in plain words', /not found|no file|cannot find/i, S('film.mjs'), 'warli', 'y', '--still', 'gone.png');
refuse('missing film page is refused in plain words', /not found|no file|cannot find/i, S('render.mjs'), 'gone.html', 'z.mp4');
refuse('missing clip is refused in plain words', /./, S('finish.mjs'), 'gone.mp4', 'z.mp4', '--style', 'warli');
refuse('missing film to review is refused in plain words', /not found|no file|cannot find/i, S('review.mjs'), 'gone.mp4');
fs.rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
