import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import { pathToFileURL } from 'node:url';
import { open } from '../plugin/skills/odysseus/scripts/browser.mjs';
const T0 = Date.now(), say = s => console.log(`${((Date.now() - T0) / 1000).toFixed(1)}s ${s}`); setTimeout(() => { say('STOPPED at 7 minutes'); process.exit(0) }, 420000);
const d = fs.mkdtempSync(path.join(os.tmpdir(), 'diag ')), page = (n, js) => { const f = path.join(d, n + '.html'); fs.writeFileSync(f, '<!doctype html><canvas></canvas><script>window.film={seconds:2,draw(t){' + js + '}}</script>'); return pathToFileURL(f).href };
const still = page('still', ''), moves = page('moves', 'const c=document.querySelector("canvas").getContext("2d");c.fillStyle="rgb("+(t*100|0)+",0,0)";c.fillRect(0,0,64,36)');
const NUDGE = 'window.paint=()=>{let e=document.getElementById("nudge");if(!e){e=document.createElement("div");e.id="nudge";e.style.cssText="position:fixed;left:0;top:0;width:1px;height:1px;background:#000;will-change:opacity;pointer-events:none";document.documentElement.append(e)}e.style.opacity=e.style.opacity==="0"?"0.0001":"0";return new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(1))))},1';
process.env.FILM_CDP_TIMEOUT = "15";
for (const [name, w, h, gpu, min] of [["tiny, card", 64, 36], ["tiny, processor", 64, 36, "0"], ["320, card", 320, 180], ["320, processor", 320, 180, "0"], ["tiny film in a 600 window, card", 64, 36, undefined, 600], ["tiny film in a 600 window, processor", 64, 36, "0", 600], ["1280, card", 1280, 720], ["160, card", 160, 90]]) {
  if (gpu === undefined) delete process.env.FILM_GPU; else process.env.FILM_GPU = gpu; if (min) process.env.MINW = String(min); else delete process.env.MINW;
  try { let s = Date.now(); const b = await open(moves, w, h, { card: "auto" }), up = Date.now() - s, T = []; for (let i = 0; i < 3; i++) { s = Date.now(); await b.run("Promise.resolve(film.draw(" + i / 4 + ")).then(paint)"); const p = Date.now() - s; s = Date.now(); await b.frame(); T.push(p + "+" + (Date.now() - s)) } await b.close(); say(name + ": open " + up + " ms, paint+picture " + T.join(", ") + " | " + b.drawn.slice(0, 60)) } catch (e) { say(name + ": ERROR " + e.message.slice(0, 80)) }
}
process.exit(0);
