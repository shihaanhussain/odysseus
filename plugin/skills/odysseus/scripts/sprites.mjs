#!/usr/bin/env node
// The game look: pixel and game art made into film parts. guides/game.md, "Game art in a film". Needs ffmpeg.
//   node scripts/sprites.mjs fx fire --out fire.png                              a timed 12-frame pixel effect (fire, hit or spell) with fire.json; both names must be unused
//   node scripts/sprites.mjs sheet <frames folder> --cols 8 --out sheet.png     frames packed in a grid, plus sheet.json (each frame's place)
//   node scripts/sprites.mjs slice sheet.png --size 32x32 --out frames/          a sheet cut back into frames, to animate in a film
//   node scripts/sprites.mjs gif <clip | frames folder | sheet.png --size 32x32> --out loop.gif [--fps 12] [--width 320 | --scale 4] [--key #00ff00] [--max-kb 500] [--pixel yes]
//                                                                                a small looping GIF, see-through kept; over --max-kb it is refused and not written
//   node scripts/sprites.mjs sticker sheet.png --grid 3x3 --key #00ff00 --for whatsapp --out pack/
//                                                                                each cell a sticker at the app's size and weight (telegram, whatsapp, discord); a clip, a
//                                                                                frames folder or a sheet with --size makes one moving sticker; every file is measured after.
//                                                                                Art of 128 px or less is enlarged with sharp pixels by itself; --pixel yes forces that, --pixel no smooths
//   node scripts/sprites.mjs voxel art.png --out art.obj [--depth 1]             pixel art raised into blocks, one cube per solid pixel, with its colours
//   node scripts/sprites.mjs iso tile.png --out tile-iso.png                     a square top-down tile turned into an isometric (2:1) diamond
import './oops.js'; // plain-English errors
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const opts = list => { const o = { _: [] }; for (let i = 0; i < list.length; i++) { const k = list[i]; if (!k.startsWith('--')) { o._.push(k); continue } const v = list[++i]; if (v === undefined) throw Error(`${k} needs a value after it`); o[k.slice(2)] = v } return o };
const ff = (...a) => { const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...a], { encoding: 'utf8', maxBuffer: 1 << 28 }); if (r.error) throw Error('ffmpeg is needed and was not found'); if (r.status) throw Error('ffmpeg stopped: ' + (r.stderr || '').trim().split('\n').pop()); return r };
const size = f => { const r = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', f], { encoding: 'utf8' }).stdout.trim().split(',').map(Number); if (!r[0]) throw Error('Not a picture ffprobe can read: ' + f); return { w: r[0], h: r[1] } };
const natural = (a, b) => a.localeCompare(b, undefined, { numeric: true });

// Draw directly on the pixel grid. A strip keeps the same frame coordinates as sheet().
function effects(o) {
  const effect = o._[1], out = o.out || effect + '.png';
  const palettes = new Map([
    ['fire', ['#c33324', '#ff8926', '#fff18a']],
    ['hit', ['#cd3055', '#ffb541', '#fffde0']],
    ['spell', ['#6941cf', '#32d9ef', '#eaffff']]
  ]);
  const palette = palettes.get(effect);
  if (!palette) throw Error('Choose fire, hit or spell');
  const local = process.platform === 'win32' ? out.replace(/^[a-z]:[\\/]/i, '') : out;
  if (!/\.png$/i.test(out) || /[:%]/.test(local) || /^[\\/]{2}/.test(out) || /(?:^|[\\/])(?:con|prn|aux|nul|com\d|lpt\d)(?:\.|[\\/])/i.test(out))
    throw Error('Give the effect a single local PNG file name');
  const colors = palette.map(c => Buffer.from(c.slice(1) + 'ff', 'hex'));
  const strip = Buffer.alloc(384 * 32 * 4), frames = [];
  for (let i = 0; i < 12; i++) {
    const phase = i * Math.PI / 6;
    frames.push({ name: effect + i, x: i * 32, y: 0, w: 32, h: 32, durationMs: 80 });
    for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
      const dx = x - 15.5, dy = y - 15.5, r = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
      let ink = -1;
      if (effect === 'fire') {
        const h = 29 - y, sway = h * 0.14 * Math.sin(phase + h / 5);
        const heat = 10 - h * 0.38 - Math.abs(dx - sway) + 1.6 * Math.sin(x + phase * 2 + h / 4);
        if (h >= 0 && heat > 0) ink = heat > 6 ? 2 : heat > 3 ? 1 : 0;
      } else if (effect === 'hit') {
        const ray = Math.cos(8 * a + 0.35);
        const edge = 4 + i + Math.max(0, ray) * (8 - i * 0.7);
        if (r < edge && r > i * 1.15 && (i < 5 || ray > (i - 5) / 8)) ink = r < edge - 3 ? 2 : r < edge - 1 ? 1 : 0;
      } else {
        const orbit = 9 + 2 * Math.sin(3 * a - phase);
        if (Math.abs(r - orbit) < 1.3) ink = Math.cos(3 * a - phase) > 0 ? 1 : 0;
        if (Math.abs(dx) * Math.abs(dy) < 3 && r < 5 + Math.sin(phase)) ink = 2;
        if (Math.hypot(dx - 13 * Math.cos(phase), dy - 13 * Math.sin(phase)) < 1.6) ink = 2;
      }
      if (ink >= 0) strip.set(colors[ink], (y * 384 + i * 32 + x) * 4);
    }
  }
  const result = spawnSync('ffmpeg', ['-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', '384x32', '-i', '-', '-frames:v', '1', '-c:v', 'png', '-f', 'image2pipe', '-'], { input: strip });
  if (result.status !== 0 || !result.stdout?.length) throw Error('Could not encode the pixel effect with ffmpeg: ' + (result.error?.message || result.stderr));
  const map = { image: path.basename(out), frameWidth: 32, frameHeight: 32, cols: 12, rows: 1, palette, loop: effect !== 'hit', frames };
  // Only Node sees the paths. Exclusive creation keeps rollback away from existing files.
  const created = [];
  try {
    for (const [file, data] of [[out, result.stdout], [out.replace(/\.png$/i, '.json'), JSON.stringify(map, null, 1)]]) {
      const fd = fs.openSync(file, 'wx');
      created.push(file);
      try { fs.writeFileSync(fd, data) } finally { fs.closeSync(fd) }
    }
  } catch (err) {
    for (const file of created) fs.unlinkSync(file);
    throw Error('Could not create both effect outputs. Choose two unused writable paths. ' + err.message);
  }
  console.log(`sprites.mjs fx ${effect}: 12 frames at 80 ms each, ${path.resolve(out)} and JSON map`);
}

