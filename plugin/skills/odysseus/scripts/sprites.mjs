#!/usr/bin/env node
// The game look: pixel and game art made into film parts. guides/game.md, "Game art in a film". Needs ffmpeg.
//   node scripts/sprites.mjs poses clip.mp4 --key 00ff00 --count 8 --out poses.png
//   node scripts/sprites.mjs sticker clip.mp4 --key 00ff00 [--from 0 --seconds 3] [--size 512] [--fps 15] --out wave.webp   a looping see-through sticker
//        (.webp animated, .webm video sticker of 3 s at most, .png APNG); refused when the key leaves the backdrop or the file is over its limit
//   node scripts/sprites.mjs sheet <frames folder> --cols 8 --out sheet.png     frames packed in a grid, plus sheet.json (each frame's place)
//   node scripts/sprites.mjs slice sheet.png --size 32x32 --out frames/          a sheet cut back into frames, to animate in a film
//   node scripts/sprites.mjs voxel art.png --out art.obj [--depth 1]             pixel art raised into blocks, one cube per solid pixel, with its colours
//   node scripts/sprites.mjs iso tile.png --out tile-iso.png                     a square top-down tile turned into an isometric (2:1) diamond
// The sticker: the idea of kobingogo/motion-sticker-pack (MIT), a film's character as a looping see-through sticker. The code is our own.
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

