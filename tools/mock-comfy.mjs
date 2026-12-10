// A stand-in ComfyUI for tools/harness-test.mjs: the five routes local.mjs uses, so the run is tested with no graphics card.
// node tools/mock-comfy.mjs [port]  prints "port N" when it is listening
import http from 'node:http';
let got=null;
const s=http.createServer((q,r)=>{let b=[];q.on('data',c=>b.push(c));q.on('end',()=>{const j=(c,o)=>{r.writeHead(c,{'content-type':'application/json'});r.end(JSON.stringify(o))};
 if(q.url==='/system_stats')return j(200,{system:{comfyui_version:'mock'},devices:[{name:'cuda:0 NVIDIA GeForce RTX 4090 : cudaMallocAsync',type:'cuda',vram_total:24*1024**3,vram_free:20*1024**3}]});
 if(q.url==='/upload/image')return j(200,{name:'start.png'});
 if(q.url==='/prompt'){got=JSON.parse(Buffer.concat(b)).prompt;if(got['6']?.inputs?.text==='')return j(400,{error:{message:'Prompt outputs failed validation'},node_errors:{6:{class_type:'CLIPTextEncode',errors:[{message:'text missing'}]}}});return j(200,{prompt_id:'p1'})}
 if(q.url==='/history/p1')return j(200,{p1:{status:{completed:true,status_str:'success'},outputs:{9:{images:[{filename:'lighthouse_00001_.png',subfolder:'',type:'output'}]},12:{gifs:[{filename:'clip.mp4',subfolder:'video',type:'output'}]}}}});
 if(q.url.startsWith('/view'))return r.end('FILE:'+new URL(q.url,'http://x').searchParams.get('filename')+':seed='+got?.['3']?.inputs?.seed+':img='+got?.['10']?.inputs?.image);
 r.writeHead(404);r.end()})});
s.listen(Number(process.argv[2]||0),'127.0.0.1',()=>console.log('port '+s.address().port));
