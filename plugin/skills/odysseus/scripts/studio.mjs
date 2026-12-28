#!/usr/bin/env node
// node scripts/studio.mjs open|wait|say <folder> | test. See guides/studio.md.
import { optics, lensFields, lensOptions, latestLenses, lensSentence } from './studio-lens.js';
import './oops.js';
import { filmTree, touches, credit } from './studio-tree.mjs';
import { filmFiles, lockOf, madeFromScript, shotStills, treeChange, treeKinds, treeRecord, wordsReader } from './studio-tree-store.mjs';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { spawnSync, execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { randomBytes, randomUUID, createHash } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { localRequest, openLocal, safeName, sendLocal } from './pick.mjs';
import { talkAct, talkGet, talkSummary } from './studio-talk.mjs';
import { prompterPage, saveTake } from './studio-talk-record.mjs';
import { add, atomic, change, empty, forget, inbox, preference, read, revise, studio, take } from './studio-store.mjs';

const here = path.dirname(fileURLToPath(import.meta.url)), agents = path.join(here, 'agents.mjs');
const formats = { png:'image/png', jpg:'image/jpeg', jpeg:'image/jpeg', webp:'image/webp', gif:'image/gif', avif:'image/avif',
  mp4:'video/mp4', webm:'video/webm', mov:'video/quicktime', m4v:'video/mp4', wav:'audio/wav', mp3:'audio/mpeg', m4a:'audio/mp4',
  flac:'audio/flac', ogg:'audio/ogg', aac:'audio/aac', srt:'text/plain', vtt:'text/plain', ass:'text/plain', html:'text/html' };
const hash = x => createHash('sha256').update(x).digest('hex');
export function inside(root, name) {
  const file = fs.realpathSync(path.resolve(root, name)), rel = path.relative(fs.realpathSync(root), file); // the real folder on both sides: a Mac's own /tmp and /var are links
  if (!rel || rel === '..' || rel.startsWith('..' + path.sep) || path.isAbsolute(rel) || !fs.statSync(file).isFile()) throw Error('File outside project.');
  return file;
}
function optional(root, name, fallback) {
  try { const str = fs.readFileSync(inside(root, name), 'utf8'); return name.endsWith('.json') ? JSON.parse(str) : str }
  catch { return fallback }
}
export function scan(root) {
  const files = [], stamp = [], links = [], drafts = [];
  function walk(dir) {
    for (const entry of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
      const name = dir + entry.name;
      if (entry.isSymbolicLink()) { links.push(name); continue }
      if (entry.name.startsWith('.') || entry.name === 'node_modules' || name === 'studio') continue;
      if (entry.isDirectory()) { walk(name + '/'); continue }
      if (!entry.isFile()) continue;
      const type = formats[path.extname(name).slice(1).toLowerCase()];
      const st = fs.statSync(path.join(root, name), { throwIfNoEntry: false });
      if (!st) continue;
      stamp.push(name, st.mtimeMs, st.size);
      const draft=/^(?:drafts\/)?(idea|script|screenplay|board|direction|director)[-_. ](?:draft[-_. ]?|v)?\d+.*\.(?:txt|md)$/i.exec(name);
      if(draft) drafts.push({name,key:draft[1].toLowerCase()});
      if (typeof type !== 'string' || name === 'progress.html') continue;
      const kind = type === 'text/html' ? 'html' : type === 'text/plain' ? 'captions' : type.split('/')[0];
      files.push({ name, type, kind, url: '/f/' + hash(name + '\0' + st.mtimeMs + ':' + st.size) });
    }
  }
  walk('');
  for (const f of filmFiles(root)) { files.push(f); stamp.push(f.url) } // tree: a film the maker keeps elsewhere
  files.sort((a,b) => a.name.localeCompare(b.name, 'en', { numeric:true }));
  return { files, drafts, links, stamp: hash(JSON.stringify(stamp)) };
}
// The most voice files in one folder that differ only by a running number (line01/line02, part-one/part-two, voice_01/voice_02).
// Processed copies, retakes, sample rates, dates and anything old, backed up or archived are never pieces.
function numberedPieces(names) {
  const groups=new Map(),words=['one','two','three','four','five','six','seven','eight','nine','ten'];
  for(const name of names){
    const full=name.toLowerCase(),dir=path.posix.dirname(full),numbers=[];
    if(dir.split('/').some(p=>/^(old|backup|archive|_)/.test(p)))continue;
    let base=path.posix.basename(full).replace(/\.[^.]+$/,'');
    if(/^old(?![a-z])|[-_. ]old\d*$/.test(base))continue;
    base=base.replace(/\(\d+\)/g,'').replace(/\d{4}[-_.]\d\d[-_.]\d\d|\d{4,}|\d+(\.\d+)?(khz|k|x)(?![a-z])|\d+\.\d+/g,'')
      .replace(/(?<![a-z])(v|ver|version|take|retake|draft|alt|option)[-_. ]?\d+/g,'')
      .replace(/(?<![a-z])(tight|raw|clean|fit|slow|dry|final)\d*(?![a-z])/g,'')
      .replace(/(?<![a-z])(line|part)([-_. ]?)(one|two|three|four|five|six|seven|eight|nine|ten)(?![a-z])/g,(_,w,gap,n)=>w+gap+(words.indexOf(n)+1));
    // A numbered Short or episode is its own cut with its own take: its number stays part of the name.
    const key=base.replace(/(?<![a-z])(short|long|reel|cut|ep|episode)[-_. ]?\d+|\d+/g,(m,cut)=>cut?m:(numbers.push(+m),'#')).replace(/[-_. ]+/g,' ').trim();
    if(!numbers.length)continue;
    const id=dir+'/'+key;
    if(!groups.has(id))groups.set(id,new Set());
    groups.get(id).add(numbers.join());
  }
  // voice16 beside voice48 is one take at two sample rates; line_16 beside line_24 is two lines.
  const rates=(id,set)=>!/(line|part) ?#/.test(id)&&[...set].every(n=>['8','11','16','22','24','32','44','48','96'].includes(n));
  return Math.max(0,...[...groups].map(([id,set])=>rates(id,set)?0:set.size));
}
export function timeline(root, files, cards, tree, moves = {}) {
  let lanes = {};
  const stale = [];
  const order = optional(root, 'order.json', {});
  const edit=optional(root,'edit/edit.json',{});
  const entries=[order.audio,edit.audio].filter(Array.isArray).flat();
  for (const f of files) {
    if (f.name.startsWith('refs/')) continue;
    const lane = f.kind === 'captions' ? 'Captions' : f.kind === 'audio' &&
      (/ambien|room[-_ ]?tone|atmos/i.test(f.name) ? 'Ambience' : /music|score|song/i.test(f.name) ? 'Music' :
       /voice|narrat|speech|(^|\/)vo[._-]/i.test(f.name) ? 'Voice' : /sfx|foley|effect/i.test(f.name) ? 'SFX' : '');
    if (!['audio','captions'].includes(f.kind)) continue;
    const placements=entries.filter(e=>e?.file===f.name);
    // Each placement is one cue with its own name. A move made in Studio sits over the plan and never edits it.
    (placements.length?placements:[{}]).forEach((e,i)=>{
      const name=f.kind==='audio'&&['Voice','Music','Ambience','SFX'].find(k=>k.toLowerCase()===String(e.lane).toLowerCase())||lane;
      const start=e.start??e.at??0,planned=Number.isFinite(start)&&start>=0&&start<=86400?start:0;
      // A move counts only against the plan it was made on. Once the plan changes (the agent applied it, re-timed the
      // sound or put another in its place) the move is out of date: the plan is shown and the move is named for dropping.
      const cue=f.name+'#'+i,move=f.kind==='audio'&&Object.hasOwn(moves||{},cue)?moves[cue]:null,live=move?.planned===planned&&Number.isFinite(move.to);
      if(move&&!live)stale.push(cue);
      const to=live?move.to:planned,moved=to!==planned;
      if(name)(lanes[name] ||= []).push({...f,cue,start:moved?to:planned,...(moved?{planned}:{}),...(placements.length?{placed:true}:{})});
    });
  }
  lanes=Object.fromEntries(['Voice','Music','SFX','Ambience','Captions'].filter(k=>lanes[k]).map(k=>[k,lanes[k]]));
  // The owner's voice rule (21 Dec): one whole take, never line by line or spliced.
  // Pieces are what the edit places on the Voice lane; with nothing placed, what the file names show.
  const voice=lanes.Voice||[],pieces=voice.filter(c=>c.placed).length||numberedPieces(voice.map(c=>c.name));
  const warnings=pieces>1?['The voice is in '+pieces+' pieces. The rule is one whole take, never line by line or spliced. Ask for one voice file.']:[];
  let shots = Array.isArray(order.shots) ? order.shots.filter(s => s.b > s.a).map(s => ({ n:s.n, start:+s.a, seconds:s.b-s.a, label:s.id })) : [];
  let t = 0;
  if (!shots.length) for (const line of optional(root, 'board/shots.md', '').split('\n')) {
    const [,n,,len,,,label] = line.split('|').map(x => x.trim());
    if (/^\d+$/.test(n) && parseFloat(len) > 0) {
      shots.push({ n:+n, start:t, seconds:parseFloat(len), label }); t += parseFloat(len);
    }
  }
  if (!shots.length) for(const s of tree?.shots||[]){
    const m=/^(\d+(?:\.\d+)?)\s*[-–—]\s*(\d+(?:\.\d+)?)/.exec(s.time);
    if(m&&+m[2]>+m[1])shots.push({n:s.n,start:+m[1],seconds:m[2]-m[1],label:s.see,file:files.find(f=>f.name===s.preview)});
  }
  const groups = new Map(), stills = new Map();
  const placements=new Map((Array.isArray(order.shots)?order.shots:[]).filter(s=>s?.file&&Number.isInteger(s.n)).map(s=>[s.file,s.n]));
  for (const f of files) {
    const m = /(?:^|\/)shot[-_ ]?(\d+)(?:\D|$)/i.exec(f.name);
    const number=placements.get(f.name)??Number(m?.[1]);
    if (!number || !['image','video'].includes(f.kind) || f.name.startsWith('refs/') || cards[f.name]?.state === 'Rejected') continue;
    const score = (cards[f.name]?.state === 'Picked' ? 2 : 0) + Number(f.kind === 'video');
    if ((groups.get(number)?.score ?? -1) <= score) groups.set(number, { score, f });
    if (f.kind === 'image' && (stills.get(number)?.score ?? -1) <= score) stills.set(number, { score, f });
  }
  if (!shots.length) shots = [...groups.keys()].sort((a,b)=>a-b).map((n,i)=>({ n, start:i*3, seconds:3, estimate:true }));
  for (const s of shots) {
    s.file = groups.get(+s.n)?.f||s.file;
    // The still stays reachable once a clip takes the shot.
    s.still = stills.get(+s.n)?.f || (s.file?.kind === 'image' ? s.file : undefined);
  }
  for(const cue of Object.keys(moves||{}))if(!stale.includes(cue)&&!Object.values(lanes).flat().some(c=>c.cue===cue))stale.push(cue);
  return { shots, lanes, warnings, stale, fps:order.fps || 24 };
}
export function answer(root, a) {
  const p = read(path.join(root, 'project.json'), {}), stop = p.makerStop;
  if (!stop || stop.id !== a.id || stop.stage !== a.stage || !/^[a-z]+$/.test(a.stage) || !['approve','redo'].includes(a.choice) ||
      typeof a.text !== 'string' || !a.text.trim() || a.text.length > 4000 || scan(root).links.length) throw Error('Check the current stop, remove linked files and write your answer.');
  const encoded = Buffer.from(JSON.stringify({ id:a.id, choice:a.choice, text:a.text })).toString('base64url');
  const r = spawnSync(process.execPath, [agents, 'gate', a.stage, root, '--studioAnswer', encoded], { encoding:'utf8', timeout:120000 });
  if (r.status !== 0) throw Error((r.stderr || r.stdout || 'The review could not finish.').trim());
  change(inbox(root), empty(), d => add(d, 'maker', 'gate', a.text, { stage:a.stage, choice:a.choice }));
}
const clientName = /^[\p{L}\p{N}][\p{L}\p{N} .'-]{0,59}$/u, clientBy = n => typeof n?.by === 'string' && n.by.startsWith('client (');
// A client's timed note goes into the production record (notes.mjs) when the folder is a project, else into Studio's own record.
export function clientNote(root, a) {
  const tidy = v => typeof v === 'string' ? v.replace(/\s+/g,' ').trim() : '';
  const text = tidy(a?.text), name = tidy(a?.by), at = Math.round(a?.at * 10) / 10;
  if (typeof a?.at !== 'number' || !(at >= 0 && at <= 86400) || !text || text.length > 2000 || !clientName.test(name) || /^(maker|owner)$/i.test(name))
    throw Error('Give your name, a time in the film and a note of up to 2,000 characters.');
  const by = 'client (' + name + ')', full = 'Too many notes here. Ask the maker to clear some first.';
  if (fs.existsSync(path.join(root,'project.json'))) {
    if ((optional(root,'project.json',{}).notes || []).filter(clientBy).length >= 500) throw Error(full);
    const r = spawnSync(process.execPath, [path.join(here,'notes.mjs'), root, 'add', at + 's ' + text, '--by', by], { encoding:'utf8', timeout:30000 });
    if (r.status !== 0) throw Error('The note could not be saved.');
  } else change(inbox(root), empty(), d => {
    if ((d.client ||= []).length >= 500) throw Error(full);
    d.client.push({ id:randomUUID(), at, note:text, by, date:new Date().toISOString().slice(0,10) });
    return true;
  });
}
export function clientNotes(root) {
  const strip = s => String(s).replace(/^\s*\d+(\.\d+)?\s*s\s+/,'');
  return [...(optional(root,'project.json',{}).notes || []).filter(n => clientBy(n) && !n.done && Number.isFinite(n.at)), ...(read(inbox(root), empty()).client || [])]
    .map(n => ({ at:n.at, text:strip(n.note), by:n.by })).sort((a,b) => a.at - b.at);
}
function media(req, res, file, f) {
  const send = (...args) => sendLocal(res, ...args);
  if (f.kind === 'html') {
    res.setHeader('Content-Security-Policy', "sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'self'");
    const bridge = '<script>addEventListener("message",e=>{if(e.source===parent&&Number.isFinite(e.data)&&typeof draw==="function")draw(e.data)})</script>';
    return send(200, fs.readFileSync(file,'utf8') + bridge, 'text/html; charset=utf-8');
  }
  const size = fs.statSync(file).size;
  const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '');
  const start = range ? +range[1] : 0, end = range?.[2] ? Math.min(size-1,+range[2]) : size-1;
  if (start > end) return send(416, 'No frames here.');
  if (range) res.setHeader('Content-Range', 'bytes ' + start + '-' + end + '/' + size);
  res.writeHead(range ? 206 : 200, { 'Content-Type':f.type, 'Content-Length':end-start+1, 'Accept-Ranges':'bytes' });
  const stream = fs.createReadStream(file, { start,end });
  res.on('close', () => stream.destroy());
  stream.on('error', () => res.destroy()).pipe(res);
}
export function serve(root, open, port = 0, { review = false } = {}) {
  const token = randomBytes(32).toString('hex'), box = inbox(root);
  // The client page is off unless asked for. Its key reaches that page only: it cannot answer a stop or change the board.
  const reviewKey = review ? randomBytes(16).toString('hex') : '', base = '/review/' + reviewKey;
  change(box, empty(), () => true);
  const page = fs.readFileSync(path.join(here,'studio.html'),'utf8').replace('STUDIO_TOKEN',token)
    .replace('/* TREE_STYLE */',()=>fs.readFileSync(path.join(here,'studio-tree.css'),'utf8')+fs.readFileSync(path.join(here,'studio-talk.css'),'utf8'))
    .replace('/* TREE_VIEW */',()=>[optics,lensFields,lensOptions,latestLenses,lensSentence].join('\n')+'\n'+fs.readFileSync(path.join(here,'studio-picker.js'),'utf8')+'\n'+credit.toString()+'\n'+touches.toString()+'\n'+fs.readFileSync(path.join(here,'studio-tree.js'),'utf8')+'\n'+fs.readFileSync(path.join(here,'studio-talk.js'),'utf8').replaceAll('STUDIO_TOKEN',token));
  let listed = new Map(), stamp, progress, tree, treeKey, busy = false;
  function snapshot() {
    const { files, drafts, links, stamp:key } = scan(root), data = read(inbox(root), empty());
    listed = new Map(files.map(f => [f.url.slice(3),f]));
    const project = optional(root,'project.json',{}), stages = [];
    if (treeKey !== key) { treeKey = key; tree = null } // tree: his saved words show at once, also while the road is read
    if (stamp !== key && !busy) {
      stamp = key; tree = null;
      progress = { title:project.title || path.basename(root), stages: !links.length && project.title ? progress?.stages || stages : stages };
      if (links.length) progress.warning = 'Linked files skipped. Remove links to show the road and answer stops.';
      else if (fs.existsSync(path.join(root,'project.json'))) {
        busy = true;
        execFile(process.execPath,[agents,'show',root,'--json'],{ timeout:120000 },(err,out)=>{
          busy = false;
          try { progress = JSON.parse(out); tree = null } catch { progress.warning = 'Could not read the road. Check project.json.'; stamp = null }
        });
      }
    }
    const refs = optional(root,'refs/refs.json',[]);
    const rows = Array.isArray(refs) ? refs.map(r=>({...r, ref:String(r.ref).replaceAll('\\','/')})) : [];
    for (const f of files) if (f.name.startsWith('refs/') && !rows.some(r=>r.ref === f.name)) rows.push({ ref:f.name });
    const sequences = {};
    for (const f of files.filter(f=>f.kind==='image')) {
      const m = /^(.*?)(\d+)(\.[^.]+)$/.exec(f.name);
      if (m) (sequences[m[1]+'#'+m[3]] ||= []).push(f.name);
    }
    const series = Object.values(sequences).filter(a=>a.length>1).map(frames=>{
      const dir = path.posix.dirname(frames[0]);
      const meta = optional(root,dir+'/frames.json',null) || (dir !== '.' && optional(root,path.posix.dirname(dir)+'/frames.json',{})) || {};
      return { frames, fps:meta.fps || 24 };
    });
    tree ??= filmTree(progress.stages, project, files, name=>{
      const value=optional(root,name,'');
      return typeof value==='string'||name==='order.json'?value:JSON.stringify(value,null,2);
    }, name=>inside(root,name),drafts);
    if (!project.title && tree.title) progress.title=tree.title;
    // tree: words that can be changed, pictures for shots without any, the maker's changes and notes, another chat's lease
    if (!tree.raw) { const raw = wordsReader(root); tree.raw = Object.fromEntries(['idea','look'].map(k=>[k,raw(k) ?? ''])); for (const s of tree.shots) s.raw = raw('shot:'+s.n); tree.recipe = madeFromScript(root) }
    tree.stills = {};
    for (const [n,f] of Object.entries(shotStills(root,tree,files))) { listed.set(f.url.slice(3),f); tree.stills[n] = f.url }
    const lock = lockOf(root);
    Object.assign(data,treeRecord(root,data));
    const { stale, ...mix } = timeline(root,files,data.cards,tree,data.cues);
    if (stale.length && forget(root,stale)) data.cues = Object.fromEntries(Object.entries(data.cues).filter(([c])=>!stale.includes(c)));
    const answered=tree.waiting&&data.messages.some(m=>m.who==='maker'&&m.review===tree.waiting&&!m.undone);
    return { progress, tree:answered?{...tree,waiting:undefined}:tree, busy, files, series, refs:rows, lock, talk:talkSummary(root), ...mix, ...data, history:data.history.length,
      reviewNotes:(project.notes || []).filter(n=>!n.done && Number.isFinite(n.at)).concat(data.client || []) };
  }
  async function json(req) {
    if (!/^application\/json\b/i.test(req.headers['content-type'] || '')) throw Object.assign(Error('Send JSON.'),{status:415});
    const chunks = []; let size = 0;
    for await (const c of req) { if ((size += c.length) > 1000000) throw Object.assign(Error('Message too long.'),{status:413}); chunks.push(c) }
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  }
  const server = http.createServer(async (req,res)=>{
    const send = (...args)=>sendLocal(res,...args);
    try {
      res.setHeader('X-Content-Type-Options','nosniff');
      res.setHeader('Cross-Origin-Resource-Policy','same-origin');
      res.setHeader('Referrer-Policy','no-referrer');
      const client = review && (req.url === base || req.url.startsWith(base + '/'));
      if (!localRequest(req,server.address().port,client ? reviewKey : token)) return send(403,'Refused.');
      if (client) {
        const part = req.url.slice(base.length);
        if (req.method === 'GET' && !part) {
          res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; media-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
          return send(200,fs.readFileSync(path.join(here,'studio-review.html'),'utf8'),'text/html; charset=utf-8');
        }
        if (req.method === 'GET' && part === '/state') {
          const s = snapshot(), film = s.files.find(f => f.name === s.tree.final);
          return send(200,JSON.stringify({ title:s.progress.title, film:film ? { name:film.name, url:film.url } : null, notes:clientNotes(root) }),'application/json');
        }
        if (req.method !== 'POST' || part !== '/note') return send(404,'Not listed.');
        clientNote(root, await json(req));
        return send(200,'Saved.');
      }
      if (req.method === 'GET') {
        if (req.url === '/') {
          res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; media-src 'self'; img-src 'self'; frame-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
          return send(200,page,'text/html; charset=utf-8');
        }
        if (req.url === '/state') return send(200,JSON.stringify(snapshot()),'application/json');
        if (req.url === '/talk/prompter') {
          res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; media-src 'self' blob:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
          return send(200,prompterPage(root,token),'text/html; charset=utf-8');
        }
        if (/^\/talk(?:$|[/?])/.test(req.url)) return talkGet(root,req,res,send);
        const f = listed.get(safeName(req.url,[...listed.keys()]));
        if (f) return media(req,res,f.real || inside(root,f.name),f);
      }
      if (req.method === 'POST' && /^\/talk(?:$|\/take\?)/.test(req.url)) {
        const held = lockOf(root), a = req.url === '/talk' ? await json(req) : null;
        if (held) throw Error('Read only: '+held.holder+' is working on this film until '+held.until+'.');
        return send(200,JSON.stringify(a ? talkAct(root,a) : await saveTake(root,req)),'application/json');
      }
      if (req.method !== 'POST' || req.url !== '/change') return send(404,'Not listed.');
      const a = await json(req);
      if (a.kind === 'close') { send(200,'Closed.'); server.close(); server.closeIdleConnections?.(); setTimeout(()=>server.closeAllConnections?.(),500).unref(); return }
      if (lockOf(root) && !['gate','message'].includes(a.kind)) throw Error('Read only: '+lockOf(root).holder+' is working on this film until '+lockOf(root).until+'.');
      if (treeKinds.has(a.kind)) { const s = snapshot(); treeChange(root,a,on=>touches(s,on)) }
      else if (a.kind === 'gate') answer(root,a);
      else revise(root,a,[...listed.values()],a.kind==='lens'?snapshot().tree:a.kind==='cue'?snapshot():undefined);
      if (['timing','undo'].includes(a.kind)) syncTiming(root);
      send(200,'Saved.');
    } catch(e) { if (!res.headersSent) send(e.status || 400,e.message); else res.destroy() }
  });
  syncTiming(root);
  server.listen(port,'127.0.0.1',()=>{
    const url = 'http://127.0.0.1:' + server.address().port + '/';
    console.log(url);
    if (review) console.log('Client review (this computer only): ' + url.slice(0,-1) + base);
    if (open) openLocal(url);
  });
  if (review) server.review = base;
  return server;
}
export function syncTiming(root) {
  change(inbox(root), empty(), d=>{
    const file = path.join(studio(root),'timing.json');
    if (d.timing) atomic(file,d.timing);
    else if (d.messages.some(m=>m.kind==='timing')) fs.rmSync(file,{force:true});
  });
}
async function main([cmd,folder,...args]) {
  if (cmd === 'test' && folder === 'tree') return (await import('./studio-tree-test.mjs')).treeTest();
  if (cmd === 'test' && folder === 'talk') return (await import('./studio-talk-test.mjs')).talkTest();
  if (cmd === 'test' && folder === 'timeline') return (await import('./studio-timeline-test.mjs')).timelineTest();
  if (cmd === 'test') return (await import('./studio-test.mjs')).test();
  if (cmd === 'setting') {
    console.log(preference(folder) ? 'Studio on' : 'Studio off');
    if (folder === 'yes' && args[0]) serve(fs.realpathSync(args[0]),true);
    return;
  }
  if (!folder) throw Error('Use studio.mjs open, wait or say followed by the project folder.');
  const root = fs.realpathSync(folder);
  const opt = (k,def) => args.includes('--'+k) ? args[args.indexOf('--'+k)+1] : def;
  if (cmd === 'open') return serve(root,opt('open') !== 'no',+opt('port',0),{ review:opt('review') === 'yes' });
  if (cmd === 'say') {
    const kind = opt('kind'), text = args.at(-1);
    if (!['read','question','done','note'].includes(kind) || args.length < 3) throw Error('Use --kind read|question|done|note followed by your words.');
    const cards = args.flatMap((s,i)=>s==='--card' ? [args[i+1]] : []);
    change(inbox(root), empty(), d=>add(d,'agent',kind,text,{cards,author:opt('by',''),about:opt('about')}));
    console.log('On the board.'); return;
  }
  if (cmd === 'wait') {
    const end = Date.now() + 1000 * Number(opt('timeout',900));
    do {
      const m = take(root);
      if (m) { console.log(JSON.stringify(m)); return }
      await delay(200);
    } while (Date.now() < end);
    console.error('No new message. Nothing approved.'); process.exitCode = 2; return;
  }
  throw Error('Use open, say, wait, setting or test.');
}
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) main(process.argv.slice(2)).catch(e => { console.error(process.env.STYLE_DEBUG ? e : e.message); process.exitCode = 1 });
