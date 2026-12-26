import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import { pathToFileURL } from 'node:url';
import { open } from '../plugin/skills/odysseus/scripts/browser.mjs';
const d = fs.mkdtempSync(path.join(os.tmpdir(), 'diag '));
const page = (n, js) => { const f = path.join(d, n + '.html'); fs.writeFileSync(f, '<!doctype html><canvas></canvas><script>window.film={seconds:2,draw(t){' + js + '}}</script>'); return pathToFileURL(f).href };
const still = page('still', ''), moves = page('moves', 'const c=document.querySelector("canvas").getContext("2d");c.fillStyle="rgb("+(t*100|0)+",0,0)";c.fillRect(0,0,64,36)');
for (const card of ['auto', null]) for (const [name, url, size] of [['still', still, [64, 36]], ['moves', moves, [64, 36]], ['still big', still, [1280, 720]]]) {
  let s = Date.now(), b; try { b = await open(url, ...size, { card }); const up = Date.now() - s, T = []; for (let i = 0; i < 5; i++) { s = Date.now(); await b.run(`Promise.resolve(film.draw(${i / 4})).then(paint)`); const p = Date.now() - s; s = Date.now(); await b.frame(); T.push(p + '+' + (Date.now() - s)); }
    s = Date.now(); await b.close(); console.log(`card ${card} | ${name} | open ${up} ms | paint+frame ${T.join(', ')} | close ${Date.now() - s} | ${b.drawn}`); } catch (e) { console.log(`card ${card} | ${name} | ${Date.now() - s} ms | ERROR ${e.message}`); }
}
process.exit(0);
