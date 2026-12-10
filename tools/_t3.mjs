// node tools/harness-test.mjs [--offline yes] : copies the skill alone to a folder with a space in its name and makes one of everything, as any assistant would
import { spawnSync } from 'child_process'; import { createRequire } from 'module'; import fs from 'fs'; import os from 'os'; import path from 'path'; import { fileURLToPath } from 'url';
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'any harness ')), skill = path.join(root, 'odysseus'), S = f => path.join(skill, 'scripts', f);
fs.cpSync(new URL('../plugin/skills/odysseus', import.meta.url), skill, { recursive: true });
process.env.ODYSSEUS_BRAIN = path.join(root, 'brain'); // a throwaway brain: the harness never writes to the maker's own
let bad = 0;
const run = (name, want, ...a) => { const q = spawnSync(process.execPath, a, { cwd: root, encoding: 'utf8', timeout: 240000 }), t = q.stdout + q.stderr, ok = q.status === 0 && want.test(t); if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', name, ok ? '' : '\n' + t.slice(-800)) };
const refuse = (name, want, ...a) => { const q = spawnSync(process.execPath, a, { cwd: root, encoding: 'utf8', timeout: 240000 }), t = q.stdout + q.stderr, ok = q.status !== 0 && want.test(t) && !/\n\s+at /.test(t); if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', name, ok ? '' : '\n' + t.slice(-800)) };
{ // the slop check for code films: the default AI look found in the CSS and JS before anyone watches
  const D = path.join(root, 'slop'), clean = path.join(D, 'clean'), sloppy = path.join(D, 'sloppy'), why = path.join(D, 'why'); for (const f of [clean, sloppy, why]) fs.mkdirSync(f, { recursive: true });
  fs.writeFileSync(path.join(clean, 'film.html'), '<style>body{background:#1d3b2a;color:#f2e6c9;font-family:"Courier Prime",monospace}.ink{animation:a 1.2s cubic-bezier(.2,.7,.1,1)}.map{animation:b .4s linear}.title{animation:c 2s ease-in}</style><div class="ink">Ithaca</div>');
  const slop = '<style>body{background:#f7f1e3}h1{font-weight:900;font-family:Inter,sans-serif}h1 em{font-style:italic;font-family:"Instrument Serif",serif}.hero{background:linear-gradient(135deg,#7c3aed,#2563eb)}.glow{background:radial-gradient(circle,rgba(255,140,0,.45),transparent 70%)}' + ['a', 'b', 'c', 'd', 'e'].map(x => `.${x}{animation:${x} .6s cubic-bezier(.34,1.56,.64,1)}`).join('') + '</style><h1>Make <em>magic</em> 🚀</h1>';
  fs.writeFileSync(path.join(sloppy, 'film.html'), slop);
  refuse('slopcheck: a purple-to-blue gradient and an emoji are floor tells', /FLOOR[\s\S]*purple[\s\S]*FLOOR[\s\S]*emoji/i, S('slopcheck.mjs'), sloppy);
  { const q = spawnSync(process.execPath, [S('slopcheck.mjs'), sloppy], { encoding: 'utf8' }), t = q.stdout + q.stderr, ok = q.status === 2 && /cream/i.test(t) && /radial glow/i.test(t) && /italic serif/i.test(t) && /same easing/i.test(t); if (!ok) { bad++; console.log(t.slice(0, 600)) } console.log((ok ? 'ok  ' : 'FAIL') + ' slopcheck: cream page, radial glow, italic serif word and one easing everywhere are named'); }
  run('slopcheck: a film in its own palette and timing passes', /no tells found/i, S('slopcheck.mjs'), clean);
  // a reflex tell passes when project.json says why the style calls for it; a floor tell never does
  fs.writeFileSync(path.join(why, 'film.html'), '<style>body{background:#f7f1e3;font-family:Georgia,serif}</style><p>Recipe card</p>');
  fs.writeFileSync(path.join(why, 'project.json'), JSON.stringify({ title: 'Recipe', slop_ok: { cream: 'the style is a 1950s recipe card printed on cream stock' } }));
  run('slopcheck: a reflex tell with a reason in project.json passes, and the reason is printed', /allowed: .*recipe card/i, S('slopcheck.mjs'), why);
  fs.writeFileSync(path.join(why, 'project.json'), JSON.stringify({ title: 'Recipe', slop_ok: { cream: 'x', 'purple-blue': 'brand colours' } }));
  fs.writeFileSync(path.join(why, 'film.html'), '<style>.a{background:linear-gradient(90deg,purple,blue)}</style>');
  refuse('slopcheck: a floor tell is refused even with a reason', /FLOOR[\s\S]*purple/i, S('slopcheck.mjs'), why);
}
fs.rmSync(root,{recursive:true,force:true,maxRetries:5,retryDelay:300});console.log(bad?bad+" failed":"all passed");process.exit(bad?1:0)