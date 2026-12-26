// node tools/cppindex.mjs <clone of petergpt/cpp-3d-styles> : rebuild plugin/skills/odysseus/scripts/cppstyles.json, the list cppfilm.mjs
// searches. It holds names, words, file sizes and git hashes only: no code, no pictures. Pinned to the clone's commit.
import fs from 'node:fs';import path from 'node:path';import {execFileSync} from 'node:child_process';
const repo=process.argv[2];if(!repo)throw new Error('give the folder of the clone');
const L='skills/code-to-video-cpp/library/',git=(...a)=>execFileSync('git',['-C',repo,...a],{maxBuffer:1e9}).toString();
const commit=git('rev-parse','HEAD').trim(),blobs={};
for(const l of git('ls-tree','-r','-l','HEAD',L+'source',L+'recipes').split('\n')){const m=/^\d+ blob (\w+)\s+(\d+)\t(.+)$/.exec(l);if(m)blobs[m[3].slice(L.length)]=[m[1],+m[2]]}
const units={},styles=[];
for(const p in blobs){const m=/^source\/([^/]+)\/(.+)$/.exec(p);if(!m)continue;const [,u,f]=m;
 if(/\.(cpp|hpp|h|inc)$/.test(f))(units[u]??={files:{}}).files[f]=blobs[p];
 if(/(^|\/)build\.sh$/.test(f)){const t=fs.readFileSync(path.join(repo,L,p),'utf8'),line=(t.match(/clang\+\+.*-std.*|clang\+\+.*/g)||[]).join(' ');
  const U=units[u]??={files:{}};U.dir=path.posix.dirname(f)==='.'?'':path.posix.dirname(f);U.fast=/-ffast-math/.test(t);if(/-Wno-c\+\+11-narrowing/.test(t))U.narrow=true;
  const named=[...line.matchAll(/([\w./-]+\.cpp)/g)].map(x=>x[1]).filter(x=>!x.includes('*'));U.cpp=/for \w+ in/.test(t)?null:[...new Set(named)]}}
for(const u in units)units[u].cpp??=Object.keys(units[u].files).filter(f=>f.endsWith('.cpp')&&path.posix.dirname(f)===(units[u].dir||'.')).map(f=>path.posix.basename(f));
for(const p in blobs){if(!p.startsWith('recipes/'))continue;const x=JSON.parse(fs.readFileSync(path.join(repo,L,p),'utf8')),r=x.recipe||{};
 const unit=units[x.id]?x.id:x.id.slice(0,-1);if(!units[unit])throw new Error('no source for '+x.number);
 styles.push({n:x.number,id:x.id,unit,name:x.style,action:x.action,group:r.family||'',light:r.light||'',camera:r.camera||'',mood:r.mood||'',words:[...new Set([...(r.tags||[]),...(x.styleAliases||[])])].join(', '),poster:x.poster??r.frame??72,recipe:blobs[p]})}
styles.sort((a,b)=>a.n-b.n);
fs.writeFileSync(path.join(path.dirname((await import('node:url')).fileURLToPath(import.meta.url)),'../plugin/skills/odysseus/scripts/cppstyles.json'),'{"repo":"petergpt/cpp-3d-styles","commit":"'+commit+'","licence":"MIT, Copyright (c) 2026 petergpt and contributors",\n"units":{\n'+Object.entries(units).map(([k,v])=>JSON.stringify(k)+':'+JSON.stringify(v)).join(',\n')+'\n},\n"styles":[\n'+styles.map(s=>JSON.stringify(s)).join(',\n')+'\n]}\n');
console.log(styles.length,'styles,',Object.keys(units).length,'code folders, commit',commit.slice(0,10));
