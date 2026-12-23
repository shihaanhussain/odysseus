#!/usr/bin/env node
// The one assembler of a voiced film, for light mode and full mode (audit of 15 Dec, G1: full mode had none, so every production wrote
// its own; one stretched its film to 0.56x, another left a 0.133 s hole). The voice sets every time. It takes the shot plan, a picture
// or clip per shot, the timed words and the voice, and makes the film: cuts on their frames, captions on their words, the sound mixed
// once. A clip is never stretched: one shorter than its shot is refused.
//   node scripts/assemble.mjs <folder> --voice vo.wav --style <slug> [--shape 16:9] [--still a.png,b.png] [--captions doc|none]
//        [--music a.mp3,b.mp3] [--out <folder>/video.mp4]      needs shots.json and words.json: shotplan.mjs plan, then a picture per shot
//   node scripts/assemble.mjs check <film> --folder <folder>   the captions on their words, the voice clear, something under it (exit 2)
//   node scripts/assemble.mjs test
import './oops.js'; // plain-English errors
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { sizes } from './browser.mjs';
import { look } from './looks.mjs';
import { ffmpegHas } from './drawtext.mjs'; // optional ffmpeg filters, asked before use (Homebrew's ffmpeg has none)
import { pictures, CLIP, PIC } from './shotplan.mjs';
import { wordSrt } from './wordtimes.mjs';
import { build, check as underCheck, UNDER } from './mixplan.mjs';
import { encode, COLOUR } from './rates.mjs'; import { joinPieces } from './lossless.mjs'; import { voiceOf } from './steady.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url)), node = process.execPath, read = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const run = (cmd, list) => { const r = spawnSync(cmd, list, { encoding: 'utf8', maxBuffer: 1 << 26 }); if (r.error || r.status) throw Error(`${path.basename(list[0] || cmd)} failed: ${(r.stderr || r.error?.message || r.stdout || '').trim().split('\n').slice(-4).join('\n')}`); return r.stdout };
const sh = (s, ...a) => spawnSync(node, [path.join(HERE, s), ...a], { encoding: 'utf8', maxBuffer: 1 << 26 });
const probe = (f, s, e) => run('ffprobe', ['-v', 'error', '-select_streams', s, '-count_packets', '-show_entries', 'stream=' + e, '-of', 'csv=p=0', f]).trim();

