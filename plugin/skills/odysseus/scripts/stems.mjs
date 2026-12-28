#!/usr/bin/env node
// Stems: the finished sound handed over in parts, so a film can be dubbed, re-cut or sold later. guides/sound.md, "Stems". Needs ffmpeg.
//   node scripts/stems.mjs deliver <project> [--out folder]       out/stems/: dialogue, music, effects, music-and-effects (M&E) and the full mix,
//        48 kHz 24-bit WAV, all starting together and equally long, from the parts mix.mjs saved. Refused when they do not add up to the mix.
//        Mixed somewhere else: --dialogue d.wav --music m.wav --effects e.wav --mix mix.wav (the parts as they sit in that mix)
//        --lossy-ok "why"  the maker's own words for a source that only exists as an MP3 (also on sources). Kept in project.json for those files
//                          alone, written on the stems, and never called lossless
//        --none "why"      the maker's own words for a film whose parts are gone
//   node scripts/stems.mjs sources <project>            which sounds went into the mix as MP3, AAC or another lossy copy
//   node scripts/stems.mjs check <stems folder>         measures delivered stems again
//   node scripts/stems.mjs surround <stems folder> [--layout 5.1|7.1]     a cinema bed: the dialogue in the centre, music and effects around
//   node scripts/stems.mjs spatial <stems folder> [--at sounds.json]      first-order ambisonics (AmbiX) for 360 and dome films
//        sounds.json: [{"file":"door.wav","at":12.4,"az":90,"el":0,"gain":-3}]   az: degrees to the left, el: degrees up
//   node scripts/stems.mjs test
import './oops.js'; // plain-English errors
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const RATE = 48000, FILES = { dialogue: 'dialogue.wav', music: 'music.wav', effects: 'effects.wav', me: 'music-and-effects.wav', mix: 'full-mix.wav' };
const LIMIT = { residual: -30, second: 1, lossyResidual: -12, lossySecond: 2, voiceInMe: 0.3, hole: 25, floor: -70 };
const LOSSLESS = /^(pcm_(?!mulaw|alaw|vidc)\w+|flac|alac|wavpack|ape|tta|truehd|mlp|dsd_\w+)$/;
export const sha = f => { const h = crypto.createHash('sha256'), fd = fs.openSync(f, 'r'), b = Buffer.alloc(1 << 20); let n; while ((n = fs.readSync(fd, b, 0, b.length, null))) h.update(b.subarray(0, n)); fs.closeSync(fd); return h.digest('hex'); };
const ff = args => { const r = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-v', 'error', '-y', ...args], { encoding: 'utf8', maxBuffer: 1 << 28 }); if (r.error) throw Error('ffmpeg is needed and was not found'); if (r.status) throw Error('ffmpeg stopped: ' + ((r.stderr || '').trim().split('\n').pop() || 'code ' + r.status)); };
export const audio = f => { const r = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'a:0', '-show_entries', 'stream=codec_name,sample_rate,channels', '-of', 'json', f], { encoding: 'utf8' }); if (r.error) throw Error('ffprobe is needed and was not found'); try { return JSON.parse(r.stdout).streams[0] || null } catch { return null } };
export const lossless = codec => LOSSLESS.test(codec || '');
const read = (fd, at, n) => { const b = Buffer.alloc(n * 4), got = fs.readSync(fd, b, 0, n * 4, at * 4); return new Float32Array(b.buffer, b.byteOffset, got >> 2) };
const dB = e => 10 * Math.log10(e + 1e-14);
const tmpDir = () => { const t = fs.mkdtempSync(path.join(os.tmpdir(), 'stems-')); process.on('exit', () => fs.rmSync(t, { recursive: true, force: true })); return t };

// a power spectrum (mean over Hann windows, in dB), for finding where a sound's or a picture's detail stops
export function spectrum(x, N = 4096) {
  const P = new Float64Array(N / 2), re = new Float64Array(N), im = new Float64Array(N); let w = 0;
  const hop = Math.max(N >> 1, Math.floor((x.length - N) / 200)); // at most about 200 windows, spread over the whole length
  for (let s = 0; s + N <= x.length; s += hop) {
    for (let i = 0; i < N; i++) { re[i] = x[s + i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / N)); im[i] = 0 }
    for (let i = 1, j = 0; i < N; i++) { let b = N >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { const t = re[i]; re[i] = re[j]; re[j] = t } }
    for (let len = 2; len <= N; len <<= 1) { const a = -2 * Math.PI / len; for (let k = 0; k < len / 2; k++) { const c = Math.cos(a * k), d = Math.sin(a * k); for (let i = k; i < N; i += len) { const q = i + len / 2, ur = re[q] * c - im[q] * d, ui = re[q] * d + im[q] * c; re[q] = re[i] - ur; im[q] = im[i] - ui; re[i] += ur; im[i] += ui } } }
    for (let i = 0; i < N / 2; i++) P[i] += re[i] * re[i] + im[i] * im[i];
    w++;
  }
  return Array.from(P, p => 10 * Math.log10(p / Math.max(1, w) / (N * N / 16) + 1e-20));
}
// MP3 and AAC cut everything over a fixed pitch: a cliff no microphone or instrument makes. A WAV made from one still has it.
export function wall(file) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-map', '0:a:0', '-ac', '1', '-ar', String(RATE), '-t', '600', '-f', 'f32le', '-'], { maxBuffer: 1 << 29 }), b = r.stdout || Buffer.alloc(0);
  const x = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + (b.length & ~3))); if (x.length < 8192) return null;
  const S = spectrum(x), at = hz => Math.round(hz / RATE * 4096), mean = (a, z) => { const s = S.slice(at(a), at(z)); return s.reduce((p, q) => p + q, 0) / s.length };
  let best = null;
  for (let f = 15000; f <= 20500; f += 100) { const below = mean(f - 1300, f - 300), drop = below - mean(f + 300, f + 1300); if (below > -115 && drop > 28 && (!best || drop > best.drop)) best = { hz: f, drop: Math.round(drop) } }
  return best;
}
export function source(role, file) {
  if (!fs.existsSync(file)) return { role, file, fault: `${path.basename(file)} (${role}) is gone, so nobody can say if it was lossless` };
  const s = audio(file); if (!s) return { role, file, fault: `${path.basename(file)} (${role}) has no sound ffprobe can read` };
  const o = { role, file, codec: s.codec_name, rate: +s.sample_rate, channels: s.channels };
  if (!lossless(s.codec_name)) return { ...o, fault: `${path.basename(file)} (${role}) is ${s.codec_name.toUpperCase()}, a lossy copy. Ask the voice tool or music library for the WAV` };
  const w = wall(file); if (w) return { ...o, wall: w.hz, fault: `${path.basename(file)} (${role}) is a ${s.codec_name} file, but its sound stops dead at ${(w.hz / 1000).toFixed(1)} kHz (${w.drop} dB down): it was an MP3 or AAC before, or was made at a low sample rate` };
  return o;
}

