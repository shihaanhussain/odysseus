#!/usr/bin/env node
// Special masters, beyond the flat web exports of export.mjs: a VR side-by-side copy, a flat shot cut from a 360 clip,
// an HDR10 master with its SDR copy, linear EXR or ACES frames to a Rec. 709 film, a 360 tag, a dome master, 5.1 and spatial sound from
// the stems, and a cleaned copy of an old film. guides/captions.md, "Special masters". Each is checked by specs.mjs. Needs ffmpeg.
//   node scripts/masters.mjs vr film.mp4 --depth depth.mp4 [--strength 12] [--half] --out film.vr.mp4
//        a depth clip (white near, black far) from any depth model, e.g. a depth template: node scripts/local.mjs run --template depth --video film.mp4
//   node scripts/masters.mjs 360 pano.mp4 --view yaw,pitch,fov [--size 1080x1920] --out shot.mp4     equirectangular (2:1) in, a flat shot out
//   node scripts/masters.mjs hdr film.mov --out film.hdr.mp4 [--sdr film.sdr.mp4] [--from sdr|pq|hlg]   HDR10 (HEVC 10-bit, BT.2020, PQ)
//        frames/ may be linear EXR renders too: light over white is kept, and the light levels written in the file are measured, never guessed
//   node scripts/masters.mjs aces frames/ --fps 24 --out film.mp4 [--ocio config.ocio --input ACEScg --display sRGB --view "ACES 1.0 - SDR Video"]
//        --out film.mov writes a 10-bit ProRes 4444 master instead of an 8-bit film
//   node scripts/masters.mjs master film.mov|frames/ [--fps 24] [--sound mix.wav] [--codec prores|dnxhr] --out film.master.mov
//        the one 10-bit file every other copy is made from, with a record of what it was made of (film.master.mov.json)
//   node scripts/masters.mjs check film.master.mov      is it cinema-grade? 8-bit or enlarged work never is, whatever file it sits in
//   node scripts/masters.mjs claims <project>           "HDR", "4K", "cinema-grade", "Atmos" in the title, description or deliver.md, held against the files
//        [--made-4k "how"]  the maker's own words that the 4K file in out/ was made at that size, when no master shows it. Kept in project.json for that file
//   node scripts/masters.mjs dcp master.mov --title "Name" [--type FTR|SHR|TLR] [--out folder]     a cinema package, through DCP-o-matic when it is installed
//   node scripts/masters.mjs imf <package folder>       an IMF package checked with Netflix Photon when it is installed (making one is not offered)
//   node scripts/masters.mjs test
//   node scripts/masters.mjs 360tag film.mp4 --out film.360.mp4                      the note players need to show a 360 film as one
//   node scripts/masters.mjs dome film.360.mp4 [--size 4096] [--tilt 0] --out film.dome.mp4          a 360 film as a dome master
//   node scripts/masters.mjs surround --voice v.wav --music m.wav --sfx s.wav --ambience a.wav [--lufs -24] --out mix.5.1.wav
//   node scripts/masters.mjs spatial --at voice.wav@0,0 --at birds.wav@90,30 --out space.wav     first-order AmbiX; angle (90 is left), height
//   node scripts/masters.mjs restore old.mp4 [--steps flicker,dust,grain,comb] --out old.restored.mp4     never touches the original
import './oops.js'; // plain-English errors
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { audio, lossless, sha, source, spectrum } from './stems.mjs';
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
async function hdr(o) {
  needZscale('An HDR master');
  const film = o._[1], s = input(film, o.fps), p = s, out = o.out || (!s.film ? path.join(film, '..', 'film.hdr.mp4') : film.replace(/(\.\w+)$/, '.hdr.mp4')), from = o.from || (s.exr ? 'linear' : 'sdr');
  if (!['sdr', 'pq', 'hlg', 'linear'].includes(from)) throw Error('--from is sdr, pq, hlg or linear');
  const toPQ = 'zscale=t=linear:npl=203,format=gbrpf32le,zscale=p=2020:t=smpte2084:m=2020_ncl:r=tv:npl=203,format=yuv420p10le' /* npl on both: without it on the way out white landed at 100 nits, half as bright as it should be (measured 21 Dec 2026) */;
  const to = from === 'pq' ? 'format=yuv420p10le' : from === 'hlg' ? 'setparams=color_primaries=bt2020:color_trc=arib-std-b67:colorspace=bt2020nc:range=tv,' + toPQ : from === 'linear' ? 'setparams=color_primaries=bt709:color_trc=linear,' + toPQ : 'setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709:range=tv,' + toPQ;
  const light = await lightLevels(s.args, to);
  // the encoder overshoots beside sharp lines, so the light is measured in a finished draft; the tags change no pixel, so the same encode
  // with those numbers is the master, and that one is measured again before it is called made
  const make = (g, file) => ff(...s.args, '-vf', to, '-map', '0:v', '-map', '0:a?', '-c:v', 'libx265', '-crf', '16', '-tag:v', 'hvc1', '-x265-params', `hdr10=1:repeat-headers=1:colorprim=bt2020:transfer=smpte2084:colormatrix=bt2020nc:master-display=G(13250,34500)B(7500,3000)R(34000,16000)WP(15635,16450)L(${g.cll > 4605 ? 10000 : g.cll > 1155 ? 4000 : 1000}0000,1):max-cll=${Math.max(1, g.cll)},${Math.max(1, g.fall)}:log-level=error`,
    '-color_primaries', 'bt2020', '-color_trc', 'smpte2084', '-colorspace', 'bt2020nc', '-c:a', 'copy', file);
  const draft = own(film, out).replace(/(\.\w+)?$/, `.draft-${process.pid}$1`); let g; try { make({ cll: 1000, fall: 400 }, draft); g = pqLight(draft) } finally { fs.rmSync(draft, { force: true }) }
  make(g, out); const fit = checkFile('hdr', out).bad; if (fit.length) { fs.rmSync(out, { force: true }); throw Error(`the HDR master was not kept, it does not fit its own spec: ${fit.join('; ')}`) }
  record(out, s);
  const q = probe(out); if (q.frames !== p.frames) throw Error(`The HDR master has ${q.frames} frames where the film has ${p.frames}`);
  console.log(`HDR10 master: ${q.w}x${q.h}, ${q.frames} frames, HEVC 10-bit, BT.2020, PQ, brightest point ${light.peak.toFixed(0)} nits, brightest frame ${light.average.toFixed(0)} nits on average; brightest pixel ${g.cll} nits (measured in the finished file and tagged): ${path.resolve(out)}${!isHdr(light) ? '\nNOT HDR in the picture: nothing in it is clearly brighter than ordinary white (203 nits). Do not call it HDR.' : ''}${from === 'sdr' ? '\nFrom an SDR film the master looks the same as the film, not brighter. Real HDR needs a source with more range: linear EXR or ACES renders (the aces command keeps them) or camera log.' : ''}`);
  if (o.sdr && o.sdr !== true) {
    // an ordinary picture goes back as it was; light over white is folded in under it, and everything up to 80% is left alone
    ff('-i', out, '-vf', `setparams=color_primaries=bt2020:color_trc=smpte2084:colorspace=bt2020nc:range=tv,zscale=t=linear:npl=203,format=gbrpf32le,zscale=p=709,${isHdr(light) ? `tonemap=mobius:param=0.8:desat=0:peak=${(light.peak / 203).toFixed(2)},` : ''}zscale=t=709:m=709:r=tv,format=yuv420p`, '-map', '0:v', '-map', '0:a?', '-c:v', 'libx264', '-crf', '16', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-c:a', 'aac', o.sdr);
    const a = s.film ? brightness(film) : 0, b = brightness(o.sdr), off = a ? Math.abs(b - a) / a : 0;
    console.log(`SDR copy: ${path.resolve(o.sdr)} (brightness ${b.toFixed(0)}${!s.film ? '; look at it beside the frames' : ` against the film's ${a.toFixed(0)}${off > 0.25 ? ': MORE THAN A QUARTER OFF. Look at it next to the film before posting' : ', close'}`})`);
  }
}
function aces(o) {
  needZscale('Turning EXR frames into a film');
  const s = input(o._[1], o.fps); if (!s.exr) throw Error(`No .exr frames in ${o._[1]}`);
  const out = o.out || path.join(s.dir, '..', 'from-exr.mp4'), mov = /\.mov$/i.test(out);
  ff(...s.args, '-vf', linearLook(o, mov ? 'yuv444p10le' : 'yuv420p'), ...(mov ? CODECS.prores : ['-c:v', 'libx264', '-crf', '14']), ...TAGS.bt709, out); if (mov) record(out, s);
  const q = probe(out); if (q.frames !== s.frames) throw Error(`${q.frames} frames came out of ${s.frames}: a frame is missing from the numbering`);
  console.log(`${q.frames} frames to Rec. 709${o.ocio ? ` through ${o.ocio} (${o.display || 'sRGB'} / ${o.view || 'ACES 1.0 - SDR Video'})` : ' (linear light, filmic tone map)'}${mov ? ', ProRes 4444, 10-bit' : ''}: ${path.resolve(out)}\nFor an HDR master from the same frames: node scripts/masters.mjs hdr ${o._[1]} --fps ${s.fps} --out film.hdr.mp4`);
}
const linearLook = (o, fmt) => o.ocio ? `ocio=config=${String(o.ocio).replace(/\\/g, '/').replace(/:/g, '\\:')}:input=${o.input || 'ACEScg'}:display=${o.display || 'sRGB'}:view='${o.view || 'ACES 1.0 - SDR Video'}',format=${fmt}`
  : `setparams=color_trc=linear:color_primaries=bt709,zscale=npl=100,tonemap=hable:desat=0,zscale=t=709:p=709:m=709:r=tv,format=${fmt}`;

// ---- masters for cinema: what a file really holds, measured
const CODECS = { prores: ['-c:v', 'prores_ks', '-profile:v', '4444', '-vendor', 'apl0'], dnxhr: ['-c:v', 'dnxhd', '-profile:v', 'dnxhr_hqx'] };
const TAGS = { bt709: ['-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-color_range', 'tv'] };
const MASTER = /^(prores|dnxhd|ffv1|jpeg2000|v210|v410|r210|exr|dpx|png|tiff|rawvideo)$/;
const video = f => { const r = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=codec_name,profile,pix_fmt,width,height,r_frame_rate,color_primaries,color_transfer,color_space,color_range', '-of', 'json', f], { encoding: 'utf8' }); try { return JSON.parse(r.stdout).streams[0] || null } catch { return null } };
const bitsOf = pf => /f32/.test(pf) ? 32 : /f16/.test(pf) ? 16 : /p010|x2rgb10|x2bgr10/.test(pf) ? 10 : /(48|64)(le|be)$/.test(pf) ? 16 : +(/(9|10|12|14|16)(le|be)$/.exec(pf)?.[1] || 8);
// a film, or a folder of numbered frames (EXR, PNG, TIFF or DPX)
function input(src, fps) {
  need(src, 'Film or frames folder'); const many = fs.statSync(src).isDirectory() || /\.exr$/i.test(src), dir = fs.statSync(src).isDirectory() ? src : path.dirname(src);
  if (!many) { const v = video(src); if (!v) throw Error('Not a video ffprobe can read: ' + src); return { src, dir, args: ['-i', src], v, ...probe(src), film: true } }
  const files = dir === src ? fs.readdirSync(dir).filter(f => /\d\.(exr|png|tiff?|dpx)$/i.test(f)).sort() : [path.basename(src)]; if (!files.length) throw Error(`No numbered frames (.exr, .png, .tif, .dpx) in ${src}`);
  const m = /^(.*?)(\d+)(\.\w+)$/.exec(files[0]); if (!m) throw Error(`${files[0]}: name frames with a number (f0001.exr) so their order is known`);
  const v = video(path.join(dir, files[0])), rate = Number(fps || 24), list = files.filter(f => f.startsWith(m[1]) && f.endsWith(m[3]));
  return { src, dir, args: ['-framerate', String(rate), '-start_number', String(Number(m[2])), '-i', path.join(dir, `${m[1]}%0${m[2].length}d${m[3]}`)], v, w: v.width, h: v.height, fps: rate, frames: list.length, exr: /exr$/i.test(m[3]), film: false };
}
// up to n frames spread over the clip, as raw 16-bit values
function sample(s, vf, bytes, n = 6) { const step = Math.max(1, Math.floor(s.frames / n)); const b = spawnSync('ffmpeg', ['-v', 'error', ...s.args, '-vf', `select='not(mod(n\\,${step}))',${vf}`, '-fps_mode', 'passthrough', '-frames:v', String(n), '-f', 'rawvideo', '-'], { maxBuffer: 2 ** 31 - 1 }).stdout || Buffer.alloc(0); const out = []; for (let i = 0; i + bytes <= b.length; i += bytes) out.push(new Uint16Array(b.buffer.slice(b.byteOffset + i, b.byteOffset + i + bytes))); return out }
// the levels a picture really uses. 8-bit work saved as 10 or 16 bits has 256 steps or fewer in each colour, or its levels huddle round
// those 256 steps (the converter's rounding): in a real 16-bit picture a quarter of the levels lie that near a step, in 8-bit work nearly all
function depth(s) {
  const stored = bitsOf(s.v.pix_fmt); if (stored <= 8) return { stored, real: 8, levels: 256 };
  const rgb = /rgb|gbr|bgr/.test(s.v.pix_fmt), n = s.w * s.h, planes = rgb ? 3 : 1, F = sample(s, rgb ? 'format=gbrp16le' : 'extractplanes=y,format=gray16le', n * 2 * planes); if (!F.length) throw Error('No picture could be read from ' + s.src);
  let levels = 0, steps = 1; for (let c = 0; c < planes; c++) { const seen = new Uint8Array(65536); for (const f of F) for (let i = c * n; i < (c + 1) * n; i++) seen[f[i]] = 1; let k = 0; const near = [0, 0]; for (let v = 256; v < 65280; v++) if (seen[v]) { k++; [256, 257].forEach((g, i) => { if (Math.abs(v - g * Math.round(v / g)) <= 32) near[i]++ }) }
    levels = Math.max(levels, seen.reduce((a, b) => a + b, 0)); if (k) steps = Math.min(steps, Math.max(...near) / k) }
  return { stored, real: levels <= 256 || (rgb && steps > 0.6) ? 8 : stored, levels, ...(rgb ? { near_8bit_steps: +steps.toFixed(2) } : {}) };
}
// how much weaker the finest detail is than the broad detail. Real pictures at their own size: 10 to 20 dB. The same ones made twice as
// big: 26 to 37 dB. Made 1.5 times bigger: 21 to 26, too close to a soft real picture to call, so that is said, not passed.
// Only true of uncompressed frames: H.264 fills in fine detail, and a doubled film then measures anywhere from 8 to 27 dB. So a
// compressed film can be caught as enlarged, never cleared (claims, '4k').
export function detail(s) {
  const N = Math.min(512, 2 ** Math.floor(Math.log2(Math.min(s.w, s.h)))); if (N < 128) return null; let best = null;
  for (const x of sample(s, 'format=gray16le', s.w * s.h * 2, 4)) {
    const P = new Float64Array(N / 2), add = (at, step) => { const seg = new Float32Array(N); for (let i = 0; i < N; i++) seg[i] = x[at + i * step] / 65535; spectrum(seg, N).forEach((v, i) => { P[i] += 10 ** (v / 10) }) };
    for (let r = 0; r < 80; r++) { add(Math.floor((r + 0.5) * s.h / 80) * s.w + (r * 37) % (s.w - N + 1), 1); add(((r * 37) % (s.h - N + 1)) * s.w + Math.floor((r + 0.5) * s.w / 80), s.w) }
    const S = Array.from(P, p => 10 * Math.log10(p / 160 + 1e-14)), m = (a, z) => { const q = S.slice(Math.round(a * N / 2), Math.round(z * N / 2)); return q.reduce((p, v) => p + v, 0) / q.length };
    let cliff = 0; for (let f = 0.3; f <= 0.86; f += 0.02) cliff = Math.max(cliff, m(f - 0.12, f - 0.03) - m(f + 0.03, f + 0.12));
    const d = { fall: +(m(0.15, 0.3) - m(0.75, 0.97)).toFixed(1), cliff: +cliff.toFixed(1) }; if (!best || d.fall < best.fall) best = d; // the sharpest frame speaks for the film
  }
  return best && { ...best, verdict: best.fall >= 27 || best.cliff >= 9.8 ? 'enlarged' : best.fall >= 21 ? 'soft' : 'own size' };
}
// the light in a picture, in nits, every frame: its brightest point, its brightest frame's average, and the share clearly over ordinary white
const NITS = Float32Array.from({ length: 65536 }, (_, i) => { const e = (i / 65535) ** (1 / 78.84375); return 10000 * (Math.max(e - 0.8359375, 0) / (18.8515625 - 18.6875 * e)) ** (1 / 0.1593017578125) });
async function lightLevels(args, toPQ = '') {
  const c = spawn('ffmpeg', ['-v', 'error', ...args, '-filter_complex', `[0:v]${toPQ ? toPQ + ',' : ''}zscale=m=gbr:r=pc,format=gbrp16le,extractplanes=r+g+b[r][g][b];[r][g]blend=all_mode=lighten[x];[x][b]blend=all_mode=lighten,scale=320:180:flags=neighbor,format=gray16le[o]`, '-map', '[o]', '-f', 'rawvideo', '-'], { stdio: ['ignore', 'pipe', 'pipe'] });
  let err = '', rest = Buffer.alloc(0), peak = 0, average = 0, over = 0, all = 0; const size = 320 * 180 * 2; c.stderr.on('data', d => { err += d }); const closed = once(c, 'close');
  for await (const d of c.stdout) { rest = rest.length ? Buffer.concat([rest, d]) : d; while (rest.length >= size) { let sum = 0; for (let i = 0; i < size; i += 2) { const v = NITS[rest.readUInt16LE(i)]; sum += v; if (v > peak) peak = v; if (v > 300) over++ } average = Math.max(average, sum / (size / 2)); all += size / 2; rest = rest.subarray(size) } }
  const [code] = await closed; if (code || !all) throw Error('ffmpeg stopped while measuring the light: ' + err.trim().split('\n').pop());
  return { peak, average, over: over / all };
}
const isHdr = l => l.peak > 300 && l.over > 0.0001;

// a master carries a record of what it was made of, tied to the file by its checksum: compression hides an 8-bit source from the file alone
const recordOf = f => { try { const j = JSON.parse(fs.readFileSync(f + '.json', 'utf8')); return j.sha256 === sha(f) ? j : { stale: true } } catch { return null } };
const LOSSLESS_PICTURE = /^(ffv1|v210|v410|r210|rawvideo|png|tiff)$/;
function record(out, s, sound) {
  const was = s.film ? recordOf(s.src) : null, d = depth(s), z = detail(s), from = was && !was.stale ? was : { bits: d.real, levels: d.levels, stored: d.stored, size: `${s.w}x${s.h}`, detail: z };
  // a compressed film with no record of its own can hide an 8-bit past, so its bits are a claim, not a proof
  if (!was && s.film && d.real > 8 && !LOSSLESS_PICTURE.test(s.v.codec_name)) from.unproven = `${path.basename(s.src)} (${s.v.codec_name}) has no record of what it was made from`;
  if (from !== was && s.film && !LOSSLESS_PICTURE.test(s.v.codec_name)) from.compressed = s.v.codec_name; // its size is a claim too: see detail()
  const j = { file: path.basename(out), sha256: sha(out), made_from: path.basename(s.src), bits: from.bits, levels: from.levels, stored: from.stored, size: from.size, detail: from.detail, ...(from.unproven ? { unproven: from.unproven } : {}), ...(from.compressed ? { compressed: from.compressed } : {}), ...(sound ? { sound } : {}) };
  fs.writeFileSync(out + '.json', JSON.stringify(j, null, 1) + '\n'); return j;
}
function master(o) {
  const s = input(o._[1], o.fps), codec = o.codec || 'prores', out = o.out || path.join(s.film ? path.dirname(s.src) : path.join(s.dir, '..'), `${path.basename(s.src).replace(/\.\w+$/, '')}.master.mov`); if (!CODECS[codec]) throw Error('--codec is prores or dnxhr');
  if (path.resolve(out) === path.resolve(s.src)) throw Error('The master would overwrite its own source: give another --out');
  if (s.exr) needZscale('A master from EXR frames'); if (o.sound) need(o.sound, 'Sound');
  const fmt = codec === 'prores' ? 'yuv444p10le' : 'yuv422p10le', v = s.v, keep = s.film && v.color_transfer && v.color_transfer !== 'unknown', space = keep && /bt2020/.test(v.color_space || '') ? 'bt2020nc' : 'bt709', prim = keep && v.color_primaries && v.color_primaries !== 'unknown' ? v.color_primaries : 'bt709', trc = keep ? v.color_transfer : 'bt709';
  const look = s.exr ? linearLook(o, fmt) : `scale=${/rgb|gbr|bgr|pal8|gray/.test(v.pix_fmt) ? 'out_color_matrix=bt709:' : ''}out_range=tv:flags=bicubic+accurate_rnd+full_chroma_int,format=${fmt}`;
  ff(...s.args, ...(o.sound ? ['-i', o.sound] : []), '-vf', `${look},setparams=color_primaries=${prim}:color_trc=${trc}:colorspace=${space}:range=tv`, '-map', '0:v:0', '-map', o.sound ? '1:a:0' : '0:a?', ...CODECS[codec], '-color_primaries', prim, '-color_trc', trc, '-colorspace', space, '-color_range', 'tv', '-c:a', 'pcm_s24le', '-ar', '48000', out);
  const q = probe(out); if (q.frames !== s.frames) throw Error(`The master has ${q.frames} frames where the source has ${s.frames}`);
  const from = o.sound || (audio(s.src) ? s.src : ''), heard = from ? source('sound', from) : null; record(out, s, heard ? { file: path.basename(from), ...(heard.fault ? { fault: heard.fault } : {}) } : null);
  console.log(`Master: ${q.w}x${q.h}, ${q.frames} frames, ${codec === 'prores' ? 'ProRes 4444' : 'DNxHR HQX'}, 10-bit, ${prim}/${trc}: ${path.resolve(out)}\nMake every other copy from this file.`);
}
export async function grade(f) { // { bad: why it is not cinema-grade, soft: to look at, hdr, facts }
  const v = video(f); if (!v) throw Error('Not a video ffprobe can read: ' + f);
  const s = input(f), d = depth(s), z = detail(s), a = audio(f), r = recordOf(f), bad = [], soft = [], pq = /smpte2084|arib-std-b67/.test(v.color_transfer || ''); let light = null;
  if (!MASTER.test(v.codec_name)) bad.push(`${v.codec_name} is a delivery copy: a master is ProRes, DNxHR or lossless`);
  if (d.stored < 10) bad.push(`the picture is ${d.stored}-bit`); else if (d.real < 10 && !(r && !r.stale && r.bits >= 10)) bad.push(`8-bit work in a ${d.stored}-bit file: only ${d.levels} levels are used`);
  if (!r) bad.push('nothing shows what it was made from (masters.mjs master writes that record)'); else if (r.stale) bad.push('the file was changed after its record was written'); else { if (r.bits < 10) bad.push(`it was made from ${r.bits}-bit work (${r.made_from}): a bigger file adds no colour`); if (r.unproven) bad.push(r.unproven + ', so its colour depth is not proven') }
  const e = r?.detail?.verdict === 'enlarged' ? r.detail : z?.verdict === 'enlarged' ? z : null; if (e) bad.push(`it looks enlarged, or soft all through: its finest detail is ${e.fall} dB under the broad detail (real pictures at their own size: 10 to 20)`); else if (!z) bad.push('too small to measure'); else if (z.verdict === 'soft') soft.push(`fine detail is weak (${z.fall} dB down): look at it full size; a picture made up to 1.5 times bigger can look like this`);
  if (Math.max(v.width, v.height) < 1998 || Math.min(v.width, v.height) < 858) bad.push(`${v.width}x${v.height} is under a 2K cinema frame (1998x1080 or 2048x858)`);
  const range = v.color_range && v.color_range !== 'unknown' ? v.color_range : v.codec_name === 'prores' ? 'tv' : ''; // ProRes has no field for the range: it is video range by its own standard, and ffmpeg 6 says nothing where ffmpeg 7 says tv
  const blank = [['color_primaries', 'primaries'], ['color_transfer', 'transfer'], ['color_space', 'matrix'], ['color_range', 'range']].filter(([k]) => k === 'color_range' ? !range : !v[k] || v[k] === 'unknown').map(x => x[1]); if (blank.length) bad.push(`its colour is not written in the file (${blank.join(', ')}): every player will guess`);
  if (!a) soft.push('no sound in it'); else { if (!lossless(a.codec_name) || +a.sample_rate !== 48000 || a.codec_name === 'pcm_s16le') bad.push(`the sound is ${a.codec_name} at ${a.sample_rate} Hz, not 24-bit at 48000`); if (r?.sound?.fault) bad.push('its sound: ' + r.sound.fault) }
  if (pq && hasZscale()) { light = await lightLevels(s.args, v.color_transfer === 'smpte2084' ? '' : 'zscale=t=smpte2084') }
  const hdr = !!(pq && light && d.stored >= 10 && isHdr(light));
  return { bad, soft, hdr, pq, light, bits: d, v, size: `${v.width}x${v.height}`, enlarged: !!e, ownSize: !e && !!r && !r.stale && !r.compressed && r.detail?.verdict === 'own size' };
}
async function check(o) {
  const f = o._[1]; need(f, 'Master'); const g = await grade(f);
  console.log(`${path.basename(f)}: ${g.size}, ${g.v.codec_name}, ${g.bits.stored}-bit file, ${g.bits.stored > 8 ? g.bits.levels + ' levels used' : '8-bit picture'}, ${g.v.color_primaries || '?'}/${g.v.color_transfer || '?'}`);
  if (g.pq) console.log(g.light ? `HDR: ${g.hdr ? 'yes' : 'NO, an ordinary picture in an HDR file'}, brightest point ${g.light.peak.toFixed(0)} nits, ${(g.light.over * 100).toFixed(2)}% over 300 nits` : 'HDR: not judged, this ffmpeg has no zscale filter');
  for (const x of g.soft) console.log('Look: ' + x);
  console.log(g.bad.length ? `NOT CINEMA-GRADE\n- ${g.bad.join('\n- ')}` : 'CINEMA-GRADE by its numbers. Watch it once, full size, on the best screen you have.'); if (g.bad.length) process.exitCode = 2;
}

// what the words around a film promise, held against the files in out/. Only a promise about THIS file counts: "in 4K", "[HDR]", "HDR version"
const PROMISE = [
  ['cinema', /\b(cinema|theat(?:re|er|rical))[- ](grade|quality|master)\b/i], ['atmos', /\b(dolby )?atmos\b/i], ['dolby', /\bdolby vision\b/i],
  ['hdr', /[[(#]\s*(?:4k\s*)?hdr(?:10)?\b|\bin (?:4k )?hdr\b|\bhdr(?:10)? (?:version|video|master|copy|film)\b/i], ['bits', /\b1[02][- ]?bit (?:colou?r|master|video|version|film)\b/i], ['4k', /[[(#]\s*(?:4k|uhd)\b|\bin (?:4k|uhd)\b|\b(?:4k|uhd) (?:version|video|master|copy|film|quality|hdr)\b/i]
];
export async function claims(dir, words) {
  if (words !== undefined && !(typeof words === 'string' && words.trim())) throw Error('--made-4k needs the maker\'s own words: --made-4k "every shot was rendered at 3840x2160"');
  const texts = [path.join(dir, 'deliver.md'), ...['', 'out', 'package'].flatMap(p => { const q = path.join(dir, p); return fs.existsSync(q) ? fs.readdirSync(q).filter(f => /^(title|description|package|caption|post)[\w.-]*\.(txt|md)$/i.test(f)).map(f => path.join(q, f)) : [] })].filter(f => fs.existsSync(f));
  const found = []; for (const f of texts) for (const line of fs.readFileSync(f, 'utf8').replace(/<!--[\s\S]*?-->/g, '').split(/\r?\n/)) for (const [kind, re] of PROMISE) { const m = re.exec(line); if (m && !/\b(no|not|never|isn't|without|instead of)\b[^.]{0,20}$/i.test(line.slice(0, m.index)) && !/not needed/i.test(line)) found.push({ kind, said: m[0].trim(), where: path.basename(f) }) }
  if (!found.length) return { found, bad: [] };
  const files = ['out', 'out/masters'].flatMap(p => { const q = path.join(dir, p); return fs.existsSync(q) ? fs.readdirSync(q).filter(f => /\.(mp4|mov|mkv|webm)$/i.test(f)).map(f => path.join(q, f)) : [] }), G = []; for (const f of files) G.push({ f, ...await grade(f) });
  // 4K is held up by a master's record of uncompressed 4K frames, or by the maker's words for that very file; never by a compressed picture alone
  const pj = path.join(dir, 'project.json'), kept = fs.existsSync(pj) ? JSON.parse(fs.readFileSync(pj, 'utf8')) : null, big = G.filter(g => Math.max(g.v.width, g.v.height) >= 3840);
  if (words && big.length) { if (!kept) throw Error(`No project.json in ${dir} to keep the maker's words in`); kept.made_4k = { why: words.trim(), files: Object.fromEntries(big.map(g => [path.basename(g.f), sha(g.f)])) }; fs.writeFileSync(pj, JSON.stringify(kept, null, 2) + '\n') }
  const by = kept?.made_4k, spoken = by?.why && !big.some(g => g.ownSize) ? big.find(g => by.files?.[path.basename(g.f)] === sha(g.f)) : null;
  const test = { cinema: g => !g.bad.length, hdr: g => g.hdr, bits: g => g.bits.real >= 10 && !g.bad.some(b => /made from \d-bit|not proven|nothing shows|changed after/.test(b)), '4k': g => big.includes(g) && (g.ownSize || g === spoken), atmos: () => false, dolby: () => false };
  const why = { cinema: 'no file in out/ is cinema-grade (masters.mjs check names why)', hdr: G.some(g => g.pq && !g.light) ? 'the light in the HDR file in out/ cannot be measured: this ffmpeg has no zscale filter (install a full build, then run this again)' : 'no file in out/ has a picture brighter than ordinary white', bits: 'no file in out/ is proven 10-bit', '4k': !big.length ? 'no file in out/ is 3840 or more across' : `that is not proven: ${big.map(g => path.basename(g.f) + (g.enlarged ? ' looks enlarged, or soft all through' : ' is big enough, but a compressed film made from a smaller one can look the same')).join('; ')}. Make the master from the 4K frames (masters.mjs master <frames> --out out/masters/film.mov), have the maker say how it was made at 4K (masters.mjs claims <project> --made-4k "..."), or take the promise out`, atmos: 'nothing here makes Dolby Atmos: call the sound stereo, 5.1 or ambisonic, whichever it is', dolby: 'nothing here makes Dolby Vision: HDR10 is what masters.mjs hdr writes' };
  return { found, spoken: spoken && { file: path.basename(spoken.f), why: by.why, enlarged: spoken.enlarged }, bad: found.filter(c => !G.some(test[c.kind])).map(c => `${c.where} says "${c.said}", but ${why[c.kind]}`) };
}

// other people's free programs, used only when they are on this computer
const tool = (name, env, more = []) => { const exe = process.platform === 'win32' ? name + '.exe' : name; if (process.env[env]) { const f = path.join(process.env[env], exe); return fs.existsSync(f) ? f : null } return [...(process.env.PATH || '').split(path.delimiter), ...more].map(d => path.join(d, exe)).find(f => fs.existsSync(f)) || null };
const here = f => fileURLToPath(new URL(f, import.meta.url));
async function dcp(o) {
  const f = o._[1]; need(f, 'Master'); if (!o.title || o.title === true) throw Error('A cinema package needs its name: --title "Name"');
  const type = String(o.type || 'SHR').toUpperCase(); if (!/^(FTR|SHR|TLR|TST|ADV|POL|PSA)$/.test(type)) throw Error('--type is FTR (feature), SHR (short), TLR (trailer), ADV, PSA or TST');
  const fit = spawnSync(process.execPath, [here('./shoot.mjs'), '--dcp', f], { encoding: 'utf8' }); if (fit.status) { console.log(fit.stdout.split('\n').filter(l => l.startsWith('- ')).join('\n') + '\nDCP NOT MADE: conform the master first.'); process.exitCode = 2; return }
  const g = await grade(f); console.log(g.bad.length ? `This master is NOT cinema-grade: ${g.bad.join('; ')}. The package will play; do not sell it as more than it is.` : 'The master is cinema-grade by its numbers.');
  const W = ['C:/Program Files/DCP-o-matic 2/bin', '/Applications/DCP-o-matic 2.app/Contents/MacOS'], create = tool('dcpomatic2_create', 'ODYSSEUS_DCPOMATIC', W), cli = tool('dcpomatic2_cli', 'ODYSSEUS_DCPOMATIC', W);
  if (!create || !cli) { console.log('DCP NOT MADE: DCP-o-matic is not on this computer. It is free and open source (https://dcpomatic.com); install it, then run this again. Installed somewhere else: ODYSSEUS_DCPOMATIC=<the folder with dcpomatic2_create>.'); process.exitCode = 3; return }
  const out = path.resolve(o.out || f.replace(/\.\w+$/, '') + '.dcp'); if (fs.existsSync(out) && fs.readdirSync(out).length) throw Error(`${out} is not empty: give a new --out`);
  for (const [exe, a] of [[create, ['-n', String(o.title), '-c', type, '--container-ratio', g.v.width === 2048 && g.v.height === 858 ? '239' : '185', '-o', out, path.resolve(f)]], [cli, [out]]]) { const r = spawnSync(exe, a, { encoding: 'utf8', maxBuffer: 1 << 28 }); if (r.status) throw Error(`${path.basename(exe)} stopped: ${(r.stderr || r.stdout || String(r.error || '')).trim().split('\n').pop()}`) }
  const made = fs.readdirSync(out, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => path.join(out, d.name)).find(d => fs.readdirSync(d).some(x => /^ASSETMAP/i.test(x)) && fs.readdirSync(d).filter(x => /\.mxf$/i.test(x)).length); if (!made) throw Error('DCP-o-matic ended, but no package (ASSETMAP and MXF files) is in ' + out);
  console.log(`DCP: ${made}\nPlay it in DCP-o-matic's own player, then test it in a real cinema before a festival.`);
}
function imf(o) {
  const dir = o._[1]; need(dir, 'IMF package folder'); if (!fs.readdirSync(dir).some(f => /^ASSETMAP/i.test(f))) throw Error(`${dir} is not an IMF package: it has no ASSETMAP.xml. This skill checks a package; it does not make one (DaVinci Resolve Studio and Netflix's own partners do)`);
  const lib = process.env.ODYSSEUS_PHOTON, java = tool('java', 'ODYSSEUS_JAVA'); if (!lib || !fs.existsSync(lib) || !java) { console.log(`IMF NOT CHECKED: ${!java ? 'Java is not on this computer' : 'Netflix Photon was not found'}. Photon is free (Apache-2.0, https://github.com/Netflix/photon): build it, then set ODYSSEUS_PHOTON to the folder with its .jar files.`); process.exitCode = 3; return }
  const r = spawnSync(java, ['-cp', path.join(lib, '*'), 'com.netflix.imflibrary.app.IMPAnalyzer', path.resolve(dir)], { encoding: 'utf8', maxBuffer: 1 << 28 }), t = r.stdout + r.stderr, bad = t.split('\n').filter(l => /\b(FATAL|ERROR|NON_FATAL)\b/.test(l) && !/\b0 (errors|fatal)/i.test(l));
  if (r.status || bad.length || !t.trim()) { console.log('IMF FAIL (Netflix Photon)\n- ' + (bad.slice(0, 20).join('\n- ') || `Photon ended with code ${r.status} and ${t.trim() ? 'said: ' + t.trim().split('\n').pop() : 'no words'}`)); process.exitCode = 2 } else console.log('IMF: Netflix Photon finds no error in ' + path.resolve(dir));
}

async function selfTest() {
  const fail = [], ok = (c, m) => { if (!c) fail.push(m) }, D = fs.mkdtempSync(path.join(os.tmpdir(), 'masters test ')), p = (...a) => path.join(D, ...a), W = 2048, H = 858, zs = hasZscale();
  const me = (...a) => { const r = spawnSync(process.execPath, [here('./masters.mjs'), ...a], { encoding: 'utf8', env: { ...process.env, ODYSSEUS_DCPOMATIC: p('no tools'), ODYSSEUS_PHOTON: '', ODYSSEUS_JAVA: p('no tools') } }); return { status: r.status, t: (r.stdout + r.stderr).trim() } };
  // a picture with fine detail and smooth shade, worked out in 16 bits, and the same frames as 8-bit work and as a small picture enlarged
  const frames = (name, vf) => { fs.mkdirSync(p(name)); ff(...(vf ? ['-i', p('real', 'f%03d.tif'), '-vf', vf] : ['-f', 'lavfi', '-i', `nullsrc=size=${W}x${H}:rate=24,format=gbrp16le,geq=r='X*24+Y*4+3000*random(1)':g='60000-X*20+3000*random(2)':b='Y*60+3000*random(3)'`]), '-frames:v', '2', p(name, 'f%03d.tif')); return p(name) };
  ff('-f', 'lavfi', '-i', "aevalsrc='0.1*(random(0)-0.5)':s=48000:d=0.2", '-c:a', 'pcm_s24le', p('mix.wav'));
  const m = (src, out, ...a) => { const r = me('master', src, '--fps', '24', '--sound', p('mix.wav'), '--out', p(out), ...a); if (r.status) fail.push(out + ': ' + r.t); return me('check', p(out)) };
  const good = m(frames('real', ''), 'real.mov'); ok(good.status === 0 && /^CINEMA-GRADE/m.test(good.t), 'a 16-bit 2K render becomes a cinema-grade master: ' + good.t);
  { const v = video(p('real.mov')); ok(v.codec_name === 'prores' && /10le|12le/.test(v.pix_fmt) && v.color_transfer === 'bt709' && v.color_primaries === 'bt709' && (v.color_range || 'tv') === 'tv' && audio(p('real.mov')).codec_name === 'pcm_s24le', 'ProRes, 10 bits or more, colour written in, 24-bit sound: ' + JSON.stringify(v)) }
  { const r = m(frames('eight', 'format=rgb24,format=rgb48le'), 'eight.mov'); ok(r.status === 2 && /made from 8-bit work/.test(r.t), '8-bit work saved as 16-bit frames is not cinema-grade: ' + r.t) }
  { const r = m(frames('big', `scale=${W / 2}:${H / 2}:flags=area,scale=${W}:${H}:flags=lanczos`), 'big.mov'); ok(r.status === 2 && /looks enlarged/.test(r.t), 'an enlarged picture is not cinema-grade: ' + r.t) }
  { ff('-i', p('real.mov'), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '12', '-c:a', 'aac', p('web.mp4')); const r = m(p('web.mp4'), 'from web.mov'); ok(r.status === 2 && /made from 8-bit work \(web\.mp4\)/.test(r.t), 'a master made from a web copy says so: ' + r.t);
    fs.copyFileSync(p('from web.mov'), p('bare.mov')); ok(/nothing shows what it was made from/.test(me('check', p('bare.mov')).t), 'a master with no record is not proven'); const again = m(p('bare.mov'), 'again.mov'); ok(again.status === 2 && /not proven/.test(again.t), 'passing it through once more does not clean it: ' + again.t);
    fs.copyFileSync(p('real.mov.json'), p('bare.mov.json')); ok(/changed after its record/.test(me('check', p('bare.mov')).t), 'another film\'s record does not count') }
  { ff('-i', p('mix.wav'), '-c:a', 'libmp3lame', p('mix.mp3')); const r = me('master', p('real'), '--sound', p('mix.mp3'), '--out', p('mp3.mov')), c = me('check', p('mp3.mov')); ok(r.status === 0 && c.status === 2 && /is MP3, a lossy copy/.test(c.t), 'an MP3 under a good picture is named: ' + c.t) }
  { const r = m(p('real'), 'real dnx.mov', '--codec', 'dnxhr'); ok(r.status === 0, 'DNxHR HQX works too: ' + r.t) }
  // the words around the film
  const proj = (name, text, ...files) => { fs.mkdirSync(p(name, 'out'), { recursive: true }); fs.writeFileSync(p(name, 'out', 'description.txt'), text); for (const f of files) for (const x of [f, f + '.json']) if (fs.existsSync(p(x))) fs.copyFileSync(p(x), p(name, 'out', x)); return me('claims', p(name)) };
  { const r = proj('c1', 'Our film, now in 4K HDR with Dolby Atmos.\nA cinema-grade master.', 'web.mp4'); ok(r.status === 2 && /in 4K HDR"[^\n]*brighter/.test(r.t) && /in 4K/.test(r.t) && /Dolby Atmos/.test(r.t) && /cinema-grade/.test(r.t), 'false promises are refused one by one: ' + r.t) }
  { const r = proj('c2', 'A cinema-grade master of our film.', 'real.mov'); ok(r.status === 0, 'a true one passes: ' + r.t) }
  { const r = proj('c3', 'How HDR works, and why 4K matters less than you think. This is not in 4K.', 'web.mp4'); ok(r.status === 0 && /no promise/.test(r.t), 'a film about HDR promises nothing: ' + r.t) }
  // 4K: a 1080 film doubled and compressed can measure like a real one (H.264 fills in fine detail), so the picture alone never holds the promise up
  { const small = 'testsrc2=size=1920x1080:rate=24', x264 = ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p'], four = 'Watch the full film in 4K.', words = 'every shot was drawn at 3840x2160'; ff('-f', 'lavfi', '-i', small, '-frames:v', '6', '-vf', 'scale=3840:2160:flags=bicubic', ...x264, p('doubled.mp4'));
    const z = JSON.stringify(detail(input(p('doubled.mp4')))), r = proj('k1', four, 'doubled.mp4'); ok(r.status === 2 && /"in 4K"[^\n]*not proven/.test(r.t), `a 1080 film doubled to 4K and compressed is not confirmed as 4K (measured ${z}): ${r.t}`);
    ok(me('master', p('doubled.mp4'), '--out', p('doubled.mov')).status === 0 && proj('k2', four, 'doubled.mov').status === 2, 'a master made from that film proves nothing either'); fs.writeFileSync(p('doubled.mp4.json'), '{"sha256":"old"}'); me('master', p('doubled.mp4'), '--out', p('stale.mov')); fs.rmSync(p('doubled.mp4.json')); ok(proj('k4', four, 'stale.mov').status === 2, 'nor does one made from it beside an out-of-date record');
    fs.mkdirSync(p('native')); ff('-f', 'lavfi', '-i', "testsrc2=size=3840x2160:rate=24,noise=alls=12:allf=t", '-frames:v', '2', '-pix_fmt', 'rgb24', p('native', 'f%03d.png')); me('master', p('native'), '--fps', '24', '--out', p('native.mov')); { const n = proj('k3', four, 'native.mov'); ok(n.status === 0 && /held up by a file/.test(n.t), 'a master made from 4K frames holds the promise up: ' + n.t) }
    ok(me('claims', p('k1'), '--made-4k').status === 1, 'a bare --made-4k is refused'); ok(me('claims', p('k1'), '--made-4k', words).status === 1, 'words with no project.json to keep them in are refused'); fs.writeFileSync(p('k1', 'project.json'), '{"name":"k1"}');
    const y = me('claims', p('k1'), '--made-4k', words), kept = me('claims', p('k1')); ok(y.status === 0 && kept.status === 0 && kept.t.includes(words) && !/held up by/.test(kept.t), 'the maker\'s words are a way through, kept, and never called measured: ' + y.t + ' / ' + kept.t);
    fs.copyFileSync(p('web.mp4'), p('k1', 'out', 'doubled.mp4')); ok(me('claims', p('k1'), '--made-4k', words).status === 2, 'words do not make a small file 4K'); ff('-i', p('doubled.mov'), ...x264, p('k1', 'out', 'doubled.mp4')); ok(me('claims', p('k1')).status === 2, 'the words cover the file they were said of, not another one put in its place') }
  // the free programs: absent is said plainly, never passed; present is used and its result looked at
  { const r = me('dcp', p('real.mov'), '--title', 'Test'); ok(r.status === 3 && /DCP NOT MADE: DCP-o-matic is not on this computer/.test(r.t), 'no DCP-o-matic is a plain stop: ' + r.t); const w = me('dcp', p('web.mp4').replace('web', 'small'), '--title', 'T'); ok(w.status === 1, 'no file is a stop') }
  { fs.mkdirSync(p('imp')); ok(me('imf', p('imp')).status === 1, 'a folder that is no package is refused'); fs.writeFileSync(p('imp', 'ASSETMAP.xml'), '<x/>'); const r = me('imf', p('imp')); ok(r.status === 3 && /IMF NOT CHECKED/.test(r.t), 'no Photon is a plain stop: ' + r.t) }
  if (zs) { ff('-f', 'lavfi', '-i', 'color=white:size=640x360:rate=24', '-frames:v', '2', '-pix_fmt', 'yuv420p', '-c:v', 'libx264', p('white.mp4')); const w = me('hdr', p('white.mp4'), '--out', p('white.hdr.mp4'), '--sdr', p('white.sdr.mp4')), wn = +(/brightest point (\d+) nits/.exec(w.t) || [])[1]; ok(wn > 195 && wn < 212, 'ordinary white lands at 203 nits: ' + w.t); ok(/, close\)/.test(w.t), 'and comes back as white in the SDR copy: ' + w.t);
    // light: 1.0 in a linear render is ordinary white (203 nits), 4.0 is four times that
    fs.mkdirSync(p('exr')); ff('-f', 'lavfi', '-i', "nullsrc=size=640x360:rate=24,format=gbrpf32le,geq=r='if(lt(X,64),4,X/640)':g='if(lt(X,64),4,X/640)':b='if(lt(X,64),4,X/640)'", '-frames:v', '3', p('exr', 'f%03d.exr'));
    const r = me('hdr', p('exr'), '--fps', '24', '--out', p('hdr.mp4')), n = +(/brightest point (\d+) nits/.exec(r.t) || [])[1]; ok(r.status === 0 && n > 780 && n < 845 && !/NOT HDR/.test(r.t), 'a render with light over white makes a real HDR master, 812 nits by the sum 4 x 203: ' + r.t); ok(/HDR: yes/.test(me('check', p('hdr.mp4')).t), 'and the file itself measures as HDR: ' + me('check', p('hdr.mp4')).t);
    const side = spawnSync('ffprobe', ['-v', 'error', '-read_intervals', '%+#1', '-show_frames', '-select_streams', 'v:0', p('hdr.mp4')], { encoding: 'utf8' }).stdout, cll = +(/max_content=(\d+)/.exec(side) || [])[1]; ok(cll >= n - 2 && cll <= n * 1.15 + 5, `the light level written in the file covers the brightest pixel the encoder made of it: ${cll} against ${n}`);
    const s = me('hdr', p('web.mp4'), '--out', p('sdr in hdr.mp4')); ok(s.status === 0 && /NOT HDR in the picture/.test(s.t), 'an ordinary film in an HDR file is called what it is: ' + s.t); const c = proj('c4', 'Watch it in HDR', 'sdr in hdr.mp4'); ok(c.status === 2, 'and cannot be sold as HDR: ' + c.t); ok(proj('c5', 'Watch it in HDR', 'hdr.mp4').status === 0, 'the real one can');
    const a = me('aces', p('exr'), '--out', p('look.mov')); ok(a.status === 0 && /10-bit/.test(a.t) && /10le|12le/.test(video(p('look.mov')).pix_fmt), 'EXR frames go to a 10-bit master, not only an 8-bit film: ' + a.t);
  } else { ok(/zscale/.test(me('hdr', p('web.mp4')).t), 'no zscale: HDR is refused by name');
    ff('-f', 'lavfi', '-i', 'color=white:size=640x360:rate=24', '-vf', 'format=yuv420p10le,setparams=color_primaries=bt2020:color_trc=smpte2084:colorspace=bt2020nc:range=tv', '-frames:v', '2', '-c:v', 'libx265', '-x265-params', 'log-level=error', p('pq.mp4')); const r = proj('c6', 'Watch it in HDR', 'pq.mp4'); ok(r.status === 2 && /cannot be measured[^\n]*zscale/.test(r.t), 'no zscale: an HDR promise is held back because it cannot be measured, not called false: ' + r.t) }
  fs.rmSync(D, { recursive: true, force: true });
  if (fail.length) { console.log('masters self-test: FAIL\n- ' + fail.join('\n- ')); process.exit(1) }
  console.log(`masters self-test: ok (10-bit masters, 8-bit and enlarged work named, records tied to their file, claims held to the files, DCP and IMF tools asked for${zs ? ', HDR light measured' : '; HDR NOT RUN, no zscale'})`);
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
    if (c === 'vr') vr(o); else if (c === '360') v360(o); else if (c === 'hdr') await hdr(o); else if (c === 'aces') aces(o); else if (c === 'master') master(o); else if (c === 'check') await check(o); else if (c === 'dcp') await dcp(o); else if (c === 'imf') imf(o);
    else if (c === 'claims') { need(o._[1], 'Project'); const r = await claims(o._[1], o['made-4k']), said = r.spoken && r.found.some(x => x.kind === '4k') ? r.spoken : null, held = r.found.filter(x => !said || x.kind !== '4k'); console.log(r.bad.length ? 'Claims: FAIL\n- ' + r.bad.join('\n- ') : `Claims: ok, ${r.found.length ? [held.length && held.map(x => '"' + x.said + '"').join(', ') + ' held up by a file in out/', said && `4K in the maker's words, not measured: "${said.why}" (${said.file}${said.enlarged ? ', which LOOKS ENLARGED, or soft all through: look at it full size' : ''})`].filter(Boolean).join('; ') : 'no promise of 4K, HDR, 10-bit, Atmos or cinema grade'}`); if (r.bad.length) process.exitCode = 2 }
    else if (c === 'test') await selfTest();
    else if (c === '360tag') t360(o); else if (c === 'dome') dome(o); else if (c === 'surround') surround(o); else if (c === 'spatial') spatial(o, process.argv.slice(2)); else if (c === 'restore') restore(o);
    else throw Error('Use vr, 360, 360tag, dome, hdr, aces, surround, spatial, restore, master, check, claims, dcp or imf (node scripts/masters.mjs check film.master.mov)');
  } catch (e) { if (e?.code) throw e; throw Error(String(e?.message || e).trim().split(/\r?\n/).map(s => s.replace(/\.$/, '')).join('; ')) }
}
