#!/usr/bin/env node
// Land as a heightmap, for map shots and landscape sets: a real place from free open elevation tiles, or an invented land
// made from seeded noise and worn down by rain. Both give the same two files (a 16-bit greyscale height.png and a
// height.json with the metres), and "mesh" turns them into an OBJ for Blender or three.js. Free: no key, no credits.
//   node scripts/terrain.mjs real <lat>,<lon> [--km 10] [--zoom 12] [--out <folder>]
//        fetches the Terrain Tiles on AWS (Terrarium PNGs) around the point, stitches them and crops a square --km wide;
//        writes <out>/height.png and <out>/height.json (default folder: terrain-real). --zoom 1 to 15 (12 is about 38 m a pixel
//        at the equator). ODYSSEUS_TERRAIN_TILES=<folder> reads <folder>/{z}/{x}/{y}.png instead of the network.
//   node scripts/terrain.mjs gen [--seed 1] [--size 512] [--erode 40000] [--out <folder>]
//        an invented land: fractal simplex noise from the seed (same seed, same land), then --erode raindrops that carry
//        and drop sediment (0 turns erosion off). Same two files (default folder: terrain-gen-<seed>).
//   node scripts/terrain.mjs mesh <folder> [--step 4] [--height 1]
//        writes <folder>/terrain.obj (a grid with normals and UVs, metres to scale, heights times --height) and prints how
//        to use it in Blender and in three.js.
//   node scripts/terrain.mjs test                                       self-check (no network)
//
// Built from: ideas only, code is our own. mapterhorn/mapterhorn (BSD-3-Clause) for free open elevation tiles;
// zymazza/mazzap (MIT) and dogum/procedural-art (Apache-2.0) for fetching real elevation for a named place;
// IceCreamYou/THREE.Terrain (MIT) and danemadsen/nerthus (MIT) for heightmaps as displaced planes and grids;
// Jaysmito101/TerraForge3D (MIT) and ottolink-dev/HighMap (LGPL-2.1, erosion ideas only) for raindrop and slope erosion;
// joshforisha/open-simplex-noise (Unlicense) for seeded simplex noise.
import './oops.js';
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { fileURLToPath } from 'url';

const LICENCE = 'Terrain Tiles on AWS (open data; credit: Mapzen, USGS, NASA SRTM and others, see their attribution page)';
const TILE_URL = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';
const GEN_TOP = 1200; // an invented land rises from 0 to about this many metres
const GEN_MPP = 30;   // and each pixel of it is this many metres wide

// ---------- PNG ----------
const CRC = new Uint32Array(256);
for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; CRC[n] = c >>> 0 }
function crc32(buf) { let c = 0xffffffff; for (let i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }
function chunk(type, data) {
  const len = Buffer.alloc(4), t = Buffer.from(type, 'latin1'), c = Buffer.alloc(4);
  len.writeUInt32BE(data.length); c.writeUInt32BE(crc32(Buffer.concat([t, data])));
  return Buffer.concat([len, t, data, c]);
}
const SIG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const CHANNELS = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };
const paeth = (a, b, c) => { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); return pa <= pb && pa <= pc ? a : pb <= pc ? b : c };

// A PNG from samples: channels 1 (grey), 2 (grey+alpha), 3 (RGB) or 4 (RGBA), depth 8 or 16. filters: a row filter number
// (0 to 4) or a list cycled down the rows, so the decoder can be tested on every filter type.
export function encodePng(width, height, samples, { channels = 1, depth = 8, filters = 0 } = {}) {
  const type = { 1: 0, 2: 4, 3: 2, 4: 6 }[channels], bpp = channels * depth / 8, stride = width * bpp;
  const raw = Buffer.alloc(height * stride);
  for (let i = 0; i < width * height * channels; i++) { if (depth === 16) raw.writeUInt16BE(samples[i] & 0xffff, i * 2); else raw[i] = samples[i] & 255 }
  const out = Buffer.alloc(height * (stride + 1)), list = [].concat(filters);
  for (let y = 0; y < height; y++) {
    const f = list[y % list.length], o = y * (stride + 1), r = y * stride; out[o] = f;
    for (let x = 0; x < stride; x++) {
      const v = raw[r + x], a = x >= bpp ? raw[r + x - bpp] : 0, b = y ? raw[r - stride + x] : 0, c = y && x >= bpp ? raw[r - stride + x - bpp] : 0;
      out[o + 1 + x] = (f === 0 ? v : f === 1 ? v - a : f === 2 ? v - b : f === 3 ? v - ((a + b) >> 1) : v - paeth(a, b, c)) & 255;
    }
  }
  const ih = Buffer.alloc(13); ih.writeUInt32BE(width, 0); ih.writeUInt32BE(height, 4); ih[8] = depth; ih[9] = type;
  return Buffer.concat([SIG, chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(out)), chunk('IEND', Buffer.alloc(0))]);
}
// the heightmap format: one 16-bit grey sample per pixel
export const encodePng16 = (width, height, values) => encodePng(width, height, values, { channels: 1, depth: 16 });

