// Light mode: one command from a script to a finished video. One question (which voice), no uploads.
//   node scripts/light.mjs <folder> --style <slug> [--script script.txt] [--shape 9:16] [--still a.png,b.png]
//        [--music a.mp3,b.mp3] [--look-test "<the maker's words>"] [--voice computer|kokoro|none] [--vo made.mp3] [--speaker af_heart] [--captions bold|none] [--title "..."] [--thumb "..."] [--credit no]
//   The maker always picks the voice; never pick for them. Ask which: a voice tool they have (Fish Audio, ElevenLabs: voice it there,
//   quote the credits, pass the file with --vo), or a free one:
//   computer = the voice built into Windows or macOS (instant, nothing to install); kokoro = free and more natural, one install.
//   node scripts/light.mjs --get kokoro      installs the free Kokoro voice (kokoro-js, about 90 MB model on first use). Ask the maker first.
//   node scripts/light.mjs --voices          lists Kokoro speakers
// Facts first, even here: the script is checked against <folder>/facts.md (or --facts) before anything is voiced, every number,
// year, name and quote on the sheet with its sources (facts.mjs --script). Only a made-up story skips it, and says so: --kind fiction
// (or "kind": "fiction" in the folder's project.json).
// Steps: voice (--vo, or the one picked with --voice; with neither it stops and says to ask the maker) -> film.html in the style for as long as the voice
// -> render -> captions burned in -> voice laid under -> <folder>/video.mp4, plus title.txt, description.txt
// (with a removable "Made with Odysseus" credit line) and thumbnail/ (a real frame with the title). Everything stays on this computer; only the source pages named in facts.md are opened, to check them.
// The pictures: --still uses yours (one per shot, in order), or save them in <folder>/stills/ under the names in pictures.md. Up to 30 s,
// without any, the style's own sample picture is built on screen. A longer film needs a picture of its subject for every shot: it stops after
// the voice with the list (shotplan.mjs). On 16 Dec a film about Concorde went out as 54 s of a fighter's cockpit. --look-test is the way past.
// With whisper.cpp here, cuts and captions sit on the words as said and the sound is mixed (assemble.mjs, mixplan.mjs). A minute or more needs it.
import './oops.js';
import fs from 'fs'; import path from 'path'; import os from 'os'; import { spawnSync } from 'child_process'; import { createRequire } from 'module'; import { createHash } from 'crypto'; import { fileURLToPath, pathToFileURL } from 'url';
import { args, sizes } from './browser.mjs'; import { look } from './looks.mjs'; import { say } from './ways.mjs'; import { BRAIN } from './brain-store.js';
import { ffmpegHas } from './drawtext.mjs'; // optional ffmpeg filters, asked before use (Homebrew's ffmpeg has none)
import { wordTimes, wordSrt } from './wordtimes.mjs'; import { plan as shotPlan, pictures, LONG, SHOT } from './shotplan.mjs'; import { assemble, judge, steadyLines, captionStyle } from './assemble.mjs';
import { release } from './rights.mjs'; // the project's one rights choice, and every item against it
import { unmarked } from './planned.mjs'; import { levelFilter } from './levelonce.mjs'; // the sound levelled once, in the one encode that makes the file
import { readable } from './roles.mjs'; // the thumbnail at phone size, as the package gate of full mode reads it
import { spawnArgs, spawnArgsSync } from './spawnargs.mjs'; // arguments kept whole, spaces and all (LESSONS.md)
const a = args(process.argv.slice(2)), here = f => fileURLToPath(new URL(f, import.meta.url));
const KDIR = path.join(BRAIN, 'kokoro'), node = process.execPath;
const run = (cmd, list, quiet) => { const r = spawnSync(cmd, list, { encoding: 'utf8', maxBuffer: 1 << 26 }); if (r.error || r.status) throw Error(`${path.basename(cmd)} failed: ${(r.stderr || r.error?.message || '').trim().split('\n').slice(-4).join('\n')}`); if (!quiet && r.stdout.trim()) console.log(r.stdout.trim()); return r.stdout };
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

