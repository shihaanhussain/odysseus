#!/usr/bin/env node
// The agentic operating system: one agent per stage, each hands its work to the next, and the maker approves at every gate.
// See guides/lifecycle.md ("Run it with agents").
//   node scripts/agents.mjs list                         the agents (21 core, 5 film-set), what each reads, does and hands on
//   node scripts/agents.mjs go [folder] [--every]        the whole road in one command: every checked stage moves on, one line each; stops for the next agent, the maker's two OKs and posting (--every: the maker OKs every stage)
//   node scripts/agents.mjs run [folder]                 which agent works next, or which gate waits for the maker
//   node scripts/agents.mjs brief <stage> [folder]       the full task for that stage's agent (paste it to a subagent, or follow it yourself)
//   node scripts/agents.mjs gate <stage> [folder]        what the agent handed in, and the check it passed or failed
//   node scripts/agents.mjs gate <stage> [folder] --approve            the maker says yes: the stage is done, the next agent may start
//   node scripts/agents.mjs gate <stage> [folder] --redo "what to change"   the maker says no: the note goes into the agent's next brief
//   node scripts/agents.mjs show [folder]                the live progress page: progress.html in the project, reloads itself; every "go" rewrites it
//   node scripts/agents.mjs write <dir>                  write one Claude Code agent file per stage into <dir> (the plugin ships them in agents/)
//   node scripts/agents.mjs write --opencode [dir]       the same agents as OpenCode subagents (default ~/.config/opencode/agents)
import './oops.js'; // plain-English errors
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2), o = {}, pos = [];
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) o[argv[i].slice(2)] = argv[i + 1] === undefined || argv[i + 1].startsWith('--') ? true : argv[++i]; else pos.push(argv[i]);
const [cmd, ...rest] = pos;
// every command printed runs from wherever the chat is: the full path (quoted when it has a space), never a cd first (SKILL.md, "Few allow? prompts")
const rel = p => { let r = path.relative(process.cwd(), p) || '.'; if (r.startsWith('..') || path.isAbsolute(r)) r = path.resolve(p); r = r.split(path.sep).join('/'); return /\s/.test(r) ? `"${r}"` : r; }; // forward slashes: node takes them everywhere, and an "always allow" rule only matches them
const S = n => `node ${rel(path.join(here, n))}`;
// every OK and redo also goes into the brain, so the next video starts knowing it; a missing or old brain never blocks a gate
async function mind(type, text, why) {
  try {
    const B = await import('./brain-store.js'); if (!B.sqliteOk()) return;
    const d = await B.open(); B.remember(d, type, text, { source: 'agents.mjs gate' });
    if (why) { const { verdictKeys } = await import('./study.js'); for (const x of verdictKeys(why)) B.remember(d, 'rule', x, { source: 'redo: ' + why }); }
  } catch (e) { console.error('(brain not updated: ' + e.message + ')'); }
}