// Reads a non-interlaced PNG (grey, grey+alpha, RGB, RGBA or palette; 8 or 16 bits) into { width, height, channels, depth, data }.
// data holds every sample in order (palette images come back as RGB).
export function decodePng(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 8 || !buf.subarray(0, 8).equals(SIG)) throw new Error('this file is not a PNG');
  let p = 8, w = 0, h = 0, depth = 0, type = 0, inter = 0, pal = null; const idat = [];
  while (p + 8 <= buf.length) {
    const len = buf.readUInt32BE(p), t = buf.toString('latin1', p + 4, p + 8), d = buf.subarray(p + 8, p + 8 + len); p += 12 + len;
    if (t === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); depth = d[8]; type = d[9]; inter = d[12] }
    else if (t === 'PLTE') pal = d;
    else if (t === 'IDAT') idat.push(d);
    else if (t === 'IEND') break;
  }
  const ch = CHANNELS[type];
  if (!w || !ch || !(depth === 8 || depth === 16 || (type === 3 && depth === 8))) throw new Error(`this PNG kind is not supported (colour type ${type}, ${depth}-bit)`);
  if (inter) throw new Error('interlaced PNGs are not supported');
  const z = zlib.inflateSync(Buffer.concat(idat)), bpp = ch * depth / 8, stride = w * bpp, raw = Buffer.alloc(h * stride);
  for (let y = 0; y < h; y++) {
    const f = z[y * (stride + 1)], s = y * (stride + 1) + 1, r = y * stride;
    for (let x = 0; x < stride; x++) {
      const v = z[s + x], a = x >= bpp ? raw[r + x - bpp] : 0, b = y ? raw[r - stride + x] : 0, c = y && x >= bpp ? raw[r - stride + x - bpp] : 0;
      raw[r + x] = (f === 0 ? v : f === 1 ? v + a : f === 2 ? v + b : f === 3 ? v + ((a + b) >> 1) : f === 4 ? v + paeth(a, b, c) : NaN) & 255;
      if (f > 4) throw new Error(`a PNG row has an unknown filter (${f})`);
    }
  }
  if (type === 3) {
    if (!pal) throw new Error('a palette PNG has no palette');
    const data = new Uint8Array(w * h * 3); for (let i = 0; i < w * h; i++) { data[i * 3] = pal[raw[i] * 3]; data[i * 3 + 1] = pal[raw[i] * 3 + 1]; data[i * 3 + 2] = pal[raw[i] * 3 + 2] }
    return { width: w, height: h, channels: 3, depth: 8, data };
  }
  const n = w * h * ch, data = depth === 16 ? new Uint16Array(n) : new Uint8Array(n);
  for (let i = 0; i < n; i++) data[i] = depth === 16 ? raw.readUInt16BE(i * 2) : raw[i];
  return { width: w, height: h, channels: ch, depth, data };
}

