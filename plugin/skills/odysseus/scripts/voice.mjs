#!/usr/bin/env node
// The voice of a video, made free on the maker's own machine: which local voice model fits, a narration read line by line with
// every take kept, one sentence redone without the rest, takes scored and the best picked, several characters each keeping their
// own voice across episodes, directions turned into a paid tool's tags, and who speaks when in a recording. guides/voice.md
//   node scripts/voice.mjs engines [--lang ar] [--clone yes] [--design yes] [--dialogue yes] [--timed yes] [--python no] [--on cpu|mac|windows]
//        the free voice models that fit, with licence, what they run on and an ODYSSEUS_VOICE_CMD to start from. Installs nothing.
//   node scripts/voice.mjs narrate <project> [--lang en] [--takes 2] [--only 4,7-9] [--show name]
//        script.txt's HEAR lines read one clip each (dub.mjs voice underneath), a changed line is the only one made again, then
//        stitched into <project>/voice/narration.wav with the pauses from voice-direction.md. "Ana: ..." lines are Ana's.
//        A copied voice ("ref" in voices.json) needs that person's yes under People and voices in rights.md.
//   node scripts/voice.mjs stitch <project> [--gap 0.25]        the picked clips joined again (after dub.mjs pick)
//   node scripts/voice.mjs score <folder> [--ref sample.wav] [--words-per-second 2.6] [--repick yes]
//        every take measured (length, pace, level, clipping, gaps; plus ODYSSEUS_VOICE_SCORE_CMD and ODYSSEUS_VOICE_SIM_CMD if set)
//   node scripts/voice.mjs compare "<one line>" [--out compare]  the same line through every model in ODYSSEUS_VOICE_CMDS, side by side
//   node scripts/voice.mjs tags voice-direction.md [--out v3.txt] the directions as ElevenLabs v3 audio tags, within a tag budget
//   node scripts/voice.mjs speakers <audio or film> [--rttm file] [--words film.mp4.transcript.json] [--out speakers.json]
//        who speaks when: a diarizer's RTTM (or ODYSSEUS_DIARIZE_CMD), turned into turns and talk time, words labelled by speaker
//   node scripts/voice.mjs test
import './oops.js'; // plain-English errors
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { consented } from './lora.mjs';

