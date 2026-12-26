#!/usr/bin/env node
import './oops.js'; // plain-English errors
// Motion design that is directed, not a slideshow: joins that carry something from shot to shot, film directions that do not
// repeat, light set-ups with their angles, ready Remotion looks, and how a finished film really moves. Free, offline, no AI.
//   node scripts/motionkit.mjs deal [--for software] [--tone calm]      three directions to choose from, not the ones dealt lately
//   node scripts/motionkit.mjs find joins|directions|lights "<words>" [--limit 6]
//   node scripts/motionkit.mjs show <id>                                one in full; a light also as positions for Blender and three.js
//   node scripts/motionkit.mjs palette "#e8452c"                        Sanzo Wada colour combinations nearest to a colour
//   node scripts/motionkit.mjs looks                                    12 finished Remotion looks and 21 moves, and how to use one
//   node scripts/motionkit.mjs check <board script>                     its CUT: lines: how many joins carry something (exit 2: a slideshow)
//   node scripts/motionkit.mjs measure <film> [--holds 2-3.5,9-10]      joins, stillness and cuts on motion, measured (exit 2: mostly still)
//   node scripts/motionkit.mjs test
// The library and the measuring tools are Unparalleled Motion Design (MIT, vendor/motion-kit). See guides/motion-design.md.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { BRAIN } from './brain-store.js';
import { isMain } from './livefilm.js';

const KIT = fileURLToPath(new URL('../vendor/motion-kit/', import.meta.url));
class Refuse extends Error { }
const fail = m => { throw new Refuse(m) };
const load = f => { const p = path.join(KIT, f); if (!fs.existsSync(p)) fail('vendor/motion-kit is not in this copy of Odysseus: update it (node scripts/update.mjs)'); return JSON.parse(fs.readFileSync(p, 'utf8')) };
const LIB = { joins: () => load('library/joins.json').joins, directions: () => load('library/directions.json').directions, lights: () => load('library/lights.json').lights };
const words = t => String(t).toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || [];

export function find(kind, query, limit = 6) {
  if (!Object.hasOwn(LIB, kind)) fail('find what? joins, directions or lights'); const q = [...new Set(words(query))]; if (!q.length) fail('say what you need in a few words, such as "calm glass product"');
  return LIB[kind]().map(e => { const name = words(e.name + ' ' + e.id), all = words(JSON.stringify(e)); return [e, q.reduce((n, w) => { const stem = w.replace(/(ing|ed|s)$/, ''), hit = l => l.some(x => x.startsWith(stem)); return n + (hit(name) ? 3 : hit(all) ? 1 : 0) }, 0)] }).filter(x => x[1]).sort((a, b) => b[1] - a[1]).slice(0, limit).map(x => x[0]);
}
export function one(id) { for (const k in LIB) { const e = LIB[k]().find(x => x.id === id); if (e) return { kind: k, ...e } } fail(`nothing is called "${id}". Look it up: node scripts/motionkit.mjs find joins "<words>"`) }
// angle round the subject (0 at the camera, 90 to camera left), height angle and distance, as x, y, z round a subject at 0,0,0
export function place(l) {
  const a = l.az * Math.PI / 180, e = l.el * Math.PI / 180, flat = Math.cos(e) * l.dist, r = n => Math.round(n * 100) / 100 + 0;
  const left = Math.sin(a) * flat, toCam = Math.cos(a) * flat, up = Math.sin(e) * l.dist;
  return { three: [r(-left), r(up), r(toCam)], blender: [r(-left), r(-toCam), r(up)] };
}
export function deal({ fits, tone, seen = [], pick = Math.random } = {}) {
  const all = LIB.directions(), kinds = [...new Set(all.flatMap(d => d.fits))].sort(), tones = [...new Set(all.flatMap(d => d.tones))].sort();
  if (fits && !kinds.includes(fits)) fail(`--for is one of: ${kinds.join(', ')}`); if (tone && !tones.includes(tone)) fail(`--tone is one of: ${tones.join(', ')}`);
  const ok = all.filter(d => (!fits || d.fits.includes(fits)) && (!tone || d.tones.includes(tone))); if (!ok.length) fail('no direction fits both: leave one of them out');
  // the ones dealt longest ago come back first when the fresh ones run out
  const fresh = ok.filter(d => !seen.includes(d.id)), rest = seen.map(id => ok.find(d => d.id === id)).filter(Boolean), out = [];
  while (out.length < 3 && (fresh.length || rest.length)) out.push(fresh.length ? fresh.splice(Math.floor(pick() * fresh.length), 1)[0] : rest.shift());
  return out;
}
const hexOf = h => { const m = /^#?([0-9a-f]{6})$/i.exec(h || ''); if (!m) fail('give one colour as six letters and numbers, such as "#e8452c"'); return [0, 2, 4].map(i => parseInt(m[1].slice(i, i + 2), 16)) };
// OKLab, so "near" is near to the eye
const lab = c => { const [r, g, b] = c.map(v => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b); return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s] };
export function palette(hex, limit = 6) {
  const w = load('palettes/wada.json'), at = lab(hexOf(hex)), far = w.colors.map(c => Math.hypot(...lab(hexOf(c.hex)).map((v, i) => v - at[i])));
  return w.combinations.map((c, i) => ({ n: i + 1, off: Math.min(...c.map(k => far[k])), colors: c.map(k => w.colors[k]) })).sort((a, b) => a.off - b.off || b.colors.length - a.colors.length).slice(0, limit);
}

