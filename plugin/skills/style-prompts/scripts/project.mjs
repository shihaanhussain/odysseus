#!/usr/bin/env node
// One folder per video, the 17 stages tracked, and the next step with its command. See guides/lifecycle.md.
//   node scripts/project.mjs new "The molasses flood" [--for shorts] [--seconds 60] [--post 2026-12-20] [--level first|good|pro] [--in <parent folder>]
//   node scripts/project.mjs status [folder]          every stage: done, started or to do, read from the files
//   node scripts/project.mjs next [folder]            the next stage, what it needs and the commands
//   node scripts/project.mjs done <stage> [folder]    mark a stage done by hand (stages with no file to read: light, publish, promote, measure)
//   node scripts/project.mjs undo <stage> [folder]
//   node scripts/project.mjs log [folder] --views 12000 --ctr 6.1 --retention 54 [--note "..."]   record results (stage 16)
// Stage names: purpose idea research plan script board look camera light make edit sound finish package publish promote measure
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url)), root = path.join(here, '..');
const argv = process.argv.slice(2), o = {}, pos = [];
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) o[argv[i].slice(2)] = argv[i + 1] === undefined || argv[i + 1].startsWith('--') ? true : argv[++i]; else pos.push(argv[i]);
const [cmd, ...rest] = pos;
const rel = p => { const r = path.relative(process.cwd(), p) || '.'; return /\s/.test(r) ? `"${r}"` : r; };
const S = n => `node ${rel(path.join(here, n))}`;
const run = (n, args) => spawnSync(process.execPath, [path.join(here, n), ...args], { encoding: 'utf8' });
const exists = (d, f) => fs.existsSync(path.join(d, f));
const read = (d, f) => exists(d, f) ? fs.readFileSync(path.join(d, f), 'utf8') : '';
const files = (d, sub, re = /./) => { const p = path.join(d, sub); return fs.existsSync(p) ? fs.readdirSync(p).filter(f => !f.startsWith('.') && re.test(f) &&fs.statSync(path.join(p, f)).isFile()) : []; };
const body = (d, f) => read(d, f).split(/\r?\n/).filter(l => l.trim() && !l.trim().startsWith('#'));
const MEDIA = /\.(mp4|mov|webm|mkv|png|jpe?g|webp|html)$/i, AUDIO = /\.(wav|mp3|m4a|aac|flac|ogg)$/i, VIDEO = /\.(mp4|mov|webm|mkv)$/i;

function field(brief, k) {
  const m = brief.replace(/<!--[\s\S]*?-->/g, '').match(new RegExp(`\\*\\*${k}:\\*\\*([^\\n]*)`));
  const v = m ? m[1].trim() : '';
  return /^_*$/.test(v) ? '' : v;
}