const KNOWN = { engines: 'lang clone design dialogue timed python on', narrate: 'lang takes only show', stitch: 'gap', score: 'ref words-per-second repick', compare: 'out', tags: 'out', speakers: 'rttm words out', test: '' };
function opts(list, cmd) {
  const o = { _: [] }, ok = (KNOWN[cmd] ?? '').split(' ');
  for (let i = 0; i < list.length; i++) { const k = list[i]; if (!k.startsWith('--')) { o._.push(k); continue } if (!ok.includes(k.slice(2))) throw Error(`voice.mjs ${cmd} has no ${k}`); const v = list[++i]; if (v === undefined || v.startsWith('--')) throw Error(`${k} needs a value after it`); o[k.slice(2)] = v }
  return o;
}
const here = p => fileURLToPath(new URL(p, import.meta.url));
const need = (f, what) => { if (!f || !fs.existsSync(f)) throw Error(`${what}: ${f ? `no file at ${f}` : 'missing'}`); return f };
const yes = v => v !== undefined && !/^(no|false|0)$/i.test(v);
const BRAIN = process.env.ODYSSEUS_BRAIN || path.join(os.homedir(), '.odysseus');
function ff(args, what) { const r = spawnSync('ffmpeg', ['-hide_banner', '-nostdin', '-y', ...args], { encoding: 'utf8', maxBuffer: 1 << 27 }); if (r.error) throw Error('This needs ffmpeg: install it and run again'); if (r.status) throw Error(`${what}: ${r.stderr.trim().split('\n').pop()}`); return r.stderr }
const dur = f => Number((spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f], { encoding: 'utf8' }).stdout || '').trim()) || 0;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const srtTime = s => { const ms = Math.round(s * 1000), h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, x = Math.floor(ms / 1000) % 60; return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}` };
const fill = (cmd, val) => cmd.map(a => String(a).replace(/\{(\w+)\}/g, (m, x) => val[x] ?? m));

// ---------- which free voice model ----------
// clone: copies a voice from a sample; design: a voice from a description; dialogue: several speakers in one go; timed: the read
// can be told how long to take; python: needs Python; on: where it runs. cmd: a start for ODYSSEUS_VOICE_CMD where the tool has a
// plain command line; otherwise wrap its own example in a small script that reads {textfile} and writes {out}. Licences are the
// code's: check the model weights' own terms before money is made, and nothing is installed without the maker's yes.
export const ENGINES = [
  { id: 'computer', name: 'The computer\'s own voice', licence: 'part of the system', langs: 'any installed', python: false, on: 'cpu', why: 'instant, free, sounds like a computer: tests and drafts' },
  { id: 'kokoro', name: 'Kokoro (82M)', url: 'https://github.com/hexgrad/kokoro', licence: 'Apache-2.0', langs: 'en es fr hi it ja pt zh', python: true, on: 'cpu', why: 'natural, fast, fixed voices; the usual free narrator' },
  { id: 'paradee', name: 'Kokoro in the browser (paradee)', url: 'https://github.com/sahilmahendrakar/paradee', licence: 'Apache-2.0', langs: 'en', python: false, on: 'cpu', why: 'a tiny Kokoro with no Python, CPU or browser' },
  { id: 'piper', name: 'Piper Plus', url: 'https://github.com/ayutaz/piper-plus', licence: 'MIT', langs: 'en ko sv de fr es and more', python: false, on: 'cpu', cmd: ['piper', '--model', '{voice}', '--input_file', '{textfile}', '--output_file', '{out}'], why: 'offline, small, Korean and Swedish, also in the browser' },
  { id: 'sherpa', name: 'sherpa-onnx', url: 'https://github.com/k2-fsa/sherpa-onnx', licence: 'Apache-2.0', langs: 'many (per model)', python: false, on: 'cpu', cmd: ['sherpa-onnx-offline-tts', '--vits-model={voice}', '--output-filename={out}', '{text}'], diarize: true, why: 'one npm package or binary for voice, speech to text and who-speaks-when; fits the no-Python rule' },
  { id: 'edge', name: 'Edge neural voices (edge-tts, lobe-tts)', url: 'https://github.com/rany2/edge-tts', licence: 'LGPL/MIT tools; the service\'s own terms', langs: '70+', python: true, on: 'net', cmd: ['edge-tts', '--file', '{textfile}', '--voice', '{voice}', '--write-media', '{out}'], why: 'natural and free with no key, but needs the internet and its terms for commercial use are unclear: ask the maker' },
  { id: 'voxcpm', name: 'VoxCPM', url: 'https://github.com/OpenBMB/VoxCPM', licence: 'Apache-2.0', langs: '30', clone: true, design: true, python: true, on: 'gpu', why: 'voice design from words and cloning in 30 languages' },
  { id: 'qwen3', name: 'Qwen3-TTS (speech.cpp, qwen3-tts, ElBruno.QwenTTS)', url: 'https://github.com/nyosegawa/speech.cpp', licence: 'MIT', langs: '10', clone: true, python: false, on: 'cpu', diarize: true, why: 'a local neural voice and cloning with no Python; speech.cpp also tells who speaks when' },
  { id: 'gpt-sovits', name: 'GPT-SoVITS (gsv.cpp, GSV-TTS-Lite, Genie-TTS)', url: 'https://github.com/RVC-Boss/GPT-SoVITS', licence: 'MIT', langs: 'en ja zh ko yue', clone: true, python: true, on: 'gpu', why: 'clone the maker\'s own voice from a short sample; gsv.cpp runs on any GPU through Vulkan, Genie-TTS on a CPU' },
  { id: 'index-tts', name: 'IndexTTS-2', url: 'https://github.com/index-tts/index-tts', licence: 'own licence: read it', langs: 'en zh', clone: true, timed: true, python: true, on: 'gpu', why: 'a cloned voice that can be told how long a line takes ({seconds})' },
  { id: 't5gemma', name: 'T5Gemma-TTS', url: 'https://github.com/Aratako/T5Gemma-TTS', licence: 'MIT', langs: 'en ja', clone: true, timed: true, python: true, on: 'gpu', why: 'set the length of each line, with a cloned voice' },
  { id: 'moss-nano', name: 'MOSS-TTS-Nano', url: 'https://github.com/OpenMOSS/MOSS-TTS-Nano', licence: 'Apache-2.0', langs: 'en zh', clone: true, python: true, on: 'cpu', why: 'cloning on a CPU' },
  { id: 'moss-ttsd', name: 'MOSS-TTSD / MOSS-TTS', url: 'https://github.com/OpenMOSS/MOSS-TTSD', licence: 'Apache-2.0', langs: 'en zh', clone: true, design: true, dialogue: true, python: true, on: 'gpu', why: 'a two-person podcast or dialogue with natural turn-taking' },
  { id: 'higgs', name: 'Higgs Audio Studio', url: 'https://github.com/Saganaki22/Higgs-Audio-v3-Studio', licence: 'read it', langs: 'many', clone: true, dialogue: true, python: false, on: 'windows', why: 'cloning and multi-speaker dialogue on Windows with no Python' },
  { id: 'chatterbox', name: 'Chatterbox', url: 'https://github.com/resemble-ai/chatterbox', licence: 'MIT', langs: 'en (+ multilingual model)', clone: true, python: true, on: 'gpu', why: 'cloning from a short sample, with an emotion knob' },
  { id: 'zonos', name: 'Zonos (and zonos-api)', url: 'https://github.com/Zyphra/Zonos', licence: 'Apache-2.0', langs: 'en de fr ja zh', clone: true, python: true, on: 'gpu', why: 'cloning with emotion, rate and pitch; zonos-api serves it like an OpenAI endpoint' },
  { id: 'ming', name: 'Ming TTS', url: 'https://github.com/inclusionAI/Ming-3.0-tts', licence: 'MIT', langs: 'en zh', clone: true, design: true, python: true, on: 'gpu', why: 'takes acting directions (whisper, laugh, pace)' },
  { id: 'emotivoice', name: 'EmotiVoice', url: 'https://github.com/netease-youdao/EmotiVoice', licence: 'Apache-2.0', langs: 'en zh', python: true, on: 'gpu', why: 'emotion-directed reads' },
  { id: 'voxtream', name: 'VoXtream', url: 'https://github.com/herimor/voxtream', licence: 'Apache-2.0', langs: 'many', clone: true, python: true, on: 'cpu', why: 'cloning in many languages on a CPU' },
  { id: 'breeze', name: 'Breeze-TTS-2.cpp / AstraTTS', url: 'https://github.com/HoppouAI/Breeze-TTS-2.cpp', licence: 'Apache-2.0 / MIT', langs: 'en zh', clone: true, design: true, python: false, on: 'cpu', why: 'cloning and design with no Python' },
  { id: 'fish-local', name: 'Fish Speech in Docker', url: 'https://github.com/EvilFreelancer/docker-fish-speech-server', licence: 'MIT server; model weights have their own terms', langs: 'many', clone: true, python: false, on: 'gpu', why: 'Fish-quality cloning run locally instead of the paid service' },
  { id: 'izwi', name: 'izwi / voicehub / folivox', url: 'https://github.com/izwi-ai/izwi', licence: 'Apache-2.0', langs: 'many', clone: true, python: true, on: 'gpu', why: 'several local models behind one API, to try them in one call' },
  { id: 'mlx', name: 'mlx-speech / Vocello', url: 'https://github.com/appautomaton/mlx-speech', licence: 'MIT', langs: 'en and more', clone: true, design: true, dialogue: true, python: true, on: 'mac', why: 'cloning, dialogue and voice design on Apple Silicon' },
  { id: 'headtts', name: 'HeadTTS', url: 'https://github.com/met4citizen/HeadTTS', licence: 'MIT', langs: 'en', python: false, on: 'cpu', why: 'voice plus word times plus mouth shapes in one step, for lip sync' },
  { id: 'applio', name: 'Applio (voice conversion)', url: 'https://github.com/IAHispano/Applio', licence: 'MIT', langs: 'any (changes a recording)', clone: true, python: true, on: 'gpu', why: 'the maker reads it, the model changes it into another (consented) voice' },
  { id: 'tts-arabic', name: 'tts_arabic', url: 'https://github.com/nipponjo/tts_arabic', licence: 'MIT', langs: 'ar', python: true, on: 'cpu', why: 'offline Arabic narration' },
  { id: 'africa', name: 'AfriSpeech africa-tts', url: 'https://github.com/AfriSpeech/africa-tts', licence: 'MIT', langs: '92 African languages', python: true, on: 'cpu', why: 'voice-over in African languages on a CPU' },
  { id: 'aivis', name: 'AivisSpeech', url: 'https://github.com/Aivis-Project/AivisSpeech', licence: 'LGPL-3.0', langs: 'ja', python: false, on: 'cpu', why: 'expressive Japanese and anime voices' },
  { id: 'pratidhvani', name: 'pratidhvani', url: 'https://github.com/svayatta/pratidhvani', licence: 'Apache-2.0', langs: 'hi ta bn and more', clone: true, python: true, on: 'gpu', why: 'cloning that keeps a regional accent, with consent records' },
  { id: 'dectalk', name: 'DECtalk', url: 'https://github.com/dectalk/dectalk', licence: 'read it', langs: 'en es de', python: false, on: 'cpu', cmd: ['say', '-fi', '{textfile}', '-fo', '{out}'], why: 'the retro robot voice, for meme and retro styles' },
  { id: 'xtts-new', name: 'XTTSv2 fine-tuning', url: 'https://github.com/anhnh2002/XTTSv2-Finetuning-for-New-Languages', licence: 'Coqui licence (non-commercial): read it', langs: 'a new one you train', clone: true, python: true, on: 'gpu', why: 'teach a voice a language no model speaks yet' },
];
export function pickEngines(q = {}) {
  const want = k => q[k] !== undefined && yes(q[k]);
  return ENGINES.filter(e => (!want('clone') || e.clone) && (!want('design') || e.design) && (!want('dialogue') || e.dialogue) && (!want('timed') || e.timed)
    && (q.python === undefined || yes(q.python) || !e.python) && (!q.on || e.on === q.on || (q.on !== 'net' && e.on === 'cpu'))
    && (!q.lang || e.langs.split(/[\s,]+/).includes(q.lang) || /many|any|\d|more/.test(e.langs)));
}
function engines(o) {
  const list = pickEngines(o); if (!list.length) { console.log('No free model listed fits all of that. Drop one wish (--python, --on) or use a paid voice tool (ask the maker, quote the price first).'); return 2 }
  for (const e of list) console.log(`${e.name}  [${e.licence}; ${e.on}${e.python ? ', Python' : ', no Python'}; ${e.langs}${e.clone ? '; clones' : ''}${e.design ? '; designs' : ''}${e.dialogue ? '; dialogue' : ''}${e.timed ? '; timed lines' : ''}]\n  ${e.why}${e.url ? `\n  ${e.url}` : ''}${e.cmd ? `\n  ODYSSEUS_VOICE_CMD=${JSON.stringify(e.cmd)}` : ''}`);
  console.log('\nInstall nothing without the maker\'s yes. A copied voice needs that person\'s written yes in rights.md (guides/voice.md, "Copy a voice").'); return 0;
}

// ---------- the narration ----------
// HEAR lines of script.txt, each with its speaker ("Ana: words"), and the pause before it from voice-direction.md
export function said(script, direction = '') {
  const pauses = {}; for (const b of direction.split(/^##\s+/m).slice(1)) { const line = b.split('\n')[0].replace(/^\[[^\]]*\]\s*/, '').trim(), p = (b.match(/^Pause before:\s*(\w+)/mi) || [])[1]; if (p) pauses[line] = p.toLowerCase() }
  return script.split(/\r?\n/).flatMap(l => { const h = l.match(/\bHEAR:\s*(.*)$/i); if (!h || !h[1].trim()) return []; const full = h[1].trim(), m = full.match(/^([A-Z][\p{L}' -]{0,30}):\s+(.+)$/u); return [{ who: m ? m[1].trim() : 'default', text: m ? m[2] : full, pause: pauses[full] || 'none' }] });
}
// a rough time per line, only so the clips have slots: 2.6 words a second and the pause before it
export function timeline(lines, wps = 2.6) {
  let t = 0; return lines.map(l => { t += l.pause === 'long' ? 0.6 : l.pause === 'short' ? 0.3 : 0.15; const s = Math.max(1, l.text.split(/\s+/).length / wps), c = { ...l, start: t, end: t + s }; t += s; return c });
}
// the cast: each speaker's voice, from <project>/voices.json, the show's cast in the brain, then the default. A sample to copy is
// refused unless rights.md has that person's yes (lora.mjs consented, the same check as a face)
export function castFor(project, lines, show) {
  const read = f => fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : {}, showFile = show ? path.join(BRAIN, 'voices', show.replace(/[^\w-]/g, '_') + '.json') : null;
  const all = { ...(showFile ? read(showFile) : {}), ...read(path.join(project, 'voices.json')) }, out = {};
  for (const name of new Set(['default', ...lines.map(l => l.who)])) {
    const v = { ...(all[name] || (name === 'default' ? {} : all.default) || {}) };
    if (v.ref) {
      if (!consented(project, name === 'default' ? (v.person || '') : name)) throw Error(`${name === 'default' ? 'The narrator' : name}'s voice is copied from ${v.ref}, but ${path.join(project, 'rights.md')} has no yes for ${name === 'default' ? (v.person || 'them (add "person": "<name>")') : name}. Add a row under People and voices with their name and "yes" (written, signed or email) and what it is for. Nobody's voice is copied without it`);
      v.ref = need(path.resolve(project, v.ref), `${name}'s voice sample`); v.consent = `rights.md, ${name}`;
    }
    out[name] = v;
  }
  if (showFile) { fs.mkdirSync(path.dirname(showFile), { recursive: true }); const keep = read(showFile); for (const [n, v] of Object.entries(out)) if (!keep[n] && (v.voice || v.ref)) keep[n] = { ...v, ref: v.ref ? path.resolve(v.ref) : undefined, consent: undefined }; fs.writeFileSync(showFile, JSON.stringify(keep, null, 1)) }
  return out;
}
function narrate(o) {
  const project = need(o._[0], 'The project folder'), script = fs.readFileSync(need(path.join(project, 'script.txt'), 'script.txt'), 'utf8'), dirf = path.join(project, 'voice-direction.md');
  const lines = said(script, fs.existsSync(dirf) ? fs.readFileSync(dirf, 'utf8') : ''); if (!lines.length) throw Error('script.txt has no HEAR: lines to read');
  const lang = (o.lang || 'en').toLowerCase(), voice = path.join(project, 'voice'), cast = castFor(project, lines, o.show), cues = timeline(lines); fs.mkdirSync(voice, { recursive: true });
  const srt = path.join(voice, `narration.${lang}.srt`); fs.writeFileSync(srt, cues.map((c, i) => `${i + 1}\n${srtTime(c.start)} --> ${srtTime(c.end)}\n${c.text}\n`).join('\n'));
  // dub.mjs's voices.json: one entry per speaker, with the lines that are theirs
  const by = {}; cues.forEach((c, i) => (by[c.who] ||= []).push(i + 1));
  const vj = { default: cast.default || {} }; for (const [n, ls] of Object.entries(by)) if (n !== 'default') vj[n] = { ...cast[n], lines: ls.join(',') };
  for (const v of Object.values(vj)) if (v.ref && !v.consent) throw Error('a copied voice lost its consent'); // castFor sets it
  const vf = path.join(voice, 'voices.json'); fs.writeFileSync(vf, JSON.stringify(vj, null, 1));
  const r = spawnSync(process.execPath, [here('dub.mjs'), 'voice', srt, '--out', path.join(voice, 'clips'), '--voices', vf, '--lang', lang, ...(o.takes ? ['--takes', o.takes] : []), ...(o.only ? ['--only', o.only] : [])], { encoding: 'utf8', maxBuffer: 1 << 26 });
  // dub.mjs judges fit against the rough slots: a narration has no fixed slot, so "too long" is not a fault here
  const out = (r.stdout || '').split('\n').filter(l => !/too long for its|Fix these|Next: node scripts\/dub/.test(l)).join('\n').trim(); if (out) console.log(out);
  if (r.status === 1 || !fs.existsSync(path.join(voice, 'clips', 'takes.json'))) throw Error((r.stderr || r.stdout || 'The voice could not be made').trim().split('\n').pop());
  return stitch({ _: [project] });
}
function stitch(o) {
  const project = need(o._[0], 'The project folder'), voice = path.join(project, 'voice'), clips = path.join(voice, 'clips'), book = JSON.parse(fs.readFileSync(need(path.join(clips, 'takes.json'), 'The voiced lines (run narrate first)'), 'utf8'));
  const dirf = path.join(project, 'voice-direction.md'), lines = said(fs.readFileSync(path.join(project, 'script.txt'), 'utf8'), fs.existsSync(dirf) ? fs.readFileSync(dirf, 'utf8') : ''), gap = Number(o.gap ?? 0.25);
  const files = lines.map((_, i) => path.join(clips, `cue_${String(i + 1).padStart(3, '0')}.wav`)), gone = files.flatMap((f, i) => fs.existsSync(f) ? [] : [i + 1]); if (gone.length) throw Error(`Line ${gone.join(', ')} has no clip yet: run narrate`);
  const stale = lines.flatMap((l, i) => book.lines[i + 1] && book.lines[i + 1].text !== l.text ? [i + 1] : []); if (stale.length) throw Error(`The words of line ${stale.join(', ')} changed after they were voiced: run narrate (only those are made again)`);
  if (!(gap >= 0 && gap <= 3)) throw Error('--gap is seconds between lines, 0 to 3');
  const silence = s => `anullsrc=r=48000:cl=mono,atrim=0:${s.toFixed(3)}`, inputs = [];
  // before each line: a short lead-in for the first, then the pause its direction asks for
  files.forEach((f, i) => { const p = i ? (lines[i].pause === 'long' ? 0.6 : lines[i].pause === 'short' ? 0.35 : gap) : 0.1; inputs.push('-f', 'lavfi', '-i', silence(p), '-i', f) });
  const chain = files.map((_, i) => `[${2 * i + 1}:a]aresample=48000,aformat=channel_layouts=mono,afade=t=in:d=0.012,areverse,afade=t=in:d=0.02,areverse[c${i}]`).join(';') + ';' + files.map((_, i) => `[${2 * i}:a][c${i}]`).join('') + `concat=n=${files.length * 2}:v=0:a=1,apad=pad_dur=0.3,loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000[o]`;
  const out = path.join(voice, 'narration.wav'); ff([...inputs, '-filter_complex', chain, '-map', '[o]', '-c:a', 'pcm_s16le', out], 'The narration');
  console.log(`Wrote ${out}: ${files.length} lines, ${dur(out).toFixed(1)} s, every seam faded so a redone line does not click. Listen to ${path.join(clips, 'review.html')}; another take: dub.mjs pick ${clips} 4=2, then voice.mjs stitch ${project}`); return 0;
}

