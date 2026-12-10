// A stand-in ComfyUI for tools/harness-test.mjs: the five routes local.mjs uses, so the run is tested with no graphics card.
// node tools/mock-comfy.mjs [port]  prints "port N" when it is listening
import http from 'node:http';
import zlib from 'node:zlib';
import fs from 'node:fs';
let got=null,prompts=0,extra={};
// a real 16x16 grey PNG, so pictures coming back can be put into a clip
const crc=b=>{let c,t=[];for(let n=0;n<256;n++){c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;t[n]=c>>>0}let x=0xffffffff;for(const v of b)x=t[(x^v)&255]^(x>>>8);return(x^0xffffffff)>>>0};
const chunk=(ty,d)=>{const l=Buffer.alloc(4);l.writeUInt32BE(d.length);const td=Buffer.concat([Buffer.from(ty),d]);const c=Buffer.alloc(4);c.writeUInt32BE(crc(td));return Buffer.concat([l,td,c])};
const ihdr=Buffer.alloc(13);ihdr.writeUInt32BE(16,0);ihdr.writeUInt32BE(16,4);ihdr[8]=8;ihdr[9]=0;
const PNG=Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',ihdr),chunk('IDAT',zlib.deflateSync(Buffer.alloc(16*17,128).map((v,i)=>i%17===0?0:v))),chunk('IEND',Buffer.alloc(0))]);
const s=http.createServer((q,r)=>{let b=[];q.on('data',c=>b.push(c));q.on('end',async()=>{const j=(c,o)=>{r.writeHead(c,{'content-type':'application/json'});r.end(JSON.stringify(o))};
 { const cm=/^\/api\/v1\/models\/(\d+)/.exec(q.url); if(cm){ const host='http://'+q.headers.host, body='LORA-BYTES', sha=(await import('node:crypto')).createHash('sha256').update(body).digest('hex').toUpperCase(), id=cm[1];
   const f=(n,fmt,h)=>({name:n,sizeKB:0.01,type:'Model',metadata:{format:fmt},pickleScanResult:'Success',virusScanResult:'Success',hashes:{SHA256:h},downloadUrl:host+'/dl/'+n});
   const base={id:+id,name:'Mock '+id,type:'LORA',creator:{username:'uploader'+id},allowCommercialUse:id==='125'?'None':['Image','Rent','Sell'],allowNoCredit:true};
   const file=id==='124'?f('old.ckpt','PickleTensor',sha):id==='126'?f('a.safetensors','SafeTensor','00'):f('a.safetensors','SafeTensor',sha);
   return j(200,{...base,modelVersions:[{id:9,name:'v1',baseModel:'SDXL 1.0',files:[file]}]}) }
  if(q.url.startsWith('/dl/'))return r.end('LORA-BYTES') }
 if(q.url==='/system_stats')return j(200,{system:{comfyui_version:'mock'},devices:[{name:'cuda:0 NVIDIA GeForce RTX 4090 : cudaMallocAsync',type:'cuda',vram_total:24*1024**3,vram_free:20*1024**3}]});
 if(q.url==='/upload/image')return j(200,{name:'start.png'});
 if(q.url==='/mock/extra'){extra=JSON.parse(Buffer.concat(b)||'{}');return j(200,{})}
 if(q.url==='/count')return j(200,{prompts});
 if(q.url==='/prompt'){prompts++;got=JSON.parse(Buffer.concat(b)).prompt;if(got['6']?.inputs?.text==='')return j(400,{error:{message:'Prompt outputs failed validation'},node_errors:{6:{class_type:'CLIPTextEncode',errors:[{message:'text missing'}]}}});return j(200,{prompt_id:'p1'})}
 if(q.url==='/history/p1')return j(200,{p1:{status:{completed:true,status_str:'success'},outputs:{9:{images:[{filename:'lighthouse_00001_.png',subfolder:'',type:'output'}]},12:{gifs:[{filename:'clip.mp4',subfolder:'video',type:'output'}]},...extra}}});
 { const fn=q.url.startsWith('/view')&&new URL(q.url,'http://x').searchParams.get('filename'); if(fn&&process.env.MOCK_FILES){const p=process.env.MOCK_FILES+'/'+fn; if(fs.existsSync(p))return r.end(fs.readFileSync(p))} }
 if(q.url.startsWith('/view')&&/\.png$/.test(new URL(q.url,'http://x').searchParams.get('filename')))return r.end(PNG);
 if(q.url.startsWith('/view'))return r.end('FILE:'+new URL(q.url,'http://x').searchParams.get('filename')+':seed='+got?.['3']?.inputs?.seed+':img='+got?.['10']?.inputs?.image);
 r.writeHead(404);r.end()})});
// the test runner reuses connections across long steps; Node's 5 s idle close would reset them mid-request (ECONNRESET)
s.keepAliveTimeout=10*60*1000;s.headersTimeout=10*60*1000+1000;
s.listen(Number(process.argv[2]||0),'127.0.0.1',()=>console.log('port '+s.address().port));
