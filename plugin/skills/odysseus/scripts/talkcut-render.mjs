// The approved talking cut, handed on: the maker's approval, the film (every frame counted, one encode), its captions, and the parts for handoff.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { add, change, empty, inbox, read, swap } from './studio-store.mjs';
import { changedTakes, current, edit, hashOf, ownFile, record, talkDir, timeOf } from './talkcut-store.mjs';
import { cutFrames, layout, probe, soundOf, writeWav } from './talkcut-sound.mjs';
import { rows, takeOf } from './talkcut-edit.mjs';
import { findings, heardJoins } from './talkcut-check.mjs';
import { tool } from './talkcut.mjs';

const unchanged = (root, cut) => { const c = changedTakes(cut, root); if (c.length) throw Error(c.map(x => x.text).join(' ')); return cut };
// ---- the approval: a press on the Talk page, in the maker's own words, once every join was heard. No command does this.
export function approve(root, hash, text) {
  const now = current(root); if (!now || now.hash !== hash) throw Error('The cut changed in another window. Look at it again.');
  if (typeof text !== 'string' || !text.trim() || text.length > 4000) throw Error('Write your answer in your own words first.');
  const left = heardJoins(root, now.cut).filter(j => !j.heard).length; if (left) throw Error('Hear every join first: ' + left + (left === 1 ? ' is' : ' are') + ' left.');
  if (!now.cut.clips.length) throw Error('There is nothing in the cut.');
  unchanged(root, now.cut);
  edit(root, hash, c => c); // from now on the cut is the maker's own file
  const open = findings(now.cut, root).map(f => f.text), at = new Date().toISOString();
  record(root, 'approved', {}, a => { for (const k of Object.keys(a)) delete a[k]; return Object.assign(a, { hash, at, words: text.trim(), open }) });
  change(inbox(root), empty(), d => add(d, 'maker', 'talk', text.trim(), { cut: hash, open }));
}
// The approval of the cut as it is now. One changed frame, or a recording that is no longer the one that was heard, and it no longer holds.
const saidYes = (root, now) => { const a = read(path.join(talkDir(root), 'approved.json'), null); return a && now?.saved && a.hash === now.hash ? a : null };
export function approved(root) { const now = current(root, { files: false }), a = saidYes(root, now); return a && !changedTakes(now.cut, root).length ? a : null }
export function approvedCut(root) {
  const now = current(root); if (!now) throw Error('There is no talking cut here yet: node scripts/talkcut.mjs propose "' + root + '"');
  if (!saidYes(root, now)) throw Error('This cut is not approved. The maker approves it on the Talk page of Studio, after hearing every join.'); return unchanged(root, now.cut);
}