// ---- the joins a plan writes down
const PLAIN = /\b(hard cut|straight cut|cut|fade|cross-?fade|dissolve|dip|slide|wipe|push|swipe|flip)\b/i;
const CARRIES = /\b(match(es|ed)?|morph|carr(y|ies|ied)|hand-?off|whip|object wipe|passes the lens|mask|portal|through|same (shape|move|direction|pose|object)|on (the )?(action|motion|move)|j-?cut|l-?cut|sound bridge|speed ramp|rack focus|focus pull|becomes|turns into)\b/i;
const STOCK = /\b(fade|cross-?fade|dissolve|slide|wipe|push|swipe|flip)\b/i;
export function plan(text) {
  const names = LIB.joins().flatMap(j => [j.id, j.name.toLowerCase()]).filter(n => !/^(fade|wipe)$/.test(n));
  const cuts = [...text.replace(/\r/g, '').matchAll(/\b(?:CUT|JOIN|TRANSITION):[ \t]*([^\n]*)/g)].map(m => m[1].trim()).filter(c => c && !/^(none|end|-+)\.?$/i.test(c));
  if (!cuts.length) fail('no "CUT:" lines in that file: write how every shot hands over to the next (guides/storyboard.md, Step 2)');
  const kind = c => { const l = c.toLowerCase(); return CARRIES.test(l) || names.some(n => l.includes(n)) ? 'carried' : STOCK.test(l) ? 'stock' : PLAIN.test(l) ? 'cut' : 'other' };
  const kinds = cuts.map(kind), count = k => kinds.filter(x => x === k).length, r = { joins: cuts.length, carried: count('carried'), cut: count('cut'), stock: count('stock'), other: count('other') };
  // a film may be all straight cuts; what reads as a slideshow is stock effects at most joins with nothing carried
  return { ...r, slideshow: r.joins >= 3 && !r.carried && r.stock / r.joins > 0.6 };
}

