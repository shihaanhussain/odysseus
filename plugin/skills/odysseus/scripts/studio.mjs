import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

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
  for (const f of ['studio.mjs', 'agents.mjs', 'departments.json', 'models.json']) if (fs.existsSync(path.join(here, f))) made.update(fs.readFileSync(path.join(here, f)));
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
  return { name, call, inputs, output, handoff, card: rule, pass, fault, test: 'studio-test.mjs' };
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
    'agents.mjs gate finish passes Athena once the engine says it reviewed picture and audio of that file, and a film silent on purpose is not blocked', 'No engine, no review, a changed movie, or a missing or silent sound track with no "silent": true each stop the gate')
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
  crew:'crew.md', script:'script.txt', board:'board/', look:'brief.md', locations:'locations.md', camera:'script.txt', schedule:'schedule.md, callsheets/',
  light:'lights.md', make:'make/, shoot.md, prompts.md', edit:'edit/', sound:'sound/', finish:'out/', screen:'screening.md', package:'out/', deliver:'deliver.md',
  publish:'project.json', promote:'project.json', measure:'project.json', money:'money.md, project.json', archive:'archive.json' };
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
  if (files && handins[k] !== files.join(', ')) throw Error('The '+k+' hand-in list changed in project.mjs ('+files.join(', ')+'): update its row in studio.mjs');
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
    if (r.test !== 'studio-test.mjs' || !fs.existsSync(path.join(here,r.test))) throw Error(k + ' missing test');
    for (const field of ['name','inputs','output','handoff','call','pass','fault']) if (!r[field]?.trim()) throw Error(k + ' missing ' + field);
  }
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
    if (!Number.isFinite(x.amount) || x.amount<0) throw Error('Mentes needs valid spending for '+x.unit);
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
  if (over.length) throw Error('Mentes must resolve overspending with the owner: '+over.join(', '));
  return plan;
}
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
  if (!files.length) throw Error('Athena needs a delivered movie in out/');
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
