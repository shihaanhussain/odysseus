#!/usr/bin/env node
// Special masters, beyond the flat web exports of export.mjs: a VR side-by-side copy, a flat shot cut from a 360 clip,
// an HDR10 master with its SDR copy, linear EXR or ACES frames to a Rec. 709 film, a 360 tag, a dome master, 5.1 and spatial sound from
// the stems, and a cleaned copy of an old film. guides/captions.md, "Special masters". Each is checked by specs.mjs. Needs ffmpeg.
//   node scripts/masters.mjs vr film.mp4 --depth depth.mp4 [--strength 12] [--half] --out film.vr.mp4
//        a depth clip (white near, black far) from any depth model, e.g. a depth template: node scripts/local.mjs run --template depth --video film.mp4
//   node scripts/masters.mjs 360 pano.mp4 --view yaw,pitch,fov [--size 1080x1920] --out shot.mp4     equirectangular (2:1) in, a flat shot out
//   node scripts/masters.mjs hdr film.mov --out film.hdr.mp4 [--sdr film.sdr.mp4] [--from sdr|pq|hlg]   HDR10 (HEVC 10-bit, BT.2020, PQ)
//   node scripts/masters.mjs aces frames/ --fps 24 --out film.mp4 [--ocio config.ocio --input ACEScg --display sRGB --view "ACES 1.0 - SDR Video"]
//   node scripts/masters.mjs 360tag film.mp4 --out film.360.mp4                      the note players need to show a 360 film as one
//   node scripts/masters.mjs dome film.360.mp4 [--size 4096] [--tilt 0] --out film.dome.mp4          a 360 film as a dome master
//   node scripts/masters.mjs surround --voice v.wav --music m.wav --sfx s.wav --ambience a.wav [--lufs -24] --out mix.5.1.wav
//   node scripts/masters.mjs spatial --at voice.wav@0,0 --at birds.wav@90,30 --out space.wav     first-order AmbiX; angle (90 is left), height
//   node scripts/masters.mjs restore old.mp4 [--steps flicker,dust,grain,comb] --out old.restored.mp4     never touches the original
import './oops.js'; // plain-English errors
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ffmpegHas } from './drawtext.mjs'; // optional ffmpeg filters, asked before use (Homebrew's ffmpeg has none)
import { fileURLToPath } from 'node:url';
import { checkFile, hash, loud, pqLight } from './specs.mjs'; // what the copies are checked with afterwards

const opts = list => { const o = { _: [] }; for (let i = 0; i < list.length; i++) { const k = list[i]; if (!k.startsWith('--')) { o._.push(k); continue } const v = list[i + 1]; if (v === undefined || v.startsWith('--')) o[k.slice(2)] = true; else { o[k.slice(2)] = v; i++ } } return o };
const ff = (...a) => { const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...a], { encoding: 'utf8' }); if (r.error) throw Error('ffmpeg is needed and was not found'); if (r.status) throw Error('ffmpeg stopped: ' + (r.stderr || '').trim().split('\n').pop()) };
export function probe(f) {
  const r = spawnSync('ffprobe', ['-v', 'error', '-count_frames', '-select_streams', 'v:0', '-show_entries', 'stream=width,height,nb_read_frames,r_frame_rate', '-of', 'json', f], { encoding: 'utf8' });
  const s = JSON.parse(r.stdout || '{}').streams?.[0]; if (!s) throw Error('Not a video ffprobe can read: ' + f);
  const [a, b = 1] = s.r_frame_rate.split('/').map(Number); return { w: s.width, h: s.height, frames: +s.nb_read_frames, fps: a / b };
}
// mean brightness of a whole clip, 0 to 255
function brightness(f) { const b = spawnSync('ffmpeg', ['-v', 'error', '-i', f, '-vf', 'scale=1:1:flags=area,format=gray', '-f', 'rawvideo', '-'], { maxBuffer: 1 << 28 }).stdout; return b.length ? b.reduce((x, y) => x + y, 0) / b.length : 0 }
const need = (f, what) => { if (!f || f === true || !fs.existsSync(f)) throw Error(`${what} not found: ${f}`) };