// ---- a finished film
export async function measure(film, holds = []) {
  if (!film || !fs.existsSync(film)) fail('No file ' + (film || '(missing)'));
  const pulses = await import(new URL('../vendor/motion-kit/tools/motion-pulses.mjs', import.meta.url)), joins = await import(new URL('../vendor/motion-kit/tools/join-profile.mjs', import.meta.url));
  const [m, j] = await Promise.all([pulses.motionPulses({ input: path.resolve(film), holds }), joins.joinProfile({ input: path.resolve(film) })]);
  return { m, j, still: pulses.motionFindings(m, '').length > 0 };
}
const pc = x => x === null ? 'nothing to measure' : Math.round(x * 100) + '%';
function report({ m, j, still }) {
  const soft = j.joins.filter(x => x.kind === 'soft'), L = [`${m.duration.toFixed(1)} s, ${j.summary.cuts} hard cuts, ${soft.length} soft joins${soft.length ? ' (at ' + soft.slice(0, 8).map(x => x.start.toFixed(1)).join(', ') + ' s)' : ''}`,
  `Nothing moves in ${pc(m.undeclaredStillShare)} of the frames${m.stillRuns.length ? '. Longest: ' + m.stillRuns.slice(0, 3).map(r => `${r.start} to ${r.end} s`).join(', ') : ''}`,
  `A slow drift, too small to see frame by frame, in ${pc(m.driftShare)}`];
  if (m.cuts.count) L.push(`Cuts made while both shots move: ${pc(m.cuts.onMotion)}. Of those, the move goes the same way: ${pc(m.cuts.sameDirection)}; the exit speeds up: ${pc(m.cuts.exitsSpeedUp)}; the entrance slows down: ${pc(m.cuts.entrancesSlow)}`);
  L.push(still ? 'MOSTLY STILL: give held pictures one slow move in the direction they leave, or name the holds you mean with --holds.' : 'Stillness is in range (20% or less, holds you named left out).', 'Numbers say where to look. Watch those seconds before changing anything.');
  return L.join('\n');
}

const STYLES = { organza: 'sheer veils in back light', 'cloud-sculpture': 'a cloud in the shape of a chair', suminagashi: 'marbled ink taken by paper', 'golden-angle': 'a bloom opening in golden-angle order', herbarium: 'a botanical plate that engraves itself', monolith: 'a mirror slab that holds another sky', 'droste-salon': 'a gallery inside its own painting', maison: 'blind emboss, hot foil, a blind\'s shadow', 'liquid-gold': 'molten gold from drop to ring to crown', 'bauhaus-stage': 'geometric dancers under three spots', 'cut-up-couture': 'a fashion teaser cut on the beat', wunderkammer: 'a gilded cabinet of curiosities' };
function looks() {
  const L = Object.entries(STYLES).map(([k, v]) => `${k}: ${v}`), rec = fs.readdirSync(path.join(KIT, 'library', 'recipes')).filter(f => /\.tsx$/.test(f) && f !== 'kit.tsx').map(f => f.slice(0, -4));
  return `Looks (each takes its words and colours as props):\n${L.join('\n')}\n\nMoves: ${rec.join(', ')}\n\nTo use one: copy its .tsx from ${path.join(KIT, 'library')} (styles/<name>/ or recipes/) into the Remotion project's src/ together with recipes/kit.tsx and recipes/shader.tsx. droste-salon and the studio move also need three, @react-three/fiber and @remotion/three. Change the words, the colours and the subject: a look used as it came is somebody else's film.`;
}

