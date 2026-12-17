// Light mode: one command from a script to a finished video. One question (which voice), no uploads.
//   node scripts/light.mjs <folder> --style <slug> --title "..." [--seconds 40] [--script script.txt] [--shape 9:16 | --for youtube] [--film film.html | --still a.png,b.png]
//        [--voice computer|kokoro|none] [--vo made.mp3] [--speaker af_heart] [--captions bold|none] [--title "..."] [--thumb "..."] [--credit no]
//   The maker always picks the voice; never pick for them. Ask which: a voice tool they have (Fish Audio, ElevenLabs: voice it there,
//   quote the credits, pass the file with --vo), or a free one:
//   computer = the voice built into Windows or macOS (instant, nothing to install); kokoro = free and more natural, one install.
//   node scripts/light.mjs --get kokoro      installs the free Kokoro voice (kokoro-js, about 90 MB model on first use). Ask the maker first.
//   node scripts/light.mjs --voices          lists Kokoro speakers
// Steps: voice (--vo, or the one picked with --voice; with neither it stops and says to ask the maker) -> film.html in the style for as long as the voice
// -> render -> captions burned in -> voice laid under -> <folder>/video.mp4, plus title.txt, description.txt
// (with a removable "Made with Odysseus" credit line) and thumbnail/ (a real frame with the title). Everything stays on this computer.
// The pictures are of the subject, one per line, free: subject.mjs builds each shot in three.js (the subject as a 3D object, the line's own
// object beside it, its key words as a label; an honest title card when no object fits), listed with its route in shots.json.
// Better pictures replace them: --film film.html (a three.js code film from make.mjs --code) or --still 1.png,... (Blender, one per line).
// The style's sample picture is never the video: it shows nothing the script says.
// Done only when the send check passes (framegate.mjs handover: build record, qc.mjs, frame audit).
import './oops.js';
import fs from 'fs'; import path from 'path'; import os from 'os'; import { spawnSync } from 'child_process'; import { createRequire } from 'module'; import { fileURLToPath, pathToFileURL } from 'url';
import { plan, page } from './subject.mjs'; import { findThree, THREE_MISSING } from './three-path.mjs';
import { args, sizes } from './browser.mjs'; import { look } from './looks.mjs'; import { say } from './ways.mjs'; import { BRAIN } from './brain-store.js';
import { ffmpegHas } from './drawtext.mjs'; // optional ffmpeg filters, asked before use (Homebrew's ffmpeg has none)
import { spawnArgs, spawnArgsSync } from './spawnargs.mjs'; // arguments kept whole, spaces and all (LESSONS.md)
const a = args(process.argv.slice(2)), here = f => fileURLToPath(new URL(f, import.meta.url));
const KDIR = path.join(BRAIN, 'kokoro'), node = process.execPath;
const run = (cmd, list, quiet) => { const r = spawnSync(cmd, list, { encoding: 'utf8', maxBuffer: 1 << 26 }); if (r.error || r.status) throw Error(`${path.basename(cmd)} failed: ${(r.stderr || r.error?.message || '').trim().split('\n').slice(-4).join('\n')}`); if (!quiet && r.stdout.trim()) console.log(r.stdout.trim()); return r.stdout };
// progress: one plain line up front ("Working on it, about N minutes.", from this computer's own times for each step on its last run,
// per second of film), then a line as each long step finishes; the commands stay out of sight
const TIMES = path.join(BRAIN, 'light-times.json'), rates = (() => { try { return JSON.parse(fs.readFileSync(TIMES, 'utf8')) } catch { return {} } })();
const GUESS = { pictures: 2.5, captions: .6, encode: .3, checks: 1.2 }; // seconds of work per second of film, until this computer has its own
const mins = s => Math.max(1, Math.ceil(s / 60));
const step = (key, what, filmSec, fn) => { const t0 = Date.now(), r = fn(), took = (Date.now() - t0) / 1000; rates[key] = +(took / Math.max(1, filmSec)).toFixed(3);
  try { fs.mkdirSync(BRAIN, { recursive: true }); fs.writeFileSync(TIMES, JSON.stringify(rates)) } catch { }
  console.log(`  ${what}: done (${took < 90 ? Math.round(took) + ' s' : mins(took) + ' min'}).`); return r };