function vr(o) {
  const film = o._[1]; need(film, 'Film');
  if (!o.depth || !fs.existsSync(o.depth)) throw Error('A VR copy needs a depth clip of the same film (white near, black far). Make one with a depth model, e.g. node scripts/local.mjs run --template depth --video film.mp4, then --depth depth.mp4');
  const p = probe(film), s = Number(o.strength || Math.round(p.w / 40)), out = o.out || film.replace(/(\.\w+)$/, '.vr$1');
  const shift = sign => { const e = `128${sign}(lum(X,Y)/255-0.5)*${2 * s}`; return `geq=lum='${e}':cb='${e}':cr='${e}'` };
  const g = `[0:v]format=yuv444p,split[a][b];[1:v]scale=${p.w}:${p.h},format=yuv444p,split=3[d1][d2][d3];[d1]${shift('+')}[xl];[d2]${shift('-')}[xr];[d3]geq=lum=128:cb=128:cr=128,split[yl][yr];`
    + `[a][xl][yl]displace=edge=smear[l];[b][xr][yr]displace=edge=smear[r];[l][r]hstack${o.half ? `,scale=${p.w}:${p.h}` : ''},format=yuv420p[v]`;
  ff('-i', film, '-i', o.depth, '-filter_complex', g, '-map', '[v]', '-map', '0:a?', '-c:v', 'libx264', '-crf', '16', '-c:a', 'copy', '-shortest', out);
  const q = probe(out); if (q.frames !== p.frames) throw Error(`The VR copy has ${q.frames} frames where the film has ${p.frames}: the depth clip is shorter; make it the film's full length`);
  console.log(`side by side: ${q.w}x${q.h}, ${q.frames} frames, ${s} px of depth: ${path.resolve(out)}\nWatch it in a headset before posting: too much depth strains the eyes (lower --strength). YouTube VR wants full side-by-side and the 3D tag set in its upload settings.`);
}
function v360(o) {
  const pano = o._[1]; need(pano, 'Clip'); const p = probe(pano);
  if (Math.abs(p.w - 2 * p.h) > 2) throw Error(`${path.basename(pano)} is ${p.w}x${p.h}, not a 360 (equirectangular) clip: those are twice as wide as tall`);
  const [yaw = 0, pitch = 0, fov = 90] = String(o.view || '0,0,90').split(',').map(Number), [W, H] = String(o.size || '1920x1080').split('x').map(Number);
  const vfov = (2 * Math.atan(Math.tan(fov * Math.PI / 360) * H / W) * 180 / Math.PI).toFixed(2), out = o.out || pano.replace(/(\.\w+)$/, '.flat$1');
  ff('-i', pano, '-vf', `v360=e:flat:yaw=${yaw}:pitch=${pitch}:h_fov=${fov}:v_fov=${vfov}:w=${W}:h=${H},format=yuv420p`, '-map', '0:v', '-map', '0:a?', '-c:v', 'libx264', '-crf', '16', '-c:a', 'copy', out);
  console.log(`flat shot: ${W}x${H}, looking ${yaw} degrees across and ${pitch} up, ${fov} degrees wide: ${path.resolve(out)}`);
}
// HDR and ACES need ffmpeg's zscale filter (libzimg); some builds (Homebrew's) leave it out
export const hasZscale = () => ffmpegHas('zscale');
const needZscale = what => { if (!hasZscale()) throw Error(`${what} needs ffmpeg's zscale filter, and this ffmpeg was built without it: install a full build (gyan.dev on Windows, the static builds from johnvansickle.com on Linux, or ffmpeg from the official macOS builds), then run this again`) };
function hdr(o) {
  needZscale('An HDR master');
  const film = o._[1]; need(film, 'Film'); const p = probe(film), out = o.out || film.replace(/(\.\w+)$/, '.hdr.mp4'), from = o.from || 'sdr';
  const toPQ = 'zscale=t=linear:npl=203,format=gbrpf32le,zscale=p=2020:t=smpte2084:m=2020_ncl:r=tv,format=yuv420p10le';
  const to = from === 'pq' ? 'format=yuv420p10le' : from === 'hlg' ? 'setparams=color_primaries=bt2020:color_trc=arib-std-b67:colorspace=bt2020nc:range=tv,' + toPQ : 'setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709:range=tv,' + toPQ;
  // the encoder overshoots beside sharp lines, so the light is measured in a finished draft; the tags change no pixel, so the same encode
  // with those numbers is the master, and that one is measured again before it is called made
  const make = (g, file) => ff('-i', film, '-vf', to, '-map', '0:v', '-map', '0:a?', '-c:v', 'libx265', '-crf', '16', '-tag:v', 'hvc1', '-x265-params', `hdr10=1:repeat-headers=1:colorprim=bt2020:transfer=smpte2084:colormatrix=bt2020nc:master-display=G(13250,34500)B(7500,3000)R(34000,16000)WP(15635,16450)L(${g.cll > 4605 ? 10000 : g.cll > 1155 ? 4000 : 1000}0000,1):max-cll=${Math.max(1, g.cll)},${Math.max(1, g.fall)}:log-level=error`,
    '-color_primaries', 'bt2020', '-color_trc', 'smpte2084', '-colorspace', 'bt2020nc', '-c:a', 'copy', file);
  const draft = own(film, out).replace(/(\.\w+)?$/, `.draft-${process.pid}$1`); let g; try { make({ cll: 1000, fall: 400 }, draft); g = pqLight(draft) } finally { fs.rmSync(draft, { force: true }) }
  make(g, out); const fit = checkFile('hdr', out).bad; if (fit.length) { fs.rmSync(out, { force: true }); throw Error(`the HDR master was not kept, it does not fit its own spec: ${fit.join('; ')}`) }
  const q = probe(out); if (q.frames !== p.frames) throw Error(`The HDR master has ${q.frames} frames where the film has ${p.frames}`);
  console.log(`HDR10 master: ${q.w}x${q.h}, ${q.frames} frames, HEVC 10-bit, BT.2020, PQ, brightest pixel ${g.cll} nits (measured in the finished file and tagged): ${path.resolve(out)}${from === 'sdr' ? '\nFrom an SDR film the master looks the same as the film, not brighter. Real HDR needs a source with more range: linear EXR or ACES renders (the aces command keeps them) or camera log.' : ''}`);
  if (o.sdr && o.sdr !== true) {
    ff('-i', out, '-vf', 'setparams=color_primaries=bt2020:color_trc=smpte2084:colorspace=bt2020nc:range=tv,zscale=t=linear:npl=203,format=gbrpf32le,zscale=p=709,tonemap=hable:desat=0,zscale=t=709:m=709:r=tv,format=yuv420p', '-map', '0:v', '-map', '0:a?', '-c:v', 'libx264', '-crf', '16', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-c:a', 'aac', o.sdr);
    const a = brightness(film), b = brightness(o.sdr), off = a ? Math.abs(b - a) / a : 0;
    console.log(`SDR copy: ${path.resolve(o.sdr)} (brightness ${b.toFixed(0)} against the film's ${a.toFixed(0)}${off > 0.25 ? ': MORE THAN A QUARTER OFF. Look at it next to the film before posting' : ', close'})`);
  }
}
function aces(o) {
  needZscale('Turning EXR frames into a film');
  const src = o._[1]; need(src, 'Frames folder'); const files = fs.statSync(src).isDirectory() ? fs.readdirSync(src).filter(f => /\.exr$/i.test(f)).sort() : [path.basename(src)];
  const dir = fs.statSync(src).isDirectory() ? src : path.dirname(src); if (!files.length) throw Error(`No .exr frames in ${src}`);
  const m = /^(.*?)(\d+)(\.exr)$/i.exec(files[0]); if (!m) throw Error(`${files[0]}: name EXR frames with a number (f0001.exr) so their order is known`);
  const pattern = path.join(dir, `${m[1]}%0${m[2].length}d${m[3]}`), out = o.out || path.join(dir, '..', 'from-exr.mp4');
  const look = o.ocio ? `ocio=config=${String(o.ocio).replace(/\\/g, '/').replace(/:/g, '\\:')}:input=${o.input || 'ACEScg'}:display=${o.display || 'sRGB'}:view='${o.view || 'ACES 1.0 - SDR Video'}',format=yuv420p`
    : 'setparams=color_trc=linear:color_primaries=bt709,zscale=npl=100,tonemap=hable:desat=0,zscale=t=709:p=709:m=709:r=tv,format=yuv420p';
  ff('-framerate', String(o.fps || 24), '-start_number', String(Number(m[2])), '-i', pattern, '-vf', look, '-c:v', 'libx264', '-crf', '14', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', out);
  const q = probe(out); if (q.frames !== files.length) throw Error(`${q.frames} frames came out of ${files.length}: a frame is missing from the numbering`);
  console.log(`${q.frames} frames to Rec. 709${o.ocio ? ` through ${o.ocio} (${o.display || 'sRGB'} / ${o.view || 'ACES 1.0 - SDR Video'})` : ' (linear light, filmic tone map)'}: ${path.resolve(out)}\nFor an HDR master from the same frames: render to a mezzanine file first, then node scripts/masters.mjs hdr <file> --from pq`);
}

// ---- the 360 tag: players read it from a small note inside the film's video track (Google's Spherical Video V1 note, a public layout)
const SPHERE = Buffer.from('ffcc8263f8554a938814587a02521fdd', 'hex');
const NOTE = '<?xml version="1.0"?><rdf:SphericalVideo xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#" xmlns:GSpherical="http://ns.google.com/videos/1.0/spherical/"><GSpherical:Spherical>true</GSpherical:Spherical><GSpherical:Stitched>true</GSpherical:Stitched><GSpherical:StitchingSoftware>Odysseus</GSpherical:StitchingSoftware><GSpherical:ProjectionType>equirectangular</GSpherical:ProjectionType></rdf:SphericalVideo>';
function boxes(b, from = 0, to = b.length) { const L = []; for (let i = from; i + 8 <= to;) { let n = b.readUInt32BE(i), h = 8; if (n === 1) { n = Number(b.readBigUInt64BE(i + 8)); h = 16 } else if (n === 0) n = to - i; if (n < h || i + n > to) throw Error('the film file is damaged or not an mp4'); L.push({ type: b.toString('latin1', i + 4, i + 8), at: i, size: n, head: h }); i += n } return L }
export function tag360(src, out) {
  if (fs.statSync(src).size > 2 ** 31 - 1) throw Error('the film is over 2 GB: tag it with Google\'s Spatial Media Metadata Injector (Apache-2.0) instead');
  const b = fs.readFileSync(src), top = boxes(b), moov = top.find(x => x.type === 'moov'), kids = (x, t) => boxes(b, x.at + x.head, x.at + x.size).filter(y => y.type === t); if (!moov) throw Error(`${path.basename(src)} is not an mp4 or mov: export it as mp4 first`);
  const video = kids(moov, 'trak').find(t => kids(t, 'mdia').some(m => kids(m, 'hdlr').some(h => b.toString('latin1', h.at + 16, h.at + 20) === 'vide'))); if (!video) throw Error('no picture track in it');
  if (kids(video, 'uuid').some(u => b.subarray(u.at + 8, u.at + 24).equals(SPHERE))) throw Error(`${path.basename(src)} is already tagged as 360`); if (moov.head !== 8 || video.head !== 8) throw Error('its index is written in the long form, which this does not edit');
  const body = Buffer.concat([SPHERE, Buffer.from(NOTE)]), box = Buffer.alloc(8 + body.length); box.writeUInt32BE(box.length, 0); box.write('uuid', 4, 'latin1'); body.copy(box, 8);
  // every frame after the index moves by the note's length, so its address in the index moves too
  for (const t of kids(moov, 'trak')) for (const m of kids(t, 'mdia')) for (const i of kids(m, 'minf')) for (const s of kids(i, 'stbl')) for (const c of [...kids(s, 'stco'), ...kids(s, 'co64')]) { const n = b.readUInt32BE(c.at + 12), w = c.type === 'co64' ? 8 : 4; for (let k = 0; k < n; k++) { const p = c.at + 16 + k * w, v = w === 8 ? Number(b.readBigUInt64BE(p)) : b.readUInt32BE(p); if (v < moov.at) continue; if (w === 8) b.writeBigUInt64BE(BigInt(v + box.length), p); else { if (v + box.length > 0xffffffff) throw Error('the film is too long for this tag: use Google\'s Spatial Media Metadata Injector (Apache-2.0)'); b.writeUInt32BE(v + box.length, p) } } }
  b.writeUInt32BE(moov.size + box.length, moov.at); b.writeUInt32BE(video.size + box.length, video.at); const end = video.at + video.size; fs.writeFileSync(out, Buffer.concat([b.subarray(0, end), box, b.subarray(end)]));
}
const own = (src, out) => { if (path.resolve(src) === path.resolve(out)) throw Error('the copy cannot have the original\'s own name: give another --out'); return out };
function t360(o) {
  const f = o._[1]; need(f, 'Film'); const p = probe(f); if (Math.abs(p.w - 2 * p.h) > 2) throw Error(`${path.basename(f)} is ${p.w}x${p.h}, not a 360 (equirectangular) film: those are twice as wide as tall. A flat film with a 360 tag plays bent`);
  const out = own(f, o.out || f.replace(/(\.\w+)$/, '.360$1')); tag360(f, out); const q = probe(out); if (q.frames !== p.frames) { fs.rmSync(out, { force: true }); throw Error('the tagged copy lost frames, so it was not kept: use Google\'s Spatial Media Metadata Injector (Apache-2.0)') }
  console.log(`tagged as 360: ${q.w}x${q.h}, ${q.frames} frames, the picture untouched: ${path.resolve(out)}\nCheck it: node scripts/specs.mjs check "${out}" --as 360`);
}
function dome(o) {
  const f = o._[1]; need(f, 'Film'); const p = probe(f), S = Number(o.size || 4096), tilt = Number(o.tilt || 0), out = own(f, o.out || f.replace(/(\.\w+)$/, '.dome.mp4')); if (Math.abs(p.w - 2 * p.h) > 2) throw Error(`${path.basename(f)} is ${p.w}x${p.h}: a dome master is made from a 360 (equirectangular) film, twice as wide as tall. A flat film has nothing to put behind the audience`);
  if (!(S >= 256 && S <= 8192 && S % 2 === 0)) throw Error('--size is an even number up to 8192 (4096 is usual)');
  const mask = path.join(path.dirname(path.resolve(out)), `.dome-mask-${process.pid}.pgm`), px = Buffer.alloc(S * S); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if (Math.hypot(x + 0.5 - S / 2, y + 0.5 - S / 2) < S / 2 - 0.5) px[y * S + x] = 255; fs.writeFileSync(mask, Buffer.concat([Buffer.from(`P5\n${S} ${S}\n255\n`), px]));
  try { ff('-i', f, '-loop', '1', '-i', mask, '-filter_complex', `[0:v]v360=e:fisheye:pitch=${90 - tilt}:h_fov=180:v_fov=180:w=${S}:h=${S},format=gbrp[a];[1:v]format=gbrp[m];[a][m]blend=all_mode=multiply:shortest=1,scale=out_color_matrix=bt709,format=yuv420p[v]`, '-map', '[v]', '-map', '0:a?', '-frames:v', String(p.frames), '-c:v', 'libx264', '-crf', '14', '-c:a', 'copy', out) } finally { fs.rmSync(mask, { force: true }) }
  const q = probe(out); if (q.frames !== p.frames) throw Error(`the dome master has ${q.frames} frames where the film has ${p.frames}`);
  console.log(`dome master: ${S}x${S}, the zenith in the middle${tilt ? `, tilted ${tilt} degrees towards the audience` : ''}, ${q.frames} frames: ${path.resolve(out)}\nA dome often asks for numbered PNG frames and its own tilt: ask before the long render. Check it: node scripts/specs.mjs check "${out}" --as dome`);
}
// 5.1 from the stems, each where a cinema puts it: the voice in the centre, music in front with a little behind, effects in front with their
// low end in the LFE, the room all round. Loudness set once, on the whole mix
function surround(o) {
  const parts = [['voice', 'pan=5.1|c0=0*c0|c1=0*c0|c2=c0|c3=0*c0|c4=0*c0|c5=0*c0', 1], ['music', 'pan=5.1|c0=c0|c1=c1|c2=0*c0|c3=0*c0|c4=0.25*c0|c5=0.25*c1', 2], ['sfx', '', 2], ['ambience', 'pan=5.1|c0=0.5*c0|c1=0.5*c1|c2=0*c0|c3=0*c0|c4=0.8*c0|c5=0.8*c1', 2]].filter(([k]) => o[k] && o[k] !== true); if (parts.length < 2) throw Error('5.1 is built from the stems: give at least two of --voice, --music, --sfx, --ambience. A finished stereo mix cannot be taken apart into 5.1');
  if (!o.ambience) console.log('No --ambience: the speakers behind get only a little of the music. A room or outdoor sound there is what makes 5.1 worth it.'); for (const [k] of parts) need(o[k], `--${k}`);
  const out = own(o[parts[0][0]], o.out || path.join(path.dirname(o[parts[0][0]]), 'mix.5.1.wav')), T = Number(o.lufs || -24), g = [];
  parts.forEach(([k, pan, n], i) => { g.push(`[${i}:a]aformat=sample_rates=48000:channel_layouts=${n === 1 ? 'mono' : 'stereo'}${k === 'sfx' ? `,asplit[a${i}][b${i}];[a${i}]pan=5.1|c0=c0|c1=c1|c2=0*c0|c3=0*c0|c4=0.15*c0|c5=0.15*c1[f${i}];[b${i}]lowpass=f=100,lowpass=f=100,pan=5.1|c0=0*c0|c1=0*c0|c2=0*c0|c3=0.5*c0+0.5*c1|c4=0*c0|c5=0*c0[l${i}];[f${i}][l${i}]amix=inputs=2:normalize=0[s${i}]` : `,${pan}[s${i}]`}`) });
  const mix = g.join(';') + ';' + parts.map((_, i) => `[s${i}]`).join('') + `amix=inputs=${parts.length}:normalize=0:duration=longest`, ins = parts.flatMap(([k]) => ['-i', o[k]]), raw = out.replace(/(\.\w+)?$/, `.raw-${process.pid}.wav`);
  try { ff(...ins, '-filter_complex', mix + '[m]', '-map', '[m]', '-ar', '48000', '-c:a', 'pcm_f32le', raw); const L = loud(raw), F = loud(raw, 'pan=stereo|c0=c0+0.707*c2+0.707*c4|c1=c1+0.707*c2+0.707*c5'); if (!isFinite(L.lufs)) throw Error('the stems are silent'); const G = Math.min(T - L.lufs, -1 - Math.max(L.peak, F.peak)); ff('-i', raw, '-af', `volume=${G.toFixed(2)}dB`, '-c:a', 'pcm_s24le', '-ar', '48000', out);
    console.log(`5.1 mix: ${parts.map(x => x[0]).join(', ')}, ${(L.lufs + G).toFixed(1)} LUFS${L.lufs + G < T - 0.5 ? ` (quieter than the ${T} asked for, so that it does not clip when a TV folds it to stereo)` : ''}, order L R C LFE Ls Rs, 48 kHz 24-bit: ${path.resolve(out)}\nHear it on six speakers before it goes out. Check it: node scripts/specs.mjs check "${out}" --as surround${o.voice ? ` --voice "${o.voice}"` : ''}`) } finally { fs.rmSync(raw, { force: true }) }
}
// first-order AmbiX (W Y Z X, SN3D): each sound placed by its angle round the listener (0 ahead, 90 left, 180 behind) and its height
function spatial(o, list) {
  const at = list.flatMap((x, i) => x === '--at' ? [list[i + 1]] : []).map(x => { const m = /^(.*)@(-?[\d.]+),(-?[\d.]+)$/.exec(x || ''); if (!m) throw Error(`--at "${x}" is written file@angle,height: voice.wav@0,0 is straight ahead, birds.wav@90,30 is left and up`); need(m[1], 'Sound'); return { f: m[1], a: +m[2] * Math.PI / 180, e: +m[3] * Math.PI / 180 } }); if (!at.length) throw Error('spatial needs placed sounds: --at voice.wav@0,0 --at birds.wav@90,30 --out space.wav');
  const out = own(at[0].f, o.out || 'space.ambix.wav'), n = x => (Math.abs(x) < 1e-6 ? 0 : x).toFixed(5), g = at.map((s, i) => `[${i}:a]aformat=sample_rates=48000:channel_layouts=mono,pan=4c|c0=c0|c1=${n(Math.sin(s.a) * Math.cos(s.e))}*c0|c2=${n(Math.sin(s.e))}*c0|c3=${n(Math.cos(s.a) * Math.cos(s.e))}*c0[s${i}]`).join(';') + ';' + at.map((_, i) => `[s${i}]`).join('') + `amix=inputs=${at.length}:normalize=0:duration=longest`, raw = out.replace(/(\.\w+)?$/, `.raw-${process.pid}.wav`);
  try { ff(...at.flatMap(s => ['-i', s.f]), '-filter_complex', g + '[m]', '-map', '[m]', '-c:a', 'pcm_f32le', raw); const pk = loud(raw).peak; ff('-i', raw, '-af', `volume=${Math.min(0, -1 - pk).toFixed(2)}dB`, '-c:a', 'pcm_s24le', '-ar', '48000', out) } finally { fs.rmSync(raw, { force: true }) }
  console.log(`spatial sound: ${at.length} placed sound(s), AmbiX first order (W Y Z X), 48 kHz 24-bit: ${path.resolve(out)}\nThe sounds stand still: a moving one is cut into pieces, or mixed in Reaper. Hear it on headphones with head tracking. Check it: node scripts/specs.mjs check "${out}" --as spatial`);
}
// a gentle clean of an old film: the light evened, dust and grain calmed, frame for frame, and a record of what was done to which original
const CLEAN = { flicker: 'deflicker=size=7:mode=pm', dust: 'tpad=start=1:stop=1:start_mode=clone:stop_mode=clone,tmedian=radius=1,setpts=N/FR/TB', grain: 'hqdn3d=2:1.5:3:3', comb: 'bwdif=mode=send_frame' };
function restore(o) {
  const f = o._[1]; need(f, 'Film'); const steps = String(o.steps && o.steps !== true ? o.steps : 'flicker,grain').split(',').map(s => s.trim()).filter(Boolean), no = steps.filter(s => !CLEAN[s]); if (no.length || !steps.length) throw Error(`no step called ${no.join(', ')}: ${Object.keys(CLEAN).join(', ')}`);
  const p = probe(f), out = own(f, o.out || f.replace(/\.\w+$/, '.restored.mp4')), sha = hash(f); { const q = JSON.parse(spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=r_frame_rate,avg_frame_rate', '-of', 'json', f], { encoding: 'utf8' }).stdout).streams[0], n = s => { const [x, y] = s.split('/').map(Number); return x / y }; if (steps.includes('dust') && Math.abs(n(q.r_frame_rate) - n(q.avg_frame_rate)) > 0.05) throw Error(`the frames of ${path.basename(f)} are not evenly spaced, and the dust step needs them to be: leave dust out (--steps flicker,grain), or have the scan made again at one frame a picture`) }
  ff('-i', f, '-vf', Object.keys(CLEAN).reverse().filter(k => steps.includes(k)).map(k => CLEAN[k]).join(',') + ',format=yuv420p', '-map', '0:v:0', '-map', '0:a?', '-fps_mode', 'passthrough', '-c:v', 'libx264', '-crf', '14', '-c:a', 'aac', '-b:a', '256k', out);
  const q = probe(out); if (q.frames !== p.frames) fs.rmSync(out, { force: true }); if (q.frames !== p.frames) throw Error(`the copy was not kept: it has ${q.frames} frames where the original has ${p.frames}`); fs.writeFileSync(out + '.restore.json', JSON.stringify({ from: path.relative(path.dirname(path.resolve(out)), path.resolve(f)).split(path.sep).join('/'), sha256: sha, steps, made: new Date().toISOString().slice(0, 10) }, null, 2) + '\n');
  console.log(`restored copy: ${q.frames} frames, steps ${steps.join(', ')}: ${path.resolve(out)}\nThe original was not touched; its fingerprint and the steps are in ${path.basename(out)}.restore.json. Scratches, tears and missing frames are not mended here. Watch the two side by side, then: node scripts/specs.mjs check "${out}" --as restored`);
}

if (process.argv[1] && ((a, b) => { try { return fs.realpathSync(path.resolve(a)) === fs.realpathSync(b) } catch { return path.resolve(a) === b } })(process.argv[1], fileURLToPath(import.meta.url))) {
  try {
    const o = opts(process.argv.slice(2)), c = o._[0];
    if (c === 'vr') vr(o); else if (c === '360') v360(o); else if (c === 'hdr') hdr(o); else if (c === 'aces') aces(o);
    else if (c === '360tag') t360(o); else if (c === 'dome') dome(o); else if (c === 'surround') surround(o); else if (c === 'spatial') spatial(o, process.argv.slice(2)); else if (c === 'restore') restore(o);
    else throw Error('Use vr, 360, 360tag, dome, hdr, aces, surround, spatial or restore (node scripts/masters.mjs vr film.mp4 --depth depth.mp4)');
  } catch (e) { if (e?.code) throw e; throw Error(String(e?.message || e).trim().split(/\r?\n/).map(s => s.replace(/\.$/, '')).join('; ')) }
}
