#!/usr/bin/env node
// Every special delivery measured against its own spec before it is called ready: a file named "HDR" or "360" that is not one passes
// every other check and fails on the screen it was made for. guides/production.md, "Every version against its spec". Needs ffmpeg.
//   node scripts/specs.mjs check <file or folder> --as cinema|dcp|hdr|360|dome|surround|spatial|restored|subtitles|sdh|described|plain
//        [--from original.mp4] (restored)  [--voice voice.wav] (surround: the talking sits in the centre)
//        [--speech film.en.srt] (described)  [--master film.srt] (subtitles)          exit 0 fits, 2 names every fault
//   node scripts/specs.mjs project <project>     every row of deliver.md that says ready, sent or done, the press kit, the festivals' own
//        rules, and any file in out/ that is itself HDR, 360, 5.1 or named as a special version. project.mjs runs it by itself at the
//        finish and deliver stages, the watchdog names it in its review, and each new run adds one line to logs/specs.md
//   node scripts/specs.mjs keep <project> <file> --because "the maker's reason"      a fault kept on purpose: counted aloud, never hidden
//   node scripts/specs.mjs list                  each spec in plain words
//   node scripts/specs.mjs test
// What it cannot say: how a file looks or sounds on the real screen. Play it there once (a cinema, a dome, a headset, an HDR TV).
import './oops.js'; // plain-English errors
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { langOf } from './mouth.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const sh = (cmd, a, big) => { const r = spawnSync(cmd, a, { encoding: big ? 'buffer' : 'utf8', maxBuffer: 1 << 30 }); if (r.error) throw Error(r.error.code === 'ENOENT' ? `${cmd} is needed and was not found: install ffmpeg (guides/tools/ffmpeg.md)` : `${cmd} stopped: ${r.error.message}`); return r };
const r2 = x => String(+(+x).toFixed(2)), db = x => (x <= -120 ? 'silence' : x.toFixed(1) + ' dB');
export const LIST = {
  cinema: 'the master a cinema package is made from: 24 (or 25, 48) fps, a cinema frame size (2K or 4K flat, scope or full), 48 kHz sound',
  dcp: 'the package itself, a folder: ASSETMAP, packing list and playlist, every file there, its size and SHA-1 as the packing list says, JPEG 2000 in XYZ, 24-bit 48 kHz sound, picture and sound the same length',
  hdr: 'HDR10: 10-bit or more, BT.2020, PQ, the mastering-screen and brightest-pixel tags there, and no pixel brighter than the tag says',
  360: 'a 360 film: twice as wide as tall, 3840 wide or more, tagged as 360, left and right edges meet, the poles close to one point',
  dome: 'a dome master: square, 2048 or more (4096 is usual), one circle, black outside it',
  surround: '5.1: six channels at 48 kHz in the order L R C LFE Ls Rs, none dead, only bass in the LFE, and no clipping when a stereo TV folds it down',
  spatial: 'first-order ambisonics (AmbiX): four channels W Y Z X at 48 kHz, W carrying the whole sound, SN3D levels',
  restored: 'an old film cleaned: frame for frame the original\'s length, framing, brightness and detail, no less steady, and the original untouched',
  subtitles: 'one language\'s subtitles: every cue translated, on the master\'s times, short enough to read (translate.mjs --check); in the film\'s own language, every line there and on time',
  sdh: 'captions for deaf viewers: every spoken line there and on time, and the sounds written too',
  described: 'audio description: said only where nobody speaks, short enough to say in its gap',
  plain: 'any other version: the file is there, opens, and has picture and sound'
};