// Something gone from a part under a louder voice moves neither the whole film's figure nor a second's loudness. So each second is also asked what is
// left of the mix once the parts have had the best gain for every 5 ms (a limiter or a level ride is only that): the middle one of its 200 pieces,
// so that a peak the limiter cut does not count. The very top is softened first: a resampler or a lossy copy cuts it, and no part is only that. A hole stands far over the film's own usual second.
const PIECE = 480, middle = x => Float64Array.from(x).sort()[x.length >> 1] ?? 0;
const soften = x => x.map((v, i) => (2 * v + (x[i - 2] ?? v) + (x[i + 2] ?? v)) / 4); // left and right take turns, so 2 back is the sample before
function leftOver(mix, sum) {
  const out = [], y = soften(mix), s = soften(sum);
  for (let a = 0; a < y.length; a += PIECE) {
    const z = Math.min(y.length, a + PIECE); let A = 0, B = 0, C = 0, p = 0, r = 0, yy = 0;
    for (let i = a; i < z; i++) { const u = s[i] * (((i - a) >> 1) / (PIECE / 2) - 0.5), v = y[i]; A += s[i] * s[i]; B += s[i] * u; C += u * u; p += v * s[i]; r += v * u; yy += v * v }
    const det = A * C - B * B, fit = det > 1e-9 * A * C ? (C * p * p - 2 * B * p * r + A * r * r) / det : A > 0 ? p * p / A : 0;
    out.push(Math.max(0, yy - fit) / (z - a));
  }
  return dB(middle(out));
}
// whole seconds in a row, as [from, to]
const runs = a => a.reduce((r, i) => { if (r.length && r.at(-1)[1] === i) r.at(-1)[1] = i + 1; else r.push([i, i + 1]); return r }, []);
const when = r => r.slice(0, 3).map(([a, b]) => `${a} to ${b} s`).join(', ') + (r.length > 3 ? ` and ${r.length - 3} more` : '');
function holes(secs, count) {
  const over = s => s.left - Math.max(s.mix, -60), 
    // the usual second, also of the seconds each part plays in: a hole over most of the film must not become the usual
    usual = Math.min(...[secs, ...Array.from({ length: count }, (_, k) => secs.filter(s => s.parts[k] > LIMIT.floor)).filter(x => x.length >= 10)].map(x => middle(x.map(over)))), limit = s => Math.max(LIMIT.floor, usual + LIMIT.hole + Math.max(s.mix, -60));
  const part = Array.from({ length: count }, (_, k) => { const plays = secs.filter(s => s.parts[k] > LIMIT.floor);
    return { silent: secs.every(s => s.parts[k] < -90), blind: plays.length > 0 && plays.filter(s => s.parts[k] < limit(s)).length > plays.length / 2, gaps: runs(secs.flatMap((s, i) => s.parts[k] < -90 ? [i] : [])) } });
  return { holes: runs(secs.flatMap((s, i) => s.left > limit(s) ? [i] : [])), part };
}

// the parts against the mix, a second at a time (raw 32-bit float stereo files; the voice comes first when hasVoice)
function compare(parts, mixRaw, hasVoice) {
  const fd = parts.map(p => fs.openSync(p)), m = fs.openSync(mixRaw), total = fs.statSync(mixRaw).size / 4, S = RATE * 2;
  let peak = 0, E = 0, M = 0, worst = { off: 0, at: 0 }, vm = 0, vv = 0, mm = 0; const secs = [];
  for (let at = 0; at < total; at += S) {
    const y = read(m, at, S), P = fd.map(f => read(f, at, S)), sum = new Float64Array(y.length), pe = P.map(() => 0); let ym = 0, ps = 0;
    for (let i = 0; i < y.length; i++) { let s = 0; for (let k = 0; k < P.length; k++) { const v = P[k][i] || 0; s += v; pe[k] += v * v; if (v > peak) peak = v; else if (-v > peak) peak = -v } sum[i] = s; E += (y[i] - s) ** 2; ym += y[i] ** 2; ps += s * s; if (hasVoice) { const v = P[0][i] || 0, b = s - v; if (Math.abs(b) > peak) peak = Math.abs(b); vm += v * b; vv += v * v; mm += b * b } }
    M += ym;
    if (y.length > RATE / 5) secs.push({ mix: dB(ym / y.length), left: leftOver(y, sum), parts: pe.map(e => dB(e / y.length)) });
    if (y.length > RATE / 5 && Math.max(ym, ps) / y.length > 1e-6) { const off = Math.abs(dB(ps / y.length) - dB(ym / y.length)); if (off > worst.off) worst = { off: +off.toFixed(2), at: at / S } }
  }
  [...fd, m].forEach(f => fs.closeSync(f));
  return { peak, residual: +(dB(E / total) - dB(M / total)).toFixed(1), worst, voiceInMe: vv && mm ? +Math.abs(vm / Math.sqrt(vv * mm)).toFixed(3) : 0, silent: dB(M / total) < -70, ...holes(secs, parts.length) };
}
const level = f => { const t = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', f, '-map', '0:a:0', '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8' }).stderr || '', n = re => { const m = [...t.matchAll(re)].pop(); return m ? +m[1] : null }; return { lufs: n(/I:\s+(-?[\d.]+) LUFS/g), peak: n(/Peak:\s+(-?[\d.]+|-inf) dBFS/g) } };
const samples = f => +(spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'a:0', '-show_entries', 'stream=duration_ts', '-of', 'csv=p=0', f], { encoding: 'utf8' }).stdout || '').trim().split(',')[0];

