#!/usr/bin/env node
// The playable route: a game made as one browser page, every promise in its brief checked by pressing keys in a headless
// browser, and real play recorded so the trailer is cut from the game itself, not from mock-ups.
//   node scripts/play.mjs brief <project> --title "..." --genre "..." --goal "..." --controls "..." --lose "..."
//        writes game/brief.md: one line per promise, each to get its check:  - [ ] what | keys: ArrowRight x20, Space | expect: s.x > s0.x
//   node scripts/play.mjs test <project>      opens game/index.html fresh for each line, presses its keys, compares the state
//        before (s0) and after (s), saves a screenshot, marks the line BUILT, BROKEN or MISSING (no check yet), ticks the brief
//        and writes game/playtest.md; exit 2 while any line is not built. A page error is never BUILT. Then the page once more at phone size
//        (390x844): nothing off the side, buttons 48 px or more, nothing loaded from outside. Frame speed here says nothing about a phone's
//   node scripts/play.mjs record <project> --keys "ArrowRight x60, Space, ArrowRight x30" [--out game/play.mp4] [--size 1280x720]
//   node scripts/play.mjs level <project | level.json> [--json]     rule-checks a level's grey box on its numbers, before anything is
//        modelled: a piece that floats (touches nothing that reaches the ground), a door or stair too narrow or low for the player,
//        a door filled by a wall box or with nothing under its sill, stair risers too tall or goings too short, a stair that ends
//        in the air. "ok: ..." (exit 0) or one line per fault (exit 2). play.mjs test runs it by itself when game/level.json exists
//        With "start" and "goal" in the level (where the feet begin and end) the way between them is walked on the numbers too
//   node scripts/play.mjs level example > game/level.json           a small level that passes, to edit
//   node scripts/play.mjs map <project> [--title "..."] [--bg #1b2230] [--ink #f3efe6] [--accent #f2b134] [--box #8fa0b5]
//        the checked level as a page to walk (game/index.html) and a brief whose lines walk it from the start to the goal with real
//        keys: then play.mjs test plays it, and play.mjs record films it
// The game's contract (guides/game.md, "Make the game"): it sets window.play = { state() { return {...} } } with the numbers the
// checks read, and window.film = { ready: Promise.resolve() } so Odysseus's browser knows it has loaded. Keys: "Name xN" holds
// the key for N frames; a bare name taps it, "Name *N" taps it N times. A game may also give play.tick() (one 1/60 s step of its clock) and
// skip its own step while play.manual is true: record then films it at true speed on any machine. Space, Enter, Escape, ArrowLeft..., or a letter.
// Built from: Donchitos/Claude-Code-Game-Studios (MIT): a game brief whose lines are checked off by playing the build.
//   BlockoutBench (non-commercial: the idea only, no code or data): a level blockout is checked by rule before it is built.
import './oops.js'; // plain-English errors
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { open } from './browser.mjs';