// the tables in a project's sheet, read once here: { heading, cols, rows } (shoot.mjs and rights.mjs read their sheets with this too)
export function tables(text) {
  const out = []; let h = '', cols = null;
  for (const line of String(text).split(/\r?\n/)) {
    if (/^#+ /.test(line)) { h = line.replace(/^#+ /, ''); cols = null; continue }
    if (!line.trim().startsWith('|')) { if (cols && line.trim()) cols = null; continue }
    const cells = line.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim());
    if (cells.every(c => /^:?-+:?$/.test(c))) continue;
    if (!cols) { cols = cells; out.push({ h, cols, rows: [] }); continue }
    out[out.length - 1].rows.push(cells);
  }
  return { tables: out, skipped: [...String(text).matchAll(/^#+ (.+)\r?\n+not needed/gim)].map(m => m[1].trim()) };
}
// which spec a version is held to, from its name in deliver.md or its file name
export function kindOf(name) {
  const t = String(name).toLowerCase();
  if (/\bdcp\b|cinema package/.test(t)) return 'dcp';
  if (/audio.?descri|\bdescribed\b/.test(t)) return 'described';
  if (/\bsdh\b|deaf|hard of hearing/.test(t)) return 'sdh';
  if (/\.(srt|vtt)\b/.test(t) || /^(subtitles?|captions?)\b/.test(t)) return 'subtitles';
  if (/\brestor/.test(t)) return 'restored';
  if (/(^|[^a-z])dome([^a-z]|$)|planetarium|fulldome/.test(t)) return 'dome';
  if (/(^|[^\dx])360([^\dpx]|$)/.test(t)) return '360';
  if (/ambisonic|ambix|spatial (sound|audio)/.test(t)) return 'spatial';
  if (/(^|\D)5\.1(\D|$)|(^|[^a-z])surround([^a-z]|$)/.test(t)) return 'surround';
  if (/(^|[^a-z])hdr(10)?([^a-z]|$)/.test(t)) return 'hdr';
  if (/cinema master/.test(t)) return 'cinema';
  return 'plain';
}
// the same for a file nobody named as a version: a word in a film's title is not a spec ("rusty-knife-restoration.mp4", "turn-360.mp4"),
// so it goes by a strict ending (film.hdr.mp4, film.360.youtube.mp4), its restoration record, its tags and its channels
const ENDS = { hdr: 'hdr', hdr10: 'hdr', 360: '360', dome: 'dome', '5.1': 'surround', surround: 'surround', spatial: 'spatial', ambix: 'spatial', restored: 'restored' };
export function kindOfFile(f) {
  const n = path.basename(f).toLowerCase(); if (/\.(srt|vtt)$/.test(n)) return /[._-]sdh[._-]/.test(n) ? 'sdh' : /audio.?descri|\.ad\./.test(n) ? 'described' : 'subtitles'; if (!/\.\w{2,4}$/.test(n) && /\bdcp\b/.test(n)) return 'dcp';
  const m = /\.(hdr10|hdr|360|dome|5\.1|surround|spatial|ambix|restored)(\.(youtube|shorts|reels|tiktok|facebook|square|feed))?\.\w{2,4}$/.exec(n); if (m) return ENDS[m[1]];
  if (fs.existsSync(f + '.restore.json')) return 'restored'; if (!/\.(mp4|mov|mkv|webm|mxf|m4v|wav|flac|m4a)$/.test(n) || !fs.existsSync(f)) return 'plain';
  const q = probe(f); return q.side.some(s => /spherical/i.test(s.side_data_type)) ? '360' : /smpte2084|arib-std-b67/.test(q.v?.color_transfer || '') ? 'hdr' : q.a?.channels === 6 ? 'surround' : 'plain';
}
export function probe(f) {
  const r = sh('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', f]); let j = {}; try { j = JSON.parse(r.stdout) } catch { }
  const S = j.streams || [], v = S.find(s => s.codec_type === 'video' && !(s.disposition || {}).attached_pic), a = S.find(s => s.codec_type === 'audio'), q = s => { const [x, y] = String(s || '0/1').split('/').map(Number); return y ? x / y : 0 };
  return { v, a, fps: v ? q(v.r_frame_rate) : 0, secs: +(v?.duration || j.format?.duration || a?.duration || 0), ok: r.status === 0 && S.length > 0, side: v?.side_data_list || [] };
}
const gray = (f, at, W, H) => sh('ffmpeg', ['-v', 'error', '-ss', String(Math.max(0, at)), '-i', f, '-frames:v', '1', '-vf', `scale=${W}:${H},format=gray`, '-f', 'rawvideo', '-'], true).stdout;
export const chan = (f, af = '') => { const L = [...sh('ffmpeg', ['-hide_banner', '-nostats', '-i', f, '-map', '0:a:0', '-af', (af ? af + ',' : '') + 'astats=measure_overall=none', '-f', 'null', '-']).stderr.matchAll(/Channel: \d+[\s\S]*?RMS level dB: (-?[\d.]+|-inf|nan)/g)].map(m => isFinite(+m[1]) ? +m[1] : -200); if (!L.length) throw Error(`the sound of ${path.basename(f)} could not be measured`); return L };
export const loud = (f, af) => { const e = sh('ffmpeg', ['-hide_banner', '-nostats', '-i', f, '-map', '0:a:0', '-af', `${af ? af + ',' : ''}ebur128=peak=true`, '-f', 'null', '-']).stderr; return { peak: +((e.match(/True peak:\s*Peak:\s*(-?[\d.]+)/) || [])[1] ?? NaN), lufs: +(((e.match(/I:\s*(-?[\d.]+) LUFS/g) || []).pop() || '').match(/-?[\d.]+/) || [NaN])[0] } };

// PQ code value (0 to 1) to light in nits; a film's brightest pixel and brightest frame average, read from the luma
const nits = e => { const p = Math.max(0, e) ** (1 / 78.84375), n = Math.max(0, p - 0.8359375) / (18.8515625 - 18.6875 * p); return 10000 * n ** (1 / 0.1593017578125) };
// the brightest frame average, one small frame at a time: a long film held whole does not fit in memory (its own process, so that pqLight can wait for it)
function light(f, pre) {
  const N = 160 * 90, size = N * 3, lut = Float64Array.from({ length: 1024 }, (_, v) => nits(Math.min(1, (v - 64) / 876))), b = Buffer.alloc(size); let at = 0, n = 0, fall = 0;
  const p = spawn('ffmpeg', ['-v', 'error', '-i', f, '-map', '0:v:0', '-vf', pre + 'format=yuv420p10le,scale=160:90:flags=area', '-f', 'rawvideo', '-'], { stdio: ['ignore', 'pipe', 'inherit'] });
  p.on('error', e => { console.error(e.message); process.exitCode = 1 }); p.on('close', () => console.log(JSON.stringify({ n, fall })));
  p.stdout.on('data', c => { for (let o = 0; o < c.length;) { const k = Math.min(size - at, c.length - o); c.copy(b, at, o, o + k); at += k; o += k; if (at === size) { let s = 0; for (let i = 0; i < N; i++) s += lut[b.readUInt16LE(i * 2) & 1023]; fall = Math.max(fall, s / N); at = 0; n++ } } });
}
export function pqLight(f, vf = '') {
  const pre = vf ? vf + ',' : '', r = sh('ffmpeg', ['-v', 'error', '-i', f, '-map', '0:v:0', '-vf', pre + 'format=yuv420p10le,signalstats,metadata=print:key=lavfi.signalstats.YMAX:file=-', '-f', 'null', '-']);
  let top = 0, fall = 0; for (const m of r.stdout.matchAll(/YMAX=(\d+)/g)) top = Math.max(top, +m[1]);
  const l = sh(process.execPath, [fileURLToPath(import.meta.url), 'light', f, pre]); let g = {}; try { g = JSON.parse(l.stdout) } catch { } if (!top || !g.n) throw Error(`the light of ${path.basename(f)} could not be measured: ${(r.stderr || l.stderr || 'no picture came out').trim().split('\n').pop()}`);
  fall = g.fall;
  return { cll: Math.round(nits(Math.min(1, (top - 64) / 876))), fall: Math.round(fall) };
}

const CINEMA = { '1998x1080': '2K flat', '2048x858': '2K scope', '2048x1080': '2K full', '3996x2160': '4K flat', '4096x1716': '4K scope', '4096x2160': '4K full' };
function cinema(f) {
  const p = probe(f), bad = [], notes = []; if (!p.v) return { bad: ['no picture in it'], notes, say: path.basename(f) + ': no picture.' };
  const fps = +p.fps.toFixed(3), size = `${p.v.width}x${p.v.height}`;
  if (![24, 25, 48].includes(fps)) bad.push(`${fps} fps: cinemas play 24 (or 25, 48). Conform it, do not just relabel it.`);
  if (!CINEMA[size]) bad.push(`${size}: a 2K cinema frame is 1998x1080 (flat, 1.85) or 2048x858 (scope, 2.39). DCP-o-matic pads or scales it; check nothing important is cut.`); else notes.push(CINEMA[size]);
  if (!p.a) bad.push('no sound: a cinema package needs at least stereo, 48 kHz.'); else if (+p.a.sample_rate !== 48000) bad.push(`sound at ${p.a.sample_rate} Hz: cinema sound is 48 kHz, 24-bit.`);
  if (p.a && p.a.channels < 6) notes.push(`${p.a.channels} channel(s): fine for a small room; in a 5.1 mix the talking comes from the centre speaker (masters.mjs surround)`);
  return { bad, notes, say: `${path.basename(f)}: ${size}, ${fps} fps, ${p.a ? p.a.channels + ' channels at ' + p.a.sample_rate + ' Hz' : 'no sound'}.` };
}
// a cinema package: its three lists agree with each other and with the files
function dcp(dir) {
  const bad = [], notes = [];
  if (!fs.statSync(dir).isDirectory()) { const c = cinema(dir); return { bad: ['this is a film file, not a cinema package: a package is a folder with an ASSETMAP. Make it with DCP-o-matic (free), then list the folder', ...c.bad], notes: c.notes } }
  const am = ['ASSETMAP.xml', 'ASSETMAP'].map(n => path.join(dir, n)).find(x => fs.existsSync(x)); if (!am) return { bad: ['no ASSETMAP in the folder: it is not a cinema package, or a file was left behind'], notes };
  const tag = (x, t) => [...x.matchAll(new RegExp(`<(?:\\w+:)?${t}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:\\w+:)?${t}>`, 'g'))].map(m => m[1].trim()), id = x => (tag(x, 'Id')[0] || '').toLowerCase();
  const files = new Map(tag(fs.readFileSync(am, 'utf8'), 'Asset').map(x => [id(x), (tag(x, 'Path')[0] || '').replace(/^file:\/\/\/?/, '')])), safe = p => p && !p.includes('..') && !path.isAbsolute(p), there = p => safe(p) && fs.existsSync(path.join(dir, p));
  for (const [i, p] of files) if (!there(p)) bad.push(`${p || i} is on the ASSETMAP and not in the folder: copy the whole package again`);
  const xml = [...files].filter(([, p]) => /\.xml$/i.test(p) && there(p)).map(([i, p]) => ({ i, p, t: fs.readFileSync(path.join(dir, p), 'utf8') })), pkl = xml.filter(x => /<(\w+:)?PackingList[\s>]/.test(x.t)), cpl = xml.filter(x => /<(\w+:)?CompositionPlaylist[\s>]/.test(x.t));
  if (!pkl.length) bad.push('no packing list (PKL): the cinema server cannot check the files'); if (!cpl.length) bad.push('no playlist (CPL): there is nothing for the cinema to play');
  const packed = new Set();
  for (const k of pkl) for (const x of tag(k.t, 'Asset')) {
    const i = id(x), p = files.get(i); packed.add(i); if (!p) { bad.push(`the packing list names ${i}, which is not on the ASSETMAP`); continue } if (!there(p)) continue;
    const f = path.join(dir, p), size = fs.statSync(f).size, want = +(tag(x, 'Size')[0] || -1); if (size !== want) { bad.push(`${p} is ${size} bytes and the packing list says ${want}: a broken copy. Copy it again`); continue }
    if (hash(f, 'sha1', 'base64') !== tag(x, 'Hash')[0]) bad.push(`${p} does not match its SHA-1 in the packing list: a broken copy or a changed file. Make or copy the package again`);
  }
  for (const c of cpl) {
    if (!packed.has(c.i)) bad.push(`${c.p} is not on the packing list`);
    notes.push(`"${tag(c.t, 'ContentTitleText')[0] || 'no title'}", ${/smpte-ra\.org/.test(c.t) ? 'SMPTE' : 'Interop'}`); if (/<(\w+:)?KeyId/.test(c.t)) notes.push('encrypted: each cinema needs its own key (KDM) for its dates');
    const reels = tag(c.t, 'Reel'); if (!reels.length) bad.push(`${c.p} has no reel`);
    reels.forEach((r, n) => {
      const part = k => { const x = tag(r, k)[0]; if (!x) return null; const [a, b] = (tag(x, 'EditRate')[0] || '24 1').split(/\s+/).map(Number), d = +(tag(x, 'Duration')[0] ?? tag(x, 'IntrinsicDuration')[0]); return { i: id(x), fps: a / (b || 1), secs: d / (a / (b || 1)) } }, V = part('MainPicture') || part('MainStereoscopicPicture'), S = part('MainSound');
      if (!V) return void bad.push(`reel ${n + 1} has no picture`); if (![24, 25, 30, 48].includes(V.fps)) bad.push(`reel ${n + 1} runs at ${r2(V.fps)} fps: cinemas play 24 (or 25, 48)`);
      if (!S) bad.push(`reel ${n + 1} has no sound: some cinema servers refuse a silent reel; put silence in it`); else if (!(Math.abs(V.secs - S.secs) <= 1 / V.fps)) bad.push(`reel ${n + 1}: ${r2(V.secs)} s of picture and ${r2(S.secs)} s of sound`);
      for (const [what, x] of [['picture', V], ['sound', S]]) {
        if (!x) continue; const p = files.get(x.i); if (!p) { bad.push(`reel ${n + 1}: its ${what} is not in this package (a version file needs the original package beside it)`); continue } if (!there(p)) continue;
        const f = path.join(dir, p), q = probe(f); if (!q.ok) { bad.push(`${p} does not open`); continue }
        if (what === 'picture') { if (!q.v) { bad.push(`${p} has no picture in it`); continue } const z = `${q.v.width}x${q.v.height}`, mb = fs.statSync(f).size * 8 / 1e6 / Math.max(V.secs, 1e-6); if (q.v.codec_name !== 'jpeg2000') bad.push(`${p}: the picture is ${q.v.codec_name}, not JPEG 2000`); else if (!/^xyz12/.test(q.v.pix_fmt || '')) bad.push(`${p}: the colour is ${q.v.pix_fmt}, not 12-bit XYZ: skin goes wrong on a cinema screen`); if (!CINEMA[z]) bad.push(`${p}: ${z} is not a cinema frame (${Object.keys(CINEMA).join(', ')})`); if (mb > 250 && V.secs >= 1) bad.push(`${p}: ${Math.round(mb)} megabits a second, over the 250 a cinema server plays`) }
        else if (!q.a) bad.push(`${p} has no sound in it`); else if (+q.a.sample_rate !== 48000 || !/s24/.test(q.a.codec_name)) bad.push(`${p}: ${q.a.codec_name} at ${q.a.sample_rate} Hz: cinema sound is 24-bit at 48 kHz`);
      }
    });
  }
  return { bad, notes };
}
function hdr(f) {
  const p = probe(f), bad = [], notes = [], v = p.v; if (!v) return { bad: ['no picture in it'], notes };
  const hlg = v.color_transfer === 'arib-std-b67'; if (!/(10|12|16)(le|be)?$/.test(v.pix_fmt || '')) bad.push(`8-bit picture (${v.pix_fmt}): HDR needs 10 bits, or the skies band`);
  if (v.color_transfer !== 'smpte2084' && !hlg) bad.push(`the brightness curve is ${v.color_transfer || 'not tagged'}, not PQ or HLG: a TV shows it as an ordinary film. Make it again: masters.mjs hdr`);
  if (v.color_primaries !== 'bt2020') bad.push(`the colours are tagged ${v.color_primaries || 'nothing'}, not BT.2020`); if (hlg) notes.push('HLG: carries no brightness tags, and needs none'); if (bad.length || hlg) return { bad, notes };
  let sd = p.side; if (!sd.some(s => /light level/i.test(s.side_data_type))) { const r = sh('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-read_intervals', '%+#1', '-show_frames', '-of', 'json', f]); try { sd = [...sd, ...(JSON.parse(r.stdout).frames[0].side_data_list || [])] } catch { } }
  const m = sd.find(s => /mastering display/i.test(s.side_data_type)), l = sd.find(s => /light level/i.test(s.side_data_type)), q = x => { const [a, b = 1] = String(x).split('/').map(Number); return a / b };
  if (!m) bad.push('no mastering-screen tag: the TV guesses how to fit the picture. Make it again: masters.mjs hdr'); if (!l || !+l.max_content) bad.push('no brightest-pixel tag (MaxCLL): the TV guesses. Make it again: masters.mjs hdr'); if (bad.length) return { bad, notes };
  const g = pqLight(f), top = q(m.max_luminance); notes.push(`brightest pixel ${g.cll} nits (tag ${l.max_content}), brightest frame average ${g.fall} nits (tag ${l.max_average})`);
  if (g.cll > +l.max_content * 1.15 + 5) bad.push(`its brightest pixel is ${g.cll} nits and the tag says ${l.max_content}: a TV that trusts the tag clips the highlights. Make it again: masters.mjs hdr`);
  if (g.cll > top * 1.15 + 5) bad.push(`its brightest pixel is ${g.cll} nits, over the ${Math.round(top)} nit screen it says it was graded on`);
  if (g.cll <= 230) notes.push('nothing in it is brighter than an ordinary film\'s white: an HDR file, not an HDR picture. Say so to whoever ordered HDR');
  return { bad, notes };
}
function pano(f) {
  const p = probe(f), bad = [], notes = [], v = p.v; if (!v) return { bad: ['no picture in it'], notes }; const W = v.width, H = v.height;
  if (Math.abs(W - 2 * H) > 2) return { bad: [`${W}x${H}: a 360 picture is twice as wide as tall`], notes };
  if (W < 3840) bad.push(`${W}x${H}: only about a quarter of the width is seen at once, so under 3840 wide it looks blurred in a headset. Render it larger; enlarging adds nothing`);
  if (!p.side.some(s => /spherical/i.test(s.side_data_type) && /equirect/i.test(s.projection || ''))) bad.push('not tagged as 360: players show it as a flat, bent picture. Tag it: node scripts/masters.mjs 360tag <file>');
  // measured on a copy 1024 wide: an enlarged picture has soft neighbours and one hard edge there, which is no fault of the stitch
  // (limits set on the eight real panoramas that come with Blender, and on ordinary pictures stretched to 2:1)
  let seam = 0, step = 0, pole = 0, mid = 0, seen = 0;
  for (const k of [0.1, 0.5, 0.9]) {
    const W = 1024, H = 512, b = gray(f, p.secs * k - 0.02, W, H); if (b.length < W * H) continue; seen++;
    const col = (x, y) => { let s = 0; for (let i = 0; i < H; i++) s += Math.abs(b[i * W + x] - b[i * W + y]); return s / H }, sd = y => { let s = 0, q = 0; for (let x = 0; x < W; x++) { const c = b[y * W + x]; s += c; q += c * c } return Math.sqrt(Math.max(0, q / W - (s / W) ** 2)) };
    const st = []; for (let i = 1; i < 60; i++) { const x = Math.floor(i * W / 60); st.push(col(x, x + 1)) } st.sort((a, c) => a - c);
    seam = Math.max(seam, col(0, W - 1)); step = Math.max(step, st[st.length >> 1]); pole = Math.max(pole, sd(0), sd(H - 1)); mid = Math.max(mid, sd(H >> 1));
  }
  if (!seen) return { bad: [...bad, 'no picture could be read from it'], notes }; if (seam > 8 && seam > 2.5 * step) bad.push(`the left and right edges do not meet (${r2(seam)} levels apart; neighbours inside are ${r2(step)}): a line stands behind the viewer. Fix the stitch, or it is not a 360 picture`);
  if (pole > 14 && pole > 0.45 * mid) bad.push(`the top or bottom row is not one point (it varies by ${r2(pole)} levels): straight up or down pinches or tears. It is a flat picture stretched to 2:1, or the poles were not painted`);
  notes.push(`${W}x${H}, edges ${r2(seam)} levels apart, poles vary by ${r2(pole)}`); return { bad, notes };
}
function dome(f) {
  const p = probe(f), bad = [], notes = [], v = p.v; if (!v) return { bad: ['no picture in it'], notes }; const W = v.width, H = v.height;
  if (W !== H) return { bad: [`${W}x${H}: a dome master is square, one circle inside it (masters.mjs dome makes one from a 360 film)`], notes };
  if (W < 2048) bad.push(`${W}x${H}: domes take 4096x4096, small ones 2048x2048; less is soft on a ceiling`); if (![24, 25, 30, 60].includes(Math.round(p.fps))) bad.push(`${r2(p.fps)} fps: domes play 30 or 60 (ask the dome)`); else if (p.fps < 29) notes.push(`${r2(p.fps)} fps: most domes play 30 or 60; ask the dome`);
  let out = 0, rim = 0, seen = 0; const S = 512;
  for (const k of [0.1, 0.5, 0.9]) { const b = gray(f, p.secs * k - 0.02, S, S); if (b.length < S * S) continue; seen++; let a = 0, n = 0, r = 0, m = 0; for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const d = Math.hypot(x + 0.5 - S / 2, y + 0.5 - S / 2) / (S / 2); if (d > 1.02) { a += b[y * S + x]; n++ } else if (d > 0.9 && d < 0.97) { r += b[y * S + x]; m++ } } out = Math.max(out, a / n); rim = Math.max(rim, r / m) }
  if (!seen) return { bad: [...bad, 'no picture could be read from it'], notes }; if (out > 6) bad.push(`the corners outside the circle are not black (${r2(out)} of 255): they light the dome's rim and the audience. Mask them (masters.mjs dome does)`); if (rim < 3) notes.push('the picture is black near the rim: is the horizon dark on purpose?'); notes.push(`${W}x${H}, ${r2(p.fps)} fps`); return { bad, notes };
}
const SIX = ['left', 'right', 'centre', 'LFE', 'left surround', 'right surround'];
function surround(f, o) {
  const p = probe(f), bad = [], notes = [], a = p.a; if (!a) return { bad: ['no sound in it'], notes };
  if (a.channels !== 6) return { bad: [`${a.channels} channel(s): 5.1 is six (L R C LFE Ls Rs). A stereo mix renamed is not 5.1: masters.mjs surround builds it from the stems`], notes };
  if (!/^5\.1/.test(a.channel_layout || '')) bad.push(`the channels are labelled "${a.channel_layout || 'nothing'}", not 5.1: players may send the talking to the wrong speaker`); if (+a.sample_rate !== 48000) bad.push(`${a.sample_rate} Hz: sound for picture is 48 kHz`);
  const L = chan(f), hi = chan(f, 'highpass=f=300,highpass=f=300'); L.forEach((x, i) => { if (x < -70) i === 3 ? notes.push('the LFE is silent: fine if no low hit was meant') : bad.push(`the ${SIX[i]} speaker is silent`) });
  if (L[3] > -70 && hi[3] > L[3] - 9) bad.push(`the LFE (channel 4) carries ordinary sound, not only bass: the channel order is wrong (it is L R C LFE Ls Rs), or it was never filtered`);
  const d = loud(f, 'pan=stereo|c0=c0+0.707*c2+0.707*c4|c1=c1+0.707*c2+0.707*c5'); if (d.peak > 0) bad.push(`folded down to stereo it peaks at ${d.peak} dBTP: it clips on a TV or a laptop. Bring the mix down ${r2(d.peak + 1)} dB`); notes.push(`folded to stereo: ${d.lufs} LUFS, peak ${d.peak} dBTP`);
  if (o.voice && fs.existsSync(o.voice)) {
    const env = (src, af) => { const b = sh('ffmpeg', ['-v', 'error', '-i', src, '-map', '0:a:0', '-af', af, '-ac', '1', '-ar', '4000', '-f', 's16le', '-'], true).stdout, n = Math.floor(b.length / 400), E = new Float64Array(n); for (let k = 0; k < n; k++) { let s = 0; for (let j = 0; j < 200; j++) s += b.readInt16LE((k * 200 + j) * 2) ** 2; E[k] = Math.sqrt(s / 200) } return E }, V = env(o.voice, 'anull');
    const C = [0, 1, 2, 4, 5].map(c => [c, corr(env(f, `pan=mono|c0=c${c}`), V)]).sort((x, y) => y[1] - x[1]), mid = C.find(x => x[0] === 2)[1];
    if (C[0][0] !== 2 && C[0][1] - mid > 0.1) bad.push(`the talking follows the ${SIX[C[0][0]]} speaker, not the centre: people at the side hear it from the wall. Put the voice in the centre`); else notes.push('the talking follows the centre speaker');
  }
  return { bad, notes };
}
function corr(A, B) { const n = Math.min(A.length, B.length); let a = 0, b = 0, s = 0, x = 0, y = 0; for (let i = 0; i < n; i++) { a += A[i]; b += B[i] } a /= n; b /= n; for (let i = 0; i < n; i++) { s += (A[i] - a) * (B[i] - b); x += (A[i] - a) ** 2; y += (B[i] - b) ** 2 } return x && y ? s / Math.sqrt(x * y) : 0 }
function spatial(f) {
  const p = probe(f), bad = [], notes = [], a = p.a; if (!a) return { bad: ['no sound in it'], notes }; if (a.channels !== 4) return { bad: [`${a.channels} channel(s): first-order ambisonics is four (W Y Z X)`], notes };
  if (+a.sample_rate !== 48000) bad.push(`${a.sample_rate} Hz: it is 48 kHz`); const L = chan(f), e = L.map(x => 10 ** (x / 10)), r = (e[1] + e[2] + e[3]) / Math.max(e[0], 1e-20);
  if (L[0] < -70) bad.push('the first channel (W, the whole sound) is silent: the order is wrong (AmbiX is W Y Z X)'); else if (r > 1.5) bad.push(`the direction channels are ${r2(10 * Math.log10(r))} dB over W: this is the old FuMa level or order, not AmbiX (W Y Z X, SN3D), so everything sounds placed wrong. Export it as AmbiX`); else if (r < 0.02) notes.push('almost nothing in the direction channels: it sounds the same all round');
  notes.push(`W ${db(L[0])}, Y ${db(L[1])}, Z ${db(L[2])}, X ${db(L[3])}. A video site also needs the spatial-sound tag inside the film file, which Odysseus does not write (guides/production.md)`); return { bad, notes };
}
export function hash(f, how = 'sha256', as = 'hex') { const h = crypto.createHash(how), fd = fs.openSync(f, 'r'), b = Buffer.alloc(1 << 22); for (let n; (n = fs.readSync(fd, b, 0, b.length, null)) > 0;) h.update(b.subarray(0, n)); fs.closeSync(fd); return h.digest(as) }
function restored(f, o) {
  const bad = [], notes = []; let R = null; try { R = JSON.parse(fs.readFileSync(f + '.restore.json', 'utf8')) } catch { }
  const from = o.from || (R && path.resolve(path.dirname(f), R.from)); if (!from || !fs.existsSync(from)) return { bad: [`${from ? `the original ${from} is not there` : 'its original is not named'}: a restoration is judged beside its original and never replaces it. Give it (--from, or in deliver.md write "restored.mp4 (from original.mp4)"), or make the copy with masters.mjs restore, which records it`], notes };
  if (R && hash(from) !== R.sha256) bad.push(`the original ${path.basename(from)} has changed since the restoration was made: put the untouched original back from its archive copy`); else if (!R) notes.push('no record of what was done: masters.mjs restore writes one; for work done elsewhere, write the steps down beside it');
  const count = x => +(sh('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-count_packets', '-show_entries', 'stream=nb_read_packets', '-of', 'csv=p=0', x]).stdout.match(/\d+/) || [0])[0], A = probe(from), B = probe(f); if (!A.v || !B.v) return { bad: ['no picture in it'], notes };
  const na = count(from), nb = count(f); if (na !== nb || Math.abs(A.fps - B.fps) > 0.01) bad.push(`${nb} frames at ${r2(B.fps)} fps and the original has ${na} at ${r2(A.fps)}: frames were added or dropped. A restoration keeps every frame at its own speed; a smoothed copy is a separate version, said to be one`);
  if (A.a && !B.a) bad.push('the original has sound and this has none');
  const W = 320, H = Math.max(2, Math.round(W * A.v.height / A.v.width / 2) * 2), cr = [], ed = [], med = z => [...z].sort((x, y) => x - y)[z.length >> 1], edge = q => { const G = []; for (let y = 1; y < H; y++) for (let x = 1; x < W; x++) G.push(Math.abs(q[y * W + x] - q[y * W + x - 1]) + Math.abs(q[y * W + x] - q[(y - 1) * W + x])); G.sort((u, v) => u - v); return G[Math.floor(G.length * 0.98)] }, avg = q => q.reduce((s, x) => s + x, 0) / q.length; let light = 0, n = 0;
  for (let k = 0; k < 8; k++) { const t = A.secs * (k + 0.5) / 8, a = gray(from, t, W, H), b = gray(f, t, W, H); if (a.length < W * H || b.length < W * H) continue; const g = edge(a); if (g > 8) { cr.push(corr(a, b)); ed.push(edge(b) / g) } light += avg(b) - avg(a); n++ }
  if (!n) return { bad: [...bad, 'the two could not be read side by side'], notes }; const c = med(cr), e = med(ed); if (cr.length && c < 0.85) bad.push(`the picture is not the original's (${r2(c)} alike, 0.85 is the least): it was reframed, or something was painted in. Nothing is invented in a restoration`);
  if (ed.length && e < 0.6) bad.push(`edges keep ${Math.round(e * 100)}% of their sharpness (60% is the least): faces turn to wax. Clean it less`); if (n && Math.abs(light / n) > 20) bad.push(`it is ${Math.round(Math.abs(light / n))} levels ${light > 0 ? 'brighter' : 'darker'} than the original: a new grade is a separate choice, said out loud`);
  const flick = x => { const s = sh('ffmpeg', ['-v', 'error', '-i', x, '-map', '0:v:0', '-vf', 'scale=1:1:flags=area,format=gray16le', '-f', 'rawvideo', '-'], true).stdout, d = []; for (let i = 4; i + 1 < s.length; i += 2) d.push(Math.abs(s.readUInt16LE(i) - 2 * s.readUInt16LE(i - 2) + s.readUInt16LE(i - 4)) / 257); d.sort((u, v) => u - v); return d.length ? d[Math.floor(d.length * 0.75)] : 0 }, fa = flick(from), fb = flick(f);
  if (fb > fa * 1.15 + 0.1) bad.push(`its light flickers more than the original's (${r2(fb)} against ${r2(fa)}): a step made it worse; leave that step out`);
  notes.push(`${nb} frames${ed.length ? `, ${Math.round(e * 100)}% of the edge sharpness kept` : ''}, flicker ${r2(fa)} before and ${r2(fb)} after${R ? '; steps: ' + R.steps.join(', ') : ''}`); return { bad, notes };
}
const cuesOf = f => { const sec = t => { const m = t.trim().match(/(?:(\d+):)?(\d+):(\d+)[,.](\d+)/); return m ? +(m[1] || 0) * 3600 + +m[2] * 60 + +m[3] + +m[4].padEnd(3, '0') / 1000 : NaN }; return fs.readFileSync(f, 'utf8').replace(/\r/g, '').split(/\n\s*\n/).map(b => { const L = b.split('\n'), i = L.findIndex(l => l.includes('-->')); if (i < 0) return null; const [a, z] = L[i].split('-->'); return { s: sec(a), e: sec(z), t: L.slice(i + 1).join(' ').trim() } }).filter(Boolean) };
const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`, SOUND = /\[[^\]]*\]|\([^)]*\)|♪[^♪]*♪?/g;
// which language a caption file is in: what the sheet says, else its name (film.es.srt, film.es.sdh.srt), else its own words ('' when they do not tell)
const bare = t => t.replace(SOUND, ' ').trim(), TAG = /\.([a-z]{2})(-[a-z]{2,4})?(?:\.sdh)?\.srt$/i, CODES = 'ar bg bn cs da de el en es et fa fi fil fr he hi hr hu id is it ja ko lt lv ms nl no pl pt ro ru sk sl sr sv sw ta te th tr uk ur vi zh'.split(' ');
const codeOf = s => { const x = String(s || '').trim().toLowerCase(); if (/^[a-z]{2}(-[a-z]{2,4})?$/.test(x)) return x.slice(0, 2); return x && CODES.find(c => ['en', c].some(l => { const n = new Intl.DisplayNames([l], { type: 'language' }).of(c).toLowerCase(); return x === n || x.startsWith(n + ' ') })) || '' };
const spoken = c => { const t = c.map(x => bare(x.t)).join(' '); for (const [s, l] of [['Hangul', 'ko'], ['Hiragana', 'ja'], ['Han', 'zh'], ['Devanagari', 'hi'], ['Greek', 'el'], ['Thai', 'th'], ['Hebrew', 'he']]) if (new RegExp(`\\p{Script=${s}}`, 'u').test(t)) return l; return langOf(t.split(/\s+/)) };
const wordsIn = (() => { const S = new Intl.Segmenter(undefined, { granularity: 'word' }); return t => new Set([...S.segment(bare(t).toLowerCase())].filter(x => x.isWordLike).map(x => x.segment)) })();
// every spoken line of the master is there, at its time. Extra sounds, a speaker's name, a line split in two or two joined are no fault.
// words: compare the words too (the same language); without it only the times can be compared
function lines(c, master, words) {
  const C = c.filter(x => bare(x.t)).map(x => ({ ...x, w: wordsIn(x.t) })), M = master.map(x => ({ ...x, w: wordsIn(x.t) })).filter(x => x.w.size), over = (x, m) => Math.min(x.e, m.e) - Math.max(x.s, m.s), share = (w, m) => [...m.w].filter(k => w.has(k)).length / m.w.size, best = (L, by) => L.reduce((a, x) => !a || by(x) > by(a) ? x : a, null), bad = [], moved = [], late = d => `${r2(Math.abs(d))} s ${d > 0 ? 'late' : 'early'}`;
  for (const m of M) {
    const near = C.filter(x => over(x, m) > (words ? -0.5 : 0.1)); let hit;
    if (!words) hit = best(near, x => over(x, m)); else { hit = best(near.filter(x => share(x.w, m) >= 0.6), x => share(x.w, m) + over(x, m) / 1e3); if (!hit && near.length && share(new Set(near.flatMap(x => [...x.w])), m) >= 0.5) continue; if (!hit && m.w.size > 2) hit = best(C.filter(x => share(x.w, m) >= 0.6), x => -Math.abs(x.s - m.s)) }
    if (!hit) { bad.push(`${clock(m.s)}: the line "${m.t.slice(0, 50)}" is missing`); continue }
    const a = hit.s - m.s, z = hit.e - m.e; if (Math.abs(a) > 0.2 && Math.abs(a - z) < 0.3) moved.push([m, a]); else if (Math.abs(a) > 0.5 && Math.abs(z) > 0.5 && a * z > 0) moved.push([m, a]);
  }
  const mid = moved.map(x => x[1]).sort((x, y) => x - y)[moved.length >> 1], together = moved.filter(x => Math.abs(x[1] - mid) < 0.15);
  if (together.length > 1 && together.length >= M.length * 0.6) bad.push(`its lines come ${late(mid)}: it was timed to another cut. Move them all by that much`); else for (const [m, a] of moved) if (Math.abs(a) > 0.5) bad.push(`${clock(m.s)}: the line "${m.t.slice(0, 50)}" comes ${late(a)}`);
  return bad;
}
function subtitles(f, o) {
  const bad = [], notes = []; if (!/\.srt$/i.test(f)) return { bad: [`${path.basename(f)}: give the .srt file (a film with burned-in words is its own version: list it by its own name)`], notes };
  const master = o.master && path.resolve(o.master) !== path.resolve(f) ? o.master : null, c = cuesOf(f), m = master ? cuesOf(master) : [], T = TAG.exec(f), N = master && TAG.exec(master), mine = codeOf(o.lang) || (T ? T[1].toLowerCase() : '') || spoken(c), film = master ? (N ? N[1].toLowerCase() : '') || spoken(m) : '';
  const copied = m.filter(x => wordsIn(x.t).size > 2 && c.some(y => bare(y.t) === bare(x.t))).length, most = copied > m.length / 2, same = !!master && (mine && film ? mine === film : most); // no language told apart: the same words are the same language, and that is said
  if (same && !(mine && film)) notes.push(`it has the words of ${path.basename(master)}, so it was read as the film's own language: if it should be a translation, it is not one yet`);
  const r = spawnSync(process.execPath, [path.join(here, 'translate.mjs'), '--check', f, ...(master && !same && !o.sdh ? ['--from', master] : [])], { encoding: 'utf8' });
  const said = r.stdout.split('\n').filter(l => /^FIX/.test(l)).map(l => l.replace(/^FIX\s+/, '')), pace = x => (o.sdh || same) && /characters|lines; two at most/.test(x); // the film's own words are not shortened: how fast they read is said, not refused
  if (r.status) { bad.push(...said.filter(x => !pace(x))); notes.push(...said.filter(pace)) } if (r.status && !said.length) bad.push('translate.mjs --check could not read it'); if (!c.length) bad.push('no cues in it'); c.forEach((x, i) => { if (i && x.s < c[i - 1].e - 0.001) bad.push(`cue ${i + 1} starts before cue ${i} ends (${clock(x.s)})`) });
  if (master && same) bad.push(...lines(c, m, !(T?.[2] || N?.[2]) || T?.[2]?.toLowerCase() === N?.[2]?.toLowerCase())); else if (master && o.sdh) { if (most) bad.push(`${copied} line(s) are still in the film's own words ("${m.find(x => wordsIn(x.t).size > 2 && c.some(y => bare(y.t) === bare(x.t))).t.slice(0, 40)}"): translate them`); bad.push(...lines(c, m, false)) }
  if (o.sdh) { const n = c.filter(x => x.t.match(SOUND)).length; if (!n) bad.push('no sound is written in it ([door slams], ♪): captions for deaf viewers say what is heard, not only what is said'); else notes.push(`${n} sound(s) written`) }
  notes.push(`${c.length} cues${master ? ', compared with ' + path.basename(master) : '; no master beside it, so its times and missing lines were not compared'}`); return { bad, notes };
}
function described(f, o) {
  const bad = [], notes = []; if (!/\.srt$/i.test(f)) { const p = probe(f); if (!p.a) return { bad: ['no sound in it'], notes }; if (Math.max(...chan(f)) < -60) bad.push('the described track is silent'); notes.push('only its sound was checked: list the description\'s own .srt to have every gap checked'); return { bad, notes } }
  const c = cuesOf(f); if (!c.length) return { bad: ['no cues in it'], notes }; const said = o.speech && fs.existsSync(o.speech) ? cuesOf(o.speech).filter(x => x.t.replace(SOUND, '').trim()) : null;
  for (const x of c) { const w = x.t.split(/\s+/).filter(Boolean).length, d = x.e - x.s; if (w / Math.max(d, 0.1) > 3.2) bad.push(`${clock(x.s)}: ${w} words in ${r2(d)} s is too fast to say; about ${Math.floor(d * 2.8)} fit`); const hit = said && said.find(y => Math.min(x.e, y.e) - Math.max(x.s, y.s) > 0.3); if (hit) bad.push(`${clock(x.s)}: it talks over "${hit.t.slice(0, 40)}" (${clock(hit.s)}): move it into the gap, or shorten it`) }
  notes.push(`${c.length} descriptions${said ? ', compared with the spoken lines' : '; no captions of the speech beside it, so talking over the film was not checked (--speech)'}`); return { bad, notes };
}
function plain(f, o) {
  if (/\.(md|txt|pdf|docx?)$/i.test(f)) return { bad: fs.statSync(f).size ? [] : ['the file is empty'], notes: [] };
  const p = probe(f); if (!p.ok) return { bad: ['it does not open'], notes: [] }; const still = p.v && /png|mjpeg|webp|bmp|tiff/.test(p.v.codec_name);
  return { bad: p.v && !p.a && !still && !o.silent ? ['no sound in it (a film silent on purpose: "silent": true in project.json)'] : [], notes: [p.v ? `${p.v.width}x${p.v.height}${still ? '' : ', ' + r2(p.secs) + ' s'}` : `${r2(p.secs)} s of sound`] };
}
const RUN = { cinema, dcp, hdr, 360: pano, dome, surround, spatial, restored, subtitles, sdh: (f, o) => subtitles(f, { ...o, sdh: true }), described, plain };
export function checkFile(kind, f, o = {}) {
  if (!RUN[kind]) throw Error(`no spec called "${kind}": ${Object.keys(LIST).join(', ')}`); if (!fs.existsSync(f)) return { bad: ['the file is not there'], notes: [] }; if (fs.statSync(f).isDirectory() && kind !== 'dcp') return { bad: ['this is a folder: give the file'], notes: [] };
  return RUN[kind](f, o);
}