// what mix.mjs left in sound/: the parts exactly as they are in the mix, and the files they were made from
function book(d) {
  const home = path.join(d, 'sound'), f = path.join(home, 'mix-stems.json'); if (!fs.existsSync(f)) return null;
  const j = JSON.parse(fs.readFileSync(f, 'utf8')), role = { voice: 'dialogue', music: 'music', sfx: 'effects', ambience: 'effects' }, name = { voice: 'voice', music: 'music', sfx: 'effects', ambience: 'room tone' }, parts = {}, sources = [];
  for (const [k, v] of Object.entries(j)) if (role[k] && v?.file) { (parts[role[k]] ||= []).push(path.join(home, v.file)); sources.push([name[k], path.resolve(home, v.from || v.file)]) }
  const mix = fs.readdirSync(home).filter(x => /mix\.(wav|flac|mp3|m4a)$/i.test(x)).map(x => path.join(home, x)).sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)[0];
  // a part that is no longer the one mix.mjs wrote is not what is in the mix
  const changed = Object.values(j).filter(v => v?.file && v.sha256 && fs.existsSync(path.join(home, v.file)) && sha(path.join(home, v.file)) !== v.sha256).map(v => v.file);
  return { parts, sources, mix, changed };
}
const project = d => { try { return JSON.parse(fs.readFileSync(path.join(d, 'project.json'), 'utf8')) } catch { return {} } };
const lossyList = b => b.sources.map(([r, f]) => source(r, f)).filter(s => s.fault);
// the maker's yes to a lossy source covers the files it was said about, never the next one
function lossyWords(d, files, words) {
  if (words !== undefined && !(typeof words === 'string' && words.trim())) throw Error('--lossy-ok needs the maker\'s own words: --lossy-ok "why only an MP3 exists"');
  const f = path.join(d, 'project.json'), p = project(d); let kept = p.lossy_ok;
  if (words && files.length) { kept = { why: words.trim(), files }; if (fs.existsSync(f)) fs.writeFileSync(f, JSON.stringify({ ...p, lossy_ok: kept }, null, 2) + '\n') }
  return kept?.why && files.every(x => (kept.files || []).includes(x)) ? kept.why : '';
}

export function deliver(d, o = {}) {
  const out = path.resolve(o.out || path.join(d, 'out', 'stems')), said = k => typeof o[k] === 'string' ? o[k].trim() : '';
  const put = r => { fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(path.join(out, 'stems.json'), JSON.stringify(r, null, 1) + '\n'); return { ...r, out } };
  if (o.none !== undefined && !said('none')) throw Error('--none needs the maker\'s own words: --none "why there are no parts"');
  lossyWords(d, [], o['lossy-ok']); // a bare --lossy-ok stops before any work
  if (project(d).silent) return { status: 'silent', out, faults: [] };
  if (o.none) return put({ status: 'none', said: said('none'), faults: [] });
  const hand = ['dialogue', 'music', 'effects'].filter(k => o[k]), b = hand.length ? { parts: Object.fromEntries(hand.map(k => [k, [path.resolve(o[k])]])), sources: hand.map(k => [k, path.resolve(o[k])]), mix: o.mix && path.resolve(o.mix) } : book(d);
  const missing = t => ({ status: 'missing', out, faults: [t] });
  if (!b || !Object.keys(b.parts).length) return missing('no parts of the mix to deliver: run mix.mjs again (it saves them in sound/), give your editor\'s own with --dialogue --music --effects --mix, or have the maker say they are gone: --none "why"');
  if (!b.mix || !fs.existsSync(b.mix)) return missing('no full mix to hold the parts against: sound/mix.wav, or --mix <file>');
  for (const f of Object.values(b.parts).flat()) if (!fs.existsSync(f)) return missing(`${path.basename(f)} is missing: run mix.mjs again`);

  const tmp = tmpDir(), raw = k => path.join(tmp, k + '.f32'), F = ['-ar', String(RATE), '-ac', '2', '-c:a', 'pcm_f32le', '-f', 'f32le'];
  ff(['-i', b.mix, '-map', '0:a:0', ...F, raw('mix')]); const n = fs.statSync(raw('mix')).size / 8;
  const roles = ['dialogue', 'music', 'effects'].filter(k => b.parts[k]);
  for (const k of roles) { const P = b.parts[k]; ff([...P.flatMap(p => ['-i', p]), '-filter_complex', P.map((_, i) => `[${i}:a:0]aformat=sample_fmts=flt:sample_rates=${RATE}:channel_layouts=stereo[p${i}]`).join(';') + ';' + P.map((_, i) => `[p${i}]`).join('') + (P.length > 1 ? `amix=inputs=${P.length}:duration=longest:normalize=0,` : '') + `apad,atrim=end_sample=${n}[o]`, '-map', '[o]', ...F, raw(k)]) }
  const lossyMix = !lossless(audio(b.mix)?.codec_name), c = compare(roles.map(raw), raw('mix'), roles[0] === 'dialogue' && roles.length > 1), faults = [];
  const [res, sec] = lossyMix ? [LIMIT.lossyResidual, LIMIT.lossySecond] : [LIMIT.residual, LIMIT.second];
  if (c.silent) faults.push('the mix is silent');
  else if (c.residual > res || c.worst.off > sec) faults.push(`the parts do not add up to ${path.basename(b.mix)}: what is left over is ${c.residual} dB (limit ${res}), worst at ${c.worst.at} s (${c.worst.off} dB off, limit ${sec}). A part is missing, from another mix, or out of step`);
  if (!c.silent) {
    for (const x of b.changed || []) faults.push(`${x} is not the part mix.mjs saved: it was changed after the mix. Run mix.mjs again`);
    const hush = roles.filter((_, i) => c.part[i].silent); if (hush.length) faults.push(`${hush.join(' and ')} ${hush.length > 1 ? 'are' : 'is'} silent from start to end: export it again, or leave it out if the film has none`);
    if (c.holes.length) { const [a, z] = c.holes[0], gone = roles.filter((_, i) => !c.part[i].silent && c.part[i].gaps.some(g => g[0] < z && g[1] > a)); faults.push(`something in the mix is missing at ${when(c.holes)}: no part has it${gone.length ? ` (${gone.join(' and ')} ${gone.length > 1 ? 'are' : 'is'} silent there)` : ''}`) }
  }
  // a mix that was changed as a whole (an equaliser, a lossy copy) leaves more behind than a quiet part holds: that part is not vouched for
  const unheard = c.silent ? [] : roles.flatMap((k, i) => c.part[i].blind && !c.part[i].silent ? [`${k} is too quiet to hold against this mix, which was changed as a whole after the parts were added: a hole in it would not show. Listen to ${FILES[k]} alone${c.part[i].gaps.length ? `. It is silent at ${when(c.part[i].gaps)}` : ''}`] : []);
  if (c.voiceInMe > LIMIT.voiceInMe) faults.push(`the voice is still in the music and effects (${c.voiceInMe} alike, limit ${LIMIT.voiceInMe}): a dub over it would speak twice`);
  const sources = b.sources.map(([r, f]) => source(r, f)), lossy = sources.filter(s => s.fault).map(s => s.fault);
  if (lossyMix) lossy.push(`${path.basename(b.mix)} itself is a lossy file: hand over the WAV the mix was written to`);
  // one part alone can stand higher than the mix (the mix has a limiter): then every file goes down by the same amount, so they still add up
  const trim = Math.min(0, Math.floor((-0.2 - 20 * Math.log10(c.peak || 1)) * 10) / 10), files = {}, why = lossy.length ? lossyWords(d, [...sources.filter(s => s.fault).map(s => path.basename(s.file)), ...(lossyMix ? [path.basename(b.mix)] : [])], o['lossy-ok']) : '';
  if (!faults.length) {
    fs.mkdirSync(out, { recursive: true });
    const write = (k, ins) => { const f = path.join(out, FILES[k]);
      ff([...ins.flatMap(x => ['-f', 'f32le', '-ar', String(RATE), '-ac', '2', '-i', raw(x)]), '-filter_complex', ins.map((_, i) => `[${i}:a]`).join('') + (ins.length > 1 ? `amix=inputs=${ins.length}:duration=longest:normalize=0,` : '') + `volume=${trim}dB[o]`, '-map', '[o]', '-c:a', 'pcm_s24le', '-bitexact', f]);
      files[k] = { file: FILES[k], sha256: sha(f), ...level(f) } };
    for (const k of roles) write(k, [k]);
    const me = roles.filter(k => k !== 'dialogue'); if (me.length) write('me', me);
    write('mix', ['mix']);
  }
  const status = faults.length ? 'fault' : lossy.length ? (why ? 'lossy-said' : 'lossy') : 'ok';
  // a refusal is written down too, so an older pass in the folder can never stand for this mix
  return put({ status, rate: RATE, bits: 24, samples: n, seconds: +(n / RATE).toFixed(3), left_over_db: c.residual, worst_second: c.worst, voice_in_me: c.voiceInMe, trim_db: trim, mix_sha256: sha(b.mix), files, sources, lossy, unheard, faults, ...(why ? { said: why } : {}) });
}
// the delivered files themselves: there, 24-bit, equally long, unchanged
function filesBad(dir) {
  const f = path.join(dir, 'stems.json'); if (!fs.existsSync(f)) return { bad: ['no stems.json: node scripts/stems.mjs deliver <project>'], j: {} };
  const j = JSON.parse(fs.readFileSync(f, 'utf8')), bad = [...(j.faults || [])]; if (j.status === 'none') return { bad, j };
  for (const v of Object.values(j.files || {})) { const p = path.join(dir, v.file); if (!fs.existsSync(p)) { bad.push(v.file + ' is missing'); continue }
    const a = audio(p), n = samples(p); if (a?.codec_name !== 'pcm_s24le' || +a.sample_rate !== RATE) bad.push(`${v.file} is ${a?.codec_name} at ${a?.sample_rate} Hz, not 24-bit at ${RATE}`);
    if (n !== j.samples) bad.push(`${v.file} is ${n} samples long and the mix ${j.samples}: it will drift or end early`);
    if (sha(p) !== v.sha256) bad.push(`${v.file} was changed after it was delivered`) }
  if (!j.files?.mix) bad.push('no ' + FILES.mix);
  return { bad, j };
}
export function checkStems(dir) { const { bad, j } = filesBad(dir); if (j.status === 'lossy') bad.push(...j.lossy); return bad }
const ready = dir => { const { bad, j } = filesBad(dir); if (j.status === 'none') bad.push('the maker said there are none'); if (bad.length) throw Error('The stems are not ready: ' + bad.join('; ')); return { n: j.samples, has: k => !!j.files[k], at: k => path.join(dir, FILES[k]) } };

