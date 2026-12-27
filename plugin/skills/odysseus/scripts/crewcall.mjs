import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { carries } from './levelonce.mjs';
import { roleRows, callRoles, castOf, checkTable, formatOf } from './roles.mjs';
export { TABLE, castLine, castGaps, uncalled, idleCast, formatOf } from './roles.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
// The folder beside "skills" is ours only inside the plugin itself (its manifest sits there too). A skill installed alone lives under
// a folder named "skills" as well (~/.claude/skills, ~/.agents/skills, ~/.config/opencode/skills, a project's .claude/skills): the
// "agents" folder beside it is then the maker's own, or missing, and is never read or written. Those installs get the same cards
// per project, in a folder named after the scripts that write them: a skill update makes a new set, and no set is ever
// rewritten while another chat reads it. Nothing is written into the installed skill.
export function agentFolder(project) {
  const root = path.resolve(here, '../../..'), shipped = path.join(root, 'agents');
  if (path.basename(path.resolve(here, '../..')) === 'skills' && fs.existsSync(shipped)
    && ['.claude-plugin', '.codex-plugin'].some(m => fs.existsSync(path.join(root, m, 'plugin.json')))) return shipped;
  const made = createHash('sha256');
  for (const f of ['crewcall.mjs', 'roles.mjs', 'agents.mjs', 'departments.json', 'models.json']) if (fs.existsSync(path.join(here, f))) made.update(fs.readFileSync(path.join(here, f)));
  const dir = project ? path.join(project, 'studio/agents', made.digest('hex').slice(0, 12)) : fs.mkdtempSync(path.join(os.tmpdir(), 'crew-cards-'));
  if (!project || !fs.existsSync(dir)) {
    // Publish a complete directory at once. A simultaneous brief may win.
    fs.mkdirSync(path.dirname(dir), { recursive: true });
    const work = project ? fs.mkdtempSync(dir + '-') : dir;
    const r = spawnSync(process.execPath, [path.join(here, 'agents.mjs'), 'write', work], { encoding:'utf8' });
    if (r.status !== 0) throw Error(r.stderr || 'Could not generate standalone crew cards');
    if (project) {
      try { fs.renameSync(work, dir); }
      catch (e) { if (!fs.existsSync(dir)) throw e; fs.rmSync(work, { recursive: true, force: true }); }
    }
  }
  return dir;
}
// A coverage row is also the source for the printed rule card.
function row(name, call, inputs, output, handoff, rule, pass, fault) {
  return { name, call, inputs, output, handoff, card: rule, pass, fault, test: 'crewcall-test.mjs' };
}
export const rows = {
  ghost: row('Mentes', 'Every project, all platforms, before planning', 'project.json caps, mentes.caps, mentes.notes and open studio notes', 'studio/limits.json', 'Owner to Mentes to Agamemnon',
    'Executive producer, above Agamemnon: you have the last word on budget and studio notes, inside the maker\u2019s own cap. Set a tighter limit in project.json mentes.caps and your notes in mentes.notes; spend.mjs --check holds every paid call to the lower of the two caps. Never raise the maker\u2019s cap, never authorize spending: a limit above the cap goes back to the maker. Every limit adds up from its own lines and names its unit. Step in creatively only on escalation.',
    'agents.mjs brief locks studio/limits.json from the maker\u2019s record, and spend.mjs --check 2 passes under a Mentes limit of 2', 'spend.mjs --check 3 under a Mentes limit of 2 (maker\u2019s cap 10) is refused with no receipt; an altered limits.json and a limit above the cap are refused'),
  agamemnon: row('Agamemnon', 'Every project, all platforms, at each stage', 'studio/limits.json and project.json road, post date, spend and tokens', 'studio/plan.json', 'Mentes to Agamemnon to Odysseus. Departments report back through Odysseus and Agamemnon to Mentes',
    'Producer, day to day: schedule the stages still open, never before the stage each one needs, back from the maker\u2019s own date only. Log every step\u2019s tokens and credits by unit, each total the sum of its own lines, and flag any overrun to Mentes. A free tool first; a paid one only after the free one failed on a real shot, the price said and the maker\u2019s yes. Never promise a date or approve a purchase. Run agents.mjs go <folder> to refresh the plan.',
    'agents.mjs go writes studio/plan.json: the first open stage first, tokens and credits equal to the sum of their lines, the last day on the maker\u2019s date', 'A plan replaced with an unlimited budget is refused; spending over the limit stops the brief'),
  megamind: row('Megamind', 'Every project brief, all platforms', 'Approved lessons in brain-store.js and the current stage', 'studio/lessons.json', 'Owner and past projects to Megamind to each department',
    'Give the latest approved lessons to every brief, so a finding becomes a fix in the next one and each video beats the last. Store a finding with agents.mjs lesson <folder> --note "finding and check"; it waits for the maker\u2019s yes. Results are the maker\u2019s own dashboard numbers, never public counts. Never approve your own proposal.',
    'The approved lesson is named in the next brief and the second delivery beats the first on the measured marker, both passing delivercheck.mjs', 'A lesson still waiting for the maker\u2019s yes stays out of the brief'),
  athena: row('Athena', 'Video finish, package, deliver and publish on every platform, on the delivered film', 'out/ movies with their sound, and the review her engine keeps for that exact file', 'studio/taste.json', 'Odysseus to Athena to Odysseus and the owner',
    'Judge taste on the delivered film itself, picture and sound, never on the script or the paperwork, against the best work of its kind. Your engine does the judging (athena.mjs and guides/athena.md): call it, never copy it. Run node scripts/agents.mjs review <folder>: it asks the engine (athena.mjs film <folder>) whether this exact export was watched and heard, and refuses when it was not, when the export changed after the review, or when it has no sound and project.json does not say "silent": true. Your review is separate from the Watchdog\u2019s. Quote both sides of any contradiction with its timecode, put first the note that would change the decision, and state the strongest point against your own verdict. You advise; you never approve for the maker. The maker switches you off for one project with "athena": {"off": "why"} in project.json, and back on by taking that line out.',
    'agents.mjs gate finish passes Athena once the engine says it reviewed picture and audio of that file, and a film silent on purpose is not blocked', 'No engine, no review, a changed movie, or a missing or silent sound track with no "silent": true each stop the gate'),
  // Colour, mix and master, each its own agent with its own locked output, in this order (owner, 20 Dec; rules of 21 Dec for sound, mix, master)
  chloris: row('Chloris', 'Every video at the finish gate, all platforms, short or long', 'make/ shots, the hero shot (project.json "hero", or the one shot with hero in its name) and the out/ movies', 'studio/grade.json', 'Finisher to Chloris to Thelxiepeia',
    'Colourist: every shot graded to one hero shot, so the film reads as one film. Your kit, in order: balance before any look; grade each shot to the hero (node scripts/grade.mjs shot.mp4 make/shot.mp4 --match make/hero.mp4); skin stays skin; no crushed blacks or blown whites unless chosen (grade.mjs --check, --scopes); judge against the masters (crew.mjs --colourists list). The hero is the maker\u2019s or the director\u2019s pick: with several shots and none named you ask, you never pick one. You never sign your own grade: agents.mjs gate finish measures every shot in make/ against the hero (colourmatch.mjs: brightness, both colour axes and contrast, limit 12 levels) and locks studio/grade.json with each file\u2019s hash and distance; Thelxiepeia\u2019s lock rests on yours. A scene lit apart on purpose (night, a flashback) is the maker\u2019s to name, never yours: "chloris": {"scenes": {"night": ["5.mp4", "6.mp4"]}}, and its first shot is that scene\u2019s hero. Never skipped because a piece is short. Say what was measured: with no separate shots in make/ the gate reads the delivered film\u2019s own cuts and says that no match to a hero was measured. The maker switches you off for one project with "chloris": {"off": "why"} in project.json, and back on by taking that line out.',
    'agents.mjs gate finish locks studio/grade.json: every shot in make/ within 12 levels of the hero, each with its hash, and a Chloris line in studio/run.log', 'One shot graded off the hero is refused by name until grade.mjs --match brings it back; several shots with no hero named are asked about; a named night scene is held to its own hero; a grade.json written by hand is refused'),
  thelxiepeia: row('Thelxiepeia', 'Every video with sound at the finish gate, all platforms, short or long, after Chloris', 'sound/mix.wav, the stems as mixed and the receipt in sound/stems/ (mix.mjs --stems), and studio/grade.json', 'studio/mix.json', 'Chloris to Thelxiepeia to Molpe',
    'Re-recording mixer: one mix from every layer, made in one pass: node scripts/mix.mjs --voice sound/voice.wav --music sound/music.wav --sfx sound/sfx.wav --ambience sound/room.wav sound/mix.wav --for <platform> --stems sound/stems. Your kit: dialogue always clear above the music, the music at least 16 LU under the voice wherever the voice speaks; every movement has its sound; room tone under every shot, no silence the sound plan did not place; a living mix, never a flat wall: a range of 3 LU or more, or, when a steady narrator reads under 3, a bed that comes up in his pauses and effects that stand out, both measured on the stems (the refusal names the flag and the number that fix it) (a piece under 10 s is too short for a range to be measured: the gate says so and you listen); judge against the masters (crew.mjs --sound list); levelled once, on the whole mix. No layer is left out because the piece is short: a layer the film truly has none of is the maker\u2019s to say, "thelxiepeia": {"without": {"music": "why"}}, and so is a mix flat on purpose, {"flat": "why"}, which switches off nothing else. A cut with its own timeline (the Short beside the long film) has its own mix, sound/shorts/mix.wav with sound/shorts/stems, measured the same way. You never sign your own mix: agents.mjs gate finish measures it (voiceclear.mjs --lead 16 on the stems as mixed, mix.mjs --check on the mix) and locks studio/mix.json on top of Chloris\u2019s lock; Molpe masters only from that lock. Say what was heard: these numbers are levels and timing, and nobody has listened until a person or Athena did. The maker switches you off for one project with "thelxiepeia": {"off": "why"} in project.json, and back on by taking that line out.',
    'agents.mjs gate finish locks studio/mix.json: the voice at least 16 LU over the music on the stems as mixed, every layer heard, range 3 LU or more, or under 3 with the bed rising in the pauses and the effects standing out (said as not measured under 10 s), resting on the grade lock', 'Music over the voice, a flat mix (under 3 LU with no pause, no bed heard in the pauses or no effect standing out), a missing layer, a mix with no receipt or changed after it, and a film called silent that has sound are each refused'),
  molpe: row('Molpe', 'Every video with sound at the finish gate, one master per platform, short or long, after Thelxiepeia', 'out/ movies, each named for its platform, and studio/mix.json', 'studio/master.json', 'Thelxiepeia to Molpe to Athena and the owner',
    'Mastering engineer: one master per platform, made from Thelxiepeia\u2019s locked mix and levelled once (export.mjs and finish.mjs leave a levelled mix alone), never from stems levelled one by one: node scripts/export.mjs film.mp4 out --for shorts,youtube names each master after its platform. Your kit: loudness within 1 LU of the platform\u2019s target (-14 LUFS for YouTube, Shorts, Reels and TikTok, -16 podcasts, -23 broadcast); true peak at or under -1 dBTP; no sample at full scale; no digital silence; sound hits at least 4 in every 10 s; then listen three ways: phone speaker, earbuds, headphones; judge against the masters (crew.mjs --sound list). A master whose platform nobody named is asked about, never given a guessed target. You never sign your own master: agents.mjs gate finish measures every file (soundcheck.mjs --for <platform>) compares its sound with the locked mix step by step, and locks studio/master.json on top of Thelxiepeia\u2019s lock; Athena hears it after you and the maker approves. Say what was measured: the bed under the voice is not measured on the master, Thelxiepeia measured it on the stems. The maker switches you off for one project with "molpe": {"off": "why"} in project.json, and back on by taking that line out.',
    'agents.mjs gate finish locks studio/master.json: every out/ movie with its platform, loudness and true peak, resting on the mix lock', 'A clipped master, one off its platform\u2019s loudness, one that carries another sound than the locked mix, and one whose platform nobody named are each refused'),
  // the crew called only when a job needs it, each with its own check (roles.mjs)
  ...roleRows
};
// Every agent, every stage (owner, 20 Dec: "Blind spots: ask, never guess"). The check is scripts/ask.mjs, run by every brief and gate.
const ASK = 'Ask, never guess: when you lack something you need (dashboard numbers, a reference, a fact, a file, a picture), stop, name exactly what is missing and why, and ask the maker for a screenshot, a file or a link, or for a yes to look in the browser, all of a stage\u2019s questions in one message. Never open the browser without that yes. A value nobody gave is written MISSING: <what>, never filled in; a stated default is for taste only. Your brief lists what is missing and your gate waits for it (scripts/ask.mjs; numbers nobody gave are refused).';
export function card(k) {
  const r = rows[k];
  return ['## Rule card for ' + r.name, r.card, ASK, 'Called by agents.mjs go, brief or gate. ' + r.call,
    'Read ' + r.inputs + '. Lock ' + r.output + '.', r.handoff + '.',
    'Proof: ' + r.pass + '. Fault: ' + r.fault + '. Run node scripts/' + r.test + '. See studio/run.log for ' + r.name + '.'].join('\n\n');
}
const departments = JSON.parse(fs.readFileSync(path.join(here,'departments.json')));
const sources = {
  purpose:'project.json', idea:'brief.md', research:'ideas.txt', plan:'brief.md', finance:'budget.txt',
  rights:'brief.md', crew:'brief.md', script:'brief.md and facts.md', board:'script.txt', look:'board/shots.md',
  locations:'board/shots.md', camera:'board/shots.md', schedule:'script.txt', light:'script.txt',
  make:'board/shots.md', edit:'make/', sound:'edit/', finish:'edit/ and sound/mix.wav',
  screen:'out/', package:'out/', deliver:'out/', publish:'out/ and rights.md', promote:'out/',
  measure:'project.json', money:'project.json', archive:'project.json', critic:'the blind screening sheet',
  watchdog:'the submitted stage files and project.json'
};
// What each stage really hands in: the same lists project.mjs keeps (STAGE_FILES). handoff() refuses a brief when the two drift apart.
const handins = { purpose:'brief.md', idea:'ideas.txt, brief.md', research:'facts.md', plan:'brief.md, budget.txt', finance:'finance.md', rights:'rights.md',
  crew:'crew.md', script:'script.txt', board:'board/', look:'brief.md', locations:'locations.md', camera:'script.txt, camera/', schedule:'schedule.md, callsheets/',
  light:'lights.md', make:'make/, shoot.md, prompts.md', edit:'edit/', sound:'sound/', finish:'out/', screen:'screening.md', package:'out/', deliver:'deliver.md',
  publish:'out/, rights.md', promote:'out/', measure:'', money:'money.md', archive:'archive.json' };
