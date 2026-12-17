#!/usr/bin/env node
// One whole voice take per cut, and one locked export chain. No model, no tokens.
//   node scripts/voicetake.mjs register <project> --cut short|long|<name> --file sound/voice.wav --source <generation id or "tool:fish take 3">
//        records the take: its sha256 and source id go in project.json (voice.takes[cut]) and in a registry on this machine
//        (ODYSSEUS_HOME or ~/.odysseus/voice-takes.json). Refused when this exact audio was already registered for ANOTHER cut:
//        a Short's voice is never reused in the long form (and the long form's never in a Short).
//   node scripts/voicetake.mjs check <project> [--final film.mp4]
//        FAIL on: a cut with no registered take, a voice file changed since it was registered, a take with no source id,
//        splice or patch (a file named splice/patch/concat/fit-pieces, a concat list, a filter that atrims or joins pieces of voice),
//        a voice stretched (atempo, asetrate, rubberband) anywhere in the project's build files, more than one loudnorm pass,
//        a voice master that is not 48 kHz PCM WAV, and (with --final) a delivered file that is not one AAC encode at 192 kbit/s
//        or more, 48 kHz, about -14 LUFS with a loudness range of 2 LU or more (a clean Fish take measures 1.4 to 2.8: that is the source, so the rule is set where a clean take can pass) and true peak -1 dB or less.
//   node scripts/voicetake.mjs test
// Output: "ok <what>", "FAIL <what>: <why>", "NOT RUN <what>: <why>"; last line "<n> failed" or "voicetake check: ok". Exit 1 on anything not ok.
import './oops.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const REG = () => path.join(process.env.ODYSSEUS_HOME || path.join(os.homedir(), '.odysseus'), 'voice-takes.json');
const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const rj = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')) } catch { return d } };
const pj = d => path.join(d, 'project.json');
const rows = [];
const T = (okv, what, why) => rows.push([okv, what, why]);
const report = () => {
  let bad = 0;
  for (const [okv, what, why] of rows) { if (okv === true) console.log('ok ' + what); else { bad++; console.log((okv === null ? 'NOT RUN ' : 'FAIL ') + what + ': ' + why); } }
  console.log(bad ? bad + ' failed' : 'voicetake check: ok');
  return bad ? 1 : 0;
};
const walk = (d, out = [], depth = 0) => {
  if (depth > 4 || !fs.existsSync(d)) return out;
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name.startsWith('.')) continue;
    const p = path.join(d, e.name); e.isDirectory() ? walk(p, out, depth + 1) : out.push(p);
  }
  return out;
};
const ff = (a) => spawnSync('ffprobe', a, { encoding: 'utf8' });
const HAS_FF = () => spawnSync('ffprobe', ['-version']).status === 0 && spawnSync('ffmpeg', ['-version']).status === 0;
const TEXT = /\.(mjs|js|sh|bat|ps1|txt|md|json)$/i;