// ---------- real land ----------
// Terrarium tiles keep metres in the colour: red*256 + green + blue/256, less 32768
export const terrarium = (r, g, b) => r * 256 + g + b / 256 - 32768;
const WORLD = 40075016.686; // metres round the equator
export const metresPerPixel = (lat, zoom) => WORLD * Math.cos(lat * Math.PI / 180) / (256 * 2 ** zoom);
// global pixel position of a point at a zoom (Web Mercator, 256-pixel tiles)
export function worldPixel(lat, lon, zoom) {
  const n = 256 * 2 ** zoom, s = Math.sin(lat * Math.PI / 180);
  return { x: (lon + 180) / 360 * n, y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n };
}
export function parsePoint(s) {
  const m = /^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/.exec(String(s || ''));
  if (!m) return { error: `"${s || ''}" is not a coordinate: write latitude,longitude in degrees, for example 46.5763,7.9904` };
  const lat = +m[1], lon = +m[2];
  if (Math.abs(lat) > 85) return { error: `latitude ${lat} is out of range: the map tiles reach from -85 to 85 degrees` };
  if (Math.abs(lon) > 180) return { error: `longitude ${lon} is out of range: it must be from -180 to 180 degrees` };
  return { lat, lon };
}

async function getTile(z, x, y) {
  const local = process.env.ODYSSEUS_TERRAIN_TILES;
  if (local) {
    const f = path.join(local, String(z), String(x), y + '.png');
    if (!fs.existsSync(f)) throw Object.assign(new Error(`tile ${z}/${x}/${y} is not in ${local}`), { plain: true });
    return fs.readFileSync(f);
  }
  const url = TILE_URL.replace('{z}', z).replace('{x}', x).replace('{y}', y);
  let res;
  try { res = await fetch(url, { signal: AbortSignal.timeout(30000) }) } catch (e) { throw Object.assign(new Error(`could not download elevation tile ${z}/${x}/${y} (${e.cause && e.cause.code || e.name || 'no connection'})`), { net: true }) }
  if (!res.ok) throw Object.assign(new Error(`the elevation server said ${res.status} for tile ${z}/${x}/${y}`), { net: true });
  return Buffer.from(await res.arrayBuffer());
}

export async function realLand(lat, lon, km, zoom) {
  const mpp = metresPerPixel(lat, zoom), size = Math.max(2, Math.round(km * 1000 / mpp)), c = worldPixel(lat, lon, zoom), n = 2 ** zoom;
  const x0 = Math.round(c.x - size / 2), y0 = Math.round(c.y - size / 2);
  const tx0 = Math.floor(x0 / 256), tx1 = Math.floor((x0 + size - 1) / 256), ty0 = Math.floor(y0 / 256), ty1 = Math.floor((y0 + size - 1) / 256);
  if (ty0 < 0 || ty1 >= n) throw Object.assign(new Error('that square runs off the top or bottom of the map: use a smaller --km or a point nearer the equator'), { plain: true, code: 2 });
  const want = []; for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) want.push([tx, ty]);
  const heights = new Float64Array(size * size);
  for (let i = 0; i < want.length; i += 8) {
    const got = await Promise.all(want.slice(i, i + 8).map(([tx, ty]) => getTile(zoom, ((tx % n) + n) % n, ty)));
    got.forEach((buf, k) => {
      const [tx, ty] = want[i + k], t = decodePng(buf), ch = t.channels;
      if (ch < 3) throw new Error(`tile ${zoom}/${tx}/${ty} is not a colour Terrarium tile`);
      for (let py = 0; py < t.height; py++) {
        const gy = ty * 256 + py - y0; if (gy < 0 || gy >= size) continue;
        for (let px = 0; px < t.width; px++) {
          const gx = tx * 256 + px - x0; if (gx < 0 || gx >= size) continue;
          const o = (py * t.width + px) * ch; heights[gy * size + gx] = terrarium(t.data[o], t.data[o + 1], t.data[o + 2]);
        }
      }
    });
  }
  return { heights, size, mpp, tiles: want.length };
}
export const tileCount = (lat, lon, km, zoom) => { const mpp = metresPerPixel(lat, zoom), size = Math.round(km * 1000 / mpp), c = worldPixel(lat, lon, zoom); const a = v => Math.floor((v - size / 2) / 256), b = v => Math.floor((v + size / 2) / 256); return { size, count: (b(c.x) - a(c.x) + 1) * (b(c.y) - a(c.y) + 1) } };

