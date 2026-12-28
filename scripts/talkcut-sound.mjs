// The sound of a talking video's takes: read once, kept beside the project in studio/talk, looked at every 10 ms, and joined for the cut.
// The page, the check and the render all take their sound from soundOf(), so what the maker hears at a join is what the film gets.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { CH, SR, overlap, quietLine } from './cutjoin.mjs';
import { studio, swap } from './studio-store.mjs';
import { frameOf, ownFile, timeOf } from './talkcut-store.mjs';

export { CH, SR };
const FRAME = CH * 2, ffmpeg = () => process.env.ODYSSEUS_FFMPEG || 'ffmpeg';
export function probe(file) {
  const r = spawnSync(process.env.ODYSSEUS_FFPROBE || 'ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,width,height,r_frame_rate,avg_frame_rate,color_space,color_primaries,color_transfer,color_range:stream_side_data=rotation:stream_disposition=attached_pic:format=duration', '-of', 'json', file], { encoding: 'utf8' });
  if (r.error) throw Error('ffprobe was not found: install ffmpeg (guides/tools/ffmpeg.md) and run this again.');
  const j = JSON.parse(r.stdout || '{}'), streams = j.streams || [], v = streams.find(s => s.codec_type === 'video' && !s.disposition?.attached_pic);
  const fps = [v?.r_frame_rate, v?.avg_frame_rate].map(x => String(x).split('/').map(Number)).find(([n, d]) => n / d >= 10 && n / d <= 120);
  const turned = Math.abs(v?.side_data_list?.find(s => s.rotation)?.rotation || 0) % 180 === 90;
  return { picture: !!v, sound: streams.some(s => s.codec_type === 'audio'), seconds: +j.format?.duration || 0, fps: fps ? { num: fps[0], den: fps[1] } : null,
    width: turned ? v.height : v?.width, height: turned ? v.width : v?.height, colour: v && { colorspace: v.color_space, color_primaries: v.color_primaries, color_trc: v.color_transfer, color_range: v.color_range } };
}
// The take's sound on the clock of its picture, 48 kHz stereo, 16 bit. A separate microphone is moved by the offset sync.mjs measured.
export function pcmFile(root, take) {
  const source = take.sound?.file || take.file, from = ownFile(root, source), st = fs.statSync(from), shift = take.sound?.offset || 0;
  const dir = path.join(studio(root), 'talk'); fs.mkdirSync(dir, { recursive: true });
  if (fs.lstatSync(dir).isSymbolicLink()) throw Error('Linked folder refused: studio/talk.');
  const out = path.join(dir, createHash('sha256').update([source, st.size, st.mtimeMs, shift].join('|')).digest('hex').slice(0, 20) + '.pcm');
  if (fs.existsSync(out)) return out;
  const move = shift > 0 ? ',adelay=' + Math.round(shift * 1000) + ':all=1' : shift < 0 ? ',atrim=start=' + -shift + ',asetpts=PTS-STARTPTS' : '', tmp = out + '.' + process.pid + '.tmp';
  const r = spawnSync(ffmpeg(), ['-v', 'error', '-y', '-i', from, '-vn', '-af', 'aresample=async=1:first_pts=0' + move, '-ac', String(CH), '-ar', String(SR), '-f', 's16le', tmp], { encoding: 'utf8' });
  if (r.error) throw Error('ffmpeg was not found: install it (guides/tools/ffmpeg.md) and run this again.');
  if (r.status !== 0 || !fs.statSync(tmp, { throwIfNoEntry: false })?.size) { fs.rmSync(tmp, { force: true }); throw Error(source + ' has no sound that can be read.') }
  swap(tmp, out); return out;
}
export const soundSeconds = file => fs.statSync(file).size / FRAME / SR;
function readPcm(file, i, j) {
  const out = new Float32Array((j - i) * CH), size = fs.statSync(file).size / FRAME, a = Math.max(0, i), b = Math.min(j, size); if (b <= a) return out;
  const buf = Buffer.alloc((b - a) * FRAME), fd = fs.openSync(file, 'r'); try { fs.readSync(fd, buf, 0, buf.length, a * FRAME) } finally { fs.closeSync(fd) }
  for (let k = 0; k < buf.length / 2; k++) out[(a - i) * CH + k] = buf.readInt16LE(k * 2) / 32768;
  return out;
}
// How loud the take is, every 10 ms, and the line under which it counts as quiet (cutjoin.mjs: 14 dB over the room).
const known = new Map();
export function loudness(root, take) {
  const file = pcmFile(root, take); if (known.has(file)) return known.get(file);
  const hop = SR / 100, n = Math.max(1, Math.floor(fs.statSync(file).size / FRAME / hop)), db = new Float32Array(n);
  for (let at = 0; at < n; at += 3000) { const m = Math.min(3000, n - at), pcm = readPcm(file, at * hop, (at + m) * hop);
    for (let i = 0; i < m; i++) { let s = 0; for (let k = 0; k < hop * CH; k++) s += pcm[i * hop * CH + k] ** 2; db[at + i] = 10 * Math.log10(s / (hop * CH) + 1e-10) } }
  const got = { db, line: quietLine(db) }; if (known.size > 40) known.clear(); known.set(file, got); return got;
}
export const loudAt = ({ db, line }, t) => (db[Math.floor(t * 100 + 1e-6)] ?? -100) > line;
// quiet at a cut: nothing sounding 20 ms to either side
export const quietAt = (snd, t) => ![-.02, -.01, 0, .01].some(d => loudAt(snd, t + d));
// Where a word is really heard to start and end: its word time, corrected by the sound. A sound that runs on into the next word belongs to that
// word when there is quiet before it; a sound that stops on its own (a last t or k) belongs to this one. Joined-up speech keeps the word time.
export function heardSpan(snd, words, i) {
  const w = words[i], mid = x => (x.a + x.b) / 2, lo = Math.max(words[i - 1] ? mid(words[i - 1]) : 0, w.a - .35), hi = Math.min(words[i + 1] ? mid(words[i + 1]) : snd.db.length / 100, w.b + .35), step = .01;
  const edge = (from, out, limit) => { // out: -1 for the start of the word, 1 for its end
    const loud = t => loudAt(snd, out > 0 ? t - step : t), past = t => out > 0 ? t >= limit : t <= limit, inside = t => out > 0 ? t <= w.a + .05 : t >= w.b - .05; let t = from;
    if (loud(t)) { while (!past(t) && loud(t)) t += out * step; if (!past(t) || Math.abs(t - from) >= .34) return t - out * (loud(t) ? 0 : step); t = from; while (!inside(t) && loud(t) && Math.abs(t - from) < .15) t -= out * step; if (loud(t)) return from }
    while (!inside(t) && !loud(t)) t -= out * step; return inside(t) ? from : t;
  };
  const a = edge(w.a, -1, lo), b = edge(w.b, 1, hi); return { a: +Math.max(0, a).toFixed(3), b: +Math.max(b, a + .02).toFixed(3) };
}
// The whole frame in real quiet nearest to where the edge is wanted, between lo and hi. With no quiet there: the quietest frame, and quiet is false.
export function quietEdge(snd, lo, hi, want, fps) {
  let best = null; const near = t => Math.abs(t - want);
  const first = Math.max(0, Math.ceil(lo * fps.num / fps.den - 1e-6)), last = Math.max(first, Math.floor(hi * fps.num / fps.den + 1e-6));
  for (let f = first; f <= last; f++) { const t = timeOf(f, fps), quiet = quietAt(snd, t), level = quiet ? 0 : Math.max(...[-.01, 0].map(d => snd.db[Math.floor((t + d) * 100 + 1e-6)] ?? -100));
    if (!best || quiet > best.quiet || quiet === best.quiet && (quiet ? near(t) < near(best.t) : level < best.level)) best = { t, quiet, level } }
  return best;
}
// The clips on the clock of the cut, in whole frames. Two clips that meet in the same take play straight on: no join there.
export function layout(cut) {
  let at = 0;
  return cut.clips.map((c, i) => { const from = frameOf(c.start, cut.fps), frames = frameOf(c.end, cut.fps) - from, p = cut.clips[i - 1], x = { clip: c, i, at, from, frames, on: !!p && p.take === c.take && p.end === c.start }; at += frames; return x });
}
export const cutFrames = cut => layout(cut).reduce((n, x) => n + x.frames, 0);
const samples = (f, r) => Math.round(f * r.den / r.num * SR);
// The joined sound of the cut, any stretch of it, in samples: exactly as long as the picture, however many joins.
export function soundOf(root, cut) {
  const files = new Map(cut.takes.filter(t => cut.clips.some(c => c.take === t.id)).map(t => [t.id, pcmFile(root, t)])), pieces = [];
  for (const x of layout(cut)) { const long = samples(x.at + x.frames, cut.fps) - samples(x.at, cut.fps);
    if (x.on) pieces.at(-1).b += long; else { const a = samples(x.from, cut.fps); pieces.push({ take: x.clip.take, a, b: a + long }) } }
  const total = samples(cutFrames(cut), cut.fps);
  return { total, read: (from, to) => overlap((take, i, j) => readPcm(files.get(take), i, j), pieces, from, to) };
}
export function wavHeader(n) {
  const b = Buffer.alloc(44), size = n * FRAME;
  b.write('RIFF', 0); b.writeUInt32LE(36 + size, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(CH, 22); b.writeUInt32LE(SR, 24);
  b.writeUInt32LE(SR * FRAME, 28); b.writeUInt16LE(FRAME, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(size, 40); return b;
}
export const toS16 = pcm => { const b = Buffer.alloc(pcm.length * 2); for (let i = 0; i < pcm.length; i++) b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(pcm[i] * 32768))), i * 2); return b };
// bytes start..end (inclusive) of that sound as a WAV file, so a browser can seek in it without the whole file being made
export function wavBytes(snd, start, end) {
  const parts = []; if (start < 44) parts.push(wavHeader(snd.total).subarray(start, Math.min(44, end + 1)));
  const a = Math.max(0, start - 44), b = end + 1 - 44; if (b > a) { const i = Math.floor(a / FRAME), j = Math.ceil(b / FRAME); parts.push(toS16(snd.read(i, j)).subarray(a - i * FRAME, b - i * FRAME)) }
  return Buffer.concat(parts);
}
export function writeWav(snd, file) {
  const fd = fs.openSync(file, 'w'); try { fs.writeSync(fd, wavHeader(snd.total)); for (let i = 0; i < snd.total; i += SR * 20) fs.writeSync(fd, toS16(snd.read(i, Math.min(snd.total, i + SR * 20)))) } finally { fs.closeSync(fd) }
  return file;
}
