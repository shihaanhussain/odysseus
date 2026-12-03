// node tools/check.mjs : every style is complete and has the picture it claims
import fs from 'fs';
import {all,recipes,images} from './video.mjs';
import {detail,video} from '../plugin/skills/style-prompts/scripts/plan.js';
const S=JSON.parse(fs.readFileSync('data/styles.json','utf8')),seen=new Set(),bad=[];
for(const o of S){
 for(const k of ['slug','name','section','group','look','prompt'])if(!o[k])bad.push(o.slug+': no '+k);
 if(seen.has(o.slug))bad.push(o.slug+': repeated');seen.add(o.slug);
 if(!o.noPicture&&!fs.existsSync('docs/img/'+o.slug+'.jpg'))bad.push(o.slug+': no picture file');
}
const PL=JSON.parse(fs.readFileSync('plugin/skills/style-prompts/plans.json','utf8')),fin=JSON.parse(fs.readFileSync('plugin/skills/style-prompts/scripts/finishes.json','utf8')),now=all(S);
if(JSON.stringify(now)!==JSON.stringify(PL.styles))bad.push('plans.json is old: run node tools/build.mjs');
for(const [k,r] of Object.entries(recipes))if(!(r.finish in fin))bad.push(k+': no finish '+r.finish);
for(const o of S){const d=detail(o,PL,'a lighthouse'),v=video(o,PL,'a lighthouse');if(d.prompt.length<700||d.negative.length<150)bad.push(o.slug+': detailed prompt is short');if(v.length<2500||/undefined|NaN/.test(v+d.prompt+d.negative))bad.push(o.slug+': video plan is broken')}
console.log(S.length,'styles,',bad.length,'problems');
if(bad.length){console.error(bad.slice(0,40).join('\n'));process.exit(1)}