// ---------- invented land ----------
function rng(seed) { let a = (seed >>> 0) || 1; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
const GRAD = [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7071, 0.7071], [-0.7071, 0.7071], [0.7071, -0.7071], [-0.7071, -0.7071]];
// seeded 2D simplex noise: returns f(x, y) in about -1..1
export function simplex(seed) {
  const r = rng(seed), p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]] }
  const perm = new Uint8Array(512); for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  const F = 0.5 * (Math.sqrt(3) - 1), G = (3 - Math.sqrt(3)) / 6;
  return (x, y) => {
    const s = (x + y) * F, i = Math.floor(x + s), j = Math.floor(y + s), t = (i + j) * G, x0 = x - (i - t), y0 = y - (j - t);
    const i1 = x0 > y0 ? 1 : 0, j1 = 1 - i1, pts = [[x0, y0, 0, 0], [x0 - i1 + G, y0 - j1 + G, i1, j1], [x0 - 1 + 2 * G, y0 - 1 + 2 * G, 1, 1]];
    let sum = 0;
    for (const [dx, dy, ox, oy] of pts) {
      let a = 0.5 - dx * dx - dy * dy; if (a <= 0) continue;
      const g = GRAD[perm[((i + ox) & 255) + perm[(j + oy) & 255]] & 7]; a *= a; sum += a * a * (g[0] * dx + g[1] * dy);
    }
    return 70 * sum;
  };
}
// a size×size fractal noise field, 0..1, the same for the same seed
export function noise(size, seed = 1, { octaves = 6, scale = 3, lacunarity = 2, gain = 0.5 } = {}) {
  const f = simplex(seed), out = new Float64Array(size * size);
  let lo = Infinity, hi = -Infinity;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let amp = 1, fr = scale / size, v = 0;
    for (let o = 0; o < octaves; o++) { v += amp * f(x * fr + o * 17.3, y * fr - o * 31.7); amp *= gain; fr *= lacunarity }
    out[y * size + x] = v; if (v < lo) lo = v; if (v > hi) hi = v;
  }
  for (let i = 0; i < out.length; i++) out[i] = (out[i] - lo) / (hi - lo || 1);
  return out;
}
const maxStep = (h, s) => { let m = 0; for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) { const v = h[y * s + x]; if (x + 1 < s) m = Math.max(m, Math.abs(v - h[y * s + x + 1])); if (y + 1 < s) m = Math.max(m, Math.abs(v - h[(y + 1) * s + x])) } return m };
// Rain erosion, in place on a size×size field: each drop runs downhill, picks up soil where it speeds up and has room,
// drops it where it slows or climbs; then loose slopes steeper than the old land's steepest settle a little.
export function erode(h, size, drops = 40000, seed = 1) {
  const s = size, r = rng(seed * 7919 + 13), before = maxStep(h, s);
  const I = (x, y) => y * s + x;
  const sample = (px, py) => { const x = Math.floor(px), y = Math.floor(py), u = px - x, v = py - y, a = h[I(x, y)], b = h[I(x + 1, y)], c = h[I(x, y + 1)], d = h[I(x + 1, y + 1)];
    return { z: a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v, gx: (b - a) * (1 - v) + (d - c) * v, gy: (c - a) * (1 - u) + (d - b) * u } };
  const RAD = 2;
  for (let n = 0; n < drops; n++) {
    let px = r() * (s - 2), py = r() * (s - 2), dx = 0, dy = 0, speed = 1, water = 1, sed = 0;
    for (let step = 0; step < 40; step++) {
      const x = Math.floor(px), y = Math.floor(py), u = px - x, v = py - y, here = sample(px, py);
      dx = dx * 0.05 - here.gx * 0.95; dy = dy * 0.05 - here.gy * 0.95;
      const len = Math.hypot(dx, dy); if (len < 1e-12) break; dx /= len; dy /= len;
      px += dx; py += dy;
      if (px < 0 || py < 0 || px >= s - 1 || py >= s - 1) break;
      const dz = sample(px, py).z - here.z, cap = Math.max(-dz, 0.0005) * speed * water * 4;
      if (sed > cap || dz > 0) {
        const put = dz > 0 ? Math.min(dz, sed) : (sed - cap) * 0.3; sed -= put;
        h[I(x, y)] += put * (1 - u) * (1 - v); h[I(x + 1, y)] += put * u * (1 - v); h[I(x, y + 1)] += put * (1 - u) * v; h[I(x + 1, y + 1)] += put * u * v;
      } else {
        const take = Math.min((cap - sed) * 0.3, -dz); let wsum = 0; const cells = [];
        for (let oy = -RAD; oy <= RAD; oy++) for (let ox = -RAD; ox <= RAD; ox++) {
          const cx = x + ox, cy = y + oy; if (cx < 0 || cy < 0 || cx >= s || cy >= s) continue;
          const w = Math.max(0, RAD - Math.hypot(ox + 0.5 - u, oy + 0.5 - v)); if (w > 0) { cells.push([I(cx, cy), w]); wsum += w }
        }
        for (const [k, w] of cells) { const got = Math.min(h[k], take * w / wsum); h[k] -= got; sed += got }
      }
      speed = Math.sqrt(Math.max(0, speed * speed - dz * 4)); water *= 0.99;
    }
  }
  // settle: no face may stay steeper than most of the old land's steepest
  const talus = before * 0.6;
  for (let it = 0; it < 60; it++) {
    let moved = false;
    for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) for (const [ox, oy] of [[1, 0], [0, 1]]) {
      const nx = x + ox, ny = y + oy; if (nx >= s || ny >= s) continue;
      const a = I(x, y), b = I(nx, ny), d = h[a] - h[b];
      if (Math.abs(d) > talus) { const m = (Math.abs(d) - talus) / 2 * Math.sign(d); h[a] -= m; h[b] += m; moved = true }
    }
    if (!moved) break;
  }
  return h;
}