function sheet(o) {
  const dir = o._[1]; if (!dir || !fs.existsSync(dir)) throw Error('node scripts/sprites.mjs sheet <frames folder> --cols 8 --out sheet.png');
  const files = fs.readdirSync(dir).filter(f => /\.(png|webp|jpe?g)$/i.test(f)).sort(natural); if (!files.length) throw Error(`No pictures in ${dir}`);
  const { w, h } = size(path.join(dir, files[0])), cols = Math.min(Number(o.cols || 8), files.length), rows = Math.ceil(files.length / cols), out = o.out || path.join(dir, '..', 'sheet.png');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ody-sheet-'));
  try {
    files.forEach((f, i) => fs.copyFileSync(path.join(dir, f), path.join(tmp, `f${String(i).padStart(5, '0')}${path.extname(f).toLowerCase()}`)));
    ff('-framerate', '1', '-i', path.join(tmp, `f%05d${path.extname(files[0]).toLowerCase()}`), '-vf', `scale=${w}:${h}:flags=neighbor,format=rgba,tile=${cols}x${rows}:nb_frames=${files.length}:color=0x00000000`, '-frames:v', '1', out);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }) }
  const map = { image: path.basename(out), frameWidth: w, frameHeight: h, cols, rows, frames: files.map((f, i) => ({ name: f, x: (i % cols) * w, y: Math.floor(i / cols) * h, w, h })) };
  fs.writeFileSync(out.replace(/\.\w+$/, '.json'), JSON.stringify(map, null, 1));
  console.log(`sprite sheet: ${cols * w}x${rows * h}, ${files.length} frames of ${w}x${h}: ${path.resolve(out)} (and its map, ${path.basename(out).replace(/\.\w+$/, '.json')})`);
}
function slice(o) {
  const pic = o._[1]; if (!pic || !fs.existsSync(pic) || !/^\d+x\d+$/.test(o.size || '')) throw Error('node scripts/sprites.mjs slice sheet.png --size 32x32 --out frames/');
  const { w, h } = size(pic), [fw, fh] = o.size.split('x').map(Number), cols = Math.floor(w / fw), rows = Math.floor(h / fh); if (!cols || !rows) throw Error(`A ${fw}x${fh} frame does not fit in a ${w}x${h} sheet`);
  const out = o.out || pic.replace(/\.\w+$/, '-frames'); fs.mkdirSync(out, { recursive: true });
  ff('-i', pic, '-vf', `crop=${cols * fw}:${rows * fh}:0:0,untile=${cols}x${rows}`, '-start_number', '1', path.join(out, 'frame%03d.png'));
  console.log(`${cols * rows} frames of ${fw}x${fh} cut from ${path.basename(pic)}: ${path.resolve(out)}\nAnimate them: ffmpeg -framerate 12 -i ${path.join(out, 'frame%03d.png')} -vf scale=iw*8:ih*8:flags=neighbor sprite.mp4 (keep the pixels sharp)`);
}
// One moving input, three kinds: a folder of numbered pictures, a sheet with --size WxH (cut into frames first), or a clip or GIF.
function moving(src, o, fps) {
  if (!src || !fs.existsSync(src)) throw Error('Give a clip, a folder of frames, or a sheet with --size 32x32');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ody-move-')), done = () => fs.rmSync(tmp, { recursive: true, force: true });
  try {
    if (fs.statSync(src).isDirectory()) {
      const files = fs.readdirSync(src).filter(f => /\.(png|webp|jpe?g)$/i.test(f)).sort(natural); if (!files.length) throw Error('No pictures in ' + src);
      const ext = path.extname(files[0]).toLowerCase(); files.forEach((f, i) => fs.copyFileSync(path.join(src, f), path.join(tmp, 'f' + String(i).padStart(5, '0') + ext)));
      return { args: ['-framerate', String(fps), '-i', path.join(tmp, 'f%05d' + ext)], pre: '', tmp, done };
    }
    if (o.size) {
      if (!/^\d+x\d+$/.test(o.size)) throw Error('--size is the frame size, like 32x32');
      const { w, h } = size(src), [fw, fh] = o.size.split('x').map(Number), cols = Math.floor(w / fw), rows = Math.floor(h / fh); if (!cols || !rows) throw Error('A ' + fw + 'x' + fh + ' frame does not fit in a ' + w + 'x' + h + ' sheet');
      ff('-i', src, '-vf', 'crop=' + cols * fw + ':' + rows * fh + ':0:0,untile=' + cols + 'x' + rows, '-start_number', '0', path.join(tmp, 'f%05d.png'));
      return { args: ['-framerate', String(fps), '-i', path.join(tmp, 'f%05d.png')], pre: '', tmp, done };
    }
    return { args: ['-i', src], pre: 'fps=' + fps + ',', tmp, done };
  } catch (e) { done(); throw e }
}
const keyOut = o => { if (!o.key) return ''; if (!/^#[0-9a-f]{6}$/i.test(o.key)) throw Error('--key is the backdrop colour to remove, like #00ff00'); return 'colorkey=0x' + o.key.slice(1) + ':0.12:0,' };
const fpsOf = (o, d) => { const n = Number(o.fps || d); if (!(n >= 1 && n <= 60)) throw Error('--fps is 1 to 60'); return n };
const countFrames = f => Number(spawnSync('ffprobe', ['-v', 'error', '-count_frames', '-select_streams', 'v:0', '-show_entries', 'stream=nb_read_frames', '-of', 'csv=p=0', f], { encoding: 'utf8' }).stdout.trim()) || 0;
// what is see-through and what is solid in the first frame of a finished file, read back from the file itself
// extra = a filter chain: then it is the art as it goes in (cut and keyed), before the tool pads it to a square with see-through pixels of its own
const alphaOf = (f, pre = [], extra = []) => { const px = spawnSync('ffmpeg', ['-v', 'error', ...pre, ...(Array.isArray(f) ? f : ['-i', f]), ...extra, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], { maxBuffer: 1 << 28 }).stdout || Buffer.alloc(0); let clear = 0, solid = 0; for (let i = 3; i < px.length; i += 4) { if (px[i] < 16) clear++; else if (px[i] >= 128) solid++ } return { clear, solid } };
const kbOf = f => fs.statSync(f).size / 1024, kbText = n => (n < 10 ? n.toFixed(1) : String(Math.ceil(n))) + ' KB';

function gif(o) {
  const src = o._[1], fps = fpsOf(o, 12), out = o.out || 'loop.gif', max = o['max-kb'] === undefined ? 0 : Number(o['max-kb']);
  if (!/\.gif$/i.test(out)) throw Error('--out is a .gif file'); if (o['max-kb'] !== undefined && !(max > 0)) throw Error('--max-kb is a size in KB, like 500');
  const scale = o.scale ? (/^[1-9]\d?$/.test(o.scale) ? 'scale=iw*' + o.scale + ':ih*' + o.scale + ':flags=neighbor,' : (() => { throw Error('--scale is a whole number of times, like 4 (keeps pixels sharp)') })()) : o.width ? (/^\d{2,4}$/.test(o.width) ? 'scale=' + o.width + ':-1:flags=' + (o.pixel === 'yes' ? 'neighbor' : 'lanczos') + ',' : (() => { throw Error('--width is in pixels, like 320') })()) : '';
  const m = moving(src, o, fps);
  try {
    const tmp = path.join(m.tmp, 'out.gif');
    ff(...m.args, '-filter_complex', '[0:v]' + m.pre + keyOut(o) + 'format=rgba,' + scale + 'split[a][b];[a]palettegen=reserve_transparent=1:stats_mode=full[p];[b][p]paletteuse=alpha_threshold=128:dither=' + (o.dither === 'yes' ? 'bayer' : 'none'), '-loop', '0', tmp);
    const kb = kbOf(tmp), { w, h } = size(tmp), n = countFrames(tmp);
    if (max && kb > max) throw Error(kbText(kb) + ' is over the ' + max + ' KB limit: lower --width or --fps, or use a shorter clip. Nothing was written');
    fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true }); fs.copyFileSync(tmp, out);
    console.log('GIF: ' + w + 'x' + h + ', ' + n + ' frames at ' + fps + ' a second, ' + kbText(kb) + (max ? ' (limit ' + max + ' KB)' : '') + ', loops: ' + path.resolve(out));
  } finally { m.done() }
}