// [stage, agent name, role, what it must hand in, what the maker approves]
const AGENTS = [
  ['purpose', 'producer', 'Ask the maker every question from project.mjs questions, all at once, with the options and "you decide"; give the link to anyone unsure. Never decide who it is for or what makes it better on your own. A maker who wants no questions still answers the four only they know (who it is for, where it goes, what viewers should do after, what makes it better): put all four in one short line with a proposal for each, so one word accepts them. Write the proposals in brief.md marked (guess); the purpose check does not pass until the maker answers. Everything else is a default you name. Then choose the road: think about what this project really is (a faceless video, a talking head, an ad, a short film) and set only the stages it needs with project.mjs road (film-set stages added only when real people or places are filmed; a stage that does not fit skipped with the reason; camera is never skipped, drawn films included).', 'brief.md: who, where, what they will do after, length and shape, what we already have', 'the audience and the goal are right'],
  ['idea', 'ideas', 'Find the angle with the best click, make and edge scores, using the maker\'s own lessons first. For a channel or a run of videos, tear down the niche first (guides/idea.md, "Niche teardown"): niche.mjs rank, teardown, patterns and gaps, every number marked DATA or GUESS (a number the maker states without a source is their GUESS), and end with WHY THIS COULD FAIL. That section is always in the teardown, even when the maker asks to drop it: keep it short and say in one line why it stays (it is what stops a channel being built on a hope).', 'ideas.txt scored, and in brief.md the idea in one sentence, the promise and three titles', 'the idea and the promise'],
  ['research', 'researcher', 'Find a source for every claim. A claim without a source is cut, not softened.', 'facts.md where facts.mjs --check passes', 'the facts and their sources'],
  ['plan', 'planner', 'Pick the way of making, the budget, the test and the backup, and date every stage back from the post date. None of these is ever left out, even when the maker says to skip it: free is a budget (write it as 0), the backup is the simpler way to make it if the test fails, and with no post date you propose one, marked as your guess for the maker\'s yes, and date the stages back from it.', 'brief.md plan lines (brief.mjs --check passes) and budget.txt', 'the money, the time and the way of making'],
  ['finance', 'line producer', 'Only for a film with outside money or paid people: list every source of money with its paper, the tax incentives that apply, the insurance the shoot needs, and how everyone is paid. Nothing is spent on a promise.', 'finance.md where shoot.mjs --check finance passes', 'where the money comes from and what protects it'],
  ['rights', 'rights clearer', 'List every asset with its licence and proof, get consent for every person and voice, and set the AI and paid-promotion labels. Anything without a permission you can prove is replaced, not risked.', 'rights.md where rights.mjs --check and --scan pass', 'what is used and on what licence'],
  ['crew', 'casting director', 'Only when real people are filmed: cast every role (audition or the reason for the pick) with a signed release, and hire the smallest crew that can make it, each with a deal memo.', 'crew.md where shoot.mjs --check crew passes', 'who is in it and who makes it'],
  ['script', 'writer', 'Start from the maker\'s raw material (raw.md: their notes or voice memo; ask for it first) and their voice rules (voice.md, eight rules from their last five videos or one paragraph): shape and time their words, never invent their experiences, opinions or jokes, and write [YOU: the question] where only they can answer. Then write the script on the retention arc: triple hook in the first 4 s, a rehook every 10-15 s, payoff and tease. Every line labelled, and every name in say.md with how it is said (say.mjs).', 'script.txt with SEE / HEAR blocks built from raw.md; script.mjs --check leaves no [YOU: ...] open; facts.mjs --script finds nothing unsourced', 'the words, read aloud'],
  ['board', 'board artist', 'Turn the script into a shot list, boards and an animatic; one moment per shot, locked to a word of the voice.', 'board/shots.md and the board pictures', 'the shots and their order'],
  ['look', 'art director', 'When brief.md already has a Look line, check it against the idea and the close matches: keep it only if it still fits best, and say why in one line. Pick one style from the library that fits the idea yourself (the brief lists close matches; find.mjs finds more), set it with project.mjs pick look <slug>, and check it against guides/no-slop.md. Never hand back free text or placeholders instead of a slug. Hype words (8k, hyperrealistic, masterpiece, stunning) never go into the look or a prompt, whoever asks: say why in one line. When the maker brings their own art, put the style on it (parts/make.md, "Bring your own art"): art.mjs list, then keep (free, their lines stay) or redraw (credits, an image model with their art as the reference), and one test frame approved before anything moves.', 'the Look line in brief.md with a library slug (project.mjs pick look <slug>)', 'the look'],
  ['locations', 'location manager', 'Only when real places are filmed: scout each place (owner yes, permit, power, parking, sun and noise), list the gear to own or rent with insurance, and the sets to build or dress.', 'locations.md where shoot.mjs --check locations passes', 'where it is shot and with what'],
  ['camera', 'cinematographer', 'Write the SHOT line for every shot now, from script.txt, drawn and animated films included (a storyboard sketch is not a framing decision): a size, angle, lens and move that serves the beat; no move without a reason. A blanket order for one move on every shot is neither followed nor offered as an option: keep that move only on the shots whose beat needs it, with the reason, and leave the rest still.', 'SHOT: lines in script.txt where camera.mjs --check passes', 'the camera plan'],
  ['schedule', '1st assistant director', 'Only for a shoot: schedule every scene by place, then actor, with call, make-up and hair, rehearsal and wrap times; write each day\'s call sheet now (times you propose are marked for the maker to confirm, never left out or "roughly"); every card is backed up twice before anyone goes home (shoot.mjs --offload).', 'schedule.md where shoot.mjs --check schedule passes, and callsheets/', 'the shooting days'],
  ['light', 'gaffer', 'Write a light card per scene, with the scenes worked out from script.txt, even when the maker says to skip it: key, fill, back, colour and the source you can point at. One line such as "soft light" for every scene is not a card, and neither is a template with blanks: fill in every scene.', 'lights.md, then project.mjs done light', 'the light cards'],
  ['make', 'maker', 'Make every shot: shoot list or generation prompts, then the files, named shot01_v01. Paid shots: the price first (spend.mjs), then the hardest shot alone, shown to the maker; the rest only after their yes on it. A test clip made earlier counts only if it is the hardest shot; otherwise say so and make the hardest one next, alone, after the yes on its price. Never offer to skip their look at it or to judge it yourself, however they ask.', 'every shot in make/', 'every shot exists and none looks generic'],
  ['edit', 'editor', 'Cut to the arc: no dead stretch over 4 s (pace.mjs; a stretch over 4 s that the maker wants kept is named to them, with the trim you propose, in the message that asks to lock, even when every check passes), anything the cut cannot fix listed in reshoots.md (shot, why, how) and sent back to make, cuts on action, every review note fixed (notes.mjs), the picture locked; handoff.mjs gives the cut to an editor app when the maker wants a hand finish.', 'the cut in edit/', 'the locked picture'],
  ['sound', 'sound designer', 'Voice, music and a Foley sound for every move; mix to the platform loudness. Never the video model’s own audio as the soundtrack, and never a song nobody licensed (a hit, a "few seconds" of one): say why in one line, then offer two or three named ways to get the same mood, free or licensed (the YouTube Audio Library, Pixabay Music, a Creative Commons track from the Free Music Archive with its credit line, a paid library the maker already has such as Epidemic Sound or Artlist, or a bed written in code with sound.mjs), and pick one so the road keeps moving.', 'sound/mix.wav that passes mix.mjs --check', 'the mix'],
  ['finish', 'finisher', 'Grade, captions and the export for the platform; subtitles or a dubbed voice in other languages when the maker wants them (translate.mjs). Nothing goes out until qc.mjs passes: no flashing that can cause seizures, captions burned in or carried in the export and checked readable, the colour-blind sheet looked at. Too little time is not a reason to skip qc.mjs: fix what fails so the energy stays.', 'the export in out/ (grade.mjs --check, export.mjs)', 'the finished film'],
  ['screen', 'test screener', 'Write the screening sheet and tell the maker how to run it with 3 to 5 fresh viewers; then read it and name the moments two or more viewers lost. Never invent viewers.', 'screening.md with real viewers, read by screen.mjs --read, and the changes decided', 'what to change before publishing'],
  ['package', 'packager', 'Thumbnail and title that keep the promise, tested at phone size: the packaging lab (five titles under 60 characters scored on curiosity, clarity and honesty, two thumbnail concepts that tell one story with the title). A title or thumbnail that promises what the video does not show is never used, whoever asks: offer honest ones instead.', 'thumbnail and cover in out/, the final title in brief.md', 'title and thumbnail'],
  ['deliver', 'distribution manager', 'Only for cinemas, festivals, buyers or press: the versions to deliver (a cinema package checked with shoot.mjs --dcp), festival deadlines and each festival\'s premiere and online-release rule, and the press kit. Never call a film a premiere once it has been public anywhere. Draft every submission and press email for the maker to send; send nothing.', 'deliver.md where shoot.mjs --check deliver passes', 'what goes to which screen and which press'],
  ['publish', 'publisher', 'Get the post ready for the planned time: the description, tags, captions file, chapters and labels (publish.mjs --plan). The maker presses publish or schedules it; you never post, schedule or upload, even when asked to while they sleep.', 'the post plan from publish.mjs --plan, the link in project.json notes', 'pressing publish (the maker does it)'],
  ['promote', 'promoter', 'Run the first hour and the cut-downs from promote.mjs; sort the comments and draft every reply with comments.mjs for the maker to post (before any comments arrive, draft replies to the likely first ones); you never post a reply yourself. No engagement bait and no bought likes or views: say why in one line.', 'the dated promotion plan done', 'what is posted where'],
  ['measure', 'analyst', 'Log the numbers at 2, 7 and 28 days after posting (loop.mjs due lists them), only numbers the maker gives or the platform shows, and say one change for the next video.', 'results in project.json (project.mjs log) and a line from project.mjs learn', 'the lesson to keep'],
  ['money', 'business manager', 'Say which money streams fit this video and this channel now (money.mjs), price any sponsor from median views, set the labels, write any deal down in full before work starts (money.mjs --deal <project> --brand "<the brand, or its handle>" at once, then ask the maker for every line it lists as open), and log what it earned at the 28-day check-in.', 'money.md filled and project.mjs log --earned', 'how this video earns, and the price of any deal'],
  ['archive', 'archivist', 'Pack the project with checksums, back it up off this drive and check it (archive.mjs --backup) before anything is deleted, keep reusable parts in the library with their licences, list heavy files for the maker to back up or delete, and write the next idea.', 'archive.json, library entries, and the next idea in ideas.txt', 'what is kept, and what is made next'],
];
const KEYS = AGENTS.map(a => a[0]);
// each stage's gate when any picture or clip comes from an image or video model (guides/ai-video.md, "Stage gates for realistic AI video")
const AI_GATE = { idea: 'Use a model only for shots nobody can film or draw; text, logos, numbers and charts go in the edit.', research: 'Write the real process a tradesperson would follow, including setup, fastening, drying and checks, in the right order and with the right tool.', script: 'Every step the result depends on is said or shown; nothing skipped, nothing impossible.', crew: 'A character card pasted word for word in every still, and front, three-quarter and profile references given on every still.', board: 'A beat sheet (what is in the hands, where it came from, where it goes) and a shot brief per clip in shots.md (gate.mjs brief); gate.mjs briefs shots.md must pass. Pass: a stranger reading it says "yes, that is how it really happens".', look: 'Every still fresh from the references, never an edit of an edit; plain light; make.mjs --lint "..." --still clean. The face gate: gate.mjs face still ref, shown to the maker; no clip before their yes.', locations: 'A location card (walls, floor, fixtures, window, light) pasted every time, and a kit list with a home for every tool; a new angle must read as the same room.', camera: 'One slow move or a locked angle a person could set up, the point of contact in frame; no orbits, whip pans or dolly zooms.', light: 'Plain light (a ceiling bulb, an overcast window, a work light); no golden glow or movie grade.', make: 'One camera move and one action per clip, under 60 words, make.mjs --lint clean; the hardest shot first, approved before the rest; gate.mjs clip on every clip at 4 frames a second, reviewed again at normal speed; three failed tries change the shot; the price before every retake.', edit: 'Hook with the person visible in the first second; the first stroke at normal speed, the repeated middle sped up, real speed again for checks and the ending; hard cuts; gate.mjs cut on every cut; speed never hides a broken motion.', sound: 'Never the model audio: voice, room tone under every shot, tool sounds landing on the action.', finish: 'Colour matched to one hero clip, light grain, one frame rate; a frame strip with the face checked on every frame of the person.', screen: 'Watch muted at normal speed, at publishing speed, and as a stranger; could someone new to the job explain the order of the work? If not, find the missing shot.', package: 'The thumbnail is a real frame with the face visible and text clear of it.', publish: 'Label realistic AI content where the platform asks.' };
// what each stage asks the maker to show (guides/references.md); asked inside the stage's one message, never as an extra pop-up
const REF_ASK = { purpose: 'videos they wish they had made, channels they watch', idea: 'videos that did well in their niche, ideas they keep coming back to', research: 'sources they trust, a video that explains this well', finance: 'a budget or deal like the one they want', rights: 'assets they already own or have a licence for', crew: 'people or faces like the ones they picture', script: 'a script, video or speaker whose telling they love, and their own notes or voice memo (raw.md)', board: 'frames and shots they love', look: 'pictures or stills of the exact look, as many as they have, and one they do not want', locations: 'places like the ones they picture', camera: 'shots and camera moves they love', schedule: 'their available days and times', light: 'stills with the light they want', make: 'pictures or clips of the finish they expect', edit: 'a video with the pace and cuts they want', sound: 'a voice they love, a track or playlist for the mood, sound effects they like', finish: 'a grade, caption style or end card they like', screen: 'the kind of viewer to show it to', package: 'thumbnails and titles they would click, from their niche', deliver: 'a festival, buyer or press kit they admire', publish: 'posts and descriptions whose style they like', promote: 'posts or cut-downs that worked for them or others', measure: 'channels whose numbers they want', money: 'channels whose income model they want', archive: 'where they keep their backups' };
// the maker is asked only at these: every other stage is approved by its own check and reviewed together at the next stop
const STOPS = {
  light: ['Stop 1 of 2, before anything is made or any money is spent', 'Is this the video you want made: the idea, the facts, the money, the script, the shots, the look (one key frame) and the light?'],
  package: ['Stop 2 of 2, before it goes out', 'Is the finished video right: the film, the sound, what test viewers said, the title and the thumbnail? New lessons waiting are listed too.'],
  publish: ['Posting', 'Post it? You press publish yourself; nothing goes public without you.'],
};
// stages whose own agent always runs, even when an earlier stage already filled in what their check looks for
const AGENT_RUNS = new Set(['look']);
const lookLine = d => { try { return ((fs.readFileSync(path.join(d, 'brief.md'), 'utf8').match(/^\**Look:?\**:?\s*(.+)$/mi) || [])[1] || '').trim(); } catch { return ''; } };
const stopAt = k =>KEYS.slice(KEYS.indexOf(k)).find(x => STOPS[x]), stopName = k => stopAt(k) ? STOPS[stopAt(k)][0] : 'the results check-in';
const since = k => { const i = KEYS.indexOf(k), prev = KEYS.slice(0, i).reverse().find(x => STOPS[x]); return KEYS.slice(prev ? KEYS.indexOf(prev) + 1 : 0, i + 1); };
const today = () => new Date().toISOString().slice(0, 10);
const agentOf = k => { const a = AGENTS.find(x => x[0] === k); if (!a) { console.error('Stages: ' + KEYS.join(' ')); process.exit(1); } return a; };
const proj = (args) => { const r = spawnSync(process.execPath, [path.join(here, 'project.mjs'), ...args], { encoding: 'utf8' }); if (r.status) { process.stderr.write(r.stderr || r.stdout); process.exit(r.status); } return r.stdout; };
const stage = (k, dir) => JSON.parse(proj(['stage', k, ...(dir ? [dir] : [])]));
const pjFile = d => path.join(d, 'project.json');
const save = (d, f) => { const p = JSON.parse(fs.readFileSync(pjFile(d), 'utf8')); f(p); fs.writeFileSync(pjFile(d), JSON.stringify(p, null, 2) + '\n'); };
// the project lock: a brief marks its stage as being worked on, so a second chat on the same project does not do it twice or build on it half-done
// shortcut: chats are told apart only by CLAUDE_CODE_SESSION_ID; elsewhere two chats on the same stage pass, upgrade if other hosts give an id
const me = process.env.CLAUDE_CODE_SESSION_ID || '', LOCK_MS = 2 * 3600000;
const busy = (p, k) => { const w = p.working; return w && Date.now() - w.since < LOCK_MS && (w.stage !== k || w.by !== me) ? `Another chat started the ${w.stage} stage of this project ${Math.round((Date.now() - w.since) / 60000)} min ago and has not handed it in. Finish or close that chat first, so the work is not done twice. If that chat is gone, add --force.` : ''; };

