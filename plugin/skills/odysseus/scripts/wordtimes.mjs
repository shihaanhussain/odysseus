#!/usr/bin/env node
// When each word is really said. whisper.cpp hears the voice (free, local), its times are corrected against the pauses in the sound
// itself, and the script's own words take them. Everything that is timed to a voice reads this: the shot plan, the captions, the
// caption check. Before this, captions were spread by letter count and drifted up to 6 seconds on a nine-minute voice (audit G5).
//   node scripts/wordtimes.mjs voice.wav [script.txt] [--out words.json] [--whisper exe] [--model ggml.bin]
//   node scripts/wordtimes.mjs test
// words.json: { seconds, heard, words: [{ word, start, end, line, para, heard }] }
// Measured 22 Dec 2026 on a 536 s computer voice whose true word times are known (1,252 words): the old letter share was over 0.3 s off
// on 97 % of captions; whisper's plain word times on 42 %; its fine times (-dtw) set against the pauses on 1 word (0.1 %).
import './oops.js'; // plain-English errors
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { align, norm } from './lyrics.mjs';

const sha = f => createHash('sha1').update(fs.readFileSync(f)).digest('hex');
const has = c => spawnSync(process.platform === 'win32' ? 'where' : 'which', [c], { encoding: 'utf8' }).status === 0;
export const NO_WHISPER = 'No whisper.cpp here, so the words cannot be timed to the voice. It is free and local: github.com/ggml-org/whisper.cpp, then set ODYSSEUS_WHISPER to whisper-cli. Ask the maker before installing anything.';
// the program and a model. The small models time words best and are the quickest: base first. One ending in .en hears English only.
export function ears({ whisper, model, foreign } = {}) {
  const w = whisper || process.env.ODYSSEUS_WHISPER || process.env.HYPERFRAMES_WHISPER_PATH || (has('whisper-cli') ? 'whisper-cli' : null);
  if (!w || (w !== 'whisper-cli' && !fs.existsSync(w))) return { why: NO_WHISPER };
  if (model) return fs.existsSync(model) ? { whisper: w, model } : { why: 'No whisper model at ' + model };
  const dirs = [path.join(os.homedir(), '.cache', 'hyperframes', 'whisper', 'models'), path.dirname(w), path.join(path.dirname(w), 'models')];
  const all = dirs.filter(d => fs.existsSync(d)).flatMap(d => fs.readdirSync(d).filter(f => /^ggml-(tiny|base|small|medium|large).*\.bin$/.test(f)).map(f => path.join(d, f)));
  const rank = f => { const n = path.basename(f); return ['base', 'small', 'medium', 'large', 'tiny'].findIndex(k => n.includes(k)) + (/\.en\b/.test(n) ? 0 : .5) }; // whole numbers are the English ones
  const pick = all.filter(f => !foreign || !/\.en\b/.test(path.basename(f))).sort((a, b) => rank(a) - rank(b))[0];
  return pick ? { whisper: w, model: pick } : { why: foreign && all.length ? 'This script is not in English and only English whisper models are here: download ggml-small.bin into ~/.cache/hyperframes/whisper/models. Ask the maker before downloading.' : 'No whisper model (ggml-base.en.bin, 142 MB, free): download it into ~/.cache/hyperframes/whisper/models or give --model. Ask the maker before downloading.' };
}
// the pauses in a sound: [start, end] of every stretch of 0.12 s or more well under the voice (over a music bed: near the bed's own level)
export function pauses(file) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-vn', '-ac', '1', '-ar', '8000', '-f', 's16le', '-'], { maxBuffer: 1 << 30 });
  if (r.error || r.status || !r.stdout?.length) throw Error('ffmpeg could not read the sound of ' + file);
  const E = []; for (let i = 0; i + 160 <= r.stdout.length; i += 160) { let s = 0; for (let k = 0; k < 160; k += 2) { const v = r.stdout.readInt16LE(i + k) / 32768; s += v * v } E.push(10 * Math.log10(s / 80 + 1e-10)) }
  const o = [...E].sort((a, b) => a - b), at = p => o[Math.min(o.length - 1, Math.floor(o.length * p))], th = Math.max(at(.9) - 30, Math.min(at(.05) + 6, at(.9) - 8));
  const P = []; let s = -1; E.forEach((x, i) => { if (x < th) { if (s < 0) s = i } else { if (s >= 0 && i - s >= 12) P.push([s / 100, i / 100]); s = -1 } }); if (s >= 0) P.push([s / 100, E.length / 100]);
  return { P, seconds: E.length / 100 };
}
// whisper's fine times come a little after the word starts, by an amount that differs per model: it is measured on this very sound,
// from the words that follow a pause (their true start is the end of the pause), taken off every word, and a word after a pause starts there
export function settle(H, P) {
  const d = P.map(p => { const w = H.find(x => x.s > p[1] - .05); return w && w.s < p[1] + .7 ? w.s - p[1] : null }).filter(x => x !== null).sort((a, b) => a - b);
  const late = d.length >= 5 ? d[d.length >> 1] : .13;
  let last = 0; for (const x of H) { const t = x.s - late, p = P.find(p => t > p[0] + .04 && t < p[1] + .12 && p[1] - t < 1.2); x.s = +Math.max(last, p ? p[1] : Math.max(0, t)).toFixed(3); last = x.s }
  H.forEach((x, i) => { const n = H[i + 1] ? H[i + 1].s : x.s + .6, p = P.find(p => p[0] > x.s + .05 && p[0] < n); x.e = +Math.max(x.s + .05, Math.min(p ? p[0] : n, x.s + 1.5)).toFixed(3) });
  return H;
}
// the words heard in a sound or film, with their times; kept beside the file (<file>.heard.json) and read again while the file is the same
export function hear(file, o = {}) {
  const kept = file + '.heard.json', id = sha(file); try { const k = JSON.parse(fs.readFileSync(kept, 'utf8')); if (k.sha1 === id && (!o.model || k.model === path.basename(o.model))) return k } catch { }
  const E = ears(o); if (E.why) return { why: E.why };
  const base = path.join(os.tmpdir(), `ody-hear-${process.pid}-${Date.now()}`), wav = base + '.wav', name = path.basename(E.model).replace(/^ggml-|\.bin$|-q\d.*(?=\.bin$)/g, ''), preset = name.replace(/-q\d.*$/, '').replace(/-/g, '.');
  const f = spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', file, '-vn', '-ac', '1', '-ar', '16000', wav], { encoding: 'utf8' }); if (f.error || f.status) throw Error('ffmpeg could not read the sound of ' + file);
  const secs = (fs.statSync(wav).size - 44) / 32000, limit = Math.round(Math.max(300, secs * 6)) * 1000, listen = fine => spawnSync(E.whisper, ['-m', E.model, '-f', wav, ...(/\.en$/.test(name) ? [] : ['-l', 'auto']), ...(fine ? ['-dtw', preset, '-nfa'] : []), '-ojf', '-of', base, '-np'], { encoding: 'utf8', timeout: limit, maxBuffer: 1 << 28 });
  let r = listen(true), fine = !r.status && fs.existsSync(base + '.json'); if (!fine && r.error?.code !== 'ETIMEDOUT') r = listen(false); // an older whisper.cpp has no -dtw
  const out = fs.existsSync(base + '.json') ? fs.readFileSync(base + '.json', 'utf8') : ''; for (const x of [wav, base + '.json']) fs.rmSync(x, { force: true });
  if (!out) return { why: `whisper did not finish listening to ${path.basename(file)}: ${r.error?.code === 'ETIMEDOUT' ? `stopped after ${Math.round(limit / 60000)} minutes` : (r.stderr || '').trim().split('\n').pop().slice(0, 160)}` };
  const H = []; for (const s of JSON.parse(out).transcription || []) for (const t of s.tokens || []) {
    if (/^\[_/.test(t.text) || !t.text) continue; const at = fine && t.t_dtw >= 0 ? t.t_dtw / 100 : (t.offsets?.from ?? 0) / 1000 + .13;
    if (/^\s/.test(t.text) || !H.length) H.push({ w: t.text.trim(), s: at }); else H.at(-1).w += t.text }
  const { P, seconds } = pauses(file), words = settle(H.map(x => ({ w: norm(x.w), s: x.s })).filter(x => x.w), P);
  const k = { sha1: id, model: path.basename(E.model), timing: fine ? 'fine' : 'rough', seconds, pauses: P, words }; fs.writeFileSync(kept, JSON.stringify(k)); return k;
}
// the script's own words on the times they were heard. A blank line in the script starts a new paragraph (the sound turns there).
export function scriptLines(text) {
  const out = []; let para = 0, gap = false; const said = /\bHEAR:/i.test(text);
  for (const raw of text.replace(/\r/g, '').split('\n')) { let l = raw.trim(); if (!l || /^#/.test(l)) { gap = out.length > 0; continue }
    if (said) { l = ((l.match(/\bHEAR:\s*(.*)$/i) || [])[1] || '').replace(/\s+(?:SEE|SHOT|TEXT|SOUND|CUT|WHO|AT):.*$/i, '').trim(); if (/^none\.?$/i.test(l)) l = '' }
    l = l.replace(/\[[^\]]*\]/g, ' ').replace(/\*/g, '').trim(); if (!l) continue; if (gap) { para++; gap = false } for (const s of l.split(/(?<=[.!?…]["”’)]?)\s+/)) if (norm(s)) out.push({ text: s, para }) }
  return out;
}
export function timeWords(lines, H, seconds, P = []) {
  const L = align(lines.map(l => l.text), H.map(h => ({ ...h }))), heard = L.filter(x => x.heard).length / (L.length || 1);
  // a line that starts with a word heard as something else starts where the pause before it ends
  L.forEach((x, i) => { if (x.heard || !i || L[i - 1].line === x.line) return; const n = L.find((y, k) => k > i && y.heard), a = L.findLast((y, k) => k < i && y.heard)?.s ?? 0, p = P.filter(p => p[0] > a && p[1] <= (n ? n.s : seconds) + .02).sort((u, v) => (v[1] - v[0]) - (u[1] - u[0]))[0]; if (p) x.s = p[1] });
  let last = 0; const words = L.map((x, i) => { const start = Math.max(last, x.s); last = start; return { word: x.word, start: +start.toFixed(3), end: 0, line: x.line, para: lines[x.line].para, heard: !!x.heard } });
  words.forEach((w, i) => { const n = words[i + 1]?.start ?? seconds; w.end = +Math.max(w.start + .05, Math.min(n, L[i].heard ? Math.max(L[i].e, w.start + .1) : n)).toFixed(3) });
  return { seconds, heard: +heard.toFixed(3), words };
}
// voice and script to timed words, or why not
export function wordTimes(voice, text, o = {}) {
  const lines = scriptLines(text); if (!lines.length) return { why: 'The script has no spoken words.' };
  const letters = text.replace(/[^\p{L}]/gu, ''), H = hear(voice, { ...o, foreign: letters.replace(/[^\p{Script=Latin}]/gu, '').length < letters.length / 2 }); if (H.why) return H;
  const W = timeWords(lines, H.words, H.seconds, H.pauses);
  if (W.heard < .7) return { why: `Only ${Math.round(W.heard * 100)} % of the script's words were heard in ${path.basename(voice)}: the voice reads another script, or whisper's model (${H.model}) does not know its language. Give the script this take was made from.` };
  return { ...W, timing: H.timing, voice: H.sha1 };
}
const st = x => { const ms = Math.round(x * 1000), p = (n, k = 2) => String(n).padStart(k, '0'); return `${p(ms / 3600000 | 0)}:${p(ms / 60000 % 60 | 0)}:${p(ms / 1000 % 60 | 0)},${p(ms % 1000, 3)}` };
export const wordSrt = W => W.map((w, i) => `${i + 1}\n${st(w.start)} --> ${st(Math.max(w.end, w.start + .04))}\n${w.word}\n`).join('\n'); // one word a caption: captions.mjs groups them

function selfTest() {
  const fail = [], ok = (c, m) => { if (!c) fail.push(m) }, d = fs.mkdtempSync(path.join(os.tmpdir(), 'wordtimes test '));
  try {
    // a voice of nine tones with pauses: words after a pause are put at its end, whatever constant lateness the recogniser has
    const starts = [.5, 2, 3.4, 5.1, 6.6, 8.2, 9.9], f = path.join(d, 'v.wav'), on = starts.map(s => `between(t,${s},${s + .9})`).join('+');
    spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', `aevalsrc='0.3*sin(2*PI*220*t)*(${on})':s=16000:d=11.5`, f]);
    const { P } = pauses(f); ok(P.length === 8, 'the pauses are found: ' + JSON.stringify(P));
    const late = starts.flatMap((s, i) => [{ w: 'a' + i, s: s + .24 }, { w: 'b' + i, s: s + .5 + .24 }]), S = settle(late, P);
    ok(starts.every((s, i) => Math.abs(S[2 * i].s - s) < .03 && Math.abs(S[2 * i + 1].s - s - .5) < .03), 'a recogniser that is 0.24 s late is set right from the pauses: ' + S.map(x => x.s).join(' '));
    ok(S.every((x, i) => !S[i + 1] || x.e <= S[i + 1].s + .001), 'no word runs into the next');
    // script words: misheard words take the time between their neighbours, screen directions are not spoken, a blank line turns the paragraph
    const L = scriptLines('SEE: the nose HEAR: The nose drops. It drops twelve degrees.\n\n# note\nSEE: x HEAR: none\nHEAR: Then it *lands*. SOUND: tyres\n');
    ok(L.length === 3 && L[2].para === 1 && L[2].text === 'Then it lands.' && L[0].para === 0, 'the spoken words only, with their paragraphs: ' + JSON.stringify(L));
    const W = timeWords(L, [['the', 0], ['nose', .3], ['drops', .7], ['it', 1.5], ['drops', 1.8], ['12', 2.2], ['degrees', 2.7], ['then', 4], ['it', 4.2], ['lands', 4.5]].map(([w, s]) => ({ w, s, e: s + .25 })), 5);
    const tw = W.words.find(w => w.word === 'twelve'); ok(tw && !tw.heard && tw.start > 1.8 && tw.start < 2.7, 'a number heard as digits sits between its neighbours: ' + JSON.stringify(tw)); ok(W.heard === .9, 'the share heard is said: ' + W.heard);
    const U = timeWords(scriptLines('It holds.\nEase it down.'), [['it', 0], ['holds', .3], ['e', 2.1], ['it', 2.4], ['down', 2.6]].map(([w, s]) => ({ w, s, e: s + .2 })), 3, [[.6, 2.1]]).words[2]; ok(U.word === 'Ease' && U.start === 2.1, 'a line whose first word was misheard starts at the end of the pause before it: ' + JSON.stringify(U));
    ok(norm('Привет') && norm('été') && scriptLines('नमस्ते दुनिया').length === 1, 'words in any script are words');
    const none = wordTimes(f, 'Hello there.', { whisper: path.join(d, 'none') }); ok(/Ask the maker/.test(none.why), 'no whisper: said, never a guess: ' + none.why);
  } finally { fs.rmSync(d, { recursive: true, force: true }) }
  if (fail.length) { console.log('wordtimes self-test: FAILED\n' + fail.join('\n')); process.exit(2) } console.log('wordtimes self-test: ok (pauses found, a late recogniser set right, unheard words between neighbours, only spoken words)');
}
const MAIN = (() => { try { return fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url)) } catch { return false } })();
if (MAIN) {
  const v = process.argv.slice(2), a = {}, pos = []; for (let i = 0; i < v.length; i++) v[i].startsWith('--') ? a[v[i].slice(2)] = v[++i] : pos.push(v[i]);
  if (pos[0] === 'test') selfTest();
  else if (!pos[0] || !fs.existsSync(pos[0])) { console.error('node scripts/wordtimes.mjs voice.wav [script.txt] [--out words.json] | test'); process.exit(1) }
  else { const W = pos[1] ? wordTimes(pos[0], fs.readFileSync(pos[1], 'utf8'), a) : hear(pos[0], a); if (W.why) { console.error(W.why); process.exit(1) }
    const out = a.out || path.join(path.dirname(pos[0]), 'words.json'); if (pos[1]) fs.writeFileSync(out, JSON.stringify(W, null, 1)); console.log(`${W.words.length} words timed${pos[1] ? `, ${Math.round(W.heard * 100)} % heard as written. Written: ${out}` : ''}`) }
}
