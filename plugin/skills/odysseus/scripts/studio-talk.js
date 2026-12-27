// The Talk page (studio.html): the words of the cut beside the picture and the sound wave. The words are the edit. Part of the page's one script.
const talkAt={view:null,from:0,to:0,time:0,clip:null,playing:false,since:null,stop:null,waves:new Map(),opened:false};
const talkSoon=(()=>{let t;return(fn,ms)=>{clearTimeout(t);t=setTimeout(fn,ms)}})();
const tclock=t=>Math.floor(t/60)+':'+(t%60).toFixed(1).padStart(4,'0');
const talkWords=()=>talkAt.view?.rows?.flatMap((r,k)=>r.words.map(w=>({...w,clip:r.id,row:k,line:r.line})))||[];
const talkRow=t=>{const all=talkAt.view.rows;return all.findLast(r=>t>=r.at-1e-6)||all[0]};
const talkTake=id=>talkAt.view.takes.find(t=>t.id===id);
// studio.html calls this after every refresh: the page shows itself when the project has takes
function talkSeen(){
 const b=[...$('nav').children].find(b=>b.textContent==='Talk');b.hidden=!data.talk;
 if(data.talk&&!talkAt.opened){talkAt.opened=true;if(tab==='Film tree'&&!data.tree.final){tab='Talk';return true}}
 if(tab==='Talk'&&data.talk&&talkAt.view&&data.talk.stamp!==talkAt.view.stamp&&!talkAt.playing&&!talkAt.drag)talkLoad();
}
async function talkLoad(){
 const r=await fetch('/talk',{cache:'no-store'});if(!r.ok)return tell(await r.text());
 talkAt.view=await r.json();if(tab==='Talk')talkDraw()
}
async function talkSend(action,note){
 if(talkAt.sending)return false;talkAt.sending=true;tell('');
 try{
  const r=await fetch('/talk',{method:'POST',headers:{'content-type':'application/json','x-studio':'STUDIO_TOKEN'},body:JSON.stringify({hash:talkAt.view?.hash,...action})}),raw=await r.text();
  if(!r.ok)throw Error(raw);
  const old=talkAt.view;talkAt.view=JSON.parse(raw);if(talkAt.view.hash!==old?.hash)talkHalt();
  if(tab==='Talk')talkDraw();if(note)tell(note);return true
 }catch(e){tell(e.message);if(/another window/.test(e.message))talkLoad();return false}
 finally{talkAt.sending=false}
}
function talkHalt(){const p=talkAt.player;talkAt.onDone=null;talkAt.playing=false;talkAt.since=talkAt.stop=null;cancelAnimationFrame(talkAt.tick);if(!p)return;p.audio.pause();p.videos.forEach(v=>v.pause());p.play.textContent='Play'}
function talk(view){
 stopPlay();const box=el('div','talk');box.id='talk';view.append(box);haltAudio=talkHalt;
 if(talkAt.view)talkDraw();else box.append(el('p','muted','Opening the talk…'));
 if(!talkAt.view||data.talk?.stamp!==talkAt.view.stamp)talkLoad()
}
function talkDraw(){
 const box=$('talk'),v=talkAt.view;if(!box)return;
 const held=document.activeElement?.closest?.('#words')?'words':document.activeElement?.dataset?.side,scroll=$('words')?.scrollTop||0;
 if(!v.rows){talkHalt();talkAt.player=null;return box.replaceChildren(talkEmpty(v))}
 const words=talkWords();talkAt.from=Math.min(talkAt.from,Math.max(0,words.length-1));talkAt.to=Math.min(talkAt.to,Math.max(0,words.length-1));
 if(!v.rows.some(r=>r.id===talkAt.clip))talkAt.clip=words[talkAt.to]?.clip||v.rows[0]?.id;
 if(!talkAt.player||!box.contains(talkAt.player.stage)){box.replaceChildren();talkAt.player=talkPlayer();const left=el('div','talkLeft'),right=el('div','talkRight');left.append(talkAt.player.stage,talkAt.player.bar,el('div','talkEdge'));right.append(el('div','talkTools row'),el('div','talkSheet'),el('div','talkFoot'));box.append(left,right)}
 talkAt.player.set(v);
 box.querySelector('.talkTools').replaceChildren(...talkTools(v));
 box.querySelector('.talkSheet').replaceChildren(...talkSheet(v,words));
 box.querySelector('.talkFoot').replaceChildren(...talkFoot(v));
 talkEdges();talkMark();$('words').scrollTop=scroll;talkGo(Math.min(talkAt.time,v.seconds));
 if(held==='words')talkFocus();else if(held)box.querySelector('[data-side='+held+']')?.focus()
}
function talkEmpty(v){
 const p=el('article','stack talkEmpty'),n=v.takes.length;
 p.append(el('h2','',n?n+(n===1?' take is':' takes are')+' here. No cut yet.':'No takes here yet.'),el('p','',n?'Studio reads the words of every take, picks the best try of each script line and says why. You change whatever you like. The takes are never touched.':'Put your recordings in the takes folder of this project.'));
 if(v.busy)p.append(el('p','','Listening to the takes. This page shows the cut when it is ready.'));
 else if(n)p.append(row(button('Propose a cut',()=>talkSend({do:'propose'}),'primary')));
 p.append(row(button('Record a take',()=>window.open('/talk/prompter','_blank','noopener'))));if(v.said&&v.failed)p.append(el('pre','talkSaid',v.said));return p
}
// ---- picture and sound: the joined sound of the cut leads, the picture of the takes follows it
function talkPlayer(){
 const stage=el('div','screen talkStage'),audio=new Audio(),videos=[el('video'),el('video')],line=el('div','talkNow'),none=el('p','muted','Sound only'),clock=el('b'),bar=el('input');
 for(const x of videos){x.muted=true;x.playsInline=true;x.preload='auto';x.hidden=true;x.onerror=()=>{if(x.getAttribute('src'))none.textContent='This browser cannot show this take. The sound and the words still work.'}}
 stage.append(none,...videos,line);audio.preload='auto';audio.onerror=()=>{if(audio.getAttribute('src'))tell('The sound of the cut could not be played.')};
 bar.type='range';bar.min=0;bar.step=.001;bar.ariaLabel='Playhead';bar.oninput=()=>{talkHalt();talkGo(+bar.value)};
 const play=button('Play',()=>talkAt.playing?talkHalt():talkPlay(),'primary');let front=0,shown=null;
 const url=c=>data.files.find(f=>f.name===talkTake(c.take).file)?.url;
 const cue=(x,c,t)=>{const u=url(c);if(!u)return;if(x.dataset.url!==u){x.dataset.url=u;x.src=u}if(Math.abs(x.currentTime-t)>.004)x.currentTime=t;x.dataset.clip=c.id};
 const p={stage,audio,videos,play,shows:()=>videos[front],
  set(v){const src='/talk/sound/'+v.hash+'.wav';if(audio.getAttribute('src')!==src)audio.src=src;bar.max=v.seconds;shown=null},
  // the picture for a moment of the cut; the video behind waits on the first frame of the next part
  show(t,moving){
   const r=talkRow(t);if(!r)return;const want=Math.min(r.end-.001,r.start+t-r.at),half=.5*talkAt.view.fps.den/talkAt.view.fps.num;
   if(!talkTake(r.take).picture)return;
   if(shown!==r.id){const back=videos[1-front];if(back.dataset.clip===r.id&&back.dataset.url===url(r))front=1-front;shown=r.id;cue(videos[front],r,want+half);
    videos.forEach((x,i)=>{x.hidden=i!==front;if(i!==front)x.pause()});none.hidden=true;
    const next=talkAt.view.rows[talkAt.view.rows.indexOf(r)+1];if(next&&talkTake(next.take).picture)cue(videos[1-front],next,next.start+half)}
   const x=videos[front];if(!moving){x.pause();cue(x,r,want+half)}else{if(x.paused)x.play().catch(()=>{});if(Math.abs(x.currentTime-want)>.09&&!x.seeking)x.currentTime=want+half}
  },
  paint(t){clock.textContent=tclock(t)+' / '+tclock(talkAt.view.seconds);bar.value=t}};
 const holder=el('div','talkBar');holder.append(row(play,clock),bar);p.bar=holder;return p
}
function talkGo(t){
 const p=talkAt.player;if(!p||!talkAt.view.rows.length)return;talkAt.time=t;talkAt.since=null;
 if(Math.abs(p.audio.currentTime-t)>.001)p.audio.currentTime=t;p.show(t,talkAt.playing);p.paint(t);talkLit()
}
let talkTurn=0;
async function talkPlay(from,to){
 const p=talkAt.player,v=talkAt.view;if(!v.rows.length)return;talkHalt();if(from!==undefined)talkGo(Math.max(0,from));else if(talkAt.time>=v.seconds-.05)talkGo(0);
 talkAt.stop=to===undefined?null:Math.min(to,v.seconds);talkAt.playing=true;p.play.textContent='Pause';
 const turn=++talkTurn;await talkStarted(talkAt.time);if(!talkAt.playing||turn!==talkTurn)return; // Studio notes the play before the sound starts, so a real one never looks too short on a busy computer
 try{await p.audio.play()}catch(e){talkHalt();return tell('The browser did not start the sound. Press Play.')}
 const start=p.audio.currentTime;talkAt.since=start;
 const tick=()=>{
  if(!talkAt.playing)return;const t=p.audio.currentTime;talkAt.time=t;p.show(t,true);p.paint(t);talkLit();talkPassed(p.audio.ended?v.seconds:t);
  if(p.audio.ended||(talkAt.stop!==null&&t>=talkAt.stop)){const done=talkAt.onDone;talkAt.onDone=null;talkHalt();return done?.()}
  if(p.audio.paused&&!p.audio.ended)return talkHalt();
  talkAt.tick=requestAnimationFrame(tick)
 };tick()
}
// ---- joins heard: only sound that really played, from one second before the join to one second after it
const talkQuick=async body=>{const r=await fetch('/talk',{method:'POST',headers:{'content-type':'application/json','x-studio':'STUDIO_TOKEN'},body:JSON.stringify({hash:talkAt.view.hash,...body})});if(!r.ok)throw Error(await r.text());return r.json()};
let talkPlayId=null;const talkClaimed=new Set();
function talkStarted(from){talkClaimed.clear();const id=talkPlayId=talkQuick({do:'playing',from}).then(r=>r.play);return id.catch(e=>tell(e.message))}
function talkPassed(t){
 const v=talkAt.view,a=talkAt.player.audio,from=talkAt.since;if(from===null||a.muted||!a.volume)return;
 for(const j of v.joins)if(!j.heard&&!talkClaimed.has(j.key)&&from<=Math.max(0,j.at-1)+.04&&t>=Math.min(v.seconds,j.at+1)-.02){
  talkClaimed.add(j.key);const hash=v.hash;talkPlayId.then(play=>talkQuick({do:'heard',play,key:j.key,to:t})).then(r=>{if(talkAt.view.hash!==hash)return;talkAt.view.joins=r.joins;talkAt.view.stamp=r.stamp;talkJoins()}).catch(e=>tell(e.message))}
}
// the marks and the count, without drawing the page again
function talkJoins(){for(const j of talkAt.view.joins)for(const b of document.querySelectorAll('#words .join'))if(b.dataset.join===j.key){b.classList.toggle('heard',j.heard);b.title=j.heard?'A join you heard. Press to hear it again':'A join. Press to hear it'}
 const c=$('talkCount');if(c){c.textContent=talkHeard();$('talkRound').textContent=talkRound();const yes=$('talkApprove');if(yes&&!talkAt.view.joins.some(j=>!j.heard)&&yes.disabled){yes.disabled=false;yes.nextSibling.textContent=''}}}