// ---- the stages: [key, title, guide, check(dir) -> {state, note}, commands]
const STAGES = [
  ['purpose', 'What is it for', 'guides/lifecycle.md (stage 0)', d => { const b = read(d, 'brief.md'), n = ['Who', 'Where', 'After watching they will', 'Length and shape', 'What we already have'].filter(k => field(b, k)).length; return n === 5 ? ['done'] : n ? ['started', `${n} of 5 answers in brief.md`] : ['todo', 'answer who, where, what they will do, length, what you have, in brief.md']; }, d => [`edit ${rel(path.join(d, 'brief.md'))}: the first sentence and the first five lines`]],
  ['idea', 'Idea', 'guides/idea.md', d => { const b = read(d, 'brief.md'), n = ['The idea in one sentence', 'The promise', 'Three titles'].filter(k => field(b, k)).length; const il = body(d, 'ideas.txt').length; return n === 3 ? ['done'] : n || il > 1 ? ['started', `${n} of 3 idea lines in brief.md`] : ['todo']; }, d => [`${S('ideas.mjs')} --angles "${JSON.parse(read(d, 'project.json') || '{}').title || 'topic'}"`, `${S('ideas.mjs')} --score ${rel(path.join(d, 'ideas.txt'))}`]],
  ['research', 'Research', 'guides/research.md', d => { if (!exists(d, 'facts.md')) return ['todo']; const r = run('facts.mjs', ['--check', path.join(d, 'facts.md')]); return r.status === 0 ? ['done'] : r.status === 2 ? ['started', (r.stdout.match(/^\d+ claims, \d+ with no problems/m) || ['claims need sources'])[0]] : ['todo', 'no claims in facts.md yet']; }, d => [`${S('facts.mjs')} --check ${rel(path.join(d, 'facts.md'))}`]],
  ['plan', 'Plan', 'guides/plan.md', d => { const r = run('brief.mjs', ['--check', path.join(d, 'brief.md')]); const br = read(d, 'brief.md'), b = exists(d, 'budget.txt'), pf = ['Way of making', 'Budget', 'Test first', 'Backup', 'Post date'].filter(k => field(br, k)).length; return r.status === 0 && b ? ['done'] : r.status === 0 ? ['started', 'budget.txt missing'] : pf ? ['started', (r.stdout.match(/^\d+ of \d+ lines answered/m) || [''])[0] + '; brief.mjs --check lists what is left'] : ['todo']; }, d => [`${S('brief.mjs')} --check ${rel(path.join(d, 'brief.md'))}`, `${S('brief.mjs')} --budget ${rel(path.join(d, 'budget.txt'))}`, scheduleCmd(d)]],
  ['script', 'Script', 'guides/script.md', d => { const t = body(d, 'script.txt'); if (t.length < 3) return ['todo']; if (exists(d, 'facts.md')) { const r = run('facts.mjs', ['--script', path.join(d, 'script.txt'), '--facts', path.join(d, 'facts.md')]); if (r.status === 2) return ['started', (r.stdout.match(/^\d+ things in the script are not on the fact sheet/m) || ['facts to check'])[0]]; } return ['done']; }, d => [`${S('script.mjs')} --help`, `${S('facts.mjs')} --script ${rel(path.join(d, 'script.txt'))} --facts ${rel(path.join(d, 'facts.md'))}`]],
  ['board', 'Storyboard', 'guides/storyboard.md', d => exists(d, 'board/shots.md') ? ['done'] : ['todo'], d => [`${S('board.mjs')} ${rel(path.join(d, 'script.txt'))} ${rel(path.join(d, 'board'))} --shape ${proj(d).shape}`]],
  ['look', 'Look', 'guides/no-slop.md and find.mjs', d => { const v = field(read(d, 'brief.md'), 'Look'); if (!v) return ['todo']; const slug = (v.match(/[a-z0-9]+(?:-[a-z0-9]+)+|[a-z0-9]{4,}/) || [''])[0]; const ok = JSON.parse(fs.readFileSync(path.join(root, 'styles.json'), 'utf8')).some(x => x.slug === slug); return ok ? ['done'] : ['started', `"${v.slice(0, 40)}" has no style slug from the library`]; }, () => [`${S('find.mjs')} "words for the look"`, `${S('rank.mjs')} --idea "the idea" --for shorts --goal explain`]],
  ['camera', 'Camera', 'guides/camera.md', d => { if (!body(d, 'script.txt').some(l => /SHOT:/i.test(l))) return ['todo', 'add SHOT: lines to script.txt']; const r = run('camera.mjs', ['--check', path.join(d, 'script.txt')]); return r.status === 0 ? ['done'] : ['started', 'camera checks to read']; }, d => [`${S('camera.mjs')} --check ${rel(path.join(d, 'script.txt'))}`]],
  ['light', 'Light', 'guides/lighting.md', () => ['manual'], d => [`write a light card per scene (guides/lighting.md), then: ${S('project.mjs')} done light ${rel(d)}`]],
  ['make', 'Make', 'guides/shooting.md, guides/ai-video.md', d => { const n = files(d, 'make', MEDIA).length; return n ? ['started', `${n} files in make/; mark done when every shot exists`] : ['todo']; }, d => [`${S('make.mjs')} --shoot ${rel(path.join(d, 'script.txt'))} --out ${rel(path.join(d, 'shoot.md'))}`, `${S('make.mjs')} --video ${rel(path.join(d, 'script.txt'))} --style <slug> --shape ${proj(d).shape} --out ${rel(path.join(d, 'prompts.md'))}`]],
  ['edit', 'Edit', 'guides/editing.md', d => files(d, 'edit', /./).length ? ['started', 'mark done when the picture is locked'] : ['todo'], () => [`${S('edit.mjs')} --list`]],
  ['sound', 'Sound', 'guides/sound.md', d => files(d, 'sound', AUDIO).length ? ['started', 'mark done when the mix passes mix.mjs --check'] : ['todo'], d => [`${S('mix.mjs')} --voice voice.wav --music music.mp3 ${rel(path.join(d, 'sound', 'mix.wav'))} --for ${proj(d).for}`]],
  ['finish', 'Finish', 'guides/colour.md, guides/captions.md', d => files(d, 'out', VIDEO).length ? ['done'] : ['todo'], d => [`${S('grade.mjs')} --check film.mp4`, `${S('export.mjs')} film.mp4 ${rel(path.join(d, 'out'))} --for ${proj(d).for}`]],
  ['package', 'Package', 'guides/publishing.md', d => files(d, 'out', /thumb|cover/i).length ? ['done'] : ['todo'], d => [`${S('thumb.mjs')} --pic frame.jpg --text "..." --look yellow-box ${rel(path.join(d, 'out', 'thumb'))}`, `${S('publish.mjs')} --plan --for ${proj(d).for}`]],
  ['publish', 'Publish', 'guides/publishing.md', () => ['manual'], d => [`${S('publish.mjs')} --plan --for ${proj(d).for}`, `then: ${S('project.mjs')} done publish ${rel(d)}`]],
  ['promote', 'Promote', 'guides/promote.md', () => ['manual'], d => [`${S('promote.mjs')} --plan ${rel(d)}`, `${S('promote.mjs')} --cuts ${rel(path.join(d, 'script.txt'))}   (long videos: the moments for cut-downs)`, `${S('project.mjs')} done promote ${rel(d)}`]],
  ['measure', 'Measure and learn', 'guides/measure.md', d => proj(d).results?.length ? ['done'] : ['manual'], d => [`${S('project.mjs')} log ${rel(d)} --views <n> --ctr <percent> --retention <percent> --note "what you learned"`, `${S('measure.mjs')} --read <your Studio export>.csv   and   --retention <curve>.csv --script ${rel(path.join(d, 'script.txt'))}`]],
];
const KEYS = STAGES.map(s => s[0]);
const proj = d => ({ for: 'shorts', shape: '9:16', ...JSON.parse(read(d, 'project.json') || '{}') });
function scheduleCmd(d) { const p = proj(d); return `${S('brief.mjs')} --schedule --post ${p.post || 'YYYY-MM-DD'} --for ${p.for} --seconds ${p.seconds || 60} --level ${p.level || 'first'}`; }

