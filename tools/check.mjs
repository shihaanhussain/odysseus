// node tools/check.mjs : every style is complete and has the picture it claims
import fs from 'fs';
const S=JSON.parse(fs.readFileSync('data/styles.json','utf8')),seen=new Set(),bad=[];
for(const o of S){
 for(const k of ['slug','name','section','group','look','prompt'])if(!o[k])bad.push(o.slug+': no '+k);
 if(seen.has(o.slug))bad.push(o.slug+': repeated');seen.add(o.slug);
 if(!o.noPicture&&!fs.existsSync('docs/img/'+o.slug+'.jpg'))bad.push(o.slug+': no picture file');
}
console.log(S.length,'styles,',bad.length,'problems');
if(bad.length){console.error(bad.slice(0,40).join('\n'));process.exit(1)}
