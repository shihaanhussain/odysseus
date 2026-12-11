#!/usr/bin/env node
// Real streets and buildings from OpenStreetMap: one Overpass query around a point, then a styled street-map poster plate
// (an SVG backdrop for a map shot) or a set of extruded building blocks (an OBJ for a Blender or three.js set).
//   node scripts/osm.mjs fetch <lat>,<lon> [--m 800] [--out <folder>]
//        one query to the Overpass API for roads, buildings (with height and building:levels), water, parks, grass, forest
//        and railways within --m metres (50 to 3000); writes <out>/osm.json (default folder: osm) with the credit line.
//        ODYSSEUS_OSM_FIXTURE=<file> reads that saved Overpass answer instead of the network (tests, offline work).
//   node scripts/osm.mjs plate <folder> [--look ink|paper|night|blueprint] [--size 1080x1920] [--png yes]
//        <folder>/plate.svg: water, parks, buildings, roads by class (motorway thickest, footway thinnest), railways dashed,
//        cropped to the frame so it is always filled. --png yes also writes plate.png through Chrome or Edge (browser.mjs).
//   node scripts/osm.mjs blocks <folder> [--default-levels 3]
//        <folder>/blocks.obj in metres, Y up (X east, -Z north): one prism per building (height tag, else levels x 3 m,
//        else --default-levels x 3 m), a flat ground and road ribbons.
//   node scripts/osm.mjs test   self-check (no network)
// Map data © OpenStreetMap contributors, ODbL 1.0: the credit goes on screen or in the description of anything made with it.
// Errors are one line: exit 1 for a wrong command, 2 for a refused one (a radius too big for the shared server).
// Built from (ideas only, our own code): marceloprates/prettymaps (AGPL-3.0: ideas only, no code) for the poster plate made of
// layered map features in a chosen palette; jonwheatley/pixel-path for buildings standing along a route; nem0/lumixengine_maps
// (MIT) and jstrait/city-tour (MIT) for turning OSM footprints and streets into a 3D city; narmi924/likeness (MIT) and
// PhiloLabs/fable51-worlds (MIT) for real-place sets built from open map data.
import './oops.js'; // plain-English errors
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const SOURCE = '© OpenStreetMap contributors, ODbL 1.0: credit this on screen or in the description';
export const CREDIT = '© OpenStreetMap contributors';
const OVERPASS = 'https://overpass-api.de/api/interpreter', MAX_M = 3000;
export class Use extends Error { constructor(m, code = 1) { super(m); this.code = code } }

export const PALETTES = {
  ink: { bg: '#f4efe4', water: '#c9d6d3', park: '#dfe3cf', building: '#2b2b2b', road: '#1a1a1a', rail: '#1a1a1a', text: '#1a1a1a', accent: '#c8402a', grid: '#e2dacb' },
  paper: { bg: '#efe2c8', water: '#a9c3c0', park: '#c9cf9e', building: '#b5543a', road: '#4a3b2a', rail: '#4a3b2a', text: '#4a3b2a', accent: '#b5543a', grid: '#e0d0ae' },
  night: { bg: '#0d1321', water: '#1b2a41', park: '#152a22', building: '#2a3550', road: '#f2c14e', rail: '#8a93a6', text: '#e8e4d8', accent: '#f2c14e', grid: '#18223a' },
  blueprint: { bg: '#1f4e8c', water: '#2a5d9e', park: '#245694', building: '#a9c4e8', road: '#ffffff', rail: '#dbe7f7', text: '#ffffff', accent: '#ffffff', grid: '#2b5a98' },
};
export const look = l => { const p = PALETTES[l || 'ink']; if (!p) throw new Use(`--look ${l} is not a look: ink, paper, night, blueprint`); return p };
// road classes, thickest first, with a real-world width in metres (drawn a little thinner than life)
export const ROADS = [['motorway', 20], ['trunk', 17], ['primary', 14], ['secondary', 11], ['tertiary', 9], ['residential', 6], ['service', 3.5], ['footway', 1.8]];
const ROAD_OF = { motorway: 'motorway', trunk: 'trunk', primary: 'primary', secondary: 'secondary', tertiary: 'tertiary', residential: 'residential', unclassified: 'residential', living_street: 'residential', road: 'residential', service: 'service', footway: 'footway', path: 'footway', cycleway: 'footway', pedestrian: 'footway', steps: 'footway', track: 'footway', bridleway: 'footway', corridor: 'footway' };
export const roadClass = h => ROAD_OF[String(h || '').replace(/_link$/, '')] || null;
const RAILS = /^(rail|light_rail|subway|tram|narrow_gauge|monorail|funicular)$/;