const dir = a._[0], slug = a.style, l = slug && look(slug);
if (!dir || !l) { console.error('node light.mjs <folder> --style <slug> [--script script.txt] [--shape 9:16]\nFind a style first: node find.mjs "words"'); process.exit(1) }
fs.mkdirSync(dir, { recursive: true });
const scriptFile = a.script || path.join(dir, 'script.txt');
if (!fs.existsSync(scriptFile)) { console.error(`No script yet. Write it to ${scriptFile} (spoken words only, one sentence a line), then run this again.`); process.exit(1) }
let fiction = false;
const noSheet = f => `No fact sheet: every number, year, name and quote in the script goes in ${f} with its sources first (node scripts/facts.mjs --sheet "topic" ${f}), then run this again. A made-up story: add --kind fiction.`;
{ // the facts, before the voice: a script that states something is checked against its fact sheet, on every road
  let P = {}; try { P = JSON.parse(fs.readFileSync(path.join(dir, 'project.json'), 'utf8')) } catch { }
  if (a.kind !== undefined && !['fact', 'fiction'].includes(String(a.kind))) { console.error('--kind is fact or fiction'); process.exit(1) }
  if (P.kind === 'fact' && a.kind === 'fiction') { console.error('This project is marked fact (project.json kind): its script is checked against facts.md. Only the maker changes that: project.mjs policy <folder> --kind fiction'); process.exit(1) }
  fiction = (P.kind ?? a.kind) === 'fiction';
  if (fiction) console.log('Fiction: the script is not checked against a fact sheet (kind fiction).');
}
const text = unmarked(fs.readFileSync(scriptFile, 'utf8').replace(/\r/g, '')).trim(), shape = a.shape || '9:16';
if (!sizes[shape]) { console.error('--shape is one of ' + Object.keys(sizes).join(', ')); process.exit(1) }
const vo = path.join(dir, 'vo.wav'); let used = 'none';

// 0. the rights choice (rights.mjs, copyright free when nothing is chosen): the music, pictures and every other item given, before any work is spent on them
{ const R = release(dir, { uses: [...(a.music || '').split(','), ...(a.still || '').split(',')].map(f => f.trim()) });
  if (R.bad.length) { console.error(`STOPPED before the voice: ${R.say}`); process.exit(2) } console.log(R.line); }
// 1. the voice. First the script against its fact sheet (facts.md beside it), with or without a voice: facts.mjs --before-voice, the same
// gate as full mode. Topical facts are checked again in the 24 hours before the voice.
// One check a run: longform.mjs checks first and names the sheet it checked (--facts-checked, that sheet's sha1); this very sheet is not checked twice.
// Any other sheet is checked here, against the time the maker's own take was made (--vo-made), not the time of the copy longform hands over.
{ const fm = a.facts || path.join(dir, 'facts.md'), made = [a['vo-made'], a.vo].find(f => f && f !== true && fs.existsSync(f));
  const voiced = a.vo || (a.voice && a.voice !== 'none'), seen = fs.existsSync(fm) && a['facts-checked'] === createHash('sha1').update(fs.readFileSync(fm)).digest('hex');
  const gate = (...x) => spawnSync(node, [here('facts.mjs'), '--before-voice', scriptFile, '--facts', fm, ...(fiction ? ['--kind', 'fiction'] : []), ...(made ? ['--voice', made] : []), ...x], { encoding: 'utf8' });
  let fr = gate(...(voiced && !seen ? [] : ['--timeless'])); const old = fr.status === 3; // 3: only the 24 hours of a topical fact
  if (old && a['stale-facts'] && a['stale-facts'] !== true) console.log(`Topical facts are older than 24 hours, and the maker said to go on: "${a['stale-facts']}".`), fr = gate('--timeless');
  if (fr.status === 3) { console.error(`STOPPED before the voice: ${fr.stdout.trim()}\nCheck them again today and write the new date in facts.md. To go on anyway, only on the maker's word: --stale-facts "<what they said>".`); process.exit(2) }
  if (fr.status) { console.error(`STOPPED before the voice: ${(fr.stdout + fr.stderr).trim()}${fs.existsSync(fm) ? '' : '\n' + noSheet(fm)}\nNothing was voiced.`); process.exit(2) } console.log(fr.stdout.trim()); }