// ---------- which take is best ----------
// measured, not guessed: length, words a second, level, clipping, long gaps inside the line
export function measure(file, words) {
  const s = dur(file), t = ff(['-i', file, '-af', 'volumedetect,silencedetect=n=-40dB:d=0.45', '-f', 'null', '-'], `Could not hear ${file}`);
  const max = Number((/max_volume: (-?[\d.]+)/.exec(t) || [])[1] ?? -91), mean = Number((/mean_volume: (-?[\d.]+)/.exec(t) || [])[1] ?? -91), gaps = [...t.matchAll(/silence_duration: ([\d.]+)/g)].map(m => +m[1]);
  return { seconds: +s.toFixed(2), wps: s ? +(words / s).toFixed(2) : 0, max, mean, gaps: gaps.length };
}
export function judge(m, want = 2.6) {
  const bad = []; if (m.seconds < 0.15 || m.max < -45) bad.push('silent'); if (m.max > -0.1) bad.push('clips'); if (m.wps && (m.wps > want * 1.45 || m.wps < want * 0.55)) bad.push(m.wps > want ? 'rushed' : 'dragged'); if (m.gaps > 1) bad.push(`${m.gaps} long gaps`);
  return bad;
}
function score(o) {
  const dir = need(o._[0], 'The folder of takes (with takes.json)'), book = JSON.parse(fs.readFileSync(need(path.join(dir, 'takes.json'), 'takes.json'), 'utf8')), want = Number(o['words-per-second'] || 2.6);
  const sc = process.env.ODYSSEUS_VOICE_SCORE_CMD ? JSON.parse(process.env.ODYSSEUS_VOICE_SCORE_CMD) : null, sim = process.env.ODYSSEUS_VOICE_SIM_CMD ? JSON.parse(process.env.ODYSSEUS_VOICE_SIM_CMD) : null;
  if (sim && !o.ref) throw Error('ODYSSEUS_VOICE_SIM_CMD compares to a sample: add --ref sample.wav');
  const num = (cmd, val) => { const r = spawnSync(cmd[0], fill(cmd.slice(1), val), { encoding: 'utf8' }); const n = parseFloat(((r.stdout || '').match(/-?\d+(\.\d+)?/g) || []).pop()); return r.status || Number.isNaN(n) ? null : n };
  const rows = [], changed = [];
  for (const [k, b] of Object.entries(book.lines || {})) {
    const words = b.text.split(/\s+/).length;
    for (const t of b.takes) { const m = measure(path.join(dir, t.file), words); t.measured = m; t.faults = judge(m, want); if (sc) t.mos = num(sc, { audio: path.join(dir, t.file) }); if (sim) t.sim = num(sim, { audio: path.join(dir, t.file), ref: path.resolve(o.ref) }) }
    const best = [...b.takes].sort((x, y) => x.faults.length - y.faults.length || (y.sim ?? 0) - (x.sim ?? 0) || (y.mos ?? 0) - (x.mos ?? 0) || Math.abs(x.measured.wps - want) - Math.abs(y.measured.wps - want))[0];
    if (best.n !== b.pick && o.repick && yes(o.repick)) { fs.copyFileSync(path.join(dir, best.file), path.join(dir, `cue_${String(k).padStart(3, '0')}.wav`)); b.pick = best.n; changed.push(k) }
    rows.push(...b.takes.map(t => `| ${k} | ${t.n}${t.n === b.pick ? ' (used)' : ''} | ${t.measured.seconds} | ${t.measured.wps} | ${t.measured.max} | ${t.mos ?? ''} | ${t.sim ?? ''} | ${t.faults.join(', ') || 'ok'} |`));
  }
  fs.writeFileSync(path.join(dir, 'takes.json'), JSON.stringify(book, null, 1));
  fs.writeFileSync(path.join(dir, 'score.md'), ['# Takes, measured', '', `Pace wanted: about ${want} words a second.${sc ? ' Naturalness from ODYSSEUS_VOICE_SCORE_CMD.' : ''}${sim ? ` Likeness to ${path.basename(o.ref)} from ODYSSEUS_VOICE_SIM_CMD.` : ''} Numbers help; the ear decides.`, '', '| Line | Take | Seconds | Words/s | Peak dB | Natural | Likeness | Faults |', '|---|---|---|---|---|---|---|---|', ...rows, ''].join('\n'));
  const faulty = Object.entries(book.lines || {}).filter(([, b]) => b.takes.find(t => t.n === b.pick)?.faults.length);
  console.log(`Scored ${rows.length} takes: ${path.join(dir, 'score.md')}${changed.length ? `. Now using the best take for line ${changed.join(', ')}` : ''}`);
  if (faulty.length) { console.log('The take used still has faults on line ' + faulty.map(([k, b]) => `${k} (${b.takes.find(t => t.n === b.pick).faults.join(', ')})`).join(', ') + ': make more takes (--takes 3 --only ...)'); return 2 }
  return 0;
}

