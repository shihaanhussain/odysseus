#!/usr/bin/env node
// Diagrams as frames: a small spec becomes an editorial SVG in the film's palette, checked before render, then built up
// node by node on the words of the voice.
//   node scripts/diagram.mjs draw spec.json --out frame.svg [--size 1920x1080]
//   node scripts/diagram.mjs reveal spec.json --words words.json --out <folder> [--size 1920x1080]
//        words.json: [{ w, s, e }] (captime.mjs or whisper word times). Each node appears on the first word that names it;
//        writes step-01.svg... (one per node) and reveal.json with each step's time, for the edit list.
// spec.json: { "type": "flow" | "tree" | "cycle", "title": "...", "nodes": [{ "id", "label" }], "links": [["from", "to", "label?"]],
//              "highlight": "<one node id>", "palette": { "ink", "paper", "accent" } }  (palette: the chosen style's colours)
// The rules (guides/vfx.md, "Diagrams"): one highlighted node, flat ink lines, no shadows or gradients, every label fits its
// box, no box overlaps another or leaves the frame. A spec that breaks one is refused with the reason before anything is drawn.
// Built from: cathrynlavery/diagram-design (MIT), its editorial diagram rules (one focal node, flat marks, a check before render).
import './oops.js'; // plain-English errors
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const FS = 34, CH = FS * 0.56, BW = 340, LINES = 3; // font size, average glyph width, box width, most lines a label may take
function wrap(label) { const words = String(label).split(/\s+/), max = Math.floor((BW - 40) / CH), out = []; let l = '';
  for (const w of words) { if (w.length > max) return null; if ((l + ' ' + w).trim().length > max) { out.push(l); l = w } else l = (l + ' ' + w).trim() }
  if (l) out.push(l); return out.length > LINES ? null : out }