// then every name and strong word against the sheet, the same check the script stage runs. With no sheet at all only a script that claims nothing goes on
if (!fiction) { const factsFile = a.facts || path.join(dir, 'facts.md');
  const fr = spawnSync(node, [here('./facts.mjs'), '--script', scriptFile, '--facts', factsFile, ...(fs.existsSync(factsFile) ? [] : ['--no-sheet'])], { encoding: 'utf8' }); if (fr.status !== 0 && !fs.existsSync(factsFile)) { console.error(`STOPPED before the voice: ${(fr.stdout || fr.stderr || '').trim()}\n${noSheet(factsFile)}`); process.exit(2) } if (fr.status !== 0) { console.error((fr.stdout || fr.stderr || '').trim() + '\nNothing was voiced. Add each one to the fact sheet with its sources, or cut it from the script.'); process.exit(2) } console.log('Facts: ' + fr.stdout.trim().split('\n')[0]) }
// is it interesting, on the words, before a voice is made: warnings only, taste is the maker's (interest.mjs)
const interest = (...x) => { const r = spawnSync(node, [here('interest.mjs'), ...x], { encoding: 'utf8' }), t = (r.stdout + r.stderr).trim(), l = t.split('\n').filter(s => /^(! |REFUSED|No dull stretch|The moment)/.test(s)); console.log(`Interest, ${x[0] === 'words' ? 'the words' : 'the film'}:\n${l.join('\n') || t}`); return r.status; };
if (interest('words', scriptFile)) process.exit(2);
const want = a.voice || 'ask';
if (!a.vo && want === 'ask') { console.error(`Which voice? Ask the maker, every video, and never pick for them:
  their own voice tool (Fish Audio, ElevenLabs): voice script.txt there, quote the credits first, then --vo voice.mp3
  --voice computer   the voice built into Windows or macOS (free, instant, robotic)
  --voice kokoro     free and more natural (one install: node light.mjs --get kokoro)
  --voice none       no voice, captions only`); process.exit(2) }