const KEY = { Space: [' ', 'Space'], Enter: ['Enter', 'Enter'], Escape: ['Escape', 'Escape'], Shift: ['Shift', 'ShiftLeft'] };
const keyOf = n => KEY[n] || (/^[a-z]$/i.test(n) ? [n.toLowerCase(), 'Key' + n.toUpperCase()] : [n, n]);
const seq = s => String(s || '').split(',').map(x => x.trim()).filter(Boolean).flatMap(x => { const c = /^(\S+)\s*\*\s*(\d+)$/.exec(x); return c ? Array(Math.min(+c[2], 5000)).fill({ name: c[1], frames: 0, after: 2 }) : [x] }).map(x => { if (x.name) return x; const m = /^(\S+)(?:\s*x\s*(\d+))?$/i.exec(x); if (!m) throw Error(`cannot read the keys "${x}": write Name or Name xN`); return { name: m[1], frames: m[2] ? +m[2] : 2 } });
const ev = (type, name) => { const [key, code] = keyOf(name); return `(()=>{const e=new KeyboardEvent(${JSON.stringify(type)},{key:${JSON.stringify(key)},code:${JSON.stringify(code)},bubbles:true});(document.activeElement||document.body).dispatchEvent(e);return 1})()` };
// one picture: a game that lends its clock (window.play.tick, with play.manual set while filming) is moved exactly 1/30 s, however slow the machine is
const PAINT = '(window.play&&play.manual&&play.tick&&(play.tick(),play.tick()),paint())';
async function press(b, steps, each) { for (const k of steps) { await b.run(ev('keydown', k.name)); for (let i = 0; i < k.frames; i++) { await b.run(PAINT); if (each) await each() } await b.run(ev('keyup', k.name)); for (let i = 0; i < (k.after || 0); i++) { await b.run(PAINT); if (each) await each() } if (!k.after) await b.run('paint()') } }
const state = b => b.run('JSON.stringify(window.play&&typeof window.play.state==="function"?window.play.state():null)').then(JSON.parse);
// what a brief line expects, asked inside the game's own page: a brief is a file anybody can write, so its words never run in Node
export const expects = async (b, line, s, s0) => { if (b.engine === 'canvas') throw Error('with FILM_ENGINE=canvas there is no browser to hold it, and an expect line is code: install Chrome, Edge or Chromium to test the game'); return b.run(`((s,s0)=>!!(${line}\n))(${JSON.stringify(s ?? null)},${JSON.stringify(s0 ?? null)})`) };
const lines = t => t.split('\n').map((l, i) => { const m = /^- \[[ x!]\]\s+(.*)$/.exec(l), was = /^- \[x\]/.test(l); if (!m) return null; const [what, ...parts] = m[1].split(' | '), f = Object.fromEntries(parts.map(p => { const i = p.indexOf(':'); return [p.slice(0, i).trim(), p.slice(i + 1).trim()] })); return { i, was, what: what.trim(), keys: f.keys || '', expect: f.expect || '' } }).filter(Boolean);
// what the last playtest had built and this one has not: the game got worse there between two versions
// (reportBefore: the last game/playtest.md, for the lines the playtest adds by itself, which the brief does not hold)
export function worse(briefBefore, out, reportBefore) { const was = new Set([...lines(String(briefBefore || '')).filter(l => l.was).map(l => l.what), ...String(reportBefore || '').split('\n').map(l => /^BUILT\s+(.+)$/.exec(l)).filter(Boolean).map(m => m[1].trim())]); return out.filter(r => was.has(r.what) && r.mark !== 'BUILT').map(r => r.what) }
// a game with a branching story (game/story.md, scripts/branch.mjs): its map is checked by itself at every playtest
export async function storyLine(G) {
  const f = path.join(G, 'story.md'); if (!fs.existsSync(f)) return null;
  const { parse, check } = await import('./branch.mjs'), bad = check(parse(fs.readFileSync(f, 'utf8')));
  return { what: 'The story map has no fault (branch.mjs check on game/story.md)', mark: bad.length ? 'BROKEN' : 'BUILT', why: bad.slice(0, 4).join('; ') + (bad.length > 4 ? '; and ' + (bad.length - 4) + ' more' : '') };
}
// A level's grey box. Metres, z up, the ground at z = 0; a box's "at" is its centre. player: what must fit (step = the tallest
// step the game's character climbs: set it to the engine's own number). A door's "at" is the middle of its sill, "along" the axis
// its wall runs along (x or y). A stair runs from its foot to its head in "steps" equal steps. "hangs": "why" excuses a piece.
export const LEVEL_EXAMPLE = {
  about: 'One room, a door in the north wall, and a stair up to a landing. Edit, then: node scripts/play.mjs level <project>',
  player: { radius: 0.3, height: 1.8, step: 0.3 },
  boxes: [
    { name: 'floor', at: [0, 0, -0.1], size: [12, 10, 0.2] },
    { name: 'north wall left', at: [-3.225, 4, 1.5], size: [5.55, 0.2, 3] },
    { name: 'north wall right', at: [3.225, 4, 1.5], size: [5.55, 0.2, 3] },
    { name: 'lintel', at: [0, 4, 2.55], size: [0.9, 0.2, 0.9] },
    { name: 'landing', at: [4, 2, 2.9], size: [4, 4, 0.2] }
  ],
  doors: [{ name: 'hall door', at: [0, 4, 0], w: 0.9, h: 2.1, along: 'x' }],
  stairs: [{ name: 'upper stair', from: [4, -4.5, 0], to: [4, 0, 3], steps: 15, w: 1.2 }]
};
// Where the player can stand and walk, on the grey box's numbers. The route check and the playable map both move by this one rule
// (it is written into the page as it stands), so a way that is checked is a way that is played. CELL: one key tap, in metres.
export const CELL = 0.2;
export function navOf(spec) {
  const P = { radius: 0.3, height: 1.8, step: 0.3, drop: 1, ...(spec.player || {}) }, B = spec.boxes || [], S = spec.stairs || [];
  const lim = [0, 1].map(i => [Math.min(...B.map(b => b.at[i] - b.size[i] / 2)), Math.max(...B.map(b => b.at[i] + b.size[i] / 2))]);
  const inside = (x, y) => x >= lim[0][0] && x <= lim[0][1] && y >= lim[1][0] && y <= lim[1][1];
  const tread = (t, x, y) => { const dx = t.to[0] - t.from[0], dy = t.to[1] - t.from[1], run = Math.hypot(dx, dy), k = ((x - t.from[0]) * dx + (y - t.from[1]) * dy) / (run * run), off = Math.abs((x - t.from[0]) * dy - (y - t.from[1]) * dx) / run; return k < -1e-9 || k > 1 + 1e-9 || off > t.w / 2 ? null : t.from[2] + (t.to[2] - t.from[2]) * Math.min(t.steps, Math.floor(k * t.steps + 1e-9) + 1) / t.steps };
  // what the body would be inside of, standing at x, y, z: a box higher than a step and lower than the head
  const hits = (x, y, z) => B.find(b => Math.abs(x - b.at[0]) < b.size[0] / 2 + P.radius - 1e-6 && Math.abs(y - b.at[1]) < b.size[1] / 2 + P.radius - 1e-6 && b.at[2] + b.size[2] / 2 > z + P.step + 1e-6 && b.at[2] - b.size[2] / 2 < z + P.height - 1e-6) || null;
  const tops = (x, y) => [0, ...B.filter(b => Math.abs(x - b.at[0]) <= b.size[0] / 2 && Math.abs(y - b.at[1]) <= b.size[1] / 2).map(b => b.at[2] + b.size[2] / 2), ...S.map(t => tread(t, x, y)).filter(z => z !== null)];
  // the height the player stands at after a move to x, y from height z, or null when it is not a move they can make
  const stand = (x, y, z) => { if (!inside(x, y)) return null; const up = tops(x, y).filter(h => h <= z + P.step + 1e-6 && h >= z - P.drop - 1e-6); if (!up.length) return null; const h = Math.max(...up); return hits(x, y, h) ? null : h };
  return { P, stand, hits, tops, lim };
}
const DIRS = [['ArrowUp', 0, 1], ['ArrowRight', 1, 0], ['ArrowDown', 0, -1], ['ArrowLeft', -1, 0]];
// the walk from spec.start to spec.goal: { keys, metres } or { bad: "what is wrong" }
export function levelRoute(spec) {
  const v3 = v => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite), n = x => String(+(+x).toFixed(2)), { start: s, goal: g } = spec;
  if (!v3(s) || !v3(g)) return { bad: s === undefined ? 'the level has a goal and no start: add "start": [x, y, z], where the player\'s feet begin' : g === undefined ? 'the level has a start and no goal: add "goal": [x, y, z], where the player\'s feet end' : 'start and goal are three numbers each (metres, where the feet are)' };
  const N = navOf(spec), air = p => { const h = N.tops(p[0], p[1]).sort((a, b) => Math.abs(a - p[2]) - Math.abs(b - p[2]))[0]; return Math.abs(h - p[2]) > N.P.step + 1e-6 ? h : null };
  for (const [k, p] of [['start', s], ['goal', g]]) { const h = air(p); if (h !== null) return { bad: `the ${k} is in the air: it is at ${n(p[2])} m and the nearest thing to stand on there is at ${n(h)} m` }; const b = N.hits(p[0], p[1], p[2]); if (b) return { bad: `the ${k} is inside ${b.name || 'a box'} for a player ${n(2 * N.P.radius)} m wide and ${n(N.P.height)} m tall` } }
  const key = (i, j, z) => i + ',' + j + ',' + z.toFixed(2), z0 = N.stand(s[0], s[1], s[2]); if (z0 === null) return { bad: 'the start has nothing to stand on inside the level' };
  const seen = new Map([[key(0, 0, z0), null]]), Q = [[0, 0, z0]]; let near = [Infinity, 0, 0, 0], end = null;
  for (let q = 0; q < Q.length && !end; q++) {
    const [i, j, z] = Q[q], x = s[0] + i * CELL, y = s[1] + j * CELL, d = Math.hypot(x - g[0], y - g[1], z - g[2]); if (d < near[0]) near = [d, x, y, z];
    if (Math.abs(x - g[0]) <= CELL && Math.abs(y - g[1]) <= CELL && Math.abs(z - g[2]) <= N.P.step + 1e-6) { end = key(i, j, z); break }
    for (const [k, a, b] of DIRS) { const h = N.stand(x + a * CELL, y + b * CELL, z); if (h === null) continue; const t = key(i + a, j + b, h); if (!seen.has(t)) { seen.set(t, [key(i, j, z), k]); Q.push([i + a, j + b, h]) } }
  }
  if (!end) return { bad: `there is no way from the start to the goal at ${n(g[2])} m: the nearest the player gets is ${n(near[1])}, ${n(near[2])} at ${n(near[3])} m, ${n(near[0])} m short. Open the way there (a door, a stair, a lower step), then check again` };
  const taps = []; for (let k = end; seen.get(k); k = seen.get(k)[0]) taps.unshift(seen.get(k)[1]);
  const runs = []; for (const k of taps) { if (runs.length && runs[runs.length - 1][0] === k) runs[runs.length - 1][1]++; else runs.push([k, 1]) }
  return { keys: runs.map(([k, c]) => c > 1 ? `${k} *${c}` : k).join(', '), metres: +(taps.length * CELL).toFixed(1) };
}
// the grey box as a page to walk: arrow keys or the four buttons, one CELL a tap, held to run on. Shapes only, drawn in the film's palette
export function mapPage(spec, { title = 'Map', bg = '#1b2230', ink = '#f3efe6', accent = '#f2b134', box = '#8fa0b5' } = {}) {
  const esc = s => String(s).replace(/[&<>"]/g, c => '&#' + c.charCodeAt(0) + ';');
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title>
<style>*{box-sizing:border-box}html,body{margin:0;height:100%;overflow:hidden;background:${bg};color:${ink};font:600 17px/1.3 Georgia,serif}canvas{position:fixed;inset:0;width:100%;height:100%;display:block}
#top{position:fixed;left:18px;top:14px;right:18px;pointer-events:none}#top b{display:block;font-size:24px}#end{position:fixed;inset:0;display:none;place-items:center;text-align:center;font-size:34px;background:${bg}cc}#end.on{display:grid}
#pad{position:fixed;right:16px;bottom:16px;display:grid;grid-template-columns:repeat(3,56px);gap:6px}#pad button{height:56px;border:2px solid ${ink};border-radius:10px;background:${bg};color:${ink};font-size:22px;touch-action:none}</style>
<canvas id="c"></canvas><div id="top"><b>${esc(title)}</b><span id="say">Arrow keys: walk to the light.</span></div>
<div id="pad"><i></i><button data-k="ArrowUp" aria-label="Up">&#9650;</button><i></i><button data-k="ArrowLeft" aria-label="Left">&#9664;</button><button data-k="ArrowDown" aria-label="Down">&#9660;</button><button data-k="ArrowRight" aria-label="Right">&#9654;</button></div>
<div id="end" role="status">You made it.</div>
<script>
const SPEC=${JSON.stringify(spec).replace(/</g, '\\u003c')},CELL=${CELL};
${navOf.toString()}
const N=navOf(SPEC),me={x:SPEC.start[0],y:SPEC.start[1],z:0,fx:0,fy:0,fz:0,steps:0,bumps:0,won:false},DIR={ArrowUp:[0,1],ArrowRight:[1,0],ArrowDown:[0,-1],ArrowLeft:[-1,0]};
me.z=N.stand(me.x,me.y,SPEC.start[2])??SPEC.start[2];me.fx=me.x;me.fy=me.y;me.fz=me.z;
const home=[me.x,me.y];let gi=0,gj=0,queue=[],held=null,heldFor=0,move=0,face=[0,1];
const down=k=>{if(!DIR[k]||me.won)return;queue.push(k);held=k;heldFor=0},up=k=>{if(held===k)held=null};
addEventListener('keydown',e=>{if(DIR[e.key]){e.preventDefault();if(!e.repeat)down(e.key)}});addEventListener('keyup',e=>up(e.key));addEventListener('blur',()=>{held=null});
for(const b of document.querySelectorAll('#pad button')){b.addEventListener('pointerdown',e=>{e.preventDefault();down(b.dataset.k)});for(const n of ['pointerup','pointerleave','pointercancel'])b.addEventListener(n,()=>up(b.dataset.k))}
function step(){ // one frame: a tap is one cell, a key held for a quarter of a second walks on
  if(held&&++heldFor>14&&!queue.length)queue.push(held);
  if(move>0){move--;const t=move?1/(move+1):1;me.fx+=(me.x-me.fx)*t;me.fy+=(me.y-me.fy)*t;me.fz+=(me.z-me.fz)*t}
  if(!move&&queue.length&&!me.won){const d=DIR[queue.shift()];face=d;const x=home[0]+(gi+d[0])*CELL,y=home[1]+(gj+d[1])*CELL,z=N.stand(x,y,me.z);
    if(z===null)me.bumps++;else{gi+=d[0];gj+=d[1];me.x=x;me.y=y;me.z=z;me.steps++;move=4}}
  const g=SPEC.goal;if(!me.won&&!move&&Math.abs(me.x-g[0])<=CELL&&Math.abs(me.y-g[1])<=CELL&&Math.abs(me.z-g[2])<=N.P.step+1e-6){me.won=true;queue=[];held=null;document.getElementById('end').className='on'}
}
window.play={tick:step,manual:false,state(){return{x:+me.x.toFixed(2),y:+me.y.toFixed(2),z:+me.z.toFixed(2),steps:me.steps,bumps:me.bumps,won:me.won,inside:!!N.hits(me.x,me.y,me.z)}}};
const cv=document.getElementById('c'),gl=cv.getContext('webgl',{antialias:true,preserveDrawingBuffer:true});if(!gl)throw Error('this browser has no WebGL: open the map in Chrome, Edge, Firefox or Safari');
const hex=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255),COL={bg:hex('${bg}'),ink:hex('${ink}'),acc:hex('${accent}'),box:hex('${box}')};
const V=[],push=(c,s,col,k)=>{const F=[[0,1,2],[1,2,0],[2,0,1]];for(const[a,b,d]of F)for(const g of[-1,1]){const q=[[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]];for(const[u,w]of q){const p=[0,0,0],n=[0,0,0];p[a]=c[a]+u*s[a]/2;p[b]=c[b]+w*s[b]/2;p[d]=c[d]+g*s[d]/2;n[d]=g;V.push(...p,...n,...col,k)}}};
{const L=N.lim;push([(L[0][0]+L[0][1])/2,(L[1][0]+L[1][1])/2,-.13],[L[0][1]-L[0][0],L[1][1]-L[1][0],.24],COL.box.map((v,i)=>v*.45+COL.bg[i]*.55),0)}
for(const b of SPEC.boxes)push(b.at,b.size,COL.box,0);
for(const t of SPEC.stairs||[]){const n=t.steps,dx=t.to[0]-t.from[0],dy=t.to[1]-t.from[1],al=Math.abs(dx)>Math.abs(dy);for(let i=0;i<n;i++){const m=(i+.5)/n,z=t.from[2]+(t.to[2]-t.from[2])*(i+1)/n,r=Math.abs(t.to[2]-t.from[2])/n;push([t.from[0]+dx*m,t.from[1]+dy*m,z-r/2],al?[Math.abs(dx)/n,t.w,r]:[t.w,Math.abs(dy)/n,r],COL.box.map(v=>Math.min(1,v*1.18)),0)}}
{const g=SPEC.goal;push([g[0],g[1],g[2]+1.5],[.14,.14,3],COL.acc,1);push([g[0],g[1],g[2]+.03],[.8,.8,.06],COL.acc,1)}
const fixed=V.length/10,H=N.P.height,R=N.P.radius;push([0,0,H*.42],[R*1.7,R*1.2,H*.84],COL.ink,2);push([0,0,H*.92],[R*1.1,R*1.1,H*.16],COL.acc,2);push([0,.001,.012],[R*2.6,R*2.6,.004],[0,0,0],3);
const sh=(t,s)=>{const o=gl.createShader(t);gl.shaderSource(o,s);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(o));return o},pr=gl.createProgram();
gl.attachShader(pr,sh(gl.VERTEX_SHADER,'attribute vec3 p,n,c;attribute float k;uniform mat4 m;uniform vec3 me;varying vec3 w,N,C;varying float K;void main(){w=p+(k>1.5?me:vec3(0.));N=n;C=c;K=k;gl_Position=m*vec4(w,1.);}'));
gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,'precision highp float;varying vec3 w,N,C;varying float K;uniform vec3 me,bg,eye;uniform vec2 see;uniform float px;void main(){if(K>2.5){float r=length(w.xy-me.xy);if(r>.42)discard;gl_FragColor=vec4(bg*.45,1.);return;}'
+'if(K<.5&&w.z>me.z+.35&&dot(eye-w,eye-w)<dot(eye-me,eye-me)&&length(gl_FragCoord.xy-see)<px)discard;'
+'float l=N.z>.5?1.:N.z<-.5?.35:abs(N.y)>.5?.72:.56;vec3 c=C*l;if(K<.5){vec2 q=abs(N.z)>.5?w.xy:abs(N.y)>.5?w.xz:w.yz;vec2 f=abs(fract(q)-.5);float e=smoothstep(.485,.5,max(f.x,f.y));c*=1.-.16*e;}else if(K<1.5)c=C;float d=length(w-eye);gl_FragColor=vec4(mix(c,bg,clamp((d-14.)/40.,0.,.85)),1.);}'));
gl.linkProgram(pr);gl.useProgram(pr);const bf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,bf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(V),gl.STATIC_DRAW);
[['p',3,0],['n',3,12],['c',3,24],['k',1,36]].forEach(([n,s,o])=>{const a=gl.getAttribLocation(pr,n);gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,s,gl.FLOAT,false,40,o)});gl.enable(gl.DEPTH_TEST);
const U=n=>gl.getUniformLocation(pr,n),mul=(a,b)=>{const o=[];for(let i=0;i<4;i++)for(let j=0;j<4;j++){let s=0;for(let k=0;k<4;k++)s+=a[k*4+j]*b[i*4+k];o.push(s)}return o},cam=[me.fx,me.fy,me.fz];
function draw(){const W=cv.width=cv.clientWidth,Hh=cv.height=cv.clientHeight;gl.viewport(0,0,W,Hh);gl.clearColor(...COL.bg,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  for(let i=0;i<3;i++)cam[i]+=([me.fx,me.fy,me.fz][i]-cam[i])*.12;const D=W<Hh?13:10.5,eye=[cam[0],cam[1]-D*.62,cam[2]+D*.8],at=[cam[0],cam[1]+.6,cam[2]+.8];
  const f=at.map((v,i)=>v-eye[i]),L=Math.hypot(...f),z=f.map(v=>-v/L),x=[1,0,0],y=[0,z[2],-z[1]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],vw=[x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,eye),-dot(y,eye),-dot(z,eye),1];
  const t=1/Math.tan(.42),n=.1,r=200,pj=[t*Hh/W,0,0,0,0,t,0,0,0,0,(r+n)/(n-r),-1,0,0,2*r*n/(n-r),0],M=mul(pj,vw),c=[me.fx,me.fy,me.fz+H/2,1],q=[0,1,3].map(j=>M[j]*c[0]+M[4+j]*c[1]+M[8+j]*c[2]+M[12+j]);
  gl.uniformMatrix4fv(U('m'),false,M);gl.uniform3f(U('me'),me.fx,me.fy,me.fz);gl.uniform3f(U('bg'),...COL.bg);gl.uniform3f(U('eye'),...eye);gl.uniform2f(U('see'),(q[0]/q[2]*.5+.5)*W,(q[1]/q[2]*.5+.5)*Hh);gl.uniform1f(U('px'),Hh*.17);gl.drawArrays(gl.TRIANGLES,0,V.length/10)}