async function test() {
  const os = await import('node:os'); let n = 0; const is = (ok, m) => { if (!ok) throw new Error('self-test: ' + m); n++ }, refuses = (f, rx, m) => { try { f() } catch (e) { return is(e instanceof Refuse && rx.test(e.message), m + ': ' + e.message) } is(false, m + ': was not refused') };
  is(LIB.joins().length === 66 && LIB.directions().length === 25 && LIB.lights().length === 21, 'the whole library');
  is(LIB.directions().every(d => d.joins.every(j => LIB.joins().some(x => x.id === j))), 'every join a direction names is there');
  is(find('joins', 'ink spreading')[0].id === 'ink-bleed', 'finds ink'); is(find('lights', 'glass bottle').some(l => /glass/.test(l.id)), 'finds a light for glass'); is(!find('joins', 'zzzqqq').length, 'finds nothing for nonsense'); refuses(() => find('fonts', 'a b'), /joins, directions or lights/, 'an unknown shelf');
  const p = place({ az: 90, el: 0, dist: 3 }); is(p.three.join() === '-3,0,0' && p.blender.join() === '-3,0,0', 'camera left is minus x'); const q = place({ az: 0, el: 90, dist: 2 }); is(q.three.join() === '0,2,0' && q.blender.join() === '0,0,2', 'above is up in both'); is(place({ az: 0, el: 0, dist: 3 }).blender.join() === '0,-3,0', 'at the camera');
  const first = deal({ pick: () => 0 }), again = deal({ seen: first.map(d => d.id), pick: () => 0 }); is(first.length === 3 && !again.some(d => first.includes(d) || first.some(x => x.id === d.id)), 'the second deal is new');
  const ids = LIB.directions().map(d => d.id), old = deal({ seen: ids }); is(old.map(d => d.id).join() === ids.slice(0, 3).join(), 'when all were dealt, the oldest come back'); refuses(() => deal({ fits: 'soup' }), /is one of/, 'an unknown kind');
  is(palette('#ebd3a2', 1)[0].off < 1e-6, 'a Wada colour finds its own combination'); refuses(() => palette('red'), /six letters/, 'a colour by name');
  is(plan('CUT: fade\nCUT: slide left\nCUT: dissolve to 04\n').slideshow, 'stock effects only is a slideshow'); is(!plan('CUT: hard cut to 02\nCUT: hard cut to 03\nCUT: hard cut to 04\n').slideshow, 'straight cuts are fine'); is(plan('CUT: fade\nTEXT: none  CUT: match cut on the moon\r\nCUT: Numeral carry\nCUT: none').carried === 2, 'carried joins are counted'); refuses(() => plan('SEE: a cat'), /no "CUT:" lines/, 'a plan with no joins');
  if (spawnSync('ffmpeg', ['-version']).error) { console.log(`motionkit self-test: ${n} passed (no ffmpeg here, so no film was measured)`); return }
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "motion kit 'q' "));
  try {
    const make = (name, graph) => { const f = path.join(d, name), r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', graph, '-pix_fmt', 'yuv420p', f], { encoding: 'utf8' }); if (r.status) throw new Error(r.stderr); return f };
    const a = await measure(make('still.mp4', 'testsrc2=s=320x180:r=30:d=0.034,loop=239:1,trim=duration=8')); is(a.still && a.m.undeclaredStillShare > 0.9 && a.j.summary.cuts === 0, 'a frozen film is called still');
    const b = await measure(make('move.mp4', "testsrc2=s=960x180:r=30:d=7,crop=320:180:'60*t':0")); is(!b.still && b.m.undeclaredStillShare < 0.1, 'a moving film is not');
    const c = await measure(make('cut.mp4', "color=c=0x202020:s=320x180:r=30:d=2[x];testsrc2=s=320x180:r=30:d=2[y];[x][y]concat")); is(c.j.summary.cuts === 1 && Math.abs(c.j.joins[0].start - 2) < 0.05, 'a hard cut is found where it is');
  } finally { fs.rmSync(d, { recursive: true, force: true }) }
  console.log(`motionkit self-test: ${n} passed`);
}

