let chatHidden=false;
const answerDrafts=new Map();
function decision(n){
 const c=data.cards[n],by=credit(c);
 return el('div',by.style,by.name+' · '+(c?.reason||c?.state||'Open'))
}
// ---- the film tree: eight steps on one trunk, everything else folded into the step it feeds
const TRUNK=[['idea','Idea',['purpose','research','rights']],['script','Script',[]],['board','Screenplay',['plan','finance','schedule']],
 ['director','Direction',['crew','look','locations']],['camera','Cinematography',['light']],['shots','Shots',['make']],
 ['edit','Edit and sound',['sound','finish','screen']],['film','Final film',['package','deliver','publish','promote','measure','money','archive']]];
const at={view:'whole',shot:null,on:null},treeDrafts=new Map(),begun=new Map(),waves=new Map(),lengths=new Map();
let typingAt=null,wallTop=0;
labels.words='Changed words';labels.redo='Asked to redo';
window.addEventListener('keydown',e=>$('wall')?.keys?.(e));
const short=(s,n=100)=>s?.length>n?s.slice(0,n-1).replace(/[\s,;:]+\S*$/,'').replace(/[,;:]$/,'')+'…':s||'';
const star=s=>'✦  '+s;
const svgEl=(tag,attrs={})=>{const e=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);return e};
const mmss=t=>Math.floor(Math.round(t)/60)+':'+String(Math.round(t)%60).padStart(2,'0');
const count=(n,one,many=one+'s')=>n+' '+(n===1?one:many);
const unstarred=s=>(s||'').replaceAll('*','');
const bare=s=>(s||'').replace(/\s*\((?:at|on)\s[^)]*\)\s*$/i,'').replaceAll('*','');
const SIZES=[[/^(?:EWS|ELS|XWS|XLS|extreme(?:ly)? (?:wide|long))/i,'Extreme wide'],[/^(?:ECU|XCU|BCU|extreme close)/i,'Extreme close'],[/^(?:WS|LS|VWS|FS|wide|long|full)\b/i,'Wide'],[/^(?:MS|MWS|MLS|MCU|medium|mid)\b/i,'Medium'],[/^(?:CU|close|insert|detail|macro)\b/i,'Close']];
const sizeOf=c=>SIZES.find(([re])=>re.test((c||'').trim()))?.[1];