export function checkProject(dir, final) {
  rows.length = 0;
  const P = rj(pj(dir), null);
  if (!P) { T(false, 'project', 'no project.json in ' + dir); return rows; }
  const takes = P.voice?.takes || {};
  const cuts = P.voice?.cuts || Object.keys(takes);
  if (!cuts.length) T(false, 'a registered voice take for every cut', 'no take registered: run voicetake.mjs register');
  const reg = rj(REG(), {});
  for (const c of cuts) {
    const t = takes[c];
    if (!t) { T(false, `cut "${c}" has a take`, 'none registered'); continue; }
    if (!t.source) T(false, `cut "${c}" names its source`, 'no generation id or tool take given');
    else T(true, `cut "${c}" has one take from ${t.source}`);
    const f = path.resolve(dir, t.file);
    if (!fs.existsSync(f)) { T(false, `cut "${c}" voice file`, t.file + ' is missing'); continue; }
    if (sha(f) !== t.sha256) T(false, `cut "${c}" voice is the registered take`, t.file + ' changed since it was registered (edited, spliced or replaced)');
    else T(true, `cut "${c}" voice is the registered take`);
    const others = (reg[t.sha256] || []).filter(r => !(r.project === path.resolve(dir) && r.cut === c));
    if (others.length) T(false, `cut "${c}" voice is its own take`, 'the same audio is registered for ' + others.map(r => `${r.cut} in ${r.project}`).join(', ') + ': generate a fresh take for this cut');
    if (!/\.wav$/i.test(t.file)) T(false, `cut "${c}" voice master is a WAV`, t.file + ' is not a lossless WAV master');
    else if (HAS_FF()) {
      const r = ff(['-v', 'error', '-select_streams', 'a:0', '-show_entries', 'stream=codec_name,sample_rate', '-of', 'json', f]);
      const s = JSON.parse(r.stdout || '{}').streams?.[0];
      if (!s) T(false, `cut "${c}" voice master reads`, 'ffprobe could not read it');
      else if (!/^pcm_/.test(s.codec_name) || +s.sample_rate !== 48000) T(false, `cut "${c}" voice master is 48 kHz PCM`, `it is ${s.codec_name} at ${s.sample_rate} Hz`);
      else T(true, `cut "${c}" voice master is 48 kHz PCM`);
    } else T(null, `cut "${c}" voice master format`, 'ffprobe is not installed');
  }
  const files = walk(dir);
  const splice = files.filter(f => /(^|[\\/._-])(splice|spliced|patch|patched|concat|stitch)([._-]|$)/i.test(path.basename(f)) && /\.(wav|mp3|m4a|aac|flac|txt|json)$/i.test(f));
  T(!splice.length, 'no spliced or patched voice', splice.map(f => path.relative(dir, f)).join(', ') + ' (a voice is one whole take, never pieces)');
  const build = files.filter(f => TEXT.test(f) && fs.statSync(f).size < 2e6 && !/project\.json$/.test(f) && !/voicetake/.test(f));
  const hits = (re, test) => build.filter(f => { const t = fs.readFileSync(f, 'utf8'); return (test ? test(t) : re.test(t)) && /voice|vo\b|vo\.|narrat/i.test(t); }).map(f => path.relative(dir, f));
  const stretch = hits(/\b(atempo|asetrate|rubberband|setpts=.*atempo)\b/);
  T(!stretch.length, 'no stretch or time-warp on the voice', stretch.join(', ') + ' (regenerate the take at the length needed; never stretch it)');
  const pieces = hits(null, t => /(atrim|aselect)[^\n]*\n?[^\n]*(concat|amix|adelay)/i.test(t) || /concat=n=\d+:v=0:a=1/.test(t));
  T(!pieces.length, 'no voice rebuilt from cut pieces', pieces.join(', ') + ' (atrim/concat/adelay of voice pieces is a splice)');
  const ln = build.filter(f => /loudnorm/.test(fs.readFileSync(f, 'utf8')));
  const count = ln.reduce((n, f) => n + (fs.readFileSync(f, 'utf8').match(/loudnorm=/g) || []).length, 0);
  T(count <= 2, 'one loudness pass', `${count} loudnorm calls in ${ln.map(f => path.relative(dir, f)).join(', ')} (a measure pass and one apply pass is the most; more is re-processing)`);
  if (final) {
    if (!fs.existsSync(final)) T(false, 'delivered file', final + ' is missing');
    else if (!HAS_FF()) T(null, 'delivered audio chain', 'ffmpeg/ffprobe are not installed');
    else {
      const r = ff(['-v', 'error', '-select_streams', 'a:0', '-show_entries', 'stream=codec_name,sample_rate,bit_rate', '-of', 'json', final]);
      const s = JSON.parse(r.stdout || '{}').streams?.[0];
      if (!s) T(false, 'delivered audio', 'no audio stream');
      else {
        T(s.codec_name === 'aac', 'delivered audio is one AAC encode', 'it is ' + s.codec_name);
        T(+s.sample_rate === 48000, 'delivered audio is 48 kHz', 'it is ' + s.sample_rate);
        T(+s.bit_rate >= 190000, 'delivered audio is 192 kbit/s or more', 'it is ' + Math.round(+s.bit_rate / 1000) + ' kbit/s');
        const m = spawnSync('ffmpeg', ['-v', 'info', '-i', final, '-vn', '-af', 'loudnorm=I=-14:TP=-1:LRA=11:print_format=json', '-f', 'null', '-'], { encoding: 'utf8' });
        const j = (m.stderr || '').match(/\{[\s\S]*"input_i"[\s\S]*?\}/);
        if (!j) T(null, 'delivered loudness', 'could not measure');
        else {
          const L = JSON.parse(j[0]);
          T(Math.abs(+L.input_i + 14) <= 1.5, 'delivered loudness is -14 LUFS', 'it is ' + L.input_i + ' LUFS');
          T(+L.input_lra >= 2, 'delivered loudness range is 2 LU or more', 'it is ' + L.input_lra + ' LU (squashed by extra compression or limiting; a clean Fish voice measures 1.4 to 2.8, so more passes only lower it)');
          T(+L.input_tp <= -1, 'delivered true peak is -1 dB or less', 'it is ' + L.input_tp + ' dB');
        }
      }
    }
  }
  return rows;
}

