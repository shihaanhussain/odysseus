#!/usr/bin/env node
// The picture and 3D checks: character sheets, plates (set paintings) and 3D models, measured, so a picture or a model made in any
// tool (Magnific, Blender, an image model, a download) cannot reach the board or a shot unchecked. The watchdog runs them at look and
// make (guides/watchdog.md); each refuses with exit 2 and says what to fix.
//   node scripts/artcheck.mjs sheet <project> [--stage look|make]
//        every main and side character's sheet picture (cast/<id>-<name>/sheet.*): three panels present (two for face.*), on grey,
//        the face against the reference photos (cast/<id>-<name>/refs/, or refs/ files named with the ID) through face.mjs, and the
//        outfit locked: the Outfit and Colours lines and the sheet picture as the maker approved them (lock). Unlocked is a note at
//        look and a refusal at make; anything changed since the lock is refused.
//   node scripts/artcheck.mjs lock <project> <id> --yes "<the maker's words>"   lock that character's outfit and sheet
//   node scripts/artcheck.mjs plate <project> | <plate.png> [--shape 9:16]
//        every plate in plates/, look/plates/ and make/plates/: covers the frame without upscaling, no border, rounded frame or
//        ring at the edges, named for its location card (cast place sheet or locations/<name>.md) and laid out like that card's
//        wide picture (the same place at another hour still matches), and a rights.md row with its licence (or the tool that made it).
//   node scripts/artcheck.mjs picture <still.png> [--shape 9:16]   any one picture: covers the frame, no border, rounded frame or ring
//   node scripts/artcheck.mjs model <project> | <model.glb|gltf|obj|fbx|blend|...> [--route game|mobile|web|roblox|film]
//        [--kind character|prop|vehicle|level|tree] [--distance close|normal|far] [--height 1.8] [--rig] [--watertight]
//        a project folder: every model in make/models and models (not assets/, where raw downloads wait)
//        scale in metres (the height against --height or the cast sheet, else refused when it looks like centimetres or millimetres),
//        standing on the ground (lowest point at 0), open or non-manifold edges flagged (refused with --watertight), a skin and its
//        bones when a rig is needed (--rig, or a model named for a main or side character), and the triangles inside the route's
//        budget (guides/game.md, "Budgets"). glTF and OBJ are read here; other formats go through headless Blender (BLENDER=<path>).
//   node scripts/artcheck.mjs test
import './oops.js'; // plain-English errors
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const IMG = /\.(png|jpe?g|webp)$/i, MODEL = /\.(glb|gltf|obj|fbx|blend|dae|stl|ply|usd[zac]?|abc|3ds|x3d)$/i;
const sha = b => crypto.createHash('sha1').update(b).digest('hex');
const readJSON = f => JSON.parse(fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, ''));
const project = d => { const f = path.join(d, 'project.json'); return fs.existsSync(f) ? readJSON(f) : {} };

// ---------- pictures: a small grey copy, read as raw bytes
function probe(f) { const r = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', f], { encoding: 'utf8' }); const [w, h] = r.stdout.trim().split(',').map(Number); if (!(w > 0)) throw Error(`Cannot read the picture ${f}`); return { w, h } }
function raw(f, w, h, fmt = 'gray') { const r = spawnSync('ffmpeg', ['-v', 'error', '-i', f, '-frames:v', '1', '-vf', `scale=${w}:${h}:flags=area,format=${fmt}`, '-f', 'rawvideo', '-'], { maxBuffer: 1 << 26 }); if (r.status || !r.stdout.length) throw Error(`ffmpeg could not read ${f}`); return r.stdout }
const median = a => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1] };

// panels side by side: columns that hold something other than the background, in runs
export function panels(f) {
  const W = 360, H = 200, g = raw(f, W, H), at = (x, y) => g[y * W + x];
  const border = []; for (let x = 0; x < W; x++) border.push(at(x, 0), at(x, H - 1)); for (let y = 0; y < H; y++) border.push(at(0, y), at(W - 1, y));
  // the background row by row (a gradient stays background), and only the middle rows, so a title bar or a caption band does not join the panels
  const rowBg = Array.from({ length: H }, (_, y) => median([0, 1, 2, 3, W - 4, W - 3, W - 2, W - 1].map(x => at(x, y)))), y0 = Math.round(H * 0.2), y1 = Math.round(H * 0.8);
  const bg = median(border), col = x => { let n = 0; for (let y = y0; y < y1; y++) if (Math.abs(at(x, y) - rowBg[y]) > 18) n++; return n / (y1 - y0) };
  const runs = []; let start = -1, gap = 0;
  for (let x = 0; x <= W; x++) { const on = x < W && col(x) > 0.04;
    if (on) { if (start < 0) start = x; gap = 0 } else if (start >= 0 && ++gap >= 3) { runs.push([start, x - gap]); start = -1; gap = 0 } }
  if (start >= 0) runs.push([start, W - 1]);
  return { bg, panels: runs.filter(([a, b]) => b - a >= W * 0.04).length };
}
// an edge band of one flat colour (a border), or dark corners on bright edges (a rounded frame or a lens ring)
export function edges(f) {
  const { w: W0, h: H0 } = probe(f), s = 540 / Math.min(W0, H0), W = Math.round(W0 * s / 2) * 2, H = Math.round(H0 * s / 2) * 2, g = raw(f, W, H), at = (x, y) => g[y * W + x], out = [];
  const flat = vals => { const m = vals.reduce((a, b) => a + b, 0) / vals.length, sd = Math.sqrt(vals.reduce((a, b) => a + (b - m) ** 2, 0) / vals.length); return sd < 3 && (m < 20 || m > 235) };
  const mean = v => v.reduce((a, b) => a + b, 0) / v.length;
  // a border is thin (1 to 6 % of the side) and ends in a hard step; a wide flat band is a night sky or an overcast sky, not a border
  const band = (n, line) => { let t = 0; while (t < n * 0.06 + 2 && flat(line(t))) t++; if (t > n * 0.06) return 0; const inner = line(t + 1); return Math.abs(mean(inner) - mean(line(0))) > 25 || Math.sqrt(mean(inner.map(v => (v - mean(inner)) ** 2))) > 12 ? t : 0 };
  const sides = { top: band(H, t => Array.from({ length: W }, (_, x) => at(x, t))), bottom: band(H, t => Array.from({ length: W }, (_, x) => at(x, H - 1 - t))), left: band(W, t => Array.from({ length: H }, (_, y) => at(t, y))), right: band(W, t => Array.from({ length: H }, (_, y) => at(W - 1 - t, y))) };
  for (const [k, t] of Object.entries(sides)) if (t >= Math.max(2, (k === 'top' || k === 'bottom' ? H : W) * 0.01)) out.push(`a flat ${k} border ${t} px of ${k === 'top' || k === 'bottom' ? H : W} at this size`);
  // a ring: black corners with a hard edge (lit a short way in along the diagonal), unlike a soft vignette that darkens slowly
  const box = (x0, y0, n) => { let s = 0; for (let y = y0; y < y0 + n; y++) for (let x = x0; x < x0 + n; x++) s += at(x, y); return s / n / n }, n = Math.round(Math.min(W, H) * 0.025), o = 4 * n;
  const corners = [box(0, 0, n), box(W - n, 0, n), box(0, H - n, n), box(W - n, H - n, n)], inward = [box(o, o, n), box(W - n - o, o, n), box(o, H - n - o, n), box(W - n - o, H - n - o, n)];
  if (corners.every(c => c < 16) && inward.filter(c => c > 60).length >= 3) out.push('all four corners black with a hard edge: a rounded frame or a lens ring');
  return out;
}
// whether two pictures show the same place: the layout of light and dark at 48x48, each normalised, so the same room at dusk or
// in another grade still matches and a different room does not (correlation, -1 to 1)
export function likeness(a, b) {
  const norm = f => { const g = Array.from(raw(f, 48, 48)), m = g.reduce((s, v) => s + v, 0) / g.length, sd = Math.sqrt(g.reduce((s, v) => s + (v - m) ** 2, 0) / g.length) || 1; return g.map(v => (v - m) / sd) };
  const A = norm(a), B = norm(b); return { layout: +(A.reduce((s, v, i) => s + v * B[i], 0) / A.length).toFixed(2) };
}