// ---- a whole project
const VER = 2, isNow = s => /\b(ready|sent|done)\b/i.test(s || '') && !/\bnot (ready|sent|done|yet)\b/i.test(s || ''), words = t => t.replace(/^#.*$/gm, '').replace(/<!--[\s\S]*?-->/g, '').split(/\s+/).filter(Boolean).length;
const PIC = /\.(png|jpe?g|webp|tiff?)$/i, VID = /\.(mp4|mov|mkv|webm|mxf|m4v)$/i;
function press(piece, f, bad) { // one line of the press kit
  const p = piece.toLowerCase(), limit = /logline/.test(p) ? 35 : /short synopsis/.test(p) ? 100 : /long synopsis/.test(p) ? 500 : 0;
  if (limit && /\.(md|txt)$/i.test(f)) { const n = words(fs.readFileSync(f, 'utf8')); if (!n) bad.push(`${piece}: the file is empty`); else if (n > limit) bad.push(`${piece}: ${n} words; ${limit} at most, or the programme cuts it for you`) }
  if (/still/.test(p)) { const L = fs.statSync(f).isDirectory() ? fs.readdirSync(f).filter(x => PIC.test(x)).map(x => path.join(f, x)) : [f]; if (L.length < 5) bad.push(`${piece}: ${L.length} picture(s); festivals and press ask for five`); for (const x of L) { const q = probe(x).v; if (!q || Math.max(q.width, q.height) < 1920) bad.push(`${path.basename(x)}: ${q ? q.width + 'x' + q.height : 'does not open'}; 1920 across at least, taken from the master`) } }
  if (/poster/.test(p) && PIC.test(f)) { const q = probe(f).v; if (!q) bad.push(`${piece}: does not open`); else if (Math.max(q.width, q.height) < 2000) bad.push(`${piece}: ${q.width}x${q.height}; under 2000 on the long side it prints soft`) }
}
export function projectCheck(d, { log = true } = {}) {
  const read = f => fs.existsSync(path.join(d, f)) ? fs.readFileSync(path.join(d, f), 'utf8') : '', P = JSON.parse(read('project.json') || '{}'), sheet = tables(read('deliver.md')), jobs = [], bad = [], notes = [], ran = [], seen = new Set();
  const T = h => sheet.tables.filter(t => t.h.toLowerCase().startsWith(h) && !sheet.skipped.includes(t.h)), at = (t, r, re) => { const i = t.cols.findIndex(c => re.test(c)); return i < 0 ? '' : r[i] || '' };
  const add = (name, cell, kind, more = {}) => { const m = /^`?([^`(]+?)`?\s*(?:\(from\s+`?([^`)]+)`?\))?$/.exec(cell) || [, cell]; if (/^https?:/i.test(m[1])) { notes.push(`${name}: a link, not opened here. Open it yourself, signed out`); return } const f = path.resolve(d, m[1]); if (seen.has(f + kind)) return; seen.add(f + kind); jobs.push({ name, f, kind, from: m[2] && path.resolve(d, m[2]), ...more }) };
  const own = cell => { const m = /^`?([^`(]+?)`?\s*(\(from\s.*)?$/.exec(cell); return m?.[2] ? 'restored' : kindOfFile(path.resolve(d, m ? m[1] : cell)) };
  for (const t of T('versions')) for (const r of t.rows) { const name = r[0]; if (!name || /<!--/.test(name) || !isNow(at(t, r, /^status/i))) continue; const cell = at(t, r, /^file/i); if (!cell || /<!--/.test(cell)) continue; let k = kindOf(name); if (k === 'plain') k = own(cell); if (k === 'subtitles' && VID.test(cell)) k = 'plain'; add(name, cell, k) }
  for (const t of T('languages')) for (const r of t.rows) { const name = r[0]; if (!name || /<!--/.test(name) || !isNow(at(t, r, /^status/i))) continue; const cell = at(t, r, /^file/i); if (cell) add(`${name}, ${at(t, r, /^language/i) || 'no language'}`, cell, kindOf(name) === 'plain' ? own(cell) : VID.test(cell) && kindOf(name) !== 'described' ? 'plain' : kindOf(name), { lang: at(t, r, /^language/i) }) }
  const outD = path.join(d, 'out'), out = fs.existsSync(outD) ? fs.readdirSync(outD).filter(f => !f.startsWith('.')) : [];
  for (const f of out) { const full = path.join(outD, f); if ([...seen].some(s => s.startsWith(full))) continue;
    if (/\.srt$/i.test(f)) { const m = /^(.*)\.([a-z]{2}(?:-[a-z]{2})?)\.srt$/i.exec(f); if (m && fs.existsSync(path.join(outD, m[1] + '.srt'))) add(f, 'out/' + f, 'subtitles'); continue }
    if (!VID.test(f) && !/\.(wav|flac|m4a)$/i.test(f)) continue; const k = kindOfFile(full); if (k !== 'plain') add(f, 'out/' + f, k) }
  // the talk these are held against: the master captions, and the voice stem
  const srt = f => { const base = f.replace(/(\.sdh)?(\.[a-z]{2}(-[a-z]{2,4})?)?(\.sdh)?\.srt$/i, ''), c = [base + '.srt', base + '.en.srt', ...['captions.srt', 'film.srt'].map(x => path.join(path.dirname(f), x))]; return c.find(x => path.resolve(x) !== path.resolve(f) && fs.existsSync(x)) }, voice = fs.existsSync(path.join(d, 'sound')) ? fs.readdirSync(path.join(d, 'sound')).filter(f => /^voice.*\.(wav|mp3|flac|m4a)$/i.test(f)).map(f => path.join(d, 'sound', f))[0] : null;
  const cf = path.join(d, 'logs', 'specs-cache.json'); let C = {}; try { C = JSON.parse(fs.readFileSync(cf, 'utf8')) } catch { } const N = {}; let fresh = 0; const stamp = f => { if (!f || !fs.existsSync(f)) return '-'; const walk = x => { const s = fs.statSync(x); return s.isDirectory() ? fs.readdirSync(x).sort().map(y => y + walk(path.join(x, y))).join() : `${s.size}@${Math.round(s.mtimeMs)}` }; return crypto.createHash('sha1').update(walk(f)).digest('hex') };
  const kept = P.specsKept || {};
  for (const j of jobs) {
    const master = srt(j.f), o = { from: j.from, voice, master, speech: master, lang: j.lang, silent: !!P.silent }, R = path.relative(d, j.f).split(path.sep).join('/'), key = [VER, j.kind, R, stamp(j.f), ...['subtitles', 'sdh', 'described'].includes(j.kind) ? [stamp(master), j.lang || ''] : [], ...j.kind === 'restored' ? [stamp(j.from), stamp(j.f + '.restore.json')] : [], ...j.kind === 'surround' ? [stamp(voice)] : [], o.silent].join('|');
    let r = j.kind === 'restored' ? null : C[key]; if (!r) { r = checkFile(j.kind, j.f, o); fresh++ } N[key] = { bad: r.bad, notes: r.notes };
    const keep = r.bad.length && kept[R] && fs.existsSync(j.f) ? kept[R] : ''; ran.push(`${R} as ${j.kind}: ${keep ? 'kept with ' + r.bad.length + ' fault(s)' : r.bad.length ? 'FAIL' : 'fits'}`);
    for (const b of r.bad) (keep ? notes : bad).push(`${j.name} (${R}, held to "${j.kind}"): ${b}${keep ? `. Kept: ${keep}` : ''}`); for (const n of r.notes || []) notes.push(`${j.name}: ${n}`);
    if (r.bad.length && !keep && fs.existsSync(j.f)) bad[bad.length - 1] += `. If the file is meant to be as it is: node scripts/specs.mjs keep "${path.relative(process.cwd(), d) || '.'}" "${R}" --because "the maker's reason"`;
  }
  for (const t of T('press')) for (const r of t.rows) { const name = r[0], cell = at(t, r, /^file/i); if (!name || /<!--/.test(name) || !isNow(at(t, r, /^status/i)) || !cell || /^https?:/i.test(cell) ) continue; const f = path.resolve(d, cell.replace(/`/g, '')); if (!fs.existsSync(f) && !/[\\/]|\.\w{2,4}$/.test(cell)) continue; /* words, not a file */ if (!fs.existsSync(f)) bad.push(`${name}: ${cell} is not there`); else press(name, f, bad); ran.push('press kit: ' + name) }
  const films = jobs.filter(j => VID.test(j.f) && fs.existsSync(j.f) && !/trailer|teaser/i.test(j.name)), secs = Math.max(0, ...films.map(j => probe(j.f).secs)), posted = P.posted || (P.done || {}).publish, today = new Date().toISOString().slice(0, 10);
  for (const t of T('festivals')) for (const r of t.rows) {
    const who = r[0]; if (!who || /<!--/.test(who)) continue; const rule = at(t, r, /premiere/i), max = +((at(t, r, /longest|running/i).match(/[\d.]+/) || [])[0] || 0), due = (at(t, r, /deadline/i).match(/\d{4}-\d{2}-\d{2}/) || [])[0], sent = /^(yes|sent)\b/i.test(at(t, r, /^sent/i)), subs = at(t, r, /subtitles/i); ran.push('festival: ' + who);
    if (posted && /(world|international|national|online|premiere)/i.test(rule) && !/^(no|none|not needed|any)\b/i.test(rule)) bad.push(`${who} asks for "${rule}", and the film has been public since ${posted}: it is not a premiere any more. Ask them before sending, or leave them out`);
    if (max && secs > max * 60) bad.push(`${who} takes ${max} minutes at most, and the film runs ${clock(secs)}`);
    if (due && due < today && !sent) bad.push(`${who}: the deadline ${due} has passed and it was not sent: take the row out, or write next year's date`);
    if (/^(yes|english|burned)/i.test(subs) && !jobs.some(j => /subtit|\.srt/i.test(j.name + j.f))) bad.push(`${who} asks for subtitles (${subs}), and no subtitled version or .srt is ready in deliver.md`);
  }
  const where = path.join(d, 'logs'); if (jobs.length && fs.existsSync(d)) { fs.mkdirSync(where, { recursive: true }); fs.writeFileSync(cf, JSON.stringify(N)) }
  if (log && ran.length && fresh) fs.appendFileSync(path.join(where, 'specs.md'), `${new Date().toISOString().slice(0, 16).replace('T', ' ')} | ${bad.length} fault(s) | ${ran.join('; ')}\n`);
  return { bad, notes, ran };
}

