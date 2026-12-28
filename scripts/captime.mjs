#!/usr/bin/env node
// Captions land on the words, measured: each caption's start in the .ass or .srt is compared with when its first word is actually
// heard (wordtimes.mjs: whisper.cpp's fine times set against the pauses in the sound). A caption that leads or lags its word by more than --max
// seconds is refused: the viewer reads one thing and hears another.
//   node scripts/captime.mjs captions.ass|.srt film.mp4 [--max 0.3] [--whisper exe] [--model ggml.bin] [--out captions.captime.json]
//       listens to the film (free, local; kept in film.mp4.heard.json), or with no whisper here reads a film.mp4.transcript.json newer than the film;
//       words are lined up over the whole film, so a caption that starts with a number ("1969" heard for "nineteen sixty nine") is held
//       between the words around it. Before 22 Dec it used whisper's plain word times, which are 0.3 s or more off on 4 words in 10.
//   node scripts/captime.mjs test
//       exit 2 on any caption off by more than --max, or a caption whose words are never heard; exit 1 when there is no whisper.
import './oops.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { align, norm } from './lyrics.mjs';
import { hear, timeWords, scriptLines, wordSrt } from './wordtimes.mjs';

if (process.argv[2] === 'test') selfTest();
// nine minutes of a voice at an uneven pace, one word in twenty heard as something else. The captions the skill makes land; the ones it
// used to make (each line's share of the letters) and the same captions 0.45 s late are refused.
function selfTest() {
  const fail = [], ok = (c, m) => { if (!c) fail.push(m) }, d = fs.mkdtempSync(path.join(os.tmpdir(), 'captime test '));
  try {
    const pick = 'the bridge falls slowly because every bolt carries wind and rain while engineers listen for one small crack nobody hears'.split(' '), text = Array.from({ length: 150 }, (_, i) => Array.from({ length: 6 + (i * 5) % 9 }, (_, k) => pick[(i * 7 + k * 3 + (i % 5) * k) % pick.length]).join(' ') + '.').join('\n'), L = scriptLines(text), H = []; let t = .2, n = 0;
    L.forEach((l, i) => { t += i % 6 ? .35 : 1.1; for (const w of l.text.replace('.', '').split(' ')) { const len = (.2 + w.length * .03) * (1 + .55 * Math.sin(i / 14)); H.push({ w: ++n % 20 ? w : 'zz' + n, s: +t.toFixed(3), e: +(t + len - .02).toFixed(3) }); t += len } });
    const film = path.join(d, 'film.wav'); spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'sine=f=200:d=2:r=8000', film]); fs.writeFileSync(film + '.transcript.json', JSON.stringify({ transcription: H.map(h => ({ text: ' ' + h.w, offsets: { from: h.s * 1000, to: h.e * 1000 } })) }));
    const W = timeWords(L, H, t).words, me = fileURLToPath(import.meta.url), caps = path.join(path.dirname(me), 'captions.mjs'), run = (s, ...a) => { const r = spawnSync(process.execPath, [s, ...a], { encoding: 'utf8' }); return { s: r.status, o: r.stdout + r.stderr } }, look = f => run(me, f, film, '--whisper', path.join(d, 'none'));
    ok(t > 400, 'a long film: ' + t.toFixed(0) + ' s'); const late = W.map(w => ({ ...w, start: w.start + .45, end: w.end + .45 })), chars = L.reduce((s, l) => s + l.text.length + 4, 0); let q = .15; const old = L.map((l, i) => { const a = q; q += t * (l.text.length + 4) / chars; return { word: l.text, start: a, end: q - .05 } });
    for (const [name, words, want] of [['made', W, 0], ['late', late, 2]]) { fs.writeFileSync(path.join(d, name + '.srt'), wordSrt(words)); run(caps, path.join(d, name + '.srt'), path.join(d, name), '--style', 'doc', '--shape', '16:9'); const r = look(path.join(d, name + '.ass')); ok(r.s === want, `captions ${name}: exit ${r.s}, wanted ${want}: ${r.o.trim().split('\n').pop()}`) }
    fs.writeFileSync(path.join(d, 'old.srt'), wordSrt(old)); const r = look(path.join(d, 'old.srt')); ok(r.s === 2, 'the old letter-share captions are refused: ' + r.o.trim().split('\n').pop());
  } finally { fs.rmSync(d, { recursive: true, force: true }) }
  if (fail.length) { console.log('captime self-test: FAILED\n' + fail.join('\n')); process.exit(2) } console.log('captime self-test: ok (nine minutes within 0.3 s, letter-share and late captions refused)'); process.exit(0);
}
const argv = process.argv.slice(2), o = {}, pos = [];
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) o[argv[i].slice(2)] = argv[i + 1] === undefined || argv[i + 1].startsWith('--') ? true : argv[++i]; else pos.push(argv[i]);
const [caps, film] = pos; if (!caps || !film || !fs.existsSync(caps) || !fs.existsSync(film)) { console.log('node scripts/captime.mjs captions.ass|.srt film.mp4 [--max 0.3]'); process.exit(1); }
// the captions: start time and text
const hms = s => { const m = s.trim().match(/(\d+):(\d+):(\d+)[.,](\d+)/); return +m[1] * 3600 + +m[2] * 60 + +m[3] + +m[4] / (m[4].length === 2 ? 100 : 1000); };
const clean = s => s.replace(/\{[^}]*\}/g, ' ').replace(/\\N/g, ' ').replace(/<[^>]+>/g, ' ');
const tok = s => clean(s).split(/\s+/).filter(w => norm(w)); // the way the hearing splits them: "sign-in" is one word
const C = [];
const text = fs.readFileSync(caps, 'utf8');
if (/\.ass$/i.test(caps)) for (const l of text.split(/\r?\n/)) { const m = l.match(/^Dialogue:\s*\d+,([^,]+),([^,]+),[^,]*,[^,]*,\d+,\d+,\d+,[^,]*,(.*)$/); if (m && tok(m[3]).length && C.at(-1)?.words.join(' ') !== tok(m[3]).join(' ')) C.push({ start: hms(m[1]), end: hms(m[2]), words: tok(m[3]) }); } // karaoke writes a caption once per word: the first is its start
else for (const block of text.split(/\r?\n\r?\n/)) { const m = block.match(/(\d+:\d+:\d+[.,]\d+)\s*-->\s*(\d+:\d+:\d+[.,]\d+)\s*\r?\n([\s\S]*)/); if (m && tok(m[3]).length) C.push({ start: hms(m[1]), end: hms(m[2]), words: tok(m[3]) }); }
if (!C.length) { console.error('No captions with words in ' + caps); process.exit(1); }
// the words heard, with times: listen now (or read what was heard in this very file), else an earlier transcript of it
const jf = film + '.transcript.json', H = hear(film, { ...(o.whisper ? { whisper: String(o.whisper) } : {}), ...(o.model ? { model: String(o.model) } : {}), foreign: !/[a-z]/i.test(C.map(c => c.words.join('')).join('')) });
let heard = H.words;
if (H.why) { if (!fs.existsSync(jf) || fs.statSync(jf).mtimeMs < fs.statSync(film).mtimeMs) { console.error(H.why); process.exit(1); }
  heard = (JSON.parse(fs.readFileSync(jf, 'utf8')).transcription || []).map(s => ({ s: (s.offsets ? s.offsets.from : 0) / 1000, w: norm(String(s.text)) })).filter(x => x.w).map((x, i, a) => ({ ...x, e: Math.min(x.s + 0.4, a[i + 1] ? a[i + 1].s : Infinity) })); }
