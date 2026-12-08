#!/usr/bin/env node
// The transcript diff: what the delivered file actually says, against what the script says it should. A dropped line, a word the
// voice got wrong, a name said wrong or a caption that does not match is found here, by listening, not by trusting.
//   node scripts/transcript.mjs film.mp4 script.txt [--whisper <whisper-cli.exe>] [--model <ggml-*.bin>] [--max 8] [--names say.md]
//       transcribes the film with whisper.cpp (free, local), aligns the words to the script's HEAR lines, and refuses (exit 2) when
//       more than --max percent of the words differ, when a whole line is missing, or when a name from say.md is not heard.
//       Writes film.mp4.transcript.json (the words heard, with times) and prints the differences with timecodes.
// whisper-cli: --whisper, else $ODYSSEUS_WHISPER, else $HYPERFRAMES_WHISPER_PATH, else whisper-cli on the PATH. The model: --model, else the
// largest ggml-*.bin in ~/.cache/hyperframes/whisper/models or beside the binary. Without either it says what to install, and exits 1 (ask the maker).
import './oops.js'; // plain-English errors
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const argv = process.argv.slice(2), o = {}, pos = [];
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) o[argv[i].slice(2)] = argv[i + 1] === undefined || argv[i + 1].startsWith('--') ? true : argv[++i]; else pos.push(argv[i]);
const [film, script] = pos; if (!film || !script || !fs.existsSync(film) || !fs.existsSync(script)) { console.log('node scripts/transcript.mjs film.mp4 script.txt [--whisper exe] [--model ggml.bin] [--max 8] [--names say.md]'); process.exit(1); }
const has = c => spawnSync(process.platform === 'win32' ? 'where' : 'which', [c], { encoding: 'utf8' }).status === 0;
const whisper = (o.whisper && o.whisper !== true && o.whisper) || process.env.ODYSSEUS_WHISPER || process.env.HYPERFRAMES_WHISPER_PATH || (has('whisper-cli') ? 'whisper-cli' : null);
if (!whisper || (whisper !== 'whisper-cli' && !fs.existsSync(whisper))) { console.error('No whisper.cpp here. Free and local: build or download whisper.cpp (github.com/ggml-org/whisper.cpp), then --whisper <path to whisper-cli> or set ODYSSEUS_WHISPER. Ask the maker before installing anything.'); process.exit(1); }
const modelDirs = [path.join(os.homedir(), '.cache', 'hyperframes', 'whisper', 'models'), path.dirname(whisper), path.join(path.dirname(whisper), 'models')];
const model = o.model && o.model !== true ? String(o.model) : modelDirs.filter(fs.existsSync).flatMap(dd => fs.readdirSync(dd).filter(f => /^ggml-.*\.bin$/.test(f)).map(f => path.join(dd, f))).sort((a, b) => fs.statSync(b).size - fs.statSync(a).size)[0];
if (!model || !fs.existsSync(model)) { console.error('No whisper model (ggml-*.bin) found. Download one (ggml-small.en.bin is 466 MB, free) into ~/.cache/hyperframes/whisper/models or give --model. Ask the maker before downloading.'); process.exit(1); }

