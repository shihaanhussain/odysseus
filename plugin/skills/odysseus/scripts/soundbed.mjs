#!/usr/bin/env node
// The sound bed, checked scene by scene. No model. A scene with no place heard, no sound for what it shows or no weight on its cut
// is a pale scene (the chairman, 2026-12-18: "the background is so pale"). Reads the cue sheet the sound designer spots at the BOARD
// stage and the channel's standard (data/sound-standards.json), then measures the finished mix where it can.
//   node scripts/soundbed.mjs <project folder> [--film film.mp4|mix.wav] [--channel <name>] [--cues sound/cues.json]
//   node scripts/soundbed.mjs <project folder> --sheet      the cue sheet only (the board stage's gate); no mix, no reference warning
//   node scripts/soundbed.mjs test
// sound/cues.json: { "scenes": [ { "id": 1, "start": 0, "end": 3, "actions": 2, "narration": true,
//     "ambience": { "name": "wind over dunes", "level": -28 },
//     "effects": [ { "t": 1.0, "name": "sand slide", "pin": "p3" } ],
//     "transitions": [ { "t": 0.0, "name": "low impact" } ], "music": { "in": 0, "out": 3 },
//     "silent": "reason, when silence is the point" } ] }
// Cue sheet (always): every scene has ambience, at least actions x effectsPerAction effects, a transition within the cut window of
//   its start (not the first scene), music under narration; "silent" with a reason excuses a scene and is listed.
// Measured (with --film and ffmpeg): each scene's slice is not near silent (bedFloorDb), and the effects cued in it are heard
//   (a level lift of effectLiftDb over the 300 ms before) for at least effectsHeardShare of them. Without --film: NOT RUN.
// Output: "ok <what>", "FAIL <what>: <why>", "NOT RUN <what>: <why>"; last line "<n> failed" or "soundbed check: ok". Exit 1 on anything not ok.
import './oops.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const rj = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')) } catch { return d } };
const HAS_FF = () => spawnSync('ffmpeg', ['-version']).status === 0;
const STD = (ch) => { const s = rj(path.join(HERE, '..', 'data', 'sound-standards.json'), { default: {}, channels: {} }), d = s.default, c = s.channels?.[ch] || {}, o = { ...d }; for (const k of Object.keys(c)) o[k] = typeof d[k] === 'number' && typeof c[k] === 'number' ? Math.max(d[k], c[k]) : typeof d[k] === 'boolean' ? d[k] || c[k] : c[k]; return o; }; // a channel may only raise the bar

// mono 16 kHz float samples of a time slice
function pcm(film, a, b) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-ss', String(a), '-t', String(b - a), '-i', film, '-vn', '-ac', '1', '-ar', '16000', '-f', 'f32le', '-'], { maxBuffer: 1 << 29 });
  const buf = r.stdout || Buffer.alloc(0); return new Float32Array(buf.buffer, buf.byteOffset, Math.floor(buf.length / 4));
}
const db = rms => 20 * Math.log10(Math.max(rms, 1e-7));
const rmsOf = (s, i0, i1) => { let q = 0, n = 0; for (let i = Math.max(0, i0); i < Math.min(s.length, i1); i++) { q += s[i] * s[i]; n++; } return n ? Math.sqrt(q / n) : 0; };

export function check(dir, opts = {}) {
  const rows = [], T = (okv, what, why) => rows.push([okv, what, why]);
  const P = rj(path.join(dir, 'project.json'), {});
  const cuesFile = path.resolve(dir, opts.cues || 'sound/cues.json');
  const cues = rj(cuesFile, null);
  if (!cues?.scenes?.length) { T(false, 'a cue sheet', 'no scenes in ' + path.relative(dir, cuesFile) + ': the sound designer spots every scene at the board stage'); return rows; }
  const S = STD(opts.channel || P.channel || P.name);
  if (!S.reference && !opts.sheet) T(null, 'the channel has a named reference film', 'none in data/sound-standards.json: the maker names it so Athena can judge against it');
  const win = S.cutWindowSeconds;
  cues.scenes.forEach((sc, i) => {
    const id = sc.id ?? i + 1, tag = `scene ${id}`;
    if (sc.silent) { T(true, `${tag} is silent on purpose`, sc.silent); }
    else {
      T(!!(S.ambience && sc.ambience?.name) || !S.ambience, `${tag} has ambience`, 'no ambience: say where we are');
      const need = Math.max(1, Math.ceil((sc.actions ?? 1) * S.effectsPerAction)), got = (sc.effects || []).length;
      T(got >= need, `${tag} has an effect for every on-screen action`, `${got} effect(s) for ${sc.actions ?? 1} action(s): needs ${need}`);
      if (S.transitionPerCut && i > 0) T((sc.transitions || []).some(t => Math.abs(t.t - sc.start) <= win || (t.t >= sc.start - win && t.t <= sc.start + win)), `${tag} cut has an impact or a whoosh`, 'nothing lands on the cut at ' + sc.start + ' s');
      if (S.musicUnderNarration && sc.narration) T(!!sc.music, `${tag} has music under the narration`, 'narration with no music');
    }
  });
  const film = opts.film && path.resolve(opts.film);
  if (opts.sheet) return rows;
  if (!film) { T(null, 'the mix is measured scene by scene', 'no --film given'); return rows; }
  if (!fs.existsSync(film)) { T(false, 'the mix file', film + ' is missing'); return rows; }
  if (!HAS_FF()) { T(null, 'the mix is measured scene by scene', 'ffmpeg is not installed'); return rows; }
  cues.scenes.forEach((sc, i) => {
    if (sc.silent) return;
    const id = sc.id ?? i + 1, tag = `scene ${id}`, x = pcm(film, sc.start, sc.end), R = 16000;
    if (!x.length) { T(false, `${tag} is in the mix`, 'no sound in its time slice'); return; }
    const lvl = db(rmsOf(x, 0, x.length));
    T(lvl > S.bedFloorDb, `${tag} is not near silent`, `its sound is ${lvl.toFixed(1)} dB (floor ${S.bedFloorDb} dB): a pale scene`);
    const fx = sc.effects || []; if (!fx.length) return;
    let heard = 0;
    for (const e of fx) { const k = Math.round((e.t - sc.start) * R), after = db(rmsOf(x, k, k + Math.round(0.15 * R))), before = db(rmsOf(x, k - Math.round(0.3 * R), k)); if (after - before >= S.effectLiftDb) heard++; }
    T(heard / fx.length >= S.effectsHeardShare, `${tag} effects are heard`, `${heard} of ${fx.length} cued effects lift the mix by ${S.effectLiftDb} dB or more at their time`);
  });
  return rows;
}
function report(rows) {
  let bad = 0; for (const [okv, what, why] of rows) { if (okv === true) console.log('ok ' + what + (why ? ' (' + why + ')' : '')); else { bad++; console.log((okv === null ? 'NOT RUN ' : 'FAIL ') + what + ': ' + why); } }
  console.log(bad ? bad + ' failed' : 'soundbed check: ok'); return bad ? 1 : 0;
}