// Sticker sizes and weights, written 21 Dec 2026 from each app's published rules as remembered, not re-read that day: the tool says so on every run.
const APPS = { telegram: { box: 512, still: ['png', 512], move: ['webm', 256], seconds: 3 }, whatsapp: { box: 512, still: ['webp', 100], move: ['webp', 500] }, discord: { box: 320, still: ['png', 512], move: ['png', 512] } };
function sticker(o) {
  const src = o._[1], app = APPS[String(o.for || '').toLowerCase()], name = String(o.for || '').toLowerCase(), out = o.out;
  if (!app) throw Error('--for is telegram, whatsapp or discord (the apps whose sticker limits are written here)');
  if (!src || !fs.existsSync(src) || !out) throw Error('node scripts/sprites.mjs sticker <sheet.png --grid 3x3 | clip | frames folder | sheet.png --size 32x32> --for whatsapp --out pack/');
  if (o.pixel !== undefined && !/^(yes|no)$/.test(o.pixel)) throw Error('--pixel is yes (sharp pixels, for pixel art) or no (smoothed)');
  const sharp = (w, h) => o.pixel ? o.pixel === 'yes' : Math.max(w, h) <= 128; // pixel-art sized art is enlarged many times: smoothing blurs it and makes a moving sticker many times heavier
  const fit = (w, h) => 'premultiply=inplace=1,scale=' + app.box + ':' + app.box + ':force_original_aspect_ratio=decrease:flags=' + (sharp(w, h) ? 'neighbor' : 'lanczos') + ',pad=' + app.box + ':' + app.box + ':(ow-iw)/2:(oh-ih)/2:color=0x00000000,unpremultiply=inplace=1'; // scaled with colour weighted by its alpha, so the removed backdrop never bleeds into the edge
  const isMoving = fs.statSync(src).isDirectory() || !!o.size || /\.(mp4|mov|mkv|webm|gif|avi)$/i.test(src);
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'ody-sticker-')), made = [];
  const needClear = (a, what) => { if (!a.clear && o.opaque !== 'yes') throw Error(what + ' has no see-through pixels, so it would post as a square: remove the backdrop with --key <its colour> (or rembg first), or say --opaque yes if a square is meant. Nothing was written') };
  try {
    if (isMoving) {
      const [ext, limit] = app.move, fps = fpsOf(o, 12), m = moving(src, o, fps), file = path.join(work, 'sticker.' + ext);
      try {
        const d = size(m.pre ? src : path.join(m.tmp, fs.readdirSync(m.tmp).sort()[0])), art = m.pre + keyOut(o) + 'format=rgba', vf = art + ',' + fit(d.w, d.h), cut = app.seconds ? ['-t', String(app.seconds)] : [];
        const tries = ext === 'webp' ? [80, 60, 40, 20].map(q => ['-c:v', 'libwebp_anim', '-lossless', '0', '-q:v', String(q), '-loop', '0']) : ext === 'webm' ? [30, 40, 50].map(q => ['-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p', '-crf', String(q), '-b:v', '0', '-an']) : [['-f', 'apng', '-plays', '0']];
        let kb = 0; for (const t of tries) { ff(...m.args, ...cut, '-vf', vf, ...t, file); kb = kbOf(file); if (kb <= limit) break }
        needClear(alphaOf(m.args, [], ['-vf', art]), 'The moving sticker');
        if (kb > limit) throw Error('The moving sticker is ' + kbText(kb) + ', over ' + name + "'s " + limit + ' KB: ' + (sharp(d.w, d.h) ? '' : 'say --pixel yes if it is pixel art (sharp pixels weigh far less), or ') + 'lower --fps or use fewer frames. Nothing was written');
        made.push({ file: 'sticker.' + ext, kb: +kb.toFixed(1), frames: countFrames(file) });
      } finally { m.done() }
    } else {
      const [ext, limit] = app.still, g = o.grid || '1x1'; if (!/^[1-9]\d?x[1-9]\d?$/.test(g)) throw Error('--grid is columns x rows, like 3x3');
      const [cols, rows] = g.split('x').map(Number), { w, h } = size(src), cw = Math.floor(w / cols), ch = Math.floor(h / rows); let empty = 0;
      for (let i = 0; i < cols * rows; i++) {
        const file = path.join(work, 'sticker' + String(made.length + 1).padStart(2, '0') + '.' + ext), vf = 'crop=' + cw + ':' + ch + ':' + (i % cols) * cw + ':' + Math.floor(i / cols) * ch + ',', art = vf + keyOut(o) + 'format=rgba';
        const tries = ext === 'webp' ? [['-lossless', '1'], ['-q:v', '80'], ['-q:v', '60'], ['-q:v', '40']].map(t => ['-c:v', 'libwebp', ...t]) : [[]];
        let kb = 0; for (const t of tries) { ff('-i', src, '-vf', art + ',' + fit(cw, ch), ...t, '-frames:v', '1', file); kb = kbOf(file); if (kb <= limit) break }
        const a = alphaOf(file); if (!a.solid) { fs.rmSync(file); empty++; continue }
        needClear(alphaOf(src, [], ['-vf', art]), 'Sticker ' + (i + 1));
        if (kb > limit) throw Error('Sticker ' + (i + 1) + ' is ' + kbText(kb) + ', over ' + name + "'s " + limit + ' KB even at the lowest quality: use simpler art. Nothing was written');
        made.push({ file: path.basename(file), cell: i + 1, kb: +kb.toFixed(1) });
      }
      if (!made.length) throw Error('Every cell of ' + path.basename(src) + ' is empty');
      made.empty = empty;
    }
    fs.mkdirSync(out, { recursive: true }); for (const s of made) fs.copyFileSync(path.join(work, s.file), path.join(out, s.file));
    const note = 'Sizes and weights as written in sprites.mjs on 21 Dec 2026 (' + name + ': ' + app.box + ' px, still ' + app.still[1] + ' KB, moving ' + app.move[1] + ' KB): check the app\'s own sticker page before uploading';
    fs.writeFileSync(path.join(out, 'pack.json'), JSON.stringify({ app: name, box: app.box, limitKb: isMoving ? app.move[1] : app.still[1], limitsNote: note, stickers: [...made] }, null, 1));
    console.log(isMoving ? 'moving sticker: ' + made[0].frames + ' frames, ' + app.box + 'x' + app.box + ', ' + kbText(made[0].kb) + ' of ' + app.move[1] + ' KB, for ' + name + ': ' + path.resolve(out, made[0].file)
      : made.length + ' stickers of ' + app.box + 'x' + app.box + ' for ' + name + ', heaviest ' + kbText(Math.max(...made.map(s => s.kb))) + ' of ' + app.still[1] + ' KB: ' + path.resolve(out) + (made.empty ? '\n' + made.empty + ' empty cell' + (made.empty > 1 ? 's' : '') + ' left out' : ''));
    console.log(note + '.');
  } finally { fs.rmSync(work, { recursive: true, force: true }) }
}
function voxel(o) {
  const pic = o._[1]; if (!pic || !fs.existsSync(pic)) throw Error('node scripts/sprites.mjs voxel art.png --out art.obj [--depth 1]');
  const { w, h } = size(pic); if (w * h > 512 * 512) throw Error(`${w}x${h} is too big for one cube per pixel: shrink it to pixel-art size first (under 512x512)`);
  const px = spawnSync('ffmpeg', ['-v', 'error', '-i', pic, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], { maxBuffer: 1 << 28 }).stdout, d = Number(o.depth || 1), out = o.out || pic.replace(/\.\w+$/, '.obj');
  const v = [], f = []; let n = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4; if (px[i + 3] < 128) continue;
    const c = [px[i], px[i + 1], px[i + 2]].map(k => (k / 255).toFixed(3)).join(' '), X = x, Y = h - 1 - y, b = n * 8;
    for (const [dx, dy, dz] of [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, d], [1, 0, d], [1, 1, d], [0, 1, d]]) v.push(`v ${X + dx} ${Y + dy} ${dz} ${c}`);
    for (const q of [[1, 4, 3, 2], [5, 6, 7, 8], [1, 2, 6, 5], [2, 3, 7, 6], [3, 4, 8, 7], [4, 1, 5, 8]]) f.push('f ' + q.map(k => k + b).join(' '));
    n++;
  }
  if (!n) throw Error(`${path.basename(pic)} has no solid pixels: voxels are made from pixels that are not see-through`);
  fs.writeFileSync(out, `# ${n} cubes from ${path.basename(pic)} (sprites.mjs voxel); colours are vertex colours, 1 unit = 1 pixel\n${v.join('\n')}\n${f.join('\n')}\n`);
  console.log(`${n} cubes, ${w}x${h}x${d}: ${path.resolve(out)}\nIn Blender: import the OBJ, then use its colour attribute in the material (guides/blender.md). Merge by distance to drop the inner faces.`);
}
function iso(o) {
  const pic = o._[1]; if (!pic || !fs.existsSync(pic)) throw Error('node scripts/sprites.mjs iso tile.png --out tile-iso.png');
  const out = o.out || pic.replace(/\.\w+$/, '-iso.png');
  ff('-i', pic, '-vf', 'format=rgba,rotate=PI/4:ow=hypot(iw\\,ih):oh=ow:c=none,scale=iw:ih/2:flags=neighbor', '-frames:v', '1', out);
  const { w, h } = size(out); console.log(`isometric tile: ${w}x${h} (2:1 diamond): ${path.resolve(out)}`);
}

if (process.argv[1] && ((a, b) => { try { return fs.realpathSync(path.resolve(a)) === fs.realpathSync(b) } catch { return path.resolve(a) === b } })(process.argv[1], fileURLToPath(import.meta.url))) {
  try {
    const o = opts(process.argv.slice(2)), c = o._[0];
    if (c === 'fx') effects(o); else if (c === 'sheet') sheet(o); else if (c === 'gif') gif(o); else if (c === 'sticker') sticker(o); else if (c === 'slice') slice(o); else if (c === 'voxel') voxel(o); else if (c === 'iso') iso(o);
    else throw Error('Use fx, sheet, slice, gif, sticker, voxel or iso (node scripts/sprites.mjs sheet <frames folder> --cols 8)');
  } catch (e) { if (e?.code) throw e; throw Error(String(e?.message || e).trim().split(/\r?\n/).map(s => s.replace(/\.$/, '')).join('; ')) }
}
