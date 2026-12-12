#!/usr/bin/env node
// Words on screen, read back: a free local OCR (RapidOCR) reads every caption, label and title in the frames, and refuses a word
// that is in no text of the project (a typo, a model's made-up lettering), a word cut by the frame edge, and a thumbnail or title
// whose words cannot be read at phone-feed size.
//   node scripts/ocr.mjs film.mp4|thumb.jpg|folder --project <folder> [--py <python>] [--fps 1] [--small 0.25] [--out file.json]
//       the project's words: script.txt, say.md, title.txt, description.txt, brief.md and out/*.txt; add more with --words a.txt,b.txt
//       exit 2 on an unknown word of 4 letters or more, a word box within 1.5% of the frame edge, or a still whose words vanish at --small scale;
//       exit 1 when the model is not installed: it prints the install command and stops. Never install without the maker's yes.
//   --overlap: also refuse (exit 2) two read lines whose boxes overlap by more than a third of the smaller box in a sampled frame
//       (sample at --fps 8 or more for a moving label). The model reads lines, not the film's labels, so two lines of one label never
//       overlap and fading text it cannot read (confidence under 0.6) is ignored; a stamp meant to sit on its word is the eye check.
import './oops.js';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';

const argv = process.argv.slice(2), o = {}, pos = [];
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) o[argv[i].slice(2)] = argv[i + 1] === undefined || argv[i + 1].startsWith('--') ? true : argv[++i]; else pos.push(argv[i]);
const [target] = pos; if (!target || !fs.existsSync(target)) { console.log('node scripts/ocr.mjs film.mp4|thumb.jpg|folder --project <folder> [--py python] [--fps 1] [--small 0.25] [--overlap]'); process.exit(1); }
const py = (o.py && o.py !== true && String(o.py)) || process.env.ODYSSEUS_PY || 'python3';
const probe = spawnSync(py, ['-c', 'import rapidocr_onnxruntime, cv2; print("ok")'], { encoding: 'utf8' });
if (probe.error || probe.status || !/ok/.test(probe.stdout)) { console.error(`The OCR model is not installed for ${py}. Free and local (about 60 MB): ${py} -m pip install rapidocr-onnxruntime opencv-python-headless\nAsk the maker before installing; until then the words on screen are the eye check (the frame sheet, caption by caption).`); process.exit(1); }
// the project's own words: anything on screen should be one of them
const proj = o.project && o.project !== true ? String(o.project) : null;
const wordFiles = [...(proj ? ['script.txt', 'say.md', 'title.txt', 'description.txt', 'brief.md', 'board/shots.md'].map(f => path.join(proj, f)) : []), ...(proj && fs.existsSync(path.join(proj, 'out')) ? fs.readdirSync(path.join(proj, 'out')).filter(f => f.endsWith('.txt')).map(f => path.join(proj, 'out', f)) : []), ...(o.words && o.words !== true ? String(o.words).split(',') : [])].filter(fs.existsSync);
const known = new Set(wordFiles.flatMap(f => fs.readFileSync(f, 'utf8').toLowerCase().match(/[a-z][a-z'-]+/g) || []));
if (!wordFiles.length) { console.error('No project words to check against: --project <folder> (script.txt, title.txt, description.txt) or --words a.txt'); process.exit(1); }
const HELPER = `
import sys, json, glob, os, cv2
from rapidocr_onnxruntime import RapidOCR
ocr = RapidOCR()
small = float(sys.argv[2])
out = []
for p in sorted(glob.glob(os.path.join(sys.argv[1], '*.jpg'))):
    img = cv2.imread(p); h, w = img.shape[:2]
    r, _ = ocr(img); r = r or []
    words = [{'text': t, 'conf': float(c), 'box': [min(x for x, y in b) / w, min(y for x, y in b) / h, max(x for x, y in b) / w, max(y for x, y in b) / h]} for b, t, c in r]
    item = {'frame': os.path.basename(p), 'words': words}
    if small and small < 1 and words:
        s = cv2.resize(img, (max(32, int(w * small)), max(32, int(h * small))), interpolation=cv2.INTER_AREA)
        rs, _ = ocr(s); item['small'] = [t for b, t, c in (rs or [])]
    out.append(item)
print(json.dumps(out))
`;
const clips = fs.statSync(target).isDirectory() ? fs.readdirSync(target).filter(f => /\.(mp4|mov|mkv|webm|jpg|jpeg|png)$/i.test(f)).map(f => path.join(target, f)) : [target];
let bad = 0; const all = {}, fps = +(o.fps || 1), small = +(o.small || 0.25);
const tokens = s => (s.toLowerCase().match(/[a-z][a-z'-]+/g) || []);
for (const clip of clips) {
  const still = /\.(jpg|jpeg|png)$/i.test(clip), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ody-ocr-'));
  if (still) spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', clip, path.join(tmp, 'f0001.jpg')]);
  else spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', clip, '-vf', `fps=${fps}`, '-q:v', '2', path.join(tmp, 'f%04d.jpg')]);
  const r = spawnSync(py, ['-c', HELPER, tmp, still ? String(small) : '0'], { encoding: 'utf8', timeout: 1800000 });
  fs.rmSync(tmp, { recursive: true, force: true });
  let res; try { res = JSON.parse(r.stdout.trim().split('\n').pop() || 'null'); } catch { res = null; }
  if (!res) { console.error(`The OCR did not run on ${path.basename(clip)}: ${(r.stderr || '').trim().slice(-300)}`); process.exit(1); }
  const t = x => still ? path.basename(clip) : ((+x.frame.slice(1, 5) - 1) / fps).toFixed(1) + ' s';
  const unknown = [], edge = [], problems = [];
  for (const f of res) for (const w of f.words) {
    if (w.conf < 0.6) continue; // a smudge the model is unsure of is not a word
    for (const k of tokens(w.text)) if (k.length >= 4 && !known.has(k)) unknown.push(`${k} at ${t(f)}`);
    const [x0, y0, x1, y1] = w.box; if (x0 < 0.015 || y0 < 0.015 || x1 > 0.985 || y1 > 0.985) edge.push(`"${w.text}" at ${t(f)}`);
  }
  const uniq = a => [...new Set(a)];
  if (o.overlap) { // words on words: two read lines whose boxes share more than a third of the smaller one, in the same sampled frame
    const area = b => Math.max(0, b[2] - b[0]) * Math.max(0, b[3] - b[1]), over = [];
    for (const f of res) { const ws = f.words.filter(w => w.conf >= 0.6); for (let i = 0; i < ws.length; i++) for (let j = i + 1; j < ws.length; j++) { const A = ws[i].box, B = ws[j].box, ix = Math.max(0, Math.min(A[2], B[2]) - Math.max(A[0], B[0])) * Math.max(0, Math.min(A[3], B[3]) - Math.max(A[1], B[1])), sm = Math.min(area(A), area(B)); if (sm > 0 && ix / sm > 1 / 3) over.push(`"${ws[i].text}" on "${ws[j].text}" at ${t(f)}`); } }
    if (over.length) problems.push(`words on top of other words (more than a third of the smaller box): ${uniq(over).slice(0, 8).join(', ')}`);
  }
  if (unknown.length) problems.push(`words in no text of the project (a typo or made-up lettering): ${uniq(unknown).slice(0, 12).join(', ')}`);
  if (edge.length) problems.push(`text touching the frame edge: ${uniq(edge).slice(0, 8).join(', ')}`);
  if (still && res[0] && res[0].small !== undefined) { const big = uniq(res[0].words.filter(w => w.conf >= 0.6).flatMap(w => tokens(w.text))), seen = new Set(res[0].small.flatMap(tokens)); const lost = big.filter(k => k.length >= 3 && !seen.has(k)); if (big.length && lost.length) problems.push(`not readable at ${Math.round(small * 100)}% size (a phone feed): ${lost.slice(0, 10).join(', ')}`); }
  const count = res.reduce((a, f) => a + f.words.length, 0);
  all[path.basename(clip)] = { frames: res.length, words: count, unknown: uniq(unknown), edge: uniq(edge), frames_: res };
  for (const p of problems) console.log(`REFUSED ${path.basename(clip)}: ${p}`); bad += problems.length;
  console.log(`${path.basename(clip)}: ${res.length} frame${res.length > 1 ? 's' : ''}, ${count} words read, ${uniq(unknown).length} unknown, ${uniq(edge).length} on the edge`);
}
const out = o.out && o.out !== true ? String(o.out) : (clips.length === 1 ? clips[0] + '.ocr.json' : path.join(target, 'ocr.json'));
fs.writeFileSync(out, JSON.stringify({ words: wordFiles, clips: all, ran: new Date().toISOString() }, null, 1));
console.log(`Words on screen: ${clips.length} file${clips.length > 1 ? 's' : ''}, ${bad ? bad + ' problem' + (bad > 1 ? 's' : '') : 'every word known, whole and readable'}. Written: ${out}`);
process.exit(bad ? 2 : 0);