// a Fish Audio file carries its own task id in its tags: that is its source id
const fishTag = f => { const r = ff(['-v', 'error', '-show_entries', 'format_tags', '-of', 'default=nw=1', f]); const m = (r.stdout || '').match(/fish\.audio task=([0-9a-f]+)/i); return m ? 'fish:' + m[1] : null; };
export function register(dir, cut, file, source) {
  const P = rj(pj(dir), null); if (!P) throw Error('no project.json in ' + dir);
  const f = path.resolve(dir, file); if (!fs.existsSync(f)) throw Error('voice file not found: ' + file);
  if (!source) source = fishTag(f);
  if (!source) throw Error('give --source: the generation id or the tool take this voice came from (a Fish file carries its own task id)');
  if (/(splice|patch|concat|stitch)/i.test(path.basename(f))) throw Error('a voice made from pieces is refused: ' + path.basename(f));
  const h = sha(f), regf = REG(), reg = rj(regf, {});
  const other = (reg[h] || []).find(r => !(r.project === path.resolve(dir) && r.cut === cut));
  if (other) throw Error(`this exact voice is already the take for "${other.cut}" in ${other.project}. A Short and a long form each get their own generated take.`);
  P.voice = P.voice || {}; P.voice.takes = P.voice.takes || {};
  P.voice.takes[cut] = { file: path.relative(dir, f).replace(/\\/g, '/'), sha256: h, source, at: new Date().toISOString() };
  P.voice.cuts = [...new Set([...(P.voice.cuts || []), cut])];
  fs.writeFileSync(pj(dir), JSON.stringify(P, null, 2));
  reg[h] = [...(reg[h] || []), { project: path.resolve(dir), cut, at: new Date().toISOString() }];
  fs.mkdirSync(path.dirname(regf), { recursive: true }); fs.writeFileSync(regf, JSON.stringify(reg, null, 2));
  return h;
}

function selfTest() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vt-'));
  process.env.ODYSSEUS_HOME = path.join(tmp, 'home');
  const mk = n => { const d = path.join(tmp, n); fs.mkdirSync(path.join(d, 'sound'), { recursive: true }); fs.writeFileSync(pj(d), '{"name":"' + n + '"}'); return d; };
  const wav = (d, name, seed) => { const f = path.join(d, 'sound', name); const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', `sine=frequency=${seed}:duration=2:sample_rate=48000`, '-c:a', 'pcm_s16le', f]); return r.status === 0 ? f : null; };
  const out = [], S = (okv, what, why) => out.push([okv, what, why]);
  if (!HAS_FF()) { S(null, 'voicetake self-test', 'ffmpeg is not installed'); rows.length = 0; rows.push(...out); return report(); }
  const A = mk('short'), B = mk('long');
  const fa = wav(A, 'voice.wav', 300), fb = wav(B, 'voice.wav', 440);
  register(A, 'short', 'sound/voice.wav', 'tool:test take 1');
  S(!checkProject(A).some(r => r[0] === false), 'a whole registered take passes', checkProject(A).filter(r => r[0] === false).map(r => r[1]).join('; '));
  let refused = false; try { fs.copyFileSync(fa, path.join(B, 'sound', 'reuse.wav')); register(B, 'long', 'sound/reuse.wav', 'x'); } catch (e) { refused = /already the take/.test(e.message) }
  S(refused, 'a Short voice reused in the long form is refused', 'the same audio was accepted for a second cut');
  register(B, 'long', 'sound/voice.wav', 'tool:test take 2');
  fs.appendFileSync(fb, Buffer.from([0, 0]));
  S(checkProject(B).some(r => r[0] === false && /registered take/.test(r[1])), 'a changed voice file fails', 'an edited file passed');
  fs.writeFileSync(path.join(A, 'sound', 'voice_splice.wav'), 'x');
  S(checkProject(A).some(r => r[0] === false && /spliced/.test(r[1])), 'a spliced voice file fails', 'a splice file passed');
  fs.rmSync(path.join(A, 'sound', 'voice_splice.wav'));
  fs.writeFileSync(path.join(A, 'build.mjs'), "// voice\nconst f = 'atempo=0.56';\n");
  S(checkProject(A).some(r => r[0] === false && /stretch/.test(r[1])), 'a stretched voice fails', 'atempo on the voice passed');
  fs.rmSync(path.join(A, 'build.mjs'));
  fs.writeFileSync(path.join(A, 'a.sh'), 'voice loudnorm=I=-14 \n loudnorm=I=-16 \n loudnorm=I=-14');
  S(checkProject(A).some(r => r[0] === false && /loudness pass/.test(r[1])), 'three loudness passes fail', 'passed');
  fs.rmSync(path.join(A, 'a.sh'));
  const mp3 = path.join(A, 'bad.mp4');
  spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'sine=frequency=300:duration=2', '-c:a', 'libmp3lame', '-b:a', '96k', mp3.replace('.mp4', '.mp3')]);
  fs.renameSync(mp3.replace('.mp4', '.mp3'), mp3);
  S(checkProject(A, mp3).some(r => r[0] === false && /AAC/.test(r[1])), 'a delivered MP3 at 96k fails the chain', 'passed');
  fs.rmSync(tmp, { recursive: true, force: true });
  rows.length = 0; rows.push(...out); return report();
}

const argv = process.argv.slice(2);
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [cmd, proj] = argv, arg = k => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : null; };
  try {
    if (cmd === 'test') process.exit(selfTest());
    else if (cmd === 'register') { const h = register(proj, arg('cut'), arg('file'), arg('source')); console.log('ok registered ' + arg('cut') + ' take ' + h.slice(0, 12)); }
    else if (cmd === 'check') { checkProject(proj, arg('final')); process.exit(report()); }
    else { console.error('usage: node scripts/voicetake.mjs register|check|test (see the top of the file)'); process.exit(1); }
  } catch (e) { console.error('FAIL ' + e.message); process.exit(1); }
}
