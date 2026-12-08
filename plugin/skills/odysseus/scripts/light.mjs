// Light mode: one command from a script to a finished free video. No questions, no credits, no uploads.
//   node scripts/light.mjs <folder> --style <slug> [--script script.txt] [--shape 9:16] [--still a.png,b.png]
//        [--voice chatterbox|kokoro|computer|none] [--clone my-voice.wav] [--emotion 0.5] [--speaker af_heart] [--captions bold]
//   node scripts/light.mjs --get chatterbox  installs Chatterbox (MIT, near-ElevenLabs quality, clones a voice from a ~10 s clip): Python 3.11,
//                                            PyTorch (a few GB; the CUDA build when an NVIDIA card is found) and its model on first use. Ask the maker first.
//   node scripts/light.mjs --get kokoro      installs the free Kokoro voice (kokoro-js, about 90 MB model on first use). Ask the maker first.
//   node scripts/light.mjs --voices          lists Kokoro speakers
// Steps: voice (Chatterbox if installed, else Kokoro, else the computer voice) -> film.html in the style for as long as the voice
// -> render -> captions burned in -> voice laid under -> <folder>/video.mp4. Everything stays on this computer.
// The pictures: --still uses yours (one per shot); without it the style's own sample picture is built on screen.
import './oops.js';
import fs from 'fs'; import path from 'path'; import os from 'os'; import { spawnSync } from 'child_process'; import { createRequire } from 'module'; import { fileURLToPath, pathToFileURL } from 'url';
import { args, sizes } from './browser.mjs'; import { look } from './looks.mjs'; import { say } from './ways.mjs'; import { BRAIN } from './brain-store.js';
const a = args(process.argv.slice(2)), here = f => fileURLToPath(new URL(f, import.meta.url));
const KDIR = path.join(BRAIN, 'kokoro'), CDIR = path.join(BRAIN, 'chatterbox'), node = process.execPath, win = process.platform === 'win32';
const CPY = path.join(CDIR, 'venv', win ? 'Scripts' : 'bin', win ? 'python.exe' : 'python'), chatterbox = () => fs.existsSync(CPY);
const run = (cmd, list, quiet) => { const r = spawnSync(cmd, list, { encoding: 'utf8', maxBuffer: 1 << 26 }); if (r.error || r.status) throw Error(`${path.basename(cmd)} failed: ${(r.stderr || r.error?.message || '').trim().split('\n').slice(-4).join('\n')}`); if (!quiet && r.stdout.trim()) console.log(r.stdout.trim()); return r.stdout };
const seconds = f => +run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f], 1).trim();

async function kokoro() {
  for (const from of [import.meta.url, path.join(KDIR, 'package.json')]) try { const p = createRequire(from).resolve('kokoro-js'); return (await import(pathToFileURL(p).href)).KokoroTTS } catch { }
  return null;
}