// ---------- the cast
function castSheets(d) {
  const c = path.join(d, 'cast'); if (!fs.existsSync(c)) return [];
  // cast.mjs writes "- **Name**: Mara Vell"; plain "Name: Mara Vell" works too; a [hint] or <hint> still to fill counts as blank
  return fs.readdirSync(c).filter(f => f.endsWith('.md')).map(f => { const t = fs.readFileSync(path.join(c, f), 'utf8'), line = k => { const v = ((t.match(new RegExp('^\\s*-?\\s*\\*{0,2}' + k + '\\*{0,2}:\\s*(.*)$', 'mi')) || [])[1] || '').trim(); return /^[\[<].*[\]>]$/.test(v) ? '' : v };
    return { file: path.join(c, f), dir: path.join(c, f.replace(/\.md$/, '')), id: line('ID') || f.split('-')[0], name: line('Name'), role: (line('Role') || '').toLowerCase().split(/\W/)[0], outfit: line('Outfit'), colours: line('Colours'), height: line('Build and height') } });
}
const pic = (dir, base) => fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => IMG.test(f) && path.parse(f).name.toLowerCase() === base).map(f => path.join(dir, f))[0] : null;
const lockOf = s => { const p = pic(s.dir, 'sheet'); return { outfit: s.outfit, colours: s.colours, sheet: p ? sha(fs.readFileSync(p)) : null } };
function refsFor(d, s) {
  const own = path.join(s.dir, 'refs'), list = fs.existsSync(own) ? fs.readdirSync(own).filter(f => IMG.test(f)).map(f => path.join(own, f)) : [];
  const pr = path.join(d, 'refs'), first = (s.name || '').split(/\s+/)[0].toLowerCase();
  const word = w => new RegExp(`(^|[^a-z0-9])${w.replace(/[^a-z0-9]/g, '')}([^a-z0-9]|$)`); // whole words: "tom" is not in "bottom"
  if (!list.length && fs.existsSync(pr)) list.push(...fs.readdirSync(pr).filter(f => IMG.test(f) && (word(s.id.toLowerCase()).test(path.parse(f).name.toLowerCase()) || (first.length > 2 && word(first).test(path.parse(f).name.toLowerCase())))).map(f => path.join(pr, f)));
  return list;
}