(function loop(){if(!play.manual)step();draw();requestAnimationFrame(loop)})();window.film={ready:Promise.resolve()};
</script></html>
`;
}
export function levelCheck(spec) {
  const T = 0.02, bad = [], v3 = v => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite), n = x => String(+(+x).toFixed(2));
  const P = { radius: 0.3, height: 1.8, step: 0.3, ...((spec && spec.player) || {}) }, boxes = (spec && spec.boxes) || [], doors = (spec && spec.doors) || [], stairs = (spec && spec.stairs) || [];
  if (!boxes.length) return ['the level has no boxes: a grey box is plain boxes at true size, each with a name, at (its centre) and size'];
  const nm = (b, i, k) => b.name || k + ' ' + (i + 1);
  boxes.forEach((b, i) => { if (!v3(b.at) || !v3(b.size) || b.size.some(x => x <= 0)) bad.push(`${nm(b, i, 'box')}: at and size are three numbers each (metres, size above 0)`) });
  doors.forEach((d, i) => { if (!v3(d.at) || !(d.w > 0) || !(d.h > 0) || !['x', 'y', undefined].includes(d.along)) bad.push(`${nm(d, i, 'door')}: a door needs at (three numbers, the middle of its sill), w, h and along (x or y)`) });
  stairs.forEach((t, i) => { if (!v3(t.from) || !v3(t.to) || !(Number.isInteger(t.steps) && t.steps > 0) || !(t.w > 0)) bad.push(`${nm(t, i, 'stair')}: a stair needs from and to (three numbers each), steps (a whole number) and w`) });
  if (![P.radius, P.height, P.step].every(x => Number.isFinite(x) && x > 0)) bad.push('player: radius, height and step are numbers above 0');
  if (bad.length) return bad;
  const need = 2 * P.radius + 0.2, gaps = (a, b) => [0, 1, 2].map(i => Math.abs(a.at[i] - b.at[i]) - (a.size[i] + b.size[i]) / 2);
  // two pieces hold each other when they overlap or share part of a face; meeting along an edge or at a corner holds nothing
  const touch = (a, b) => { const g = gaps(a, b).sort((x, y) => y - x); return g[0] <= T && g[1] < -0.001 };
  const held = boxes.map(b => b.at[2] - b.size[2] / 2 <= T || !!b.hangs);
  for (let moved = true; moved;) { moved = false; boxes.forEach((b, i) => { if (!held[i] && boxes.some((c, j) => held[j] && touch(b, c))) held[i] = moved = true }) }
  boxes.forEach((b, i) => { if (!held[i]) bad.push(`${nm(b, i, 'box')} floats: its underside is ${n(b.at[2] - b.size[2] / 2)} m up and it touches nothing that reaches the ground. Rest it on a piece, or give it "hangs" with the reason`) });
  // the nearest thing to stand on at a point: the ground, or the top of a box under (or within 0.3 m of) it
  const floorAt = p => [0, ...boxes.filter(b => Math.abs(p[0] - b.at[0]) <= b.size[0] / 2 + 0.3 && Math.abs(p[1] - b.at[1]) <= b.size[1] / 2 + 0.3).map(b => b.at[2] + b.size[2] / 2)].sort((x, y) => Math.abs(x - p[2]) - Math.abs(y - p[2]))[0];
  doors.forEach((d, i) => {
    const name = nm(d, i, 'door'), hole = { at: [d.at[0], d.at[1], d.at[2] + d.h / 2], size: d.along === 'y' ? [0.1, d.w, d.h] : [d.w, 0.1, d.h] };
    if (d.w < need - 1e-9) bad.push(`${name} is ${n(d.w)} m wide: the player is ${n(2 * P.radius)} m across and needs ${n(need)} m`);
    if (d.h < P.height + 0.1 - 1e-9) bad.push(`${name} is ${n(d.h)} m high: the player is ${n(P.height)} m tall and needs ${n(P.height + 0.1)} m`);
    const plug = boxes.map((b, j) => [b, j]).filter(([b]) => gaps(hole, b).every(g => g < -T)).map(([b, j]) => nm(b, j, 'box'));
    if (plug.length) bad.push(`${name} is filled by ${plug.join(', ')}: a wall with an opening is several boxes round it (guides/3d-recipes.md, 12)`);
    const fl = floorAt(d.at); if (Math.abs(fl - d.at[2]) > P.step + 1e-9) bad.push(`${name}: its sill is ${n(Math.abs(d.at[2] - fl))} m ${d.at[2] > fl ? 'above' : 'below'} the nearest thing to stand on (${n(fl)} m): over the player's ${n(P.step)} m step`);
  });
  stairs.forEach((t, i) => {
    const name = nm(t, i, 'stair'), rise = Math.abs(t.to[2] - t.from[2]), run = Math.hypot(t.to[0] - t.from[0], t.to[1] - t.from[1]), riser = rise / t.steps, going = run / t.steps;
    if (riser > P.step + 1e-9) bad.push(`${name} has risers of ${n(riser)} m, over the player's ${n(P.step)} m step: ${n(rise)} m needs at least ${Math.ceil(rise / P.step - 1e-9)} steps`);
    if (going < 0.22) bad.push(`${name} has goings of ${n(going)} m: too steep to walk (0.25 to 0.30 m, guides/3d-recipes.md, 13): ${t.steps} steps need ${n(t.steps * 0.25)} m of run`);
    if (t.w < need - 1e-9) bad.push(`${name} is ${n(t.w)} m wide: the player is ${n(2 * P.radius)} m across and needs ${n(need)} m`);
    for (const [end, p] of [['foot', t.from], ['top', t.to]]) { const fl = floorAt(p); if (Math.abs(fl - p[2]) > P.step + 1e-9) bad.push(`${name} ends in the air: its ${end} is at ${n(p[2])} m and the nearest thing to stand on there is at ${n(fl)} m`) }
  });
  if (spec.start !== undefined || spec.goal !== undefined) { const r = levelRoute(spec); if (r.bad) bad.push(r.bad) }
  return bad;
}
// a game with a level file (game/level.json) has its grey box checked by itself at every playtest
export async function levelLine(G) {
  const f = path.join(G, 'level.json'); if (!fs.existsSync(f)) return null;
  let bad; try { bad = levelCheck(JSON.parse(fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, ''))) } catch (e) { bad = ['game/level.json cannot be read as JSON: ' + String(e.message).split('\n')[0]] }
  return { what: 'The level grey box has no fault (play.mjs level on game/level.json)', mark: bad.length ? 'BROKEN' : 'BUILT', why: bad.slice(0, 4).join('; ') + (bad.length > 4 ? '; and ' + (bad.length - 4) + ' more' : '') };
}
const size = o => String(o.size || '1280x720').split('x').map(Number);

