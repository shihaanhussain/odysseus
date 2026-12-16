#!/usr/bin/env node
// Panels: one grid picture made at once (faces and rooms stay the same across panels) cut into exact panels, one panel made again and
// pasted back without touching the others, and finished panels laid out as a comic page or a storyboard sheet. guides/storyboard.md.
//   node scripts/panels.mjs cut grid.png --grid 2x2 --out panels/                       panel1.png ... panelN.png, left to right, top to bottom
//   node scripts/panels.mjs paste grid.png --grid 2x2 --panel 3 --from new.png --out grid2.png   only that panel's area changes
//   node scripts/panels.mjs page p1.png p2.png ... --layout 2x2 [--gutter 12] [--colour white] --out page.png
//   node scripts/panels.mjs balloons page.png --lines lines.json [--grid 2x2] [--rtl yes] [--out page.svg] [--pdf page.pdf]
//       editable speech balloons off the faces, in reading order; lines.json: [{panel, text, at:[x,y] mouth, avoid:[[x,y,w,h] faces]}]
import './oops.js'; // plain-English errors
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const opts = list => { const o = { _: [] }; for (let i = 0; i < list.length; i++) { const k = list[i]; if (!k.startsWith('--')) { o._.push(k); continue } const v = list[++i]; if (v === undefined) throw Error(`${k} needs a value after it`); o[k.slice(2)] = v } return o };
const ff = (...a) => { const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...a], { encoding: 'utf8' }); if (r.error) throw Error('ffmpeg is needed and was not found'); if (r.status) throw Error('ffmpeg stopped: ' + (r.stderr || '').trim().split('\n').pop()) };
const size = f => { if (!f || !fs.existsSync(f)) throw Error('Picture not found: ' + f); const r = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', f], { encoding: 'utf8' }).stdout.trim().split(',').map(Number); if (!r[0]) throw Error('Not a picture ffprobe can read: ' + f); return { w: r[0], h: r[1] } };
const grid = g => { const m = /^(\d+)x(\d+)$/.exec(g || ''); if (!m) throw Error('--grid columns x rows, e.g. 2x2 or 3x2'); return { cols: +m[1], rows: +m[2] } };
// the box of panel n (1-based, left to right, top to bottom): exact pixel edges, so panels tile the picture with nothing lost
export function box(W, H, cols, rows, n) { const c = (n - 1) % cols, r = Math.floor((n - 1) / cols), x0 = Math.round(c * W / cols), x1 = Math.round((c + 1) * W / cols), y0 = Math.round(r * H / rows), y1 = Math.round((r + 1) * H / rows); return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } }

function cut(o) {
  const pic = o._[1], { w, h } = size(pic), { cols, rows } = grid(o.grid), out = o.out || pic.replace(/\.\w+$/, '-panels'); fs.mkdirSync(out, { recursive: true });
  for (let n = 1; n <= cols * rows; n++) { const b = box(w, h, cols, rows, n); ff('-i', pic, '-vf', `crop=${b.w}:${b.h}:${b.x}:${b.y}`, '-frames:v', '1', path.join(out, `panel${n}.png`)) }
  const b = box(w, h, cols, rows, 1); console.log(`${cols * rows} panels of ${b.w}x${b.h} cut from ${path.basename(pic)}: ${path.resolve(out)}`);
}
function paste(o) {
  const pic = o._[1], { w, h } = size(pic), { cols, rows } = grid(o.grid), n = Number(o.panel); if (!(n >= 1 && n <= cols * rows)) throw Error(`--panel must be 1 to ${cols * rows}`);
  size(o.from); const b = box(w, h, cols, rows, n), out = o.out || pic.replace(/(\.\w+)$/, `-p${n}$1`);
  ff('-i', pic, '-i', o.from, '-filter_complex', `[1]scale=${b.w}:${b.h}:flags=lanczos[p];[0][p]overlay=${b.x}:${b.y}:format=auto`, '-frames:v', '1', out);
  console.log(`panel ${n} replaced (${b.w}x${b.h} at ${b.x},${b.y}); the other panels are untouched: ${path.resolve(out)}`);
}
function page(o) {
  const pics = o._.slice(1); if (!pics.length) throw Error('node scripts/panels.mjs page p1.png p2.png ... --layout 2x2 --out page.png');
  const { cols, rows } = grid(o.layout || `${Math.min(pics.length, 2)}x${Math.ceil(pics.length / 2)}`); if (pics.length > cols * rows) throw Error(`${pics.length} panels do not fit a ${cols}x${rows} layout`);
  const { w, h } = size(pics[0]), g = Number(o.gutter ?? 12), W = cols * w + (cols + 1) * g, H = rows * h + (rows + 1) * g, colour = o.colour || 'white', out = o.out || 'page.png';
  const inputs = pics.flatMap(p => ['-i', p]), chain = pics.map((_, i) => `[${i + 1}]scale=${w}:${h}[s${i}]`).join(';');
  let last = '0', steps = []; pics.forEach((_, i) => { const x = g + (i % cols) * (w + g), y = g + Math.floor(i / cols) * (h + g), next = i === pics.length - 1 ? 'out' : `o${i}`; steps.push(`[${last}][s${i}]overlay=${x}:${y}[${next}]`); last = next });
  ff('-f', 'lavfi', '-i', `color=c=${colour}:s=${W}x${H}`, ...inputs, '-filter_complex', `${chain};${steps.join(';')}`, '-map', '[out]', '-frames:v', '1', out);
  console.log(`page: ${W}x${H}, ${pics.length} panels in a ${cols}x${rows} layout, ${g} px gutters: ${path.resolve(out)}`);
}
// Speech balloons that stay editable (SVG), placed off faces and in reading order; idea from stockedge/manga-generator (MIT),
// rewritten small: try spots on a 24 px grid inside the panel, nearest the top and the reading slot, never over a face box,
// another balloon or the panel edge; a later balloon sits right of or below the one before (left to right; --rtl for manga).
export function place(P, lines, { rtl = false, fs: F } = {}) {
  const out = [], warn = [], over = (a, b, m = 6) => a.x < b.x + b.w + m && b.x < a.x + a.w + m && a.y < b.y + b.h + m && b.y < a.y + a.h + m;
  for (const [i, L] of lines.entries()) {
    const b = P[L.panel - 1]; if (!b) { warn.push(`line ${i + 1}: no panel ${L.panel}`); continue; }
    const fs0 = F || Math.max(14, Math.round(b.w * 0.034)), prev = out.filter(x => x.panel === L.panel).at(-1), avoid = (L.avoid || []).map(([x, y, w, h]) => ({ x, y, w, h }));
    let best = null;
    for (const cap of [18, 22, 14, 26, 10]) { if (best) break;
      const lines2 = []; for (const w of String(L.text).split(/\s+/)) { const l = lines2.at(-1); if (l && (l + ' ' + w).length <= cap) lines2[lines2.length - 1] = l + ' ' + w; else lines2.push(w); }
      const w = Math.round(Math.max(...lines2.map(s => s.length)) * fs0 * 0.56 + fs0 * 1.6), h = Math.round(lines2.length * fs0 * 1.2 + fs0 * 1.2);
      if (w > b.w - 24 || h > b.h * 0.6) continue;
      for (let y = b.y + 12; y + h <= b.y + b.h - 12; y += 24) for (let x = b.x + 12; x + w <= b.x + b.w - 12; x += 24) {
        const c = { x, y, w, h }, rx = rtl ? b.x + b.w - (x + w) : x - b.x;
        if (avoid.some(a => over(c, a)) || out.some(o => over(c, o))) continue;
        if (prev && !(y >= prev.y + prev.h * 0.5 || (rtl ? x + w <= prev.x + prev.w * 0.4 : x >= prev.x + prev.w * 0.6) && y >= prev.y - 12)) continue;
        const score = (y - b.y) * 1.2 + rx * (prev ? 0.3 : 1) + (L.at ? Math.hypot(x + w / 2 - L.at[0], y + h - L.at[1]) * 0.4 : 0);
        if (!best || score < best.score) best = { ...c, score, text: lines2, fs: fs0 };
      }
    }
    if (!best) { warn.push(`line ${i + 1} (panel ${L.panel}) does not fit off the faces: shorten it or move it to the next panel`); continue; }
    out.push({ panel: L.panel, ...best, at: L.at, kind: L.at ? 'speech' : 'caption' });
  }
  return { out, warn };
}
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
function balloons(o) {
  const pic = o._[1], { w: W, h: H } = size(pic); if (!o.lines) throw Error('--lines lines.json: [{ "panel": 1, "text": "...", "at": [x, y], "avoid": [[x, y, w, h]] }]');
  const { cols, rows } = grid(o.grid || '1x1'), P = Array.from({ length: cols * rows }, (_, i) => box(W, H, cols, rows, i + 1));
  const { out, warn } = place(P, JSON.parse(fs.readFileSync(o.lines, 'utf8')), { rtl: o.rtl === 'yes', fs: o.font ? +o.font : 0 });
  const g = out.map((b, i) => { const cx = b.x + b.w / 2, r = b.kind === 'speech' ? Math.min(b.h / 2, b.fs) : 2;
    const tail = b.at ? (() => { const bx = Math.max(b.x + r + 8, Math.min(b.x + b.w - r - 8, b.at[0])), by = b.y + b.h - 1, d = Math.hypot(b.at[0] - bx, b.at[1] - by) || 1, k = Math.min(0.7, 90 / d), tx = bx + (b.at[0] - bx) * k, ty = by + (b.at[1] - by) * k; return `<polygon points="${bx - 9},${by} ${bx + 9},${by} ${tx.toFixed(0)},${ty.toFixed(0)}" fill="white" stroke="black" stroke-width="2.5"/><line x1="${bx - 7}" y1="${by}" x2="${bx + 7}" y2="${by}" stroke="white" stroke-width="4"/>`; })() : '';
    return `<g id="balloon${i + 1}">${tail.replace(/<line[^>]*>/, '')}<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="${r}" fill="white" stroke="black" stroke-width="2.5"/>${tail.match(/<line[^>]*>/)?.[0] || ''}<text x="${cx}" y="${b.y + b.fs * 1.45}" font-family="Comic Neue, Comic Sans MS, Arial, sans-serif" font-size="${b.fs}" text-anchor="middle">${b.text.map((t, j) => `<tspan x="${cx}" dy="${j ? b.fs * 1.2 : 0}">${esc(t)}</tspan>`).join('')}</text></g>`; }).join('\n');
  const svgOut = o.out || pic.replace(/\.\w+$/, '-lettered.svg'), href = path.relative(path.dirname(path.resolve(svgOut)), path.resolve(pic)).split(path.sep).join('/');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><image href="${esc(href)}" xlink:href="${esc(href)}" width="${W}" height="${H}"/>\n${g}\n</svg>\n`;
  fs.writeFileSync(svgOut, svg); console.log(`${out.length} balloons on ${path.basename(pic)}: ${path.resolve(svgOut)} (each balloon is its own group: edit the words in any text or SVG editor)`);
  for (const m of warn) console.log('  ' + m);
  if (warn.length) process.exitCode = 2;
  if (o.pdf) { // print the lettered page to PDF with the browser Odysseus already uses (no Python)
    const html = svgOut.replace(/\.svg$/, '') + '.print.html'; fs.writeFileSync(html, `<!DOCTYPE html><style>@page{size:${W}px ${H}px;margin:0}body{margin:0}</style>${svg}`);
    return import('./browser.mjs').then(({ findBrowser }) => { fs.rmSync(o.pdf, { force: true }); const b = findBrowser(); if (!b) throw Error('PDF needs Chrome, Edge or Chromium; the SVG is written'); const r = spawnSync(b, ['--headless=new', '--disable-gpu', '--no-pdf-header-footer', `--print-to-pdf=${path.resolve(o.pdf)}`, pathToFileURL(path.resolve(html)).href], { encoding: 'utf8', timeout: 120000 }); fs.rmSync(html, { force: true }); if (!fs.existsSync(o.pdf)) throw Error('the browser did not write the PDF: ' + (r.stderr || '').trim().split('\n').pop()); console.log(`PDF: ${path.resolve(o.pdf)}`); });
  }
}

if (process.argv[1] &&((a, b) => { try { return fs.realpathSync(path.resolve(a)) === fs.realpathSync(b) } catch { return path.resolve(a) === b } })(process.argv[1], fileURLToPath(import.meta.url))) {
  try {
    const o = opts(process.argv.slice(2)), c = o._[0];
    if (c === 'cut') cut(o); else if (c === 'paste') paste(o); else if (c === 'page') page(o); else if (c === 'balloons') await balloons(o);
    else throw Error('Use cut, paste, page or balloons (node scripts/panels.mjs cut grid.png --grid 2x2)');
  } catch (e) { if (e?.code) throw e; throw Error(String(e?.message || e).trim().split(/\r?\n/).map(s => s.replace(/\.$/, '')).join('; ')) }
}