export function check(spec) {
  const probs = [], ids = new Set((spec.nodes || []).map(n => n.id));
  if (!['flow', 'tree', 'cycle'].includes(spec.type)) probs.push(`type "${spec.type}" is not flow, tree or cycle`);
  if (!(spec.nodes || []).length) probs.push('no nodes');
  if ((spec.nodes || []).length > 9) probs.push(`${spec.nodes.length} nodes: a frame reads at most 9; split it into two frames`);
  for (const n of spec.nodes || []) { if (!n.id) probs.push('a node has no id'); if (!wrap(n.label ?? n.id)) probs.push(`"${String(n.label).slice(0, 40)}..." is too long: it does not fit its box in ${LINES} lines; shorten it`) }
  for (const l of spec.links || []) for (const e of l.slice(0, 2)) if (!ids.has(e)) probs.push(`a link goes to "${e}", which is not a node`);
  const h = [].concat(spec.highlight || []); if (h.length !== 1) probs.push(`one highlight, not ${h.length}: the eye needs one place to land`); else if (!ids.has(h[0])) probs.push(`the highlight "${h[0]}" is not a node`);
  return probs;
}
function layout(spec, W, H) {
  const N = spec.nodes, top = spec.title ? 200 : 90, pos = {};
  const bh = n => 40 + wrap(n.label ?? n.id).length * FS * 1.2;
  if (spec.type === 'cycle') { const r = Math.min(W, H - top) / 2 - 140, cx = W / 2, cy = top + (H - top) / 2; N.forEach((n, i) => { const a = -Math.PI / 2 + i * 2 * Math.PI / N.length; pos[n.id] = { x: cx + r * Math.cos(a) - BW / 2, y: cy + r * Math.sin(a) - bh(n) / 2 } }) }
  else if (spec.type === 'tree') {
    const kids = {}, has = new Set(); for (const [a, b] of spec.links || []) { (kids[a] ||= []).push(b); has.add(b) }
    const lv = {}, q = N.filter(n => !has.has(n.id)).map(n => [n.id, 0]); for (const n of N) if (!q.length) q.push([n.id, 0]);
    while (q.length) { const [id, d] = q.shift(); if (lv[id] !== undefined) continue; lv[id] = d; for (const k of kids[id] || []) q.push([k, d + 1]) }
    for (const n of N) if (lv[n.id] === undefined) lv[n.id] = 0;
    const rows = Math.max(...Object.values(lv)) + 1, byLv = {}; for (const n of N) (byLv[lv[n.id]] ||= []).push(n);
    for (const [d, ns] of Object.entries(byLv)) ns.forEach((n, i) => { pos[n.id] = { x: (W / (ns.length + 1)) * (i + 1) - BW / 2, y: top + (H - top - 60) / rows * (+d + .5) - bh(n) / 2 } });
  } else { const per = Math.max(1, Math.floor((W - 80) / (BW + 90))), rows = Math.ceil(N.length / per);
    N.forEach((n, i) => { const r = Math.floor(i / per), c = i % per, inRow = Math.min(per, N.length - r * per), gap = (W - inRow * BW) / (inRow + 1); pos[n.id] = { x: gap + c * (BW + gap), y: top + (H - top - 60) / rows * (r + .5) - bh(n) / 2 } }) }
  for (const n of N) { pos[n.id].w = BW; pos[n.id].h = bh(n) }
  return pos;
}
function overlaps(pos, W, H) {
  const p = [], v = Object.entries(pos);
  for (const [id, b] of v) if (b.x < 0 || b.y < 0 || b.x + b.w > W || b.y + b.h > H) p.push(`"${id}" leaves the frame`);
  for (let i = 0; i < v.length; i++) for (let j = i + 1; j < v.length; j++) { const [a, A] = v[i], [b, B] = v[j]; if (A.x < B.x + B.w + 20 && B.x < A.x + A.w + 20 && A.y < B.y + B.h + 20 && B.y < A.y + A.h + 20) p.push(`"${a}" and "${b}" overlap`) }
  return p;
}
function svg(spec, pos, W, H, show) {
  const P = { ink: '#1f1a14', paper: '#f2ede2', accent: '#c0392b', ...(spec.palette || {}) }, h = [].concat(spec.highlight)[0], on = id => !show || show.has(id), c = id => ({ x: pos[id].x + pos[id].w / 2, y: pos[id].y + pos[id].h / 2 });
  const edge = (a, b) => { const A = c(a), B = c(b), dx = B.x - A.x, dy = B.y - A.y, cut = (bx, t) => { const s = Math.min(Math.abs((bx.w / 2 + 8) / (dx || 1e-9)), Math.abs((bx.h / 2 + 8) / (dy || 1e-9))); return t ? { x: B.x - dx * s, y: B.y - dy * s } : { x: A.x + dx * s, y: A.y + dy * s } }; return [cut(pos[a], 0), cut(pos[b], 1)] };
  const L = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">`, `<defs><marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="${P.ink}"/></marker></defs>`, `<rect width="${W}" height="${H}" fill="${P.paper}"/>`];
  if (spec.title) L.push(`<text x="${W / 2}" y="120" text-anchor="middle" font-family="Georgia, serif" font-size="54" fill="${P.ink}">${esc(spec.title)}</text>`);
  for (const [a, b, lab] of spec.links || []) { if (!on(a) || !on(b)) continue; const [s, e] = edge(a, b); L.push(`<line x1="${s.x.toFixed(1)}" y1="${s.y.toFixed(1)}" x2="${e.x.toFixed(1)}" y2="${e.y.toFixed(1)}" stroke="${P.ink}" stroke-width="3" marker-end="url(#arr)"/>`); if (lab) L.push(`<text x="${((s.x + e.x) / 2).toFixed(1)}" y="${((s.y + e.y) / 2 - 14).toFixed(1)}" text-anchor="middle" font-family="Georgia, serif" font-style="italic" font-size="28" fill="${P.ink}">${esc(lab)}</text>`) }
  for (const n of spec.nodes) { if (!on(n.id)) continue; const b = pos[n.id], hi = n.id === h, lines = wrap(n.label ?? n.id);
    L.push(`<rect x="${b.x.toFixed(1)}" y="${b.y.toFixed(1)}" width="${b.w}" height="${b.h.toFixed(1)}" fill="${hi ? P.accent : P.paper}" stroke="${P.ink}" stroke-width="${hi ? 4 : 3}"/>`);
    lines.forEach((t, i) => L.push(`<text x="${(b.x + b.w / 2).toFixed(1)}" y="${(b.y + 20 + FS * 1.2 * (i + .8)).toFixed(1)}" text-anchor="middle" font-family="Georgia, serif" font-size="${FS}" fill="${hi ? P.paper : P.ink}">${esc(t)}</text>`)) }
  return L.concat('</svg>').join('\n') + '\n';
}
const norm = s => String(s).toLowerCase().replace(/[^a-z0-9']+/g, ' ').trim();
export function times(spec, words) {
  const ws = words.map(w => ({ t: norm(w.w ?? w.word ?? w.text), s: +(w.s ?? w.start) })).filter(w => w.t);
  return spec.nodes.map(n => { const want = norm(n.label ?? n.id).split(' ');
    for (let i = 0; i + want.length <= ws.length; i++) if (want.every((x, k) => ws[i + k].t.replace(/'s$/, '') === x || ws[i + k].t === x + 's')) return { id: n.id, label: n.label ?? n.id, t: ws[i].s };
    return { id: n.id, label: n.label ?? n.id, t: null } });
}

if (process.argv[1] && ((a, b) => { try { return fs.realpathSync(path.resolve(a)) === fs.realpathSync(b) } catch { return path.resolve(a) === b } })(process.argv[1], fileURLToPath(import.meta.url))) {
  try {
    const a = process.argv.slice(2), o = {}, pos = [];
    for (let i = 0; i < a.length; i++) if (a[i].startsWith('--')) o[a[i].slice(2)] = a[i + 1] === undefined || a[i + 1].startsWith('--') ? true : a[++i]; else pos.push(a[i]);
    const [cmd, file] = pos; if (!['draw', 'reveal'].includes(cmd) || !file || !o.out) throw Error('node scripts/diagram.mjs draw spec.json --out frame.svg | reveal spec.json --words words.json --out <folder>');
    const spec = JSON.parse(fs.readFileSync(file, 'utf8')), [W, H] = String(o.size || '1920x1080').split('x').map(Number);
    const probs = check(spec); let P = null; if (!probs.length) { P = layout(spec, W, H); probs.push(...overlaps(P, W, H)) }
    if (probs.length) { console.error(`Not drawn: ${probs.length} problem(s)\n${probs.map(p => '  - ' + p).join('\n')}`); process.exit(2) }
    if (cmd === 'draw') { fs.mkdirSync(path.dirname(path.resolve(o.out)), { recursive: true }); fs.writeFileSync(o.out, svg(spec, P, W, H)); console.log(`Drew ${o.out}: ${spec.nodes.length} nodes, ${(spec.links || []).length} links, highlight "${[].concat(spec.highlight)[0]}". Look at it at the size it will play before it goes in the edit.`); process.exit(0) }
    if (!o.words) throw Error('reveal needs --words words.json (captime.mjs or whisper word times)');
    const T = times(spec, JSON.parse(fs.readFileSync(o.words, 'utf8'))), last = Math.max(0, ...T.map(x => x.t ?? 0));
    const order = T.map((x, i) => ({ ...x, t: x.t ?? last, named: x.t !== null, i })).sort((p, q) => p.t - q.t || p.i - q.i);
    fs.mkdirSync(o.out, { recursive: true }); const shown = new Set(), steps = [];
    order.forEach((x, k) => { shown.add(x.id); const f = `step-${String(k + 1).padStart(2, '0')}.svg`; fs.writeFileSync(path.join(o.out, f), svg(spec, P, W, H, new Set(shown))); steps.push({ step: k + 1, node: x.id, label: x.label, at: +x.t.toFixed(2), file: f, named: x.named }) });
    fs.writeFileSync(path.join(o.out, 'reveal.json'), JSON.stringify({ size: [W, H], steps }, null, 2));
    console.log(steps.map(s => `${s.label.toLowerCase()} ${s.at.toFixed(2)}${s.named ? '' : '  (never named in the voice: shown with the last one; name it or cut it)'}`).join('\n') + `\nWrote ${steps.length} steps and reveal.json in ${o.out}. Each step holds until the next; render them as one shot (render.mjs) or cut them in the edit list.`);
  } catch (e) { if (e?.code) throw e; throw Error(String(e?.message || e).trim().split(/\r?\n/).map(s => s.replace(/\.$/, '')).join('; ')) }
}