// a new balance needs its own headroom: written as it comes, measured, then turned down as a whole when a peak would clip
function render(ins, graph, out) {
  const t = path.join(tmpDir(), 'full.wav'); ff([...ins, '-filter_complex', graph, '-map', '[o]', '-c:a', 'pcm_f32le', '-rf64', 'auto', '-ar', String(RATE), t]);
  const down = Math.min(0, +(-1 - level(t).peak).toFixed(1)); ff(['-i', t, '-af', `volume=${down}dB`, '-c:a', 'pcm_s24le', '-rf64', 'auto', out]); return down;
}
// surround: a bed made from the stems. The dialogue sits in the centre speaker alone; folded back to two speakers it is the stereo mix again.
export function surround(dir, layout = '5.1', to) {
  if (!['5.1', '7.1'].includes(layout)) throw Error('--layout is 5.1 or 7.1 (Dolby Atmos needs Dolby\'s own tools; nothing here makes it)');
  const { n, has, at } = ready(dir), out = to ? path.resolve(to) : path.join(dir, `bed-${layout}.wav`), ins = [], fc = [], mix = [], back = layout === '5.1' ? ['BL', 'BR'] : ['BL', 'BR', 'SL', 'SR'], share = back.length === 2 ? 1 : Math.SQRT1_2;
  // the rear is a quiet copy 12 ms late, so the ear keeps the sound in front; the front gives up as much power as the rear takes
  const add = (k, rear, lfe) => { const i = ins.length / 2, f = Math.sqrt(1 - rear * rear / 2).toFixed(4), r = (rear * share).toFixed(4); ins.push('-i', at(k));
    fc.push(`[${i}:a]asplit=3[${k}a][${k}b][${k}c]`, `[${k}a]pan=${layout}|FL=${f}*FL|FR=${f}*FR[${k}1]`, `[${k}b]adelay=12|12,pan=${layout}|${back.map((c, j) => `${c}=${r}*${j % 2 ? 'FR' : 'FL'}`).join('|')}[${k}2]`, `[${k}c]lowpass=f=80,lowpass=f=80,pan=${layout}|LFE=${lfe}*FL+${lfe}*FR[${k}3]`); mix.push(`[${k}1]`, `[${k}2]`, `[${k}3]`) };
  if (has('dialogue')) { ins.push('-i', at('dialogue')); fc.push(`[0:a]pan=${layout}|FC=0.7071*FL+0.7071*FR[d]`); mix.push('[d]') }
  if (has('music')) add('music', 0.35, 0.1);
  if (has('effects')) add('effects', 0.5, 0.25);
  const down = render(ins, fc.join(';') + ';' + mix.join('') + (mix.length > 1 ? `amix=inputs=${mix.length}:duration=longest:normalize=0,` : '') + `apad,atrim=end_sample=${n}[o]`, out), lv = level(out), fold = path.join(tmpDir(), 'fold.wav'), rear = (0.7071 * share).toFixed(4), side = s => back.filter(c => c.endsWith(s)).map(c => `+${rear}*${c}`).join('');
  ff(['-i', out, '-af', `pan=stereo|FL=FL+0.7071*FC${side('L')}|FR=FR+0.7071*FC${side('R')}`, '-c:a', 'pcm_f32le', fold]);
  const off = +(level(fold).lufs - level(at('mix')).lufs - down).toFixed(1);
  if (Math.abs(off) > 1.5) throw Error(`Folded to two speakers the ${layout} bed is ${off} dB off the stereo mix (limit 1.5)`);
  return { out, channels: ['FL', 'FR', 'FC', 'LFE', ...back], lufs: lv.lufs, peak: lv.peak, foldOff: off, down };
}
// ambisonics: the whole sphere in four channels (AmbiX: W Y Z X, SN3D). A 360 player turns it with the viewer's head.
export function spatial(dir, list, to) {
  const { n, has, at } = ready(dir), out = to ? path.resolve(to) : path.join(dir, 'ambix.wav'), ins = [], fc = [], mix = [];
  const file = f => { ins.push('-i', f); return ins.length / 2 - 1 };
  const enc = (src, az, el, gain = 0, late = 0) => { const a = az * Math.PI / 180, e = el * Math.PI / 180, g = 10 ** (gain / 20), t = `[o${mix.length}]`; fc.push(`${src}${late ? `adelay=${Math.round(late * 1000)},` : ''}pan=4.0|${[1, Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)].map((x, i) => `c${i}=${(x * g).toFixed(6)}*c0`).join('|')}${t}`); mix.push(t) };
  const placed = list ? JSON.parse(fs.readFileSync(list, 'utf8')) : [];
  if (has('dialogue')) { const i = file(at('dialogue')); fc.push(`[${i}:a]pan=mono|c0=0.5*c0+0.5*c1[dm]`); enc('[dm]', 0, 0) }
  // with sounds placed one by one, the stereo effects would play them twice: they are left out
  for (const [k, w] of [['music', 45], ['effects', 70]]) if (has(k) && !(k === 'effects' && placed.length)) { const i = file(at(k)); fc.push(`[${i}:a]channelsplit=channel_layout=stereo[${k}l][${k}r]`); enc(`[${k}l]`, w, 0, -3); enc(`[${k}r]`, -w, 0, -3) }
  placed.forEach((p, j) => { const who = `sound ${j + 1} in ${path.basename(list)}`, f = path.resolve(path.dirname(list), String(p.file || ''));
    if (!p.file || !fs.existsSync(f)) throw Error(`${who}: no file ${p.file}`);
    for (const k of ['at', 'az']) if (!Number.isFinite(p[k])) throw Error(`${who} (${p.file}) has no number for "${k}"`);
    if (p.at < 0 || p.at * RATE >= n) throw Error(`${who} (${p.file}) starts at ${p.at} s, outside the film (${(n / RATE).toFixed(1)} s)`);
    const i = file(f); fc.push(`[${i}:a]aformat=sample_rates=${RATE}:channel_layouts=mono[s${j}]`); enc(`[s${j}]`, p.az, p.el || 0, p.gain || 0, p.at) });
  const down = render(ins, fc.join(';') + ';' + mix.join('') + (mix.length > 1 ? `amix=inputs=${mix.length}:duration=longest:normalize=0,` : '') + `apad,atrim=end_sample=${n}[o]`, out);
  return { out, peak: level(out).peak, placed: placed.length, down };
}