if (process.argv[1] && ((a, b) => { try { return fs.realpathSync(path.resolve(a)) === fs.realpathSync(b) } catch { return path.resolve(a) === b } })(process.argv[1], fileURLToPath(import.meta.url))) {
  try {
    const a = process.argv.slice(2), o = {}, pos = [];
    for (let i = 0; i < a.length; i++) if (a[i].startsWith('--')) o[a[i].slice(2)] = a[i + 1] === undefined || a[i + 1].startsWith('--') ? true : a[++i]; else pos.push(a[i]);
    if (pos[0] === 'test' && !pos[1]) { // no project: the self-test of the parts that need no browser (node tools/ready.mjs --changed runs it)
      let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.error('FAIL ' + m) } };
      ok(JSON.stringify(seq('ArrowRight x20, Space')) === '[{"name":"ArrowRight","frames":20},{"name":"Space","frames":2}]', 'keys are read: Name xN holds, a bare name taps');
      const L = lines('# b\n- [x] Right arrow moves | keys: ArrowRight x20 | expect: s.x > s0.x\n- [ ] Reaching the door wins\n');
      ok(L.length === 2 && L[0].keys === 'ArrowRight x20' && L[0].expect === 's.x > s0.x' && L[1].keys === '', 'brief lines are read with their keys and expect');
      const before = '- [x] Jump works | keys: Space | expect: s.y < s0.y\n- [ ] Door wins | keys: d | expect: s.won\n- [!] Shop opens\n';
      ok(JSON.stringify(worse(before, [{ what: 'Jump works', mark: 'BROKEN' }, { what: 'Door wins', mark: 'BROKEN' }, { what: 'Shop opens', mark: 'MISSING' }])) === '["Jump works"]', 'a line built at the last playtest and not now is named as worse; one that never worked is not');
      ok(worse(before, [{ what: 'Jump works', mark: 'BUILT' }, { what: 'Door wins', mark: 'BUILT' }]).length === 0, 'a playtest where nothing got worse names nothing');
      ok(JSON.stringify(worse(before, [{ what: 'Jump works', mark: 'MISSING' }])) === '["Jump works"]', 'a line built at the last playtest whose check is now gone (MISSING) is named as worse too');
      const lastRep = '# Playtest 2026-12-21 22:01\n\n7/8 built.\n\n```\nBUILT   Jump works\nBROKEN  It fits a phone (390x844), with buttons a thumb can hit\n          390 px\nBUILT   The level grey box has no fault (play.mjs level on game/level.json)\n```\n';
      ok(JSON.stringify(worse(before, [{ what: 'Jump works', mark: 'BUILT' }, { what: 'It fits a phone (390x844), with buttons a thumb can hit', mark: 'BROKEN' }, { what: 'The level grey box has no fault (play.mjs level on game/level.json)', mark: 'BROKEN' }], lastRep)) === '["The level grey box has no fault (play.mjs level on game/level.json)"]', 'a line the playtest adds by itself (the level, the story map, the phone) that the last report had BUILT and is not now is named as worse; one that was already broken is not: ' + JSON.stringify(worse(before, [{ what: 'The level grey box has no fault (play.mjs level on game/level.json)', mark: 'BROKEN' }], lastRep)));
      ok(worse(before, [{ what: 'The level grey box has no fault (play.mjs level on game/level.json)', mark: 'BUILT' }], lastRep).length === 0 && worse(before, [{ what: 'Jump works', mark: 'BROKEN' }], undefined).length === 1, 'with the last report: a line still built names nothing, and no report at all changes nothing');
      const d = fs.mkdtempSync(path.join(os.tmpdir(), 'play test ')), sound = '# T\n:: start\nRain.\n* In -> hall\n:: hall\nDry.\nEND: Home\n';
      ok(await storyLine(d) === null, 'a game with no story file gets no story line');
      fs.writeFileSync(path.join(d, 'story.md'), sound); let r = await storyLine(d);
      ok(r && r.mark === 'BUILT' && /branch\.mjs/.test(r.what), 'a sound story map is checked by itself and named: ' + JSON.stringify(r));
      fs.writeFileSync(path.join(d, 'story.md'), sound.replace('-> hall', '-> cellar')); r = await storyLine(d);
      ok(r && r.mark === 'BROKEN' && /cellar/.test(r.why), 'a story map with a fault is broken, with the fault: ' + JSON.stringify(r));
      { // the level grey box: one planted fault each, and the example that must pass untouched
        const LV = o => levelCheck({ ...JSON.parse(JSON.stringify(LEVEL_EXAMPLE)), ...o }), ex = JSON.parse(JSON.stringify(LEVEL_EXAMPLE)), one = (fl, re) => fl.length === 1 && re.test(fl[0]);
        ok(levelCheck(LEVEL_EXAMPLE).length === 0, 'level: the example level has no fault (got ' + levelCheck(LEVEL_EXAMPLE)[0] + ')');
        ok(one(LV({ boxes: [...ex.boxes, { name: 'crate', at: [-3, 0, 1.5], size: [1, 1, 1] }] }), /crate floats.*1 m up/), 'level: a crate 1 m up that touches nothing floats: ' + LV({ boxes: [...ex.boxes, { name: 'crate', at: [-3, 0, 1.5], size: [1, 1, 1] }] }));
        ok(LV({ boxes: [...ex.boxes, { name: 'lamp', at: [-3, 0, 2.5], size: [0.3, 0.3, 0.3], hangs: 'on a chain' }] }).length === 0, 'level: a piece that says why it hangs is not a fault');
        ok(LV({ boxes: [...ex.boxes, { name: 'crate', at: [-3, 0, 0.5], size: [1, 1, 1] }, { name: 'pot', at: [-3, 0, 1.2], size: [0.4, 0.4, 0.4] }] }).length === 0, 'level: a pot on a crate on the floor is held');
        ok(one(LV({ boxes: [...ex.boxes, { name: 'pot', at: [-3, 0, 1.25], size: [0.4, 0.4, 0.4] }, { name: 'lid', at: [-3, 0, 1.5], size: [0.4, 0.4, 0.1] }] }).filter(x => /lid/.test(x)), /lid floats/) && LV({ boxes: [...ex.boxes, { name: 'pot', at: [-3, 0, 1.25], size: [0.4, 0.4, 0.4] }, { name: 'lid', at: [-3, 0, 1.5], size: [0.4, 0.4, 0.1] }] }).length === 2, 'level: two pieces that only touch each other both float');
        ok(one(LV({ boxes: [...ex.boxes, { name: 'shelf', at: [3, 4.6, 3.1], size: [1, 1, 0.2] }] }), /shelf floats/), 'level: a piece that meets another only along an edge is not held');
        ok(one(LV({ doors: [{ ...ex.doors[0], w: 0.6 }] }), /hall door is 0\.6 m wide.*needs 0\.8 m/), 'level: a 0.6 m door is too narrow for a 0.6 m player: ' + LV({ doors: [{ ...ex.doors[0], w: 0.6 }] }));
        ok(one(LV({ doors: [{ ...ex.doors[0], h: 1.7 }] }), /hall door is 1\.7 m high/), 'level: a 1.7 m door is too low for a 1.8 m player');
        ok(one(LV({ boxes: [...ex.boxes, { name: 'plug', at: [0, 4, 1.5], size: [1, 0.2, 3] }] }), /hall door is filled by plug/), 'level: a wall box left across the opening fills the door: ' + LV({ boxes: [...ex.boxes, { name: 'plug', at: [0, 4, 1.5], size: [1, 0.2, 3] }] }));
        ok(one(LV({ doors: [{ ...ex.doors[0], at: [0, 4, 0.8] }] }).filter(x => /sill/.test(x)), /sill is 0\.8 m above/), 'level: a door whose sill is 0.8 m up with nothing under it cannot be walked through');
        ok(one(LV({ stairs: [{ ...ex.stairs[0], steps: 5 }] }).filter(x => /riser/.test(x)), /risers of 0\.6 m.*at least 10 steps/), 'level: 3 m in 5 steps is risers of 0.6 m: ' + LV({ stairs: [{ ...ex.stairs[0], steps: 5 }] }));
        ok(one(LV({ stairs: [{ ...ex.stairs[0], from: [4, -1.5, 0] }] }), /goings of 0\.1 m/), 'level: 15 steps in 1.5 m of run is too steep');
        ok(one(LV({ stairs: [{ ...ex.stairs[0], to: [4, 0, 4] }] }).filter(x => /ends in the air/.test(x)), /upper stair ends in the air.*4 m/), 'level: a stair whose top is 1 m above the landing ends in the air: ' + LV({ stairs: [{ ...ex.stairs[0], to: [4, 0, 4] }] }));
        ok(one(LV({ stairs: [{ ...ex.stairs[0], w: 0.5 }] }), /upper stair is 0\.5 m wide/), 'level: a 0.5 m stair is too narrow');
        ok(one(LV({ player: { radius: 0.5, height: 1.8, step: 0.3 } }), /hall door is 0\.9 m wide.*needs 1\.2 m/), 'level: a wider player needs a wider door');
        ok(one(levelCheck({ boxes: [] }), /no boxes/) && one(LV({ boxes: [{ name: 'x', at: [0, 0], size: [1, 1, 1] }] }), /x: at and size/), 'level: an empty level and a box with two numbers are refused with a plain line');
        { // the way through: start to goal, walked on the numbers by the same rule the playable map moves by
          const W = o => LV({ start: [0, -4, 0], goal: [4, 2, 3], ...o });
          ok(W().length === 0, 'route: in the example the landing is reached from the floor by the stair (got ' + W()[0] + ')');
          ok(one(W({ stairs: [] }), /no way from the start to the goal.*3 m/), 'route: with the stair gone the landing cannot be reached: ' + W({ stairs: [] }));
          ok(one(W({ boxes: [...ex.boxes, { name: 'crate', at: [4, -3, 1], size: [2, 1, 2] }] }).filter(x => /no way/.test(x)), /no way/), 'route: a crate on the stair blocks the way');
          ok(W({ goal: [0, 4.6, 0] }).length === 0 && one(W({ goal: [0, 4.6, 0], boxes: ex.boxes.map(b => b.name === 'lintel' ? { ...b, at: [0, 4, 2.2], size: [0.9, 0.2, 1.6] } : b) }).filter(x => /no way/.test(x)), /no way/), 'route: the door is walked through, and not when its lintel hangs at 1.4 m');
          ok(one(W({ goal: [0, 0, 9] }), /the goal is in the air/) && one(W({ start: [0, 4, 0], goal: [2, 0, 0], player: { radius: 0.6, height: 1.8, step: 0.3 }, doors: [] , stairs: [] }), /the start is inside/), 'route: a goal in the air and a start inside a wall are named: ' + W({ goal: [0, 0, 9] }) + ' / ' + W({ start: [0, 4, 0], goal: [2, 0, 0], player: { radius: 0.6, height: 1.8, step: 0.3 }, doors: [], stairs: [] }));
          ok(one(W({ start: [4, 2, 3], goal: [0, 0, 0], stairs: [] }), /no way from the start to the goal at 0 m/), 'route: a 3 m drop off the landing is not a way down');
          ok(one(W({ goal: undefined }), /a start and no goal/) && LV({}).length === 0, 'route: a start with no goal is named; a level with neither is not walked');
          const r = levelRoute({ ...ex, start: [0, -4, 0], goal: [4, 2, 3] }); ok(r.keys && /^Arrow(Up|Down|Left|Right)( \*\d+)?(, Arrow(Up|Down|Left|Right)( \*\d+)?)*$/.test(r.keys) && r.metres > 6 && r.metres < 25, 'route: it comes back as keys and metres: ' + JSON.stringify(r).slice(0, 200));
          ok(JSON.stringify(seq('ArrowUp *3')) === JSON.stringify(Array(3).fill({ name: 'ArrowUp', frames: 0, after: 2 })), 'keys are read: Name *N taps N times');
          const pg = mapPage({ ...ex, start: [0, -4, 0], goal: [4, 2, 3] }, { title: 'T' }); ok(/window\.play\s*=/.test(pg) && /window\.film\s*=/.test(pg) && !/https?:\/\//.test(pg), 'the map page keeps the game contract and loads nothing from outside');
        }
        { let asked = ''; await expects({ run: async x => { asked = x; return true } }, 'globalThis.ranInNode = 1', { a: 1 }, { a: 0 }); ok(!globalThis.ranInNode && /ranInNode/.test(asked), 'what a brief expects is handed to the page and never run in Node');
          const page = async (line, s, s0) => (0, eval)(await new Promise(r => expects({ run: async x => r(x) }, line, s, s0))); ok(await page('s.a > s0.a && !s0.b', { a: 2 }, { a: 1 }) === true && await page('s.a === 5 // five', { a: 2 }, null) === false, 'a normal expect line still reads s and s0') }
        ok(await levelLine(d) === null, 'a game with no level file gets no level line');
        fs.writeFileSync(path.join(d, 'level.json'), JSON.stringify(LEVEL_EXAMPLE)); let v = await levelLine(d);
        ok(v && v.mark === 'BUILT' && /play\.mjs level/.test(v.what), 'a sound level is checked by itself and named: ' + JSON.stringify(v));
        fs.writeFileSync(path.join(d, 'level.json'), JSON.stringify({ ...ex, doors: [{ ...ex.doors[0], w: 0.6 }] })); v = await levelLine(d);
        ok(v && v.mark === 'BROKEN' && /0\.6 m wide/.test(v.why), 'a level with a fault is broken, with the fault: ' + JSON.stringify(v));
        fs.writeFileSync(path.join(d, 'level.json'), '{ "boxes": ['); v = await levelLine(d);
        ok(v && v.mark === 'BROKEN' && /cannot be read/.test(v.why), 'a level file that is not JSON is broken, never skipped: ' + JSON.stringify(v));
      }
      fs.rmSync(d, { recursive: true, force: true });
      console.log(bad ? 'play self-test: ' + bad + ' failed' : 'play self-test: ok (to play a game: node scripts/play.mjs test <project>)'); process.exit(bad ? 1 : 0);
    }
    if (pos[0] === 'level') {
      if (pos[1] === 'example') { console.log(JSON.stringify(LEVEL_EXAMPLE, null, 2)); process.exit(0) }
      const p = pos[1], lf = p && fs.existsSync(p) && fs.statSync(p).isDirectory() ? path.join(p, 'game', 'level.json') : p;
      if (!lf || !fs.existsSync(lf)) throw Error(lf ? `no ${lf}: start one with node scripts/play.mjs level example > ${lf}` : 'node scripts/play.mjs level <project | level.json> [--json] | level example');
      let spec; try { spec = JSON.parse(fs.readFileSync(lf, 'utf8').replace(/^\uFEFF/, '')) } catch (e) { throw Error(`${lf} cannot be read as JSON: ${String(e.message).split('\n')[0]}`) }
      const bad = levelCheck(spec), c = (k, one) => { const m = (spec[k] || []).length; return m + ' ' + (m === 1 ? one : k) };
      console.log(o.json ? JSON.stringify(bad, null, 2) : bad.length ? bad.join('\n') + `\n\n${bad.length} fault${bad.length === 1 ? '' : 's'} in ${lf}. Fix the grey box before anything is modelled on it.` : `ok: ${c('boxes', 'box')}, ${c('doors', 'door')}, ${c('stairs', 'stair')}, no fault (a ${2 * (spec.player?.radius ?? 0.3)} m wide, ${spec.player?.height ?? 1.8} m tall player${spec.start && spec.goal ? `; the goal is ${levelRoute(spec).metres} m on foot from the start` : '; no "start" and "goal", so the way through was not walked'}; the landmark and the sizes are still judged by eye: guides/game.md)`);
      process.exit(bad.length ? 2 : 0);
    }
    const [cmd, proj] = pos; if (!['brief', 'test', 'record', 'map'].includes(cmd) || !proj || !fs.existsSync(proj)) throw Error('node scripts/play.mjs brief <project> --title --genre --goal --controls --lose | test <project> | record <project> --keys "..." | map <project>');
    const G = path.join(proj, 'game'), B = path.join(G, 'brief.md'), page = path.join(G, 'index.html'); fs.mkdirSync(G, { recursive: true });
    if (cmd === 'brief') {
      const need = ['title', 'genre', 'goal', 'controls', 'lose'].filter(k => !o[k] || o[k] === true); if (need.length) throw Error(`the brief needs --${need.join(', --')}: ask the maker, all at once`);
      if (fs.existsSync(B) && !o.force) throw Error(`${B} exists (--force rewrites it)`);
      fs.writeFileSync(B, `# Game brief: ${o.title}\n\nGenre: ${o.genre}\nGoal: ${o.goal}\nControls: ${o.controls}\nLosing: ${o.lose}\n\n<!-- One line per promise. Give each its check before testing: keys pressed, then expect: a test on s (state after) and s0 (before),\n     both from window.play.state(). A line with no check is MISSING; it counts as not built. -->\n- [ ] The controls work as promised (${o.controls}) | keys:  | expect: \n- [ ] The goal can be reached: ${o.goal} | keys:  | expect: \n- [ ] Losing happens: ${o.lose} | keys:  | expect: \n- [ ] The look is the film's (palette and prompts from the chosen style) | keys:  | expect: \n`);
      console.log(`Wrote ${B}. Build game/index.html as one page in the film's look (guides/game.md, "Make the game"), give each line its keys and expect, then: node scripts/play.mjs test ${proj}`); process.exit(0);
    }
    if (cmd === 'map') {
      const lf = path.join(G, 'level.json'); if (!fs.existsSync(lf)) throw Error(`no ${lf}: start one with node scripts/play.mjs level example > ${lf}, and add "start" and "goal"`);
      let spec; try { spec = JSON.parse(fs.readFileSync(lf, 'utf8').replace(/^\uFEFF/, '')) } catch (e) { throw Error(`${lf} cannot be read as JSON: ${String(e.message).split('\n')[0]}`) }
      const bad = levelCheck(spec); if (!spec.start || !spec.goal) bad.push('a map to walk needs "start" and "goal": where the player\'s feet begin and end, three numbers each');
      if (bad.length) { console.log(`${[...new Set(bad)].join('\n')}\n\nNo map was made: fix the level first, then run this again.`); process.exit(2) }
      const col = {}; for (const k of ['bg', 'ink', 'accent', 'box']) if (o[k]) { if (!/^#[0-9a-f]{6}$/i.test(String(o[k]))) throw Error(`--${k} is a colour written #rrggbb`); col[k] = o[k] }
      const MARK = '<!-- play.mjs map -->', old = fs.existsSync(page) ? fs.readFileSync(page, 'utf8') : MARK, oldB = fs.existsSync(B) ? fs.readFileSync(B, 'utf8') : ''; if (!old.includes(MARK) && !o.force) throw Error(`${page} is a game made by hand: --force replaces it with the map`);
      const qp = /\s/.test(proj) ? `"${proj}"` : proj, r = levelRoute(spec), title = o.title && o.title !== true ? String(o.title) : spec.title || 'Map', first = r.keys.split(',')[0].split(' ')[0];
      fs.writeFileSync(page, mapPage(spec, { title, ...col }) + MARK + '\n');
      const L = [['The first step is one tap', first + ', Shift x6', 's.steps === 1 && !s.inside'], ['The goal can be reached on foot from the start', r.keys + ', Shift x12', 's.won && !s.inside'], ['The goal is not won by standing still', 'Shift x20', '!s.won && s.steps === 0']];
      const mine = oldB.split('\n').filter(l => /^- \[[ x!]\]/.test(l) && !L.some(([w]) => l.includes(w))), was = w => /^- \[x\]/.test(oldB.split('\n').find(l => l.includes(w)) || '') ? 'x' : ' ';
      fs.writeFileSync(B, `# Map brief: ${title}\n\n<!-- The first three lines are written by play.mjs map from game/level.json at each build. Add your own below them: they are kept. -->\n${L.map(([w, k, e]) => `- [${was(w)}] ${w} | keys: ${k} | expect: ${e}`).join('\n')}\n${mine.length ? mine.join('\n') + '\n' : ''}`);
      console.log(`Wrote ${page} and ${B}: ${r.metres} m on foot from the start to the goal. Play it: node scripts/play.mjs test ${qp}. Film it: node scripts/play.mjs record ${qp} --keys "${r.keys.length > 160 ? '<the keys in game/brief.md>' : r.keys}"`); process.exit(0);
    }
    if (!fs.existsSync(page)) throw Error(`no ${page}: the game is one page, game/index.html`);
    const url = pathToFileURL(path.resolve(page)).href, [W, H] = size(o);
    if (cmd === 'test') {
      if (!fs.existsSync(B)) throw Error(`no ${B}: node scripts/play.mjs brief ${proj} ... first`);
      const text = fs.readFileSync(B, 'utf8'), L = lines(text), out = [], shots = path.join(G, 'playtest'); fs.rmSync(shots, { recursive: true, force: true }); fs.mkdirSync(shots, { recursive: true });
      for (const [n, l] of L.entries()) {
        let mark = 'MISSING', why = 'no check yet: give it keys and expect';
        if (l.keys && l.expect) {
          const b = await open(url, W, H);
          try { const s0 = await state(b); if (s0 === null) { why = 'the game has no window.play.state()'; } else { await press(b, seq(l.keys)); const s = await state(b); fs.writeFileSync(path.join(shots, String(n + 1).padStart(2, '0') + '.jpg'), await b.shot());
              let ok; try { ok = !!await expects(b, l.expect, s, s0) } catch (e) { ok = null; why = 'the expect line fails: ' + e.message }
              if (ok === true) { mark = 'BUILT'; why = '' } else if (ok === false) { mark = 'BROKEN'; why = `after ${l.keys}: ${JSON.stringify(s).slice(0, 120)} (before ${JSON.stringify(s0).slice(0, 120)})` } }
            if (b.errors.length) { if (mark === 'BUILT') mark = 'BROKEN'; why += (why ? '; ' : '') + 'page error: ' + b.errors[0]; } // a page that throws is not built, whatever the check says
          } finally { await b.close() }
        }
        out.push({ ...l, mark, why });
      }
      { // the same page at phone size: nothing off the side, every button big enough for a thumb, nothing loaded from outside, no error
        const b = await open(url, 390, 844); try { const p = JSON.parse(await b.run(`JSON.stringify({w:document.documentElement.scrollWidth,small:[...document.querySelectorAll('button,a[href],input,select,[role=button]')].map(e=>({r:e.getBoundingClientRect(),n:(e.innerText||e.id||e.tagName).trim().slice(0,24)})).filter(x=>x.r.width&&x.r.height&&(x.r.width<48||x.r.height<48)).map(x=>x.n+' '+Math.round(x.r.width)+'x'+Math.round(x.r.height)),out:performance.getEntriesByType('resource').map(x=>x.name).filter(x=>/^https?:/.test(x)&&!/^https?:\\/\\/(localhost|127\\.)/.test(x))})`));
          const wrong = [p.w > 391 && `${p.w} px wide on a 390 px phone`, p.small.length && `too small for a thumb (48 px): ${p.small.slice(0, 4).join(', ')}`, p.out.length && `loads from outside: ${p.out[0].slice(0, 80)}`, b.errors.length && 'page error: ' + b.errors[0]].filter(Boolean);
          fs.writeFileSync(path.join(shots, 'phone.jpg'), await b.shot()); out.push({ what: 'It fits a phone (390x844), with buttons a thumb can hit', mark: wrong.length ? 'BROKEN' : 'BUILT', why: wrong.join('; ') });
        } finally { await b.close() }
      }
      { const s = await storyLine(G); if (s) out.push(s) }
      { const s = await levelLine(G); if (s) out.push(s) }
      const repF = path.join(G, 'playtest.md'), lost = worse(text, out, fs.existsSync(repF) ? fs.readFileSync(repF, 'utf8') : ''); for (const r of out) if (lost.includes(r.what)) r.why += (r.why ? '; ' : '') + 'WORSE: this was built at the last playtest';
      const T = text.split('\n'); for (const r of out) if (r.i !== undefined) T[r.i] = T[r.i].replace(/^- \[[ x!]\]/, r.mark === 'BUILT' ? '- [x]' : r.mark === 'BROKEN' ? '- [!]' : '- [ ]');
      fs.writeFileSync(B, T.join('\n'));
      const rep = out.map(r => `${r.mark.padEnd(8)}${r.what}${r.why ? '\n          ' + r.why : ''}`), built = out.filter(r => r.mark === 'BUILT').length;
      fs.writeFileSync(path.join(G, 'playtest.md'), `# Playtest ${new Date().toISOString().slice(0, 16).replace('T', ' ')}\n\n${built}/${out.length} built. Screenshots in game/playtest/.\n\n\`\`\`\n${rep.join('\n')}\n\`\`\`\n`);
      const gone = lost.length ? `${lost.length} got worse since the last playtest: ${lost.join('; ')}. ` : '';
      fs.appendFileSync(path.join(G, 'playtest-log.md'), `${new Date().toISOString().slice(0, 16).replace('T', ' ')} | ${built}/${out.length} built | ${lost.length ? 'worse: ' + lost.join('; ') : 'nothing got worse'}\n`); // one line a playtest, kept between versions
      console.log(`${rep.join('\n')}\n\n${built}/${out.length} built. ${gone}Report: ${path.join(G, 'playtest.md')}`); process.exit(built === out.length && out.length ? 0 : 2);
    }
    // record: real play for the trailer, one screenshot a frame at 30 fps
    const steps = seq(o.keys); if (!steps.length) throw Error('record needs --keys "ArrowRight x60, Space, ..."');
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ody-play-')), outF = o.out && o.out !== true ? o.out : path.join(G, 'play.mp4'); let f = 0;
    const b = await open(url, W, H);
    try { await b.run('window.play&&window.play.tick&&(window.play.manual=true),1'); const grab = async () => fs.writeFileSync(path.join(tmp, String(f++).padStart(5, '0') + '.jpg'), await b.shot()); await grab(); await press(b, steps, grab); await grab() } finally { await b.close() }
    const q = spawnSync(process.env.ODYSSEUS_FFMPEG || 'ffmpeg', ['-v', 'error', '-y', '-framerate', '30', '-i', path.join(tmp, '%05d.jpg'), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-vf', 'pad=ceil(iw/2)*2:ceil(ih/2)*2', outF], { encoding: 'utf8' });
    fs.rmSync(tmp, { recursive: true, force: true });
    if (q.error) throw Error('ffmpeg was not found, so no video was made: install ffmpeg (guides/tools/ffmpeg.md) and run it again');
    if (q.status) throw Error('ffmpeg could not make the video: ' + (q.stderr || '').trim().split('\n').pop());
    console.log(`Recorded ${f} frames of real play (${(f / 30).toFixed(1)} s) to ${outF}. The trailer is cut from this, not from mock-ups.`);
  } catch (e) { if (e?.code) throw e; throw Error(String(e?.message || e).trim().split(/\r?\n/).map(s => s.replace(/\.$/, '')).join('; ')) }
}