// Keep the opening pose, then the silhouette furthest from any already kept.
function poses(o) {
  const film = o._[1], count = Number(o.count || 8), out = o.out || 'poses.png';
  if (!film || !/^[\da-f]{6}$/i.test(o.key || '') || !Number.isInteger(count) || count < 2 || count > 32 ||
      !/\.png$/i.test(out) || !/^[1-9]\d*$/.test(o.cols || '8') || path.resolve(film) === path.resolve(out))
    throw Error('Use poses clip.mp4 --key 00ff00 --count 8 (2 to 32) --out poses.png with whole positive columns');
  const key = `format=rgba,colorkey=0x${o.key}:0.15:0.04`, area = 48 * 48;
  const scan = spawnSync('ffmpeg', ['-v', 'error', '-i', film, '-vf', key + ',alphaextract,scale=48:48:flags=area', '-frames:v', '1801', '-fps_mode', 'passthrough', '-pix_fmt', 'gray', '-f', 'rawvideo', '-'], { maxBuffer: area * 1802 });
  if (scan.status || !scan.stdout.length) throw Error('Could not read poses from the clip');
  const n = scan.stdout.length / area;
  if (n > 1800) throw Error('Cut the action to 1800 frames or fewer');
  const masks = Array.from({ length: n }, (_, i) => scan.stdout.subarray(i * area, (i + 1) * area));
  const nearest = masks.map(m => m.some(x => x > 128) && m.some(x => x < 128) ? Infinity : -1);
  const picked = [];
  while (picked.length < count) {
    const best = Math.max(...nearest);
    if (best < area * 255 * 0.005) throw Error(`Only ${picked.length} distinct poses with this background key. Check the colour or request fewer poses`);
    const k = nearest.indexOf(best);
    picked.push(k);
    masks.forEach((m, i) => {
      if (nearest[i] <= 0) return;
      let d = 0;
      for (let p = 0; p < area; p++) d += Math.abs(m[p] - masks[k][p]);
      nearest[i] = Math.min(nearest[i], d);
    });
  }
  picked.sort((a, b) => a - b);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ody-poses-'));
  try {
    ff('-i', film, '-vf', `select='${picked.map(i => 'eq(n,' + i + ')').join('+')}',${key}`, '-fps_mode', 'passthrough', '-frames:v', String(count), path.join(dir, 'pose%03d.png'));
    if (fs.readdirSync(dir).length !== count) throw Error('Could not extract all the selected poses');
    sheet({ ...o, _: ['sheet', dir], out }, picked);
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }
}
// A character clip as a sticker: the background keyed out, square, looping forever, inside the size its app takes.
const STICKER = { webp: { kb: 500, secs: 10, of: 'an animated WebP sticker (WhatsApp takes 512 px and 500 KB)' }, webm: { kb: 256, secs: 3, of: 'a video sticker (Telegram takes VP9, 512 px, 3 s and 256 KB)' }, png: { kb: 0, secs: 10, of: 'an APNG (web pages and apps that take it)' } };
function sticker(o) {
  const film = o._[1], out = o.out || 'sticker.webp', ext = path.extname(out).slice(1).toLowerCase(), kind = STICKER[ext], S = Number(o.size || 512), fps = Number(o.fps || 15), from = Number(o.from || 0);
  if (!film || !fs.existsSync(film) || !/^[\da-f]{6}$/i.test(o.key || '') || !kind || !(S >= 16 && S <= 1024) || !(fps >= 1 && fps <= 60) || !(from >= 0) || path.resolve(film) === path.resolve(out))
    throw Error('Use sticker clip.mp4 --key 00ff00 [--from 0 --seconds 3] [--size 512] [--fps 15] [--max-kb 500] --out name.webp (or .webm for a video sticker, .png for an APNG)');
  const whole = Number(spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', film], { encoding: 'utf8' }).stdout) || 0, secs = Number(o.seconds || Math.max(0, whole - from));
  if (!(secs > 0)) throw Error(`Nothing to use from ${from} s on: the clip is ${whole.toFixed(1)} s`);
  if (secs > kind.secs + 0.05) throw Error(`${ext} stickers run ${kind.secs} s at most and this is ${secs.toFixed(1)} s. Pick the moment with --from and --seconds`);
  const maxKb = o['max-kb'] !== undefined ? Number(o['max-kb']) : kind.kb; if (!(maxKb >= 0)) throw Error('--max-kb is a size in KB (0 for no limit)');
  const cut = ['-ss', String(from), '-t', String(secs), '-i', film], key = `fps=${fps},format=rgba,colorkey=0x${o.key}:0.15:0.04`, area = 48 * 48;
  const scan = spawnSync('ffmpeg', ['-v', 'error', ...cut, '-vf', key + ',alphaextract,scale=48:48:flags=area', '-pix_fmt', 'gray', '-f', 'rawvideo', '-'], { maxBuffer: area * 700 });
  if (scan.error?.code === 'ENOENT') throw Error('ffmpeg is needed and was not found'); if (scan.status || scan.stdout.length < area * 2) throw Error('Fewer than two frames could be read there: a sticker moves');
  const n = Math.floor(scan.stdout.length / area), m = i => scan.stdout.subarray(i * area, (i + 1) * area), gap = (a, b) => { let d = 0; for (let p = 0; p < area; p++) d += Math.abs(a[p] - b[p]); return d / area / 255 };
  let clear = 0, corner = false; for (let i = 0; i < n; i++) { const f = m(i); for (let p = 0; p < area; p++) if (f[p] < 128) clear++; if ([0, 47, 47 * 48, area - 1].some(p => f[p] >= 128)) corner = true } clear /= n * area;
  if (clear < 0.05 || corner) throw Error(`The background is still there (${Math.round(clear * 100)}% of the picture is see-through${corner ? ', and a corner is solid' : ''}). --key must be the backdrop's own colour, flat, with the camera locked and the character clear of the edges`);
  if (clear > 0.98) throw Error('Nothing is left after the key: --key is the colour of the character, not of the backdrop');
  const raw = Array.from({ length: n - 1 }, (_, i) => gap(m(i), m(i + 1))), steps = [...raw].sort((a, b) => a - b), step = steps[steps.length >> 1], big = steps.at(-1), cutAt = big > Math.max(6 * step, 0.03) ? (raw.indexOf(big) + 1) / fps : null, seam = gap(m(0), m(n - 1)), jump = seam > Math.max(4 * step, 0.02);
  const vf = `${key},scale=${S}:${S}:force_original_aspect_ratio=decrease:flags=lanczos,pad=${S}:${S}:(ow-iw)/2:(oh-ih)/2:color=black@0`, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ody-sticker-')), tmp = path.join(dir, 'sticker.' + ext);
  try {
    const tries = ext === 'webp' ? [80, 60, 40, 25].map(q => [q, ['-c:v', 'libwebp_anim', '-loop', '0', '-q:v', String(q)]]) : ext === 'webm' ? [30, 38, 46, 54].map(q => [q, ['-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p', '-crf', String(q), '-b:v', '0', '-auto-alt-ref', '0']]) : [[0, ['-f', 'apng', '-plays', '0']]];
    let used = null, bytes = 0;
    for (const [q, enc] of tries) {
      const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...cut, '-vf', vf, '-an', ...enc, tmp], { encoding: 'utf8' });
      if (r.status) throw Error(/Unknown encoder|Encoder not found/i.test(r.stderr || '') ? `This ffmpeg cannot write ${ext}: use --out name.${ext === 'png' ? 'webm' : 'png'} instead` : 'ffmpeg stopped: ' + (r.stderr || '').trim().split('\n').pop());
      bytes = fs.statSync(tmp).size; used = q; if (!maxKb || bytes <= maxKb * 1024) break;
    }
    if (maxKb && bytes > maxKb * 1024) throw Error(`It is ${Math.ceil(bytes / 1024)} KB at the lowest quality and ${kind.of.split(' (')[0]} may be ${maxKb} KB. Shorten it (--seconds), or lower --fps or --size`);
    // the file itself, read back: animated, see-through, playing forever
    const b = fs.readFileSync(tmp); let frames = 0, fine = false;
    if (ext === 'webp') { let flags = 0, loop = -1, ms = 0; for (let p = 12; p + 8 <= b.length;) { const id = b.toString('latin1', p, p + 4), len = b.readUInt32LE(p + 4); if (id === 'VP8X') flags = b[p + 8]; if (id === 'ANIM') loop = b.readUInt16LE(p + 12); if (id === 'ANMF') { frames++; ms += b.readUIntLE(p + 20, 3) } p += 8 + len + (len & 1) } fine = (flags & 0x02) && (flags & 0x10) && loop === 0 && frames >= 2 && Math.abs(ms - n * 1000 / fps) <= 1000 / fps + 1; frames = n } // equal frames are stored once and held: the time is what must add up
    else if (ext === 'png') { const i = b.indexOf('acTL', 0, 'latin1'); frames = i > 0 ? b.readUInt32BE(i + 4) : 0; fine = i > 0 && b.readUInt32BE(i + 8) === 0 && frames >= 2 }
    else { const t = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=codec_name:stream_tags=alpha_mode', '-of', 'csv=p=0', tmp], { encoding: 'utf8' }).stdout; frames = n; fine = /vp9/.test(t) && /\b1\b/.test(t) }
    if (!fine) throw Error(`The ${ext} came out without its see-through background or its loop: nothing was written`);
    fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true }); fs.copyFileSync(tmp, out);
    fs.writeFileSync(out.replace(/\.\w+$/, '.json'), JSON.stringify({ source: path.basename(film), key: o.key, from, seconds: secs, fps, size: S, frames, bytes, quality: used, loops: true, seeThrough: +clear.toFixed(3), loopSeam: +seam.toFixed(4), usualStep: +step.toFixed(4), jumpsOnRepeat: jump, suddenJumpAt: cutAt }, null, 2) + '\n');
    console.log(`sticker: ${frames} frames, ${S}x${S}, ${secs.toFixed(1)} s at ${fps} fps, ${Math.ceil(bytes / 1024)} KB${maxKb ? ` (limit ${maxKb})` : ''}, ${Math.round(clear * 100)}% see-through, plays forever: ${path.resolve(out)}`);
    console.log(`It is ${kind.of}; an app's limits change, so read them before uploading. ${jump ? `The last frame is ${(seam * 100).toFixed(1)}% away from the first (a usual step here is ${(step * 100).toFixed(1)}%): it will jump on every repeat. End on the opening pose with --from and --seconds.` : 'The loop closes: the last frame is as near the first as one step.'}${cutAt === null ? '' : `\nA sudden jump at ${cutAt.toFixed(1)} s (${(big * 100).toFixed(0)}% of the shape changes in one frame): a cut or a zoom inside a sticker reads as a glitch. Check that moment, or pick another with --from and --seconds.`}\nLook at it on a dark and a light background before it goes out: hair and thin lines show a wrong key first.`);
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }
}
function sheet(o, picked) {
  const dir = o._[1]; if (!dir || !fs.existsSync(dir)) throw Error('node scripts/sprites.mjs sheet <frames folder> --cols 8 --out sheet.png');
  const files = fs.readdirSync(dir).filter(f => /\.(png|webp|jpe?g)$/i.test(f)).sort(natural); if (!files.length) throw Error(`No pictures in ${dir}`);
  const { w, h } = size(path.join(dir, files[0])), cols = Math.min(Number(o.cols || 8), files.length), rows = Math.ceil(files.length / cols), out = o.out || path.join(dir, '..', 'sheet.png');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ody-sheet-'));
  try {
    files.forEach((f, i) => fs.copyFileSync(path.join(dir, f), path.join(tmp, `f${String(i).padStart(5, '0')}${path.extname(f).toLowerCase()}`)));
    ff('-framerate', '1', '-i', path.join(tmp, `f%05d${path.extname(files[0]).toLowerCase()}`), '-vf', `scale=${w}:${h}:flags=neighbor,format=rgba,tile=${cols}x${rows}:nb_frames=${files.length}:color=0x00000000`, '-frames:v', '1', out);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }) }
  const map = { image: path.basename(out), frameWidth: w, frameHeight: h, cols, rows, frames: files.map((f, i) => ({ name: f, x: (i % cols) * w, y: Math.floor(i / cols) * h, w, h })) };
  if (picked) map.frames.forEach((f, i) => { f.sourceFrame = picked[i] });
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
    if (c === 'poses') poses(o); else if (c === 'sticker') sticker(o); else if (c === 'sheet') sheet(o); else if (c === 'slice') slice(o); else if (c === 'voxel') voxel(o); else if (c === 'iso') iso(o);
    else throw Error('Use poses, sticker, sheet, slice, voxel or iso (node scripts/sprites.mjs sheet <frames folder> --cols 8)');
  } catch (e) { if (e?.code) throw e; throw Error(String(e?.message || e).trim().split(/\r?\n/).map(s => s.replace(/\.$/, '')).join('; ')) }
}
