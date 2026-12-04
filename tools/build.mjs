// node tools/build.mjs : data/styles.json + config.json -> docs/ (the site) and the skill's copy of the data
import fs from 'fs';import path from 'path';import {fileURLToPath} from 'url';
import * as V from './video.mjs';
import * as Q from './seo.mjs';
import {detail} from '../plugin/skills/style-prompts/scripts/plan.js';
const R=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),P=(...a)=>path.join(R,...a),read=f=>fs.readFileSync(P(f),'utf8');
const C=JSON.parse(read('config.json')),S=JSON.parse(read('data/styles.json'));
const base=`https://${C.owner.toLowerCase()}.github.io/${C.repo}`,gh=`https://github.com/${C.owner}/${C.repo}`;
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const n=S.length.toLocaleString('en');
const fill=(t,m)=>t.replace(/\{\{(\w+)\}\}/g,(_,k)=>{if(!(k in m))throw Error('no value for '+k);return m[k]});
// slot = fixed place in the sprite sheets for a style added later, so old sheets stay as they are
let sp=0;S.forEach((o,i)=>{o.id=i;o.sp=o.slot??sp++});
const PL={recipes:V.recipes,structures:V.structures,images:Object.fromEntries(Object.entries(V.images).filter(([k])=>V.recipes[k])),groups:V.groups,sections:V.sections,styles:V.all(S)};
const planSrc=read('plugin/skills/style-prompts/scripts/plan.js').replace(/^export /gm,'');
fs.writeFileSync(P('plugin/skills/style-prompts/plans.json'),JSON.stringify(PL).replace(/"([^"]+)":\["/g,'\n"$1":["'));
fs.writeFileSync(P('docs/plans.js'),'window.PLANS='+JSON.stringify(PL)+';');
fs.writeFileSync(P('docs/plan.js'),'window.PLAN=(()=>{'+planSrc+'return{detail,video,clip,shots,parts,mix}})();\n');
const rd=f=>read('plugin/skills/style-prompts/scripts/'+f);
fs.writeFileSync(P('docs/search.js'),'window.FIND=(()=>{'+rd('search.js').replace(/^export /gm,'')+'const N='+JSON.stringify(JSON.parse(rd('names.json')))+';return(S,q,n)=>search(S,q,N,n)})();');
fs.writeFileSync(P('docs/data.js'),'window.STYLES=[\n'+S.map(o=>JSON.stringify(o)).join(',\n')+'\n];');
fs.writeFileSync(P('docs/.nojekyll'),'');
fs.writeFileSync(P('docs/index.html'),fill(read('tools/index.template.html'),{TITLE:esc(C.title),N:n,GH:gh,BASE:base,LINKS:Q.homeLinks,LD:Q.ld({'@context':'https://schema.org','@graph':[{'@type':'WebSite',author:{'@type':'Person',name:'Shihaan Hussain Irshad',url:'https://github.com/shihaanhussain'},name:C.title,url:base+'/',description:`${n} animation, motion and image styles with AI prompts and video plans.`},{'@type':'SoftwareSourceCode',name:'Style Bible Claude skill',codeRepository:gh,programmingLanguage:'JavaScript',license:'https://opensource.org/licenses/MIT'}]})}));
const {look,pictureStyle}=await import('../plugin/skills/style-prompts/scripts/looks.mjs?'+Date.now());
const mo=o=>{const l=o.noPicture?null:look(o.slug);return l?[l.build,l.seed,l.camera,l.size,l.boil,Math.round(l.fps/(l.hold||1)),l.recipe==='building'||l.recipe==='symmetry'?1:0]:null};
fs.writeFileSync(P('docs/picture.js'),rd('picture.js'));
fs.writeFileSync(P('docs/motion.js'),read('tools/motion.template.js').replace('/*PICTURE_STYLE*/',()=>pictureStyle.toString()));
fs.writeFileSync(P('docs/moves.js'),'window.MOVES='+JSON.stringify(Object.fromEntries(S.map(o=>[o.slug,mo(o)]).filter(x=>x[1])))+';');
const t=read('tools/style.template.html');
fs.rmSync(P('docs/styles'),{recursive:true,force:true});
for(const o of S){const sibs=S.filter(x=>x.section===o.section),i=sibs.indexOf(o),near=S.filter(x=>x.section===o.section&&x.group===o.group&&x!==o&&!x.noPicture);
 const k=Math.max(0,near.findIndex(x=>x.id>o.id));const rel=near.length<=6?near:[...near,...near].slice(k,k+6);
 const pv=sibs[(i-1+sibs.length)%sibs.length],nx=sibs[(i+1)%sibs.length];
 const desc=Q.styleDesc(o),D=detail(o,PL,'[your subject]'),pg=Q.pageOf(o),url=`${base}/styles/${o.slug}/`;
 const notes=[];if(o.best)notes.push(['Best for',o.best]);if(o.palette)notes.push(['Palette',o.palette]);if(o.avoid)notes.push(['Avoid',o.avoid]);if(o.reference)notes.push(['Reference',o.reference]);
 fs.mkdirSync(P('docs/styles',o.slug),{recursive:true});
 fs.writeFileSync(P('docs/styles',o.slug,'index.html'),fill(t,{PT:esc(Q.styleTitle(o)),P3:esc(D.prompt),P4:esc(D.negative),CRUMB:pg?`<a href="../../${pg[0]}/">${esc(pg[1])}</a>, `:'',LD:Q.ld({'@context':'https://schema.org','@graph':[{'@type':'BreadcrumbList',itemListElement:[[C.title,base+'/'],...(pg?[[pg[1],`${base}/${pg[0]}/`]]:[]),[o.name,url]].map(([name,item],i)=>({'@type':'ListItem',position:i+1,name,item}))},{'@type':'CreativeWork',name:Q.styleTitle(o),description:desc,url,keywords:[o.name,Q.kindOf(o),o.section,o.group,'AI image prompt','video style'].join(', '),...(o.noPicture?{}:{image:`${base}/img/${o.slug}.jpg`})}]}),NAME:esc(o.name),DESC:esc(desc),URL:`${base}/styles/${o.slug}/`,TITLE:esc(C.title),GH:gh,
  OG:o.noPicture?'':`<meta property="og:image" content="${base}/img/${o.slug}.jpg">\n<meta name="twitter:card" content="summary_large_image">`,
  PIC:o.noPicture?'<p class="held">'+(o.pending?'No picture yet. The prompt is ready to use.':'No picture here: ours came out too close to a real character, brand or person. The prompt still works.')+'</p>':`<div class="stage" id="stage"><img class="hero" src="../../img/${o.slug}.jpg" width="960" height="540" alt="${esc(o.name)} ${Q.kindOf(o)} example"></div><p class="play"><button class="btn" id="mb" hidden>Play</button> <span class="meta" id="ms"></span></p>`,
  SECTION:esc(o.section),GROUP:esc(o.group),LOOK:o.look.toLowerCase()===o.name.toLowerCase()?'':`<p class="lead">${esc(o.look)}</p>`,
  NOTE:o.inspired?'<p class="meta">Inspired by this look. Not affiliated with or endorsed by the creator.</p>':o.meme?'<p class="meta">A reference to a meme format. Any characters and trademarks belong to their owners.</p>':'',
  NOTES:notes.length?'<dl>'+notes.map(([a,b])=>`<dt>${a}</dt><dd>${esc(b)}</dd>`).join('')+'</dl>':'',
  LABEL:o.noPicture?'Prompt':o.original?'Prompt behind this picture':'Prompt written to match this picture',PROMPT:esc(o.prompt),PLANS:JSON.stringify({recipes:{[PL.styles[o.slug][0]]:PL.recipes[PL.styles[o.slug][0]]},structures:{[PL.styles[o.slug][1]]:PL.structures[PL.styles[o.slug][1]]},images:{[PL.styles[o.slug][0]]:PL.images[PL.styles[o.slug][0]]},groups:{[o.group]:V.groupOf(o)},sections:{[o.section]:V.sections[o.section]},styles:{[o.slug]:PL.styles[o.slug]}}).replace(/</g,'\\u003c'),JSON:JSON.stringify(o).replace(/</g,'\\u003c'),
  REL:rel.length?'<h2>More like this</h2><div class="rel">'+rel.map(x=>`<a href="../${x.slug}/"><img src="../../img/${x.slug}.jpg" loading="lazy" width="960" height="540" alt=""><span>${esc(x.name)}</span></a>`).join('')+'</div>':'',
  MO:JSON.stringify(mo(o)),SLUG:o.slug,PREV:pv.slug,NEXT:nx.slug}))}
