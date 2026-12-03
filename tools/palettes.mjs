// node tools/palettes.mjs : measures the colours, edges, lightness and saturation of every picture that has no row in palettes.json. Needs ffmpeg.
import fs from 'fs';import{execFileSync}from'child_process';
const F='plugin/skills/style-prompts/scripts/palettes.json',S=JSON.parse(fs.readFileSync('data/styles.json','utf8')),P=JSON.parse(fs.readFileSync(F,'utf8')),test=process.argv.slice(2);
export function measure(slug){const W=96,H=54,d=execFileSync('ffmpeg',['-v','error','-i',`docs/img/${slug}.jpg`,'-vf',`scale=${W}:${H}`,'-f','rawvideo','-pix_fmt','rgb24','-']),px=[];for(let i=0;i<W*H;i++)px.push([d[i*3],d[i*3+1],d[i*3+2]]);
 const L=p=>(.299*p[0]+.587*p[1]+.114*p[2]),dist=(a,b)=>(a[0]-b[0])**2+(a[1]-b[1])**2+(a[2]-b[2])**2;
 let c=[px[0]];while(c.length<8){let best=0,at=px[0];for(const p of px){const m=Math.min(...c.map(q=>dist(p,q)));if(m>best){best=m;at=p}}c.push(at)}
 let n;for(let k=0;k<10;k++){const s=c.map(()=>[0,0,0,0]);for(const p of px){let j=0,b=1e9;c.forEach((q,i)=>{const x=dist(p,q);if(x<b){b=x;j=i}});p.forEach((v,i)=>s[j][i]+=v);s[j][3]++}c=s.map((t,i)=>t[3]?[t[0]/t[3],t[1]/t[3],t[2]/t[3]]:c[i]);n=s.map(t=>t[3])}
 const pal=[...new Set(c.map((q,i)=>[n[i],q]).filter(x=>x[0]).sort((a,b)=>b[0]-a[0]).map(x=>x[1].map(v=>Math.round(v).toString(16).padStart(2,'0')).join('')))].join('');
 let e=0,l=0,s=0;px.forEach((p,i)=>{l+=L(p)/255;s+=(Math.max(...p)-Math.min(...p))/255;const x=i%W,y=i/W|0;if(x<W-1&&y<H-1)e+=Math.abs(L(p)-L(px[i+1]))+Math.abs(L(p)-L(px[i+W]))});
 return[pal,+(e/((W-1)*(H-1))).toFixed(1),+(l/px.length).toFixed(2),+(s/px.length).toFixed(2)]}
if(test.length)for(const s of test)console.log(s,JSON.stringify(P[s]),JSON.stringify(measure(s)));
else{const miss=S.filter(o=>!P[o.slug]&&fs.existsSync(`docs/img/${o.slug}.jpg`));for(const o of miss)P[o.slug]=measure(o.slug);
 const R=S.filter(o=>P[o.slug]).map(o=>JSON.stringify(o.slug)+':'+JSON.stringify(P[o.slug]));if(miss.length)fs.writeFileSync(F,'{'+R.join(',\n')+'}\n');console.log(miss.length,'added')}