// a clip must be readable and as long as its shot: said before the mix and the render, not after them
const clipsFit = (plan, shots) => { for (const s of shots.filter(s => CLIP.test(s.file))) { const n = +spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', s.file], { encoding: 'utf8' }).stdout, need = s.frames / plan.fps; if (!n) throw Error(`The clip for shot ${s.id} cannot be read: ${s.file}`); if (n < need - .5 / plan.fps) throw Error(`The clip for shot ${s.id} is ${n.toFixed(2)} s and its line needs ${need.toFixed(2)} s: make it longer or cut the line's shot in two. A clip is never slowed to fit`) } };
// the picture, captions and all, encoded once: stills drawn in the style by film.html, clips cut to their shot's exact number of frames.
// With clips, the drawn shots and the clips are pieces made with the same settings (rates.mjs), joined without another encode and measured.
export function picture(dir, plan, shots, slug, shape, ass = null) {
  const l = look(slug), pic = path.join(dir, 'picture.mp4'), [w, h] = sizes[shape], stills = shots.filter(s => PIC.test(s.file)), clips = shots.filter(s => CLIP.test(s.file)), parts = path.join(dir, 'parts');
  clipsFit(plan, shots);
  const render = (out, ...x) => { const o = run(node, [path.join(HERE, 'render.mjs'), path.join(dir, 'film.html'), out, '--fps', String(plan.fps), '--hold', String(l.boil ? 1 : l.hold), '--shape', shape, ...(ass ? ['--subs', ass] : []), ...x]); console.log(o.split('\n').filter(x => /^(Drawn|No graphics|FILM_GPU|.*pieces )/.test(x)).join('\n')) };
  if (stills.length) { // a clip's place on the drawn track holds a still nobody sees: it is not drawn
    const f = path.join(dir, 'film-shots.json'); fs.writeFileSync(f, JSON.stringify({ shots: shots.map(s => ({ ...s, file: PIC.test(s.file) ? s.file : stills[0].file })) }));
    console.log(run(node, [path.join(HERE, 'film.mjs'), slug, dir, '--seconds', String(plan.seconds), '--shots', f]).trim().split('\n')[0]); if (!clips.length) { render(pic); return pic } render(pic, '--parts', parts, '--ranges', stills.map(s => `${s.start}-${s.start + s.frames}`).join(',')) }
  fs.mkdirSync(parts, { recursive: true }); const pad = n => String(n).padStart(7, '0');
  const list = shots.map(s => { const o = path.resolve(parts, `${CLIP.test(s.file) ? 'clip' : 'part'}_${pad(s.start)}_${pad(s.start + s.frames)}.mp4`); if (!CLIP.test(s.file)) return o;
    const t0 = `${s.start}/${plan.fps}/TB`, vf = `fps=${plan.fps},tpad=stop_mode=clone:stop=1,scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},${COLOUR}${ass ? `,setpts=PTS-STARTPTS+${t0},subtitles=${path.basename(ass)},setpts=PTS-${t0}` : ''}`;
    const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', path.resolve(s.file), '-vf', vf, '-frames:v', String(s.frames), ...encode(plan.fps), o], { encoding: 'utf8', cwd: ass ? path.dirname(ass) : undefined }); if (r.error || r.status) throw Error(`The clip for shot ${s.id} could not be cut in: ${(r.stderr || r.error?.message || '').trim().split('\n').pop()}`);
    const n = +probe(o, 'v:0', 'nb_read_packets'); if (n !== s.frames) throw Error(`Shot ${s.id} came out at ${n} frames, not ${s.frames}`); return o });
  joinPieces(list, pic); fs.rmSync(parts, { recursive: true, force: true }); return pic;
}
export const captionStyle = shape => shape === '16:9' ? 'doc' : 'bold'; // wide film: sentences on a soft box, low; upright: big words in the safe area
// the timed words as captions: words.srt, captions.ass (burned in by the one encode) and captions.srt to upload. null: none asked for
export function caption(dir, words, shape, style) {
  if (style === 'none') return null; if (!ffmpegHas('subtitles')) throw Error('REFUSED: the captions cannot be burned in: this ffmpeg has no subtitles filter (install one built with libass). To make it with no captions on purpose: --captions none');
  const f = path.join(dir, 'words.srt'); fs.writeFileSync(f, wordSrt(words)); run(node, [path.join(HERE, 'captions.mjs'), f, path.join(dir, 'captions'), '--style', style, '--shape', shape]); return path.resolve(dir, 'captions.ass');
}
export async function assemble(dir, { voice, style, shape = '16:9', still = null, captions, music = [], out = path.join(dir, 'video.mp4') }) {
  for (const f of ['shots.json', 'words.json']) if (!fs.existsSync(path.join(dir, f))) throw Error(`No ${f} in ${dir}: node scripts/shotplan.mjs plan ${dir} --voice ${voice}`);
  const plan = read(path.join(dir, 'shots.json')), W = read(path.join(dir, 'words.json')), P = pictures(plan, dir, still); if (P.why.length) throw Error(`REFUSED before the film: ${P.why.join('; ')}. The list to make is in ${path.join(dir, 'pictures.md')}`);
  clipsFit(plan, P.shots);
  const mix = await build(dir, voice, { style, music, look: look(style) }); // first: a planned sound with no file stops here, before the long render
  const ass = caption(dir, W.words, shape, captions || captionStyle(shape)); if (!ass) fs.rmSync(path.join(dir, 'captions.ass'), { force: true }); // an older film's captions are not this one's
  const pic = picture(dir, plan, P.shots, style, shape, ass);
  fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true }); run('ffmpeg', ['-v', 'error', '-y', '-i', pic, '-i', mix.mix, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-movflags', '+faststart', '-t', plan.seconds.toFixed(3), out]); // already levelled once: no filter here
  const n = +probe(out, 'v:0', 'nb_read_packets'), want = Math.round(plan.seconds * plan.fps); if (Math.abs(n - want) > 1) throw Error(`The film has ${n} frames and the plan ${want}: a cut lost or gained time`);
  fs.writeFileSync(path.join(dir, 'live.json'), JSON.stringify(P.shots.filter(s => CLIP.test(s.file)).map(s => [+s.from.toFixed(3), +s.to.toFixed(3)]))); // where camera footage plays: a hand-held move there is real
  return { out, plan, mix, shots: P.shots, captions: ass };
}
// is it steady to its last frame: the camera's path, stutter, each part, dead stretches, the voice (steady.mjs), on the finished file
export function steadyLines(film, dir) {
  const lf = path.join(dir, 'live.json'), live = fs.existsSync(lf) ? read(lf).map(x => x.join('-')).join(',') : '', vo = voiceOf(dir), r = sh('steady.mjs', film, '--folder', dir, ...(vo ? ['--voice', vo] : []), ...(live ? ['--live', live] : [])), L = (r.stdout || '').split('\n'), rows = L.map(l => l.match(/^(ok|FAIL|NOT RUN): (.*)$/)).filter(Boolean).map(m => [m[1] === 'NOT RUN' ? null : m[1] === 'ok', m[2]]);
  fs.writeFileSync(film + '.steady.txt', r.stdout || r.stderr || ''); if (rows.length) rows.at(-1)[1] += `. Every place to look at: ${film}.steady.txt`; return rows.length ? rows : [[null, 'steady.mjs did not run: ' + ((r.stderr || '').trim().split('\n').pop() || 'no reason given')]];
}
// what a viewer hears and reads, measured on the finished file. Each line: [ok true/false/null = could not run, what it says]
export function judge(film, dir) {
  const L = steadyLines(film, dir), add = (r, re) => L.push([r.status === 0, ((r.stdout || '').split('\n').filter(l => re.test(l)).join('; ') || (r.stderr || r.stdout || '').trim().split('\n').pop()).trim()]), sd = path.join(dir, 'sound'), wf = path.join(dir, 'words.json'), ass = path.join(dir, 'captions.ass');
  const u = underCheck(film, dir); L.push([u.ok, u.say]);
  if (fs.existsSync(path.join(sd, 'music-bed.wav'))) { add(sh('voiceclear.mjs', '--voice', path.join(sd, 'voice-stem.wav'), '--music', path.join(sd, 'music-bed.wav'), '--lead', String(UNDER.least), '--words', wf), /^(REFUSED|Voice over)/); add(sh('soundcheck.mjs', film, '--voice', '--words', wf), /^FAIL|Loudness range/) }
  if (fs.existsSync(ass)) { const c = sh('captime.mjs', ass, film); L.push([c.status === 1 ? null : c.status === 0, (c.stdout.split('\n').filter(l => /^(REFUSED|Caption timing)/.test(l)).join('; ') || c.stderr || c.stdout).trim().split('\n')[0]]) }
  return L;
}

async function selfTest() {
  const fail = [], ok = (c, m) => { if (!c) fail.push(m) }, d = fs.mkdtempSync(path.join(os.tmpdir(), 'assemble test '));
  const ff = (...a) => run('ffmpeg', ['-v', 'error', '-y', ...a]);
  try { // three clips and their shots: exact frames, no hole at a join, no stretch. (Stills go through film.mjs and render.mjs, tried by light mode's own test.)
    const col = ['red', 'green', 'blue'], plan = { fps: 24, seconds: 5, shots: [] }, fr = [37, 43, 40]; let s0 = 0; fs.mkdirSync(path.join(d, 'stills'));
    fr.forEach((n, i) => { const f = path.join(d, 'stills', `0${i + 1}-${col[i]}.mp4`); ff('-f', 'lavfi', '-i', `color=c=${col[i]}:s=320x180:r=30:d=2.5`, '-pix_fmt', 'yuv420p', f); plan.shots.push({ id: `0${i + 1}-${col[i]}`, n: i + 1, start: s0, frames: n, from: s0 / 24, to: (s0 + n) / 24, file: f }); s0 += n });
    const pic = picture(d, plan, plan.shots, 'warli', '16:9'); ok(+probe(pic, 'v:0', 'nb_read_packets') === 120, 'the film has exactly the planned frames: ' + probe(pic, 'v:0', 'nb_read_packets'));
    const px = spawnSync('ffmpeg', ['-v', 'error', '-i', pic, '-vf', 'scale=1:1:flags=area,format=rgb24', '-f', 'rawvideo', '-'], { maxBuffer: 1 << 24 }).stdout, who = i => [0, 1, 2].reduce((a, k) => px[i * 3 + k] > px[i * 3 + a] ? k : a, 0), at = [...Array(120)].map((_, i) => who(i));
    ok(at.indexOf(1) === 37 && at.indexOf(2) === 80 && at.lastIndexOf(0) === 36, `each cut on its frame: green at ${at.indexOf(1)}, blue at ${at.indexOf(2)}`);
    let e = ''; plan.shots[1].frames = 90; try { picture(d, plan, plan.shots, 'warli', '16:9') } catch (x) { e = x.message } ok(/never slowed/.test(e), 'a clip shorter than its shot is refused, never stretched: ' + e);
    e = ''; const dud = path.join(d, 'stills', 'dud.mp4'); fs.writeFileSync(dud, ''); try { picture(d, plan, [{ ...plan.shots[0], file: dud }], 'warli', '16:9') } catch (x) { e = x.message } ok(/cannot be read/.test(e), 'an empty clip file is named, not drawn as nothing: ' + e);
    ok(!/setpts=[^N]*\*|atempo|minterpolate/.test(picture.toString()), 'no speed filter in the assembler');
    // the whole refusal: a plan with no pictures stops before anything is mixed or drawn
    const c = path.join(d, 'concorde'); fs.mkdirSync(c); fs.writeFileSync(path.join(c, 'shots.json'), JSON.stringify({ fps: 24, seconds: 54, shots: [...Array(9)].map((_, i) => ({ id: `0${i + 1}-c${i}`, n: i + 1, from: i * 6, to: i * 6 + 6, start: i * 144, frames: 144 })) })); fs.writeFileSync(path.join(c, 'words.json'), '{"words":[]}');
    e = ''; try { await assemble(c, { voice: 'x.wav', style: 'warli' }) } catch (x) { e = x.message } ok(/REFUSED before the film: 9 of 9 shots have no picture/.test(e) && !fs.existsSync(path.join(c, 'sound')), 'Concorde with no stills is refused before the film: ' + e);
  } finally { fs.rmSync(d, { recursive: true, force: true }) }
  if (fail.length) { console.log('assemble self-test: FAILED\n' + fail.join('\n')); process.exit(2) } console.log('assemble self-test: ok (exact frames at every cut, no hole, no stretch, no pictures no film)');
}
const MAIN = (() => { try { return fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url)) } catch { return false } })();
if (MAIN) {
  const v = process.argv.slice(2), a = {}, pos = []; for (let i = 0; i < v.length; i++) v[i].startsWith('--') ? a[v[i].slice(2)] = v[++i] : pos.push(v[i]); const list = k => (a[k] || '').split(',').filter(Boolean);
  const say = L => { for (const [k, t] of L) console.log((k === null ? 'NOT RUN ' : k ? 'ok ' : 'FAIL ') + t); process.exitCode = L.every(x => x[0]) ? 0 : 2 };
  if (pos[0] === 'test') await selfTest();
  else if (pos[0] === 'check' && pos[1]) say(judge(pos[1], a.folder || path.dirname(pos[1])));
  else if (pos[0] && a.voice && a.style) { if (!look(a.style)) throw Error('No style ' + a.style + '. Find one: node scripts/find.mjs "words"'); if (!fs.existsSync(a.voice)) throw Error('No voice file at ' + a.voice); if (a.shape && !sizes[a.shape]) throw Error('--shape is one of ' + Object.keys(sizes).join(', '));
    const r = await assemble(pos[0], { voice: a.voice, style: a.style, shape: a.shape, still: a.still ? list('still') : null, captions: a.captions, music: list('music'), out: a.out }); console.log(`Assembled: ${path.resolve(r.out)}, ${r.plan.seconds.toFixed(1)} s, ${r.plan.shots.length} shots.`);
    spawnSync(node, [path.join(HERE, 'provenance.mjs'), 'record', r.out, '--from', [a.voice, path.join(pos[0], 'shots.json'), path.join(pos[0], 'words.json'), path.join(pos[0], 'mix.json')].join(','), '--by', 'assemble.mjs'], { stdio: 'inherit' }); say(judge(r.out, pos[0])) }
  else { console.error('node scripts/assemble.mjs <folder> --voice vo.wav --style <slug> [--shape 16:9] | check <film> --folder <folder> | test'); process.exit(1) }
}
