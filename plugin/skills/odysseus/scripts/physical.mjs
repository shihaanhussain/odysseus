#!/usr/bin/env node
// Real measured values for a 3D shot, so a material or a lamp is set from a number, not a guess.
//   node scripts/physical.mjs mat "<words>"       base colour (linear), metalness, roughness, index of refraction, transmission
//   node scripts/physical.mjs light "<words>"     colour temperature (K), output (lumens or lux) and kind of a real light source
//   node scripts/physical.mjs camera "<words>"    a real camera body's sensor size (fetched when asked; online)
//   node scripts/physical.mjs refresh             rebuild data/physical.json from the source (online)
// Data: Physically Based (physicallybased.info, by Anton Palmqvist and contributors), CC0; materials and lights are bundled
// in data/physical.json (about 14 KB). Colours are linear (Blender's Base Color and three.js's color in linear), not sRGB.
import './oops.js'; // plain-English errors
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FILE = fileURLToPath(new URL('../data/physical.json', import.meta.url)), API = 'https://api.physicallybased.info/v2/';
const get = async k => { const r = await fetch(API + k, { headers: { 'user-agent': 'odysseus-physical/1.0 (open-source film tool)' }, signal: AbortSignal.timeout(30000) }); if (!r.ok) throw Error(`physicallybased.info answered ${r.status}`); const j = await r.json(); return j.data || j; };
const lin = c => { const x = [].concat(c || []).find(v => v.colorSpace === 'srgb-linear'); return x && (Array.isArray(x.color) ? x.color : String(x.color).split(/\s+/).map(Number)); };
const one = v => Array.isArray(v) ? v[0] : v;
const find = (list, words) => { const W = String(words).toLowerCase().split(/\s+/).filter(Boolean); return list.map(x => [W.filter(w => `${x.name} ${x.category || ''}`.toLowerCase().includes(w)).length, x]).filter(([s]) => s === W.length).map(([, x]) => x); };
const [cmd, ...rest] = process.argv.slice(2), words = rest.join(' ');

if (cmd === 'refresh') {
  const [m, l] = await Promise.all([get('materials'), get('lightsources')]);
  const out = { source: 'physicallybased.info (CC0 1.0)', updated: new Date().toISOString().slice(0, 10), colour: 'srgb-linear',
    materials: m.map(x => ({ name: x.name, category: [].concat(x.category || [])[0] || '', color: lin(x.color), metalness: x.metalness, roughness: x.roughness, ior: x.ior, ...(x.transmission ? { transmission: x.transmission } : {}) })),
    lights: l.map(x => ({ name: x.name, category: [].concat(x.category || [])[0] || '', type: one(x.type), unit: one(x.unit), variants: (x.variants || []).map(v => ({ ...(v.format ? { format: v.format } : {}), kelvin: v.temperature, output: v.intensity })) })) };
  fs.writeFileSync(FILE, JSON.stringify(out) + '\n'); console.log(`${out.materials.length} materials and ${out.lights.length} lights written to ${FILE}.`); process.exit(0);
}
const D = JSON.parse(fs.readFileSync(FILE, 'utf8')), f3 = c => c ? c.map(v => (+v).toFixed(3)).join(', ') : '-';
if (cmd === 'mat' && words) {
  const hits = find(D.materials, words); if (!hits.length) { console.log(`No material matches "${words}". Some there: ${D.materials.slice(0, 12).map(x => x.name).join(', ')}...`); process.exit(1); }
  for (const x of hits.slice(0, 8)) console.log(`${x.name}${x.category ? ` (${x.category})` : ''}\n  base colour (linear) ${f3(x.color)}  metalness ${x.metalness ?? '-'}  roughness ${x.roughness ?? '-'}  IOR ${x.ior ?? '-'}${x.transmission ? '  transmission ' + x.transmission : ''}`);
  console.log('\nBlender: Principled BSDF Base Color takes these linear values as typed; roughness is a starting point, scuffs raise it.'); process.exit(0);
}
if (cmd === 'light' && words) {
  const hits = find(D.lights, words); if (!hits.length) { console.log(`No light matches "${words}". Some there: ${D.lights.slice(0, 12).map(x => x.name).join(', ')}...`); process.exit(1); }
  for (const x of hits.slice(0, 8)) console.log(`${x.name} (${[x.category, x.type].filter(Boolean).join(', ')})\n  ${x.variants.map(v => `${v.format ? v.format + ': ' : ''}${[].concat(v.kelvin || []).join('-')} K${v.output ? ', ' + [].concat(v.output).join('-') + ' ' + (x.unit || '') : ''}`).join('\n  ')}`);
  console.log('\nBlender: set the lamp colour by Blackbody at these kelvin; three.js: convert kelvin to a colour, then exposure, not the lamp, sets brightness.'); process.exit(0);
}
if (cmd === 'camera' && words) {
  const hits = find((await get('cameras')).map(c => ({ ...c, name: `${c.make || ''} ${c.model || c.name || ''}`.trim() })), words); if (!hits.length) { console.log(`No camera matches "${words}".`); process.exit(1); }
  for (const x of hits.slice(0, 8)) console.log(`${x.name}\n  ${[].concat(x.sensorSize || []).map(s => `${s.format ? s.format + ': ' : ''}sensor ${[].concat(s.size || []).join(' x ')} mm${s.focalLength ? ', lens ' + [].concat(s.focalLength).join('/') + ' mm' : ''}`).join('\n  ') || 'see physicallybased.info'}`);
  console.log('\nBlender: Camera > Sensor Fit to the sensor width, so a lens in mm frames like the real camera.'); process.exit(0);
}
console.log('node scripts/physical.mjs mat "<words>" | light "<words>" | camera "<words>" | refresh');
process.exit(1);
