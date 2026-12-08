#!/usr/bin/env node
// The test sheet that grades every release: is Odysseus as good as before, or better?
//   node tools/evals.mjs            run it, print the score, save evals/results/<version>.json
//   node tools/evals.mjs --save     also make this run the baseline every later release must match
// Part 1, rules: every rule the agent must follow is still where it will read it. Core rules must be in SKILL.md
// itself; the rest may sit in any file SKILL.md points to (so slimming SKILL.md can move a rule, never lose it).
// Part 2, commands: the scripts the agents run still do their job, on throwaway folders.
// Part 3, requests: evals/requests.md holds ten real requests and what the first reply must do, for a model to be graded on.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), skill = path.join(root, 'plugin/skills/odysseus');
const version = (fs.readFileSync(path.join(root, 'tools/build.mjs'), 'utf8').match(/version:'([\d.]+)'/) || [])[1] || 'unknown';
const read = f => fs.readFileSync(f, 'utf8'), core = read(path.join(skill, 'SKILL.md'));

// ---- part 1: rules. [id, what it protects, pattern, core]
const RULES = [
  ['identity', 'it knows it is the agentic OS for production, for any project', /agentic (OS|operating system)/i, 1],
  ['wake', 'never waits silently on load; looks around and leads', /never wait silently/i, 1],
  ['recall', 'reads the brain before any job', /brain\.mjs recall/, 1],
  ['owed-first', 'owed 2/7/28-day numbers come before new work', /before any new work/i, 1],
  ['credits', 'asks before spending credits', /ask before spending credits/i, 1],
  ['never-post', 'never posts; the maker does', /never post/i, 1],
  ['few-questions', 'few questions, all at once', /few questions, all at once/i, 1],
  ['two-stops', 'the maker is stopped twice plus posting', /two stops/i, 1],
  ['yes-or-no', 'the maker only says yes, or no and why', /For the agent, not the maker/, 1],
  ['simple-commands', 'one simple command per call, so "always allow" sticks', /one simple command per call/i, 1],
  ['plain-descriptions', 'every command described in plain English', /\(reads only\)/, 1],
  ['permissions', 'never changes the maker\'s permission settings', /never change their permission settings/i, 1],
  ['missing-tool', 'a missing tool: research it or do it in code, never fake it', /never fake the result/i, 0],
  ['invented-people', 'invented people only', /invented people/i, 1],
  ['own-lessons', 'never approves its own lessons', /never approve your own/i, 1],
  ['intake', 'asks the intake questions before making', /ask first, every time/i, 1],
  ['no-specialist', 'never asks the maker a specialist\'s question', /never ask them a specialist/i, 1],
  ['no-slop', 'checks against the generic AI look', /no-slop\.md/, 1],
  ['go', 'one command runs the whole road', /agents\.mjs go/, 1],
  ['every', 'a maker who wants to can OK every stage', /--every/, 1],
  ['map', 'the core points to every part', /parts\/craft\.md/, 1],
  ['demo', 'a first-time maker is offered the demo', /demo\.mjs/, 1],
  ['watchdog', 'long jobs run under the watchdog', /watch\.mjs --out/, 1],
  ['tidy-up', 'leftover programs are listed and closed only on the maker\'s word', /watch\.mjs --clean/, 1],
  ['comments', 'replies are drafted, never posted by the agent', /never post a reply yourself/i, 0],
  ['languages', 'subtitles in other languages, checked for reading speed', /translate\.mjs --sheet/, 0],
  ['kits', 'ads, campaigns, films and series', /--kind ad/, 0],
  ['money-kept', 'what pays for itself is never scrapped', /never scrapped/i, 0],
  ['universe', 'builds a universe from repeat hits', /loop\.mjs universe/, 0],
  ['board', 'one dashboard', /loop\.mjs board/, 0],
  ['auto-results', 'fetches owed numbers through a connector', /vidiq_video_stats/, 0],
  ['trends', 'scouts trends weekly', /loop\.mjs trend/, 0],
  ['study', 'studies a reference frame by frame', /brain\.mjs analyze/, 0],
  ['look-gate', 'one key frame approved before credits', /look gate/i, 0],
  ['preview', '6-second preview before the full render', /6-second preview/i, 0],
  ['verdict', 'a rejection becomes a check', /brain\.mjs verdict/, 0],
  ['tips', 'judges creator tips before installing', /toolbox\.mjs tip/, 0],
  ['advise', 'advises on scripts and videos', /advise\.mjs/, 0],
  ['ways', 'free and paid ways for each job', /ways\.mjs/, 0],
  ['two-sources', 'two sources for every fact', /two independent sources/i, 0],
  ['rights', 'checks rights before posting', /check rights/i, 0],
  ['real-viewers', 'never invents viewers or earnings', /never invent screening viewers/i, 0],
  ['no-bought-views', 'no bought views or engagement bait', /bought views/i, 0],
  ['one-change', 'one change per video', /change one thing/i, 0],
  ['pure-frames', 'every frame depends only on t', /depend only on `t`/, 0],
  ['no-redraw', 'never redraws a film in generic code', /Do not draw the film again/, 0],
  ['key-frame', 'one frame finished first', /finish one frame first/i, 0],
  ['sheet-first', 'looks at a picture sheet before rendering', /render\.mjs film\.html sheet\.jpg/, 0],
  ['accept', 'accepts only when the plan\'s checks pass', /Accept it only if/, 0],
  ['real-styles', 'never claims a style the search did not list', /Never claim a style/, 0],
  ['three-styles', 'offers three styles that differ', /offer three/i, 0],
  ['director-method', 'borrows a director\'s method, never their scenes', /Borrow the method/, 0],
  ['real-thumb', 'thumbnails from a real frame', /not a made-up face/, 0],
  ['caption-names', 'fixes every name and number in captions', /fix every name and number/i, 0],
  ['triple-hook', 'opens with the triple hook', /triple hook/i, 0],
  ['retention-arc', 'the retention loop every 10-15 s', /Stakes > Question > Headfake > Rehook/, 0],
  ['refresh', 'rescans tools daily', /toolbox\.mjs refresh/, 0],
  ['doctor', 'checks the machine before the first film', /doctor\.mjs/, 0],
  ['advise', 'suggests missing tools before they are missed', /advise.mjs <project>/, 1],
  ['short-intake', 'the intake is seven short questions', /Seven short questions/, 0],
  ['qc', 'nothing goes out before the flashing and caption check', /qc.mjs <film>/, 1],
  ['say', 'every name with how it is said', /say.md/, 1],
  ['notes', 'timed review notes close before a stop', /notes.mjs <project> add/, 1],
  ['backup-first', 'nothing deleted before a checked backup', /archive.mjs --backup/, 1],
  ['update', 'says when a newer version is out', /update.mjs/, 1],
  ['handoff', 'the cut can go to an editor app', /handoff.mjs/, 0],
  ['dub', 'a dubbed voice in other languages', /dubbed voice/, 0],
  ['deal', 'every deal written down', /money.mjs --deal/, 0],
  ['wake-one', 'the look-around is one command', /wake.mjs/, 1],
  ['brain-flag', 'a test brain without an env prefix', /--brain <folder>/, 1],
  ['routes', 'each job has its own route, not the full intake', /Routes by job/, 1],
  ['demo-order', 'the demo is the only question with no job, one line with a job', /The demo is the only question/, 1],
  ['ad-route', 'an ad starts an ad folder and is scored on clicks and sales', /--kind ad.*clicks and sales/, 0],
  ['series-route', 'a series starts with its bible', /--kind series.*series bible first/, 0],
  ['no-first-searches', 'no web searches in the first reply', /never in this first reply/, 1],
  ['free-stats', 'free stats are named', /YouTube Studio/, 0],
  ['computer-voice', 'no voice tool: the computer voice, without asking', /ways.mjs --say/, 0],
  ['spend-cap', 'checks the credit cap before every paid call', /spend\.mjs <project> --check/, 1],
  ['resume', 'long renders carry on after a restart', /--parts <folder>/, 1],
  ['blender-resume', 'Blender restarts skip done frames', /use_placeholder/, 1],
  ['disk', 'refuses to start on a full drive', /5 GB free/, 1],
  ['lock', 'one chat per stage', /another chat has it/, 1],
  ['backup', 'the brain is backed up daily', /backups/, 1],
  ['distribution', 'a distribution plan: owned, rented and borrowed', /Distribution plan: where every version goes/, 0],
  ['own-words', 'titles and hooks in the words viewers use', /Their own words/, 0],
  ['marketing-context', 'reads a shared marketing file before asking', /product-marketing.md/, 0],
  ['pillars', 'a channel rests on three to five pillars', /three to five pillars/, 0],
  ['road', 'each project runs only the stages it needs', /project.mjs road/, 1],
  ['token-learner', 'every stage logs its tokens and the skill learns where they go', /tokens.mjs learn/, 1],
  ['remotion-rules', 'a Remotion film moves from the frame, never CSS animation', /CSS animations and Tailwind animation classes do not render/, 0],
  ['motion-clone', 'one moving element copied exactly goes to reanimate, rounds stop at five without lowering a threshold', /never lower a threshold to pass/, 0],
  ['blender-test-still', 'a Blender shot is proved with one 4K still before the full render', /No full render until the maker approves it/, 0],
  ['free-tools-choice', 'offers free tools with what each is good for, and the maker picks', /offer two or three and let the maker pick/, 0],
  ['proven-formats', 'a format is judged by its worst video, then moved, never copied', /Judge a page by its worst video/, 0],
  ['ugc-presenter', 'a UGC ad builds the presenter as face lock, full body, sheet before any clip', /Face lock/, 0],
  ['ugc-no-testimony', 'an AI presenter demonstrates and never claims personal use or results', /An AI presenter shows; it does not testify/, 0],
  ['blender-check-line', 'every Blender shot brief carries a Check line: a frame and a fact anyone can see', /Check: one fact anyone can confirm by pausing on a named frame/, 0],
  ['match-cut-overlay', 'a match cut is checked by overlaying the frames either side of the cut', /colorchannelmixer=aa=0\.5/, 0],
  ['maker-raw-first', 'scripts start from the maker\'s own raw material and the model never invents their experiences', /The maker writes, the model edits/, 0],
  ['maker-hand-prompts', 'every prompt is a draft until the maker adds what only they have', /The maker's hand in every prompt/, 0],
  ['refs-every-stage', 'references are asked for at every stage and a result that misses asks for a closer picture', /Ask for references, at every stage/, 0],
  ['ai-video-gates', 'realistic AI video has a pass check per stage and the what-who-how rule', /the viewer can tell what changed, who changed it and how it happened/, 0],
  ['ai-video-explain-order', 'the last test is that someone new to the job could explain the order of the work', /explain the order of the work from the video/, 0],
  ['niche-teardown', 'a channel plan starts from a niche teardown with DATA or GUESS on every claim', /Data before ideas: DATA or GUESS/, 0],
  ['voice-dna', 'scripts are checked against eight voice rules from the maker', /### Voice DNA/, 0],
  ['packaging-lab', 'titles are scored on curiosity, clarity and honesty', /scored 1 to 5 on curiosity, clarity and honesty/, 0],
  ['own-art', 'the maker\'s own art is put into a style, never replaced', /The maker's own art stays theirs/, 0],
  ['gates-not-checklists', 'every rule learned from a failure is a check that refuses', /Gates, not checklists/, 0],
  ['retime-reopens', 're-timing re-opens every cut', /Re-timing re-opens every cut/, 0],
  ['audit-delivered-file', 'the frame audit runs on the delivered file', /Audit the file you deliver, every frame/, 0],
  ['say-what-was-checked', 'the hand-over lists which checks ran', /Say what was checked/, 0],
  ['watchdog', 'the watchdog approves every stage before the maker sees it', /The watchdog approves before the maker sees anything/, 1],
  ['red-flags', 'names the thoughts that skip a step, and what to do instead', /Red flags: the thought that means stop/, 1],
  ['stage-agent-guard', 'a stage agent does its brief only, no wake-up', /A stage agent skips the wake-up/, 1],
  ['token-diet', 'few tokens without skipping a check', /Few tokens, same quality/, 1],
];
// files the agent is pointed to: any file in the skill whose path or name SKILL.md mentions
const all = []; (function walk(d) { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) { if (!/^(examples|node_modules)$/.test(f.name)) walk(p); } else if (/\.(md|mjs|js)$/.test(f.name)) all.push(p); } })(skill);
const reach = all.filter(p => { const rel = path.relative(skill, p).replace(/\\/g, '/'); return p.endsWith('SKILL.md') || core.includes(rel) || core.includes(path.basename(p)); });
const text = reach.map(read).join('\n');
const rules = RULES.map(([id, what, re, isCore]) => ({ id, what, core: !!isCore, ok: re.test(isCore ? core : text) }));

// ---- part 2: commands, on throwaway folders
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sb-evals-')), env = { ...process.env, ODYSSEUS_BRAIN: path.join(tmp, 'brain') };
fs.mkdirSync(env.ODYSSEUS_BRAIN);
const run = (s, args) => { const r = spawnSync(process.execPath, [path.join(skill, 'scripts', s), ...args], { encoding: 'utf8', env, cwd: skill, timeout: 120000 }); return { code: r.status, out: (r.stdout || '') + (r.stderr || '') }; };
let proj = '';
const CMDS = [
  ['find a style by name', () => run('find.mjs', ['warli']), r => /warli/i.test(r.out)],
  ['find by description', () => run('find.mjs', ['dark ink horror', '--limit', '3']), r => r.code === 0 && r.out.trim().length > 50],
  ['picture prompt with a negative line', () => run('find.mjs', ['--prompt', 'warli', '--subject', 'a lighthouse keeper']), r => /NEGATIVE/.test(r.out)],
  ['video plan with acceptance checks', () => run('find.mjs', ['--video', 'stick-figure', '--subject', 'why you cannot tickle yourself', '--seconds', '30']), r => /Accept it only if/i.test(r.out)],
  ['intake questions', () => run('project.mjs', ['questions']), r => r.code === 0 && /who/i.test(r.out)],
  ['new project folder', () => { const r = run('project.mjs', ['new', 'Eval film', '--for', 'shorts', '--seconds', '30', '--in', tmp]); proj = (r.out.match(/^Made (.+)$/m) || [])[1]?.trim() || ''; return r; }, r => !!proj && fs.existsSync(path.join(proj, 'brief.md'))],
  ['21 core agents, 5 film-set agents and the watchdog listed', () => run('agents.mjs', ['list']), r => (r.out.match(/does:/g) || []).length === 27 && (r.out.match(/film-set stage: only when/g) || []).length === 5],
  ['a Blender shot style gets Blender build steps, not a code film', () => run('find.mjs', ['--video', 'callout-hero-object', '--subject', 'a pocket watch', '--seconds', '6']), r => r.code === 0 && /Built and rendered in Blender/.test(r.out) && /watch.mjs/.test(r.out) && !/kit.js/.test(r.out)],
  ['a real look offers Unreal Engine as a free route', () => run('ways.mjs', ['--look', 'real']), r => r.code === 0 && /Local: Unreal Engine/.test(r.out) && /engines.md/.test(r.out)],
  ['a style plan names the free tools that suit it, with their guides', () => run('find.mjs', ['--video', '3blue1brown', '--subject', 'primes', '--seconds', '30']), r => r.code === 0 && /Free tools that make it well/.test(r.out) && /manim.md/.test(r.out)],
  ['raw footage with filler words is offered the agent editors', () => { const d = path.join(tmp, 'advp'); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, 'project.json'), '{"title":"t"}'); return run('advise.mjs', [d, '--pipeline', 'talk', '--problem', 'too many ums and dead air in my raw footage']); }, r => r.code === 0 && /video-use/.test(r.out) && /Scarlet/.test(r.out)],
  ['the format check keeps steady pages and skips lottery pages', () => { const p = path.join(tmp, 'fmt.csv'); fs.writeFileSync(p, 'title,views,channel\na,120000,Steady\nb,80000,Steady\nc,64000,Steady\nd,9000000,Lucky\ne,4000,Lucky\nf,3000,Lucky\ng,2500,Lucky\n'); return run('ideas.mjs', ['--formats', p]); }, r => r.code === 0 && /Steady.*STEADY/.test(r.out) && /Lucky.*LOTTERY/.test(r.out)],
  ['the token learner counts each reply once and finds the heavy stage', () => run('tokens.mjs', ['--test']), r => r.code === 0],
  ['a new video says how to save tokens', () => { const d = path.join(tmp, 'tokp'); fs.rmSync(d, { recursive: true, force: true }); return run('project.mjs', ['new', 'A long one', '--in', d, '--for', 'youtube', '--seconds', '900']); }, r => r.code === 0 && /Save tokens/.test(r.out) && /own chat/.test(r.out)],
  ['the script check finds open [YOU:] and the maker words', () => { const d = path.join(os.tmpdir(), 'ody-raw-' + process.pid); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, 'script.txt'), 'HEAR: The fridge died on a Sunday and the milk was warm. [YOU: what did you do?]\n'); fs.writeFileSync(path.join(d, 'raw.md'), 'the fridge died on a sunday and the milk was warm\n'); const r = run('script.mjs', ['--check', path.join(d, 'script.txt')]); fs.rmSync(d, { recursive: true, force: true }); return r; }, r => /1 \[YOU: \.\.\.\] left open/.test(r.out) && /100% of the script is in the maker/.test(r.out)],
  ['a reference is saved, listed in the brief and matched', () => { const d = path.join(os.tmpdir(), 'ody-ref-' + process.pid); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, 'project.json'), '{}'); const pic = path.join(d, 'ref.ppm'); const px = Buffer.alloc(16 * 16 * 3); for (let i = 0; i < 256; i++) px.set(i < 128 ? [200, 40, 30] : [20, 60, 120], i * 3); fs.writeFileSync(pic, Buffer.concat([Buffer.from('P6 16 16 255\n'), px])); const a = run('refs.mjs', ['add', d, pic, '--for', 'look', '--note', 'the red']); const l = run('refs.mjs', ['list', d, '--for', 'look']); const m = run('refs.mjs', ['match', pic]); fs.rmSync(d, { recursive: true, force: true }); return { ...m, out: a.out + l.out + m.out }; }, r => /Saved for look/.test(r.out) && /refs[\\/]look[\\/]ref\.ppm  - the red/.test(r.out) && /PALETTE.*#c8281e/.test(r.out) && /WHAT IS NOT THERE/.test(r.out)],
  ['a brief asks for its references', () => run('agents.mjs', ['brief', 'purpose', proj]), r => /The maker's references/.test(r.out) && /videos they wish they had made/.test(r.out)],
  ['a still prompt that names the phone and has no ending is flagged', () => run('make.mjs', ['--lint', 'A woman holds a phone on a tripod, golden hour', '--still']), r => /filming gear \(phone, tripod\)/.test(r.out) && /movie light/.test(r.out) && /edge-to-edge/.test(r.out)],
  ['shot briefs are checked for all five parts', () => { const d = path.join(os.tmpdir(), 'ody-gate-' + process.pid); fs.mkdirSync(d, { recursive: true }); const f = path.join(d, 'shots.md'); fs.writeFileSync(f, '## Shot 01\nStarting state: Unmarked board on the bench.\nVisible action: Left hand holds the square. Right hand draws one line.\nEnding state: One line is visible.\nCamera and pace: Fixed overhead, normal speed.\nReject if: The line appears ahead of the pencil.\n## Shot 02\nStarting state: Same board and sleeves as the last clip.\nVisible action: She measures, then cuts, then sands.\n'); const r = run('gate.mjs', ['briefs', f]); fs.rmSync(d, { recursive: true, force: true }); return r; }, r => /Shot 01: ok/.test(r.out) && /Shot 02: missing: Ending state, Camera and pace, Reject if; 3 actions/.test(r.out)],
  ['the look brief carries the face gate', () => { const d = path.join(os.tmpdir(), 'ody-look-' + process.pid); fs.mkdirSync(d, { recursive: true }); const m = run('project.mjs', ['new', 'Look gate', '--in', d]); const p = (m.out.match(/^Made (.+)$/m) || [])[1]?.trim() || ''; const r = run('agents.mjs', ['brief', 'look', p, '--force']); fs.rmSync(d, { recursive: true, force: true }); return r; }, r => /If any picture or clip comes from an AI model/.test(r.out) && /gate\.mjs face/.test(r.out)],
  ['the niche tool ranks outliers, finds patterns and gaps, and audits claims', () => { const d = path.join(os.tmpdir(), 'ody-niche-' + process.pid); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, 'v.csv'), 'title,channel,views,published,channel_median\nI fixed a leak for $40,A,90000,2026-11-01,10000\nWhy taps drip,A,12000,2026-10-01,10000\nPlumber vs DIY,B,300000,2026-09-01,40000\nBig channel normal,C,2000000,2026-08-01,1800000\n'); const a = run('niche.mjs', ['rank', path.join(d, 'v.csv'), '--out', path.join(d, 'outliers.txt')]); const t = run('niche.mjs', ['teardown', d]); fs.writeFileSync(path.join(d, 'teardown', 'video-01.md'), 'TRIGGER: money\n'); fs.writeFileSync(path.join(d, 'teardown', 'video-02.md'), 'TRIGGER: money\n'); const p = run('niche.mjs', ['patterns', d]); fs.writeFileSync(path.join(d, 'c.txt'), 'How do I stop a tap dripping?\nhow to stop tap dripping fast?\nnice\n'); const g = run('niche.mjs', ['gaps', path.join(d, 'c.txt')]); fs.writeFileSync(path.join(d, 'claims.md'), '| claim | source | kind | passed |\n|---|---|---|---|\n| saves $200 | | GUESS | |\n'); const u = run('niche.mjs', ['audit', path.join(d, 'claims.md')]); fs.rmSync(d, { recursive: true, force: true }); return { ...u, out: [a, t, p, g, u].map(x => x.out).join('\n') }; }, r => /9\.0x \(DATA\)/.test(r.out) && /scale, not outliers/.test(r.out) && /SIGNAL\s+2 of 2\s+TRIGGER: money/.test(r.out) && /2 comments: dripping \+ stop/.test(r.out) && /FAILED\s+saves \$200/.test(r.out) && /WHY THIS COULD FAIL/.test(r.out)],
  ['the art tool lists parts, keeps the lines in a style and writes a redraw prompt', () => { const d = path.join(os.tmpdir(), 'ody-art-' + process.pid); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, 'hero.svg'), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><g id="head"><circle cx="100" cy="70" r="40" fill="#e0b090" stroke="#000"/></g><rect id="body" x="70" y="110" width="60" height="70" fill="#35a"/></svg>'); const l = run('art.mjs', ['list', d]); const k = run('art.mjs', ['keep', d, '--style', 'risograph']); const out = fs.readFileSync(path.join(d, 'styled-risograph', 'hero.svg'), 'utf8'); const sheet = fs.existsSync(path.join(d, 'styled-risograph', 'sheet.html')); const r = run('art.mjs', ['redraw', d, '--style', 'risograph', '--subject', 'a hero waving']); fs.rmSync(d, { recursive: true, force: true }); return { ...r, out: [l.out, k.out, r.out].join('\n'), svg: out, sheet }; }, r => /parts: head, body/.test(r.out) && /feTurbulence/.test(r.svg) && /stroke="#000"/.test(r.svg) && !/#e0b090|#35a"/i.test(r.svg) && r.sheet && /--still 0/.test(r.out) && /Use the attached drawing as the reference/.test(r.out) && /costs credits/.test(r.out)],
  ['the frame gates catch a flash, a strobe, a crossed cut and a stale audit', () => { const d = path.join(os.tmpdir(), 'ody-frames-' + process.pid); fs.mkdirSync(d, { recursive: true }); const mk = (n, f) => spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', f, '-frames:v', String(n), '-pix_fmt', 'yuv420p', path.join(d, n + '.mp4')]); spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=red:s=64x36:r=30:d=1', '-f', 'lavfi', '-i', 'color=c=blue:s=64x36:r=30:d=0.1667', '-f', 'lavfi', '-i', 'color=c=red:s=64x36:r=30:d=1', '-filter_complex', '[0][1][2]concat=n=3:v=1', path.join(d, 'flash.mp4')]); spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=red:s=64x36:r=30:d=1', '-f', 'lavfi', '-i', 'color=c=blue:s=64x36:r=30:d=1', '-filter_complex', '[0][1]concat=n=2:v=1', path.join(d, 'clean.mp4')]); spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=white:s=64x36:r=30:d=1', '-vf', "geq=lum='if(mod(N\,2)\,0\,255)':cb=128:cr=128", path.join(d, 'strobe.mp4')]); const fl = run('framegate.mjs', ['audit', path.join(d, 'flash.mp4')]), pl = run('framegate.mjs', ['audit', path.join(d, 'flash.mp4'), '--planned', '1']), sb = run('framegate.mjs', ['audit', path.join(d, 'strobe.mp4')]), cl = run('framegate.mjs', ['audit', path.join(d, 'clean.mp4')]), h1 = run('framegate.mjs', ['handover', path.join(d, 'clean.mp4')]); fs.appendFileSync(path.join(d, 'clean.mp4'), Buffer.alloc(10)); const h2 = run('framegate.mjs', ['handover', path.join(d, 'clean.mp4')]); fs.writeFileSync(path.join(d, 'e.json'), JSON.stringify({ fps: 30, sources: { s: { cuts: [1] } }, pieces: [{ src: 's', a: 0.5, b: 1.5 }, { src: 's', a: 1.2, b: 1.3 }, { src: 's', a: 1.2, b: 1.3, planned: true }, { src: 's', a: 1.1, b: 2 }] })); const ed = run('framegate.mjs', ['edl', path.join(d, 'e.json')]); const w = run('watch.mjs', ['--out', d, '--edl', path.join(d, 'e.json'), '--', process.execPath, '-e', '0']); fs.rmSync(d, { recursive: true, force: true }); return { code: 0, out: [fl.code, pl.code, sb.code, cl.code, h1.code, h2.code, ed.code, w.code].join(',') + '\n' + [fl.out, sb.out, h1.out, h2.out, ed.out, w.out].join('\n') }; }, r => r.out.startsWith('2,0,2,0,0,2,2,2') && /strobe/.test(r.out) && /Checks that ran:\n- Frame audit on this exact file: 60 frames/.test(r.out) && /changed after its frame audit/.test(r.out) && /crosses the source cut at 1 s/.test(r.out) && /Edit gate: 2 problems in 4 pieces/.test(r.out) && /Render refused/.test(r.out)],
  ['a re-timed voice re-opens a locked edit, and a hand mark cannot pass a failing gate', () => { const d = path.join(os.tmpdir(), 'ody-retime-' + process.pid); fs.rmSync(d, { recursive: true, force: true }); run('project.mjs', ['new', 'Retime test', '--in', d]); const p = fs.readdirSync(d).map(x => path.join(d, x)).find(x => fs.existsSync(path.join(x, 'project.json'))) || d; fs.mkdirSync(path.join(p, 'edit'), { recursive: true }); fs.mkdirSync(path.join(p, 'sound'), { recursive: true }); fs.writeFileSync(path.join(p, 'edit', 'cut.txt'), 'v1'); fs.writeFileSync(path.join(p, 'sound', 'voice.wav'), 'take one'); run('project.mjs', ['done', 'edit', p]); const a = JSON.parse(run('project.mjs', ['stage', 'edit', p]).out).stage; fs.writeFileSync(path.join(p, 'sound', 'voice.wav'), 'take two, re-timed'); const b = JSON.parse(run('project.mjs', ['stage', 'edit', p]).out).stage; fs.writeFileSync(path.join(p, 'lights.md'), '## Scene 1\nkey ____\n'); run('project.mjs', ['done', 'light', p]); const l = JSON.parse(run('project.mjs', ['stage', 'light', p]).out).stage; fs.rmSync(d, { recursive: true, force: true }); return { code: 0, out: JSON.stringify({ a, b, l }) }; }, r => { const x = JSON.parse(r.out); return x.a.state === 'done' && x.b.state === 'started' && x.b.reopen && /changed after the picture was locked/.test(x.b.note) && x.l.state !== 'done'; }],
  ['every one of the 26 agents carries its gate', () => { const d = path.join(os.tmpdir(), 'ody-gates-' + process.pid); fs.rmSync(d, { recursive: true, force: true }); run('project.mjs', ['new', 'Gate test', '--in', d]); const p = fs.readdirSync(d).map(x => path.join(d, x)).find(x => fs.existsSync(path.join(x, 'project.json'))) || d; run('project.mjs', ['road', p, '--add', 'finance,crew,locations,schedule,deliver']); const ks = ['purpose', 'idea', 'research', 'plan', 'finance', 'rights', 'crew', 'script', 'board', 'look', 'locations', 'camera', 'schedule', 'light', 'make', 'edit', 'sound', 'finish', 'screen', 'package', 'deliver', 'publish', 'promote', 'measure', 'money', 'archive']; const miss = ks.filter(k => { const r = run('agents.mjs', ['brief', k, p, '--force']); return !/## The gate \(a check that refuses, not a checklist\)/.test(r.out) || !/## Say what was checked/.test(r.out); }); fs.rmSync(d, { recursive: true, force: true }); return { code: 0, out: 'missing: ' + miss.join(',') + '.' }; }, r => r.out === 'missing: .'],
  ['the camera check refuses a fly-through of repeated objects', () => { const f = path.join(os.tmpdir(), 'ody-fly-' + process.pid + '.txt'); fs.writeFileSync(f, '[1]\nSHOT: CU, eye level, track forward through the twelve rings\nSEE: the arrow\n'); const r = run('camera.mjs', ['--check', f]); fs.rmSync(f, { force: true }); return r; }, r => r.code === 2 && /strobes/.test(r.out)],
  ['nothing reaches the maker before the watchdog approves it', () => { const d = path.join(os.tmpdir(), 'ody-wd-' + process.pid); fs.rmSync(d, { recursive: true, force: true }); run('project.mjs', ['new', 'Watchdog test', '--in', d]); const p = fs.readdirSync(d).map(x => path.join(d, x)).find(x => fs.existsSync(path.join(x, 'project.json'))); const bf = path.join(p, 'brief.md'); fs.writeFileSync(bf, fs.readFileSync(bf, 'utf8').replace(/\*\*Who:\*\*[^\n]*/, '**Who:** night drivers').replace(/\*\*Where:\*\*[^\n]*/, '**Where:** shorts').replace(/\*\*After watching they will:\*\*[^\n]*/, '**After watching they will:** check their tyres').replace(/\*\*Length and shape:\*\*[^\n]*/, '**Length and shape:** 60 s, 9:16').replace(/\*\*What we already have:\*\*[^\n]*/, '**What we already have:** my voice')); const g1 = run('agents.mjs', ['gate', 'purpose', p]); const early = run('agents.mjs', ['gate', 'purpose', p, '--approve']); const go1 = run('agents.mjs', ['go', p]); const v0 = run('watchdog.mjs', ['verdict', 'purpose', p, '--approve']); fs.appendFileSync(path.join(p, 'watchdog', 'purpose.md'), '\n## Notes\nWho: night drivers, specific. Length: honest for Shorts.\n'); const v1 = run('watchdog.mjs', ['verdict', 'purpose', p, '--approve']); const go2 = run('agents.mjs', ['go', p]); const back = run('watchdog.mjs', ['verdict', 'idea', p, '--back', 'the promise and the title say different things']); const pj = JSON.parse(fs.readFileSync(path.join(p, 'project.json'), 'utf8')); const lst = run('agents.mjs', ['list']); const wb = run('agents.mjs', ['brief', 'watchdog', 'purpose', p]); fs.rmSync(d, { recursive: true, force: true }); return { code: 0, out: [g1.code, early.code, v0.code, v1.code, go1.out, go2.out, back.out, lst.out, wb.out, JSON.stringify(pj.redo), (pj.watchdog.purpose || {}).verdict].join('\n') }; }, r => r.out.startsWith('0\n2\n2\n0\n') && /next  watchdog \(studio executive\) reviews purpose/.test(r.out) && /done  purpose/.test(r.out) && /Sent back to the idea agent/.test(r.out) && /26 watchdog +studio executive/.test(r.out) && /Agent 27: studio executive \(watchdog\), reviewing the purpose stage/.test(r.out) && /hard questions/.test(r.out) && /"idea":"The watchdog sent it back: the promise/.test(r.out) && /\napproved$/.test(r.out)],
  ['OpenCode subagents are written', () => { const d = path.join(os.tmpdir(), 'ody-oc-' + process.pid); const r = run('agents.mjs', ['write', '--opencode', d]); const f = fs.existsSync(path.join(d, 'style-edit.md')) && fs.readFileSync(path.join(d, 'style-edit.md'), 'utf8'); fs.rmSync(d, { recursive: true, force: true }); return { ...r, f }; }, r => /Wrote 27 OpenCode subagents/.test(r.out) && /\nmode: subagent\n---/.test(r.f || '')],
  ['the run says who works next', () => run('agents.mjs', ['run', proj]), r => /works next/.test(r.out)],
  ['a brief carries the missing-tool rule', () => run('agents.mjs', ['brief', 'purpose', proj]), r => /not connected/.test(r.out) && /spend\.mjs/.test(r.out) && /watch\.mjs/.test(r.out)],
  ['go runs the road and stops at the next agent', () => run('agents.mjs', ['go', proj]), r => /next  purpose/.test(r.out)],
  ['an unfinished stage is not handed in', () => run('agents.mjs', ['gate', 'idea', proj]), r => r.code === 2 && /Not handed in/.test(r.out)],
  ['a script with a [YOU: ...] open is not handed in', () => { const f = path.join(proj, 'script.txt'), old = fs.readFileSync(f, 'utf8'); fs.writeFileSync(f, old + '[0:00] SEE: a hand\nHEAR: You cannot tickle yourself.\n[0:04] SEE: the brain\nHEAR: [YOU: what would you say to a friend here?]\n'); const r = run('agents.mjs', ['gate', 'script', proj]); fs.writeFileSync(f, old); return r; }, r => r.code === 2 && /\[YOU: \.\.\.\] still open/.test(r.out)],
  ['a second chat cannot take a stage in progress', () => { run('agents.mjs', ['brief', 'purpose', proj]); const r = spawnSync(process.execPath, [path.join(skill, 'scripts/agents.mjs'), 'brief', 'purpose', proj], { encoding: 'utf8', env: { ...env, CLAUDE_CODE_SESSION_ID: 'another-chat' }, cwd: skill }); return { code: r.status, out: r.stderr }; }, r => r.code === 2 && /Another chat/.test(r.out)],
  ['the tool advisor ranks what fixes a problem', () => run('advise.mjs', ['test']), r => r.code === 0],
  ['seven intake questions', () => run('project.mjs', ['questions', '--json']), r => JSON.parse(r.out).questions.length === 7],
  ['the flashing and caption check', () => run('qc.mjs', ['test']), r => r.code === 0],
  ['the pronunciation sheet', () => run('say.mjs', ['test']), r => r.code === 0],
  ['timed review notes', () => run('notes.mjs', ['test']), r => r.code === 0],
  ['the editor hand-off', () => run('handoff.mjs', ['test']), r => r.code === 0],
  ['the update check', () => run('update.mjs', ['test']), r => r.code === 0],
  ['the road adds film-set stages and keeps the stops', () => { const d = path.join(tmp, 'roadp'); fs.rmSync(d, { recursive: true, force: true }); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, 'project.json'), '{"title":"t"}'); const a = run('project.mjs', ['road', d, '--add', 'crew']), b = run('project.mjs', ['road', d, '--skip', 'light', '--why', 'x']); return { code: b.code, out: a.out + b.out }; }, r => r.code === 1 && /rights > crew > script/.test(r.out) && /never skipped/.test(r.out)],
  ['the crew check refuses an unsigned release', () => { const d = path.join(tmp, 'crewp'); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, 'crew.md'), '## Cast\n| Role | Who | Audition or why | Rate | Release signed |\n|---|---|---|---|---|\n| Girl | Mia | audition | 120 | no |\n\n## Crew\nnot needed\n'); return run('shoot.mjs', ['--check', 'crew', d]); }, r => r.code === 2 && /Release signed says "no"/.test(r.out)],
  ['every guide is one step from SKILL.md', () => { const g = fs.readdirSync(path.join(skill, 'guides')).filter(f => f.endsWith('.md')), core = fs.readFileSync(path.join(skill, 'SKILL.md'), 'utf8'), miss = g.filter(f => !core.includes('guides/' + f)), eng = fs.readFileSync(path.join(skill, 'guides', 'engines.md'), 'utf8'); for (const f of fs.readdirSync(path.join(skill, 'guides', 'tools')).filter(f => f.endsWith('.md'))) if (!eng.includes('guides/tools/' + f)) miss.push('tools/' + f + ' (not in engines.md)'); return { code: miss.length ? 2 : 0, out: miss.join(' ') }; }, r => r.code === 0],
  ['the post check catches AI tells', () => { const p = path.join(tmp, 'post.txt'); fs.writeFileSync(p, "It's not a tool, it's a crew. The result? Magic — agree?"); return run('promote.mjs', ['--check', p]); }, r => r.code === 2 && /it's not X/.test(r.out) && /em dash/.test(r.out)],
  ['the deal sheet', () => run('money.mjs', ['--test']), r => r.code === 0],
  ['the one-command wake-up', () => run('wake.mjs', ['--test']), r => r.code === 0],
  ['a 2D film starts with what works here, not an install', () => run('ways.mjs', ['--look', '2d', '--connected', '']), r => r.code === 0 && (/^A. Built in: the browser kit/m.test(r.out) || /^A. Local: Remotion[sS]*?already installed/m.test(r.out))],
  ['a series folder comes with its bible', () => { const d = path.join(tmp, 'series'); run('loop.mjs', ['channel', d, '--name', 'Lost Cities', '--kind', 'series']); return { out: ['bible.md', 'characters.md', 'world.md'].filter(f => fs.existsSync(path.join(d, f))).join() }; }, r => r.out === 'bible.md,characters.md,world.md'],
  ['an old ~/.style-bible brain moves to ~/.odysseus', () => { const h = path.join(tmp, 'home'); fs.mkdirSync(path.join(h, '.style-bible'), { recursive: true }); fs.writeFileSync(path.join(h, '.style-bible', 'brain.sqlite'), 'x');
    const r = spawnSync(process.execPath, ['--input-type=module', '-e', "await import('./scripts/oops.js'); console.log((await import('./scripts/brain-store.js')).BRAIN)"], { encoding: 'utf8', cwd: skill, env: { ...process.env, ODYSSEUS_BRAIN: '', STYLE_BRAIN: '', HOME: h, USERPROFILE: h } });
    return { code: r.status, out: r.stdout + r.stderr, moved: fs.existsSync(path.join(h, '.odysseus', 'brain.sqlite')) }; }, r => r.code === 0 && r.moved && /.odysseus/.test(r.out)],
  ['wake-up reads only and finds the work', () => run('wake.mjs', [tmp]), r => r.code === 0 && /Work in progress/.test(r.out) && /three lines/.test(r.out)],
  ['comments: corrections and criticism', () => run('comments.mjs', ['test']), r => r.code === 0],
  ['translate: letters as read, master noted', () => run('translate.mjs', ['test']), r => r.code === 0],
  ['a checked backup', () => run('archive.mjs', ['--backup', proj, '--to', path.join(tmp, 'copy')]), r => r.code === 0 && /checked/.test(r.out)],
  ['every stage names its tools', () => ({ out: ['purpose','idea','research','plan','rights','script','board','look','camera','light','make','edit','sound','finish','screen','package','publish','promote','measure','money','archive'].map(k => { try { return JSON.parse(run('project.mjs', ['stage', k, proj]).out).stage.cmds.length; } catch { return 0; } }).join() }), r => !r.out.split(',').includes('0') && r.out.split(',').length === 21],
  ['the studio checklist has no missing row', () => ({ out: read(path.join(root, 'evals/studio-checklist.md')) }), r => /\| done \|/.test(r.out) && !/\| missing \|/.test(r.out)],
  ['the credit cap', () => run('spend.mjs', ['test']), r => r.code === 0],
  ['a crash is said in plain English', () => { fs.mkdirSync(path.join(tmp, 'broken')); fs.writeFileSync(path.join(tmp, 'broken/project.json'), '{bad'); return run('spend.mjs', [path.join(tmp, 'broken')]); }, r => r.code === 1 && /settings file is broken/.test(r.out) && !/at JSON\.parse/.test(r.out)],
  ['the brain is backed up', () => run('brain.mjs', ['status']), r => fs.existsSync(path.join(env.ODYSSEUS_BRAIN, 'backups')) && fs.readdirSync(path.join(env.ODYSSEUS_BRAIN, 'backups')).length > 0],
  ['the after-release call', () => run('loop.mjs', ['test']), r => /ok/.test(r.out) && r.code === 0],
  ['the brain', () => run('brain.mjs', ['test']), r => r.code === 0],
  ['the toolbox', () => run('toolbox.mjs', ['test']), r => r.code === 0],
  ['an ad channel scores clicks and sales', () => { const r = run('loop.mjs', ['channel', path.join(tmp, 'ads'), '--name', 'Eval ads', '--for', 'reels', '--kind', 'ad']); r.ch = fs.existsSync(path.join(tmp, 'ads/channel.json')) ? read(path.join(tmp, 'ads/channel.json')) : ''; return r; }, r => /"conv"/.test(r.ch) && /"offer"/.test(r.ch)],
  ['the board', () => run('loop.mjs', ['board', tmp]), r => fs.existsSync(path.join(tmp, 'board.html'))],
  ['the watchdog closes a stalled job', () => run('watch.mjs', ['test']), r => r.code === 0],
  ['comments are sorted', () => run('comments.mjs', ['test']), r => r.code === 0],
  ['translations are checked', () => run('translate.mjs', ['test']), r => r.code === 0],
  ['the beginner demo', () => run('demo.mjs', [path.join(tmp, 'demo')]), r => r.code === 0 && fs.existsSync(path.join(tmp, 'demo/board.html')) && /SEQUEL/.test(read(path.join(tmp, 'demo/board.html')))],
  ['free and paid ways to make it', () => run('ways.mjs', ['--look', '2d']), r => /remotion/i.test(r.out)],
  ['story methods', () => run('script.mjs', ['--list']), r => r.code === 0 && r.out.length > 100],
];
// --only <words>: run only the matching command tests and print what they returned; --show-failed: print what each failing test returned
const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1] : '';
const cmds = CMDS.filter(([w]) => !only || w.includes(only)).map(([what, go, ok]) => { let pass = false, r; try { r = go(); pass = !!ok(r); } catch (err) { r = { error: String(err && err.stack || err) }; } if (only || (process.argv.includes('--show-failed') && !pass)) console.log('---- ' + what + (pass ? ' PASS' : ' FAIL') + '\n' + JSON.stringify(r).slice(0, 2500)); return { what, ok: pass }; });
fs.rmSync(tmp, { recursive: true, force: true });

