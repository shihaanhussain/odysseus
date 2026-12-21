// node scripts/rigcheck.mjs test
// node scripts/rigcheck.mjs feet contacts.json
// node scripts/rigcheck.mjs camera path.json
// node scripts/rigcheck.mjs head heads.json
// node scripts/rigcheck.mjs swap a.json b.json
// node scripts/rigcheck.mjs brief brief.json
// node scripts/rigcheck.mjs story story.md
// Pre-render and contact checks taken as measurements, not as a second engine:
//   FEET    a planted foot stays on its spot: slip under 2 px on screen, even while the camera moves
//   CAMERA  isolated jerk under 5 % of the shot's peak jerk, isolated rotation under 0.1 deg, on the camera path before render
//   HEAD    head WIDTH against head HEIGHT (never two widths: a stretched face can grow both widths and still pass)
//   SWAP    same scene, new character: feet land on the same spots (same contacts, under 2 px)
//   BRIEF   hardest shot: start, follow, where the camera is on each key word, end frame, one visible test
//   STORY   optional eight-beat comedy shape
// pathcheck.mjs and motioncheck.mjs still own the finished picture. This script owns the rig and the path.
// Exit 2 when a check fails. Practices from nocodehack/animation-engine (Apache-2.0); this file is new code.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SLIP = 2, JERK = 5, ROT = 0.1;
const argv = process.argv.slice(2);
const cmd = argv[0];

const readJson = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const hypot = (...v) => Math.hypot(...v);
const isolated = x => {
  if (x.length < 3) return 0;
  let m = 0;
  for (let i = 1; i < x.length - 1; i++) m = Math.max(m, x[i] - Math.max(x[i - 1], x[i + 1]));
  return Math.max(0, m);
};
const fail = (ok, lines) => { for (const l of lines) console.log(l); process.exitCode = ok ? 0 : 2; };

