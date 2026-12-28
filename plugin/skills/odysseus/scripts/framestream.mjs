// Reads a film one frame at a time, so a check can watch an hour with the memory of a minute. Used by pathcheck, motioncheck,
// wobblecheck and frames.mjs (before, each loaded the whole film: past about 11 minutes some stopped without a word).
//   for await (const [i, F] of grayFrames(film, { w, h, vf, back })) ...   F(k) is frame k, for the last `back` frames only
// It reads to the last frame or it throws: a film that breaks off is "not checked", never "passed".
import './exepath.js'; // programs come from PATH, never from the current folder
import { spawn, spawnSync } from 'node:child_process';

// width, height, the file's own frame rate and how many frames it holds: what the file says or what is really in it, whichever is more
export function probe(file) {
  const q = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-count_packets', '-show_entries', 'stream=width,height,r_frame_rate,nb_frames,nb_read_packets', '-of', 'json', file], { encoding: 'utf8' });
  if (q.error) throw Error('ffprobe is not installed, so this film cannot be checked. Run doctor.mjs to see how to get ffmpeg.');
  let s; try { s = JSON.parse(q.stdout).streams[0] } catch { } if (!s?.width) throw Error(`${file} cannot be read as a film, so it was not checked: ${(q.stderr || 'no picture in it').trim().split('\n')[0]}`);
  const [a, b] = String(s.r_frame_rate).split('/').map(Number); return { w: s.width, h: s.height, fps: a / (b || 1) || 30, frames: Math.max(+s.nb_read_packets || 0, +s.nb_frames || 0) };
}
// "0.66-0.84" -> is this row (0 to 1 from the top) inside the band to leave out (burned-in captions)?
export const band = v => { const [a, b] = String(v || '').split('-').map(Number); return Number.isFinite(a) && Number.isFinite(b) && b > a ? y => y >= a && y <= b : () => false };

export async function* grayFrames(file, { w, h, vf = '', from = 0, to = null, back = 1, input = ['-i', file], flags = 'area', expect = null } = {}) {
  const size = w * h, ring = Array.from({ length: back + 1 }, () => Buffer.alloc(size)), at = k => ring[k % (back + 1)];
  const p = spawn('ffmpeg', ['-nostdin', '-v', 'error', ...(from ? ['-ss', String(from)] : []), ...(to ? ['-t', String(to - from)] : []), ...input, '-map', '0:v:0', '-vf', `scale=${w}:${h}:flags=${flags}${vf ? ',' + vf : ''},format=gray`, '-f', 'rawvideo', '-'], { stdio: ['ignore', 'pipe', 'pipe'] });
  let err = '', fault = null; p.stderr.on('data', d => { if (err.length < 4000) err += d }); p.on('error', e => { fault = e });
  const ended = new Promise(r => { p.once('close', r); p.once('error', () => r(-1)) });
  let n = 0, fill = 0;
  try {
    for await (const chunk of p.stdout) for (let o = 0; o < chunk.length;) {
      const take = Math.min(size - fill, chunk.length - o); chunk.copy(at(n), fill, o, o + take); fill += take; o += take;
      if (fill === size) { fill = 0; yield [n, at]; n++ }
    }
    const code = await ended;
    if (fault) throw Error(fault.code === 'ENOENT' ? 'ffmpeg is not installed, so this film cannot be checked. Run doctor.mjs to see how to get it.' : fault.message);
    if (code || !n) throw Error(`ffmpeg could not read ${file}: ${err.trim().split('\n')[0] || 'no frames'}`);
    if (expect && n < expect - 1) throw Error(`Only ${n} of the ${expect} frames in ${file} could be read, so it was NOT checked to the end. The file is damaged after ${n} frames: render it again.`);
  } finally { if (p.exitCode === null) p.kill() }
}
// a film drawn at fewer pictures a second than the file shows (a style on twos): one frame per drawing. A frame like the one before
// it is the same drawing held, but never more than hold - 1 times: a drawing held too long still counts, so a stuck frame is seen.
export function drawings(hold) {
  let held = 0, usual = 0; const at = [];
  return { at, keep(i, change) { if (hold > 1 && i && held < hold - 1 && (change < 0.03 || change < 0.12 * usual)) { held++; return false } held = 0; if (i) usual = usual ? usual * .8 + change * .2 : change; at.push(i); return true } };
}
// the sound the same way: [start sample, Float32Array] blocks, one after another, never the whole track at once
export async function* sound(file, { rate = 16000, channels = 1, af = '' } = {}) {
  const p = spawn('ffmpeg', ['-nostdin', '-v', 'error', '-i', file, '-vn', ...(af ? ['-af', af] : []), ...(channels ? ['-ac', String(channels)] : []), ...(rate ? ['-ar', String(rate)] : []), '-f', 'f32le', '-'], { stdio: ['ignore', 'pipe', 'pipe'] });
  let err = '', fault = null, left = Buffer.alloc(0), n = 0; p.stderr.on('data', d => { if (err.length < 4000) err += d }); p.on('error', e => { fault = e });
  const ended = new Promise(r => { p.once('close', r); p.once('error', () => r(-1)) });
  try {
    for await (const c of p.stdout) { const b = left.length ? Buffer.concat([left, c]) : c, k = b.length >> 2; if (k) { const f = new Float32Array(k); for (let i = 0; i < k; i++) f[i] = b.readFloatLE(i * 4); yield [n, f]; n += k } left = Buffer.from(b.subarray(k * 4)) }
    const code = await ended; if (fault) throw Error(fault.code === 'ENOENT' ? 'ffmpeg is not installed, so the sound cannot be checked. Run doctor.mjs to see how to get it.' : fault.message);
    if (code || !n) throw Error(`ffmpeg could not read the sound of ${file}: ${err.trim().split('\n')[0] || 'nothing in it'}`);
  } finally { if (p.exitCode === null) p.kill() }
}