// ---------- the same line, several models ----------
function compare(o) {
  const line = o._[0]; if (!line) throw Error('Give the line to read: voice.mjs compare "One line of the script"');
  const all = process.env.ODYSSEUS_VOICE_CMDS ? JSON.parse(process.env.ODYSSEUS_VOICE_CMDS) : null; if (!all || !Object.keys(all).length) throw Error('Set ODYSSEUS_VOICE_CMDS to {"name": [command list with {textfile} and {out}], ...} for the models to compare (voice.mjs engines lists them)');
  const dir = o.out || 'compare', words = line.split(/\s+/).length, rows = []; fs.mkdirSync(dir, { recursive: true }); const tf = path.join(dir, 'line.txt'); fs.writeFileSync(tf, line);
  for (const [name, cmd] of Object.entries(all)) {
    const raw = path.join(dir, `${name}.raw`), file = path.join(dir, `${name.replace(/[^\w-]/g, '_')}.wav`), t0 = Date.now(), r = spawnSync(cmd[0], fill(cmd.slice(1), { text: line, textfile: tf, out: raw, lang: 'en', voice: '', ref: '', seconds: '', seed: 1 }), { encoding: 'utf8' }), took = (Date.now() - t0) / 1000;
    if (r.error || r.status || !fs.existsSync(raw)) { rows.push({ name, err: (r.error?.message || r.stderr || 'wrote no file').trim().split('\n').pop() }); continue }
    ff(['-i', raw, '-ar', '48000', '-ac', '1', file], name); fs.rmSync(raw, { force: true }); const m = measure(file, words); rows.push({ name, file: path.basename(file), took, m, faults: judge(m) });
  }
  fs.writeFileSync(path.join(dir, 'compare.html'), `<!doctype html><meta charset="utf-8"><title>Voices compared</title><style>body{font:16px/1.5 system-ui;margin:2rem auto;max-width:900px;padding:0 1rem}td,th{padding:.5rem;border-bottom:1px solid #ddd;text-align:left}table{border-collapse:collapse;width:100%}</style><h1>Voices compared</h1><p>${esc(line)}</p><p>Listen with the eyes shut; pick by ear, then ask the maker.</p><table><tr><th>Model</th><th>Listen</th><th>Made in</th><th>Words/s</th><th>Faults</th></tr>${rows.map(r => r.err ? `<tr><td>${esc(r.name)}</td><td colspan="4">did not run: ${esc(r.err)}</td></tr>` : `<tr><td>${esc(r.name)}</td><td><audio controls src="${esc(r.file)}"></audio></td><td>${r.took.toFixed(1)} s</td><td>${r.m.wps}</td><td>${esc(r.faults.join(', ') || 'none')}</td></tr>`).join('')}</table>`);
  console.log(`${rows.filter(r => !r.err).length} of ${rows.length} models read the line: ${path.join(dir, 'compare.html')}`); return rows.some(r => !r.err) ? 0 : 2;
}