// ---- the film
const colours = c => Object.entries(c || {}).flatMap(([k, v]) => v && !/unknown|reserved/.test(v) ? ['-' + k, v] : []);
async function encode(root, cut, wav, out, note) {
  const fps = cut.fps.num + '/' + cut.fps.den, first = probe(ownFile(root, takeOf(cut, cut.clips[0].take).file)), W = first.width - first.width % 2, H = first.height - first.height % 2, size = W * H * 3 / 2;
  if (/2084|b67/.test(first.colour?.color_trc)) note('The takes are HDR. This film is 8 bit: look at its colours, or bring the takes to normal range first.');
  const ff = process.env.ODYSSEUS_FFMPEG || 'ffmpeg', fail = (p, box) => { p.stderr.on('data', d => box.text = (box.text + d).slice(-2000)); p.on('error', e => box.error = e) };
  const box = { text: '' }, enc = spawn(ff, ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'yuv420p', '-s', W + 'x' + H, '-r', fps, ...colours(first.colour), '-i', 'pipe:0', '-i', wav, '-map', '0:v', '-map', '1:a', '-c:v', 'libx264', '-crf', '16', '-preset', 'medium', '-pix_fmt', 'yuv420p', ...colours(first.colour), '-c:a', 'aac', '-b:a', '256k', '-movflags', '+faststart', out], { stdio: ['pipe', 'ignore', 'pipe'], windowsHide: true });
  fail(enc, box); enc.stdin.on('error', () => { }); const closed = once(enc, 'close').catch(() => [1]);
  const put = async b => { if (box.error) throw Error('ffmpeg was not found: install it (guides/tools/ffmpeg.md) and run this again.'); if (enc.exitCode !== null) throw Error('The film could not be written. ' + box.text.trim()); if (!enc.stdin.write(b)) await Promise.race([once(enc.stdin, 'drain'), closed]) };
  try {
    for (const x of layout(cut)) {
      // Decode from up to a second before, then count frames: the first frame out is frame x.from of the take, whatever the take's own rate.
      const early = Math.min(x.from, Math.ceil(cut.fps.num / cut.fps.den)), seek = Math.max(0, (x.from - early - .25) * cut.fps.den / cut.fps.num), err = { text: '' };
      const dec = spawn(ff, ['-v', 'error', '-ss', seek.toFixed(6), '-i', ownFile(root, takeOf(cut, x.clip.take).file), '-an', '-sn', '-dn', '-vf', 'fps=' + fps + ':start_time=0,trim=start_frame=' + early + ',setpts=PTS-STARTPTS,scale=' + W + ':' + H + ':force_original_aspect_ratio=decrease,pad=' + W + ':' + H + ':(ow-iw)/2:(oh-ih)/2,setsar=1,format=yuv420p', '-frames:v', String(x.frames), '-f', 'rawvideo', 'pipe:1'], { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
      fail(dec, err); let n = 0, last = null, part = [], held = 0;
      for await (const chunk of dec.stdout) { let o = 0; while (o < chunk.length) { const b = chunk.subarray(o, o + size - held); part.push(b); held += b.length; o += b.length; if (held === size) { last = Buffer.concat(part); part = []; held = 0; if (n < x.frames) { await put(last); n++ } } } }
      if (!last) throw Error('No picture could be read from ' + x.clip.take + '. ' + err.text.trim());
      if (n < x.frames) note(x.clip.take + ': its picture ends ' + (x.frames - n) + ' frame' + (x.frames - n > 1 ? 's' : '') + ' before its sound, so the last frame is held.');
      for (; n < x.frames; n++) await put(last);
    }
    enc.stdin.end(); const [code] = await closed; if (code !== 0) throw Error('The film could not be written. ' + box.text.trim());
  } catch (e) { enc.kill(); throw e }
}
// Captions from the words of the cut, by captions.mjs: talk/captions.srt to upload, talk/captions.ass styled.
const stamp = t => { const ms = Math.round(t * 1000); return [ms / 3600000, ms / 60000 % 60, ms / 1000 % 60].map(v => String(Math.floor(v)).padStart(2, '0')).join(':') + ',' + String(ms % 1000).padStart(3, '0') };
export function wordsSrt(cut) {
  const words = rows(cut).flatMap(r => r.words.map(w => ({ w: w.w, a: Math.max(r.at, w.at), b: Math.min(r.at + r.seconds, w.end) }))).filter(w => w.b > w.a);
  return words.map((w, i) => (i + 1) + '\n' + stamp(w.a) + ' --> ' + stamp(w.b) + '\n' + w.w + '\n').join('\n');
}
function captions(root, cut, shape, style, film, out, from) {
  const list = from || path.join(root, 'studio', 'talk', 'words.srt'); if (!from) fs.writeFileSync(list, wordsSrt(cut));
  const r = tool('captions.mjs', list, out, '--style', style, '--shape', shape, ...(film ? ['--video', film] : [])); if (r.status !== 0) throw Error('The captions could not be made. ' + r.text); return r;
}
// talk/captions.srt may carry the maker's corrections. What was written last is remembered, so a file changed by hand is seen: for the same cut
// it is kept (and burned in), for another cut it is set aside under its own name, never written over.
function finalCaptions(root, cut, shape, style, said) {
  const base = path.join(talkDir(root), 'captions'), note = path.join(root, 'studio', 'talk', 'captions.json'), was = read(note, null), cutHash = hashOf(cut), sum = e => fs.existsSync(base + e) ? createHash('sha256').update(fs.readFileSync(base + e)).digest('hex') : '';
  const own = ['.srt', '.ass'].filter(e => sum(e) && sum(e) !== was?.[e]);
  if (own.length && was?.cut === cutHash) { said.push('Your corrected captions were kept: ' + own.map(e => 'talk/captions' + e).join(' and ') + '.'); return own.includes('.srt') ? base + '.srt' : undefined }
  if (own.length) { let n = 1; while (['.srt', '.ass'].some(e => fs.existsSync(base + '-yours-' + n + e))) n++; for (const e of own) fs.renameSync(base + e, base + '-yours-' + n + e); said.push('The cut changed, so new captions were made. Your corrected ones are kept as ' + own.map(e => 'talk/captions-yours-' + n + e).join(' and ') + ': bring your corrections over.') }
  captions(root, cut, shape, style, null, base); fs.writeFileSync(note, JSON.stringify({ cut: cutHash, '.srt': sum('.srt'), '.ass': sum('.ass') }));
}
export async function render(root, { draft = false, burn } = {}) {
  root = fs.realpathSync(root); const now = draft ? current(root) : null, cut = draft ? now?.cut : approvedCut(root), said = []; if (!cut?.clips.length) throw Error('There is no cut to make a film from yet.'); unchanged(root, cut);
  const picture = takeOf(cut, cut.clips[0].take).picture, ext = picture ? '.mp4' : '.wav', dir = path.join(root, draft ? 'talk' : 'out'); talkDir(root, true); fs.mkdirSync(dir, { recursive: true });
  let n = 1; const name = k => path.join(dir, 'talk_v' + String(k).padStart(2, '0') + ext); while (!draft && fs.existsSync(name(n))) n++; const film = draft ? path.join(dir, 'draft' + ext) : name(n), tmp = film.replace(/(\.\w+)$/, '.part$1');
  const wav = writeWav(soundOf(root, cut), path.join(talkDir(root), draft ? 'draft-sound.wav' : 'cut.wav')), first = picture ? probe(ownFile(root, takeOf(cut, cut.clips[0].take).file)) : { width: 16, height: 9 }, shape = first.height > first.width ? '9:16' : first.height === first.width ? '1:1' : '16:9';
  try { if (picture) await encode(root, cut, wav, tmp, s => said.push(s)); else fs.copyFileSync(wav, tmp); fs.renameSync(tmp, film) } finally { fs.rmSync(tmp, { force: true }) }
  const style = burn || (shape === '9:16' ? 'bold' : 'film'), own = draft ? captions(root, cut, shape, style, null, path.join(dir, 'draft')) && undefined : finalCaptions(root, cut, shape, style, said), frames = cutFrames(cut); let sync = '', burned;
  if (picture) { const s = tool('sync.mjs', film, '--voice', wav); sync = s.text.split('\n').at(-1).trim(); if (s.status !== 0) said.push('Sound against picture: ' + sync) }
  if (burn && picture) { burned = film.replace(/\.mp4$/, '-captions'); captions(root, cut, shape, burn, film, burned, own); burned += '.mp4' }
  return { film, burned, captions: path.join(talkDir(root), draft ? 'draft.srt' : 'captions.srt'), frames, seconds: timeOf(frames, cut.fps), said, sync, draft };
}
// ---- the parts for handoff.mjs: each stretch of a take with where it starts in that take, and the joined sound under them
export function handover(root) {
  root = fs.realpathSync(root); const cut = approvedCut(root), clips = [], sizes = new Map(); if (!takeOf(cut, cut.clips[0].take).picture) throw Error('This cut is sound only: hand over the film that talkcut.mjs render makes.');
  for (const x of layout(cut)) { if (x.on) { clips.at(-1).frames += x.frames; continue } const t = takeOf(cut, x.clip.take), file = ownFile(root, t.file), p = sizes.get(file) || sizes.set(file, probe(file)).get(file);
    clips.push({ name: path.basename(file), file, start: x.from, frames: x.frames, media: Math.max(x.from + x.frames, Math.floor(t.seconds * cut.fps.num / cut.fps.den + 1e-6)), width: p.width, height: p.height }) }
  // its own sound file, named after the cut: a later draft or film never changes what an editor app already has
  const sound = path.join(root, 'edit', 'talk-sound-' + hashOf(cut).slice(0, 8) + '.wav'); fs.mkdirSync(path.dirname(sound), { recursive: true });
  if (!fs.existsSync(sound)) { writeWav(soundOf(root, cut), sound + '.part'); swap(sound + '.part', sound) }
  return { clips, rate: cut.fps, sound };
}
