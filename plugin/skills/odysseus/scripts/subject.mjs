#!/usr/bin/env node
// The free pictures of light mode: the script's own subject in every shot, never the style's sample picture.
//   node scripts/subject.mjs plan <script.txt> --title "..." [--seconds 40]    prints shots.json: one shot per line, its noun and route
//   node scripts/subject.mjs test                                             self-test (no browser)
// light.mjs calls plan() and page() itself. Each shot shows, in order of choice:
//   hero  the subject as a 3D object built in three.js (hero-parts.json: a word in the title or the line picks it; "Concorde" is a jet,
//         "latte" a cup), a second object for what the line itself is about (a ticket's price: coins), and the line's key words as a label;
//   card  when no part fits, an honest title card: the noun in large type on a plain plinth, never a picture posing as the subject.
// Every shot is recorded with its route in shots.json, and light.mjs says how many are cards. Drawn in 3D, not a photo.
import './oops.js';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const PARTS = JSON.parse(fs.readFileSync(path.join(here, 'hero-parts.json'), 'utf8')).parts;
// the generic parts (a clock, a chart, coins) only when nothing more particular is in the line
const GENERIC = new Set(['chart', 'clock', 'coin']);
const STOP = new Set('a an the and or but so of to in on at for from by with as is are was were be been it its this that these those he she they we you i his her their our your my not no yes one two all some more most very just than then there here what why how when who which into over under about after before up down out off only also too can could will would should may might must do does did have has had get got make made'.split(' '));
const words = s => s.toLowerCase().replace(/[^a-z0-9%$£€' -]/g, ' ').split(/\s+/).filter(Boolean);
const stem = w => w.replace(/'s$/, '').replace(/(ing|ed|es|s)$/, '');

// the part a piece of text names: a particular one first, the generic ones after; with the word that named it
export function partOf(text, not) {
  const low = ' ' + words(text).join(' ') + ' ', toks = words(text).map(stem);
  // where in the line a part is named (the earliest of its words), so "crashed near Paris" is about the crash
  const hit = p => p.words.map(w => ({ w, at: w.includes(' ') ? (low.indexOf(' ' + w + ' ') >= 0 ? low.slice(0, low.indexOf(' ' + w + ' ')).split(' ').length - 1 : -1) : toks.indexOf(stem(w)) })).filter(x => x.at >= 0).sort((a, b) => a.at - b.at)[0];
  for (const pass of [false, true]) { const best = PARTS.filter(p => GENERIC.has(p.id) === pass && p.id !== not).map(p => ({ p, h: hit(p) })).filter(x => x.h).sort((a, b) => a.h.at - b.h.at)[0]; if (best) return { part: best.p, word: best.h.w }; }
  return null;
}
const titleCase = s => s.replace(/\b\w/g, c => c.toUpperCase());
// the words a viewer should read on the shot: numbers, then names (capitalised, not the first word), else the word that picked the part
export function label(line, fallback) {
  const raw = line.replace(/[.!?,;:"]/g, ' ').split(/\s+/).filter(Boolean);
  const NUMW = /^(two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|thirty|forty|fifty|hundred|thousand|million|billion|half|twice)$/i, nums = raw.filter(w => /\d/.test(w)), said = raw.filter(w => NUMW.test(w)).map(w => titleCase(w.toLowerCase())), names = raw.slice(1).filter(w => /^[A-Z][a-z]/.test(w) && !STOP.has(w.toLowerCase()));
  const got = [...new Set([...nums, ...names])].slice(0, 2), use = got.length ? got : said.slice(0, 1); // a number in words only when nothing else
  return use.length ? use.join(' · ') : titleCase(fallback || '');
}

// one shot per line, timed by its share of the letters (as the captions), the subject in every shot
export function plan({ lines, title = '', T }) {
  const tot = lines.reduce((t, x) => t + x.length + 4, 0);
  const subj = partOf(title) || (() => { const c = {}; for (const l of lines) { const h = partOf(l); if (h && !GENERIC.has(h.part.id)) c[h.part.id] = (c[h.part.id] || 0) + 1; } const id = Object.keys(c).sort((a, b) => c[b] - c[a])[0]; return id ? { part: PARTS.find(p => p.id === id), word: id } : null; })();
  // the subject's own name for the label of a shot with nothing else to read: "Concorde" from the title, else the word that picked it
  const name = subj ? (title.split(/\s+/).find(w => subj.part.words.includes(stem(w.toLowerCase().replace(/[^a-z]/g, ''))) || subj.part.words.includes(w.toLowerCase().replace(/[^a-z]/g, ''))) || subj.word).replace(/[^\w' -]/g, '') : '';
  let t0 = .15;
  return lines.map((line, i) => {
    // the line's own object: anything it names other than the subject ("crossed the Atlantic": a globe beside the jet)
    const d = (T - .8) * (line.length + 4) / tot, own = partOf(line, subj && subj.part.id), hero = subj ? subj.part : own && own.part;
    const second = own && hero && own.part.id !== hero.id ? own.part : null;
    const noun = hero ? (subj && hero === subj.part ? titleCase(name) : own.word) : (words(line).filter(w => !STOP.has(w) && w.length > 3).sort((a, b) => b.length - a.length)[0] || 'this');
    const shot = { n: i + 1, start: +t0.toFixed(2), end: +(t0 + d).toFixed(2), line, noun, route: hero ? 'hero' : 'card', hero: hero ? hero.kind : null, second: second ? second.kind : null, label: label(line, i === 0 || !second ? noun : own.word) };
    t0 += d; return shot;
  });
}

// the film page: three.js, one group per shot, a camera move per shot, the label as text over the frame; every frame from t alone
export function page({ shots, seconds, w, h, palette = ['#1d3557', '#e63946', '#f1faee', '#a8dadc', '#457b9d'], three }) {
  const P = palette.length >= 3 ? palette : ['#1d3557', '#e63946', '#f1faee'];
  return `<!DOCTYPE html><meta charset="utf-8"><style>html,body{margin:0;overflow:hidden;background:#000}#l{position:absolute;left:6%;right:6%;top:9%;text-align:center;font:800 ${Math.round(Math.min(w, h) * .085)}px/1.1 Arial,Helvetica,sans-serif;color:#fff;text-shadow:0 4px 18px rgba(0,0,0,.55)}</style>
<canvas id="c"></canvas><div id="l"></div>
<script type="module">
import * as THREE from '${pathToFileURL(three).href}';
const W = ${w}, H = ${h}, P = ${JSON.stringify(P)}, SHOTS = ${JSON.stringify(shots)};
const r = new THREE.WebGLRenderer({ canvas: document.getElementById('c'), antialias: true, preserveDrawingBuffer: true }); r.setPixelRatio(1); r.setSize(W, H);
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(40, W / H, .1, 100);
scene.add(new THREE.HemisphereLight(0xffffff, 0x445566, 1.6)); const sun = new THREE.DirectionalLight(0xffffff, 2.2); sun.position.set(4, 7, 5); scene.add(sun);
const mat = (c, o = {}) => new THREE.MeshToonMaterial({ color: new THREE.Color(c), ...o });
const lum = c => { const x = new THREE.Color(c); return .3 * x.r + .59 * x.g + .11 * x.b };
const sorted = [...P].sort((a, b) => lum(a) - lum(b)), dark = sorted[0], light = sorted[sorted.length - 1], mid = sorted[Math.floor(sorted.length / 2)], accent = P[P.length - 1];
const M = (g, c, o) => new THREE.Mesh(g, mat(c, o));
const lathe = (pts, c) => M(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 48), c, { side: THREE.DoubleSide });
const extrude = (pts, depth, c) => { const s = new THREE.Shape(); pts.forEach(([x, y], i) => i ? s.lineTo(x, y) : s.moveTo(x, y)); return M(new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false }), c) };
const at = (m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { m.position.set(x, y, z); m.rotation.set(rx, ry, rz); return m };
// the objects, about two units tall, standing on y = 0
const BUILD = {
  jet() { const g = new THREE.Group(), body = light, wing = mid;
    g.add(at(M(new THREE.CylinderGeometry(.24, .2, 3.6, 32), body), 0, 0, 0, 0, 0, Math.PI / 2));
    g.add(at(M(new THREE.ConeGeometry(.24, 1.3, 32), body), 2.45, -.05, 0, 0, 0, -Math.PI / 2 - .06));
    const dw = extrude([[-1.5, 0], [.9, 0], [-1.6, 1.35]], .05, wing); g.add(at(dw, 0, -.05, .02, Math.PI / 2)); const dw2 = extrude([[-1.5, 0], [.9, 0], [-1.6, -1.35]], .05, wing); g.add(at(dw2, 0, -.05, .02, Math.PI / 2));
    g.add(at(extrude([[-1.75, 0], [-1.05, 0], [-1.85, .95]], .05, accent), 0, .15, -.025));
    for (const z of [-.55, .55]) g.add(at(M(new THREE.BoxGeometry(.9, .14, .2), dark), -.9, -.22, z));
    g.position.y = 1.2; g.rotation.z = .12; return g },
  cup() { const g = new THREE.Group();
    g.add(lathe([[0, 0], [.55, 0], [.62, .05], [.82, 1.15], [.86, 1.2], [.8, 1.2], [.76, 1.12], [.58, .12], [0, .12]], light));
    g.add(at(M(new THREE.CylinderGeometry(.77, .77, .04, 48), '#c89f6a'), 0, 1.06));
    g.add(at(M(new THREE.TorusGeometry(.32, .07, 16, 32, Math.PI * 1.2), light), .82, .62, 0, 0, 0, -Math.PI * .6));
    g.add(at(M(new THREE.CylinderGeometry(1.25, 1.1, .08, 48), mid), 0, -.04)); return g },
  bottle() { return lathe([[0, 0], [.5, 0], [.52, .1], [.52, 1.3], [.22, 1.75], [.18, 2.2], [.2, 2.25], [0, 2.25]], accent) },
  pastry() { const g = new THREE.Group(); g.add(at(M(new THREE.TorusGeometry(.7, .32, 20, 40, Math.PI * 1.15), '#d9a35b'), 0, .35, 0, -Math.PI / 2, 0, Math.PI * .92)); g.add(at(M(new THREE.CylinderGeometry(1.2, 1.2, .06, 40), light), 0, 0)); return g },
  coin() { const g = new THREE.Group(); for (let i = 0; i < 6; i++) g.add(at(M(new THREE.CylinderGeometry(.6, .6, .13, 40), '#e2b93b'), (i % 2) * .05, .07 + i * .14)); g.add(at(M(new THREE.CylinderGeometry(.6, .6, .13, 40), '#f0c94b'), 1.1, .62, 0, Math.PI / 2, 0, .3)); return g },
  house() { const g = new THREE.Group(); g.add(at(M(new THREE.BoxGeometry(1.6, 1.1, 1.4), light), 0, .55)); g.add(at(M(new THREE.ConeGeometry(1.25, .9, 4), accent), 0, 1.55, 0, 0, Math.PI / 4)); g.add(at(M(new THREE.BoxGeometry(.35, .6, .05), dark), 0, .3, .72)); return g },
  car() { const g = new THREE.Group(); g.add(at(M(new THREE.BoxGeometry(2.4, .5, 1.1), accent), 0, .5)); g.add(at(M(new THREE.BoxGeometry(1.3, .45, 1), light), -.1, .97)); for (const x of [-.8, .8]) for (const z of [-.55, .55]) g.add(at(M(new THREE.CylinderGeometry(.3, .3, .2, 24), dark), x, .3, z, Math.PI / 2)); return g },
  phone() { const g = new THREE.Group(); g.add(at(M(new THREE.BoxGeometry(1.05, 2, .12), dark), 0, 1.1)); g.add(at(M(new THREE.PlaneGeometry(.92, 1.8), light), 0, 1.1, .065)); return g },
  bed() { const g = new THREE.Group(); g.add(at(M(new THREE.BoxGeometry(2.4, .35, 1.5), mid), 0, .2)); g.add(at(M(new THREE.BoxGeometry(2.3, .25, 1.4), light), 0, .5)); g.add(at(M(new THREE.BoxGeometry(.5, .18, 1.1), light), -.85, .72)); g.add(at(M(new THREE.BoxGeometry(.12, 1.1, 1.5), dark), -1.2, .55)); return g },
  clock() { const g = new THREE.Group(); g.add(at(M(new THREE.CylinderGeometry(1, 1, .15, 48), light), 0, 1.2, 0, Math.PI / 2)); g.add(at(M(new THREE.TorusGeometry(1, .07, 12, 48), dark), 0, 1.2, .02)); const a = at(M(new THREE.BoxGeometry(.06, .7, .04), dark), 0, 1.2, .1); a.geometry.translate(0, .35, 0); a.name = 'hand'; g.add(a); g.add(at(M(new THREE.BoxGeometry(.08, .5, .04), dark), 0, 1.2, .1, 0, 0, -1.2)); return g },
  globe() { const g = new THREE.Group(); g.add(at(M(new THREE.SphereGeometry(1, 40, 24), mid), 0, 1.2)); g.add(at(new THREE.Mesh(new THREE.SphereGeometry(1.01, 16, 10), new THREE.MeshBasicMaterial({ color: light, wireframe: true })), 0, 1.2)); return g },
  warning() { const g = new THREE.Group(); g.add(at(extrude([[-1, 0], [1, 0], [0, 1.75]], .2, '#e8b931'), 0, .05, -.1)); g.add(at(M(new THREE.BoxGeometry(.16, .7, .06), dark), 0, .85, .13)); g.add(at(M(new THREE.BoxGeometry(.16, .16, .06), dark), 0, .32, .13)); return g },
  chart() { const g = new THREE.Group(); [.5, .9, 1.4, 2].forEach((hh, i) => g.add(at(M(new THREE.BoxGeometry(.4, hh, .4), i === 3 ? accent : light), -.75 + i * .5, hh / 2))); return g },
  book() { const g = new THREE.Group(); g.add(at(M(new THREE.BoxGeometry(1.4, .12, 1.9), accent), 0, .06)); g.add(at(M(new THREE.BoxGeometry(1.32, .25, 1.82), light), 0, .25)); g.add(at(M(new THREE.BoxGeometry(1.4, .1, 1.9), accent), 0, .42)); return g },
  heart() { const s = new THREE.Shape(); s.moveTo(0, .5); s.bezierCurveTo(0, .8, -.6, 1, -.9, .6); s.bezierCurveTo(-1.2, .1, -.4, -.4, 0, -.8); s.bezierCurveTo(.4, -.4, 1.2, .1, .9, .6); s.bezierCurveTo(.6, 1, 0, .8, 0, .5); const m = M(new THREE.ExtrudeGeometry(s, { depth: .35, bevelEnabled: true, bevelSize: .06, bevelThickness: .06 }), '#d94a55'); return at(m, 0, 1.1, -.17) },
  tree() { const g = new THREE.Group(); g.add(at(M(new THREE.CylinderGeometry(.15, .2, .9, 16), '#7a5534'), 0, .45)); g.add(at(M(new THREE.ConeGeometry(.9, 1.6, 24), '#3f8a4f'), 0, 1.6)); return g },
  card() { const g = new THREE.Group(); g.add(at(M(new THREE.BoxGeometry(2.2, .5, 2.2), mid), 0, .25)); return g },
};
const groups = SHOTS.map((s, i) => {
  const g = new THREE.Group(), main = BUILD[s.hero || 'card']();
  g.add(at(M(new THREE.CylinderGeometry(2.6, 2.6, .12, 64), dark), 0, -.07)); // the plinth everything stands on
  if (s.second) { main.position.x -= .9; main.scale.multiplyScalar(.9); const o = BUILD[s.second](); o.scale.multiplyScalar(.6); o.position.x += 1.5; o.position.z += 1.1; g.add(o) }
  g.add(main); g.visible = false; scene.add(g); return g;
});
const L = document.getElementById('l'), bgs = P.filter(c => c !== dark);
const fit = 3.4 / Math.tan(20 * Math.PI / 180) / Math.min(1, W / H) * .95;
window.film = { seconds: ${seconds}, ready: Promise.resolve(), draw(t) {
  let i = 0; for (let k = 0; k < SHOTS.length; k++) if (t >= SHOTS[k].start) i = k;
  const s = SHOTS[i], u = Math.max(0, t - s.start), d = Math.max(.5, s.end - s.start), k = Math.min(1, u / d);
  groups.forEach((g, j) => g.visible = j === i);
  scene.background = new THREE.Color(bgs[i % bgs.length]);
  // one camera move per shot, in turn: a slow orbit, a push in, a rise; always from the front half, so the line's own object (front right) stays in view
  const mv = i % 3, ang = -.55 + (i % 4) * .38 + (mv === 0 ? k * .45 : k * .12), dist = fit * (mv === 1 ? 1.15 - .25 * k : 1), y = mv === 2 ? .6 + 1.6 * k : 1.9;
  cam.position.set(Math.sin(ang) * dist, y, Math.cos(ang) * dist); cam.lookAt(0, -.35, 0); // the object sits in the upper half, clear of the captions
  groups[i].traverse(o => { if (o.name === 'hand') o.rotation.z = -t * 1.5 });
  L.textContent = s.label; r.render(scene, cam);
} };
</script>`;
}

const isMain = (() => { try { return fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url)) } catch { return false } })();
if (isMain) {
  const [cmd, file] = process.argv.slice(2), opt = k => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : undefined };
  if (cmd === 'test') {
    const fail = m => { console.error('FAIL ' + m); process.exit(1) };
    const C = plan({ title: 'Why Concorde stopped flying', T: 24, lines: ['Concorde crossed the Atlantic in three and a half hours.', 'It flew twice as fast as sound.', "But a ticket cost more than a month's pay.", 'In 2000 one crashed near Paris.', 'In 2003 the last one landed for good.'] });
    if (!C.every(s => s.route === 'hero' && s.hero === 'jet')) fail('Concorde: a jet in every shot: ' + JSON.stringify(C.map(s => s.hero)));
    if (C[2].second !== 'coin' || C[3].second !== 'warning') fail('Concorde: the line\'s own object beside it (coins for the ticket, a warning for the crash): ' + C.map(s => s.second));
    if (C[0].label !== 'Atlantic' || C[3].label !== '2000 · Paris' || C[1].noun !== 'Concorde') fail('Concorde: labels and noun: ' + C.map(s => s.label + '/' + s.noun));
    const Lt = plan({ title: 'Oat latte, free pastry before nine', T: 12, lines: ['Our oat latte is made fresh every morning.', 'Come in before nine and get a free pastry.'] });
    if (!Lt.every(s => s.hero === 'cup') || Lt[1].second !== 'pastry') fail('latte: a cup in every shot, a pastry beside it: ' + JSON.stringify(Lt.map(s => [s.hero, s.second])));
    const X = plan({ title: 'The quiet heron', T: 6, lines: ['The heron waits.'] });
    if (X[0].route !== 'card' || X[0].noun !== 'heron') fail('no part fits: an honest card naming the noun: ' + JSON.stringify(X[0]));
    if (Math.abs(C[C.length - 1].end - (24 - .65)) > .01) fail('the shots fill the voice: ' + C[C.length - 1].end);
    if (!/window\.film/.test(page({ shots: C, seconds: 24, w: 1080, h: 1920, three: here }))) fail('the page sets window.film');
    console.log('subject self-test: ok (a jet in every Concorde shot, a cup in every latte shot, the line\'s own object beside it, labels, an honest card when nothing fits)'); process.exit(0);
  }
  if (cmd === 'plan' && file) { const text = fs.readFileSync(file, 'utf8'), lines = text.split(/\n+|(?<=[.!?])\s+/).map(x => x.trim()).filter(Boolean); console.log(JSON.stringify(plan({ lines, title: opt('title') || '', T: +(opt('seconds') || text.split(/\s+/).length / 2.5 + .8) }), null, 2)); process.exit(0) }
  console.log('node scripts/subject.mjs plan <script.txt> --title "..." [--seconds 40]   |   node scripts/subject.mjs test'); process.exit(cmd === '--help' ? 0 : 1);
}