// ---------- directions as a paid tool's tags ----------
// ElevenLabs v3 reads [whispers], [sighs], [excited] ... A tag on every line sounds acted; the budget is one tag per line at most
// and tags on no more than a third of the lines, kept for the lines whose feeling is not plain.
const V3 = { whisper: 'whispers', whispers: 'whispers', curious: 'curious', dry: 'deadpan', deadpan: 'deadpan', warm: 'warmly', urgent: 'urgently', amused: 'amused', excited: 'excited', sad: 'sad', angry: 'angry', tired: 'tired', laugh: 'laughs', laughs: 'laughs', sigh: 'sighs', sighs: 'sighs', serious: 'serious', calm: 'calm', nervous: 'nervous', surprised: 'surprised' };
export function tagLines(text) {
  const blocks = text.split(/^##\s+/m).slice(1).map(b => ({ line: b.split('\n')[0].replace(/^\[[^\]]*\]\s*/, '').trim(), feeling: ((b.match(/^Feeling:\s*(.*)$/mi) || [])[1] || '').trim().toLowerCase(), pause: ((b.match(/^Pause before:\s*(\w+)/mi) || [])[1] || '').toLowerCase(), pace: ((b.match(/^Pace:\s*(\w+)/mi) || [])[1] || '').toLowerCase() }));
  const budget = Math.max(1, Math.floor(blocks.length / 3)), ranked = blocks.map((b, i) => ({ i, tag: V3[b.feeling.split(/[\s,]+/)[0]] })).filter(x => x.tag), keep = new Set(ranked.slice(0, budget).map(x => x.i)), unknown = blocks.filter(b => b.feeling && !/^plain$/.test(b.feeling) && !V3[b.feeling.split(/[\s,]+/)[0]]).map(b => b.feeling);
  return { budget, dropped: ranked.length - keep.size, unknown: [...new Set(unknown)], lines: blocks.map((b, i) => `${b.pause === 'long' ? '... ' : ''}${keep.has(i) ? `[${V3[b.feeling.split(/[\s,]+/)[0]]}] ` : ''}${b.line}${b.pace === 'slow' && !/[.!?…]$/.test(b.line) ? '...' : ''}`) };
}
function tags(o) {
  const f = need(o._[0], 'voice-direction.md (direct.mjs sheet makes it)'), r = tagLines(fs.readFileSync(f, 'utf8')); if (!r.lines.length) throw Error(`No "## [time] line" entries in ${f}`);
  const out = o.out || f.replace(/\.md$/, '.v3.txt'); fs.writeFileSync(out, r.lines.join('\n') + '\n');
  console.log(`Wrote ${out}: ${r.lines.length} lines, at most ${r.budget} tagged${r.dropped ? ` (${r.dropped} more feelings left as plain reads, to keep it from sounding acted)` : ''}.${r.unknown.length ? ` No v3 tag for: ${r.unknown.join(', ')} (left plain).` : ''} Paste it into the paid tool after the maker says which voice and the price.`); return 0;
}

// ---------- who speaks when ----------
export function readRttm(t) { return t.split(/\r?\n/).map(l => l.trim().split(/\s+/)).filter(c => c[0] === 'SPEAKER').map(c => ({ start: +c[3], end: +c[3] + +c[4], speaker: c[7] })) }
export function turns(segs, join = 0.5) {
  const out = []; for (const s of [...segs].sort((a, b) => a.start - b.start)) { const last = out.at(-1); if (last && last.speaker === s.speaker && s.start - last.end <= join) last.end = Math.max(last.end, s.end); else out.push({ ...s }) }
  return out;
}
export function labelWords(words, segs) { return words.map(w => { const mid = (w.start + w.end) / 2, s = segs.find(x => mid >= x.start && mid <= x.end) || segs.reduce((b, x) => Math.min(Math.abs(x.start - mid), Math.abs(x.end - mid)) < Math.min(Math.abs(b.start - mid), Math.abs(b.end - mid)) ? x : b, segs[0]); return { ...w, speaker: s?.speaker } }) }
function speakers(o) {
  const audio = need(o._[0], 'The recording or film'); let rttm = o.rttm;
  if (!rttm) { const cmd = process.env.ODYSSEUS_DIARIZE_CMD ? JSON.parse(process.env.ODYSSEUS_DIARIZE_CMD) : null; if (!cmd) throw Error('Give --rttm from a diarizer, or set ODYSSEUS_DIARIZE_CMD to one with {audio} and {out} (guides/voice.md, "Who speaks when": sherpa-onnx, speech.cpp, NeMo, FunASR)'); rttm = audio + '.rttm'; const r = spawnSync(cmd[0], fill(cmd.slice(1), { audio: path.resolve(audio), out: path.resolve(rttm) }), { encoding: 'utf8' }); if (r.error || r.status || !fs.existsSync(rttm)) throw Error(`The diarizer did not run: ${(r.error?.message || r.stderr || 'no RTTM written').trim().split('\n').pop()}`) }
  const segs = readRttm(fs.readFileSync(need(rttm, '--rttm'), 'utf8')); if (!segs.length) throw Error(`${rttm} has no SPEAKER lines`);
  const T = turns(segs), talk = {}; for (const s of T) talk[s.speaker] = +((talk[s.speaker] || 0) + s.end - s.start).toFixed(2);
  let words; if (o.words) { const j = JSON.parse(fs.readFileSync(need(o.words, '--words'), 'utf8')), list = (Array.isArray(j) ? j : j.words || []).map(w => ({ word: w.word ?? w.text ?? w.w, start: +w.start, end: +w.end })); words = labelWords(list, segs) }
  const out = o.out || audio + '.speakers.json'; fs.writeFileSync(out, JSON.stringify({ speakers: talk, turns: T, ...(words ? { words } : {}) }, null, 1));
  console.log(`${Object.keys(talk).length} speakers, ${T.length} turns: ${Object.entries(talk).map(([k, v]) => `${k} ${v} s`).join(', ')}. Wrote ${out}. Name them by listening (SPEAKER_00 is not a name), then cut and crop on the turns (clips.mjs).`); return 0;
}

function test() {
  const ok = (c, t) => { if (!c) throw Error('FAIL ' + t) };
  const L = said('[0:00] SEE: sea\nHEAR: The ship left.\nHEAR: Ana: Wait for me!\nHEAR:   \n', '## [0:00] Ana: Wait for me!\nPause before: long\n'); ok(L.length === 2 && L[1].who === 'Ana' && L[1].text === 'Wait for me!' && L[1].pause === 'long' && L[0].who === 'default', 'lines, speakers and pauses read');
  const T = timeline(L); ok(T[0].start > 0 && T[1].start >= T[0].end + 0.6 - 1e-9, 'slots leave the pause');
  ok(pickEngines({ clone: 'yes', python: 'no' }).every(e => e.clone && !e.python) && pickEngines({ clone: 'yes', python: 'no' }).length >= 2, 'engines: cloning without Python');
  ok(pickEngines({ lang: 'ar' }).some(e => e.id === 'tts-arabic') && pickEngines({ dialogue: 'yes' }).every(e => e.dialogue), 'engines: by language and dialogue');
  ok(judge({ seconds: 2, wps: 2.5, max: -3, gaps: 0 }).length === 0 && judge({ seconds: 2, wps: 5, max: 0, gaps: 2 }).join() === 'clips,rushed,2 long gaps' && judge({ seconds: 0.1, wps: 0, max: -60, gaps: 0 })[0] === 'silent', 'takes judged');
  const g = tagLines('## [0:01] One.\nFeeling: warm\n## [0:02] Two.\nFeeling: urgent\n## [0:03] Three.\nFeeling: plain\nPause before: long\n## [0:04] Four.\nFeeling: grumpy\n## [0:05] Five.\nFeeling: dry\n## [0:06] Six\nPace: slow\n');
  ok(g.budget === 2 && g.lines[0] === '[warmly] One.' && g.lines[1] === '[urgently] Two.' && g.lines[4] === 'Five.' && g.dropped === 1 && g.lines[2] === '... Three.' && g.unknown.includes('grumpy') && g.lines[5] === 'Six...', 'tags within the budget');
  const S = readRttm('SPEAKER a 1 0.00 2.00 <NA> <NA> S0 <NA> <NA>\nSPEAKER a 1 2.30 1.00 <NA> <NA> S0 <NA> <NA>\nSPEAKER a 1 3.40 2.00 <NA> <NA> S1 <NA> <NA>\n'), U = turns(S);
  ok(S.length === 3 && U.length === 2 && U[0].end === 3.3 && U[1].speaker === 'S1', 'turns joined across a short gap');
  ok(labelWords([{ word: 'hi', start: 0.2, end: 0.4 }, { word: 'yo', start: 3.6, end: 3.8 }], S).map(w => w.speaker).join() === 'S0,S1', 'words labelled by speaker');
  console.log('voice self-test: ok'); return 0;
}

if (process.argv[1] && ((a, b) => { try { return fs.realpathSync(path.resolve(a)) === fs.realpathSync(b) } catch { return path.resolve(a) === b } })(process.argv[1], fileURLToPath(import.meta.url))) {
  const [cmd, ...rest] = process.argv.slice(2), run = { engines, narrate, stitch, score, compare, tags, speakers, test }[cmd];
  if (!run) { console.log(fs.readFileSync(new URL(import.meta.url), 'utf8').split('\n').filter(l => l.startsWith('//   node')).map(l => l.slice(5)).join('\n')); process.exit(cmd ? 1 : 0) }
  process.exitCode = run(opts(rest, cmd));
}