export function parseLatLon(s) {
  const m = /^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/.exec(String(s || '')), lat = m && +m[1], lon = m && +m[2];
  if (!m || Math.abs(lat) > 90 || Math.abs(lon) > 180) throw new Use('give the centre as lat,lon, like 51.5074,-0.1278');
  return { lat, lon };
}
export const parseSize = s => { const m = /^(\d+)x(\d+)$/.exec(String(s)); if (!m || +m[1] < 16 || +m[2] < 16 || +m[1] > 8192 || +m[2] > 8192) throw new Use(`--size ${s} is not a size: width x height in pixels, like 1080x1920`); return [+m[1], +m[2]] };

export function buildQuery(lat, lon, m) {
  const a = `(around:${m},${lat},${lon})`, both = f => `way${f}${a};relation${f}${a};`;
  return `[out:json][timeout:60];(way["highway"]${a};${both('["building"]')}${both('["natural"="water"]')}${both('["waterway"="riverbank"]')}${both('["leisure"="park"]')}${both('["landuse"~"^(grass|forest)$"]')}way["railway"~"${RAILS.source}"]${a};);out body;>;out skel qt;`;
}

// what a way or relation is: water, park, building, road (with its class) or rail
export function kind(t = {}) {
  if (t.natural === 'water' || t.waterway === 'riverbank') return ['water'];
  if (t.leisure === 'park' || t.landuse === 'grass' || t.landuse === 'forest') return ['park', t.landuse === 'forest' ? 'forest' : 'park'];
  if (t.building) return ['building'];
  if (t.highway && roadClass(t.highway)) return ['road', roadClass(t.highway)];
  if (t.railway && RAILS.test(t.railway)) return ['rail'];
  return [null];
}

// equirectangular around the centre, in metres: [east, south] (south so SVG y and OBJ z both point down the map)
export const project = (lat0, lon0) => { const k = Math.PI / 180 * 6371008.8, c = Math.cos(lat0 * Math.PI / 180); return (lat, lon) => [(lon - lon0) * k * c, -(lat - lat0) * k] };