// ---------- files ----------
export function writeHeightmap(out, heights, size, meta) {
  let lo = Infinity, hi = -Infinity; for (const v of heights) { if (v < lo) lo = v; if (v > hi) hi = v }
  const minM = Math.round(lo * 100) / 100, maxM = Math.round(hi * 100) / 100, span = maxM - minM, q = new Uint16Array(size * size);
  for (let i = 0; i < q.length; i++) q[i] = span > 0 ? Math.max(0, Math.min(65535, Math.round((heights[i] - minM) / span * 65535))) : 0;
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'height.png'), encodePng16(size, size, q));
  const json = { ...meta, size, minM, maxM, metresPerPixel: Math.round(meta.metresPerPixel * 1000) / 1000 };
  fs.writeFileSync(path.join(out, 'height.json'), JSON.stringify(json, null, 2) + '\n');
  return json;
}
export function readHeightmap(dir) {
  const jf = path.join(dir, 'height.json'), pf = path.join(dir, 'height.png');
  if (!fs.existsSync(jf) || !fs.existsSync(pf)) throw Object.assign(new Error(`${dir} has no height.png and height.json: make them first with terrain.mjs real or gen`), { plain: true });
  const j = JSON.parse(fs.readFileSync(jf, 'utf8')), p = decodePng(fs.readFileSync(pf));
  if (p.channels !== 1 || p.width !== j.size || p.height !== j.size) throw Object.assign(new Error('height.png does not match height.json (size or kind): make them again'), { plain: true });
  const top = p.depth === 16 ? 65535 : 255, m = new Float64Array(p.data.length);
  for (let i = 0; i < m.length; i++) m[i] = j.minM + p.data[i] / top * (j.maxM - j.minM);
  return { json: j, m };
}
export function meshObj({ json, m }, step = 4, exag = 1) {
  const s = json.size, mpp = json.metresPerPixel, idx = []; for (let i = 0; i < s; i += step) idx.push(i);
  const n = idx.length, H = (x, y) => m[Math.min(s - 1, Math.max(0, y)) * s + Math.min(s - 1, Math.max(0, x))] * exag, half = (s - 1) / 2;
  const v = [], vt = [], vn = [], f = [];
  for (const y of idx) for (const x of idx) {
    v.push(`v ${((x - half) * mpp).toFixed(2)} ${H(x, y).toFixed(2)} ${((y - half) * mpp).toFixed(2)}`);
    vt.push(`vt ${(x / (s - 1)).toFixed(5)} ${(1 - y / (s - 1)).toFixed(5)}`);
    const nx = (H(x - step, y) - H(x + step, y)) / (2 * step * mpp), nz = (H(x, y - step) - H(x, y + step)) / (2 * step * mpp), l = Math.hypot(nx, 1, nz);
    vn.push(`vn ${(nx / l).toFixed(4)} ${(1 / l).toFixed(4)} ${(nz / l).toFixed(4)}`);
  }
  for (let r = 0; r < n - 1; r++) for (let c = 0; c < n - 1; c++) {
    const a = r * n + c + 1, b = a + 1, d = a + n, e = d + 1, k = i => `${i}/${i}/${i}`;
    f.push(`f ${k(a)} ${k(d)} ${k(b)}`, `f ${k(b)} ${k(d)} ${k(e)}`);
  }
  return { text: `# terrain.mjs mesh: ${json.source || 'terrain'}, ${n}x${n} points, ${mpp * step} m apart, heights x${exag}\n` + [...v, ...vt, ...vn, ...f].join('\n') + '\n', n, width: (s - 1) * mpp };
}