function feetOf(data) {
  const rows = data.contacts || data;
  if (!Array.isArray(rows) || !rows.length) return { ok: false, lines: ['FEET FAIL  no contacts'] };
  const groups = new Map();
  for (const r of rows) {
    if (r.planted === false) continue;
    const key = `${r.actor || ''}|${r.side || ''}|${r.plant ?? 0}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(r);
  }
  let peak = 0, held = 0, n = 0;
  for (const list of groups.values()) {
    list.sort((a, b) => a.frame - b.frame);
    const refH = list[0].heel, refT = list[0].toe;
    for (let i = 0; i < list.length; i++) {
      const r = list[i];
      const dh = hypot(r.heel[0] - refH[0], r.heel[1] - refH[1]);
      const dt = hypot(r.toe[0] - refT[0], r.toe[1] - refT[1]);
      peak = Math.max(peak, dh, dt); n++;
      if (i && list[i - 1].frame === r.frame - 1) held++;
    }
  }
  const ok = peak < SLIP && (held > 0 || n === 0);
  return { ok, peak, held, n, lines: [`FEET ${ok ? 'PASS' : 'FAIL'}  ${n} samples, ${held} held, max ${peak.toFixed(3)} px (limit ${SLIP})`] };
}

function cameraOf(data) {
  const shots = data.shots || [{ name: data.name || 'shot', frames: data.frames }];
  const lines = []; let ok = true;
  for (const shot of shots) {
    const fr = shot.frames || [];
    if (fr.length < 4) { ok = false; lines.push(`CAMERA FAIL  ${shot.name}: need 4+ frames`); continue; }
    const fps = +(data.fps || shot.fps || 30);
    const pos = fr.map(f => f.eye);
    const look = fr.map(f => {
      const d = f.look || f.target; if (!d) return [0, 0, -1];
      const v = [d[0] - f.eye[0], d[1] - f.eye[1], d[2] - f.eye[2]];
      const L = hypot(...v) || 1; return v.map(x => x / L);
    });
    const speed = [], acc = [], jerk = [], rot = [];
    for (let i = 1; i < pos.length; i++) speed.push(hypot(pos[i][0] - pos[i - 1][0], pos[i][1] - pos[i - 1][1], pos[i][2] - pos[i - 1][2]) * fps);
    for (let i = 1; i < speed.length; i++) acc.push(Math.abs(speed[i] - speed[i - 1]) * fps);
    for (let i = 1; i < acc.length; i++) jerk.push(Math.abs(acc[i] - acc[i - 1]) * fps);
    for (let i = 1; i < look.length; i++) {
      const d = Math.max(-1, Math.min(1, look[i][0] * look[i - 1][0] + look[i][1] * look[i - 1][1] + look[i][2] * look[i - 1][2]));
      rot.push(Math.acos(d) * 180 / Math.PI);
    }
    const peakJ = Math.max(0, ...jerk, 1e-8);
    const isoJ = 100 * isolated(jerk) / peakJ;
    const isoR = isolated(rot);
    const pass = isoJ < JERK && isoR < ROT;
    if (!pass) ok = false;
    lines.push(`CAMERA ${pass ? 'PASS' : 'FAIL'}  ${shot.name}  isolated jerk ${isoJ.toFixed(3)}% (limit ${JERK})  isolated rotation ${isoR.toFixed(4)} deg (limit ${ROT})`);
  }
  return { ok, lines };
}

function headOf(data) {
  const heads = data.heads || data;
  if (!Array.isArray(heads) || !heads.length) return { ok: false, lines: ['HEAD FAIL  no heads'] };
  const lines = []; let ok = true;
  for (const h of heads) {
    if (h.widthA != null && h.widthB != null && h.height == null) {
      ok = false; lines.push(`HEAD FAIL  ${h.name || 'head'}: two widths, no height`); continue;
    }
    const w = +h.width, ht = +h.height;
    if (!(w > 0 && ht > 0)) { ok = false; lines.push(`HEAD FAIL  ${h.name || 'head'}: need width and height`); continue; }
    const ratio = w / ht, band = h.band || data.band;
    const pass = !band || (ratio >= band[0] && ratio <= band[1]);
    if (!pass) ok = false;
    lines.push(`HEAD ${pass ? 'PASS' : 'FAIL'}  ${h.name || 'head'}  ${w}/${ht} = ${ratio.toFixed(4)}${band ? `, target ${band[0]}-${band[1]}` : ''}`);
  }
  return { ok, lines };
}

function swapOf(a, b) {
  const A = feetOf(a), B = feetOf(b);
  if (!A.ok || !B.ok) return { ok: false, lines: [...A.lines, ...B.lines, 'SWAP FAIL  a variant already slips'] };
  const key = r => `${r.frame}|${r.actor || ''}|${r.side || ''}|${r.plant ?? 0}`;
  const mapA = new Map((a.contacts || a).filter(r => r.planted !== false).map(r => [key(r), r]));
  const mapB = new Map((b.contacts || b).filter(r => r.planted !== false).map(r => [key(r), r]));
  const same = mapA.size === mapB.size && [...mapA.keys()].every(k => mapB.has(k));
  let peak = 0;
  if (same) for (const [k, r] of mapA) {
    const s = mapB.get(k);
    peak = Math.max(peak, hypot(r.heel[0] - s.heel[0], r.heel[1] - s.heel[1]), hypot(r.toe[0] - s.toe[0], r.toe[1] - s.toe[1]));
  }
  const ok = same && peak < SLIP;
  return { ok, lines: [`SWAP ${ok ? 'PASS' : 'FAIL'}  same contacts=${same}, max ${peak.toFixed(3)} px (limit ${SLIP})`] };
}

function briefOf(data) {
  const need = ['start', 'follow', 'end', 'test'];
  const miss = need.filter(k => !String(data[k] || '').trim());
  const keys = Array.isArray(data.keys) ? data.keys : [];
  if (!keys.length) miss.push('keys');
  for (const [i, k] of keys.entries()) {
    if (!k.word || k.t == null || !k.where) miss.push(`keys[${i}]`);
  }
  const ok = !miss.length;
  return { ok, lines: [`BRIEF ${ok ? 'PASS' : 'FAIL'}  ${ok ? 'start, follow, key words, end, test' : 'missing ' + miss.join(', ')}`] };
}

const BEATS = [
  [/crazy|smart|hook|secretly/i, 'crazy-but-smart act'],
  [/you see|stakes/i, 'stakes'],
  [/doubt|joke|mock/i, "doubter's joke"],
  [/rival|smarter/i, 'smarter-looking rival'],
  [/escalat/i, 'escalation'],
  [/disaster/i, 'disaster'],
  [/wait,?\s*what|everyday/i, '"wait, what?" with an everyday object'],
  [/callback|last line|calls back/i, 'callback'],
];
function storyOf(text) {
  const miss = BEATS.filter(([re]) => !re.test(text)).map(([, n]) => n);
  const numbered = (text.match(/^\s*[1-8][\).:-]/gm) || []).length;
  const ok = miss.length === 0 || numbered >= 8;
  return { ok, lines: [`STORY ${ok ? 'PASS' : 'FAIL'}  ${ok ? 'eight-beat comedy shape present' : 'missing ' + miss.join(', ')}`] };
}

function runFile(kind, file, file2) {
  if (!file || !fs.existsSync(file)) { console.error('usage: node scripts/rigcheck.mjs ' + kind + ' <file>'); process.exit(1); }
  let r;
  if (kind === 'story') r = storyOf(fs.readFileSync(file, 'utf8'));
  else if (kind === 'swap') {
    if (!file2 || !fs.existsSync(file2)) { console.error('usage: node scripts/rigcheck.mjs swap a.json b.json'); process.exit(1); }
    r = swapOf(readJson(file), readJson(file2));
  } else {
    const data = readJson(file);
    r = kind === 'feet' ? feetOf(data) : kind === 'camera' ? cameraOf(data) : kind === 'head' ? headOf(data) : briefOf(data);
  }
  fail(r.ok, r.lines);
}

function selfTest() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'rigcheck test ')), self = fileURLToPath(import.meta.url), bad = [];
  const w = (n, o) => { const f = path.join(d, n); fs.writeFileSync(f, typeof o === 'string' ? o : JSON.stringify(o)); return f; };
  const run = (...a) => { const q = spawnSync(process.execPath, [self, ...a], { encoding: 'utf8' }); return { code: q.status, out: (q.stdout || '') + (q.stderr || '') }; };
  try {
    const planted = [];
    for (let f = 0; f < 8; f++) planted.push({ frame: f, actor: 'hero', side: 'L', plant: 1, heel: [100, 800], toe: [112, 800], planted: true });
    const slip = planted.map((r, i) => i < 4 ? r : { ...r, heel: [104, 800], toe: [116, 800] });
    let r = run('feet', w('feet-ok.json', { contacts: planted }));
    if (!(r.code === 0 && /FEET PASS/.test(r.out))) bad.push('planted feet that stay put pass:\n' + r.out);
    r = run('feet', w('feet-slip.json', { contacts: slip }));
    if (!(r.code === 2 && /FEET FAIL/.test(r.out))) bad.push('a 4 px planted-foot slip fails:\n' + r.out);

    const pan = { fps: 30, frames: Array.from({ length: 16 }, (_, i) => ({ eye: [i * 0.1, 1, 5], look: [i * 0.1, 1, 0] })) };
    const jerk = { fps: 30, frames: Array.from({ length: 16 }, (_, i) => ({ eye: [i === 8 ? 4 : i * 0.1, 1, 5], look: [0, 1, 0] })) };
    const spin = { fps: 30, frames: Array.from({ length: 16 }, (_, i) => { const a = i * 0.002 + (i >= 8 ? 0.05 : 0); return { eye: [0, 1, 5], look: [Math.sin(a), 1, 5 - Math.cos(a)] }; }) };
    r = run('camera', w('cam-ok.json', pan));
    if (!(r.code === 0 && /CAMERA PASS/.test(r.out))) bad.push('a steady pan passes:\n' + r.out);
    r = run('camera', w('cam-jerk.json', jerk));
    if (!(r.code === 2 && /CAMERA FAIL/.test(r.out) && /jerk/.test(r.out))) bad.push('an isolated camera jerk fails:\n' + r.out);
    r = run('camera', w('cam-spin.json', spin));
    if (!(r.code === 2 && /CAMERA FAIL/.test(r.out) && /rotation/.test(r.out))) bad.push('an isolated rotation spike fails:\n' + r.out);

    r = run('head', w('head-ok.json', { heads: [{ name: 'hero', width: 80, height: 100, band: [0.7, 0.9] }] }));
    if (!(r.code === 0 && /HEAD PASS/.test(r.out))) bad.push('width against height in band passes:\n' + r.out);
    r = run('head', w('head-stretch.json', { heads: [{ name: 'hero', width: 120, height: 100, band: [0.7, 0.9] }] }));
    if (!(r.code === 2 && /HEAD FAIL/.test(r.out))) bad.push('a stretched face fails width against height:\n' + r.out);
    r = run('head', w('head-two.json', { heads: [{ name: 'hero', widthA: 80, widthB: 82 }] }));
    if (!(r.code === 2 && /two widths/.test(r.out))) bad.push('two widths with no height are refused:\n' + r.out);

    const a = w('swap-a.json', { contacts: planted });
    const bSame = w('swap-b.json', { contacts: planted.map(r => ({ ...r })) });
    const bOff = w('swap-off.json', { contacts: planted.map(r => ({ ...r, heel: [r.heel[0] + 3, r.heel[1]], toe: [r.toe[0] + 3, r.toe[1]] })) });
    r = run('swap', a, bSame);
    if (!(r.code === 0 && /SWAP PASS/.test(r.out))) bad.push('a swap that keeps the same contacts passes:\n' + r.out);
    r = run('swap', a, bOff);
    if (!(r.code === 2 && /SWAP FAIL/.test(r.out))) bad.push('a swap whose feet land 3 px off fails:\n' + r.out);

    r = run('brief', w('brief-ok.json', { start: 'wide on the ridge', follow: 'the skier', keys: [{ word: 'turn', t: 3.5, where: 'skis readable' }], end: 'hotel in frame', test: 'red cap stays readable' }));
    if (!(r.code === 0 && /BRIEF PASS/.test(r.out))) bad.push('a complete camera brief passes:\n' + r.out);
    r = run('brief', w('brief-miss.json', { start: 'wide', follow: 'skier', keys: [], end: 'hotel', test: 'cap' }));
    if (!(r.code === 2 && /BRIEF FAIL/.test(r.out))) bad.push('a brief with no key-word camera place fails:\n' + r.out);

    r = run('story', w('story-ok.md', '1 crazy but smart act\n2 You see, the stakes\n3 doubter joke\n4 rival looks smarter\n5 escalation\n6 disaster\n7 Wait, what? everyday object\n8 callback\n'));
    if (!(r.code === 0 && /STORY PASS/.test(r.out))) bad.push('the eight-beat comedy shape passes:\n' + r.out);
    r = run('story', w('story-miss.md', '1 hook\n2 stakes\n'));
    if (!(r.code === 2 && /STORY FAIL/.test(r.out))) bad.push('a story missing later beats fails:\n' + r.out);
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
  if (bad.length) { console.log('rigcheck self-test: FAILED\n' + bad.join('\n')); process.exit(2); }
  console.log('rigcheck self-test: ok (planted foot slip, camera jerk, rotation spike, stretched head, two-width refuse, swap contacts, brief, eight-beat story)');
  process.exit(0);
}

const main = !!process.argv[1] && ((a, b) => { try { return fs.realpathSync(path.resolve(a)) === fs.realpathSync(b); } catch { return path.resolve(a) === b; } })(process.argv[1], fileURLToPath(import.meta.url));
if (main) {
  if (cmd === 'test') selfTest();
  else if (['feet', 'camera', 'head', 'swap', 'brief', 'story'].includes(cmd)) runFile(cmd, argv[1], argv[2]);
  else { console.error('usage: node scripts/rigcheck.mjs test|feet|camera|head|swap|brief|story ...'); process.exit(1); }
}