export function sheet(d, o = {}) {
  const bad = [], notes = [], stage = o.stage || 'make', people = castSheets(d).filter(s => s.role === 'main' || s.role === 'side');
  for (const s of people) {
    const who = `${s.name || s.id} (${s.id})`, sp = pic(s.dir, 'sheet');
    if (!sp) { bad.push(`${who}: no sheet picture in ${s.dir}`); continue }
    const P = panels(sp); if (P.panels < 3) bad.push(`${who}: the sheet shows ${P.panels} panel(s); it needs three side by side (close-up, front, back)`);
    if (P.bg > 225) bad.push(`${who}: the sheet is on white; put it on grey`);
    const fp = pic(s.dir, 'face'); if (fp) { const F = panels(fp); if (F.panels < 2) bad.push(`${who}: the face picture shows ${F.panels} panel(s); it needs two (three-quarter and profile)`) }
    if (!s.outfit || /^</.test(s.outfit)) bad.push(`${who}: the Outfit line is empty`);
    const refs = refsFor(d, s);
    if (!refs.length) notes.push(`${who}: no reference photos, so the sheet is the reference`);
    else { const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'artcheck-')), out = path.join(tmp, 'f.json'), r = spawnSync(process.execPath, [path.join(HERE, 'face.mjs'), refs[0], sp, '--out', out, ...(o.py ? ['--py', o.py] : [])], { encoding: 'utf8' });
      const said = (r.stdout || '') + (r.stderr || '');
      if (r.status === 1) notes.push(`${who}: NOT RUN face against ${path.basename(refs[0])}: ${/install/i.test(said) ? 'the face model is not installed (face.mjs says how)' : 'the face model did not run'}; the eye check stands`);
      else if (r.status && /no face found in any frame|no face in the reference/i.test(said)) notes.push(`${who}: NOT RUN face: no face the model can find (a drawn or inked face often has none); the eye check stands`);
      else if (r.status) bad.push(`${who}: the sheet's face does not match ${path.basename(refs[0])} (face.mjs: ${((r.stdout || '').match(/^Face gate:.*$/m) || [(r.stdout || r.stderr || '').trim().split('\n').pop()])[0]})`);
      fs.rmSync(tmp, { recursive: true, force: true }) }
    const lf = path.join(s.dir, 'lock.json');
    if (!fs.existsSync(lf)) (stage === 'make' ? bad : notes).push(`${who}: the outfit is not locked yet: show the sheet, then node scripts/artcheck.mjs lock ${d} ${s.id} --yes "<the maker's words>"`);
    else { const L = readJSON(lf), now = lockOf(s), changed = ['outfit', 'colours', 'sheet'].filter(k => L[k] !== now[k]);
      if (changed.length) bad.push(`${who}: the ${changed.map(k => k === 'sheet' ? 'sheet picture' : k + ' line').join(' and ')} changed since the maker locked it on ${L.on}: lock it again with their yes (and a Note in continuity.md when the story changes it)`) }
  }
  return { bad, notes, count: people.length };
}
export function lock(d, id, yes) {
  if (!yes || String(yes).trim().split(/\s+/).length < 2) throw Error("--yes takes the maker's own words agreeing to this sheet (at least two words)");
  const s = castSheets(d).find(x => x.id.toLowerCase() === String(id).toLowerCase()); if (!s) throw Error(`No cast sheet with ID ${id} in ${path.join(d, 'cast')}`);
  if (!pic(s.dir, 'sheet')) throw Error(`${s.id} has no sheet picture to lock`);
  const L = { ...lockOf(s), yes: String(yes).trim(), on: new Date().toISOString().slice(0, 10) }; fs.writeFileSync(path.join(s.dir, 'lock.json'), JSON.stringify(L, null, 1) + '\n'); return L;
}

// ---------- plates
const PLATE_DIRS = ['plates', 'look/plates', 'make/plates'];
function places(d) {
  const L = castSheets(d).filter(s => s.role === 'place').map(s => ({ id: s.id, name: s.name, card: s.file, wide: pic(s.dir, 'wide') }));
  const ld = path.join(d, 'locations'); if (fs.existsSync(ld)) for (const f of fs.readdirSync(ld).filter(f => f.endsWith('.md'))) { const b = f.replace(/\.md$/, ''); L.push({ id: b, name: b, card: path.join(ld, f), wide: pic(path.join(ld, b), 'wide') }) }
  return L;
}
function rightsRow(d, f) {
  const rf = path.join(d, 'rights.md'); if (!fs.existsSync(rf)) return null;
  const rel = path.relative(d, f).replace(/\\/g, '/'), base = path.basename(f);
  return fs.readFileSync(rf, 'utf8').split(/\r?\n/).filter(l => l.startsWith('|')).map(l => l.split('|').map(x => x.trim())).find(c => c[1] && (c[1] === rel || c[1] === base || c[1].endsWith('/' + base))) || null;
}
const SHAPES = { '9:16': [1080, 1920], '16:9': [1920, 1080], '1:1': [1080, 1080], '4:5': [1080, 1350], '2.39:1': [2582, 1080] };
export function plate(target, o = {}) {
  const isFile = fs.statSync(target).isFile(), d = o.project || (isFile ? null : target), P = d ? project(d) : {};
  const shape = o.shape || P.shape || (/short|reel|tiktok/i.test(P.for || '') ? '9:16' : '16:9'), [FW, FH] = SHAPES[shape] || SHAPES['16:9'];
  const files = isFile ? [target] : PLATE_DIRS.map(x => path.join(target, x)).filter(fs.existsSync).flatMap(x => fs.readdirSync(x).filter(f => IMG.test(f)).map(f => path.join(x, f)));
  const bad = [], notes = [], L = d ? places(d) : [];
  for (const f of files) {
    // own: a finished picture in its own shape, at least 1080 on its short side
    const n = path.basename(f), { w, h } = probe(f), [fw, fh] = o.own ? (w < h ? [1080, Math.round(1080 * h / w)] : [Math.round(1080 * w / h), 1080]) : [FW, FH], k = Math.max(fw / w, fh / h);
    if (k > 1.001) bad.push(`${n}: ${w}x${h} does not cover a ${o.own ? 'finished' : shape} frame (${fw}x${fh}) without being blown up ${k.toFixed(2)}x`);
    for (const e of edges(f)) bad.push(`${n}: ${e}; crop it or paint it again to fill the frame edge to edge`);
    if (!d) continue;
    const place = L.find(p => n.toLowerCase().startsWith(p.id.toLowerCase() + '-') || n.toLowerCase().startsWith(p.id.toLowerCase() + '_') || n.toLowerCase().startsWith(p.id.toLowerCase() + '.'));
    if (!place) bad.push(`${n}: not named for a location card (start the name with its ID: ${L.map(p => p.id).join(', ') || 'no location cards yet: cast.mjs new --role place, or locations/<name>.md'})`);
    else if (!place.wide) notes.push(`${n}: ${place.id} has no wide picture to compare with; the eye check stands`);
    else { const m = likeness(f, place.wide); if (m.layout < 0.4) bad.push(`${n}: does not look like ${place.id}'s card (layout match ${m.layout}, under 0.4): the same walls, floor and window as the card's wide picture`) }
    const row = rightsRow(d, f);
    if (!row) bad.push(`${n}: no row in rights.md (its source and licence, or the tool that made it)`);
    else if (!row[4] || /^(-|unknown|\?)$/i.test(row[4]) || (/^ai$/i.test(row[2] || '') && (!row[3] || row[3] === '-'))) bad.push(`${n}: its rights row has no licence${/^ai$/i.test(row[2] || '') ? ' or no tool named' : ''}`);
  }
  return { bad, notes, count: files.length, shape };
}