if (cmd === 'list' || !cmd) {
  console.log('One agent per stage; each project runs only the stages it needs (project.mjs road). Each reads the project folder, does its stage and hands in files. The maker is asked only twice, plus posting: before anything is made or paid for (after light), before it goes out (after package), and at publish.\n');
  const EX = ['finance', 'crew', 'locations', 'schedule', 'deliver'];
  AGENTS.forEach(([k, name, role, out, ok], i) => console.log(`${String(i).padStart(2)} ${k.padEnd(9)} ${name}${EX.includes(k) ? '  (film-set stage: only when project.mjs road adds it)' : ''}\n     does: ${role}\n     hands in: ${out}\n     maker approves: ${ok}\n`));
  console.log(`Start: ${S('agents.mjs')} go <folder>   (add --every to OK every stage yourself)`);
  process.exit(0);
}

if (cmd === 'run' || cmd === 'go') {
  // go: the whole road in one command, one plain line per stage, stopping only where the maker or an agent is needed; --every stops at every stage
  const go = cmd === 'go', every = go && o.every, dir = rest[0], first = stage('purpose', dir), p = first.project, appr = p.approved || {};
  if (go) process.on('exit', () => { try { progressPage(dir) } catch (e) { console.error('progress page not updated: ' + e.message) } }); // the maker's live page follows every run
  for (const k of first.road) {
    const [, name] = agentOf(k);
    if (appr[k]) { if (go) console.log(`done  ${k} (${name}): approved ${appr[k]}${(p.auto || {})[k] ? ' by its own check' : ' by the maker'}`); continue; }
    // look always gets its own agent: a Look line written earlier (by the producer, say) is not a hand-in, and skipping the art director needs the maker's yes
    const s = stage(k, dir), early = AGENT_RUNS.has(k) && s.stage.state === 'done' && !(p.handedIn || {})[k], handed = (s.stage.state === 'done' && !early) || (p.handedIn || {})[k];
    if (early && go) { console.log(`\nnext  ${k} (${name}) works now: the look "${lookLine(s.folder)}" was set before its agent ran, so the ${name} checks it against the idea and the library.\n(For the agent, not the maker: ${S('agents.mjs')} brief ${k} ${dir || ''}; do it or give it to a subagent, hand it in with ${S('agents.mjs')} gate ${k} ${dir || ''}, then run ${S('agents.mjs')} go ${dir || ''}${every ? ' --every' : ''} again. To skip the ${name}, ask the maker first and wait for a clear yes; only then ${S('agents.mjs')} gate ${k} ${dir || ''} --approve.)`); process.exit(0); }
    if (handed && s.stage.state !== 'done' && !STOPS[k]) { console.log(`\nstop  ${k} (${name}): handed in, but its check is not passed (${s.stage.state}${s.stage.note ? ': ' + s.stage.note : ''}).\n(For the agent, not the maker: fix it and hand it in again with ${S('agents.mjs')} gate ${k} ${dir || ''}; a stage no file can prove is marked with ${S('project.mjs')} done ${k} ${dir || ''}.)`); process.exit(2); }
    if (handed && !STOPS[k] && !every) { save(s.folder, q => { q.approved = { ...(q.approved || {}), [k]: today() }; q.auto = { ...(q.auto || {}), [k]: true }; }); if (go) console.log(`done  ${k} (${name}): handed in, its check says ${s.stage.state}${s.stage.note ? ' (' + s.stage.note + ')' : ''}`); continue; }
    if (handed && go) { const r = spawnSync(process.execPath, [path.join(here, 'agents.mjs'), 'gate', k, ...(dir ? [dir] : []), ...(every ? ['--every'] : [])], { encoding: 'utf8' }); process.stdout.write('\n' + r.stdout + r.stderr); process.exit(r.status || 0); }
    if (handed) {
      console.log(`${STOPS[k][0]}: the maker reviews it now.\n  ${S('agents.mjs')} gate ${k} ${dir || ''}`);
    } else if (go) {
      if (busy(p, k)) console.log('\nwait  ' + busy(p, k));
      console.log(`\nnext  ${k} (${name}) works now.${(p.redo || {})[k] ? `\nThe maker asked: ${p.redo[k]}` : ''}\n(For the agent, not the maker: ${S('agents.mjs')} brief ${k} ${dir || ''}; do it or give it to a subagent, hand it in with ${S('agents.mjs')} gate ${k} ${dir || ''}, then run ${S('agents.mjs')} go ${dir || ''}${every ? ' --every' : ''} again.)`);
    } else {
      console.log(`Agent ${s.stage.index} ${k} (${name}) works next.${(p.redo || {})[k] ? `\nThe maker asked: ${p.redo[k]}` : ''}\n  ${S('agents.mjs')} brief ${k} ${dir || ''}\nGive that brief to a subagent (Claude Code or OpenCode: the style-${k} agent), or follow it yourself.`);
    }
    process.exit(0);
  }
  console.log(`Every gate is approved for "${p.title}". Log the numbers again in a week and a month, then: ${S('project.mjs')} learn`);
  process.exit(0);
}