// 1. the sound, 16 kHz mono, then whisper with word timestamps
const wav = film + '.transcript.wav';
const fx = spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', film, '-vn', '-ac', '1', '-ar', '16000', wav]); if (fx.status) { console.error('ffmpeg could not read the sound of ' + film); process.exit(1); }
const w = spawnSync(whisper, ['-m', model, '-f', wav, '-ml', '1', '-sow', '-oj', '-of', film + '.transcript', '-np'], { encoding: 'utf8', timeout: 900000 });
fs.rmSync(wav, { force: true });
const jf = film + '.transcript.json'; if (w.status || !fs.existsSync(jf)) { console.error('whisper did not finish: ' + ((w.stderr || w.stdout || '').trim().slice(-300))); process.exit(1); }
const J = JSON.parse(fs.readFileSync(jf, 'utf8')), toS = t => { const m = String(t).match(/(\d+):(\d\d):(\d\d)[.,](\d+)/); return m ? +m[1] * 3600 + +m[2] * 60 + +m[3] + +('0.' + m[4]) : 0; };
const heard = (J.transcription || []).map(x => ({ w: x.text.trim(), t: toS(x.timestamps && x.timestamps.from) })).filter(x => /\w/.test(x.w));
const norm = s => s.toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
const H = heard.flatMap(x => norm(x.w).map(w => ({ w, t: x.t })));
// 2. the script's spoken lines
const lines = fs.readFileSync(script, 'utf8').split(/\r?\n/).map(l => (l.match(/\bHEAR:\s*(.*)$/i) || [])[1]).filter(Boolean).map(s => s.replace(/\[YOU:[^\]]*\]/g, '').trim()).filter(Boolean);
const S = lines.flatMap((l, i) => norm(l).map(w => ({ w, line: i })));
if (!S.length) { console.error('No HEAR: lines in ' + script); process.exit(1); }
// 3. align (longest common subsequence on words), then what the script has that was never heard, and what was heard instead
const n = S.length, m = H.length, L = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = S[i].w === H[j].w ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
const missed = [], extra = []; let i = 0, j = 0;
while (i < n && j < m) { if (S[i].w === H[j].w) { S[i].t = H[j].t; i++; j++; } else if (L[i + 1][j] >= L[i][j + 1]) missed.push(S[i++]); else extra.push(H[j++]); }
while (i < n) missed.push(S[i++]); while (j < m) extra.push(H[j++]);
const pct = Math.round(100 * missed.length / n), P = [];
const byLine = lines.map((_, li) => ({ total: S.filter(x => x.line === li).length, missed: missed.filter(x => x.line === li).length }));
byLine.forEach((b, li) => { if (b.total >= 3 && b.missed === b.total) P.push(`line ${li + 1} never heard: "${lines[li].slice(0, 70)}"`); });
if (pct > +(o.max || 8)) P.push(`${pct}% of the script's words were not heard as written (${missed.length} of ${n}); over ${o.max || 8}%. Missed, with where the voice was: ${missed.slice(0, 15).map(x => x.w).join(', ')}`);
// 4. names: every name in say.md must be heard somewhere (as spelled, or as its spelled-out sound)
const sayFile = o.names && o.names !== true ? String(o.names) : path.join(path.dirname(script), 'say.md');
if (fs.existsSync(sayFile)) { const names = [...fs.readFileSync(sayFile, 'utf8').matchAll(/^\s*[-*]?\s*\**([A-Z][\w'-]+(?: [A-Z][\w'-]+)*)\**\s*[:|]/gm)].map(x => x[1]); const heardText = H.map(x => x.w).join(' '); for (const nm of names) { const ws = norm(nm); if (ws.length && !ws.every(x => heardText.includes(x))) P.push(`name not heard as spelled: ${nm} (said wrong, or its say.md line is missing the sound)`); } }
const res = { file: path.resolve(film), words: H.length, scriptWords: n, missed: missed.length, pct, extra: extra.slice(0, 40), ran: new Date().toISOString() };
fs.writeFileSync(jf, JSON.stringify({ ...J, odysseus: res }, null, 1));
for (const p of P) console.log('REFUSED ' + p);
const lastT = x => x.t !== undefined ? x.t.toFixed(1) + ' s' : '?';
console.log(`Transcript: ${H.length} words heard, ${n} in the script, ${missed.length} not heard as written (${pct}%)${extra.length ? `; heard but not in the script: ${extra.slice(0, 12).map(x => x.w + ' at ' + x.t.toFixed(1)).join(', ')}` : ''}. Written: ${jf}`);
process.exit(P.length ? 2 : 0);