const rel = p => { const r = (path.relative(process.cwd(), p) || '.').split(path.sep).join('/'); return /\s/.test(r) ? `"${r}"` : r };
const seconds = f => +run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f], 1).trim();

async function kokoro() {
  for (const from of [import.meta.url, path.join(KDIR, 'package.json')]) try { const p = createRequire(from).resolve('kokoro-js'); return (await import(pathToFileURL(p).href)).KokoroTTS } catch { }
  return null;
}

if (a.get !== undefined || a._[0] === '--get') {
  if ((a.get || a._[1]) !== 'kokoro') { console.error('node light.mjs --get kokoro'); process.exit(1) }
  fs.mkdirSync(KDIR, { recursive: true }); if (!fs.existsSync(path.join(KDIR, 'package.json'))) fs.writeFileSync(path.join(KDIR, 'package.json'), '{"name":"odysseus-kokoro","private":true}');
  // --ignore-scripts: no third-party install script runs. Kokoro speaks on the CPU without them (they only fetch GPU extras or run checks).
  const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm', r = spawnArgsSync(npm, ['install', 'kokoro-js@1', '--prefix', KDIR, '--no-audit', '--no-fund', '--ignore-scripts'], { stdio: 'inherit' });
  if (r.status) process.exit(r.status || 1);
  console.log(`Installed kokoro-js in ${KDIR}. The voice model (about 90 MB, from huggingface.co) downloads the first time it speaks.`); process.exit(0);
}
if (a.voices !== undefined || a._[0] === '--voices') {
  const K = await kokoro(); if (!K) { console.log('Kokoro is not installed: node light.mjs --get kokoro'); process.exit(0) }
  const t = await K.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', { dtype: 'q8', device: 'cpu' }); t.list_voices(); process.exit(0);
}

if (a.help !== undefined || a._[0] === '--help' || a._[0] === 'help') { console.log(fs.readFileSync(here('light.mjs'), 'utf8').split('\n').filter(x => x.startsWith('//')).slice(0, 20).map(x => x.replace(/^\/\/ ?/, '')).join('\n')); process.exit(0) }
// ffmpeg first, before anything is made: everything after needs it
if (spawnSync('ffmpeg', ['-version'], { encoding: 'utf8' }).error) { console.error('This computer is missing ffmpeg, the free tool that puts video and sound together. Nothing was made. Ask me to install it, then we carry on.\n(For the agent, not the maker: node scripts/doctor.mjs says how to install it here.)'); process.exit(1) }
let dir = a._[0]; const slug = a.style, l = slug && slug !== true && look(slug);
if (!dir) { console.error('node light.mjs <folder> --style <slug> --title "..." [--seconds 40] [--voice computer|kokoro|none]   (node light.mjs --help for all of it)'); process.exit(1) }
if (!l) { const fr = slug && slug !== true ? spawnSync(node, [here('find.mjs'), String(slug), '--limit', '3'], { encoding: 'utf8' }) : null, near = fr ? (fr.stdout || '').split('\n').map(x => x.split(' | ')[0].trim()).filter(x => /^[a-z0-9-]+$/.test(x)).slice(0, 3) : [];
  console.error(`${slug && slug !== true ? `Style "${slug}" not found.` : 'No style picked yet.'}${near.length ? ` Close matches: ${near.join(', ')}.` : ''}\n(For the agent: pick one with node scripts/find.mjs "<topic> <mood>" and pass --style <slug>.)`); process.exit(1) }