// ---- score, saved per version, compared with the baseline
const reqs = (read(path.join(root, 'evals/requests.md')).match(/^## \d+\./gm) || []).length;
const R = { version, date: new Date().toISOString().slice(0, 10), rules: `${rules.filter(x => x.ok).length}/${rules.length}`, commands: `${cmds.filter(x => x.ok).length}/${cmds.length}`, requests: reqs, failed: [...rules.filter(x => !x.ok).map(x => 'rule ' + x.id + ': ' + x.what), ...cmds.filter(x => !x.ok).map(x => 'command: ' + x.what)] };
fs.mkdirSync(path.join(root, 'evals/results'), { recursive: true });
if (only) process.exit(cmds.every(c => c.ok) ? 0 : 1);
fs.writeFileSync(path.join(root, `evals/results/${version}.json`), JSON.stringify(R, null, 2) + '\n');
const bf = path.join(root, 'evals/baseline.json'), base = fs.existsSync(bf) ? JSON.parse(read(bf)) : null;
if (process.argv.includes('--save')) fs.writeFileSync(bf, JSON.stringify(R, null, 2) + '\n');
{ const tf = fs.readdirSync(path.join(root, 'evals', 'results')).filter(f => f.startsWith('triggers-')).sort().pop(); if (tf) { const t = JSON.parse(read(path.join(root, 'evals', 'results', tf))); console.log(`Trigger test (${t.version}, ${t.runs} runs): opens ${Math.round(t.opensWhenItShould * 100)}% when it should, ${Math.round(t.opensWhenItShouldNot * 100)}% on near misses. Rerun node tools/triggers.mjs --runs 3 --save after any change to the description.`); } }
{ // behaviour: the requests and pressure sheets, actually run by tools/behave.mjs (needs a signed-in claude, so not in CI)
  const ver = f => f.replace(/^behave-|\.json$/g, '').split('.').map(Number);
  const bf2 = fs.readdirSync(path.join(root, 'evals', 'results')).filter(f => /^behave-[\d.]+\.json$/.test(f)).sort((a, b) => { const x = ver(a), y = ver(b); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i]; return 0; }).pop();
  if (bf2) {
    const b = JSON.parse(read(path.join(root, 'evals', 'results', bf2)));
    R.behaviour = `${b.tests.filter(t => t.passed === t.runs).length}/${b.tests.length} (${b.version}, ${b.model})`;
    console.log(`Behaviour tests (${b.version}, ${b.model}): ${R.behaviour.split(' ')[0]} pass.${b.version === version ? '' : ` Last run on ${b.version}: before shipping a change to SKILL.md, parts/ or the agents, run node tools/behave.mjs all --save.`}`);
  } else console.log('Behaviour tests have never run: node tools/behave.mjs all --save');
}
console.log(`Odysseus ${version}: rules ${R.rules}, commands ${R.commands}, ${reqs} requests on the sheet.${R.failed.length ? '\nFailing:\n' + R.failed.map(x => '  - ' + x).join('\n') : ''}`);
const n = s => +s.split('/')[0];
const lost = base ? base.failed.length < R.failed.length || n(R.rules) < n(base.rules) || n(R.commands) < n(base.commands) : false;
if (base) console.log(lost ? `WORSE than the baseline (${base.version}: rules ${base.rules}, commands ${base.commands}). Do not ship.` : `As good as or better than the baseline (${base.version}).`);
process.exit(lost || R.failed.length ? 1 : 0);