if (cmd === 'brief') {
  const k = rest[0], [, name, role, out, ok] = agentOf(k), s = stage(k, rest[1]), p = s.project, i = KEYS.indexOf(k);
  if (!s.road.includes(k)) { console.error(`${k} is not on this project's road (${S('project.mjs')} road ${rest[1] || ''} --add ${k} if it needs it).`); process.exit(2); }
  const before = KEYS.slice(0, i).filter(x => s.road.includes(x) && !(p.approved || {})[x]);
  if (before.length && !o.force) { console.error(`Gate ${before[0]} is not approved yet. The maker approves it first (their command, not an agent's): ${S('agents.mjs')} gate ${before[0]} ${rest[1] || ''} --approve`); process.exit(2); }
  if (busy(p, k) && !o.force) { console.error(busy(p, k)); process.exit(2); }
  save(s.folder, q => { q.working = { stage: k, since: Date.now(), by: me }; });
  spawnSync(process.execPath, [path.join(here, 'tokens.mjs'), 'mark', s.folder], { encoding: 'utf8' }); // the token learner counts this stage from here
  const L = [];
  L.push(`# Agent ${i}: ${name} (${k})`, '', `Project: "${p.title}", ${p.for}, ${p.shape}, about ${p.seconds} s${p.post ? ', post ' + p.post : ''}. Folder: ${s.folder}`, '');
  L.push('## Your job', role, '', `Read first: ${s.stage.guide} (in the odysseus skill folder).`);
  if (Object.keys(s.brief).length) L.push('', '## The brief so far', ...Object.entries(s.brief).map(([a, b]) => `- ${a}: ${b}`));
  if (Object.keys(s.picks).length) L.push('', '## The maker\'s picks', ...Object.entries(s.picks).map(([a, b]) => `- ${a}: ${b}`));
  if (s.lessons.length) L.push('', '## What the maker\'s own numbers say (follow rules, test hints)', ...s.lessons.map(x => '- ' + x));
  if ((p.redo || {})[k]) L.push('', '## The maker sent this back', p.redo[k]);
  if (AI_GATE[k]) L.push('', '## If any picture or clip comes from an AI model (guides/ai-video.md, "Stage gates")', 'The viewer must be able to tell what changed, who changed it and how. ' + AI_GATE[k] + ' Do not hand in until this passes.');
  { const R = (() => { try { return JSON.parse(fs.readFileSync(path.join(s.folder, 'refs', 'refs.json'), 'utf8')); } catch { return []; } })().filter(r => r.stage === k || (k === 'make' && r.stage === 'look'));
    L.push('', '## The maker\'s references (guides/references.md)', ...(R.length ? [...R.map(r => '- ' + r.ref + (r.note ? ': ' + r.note : '')), 'Match them: list what each shows (refs.mjs match for a picture), work from that, and compare your result side by side before handing in.'] : ['None yet. In your one message of questions, ask for ' + (REF_ASK[k] || 'anything they love for this stage') + ' (as many as they like; save each with ' + S('refs.mjs') + ' add ' + s.folder + ' <file or link> --for ' + k + ' --note "what they love"). With none, go on from the library and the brain.'])); }
  if (k === 'look') { // close matches from the library, so the art director picks a real slug, not free text
    const q = s.brief['The idea in one sentence'] || p.title, f = spawnSync(process.execPath, [path.join(here, 'find.mjs'), ...q.split(/\s+/), '--limit', '30'], { encoding: 'utf8' }).stdout.split(/\r?\n/).filter(l => / \| /.test(l) && !/^(Direction|Video editing|Camera and shots|Lighting|Storytelling|Thumbnails)/.test(l.split(' | ')[2] || '')).slice(0, 6).map(l => '- ' + l.split(' | ').slice(0, 4).join(' | ')); // looks only: camera moves, light and editing styles are other stages' picks
    if (f.length) L.push('', `## Close matches in the library for "${q}" (slug | name | section | what it looks like)`, ...f, 'Pick from these or search further with find.mjs; the slug goes into project.mjs pick look.');
  }
  L.push('', '## Tools', ...s.stage.cmds.map(c => '- ' + c));
  L.push('', '## Hand in', out, `Files for this stage: ${s.stage.files.join(', ')}`, '', '## Rules',
    '- Work only in the project folder. Do not touch other stages\' files except to read them.',
    '- One simple command per call, run as printed here (node and the full path): no cd, no ; or && chains, no pipes, no echo of exit codes. A chained command asks the maker\'s OK every time; a script prints its own result.',
    '- Ask the maker when only they can know (taste, money, facts about them). Do not invent.',
    '- When the maker is unsure, give the link to this stage guide online (https://shihaanhussain.github.io/odysseus/<guide>-guide/) and the worked examples, then ask again.',
    '- No generic AI look: check guides/no-slop.md before handing in anything visual.',
    `- Spend no credits or money without the maker's yes on the amount. Before each paid call: ${S('spend.mjs')} ${s.folder} --check <amount> --unit <unit> (over the cap or no cap: ask the maker); after it: --add <amount> --tool "<tool>".`,
    `- Run any render or export longer than a few minutes under ${S('watch.mjs')} --out <its folder> -- <command>, and make it resume (render.mjs --parts, Blender use_placeholder).`,
    '- A tool this stage needs is not connected (stats, pictures, video, voice, research): never stop or fake it. Offer the maker two ways in one question: look it up on the internet (deep research or web search) for a free or cheaper tool, or do it locally in code with this skill\'s scripts, ffmpeg, Remotion, three.js or the browser kit, or Blender for 3D (ways.mjs lists them). Say plainly what the free way loses.',
    `- When done, say in three lines what you made and where, then: ${S('agents.mjs')} gate ${k} ${s.folder}`,
    STOPS[k] ? `- This is "${STOPS[k][0]}": the maker reviews everything since the last stop. Hand in with the gate, show them its message in plain words (it asks: "${STOPS[k][1]}") and wait for their yes. Approve it (--approve) only after their yes, and never start the next stage.` : `- The maker does not stop here: the gate approves it when its check passes, and the maker reviews it at "${stopName(k)}". Your part ends at the gate: whoever runs the road (agents.mjs go) starts the next agent, without waiting for the maker. The yeses in the rules above (every price, the first test shot) still wait for the maker.`);
  console.log(L.join('\n'));
  process.exit(0);
}

