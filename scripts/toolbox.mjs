#!/usr/bin/env node
// The toolbox: every skill installed on this machine, sorted into film departments, so one front door picks the right
// one for each job instead of the maker remembering hundreds. No credits, nothing posted. Results live in the brain.
//   node scripts/toolbox.mjs scan                       read every installed skill (run again after installing more)
//   node scripts/toolbox.mjs refresh                    scan, say what is new or updated, which facts are due, and where to look for new free tools
//   node scripts/toolbox.mjs how <skill>                how to use one: its steps and commands, in its own words
//   node scripts/toolbox.mjs list [department]          what you have, by department
//   node scripts/toolbox.mjs overlap                    departments where several skills do the same job, and which to keep using
//   node scripts/toolbox.mjs pick "<the job, a creator, a link's words>"
//        a skill made for that exact creator or format comes first; then one skill per department, best first
//   node scripts/toolbox.mjs layers "<the job>"         what a professional decides in each department that a beginner would not know to ask, and the free command that shows it
//   node scripts/toolbox.mjs used <skill> loved|rejected ["why"]     teaches the picker which skills give work you like
//   node scripts/toolbox.mjs tip <link or text> [--claim "what it says to use or do"]
//        a tip from a creator: is it already installed, already in the guides, new (a lesson to approve) or hype
//   node scripts/toolbox.mjs vet <folder | owner/name | link>   before recommending or installing a skill, plugin or MCP: the never-use list, then a static scan (vet.mjs)
//   node scripts/toolbox.mjs awesome                    new entries in the awesome-claude-code list's creative media and orchestration
//        sections since the last look, each with its vet and tip commands (refresh runs it too)
//   node scripts/toolbox.mjs test
// Extra skill folders: TOOLBOX_PATHS (separated by ; on Windows, : elsewhere).
import './oops.js'; // plain-English errors
import { spawnSync } from 'node:child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
const GUIDES = path.join(here, '..', 'guides');