// ---------- 3D models
function readGLTF(f) {
  const buf = fs.readFileSync(f); let J, bin = null;
  if (buf.readUInt32LE(0) === 0x46546c67) { let o = 12; while (o < buf.length) { const len = buf.readUInt32LE(o), type = buf.readUInt32LE(o + 4), c = buf.subarray(o + 8, o + 8 + len); if (type === 0x4e4f534a) J = JSON.parse(c.toString('utf8')); else if (type === 0x004e4942) bin = c; o += 8 + len } }
  else J = JSON.parse(buf.toString('utf8').replace(/^\uFEFF/, ''));
  const buffers = (J.buffers || []).map((b, i) => !b.uri ? bin : /^data:/.test(b.uri) ? Buffer.from(b.uri.split(',')[1], 'base64') : fs.readFileSync(path.join(path.dirname(f), decodeURIComponent(b.uri))));
  const SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }, RD = { 5120: ['readInt8', 1], 5121: ['readUInt8', 1], 5122: ['readInt16LE', 2], 5123: ['readUInt16LE', 2], 5125: ['readUInt32LE', 4], 5126: ['readFloatLE', 4] };
  // an accessor as floats: strided, normalised integers scaled to -1..1 or 0..1 (quantised meshes), no buffer view read as zeros, sparse values applied
  const MAX = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535, 5125: 4294967295 };
  const read = (bv, off, count, n, ct) => { const [fn, sz] = RD[ct], v = J.bufferViews[bv], b = buffers[v.buffer], stride = v.byteStride || sz * n, base = (v.byteOffset || 0) + (off || 0), out = new Float64Array(count * n);
    for (let k = 0; k < count; k++) for (let c = 0; c < n; c++) out[k * n + c] = b[fn](base + k * stride + c * sz); return out };
  const acc = i => { const a = J.accessors[i], n = SIZE[a.type], out = a.bufferView === undefined ? new Float64Array(a.count * n) : read(a.bufferView, a.byteOffset, a.count, n, a.componentType);
    if (a.sparse) { const ix = read(a.sparse.indices.bufferView, a.sparse.indices.byteOffset, a.sparse.count, 1, a.sparse.indices.componentType), vs = read(a.sparse.values.bufferView, a.sparse.values.byteOffset, a.sparse.count, n, a.componentType); for (let k = 0; k < a.sparse.count; k++) for (let c = 0; c < n; c++) out[ix[k] * n + c] = vs[k * n + c] }
    if (a.normalized && MAX[a.componentType]) for (let k = 0; k < out.length; k++) out[k] = Math.max(out[k] / MAX[a.componentType], -1);
    return out };
  const mul = (A, B) => { const C = new Array(16).fill(0); for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) for (let k = 0; k < 4; k++) C[c * 4 + r] += A[k * 4 + r] * B[c * 4 + k]; return C };
  const local = n => { if (n.matrix) return n.matrix; const [x, y, z, w] = n.rotation || [0, 0, 0, 1], [sx, sy, sz] = n.scale || [1, 1, 1], [tx, ty, tz] = n.translation || [0, 0, 0];
    return [(1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0, 2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0, 2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0, tx, ty, tz, 1] };
  const meshes = [], I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  const walk = (ni, M) => { const n = J.nodes[ni], W = mul(M, local(n)); if (n.mesh !== undefined) for (const p of J.meshes[n.mesh].primitives) { if ((p.mode ?? 4) !== 4 || p.attributes.POSITION === undefined) continue; const P = acc(p.attributes.POSITION), pos = new Float64Array(P.length);
      for (let k = 0; k < P.length; k += 3) for (let r = 0; r < 3; r++) pos[k + r] = W[r] * P[k] + W[4 + r] * P[k + 1] + W[8 + r] * P[k + 2] + W[12 + r];
      meshes.push({ pos, idx: p.indices !== undefined ? acc(p.indices) : Float64Array.from({ length: P.length / 3 }, (_, k) => k) }) }
    for (const c of n.children || []) walk(c, W) };
  const kids = new Set((J.nodes || []).flatMap(n => n.children || [])), scene = J.scenes ? J.scenes[J.scene || 0] : { nodes: (J.nodes || []).map((_, i) => i).filter(i => !kids.has(i)) };
  for (const ni of scene.nodes || []) walk(ni, I);
  return { meshes, bones: (J.skins || []).reduce((a, s) => a + s.joints.length, 0), skins: (J.skins || []).length };
}
function readOBJ(f) {
  const v = [], idx = []; for (const l of fs.readFileSync(f, 'utf8').split(/\r?\n/)) { const p = l.trim().split(/\s+/); if (p[0] === 'v') v.push(+p[1], +p[2], +p[3]); else if (p[0] === 'f') { const q = p.slice(1).map(x => { const i = parseInt(x, 10); return i < 0 ? v.length / 3 + i : i - 1 }); for (let k = 1; k + 1 < q.length; k++) idx.push(q[0], q[k], q[k + 1]) } }
  return { meshes: [{ pos: Float64Array.from(v), idx: Float64Array.from(idx) }], bones: 0, skins: 0, note: 'OBJ carries no rig' };
}
function findBlender() {
  if (process.env.BLENDER) return process.env.BLENDER;
  const w = spawnSync(process.platform === 'win32' ? 'where' : 'which', ['blender'], { encoding: 'utf8' }); if (w.status === 0 && w.stdout.trim()) return w.stdout.trim().split(/\r?\n/)[0];
  if (process.platform === 'win32') { const d = 'C:/Program Files/Blender Foundation'; try { return fs.readdirSync(d).sort((a, b) => b.localeCompare(a, undefined, { numeric: true })).map(v => path.join(d, v, 'blender.exe')).find(fs.existsSync) || null } catch { return null } }
  return ['/Applications/Blender.app/Contents/MacOS/Blender', '/snap/bin/blender'].find(fs.existsSync) || null;
}
function viaBlender(f) {
  const bl = findBlender(); if (!bl) return { notRun: `${path.basename(f)}: NOT RUN, ${path.extname(f)} needs Blender to read (set BLENDER=<path>); export it as .glb to check it here` };
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'artcheck-')), out = path.join(tmp, 'm.glb'), py = path.join(tmp, 'x.py'), ext = path.extname(f).toLowerCase();
  const imp = { '.fbx': 'bpy.ops.import_scene.fbx(filepath=src)', '.dae': 'bpy.ops.wm.collada_import(filepath=src)', '.stl': 'bpy.ops.wm.stl_import(filepath=src)', '.ply': 'bpy.ops.wm.ply_import(filepath=src)', '.abc': 'bpy.ops.wm.alembic_import(filepath=src)', '.3ds': 'bpy.ops.import_scene.max3ds(filepath=src)', '.x3d': 'bpy.ops.import_scene.x3d(filepath=src)' }[ext] || 'bpy.ops.wm.usd_import(filepath=src)';
  fs.writeFileSync(py, `import bpy, sys\nsrc, out = sys.argv[-2], sys.argv[-1]\n${ext === '.blend' ? '' : 'bpy.ops.wm.read_factory_settings(use_empty=True)\n' + imp + '\n'}bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_apply=True)\n`);
  const r = spawnSync(bl, ['-b', ...(ext === '.blend' ? [f] : []), '--python', py, '--', f, out], { encoding: 'utf8', timeout: 300000 });
  if (!fs.existsSync(out)) { fs.rmSync(tmp, { recursive: true, force: true }); return { notRun: `${path.basename(f)}: NOT RUN, Blender could not export it (${((r.stderr || r.stdout || '').trim().split('\n').pop() || '').slice(0, 120)})` } }
  const m = readGLTF(out); fs.rmSync(tmp, { recursive: true, force: true }); return m;
}
// triangles by route, kind and distance (guides/game.md, "Budgets"): the top of each range
const BUDGET = { character: [100000, 40000, 10000], prop: [50000, 15000, 5000], vehicle: [80000, 80000, 15000], level: [20000, 800, 400], tree: [15000, 5000, 5000] };
export function budget(route = 'game', kind = 'prop', distance = 'normal') {
  if (route === 'film') return 2000000; if (route === 'roblox') return 20000; // a Roblox mesh takes 20,000 triangles at most
  const b = (BUDGET[kind] || BUDGET.prop)[{ close: 0, normal: 1, far: 2 }[distance] ?? 1]; return route === 'mobile' ? b / 2 : b;
}
export function measure(m) {
  let tris = 0, open = 0, many = 0; const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const { pos, idx } of m.meshes) { for (let k = 0; k < pos.length; k += 3) for (let r = 0; r < 3; r++) { lo[r] = Math.min(lo[r], pos[k + r]); hi[r] = Math.max(hi[r], pos[k + r]) } tris += idx.length / 3 }
  const size = Math.max(...hi.map((h, r) => h - lo[r])) || 1, q = size * 1e-5;
  for (const { pos, idx } of m.meshes) { const id = new Map(), key = i => { const k = `${Math.round(pos[i * 3] / q)},${Math.round(pos[i * 3 + 1] / q)},${Math.round(pos[i * 3 + 2] / q)}`; if (!id.has(k)) id.set(k, id.size); return id.get(k) }, E = new Map();
    for (let t = 0; t < idx.length; t += 3) { const v = [key(idx[t]), key(idx[t + 1]), key(idx[t + 2])]; for (let e = 0; e < 3; e++) { const a = v[e], b = v[(e + 1) % 3]; if (a === b) continue; const k = a < b ? a * 4294967296 + b : b * 4294967296 + a; E.set(k, (E.get(k) || 0) + 1) } }
    for (const c of E.values()) { if (c === 1) open++; else if (c > 2) many++ } }
  return { tris, open, many, height: hi[1] - lo[1], ground: lo[1], width: hi[0] - lo[0], depth: hi[2] - lo[2], bones: m.bones, skins: m.skins };
}
export function model(target, o = {}) {
  const isFile = fs.statSync(target).isFile(), d = o.project || (isFile ? null : target), P = d ? project(d) : {}, people = d ? castSheets(d).filter(s => s.role === 'main' || s.role === 'side') : [];
  const route = o.route || P.route || (/roblox/i.test(`${P.for || ''} ${P.pipeline || ''}`) ? 'roblox' : /game/i.test(P.pipeline || '') ? 'game' : 'film');
  // the models made for the film (not assets/: raw downloads and whole-set scenes live there until they are finished into make/models)
  const files = isFile ? [target] : ['make/models', 'models'].map(x => path.join(target, x)).filter(fs.existsSync).flatMap(function all(x) { return fs.readdirSync(x, { withFileTypes: true }).flatMap(e => e.isDirectory() ? all(path.join(x, e.name)) : MODEL.test(e.name) ? [path.join(x, e.name)] : []) });
  const bad = [], notes = [], seen = [];
  for (const f of files) {
    const n = path.basename(f), ext = path.extname(f).toLowerCase(), m = ext === '.glb' || ext === '.gltf' ? readGLTF(f) : ext === '.obj' ? readOBJ(f) : viaBlender(f);
    if (m.notRun) { notes.push(m.notRun); continue }
    // the character itself: "M1.glb" or "M1-mara.glb" (the ID and the first name), not "M1-sword.glb"; --kind overrides
    const base = path.parse(n).name.toLowerCase(), who = o.kind && o.kind !== 'character' ? null : people.find(s => base === s.id.toLowerCase() || ((s.name || '').split(/\s+/)[0] && new RegExp(`^${s.id.toLowerCase()}[-_]${s.name.split(/\s+/)[0].toLowerCase()}\\b`).test(base)));
    const M = measure(m), kind = o.kind || (who ? 'character' : 'prop'), want = +(o.height || (who && (who.height.match(/(\d+(?:\.\d+)?)\s*m\b/) || [])[1]) || 0), h = M.height;
    const TALL = { character: 4, prop: 20, vehicle: 40, tree: 150, level: 3000 }[kind] || 20;
    seen.push(`${n}: ${Math.round(M.tris).toLocaleString('en')} triangles, ${h.toFixed(2)} m tall${M.bones ? `, ${M.bones} bones` : ''}`);
    if (!M.tris) { bad.push(`${n}: no triangles found`); continue }
    if (want) { if (Math.abs(h - want) / want > 0.15) bad.push(`${n}: ${h.toFixed(2)} m tall, the sheet says ${want} m: scale it in metres (apply the scale before export)`) }
    else if (h > TALL) bad.push(`${n}: ${h.toFixed(1)} units tall, over ${TALL} m for a ${kind}: that reads as centimetres, not metres${kind === 'character' ? ' (a person is about 1.5 to 2 m)' : ''}; scale it by 0.01 and apply (or say --kind level for a tall build)`);
    else if (h < (kind === 'character' ? 0.3 : 0.002)) bad.push(`${n}: ${h.toFixed(4)} units tall: too small for metres (millimetres scaled down?)`);
    if (Math.abs(M.ground) > Math.max(0.01, h * 0.01)) bad.push(`${n}: its lowest point is ${M.ground.toFixed(3)} m ${M.ground > 0 ? 'above' : 'below'} the ground: put the origin where it stands and the feet at 0`);
    if (M.open || M.many) (o.watertight ? bad : notes).push(`${n}: not watertight: ${M.open} open edge(s), ${M.many} edge(s) shared by more than two faces${o.watertight ? '' : ' (flagged; fine on cards and leaves, not on a printed or simulated model)'}`);
    if ((o.rig || who) && !M.skins) bad.push(`${n}: no rig: ${who ? `${who.name || who.id} is a ${who.role} character and moves` : '--rig asks for one'}; skin it to bones (guides/blender.md, rigging) before it is animated`);
    const cap = budget(route, kind, o.distance);
    if (M.tris > cap) bad.push(`${n}: ${Math.round(M.tris).toLocaleString('en')} triangles, over the ${route} budget for a ${o.distance || 'normal'} ${kind} (${cap.toLocaleString('en')}); make it again at a lower target`);
  }
  return { bad, notes, count: files.length, route, seen };
}