if ((a.get || a._[1]) === 'chatterbox') {
  // Chatterbox is tested on Python 3.11; it gets its own Python in its own folder, so nothing else on the computer changes.
  const tryPy = [win ? ['py', ['-3.11']] : ['python3.11', []], win ? ['py', ['-3.12']] : ['python3.12', []], ['python3', []]];
  const found = tryPy.find(([c, x]) => { const r = spawnSync(c, [...x, '-c', 'import sys;print(sys.version_info[:2])'], { encoding: 'utf8' }); return !r.status && /[(]3, 1[0-2][)]/.test(r.stdout || '') });
  if (!found) { console.error('Chatterbox needs Python 3.11 (3.10 to 3.12 work). Install it from https://www.python.org/downloads/ (on Windows: py install 3.11), then run this again.'); process.exit(1) }
  fs.mkdirSync(CDIR, { recursive: true });
  const step = (c, x) => { const r = spawnSync(c, x, { stdio: 'inherit' }); if (r.status) process.exit(r.status || 1) };
  step(found[0], [...found[1], '-m', 'venv', path.join(CDIR, 'venv')]);
  const gpu = !spawnSync('nvidia-smi', ['-L'], { encoding: 'utf8' }).status;
  if (gpu) step(CPY, ['-m', 'pip', 'install', 'torch', 'torchaudio', '--index-url', 'https://download.pytorch.org/whl/cu124']);
  step(CPY, ['-m', 'pip', 'install', 'chatterbox-tts']);
  console.log(`Installed Chatterbox in ${CDIR} (${gpu ? 'graphics card' : 'CPU: slow, about real time or slower'}). Its model downloads from huggingface.co the first time it speaks.`); process.exit(0);
}
if (a.get !== undefined || a._[0] === '--get') {
  if ((a.get || a._[1]) !== 'kokoro') { console.error('node light.mjs --get chatterbox   or   node light.mjs --get kokoro'); process.exit(1) }
  fs.mkdirSync(KDIR, { recursive: true }); if (!fs.existsSync(path.join(KDIR, 'package.json'))) fs.writeFileSync(path.join(KDIR, 'package.json'), '{"name":"odysseus-kokoro","private":true}');
  // --ignore-scripts: no third-party install script runs. Kokoro speaks on the CPU without them (they only fetch GPU extras or run checks).
  const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm', r = spawnSync(npm, ['install', 'kokoro-js@1', '--prefix', KDIR, '--no-audit', '--no-fund', '--ignore-scripts'], { stdio: 'inherit', shell: process.platform === 'win32' });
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
const text = fs.readFileSync(scriptFile, 'utf8').replace(/\r/g, '').trim(), shape = a.shape || '9:16';
if (!sizes[shape]) { console.error('--shape is one of ' + Object.keys(sizes).join(', ')); process.exit(1) }
const vo = path.join(dir, 'vo.wav'); let used = 'none';

// 1. the voice
const want = a.voice || 'auto';
if (want === 'chatterbox' && !chatterbox()) { console.error('Chatterbox is not installed. Ask the maker, then: node light.mjs --get chatterbox'); process.exit(1) }
if (want !== 'none' && ['auto', 'chatterbox'].includes(want) && chatterbox()) {
  // Chatterbox (Resemble AI, MIT; no longer maintained since August 2026, so pinned as it is). Its files carry Resemble's hidden Perth watermark.
  const py = path.join(os.tmpdir(), 'odysseus-chatterbox.py'), lines = text.split(/\n+|(?<=[.!?])\s+/).map(x => x.trim()).filter(Boolean);
  if (a.clone && !fs.existsSync(a.clone)) { console.error('No voice clip at ' + a.clone); process.exit(1) }
  fs.writeFileSync(py, `import sys, json, torch, torchaudio as ta
from chatterbox.tts import ChatterboxTTS
lines, out, clone, emo = json.loads(sys.argv[1]), sys.argv[2], sys.argv[3] or None, float(sys.argv[4])
dev = 'cuda' if torch.cuda.is_available() else ('mps' if torch.backends.mps.is_available() else 'cpu')
m = ChatterboxTTS.from_pretrained(device=dev)
gap = torch.zeros(1, int(m.sr * 0.25)); parts = []
for t in lines:
    parts += [m.generate(t, audio_prompt_path=clone, exaggeration=emo, cfg_weight=0.5).cpu(), gap]
ta.save(out, torch.cat(parts, dim=1), m.sr)
print(dev)`);
  const dev = run(CPY, [py, JSON.stringify(lines), path.resolve(vo), a.clone ? path.resolve(a.clone) : '', String(a.emotion || 0.5)], 1).trim().split(/\s+/).pop();
  used = `Chatterbox${a.clone ? ' (your cloned voice)' : ''} on the ${dev === 'cuda' ? 'graphics card' : dev}`;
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
    const tmp = path.join(os.tmpdir(), 'light-say.txt'); fs.writeFileSync(tmp, text.replace(/\n+/g, ' ')); say(tmp, vo); used = 'the computer voice (robotic; install Kokoro for a natural one)';
  }
}
const words = text.split(/\s+/).filter(Boolean), T = +(used === 'none' ? Math.max(6, words.length / 2.6 + 1) : seconds(vo) + .8).toFixed(2);

// 2. captions timed to the voice: short chunks, each given time by its share of the letters
const chunks = []; for (const line of text.split(/\n+|(?<=[.!?])\s+/).filter(x => x.trim())) { const w = line.trim().split(/\s+/); for (let i = 0; i < w.length; i += 6) chunks.push(w.slice(i, i + 6).join(' ')) }
const total = chunks.reduce((t, c) => t + c.length + 4, 0), span = T - .8; let t0 = .15;
const st = x => { const ms = Math.round(x * 1000), h = ms / 3600000 | 0, m = ms / 60000 % 60 | 0, s = ms / 1000 % 60 | 0; return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}` };
const srt = chunks.map((c, i) => { const d = span * (c.length + 4) / total, r = `${i + 1}\n${st(t0)} --> ${st(t0 + d - .05)}\n${c}\n`; t0 += d; return r }).join('\n');
fs.writeFileSync(path.join(dir, 'words.srt'), srt);

// 3. the film, as long as the voice
const fl = ['--seconds', String(T)]; if (a.still) fl.push('--still', a.still);
try { run(node, [here('film.mjs'), slug, dir, ...fl]) } catch (e) { if (a.still) throw e; console.log('No sample picture for this style here, so the scene is drawn in code.'); run(node, [here('film.mjs'), slug, dir, ...fl, '--draw', 'yes']) }
const pic = path.join(dir, 'picture.mp4');
run(node, [here('render.mjs'), path.join(dir, 'film.html'), pic, '--fps', String(l.fps), '--hold', String(l.boil ? 1 : l.hold), '--shape', shape]);

// 4. captions burned in, then the voice under it
run(node, [here('captions.mjs'), path.join(dir, 'words.srt'), path.join(dir, 'captions'), '--style', a.captions || 'bold', '--shape', shape, '--video', pic]);
const capped = path.join(dir, 'captions.mp4'), out = path.join(dir, 'video.mp4');
if (used === 'none') fs.copyFileSync(capped, out);
else run('ffmpeg', ['-y', '-v', 'error', '-i', capped, '-i', vo, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k', '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11', '-t', String(T), out]);
console.log(`\nDone: ${path.resolve(out)}\n${T} s, ${shape}, style ${l.name}, voice: ${used}, captions: ${a.captions || 'bold'}. Free: nothing was paid for or uploaded.`);
if (!a.still) console.log('The picture is the style\'s own sample, not the script\'s subject. For pictures of the subject, make one per shot with the style\'s prompt (free in ChatGPT or Gemini) and run again with --still a.png,b.png.');
console.log('Want it better? Full mode: real pictures per shot, a paid voice, sound design and the gates. Say "full mode".');