function find(dir) {
  let d = path.resolve(dir || '.');
  for (let i = 0; i < 4; i++) { if (fs.existsSync(path.join(d, 'project.json'))) return d; const up = path.dirname(d); if (up === d) break; d = up; }
  console.error(`No project.json in ${path.resolve(dir || '.')}. Start one: ${S('project.mjs')} new "title"`); process.exit(1);
}
function states(d) {
  const p = proj(d), marks = p.done || {};
  return STAGES.map(([k, title, guide, check, cmds]) => {
    let [state, note] = check(d);
    if (marks[k]) { state = 'done'; note = 'marked by hand'; }
    if (state === 'manual') state = 'todo';
    return { k, title, guide, state, note, cmds: cmds(d) };
  });
}

// ---- new
if (cmd === 'new') {
  const title = rest.join(' ').trim();
  if (!title) { console.error(`${S('project.mjs')} new "title" [--for shorts] [--post YYYY-MM-DD]`); process.exit(1); }
  const plat = String(o.for || 'shorts').toLowerCase(), long = /youtube|long/.test(plat) && !/short/.test(plat);
  const date = o.post && o.post !== true ? String(o.post) : new Date().toISOString().slice(0, 10);
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50);
  const d = path.resolve(o.in && o.in !== true ? o.in : '.', `${date}-${slug}`);
  if (fs.existsSync(d) && fs.readdirSync(d).length) { console.error(`${d} already exists and is not empty.`); process.exit(1); }
  for (const sub of ['board', 'assets', 'make', 'edit', 'sound', 'out']) fs.mkdirSync(path.join(d, sub), { recursive: true });
  const p = { title, for: plat, shape: long ? '16:9' : (plat === 'square' ? '1:1' : '9:16'), seconds: +(o.seconds || (long ? 600 : 60)), post: o.post && o.post !== true ? String(o.post) : '', level: String(o.level || 'first'), created: new Date().toISOString().slice(0, 10), done: {}, results: [] };
  fs.writeFileSync(path.join(d, 'project.json'), JSON.stringify(p, null, 2) + '\n');
  run('brief.mjs', ['--brief', path.join(d, 'brief.md')]);
  fs.writeFileSync(path.join(d, 'brief.md'), read(d, 'brief.md').replace('# Brief: ______', `# Brief: ${title}`));
  run('facts.mjs', ['--sheet', title, path.join(d, 'facts.md')]);
  fs.writeFileSync(path.join(d, 'budget.txt'), run('brief.mjs', ['--budget', 'new']).stdout);
  fs.writeFileSync(path.join(d, 'ideas.txt'), `# One idea per line. Score each 1-5:  idea | click 4 | make 3 | edge 5\n${title}\n`);
  fs.writeFileSync(path.join(d, 'script.txt'), `# One shot per block. See guides/script.md and guides/storyboard.md.\n# [0:00] SEE: what we see  SHOT: MS, eye level, still  AT: place  WHO: person\n# HEAR: the words\n`);
  fs.writeFileSync(path.join(d, 'README.md'), `# ${title}\n\n${p.for}, ${p.shape}, about ${p.seconds} seconds${p.post ? ', post ' + p.post : ''}.\n\nWhere things are: brief.md (the plan page), ideas.txt, facts.md (sources), budget.txt, script.txt (the board script), board/ (shot list, boards, animatic), assets/ (pictures, footage, music: licences in facts.md), make/ (shots, named shot01_v01), edit/, sound/, out/ (exports, thumbnails, captions).\n\nWhat to do next: ${S('project.mjs')} next ${rel(d)}\n`);
  console.log(`Made ${d}\n\nNext: ${S('project.mjs')} next ${rel(d)}`);
  process.exit(0);
}