const hosts = { director:'board', showrunner:'script', safety:'schedule', performance:'make', stunts:'board',
  costume:'look', makeup:'look', vfx:'make', score:'sound', voice:'sound', choreography:'board', song:'sound' };
for (const k of [...Object.keys(sources), ...Object.keys(hosts)]) {
  const {role,duty,catches} = departments[k][0], host = hosts[k] || k;
  const target = k === 'critic' ? 'watchdog/<stage>-second.md' : k === 'watchdog' ? 'watchdog/<stage>.md' : handins[k] || 'departments/'+k+'.md';
  const entry = k === 'critic' || k === 'watchdog' ? 'agents.mjs brief '+k+' <stage> <folder>' : 'agents.mjs brief '+k+' <folder>';
  const sender = k === 'critic' ? 'Blind screener' : hosts[k] ? host + ' lead' : 'Odysseus';
  const recipient = k === 'critic' ? 'watchdog' : k === 'watchdog' ? 'owner' : hosts[k] ? host + ' lead' : 'Odysseus for watchdog review';
  rows[k] = { ...row(role, 'All platforms and formats when '+host+' is assigned on the project road'+(hosts[k]?' and its tree calls for '+k:''),
    sources[host], target, sender+' to '+role+' to '+recipient,
    duty+' Never sign off on '+(catches || 'missing evidence')+'.',
    entry+' saves studio/handoffs/'+k+'.json naming '+target+' and a '+role+' line in studio/run.log', 'A receipt altered after the brief stops the next '+entry), original:true };
}
export function checkOriginal(k, text) {
  if (!text.includes('name: style-' + k + '\n') || !text.includes('agents.mjs brief ' + k) || !text.includes(card(k)))
    throw Error(k + ' missing or stale rule card');
}
export function handoff(k,d,r,files) {
  // a stage agent's row must name what the stage really hands in (project.mjs stage <k>: files)
  if (files && handins[k] !== files.join(', ')) throw Error('The '+k+' hand-in list changed in project.mjs ('+files.join(', ')+'): update its row in crewcall.mjs');
  if (r.output !== rows[k].output || r.inputs !== rows[k].inputs || r.handoff !== rows[k].handoff)
    throw Error('Invalid handoff for '+k);
  const job = {inputs:r.inputs,output:r.output,handoff:r.handoff};
  if (r.original) lock(d,k,job,'brief',r.handoff,'studio/handoffs/'+k+'.json');
  return job;
}
// At the gate: what was really handed in, each file with its hash, so the record names the delivered artifact and not a route to it.
export function handin(k,d,files) {
  const list = files.flatMap(f => { const at = path.join(d,f);
    if (!fs.existsSync(at)) return [];
    return fs.statSync(at).isDirectory() ? fs.readdirSync(at).filter(x => !x.startsWith('.') && fs.statSync(path.join(at,x)).isFile()).sort().map(x => f+x) : [f]; })
    .map(file => ({ file, sha256: fileHash(path.join(d,file)) }));
  lock(d,k,{stage:k,files:list},'gate',list.length ? 'handed in: '+list.map(x => x.file).join(', ') : 'handed in: nothing yet','studio/handins/'+k+'.json');
  return list;
}
export function checkCoverage(map = rows, folder = agentFolder()) {
  const files = fs.readdirSync(folder).filter(f => /^style-.*\.md$/.test(f));
  for (const f of files) {
    const k = f.slice(6, -3);
    if (!Object.hasOwn(map, k)) throw Error(k + ' missing coverage row');
  }
  for (const [k, r] of Object.entries(map)) {
    const f = path.join(folder, 'style-' + k + '.md');
    if (r.original && fs.existsSync(f)) checkOriginal(k,fs.readFileSync(f,'utf8').replaceAll('\r',''));
    if (!r.card?.trim() || !fs.existsSync(f) || !fs.readFileSync(f, 'utf8').replaceAll('\r','').includes(card(k))) throw Error(k + ' missing or stale card');
    if (r.test !== 'crewcall-test.mjs' || !fs.existsSync(path.join(here,r.test))) throw Error(k + ' missing test');
    for (const field of ['name','inputs','output','handoff','call','pass','fault']) if (!r[field]?.trim()) throw Error(k + ' missing ' + field);
  }
  checkTable(undefined, k => Object.hasOwn(map, k)); // who is called when: a format that lost somebody it needs stops here, by name
}
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
function lock(d, k, value, stage, detail = '', output = rows[k].output) { return seal(d, rows[k].name, value, stage, detail, output, k); }
// One sealed file and its line in the run log, under the name of who wrote it (an agent's row, or a shared check such as ask.mjs).
export function seal(d, name, value, stage, detail, output, k = name.toLowerCase()) {
  const file = path.join(d, output);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  if (fs.existsSync(file)) {
    const { digest, ...old } = JSON.parse(fs.readFileSync(file));
    if (digest !== sha(JSON.stringify(old))) throw Error(name + ' output changed outside the workflow: ' + file);
  }
  const digest = sha(JSON.stringify(value));
  const temp = file + '.' + process.pid;
  fs.writeFileSync(temp, JSON.stringify({ ...value, digest }, null, 2));
  fs.renameSync(temp, file);
  record(d,k,name,stage,digest,detail,output);
  return digest;
}
function record(d,k,name,stage,digest,detail,output) {
  const at=new Date().toISOString();
  fs.mkdirSync(path.join(d,'studio'),{recursive:true});
  fs.appendFileSync(path.join(d,'studio/production.jsonl'),JSON.stringify({at,k,name,stage,output,digest,detail})+'\n');
  fs.appendFileSync(path.join(d,'studio/run.log'),[at,name,stage,output,digest,JSON.stringify(detail)].join(' ')+'\n');
}
export function production(s, stage) {
  const { folder:d, project:p } = s;
  const decisions = p.mentes || {};
  const owner = p.caps || {};
  const proposed = decisions.caps || {};
  const notes = [...(p.notes || []).filter(n => !n.done).map(n => n.note), ...(decisions.notes || [])];
  const conflicts = Object.keys(proposed).filter(u => proposed[u] > (owner[u] ?? 0));
  const limits = lock(d,'ghost',{caps:{...owner,...proposed},notes,conflicts},stage,JSON.stringify({owner,decisions,notes}));
  const {digest,...orders} = JSON.parse(fs.readFileSync(path.join(d,'studio/limits.json')));
  if (digest !== limits || sha(JSON.stringify(orders)) !== limits) throw Error('Mentes limits changed');
  const {caps} = orders;
  if (orders.conflicts.length || Object.values(caps).some(v => !Number.isFinite(v) || v<0))
    throw Error('Mentes must resolve budget conflicts with the owner: '+orders.conflicts.join(', '));
  const spent = {};
  for (const x of p.spend || []) {
    if (!Number.isFinite(x.amount) || (x.amount<0 && !x.refund)) throw Error('Mentes needs valid spending for '+x.unit);
    spent[x.unit] = (spent[x.unit] || 0) + x.amount;
  }
  const tokens = Object.values(p.tokens || {}).reduce((sum, t) => sum + (t.fresh || 0) + (t.reread || 0) + (t.out || 0), 0);
  const road = s.road.filter(k => !p.approved?.[k]);
  const over = Object.keys(spent).filter(u => spent[u] > (caps[u] ?? 0));
  const date = p.post?.date || p.post;
  const deadline = typeof date==='string' && /^\d{4}-\d{2}-\d{2}$/.test(date) ? Date.parse(date) : null;
  const today=Date.parse(new Date().toISOString().slice(0,10)), day=86400000;
  const count=Math.min(road.length, deadline===null ? road.length : Math.max(1,1+(deadline-today)/day));
  const schedule=Array.from({length:count},(_,i)=>({
    day:i+1,date:deadline===null ? null : new Date(deadline-(count-i-1)*day).toISOString().slice(0,10),
    stages:road.slice(Math.floor(i*road.length/count),Math.floor((i+1)*road.length/count))
  }));
  const plan={limits,road,schedule,post:p.post || null,caps,spent,tokens,over,notes:orders.notes};
  lock(d,'agamemnon',plan,stage,JSON.stringify({schedule,spent,tokens,over}));
  if (over.length) throw Error('Money: '+over.map(u=>spent[u]+' '+u+' spent, '+(caps[u]===undefined ? 'and no cap was ever set' : 'over the cap of '+caps[u])).join('; ')+'. Ask the maker, then record the cap they give: node scripts/spend.mjs <project> --cap <amount> --unit <unit>'+(over.some(u=>u in proposed) ? '. A tighter cap was set for '+over.filter(u=>u in proposed).join(', ')+' and wins until it is changed too: "mentes", "caps" in project.json' : ''));
  return plan;
}
// Who is in, who is out and why, from the crew table (roles.mjs) and what this project shows. Written again only when it changed.
export function casting(s, stages, crafts, stage) {
  const c = castOf(s.folder, s.project, { stages, road:s.road, skip:s.skipped || {}, crafts, name:k => rows[k]?.name || k }), file = path.join(s.folder,'studio/cast.json');
  let old = null; if (fs.existsSync(file)) { const { digest, ...was } = JSON.parse(fs.readFileSync(file,'utf8')); old = digest === sha(JSON.stringify(was)) ? JSON.stringify(was) : ''; }
  if (old !== JSON.stringify(c)) seal(s.folder,'Agamemnon',c,stage,'cast for '+c.name+', in: '+Object.entries(c.in).map(([k,v]) => v.name+' ('+k+': '+v.why+')').join(', ')+'; out: '+Object.entries(c.out).map(([k,v]) => v.name+' ('+k+')').join(', '),'studio/cast.json','cast');
  return c;
}
// The crew called only when the job needs it (roles.mjs): at a gate, and before the make stage starts. Every call and every reason not to
// call goes into the run log under the role's own name; a refusal is logged and stops the gate.
export async function callCrew(d, stage, when, given = {}) {
  const p = JSON.parse(fs.readFileSync(path.join(d,'project.json'),'utf8')), k = stage.k;
  const note = (who, detail) => record(d,who,rows[who].name,k,'-',detail,'-');
  const rowsOf = () => { const r = tool('project.mjs',['status',d,'--json']); if (r.status !== 0) throw Error('Themis cannot read the stages (project.mjs status): '+said(r).at(-1));
    const all = JSON.parse(r.stdout).stages; return [...all.slice(0,Math.max(0,all.findIndex(s => s.k === k))), ...(stage.state === 'started' ? [{ k, state:'started', note:stage.note }] : [])]; };
  const outputs = [...Object.values(rows).map(r => r.output), 'studio/cast.json', 'studio/asks.json'];
  try { await callRoles(d,p,k,when,{ outputs, lock:(who,value,detail) => lock(d,who,value,k,detail), idle:(who,why) => note(who,'not called: '+why), refuse:(who,why) => note(who,'refused: '+why),
    off:who => offBy(d,p,who,k) && p[who].off.trim(), hash:file => fileHash(path.join(d,file)), rows:rowsOf, ...given }); }
  catch (e) { if (k === 'publish') takeBack(d,k,e.message); throw e; }
}
// Themis reads every row before Athena is asked, so her lock is not the last word: a refusal after it, hers or Athena's, takes the release back,
// and Athena's answer is written in as its last row. The maker's off switch for Themis stays as it is.
export function takeBack(d, stage, why) {
  const f = path.join(d,'studio/release.json'); if (!fs.existsSync(f)) return;
  fs.rmSync(f); record(d,'themis',rows.themis.name,stage,'-','taken back: '+why.split('\n')[0],'-');
}
export function released(d, stage) {
  const f = path.join(d,'studio/release.json'); if (!fs.existsSync(f)) return;
  const { digest, ...was } = JSON.parse(fs.readFileSync(f,'utf8')); if (!was.rows) return;
  const at = { row:'Athena', pass:true, note:read1(d,'studio/taste.json') }; lock(d,'themis',{ ...was, rows:[...was.rows.filter(r => r.row !== 'Athena'),at] },stage,(was.rows.length+1)+' rows pass, Athena last: '+at.note);
}
const read1 = (d, f) => { try { const x = JSON.parse(fs.readFileSync(path.join(d,f),'utf8')); return x.off ? 'off by the maker: '+x.off : x.none ? 'not asked: '+x.none : x.silent ? 'silent on purpose, picture not judged by Athena' : x.engine; } catch { return 'no answer on file'; } };
export async function memory(d, stage, note) {
  const B = await import('./brain-store.js');
  let lessons = [];
  if (note || B.exists()) {
    if (!B.sqliteOk()) throw Error('Megamind needs SQLite to read existing lessons');
    const db = await B.open();
    if (note) B.propose(db, note, path.basename(d));
    lessons = B.lessons(db).slice(0, 3).map(l => l.text);
  }
  lock(d, 'megamind', { stage, lessons }, stage, note ? 'proposed: '+note : 'approved: '+JSON.stringify(lessons));
  return lessons;
}
function fileHash(file) {
  const h = createHash('sha256'), buf = Buffer.alloc(1024 * 1024), fd = fs.openSync(file, 'r');
  try { for (let n; (n = fs.readSync(fd, buf));) h.update(buf.subarray(0,n)); }
  finally { fs.closeSync(fd); }
  return h.digest('hex');
}
// ---- Colour, mix and master (owner, 20 Dec): three agents, three inputs, three locked outputs, in order, at the finish gate.
// Each is measured here on the real files by the script its craft already has, never by its own say-so, and each lock carries the
// digest of the lock before it: a skipped or changed step shows. Short pieces get all three. Each has the maker's own off switch.
const VIDEO = /\.(mp4|mov|webm|mkv)$/i, PLATFORMS = ['youtube', 'shorts', 'reels', 'tiktok', 'facebook', 'podcast', 'broadcast'];
const tool = (script, args) => spawnSync(process.execPath, [path.join(here, script), ...args], { encoding:'utf8', maxBuffer:64*1024*1024 });
const said = r => (String(r.stdout || '') + String(r.stderr || r.error || '')).trim().split(/\r?\n/);
const named = (d, f) => ({ file: f, sha256: fileHash(path.join(d, f)) });
const scratch = work => { const t = fs.mkdtempSync(path.join(os.tmpdir(), 'crew-')); try { return work(path.join(t, 'out.json')); } finally { fs.rmSync(t, { recursive:true, force:true }); } };
function offBy(d, p, k, stage) {
  const off = typeof p[k]?.off === 'string' && p[k].off.trim();
  if (!off) return '';
  console.log(rows[k].name+' is switched off for this project by the maker ('+off+'). Take "'+k+'" out of project.json to switch '+rows[k].name+' back on.');
  return lock(d,k,{off},stage,'off by the maker: '+off);
}
export function finishing(d, stage) {
  const p = JSON.parse(fs.readFileSync(path.join(d,'project.json'),'utf8')), out = path.join(d,'out');
  const movies = fs.existsSync(out) ? fs.readdirSync(out).filter(f => VIDEO.test(f)).sort() : [];
  if (!movies.length) return; // nothing delivered yet: the gate stops at "Athena needs a delivered movie"
  const grade = offBy(d,p,'chloris',stage) || colour(d,p,movies,stage);
  const mix = offBy(d,p,'thelxiepeia',stage) || mixdown(d,p,movies,grade,stage);
  offBy(d,p,'molpe',stage) || mastering(d,p,movies,mix,stage);
}
function colour(d, p, movies, stage) {
  const mk = path.join(d,'make'), clips = fs.existsSync(mk) ? fs.readdirSync(mk).filter(f => VIDEO.test(f)).sort() : [];
  if (!clips.length) { // one render straight to out/: there are no shots to lay beside a hero. Said, not passed off as a match.
    const films = movies.map(f => { const r = tool('grade.mjs',['--check',path.join(d,'out',f)]);
      if (r.status !== 0) throw Error('Chloris cannot read out/'+f+': '+said(r).at(-1));
      return { ...named(d,'out/'+f), notes: said(r).filter(l => l.startsWith('- ')).map(l => l.slice(2)) }; });
    const notes = films.flatMap(f => f.notes);
    console.log('Chloris: no separate shots in make/, so no match to a hero shot was measured. Read instead: the cuts inside '+movies.map(f => 'out/'+f).join(', ')+' (grade.mjs --check), '+notes.length+' to look at'+(notes.length ? ':\n- '+notes.slice(0,5).join('\n- ') : '.'));
    return lock(d,'chloris',{hero:null,matched:false,films,by:'grade.mjs --check'},stage,'no shots in make/: not matched to a hero; '+notes.length+' notes on '+movies.join(', '));
  }
  const pick = typeof p.hero === 'string' && p.hero.trim() ? [p.hero.trim().replace(/^make[\\/]/,'')] : clips.length === 1 ? clips : clips.filter(f => /hero/i.test(f));
  if (pick.length !== 1 || !clips.includes(pick[0]))
    throw Error('Chloris needs the hero shot named, and will not pick one: '+(pick.length ? pick.join(', ')+(pick.length > 1 ? ' all carry the word hero' : ' is not in make/') : 'none of '+clips.join(', ')+' is named')+'. Say which shot every other shot is graded to: "hero": "make/<file>" in project.json, or the word hero in one file name in make/.');
  // a night scene is not dragged to the daylight hero: the maker (or the director) names it, and its first shot is that scene's own hero
  const inMake = f => String(f).trim().replace(/^make[\\/]/,''), apart = Object.entries(p.chloris?.scenes || {}).map(([scene,fs_]) => [scene, [].concat(fs_).map(inMake)]);
  for (const [scene,fs_] of apart) for (const f of fs_) if (!clips.includes(f)) throw Error('Chloris: the scene "'+scene+'" names make/'+f+', which is not in make/. Correct "chloris": {"scenes"} in project.json.');
  const hero = pick[0], away = apart.flatMap(x => x[1]), rest = clips.filter(f => f !== hero && !away.includes(f));
  if (away.includes(hero)) throw Error('Chloris: make/'+hero+' is the hero of the film, so it cannot also stand in a scene lit apart ("chloris": {"scenes"} in project.json).');
  if (new Set(away).size !== away.length) throw Error('Chloris: a shot stands in two scenes lit apart ("chloris": {"scenes"} in project.json). Each shot has one hero.');
  if (!rest.length && !apart.length) {
    console.log('Chloris: one shot, make/'+hero+': it is the hero, with no other shot to match to it. Not judged: the look itself, by eye.');
    return lock(d,'chloris',{hero:named(d,'make/'+hero),max:12,clips:[],by:'colourmatch.mjs'},stage,'one shot, the hero make/'+hero);
  }
  const against = (hero, rest, scene) => !rest.length ? { hero:named(d,'make/'+hero), clips:[], far:0 } : scratch(json => {
    const r = tool('colourmatch.mjs',[path.join(mk,hero),...rest.map(f => path.join(mk,f)),'--max','12','--out',json]), text = said(r);
    if (r.status === 2) throw Error('Chloris: not one film yet.\n'+text.filter(l => l.startsWith('REFUSED')).join('\n')+'\nGrade each to the hero and hand in again: node scripts/grade.mjs <shot> make/<shot> --match make/'+hero+(scene ? '' : '\nOr, for a scene lit apart on purpose (night, a flashback), the maker says so in project.json and its first shot becomes that scene\u2019s hero: "chloris": {"scenes": {"night": ["<shot>", "<shot>"]}}'));
    if (r.status !== 0 || !fs.existsSync(json)) throw Error('Chloris could not measure the shots (colourmatch.mjs): '+text.at(-1));
    const m = JSON.parse(fs.readFileSync(json,'utf8'));
    return { hero:named(d,'make/'+hero), clips:m.clips.map(c => ({...named(d,'make/'+c.clip),dist:c.dist})), far:Math.max(...m.clips.map(c => c.dist)) };
  });
  const shots = n => n+' shot'+(n === 1 ? '' : 's'), main = against(hero,rest), scenes = apart.filter(x => x[1].length).map(([scene,[first,...others]]) => ({ scene, ...against(first,others,scene) }));
  const newest = Math.max(...clips.map(f => fs.statSync(path.join(mk,f)).mtimeMs)), late = movies.filter(f => fs.statSync(path.join(d,'out',f)).mtimeMs < newest).map(f => 'out/'+f);
  console.log('Chloris: '+shots(main.clips.length)+' measured against the hero make/'+hero+' (colourmatch.mjs), farthest '+main.far+' levels of 12 allowed.'+scenes.map(s => ' Scene "'+s.scene+'", lit apart on the maker\u2019s word: '+(s.clips.length ? shots(s.clips.length)+' measured against '+s.hero.file+', farthest '+s.far+' levels.' : 'one shot, '+s.hero.file+', nothing to match it to.')).join('')+' Locked studio/grade.json. Not judged: the look itself, by eye, and whether the film was cut from these very files.'+(late.length ? ' To check: '+late.join(', ')+' is older than the newest shot in make/. If a shot was graded after the cut, cut and export again.' : ''));
  return lock(d,'chloris',{hero:main.hero,max:12,clips:main.clips,...(scenes.length ? {scenes} : {}),by:'colourmatch.mjs'},stage,main.clips.length+' shots against make/'+hero+', farthest '+main.far+' of 12 levels'+scenes.map(s => '; scene '+s.scene+' against '+s.hero.file+', farthest '+s.far).join(''));
}
const peak = file => { const r = spawnSync('ffmpeg',['-nostdin','-nostats','-v','info','-i',file,'-map','0:a:0','-af','volumedetect','-f','null','-'],{encoding:'utf8',maxBuffer:64*1024*1024});
  return r.status === 0 ? Number(r.stderr.match(/max_volume: (-?[\d.]+) dB/)?.[1] ?? -91) : -91; };