const max = +(o.max || 0.3), fmt = t => `${Math.floor(t / 60)}:${String((t % 60).toFixed(1)).padStart(4, '0')}`;
const rows = [], bad = [], L = align(C.map(c => c.words.join(' ')), heard.map(h => ({ ...h })));
C.forEach((c, k) => {
  const mine = L.map((x, i) => i).filter(i => L[i].line === k), first = mine[0], hit = mine.find(i => L[i].heard) ?? (() => { const n = L.findIndex((x, i) => i > mine.at(-1) && x.heard), p = L.findLastIndex((x, i) => i < first && x.heard); return n >= 0 && p >= 0 && L[n].s - L[p].s < 3 ? n : undefined })(); let off = null, at = null;
  if (hit === first && hit !== undefined) { at = L[first].s; const n = L[first + 1];
    // a word followed by its own neighbour a long way on was put into the pause before it: it starts somewhere between the two
    if (n?.heard && n.line === k && n.s - at > 0.8 && !/[,.;:!?…]$/.test(L[first].word)) at = Math.min(n.s - 0.2, Math.max(at, c.start)); off = c.start - at; }
  else if (hit !== undefined) { // its first word (or a short caption, a name) was heard as something else: it was said between the word before and the first one heard
    let p = first - 1; while (p >= 0 && !L[p].heard) p--; const lo = p >= 0 ? L[p].s : 0, hi = L[hit].s; at = Math.min(hi, Math.max(lo, c.start)); off = c.start - at; }
  off = off === null ? null : +off.toFixed(2); rows.push({ start: c.start, text: c.words.slice(0, 6).join(' '), heard: at, offset: off });
  if (off === null || Math.abs(off) > 5) bad.push(`${fmt(c.start)} "${c.words.slice(0, 5).join(' ')}": its words are never heard near it`);
  else if (Math.abs(off) > max) bad.push(`${fmt(c.start)} "${c.words.slice(0, 5).join(' ')}": caption ${off > 0 ? 'lags' : 'leads'} the word by ${Math.abs(off).toFixed(2)} s (heard at ${fmt(at)})`);
});
for (const b of bad) console.log('REFUSED ' + b);
const out = o.out && o.out !== true ? String(o.out) : caps + '.captime.json';
fs.writeFileSync(out, JSON.stringify({ captions: caps, film, max, rows, ran: new Date().toISOString() }, null, 1));
const offs = rows.filter(r => r.offset !== null).map(r => Math.abs(r.offset));
console.log(`Caption timing: ${C.length} captions, worst offset ${offs.length ? Math.max(...offs).toFixed(2) : 'none'} s (limit ${max}), ${bad.length ? bad.length + ' refused' : 'every caption lands on its word'}. Written: ${out}`);
process.exit(bad.length ? 2 : 0);