// a channel, ad or campaign folder holds one project per video under videos/: make this video's (loop.mjs next), so its results are read later,
// and bring the script and facts written in the channel folder along
if (fs.existsSync(path.join(dir, 'channel.json'))) {
  if (!a.title || a.title === true) { console.error('Give the title: --title "..." (it names this video\'s folder in the channel).'); process.exit(1) }
  const nx = spawnSync(node, [here('loop.mjs'), 'next', dir, '--title', String(a.title)], { encoding: 'utf8' }), made = ((nx.stdout || '').match(/^Made (.+)$/m) || [])[1];
  if (nx.status || !made) { console.error((nx.stderr || nx.stdout || 'loop.mjs next failed').trim()); process.exit(1) }
  for (const f of ['script.txt', 'facts.md']) if (fs.existsSync(path.join(dir, f)) && !fs.existsSync(path.join(made.trim(), f))) fs.copyFileSync(path.join(dir, f), path.join(made.trim(), f));
  if (a.script && !path.isAbsolute(a.script) && fs.existsSync(path.join(dir, a.script))) a.script = path.resolve(dir, a.script);
  console.log(`This video's folder in the channel: ${made.trim()}`); dir = made.trim();
}
fs.mkdirSync(dir, { recursive: true });
// --script script.txt means this folder's script.txt when the shell stands elsewhere
const scriptFile = [a.script, a.script && path.join(dir, a.script), path.join(dir, 'script.txt')].find(f => typeof f === 'string' && fs.existsSync(f)) || path.join(dir, 'script.txt');
if (!fs.existsSync(scriptFile)) { console.error(`No script yet: tell me what the video is about and I will write it.\n(For the agent, not the maker: write the spoken words to ${path.resolve(scriptFile)}, one sentence a line, then run this again.)`); process.exit(1) }
const text = fs.readFileSync(scriptFile, 'utf8').replace(/\r/g, '').trim();
if (!/[a-z]/i.test(text)) { console.error(`The script is empty: nothing to say yet. Tell me what the video is about and I will write it.\n(For the agent, not the maker: ${path.resolve(scriptFile)} has no words.)`); process.exit(1) }
// the shape: asked for, else the project's own, else 16:9 for YouTube and long form, else 9:16 (Shorts, Reels, TikTok)
const projJ = (() => { try { return JSON.parse(fs.readFileSync(path.join(dir, 'project.json'), 'utf8')) } catch { return {} } })();
const shape = a.shape || projJ.shape || (/youtube|long/i.test(`${a.for || ''} ${projJ.for || ''}`) && !/short/i.test(`${a.for || ''} ${projJ.for || ''}`) ? '16:9' : '9:16');
if (!sizes[shape]) { console.error('--shape is one of ' + Object.keys(sizes).join(', ')); process.exit(1) }
const vo = path.join(dir, 'vo.wav'); let used = 'none';
const lines = text.split(/\n+|(?<=[.!?])\s+/).map(x => x.trim()).filter(Boolean), nWords = text.split(/\s+/).filter(Boolean).length, RATE = 2.5;

// 0. before anything is made: the asked length, the title, the facts, and how long this will take
const ask = +(a.seconds || (() => { try { return JSON.parse(fs.readFileSync(path.join(dir, 'project.json'), 'utf8')).seconds } catch { return 0 } })() || 0);
if (ask && Math.abs(nWords / RATE - ask) > ask * .1) { console.error(`REFUSED: the script is ${nWords} words, about ${Math.round(nWords / RATE)} s spoken, but the video is to be ${ask} s. ${nWords / RATE > ask ? 'Cut it' : 'Write more, or ask for a shorter video'}: about ${Math.round(ask * RATE)} words, then run this again.`); process.exit(2) }
if (!a.title || a.title === true) { console.error('Give the title: --title "..." (what the video answers or promises, under 60 characters; never the first line of the script cut short).'); process.exit(1) }
const factsFile = path.join(dir, 'facts.md'), factsIn = fs.existsSync(factsFile) ? factsFile : path.join(os.tmpdir(), 'light-facts.md');
if (!fs.existsSync(factsFile)) fs.writeFileSync(factsIn, '| Claim | Source 1 | Source 2 | Kind | Note |\n|---|---|---|---|---|\n');
{ const fc = spawnSync(node, [here('facts.mjs'), '--script', scriptFile, '--facts', factsIn], { encoding: 'utf8' });
  if (fc.status) { console.error(`REFUSED: ${fs.existsSync(factsFile) ? 'facts.md misses' : 'there is no facts.md yet for'} what the script states:\n${(fc.stdout + fc.stderr).trim().split('\n').slice(-6).join('\n')}\nPut every number, year and name on ${path.resolve(factsFile)} with its source (node facts.mjs --sheet "<topic>" ${factsFile} starts one), tell the maker which facts you checked, then run this again.`); process.exit(2) } }
const factCount = fs.existsSync(factsFile) ? (fs.readFileSync(factsFile, 'utf8').match(/^\|(?![\s-]*\|)(?!\s*Claim\s*\|).*\|/gm) || []).length : 0;
if (fs.existsSync(here('timeline.mjs'))) { const tl = spawnSync(node, [here('timeline.mjs'), 'quick', 'short', '--seconds', String(ask || Math.round(nWords / RATE))], { encoding: 'utf8' }); const first = (tl.stdout || '').trim().split('\n')[0]; if (first) console.log(first); }