// ---- done / undo
if (cmd === 'done' || cmd === 'undo') {
  const k = rest[0]; if (!KEYS.includes(k)) { console.error('Stages: ' + KEYS.join(' ')); process.exit(1); }
  const d = find(rest[1]), p = JSON.parse(read(d, 'project.json'));
  p.done = p.done || {}; if (cmd === 'done') p.done[k] = new Date().toISOString().slice(0, 10); else delete p.done[k];
  fs.writeFileSync(path.join(d, 'project.json'), JSON.stringify(p, null, 2) + '\n');
  console.log(`${k}: ${cmd === 'done' ? 'done' : 'not done'}.`); process.exit(0);
}

// ---- log results
if (cmd === 'log') {
  const d = find(rest[0]), p = JSON.parse(read(d, 'project.json'));
  const r = { date: new Date().toISOString().slice(0, 10) };
  for (const k of ['views', 'ctr', 'retention', 'likes', 'comments', 'shares', 'subs', 'watch']) if (o[k] !== undefined && o[k] !== true) r[k] = +String(o[k]).replace(/[,%]/g, '');
  if (o.note && o.note !== true) r.note = String(o.note);
  if (Object.keys(r).length < 2) { console.error('Add numbers, e.g. --views 12000 --ctr 6.1 --retention 54 --note "the hook worked"'); process.exit(1); }
  p.results = [...(p.results || []), r];
  fs.writeFileSync(path.join(d, 'project.json'), JSON.stringify(p, null, 2) + '\n');
  console.log(`Logged ${JSON.stringify(r)}. ${p.results.length} result${p.results.length > 1 ? 's' : ''} for this video.`); process.exit(0);
}

// ---- status / next
if (cmd === 'status' || cmd === 'next' || !cmd) {
  const d = find(cmd ? rest[0] : undefined), p = proj(d), st = states(d);
  const next = st.find(s => s.state !== 'done');
  if (cmd === 'next') {
    if (!next) { console.log(`Every stage is done for "${p.title}". Log the results again after a week and a month, then start the next video.`); process.exit(0); }
    const i = st.indexOf(next);
    console.log(`Next for "${p.title}": stage ${i} ${next.title}${next.note ? ` (${next.note})` : ''}\nRead: ${next.guide}\n\n${next.cmds.map(c => '  ' + c).join('\n')}\n\nThen: ${S('project.mjs')} status ${rel(d)}`);
    process.exit(0);
  }
  const mark = { done: 'done   ', started: 'started', todo: 'to do  ' };
  console.log(`${p.title} · ${p.for} ${p.shape} · ${p.seconds} s${p.post ? ' · post ' + p.post : ''}\n`);
  st.forEach((s, i) => console.log(`${String(i).padStart(2)}  ${mark[s.state]}  ${s.title.padEnd(18)} ${s.note || ''}`));
  const n = st.filter(s => s.state === 'done').length;
  console.log(`\n${n} of ${st.length} stages done.${next ? ` Next: ${next.title}. Run ${S('project.mjs')} next ${rel(d)}` : ''}`);
  if (p.results?.length) { const r = p.results[p.results.length - 1]; console.log(`Last result (${r.date}): ${Object.entries(r).filter(([k]) => k !== 'date').map(([k, v]) => k + ' ' + v).join(', ')}`); }
  process.exit(0);
}

console.error(`Unknown command "${cmd}". Commands: new, status, next, done, undo, log`); process.exit(1);