const [cmd, ...args] = process.argv.slice(2), opt = {}, pos = [];
if (isMain(process.argv[1], import.meta.url)) try {
  {
    for (let i = 0; i < args.length; i++) { const m = /^--([a-z]+)$/.exec(args[i]); if (!m) { pos.push(args[i]); continue } if (!['for', 'tone', 'limit', 'holds'].includes(m[1])) fail(`there is no --${m[1]} here`); if (args[i + 1] === undefined) fail(`--${m[1]} needs a value`); opt[m[1]] = args[++i] }
    const limit = opt.limit === undefined ? 6 : +opt.limit; if (!(Number.isInteger(limit) && limit > 0 && limit <= 70)) fail('--limit must be a whole number from 1 to 70');
    if (cmd === 'find') { const l = find(pos[0], pos.slice(1).join(' '), limit); console.log(l.length ? l.map(e => `${e.id}: ${e.idea || e.how || e.says}${e.payoff ? ` Payoff: ${e.payoff}.` : ''}`).join('\n') + `\nIn full: node scripts/motionkit.mjs show ${l[0].id}` : 'Nothing fits those words. Try the material, the mood or what the product does.') }
    else if (cmd === 'show') { const { kind, _note, tier, seenIn, ...e } = one(pos[0]); for (const [k, v] of Object.entries(e)) if (v !== null && k !== 'lights') console.log(`${k}: ${Array.isArray(v) ? v.join(', ') : typeof v === 'object' ? JSON.stringify(v) : v}`); for (const l of e.lights || []) { const p = place(l); console.log(`${l.role}: ${l.shape || 'soft'}, size ${l.size}, power ${l.power}${l.kelvin ? `, ${l.kelvin} K` : ''}. three.js ${p.three.join(', ')} | Blender ${p.blender.join(', ')} (subject at 0, 0, 0, camera in front)`) } if (e.recipe) console.log(`code: ${path.join(KIT, 'library', e.recipe)}`) }
    else if (cmd === 'deal') { const f = path.join(BRAIN, 'motionkit-dealt.json'); let seen = []; try { seen = JSON.parse(fs.readFileSync(f, 'utf8')).filter(x => typeof x === 'string') } catch { } const l = deal({ fits: opt.for, tone: opt.tone, seen }), ids = l.map(d => d.id); fs.mkdirSync(BRAIN, { recursive: true }); fs.writeFileSync(f, JSON.stringify([...seen.filter(x => !ids.includes(x)), ...ids].slice(-25))); console.log(l.map((d, i) => `${i + 1}. ${d.name} (${d.id})\n   ${d.idea}\n   Its risk: ${d.risk}\n   Instead of: ${d.disagrees}`).join('\n') + '\nThe maker picks one, or none. Then: node scripts/motionkit.mjs show <id>') }
    else if (cmd === 'palette') console.log(palette(pos[0], limit).map(c => `Wada ${c.n}: ${c.colors.map(x => `${x.name} ${x.hex}`).join(', ')}`).join('\n') + '\nPrinted colours turned into screen colours: check the contrast of any words. Credit Sanzo Wada when one is used.');
    else if (cmd === 'looks') console.log(looks());
    else if (cmd === 'check') { if (!pos[0] || !fs.existsSync(pos[0])) fail('No file ' + (pos[0] || '(missing)')); const r = plan(fs.readFileSync(pos[0], 'utf8')); console.log(`${r.joins} joins: ${r.carried} carry something across, ${r.cut} straight cuts, ${r.stock} stock effects${r.other ? `, ${r.other} not understood` : ''}.`); if (r.slideshow) { console.log('This will read as a slideshow: give one or two joins something to carry (node scripts/motionkit.mjs find joins "<the product\'s own movement>") and make the rest straight cuts.'); process.exitCode = 2 } else console.log(r.carried ? 'Good. One or two signature joins are enough; the rest can be cuts.' : 'Fine as it is. One carried join at the turn of the story would lift it.') }
    else if (cmd === 'measure') { const holds = (opt.holds || '').split(',').filter(Boolean).map(s => { const [a, b] = s.split('-').map(Number); if (!(b > a)) fail('--holds is a list such as 2-3.5,9-10'); return { start: a, end: b } }), r = await measure(pos[0], holds); console.log(report(r)); if (r.still) process.exitCode = 2 }
    else if (cmd === 'test') await test();
    else fail('Use: deal, find, show, palette, looks, check, measure or test (the lines at the top of this script)');
  }
} catch (e) { if (!(e instanceof Refuse)) throw e; console.error('Not done: ' + e.message); process.exitCode = 1 }