// height in metres: the height tag (m or ft), else levels x 3, else the default levels x 3
export function heightOf(t = {}, defLevels = 3) {
  const h = /^\s*(\d+(?:\.\d+)?)\s*(m|ft|')?\s*$/.exec(String(t.height || '').replace(',', '.'));
  if (h && +h[1] > 0) return +(+h[1] * (h[2] === 'ft' || h[2] === "'" ? 0.3048 : 1)).toFixed(2);
  const l = parseFloat(t['building:levels']); if (l > 0) return l * 3;
  return defLevels * 3;
}

// joins way pieces (lists of node ids) into closed rings, as multipolygon members come
export function rings(pieces) {
  const left = pieces.filter(p => p.length > 1).map(p => [...p]), out = [];
  while (left.length) {
    let r = left.shift();
    for (let grew = true; grew && r[0] !== r[r.length - 1];) {
      grew = false;
      for (let i = 0; i < left.length; i++) {
        const p = left[i], end = r[r.length - 1];
        if (p[0] === end) r = r.concat(p.slice(1)); else if (p[p.length - 1] === end) r = r.concat([...p].reverse().slice(1));
        else if (p[p.length - 1] === r[0]) r = p.concat(r.slice(1)); else if (p[0] === r[0]) r = [...p].reverse().concat(r.slice(1)); else continue;
        left.splice(i, 1); grew = true; break;
      }
    }
    if (r.length > 3 && r[0] === r[r.length - 1]) out.push(r);
  }
  return out;
}

// the features of an Overpass answer, projected to metres: { water, park, building, road, rail } of { id, tags, sub, lines | rings }
export function features(data) {
  const els = data.elements || [], nodes = new Map(), ways = new Map();
  for (const e of els) if (e.type === 'node') nodes.set(e.id, e); else if (e.type === 'way') ways.set(e.id, e);
  let c = data.centre;
  if (!c) { const ns = [...nodes.values()]; if (!ns.length) throw new Use('osm.json has no map points: fetch again with a bigger --m'); const lo = k => Math.min(...ns.map(n => n[k])), hi = k => Math.max(...ns.map(n => n[k])); c = { lat: (lo('lat') + hi('lat')) / 2, lon: (lo('lon') + hi('lon')) / 2 } }
  const P = project(c.lat, c.lon), pts = ids => ids.map(i => nodes.get(i)).filter(Boolean).map(n => P(n.lat, n.lon));
  const out = { centre: c, radius: data.radius || 800, water: [], park: [], building: [], road: [], rail: [] };
  for (const e of els) {
    if (e.type === 'node' || !e.tags) continue;
    const [k, sub] = kind(e.tags); if (!k) continue;
    if (e.type === 'way') {
      const closed = e.nodes.length > 3 && e.nodes[0] === e.nodes[e.nodes.length - 1], p = pts(e.nodes);
      if (k === 'road' || k === 'rail') { if (p.length > 1) out[k].push({ id: e.id, tags: e.tags, sub, line: p }) }
      else if (closed && p.length > 3) out[k].push({ id: e.id, tags: e.tags, sub, rings: [p], outer: 1 });
    } else if (e.type === 'relation' && k !== 'road' && k !== 'rail') {
      const role = r => rings((e.members || []).filter(m => m.type === 'way' && (m.role || 'outer') === r && ways.has(m.ref)).map(m => ways.get(m.ref).nodes));
      const o = role('outer'), i = role('inner'); if (o.length) out[k].push({ id: e.id, tags: e.tags, sub, rings: [...o, ...i].map(pts), outer: o.length });
    }
  }
  return out;
}

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const r1 = v => Math.round(v * 10) / 10;

// the poster plate: the frame is the largest rectangle of the asked aspect inside the fetched circle, so it is always filled
export function plateSvg(data, { look: l = 'ink', size = [1080, 1920] } = {}) {
  const C = look(l), [W, H] = size, F = features(data), half = F.radius * 0.98 * W / Math.hypot(W, H), s = (W / 2) / half;
  const X = ([e, so]) => `${r1(W / 2 + e * s)},${r1(H / 2 + so * s)}`, ring = r => 'M' + r.map(X).join('L') + 'Z', line = p => 'M' + p.map(X).join('L');
  const area = (cls, list, fill) => list.map(f => `<path class="${cls}" d="${f.rings.map(ring).join('')}" fill="${fill}" fill-rule="evenodd"/>`).join('\n');
  const roads = ROADS.slice().reverse().map(([cls, m]) => { const ws = F.road.filter(r => r.sub === cls); return ws.length ? `<path class="road ${cls}" d="${ws.map(r => line(r.line)).join('')}" fill="none" stroke="${C.road}" stroke-width="${r1(Math.max(0.6, m * s * 0.7))}" stroke-linecap="round" stroke-linejoin="round"/>` : '' }).filter(Boolean).join('\n');
  const rw = r1(Math.max(1, 2.5 * s * 0.7)), rail = F.rail.length ? `<path class="rail" d="${F.rail.map(r => line(r.line)).join('')}" fill="none" stroke="${C.rail}" stroke-width="${rw}" stroke-dasharray="${r1(rw * 4)} ${r1(rw * 3)}"/>` : '';
  const fs_ = Math.max(10, Math.round(Math.min(W, H) * 0.018));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<!-- Map data ${esc(SOURCE)}. Centre ${F.centre.lat},${F.centre.lon}, radius ${F.radius} m, look ${l}. Made by osm.mjs. -->
<rect width="${W}" height="${H}" fill="${C.bg}"/>
${area('park', F.park.filter(p => p.sub !== 'forest'), C.park)}
${area('park forest', F.park.filter(p => p.sub === 'forest'), C.park)}
${area('water', F.water, C.water)}
${roads}
${rail}
${area('building', F.building, C.building)}
<text x="${W - fs_}" y="${H - fs_}" text-anchor="end" font-family="Helvetica, Arial, sans-serif" font-size="${fs_}" fill="${C.text}" opacity="0.75">${CREDIT}</text>
</svg>
`;
}

// the block set: OBJ in metres, Y up, X east, Z south (so -Z is north); faces wound so normals point out and up
export function blocksObj(data, { defaultLevels = 3 } = {}) {
  const F = features(data), R = F.radius, v = [], o = [`# OSM blocks, metres, Y up, X east, -Z north. Map data ${SOURCE}`];
  const n2 = x => +x.toFixed(2), add = (x, y, z) => (v.push(1), o.push(`v ${n2(x)} ${n2(y)} ${n2(z)}`), v.length);
  const cw = p => { let a = 0; for (let i = 0; i < p.length; i++) { const [x1, z1] = p[i], [x2, z2] = p[(i + 1) % p.length]; a += x1 * z2 - x2 * z1 } return a > 0 ? [...p].reverse() : p }; // clockwise in (x, z) faces up
  const face = ids => o.push('f ' + ids.join(' '));
  o.push('o ground'); { const g = [[-R, -R], [R, -R], [R, R], [-R, R]]; face(cw(g).map(([x, z]) => add(x, 0, z))) }
  o.push('o roads');
  for (const r of F.road) {
    const m = (ROADS.find(([c]) => c === r.sub) || [0, 4])[1] / 2, p = r.line, side = [];
    for (let i = 0; i < p.length; i++) {
      const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1;
      side.push([[p[i][0] - dz / L * m, p[i][1] + dx / L * m], [p[i][0] + dz / L * m, p[i][1] - dx / L * m]]);
    }
    for (let i = 0; i + 1 < side.length; i++) face(cw([side[i][0], side[i][1], side[i + 1][1], side[i + 1][0]]).map(([x, z]) => add(x, 0.05, z)));
  }
  let count = 0;
  for (const b of F.building) {
    const h = heightOf(b.tags, defaultLevels); o.push(`o building_${b.id}`); count++;
    for (const ring of b.rings.slice(0, b.outer)) {
      const p = cw(ring.slice(0, -1)), lo = p.map(([x, z]) => add(x, 0, z)), hi = p.map(([x, z]) => add(x, h, z));
      for (let i = 0; i < p.length; i++) { const j = (i + 1) % p.length; face([lo[i], lo[j], hi[j], hi[i]]) }
      face(hi);
    }
  }
  return { text: o.join('\n') + '\n', buildings: count, roads: F.road.length };
}

// SVG files to PNG through an installed Chrome or Edge (browser.mjs); pairs = [[svg, png], ...], all the same size
export async function svgToPng(pairs, w, h) {
  const { openPage } = await import('./browser.mjs'), url = f => pathToFileURL(path.resolve(f)).href;
  const p = await openPage(url(pairs[0][0]), w, h);
  try {
    for (const [i, [svg, png]] of pairs.entries()) {
      if (i) { await p.send('Page.navigate', { url: url(svg) }); for (let k = 0; k < 300 && !(await p.run(`location.href===${JSON.stringify(url(svg))}&&document.readyState==="complete"`).catch(() => false)); k++) await new Promise(r => setTimeout(r, 50)) }
      fs.writeFileSync(png, await p.shot());
    }
  } finally { await p.close() }
}

function opts(list, allowed) {
  const o = { _: [] };
  for (let i = 0; i < list.length; i++) {
    if (!list[i].startsWith('--')) { o._.push(list[i]); continue }
    const k = list[i].slice(2); if (!allowed.includes(k)) throw new Use(`--${k} is not a flag here: ${allowed.map(a => '--' + a).join(', ') || 'none'}`);
    if (list[i + 1] === undefined) throw new Use(`--${k} needs a value`); o[k] = list[++i];
  }
  return o;
}
const readOsm = dir => { const f = path.join(dir || '', 'osm.json'); if (!dir || !fs.existsSync(f)) throw new Use(`no osm.json in ${dir ? path.resolve(dir) : 'that folder'}: run node scripts/osm.mjs fetch <lat>,<lon> --out ${dir || '<folder>'} first`); return JSON.parse(fs.readFileSync(f, 'utf8')) };
const tally = F => `${F.road.length} roads, ${F.building.length} buildings, ${F.water.length} water, ${F.park.length} parks, ${F.rail.length} railways`;

async function fetchOsm(a) {
  const o = opts(a, ['m', 'out']), c = parseLatLon(o._[0]), m = o.m === undefined ? 800 : +o.m, out = o.out || 'osm';
  if (!(m >= 50)) throw new Use('--m is the radius in metres, 50 to 3000');
  if (m > MAX_M) throw new Use(`refused: --m ${m} is more than ${MAX_M} m; the shared Overpass server asks for light use, so fetch a smaller area (or several)`, 2);
  let data;
  if (process.env.ODYSSEUS_OSM_FIXTURE) data = JSON.parse(fs.readFileSync(process.env.ODYSSEUS_OSM_FIXTURE, 'utf8'));
  else {
    let r;
    try { r = await fetch(OVERPASS, { method: 'POST', headers: { 'User-Agent': 'odysseus-osm', 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'data=' + encodeURIComponent(buildQuery(c.lat, c.lon, m)), signal: AbortSignal.timeout(90000) }) }
    catch (e) { throw new Use(`the Overpass server did not answer (${e.cause?.code || e.name || 'no network'}): try again later, or set ODYSSEUS_OSM_FIXTURE to a saved answer; the server is shared and asks for light use`) }
    if (!r.ok) throw new Use(`the Overpass server said ${r.status}${r.status === 429 || r.status === 504 ? ' (busy)' : ''}: wait a few minutes and try once more, or set ODYSSEUS_OSM_FIXTURE to a saved answer; the server is shared and asks for light use`);
    try { data = await r.json() } catch { throw new Use('the Overpass server sent something that is not JSON: try again later, or set ODYSSEUS_OSM_FIXTURE to a saved answer') }
  }
  if (!Array.isArray(data.elements)) throw new Use('that answer has no elements list: it is not an Overpass JSON answer');
  const save = { source: SOURCE, centre: c, radius: m, fetched: new Date().toISOString(), ...data, ...{ source: SOURCE, centre: c, radius: m } };
  fs.mkdirSync(out, { recursive: true }); const f = path.join(out, 'osm.json'); fs.writeFileSync(f, JSON.stringify(save));
  console.log(`wrote ${path.resolve(f)}: ${tally(features(save))}\nCredit "${CREDIT}" (ODbL 1.0) on screen or in the description.\nNext: node scripts/osm.mjs plate ${out}  or  node scripts/osm.mjs blocks ${out}`);
}

async function plate(a) {
  const o = opts(a, ['look', 'size', 'png']), size = parseSize(o.size || '1080x1920'), l = o.look || 'ink'; look(l);
  const data = readOsm(o._[0]), f = path.join(o._[0], 'plate.svg'); fs.writeFileSync(f, plateSvg(data, { look: l, size }));
  let png = `For a PNG: add --png yes (it uses Chrome or Edge through browser.mjs), or open plate.svg in a browser.`;
  if (/^(yes|true|1)$/i.test(o.png || '')) { const p = path.join(o._[0], 'plate.png'); await svgToPng([[f, p]], ...size); png = `wrote ${path.resolve(p)}`; }
  console.log(`wrote ${path.resolve(f)} (${size.join('x')}, ${l}): ${tally(features(data))}\n${png}\nCredit "${CREDIT}" on screen or in the description.`);
}

function blocks(a) {
  const o = opts(a, ['default-levels']), d = o['default-levels'] === undefined ? 3 : +o['default-levels'];
  if (!(d > 0 && d < 200)) throw new Use('--default-levels is a number of floors, like 3');
  const data = readOsm(o._[0]), r = blocksObj(data, { defaultLevels: d }), f = path.join(o._[0], 'blocks.obj'); fs.writeFileSync(f, r.text);
  console.log(`wrote ${path.resolve(f)}: ${r.buildings} buildings, ${r.roads} road ribbons, ground ${data.radius * 2} m wide, in metres, Y up.\nImport: Blender File > Import > Wavefront (.obj) with Y up, or three.js OBJLoader. Credit "${CREDIT}".`);
}

function selfTest() {
  const ok = [], no = [], t = (name, f) => { let r = false; try { r = !!f() } catch { } (r ? ok : no).push(name) };
  const n = (id, lat, lon) => ({ type: 'node', id, lat, lon });
  const data = { centre: { lat: 10, lon: 20 }, radius: 200, elements: [n(1, 10, 20), n(2, 10.001, 20), n(3, 10.001, 20.001), n(4, 10, 20.001), n(5, 9.999, 19.999), n(6, 10.0012, 20.0012),
    { type: 'way', id: 7, nodes: [1, 2, 3, 4, 1], tags: { building: 'yes', 'building:levels': '2' } }, { type: 'way', id: 8, nodes: [5, 6], tags: { highway: 'primary' } }, { type: 'way', id: 9, nodes: [5, 1], tags: { highway: 'path' } }] };
  t('lat,lon parsed and checked', () => parseLatLon('51.5,-0.1').lat === 51.5 && (() => { try { parseLatLon('91,0') } catch (e) { return e instanceof Use } })());
  t('0.001 degree of latitude is about 111 m', () => Math.abs(project(10, 20)(10.001, 20)[1] + 111.2) < 0.2);
  t('heights: height tag, feet, levels, default', () => heightOf({ height: '20 m' }) === 20 && heightOf({ height: '10 ft' }) === 3.05 && heightOf({ 'building:levels': '4' }) === 12 && heightOf({}, 5) === 15);
  t('road classes', () => roadClass('motorway_link') === 'motorway' && roadClass('cycleway') === 'footway' && roadClass('platform') === null);
  t('multipolygon pieces join into a ring', () => rings([[1, 2], [3, 2], [3, 1]]).length === 1);
  t('query asks around the point', () => /around:800,1,2/.test(buildQuery(1, 2, 800)) && /building/.test(buildQuery(1, 2, 800)));
  t('plate: size, credit, two road widths', () => { const s = plateSvg(data, { size: [300, 400] }), w = k => +new RegExp(`class="road ${k}"[^>]*stroke-width="([\\d.]+)"`).exec(s)[1]; return /width="300" height="400"/.test(s) && s.includes(CREDIT) && w('primary') > w('footway') });
  t('blocks: a 2-level prism is 6 m tall', () => Math.max(...blocksObj(data).text.split('\n').filter(l => l.startsWith('v ')).map(l => +l.split(' ')[2])) === 6);
  t('every look has every colour', () => Object.values(PALETTES).every(p => ['bg', 'water', 'park', 'building', 'road', 'rail', 'text', 'accent', 'grid'].every(k => /^#[0-9a-f]{6}$/.test(p[k]))));
  if (no.length) { console.error(`osm self-check: ${no.length} failed: ${no.join('; ')}`); process.exit(1) }
  console.log(`osm self-check: ${ok.length} passed`);
}

const USE = 'node scripts/osm.mjs fetch <lat>,<lon> [--m 800] [--out <folder>] | plate <folder> [--look ink|paper|night|blueprint] [--size 1080x1920] | blocks <folder> [--default-levels 3] | test';
if (process.argv[1] && ((a, b) => { try { return fs.realpathSync(path.resolve(a)) === fs.realpathSync(b) } catch { return path.resolve(a) === b } })(process.argv[1], fileURLToPath(import.meta.url))) {
  const [cmd, ...rest] = process.argv.slice(2);
  try {
    if (cmd === 'fetch') await fetchOsm(rest); else if (cmd === 'plate') await plate(rest); else if (cmd === 'blocks') blocks(rest); else if (cmd === 'test') selfTest();
    else throw new Use(USE);
  } catch (e) { if (e instanceof Use) { console.error(e.message.trim().replace(/\.$/, '')); process.exit(e.code) } throw e }
}