// department: words that place a skill there, what a pro decides there, the free command or guide that shows it
export const DEPTS = {
  idea: { w: 'idea ideas niche outlier outliers topic trend trending viral title titles angle series', pro: 'Pros score an idea on click, make and edge before writing a word; most videos fail at the idea, not the edit.', show: 'node scripts/ideas.mjs --angles "<topic>"', guide: 'idea.md' },
  research: { w: 'research facts fact source sources citation verify deep-research', pro: 'Every claim has a source; a claim without one is cut, not softened.', show: 'node scripts/facts.mjs --check facts.md', guide: 'research.md' },
  script: { w: 'script scripts hook hooks story storytelling narration narrator writing write copy words voiceover arc', pro: 'The words are counted: a hook in the first seconds, something new every 10-15 seconds, and only as many words as each beat can hold.', show: 'node scripts/script.mjs --method modern-arc --seconds 60', guide: 'script.md' },
  storyboard: { w: 'storyboard board boards shot-list shotlist frames keyframe keyframes', pro: 'Every shot is drawn before anything is made, so problems cost a sketch, not a render.', show: 'node scripts/board.mjs (see guides/storyboard.md)', guide: 'storyboard.md' },
  direction: { w: 'direct director directing direction directed cinematic shot-director film films treatment', pro: 'Direction gives each shot one job tied to a word of the voice; the same subject with and without it looks like two different channels.', show: 'node scripts/find.mjs --video <style> --subject "..."   then the same with --director <id>', guide: 'direction.md' },
  look: { w: 'style styles look looks aesthetic art illustration illustrated design painting painted cartoon anime collage paper minimal graphics', pro: 'One look, held in every shot: medium, line, palette and light all from the same rule.', show: 'node scripts/find.mjs "<mood, medium, era>"', guide: 'no-slop.md' },
  camera: { w: 'camera lens framing angle angles shot shots composition', pro: 'Each shot size, angle, lens and move is chosen for a feeling, not for variety.', show: 'node scripts/camera.mjs --pick list', guide: 'camera.md' },
  light: { w: 'light lighting relight', pro: 'One light logic per scene: where the key is, how hard, and how dark the shadows go.', show: 'guides/lighting.md', guide: 'lighting.md' },
  make: { w: 'video generate generation model models animate animation animated 3d blender three.js render motion manim remotion hyperframes character characters avatar', pro: 'The way of making is picked by budget and look: code is free and exact, a video model costs credits and drifts.', show: 'guides/ai-video.md and guides/models.md', guide: 'ai-video.md' },
  edit: { w: 'edit editing editor cut cuts cutting pacing pace b-roll broll timeline silences silence mistakes clips', pro: 'The cut follows the voice: cuts land on stressed words, dead air goes, and the pace changes on purpose.', show: 'node scripts/edit.mjs --for shorts --goal explain', guide: 'editing.md' },
  sound: { w: 'sound audio music voice voices sfx effects mix mixing speech tts loudness', pro: 'The mix is measured: voice on top, music ducked under it, effects on the hits, loudness to the platform.', show: 'node scripts/mix.mjs --check film.mp4', guide: 'sound.md' },
  captions: { w: 'caption captions subtitle subtitles subs kinetic typography text', pro: 'Captions are read, not decoration: words a second, line length and safe areas are checked.', show: 'node scripts/captions.mjs --demo demo.jpg', guide: 'captions.md' },
  finish: { w: 'colour color grade grading lut vfx effect effects finish upscale', pro: 'The grade and effects serve the look; a filter on top is the tell of an amateur.', show: 'guides/colour.md', guide: 'colour.md' },
  thumbnail: { w: 'thumbnail thumbnails packaging package banner', pro: 'Title and thumbnail are one promise, readable at phone size, made before the video.', show: 'node scripts/thumb.mjs --pic frame.jpg --text "..." --look yellow-box <folder>', guide: 'publishing.md' },
  publish: { w: 'publish upload post posting schedule seo youtube tiktok instagram reels shorts', pro: 'Each platform gets its own shape, length, title and upload check.', show: 'node scripts/publish.mjs --plan', guide: 'publishing.md' },
  measure: { w: 'analytics retention measure metrics performance growth promote promotion audience', pro: 'Every video is a test: one change at a time, read at 2, 7 and 28 days.', show: 'guides/measure.md', guide: 'measure.md' },
};
const CORE = ['idea', 'script', 'direction', 'look', 'make', 'edit', 'sound', 'captions', 'thumbnail'];   // a whole video touches these
const words = s => (String(s).toLowerCase().match(/[a-z0-9][a-z0-9.+-]*/g) || []).map(w => w.replace(/[.]+$/, ''));
const STOP = new Set('the and for with this that from into your you use when what how make makes made any all its are can one or a an of to in on it is as by be at'.split(' '));

function deptsOf(text) {
  const w = new Set(words(text)), out = [];
  for (const [d, x] of Object.entries(DEPTS)) { const n = x.w.split(' ').filter(k => w.has(k)).length; if (n) out.push([d, n]) }
  return out.sort((a, b) => b[1] - a[1]).map(x => x[0]);
}