const talkHeard=()=>{const J=talkAt.view.joins,n=J.filter(j=>j.heard).length;return !J.length?'No joins in this cut':n+' of '+J.length+(J.length===1?' join heard':' joins heard')};
const talkRound=()=>talkAt.view.joins.some(j=>!j.heard)?'Play every join':'Play every join again';
function talkEvery(){const J=talkAt.view.joins,list=J.some(j=>!j.heard)?J.filter(j=>!j.heard):[...J],hash=talkAt.view.hash;
 const next=()=>{const j=list.shift();if(!j||talkAt.view.hash!==hash)return;talkPlay(j.at-1.3,j.at+1.3);talkAt.onDone=next};next()}
function talkLit(){const t=talkAt.time;for(const s of document.querySelectorAll('#words .w'))s.classList.toggle('now',t>=+s.dataset.at-.02&&t<+s.dataset.end+.04)}
// ---- the words
function talkTools(v){
 const n=Math.abs(talkAt.to-talkAt.from)+1,one=(text,fn,title,off)=>{const b=button(text,fn);b.title=title;b.disabled=!!off;return b};
 return [one('Take out '+(n===1?'this word':n+' words'),talkCut,'Delete or Backspace',!talkWords().length),one('Undo',()=>talkSend({do:'undo'}),'Ctrl or Command and Z',!v.undo),one('Redo',()=>talkSend({do:'redo'}),'Ctrl or Command, Shift and Z',!v.redo),
  one('What I changed',()=>show(el('h2','','What you changed'),...(v.changes.length?v.changes.map(c=>el('p','',c.what)):[el('p','muted','Nothing yet. This is the proposal.')]),...(v.saved?[button('Start again from the proposal',async()=>{$('modal').close();await talkSend({do:'again'},'Back to the proposal. Undo brings your cut back.')})]:[])),'The list of your edits'),
  one('Keys',()=>show(el('h2','','Keys on this page'),...[['Space','play or pause'],['Left and right arrows','the word before or after'],['Shift and an arrow, or drag','select more words'],['Delete or Backspace','take the selected words out'],['Ctrl or Command and Z','undo. With Shift: redo'],['Tab to an edge, then the arrows','move the edge one frame. With Shift: ten']].map(([k,t])=>{const p=el('p');p.append(el('b','',k),document.createTextNode(': '+t));return p})),'Every key of this page'),
  one('Record a take',()=>window.open('/talk/prompter','_blank','noopener'),'The teleprompter: R records, F marks a flub'),
  ...(v.fresh?[button('Bring in the new takes',()=>talkSend({do:'bring'},'The new tries are in. Your parts stayed as they were.'))]:[]),...(v.busy==='propose'?[el('span','muted','Listening to the takes…')]:[one(v.unread?'Listen to '+v.unread+' new take'+(v.unread===1?'':'s'):'Propose again',()=>talkSend({do:'propose'}),'After a new take. Your own cut stays as it is.')])]
}
function talkSheet(v,words){
 const sheet=el('div','sheet');sheet.id='words';sheet.tabIndex=-1;sheet.setAttribute('role','listbox');sheet.ariaLabel='The words of the cut';sheet.setAttribute('aria-multiselectable','true');
 let i=0;const groups=[];v.rows.forEach((r,k)=>{const g=groups.at(-1);if(g?.line===r.line)g.rows.push([r,k]);else groups.push({line:r.line,rows:[[r,k]]})});
 const order=v.lines.map(l=>l.n);for(const l of v.lines)if(!groups.some(g=>g.line===l.n)){const k=groups.findIndex(g=>order.indexOf(g.line)>order.indexOf(l.n));groups.splice(k<0?groups.length:k,0,{line:l.n,rows:[],missing:true})}
 const joinAt=new Map(v.joins.map(j=>[j.after,j]));
 for(const g of groups){
  const l=v.lines.find(l=>l.n===g.line),a=el('section','talkLine'+(g.missing?' missing':'')),said=el('p','said');a.dataset.line=l.n;
  if(g.missing)said.append(el('b','','Not in the cut. '),document.createTextNode(l.text));
  for(const [r] of g.rows){
   const j=joinAt.get(r.id);if(j)said.append(talkJoin(j));
   if(!r.words.length){const b=button('sound, no words',()=>{talkAt.clip=r.id;talkGo(r.at);talkEdges()},'w quietPart');b.dataset.at=b.dataset.end=-1;said.append(b)}
   for(const w of r.words){const s=el('span','w',w.w),n=i++;s.setAttribute('role','option');s.dataset.n=n;s.dataset.at=w.at;s.dataset.end=w.end;s.tabIndex=-1;said.append(s,' ')}
  }
  a.append(el('span','num',l.n),said,talkTry(l,g));sheet.append(a)
 }
 let down=null;const hit=e=>{const w=document.elementFromPoint(e.clientX,e.clientY)?.closest('#words .w[data-n]');return w?+w.dataset.n:null};
 sheet.onpointerdown=e=>{const n=hit(e);if(n===null||e.button)return;e.preventDefault();talkAt.to=n;if(!e.shiftKey)talkAt.from=n;down=n;talkPick(words[n]);sheet.setPointerCapture(e.pointerId)};
 sheet.onpointermove=e=>{const n=down===null?null:hit(e);if(n!==null&&n!==talkAt.to){talkAt.to=n;talkMark()}};
 sheet.onpointerup=sheet.onpointercancel=()=>{down=null;talkFocus()};
 return [sheet]
}
// one word chosen: the picture, the sound and the wave go there
function talkPick(w){if(!w)return;const was=talkAt.playing;if(was)talkHalt();talkAt.clip=w.clip;talkGo(w.at);talkMark();talkEdges();if(was)talkPlay()}
function talkMark(){
 const a=Math.min(talkAt.from,talkAt.to),b=Math.max(talkAt.from,talkAt.to);
 for(const s of document.querySelectorAll('#words .w[data-n]')){const on=+s.dataset.n>=a&&+s.dataset.n<=b;s.setAttribute('aria-selected',on);s.tabIndex=+s.dataset.n===talkAt.to?0:-1}
 const t=$('talk')?.querySelector('.talkTools button');if(t)t.textContent='Take out '+(a===b?'this word':(b-a+1)+' words')
}
const talkFocus=()=>document.querySelector('#words .w[data-n="'+talkAt.to+'"]')?.focus({preventScroll:false});
function talkCut(){
 const words=talkWords(),a=Math.min(talkAt.from,talkAt.to),b=Math.max(talkAt.from,talkAt.to),out=words.slice(a,b+1);if(!out.length)return;
 const before=words[a-1];talkAt.from=talkAt.to=Math.max(0,a-(a===words.length-out.length?1:0));talkAt.time=before?before.end:0;
 return talkSend({do:'words',words:out.map(w=>({clip:w.clip,word:w.i}))},'Taken out: '+out.slice(0,6).map(w=>w.w).join(' ')+(out.length>6?' …':'')+'. Undo brings it back.')
}
function talkJoin(j){const b=button('‖',()=>talkPlay(j.at-1.3,j.at+1.3),'join'+(j.heard?' heard':''));b.dataset.join=j.key;b.ariaLabel='Play the join before line '+j.line;b.title='A join. Press to hear it';return b}
function talkTry(l,g){
 const used=l.tries.findIndex(t=>t.id===l.used),b=button(g.missing?(l.tries.length?'No good try. See '+(l.tries.length===1?'the one there is':'all '+l.tries.length):'Never said'):used<0?'Its own cut':'Try '+(used+1)+' of '+l.tries.length,()=>talkTries(l),'try');b.disabled=!l.tries.length;b.title='See every try of this line and why this one was picked';return b
}
function talkTries(l){
 show(el('h2','',l.text),el('p','',l.why),el('p','muted','A word that is spelled right was not always said right. Your ear decides.'),...l.tries.map((t,i)=>{
  const a=el('article','stack oneTry'+(t.id===l.used?' picked':''));a.append(el('b','','Try '+(i+1)+' · '+t.take+' at '+tclock(t.at)+(t.notes.length?' · '+t.notes.join(' and '):'')),el('p','',t.text));
  a.append(t.id===l.used?el('small','','In the cut now'):row(button('Use this try',async()=>{$('modal').close();await talkSend({do:'swap',line:l.n,to:t.id},'Line '+l.n+' uses try '+(i+1)+' now. Undo brings the other one back.')},'primary')));return a}))
}
// ---- the wave of one part, on the clock of its full take: both edges open as far as the take goes
async function talkWave(id){if(!talkAt.waves.has(id))talkAt.waves.set(id,fetch('/talk/wave/'+encodeURIComponent(id)).then(r=>r.ok?r.arrayBuffer():Promise.reject(Error('No wave.'))).then(b=>new Uint8Array(b)));return talkAt.waves.get(id)}
async function talkEdges(){
 const holder=$('talk')?.querySelector('.talkEdge'),v=talkAt.view,r=v?.rows.find(r=>r.id===talkAt.clip);if(!holder)return;if(!r)return holder.replaceChildren();
 const take=talkTake(r.take),f=v.fps.den/v.fps.num,full=talkAt.full,lo=full?0:Math.max(0,r.start-2),hi=full?take.seconds:Math.min(take.seconds,r.end+2),pos=t=>100*(t-lo)/(hi-lo)+'%';
 const box=el('div','talkWave'),canvas=el('canvas'),shade=['start','end'].map(s=>el('i','shade '+s)),handles={},time={start:r.start,end:r.end};box.append(canvas,...shade);
 for(const w of take.words)if(w.b>lo&&w.a<hi){const s=el('span','tw',w.w);s.style.left=pos(Math.max(lo,w.a));s.style.width=100*(Math.min(hi,w.b)-Math.max(lo,w.a))/(hi-lo)+'%';box.append(s)}
 const place=()=>{shade[0].style.width=pos(time.start);shade[1].style.left=pos(time.end);for(const side of ['start','end']){handles[side].style.left=pos(time[side]);handles[side].setAttribute('aria-valuenow',time[side].toFixed(3));handles[side].setAttribute('aria-valuetext',tclock(time[side])+' in '+take.id)}};
 const set=(side,t)=>{t=Math.round(Math.max(0,Math.min(take.seconds,t))/f)*f;time[side]=side==='start'?Math.min(time.end-2*f,t):Math.max(time.start+2*f,t);place()};
 const save=async side=>{talkAt.drag=false;if(Math.abs(time[side]-r[side])<f/2)return;if(await talkSend({do:'edge',clip:r.id,side,time:time[side]},'Edge moved. Undo puts it back.')){const now=talkAt.view.rows.find(x=>x.id===r.id);if(now)hear(now,side)}};
 const hear=(x,side)=>side==='start'?talkPlay(x.at-1,x.at+1.2):talkPlay(x.at+x.seconds-1.2,x.at+x.seconds+1);
 for(const side of ['start','end']){
  const h=handles[side]=button('',()=>{},'handle '+side);h.dataset.side=side;h.setAttribute('role','slider');h.ariaLabel=(side==='start'?'Start':'End')+' of this part';h.setAttribute('aria-valuemin',0);h.setAttribute('aria-valuemax',take.seconds);h.title='Drag, or use the arrows for one frame';
  h.onpointerdown=e=>{e.preventDefault();h.focus();h.setPointerCapture(e.pointerId);talkHalt();talkAt.drag=true;const b=box.getBoundingClientRect();
   h.onpointermove=m=>set(side,lo+(hi-lo)*(m.clientX-b.left)/b.width);h.onpointerup=()=>{h.onpointermove=h.onpointerup=null;save(side)};h.onpointercancel=()=>{h.onpointermove=h.onpointerup=null;talkAt.drag=false;talkEdges()}};
  h.onkeydown=e=>{const d={ArrowLeft:-1,ArrowRight:1}[e.key];if(!d)return;e.preventDefault();e.stopPropagation();talkAt.drag=true;set(side,time[side]+d*f*(e.shiftKey?10:1));talkSoon(()=>save(side),450)};box.append(h)
 }
 place();
 const k=v.rows.indexOf(r),name=el('p','edgeName');name.append(el('b','','Line '+r.line),document.createTextNode(' in '+take.id+', '+tclock(r.start)+' to '+tclock(r.end)+(full?', the whole take':'')));
 const early=button('Earlier',()=>talkSend({do:'move',clip:r.id,by:-1})),late=button('Later',()=>talkSend({do:'move',clip:r.id,by:1}));early.title='Move this part before the one in front of it';late.title='Move this part after the next one';early.disabled=!k;late.disabled=k===v.rows.length-1;
 holder.replaceChildren(name,box,row(button('Hear the start',()=>hear(r,'start')),button('Hear the end',()=>hear(r,'end')),button(full?'Show this part':'Show the whole take',()=>{talkAt.full=!full;talkEdges()}),early,late));
 try{const wave=await talkWave(r.take);if(!canvas.isConnected)return;canvas.width=Math.max(300,canvas.clientWidth*2);canvas.height=140;const g=canvas.getContext('2d');g.fillStyle='#354a75';
  for(let x=0;x<canvas.width;x++){const a=Math.floor(100*(lo+(hi-lo)*x/canvas.width)),b=Math.max(a+1,Math.floor(100*(lo+(hi-lo)*(x+1)/canvas.width)));let top=0;for(let i=a;i<b;i++)top=Math.max(top,wave[i]||0);const h=Math.max(1,top/255*66);g.fillRect(x,70-h,1,h*2)}
 }catch(e){tell(e.message)}
}
function talkFoot(v){
 const a=el('article','stack talkCheck'),count=el('b','',talkHeard());count.id='talkCount';const every=button(talkRound(),talkEvery);every.id='talkRound';every.disabled=!v.joins.length;
 a.append(el('h2','','Check'),row(count,every));
 for(const f of v.findings){const p=el('p','finding',f.text+' ');if(f.at!==undefined)p.append(button('Hear it',()=>talkPlay(f.at-1.3,f.at+1.3)));else if(f.line){const l=v.lines.find(l=>l.n===f.line);if(l?.tries.length)p.append(button('See its tries',()=>talkTries(l)))}a.append(p)}
 a.append(el('p','muted',(v.findings.length?'':'The machine found no fault. ')+'A machine cannot hear whether a word was said right, so a right spelling proves nothing. Your ear decides.'));
 const p=el('article','stack talkCheck'),left=v.joins.filter(j=>!j.heard).length,t=el('textarea');p.append(el('h2','',v.approved?'Approved':'Approve this cut'));
 if(v.approved)p.append(el('p','','“'+v.approved.words+'”'),row(...[['film','Make the film'],['editor','Files for an editor app']].map(([k,name],i)=>{const b=button(name,()=>talkSend({do:k}),i?'':'primary');b.disabled=!!v.busy;return b})),el('p','muted','Any change to the cut takes the approval back. Undo returns it.'));
 else{t.id='talkYes';t.rows=2;t.placeholder='Your answer in your own words';t.value=talkAt.answer||'';t.oninput=()=>talkAt.answer=t.value;const yes=button('Approve this cut',async()=>{if(!t.value.trim())return t.focus();if(await talkSend({do:'approve',text:t.value}))talkAt.answer=''},'primary');yes.id='talkApprove';yes.disabled=!!left||!v.rows.length;
  p.append(t,row(yes,el('small','muted',left?'Hear every join first.':v.findings.length?'You can approve it as it is. What the check found is written down with your yes.':'')))}
 if(v.busy==='film'||v.busy==='editor')p.append(el('p','',v.busy==='film'?'Making the film. It shows here when it is ready.':'Writing the files.'));
 else if(v.said&&v.did!=='propose'||v.failed)p.append(el('pre','talkSaid',v.said));
 return [a,p]
}
document.addEventListener('keydown',e=>{
 if(tab!=='Talk'||$('modal').open||!talkAt.view?.rows||(/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)&&e.target.type!=='range'))return;
 const mod=e.ctrlKey||e.metaKey,k=e.key.toLowerCase(),stop=()=>e.preventDefault();
 if(mod&&(k==='z'||k==='y')){stop();return talkSend({do:k==='y'||e.shiftKey?'redo':'undo'})}
 if(mod||e.altKey)return;
 if(e.key===' '&&(e.target.tagName!=='BUTTON'||e.target.dataset.side)){stop();return talkAt.playing?talkHalt():talkPlay()}
 if(e.target.type==='range')return;
 if(e.key==='Delete'||e.key==='Backspace'){stop();return talkCut()}
 if(e.key==='ArrowLeft'||e.key==='ArrowRight'){const words=talkWords();if(!words.length)return;stop();talkAt.to=Math.max(0,Math.min(words.length-1,talkAt.to+(e.key==='ArrowLeft'?-1:1)));if(e.shiftKey)talkMark();else{talkAt.from=talkAt.to;talkPick(words[talkAt.to])}talkFocus()}
});
