// node tools/harness-test.mjs [--offline yes] : copies the skill alone to a folder with a space in its name and makes one of everything, as any assistant would
import { spawnSync } from 'child_process'; import { createRequire } from 'module'; import fs from 'fs'; import os from 'os'; import path from 'path';
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'any harness ')), skill = path.join(root, 'odysseus'), S = f => path.join(skill, 'scripts', f);
fs.cpSync(new URL('../plugin/skills/odysseus', import.meta.url), skill, { recursive: true });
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
run('frame check', /\d+ frames, \d+ cuts, \d+ flags/, S('frames.mjs'), 'o.mp4', '--sheet', 'flags.jpg');
fs.mkdirSync(path.join(root, 'light one'), { recursive: true }); fs.writeFileSync(path.join(root, 'light one', 'script.txt'), 'Bridges rarely fall.\nOne small crack does it.\n');
run('light mode', /Done:[\s\S]*captions: (bold|not burned in)[\s\S]*Package: title\.txt/, S('light.mjs'), 'light one', '--style', 'warli', '--voice', 'none', '--shape', '1:1');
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
  run('department sheet', /3 roles/, S('agents.mjs'), 'department', 'purpose', d);
  { const f = path.join(d, 'departments', 'purpose.md'); fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace(/^Done: $/gm, 'Done: checked against brief.md')); }
  run('hand-in goes to the watchdog', /Handed to the watchdog/, S('agents.mjs'), 'gate', 'purpose', d);
  fs.appendFileSync(path.join(d, 'watchdog', 'purpose.md'), '\n## Notes\nWho: specific. Length: honest.\n');
  run('watchdog verdict', /approved purpose/, S('watchdog.mjs'), 'verdict', 'purpose', d, '--approve');
  run('gate approve', /approved/, S('agents.mjs'), 'gate', 'purpose', d, '--approve');
  run('next agent after approval', /idea .ideas. works next/, S('agents.mjs'), 'run', d);
  // 3.0.0: the intake, and the four stages most makers skip
  run('intake questions with links', /better than the rest[\s\S]*Not sure\? https:/, S('project.mjs'), 'questions');
  run('intake answers fill the brief', /Made /, S('project.mjs'), 'new', 'intake test', '--in', v, '--who', 'night drivers', '--will', 'check their tyres', '--have', 'my voice', '--earns', 'yes', '--post', '2027-02-01');
  const it = path.join(v, '2027-02-01-intake-test');
  run('stage 0 done from the answers', / 0 {2}done {5}What is it for[\s\S]*of 21 stages/, S('project.mjs'), 'status', it);
  fs.writeFileSync(path.join(it, 'rights.md'), '| Asset | Kind | Source | Licence | Proof | Credit |\n|---|---|---|---|---|---|\n| song.mp3 | music | a video | no copyright intended | - | - |\n| pic.jpg | image | Commons | CC BY-NC 4.0 | link | x |\n\n**AI made or changed something that looks real:** no\n\n**Paid promotion, free product or affiliate links:** no\n');
  refuse('rights check catches a bad licence and NC with money', /not a permission[\s\S]*forbids commercial use/, S('rights.mjs'), '--check', path.join(it, 'rights.md'), '--money', 'yes');
  run('rights labels per platform', /paid promotion/i, S('rights.mjs'), '--disclose', '--for', 'tiktok');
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
fs.rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