function filmWall(view){
 const t=data.tree,{nodes,final,words}=t,stages=data.progress.stages,get=k=>stages.find(s=>s.k===k),locked=data.lock;
 const shots=t.shots.map(s=>({...s,tries:[...(s.tries||[])]})),choices=latestLenses(data.messages),names=new Map(TRUNK.map(([k,n])=>[k,n]));
 const foldName=k=>({make:'Making the shots',measure:'Results',screen:'Test screening',light:'Light'})[k]||(get(k)?.title||k[0].toUpperCase()+k.slice(1)).replace(/^What is it for\??$/i,'Purpose');
 // A try made from a numbered picture belongs to the same shot.
 const assigned=new Map(shots.flatMap(s=>s.tries.map(n=>[n,s])));
 for(const f of assets){
  if(assigned.has(f.name)||f.kind==='html'||f.name===final)continue;
  let p=data.cards[f.name]?.parent;const seen=new Set();
  while(p&&!assigned.has(p)&&!seen.has(p)){seen.add(p);p=data.cards[p]?.parent}
  if(assigned.has(p)){const shot=assigned.get(p);shot.tries.push(f.name);assigned.set(f.name,shot)}
 }
 for(const s of shots)if(s.preview)assigned.set(s.preview,s);
 const spare=assets.filter(f=>!assigned.has(f.name)&&f.kind!=='html'&&f.name!==final),used=new Set();
 const take=(re,not=[])=>spare.filter(f=>re.test(f.name)&&!used.has(f.name)&&!not.includes(f.name)).map(f=>{used.add(f.name);return f});
 const cast=take(/(?:^|[\/_-])(?:cast|characters?|cut[-_ ]?outs?)(?:[_/ .-]|$)/i),looks=take(/^(look|style)\//i),covers=take(/cover|thumb/i),edits=take(/^(edit|out|finals?|renders?|exports?)\//i,t.clips),loose=take(/./);
 // Contact sheets, audits and test frames are kept with the pictures but never stand for a scene.
 const shown=loose.filter(f=>!/seen|flags|sheet|fps|audit|check|grid|jitter|test|plate|keyframes|animatic|(?:^|\/)key\b/i.test(f.name));
 const pick=s=>s.tries.find(n=>data.cards[n]?.state==='Picked')||s.tries.find(n=>data.cards[n]?.state!=='Rejected')||s.preview;
 const frameOf=s=>{const n=pick(s);return n&&byName.get(n)||(t.stills?.[s.n]?{name:'film/shot-'+s.n,url:t.stills[s.n],kind:'image',cut:true}:null)};
 const made=shots.filter(frameOf),cutFrames=shots.some(s=>frameOf(s)?.cut),wide=t.shape==='16:9';
 const sounds=data.files.filter(f=>f.kind==='audio'&&!f.name.startsWith('refs/'));
 const waiting=t.waiting,needs=k=>get(k)?.stop?'Waiting for you':nodes[k]?.redo||['sent back','refused'].includes(get(k)?.review)?'Sent back':'';
 const edits2=(data.edits||[]).filter(e=>['saved','asked','clash'].includes(e.state)||e.changed!==undefined);
 const redo=new Set(edits2.filter(e=>['saved','asked'].includes(e.state)&&e.changed===undefined).flatMap(e=>touches(data,e.on).steps));
 const mainStage={shots:'make',film:'publish'};
 const stepOf=on=>on.startsWith('line:')?'script':on.startsWith('shot:')?'shots':TRUNK.find(([k,,list])=>k===on||list.includes(on))?.[0];
 const openNotes=k=>data.notes.filter(n=>n.on&&stepOf(n.on)===k&&n.state!=='Done').length;
 const has={idea:!!nodes.idea?.text,script:!!words.length||!!nodes.script?.text,shots:shots.length?made.length===shots.length:shown.length>0,edit:edits.length>0||!!nodes.edit?.text,film:!!final};
 // Where the film is: a stop that waits for him, else the first of the things a film cannot do without.
 const here=TRUNK.find(([k,,list])=>[k,mainStage[k],...list].some(x=>x&&get(x)?.stop))?.[0]||(final?'film':['idea','script','shots','edit'].find(k=>!has[k])||'film');
 const wall=el('div'),sheet=el('div');wall.id='wall';wall.tabIndex=-1;wall.append(sheet);view.append(wall);
 wall.className=at.view==='whole'?'isWhole':'isPage';

 // ---- small parts
 const tick=()=>{const s=svgEl('svg',{viewBox:'0 0 20 18','aria-hidden':'true',class:'tick'});s.append(svgEl('path',{d:'M2 10.5C4.5 11.5 6 13.5 7.2 16 10 9 13.5 4.5 18.5 1.5'}));return s};
 const go2=(viewName,shot=null,on=null)=>{at.view=viewName;at.shot=shot;at.on=on;wallTop=0;draw();$('wall').focus({preventScroll:true})};
 const link=(text,fn,cls='')=>button(text,fn,'link '+cls);
 function chips(k,wholeTree){
  const box=el('span','chips'),stage=mainStage[k]||k,inside=TRUNK.find(x=>x[0]===k)[2];
  if(nodes[stage]?.accepted){const a=el('span','yes');a.append(tick(),el('span','word','Accepted'));a.title='You accepted this';box.append(a)}
  const urgent=[k,stage,...inside].map(needs).find(Boolean)||(k==='shots'&&waiting?'Waiting for you':'');
  if(urgent)box.append(link(urgent,()=>wall.jump(urgent==='Waiting for you'?'waiting':k),'now'));
  if(k===here&&wholeTree&&!urgent)box.append(el('span','now','You are here'));
  if(redo.has(k))box.append(el('span','again','Needs redo'));
  const n=openNotes(k);if(n)box.append(el('span','noteCount',count(n,'open note')));
  return box
 }
 const worth=k=>!!(nodes[k]?.text||nodes[k]?.picks?.length||nodes[k]?.versions?.length||needs(k)||data.notes.some(n=>n.on===k)||k==='package'&&covers.length||k==='look'&&looks.length);
 function also(k){
  const list=TRUNK.find(x=>x[0]===k)[2].filter(worth),box=el('p','also');
  if(!list.length)return null;
  box.append('Also here: ');
  list.forEach((x,i)=>{box.append(link(foldName(x).toLowerCase(),()=>go2(k,null,x),needs(x)?'now':''),i<list.length-1?', ':'')});return box
 }
 function step(k,cls,...body){
  const i=TRUNK.findIndex(x=>x[0]===k),box=el('section','node '+cls),h=el('h2'),open=button('',()=>go2(k),'name');
  box.dataset.k=k;const num=el('span','num'+(k===here?' here':''),i+1);
  open.append(num,el('span','word',names.get(k)));h.append(open,chips(k,true));
  box.append(h,...body.filter(Boolean));const more=also(k);if(more)box.append(more);return box
 }
 const image=(f,alt,eager)=>{
  if(!f)return el('span','blank');
  if(f.kind==='video'){const v=el('video');v.src=f.url+'#t=0.5';v.muted=true;v.playsInline=true;v.preload='metadata';v.ariaLabel=alt;v.onerror=()=>v.replaceWith(el('span','blank'));return v}
  const m=el('img');m.src=f.url;m.alt=alt;m.loading=eager?'eager':'lazy';m.draggable=false;m.onerror=()=>m.replaceWith(el('span','blank'));return m
 };
 const blankSay=final?'Nothing kept in this folder.':'Not written yet.',unstarted=final?blankSay:'Not started yet.';
 const quietly=(text,cls='sub')=>el('p',cls,text);
 const speech=()=>{
  const ends=shots.map(s=>(s.at||0)+(s.seconds||0)),length=Math.max(0,...ends);
  return count(words.length,'spoken line')+(length?', '+mmss(length)+' planned':'')
 };
 function soundSay(){
  const n=k=>(data.lanes[k]||[]).length,list=[n('Voice')&&'voice',n('Music')&&'music',n('SFX')&&count(n('SFX'),'sound effect'),n('Ambience')&&'room sound',n('Captions')&&'captions'].filter(Boolean);
  if(!list.length)return sounds.length?count(sounds.length,'sound file'):edits.length?count(edits.length,'edit')+' saved':'';
  const s=list.length>1?list.slice(0,-1).join(', ')+' and '+list.at(-1):list[0];return s[0].toUpperCase()+s.slice(1)
 }
 // The drawn sound is measured from the real file, once.
 function wave(f){
  const box=svgEl('svg',{viewBox:'0 0 380 44',class:'wave',role:'img','aria-label':'The sound of '+label(f.name),preserveAspectRatio:'none'});
  const line=svgEl('path');box.append(line);
  if(!waves.has(f.url))waves.set(f.url,(async()=>{
   const raw=await (await fetch(f.url)).arrayBuffer(),b=await new OfflineAudioContext(1,1,22050).decodeAudioData(raw),ch=b.getChannelData(0),n=126,peaks=[];
   for(let i=0;i<n;i++){let p=0;for(let j=Math.floor(i*ch.length/n);j<(i+1)*ch.length/n;j+=7)p=Math.max(p,Math.abs(ch[j]));peaks.push(p)}
   const top=Math.max(.05,...peaks);return peaks.map((p,i)=>{const h=Math.max(1,p/top*20);return 'M'+(i*3+2)+' '+(22-h)+'V'+(22+h)}).join('')
  })().catch(()=>''));
  waves.get(f.url).then(d=>d?line.setAttribute('d',d):box.remove());return box
 }
 const mainSound=()=>[...(data.lanes.Voice||[]),...sounds].sort((a,b)=>/tight|final|mix/i.test(b.name)-/tight|final|mix/i.test(a.name))[0];
 const poster=()=>{const cover=covers.find(f=>f.kind==='image'&&!/check|frame-/i.test(f.name));return cover||byName.get(final)};
 const day=ms=>new Date(ms).toLocaleDateString('en-GB',{day:'numeric',month:'long'});
 function filmSay(p){
  const length=el('span'),saved=t.finalAt?'saved '+day(t.finalAt):'';p.append(length,saved,'. ',t.results?count(t.results,'result')+' logged.':'No results yet.');
  // The length is asked for once a film, and the connection is given back: a browser opens only six, and the pictures need them.
  const {url}=byName.get(final),say=t=>{if(t)length.textContent=mmss(t)+', '};
  if(!lengths.has(url))lengths.set(url,new Promise(done=>{const v=el('video'),end=t=>{v.onloadedmetadata=v.onerror=null;v.removeAttribute('src');v.load();done(t)};v.preload='metadata';v.onloadedmetadata=()=>end(Number.isFinite(v.duration)?v.duration:0);v.onerror=()=>end(0);v.src=url}));
  lengths.get(url).then(say);return p
 }
 const resultsTab=()=>[...$('nav').children].find(b=>b.textContent==='Results');
 function filmButtons(){
  const box=el('div','row'),results=resultsTab();
  if(final){box.append(button('Watch it',()=>go2('film'),results?'':'main'));if(results)box.append(button(t.results?'See the results':'Add the results',()=>results.click(),'main'))}
  else if(!locked)box.append(button('Point to the film',()=>go2('film',null,'point')));
  return box
 }

 // ---- the whole tree on one sheet
 function whole(){
  const grove=el('div','grove'+(wide?' wide':''));sheet.append(grove);
  const premise=nodes.idea?.text,idea=step('idea','idea',el('p','premise'+(premise?'':' none'),premise?short(premise,125):final?'No idea line kept in this folder.':'The idea is not written yet.'),null);
  if(t.ideaFrom)idea.lastElementChild.matches('.also')?idea.lastElementChild.prepend('From '+t.ideaFrom+'. '):idea.append(quietly('From '+t.ideaFrom+'.'));
  const first=words[0]?.text,script=step('script','limb left',el('p','say'+(first?'':' none'),first?'“'+short(first,96)+'”':blankSay),first&&quietly(speech()));
  const see=bare(shots.find(s=>s.see)?.see),board=step('board','limb right low',el('p','say'+(see?'':' none'),see?short(see[0].toUpperCase()+see.slice(1),96):nodes.board?.text?short(nodes.board.text,96):blankSay));
  const direct=nodes.director?.text,castRow=cast.length?el('div','castrow'):null;
  for(const f of cast.slice(0,4))castRow.append(image(f,'Cast: '+label(f.name)));
  const directing=step('director','limb left',castRow,(direct||!castRow)&&el('p',(castRow?'sub':'say')+(direct?'':' none'),direct?short(direct,110):nodes.look?.text?'The look: '+short(nodes.look.text,90):blankSay));
  const tally=new Map(),sample=new Map();
  for(const s of shots){const z=sizeOf(s.camera);if(!z)continue;tally.set(z,(tally.get(z)||0)+1);if(!sample.has(z)&&frameOf(s))sample.set(z,s)}
  const order=['Extreme wide','Wide','Medium','Close','Extreme close'].filter(z=>tally.has(z)),sizes=sample.size>1?el('div','sizes'):null;
  if(sizes)for(const z of order)if(sample.has(z)){const b=button('',()=>go2('shots',sample.get(z).n));b.append(image(frameOf(sample.get(z)),z+', shot '+sample.get(z).n),el('span','',z));sizes.append(b)}
  const framing=order.length?order.map(z=>tally.get(z)+' '+z.toLowerCase()).join(', '):'',plan=shots.find(s=>s.camera)?.camera;
  const filming=step('camera','limb right low',sizes,!sizes&&el('p','say'+(framing||plan?'':' none'),framing?framing[0].toUpperCase()+framing.slice(1):plan?short(plan,96):blankSay));
  const strip=el('div','scenes'),withPictures=made.length>0;
  const tile=(f,name,sub,fn)=>{const b=button('',fn,'scene');b.append(image(f,name),el('b','',name));if(sub)b.append(el('span','',sub));strip.append(b)};
  if(withPictures)for(const g of t.scenes){
   const mine=g.shots.map(n=>shots.find(s=>s.n===n)),best=mine.map(frameOf).filter(Boolean);
   tile(best[Math.floor(best.length/2)],g.name,/^Shots? \d/.test(g.name)?best.length<mine.length?best.length+' of '+mine.length+(cutFrames?' shown':' made'):'':count(mine.length,'shot'),()=>go2('shots',mine.length===1?mine[0].n:null,g.name))
  }else if(!shots.length)for(const f of (shown.some(f=>f.kind==='image')?shown.filter(f=>f.kind==='image'):shown).slice(0,10))tile(f,short(label(f.name),26),'',()=>go2('shots',null,'loose'));
  const state=shots.length?withPictures?made.length+' of '+shots.length+(cutFrames?' shown':' made'):count(shots.length,'shot')+(final?' in the shot list':' planned'):shown.length?count(loose.length,'picture and clip','pictures and clips')+', no shot list':final?'No shot list in this folder':'Not planned yet';
  const shotStep=step('shots','shots',quietly(state));
  const sound=mainSound(),edit=step('edit','limb left',sound&&wave(sound),soundSay()?quietly(soundSay()):el('p','say none',unstarted));
  const filmStep=el('div','filmBox'),p=el('p','sub');
  if(final){const b=button('',()=>go2('film'),'poster');b.ariaLabel='Open the finished film';b.append(image(poster(),'The finished film',true));filmStep.append(b);filmSay(p)}
  else p.textContent='No finished film in this folder.';
  const last=step('film','limb right',p,filmButtons());filmStep.append(last);
  const roots=el('div','roots'+(final?'':' bare'));roots.append(edit,filmStep);
  grove.append(idea,script,board,directing,filming,shotStep);if(strip.children.length)grove.append(strip);grove.append(roots);
  const n=strip.children.length;grove.style.setProperty('--n',n);
  [...strip.children].forEach((b,i)=>b.style.setProperty('--off',n>4?Math.abs(i-(n-1)/2)/((n-1)/2):0));
  if(withPictures&&cutFrames)grove.title='Shot pictures are cut from the finished film at each shot’s planned time.';
  const svg=svgEl('svg',{class:'lines','aria-hidden':'true'});grove.prepend(svg);
  function wood(){
   if(!grove.isConnected)return;
   const box=grove.getBoundingClientRect(),r=e=>{const b=e.getBoundingClientRect();return {l:b.left-box.left,r:b.right-box.left,t:b.top-box.top,b:b.bottom-box.top,x:b.left+b.width/2-box.left,y:b.top+b.height/2-box.top}};
   svg.replaceChildren();
   const nums=[...grove.querySelectorAll('.num')].map(r),phone=innerWidth<1000;
   if(phone){
    const x=nums[0].x,a=nums[0].y,b=nums.at(-1).y;
    svg.append(svgEl('path',{class:'wood',d:'M'+(x-1.2)+' '+a+'L'+(x+1.2)+' '+a+'L'+(x+4.5)+' '+b+'L'+(x-4.5)+' '+b+'Z'}));return
   }
   const cx=nums[5].x,top=r(idea).b-1,split=nums[5].y,film=r(final?filmStep.querySelector('.poster'):last.querySelector('.num')),scenes=[...strip.children].map(r);
   const merge=scenes.length?Math.max(...scenes.map(s=>s.b))+26:split,trunk=(y1,y2,w1,w2)=>svg.append(svgEl('path',{class:'wood',d:'M'+(cx-w1)+' '+y1+'L'+(cx+w1)+' '+y1+'L'+(cx+w2)+' '+y2+'L'+(cx-w2)+' '+y2+'Z'}));
   trunk(top,split,1.6,4.2);
   const limb=(num,y0)=>{const s=Math.sign(num.x-cx),x=num.x-s*13;svg.append(svgEl('path',{class:'bough',d:'M'+cx+' '+y0+'C'+cx+' '+(num.y-6)+' '+(cx+s*22)+' '+num.y+' '+x+' '+num.y}))};
   for(const i of [1,2,3,4])limb(nums[i],Math.max(top,nums[i].y-34));
   if(scenes.length){
    // Every branch leaves the trunk straight down at the same strength, so outer ones stay above inner ones and none cross.
    const base=split+12;for(const s of scenes){
     svg.append(svgEl('path',{class:'bough up',d:'M'+cx+' '+base+'C'+cx+' '+(base+30)+' '+s.x+' '+(s.t-(s.t-base)*.72)+' '+s.x+' '+(s.t-4)}));
     svg.append(svgEl('path',{class:'bough down',d:'M'+cx+' '+merge+'C'+cx+' '+(merge-26)+' '+s.x+' '+(s.b+(merge-s.b)*.72)+' '+s.x+' '+(s.b+4)}))
    }
   }
   const end=final?film.t-4:film.y;
   trunk(scenes.length?merge-1:split,end,4.6,6);
   if(!final){const x=film.x-13;svg.append(svgEl('path',{class:'bough',d:'M'+cx+' '+(end-22)+'C'+cx+' '+(end-4)+' '+(cx+16)+' '+end+' '+x+' '+end}))}
   limb(nums[6],nums[6].y-30)
  }
  const watch=new ResizeObserver(()=>{if(grove.isConnected)wood();else watch.disconnect()});watch.observe(grove);for(const e of grove.querySelectorAll('.node,.scene'))watch.observe(e);wood()
 }

 // ---- notes and changed words
 const noteTo={idea:'ideas',script:'writer',board:'board artist',director:'director',camera:'cinematographer',shots:'cinematographer',edit:'editor',film:'editor'};
 const keep=(box,key)=>{
  box.dataset.keep=key;box.value=treeDrafts.has(key)?treeDrafts.get(key):box.value;
  const mark=()=>{typingAt={key,a:box.selectionStart,b:box.selectionEnd}};
  box.addEventListener('input',()=>{treeDrafts.set(key,box.value);mark()});
  for(const e of ['focus','keyup','pointerup'])box.addEventListener(e,mark);
  box.addEventListener('blur',()=>setTimeout(()=>{if(box.isConnected&&typingAt?.key===key)typingAt=null}));return box
 };
 function noteCard(n,redoShot){
  const box=el('article','noteCard '+n.state.toLowerCase());box.append(el('p',credit(n).style==='hand'?'mine':'theirs',n.text),el('p','sub',credit(n).name+(n.to?' to the '+n.to:'')+' · '+n.state));
  for(const m of messages().filter(m=>m.who==='agent'&&m.about===n.id))box.append(el('p','answer',m.text),el('p','sub answerer',credit(m).name+(m.kind==='done'?' finished it.':' answered.')+(n.state==='Answered'?' Waiting for you.':'')));
  if(!locked){
   const r=el('div','row');
   if(redoShot&&n.state!=='Done'&&!n.asked)r.append(button('Redo this shot',()=>send({kind:'redo',on:'shot:'+redoShot,note:n.id}),'main'));
   if(n.asked&&n.state!=='Done')r.append(el('span','sub','You asked for this shot again.'));
   if(!n.done)r.append(button(n.state==='Answered'?'Leave it':'Done',()=>send({kind:'noteState',id:n.id,done:true})));else r.append(button('Open again',()=>send({kind:'noteState',id:n.id})));
   box.append(r)
  }
  return box
 }
 function notesOn(on,what,extra=()=>false,shot){
  const box=el('div','notes'),k=stepOf(on),mine=data.notes.filter(n=>n.state&&(n.on===on||extra(n)));
  for(const n of mine)box.append(noteCard(n,shot?.n));
  if(locked)return box;
  const key='note:'+on,form=el('div','noteForm'),input=keep(el('textarea'),key);input.rows=1;input.placeholder='Write a note on '+what;input.ariaLabel=input.placeholder;input.maxLength=4000;
  const save=async()=>{if(!input.value.trim())return input.focus();if(await send({kind:'pin',text:input.value,on,to:noteTo[k]||'director',...(shot?.at>=0?{time:shot.at}:{})})){treeDrafts.delete(key);typingAt=null;draw()}};
  input.onkeydown=e=>{if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();save()}};
  form.append(input,button('Add note',save));box.append(form);return box
 }
 const editsOn=on=>(data.edits||[]).filter(e=>e.on===on);
 const live=on=>editsOn(on).findLast(e=>e.changed!==undefined||e.state==='clash')||editsOn(on).findLast(e=>['saved','asked'].includes(e.state));
 function touched(on){
  const x=touches(data,on),box=el('div');box.append(el('p','say','This change touches: '+x.say+'.'));
  const pics=x.shots.slice(0,3).map(n=>shots.find(s=>s.n===n)).filter(s=>s&&frameOf(s));
  if(pics.length){const r=el('div','pair');for(const s of pics){const b=button('',()=>go2('shots',s.n));b.append(image(frameOf(s),'Shot '+s.n),el('span','','Shot '+s.n));r.append(b)}box.append(r)}
  return box
 }
 function changePanel(on,raw){
  const e=live(on),key='edit:'+on,writing=at.on===on&&treeDrafts.has(key);
  if(!writing&&!e)return null;
  const box=el('aside','touch');box.setAttribute('aria-live','polite');
  if(!writing&&(e.state==='clash'||e.changed!==undefined)){
   const other=e.changed??e.now;
   box.append(el('h3','','Two versions of these words'),el('p','sub',e.state==='clash'?'Someone changed them while you were writing. Nothing was written over.':'They were changed again after yours. Nothing of yours is lost.'));
   const both=el('div','both');for(const [name,s] of [['Yours',e.after],['In the project now',other]]){const c=el('div');c.append(el('b','',name),el('p','',unstarred(s)||'Nothing'));both.append(c)}
   box.append(both);if(!locked)box.append(row(button('Keep mine',()=>send({kind:'wordsAnswer',id:e.id,choice:'mine',now:other}),'main'),button('Keep the other',()=>send({kind:'wordsAnswer',id:e.id,choice:'theirs'}))));return box
  }
  box.append(el('h3','','What your change touches'),touched(on));
  if(writing){
   box.append(el('p','sub','Saving changes the words and keeps the ones before. Nothing is remade until you ask.'));return box
  }
  const before=el('p','sub','Before: ');before.append(el('s','',unstarred(e.over??e.before)||'nothing'));box.append(before);
  if(e.state==='asked'){box.append(el('p','sub','You asked for these to be redone. They show “Needs redo” until the work is back.'))}
  else box.append(el('p','sub','Nothing is remade until you press the button. The words before are kept.'));
  if(!locked){
   const act=choice=>()=>send({kind:'wordsAnswer',id:e.id,choice}),r=el('div','row');
   if(e.state==='saved')r.append(button('Redo these',act('redo'),'main'),button('Leave it',act('leave')));
   r.append(button('Undo',act('undo')));box.append(r)
  }
  return box
 }
 // Words he can change where they stand.
 function words2(on,raw,text,cls,empty){
  const key='edit:'+on,box=el('div','editable');
  if(raw===undefined||locked){box.append(el('p',cls,text||empty));return box}
  if(at.on===on&&treeDrafts.has(key)){
   const input=keep(el('textarea'),key);input.rows=Math.min(8,Math.max(2,Math.ceil(input.value.length/60)));input.ariaLabel='Your words';input.maxLength=4000;
   const stop=()=>{treeDrafts.delete(key);typingAt=null;at.on=null;draw()};
   const save=async()=>{if(input.value.trim()===raw)return stop();if(await send({kind:'words',on,before:begun.get(on)??raw,text:input.value})){treeDrafts.delete(key);typingAt=null;draw()}};
   input.onkeydown=e=>{if(e.key==='Escape'){e.stopPropagation();stop()}if(e.key==='Enter'){e.preventDefault();save()}};
   box.append(input,row(button('Save my words',save,'main'),button('Cancel',stop)));return box
  }
  const b=button(text||empty,()=>{at.on=on;treeDrafts.set(key,raw);begun.set(on,raw);typingAt={key,a:raw.length,b:raw.length};draw()},'words '+cls+(live(on)?' changed':''));
  b.title='Click to change the words';box.append(b);return box
 }
 function history(match){
  const list=(data.edits||[]).filter(e=>match(e.on)).reverse();if(!list.length)return null;
  const box=el('details','fold');box.append(el('summary','','Earlier words · '+list.length));
  for(const e of list){const a=el('article','past');a.append(el('p','sub',credit(e).name+' · '+new Date(e.at).toLocaleString('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})+' · '+({saved:'saved',asked:'redo asked',left:'saved, left as it is',undone:'taken back',theirs:'the other words were kept',clash:'two versions, waiting for you',done:'redone'})[e.state]));const p=el('p');p.append(el('s','',unstarred(e.over??e.before)||'nothing'),' ',el('span','',unstarred(e.after)));a.append(p);
   if(!locked&&['left','done'].includes(e.state)&&e.changed===undefined)a.append(button('Undo',()=>send({kind:'wordsAnswer',id:e.id,choice:'undo'})));box.append(a)}
  return box
 }

 // ---- pictures, with the board's own marks and answers
 const showFile=n=>show(el('h2','',label(n)),picture(byName.get(n),true),decision(n),button('On the board',()=>locate(n)));
 const photo=(n,caption)=>{
  const f=byName.get(n),a=el('div','print'),b=button('',()=>showFile(n),'negative '+status(f));
  b.ariaLabel=label(n);b.append(image(f,label(n)));a.append(b,el('div','legend',caption||label(n)));
  if(status(f)!=='Open')a.append(decision(n));return a
 };
 const lensLine=s=>{
  const choice=choices.get(s.n);
  return button('Lens · '+(choice?'Owner · '+lensSentence(choice.lens)+(s.tries.length?' Needs making again':''):short(s.camera||'choose one',65)),()=>openLens(s,choice?.lens),'lensLine')
 };
 function print(n){
  const f=byName.get(n),urgent=n===waiting,a=photo(n,(status(f)==='Picked'?'✓  ':status(f)==='Rejected'?'Rejected · ':'')+label(n));
  if(n===t.choice&&t.choiceWords)a.append(el('p',credit({who:t.choiceWho}).style,credit({who:t.choiceWho}).name+' · '+t.choiceWords));
  if(n===t.choice)a.prepend(el('b','choice','✓ '+credit({who:t.choiceWho}).name+' · '+t.choiceLabel));
  if(urgent){
   a.prepend(el('b','now','Waiting for you'));
   const shot=shots.find(s=>s.preview===n)||shots.find(s=>s.tries.includes(n));if(shot)a.append(lensLine(shot));
   const box=el('div','response'),input=el('textarea');input.placeholder='Your answer about this picture';input.ariaLabel=input.placeholder;
   if(answerDrafts.has(n)&&!treeDrafts.has('answer:'+n))treeDrafts.set('answer:'+n,answerDrafts.get(n));keep(input,'answer:'+n);
   box.append(input,button('Send answer',async()=>{if(!input.value.trim())return input.focus();if(await send({kind:'message',cards:[n],text:input.value,review:n})){treeDrafts.delete('answer:'+n);answerDrafts.delete(n)}},'primary'));a.append(box)
  }
  const parent=data.cards[n]?.parent;if(byName.has(parent))a.append(el('div','sub','From '+label(parent)));
  for(const m of messages().filter(m=>m.cards?.includes(n)&&['message','note','read','done','question'].includes(m.kind)))a.append(el('p',credit(m).style,credit(m).name+' · '+(m.who==='agent'&&m.kind!=='note'?labels[m.kind]+'  ':'')+m.text));
  for(const r of data.refs.filter(r=>r.card===n&&byName.has(r.ref)))a.append(reference(r));return a
 }
 const reference=r=>photo(r.ref,(r.source||r.url||label(r.ref))+' · '+(r.licence||r.license||'licence unknown'));

 // ---- one step open
 function folded(k,open){
  const n=nodes[k],s=get(k),box=el('details','fold');box.dataset.fold=k;
  const form=[...$('stops').children].find(p=>p.dataset.stage===k),state=needs(k)||(n?.accepted?'Accepted':'');
  box.open=open||!!form;const head=el('summary','',foldName(k));if(state)head.append(el('span',state==='Accepted'?'sub':'now',' · '+state));box.append(head);
  if(form){form.id='waitingStop';box.append(form)}
  if(n){
   if(k==='look'){const p=changePanel('look');box.append(words2('look',t.raw?.look,n.text,'say',blankSay));if(p)box.append(p)}
   else if(n.full||n.text)box.append(el('div','transcript',n.full||n.text));
   if(n.redo)box.append(el('p',credit(n.redoBy).style,credit(n.redoBy).name+' · '+n.redo));else if(n.words)box.append(el('p','hand','Owner · '+n.words));
   if(s?.review==='refused'&&s.note)box.append(el('p','attribution','Watchdog · '+s.note));
   for(const p of n.picks)box.append(el('p','sub',credit(p).name+' · '+p.pick+(p.reason?' · '+p.reason:'')+' ('+p.proof+')'));
   for(const r of n.crew.filter(r=>r.done))box.append(el('p','sub',r.role+' · '+r.done));
   for(const d of n.versions)box.append(button(d.name,()=>show(el('h2','',d.name),el('div','transcript',d.text)),'link'));
  }
  const files=k==='package'?covers:k==='look'?looks:[];if(files.length)box.append(prints(files));
  if(k!=='look'||n)box.append(notesOn(k,foldName(k).toLowerCase()));return box
 }
 const prints=files=>{const g=el('div','prints');for(const f of files)g.append(print(f.name));return g};
 function page(k){
  const [,name,inside]=TRUNK.find(x=>x[0]===k),i=TRUNK.findIndex(x=>x[0]===k),main=el('div','leaf'),spine=el('div','spine');spine.setAttribute('role','navigation');spine.ariaLabel='Steps of the film';
  spine.append(link('Whole tree',()=>go2('whole'),'back'));const list=el('ol');
  TRUNK.forEach(([x,title],j)=>{const li=el('li',x===k?'on':''),b=button('',()=>go2(x));b.append(el('span','num'+(x===here?' here':''),j+1),el('span','word',title));if(x===k)b.setAttribute('aria-current','page');li.append(b);list.append(li)});spine.append(list);
  const near=el('div','near');if(i)near.append(link('‹ '+TRUNK[i-1][1],()=>go2(TRUNK[i-1][0])));if(i<TRUNK.length-1)near.append(link(TRUNK[i+1][1]+' ›',()=>go2(TRUNK[i+1][0])));spine.append(near);
  const head=el('div','leafHead'),h=el('h1');sheet.className='opened';sheet.append(spine,main);main.append(head);
  const shot=k==='shots'&&at.shot!=null&&shots.find(s=>s.n===at.shot);
  if(shot)return shotPage(main,head,h,shot);
  h.append(el('span','',name),chips(k));head.append(h);
  const own=[...$('stops').children].find(p=>p.dataset.stage===(mainStage[k]||k));if(own&&!inside.includes(own.dataset.stage)){own.id='waitingStop';main.append(own)}
  const n=nodes[k],aside=s=>head.append(el('p','sub',s));
  if(k==='idea'){
   main.append(words2('idea',t.raw?.idea,n?.text,'premise','The idea is not written yet. Click to write it.'));if(t.ideaFrom)main.append(el('p','sub','These words come from '+t.ideaFrom+'. The brief leaves the idea blank.'));
   const p=changePanel('idea');if(p)main.append(p)
  }
  if(k==='script'){
   aside(words.length?speech()+(locked?'':'. Click a line to change it.'):'');
   if(!words.length)main.append(el('p','say none',blankSay));else{
    const paper=el('div','scriptSheet'),picked=at.on;
    for(const w of words){
     const on='line:'+w.line,r=el('div','lineRow'),shotAt=shots.find(s=>s.n===w.shot)?.at,time=w.at??(words.find(x=>x.shot===w.shot)===w?shotAt:undefined);
     r.append(el('span','when',time>=0?mmss(time):''),words2(on,w.raw,w.text,'written'));
     const e=live(on),newest=[...data.edits||[]].filter(e=>['saved','asked','clash'].includes(e.state)||e.changed!==undefined).findLast(e=>e.on.startsWith('line:'));
     if(on===picked||!picked&&e&&e===newest||innerWidth<1000&&e){const p=changePanel(on);if(p){r.append(p);r.classList.add('open')}}
     paper.append(r)
    }
    main.append(paper)
   }
   if(!final&&get('script')&&n?.checks&&Object.values(n.checks).some(v=>v!=='not run')){const c=el('details','fold');c.append(el('summary','','Script checks'));for(const [x,v] of Object.entries(n.checks))c.append(el('p',v.startsWith('failed')?'now':'sub',x+' · '+v));main.append(c)}
  }
  if(k==='board'){
   if(!shots.some(s=>s.see))main.append(nodes.board?.text&&!shots.length?el('div','transcript',n.full||n.text):el('p','say none','No screenplay in this folder yet.'));
   else{aside(count(shots.length,'shot')+(locked?'':'. Click the words to change what a shot shows.'));shotRows(main,s=>s.see,true)}
  }
  if(k==='director'){
   if(n?.text)main.append(el('p','say',n.text));if(cast.length)main.append(prints(cast));
   const refs=data.refs.filter(r=>!r.card&&byName.has(r.ref));if(refs.length){const f=el('details','fold');f.append(el('summary','','References · '+refs.length));const g=el('div','prints');for(const r of refs)g.append(reference(r));f.append(g);main.append(f)}
   if(!n?.text&&!cast.length)main.append(el('p','say none','No direction written in this folder yet.'))
  }
  if(k==='camera'){
   if(shots.some(s=>s.camera)){aside('Choose a lens for any shot.');shotRows(main,null,false)}else main.append(el('p','say none','No camera plan in this folder yet.'))
  }
  if(k==='shots'){
   aside(shots.length?made.length?made.length+' of '+shots.length+(cutFrames?' shown. Pictures are cut from the finished film at each shot’s planned time.':' made. Click a picture to open it.'):count(shots.length,'shot')+' planned, no pictures yet.':'');
   if(waiting)main.append(print(waiting));
   if(made.length)strips(main);else if(shots.length)shotRows(main,s=>s.see||s.camera,false);else if(!loose.length)main.append(el('p','say none',final?'This film has no shot list in its folder.':'No shots yet.'));
   if(loose.length){const f=el('details','fold');f.open=!shots.length||at.on==='loose';f.append(el('summary','','Other pictures and clips · '+loose.length),prints(loose.filter(x=>x.name!==waiting)));main.append(f)}
  }
  if(k==='edit'){
   const s=soundSay();if(s)aside(s);const main2=mainSound();if(main2)main.append(wave(main2));
   if(n?.text)main.append(el('div','transcript',n.full||n.text));
   if(sounds.length){const g=el('div','sounds');for(const f of sounds){const a=el('audio');a.controls=true;a.preload='none';a.src=f.url;g.append(el('span','',f.name),a)}main.append(g)}
   if(edits.length)main.append(prints(edits));if(!s&&!edits.length&&!n?.text)main.append(el('p','say none',unstarted));
   if(sounds.length||shots.length)main.append(row(button('Open the Timeline',()=>go('Timeline'))))
  }
  if(k==='film'){
   if(final){const f=byName.get(final),v=media(f,true),p=el('p','sub');v.className='theFilm';main.append(v);filmSay(p);main.append(p);const r=resultsTab();if(r)main.append(row(button(t.results?'See the results':'Add the results',()=>r.click(),'main')))}
   else main.append(el('p','say','No finished film in this folder.'));
   if(!locked)main.append(pointer())
  }
  main.append(notesOn(k,k==='shots'?'the shots':k==='film'?'the film':k==='idea'?'the idea':'the '+name.toLowerCase()));
  const blank=[];for(const x of inside)if(worth(x))main.append(folded(x,at.on===x));else if(!final&&get(x))blank.push(foldName(x).toLowerCase());
  if(blank.length)main.append(el('p','sub blank2','Not written yet: '+blank.join(', ')+'.'));
  const past=history(on=>stepOf(on)===k);if(past)main.append(past);
  if(n){const roles=el('details','fold');if(n.crew.length){roles.append(el('summary','','Who works here · '+n.crew.length));for(const r of n.crew)roles.append(el('p','sub',r.role+' · '+(r.done||r.duty)));main.append(roles)}
   for(const p of n.picks)main.append(el('p','sub',credit(p).name+' · '+p.pick+(p.reason?' · '+p.reason:'')+' ('+p.proof+')'));for(const d of n.versions)main.append(button(d.name,()=>show(el('h2','',d.name),el('div','transcript',d.text)),'link'))}
 }
 function pointer(){
  const f=el('details','fold');f.open=!final&&at.on==='point';f.append(el('summary','',final?'The film is somewhere else':'Point to the film'));
  const input=keep(el('input'),'film');input.type='text';input.placeholder='D:\\Films\\my-film.mp4';input.ariaLabel='Full path of the finished film, or of a folder with its frames';
  const save=async()=>{if(!input.value.trim())return input.focus();if(await send({kind:'film',path:input.value})){treeDrafts.delete('film');typingAt=null}};input.onkeydown=e=>{if(e.key==='Enter')save()};
  f.append(el('p','sub','Paste the full path of the finished video, or of a folder with one picture per shot. It is only read, never moved or copied.'),row(input,button('Use this film',save,'main')));return f
 }
 function shotRows(main,text,change){
  const box=el('div','shotRows');
  for(const s of shots){
   const r=el('div','shotRow');r.append(button(String(s.n),()=>go2('shots',s.n),'no'));
   if(!text)r.append(lensLine(s));
   else if(change){const on='shot:'+s.n;r.append(words2(on,s.raw,bare(text(s)),'written','Not written yet'));const p=(at.on===on||!at.on)&&changePanel(on);if(p)r.append(p)}
   else r.append(button(bare(text(s))||'Not written yet',()=>go2('shots',s.n),'words written'));
   box.append(r)
  }
  main.append(box)
 }
 function strips(main){
  const all=el('div','strips');
  for(const g of t.scenes.length>14||t.scenes.every(g=>g.shots.length===1)?[{name:'',shots:shots.map(s=>s.n)}]:t.scenes){
   const box=el('section','stripBox'),film=el('div','strip2'+(wide?' wide':''));if(g.name)box.append(el('h3','',g.name));box.append(film);
   for(const n of g.shots){const s=shots.find(s=>s.n===n),b=button('',()=>go2('shots',n));b.ariaLabel='Shot '+n+(s.see?': '+bare(s.see):'');b.append(image(frameOf(s),'',true),el('span','',n));film.append(b)}
   all.append(box)
  }
  main.append(all)
 }
 function shotPage(main,head,h,s){
  h.append(el('span','','Shot '+s.n));head.append(h);const i=shots.indexOf(s),near=el('div','row'),scene=t.scenes.find(g=>g.shots.includes(s.n))?.name;
  head.append(el('p','sub',[scene&&!/^Shots? \d/.test(scene)?scene:'',s.at>=0?mmss(s.at):s.time].filter(Boolean).join(', ')));
  if(shots[i-1])near.append(link('Shot '+shots[i-1].n,()=>go2('shots',shots[i-1].n)));near.append(link('All shots',()=>go2('shots')));if(shots[i+1])near.append(link('Shot '+shots[i+1].n,()=>go2('shots',shots[i+1].n)));head.append(near);
  const split=el('div','shotSplit'),left=el('div','shotPicture'),right=el('div','shotWords'),f=frameOf(s);main.append(split);split.append(left,right);
  if(f&&!f.cut){const p=picture(f,true);p.classList.add(wide?'wide':'tall');left.append(p);if(f.kind==='image'&&!locked)left.append(el('p','sub','Click a spot on the picture to pin a note there.'))}
  else if(f)left.append(image(f,'Shot '+s.n,true),el('p','sub','Cut from the finished film at this shot’s planned time.'));else left.append(el('div','blankFrame','No picture yet'));
  const facts=el('dl'),fact=(name,node)=>{facts.append(el('dt','',name));const d=el('dd');d.append(node);facts.append(d)},line=words.find(w=>w.shot===s.n);
  if(s.hear||line)fact('We hear',line?words2('line:'+line.line,line.raw,line.text,'written'):bare(s.hear));
  if(s.see||s.raw!==undefined)fact('We see',words2('shot:'+s.n,s.raw,bare(s.see),'written','Not written yet'));
  fact('Camera',lensLine(s));if(s.seconds)fact('Length',+s.seconds.toFixed(1)+' seconds');right.append(facts);
  for(const on of ['shot:'+s.n,...(line?['line:'+line.line]:[])]){const p=changePanel(on);if(p)right.append(p)}
  right.append(notesOn('shot:'+s.n,'this shot',n=>s.tries.includes(n.card)||!!s.preview&&n.card===s.preview,s));
  const tries=[...new Set([...s.tries,...(s.preview?[s.preview]:[])])];if(tries.length>1||tries.includes(waiting)||tries.some(n=>data.cards[n]?.state||messages().some(m=>m.cards?.includes(n)))){const d=el('details','fold');d.open=true;d.append(el('summary','','Tries · '+tries.length),prints(tries.map(n=>byName.get(n)).filter(Boolean)));right.append(d)}
  const past=history(on=>on==='shot:'+s.n);if(past)right.append(past)
 }

 // ---- put it on the page, and keep his place and his typing through a refresh
 if(locked){const p=el('p','lockLine','Read only: '+locked.holder+' is working on this film until '+locked.until+'.');sheet.before(p)}
 if(data.progress.warning)sheet.before(el('p','lockLine',data.progress.warning));
 wall.jump=key=>{
  if(['all','start'].includes(key))return go2('whole');
  if(key==='waiting'){
   const stop=stages.find(s=>s.stop);
   if(waiting)go2('shots');else if(stop)go2(stepOf(stop.k)||'idea',null,stop.k);
   const mark=()=>($('wall').querySelector('.print:has(.response)')||$('waitingStop'))?.scrollIntoView({block:'center'});
   for(const m of $('wall').querySelectorAll('.print:has(.response) img'))m.addEventListener('load',mark,{once:true});mark();return
  }
  go2(names.has(key)?key:key==='final'?'film':'whole')
 };
 wall.keys=e=>{
  if(e.ctrlKey||e.metaKey||e.altKey||$('modal').open||e.target.closest?.('textarea,input,select,video,audio,dialog'))return;
  const i=shots.findIndex(s=>s.n===at.shot),near=d=>at.shot!=null&&shots[i+d]&&go2('shots',shots[i+d].n);
  const actions={'0':()=>go2('whole'),i:()=>go2('idea'),f:()=>go2('film'),w:()=>$('waiting').click(),Escape:()=>at.shot!=null?go2('shots'):go2('whole'),...(at.shot!=null?{ArrowLeft:()=>near(-1),ArrowRight:()=>near(1)}:{})};
  TRUNK.forEach(([k],n)=>actions[n+1]=()=>go2(k));
  if(Object.hasOwn(actions,e.key)){e.preventDefault();actions[e.key]()}
 };
 if(at.view==='whole')whole();else page(at.view);
 wall.scrollTop=wallTop;wall.onscroll=()=>{if(wall.isConnected)wallTop=wall.scrollTop};
 if(typingAt){const box=[...wall.querySelectorAll('[data-keep]')].find(e=>e.dataset.keep===typingAt.key);if(box){const {a,b}=typingAt;box.focus({preventScroll:true});try{box.setSelectionRange(a,b)}catch{}}}
}

// Board marks use board coordinates, so a pan or zoom never detaches them.
function artTools(canvas){
 const bar=el('div','dock art'),plane=canvas.querySelector('#tree');
 const icons={
  Select:'M5 3L19 13L12 14L9 20Z',
  Hand:'M7 12V6Q9 3 10 6V10V4Q12 1 13 4V10V5Q16 3 16 6V11V8Q19 6 19 10V15Q18 22 11 20L4 13Q3 10 7 12Z',
  Pen:'M4 20L6 14L17 3L21 7L10 18Z M6 14L10 18 M15 5L19 9',
  Pin:'M12 21Q-1 5 12 4Q25 5 12 21Z M10 10A2 2 0 1 0 14 10A2 2 0 1 0 10 10',
  Shape:'M4 5H20V19H4Z',Note:'M5 4H19V14L14 20H5Z M14 20V14H19',
  Arrow:'M4 20L19 5M10 5H19V14',Picture:'M3 5H21V19H3Z M3 16L9 10L13 14L16 11L21 16M15 8H16'
 };
 let tool='Select',suppress=false;
 const ns='http://www.w3.org/2000/svg';
 const svg=()=>document.createElementNS(ns,'svg');
 const path=(root,d)=>{const p=document.createElementNS(ns,'path');p.setAttribute('d',d);root.append(p);return p};
 const ink=svg();ink.classList.add('ink');plane.append(ink);
 function selectTool(name){
  tool=name;canvas.dataset.tool=tool;
  for(const b of bar.children)b.setAttribute('aria-pressed',b.title===name);
 }
 for(const [name,d] of Object.entries(icons)){
  const b=button('',()=>{
   if(name==='Picture'){
    const list=el('div','stack');
    for(const f of assets)list.append(button(label(f.name),()=>locate(f.name)));
    show(el('h2','','Find a picture or clip'),list);return
   }
   selectTool(name)
  });
  const i=svg();i.setAttribute('viewBox','0 0 24 24');path(i,d);
  b.title=b.ariaLabel=name;b.append(i);bar.append(b);
 }
 selectTool(tool);
 const coord=e=>{const r=plane.getBoundingClientRect();return [Math.round((e.clientX-r.left)/zoom),Math.round((e.clientY-r.top)/zoom)]};
 function drawMark({tool,points}){
  const [x,y]=points[0],[u,v]=points.at(-1);
  if(tool==='Shape')return 'M'+x+' '+y+' H'+u+' V'+v+' H'+x+' Z';
  if(tool==='Arrow'){
   const a=Math.atan2(y-v,x-u),tip=t=>[u+16*Math.cos(a+t),v+16*Math.sin(a+t)];
   return 'M'+[x,y]+' L'+[u,v]+' M'+tip(.42)+' L'+[u,v]+' '+tip(-.42)
  }
  return 'M'+points.join(' L')
 }
 const note=mark=>{
  const t=el('textarea');t.value=mark.text||'';t.placeholder='Your note';
  show(el('h2','','Board note'),t,button('Save note',()=>send({...mark,kind:'mark',text:t.value}),'primary'));t.focus()
 };
 for(const mark of data.marks||[]){
  if(mark.tool!=='Note'){path(ink,drawMark(mark));continue}
  const b=button(credit(mark).name+' · '+mark.text,()=>note(mark),credit(mark).style+' floating'),[x,y]=mark.points[0];
  b.style.left=x+'px';b.style.top=y+'px';plane.append(b);
  b.onpointerdown=e=>{
   e.stopPropagation();b.setPointerCapture(e.pointerId);
   const start=coord(e);let dest;
   b.onpointermove=v=>{const [u,w]=coord(v);dest=[x+u-start[0],y+w-start[1]];b.style.left=dest[0]+'px';b.style.top=dest[1]+'px'};
   b.onpointerup=()=>{b.onpointermove=null;if(dest&&Math.hypot(dest[0]-x,dest[1]-y)>4){suppress=true;send({...mark,kind:'mark',points:[dest]})}}
  };
 }
 canvas.addEventListener('click',e=>{if(suppress&&e.detail){e.stopImmediatePropagation();suppress=false}},true);
 canvas.addEventListener('pointerdown',e=>{
  suppress=false;
  if(tool==='Select'||e.button!==0||e.target.closest('.inspector'))return;
  e.stopImmediatePropagation();suppress=true;
  if(tool==='Pin'){
   const pic=e.target.closest('.pic'),card=pic?.closest('.node')?.dataset.name;
   if(card)editPin({card,...point(pic,e)});else tell('Choose a spot on a picture.');return
  }
  const mark={tool,points:[coord(e)]};
  if(tool==='Note'){note(mark);return}
  canvas.setPointerCapture(e.pointerId);
  const line=path(ink,'');
  const move=v=>{
   if(tool==='Hand'){camera.fit=false;camera.x+=v.movementX;camera.y+=v.movementY;canvas.schedule();return}
   if(tool==='Pen'){if(mark.points.length<4096)mark.points.push(coord(v))}else mark.points[1]=coord(v);
   line.setAttribute('d',drawMark(mark))
  };
  canvas.addEventListener('pointermove',move);
  canvas.addEventListener('lostpointercapture',()=>{
   canvas.removeEventListener('pointermove',move);
   if(mark.points.length>1)send({...mark,kind:'mark'});else line.remove()
  },{once:true});
 },true);
 return bar;
}