if (process.argv[1] && ((a, b) => { try { return fs.realpathSync(path.resolve(a)) === fs.realpathSync(b) } catch { return path.resolve(a) === b } })(process.argv[1], fileURLToPath(import.meta.url))) {
  const a = process.argv.slice(2), o = {}, pos = []; for (let i = 0; i < a.length; i++) if (a[i].startsWith('--')) o[a[i].slice(2)] = a[i + 1] === undefined || a[i + 1].startsWith('--') ? true : a[++i]; else pos.push(a[i]);
  const cmd = pos[0];
  if (cmd === 'light') light(a[1], a[2] || ''); // used by pqLight
  else if (cmd === 'test') import('./specs-test.mjs').then(m => process.exit(m.selfTest() ? 1 : 0));
  else if (cmd === 'list') { for (const [k, v] of Object.entries(LIST)) console.log(`${k.padEnd(10)}${v}`) }
  else if (cmd === 'check' && pos[1]) {
    const kind = o.as && o.as !== true ? String(o.as) : kindOf(path.basename(pos[1])), r = checkFile(kind, pos[1], o);
    for (const b of r.bad) console.log('FIX   ' + b); for (const n of r.notes) console.log('NOTE  ' + n);
    console.log(r.bad.length ? `Spec: ${pos[1]} does not fit "${kind}": ${r.bad.length} fault(s).` : `Spec: ${pos[1]} fits "${kind}" (${LIST[kind]}). Play it once on the real screen before it goes out.`); process.exit(r.bad.length ? 2 : 0);
  } else if (cmd === 'project' && pos[1]) {
    if (!fs.existsSync(path.join(pos[1], 'project.json'))) throw Error(`no project.json in ${pos[1]}`); const r = projectCheck(path.resolve(pos[1]));
    for (const b of r.bad) console.log('FIX   ' + b); for (const n of r.notes) console.log('NOTE  ' + n);
    console.log(`Specs: ${r.ran.length ? `${r.ran.length} checked (${r.ran.slice(0, 6).join('; ')}${r.ran.length > 6 ? '; ...' : ''})` : 'no special delivery in this project (ordinary web files are delivercheck.mjs\'s job)'}, ${r.bad.length} fault(s).`); process.exit(r.bad.length ? 2 : 0);
  } else if (cmd === 'keep' && pos[1] && pos[2]) {
    const pf = path.join(pos[1], 'project.json'), why = o.because && o.because !== true ? String(o.because).trim() : ''; if (!fs.existsSync(pf)) throw Error(`no project.json in ${pos[1]}`); if (why.length < 8) throw Error('say why in the maker\'s words: --because "the festival asked for this size"');
    const P = JSON.parse(fs.readFileSync(pf, 'utf8')), R = path.relative(path.resolve(pos[1]), path.resolve(pos[1], pos[2])).split(path.sep).join('/'); P.specsKept = { ...(P.specsKept || {}), [R]: why }; fs.writeFileSync(pf, JSON.stringify(P, null, 2) + '\n'); console.log(`Kept as it is: ${R} (${why}). Its faults are still printed, as notes.`);
  } else { console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').filter(l => l.startsWith('//')).map(l => l.slice(3)).join('\n')); process.exit(cmd ? 1 : 0) }
}