// 1. the voice
const want = a.voice || 'ask';
if (!a.vo && want === 'ask') { console.error(`Which voice? Ask the maker, every video, and never pick for them:
  their own voice tool (Fish Audio, ElevenLabs): voice script.txt there, quote the credits first, then --vo voice.mp3
  --voice computer   the voice built into Windows or macOS (free, instant, robotic)
  --voice kokoro     free and more natural (one install: node light.mjs --get kokoro)
  --voice none       no voice, captions only`); process.exit(2) }
// the voice made on the first run is kept for the second (the run with the pictures), as long as the words and the voice are the same
const voKey = JSON.stringify([text, a.vo || want, a.speaker || '']), voMark = path.join(dir, 'vo.key');
if (fs.existsSync(vo) && fs.existsSync(voMark) && fs.readFileSync(voMark, 'utf8') === voKey) used = fs.readFileSync(path.join(dir, 'vo.used'), 'utf8');
else if (a.vo) {
  if (!fs.existsSync(a.vo)) { console.error('No voice file at ' + a.vo); process.exit(1) }
  run('ffmpeg', ['-y', '-v', 'error', '-i', a.vo, '-ac', '1', '-ar', '24000', vo], 1); used = 'your voice file (' + path.basename(a.vo) + ')';
} else if (want !== 'none') {
  const K = want === 'computer' ? null : await kokoro();
  if (K) {
    const tts = await K.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', { dtype: 'q8', device: 'cpu' }), parts = [];
    let rate = 24000;
    for (const s of text.split(/\n+|(?<=[.!?])\s+/).map(x => x.trim()).filter(Boolean)) { const out = await tts.generate(s, { voice: a.speaker || 'af_heart' }); rate = out.sampling_rate; parts.push(out.audio, new Float32Array(Math.round(rate * .25))) }
    const n = parts.reduce((t, p) => t + p.length, 0), b = Buffer.alloc(44 + n * 2); let o = 44;
    b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
    for (const p of parts) for (const v of p) { b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(v * 32767))), o); o += 2 }
    fs.writeFileSync(vo, b); used = 'Kokoro (' + (a.speaker || 'af_heart') + ')';
  } else {
    if (want === 'kokoro') { console.error('Kokoro is not installed. Ask the maker, then: node light.mjs --get kokoro'); process.exit(1) }
    const tmp = path.join(os.tmpdir(), 'light-say.txt'); fs.writeFileSync(tmp, text.replace(/\n+/g, ' ')); say(tmp, vo); used = 'the computer voice';
  }
}
if (used !== 'none') { fs.writeFileSync(voMark, voKey); fs.writeFileSync(path.join(dir, 'vo.used'), used); }
const T = +(used === 'none' ? Math.max(6, nWords / 2.6 + 1) : seconds(vo) + .8).toFixed(2);
// the voice reads slower or faster than the words-a-second guess: over by more than 15 % is refused
if (ask && T > ask * 1.15) { console.error(`REFUSED: spoken, the script runs ${T} s, over the asked ${ask} s. Cut it to about ${Math.floor(nWords * ask / T)} words (the voice is kept for the same words only), then run this again.`); process.exit(2) }

// the shots: one per line, on its words' time (each line's share of the letters, as the captions), each showing the script's subject
// (subject.mjs: the subject as a 3D object, the line's own object beside it, its key words as a label; an honest card when nothing fits).
// Never the style's sample picture: it shows nothing the script says.
const shots = plan({ lines, title: String(a.title), T });
fs.writeFileSync(path.join(dir, 'shots.json'), JSON.stringify(shots, null, 2) + '\n');
fs.writeFileSync(path.join(dir, 'shots.md'), `# Shots: one per line, of what the line says (${T} s, ${shape})\n\n${shots.map(s => `${s.n}. ${s.start.toFixed(1)}-${s.end.toFixed(1)} s, ${s.route === 'card' ? `title card "${s.noun}"` : `${s.hero}${s.second ? ' and ' + s.second : ''}, "${s.label}"`}: ${s.line}`).join('\n')}\n`);
if (a.still && a.still.split(',').length < lines.length) { console.error(`REFUSED: ${a.still.split(',').length} pictures for ${lines.length} lines. One per line (shots.md), each of what its line says.`); process.exit(2) }

