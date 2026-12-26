import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import { pathToFileURL } from 'node:url';
import { open } from '../plugin/skills/odysseus/scripts/browser.mjs';
const T0 = Date.now(), say = s => console.log(`${((Date.now() - T0) / 1000).toFixed(1)}s ${s}`); setTimeout(() => { say('STOPPED at 7 minutes'); process.exit(0) }, 420000);
const d = fs.mkdtempSync(path.join(os.tmpdir(), 'diag ')), page = (n, js) => { const f = path.join(d, n + '.html'); fs.writeFileSync(f, '<!doctype html><canvas></canvas><script>window.film={seconds:2,draw(t){' + js + '}}</script>'); return pathToFileURL(f).href };
const still = page('still', ''), moves = page('moves', 'const c=document.querySelector("canvas").getContext("2d");c.fillStyle="rgb("+(t*100|0)+",0,0)";c.fillRect(0,0,64,36)');
const NUDGE = 'window.paint=()=>{let e=document.getElementById("nudge");if(!e){e=document.createElement("div");e.id="nudge";e.style.cssText="position:fixed;left:0;top:0;width:1px;height:1px;background:#000;will-change:opacity;pointer-events:none";document.documentElement.append(e)}e.style.opacity=e.style.opacity==="0"?"0.0001":"0";return new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(1))))},1';
for (const [name, url, card, gpu, nudge] of [['moves, card', moves, 'auto', undefined, 0], ['still, card', still, 'auto', undefined, 0], ['still, card, nudged', still, 'auto', undefined, 1], ['still, processor', still, 'auto', '0', 0], ['still, processor, nudged', still, 'auto', '0', 1]]) {
  if (gpu === undefined) delete process.env.FILM_GPU; else process.env.FILM_GPU = gpu;
  try { let s = Date.now(); const b = await open(url, 64, 36, { card }); say(`${name}: open ${Date.now() - s} ms, ${b.drawn}`); if (nudge) await b.run(NUDGE);
    for (let i = 0; i < 3; i++) { s = Date.now(); await b.run(`Promise.resolve(film.draw(${i / 4})).then(paint)`); const p = Date.now() - s; s = Date.now(); await b.frame(); say(`${name}: frame ${i} paint ${p} ms, picture ${Date.now() - s} ms`) }
    s = Date.now(); await b.close(); say(`${name}: close ${Date.now() - s} ms`) } catch (e) { say(`${name}: ERROR ${e.message}`) }
}
process.exit(0);