for(const p of Q.pages){fs.mkdirSync(P('docs',p[0]),{recursive:true});fs.writeFileSync(P('docs',p[0],'index.html'),Q.listPage(p,S,base,gh,C.title))}
fs.mkdirSync(P('docs/claude-skills'),{recursive:true});fs.writeFileSync(P('docs/claude-skills/index.html'),Q.skillPage(n,base,gh,C.title,C.owner,C.repo));
fs.writeFileSync(P('docs/sitemap.xml'),'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+['/',...Q.pages.map(p=>`/${p[0]}/`),'/claude-skills/',...S.map(o=>`/styles/${o.slug}/`)].map(u=>`<url><loc>${base}${u}</loc></url>`).join('\n')+'\n</urlset>\n');
fs.writeFileSync(P('plugin/skills/style-prompts/styles.json'),'[\n'+S.map(({id,noPicture,original,pending,...o})=>JSON.stringify(o)).join(',\n')+'\n]\n');
fs.writeFileSync(P('.claude-plugin/marketplace.json'),JSON.stringify({name:C.repo,description:`${n} animation, motion and image styles with a detailed prompt and a video plan for each.`,owner:{name:"Shihaan Hussain Irshad"},plugins:[{name:'style-prompts',source:'./plugin',description:`Find any of ${n} animation, motion and image styles and make a picture or a finished video in it.`}]},null,2)+'\n');
const CX={name:'style-prompts',version:'2.10.0',description:`Find any of ${n} animation, motion and image styles and make a picture or a finished video in it.`,author:{name:'Shihaan Hussain Irshad'},homepage:base+'/',repository:gh,license:'MIT',skills:'./skills/',interface:{displayName:'Style Bible',shortDescription:'Pictures and films in thousands of art styles',longDescription:`${n} animation, motion and image styles, each with a detailed prompt, a negative prompt and a video plan. Makes short films in code, with sound.`,developerName:'Shihaan Hussain Irshad',category:'Creativity',websiteURL:base+'/',brandColor:'#C9300F',defaultPrompt:['Make a 30 second stick figure video about why you cannot tickle yourself','Which styles suit a sad bedtime story?']}};
fs.mkdirSync(P('plugin/.codex-plugin'),{recursive:true});fs.writeFileSync(P('plugin/.codex-plugin/plugin.json'),JSON.stringify(CX,null,2)+'\n');
fs.writeFileSync(P('plugin/.claude-plugin/plugin.json'),JSON.stringify({name:'style-prompts',version:'2.10.0',description:`Find any of ${n} animation, motion and image styles and make a picture or a finished video in it.`,author:{name:"Shihaan Hussain Irshad"},repository:gh},null,2)+'\n');
const sec=new Map();S.forEach(o=>sec.set(o.section,(sec.get(o.section)||0)+1));
const sm=(C.samples||[]).map(k=>S.find(o=>o.slug===k)).filter(Boolean),cell=f=>sm.reduce((a,o,i)=>(i%3?a[a.length-1].push(f(o)):a.push([f(o)]),a),[]);
const samples='<table>\n'+cell(o=>`<td align="center" width="33%"><a href="${base}/styles/${o.slug}/"><img src="docs/img/${o.slug}.jpg" alt="${esc(o.name)}"><br>${esc(o.name)}</a></td>`).map(r=>'<tr>'+r.join('')+'</tr>').join('\n')+'\n</table>';
fs.writeFileSync(P('README.md'),fill(read('tools/README.template.md'),{NB:n.replace(',','%2C'),PB:S.filter(o=>!o.noPicture).length.toLocaleString('en').replace(',','%2C'),SAMPLES:samples,MISSING:S.some(o=>o.noPicture)?' '+S.filter(o=>o.noPicture).length+' styles have a prompt but no picture.':'',TITLE:C.title,N:n,PICS:S.filter(o=>!o.noPicture).length.toLocaleString('en'),HELD:S.filter(o=>o.noPicture&&!o.pending).length,PENDING:S.filter(o=>o.pending).length,RECIPES:Object.keys(PL.recipes).length,HAND:S.filter(o=>PL.styles[o.slug][3]).length.toLocaleString("en"),OWN:S.filter(o=>V.notes[o.slug]).length.toLocaleString("en"),COMPOSED:S.filter(o=>!PL.styles[o.slug][3]).length.toLocaleString("en"),SECTIONS:[...sec].map(([a,b])=>`| ${a} | ${b} |`).join('\n'),BASE:base,GH:gh,OWNER:C.owner,REPO:C.repo}));
console.log(n,'styles built for',base);