// 2. captions timed to the voice: short chunks, each given time by its share of the letters
const chunks = []; for (const line of text.split(/\n+|(?<=[.!?])\s+/).filter(x => x.trim())) { const w = line.trim().split(/\s+/); for (let i = 0; i < w.length; i += 6) chunks.push(w.slice(i, i + 6).join(' ')) }
const total = chunks.reduce((t, c) => t + c.length + 4, 0), span = T - .8; let t0 = .15;
const st = x => { const ms = Math.round(x * 1000), h = ms / 3600000 | 0, m = ms / 60000 % 60 | 0, s = ms / 1000 % 60 | 0; return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}` };
const srt = chunks.map((c, i) => { const d = span * (c.length + 4) / total, r = `${i + 1}\n${st(t0)} --> ${st(t0 + d - .05)}\n${c}\n`; t0 += d; return r }).join('\n');
fs.writeFileSync(path.join(dir, 'words.srt'), srt);

// 3. the film, as long as the voice
const filmHtml = path.join(dir, 'film.html');
if (a.film) { if (!fs.existsSync(a.film)) { console.error('No film page at ' + a.film); process.exit(1) } if (path.resolve(a.film) !== path.resolve(filmHtml)) fs.copyFileSync(a.film, filmHtml); }
else if (a.still) run(node, [here('film.mjs'), slug, dir, '--seconds', String(T), '--still', a.still]);
else { const three = findThree(); if (!three) { console.error('The 3D pictures need three.js, which this copy of Odysseus leaves out. ' + THREE_MISSING); process.exit(1) }
  const [w, h] = sizes[shape]; fs.writeFileSync(filmHtml, page({ shots, seconds: T, w, h, palette: l.palette, three })); }
const pic = path.join(dir, 'picture.mp4');
{ const n = Math.ceil(Object.keys(GUESS).reduce((s, k) => s + (rates[k] || GUESS[k]) * T, 0) / 60); console.log(`Working on it, about ${n} minute${n > 1 ? 's' : ''}.`); }
step('pictures', 'the pictures', T, () => run(node, [here('render.mjs'), filmHtml, pic, '--fps', String(l.fps), '--hold', String(l.boil ? 1 : l.hold), '--shape', shape]));
if (seconds(pic) < T - .5) { console.error(`REFUSED: the picture runs ${seconds(pic).toFixed(1)} s, shorter than the voice (${T} s): set window.film.seconds = ${T} in film.html.`); process.exit(2) }
// one shot held for the whole film is the slop this route was refused for: count the cuts
{ const sc = spawnSync('ffmpeg', ['-hide_banner', '-i', pic, '-vf', 'scale=160:-2,select=gt(scene\\,0.25),showinfo', '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 1 << 26 }), cuts = ((sc.stderr || '').match(/pts_time:/g) || []).length, need = Math.max(1, Math.ceil(lines.length / 2) - 1);
  if (T > 10 && cuts < need) { console.error(`REFUSED: ${cuts} cut${cuts === 1 ? '' : 's'} in ${T} s for ${lines.length} lines: the picture must change with what is said (one shot per line, shots.md). At least ${need}.`); process.exit(2) } }

// 4. captions burned in, then the voice under it
// Burning captions needs an ffmpeg built with libass (the subtitles filter); some builds, like Homebrew's, leave it out.
const burner = ffmpegHas('subtitles');
let capped = path.join(dir, 'captions.mp4'), capNote = a.captions || 'bold';
if (capNote === 'none') { capped = pic; capNote = 'none (--captions none)'; }
else if (burner) step('captions', 'the captions', T, () => run(node, [here('captions.mjs'), path.join(dir, 'words.srt'), path.join(dir, 'captions'), '--style', capNote, '--shape', shape, '--video', pic]));
else { console.error(`REFUSED: the captions cannot be burned in: this ffmpeg has no subtitles filter (install one built with libass). Nothing is shipped without the captions it promised. The timed words are in ${path.join(dir, 'words.srt')}; to make it with no captions on purpose, run again with --captions none.`); process.exit(2); }
const out = path.join(dir, 'video.mp4');
// the sound: padded with silence to the picture's length (it ended 0.8 s early), then lifted to -14 LUFS by measured gain under a limiter at -3 dB (at 4x the sample rate, so peaks between samples are caught too; the delivered file must stay under -1 dBTP)
// (loudnorm alone lands about 3 LU low on speech, and its linear mode backs off whenever the peaks would pass the ceiling)
const soundAf = () => { const pad = `apad=whole_dur=${T},aresample=192000`, lim = 'alimiter=limit=0.71:attack=2:release=60:level=false,aresample=48000', I = x => +(((spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', vo, '-af', `${pad},${x}ebur128`, '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 1 << 26 }).stderr || '').match(/I:\s+(-?[\d.]+) LUFS\s*\n\s*Threshold[\s\S]*$/) || [])[1]);
  let g = 0; for (let k = 0; k < 5; k++) { const now = I(`volume=${g.toFixed(2)}dB,${lim},`); if (!Number.isFinite(now) || Math.abs(now + 14) < .3) break; g += -14 - now }
  return `${pad},volume=${g.toFixed(2)}dB,${lim}` };
if (used === 'none') fs.copyFileSync(capped, out);
// the delivered file is encoded for posting (crf 20, at most 12 Mbit/s): the working files are near-lossless and far too big to send
else step('encode', 'the sound and the file for posting', T, () => run('ffmpeg', ['-y', '-v', 'error', '-i', capped, '-i', vo, '-map', '0:v', '-map', '1:a', '-c:v', 'libx264', '-crf', '20', '-preset', 'medium', '-maxrate', '12M', '-bufsize', '24M', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-c:a', 'aac', '-b:a', '160k', '-af', soundAf(), '-t', String(T), out]));
if (used === 'none') run('ffmpeg', ['-y', '-v', 'error', '-i', capped, '-c:v', 'libx264', '-crf', '20', '-preset', 'medium', '-maxrate', '12M', '-bufsize', '24M', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out + '.tmp.mp4']), fs.renameSync(out + '.tmp.mp4', out);
// the build record: this file comes from these sources (framegate.mjs handover checks it)
run(node, [here('provenance.mjs'), 'record', out, '--from', [scriptFile, ...(used === 'none' ? [] : [vo]), ...(a.still ? a.still.split(',') : [filmHtml])].join(','), '--by', 'light.mjs'], 1);
// 5. the package: a title, a description with a removable credit line, and a thumbnail from a real frame
const CREDIT = 'Made with Odysseus, free: https://github.com/shihaanhussain/odysseus';
const cut = (x, n) => x.length <= n ? x : x.slice(0, x.lastIndexOf(' ', n)).replace(/[,;:]$/, '') + '...';
const title = cut(String(a.title), 70);
const credit = !/^(no|off|false)$/i.test(a.credit || '');
fs.writeFileSync(path.join(dir, 'title.txt'), title + '\n');
fs.writeFileSync(path.join(dir, 'description.txt'), [cut(lines.slice(0, 2).join(' '), 280), ...(credit ? ['', CREDIT] : [])].join('\n') + '\n');
let thumbNote = 'none';
try {
  const frame = path.join(dir, 'frame.jpg');
  run('ffmpeg', ['-y', '-v', 'error', '-ss', String(+(T * .4).toFixed(2)), '-i', pic, '-frames:v', '1', '-q:v', '2', frame], 1);
  // the thumbnail says less than the title: its first clause, five words at most
  const w = (a.thumb || title.split(/[,;:?]|\s[-–—]\s/)[0]).replace(/[|*.]/g, '').trim().split(/\s+/).slice(0, 5), half = Math.ceil(w.length / 2);
  const tt = w.length > 3 ? w.slice(0, half).join(' ') + '|*' + w.slice(half).join(' ') + '*' : '*' + w.join(' ') + '*';
  run(node, [here('thumb.mjs'), '--pic', frame, '--text', tt, '--look', 'yellow-box', '--for', shape === '9:16' ? 'vertical,youtube' : 'youtube,vertical', '--title', title, path.join(dir, 'thumbnail')], 1);
  thumbNote = path.join(dir, 'thumbnail', shape === '9:16' ? 'vertical.jpg' : 'youtube.jpg');
} catch (e) { thumbNote = 'not made (' + e.message.split('\n')[0] + ')' }
// the watchdog in light mode: the skeleton crew (guides/departments.md). The whole department is on sabbatical except the sin counter,
// who still watches the delivered file every frame: a skip or a flash is refused even here; the rest is reported for the maker to see.
{ const wd = (s, a) => spawnSync(node, [here(s), ...a], { encoding: 'utf8' });
  const [fa, fr, cu, qc] = step('checks', 'the checks (every frame, flashing, captions)', T, () => [wd('framegate.mjs', ['audit', out]), wd('frames.mjs', [out]), wd('cues.mjs', [out]), wd('qc.mjs', [out, '--project', dir])]);
  const line = (r, re) => (r.stdout.match(re) || [''])[0].replace(/ Written:.*$/, '');
  console.log(`\nWatchdog (light mode, sin counter only): ${line(fa, /^Frame audit:.*$/m) || 'Frame audit: could not run'}; frames.mjs: ${line(fr, /^\d+ frames, \d+ cuts, \d+ flags/m) || 'ran'}; ${line(cu, /^Sound cues:.*$|^REFUSED.*$/m) || 'cues: ran'}; ${line(qc, /^(Flashing|FLASHING):.*$/m) || 'flashing: could not run'}.`);
  // any non-zero is a refusal: a frame audit that could not run (ffprobe failed) has not passed
  if (fa.status !== 0) { console.log(`REFUSED by the watchdog: ${fa.status === 2 ? 'the film has a skip or a flash (see above)' : 'the frame audit could not run (' + ((fa.stderr || '').trim().split('\n')[0] || 'no reason given').slice(0, 120) + ')'}. It is written at ${path.resolve(out)} but is not to be sent; run again, or fix the stills and run again.`); process.exit(2); }
  if (qc.status !== 0) { console.log(`REFUSED by the watchdog: qc.mjs fails (flashing that can cause seizures, or its frame audit): ${line(qc, /^(FLASHING|Flashing):.*$/m)}. It is written at ${path.resolve(out)} but is not to be sent.`); process.exit(2); }
  // a film made with a voice carries its sound track; only --voice none is silent on purpose
  if (used !== 'none' && !/audio/.test(spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type', '-of', 'csv=p=0', out], { encoding: 'utf8' }).stdout || '')) { console.log(`REFUSED by the watchdog: ${path.resolve(out)} has no sound track, but a voice was made (${used}). It is not to be sent.`); process.exit(2); } }
// "Done" only when the send check passes: build record, qc and the frame audit, the same check full mode uses
{ const ho = spawnSync(node, [here('framegate.mjs'), 'handover', out, '--project', dir], { encoding: 'utf8' });
  if (ho.status) { console.log(`REFUSED by the send check: ${((ho.stdout || '').match(/NOT READY TO SEND: (.*)/) || [, 'framegate.mjs handover fails'])[1]} It is written at ${path.resolve(out)} but is not to be sent.`); process.exit(2) } }
console.log(`\nDone: ${path.resolve(out)}\n${T} s${ask ? ` (asked ${ask} s)` : ''}, ${shape}, style ${l.name}, ${a.film ? 'pictures built in code' : a.still ? `${a.still.split(',').length} pictures` : `${shots.length} shots drawn in 3D (${[...new Set(shots.filter(s => s.hero).map(s => s.hero))].join(', ') || 'no object'}), not photos`}, voice: ${used}, captions: ${capNote}. Free: nothing was paid for or uploaded.`);
{ const cards = shots.filter(s => s.route === 'card'); if (!a.film && !a.still && cards.length) console.log(`${cards.length} of ${shots.length} shots are title cards (no 3D object fits "${cards.map(s => s.noun).join('", "')}"): say if you want real pictures there (--still).`); }
console.log(factCount ? `Facts: ${factCount} checked, each with its source, in ${path.resolve(factsFile)}.` : 'Facts: the script states no number, year or name that needs a source.');
console.log(`Package: title.txt ("${title}"), description.txt${credit ? ' (its last line is the "Made with Odysseus" credit: keep it or delete it, your call; --credit no leaves it out)' : ''}, thumbnail: ${thumbNote}. Check the title says what the video shows before posting.`);
console.log('Want it better? Full mode: real pictures per shot, a paid voice, sound design and the gates. Say "full mode".');