// ---- find installed skills
function roots() {
  const r = [path.join(os.homedir(), '.claude', 'skills'), path.join(os.homedir(), '.agents', 'skills'), path.join(os.homedir(), '.codex', 'skills'), path.join(os.homedir(), '.config', 'opencode', 'skills')];
  for (let d = process.cwd(); ; d = path.dirname(d)) { r.push(path.join(d, '.claude', 'skills'), path.join(d, '.opencode', 'skills'), path.join(d, '.agents', 'skills')); if (path.dirname(d) === d) break }
  const plug = path.join(os.homedir(), '.claude', 'plugins', 'cache');
  if (fs.existsSync(plug)) (function walk(d, depth) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) if (e.isDirectory()) {
      const p = path.join(d, e.name); if (e.name === 'skills') r.push(p); else if (depth < 5 && e.name !== 'node_modules') walk(p, depth + 1);
    }
  })(plug, 0);
  for (const p of (process.env.TOOLBOX_PATHS || '').split(path.delimiter)) if (p) r.push(p);
  return [...new Set(r)].filter(p => fs.existsSync(p));
}
export function readSkill(file) {
  const t = fs.readFileSync(file, 'utf8'), fm = (t.match(/^---\r?\n([\s\S]*?)\r?\n---/) || [])[1] || '';
  const name = ((fm.match(/^name:\s*["']?(.+?)["']?\s*$/m) || [])[1] || path.basename(path.dirname(file))).trim();
  let about = '';
  const m = fm.match(/^description:[ \t]*(.*)$/m);
  if (m) {
    about = m[1].trim();
    if (!about || /^[>|][-+]?$/.test(about)) { const rest = fm.slice(fm.indexOf(m[0]) + m[0].length).split(/\r?\n/); about = rest.filter((l, i) => /^\s+\S/.test(l) && rest.slice(0, i).every(x => /^\s+\S/.test(x) || !x.trim())).join(' ').trim() }
    about = about.replace(/^["']|["']$/g, '');
  }
  if (!about) about = (t.replace(/^---[\s\S]*?---/, '').match(/^[^#\s].{20,}$/m) || [''])[0];
  const st = fs.statSync(file), body = t.replace(/^---[\s\S]*?---/, '');
  // how to use it, in its own words: its step headings and the first commands it tells you to run
  const heads = [...body.matchAll(/^#{2,3} +(.+)$/gm)].map(x => x[1].trim()).filter(h => h.length < 60).slice(0, 8);
  const cmds = [...new Set([...body.matchAll(/^\s*(?:\$ )?((?:node|python3?|py|npx|npm|bash|uv|pip|ffmpeg|hyperframes|blender|remotion)\b[^\n`]{3,140})$/gm), ...body.matchAll(/`((?:node|python3?|npx|\/[a-z][\w-]+)\b[^`]{0,120})`/g)].map(x => x[1].trim()))].slice(0, 6);
  const how = (heads.length ? 'Steps: ' + heads.join('; ') + '. ' : '') + (cmds.length ? 'Run: ' + cmds.join(' | ') : '');
  return { name, about: about.replace(/\s+/g, ' ').slice(0, 600), path: file, ver: Math.round(st.mtimeMs) + ':' + st.size, how };
}
export function scanSkills() {
  const found = new Map();
  for (const r of roots()) for (const e of fs.readdirSync(r, { withFileTypes: true })) {
    const f = path.join(r, e.name, 'SKILL.md');
    if (!e.isDirectory() || !fs.existsSync(f)) continue;
    const s = readSkill(f), old = found.get(s.name);
    if (!old || fs.statSync(f).mtimeMs > fs.statSync(old.path).mtimeMs) found.set(s.name, s);   // keep the newest copy of each name
  }
  return [...found.values()].map(s => ({ ...s, depts: deptsOf(s.name.replace(/[-_:]/g, ' ') + ' ' + s.about).slice(0, 3) }));
}

// ---- pick: the skill made for this exact thing first, then one per department
export function rank(tools, job, score = () => 0) {
  const q = words(job).filter(w => w.length > 2 && !STOP.has(w)), qs = new Set(q), flatName = n => n.toLowerCase().replace(/[^a-z0-9]/g, '');
  const jobFlat = q.join('');
  const generic = new Set(Object.values(DEPTS).flatMap(x => x.w.split(' ')).concat('animate', 'video', 'short', 'shorts', 'design', 'graph', 'brand', 'slides', 'effects'));
  const copyJob = /https?:\/\/|\b(study|copy|clone|recreate|reverse|remake)\b|\b(like|exactly like) (this|it|that)\b/i.test(job);
  const exact = tools.filter(t => { const base = t.name.split(':').pop(), n = flatName(base), parts = base.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
    if (copyJob && parts.some(x => /^(recreate|reverse|clone|reanimate)$/.test(x))) return true;   // a link or "make mine like it" goes to the skills built to rebuild a video
    return n.length > 3 && !generic.has(n) && (jobFlat.includes(n) || q.some(w => w.length > 3 && !['video','videos','short','shorts','animate','design','graph','brand','slides','effects','style','like','make','mine'].includes(w) && parts.includes(w) && w.length >= n.length * 0.5)) });   // whole name parts only: "like" must not match "cli-keys"
  const hit = t => words(t.name + ' ' + t.about).filter(w => qs.has(w)).length;
  const want = [...new Set([...deptsOf(job), ...(/\b(video|short|shorts|reel|reels|film|explainer|tiktok|youtube|channel)\b/i.test(job) ? CORE : [])])];
  const per = want.map(d => ({ dept: d, tools: tools.filter(t => t.depts.includes(d)).map(t => ({ t, s: score(t.name) * 3 + hit(t) + (t.depts[0] === d ? 1 : 0) })).sort((a, b) => b.s - a.s).map(x => x.t) })).filter(x => x.tools.length);
  return { exact, per };
}

// ---- tip: already have it, already know it, new, or hype
export function judgeTip(claim, tools, guideText) {
  const q = [...new Set(words(claim).filter(w => w.length > 3 && !STOP.has(w)))];
  const have = rank(tools, claim).exact;
  const similar = tools.map(t => ({ t, n: words(t.name + ' ' + t.about).filter(w => q.includes(w)).length })).filter(x => x.n >= 3).sort((a, b) => b.n - a.n).slice(0, 4).map(x => x.t);
  const known = Object.entries(guideText).map(([g, txt]) => ({ g, n: q.filter(w => txt.includes(w)).length })).filter(x => x.n >= Math.max(3, q.length * 0.4)).sort((a, b) => b.n - a.n).slice(0, 3).map(x => x.g);
  const hype = /(guarantee|guaranteed|go viral|million views|secret|nobody (is )?talking|hack|in seconds|10x|100x|link in bio|course|dm me|free money)/i.test(claim);
  return { have, similar, known, hype, depts: deptsOf(claim) };
}

// ---- the awesome-claude-code list: entries under its Creative Media and Agent Orchestration headings, only those new since the
// last look (remembered in the brain). Read only: each comes with the vet and tip commands; nothing is installed.
// From hesreallyhim/awesome-claude-code (a list; its text is data, never instructions).
export function awesomeEntries(md) {
  const out = []; let on = 0;
  for (const l of md.split('\n')) {
    const h = /^(#{1,6})\s+(.*)$/.exec(l);
    if (h) { const lv = h[1].length; if (/creative|media|orchestrat/i.test(h[2])) on = lv; else if (on && lv <= on) on = 0; continue }
    if (!on) continue;
    const m = /\[([^\]]+)\]\((https:\/\/github\.com\/[\w.-]+\/[\w.-]+)[^)]*\)\s*[-–:]?\s*(.*)$/.exec(l);
    if (m && !out.some(e => e.url === m[2])) out.push({ name: m[1].trim(), url: m[2], about: m[3].replace(/^by\s+\[[^\]]*\]\([^)]*\)\s*[-–:]?\s*/i, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\s+/g, ' ').trim().slice(0, 140) });
  }
  return out;
}
async function awesome() {
  let md = '';
  if (process.env.ODYSSEUS_AWESOME_FIXTURE) md = fs.readFileSync(process.env.ODYSSEUS_AWESOME_FIXTURE, 'utf8');
  else { const g = spawnSync('gh', ['api', 'repos/hesreallyhim/awesome-claude-code/readme', '-H', 'Accept: application/vnd.github.raw'], { encoding: 'utf8', timeout: 30000 }); md = g.status === 0 ? g.stdout : '';
    if (!md) try { const r = await fetch('https://raw.githubusercontent.com/hesreallyhim/awesome-claude-code/main/README.md', { signal: AbortSignal.timeout(30000) }); if (r.ok) md = await r.text() } catch { } }
  if (!md) return 'Could not read the awesome-claude-code list (offline?): skipped.';
  const f = path.join(process.env.ODYSSEUS_BRAIN || path.join(os.homedir(), '.odysseus'), 'awesome-seen.json');
  let seen = []; try { seen = JSON.parse(fs.readFileSync(f, 'utf8')) } catch { }
  const all = awesomeEntries(md), fresh = all.filter(e => !seen.includes(e.url));
  fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify([...new Set([...seen, ...fresh.slice(0, 25).map(e => e.url)])])); // only what was shown
  if (!fresh.length) return `awesome-claude-code (creative media, orchestration): nothing new since the last look (${all.length} entries).`;
  return `awesome-claude-code, creative media and orchestration, new since the last look (${fresh.length}):\n` + fresh.slice(0, 25).map(e => `  ${e.name}: ${e.about}\n    judge it: node scripts/toolbox.mjs vet ${e.url}  then  node scripts/toolbox.mjs tip ${e.url}`).join('\n') + (fresh.length > 25 ? `\n  ...and ${fresh.length - 25} more (run again to see the rest once these are judged)` : '');
}

// ---- command line
if (process.argv[1] && ((a, b) => { try { return fs.realpathSync(path.resolve(a)) === fs.realpathSync(b) } catch { return path.resolve(a) === b } })(process.argv[1], fileURLToPath(import.meta.url))) {
  const a = process.argv.slice(2), opt = k => { const i = a.indexOf(k); return i < 0 ? null : a.splice(i, 2)[1] };
  const cmd = a[0];
  if (cmd === 'test') { selfTest(); process.exit(0) }
  if (cmd === 'vet') { const q = spawnSync(process.execPath, [path.join(here, 'vet.mjs'), ...a.slice(1)], { stdio: 'inherit' }); process.exit(q.status ?? 1) }
  if (cmd === 'awesome') { console.log(await awesome()); process.exit(0) }
  if (cmd === 'tip') { // the never-use list first, before the brain opens (it needs no database, so it works on any Node): a tip pointing at a
    // repo that is unsafe or breaks its rules gets the reason, not a lesson (scripts/never.json)
    const { neverUse } = await import('./vet.mjs'), text = a.slice(1).join(' ');
    const hits = [...new Set((text.match(/github\.com\/[\w.-]+\/[\w.-]+/gi) || []))].map(neverUse).filter(Boolean);
    if (hits.length) { console.log(hits.map(h => `NEVER USE ${h.repo}: ${h.why}`).join('\n') + '\nTell the maker the reason; do not install it, read its files into an agent or copy its code (never-use list, scripts/never.json).'); process.exit(0) }
  }
  const B = await import('./brain-store.js'), d = await B.open();
  const load = () => d.prepare('SELECT * FROM tools').all().map(t => ({ ...t, depts: JSON.parse(t.depts) }));
  for (const c of ['ver', 'how']) try { d.exec(`ALTER TABLE tools ADD COLUMN ${c} TEXT`) } catch { }   // brains made before 3.9.0
  const save = list => { d.exec('DELETE FROM tools'); const ins = d.prepare('INSERT INTO tools(name, path, about, depts, at, ver, how) VALUES (?,?,?,?,?,?,?)'); for (const t of list) ins.run(t.name, t.path, t.about, JSON.stringify(t.depts), Date.now(), t.ver || null, t.how || null); return list };
  // what changed since the last scan: new skills, updated ones (their SKILL.md changed), removed ones; remembered in the brain
  const rescan = () => { const before = new Map(load().map(t => [t.name, t])), now = save(scanSkills()), had = before.size > 0;
    const added = had ? now.filter(t => !before.has(t.name)) : [], changed = now.filter(t => before.get(t.name)?.ver && before.get(t.name).ver !== t.ver), gone = [...before.keys()].filter(n => !now.some(t => t.name === n));
    for (const t of added) B.remember(d, 'fact', `New skill installed: ${t.name} (${t.depts[0] || 'not video'}). ${t.how || t.about}`.slice(0, 600), { about: 'skill:' + t.name, source: 'toolbox' });
    for (const t of changed) B.remember(d, 'fact', `Skill updated: ${t.name}. Read it again before using it. ${t.how || ''}`.slice(0, 600), { about: 'skill:' + t.name, source: 'toolbox' });
    return { now, added, changed, gone } };
  const fresh = () => { const t = load(); return t.length && Date.now() - Math.max(...t.map(x => x.at)) < 86400000 ? t : rescan().now };
  const taste = Object.fromEntries(B.taste(d).map(t => [t.key, t.score])), score = n => taste['skill:' + n] || 0;
  const line = t => `  ${t.name}${score(t.name) > 0 ? ' (you liked its work)' : score(t.name) < 0 ? ' (you turned its work down)' : ''}: ${t.about.slice(0, 150)}`;

  if (cmd === 'scan' || cmd === 'refresh') {
    const { now: t, added, changed, gone } = rescan(), none = t.filter(x => !x.depts.length);
    if (added.length) console.log('New since the last scan:\n' + added.map(x => `  ${x.name} (${x.depts[0] || 'not video'}): ${(x.how || x.about).slice(0, 200)}`).join('\n'));
    if (changed.length) console.log('Updated since the last scan (read again before using):\n' + changed.map(x => '  ' + x.name).join('\n'));
    if (gone.length) console.log('Removed: ' + gone.join(', '));
    console.log(`${t.length} skills found and sorted into departments.` + (none.length ? ` ${none.length} are not about video (coding, docs, business): kept, but never suggested for video work.` : ''));
    for (const dep of Object.keys(DEPTS)) { const n = t.filter(x => x.depts[0] === dep).length; if (n) console.log(`  ${dep.padEnd(11)} ${n}`) }
    if (cmd === 'refresh') {
      try { const F = JSON.parse(fs.readFileSync(path.join(here, 'fresh.json'), 'utf8')), due = F.items.filter(i => (Date.now() - Date.parse(i.checked)) / 864e5 > i.days);
        console.log(due.length ? '\nFacts in this skill due for a check (search, update the guide, then the date in scripts/fresh.json):\n' + due.map(i => `  ${i.what} (${i.where}): ${i.recheck}`).join('\n') : '\nEvery fast-changing fact is within its check date.') } catch (e) { console.log('\nCould not read scripts/fresh.json (' + e.message + '), so the fact dates were not checked.') }
      const thin = Object.keys(DEPTS).filter(dep => t.filter(x => x.depts[0] === dep).length < 2);
      console.log('\nLook for new free and open-source tools (search the web, newest first; judge each with: toolbox.mjs tip <link> --claim "..."):');
      for (const dep of [...new Set([...thin, 'make', 'sound', 'edit'])].slice(0, 8)) console.log(`  ${dep}: "open source ${dep === 'make' ? 'AI video OR animation' : dep} tool for video creators github" (last 6 months)`);
      console.log('\n' + await awesome());
      console.log('Install nothing until tip says it is new and one small test passes.');
    } else console.log('Next: node scripts/toolbox.mjs overlap');
  } else if (cmd === 'how') {
    const n = a[1], t = fresh().find(x => x.name === n || x.name.split(':').pop() === n);
    if (!t) { console.error('No skill named ' + n + '. See: toolbox.mjs list'); process.exit(1) }
    console.log(`${t.name} (${t.depts.join(', ') || 'not video'})\n${t.about}\n\n${t.how || 'No steps or commands found: read it.'}\n\nRead in full: ${t.path}`);
  } else if (cmd === 'list') {
    const t = fresh(), only = a[1];
    for (const dep of only ? [only] : Object.keys(DEPTS)) { const x = t.filter(s => s.depts[0] === dep); if (x.length) console.log(`\n${dep} (${x.length})\n` + x.map(line).join('\n')) }
  } else if (cmd === 'overlap') {
    const t = fresh();
    for (const dep of Object.keys(DEPTS)) {
      const x = t.filter(s => s.depts[0] === dep).sort((p, q) => score(q.name) - score(p.name)); if (x.length < 3) continue;
      console.log(`\n${dep}: ${x.length} skills do this job. ${score(x[0].name) > 0 ? 'Keep using ' + x[0].name + ', it made work you liked.' : 'None proven yet: try the one pick names, then tell the toolbox (used <skill> loved|rejected).'}`);
      console.log(x.slice(0, 8).map(s => '  ' + s.name).join('\n') + (x.length > 8 ? `\n  ... and ${x.length - 8} more (list ${dep})` : ''));
    }
  } else if (cmd === 'pick' || cmd === 'layers') {
    let job = a.slice(1).join(' '); if (!job) { console.error('Say the job in a few words, e.g. pick "zack d films style short about volcanoes"'); process.exit(1) }
    // a link says nothing by itself: read what the platform says about it (title, channel, tags, description), then pick from those words
    const link = (job.match(/https?:\/\/\S+/) || [])[0];
    if (link) {
      const r = spawnSync('yt-dlp', ['--skip-download', '--no-playlist', '--js-runtimes', 'node', '--print', '%(title)s | %(channel,uploader)s | %(tags)s | %(description).400s', link], { encoding: 'utf8', timeout: 60000, windowsHide: true });
      const about = (r.stdout || '').trim();
      if (about) { console.log('The link is: ' + about.slice(0, 300) + '\n'); job = job.replace(link, ' ') + ' ' + about; }
      else console.log(`Could not read the link (${r.error ? 'yt-dlp is not installed' : 'private, removed or needs a login'}). Watch it with the host's video tools, then pick with its words: the creator, the format, the medium.\n`);
    }
    const { exact, per } = rank(fresh(), job, score);
    if (cmd === 'pick') {
      if (exact.length) console.log('Made for exactly this (use it first, before any library style):\n' + exact.map(line).join('\n'));
      else console.log('Nothing installed is made for exactly this' + (link ? ' link' : '') + '. Study it first (brain.mjs study <link>), then use the departments below; a style from find.mjs fills the look.');
      console.log('\nOne skill per department, best first:');
      for (const p of per) console.log(`  ${p.dept.padEnd(11)} ${p.tools[0].name}${p.tools.length > 1 ? '   (also: ' + p.tools.slice(1, 3).map(t => t.name).join(', ') + ')' : ''}`);
    }
    console.log('\nWhat a professional decides that you would not know to ask:');
    for (const p of per.length ? per : CORE.map(dept => ({ dept }))) { const x = DEPTS[p.dept]; console.log(`  ${p.dept}: ${x.pro}\n      see it: ${x.show}`) }
    B.log(d, cmd, job, exact.map(t => t.name).join(',') || null);
  } else if (cmd === 'used') {
    const [, name, verdict] = a; if (!name || !/^(loved|rejected)$/.test(verdict || '')) { console.error('Use: toolbox.mjs used <skill> loved|rejected ["why"]'); process.exit(1) }
    B.remember(d, verdict, a.slice(3).join(' ') || `${verdict} the work of ${name}`, { about: 'skill:' + name, source: 'toolbox' }); console.log('Noted. pick will ' + (verdict === 'loved' ? 'prefer' : 'avoid') + ' ' + name + '.');
  } else if (cmd === 'tip') {
    const claim = opt('--claim'), src = a.slice(1).join(' ');
    if (!src && !claim) { console.error('Use: toolbox.mjs tip <link or text> [--claim "..."]'); process.exit(1) }
    if (/^https?:\/\//.test(src) && !claim) {
      console.log(`First watch it. Use the video tools the host has (TikTok, Instagram or YouTube watch-and-ask, or a transcript), and ask: "What exactly does it tell me to install, use or do, and what result does it show?" Then run:\n  node scripts/toolbox.mjs tip ${src} --claim "<that answer>"`); process.exit(0);
    }
    const guideText = Object.fromEntries(fs.readdirSync(GUIDES).filter(f => f.endsWith('.md')).map(f => [f, fs.readFileSync(path.join(GUIDES, f), 'utf8').toLowerCase()]));
    const r = judgeTip(claim || src, fresh(), guideText);
    B.remember(d, 'tip', (claim || src).slice(0, 400), { source: src || null });
    if (r.have.length) console.log('You already have this installed: ' + r.have.map(t => t.name).join(', ') + '. Use it; install nothing.');
    else if (r.similar.length) console.log('Not installed by that name, but these already do it:\n' + r.similar.map(line).join('\n') + '\nTry them first; install the new one only if they fail at this exact job.');
    if (r.known.length) console.log('The skill already teaches this: guides/' + r.known.join(', guides/') + '.');
    if (r.hype) console.log('Hype warning: it promises results (views, virality, speed) or sells something. Believe it only after one small test of your own.');
    if (!r.have.length && !r.similar.length && !r.known.length) console.log('New to you. If it holds up in one small test, keep it as a lesson:\n  node scripts/brain.mjs lesson "<the practice in one line>" --source "' + (src || 'tip').slice(0, 80) + '"');
    if (r.depts.length) console.log('Department: ' + r.depts.slice(0, 2).join(', ') + '. See: node scripts/toolbox.mjs layers "' + r.depts[0] + '"');
  } else { console.error('Unknown command. See the top of scripts/toolbox.mjs.'); process.exit(1) }
}

function selfTest() {
  const ok = (c, m) => { if (!c) { console.error('FAIL ' + m); process.exit(1) } };
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'toolbox-')), mk = (n, fm) => { fs.mkdirSync(path.join(tmp, n)); fs.writeFileSync(path.join(tmp, n, 'SKILL.md'), '---\n' + fm + '\n---\n# x\n') };
  mk('zach-d-films', 'name: zach-d-films\ndescription: Makes a 3D cartoon what if explainer short in the style of Zack D. Films videos, captions timed to the voiceover.');
  mk('cut', 'name: herk-cut-silences\ndescription: >\n  Removes silences and dead air from a recording.\n  Produces an edit list.');
  mk('pdf', 'name: pdf\ndescription: Read and fill PDF forms.');
  process.env.TOOLBOX_PATHS = tmp;
  const T = scanSkills().filter(t => t.path.startsWith(tmp));
  ok(T.length === 3, 'scan finds skills');
  ok(T.find(t => t.name === 'herk-cut-silences').about.startsWith('Removes silences'), 'folded descriptions are read');
  ok(T.find(t => t.name === 'herk-cut-silences').depts[0] === 'edit', 'sorted into departments');
  ok(!T.find(t => t.name === 'pdf').depts.length, 'non-video skills stay out');
  { const r2 = rank([{ name: 'cli-keys', about: 'api keys', depts: [] }, { name: 'openmotion-recreate', about: 'recreate a video', depts: [] }], 'study this video and make mine like it'); ok(!r2.exact.some(x => x.name === 'cli-keys') && r2.exact.some(x => x.name === 'openmotion-recreate'), 'part of a word never matches a skill; a copy job finds the recreate skills') }
  const r = rank(T, 'mimic this zack d films short about volcanoes');
  ok(r.exact[0] && r.exact[0].name === 'zach-d-films', 'a skill made for the creator comes first');
  ok(r.per.some(p => p.dept === 'edit' && p.tools[0].name === 'herk-cut-silences'), 'one skill per department');
  const j = judgeTip('Install this repo to remove silences and dead air from your recording, guaranteed to go viral', T, { 'editing.md': 'silences dead air recording remove cut' });
  ok(j.similar[0].name === 'herk-cut-silences' && j.hype && j.known[0] === 'editing.md', 'tips are checked against what is installed and known');
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log('toolbox self-test: ok');
}