function selfTest() {
  if (!HAS_FF()) { console.log('NOT RUN soundbed self-test: ffmpeg is not installed\n1 failed'); return 1; }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sb-')), out = [], S = (okv, what, why) => out.push([okv, what, okv ? '' : why]);
  const mk = (name, expr) => { const f = path.join(tmp, name); spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', `aevalsrc='${expr}':d=6:s=16000`, f]); return f; };
  const bed = '0.03*(random(0)*2-1)', hit = t => `0.5*sin(2*PI*800*t)*between(t,${t},${t + 0.15})`;
  const good = mk('good.wav', `${bed}+${hit(1)}+${hit(4)}`), pale = mk('pale.wav', `${hit(1)}*0+0.0005*(random(0)*2-1)`), nohit = mk('nohit.wav', bed);
  const proj = path.join(tmp, 'p'); fs.mkdirSync(path.join(proj, 'sound'), { recursive: true }); fs.writeFileSync(path.join(proj, 'project.json'), '{"name":"t"}');
  const sheet = { scenes: [{ id: 1, start: 0, end: 3, actions: 1, ambience: { name: 'wind' }, effects: [{ t: 1, name: 'slide' }] }, { id: 2, start: 3, end: 6, actions: 1, narration: true, ambience: { name: 'room' }, effects: [{ t: 4, name: 'door' }], transitions: [{ t: 3, name: 'impact' }], music: { in: 3, out: 6 } }] };
  const run = (s, film) => { fs.writeFileSync(path.join(proj, 'sound', 'cues.json'), JSON.stringify(s)); return check(proj, { film }); };
  const fails = r => r.filter(x => x[0] === false);
  S(!fails(run(sheet, good)).length, 'a full bed passes', fails(run(sheet, good)).map(x => x[1] + ': ' + x[2]).join('; '));
  const s1 = JSON.parse(JSON.stringify(sheet)); delete s1.scenes[0].ambience; S(fails(run(s1, good)).some(x => /ambience/.test(x[1])), 'a scene with no ambience fails', 'passed');
  const s2 = JSON.parse(JSON.stringify(sheet)); s2.scenes[0].effects = []; S(fails(run(s2, good)).some(x => /effect for every/.test(x[1])), 'a scene with no effects fails', 'passed');
  const s3 = JSON.parse(JSON.stringify(sheet)); s3.scenes[1].transitions = []; S(fails(run(s3, good)).some(x => /cut has an impact/.test(x[1])), 'a bare cut fails', 'passed');
  const s4 = JSON.parse(JSON.stringify(sheet)); delete s4.scenes[1].music; S(fails(run(s4, good)).some(x => /music under/.test(x[1])), 'narration with no music fails', 'passed');
  S(fails(run(sheet, pale)).some(x => /near silent/.test(x[1])), 'a pale mix fails', 'passed');
  S(fails(run(sheet, nohit)).some(x => /effects are heard/.test(x[1])), 'cued effects that cannot be heard fail', 'passed');
  const s5 = JSON.parse(JSON.stringify(sheet)); s5.scenes[0].silent = 'the held breath'; delete s5.scenes[0].ambience; S(!fails(run(s5, good)).some(x => /scene 1/.test(x[1])), 'silence with a reason is allowed', 'refused');
  fs.rmSync(tmp, { recursive: true, force: true });
  return report(out);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const a = process.argv.slice(2), arg = k => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : null; };
  if (a[0] === 'test') process.exit(selfTest());
  if (!a[0]) { console.error('usage: node scripts/soundbed.mjs <project folder> [--film film.mp4] [--channel name] | test'); process.exit(1); }
  process.exit(report(check(a[0], { film: arg('film'), channel: arg('channel'), cues: arg('cues'), sheet: a.includes('--sheet') })));
}