// A cut with its own timeline has its own mix (short and long are mixed apart): out/shorts.mp4 carries sound/shorts/mix.wav when
// sound/shorts/stems/mix.json is there, and the film's one mix, sound/mix.wav, when it is not.
const mixOf = (d, f) => { const own = 'sound/'+path.basename(f,path.extname(f)); return fs.existsSync(path.join(d,own,'stems/mix.json')) ? own : 'sound'; };
function mixdown(d, p, movies, grade, stage) {
  if (p.silent) {
    const loud = movies.find(f => peak(path.join(d,'out',f)) > -60);
    if (loud) throw Error('Thelxiepeia: project.json says the film is silent on purpose, but out/'+loud+' has sound. Take "silent" out and mix it, or export it with no sound.');
    console.log('Thelxiepeia: this film is silent on purpose (project.json "silent": true): there is no mix to measure.');
    return lock(d,'thelxiepeia',{silent:true,grade},stage,'silent on purpose: no mix');
  }
  const [first, ...more] = [...new Set(movies.map(f => mixOf(d,f)))].sort((a,b) => a.length-b.length || (a < b ? -1 : 1)).map(at => oneMix(d,p,at));
  return lock(d,'thelxiepeia',{grade,...first,...(more.length ? {more} : {})},stage,
    [first,...more].map(m => m.mix.file+': lead '+m.lead+' LU, range '+m.range+' LU, '+m.lufs+' LUFS, peak '+m.peak+' dBTP, layers '+m.layers.join('+')).join('; '));
}
function oneMix(d, p, at) {
  const how = 'node scripts/mix.mjs --voice sound/voice.wav --music sound/music.wav --sfx sound/sfx.wav --ambience sound/room.wav '+at+'/mix.wav --for <platform> --stems '+at+'/stems';
  const stems = path.join(d,at,'stems'), receipt = path.join(stems,'mix.json');
  if (!fs.existsSync(receipt)) throw Error('Thelxiepeia needs the mix and its receipt, and will not guess what went into it: '+at+'/stems/mix.json is missing. Mix every layer in one pass: '+how+'\nA film silent on purpose says "silent": true in project.json.');
  const r = JSON.parse(fs.readFileSync(receipt,'utf8')), mixFile = at+'/'+r.mix?.file;
  if (!r.mix?.file || !fs.existsSync(path.join(d,mixFile)) || fileHash(path.join(d,mixFile)) !== r.mix.sha256)
    throw Error('Thelxiepeia: '+mixFile+' is not the mix its receipt names: it was changed or replaced after mix.mjs wrote it. Mix again: '+how);
  for (const [layer, s] of Object.entries(r.stems || {})) if (!fs.existsSync(path.join(stems,s.file)) || fileHash(path.join(stems,s.file)) !== s.sha256)
    throw Error('Thelxiepeia: the '+layer+' stem ('+at+'/stems/'+s.file+') changed after the mix. Mix again: '+how);
  const LAYERS = { dialogue:'voice (--voice)', music:'music (--music)', effects:'effects (--sfx)', room:'room tone (--ambience)' };
  const without = Object.fromEntries(Object.entries(p.thelxiepeia?.without || {}).filter(([l, why]) => LAYERS[l] && typeof why === 'string' && why.trim()));
  const heard = Object.fromEntries(Object.keys(LAYERS).map(l => [l, r.stems?.[l] ? peak(path.join(stems,r.stems[l].file)) > -60 : false]));
  const missing = Object.keys(LAYERS).filter(l => !heard[l] && !without[l]);
  if (missing.length) throw Error('Thelxiepeia: the mix has no '+missing.map(l => LAYERS[l]).join(', no ')+' to hear. Every layer is mixed, however short the piece: '+how+'\nA layer the film truly has none of is the maker\u2019s to say: "thelxiepeia": {"without": {"'+missing[0]+'": "why"}} in project.json.');
  let lead = null;
  if (heard.dialogue && heard.music) lead = scratch(json => {
    const v = tool('voiceclear.mjs',['--voice',path.join(stems,r.stems.dialogue.file),'--music',path.join(stems,r.stems.music.file),'--lead','16','--out',json]), text = said(v);
    if (v.status === 2) throw Error('Thelxiepeia: the music is over the voice.\n'+text.filter(l => l.startsWith('REFUSED')).slice(0,5).join('\n')+'\nThe music sits at least 16 LU under the voice wherever the voice speaks: mix again with a lower --music-gain or more --duck.');
    if (v.status !== 0 || !fs.existsSync(json)) throw Error('Thelxiepeia could not measure the voice over the music (voiceclear.mjs): '+text.at(-1));
    const sp = JSON.parse(fs.readFileSync(json,'utf8')).rows.filter(x => x.speech).map(x => x.lead);
    return sp.length ? Math.min(...sp) : null;
  });
  const c = tool('mix.mjs',['--check',path.join(d,mixFile),'--for',String(r.for),'--stems',stems]), text = said(c), nums = text.join(' ').match(/loudness (-?[\d.]+) LUFS.*?true peak (-?[\d.]+) dBTP.*?range ([\d.]+) LU/);
  if (c.status === 2) throw Error('Thelxiepeia: '+mixFile+' does not pass (mix.mjs --check, for '+r.for+').\n'+text.filter(l => l.startsWith('- ')).join('\n')+'\nMix again: '+how);
  if (c.status !== 0 || !nums) throw Error('Thelxiepeia could not measure '+mixFile+' (mix.mjs --check): '+text.at(-1));
  const short = text.find(l => l.startsWith('Range not judged')), range = short ? null : +nums[3];
  // under 3 LU and passed: a steady voice over a living bed (mix.mjs says what it measured), or the maker's own word for a flat mix
  const life = text.find(l => /^Range [\d.]+ LU, under 3, but not flat/.test(l))?.replace(/^Range [\d.]+ LU, /,''), flat = !short && range < 3 && !life ? p.thelxiepeia?.flat?.trim() : undefined;
  const layers = Object.keys(LAYERS).filter(l => heard[l]), gaps = [...Object.entries(without).map(([l, why]) => 'no '+l+', the maker says: '+why), ...(lead === null ? ['the voice over the music was not measured (no voice and music together, or no speech found)'] : []), ...(flat ? ['the range is under 3 LU, the maker says: '+flat] : []), ...(short ? ['the range was not judged, the piece is too short for one'] : [])];
  console.log('Thelxiepeia: '+mixFile+' measured (voiceclear.mjs on the stems as mixed, mix.mjs --check for '+r.for+'): '+(lead === null ? '' : 'the voice leads the music by '+lead+' LU at its lowest (16 needed), ')+(short ? '' : 'range '+range+' LU'+(life ? ', '+life.replace(/\.$/,'')+'; ' : ' (3 needed), '))+nums[1]+' LUFS, true peak '+nums[2]+' dBTP; layers heard: '+layers.join(', ')+'.'+(gaps.length ? ' Gaps: '+gaps.join('; ')+'.' : '')+' Locked studio/mix.json on Chloris\u2019s lock. Levels and timing only: nobody has listened yet.');
  return {for:r.for,mix:named(d,mixFile),layers,without,lead,lufs:+nums[1],peak:+nums[2],range,...(life ? {life} : {}),...(flat ? {flat} : {}),by:['voiceclear.mjs','mix.mjs --check']};
}
function mastering(d, p, movies, mix, stage) {
  if (p.silent) {
    console.log('Molpe: this film is silent on purpose (project.json "silent": true): no loudness or peak to master.');
    return lock(d,'molpe',{silent:true,mix},stage,'silent on purpose: no sound master');
  }
  const says = p.molpe?.masters || {}, heard = !p.thelxiepeia?.off; // no locked mix to hold a master to when the maker switched the mixer off
  const masters = movies.map(f => {
    const base = path.basename(f,path.extname(f)).toLowerCase(), platform = PLATFORMS.includes(says[f]) ? says[f] : PLATFORMS.includes(base) ? base : null;
    if (!platform) throw Error('Molpe cannot tell which platform out/'+f+' is mastered for, and will not guess a loudness target. Make one master per platform (node scripts/export.mjs film.mp4 out --for shorts names it shorts.mp4), or say it in project.json: "molpe": {"masters": {"'+f+'": "youtube"}} (one of '+PLATFORMS.join(', ')+').');
    return scratch(json => {
      const r = tool('soundcheck.mjs',[path.join(d,'out',f),'--for',platform,'--json',json]);
      if (![0,2].includes(r.status) || !fs.existsSync(json)) throw Error('Molpe: out/'+f+' cannot be mastered: '+said(r).at(-1));
      const j = JSON.parse(fs.readFileSync(json,'utf8')), bad = j.results.filter(x => !x.ok && !/^(bed under the voice|longest sag)/.test(x.name));
      if (bad.length) throw Error('Molpe: out/'+f+' is not a '+platform+' master yet (soundcheck.mjs --for '+platform+').\n'+bad.map(x => '- '+x.name+': '+x.val+', target '+x.want).join('\n')+'\nMaster it again from Thelxiepeia\u2019s locked mix, levelled once (mix.mjs --for '+platform+', then export.mjs --for '+platform+'); never turn a clipped file down.');
      let mix = null;
      if (heard) {
        const at = mixOf(d,f), base = path.basename(f,path.extname(f)); mix = at+'/'+JSON.parse(fs.readFileSync(path.join(d,at,'stems/mix.json'),'utf8')).mix.file;
        const off = carries(path.join(d,mix),path.join(d,'out',f));
        if (off > 10) throw Error('Molpe: out/'+f+' does not carry the locked mix '+mix+': '+off+'% of its sound is more than 3 dB away from it (10% allowed). Put that mix on the cut and export again (ffmpeg -i picture.mp4 -i '+mix+' -map 0:v -map 1:a -c:v copy -c:a pcm_s24le film.mov, then node scripts/export.mjs film.mov out --for '+platform+').'+(at === 'sound' ? ' A cut with its own timeline has its own mix: mix.mjs ... sound/'+base+'/mix.wav --for '+platform+' --stems sound/'+base+'/stems.' : ''));
      }
      const val = n => j.results.find(x => x.name.startsWith(n))?.val;
      return { ...named(d,'out/'+f), platform, ...(mix ? {mix} : {}), lufs:j.I, peak:j.TP, range:j.LRA, clipped:val('samples at full scale'), silence:val('longest digital silence'), hits:val('sound hits') };
    });
  });
  console.log('Molpe: '+masters.map(m => m.file+' for '+m.platform+': '+m.lufs+' LUFS, true peak '+m.peak+' dBTP, '+m.clipped+' samples at full scale, '+m.hits+' sound hits per 10 s').join('; ')+' (soundcheck.mjs). Locked studio/master.json on Thelxiepeia\u2019s lock. '+(heard ? 'Each carries its locked mix (compared step by step; a very quiet layer missing would not show). ' : 'Not compared with a locked mix: the maker switched Thelxiepeia off. ')+'Not measured on the master: the bed under the voice (Thelxiepeia measured it on the stems).');
  return lock(d,'molpe',{mix,masters,by:'soundcheck.mjs'},stage,masters.map(m => m.file+' '+m.platform+' '+m.lufs+' LUFS '+m.peak+' dBTP').join(', '));
}
// Athena's engine (theme Athena: athena.mjs, real-review.mjs, guides/athena.md) does the judging. This file only calls it.
function engine() {
  const f = [process.env.ODYSSEUS_ATHENA, path.join(here,'athena.mjs')].find(f => f && fs.existsSync(f));
  if (!f) throw Error('Athena needs her engine: it is not in this skill yet. Set ODYSSEUS_ATHENA to the installed athena.mjs, or the maker switches Athena off for this project with "athena": {"off": "why"} in project.json.');
  return f;
}
// none: no sound track; mute: a track with nothing to hear; heard
function sound(movie) {
  const probe = spawnSync('ffprobe',['-v','error','-select_streams','a','-show_entries','stream=index','-of','csv=p=0',movie],{encoding:'utf8'});
  if (probe.status !== 0) throw Error('Athena cannot read '+path.basename(movie)+': '+(probe.stderr || probe.error));
  if (!probe.stdout.trim()) return 'none';
  const r = spawnSync('ffmpeg',['-nostdin','-nostats','-v','info','-i',movie,'-map','0:a:0','-af','volumedetect','-f','null','-'],{encoding:'utf8',maxBuffer:64*1024*1024});
  if (r.status !== 0) throw Error('Athena cannot decode the sound of '+path.basename(movie)+': '+String(r.stderr).trim().split(/\r?\n/).at(-1));
  return Number(r.stderr.match(/max_volume: (-?[\d.]+) dB/)?.[1]) > -60 ? 'heard' : 'mute';
}
export function taste(d, stage) {
  const p = JSON.parse(fs.readFileSync(path.join(d,'project.json'),'utf8')), out = path.join(d,'out');
  const files = fs.existsSync(out) ? fs.readdirSync(out).filter(f => /\.(mp4|mov|webm|mkv)$/i.test(f)).sort() : [];
  if (!files.length) { const f = formatOf(p); if (!f.id || f.has.includes('motion')) throw Error('Athena needs a delivered movie in out/');
    // a book, a picture, a game or a podcast has no film to judge: said, never passed off as judged
    const none = 'a '+f.name+' has no film'; lock(d,'athena',{none},stage,'not called: '+none);
    console.log('Athena was not asked: '+none+', and her engine judges film only. The maker judges it. A film put in out/ is judged.'); return; }
  // the off switch and the way back (the maker's, never an agent's): one line in project.json, logged every time it is used
  const off = typeof p.athena?.off === 'string' && p.athena.off.trim();
  if (off) {
    lock(d,'athena',{off},stage,'off by the maker: '+off);
    console.log('Athena is switched off for this project by the maker ('+off+'). Take "athena" out of project.json to switch her back on.');
    return;
  }
  const reviews = files.map(file => ({ file, hash: fileHash(path.join(out,file)), sound: sound(path.join(out,file)) }));
  if (p.silent) { // silent on purpose: the engine judges picture with sound only, so it is not asked. A gap, said out loud, not a pass.
    lock(d,'athena',{silent:true,reviews},stage,'silent on purpose: not sent to the engine, picture not judged by Athena');
    console.log('Athena: this film is silent on purpose (project.json "silent": true). Her engine judges picture with sound, so it was not asked: the picture is not judged by Athena, the maker judges it.');
    return;
  }
  const bad = reviews.find(r => r.sound !== 'heard');
  if (bad) throw Error('Athena needs sound to judge: '+(bad.sound === 'none' ? bad.file+' has no sound track' : 'the sound track of '+bad.file+' has nothing to hear')+'. Add the mix, or set "silent": true in project.json if it is silent on purpose.');
  const r = spawnSync(process.execPath,[engine(),'film',d],{encoding:'utf8'});
  const last = t => String(t || '').trim().split(/\r?\n/).at(-1) || '', says = last(r.stdout);
  if (r.status !== 0 || !/reviewed picture and audio/.test(says))
    throw Error('Athena has not watched and heard this export: '+(last(r.stderr) || says || r.error)+'\nHer engine holds the review (its guides/athena.md): real-review.mjs prepare <folder>, watch and listen, real-review.mjs note <folder> athena note.json, then the independent reviewer signs the decision. Then run agents.mjs review <folder>.');
  if (reviews.some(x => fileHash(path.join(out,x.file)) !== x.hash)) throw Error('Athena: the movie changed during the review');
  lock(d,'athena',{engine:says,reviews},stage,says+' '+files.join(', '));
  console.log('Athena, advice only, never the maker\u2019s approval: '+says);
}