function selfTest() {
  const fail = [], ok = (c, m) => { if (!c) fail.push(m) }, root = fs.mkdtempSync(path.join(os.tmpdir(), 'stems test ')), here = fileURLToPath(import.meta.url), T = 6;
  const q = (f, ...a) => spawnSync(process.execPath, [f === here ? f : fileURLToPath(new URL(f, import.meta.url)), ...a], { encoding: 'utf8' }), me = (...a) => q(here, ...a), said = r => (r.stdout + r.stderr).trim();
  const w = (f, expr) => ff(['-f', 'lavfi', '-i', `aevalsrc='${expr}':s=48000:d=${T}`, '-c:a', 'pcm_s24le', f]), src = path.join(root, 'src'), s = f => path.join(src, f);
  const film = name => { const d = path.join(root, name); fs.mkdirSync(path.join(d, 'sound'), { recursive: true }); fs.writeFileSync(path.join(d, 'project.json'), '{"title":"x"}'); return d };
  const mixed = (name, a) => { const d = film(name), r = q('./mix.mjs', ...Object.entries(a).flatMap(([k, f]) => ['--' + k, f]), path.join(d, 'sound', 'mix.wav')); if (r.status) fail.push(name + ': mix.mjs ' + said(r)); return d }, stems = d => path.join(d, 'out', 'stems'), copy = name => { const e = film(name); fs.cpSync(path.join(d, 'sound'), path.join(e, 'sound'), { recursive: true }); return e };
  const chan = (f, n) => { const b = spawnSync('ffmpeg', ['-v', 'error', '-i', f, '-c:a', 'pcm_f32le', '-f', 'f32le', '-'], { maxBuffer: 1 << 28 }).stdout, x = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); return Array.from({ length: n }, (_, c) => { let e = 0; for (let i = c; i < x.length; i += n) e += x[i] * x[i]; return dB(e / (x.length / n)) }) }, show = c => c.map(v => v.toFixed(0)).join(' ');
  // a voice that speaks and rests, a wide noisy song, hits and room noise: four sounds that are nothing alike
  fs.mkdirSync(src);
  w(s('voice.wav'), '0.35*sin(2*PI*180*t)*(0.6+0.4*sin(2*PI*4*t))*lt(mod(t,3),2)+0.02*(random(0)-0.5)'); w(s('song.wav'), '0.2*sin(2*PI*330*t)*(0.7+0.3*sin(2*PI*1.5*t))+0.15*(random(1)-0.5)|0.2*sin(2*PI*440*t)+0.15*(random(2)-0.5)');
  w(s('fx.wav'), '0.5*sin(2*PI*70*t)*exp(-8*mod(t,2))+0.2*(random(3)-0.5)*exp(-20*mod(t,2))'); w(s('room.wav'), '0.02*(random(4)-0.5)');
  const ALL = { voice: s('voice.wav'), music: s('song.wav'), sfx: s('fx.wav'), ambience: s('room.wav') };
  const d = mixed('good', ALL), r = me('deliver', d), out = stems(d), snd = k => path.join(d, 'sound', k);
  ok(r.status === 0 && /STEMS PASS/.test(r.stdout), 'a mix from lossless files gives its stems: ' + said(r));
  ok(Object.values(FILES).every(f => fs.existsSync(path.join(out, f)) && audio(path.join(out, f)).codec_name === 'pcm_s24le' && samples(path.join(out, f)) === samples(snd('mix.wav'))), 'five files, 24-bit, 48 kHz, as long as the mix to the sample');
  { const a = k => path.join(out, FILES[k]), f = path.join(root, 'left.wav'); ff(['-i', a('dialogue'), '-i', a('me'), '-i', a('mix'), '-filter_complex', '[2:a]volume=-1[n];[0:a][1:a][n]amix=inputs=3:normalize=0[o]', '-map', '[o]', '-c:a', 'pcm_f32le', f]); const c = chan(f, 2); ok(c.every(v => v < -45), 'dialogue plus M&E, minus the mix, is all but silence: ' + show(c)) }
  ok(me('check', out).status === 0, 'delivered stems pass their own check');
  { const f = path.join(out, FILES.music), keep = fs.readFileSync(f), t = path.join(root, 'cut.wav'); ff(['-i', f, '-t', '5', '-c:a', 'pcm_s24le', t]); fs.copyFileSync(t, f); const c = me('check', out); ok(c.status === 2 && /drift or end early/.test(c.stdout), 'a stem cut short is caught: ' + said(c)); fs.writeFileSync(f, keep) }
  { // a loud mix, limited: the voice alone would clip, so all of it goes down together
    const v = path.join(root, 'v.wav'), m = path.join(root, 'm.wav'), x = path.join(root, 'x.wav'), e = film('loud'); ff(['-f', 'lavfi', '-i', `sine=frequency=200:sample_rate=48000:duration=${T}`, '-af', 'volume=14,aformat=channel_layouts=stereo', '-c:a', 'pcm_f32le', v]); ff(['-i', v, '-af', 'volume=-0.5', '-c:a', 'pcm_f32le', m]); ff(['-i', v, '-af', 'volume=0.5', '-c:a', 'pcm_f32le', x]);
    const y = me('deliver', e, '--effects', v, '--music', m, '--mix', x), j = y.status === 0 ? JSON.parse(fs.readFileSync(path.join(stems(e), 'stems.json'), 'utf8')) : {}; ok(j.trim_db < -1 && Object.values(j.files).every(f => f.peak < 0), 'a part louder than full scale is turned down with the rest, never clipped: ' + said(y)) }
  // planted: a second gone from a part, a part left out, the whole mix as "music", the voice left in the music
  { const e = copy('hole'), f = path.join(e, 'sound', 'music.wav'), t = path.join(root, 'h.wav'); ff(['-i', f, '-af', "volume=0:enable='between(t,2,3)'", '-c:a', 'pcm_f32le', t]); fs.copyFileSync(t, f); const x = me('deliver', e); ok(x.status === 2 && /do not add up/.test(x.stdout) && !fs.existsSync(path.join(stems(e), 'music.wav')), 'a second missing from the music is refused and nothing is handed over: ' + said(x)) }
  { const e = copy('left out'), f = path.join(e, 'sound', 'mix-stems.json'), j = JSON.parse(fs.readFileSync(f, 'utf8')); delete j.sfx; fs.writeFileSync(f, JSON.stringify(j)); const x = me('deliver', e); ok(x.status === 2 && /do not add up/.test(x.stdout), 'effects left out are refused: ' + said(x)) }
  { const x = me('deliver', film('spill'), '--dialogue', snd('mixed-voice.wav'), '--music', snd('mix.wav'), '--mix', snd('mix.wav')); ok(x.status === 2 && /do not add up/.test(x.stdout), 'the whole mix handed in as "music" is refused: ' + said(x));
    const half = path.join(root, 'half.wav'), rest = path.join(root, 'rest.wav'); ff(['-i', snd('mixed-voice.wav'), '-af', 'volume=0.6', '-c:a', 'pcm_f32le', half]); ff(['-i', snd('mix.wav'), '-i', half, '-filter_complex', '[1:a]volume=-1[n];[0:a][n]amix=inputs=2:normalize=0[o]', '-map', '[o]', '-c:a', 'pcm_f32le', rest]);
    const y = me('deliver', film('spill2'), '--dialogue', half, '--music', rest, '--mix', snd('mix.wav')); ok(y.status === 2 && /still in the music and effects/.test(y.stdout), 'parts that add up with the voice left in the music are refused: ' + said(y)) }
  // the same slips in a film of three minutes with the music far under the voice, where neither the whole-film figure nor a second's loudness moves
  { const L = 180, lv = path.join(root, 'long-voice.wav'), lm = path.join(root, 'long-song.wav'), e = film('long'), pt = k => path.join(e, 'sound', k), mx = pt('mix.wav');
    for (const [a, b] of [['voice.wav', lv], ['song.wav', lm]]) ff(['-stream_loop', '-1', '-i', s(a), '-t', String(L), '-c:a', 'pcm_s24le', b]);
    const x = q('./mix.mjs', '--voice', lv, '--music', lm, mx); if (x.status) fail.push('long: mix.mjs ' + said(x));
    const y = me('deliver', e); ok(y.status === 0 && /STEMS PASS: /.test(y.stdout), 'a three-minute narrated film delivers: ' + said(y));
    const holed = path.join(root, 'holed.wav'), none = path.join(root, 'none.wav'), bus = path.join(root, 'bus.wav'), whole = fs.readFileSync(pt('music.wav')), hand = (name, m, mix = mx) => me('deliver', film(name), '--dialogue', pt('mixed-voice.wav'), '--music', m, '--mix', mix);
    ff(['-i', pt('music.wav'), '-af', "volume=0:enable='between(t,60,65)'", '-c:a', 'pcm_f32le', holed]); ff(['-i', pt('music.wav'), '-af', 'volume=0', '-c:a', 'pcm_f32le', none]);
    const h = hand('long hole', holed); ok(h.status === 2 && /missing at 60 to 65 s/.test(h.stdout) && !fs.existsSync(path.join(stems(path.join(root, 'long hole')), 'music.wav')), 'five seconds gone from music under a voice are refused, with the time: ' + said(h));
    const g = hand('long whole', pt('music.wav')); ok(g.status === 0 && /STEMS PASS: /.test(g.stdout), 'the same parts whole pass by hand too: ' + said(g));
    const n = hand('long none', none); ok(n.status === 2 && /music is silent from start to end/.test(n.stdout), 'a music part with nothing in it is refused: ' + said(n));
    // a voice that never rests, and the music gone for most of the film: the hole must not count as the film's usual second
    const [tv, tm, tx, th] = ['tv', 'tm', 'tx', 'th'].map(k => path.join(root, k + '.wav')); ff(['-f', 'lavfi', '-i', "aevalsrc='0.3*sin(2*PI*180*t)*(0.7+0.3*sin(2*PI*4*t))':s=48000:d=60", '-c:a', 'pcm_f32le', '-ac', '2', tv]); ff(['-i', lm, '-t', '60', '-af', 'volume=-28dB', '-c:a', 'pcm_f32le', tm]);
    ff(['-i', tv, '-i', tm, '-filter_complex', 'amix=inputs=2:normalize=0', '-c:a', 'pcm_s24le', tx]); ff(['-i', tm, '-af', "volume=0:enable='between(t,15,55)'", '-c:a', 'pcm_f32le', th]);
    const o = me('deliver', film('long most'), '--dialogue', tv, '--music', th, '--mix', tx); ok(o.status === 2 && /missing at 15 to 55 s/.test(o.stdout), 'music gone for most of the film is refused: ' + said(o));
    // an equaliser over another editor's whole mix leaves more behind than this music: said out loud, never a plain pass
    ff(['-i', mx, '-af', 'equalizer=f=1000:t=q:w=1:g=1', '-c:a', 'pcm_s24le', bus]); const z = hand('long bus', holed, bus); ok(!/STEMS PASS: /.test(z.stdout) && /music/.test(z.stdout) && /silent at 6[01] to 65 s/.test(z.stdout), 'a mix changed as a whole cannot vouch for quiet music, and the silence is named: ' + said(z));
    fs.copyFileSync(holed, pt('music.wav')); const c = me('deliver', e); ok(c.status === 2 && /music\.wav is not the part mix\.mjs saved/.test(c.stdout), 'a part changed after the mix is known by its checksum: ' + said(c)); fs.writeFileSync(pt('music.wav'), whole) }
  // lossy sources: an MP3 by name, an MP3 turned into a WAV, and the maker's words
  ff(['-i', s('song.wav'), '-c:a', 'libmp3lame', '-b:a', '128k', s('song.mp3')]); ff(['-i', s('song.mp3'), '-c:a', 'pcm_s24le', s('was-mp3.wav')]);
  { const e = mixed('mp3', { ...ALL, music: s('song.mp3') }), x = me('deliver', e); ok(x.status === 2 && /song\.mp3 \(music\) is MP3, a lossy copy/.test(x.stdout) && !/STEMS PASS/.test(x.stdout), 'an MP3 in the mix is named and not passed: ' + said(x)); ok(me('sources', e).status === 2 && me('check', stems(e)).status === 2, 'and sources and check say it too');
    ok(me('deliver', e, '--lossy-ok').status === 1, 'a bare --lossy-ok is refused'); const y = me('deliver', e, '--lossy-ok', 'the library only sells MP3'); ok(y.status === 0 && /NOT lossless/.test(y.stdout) && !/STEMS PASS/.test(y.stdout), 'with the maker\'s words it is delivered, marked not lossless: ' + said(y));
    ok(me('sources', e).status === 0, 'the words are kept for that file'); const g = path.join(e, 'sound', 'mix-stems.json'), j = JSON.parse(fs.readFileSync(g, 'utf8')); j.voice.from = s('was-mp3.wav'); fs.writeFileSync(g, JSON.stringify(j)); ok(me('sources', e).status === 2, 'and do not cover the next lossy file') }
  { const e = copy('hidden'), f = path.join(e, 'sound', 'mix-stems.json'), j = JSON.parse(fs.readFileSync(f, 'utf8')); j.music.from = s('was-mp3.wav'); fs.writeFileSync(f, JSON.stringify(j)); const x = me('sources', e); ok(x.status === 2 && /stops dead at 1[5-9]\.\d kHz/.test(x.stdout), 'an MP3 saved as WAV is found by its cliff: ' + said(x)) }
  ok(me('sources', d).status === 0, 'real lossless sounds have no cliff: ' + said(me('sources', d)));
  { const e = film('nothing'), x = me('deliver', e); ok(x.status === 2 && /run mix\.mjs again/.test(x.stdout), 'no parts is a stop, not a pass: ' + said(x)) }
  // surround and ambisonics, measured
  for (const [l, n] of [['5.1', 6], ['7.1', 8]]) { const x = me('surround', out, '--layout', l), f = path.join(out, `bed-${l}.wav`), c = x.status === 0 ? chan(f, n) : []; ok(c.length && audio(f).channels === n && c.slice(4).every(v => v > -60 && v < c[0] - 5), `${l}: made, the rear plays and is quieter than the front: ` + (show(c) || said(x))) }
  const one = mixed('voice only', { voice: s('voice.wav') }), so = stems(one); ok(me('deliver', one).status === 0, 'a film with only a voice delivers');
  { const x = me('surround', so), c = x.status === 0 ? chan(path.join(so, 'bed-5.1.wav'), 6) : []; ok(c[2] > -40 && [0, 1, 3, 4, 5].every(i => c[i] < -100), 'the dialogue is in the centre speaker alone: ' + (show(c) || said(x))) }
  { const x = me('spatial', so), c = x.status === 0 ? chan(path.join(so, 'ambix.wav'), 4) : []; ok(Math.abs(c[0] - c[3]) < 0.1 && c[1] < -100 && c[2] < -100, 'a voice straight ahead is in W and X alone: ' + (show(c) || said(x))) }
  { const hush = path.join(root, 'hush.wav'); ff(['-f', 'lavfi', '-i', `sine=frequency=60:sample_rate=48000:duration=${T}`, '-af', 'volume=-35dB', '-c:a', 'pcm_s24le', hush]); const e = film('left'), y = me('deliver', e, '--effects', hush, '--mix', hush), at = (n, o) => { const f = path.join(root, n); fs.writeFileSync(f, JSON.stringify([{ file: 'src/fx.wav', ...o }])); return f };
    const x = me('spatial', stems(e), '--at', at('left.json', { at: 1, az: 90, el: 0 })), c = x.status === 0 ? chan(path.join(stems(e), 'ambix.wav'), 4) : []; ok(Math.abs(c[0] - c[1]) < 0.1 && c[2] < -100 && c[3] < -90, 'a sound placed to the left is in W and Y alone: ' + (show(c) || said(x) + said(y)));
    ok(me('spatial', out, '--at', at('late.json', { at: 99, az: 0 })).status === 1 && me('spatial', out, '--at', at('none.json', { at: 1 })).status === 1, 'a sound after the end, or with no direction, is refused') }
  ok(/Dolby/.test(said(me('surround', out, '--layout', 'atmos'))), 'Atmos is refused by name');
  fs.rmSync(root, { recursive: true, force: true });
  if (fail.length) { console.log('stems self-test: FAIL\n- ' + fail.join('\n- ')); process.exit(1) }
  console.log('stems self-test: ok (parts add up to the mix; holes, left-out parts and a voice in the M&E refused; MP3s found even as WAV; 5.1, 7.1 and ambisonics measured)');
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  const [cmd, ...rest] = process.argv.slice(2), o = {}, pos = []; for (let i = 0; i < rest.length; i++) if (rest[i].startsWith('--')) o[rest[i].slice(2)] = rest[i + 1] !== undefined && !rest[i + 1].startsWith('--') ? rest[++i] : true; else pos.push(rest[i]);
  const dir = pos[0] && path.resolve(pos[0]); if (dir && !fs.existsSync(dir)) throw Error('No folder at ' + dir);
  if (cmd === 'test') selfTest();
  else if (cmd === 'deliver' && dir) {
    const r = deliver(dir, o);
    for (const v of Object.values(r.files || {})) console.log(`${v.file.padEnd(22)} ${v.lufs} LUFS, peak ${v.peak} dB`);
    if (r.seconds) console.log(`${r.seconds} s, 48 kHz, 24-bit. The parts against the mix: ${r.left_over_db} dB left over, worst second ${r.worst_second.off} dB off${r.trim_db ? `. Every file is ${-r.trim_db} dB under the mix, so that none clips` : ''}`);
    if (r.unheard?.length) console.log('NOT CHECKED:\n- ' + r.unheard.join('\n- '));
    if (r.status === 'ok') console.log(`STEMS PASS${r.unheard?.length ? ', except what is not checked above' : ''}: ${r.out}`);
    else if (r.status === 'silent') console.log('STEMS PASS: the project is silent on purpose, so it has none');
    else if (r.status === 'none') console.log(`STEMS: none, in the maker's words: "${r.said}"`);
    else if (r.status === 'lossy-said') console.log(`STEMS DELIVERED, NOT lossless, in the maker's words: "${r.said}"\n- ` + r.lossy.join('\n- ') + '\n' + r.out);
    else { console.log(`STEMS FAIL: ${r.status === 'lossy' ? 'a lossy source is in the mix (the stems are written, marked not lossless)' : 'nothing handed over'}\n- ` + [...r.faults, ...(r.lossy || [])].join('\n- ') + (r.status === 'lossy' ? '\nGet the WAV and mix again, or have the maker say why not: --lossy-ok "..."' : '')); process.exit(2) }
  } else if (cmd === 'sources' && dir) {
    const b = book(dir); if (!b) { console.log('Sources: not judged, no sound/mix-stems.json (mix.mjs writes it)'); process.exit(3) }
    const bad = lossyList(b), why = bad.length ? lossyWords(dir, bad.map(s => path.basename(s.file)), o['lossy-ok']) : ''; console.log(`Sources: ${b.sources.length} sounds in the mix, ${bad.length} lossy or not proven lossless${why ? ` (the maker: "${why}")` : ''}`);
    if (bad.length) console.log('- ' + bad.map(s => s.fault).join('\n- ')); if (bad.length && !why) { console.log('Get the WAV, or have the maker say why not: node scripts/stems.mjs sources ' + dir + ' --lossy-ok "..."'); process.exit(2) }
  } else if (cmd === 'check' && dir) { const bad = checkStems(dir), j = JSON.parse(fs.existsSync(path.join(dir, 'stems.json')) ? fs.readFileSync(path.join(dir, 'stems.json'), 'utf8') : '{}'); console.log(bad.length ? 'STEMS FAIL\n- ' + bad.join('\n- ') : j.status === 'none' ? `STEMS: none, in the maker's words: "${j.said}"` : `${j.unheard?.length ? 'NOT CHECKED:\n- ' + j.unheard.join('\n- ') + '\n' : ''}STEMS ${j.status === 'lossy-said' ? 'WHOLE, NOT lossless' : 'PASS'}${j.unheard?.length ? ', except what is not checked above' : ''}: ${dir}`); process.exit(bad.length ? 2 : 0) }
  else if (cmd === 'surround' && dir) { const r = surround(dir, o.layout || '5.1', o.out); console.log(`${r.channels.length} channels (${r.channels.join(' ')}), ${r.lufs} LUFS, peak ${r.peak} dB; folded to two speakers it is ${r.foldOff} dB off the stereo mix${r.down ? `; turned down ${-r.down} dB as a whole for headroom` : ''}\n${r.out}\nA bed made by rule, not by a mixer in a cinema, and not Dolby Atmos. Hear it on real speakers before a cinema plays it.`) }
  else if (cmd === 'spatial' && dir) { const r = spatial(dir, o.at && path.resolve(o.at), o.out); console.log(`First-order ambisonics (AmbiX, W Y Z X, SN3D), ${r.placed} sound${r.placed === 1 ? '' : 's'} placed by hand, peak ${r.peak} dB${r.down ? `; turned down ${-r.down} dB as a whole for headroom` : ''}\n${r.out}\nFor YouTube 360: put it in the 360 film as its sound, then add the 360 and spatial tags with Google's Spatial Media Metadata Injector (free, Apache-2.0). Listen on headphones, turning your head.`) }
  else { console.log('node scripts/stems.mjs deliver|sources <project> | check|surround|spatial <stems folder> | test'); process.exit(1) }
}