if (a.vo) {
  if (!fs.existsSync(a.vo)) { console.error('No voice file at ' + a.vo); process.exit(1) }
  run('ffmpeg', ['-y', '-v', 'error', '-i', a.vo, '-ac', '1', '-ar', '48000', vo], 1); /* 48 kHz kept: 24 kHz cut everything above 12 kHz off a paid voice */ used = 'your voice file (' + path.basename(a.vo) + ')';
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
const words = text.split(/\s+/).filter(Boolean), T = +(used === 'none' ? Math.max(6, words.length / 2.6 + 1) : seconds(vo) + .8).toFixed(2);

// 2. the words as they are said, the shots cut on them, and a picture for each shot
const test = a['look-test'] && a['look-test'] !== true ? a['look-test'] : null, stills = a.still ? a.still.split(',').filter(Boolean) : null, own = fs.existsSync(path.join(dir, 'stills'));
const heard = used === 'none' ? { why: 'there is no voice' } : wordTimes(vo, text), timed = !heard.why;
if (!timed && used !== 'none') { if (T >= 60) { console.error(`STOPPED before the film: ${heard.why}\nA film of a minute or more is cut and captioned on the words as they are said, never on a guess.`); process.exit(2) } console.log(`The caption times are estimated: ${heard.why}`) }
let made = null; const planned = timed && !test && (T > LONG || stills?.length > 1 || own);
if (planned) {
  const { plan } = await shotPlan(dir, vo, text, { fps: l.fps, seconds: T, words: heard }), P = pictures(plan, dir, stills);
  if (P.why.length) { console.error(`STOPPED before the film: ${P.why.join('; ')}.\nThe voice is made and timed: ${plan.shots.length} shots over ${Math.round(T)} s. Make one picture for each, of what its words say (free in ChatGPT or Gemini, in the style), save them in ${path.join(dir, 'stills')} under the names in ${path.join(dir, 'pictures.md')}, and run this again.\nOnly to see the style move, on the maker's word: --look-test "<what they said>".`); process.exit(2) }
} else if (T > LONG && !test && (stills?.length || 0) < Math.ceil(T / SHOT.max)) { console.error(`STOPPED before the film: ${stills?.length || 0} pictures for ${Math.round(T)} s. A film over ${LONG} s needs one of its own subject for every ${SHOT.max} s: ${Math.ceil(T / SHOT.max)} here, given in order with --still a.png,b.png.\nOnly to see the style move, on the maker's word: --look-test "<what they said>".`); process.exit(2) }
if (test) console.log(`A look test, not a film of the subject: the maker said "${test}".`);

const out = path.join(dir, 'video.mp4'), pic = path.join(dir, 'picture.mp4'); let capNote = a.captions || (timed ? captionStyle(shape) : 'bold');
if (planned) made = await assemble(dir, { voice: vo, style: slug, shape, still: stills, captions: capNote, music: (a.music || '').split(',').filter(Boolean), out });
else {
// captions with no word times (no whisper here, or no voice): short chunks, each given time by its share of the letters
const chunks = []; for (const line of text.split(/\n+|(?<=[.!?])\s+/).filter(x => x.trim())) { const w = line.trim().split(/\s+/); for (let i = 0; i < w.length; i += 6) chunks.push(w.slice(i, i + 6).join(' ')) }
const total = chunks.reduce((t, c) => t + c.length + 4, 0), span = T - .8; let t0 = .15;
const st = x => { const ms = Math.round(x * 1000), h = ms / 3600000 | 0, m = ms / 60000 % 60 | 0, s = ms / 1000 % 60 | 0; return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}` };
const srt = chunks.map((c, i) => { const d = span * (c.length + 4) / total, r = `${i + 1}\n${st(t0)} --> ${st(t0 + d - .05)}\n${c}\n`; t0 += d; return r }).join('\n');
fs.writeFileSync(path.join(dir, 'words.srt'), timed ? wordSrt(heard.words) : srt);

// 3. the film, as long as the voice
const fl = ['--seconds', String(T)]; if (a.still) fl.push('--still', a.still);
try { run(node, [here('film.mjs'), slug, dir, ...fl]) } catch (e) { if (a.still) throw e; console.log('No sample picture for this style here, so the scene is drawn in code.'); run(node, [here('film.mjs'), slug, dir, ...fl, '--draw', 'yes']) }

// 4. the picture with its captions, encoded once, then the voice under it (the picture is copied, not encoded again)
// Burning captions needs an ffmpeg built with libass (the subtitles filter); some builds, like Homebrew's, leave it out.
const burner = ffmpegHas('subtitles'), subs = []; fs.rmSync(path.join(dir, 'captions.ass'), { force: true }); fs.rmSync(path.join(dir, 'live.json'), { force: true });
if (capNote === 'none') capNote = 'none (--captions none)';
else if (burner) { run(node, [here('captions.mjs'), path.join(dir, 'words.srt'), path.join(dir, 'captions'), '--style', capNote, '--shape', shape]); subs.push('--subs', path.join(dir, 'captions.ass')); }
else { console.error(`REFUSED: the captions cannot be burned in: this ffmpeg has no subtitles filter (install one built with libass). Nothing is shipped without the captions it promised. The timed words are in ${path.join(dir, 'words.srt')}; to make it with no captions on purpose, run again with --captions none.`); process.exit(2); }
run(node, [here('render.mjs'), path.join(dir, 'film.html'), pic, '--fps', String(l.fps), '--hold', String(l.boil ? 1 : l.hold), '--shape', shape, ...subs]);
const capped = pic;
if (used === 'none') fs.copyFileSync(capped, out);
else { const pad = `apad=whole_dur=${T}`; run('ffmpeg', ['-y', '-v', 'error', '-i', capped, '-i', vo, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-af', pad + ',' + levelFilter(vo, { pre: pad }).af, '-t', String(T), out]); } // as long as the picture and at -14, in one pass
}
// 5. the package: a title, a description with a removable credit line, and a thumbnail from a real frame
const CREDIT = 'Made with Odysseus, free: https://github.com/shihaanhussain/odysseus';
const cut = (x, n) => x.length <= n ? x : x.slice(0, x.lastIndexOf(' ', n)).replace(/[,;:]$/, '') + '...';
const lines = text.split(/\n+|(?<=[.!?])\s+/).map(x => x.trim()).filter(Boolean);
const title = a.title || cut(lines[0].replace(/[.!]$/, ''), 70);
const credit = !/^(no|off|false)$/i.test(a.credit || '');
fs.writeFileSync(path.join(dir, 'title.txt'), title + '\n');
fs.writeFileSync(path.join(dir, 'description.txt'), [cut(lines.slice(0, 2).join(' '), 280), ...(credit ? ['', CREDIT] : [])].join('\n') + '\n');
let thumbNote = 'none';
try {
  const frame = path.join(dir, 'frame.jpg');
  // a clean frame, drawn again without the captions; from the clip itself where every shot is a clip
  const near = (made?.shots || []).filter(s => !/\.(mp4|mov|webm|mkv)$/i.test(s.file)).sort((p, q) => Math.abs(p.from + p.to - T * .8) - Math.abs(q.from + q.to - T * .8))[0], at = near ? (near.from <= T * .4 && near.to > T * .4 ? T * .4 : (near.from + near.to) / 2) : T * .4;
  if (made && !near) run('ffmpeg', ['-y', '-v', 'error', '-ss', '0.5', '-i', made.shots[0].file, '-frames:v', '1', '-q:v', '2', frame], 1);
  else run(node, [here('render.mjs'), path.join(dir, 'film.html'), frame, '--still', at.toFixed(2), '--shape', shape], 1);
  // the thumbnail says less than the title: its first clause, five words at most
  const w = (a.thumb || title.split(/[,;:?]|\s[-–—]\s/)[0]).replace(/[|*.]/g, '').trim().split(/\s+/).slice(0, 5), half = Math.ceil(w.length / 2);
  const tt = w.length > 3 ? w.slice(0, half).join(' ') + '|*' + w.slice(half).join(' ') + '*' : '*' + w.join(' ') + '*';
  run(node, [here('thumb.mjs'), '--pic', frame, '--text', tt, '--look', 'yellow-box', '--for', shape === '9:16' ? 'vertical,youtube' : 'youtube,vertical', '--title', title, path.join(dir, 'thumbnail')], 1);
  thumbNote = path.join(dir, 'thumbnail', shape === '9:16' ? 'vertical.jpg' : 'youtube.jpg');
} catch (e) { thumbNote = 'not made (' + e.message.split('\n')[0] + ')' }
// anything for the internet has a title and a thumbnail a phone can show, in light mode too
{ const pic = path.join(dir, 'thumbnail', shape === '9:16' ? 'vertical.jpg' : 'youtube.jpg'), z = fs.existsSync(pic) ? await readable(dir, ['thumbnail/' + path.basename(pic)], 'thumbnail') : { faults: ['the thumbnail was ' + thumbNote + '. Everything for the internet has one: put that right and run again.'], done: [] };
  if (z.faults.length) { console.log('REFUSED by Zeuxis (the thumbnail at phone size): ' + z.faults.join('\n') + '\nThe film is written at ' + path.resolve(out) + ' and is not to be posted without it.' + (fs.existsSync(pic) ? ' --thumb "Two words" sets the words.' : '')); process.exit(2); }
  console.log('Zeuxis: the thumbnail read at phone size: ' + z.done.map(x => x.words ? 'words ' + x.phone + ' px high, contrast ' + x.contrast + ' to 1' : 'no words on it').join(', ') + '.'); }
// the watchdog in light mode: the skeleton crew (guides/departments.md). The whole department is on sabbatical except the sin counter,
// who still watches the delivered file every frame: a skip or a flash is refused even here; the rest is reported for the maker to see.
{ const wd = (s, a) => spawnSync(node, [here(s), ...a], { encoding: 'utf8' });
  const fa = wd('framegate.mjs', ['audit', out]), fr = wd('frames.mjs', [out]), cu = wd('cues.mjs', [out]), qc = wd('qc.mjs', [out]);
  const line = (r, re) => (r.stdout.match(re) || [''])[0].replace(/ Written:.*$/, '');
  console.log(`\nWatchdog (light mode, sin counter only): ${line(fa, /^Frame audit:.*$/m) || 'Frame audit: could not run'}; frames.mjs: ${line(fr, /^\d+ frames, \d+ cuts, \d+ flags/m) || 'ran'}; ${line(cu, /^Sound cues:.*$|^REFUSED.*$/m) || 'cues: ran'}; ${line(qc, /^(Flashing|FLASHING):.*$/m) || 'flashing: could not run'}.`);
  // any non-zero is a refusal: a frame audit that could not run (ffprobe failed) has not passed
  if (fa.status !== 0) { console.log(`REFUSED by the watchdog: ${fa.status === 2 ? 'the film has a skip or a flash (see above)' : 'the frame audit could not run (' + ((fa.stderr || '').trim().split('\n')[0] || 'no reason given').slice(0, 120) + ')'}. It is written at ${path.resolve(out)} but is not to be sent; run again, or fix the stills and run again.`); process.exit(2); }
  if (qc.status !== 0) { console.log(`REFUSED by the watchdog: qc.mjs fails (flashing that can cause seizures, or its frame audit): ${line(qc, /^(FLASHING|Flashing):.*$/m)}. It is written at ${path.resolve(out)} but is not to be sent.`); process.exit(2); }
  // the same on the film: a certain slide show is refused, every other finding is a warning; a look test is not a film
  if (!test && interest('film', out, '--script', scriptFile, ...(made ? ['--shots', path.join(dir, 'shots.json'), '--words', path.join(dir, 'words.json')] : [])) !== 0) { console.log(`REFUSED by the watchdog: see the line above. It is written at ${path.resolve(out)} but is not to be sent.`); process.exit(2); }
  // what is heard and read, measured: something under the voice, the voice clear of it, every caption on its word. A long film is refused on any of them.
  // At any length: a check that could not run, a camera that kicks and a motion that stutters are refused.
  { const J = made ? judge(out, dir) : steadyLines(out, dir), bad = J.filter(x => !x[0]); for (const [k, t] of J) console.log(`${k === null ? 'NOT RUN' : k ? 'ok' : 'FAIL'}: ${t}`);
    const no = T >= 60 ? bad : bad.filter(([k, t]) => k === null || /^The (camera's path|motion):/.test(t));
    if (no.length) { console.log(`REFUSED by the watchdog: ${no.map(x => (x[0] === null ? 'a check could not run: ' : '') + x[1]).join('; ')}. It is written at ${path.resolve(out)} but is not to be sent.`); process.exit(2); } }
  // a film made with a voice carries its sound track; only --voice none is silent on purpose
  if (used !== 'none' && !/audio/.test(spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type', '-of', 'csv=p=0', out], { encoding: 'utf8' }).stdout || '')) { console.log(`REFUSED by the watchdog: ${path.resolve(out)} has no sound track, but a voice was made (${used}). It is not to be sent.`); process.exit(2); } }
console.log(`\nDone: ${path.resolve(out)}\n${T} s, ${shape}, style ${l.name}, voice: ${used}, captions: ${capNote}${made ? `, ${made.plan.shots.length} shots cut on the words, the sound mixed once` : ''}. Free: nothing was paid for or uploaded.`);
if (made) for (const q of made.mix.log.music) console.log(`Music: ${q.file}, ${q.licence}.${/not written/.test(q.licence) ? ' Check it may be used before posting.' : ''}`);
if (!a.still && !made) console.log('The picture is the style\'s own sample, not the script\'s subject. For pictures of the subject, make one per shot with the style\'s prompt (free in ChatGPT or Gemini) and run again with --still a.png,b.png.');
console.log(`Package: title.txt ("${title}"), description.txt${credit ? ' (its last line is the "Made with Odysseus" credit: keep it or delete it, your call; --credit no leaves it out)' : ''}, thumbnail: ${thumbNote}. Check the title says what the video shows before posting.`);
console.log('Want it better? Full mode: real pictures per shot, a paid voice, sound design and the gates. Say "full mode".');

import { preference, launch } from './studio-store.mjs';
if (preference() === undefined) console.log('For the next round, say "switch on Odysseus Studio" to see each try and adjust timing on your computer.');
else if (preference()) launch(path.dirname(path.resolve(out)));
