// Read-only projection of the real road. A role, a file and a maker decision
// are separate evidence. None can advance another.
import { boardShots } from './board-script.js';
import fs from 'node:fs';
import { lensPlan } from './studio-lens.js';
import { spoken } from './studio-tree-store.mjs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const departments = JSON.parse(fs.readFileSync(new URL('departments.json',import.meta.url)));
const drawnGroups=new Set(['Looks: Flat 2D motion','Looks: Hand-drawn','Looks: Characters','Western hand-drawn animation']);
const drawnStyles=new Set(JSON.parse(fs.readFileSync(new URL('../styles.json',import.meta.url)))
 .filter(s=>drawnGroups.has(s.group)||s.slug==='warli').map(s=>s.slug));
function drawnLook(look){
 const style=look.toLowerCase().replace(/\s+/g,'-');
 if(drawnStyles.has(style))return true;
 if(/\b(?:live-action|photographic|filmed|3d|cgi|stop-motion)\b/.test(style))return false;
 return /^(?:2d|(?:hand-)?drawn|painted|illustrated|cel-animation|(?:paper-)?cut-?outs?|stick-figure|warli)\b/.test(style) ||
   /\b(?:2d-animation|hand-drawn|cel-animation|painting|illustration)\b/.test(style);
}
const checker = fileURLToPath(new URL('script.mjs',import.meta.url));
const lines = s=>s.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
const clean = s=>typeof s==='string'?s.replace(/<!--[\s\S]*?-->/g,'').trim():'';
// Marks, template lines and unfilled blanks are never content.
const seeds=/^(?:One idea per line\.|One shot per block\.|See guides\/|Where things are:|What to do next:|Budget\. One line per paid step|"tries" is how many|Costs are in your unit|(?:- )?none yet$|Every thing in the video you did not make|Kinds: music, )/i;
export function readable(text){
 const result=[];let head='';
 for(let s of clean(text).split(/\r?\n/)){
  const bold=/^\s*(?:[-*]\s+)?\*\*[^*]+:?\*\*:?\s*$/.test(s);
  s=s.trim();
  // A table with only its headings, or its "e.g." row, has not been filled in.
  if(/^\|\s*e\.g\.\s/i.test(s))continue;
  if(/^\|[\s:|-]+\|?$/.test(s)&&result.at(-1)?.includes(' · ')){head=result.pop();continue}
  if(head&&s.startsWith('|')){result.push(head);head=''}
  if(!s||/_{4,}/.test(s)||bold||/^#\s/.test(s)||/^\|[\s:|-]+\|?$/.test(s)||/^`{3}/.test(s))continue;
  s=s.replace(/^#{2,}\s*/,'').replace(/\*\*([^*]+)\*\*/g,'$1').replace(/__([^_]+)__/g,'$1').replace(/(^|[\s("'])\*([^*\s][^*]*)\*(?=$|[\s.,;:!?)"'])/g,'$1$2').replaceAll('`','')
   .replace(/!?\[([^\]]+)\]\([^)\s]+\)/g,'$1').replace(/^>\s?/,'').replace(/^[*+]\s+/,'- ');
  if(s.startsWith('|'))s=s.split('|').map(x=>x.trim()).filter(x=>x&&x!=='-').join(' · ');
  if(s&&!seeds.test(s))result.push(s)
 }
 return result.join('\n');
}
// budget.txt starts with sample prices. Until one of them changes it is nobody's budget.
const sampleBudget=s=>/^video clips, 5 s, 720p\s*\| 12 \| 140 \| 3\s*$/m.test(s)&&/^start stills\s*\| 12 \| 30\s*\| 2\s*$/m.test(s)&&/^upscale finished film\s*\| 1\s*\| 200 \| 1\s*$/m.test(s);
const same=(a,b)=>a.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()===b.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
// The idea: his brief, else the one line in ideas.txt when it is more than the title, else what the research says it is.
function ideaOf(brief,ideas,facts,title=''){
 const said=readable(field(brief,'The idea in one sentence'));
 if(said)return {text:said};
 const list=lines(ideas).filter(x=>!x.startsWith('#')).map(x=>x.replace(/\s*\|.*$/,''));
 if(list.length===1&&!same(list[0],title))return {text:readable(list[0]),from:'ideas.txt'};
 const hook=/^The one surprising fact[^:\n]*:[ \t]*(\S.*)$/im.exec(facts)?.[1];
 return hook&&!/_{3,}/.test(hook)?{text:readable(hook).replace(/^./,c=>c.toUpperCase()),from:'the research'}:{text:''};
}
// "none (calm pace)" means no named director, and a note. The note is the direction.
function directionOf(text){
 const rest=/^none(?:\s*$|\s*([:(,.-].*)$)/is.exec(text);
 if(!rest)return text;
 let note=(rest[1]||'').replace(/^[:(,.\s-]+/,'');
 if(/^\s*\(/.test(rest[1]||''))note=note.replace(/\)\.?$/,'');
 return note.replace(/^./,c=>c.toUpperCase());
}
const clock=s=>{const m=/^(?:(\d+):)?(\d+(?:\.\d+)?)/.exec(s||'');return m?(+m[1]||0)*60+ +m[2]:undefined};
// His yes at a stop covers every stage that stop asked about. Without his recorded words there is no tick.
const stops={light:['purpose','idea','research','plan','rights','script','board','look','camera'],package:['make','edit','sound','finish','screen']};
function acceptedBy(project,k){
 if(!project.approved?.[k]||clean(project.redo?.[k])||['sent back','refused'].includes(project.watchdog?.[k]?.verdict))return false;
 const own=x=>!!project.approved?.[x]&&!project.auto?.[x]&&!!clean(project.makerWords?.[x]);
 return own(k)||Object.entries(stops).some(([stop,list])=>list.includes(k)&&own(stop));
}
// Scenes are named only by the maker's own headings: "## The rise" above a shot, or a Scene column in the shot list.
function sceneNames(script,board){
 const names=new Map();let name='',shot=0,seen=false,wide=false;
 for(const raw of script.split(/\r?\n/)){
  const s=raw.trim(),h=/^#{2,3}\s*(?:scene\s*\d*\s*[:.-]?\s*)?(.+)$/i.exec(s);
  if(h){name=readable(h[1]);continue}
  if(!s||s.startsWith('#'))continue;
  if(s.startsWith('[')||seen&&/^SEE:/i.test(s)||!shot){shot++;seen=false}
  if(/\bSEE:/i.test(s))seen=true;
  if(name&&!names.has(shot))names.set(shot,name)
 }
 for(const s of board.split(/\r?\n/)){
  const cells=s.split('|').map(x=>x.trim());
  if(/^#$/.test(cells[1]))wide=cells.findIndex(c=>/^scene$/i.test(c));
  else if(wide>0&&/^\d+$/.test(cells[1])&&cells[wide])names.set(+cells[1],readable(cells[wide]))
 }
 return names;
}
export function scenesOf(shots,names=new Map()){
 const groups=[];
 if(shots.length&&shots.every(s=>names.get(s.n)))for(const s of shots){
  if(groups.at(-1)?.name!==names.get(s.n))groups.push({name:names.get(s.n),shots:[]});
  groups.at(-1).shots.push(s.n)
 }
 if(groups.length>1&&groups.length<=14)return groups;
 const size=Math.max(1,shots.length>12?Math.max(5,Math.ceil(shots.length/10)):1),plain=[];
 for(let i=0;i<shots.length;i+=size){
  const part=shots.slice(i,i+size).map(s=>s.n);
  plain.push({name:part.length>1?'Shots '+part[0]+' to '+part.at(-1):'Shot '+part[0],shots:part})
 }
 return plain;
}
const field = (s,key)=>lines(s.replaceAll('**','')).find(x=>x.toLowerCase().startsWith(key.toLowerCase()+':'))?.slice(key.length+1).trim()||'';
const sources = {
 purpose:['brief.md'],idea:['brief.md','ideas.txt'],research:['facts.md'],plan:['budget.txt','brief.md'],
 script:['script.txt','script-notes.md'],board:['board/shots.md'],camera:['script.txt','board/shots.md'],
 look:['brief.md','look.md'],light:['lights.md'],make:['shoot.md','prompts.md'],edit:['edit/notes.md','edit/edit.json'],
 sound:['sound/notes.md','sound/spots.md'],finish:['finish.md','out/qc.txt'],screen:['screening.md'],archive:['archive.json']
};
function library(text,proof,k){
 const result=[];
 if(proof.endsWith('.json')){
  // Accept only explicitly named choices. An arbitrary title is not a pick.
  const todo=[];
  try{todo.push(JSON.parse(text))}catch{return result}
  while(todo.length){
   const record=todo.pop();
   if(!record||typeof record!=='object')continue;
   for(const [key,value] of Object.entries(record)){
    if(value&&typeof value==='object')todo.push(value);
    if(!/^(technique|style|edit[ _-]?pattern|shot[ _-]?recipe)$/i.test(key))continue;
    const pick=clean(value)||clean(value?.pick);
    const by=clean(value?.by)||clean(record.by);
    if(pick)result.push({pick,...(by?{by}:{}),reason:clean(value?.reason)||clean(record.reason),proof});
   }
  }
  return result;
 }
 for(const line of lines(text.replaceAll('**',''))){
  const match=/^(?:[#*-]+\s*)?(technique|style|look|edit pattern|shot recipe|shape|hook|also):\s*(.+)$/i.exec(line);
  if(!match || (proof==='brief.md' && k!=='look') || (proof==='script.txt' && k==='camera' && !/shot recipe/i.test(match[1])))continue;
  const [pick,...rest]=match[2].split(/\s+(?:—|–|-|because|why:)\s+/i);
  if(pick && !/^[_ .-]+$/.test(pick))result.push({pick,reason:rest.join(' '),proof});
 }
 return result;
}
function checks(resolve,hasScript){
 const results={Hook:'not run',Loops:'not run',Structure:'not run','Cold read':'not run'};
 if(!hasScript)return results;
 const verdict=b=>b===true?'passed':b===false?'failed':'not run';
 try{
  const file=resolve('script.txt');
  const r=spawnSync(process.execPath,[checker,'--check',file,'--story','--studio-json'],{encoding:'utf8',timeout:6000,windowsHide:true});
  if(r.status===0){
   const x=JSON.parse(r.stdout);
   results.Hook=verdict(x.hook);
   results.Structure=verdict(x.structure);
   if(x.loops)results.Loops=verdict(x.loops.passed)+' · '+x.loops.opened+' opened, '+x.loops.closed+' closed';
  }
  let answers;try{answers=resolve('coldread/answers.md');fs.accessSync(answers)}catch{return results}
  const cold=fileURLToPath(new URL('coldread.mjs',import.meta.url));
  const c=spawnSync(process.execPath,[cold,'check',file,'--answers',answers],{encoding:'utf8',timeout:6000,windowsHide:true});
  if(/^Cold read:/m.test(c.stdout)&&[0,2].includes(c.status))results['Cold read']=verdict(c.status===0);
 }catch{ /* No result is not a pass. */ }
 return results;
}
// Only an explicit maker record gets the owner's handwriting.
export function credit(record) {
 const owner=record?.who==='maker'||(!record?.who&&record?.by==='maker');
 const name=owner?'Owner':(record?.who==='agent'?record.author:record?.by)?.trim?.()||'not recorded';
 return {name,style:owner?'hand':'attribution'};
}
// Named as one shot, scene or clip: "shot-02", "film_sh010", "s06", a bare number or frame range, or one of a numbered run ("01-hook", "02-peak").
function isClip(name,files){
 const dir=name.slice(0,name.lastIndexOf('/')+1),stem=name.slice(dir.length).replace(/\.[^.]+$/,''),lead=s=>/^(\d{1,3})[ ._-]/.exec(s)?.[1];
 if(/(?:^|[^a-z])(?:shots?|scenes?|clips?|sh|sc|sb)[ ._-]*\d/i.test(stem)||/^(?:s|takes?|beat|segment)[ ._-]*\d+(?![\d]*e\d)/i.test(stem)||/^(?:0\d*|\d{1,3})[a-z]?(?:-\d+)?$/i.test(stem))return true;
 return !!lead(stem)&&!/\bfinal\b/i.test(stem.replaceAll('_',' '))&&files.some(f=>f.kind==='video'&&f.name.startsWith(dir)&&![undefined,lead(stem)].includes(lead(f.name.slice(dir.length))));
}
export function filmTree(stages,project,files,read,resolve,drafts=[]){
 const script=clean(read('script.txt')),brief=clean(read('brief.md'));
 // Imported notes describe work only. They cannot create a road or a gate.
 let notes;
 try{notes=JSON.parse(read('film-notes.json'))}catch{}
 // A live road owns its stages and plans. Only the picture link travels with it.
 const imported=stages.length?null:notes;
 const byNumber=new Map();
 function shotFor(n){
  if(!byNumber.has(n))byNumber.set(n,{n});
  return byNumber.get(n);
 }
 if(Array.isArray(imported?.shots))for(const x of imported.shots){
  if(!Number.isInteger(x?.n))continue;
  const entry=shotFor(x.n);
  for(const key of ['time','see','hear','camera'])entry[key] ||= clean(x[key]);
 }
 for(const row of lines(clean(read('board/shots.md')))){
  const [,n,time,length,beat,camera,see,hear]=row.split('|').map(s=>s.trim());
  if(!/^\d+$/.test(n)||see===undefined)continue;
  // A populated storyboard field supersedes the imported note for this shot.
  const entry=shotFor(+n);
  for(const [key,value] of Object.entries({time,beat,camera,see,hear}))if(value)entry[key]=value;
  if(parseFloat(length)>0){entry.at=clock(time);entry.seconds=parseFloat(length)}
 }
 // Narration alone is a script, not a shot list: it never becomes "300 shots planned".
 const scriptShots=boardShots(script).filter((s,_,all)=>all.some(x=>x.see||x.shot));
 scriptShots.forEach(({see,shot,hear,beat},i)=>{
  const entry=shotFor(i+1);
  // A live SHOT line replaces the whole camera direction, including removed settings.
  entry.camera=stages.length && shot ? shot : entry.camera || shot;
  entry.see ||= see;entry.hear ||= hear;entry.beat ||= beat;
 });
 const order=read('order.json'),placements=new Map(),rank=new Map();
 if(Array.isArray(order?.shots))for(const x of order.shots){
  if(!Number.isInteger(x?.n))continue;
  rank.set(x.n,rank.size);
  if(clean(x.file))placements.set(x.file,x.n);
  const shot=shotFor(x.n);
  if(x.b>x.a){shot.at=+x.a;shot.seconds=x.b-x.a}
  if(!stages.length || !scriptShots[x.n-1]?.shot){
   const camera=[...new Set((Array.isArray(x.pins)?x.pins:[]).map(p=>clean(p?.Camera)).filter(Boolean))];
   shot.camera=[shot.camera,...camera,clean(x.move)].filter(Boolean).join(' · ');
  }
  shot.see ||= clean(x.id);
 }
 const footage=files.filter(f=>['video','image'].includes(f.kind)&&!f.name.startsWith('refs/'));
 for(const f of footage){
  // A waiting picture can have a shot number without being a rendered try.
  if(f.name===notes?.waiting && !placements.has(f.name))continue;
  const n=placements.get(f.name)??/(?:^|\/)shot[-_ ]?(\d+)(?:\D|$)/i.exec(f.name)?.[1];
  if(!n||f.name.startsWith('out/')||f.real)continue;
  const shot=shotFor(+n);
  (shot.tries??=[]).push(f.name);
 }
 // A film the maker pointed to wins. Then the usual places, where parts, tests and silent pictures are not the film,
 // and neither is a shot's try or a numbered clip.
 const tried=new Set([...byNumber.values()].flatMap(s=>s.tries||[]));
 const linked=footage.filter(f=>f.kind==='video'&&f.name.startsWith('film/')&&f.real);
 const usual=footage.filter(f=>f.kind==='video'&&!f.real&&!tried.has(f.name)&&!isClip(f.name,footage)&&(/^(?:out|final|finals|exports?|renders?|deliver(?:y|ed|ables?)?)\/[^/]+$/i.test(f.name)||/^[^/]*\bfinal\b[^/]*$/i.test(f.name.replaceAll('_',' ')))&&!/(?:^|[ /_-])(?:short|cover|thumb|cut|preview|trailer|draft|test|picture|silent|template|proof)(?:\d*[ ._-]|$)/i.test(f.name));
 const exports=linked.length?linked:usual;
 const modified=f=>{try{return fs.statSync(f.real||resolve(f.name)).mtimeMs}catch{return 0}};
 const newest=exports.sort((a,b)=>modified(b)-modified(a))[0],final=newest?.name,finalAt=newest?modified(newest):undefined;
 const shots=[...byNumber.values()];
 if(rank.size)shots.sort((a,b)=>(rank.get(a.n)??Infinity)-(rank.get(b.n)??Infinity));
 const idea=ideaOf(brief,clean(read('ideas.txt')),clean(read('facts.md')),clean(project.title));
 const words=spoken(typeof read('script.txt')==='string'?read('script.txt'):'');
 const nodes={};
 const sections=imported?['idea','script','board','camera','plan','look','sound'].filter(k=>
  clean(imported[k])||(['board','camera'].includes(k)&&shots.length)||(k==='sound'&&files.some(f=>f.kind==='audio'))):[];
 for(const k of [...stages.map(s=>s.k),...sections,'director']){
  const sheet=clean(read('departments/'+k+'.md'));
  const work=new Map(sheet.split(/^## /m).slice(1).map(block=>{
   const [role,...body]=lines(block);
   return [role,body.filter(x=>/^Done:\s*\S/i.test(x)).map(x=>x.slice(5).trim()).join('\n')];
  }));
  const crew=(departments[k]||[]).map(({role,duty})=>({role,duty,done:work.get(role)}));
  const docs=(sources[k]||[k+'.md']).map(proof=>[proof,clean(read(proof))]).filter(([,s])=>s);
  const picks=[...docs,['departments/'+k+'.md',sheet]].flatMap(([proof,s])=>library(s,proof,k));
  // The brief belongs to every stage, so a stage shows its own line of it and never the whole form.
  const own=docs.filter(([proof,s])=>proof!=='brief.md'&&!(k==='camera'&&sources.camera.includes(proof))&&!(k==='plan'&&sampleBudget(s))).map(([,s])=>readable(s)).filter(Boolean);
  const full=(k==='purpose'?['Who','After watching they will','Where','Length and shape'].map(f=>[f,readable(field(brief,f))]).filter(([,v])=>v).map(([f,v])=>f+': '+v):own).join('\n\n');
  const note=crew.map(r=>r.done).filter(Boolean).join('\n');
  const summary={
   idea:idea.text,purpose:readable(field(brief,'Who')),plan:readable(field(brief,'Budget')),
   look:readable(field(brief,'Look')),script:words.map(w=>w.text).join('\n'),
   board:shots.map(s=>s.see).filter(Boolean).join('\n'),camera:shots.map(s=>s.camera).filter(Boolean).join('\n'),
   director:note||directionOf(readable(field(brief,'Direction'))),measure:project.results?.at?.(-1)?.note
  }[k];
  const text=clean(imported?.[k])||summary||note||(k==='idea'||k==='director'?'':full);
  const back=project.watchdog?.[k]?.verdict==='sent back';
  const auto=!!project.auto?.[k];
  const versions=drafts.filter(d=>({screenplay:"board",direction:"director"}[d.key]||d.key)===k).map(d=>({name:d.name,text:readable(read(d.name))}));
  const agent=({idea:'ideas',script:'writer',board:'board artist',director:'Odysseus, director',camera:'cinematographer',plan:'planner',look:'art director',sound:'sound designer'})[k]||crew[0]?.role;
  nodes[k]={agent,accepted:acceptedBy(project,k),handedIn:!!project.handedIn?.[k],redoBy:clean(project.redo?.[k])?{who:'maker'}:{who:'agent',author:'Watchdog'},versions,crew,picks,text,full:clean(imported?.[k])||(k==='script'?script:full)||text,auto,words:auto?'':clean(project.makerWords?.[k]),redo:clean(project.redo?.[k])||(back?clean(project.watchdog[k].notes):'')};
  // A finished film shows what was made. Its old checks would read as faults, and cost seconds to run.
  if(k==='script')nodes[k].checks=final?{}:checks(resolve,lines(script).some(x=>!x.startsWith('#')));
 }
 const listed=name=>footage.find(f=>f.name===name)?.name;
 const opening=shots.find(s=>s.n===notes?.openingShot);
 if(opening)opening.preview=listed(notes.waiting);
 for(const shot of shots)Object.assign(shot,lensPlan(shot));
 const drawn=drawnLook(clean(project.picks?.look)||clean(project.picks?.style)||clean(project.look)||field(brief,'Look')||clean(imported?.look));
 return {drawn,nodes,shots,clips:footage.filter(f=>f.kind==='video'&&!f.real&&isClip(f.name,footage)).map(f=>f.name),final,finalAt,words,scenes:scenesOf(shots,sceneNames(script,clean(read('board/shots.md')))),
  ideaFrom:imported?undefined:idea.from,shape:clean(project.shape),results:Array.isArray(project.results)?project.results.length:0,choiceWho:clean(imported?.choiceWho),sections,title:clean(imported?.title),waiting:listed(notes?.waiting),
  choice:listed(imported?.choice),choiceLabel:clean(imported?.choiceLabel),choiceWords:clean(imported?.choiceWords)};
}

// What a change to these words reaches. The page shows it before he saves; nothing is remade by it.
// Self-contained, because the page runs this same function.
export function touches({tree,files=[],lanes={}},on){
 const [kind,value]=String(on).split(':'),items=[],steps=new Set(),shots=[];
 const made=s=>!!(s?.tries?.length||s?.preview||tree.stills?.[s?.n]),named=list=>list.length<2?list.join(''):list.slice(0,-1).join(', ')+' and '+list.at(-1);
 const film=()=>{if(tree.final){items.push('the finished film');steps.add('film')}};
 if(kind==='line'||kind==='shot'){
  const n=kind==='shot'?+value:tree.words.find(w=>w.line===+value)?.shot,shot=tree.shots.find(s=>s.n===n);
  if(kind==='line'&&lanes.Voice?.length){items.push('the voice take');steps.add('edit')}
  if(shot){shots.push(n);items.push('shot '+n);steps.add('shots')}
  if(kind==='line'&&files.some(f=>f.kind==='captions')){items.push('the captions');steps.add('edit')}
  if(kind==='line'&&tree.recipe?.length){items.push('the build steps '+named(tree.recipe));steps.add('edit')}
 }else{
  if(kind==='idea'&&tree.words.length){items.push('the script');steps.add('script')}
  if(tree.shots.length){
   const done=tree.shots.filter(made);
   items.push(done.length?'all '+done.length+' shots made so far':'the plan for '+tree.shots.length+' shots');steps.add('shots');
   shots.push(...done.map(s=>s.n))
  }
 }
 film();
 return {items,steps:[...steps],shots,say:items.length?named(items):'nothing made yet'}
}