function report(name, R) {
  for (const s of R.seen || []) console.log('  ' + s);
  for (const n of R.notes) console.log('note: ' + n);
  console.log(R.bad.length ? `${name}: ${R.bad.length} to fix\n- ${R.bad.join('\n- ')}` : `${name}: ${R.count ? 'ok' : 'nothing to check'} (${R.count} checked)`);
  process.exitCode = R.bad.length ? 2 : 0;
}

function selfTest() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'artcheck test ')), fail = [], ok = (c, m) => { if (!c) fail.push(m) }, ff = (...a) => spawnSync('ffmpeg', ['-v', 'error', '-y', ...a]);
  try {
    // a sheet: three figures on grey, and one with two
    const fig = x => `drawbox=x=${x}:y=60:w=140:h=600:color=0x553322:t=fill`;
    ff('-f', 'lavfi', '-i', 'color=c=0x808080:s=1200x720', '-vf', [fig(120), fig(530), fig(940)].join(','), '-frames:v', '1', path.join(d, 'three.png'));
    ff('-f', 'lavfi', '-i', 'color=c=0x808080:s=1200x720', '-vf', [fig(200), fig(800)].join(','), '-frames:v', '1', path.join(d, 'two.png'));
    ok(panels(path.join(d, 'three.png')).panels === 3 && panels(path.join(d, 'two.png')).panels === 2, 'panels counted: ' + panels(path.join(d, 'three.png')).panels + ', ' + panels(path.join(d, 'two.png')).panels);
    ff('-f', 'lavfi', '-i', 'gradients=s=1200x720:c0=0x606060:c1=0xa0a0a0:x0=0:y0=0:x1=0:y1=720', '-vf', [fig(120), fig(530), fig(940), 'drawbox=x=0:y=0:w=1200:h=50:color=0x222222:t=fill'].join(','), '-frames:v', '1', path.join(d, 'grad.png'));
    ok(panels(path.join(d, 'grad.png')).panels === 3, 'three panels on a gradient with a title bar are still three: ' + panels(path.join(d, 'grad.png')).panels);
    // plates: a painted one, one with a black border, one with a white band, one with a lens ring
    ff('-f', 'lavfi', '-i', 'testsrc2=s=1080x1920', '-frames:v', '1', path.join(d, 'plate.png'));
    ff('-i', path.join(d, 'plate.png'), '-vf', 'pad=1180:2020:50:50:black', path.join(d, 'border.png'));
    ff('-i', path.join(d, 'plate.png'), '-vf', 'drawbox=x=0:y=0:w=1080:h=60:color=white:t=fill', path.join(d, 'band.png'));
    ff('-i', path.join(d, 'plate.png'), '-vf', "format=yuv444p,geq=lum='if(gt(hypot(X-W/2,Y-H/2),0.45*hypot(W,H)),0,lum(X,Y))':cb='if(gt(hypot(X-W/2,Y-H/2),0.45*hypot(W,H)),128,cb(X,Y))':cr='if(gt(hypot(X-W/2,Y-H/2),0.45*hypot(W,H)),128,cr(X,Y))'", path.join(d, 'ring.png'));
    ok(edges(path.join(d, 'plate.png')).length === 0, 'a clean plate has no border: ' + edges(path.join(d, 'plate.png')).join('; '));
    ok(edges(path.join(d, 'border.png')).length >= 4 && edges(path.join(d, 'band.png')).some(e => /top/.test(e)) && edges(path.join(d, 'ring.png')).some(e => /ring/.test(e)), 'a border, a band and a ring are caught');
    ff('-i', path.join(d, 'plate.png'), '-vf', 'drawbox=x=0:y=0:w=1080:h=480:color=black:t=fill', path.join(d, 'night.png'));
    ok(edges(path.join(d, 'night.png')).length === 0, 'a flat night sky over the top quarter is not a border: ' + edges(path.join(d, 'night.png')).join('; '));
    ff('-i', path.join(d, 'plate.png'), '-vf', 'colorbalance=rs=0.3:bs=-0.3,eq=brightness=-0.15', path.join(d, 'dusk.png')); ff('-f', 'lavfi', '-i', 'mandelbrot=s=1080x1920', '-frames:v', '1', path.join(d, 'other.png'));
    const dusk = likeness(path.join(d, 'plate.png'), path.join(d, 'dusk.png')), other = likeness(path.join(d, 'plate.png'), path.join(d, 'other.png'));
    ok(dusk.layout > 0.6 && other.layout < 0.4, `the same place at dusk matches its card, another place does not (${dusk.layout}; ${other.layout})`);
    // a project: a place card, a plate named for it, a rights row, a too-small plate, a character sheet and its lock
    const p = path.join(d, 'proj'); fs.mkdirSync(path.join(p, 'plates'), { recursive: true }); fs.mkdirSync(path.join(p, 'cast', 'P1-kitchen'), { recursive: true }); fs.mkdirSync(path.join(p, 'cast', 'M1-mara-vell'), { recursive: true });
    fs.writeFileSync(path.join(p, 'project.json'), JSON.stringify({ for: 'shorts', shape: '9:16' }));
    fs.writeFileSync(path.join(p, 'cast', 'P1-kitchen.md'), '- **Name**: Kitchen\n- **ID**: P1\n- **Role**: place\n'); fs.copyFileSync(path.join(d, 'plate.png'), path.join(p, 'cast', 'P1-kitchen', 'wide.png'));
    fs.copyFileSync(path.join(d, 'plate.png'), path.join(p, 'plates', 'P1-dawn.png')); ff('-i', path.join(d, 'plate.png'), '-vf', 'scale=540:960', path.join(p, 'plates', 'P1-small.png'));
    fs.writeFileSync(path.join(p, 'rights.md'), '| Asset | Kind | Source | Licence | Proof | Credit |\n|---|---|---|---|---|---|\n| plates/P1-dawn.png | ai | Magnific (Nano Banana) | the maker\'s own, tool terms allow use | - | - |\n');
    let R = plate(p); ok(!R.bad.some(b => /P1-dawn/.test(b)) && R.bad.some(b => /P1-small.*does not cover/.test(b)) && R.bad.some(b => /P1-small.*no row in rights/.test(b)), 'plate: a good one passes; a small one with no rights row is refused: ' + R.bad.join(' | '));
    fs.copyFileSync(path.join(d, 'plate.png'), path.join(p, 'plates', 'street.png')); ok(plate(p).bad.some(b => /street\.png: not named for a location card/.test(b)), 'a plate named for no location is refused');
    // the sheet as cast.mjs writes it ("- **Key**: value"), an Outfit still on its [hint] counts as empty
    const sheetMd = outfit => `# Mara Vell (M1, main)\n\n- **Name**: Mara Vell\n- **ID**: M1\n- **Role**: main\n- **Outfit**: ${outfit}\n- **Colours**: coat #777777\n- **Build and height**: slim, 1.7 m\n`;
    fs.writeFileSync(path.join(p, 'cast', 'M1-mara-vell.md'), sheetMd('[every piece; changes only with a Note in continuity.md]'));
    fs.copyFileSync(path.join(d, 'three.png'), path.join(p, 'cast', 'M1-mara-vell', 'sheet.png'));
    ok(sheet(p, { stage: 'look' }).count === 1 && sheet(p, { stage: 'look' }).bad.some(b => /Outfit line is empty/.test(b)), 'a sheet made by cast.mjs is read, and an unfilled Outfit hint is empty');
    fs.writeFileSync(path.join(p, 'cast', 'M1-mara-vell.md'), sheetMd('grey wool coat, brown boots'));
    R = sheet(p, { stage: 'look' }); ok(!R.bad.length && R.notes.some(n => /not locked yet/.test(n)), 'sheet: three panels on grey pass at look, unlocked is a note: ' + R.bad.join(' | '));
    ok(sheet(p, { stage: 'make' }).bad.some(b => /not locked yet/.test(b)), 'sheet: unlocked is refused at make');
    lock(p, 'M1', 'yes that is her'); ok(!sheet(p).bad.length, 'sheet: locked passes at make');
    fs.writeFileSync(path.join(p, 'cast', 'M1-mara-vell.md'), fs.readFileSync(path.join(p, 'cast', 'M1-mara-vell.md'), 'utf8').replace('grey wool coat', 'red leather jacket'));
    ok(sheet(p).bad.some(b => /outfit line changed since the maker locked it/.test(b)), 'sheet: an outfit changed after the lock is refused');
    fs.copyFileSync(path.join(d, 'two.png'), path.join(p, 'cast', 'M1-mara-vell', 'sheet.png')); ok(sheet(p).bad.some(b => /shows 2 panel/.test(b)), 'sheet: two panels is refused');
    // models: a 1.7 m box standing on the ground, one in centimetres, one floating, an open one, a rigged one, one over budget
    const box = (sx, sy, sz, y0 = 0, skin = false, open = false, n = 1) => { const V = [], I = []; for (let c = 0; c < n; c++) { const o = V.length / 3, x0 = c * sx * 2; for (const [x, y, z] of [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]]) V.push(x0 + x * sx, y0 + y * sy, z * sz);
        const F = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [3, 7, 6], [3, 6, 2], [0, 4, 7], [0, 7, 3], [1, 2, 6], [1, 6, 5]]; (open ? F.slice(2) : F).forEach(t => I.push(...t.map(i => i + o))) }
      const pb = Buffer.from(Float32Array.from(V).buffer), ib = Buffer.from(Uint32Array.from(I).buffer), bin = Buffer.concat([pb, ib]);
      const J = { asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: skin ? [0, 1] : [0] }], nodes: [{ mesh: 0, ...(skin ? { skin: 0 } : {}) }, ...(skin ? [{ name: 'root' }] : [])], meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1 }] }],
        buffers: [{ byteLength: bin.length }], bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: pb.length }, { buffer: 0, byteOffset: pb.length, byteLength: ib.length }],
        accessors: [{ bufferView: 0, componentType: 5126, count: V.length / 3, type: 'VEC3' }, { bufferView: 1, componentType: 5125, count: I.length, type: 'SCALAR' }], ...(skin ? { skins: [{ joints: [1] }] } : {}) };
      let js = Buffer.from(JSON.stringify(J)); js = Buffer.concat([js, Buffer.alloc((4 - js.length % 4) % 4, 0x20)]); const bn = Buffer.concat([bin, Buffer.alloc((4 - bin.length % 4) % 4)]);
      const h = Buffer.alloc(12); h.writeUInt32LE(0x46546c67, 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(12 + 8 + js.length + 8 + bn.length, 8); const c = (t, b) => { const x = Buffer.alloc(8); x.writeUInt32LE(b.length, 0); x.writeUInt32LE(t, 4); return Buffer.concat([x, b]) };
      return Buffer.concat([h, c(0x4e4f534a, js), c(0x004e4942, bn)]) };
    const md = path.join(d, 'models'); fs.mkdirSync(md);
    const put = (n, b) => { fs.writeFileSync(path.join(md, n), b); return path.join(md, n) };
    let M = model(put('crate.glb', box(0.5, 0.5, 0.5))); ok(!M.bad.length && !M.notes.length, 'a closed 0.5 m crate on the ground passes: ' + M.bad.join(' | '));
    ok(model(put('cm.glb', box(50, 170, 30)), { kind: 'character' }).bad.some(b => /centimetres/.test(b)), 'a character 170 units tall reads as centimetres');
    ok(model(put('float.glb', box(0.5, 0.5, 0.5, 0.3))).bad.some(b => /above the ground/.test(b)), 'a model 0.3 m above the ground is refused');
    const op = put('open.glb', box(0.5, 0.5, 0.5, 0, false, true)); ok(model(op).notes.some(n => /not watertight/.test(n)) && !model(op).bad.length && model(op, { watertight: true }).bad.some(b => /not watertight/.test(b)), 'open edges are flagged, refused only with --watertight');
    ok(model(put('guy.glb', box(0.5, 1.8, 0.3)), { rig: true, kind: 'character' }).bad.some(b => /no rig/.test(b)) && !model(put('rigged.glb', box(0.5, 1.8, 0.3, 0, true)), { rig: true, kind: 'character' }).bad.length, 'a rig is required when asked for, and found when skinned');
    const many = put('many.glb', box(0.1, 0.1, 0.1, 0, false, false, 1800)); ok(model(many, { route: 'roblox' }).bad.some(b => /over the roblox budget/.test(b)) && !model(many, { route: 'film' }).bad.length, '21,600 triangles: over a Roblox mesh, fine for film');
    fs.writeFileSync(path.join(md, 'q.obj'), 'v 0 0 0\nv 1 0 0\nv 1 1 0\nv 0 1 0\nf 1 2 3 4\n'); ok(measure(readOBJ(path.join(md, 'q.obj'))).tris === 2, 'an OBJ quad is two triangles');
    ok(budget('mobile', 'character', 'normal') === 20000, 'mobile halves the budget');
    // a character's model in a project needs a rig and its sheet height
    fs.mkdirSync(path.join(p, 'make', 'models'), { recursive: true }); fs.writeFileSync(path.join(p, 'make', 'models', 'M1-mara.glb'), box(0.5, 1.2, 0.3));
    fs.writeFileSync(path.join(p, 'make', 'models', 'M1-sword.glb'), box(0.1, 1.0, 0.05)); fs.mkdirSync(path.join(p, 'assets', 'raw'), { recursive: true }); fs.writeFileSync(path.join(p, 'assets', 'raw', 'download.glb'), box(50, 170, 30, -85));
    M = model(p); ok(M.bad.some(b => /M1-mara\.glb: 1\.20 m tall, the sheet says 1\.7 m/.test(b)) && M.bad.some(b => /M1-mara\.glb: no rig/.test(b)), 'a cast character model is held to its sheet height and needs a rig: ' + M.bad.join(' | '));
    ok(!M.bad.some(b => /M1-sword|download/.test(b)) && M.count === 2, "her sword is a prop, not her, and a raw download in assets/ is not judged: " + M.bad.join(' | '));
    ok(!model(put('tower.glb', box(30, 400, 30)), { kind: 'level' }).bad.length && model(put('door.glb', box(90, 200, 5))).bad.some(b => /centimetres/.test(b)), 'a 400 m tower passes as a level, a door 200 units tall reads as centimetres');
  } finally { fs.rmSync(d, { recursive: true, force: true }) }
  const f = fail.filter(Boolean); if (f.length) { console.log('artcheck self-test: FAILED\n' + f.join('\n')); process.exit(2) }
  console.log('artcheck self-test: ok (sheet panels, grey, lock and outfit drift; plate cover, borders, rings, location match and rights; model metres, ground, watertight, rig and budget)');
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  const a = process.argv.slice(2), o = {}, pos = []; for (let i = 0; i < a.length; i++) if (a[i].startsWith('--')) { const k = a[i].slice(2); o[k] = a[i + 1] === undefined || a[i + 1].startsWith('--') ? true : a[++i] } else pos.push(a[i]);
  const [cmd, t] = pos, use = 'node scripts/artcheck.mjs sheet|plate|model <project or file> | lock <project> <id> --yes "..." | test';
  if (cmd === 'test') selfTest();
  else if (!t || !fs.existsSync(t)) { console.error(use); process.exit(1) }
  else if (cmd === 'sheet') report('Sheets', sheet(t, o));
  else if (cmd === 'lock') { const L = lock(t, pos[2], o.yes); console.log(`Locked ${pos[2]}: outfit "${L.outfit}", sheet ${L.sheet.slice(0, 8)}, on ${L.on}.`) }
  else if (cmd === 'plate' || cmd === 'picture') report(cmd === 'plate' ? 'Plates' : 'Picture', plate(t, cmd === 'picture' && !o.shape ? { ...o, own: true } : o)); // picture: any one still (covers the frame, no border or ring)
  else if (cmd === 'model') report('Models', model(t, o));
  else { console.error(use); process.exit(1) }
}
