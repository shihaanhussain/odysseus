// node tools/check.mjs : every style is complete and has the picture it claims
import fs from 'fs';
import {all,recipes,images,notes} from './video.mjs';
import {look} from '../plugin/skills/odysseus/scripts/looks.mjs';
import {detail,video} from '../plugin/skills/odysseus/scripts/plan.js';
import {search} from '../plugin/skills/odysseus/scripts/search.js';
const S=JSON.parse(fs.readFileSync('data/styles.json','utf8')),seen=new Set(),bad=[];
for(const o of S){
 for(const k of ['slug','name','section','group','look','prompt'])if(!o[k])bad.push(o.slug+': no '+k);
 if(seen.has(o.slug))bad.push(o.slug+': repeated');seen.add(o.slug);
 if(!o.noPicture&&!fs.existsSync('docs/img/'+o.slug+'.jpg'))bad.push(o.slug+': no picture file');
}
const PL=JSON.parse(fs.readFileSync('plugin/skills/odysseus/plans.json','utf8')),fin=JSON.parse(fs.readFileSync('plugin/skills/odysseus/scripts/finishes.json','utf8')),now=all(S);
if(JSON.stringify(now)!==JSON.stringify(PL.styles))bad.push('plans.json is old: run node tools/build.mjs');
for(const [k,r] of Object.entries(recipes))if(!(r.finish in fin))bad.push(k+': no finish '+r.finish);
for(const o of S){const d=detail(o,PL,'a lighthouse'),v=video(o,PL,'a lighthouse');if(d.prompt.length<2600||d.negative.length<700)bad.push(o.slug+': detailed prompt is short');if(v.length<2500||/undefined|NaN/.test(v+d.prompt+d.negative))bad.push(o.slug+': video plan is broken')}
for(const o of S){let l;try{l=look(o.slug)}catch(e){}if(!l||!l.build||!l.engine)bad.push(o.slug+': no film settings')}
for(const k in notes)if(!seen.has(k))bad.push(k+': notes for a style that does not exist');
for(const f of fs.readdirSync('plugin/skills/odysseus/guides',{recursive:true}).map(String).filter(f=>f.endsWith('.md')))for(const [,c] of fs.readFileSync('plugin/skills/odysseus/guides/'+f,'utf8').matchAll(/`([a-z0-9]+(?:-[a-z0-9]+)+)`/g))if(!seen.has(c))bad.push('guide '+f+': no style '+c);
const N=JSON.parse(fs.readFileSync('plugin/skills/odysseus/scripts/names.json','utf8'));
for(const k in N)for(const x of N[k].split(' '))if(!seen.has(x))bad.push('names.json '+k+': no style '+x);
for(const [q,want] of Object.entries({'van gogh':'post-impressionist-swirl',watercolour:'watercolor',claymaton:'claymation-aardman',stickman:'stick-figure',spiderverse:'comic-book-2d-3d-hybrid-spider-verse','make it look like an old map':'portolan-map',warly:'warli',naruto:'masashi-kishimoto-wide-lens','cute kids bedtime story':'bedtime-story'}))if(search(S,q,N,1)[0]?.o.slug!==want)bad.push('search "'+q+'" does not give '+want);
for(const o of S)if(search(S,o.name,N,5).every(h=>h.o.name!==o.name))bad.push(o.slug+': not found by its own name');
console.log(S.filter(o=>notes[o.slug]).length,'styles with their own picture notes,',S.filter(o=>now[o.slug][3]).length,'plans by hand');
console.log(S.length,'styles,',bad.length,'problems');
if(bad.length){console.error(bad.slice(0,40).join('\n'));process.exit(1)}
for(const f of ['docs/index.html','docs/gallery/index.html','docs/styles/'+S[0].slug+'/index.html'])for(const m of fs.readFileSync(f,'utf8').matchAll(/<script>([\s\S]*?)<\/script>/g))new Function(m[1]);