// ---------- self-check ----------
function selfTest() {
  const out = [], T = (t, ok) => out.push([t, !!ok]);
  const w = 7, h = 5, rgba = Array.from({ length: w * h * 4 }, (_, i) => (i * 37 + 11) % 256);
  const back = decodePng(encodePng(w, h, rgba, { channels: 4, filters: [0, 1, 2, 3, 4] }));
  T('PNG round trip, RGBA with all five row filters', back.width === w && back.channels === 4 && Array.from(back.data).every((v, i) => v === rgba[i]));
  const g16 = Array.from({ length: 9 * 4 }, (_, i) => (i * 4099) % 65536), b16 = decodePng(encodePng16(9, 4, g16));
  T('PNG round trip, 16-bit grey', b16.depth === 16 && Array.from(b16.data).every((v, i) => v === g16[i]));
  const a = noise(48, 5), b = noise(48, 5), c = noise(48, 6);
  T('noise is the same for the same seed and differs for another', a.every((v, i) => v === b[i]) && a.some((v, i) => v !== c[i]));
  const base = noise(64, 3), worn = erode(Float64Array.from(base), 64, 3000, 3);
  T('erosion lowers the steepest slope', maxStep(worn, 64) < maxStep(base, 64));
  T('Terrarium decode of known pixels (128,0,0 is 0 m; 127,206,0 is -50 m; 132,210,128 is 1234.5 m)', terrarium(128, 0, 0) === 0 && terrarium(127, 206, 0) === -50 && terrarium(132, 210, 128) === 1234.5);
  T('coordinates: good ones read, bad ones refused', !parsePoint('46.5,7.9').error && parsePoint('95,1').error && parsePoint('paris').error);
  return out;
}

// ---------- command line ----------
const fail = (msg, code = 1) => { console.error(String(msg).replace(/\.\s*$/, '')); process.exit(code) };
function flags(args) {
  const o = { _: [] };
  for (let i = 0; i < args.length; i++) { if (args[i].startsWith('--')) { o[args[i].slice(2)] = args[i + 1]; i++ } else o._.push(args[i]) }
  return o;
}
const num = (o, k, d, lo, hi, int) => {
  if (o[k] === undefined) return d;
  const v = Number(o[k]); if (!Number.isFinite(v) || v < lo || v > hi || (int && !Number.isInteger(v))) fail(`--${k} must be ${int ? 'a whole number' : 'a number'} from ${lo} to ${hi}`);
  return v;
};
const USE = 'use: node scripts/terrain.mjs real <lat>,<lon> [--km 10] [--zoom 12] [--out <folder>] | gen [--seed 1] [--size 512] [--erode 40000] [--out <folder>] | mesh <folder> [--step 4] [--height 1] | test';