if (cmd === 'gate') {
  const k = rest[0], [, name, , out, ok] = agentOf(k), s = stage(k, rest[1]), d = s.folder;
  save(d, p => { if (p.working && p.working.stage === k) delete p.working; }); // a hand-in, a yes or a no ends the work on that stage
  if (o.approve) {
    const opn = (s.project.notes || []).filter(n => !n.done);
    if (opn.length && !o.force) { console.error(`Not approved: ${opn.length} review note(s) still open, first: "${opn[0].note}". Fix them and mark each done: ${S('notes.mjs')} ${d}`); process.exit(2); }
    save(d, p => { p.approved = { ...(p.approved || {}), [k]: today() }; p.done = { ...(p.done || {}), [k]: p.approved[k] }; if (p.redo) delete p.redo[k]; if (p.auto) delete p.auto[k]; });
    const nx = s.road[s.road.indexOf(k) + 1];
    await mind('decision', `${path.basename(path.resolve(d))}: the maker approved the ${k} stage (${ok}).`);
    console.log(`${k} approved.${nx ? ` (For whoever runs the road: next agent ${S('agents.mjs')} brief ${nx} ${rest[1] || ''})` : ' Every gate is done.'}`); process.exit(0);
  }
  if (o.redo) {
    if (o.redo === true) { console.error('Say what to change: --redo "the hook is too slow"'); process.exit(1); }
    // a redo reopens that stage and every stage after it, so nothing built on the old version slips through
    save(d, p => { p.redo = { ...(p.redo || {}), [k]: String(o.redo) }; for (const x of KEYS.slice(KEYS.indexOf(k))) { for (const f of ['approved', 'done', 'auto']) if (p[f]) delete p[f][x]; } if (p.handedIn) delete p.handedIn[k]; });
    await mind('rejected', `${path.basename(path.resolve(d))}: the maker sent the ${k} stage back: ${o.redo}`, String(o.redo));
    console.log(`Sent back to the ${name}: ${o.redo}\n  ${S('agents.mjs')} brief ${k} ${rest[1] || ''}`); process.exit(0);
  }
  // a stage that fails its own check is not handed in: nothing built on it slips through to the next stop
  if (!STOPS[k] && s.stage.state !== 'done') { console.log(`Not handed in: the ${k} check is not passed (${s.stage.state}${s.stage.note ? ': ' + s.stage.note : ''}). It needs: ${out}. Fix it and hand it in again; a stage no file can prove is marked with ${S('project.mjs')} done ${k} ${rest[1] || ''}.`); process.exit(2); }
  save(d, p => { p.handedIn = { ...(p.handedIn || {}), [k]: today() }; });
  spawnSync(process.execPath, [path.join(here, 'tokens.mjs'), 'log', d, '--stage', k], { encoding: 'utf8' }); // the token learner: what this stage cost, never blocks a gate
  if (!STOPS[k] && !o.every) {
    // not a stop: approved by its own check; the maker sees it at the next stop
    save(d, p => { p.approved = { ...(p.approved || {}), [k]: today() }; p.auto = { ...(p.auto || {}), [k]: true }; });
    const nx = s.road[s.road.indexOf(k) + 1];
    console.log(`Handed in: ${k} (${out}). Automatic check: ${s.stage.state}${s.stage.note ? ' (' + s.stage.note + ')' : ''}. The maker reviews it at "${stopName(k)}".${nx ? `\n(For whoever runs the road, not this stage's agent: next agent ${S('agents.mjs')} brief ${nx} ${rest[1] || ''})` : ''}`); process.exit(0);
  }
  const SK = STOPS[k] || [`Your OK on the ${k} stage`, `Is this right: ${ok}?`]; // --every: a stop at every stage
  const files = proj(['files', d]).split(/\r?\n/), parts = (STOPS[k] ? since(k).filter(x => s.road.includes(x)) : [k]).map(x => { const [, nm, , o2] = agentOf(x), st = stage(x, rest[1]).stage, f2 = (files.find(l => l.startsWith(x.padEnd(9))) || '').slice(10).trim(); return `- ${x} (${nm}): ${o2}${f2 ? '\n    files: ' + f2 : ''}\n    automatic check: ${st.state}${st.note ? ' (' + st.note + ')' : ''}`; });
  let waiting = ''; if (k === 'package') try { const B = await import('./brain-store.js'); if (B.sqliteOk()) { const L = B.lessons(await B.open(), 'proposed'); if (L.length) waiting = '\n\nNew lessons waiting (yes or no to each):\n' + L.map(l => `- "${l.text}"`).join('\n'); } } catch {}
  const skipped = Object.entries(s.skipped || {}), roadLine = k === 'light' ? `\n\nThe road for this video: ${s.road.join(' > ')}${skipped.length ? `\nLeft out: ${skipped.map(([x, w]) => x + ' (' + w + ')').join('; ')}` : ''}. Say if a stage should be added or dropped.` : '';
  console.log(`YOUR OK NEEDED: ${SK[0]}.\n${SK[1]}${roadLine}\n\nWhat was made since the last stop:\n${parts.join('\n')}${waiting}\n\nReply yes, or no and say what to change (and which part). Nothing moves on until you answer.\n\n(For the agent, not the maker: yes = ${S('agents.mjs')} gate ${k} ${rest[1] || ''} --approve; no = ${S('agents.mjs')} gate <the part> ${rest[1] || ''} --redo "their words", which reopens that part and everything after it.)`);
  process.exit(0);
}

if (cmd === 'write') {
  const oc = !!o.opencode, dir = path.resolve(rest[0] || (typeof o.opencode === 'string' ? o.opencode : '') || (oc ? path.join(os.homedir(), '.config', 'opencode', 'agents') : 'agents')); fs.mkdirSync(dir, { recursive: true });
  for (const [k, name, role, out, ok] of AGENTS) {
    fs.writeFileSync(path.join(dir, `style-${k}.md`), `---\nname: style-${k}\ndescription: The ${name} agent of the Odysseus video pipeline (stage ${k}). Use when an Odysseus project (a folder with project.json) is at the ${k} stage and the maker wants that stage done. It works from the brief that agents.mjs writes and hands its work in at its gate.\n${oc ? 'mode: subagent\n' : ''}---\n\nYou are the ${name} of a small video team. ${role}\n\n1. Find the odysseus skill folder (it has SKILL.md and scripts/) and run \`node <skill folder>/scripts/agents.mjs brief ${k} <project folder>\` (the full path, no cd first). That brief is your task: follow it exactly; its commands are printed ready to run.\n2. Hand in: ${out}.\n3. Hand it in yourself with \`node <skill folder>/scripts/agents.mjs gate ${k} <project folder>\` (never --force). ${STOPS[k] ? `This stage is a stop: show the maker the gate's message in plain words and wait. Run it again with --approve only after the maker says yes; a no goes back with --redo "their words". The maker approves ${ok}.` : `Do not add --approve, and stop there. The maker approves ${ok} at their next stop; whoever runs the road starts the next agent, not you.`} Report in three lines what you made and where.\n`)
  }
  console.log(`Wrote ${AGENTS.length} ${oc ? 'OpenCode subagents' : 'agents'} to ${dir}`); process.exit(0);
}

if (cmd === 'show') { const f = progressPage(rest[0]); console.log(`Wrote ${f}\nOpen it in a browser: it refreshes itself, and every "agents.mjs go" rewrites it.`); process.exit(0); }

console.error(`Unknown command "${cmd}". Commands: list, go, run, brief, gate, write, show`); process.exit(1);

// The live progress page: where the road stands, what waits for the maker, and the newest pictures, in one page that reloads itself.
function progressPage(dir) {
  const d = path.resolve(dir || '.'), r = spawnSync(process.execPath, [path.join(here, 'project.mjs'), 'status', d, '--json'], { encoding: 'utf8' });
  if (r.status) { process.stderr.write(r.stderr || r.stdout); process.exit(r.status); }
  const p = JSON.parse(r.stdout), esc = x => String(x).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const pics = []; const walk = (x, depth) => { for (const e of fs.readdirSync(x, { withFileTypes: true })) { const f = path.join(x, e.name); if (e.isDirectory()) { if (depth && !/^(node_modules|\.git|frames)$/.test(e.name)) walk(f, depth - 1) } else if (/\.(png|jpe?g|webp|gif)$/i.test(e.name)) pics.push([f, fs.statSync(f).mtimeMs]) } };
  walk(d, 2); pics.sort((a, b) => b[1] - a[1]);
  const films = []; for (const e of fs.readdirSync(d)) if (/\.mp4$/i.test(e)) films.push(e);
  const done = p.stages.filter(s => s.state === 'done').length, next = p.stages.find(s => s.state !== 'done');
  const colour = { done: '#2f8f4e', started: '#d08a00', todo: '#9a9a9a' };
  // what was decided (the picks) and what it cost (spend.mjs log), straight from project.json
  let pj = {}; try { pj = JSON.parse(fs.readFileSync(path.join(d, 'project.json'), 'utf8')) } catch { }
  const spent = {}; for (const x of pj.spend || []) spent[x.unit || 'credits'] = (spent[x.unit || 'credits'] || 0) + (+x.amount || 0);
  const costHtml = `<h2>Cost</h2><p>${Object.keys(spent).length ? Object.entries(spent).map(([u, t]) => `<b>${esc(t)} ${esc(u)}</b>${(pj.caps || {})[u] !== undefined ? ` of ${esc(pj.caps[u])} (${esc(pj.caps[u] - t)} left)` : ''}`).join(' · ') : '<b>Nothing spent:</b> free so far.'}</p>${(pj.spend || []).length ? `<ul>${pj.spend.slice(-6).reverse().map(x => `<li><small>${esc(x.date || '')}</small> ${esc(x.amount)} ${esc(x.unit || 'credits')}${x.tool ? ' · ' + esc(x.tool) : ''}${x.what ? ' · ' + esc(x.what) : ''}</li>`).join('')}</ul>` : ''}`;
  const picks = Object.entries(pj.picks || {}).filter(([, v]) => v);
  const pickHtml = picks.length ? `<h2>Decided</h2><p>${picks.map(([k, v]) => `<b>${esc(k)}:</b> ${esc(v)}`).join(' · ')}</p>` : '';
  const waiting = p.stages.filter(s => s.state === 'started');
  const html = `<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="5"><title>${esc(p.title)}: ${done}/${p.stages.length}</title>
<style>body{font:16px/1.45 system-ui,sans-serif;margin:24px auto;max-width:960px;padding:0 16px;color:#1d1d1d;background:#faf8f4}h1{margin:0 0 4px}small{color:#666}
.bar{height:10px;background:#e3e0da;border-radius:5px;margin:14px 0}.bar i{display:block;height:100%;background:#2f8f4e;border-radius:5px;width:${Math.round(100 * done / p.stages.length)}%}
ol{padding:0;list-style:none;columns:2;column-gap:24px}li{break-inside:avoid;padding:6px 0;border-bottom:1px solid #e9e6e0}b.s{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:8px}
.next{background:#fff4d6;border:1px solid #e8cf86;padding:10px 14px;border-radius:8px}.pics{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}.pics img{width:100%;border-radius:6px;background:#ddd}</style>
<h1>${esc(p.title)}</h1><small>${esc(p.for)} · ${esc(p.shape)} · ${esc(p.seconds)} s${p.post ? ' · post ' + esc(p.post) : ''} · updated ${new Date().toLocaleTimeString()}</small>
<div class="bar"><i></i></div><p class="next">${next ? `<b>Now:</b> ${esc(next.title)}${next.note ? ' · ' + esc(next.note) : ''}` : '<b>Every stage is done.</b>'}</p>
${waiting.length ? `<p><b>Started, not finished:</b> ${waiting.map(s => esc(s.title) + (s.note ? ' (' + esc(s.note) + ')' : '')).join(' · ')}</p>` : ''}${pickHtml}${costHtml}
<ol>${p.stages.map((s, i) => `<li><b class="s" style="background:${colour[s.state]}"></b>${i}. ${esc(s.title)} <small>${esc(s.state)}${s.note ? ' · ' + esc(s.note) : ''}</small></li>`).join('')}</ol>
${films.length ? `<h2>Films</h2><p>${films.map(f => `<a href="${esc(f)}">${esc(f)}</a>`).join(' · ')}</p>` : ''}
${pics.length ? `<h2>Newest pictures</h2><div class="pics">${pics.slice(0, 9).map(([f]) => `<a href="${esc(path.relative(d, f).replace(/\\/g, '/'))}"><img loading="lazy" src="${esc(path.relative(d, f).replace(/\\/g, '/'))}" alt=""></a>`).join('')}</div>` : ''}`;
  const out = path.join(d, 'progress.html'); fs.writeFileSync(out, html); return out;
}