if (process.argv[1] && ((a, b) => { try { return fs.realpathSync(path.resolve(a)) === fs.realpathSync(b) } catch { return path.resolve(a) === b } })(process.argv[1], fileURLToPath(import.meta.url))) {
  const [cmd, ...rest] = process.argv.slice(2), o = flags(rest);
  try {
    if (cmd === 'real') {
      const pt = parsePoint(o._[0]); if (pt.error) fail(pt.error);
      const km = num(o, 'km', 10, 0.1, 500), zoom = num(o, 'zoom', 12, 1, 15, true), { size, count } = tileCount(pt.lat, pt.lon, km, zoom);
      if (size > 8192) fail(`that would be ${size} pixels across: use a smaller --km or a lower --zoom`, 2);
      if (count > 100) fail(`that needs ${count} map tiles: use a smaller --km or a lower --zoom (100 at most)`, 2);
      const out = path.resolve(o.out || 'terrain-real'), land = await realLand(pt.lat, pt.lon, km, zoom);
      const j = writeHeightmap(out, land.heights, land.size, { lat: pt.lat, lon: pt.lon, km, zoom, metresPerPixel: land.mpp, source: process.env.ODYSSEUS_TERRAIN_TILES ? 'Terrarium tiles from ' + process.env.ODYSSEUS_TERRAIN_TILES : TILE_URL, licence: LICENCE });
      console.log(`real land ${pt.lat},${pt.lon}: ${j.size}x${j.size} px, ${j.metresPerPixel} m a pixel, ${j.minM} to ${j.maxM} m, from ${land.tiles} tiles -> ${path.join(out, 'height.png')}`);
    } else if (cmd === 'gen') {
      const seed = num(o, 'seed', 1, 0, 2 ** 31, true), size = num(o, 'size', 512, 16, 4096, true), drops = num(o, 'erode', 40000, 0, 5e6, true);
      const h = noise(size, seed); if (drops > 0) erode(h, size, drops, seed);
      for (let i = 0; i < h.length; i++) h[i] *= GEN_TOP;
      const out = path.resolve(o.out || `terrain-gen-${seed}`), j = writeHeightmap(out, h, size, { seed, km: Math.round(size * GEN_MPP / 10) / 100, metresPerPixel: GEN_MPP, source: `generated, seed ${seed}`, erosion: drops, licence: 'made by terrain.mjs, yours to use' });
      console.log(`invented land, seed ${seed}${drops ? `, ${drops} raindrops` : ', no erosion'}: ${size}x${size} px, ${j.minM} to ${j.maxM} m -> ${path.join(out, 'height.png')}`);
    } else if (cmd === 'mesh') {
      if (!o._[0]) fail('name the folder with height.png and height.json: node scripts/terrain.mjs mesh <folder>');
      const dir = path.resolve(o._[0]), step = num(o, 'step', 4, 1, 512, true), exag = num(o, 'height', 1, 0, 100), hm = readHeightmap(dir);
      const { text, n, width } = meshObj(hm, step, exag), f = path.join(dir, 'terrain.obj'); fs.writeFileSync(f, text);
      const relief = Math.round((hm.json.maxM - hm.json.minM) * exag * 100) / 100, w = Math.round(width);
      console.log(`wrote ${f}: ${n}x${n} points, ${w} m wide, ${relief} m of relief`);
      console.log(`Blender: File > Import > Wavefront (.obj) (Y up), or a ${w} m plane, subdivided, with a Displace modifier using height.png (Non-Color, Midlevel 0, Strength ${relief})`);
      console.log(`three.js: new PlaneGeometry(${w}, ${w}, 255, 255) rotated -90 degrees on X, a material with displacementMap = height.png and displacementScale = ${relief} (browsers read the PNG at 8 bits; load terrain.obj with OBJLoader for full detail)`);
    } else if (cmd === 'test') {
      const r = selfTest(); for (const [t, ok] of r) console.log((ok ? 'ok   ' : 'FAIL ') + t);
      const n = r.filter(x => !x[1]).length; console.log(n ? `${n} failed` : 'all passed'); process.exit(n ? 1 : 0);
    } else fail(USE);
  } catch (e) {
    if (e && e.net) fail(`${e.message}. Check the internet connection and try again, or point ODYSSEUS_TERRAIN_TILES at a folder of tiles`, 2);
    if (e && e.plain) fail(e.message, e.code || 1);
    throw e;
  }
}
