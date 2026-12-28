#!/usr/bin/env node
// A live broadcast, rehearsed before it is live: the running order as a sheet, and a real rehearsal in which every source is sent out at
// true speed to a receiver on this same computer (127.0.0.1, never the internet), then the received stream is measured, not the source.
// guides/publishing.md, "Going live". Needs ffmpeg.
//   node scripts/live.mjs sheet <project>       writes live.md, the running order to fill in
//   node scripts/live.mjs rehearse <project> [--seconds 8] [--size 1920x1080] [--fps 30] [--bitrate 6000]     sends each row's source and
//        each backup for that long, measures what arrived, writes live/rehearsal.json and live/rehearsal.md; exit 2 names every fault
//   node scripts/live.mjs check <project>       exit 0 only while the running order is sound and its last rehearsal passed and still stands:
//        a changed sheet or file asks for a new one. The publish stage of a project with a live.md runs it by itself
//   node scripts/live.mjs test
// It never goes live, and holds no stream key: the maker presses that button. A camera or a screen in the running order is named and left
// to the maker's own rehearsal in their streaming app (OBS and others), as is the real internet line.
import './oops.js'; // plain-English errors
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { tables, probe, loud } from './specs.mjs';

const SHEET = `# Live: ______

Times count from the start of the stream (m:ss). A source is a file in this project, or camera, or screen. A backup is always a file:
what goes out within seconds when the source dies.

## Running order
| Time | What | Source | Backup | Who |
|---|---|---|---|---|
<!-- | 0:00 | The opening card and music | live/opening.mp4 | live/hold.mp4 | the maker | -->

## Before the start
| Thing | Answer |
|---|---|
| Who watches the chat, and removes what must go | |
| What is said and shown if the stream drops | |
| Music and footage cleared for live use too | |
| The second internet line | |
| Who presses start, and who presses stop | |
`;
const secs = t => { const m = /^(?:(\d+):)?(\d{1,2}):(\d\d)$/.exec(String(t).trim()); return m ? +(m[1] || 0) * 3600 + +m[2] * 60 + +m[3] : NaN }, blank = c => !c || /^(-|\?|tbd|todo|_+)$/i.test(c) || /<!--/.test(c), HAND = /^(camera|screen|guest|phone|microphone)\b/i;
export function readOrder(text) {
  const T = tables(text), order = T.tables.find(t => /^running order/i.test(t.h)), before = T.tables.find(t => /^before the start/i.test(t.h)), bad = [], rows = (order?.rows || []).filter(r => !/<!--/.test(r[0])).map(([time = '', what = '', source = '', backup = '', who = '']) => ({ time, what, source, backup, who, at: secs(time) }));
  if (!rows.length) bad.push('the running order is empty: one row for each thing the viewer sees, from the opening card to the goodbye');
  rows.forEach((r, i) => {
    const n = `${r.time || 'row ' + (i + 1)} "${r.what || 'no name'}"`; if (isNaN(r.at)) bad.push(`${n}: write its time as m:ss from the start of the stream`); if (i && r.at <= rows[i - 1].at) bad.push(`${n} starts at or before the row above it (${rows[i - 1].time})`); if (blank(r.what)) bad.push(`${n}: what does the viewer see?`); if (blank(r.source)) bad.push(`${n}: no source`);
    if (blank(r.backup)) bad.push(`${n}: no backup: when its source dies, the viewer sees nothing`); else if (HAND.test(r.backup)) bad.push(`${n}: its backup is a ${r.backup}: a backup is a file, ready to play`); else if (r.backup === r.source) bad.push(`${n}: its backup is its own source: if the file fails, both fail`); if (blank(r.who)) bad.push(`${n}: nobody is named to run it`) });
  if (rows.length && rows[0].at !== 0) bad.push(`the stream starts at ${rows[0].time}: the first row is 0:00 (an opening card while people arrive)`);
  for (const r of before?.rows || []) if (blank(r[1])) bad.push(`before the start: "${r[0]}" has no answer`); if (!before) bad.push('the "Before the start" table is gone: who watches the chat, what happens if the stream drops');
  return { rows, bad };
}
const fileOf = (d, c) => path.resolve(d, String(c).replace(/`/g, '').trim());
const stamp = (d, rows, text) => { const h = crypto.createHash('sha256').update(text); for (const c of rows.flatMap(r => [r.source, r.backup])) { if (blank(c) || HAND.test(c)) continue; const f = fileOf(d, c); h.update(c + (fs.existsSync(f) ? `${fs.statSync(f).size}@${Math.round(fs.statSync(f).mtimeMs)}` : 'gone')) } return h.digest('hex') };
const freePort = () => new Promise((yes, no) => { const s = net.createServer(); s.once('error', no); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => yes(p)) }) });
const run = (a, ms) => new Promise(done => { const p = spawn('ffmpeg', a, { stdio: ['ignore', 'ignore', 'pipe'] }); let e = ''; const t = setTimeout(() => p.kill(), ms); p.stderr.on('data', x => { e += x }); p.on('error', x => { clearTimeout(t); done({ s: 1, e: x.code === 'ENOENT' ? 'ffmpeg was not found: install it (guides/tools/ffmpeg.md)' : x.message }) }); p.on('close', s => { clearTimeout(t); done({ s, e }) }) });
// one source out and back: what a streaming app sends (H.264, a key frame every 2 s, constant bitrate, AAC), received whole on this computer
async function send(src, got, o) {
  const port = await freePort(), url = `rtmp://127.0.0.1:${port}/live/rehearsal`, [W, H] = o.size, long = probe(src), still = long.v && /png|mjpeg|webp/.test(long.v.codec_name);
  const rx = run(['-v', 'error', '-y', '-listen', '1', '-timeout', '20', '-f', 'flv', '-i', url, '-c', 'copy', got], (o.seconds + 40) * 1000); await new Promise(r => setTimeout(r, 1200)); const t0 = Date.now();
  const tx = await run(['-v', 'error', '-re', ...(still ? ['-loop', '1'] : ['-stream_loop', '-1']), '-i', src, ...(long.a ? [] : ['-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo']), '-t', String(o.seconds), '-map', '0:v:0', '-map', long.a ? '0:a:0' : '1:a', '-vf', `scale=${W}:${H}:force_original_aspect_ratio=decrease,pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2,fps=${o.fps},format=yuv420p`, '-c:v', 'libx264', '-preset', 'veryfast', '-b:v', o.bitrate + 'k', '-maxrate', o.bitrate + 'k', '-bufsize', 2 * o.bitrate + 'k', '-g', String(2 * o.fps), '-keyint_min', String(2 * o.fps), '-sc_threshold', '0', '-c:a', 'aac', '-b:a', '160k', '-ar', '48000', '-ac', '2', '-f', 'flv', url], (o.seconds + 40) * 1000); const took = (Date.now() - t0) / 1000; await rx;
  return { took, err: tx.s ? (tx.e.trim().split('\n').pop() || 'the sender stopped') : '', silent: !long.a };
}
// what arrived, measured
export function measure(f, o, took = 0) {
  const bad = [], p = fs.existsSync(f) ? probe(f) : { ok: false }; if (!p.ok || !p.v) return { bad: ['nothing arrived at the receiver'], facts: '' };
  const pk = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'packet=pts_time,flags,size', '-of', 'csv=p=0', f], { encoding: 'utf8', maxBuffer: 1 << 28 }).stdout.trim().split(/\r?\n/).map(l => l.split(',')).map(([t, a, b]) => /^\d+$/.test(a) ? { t: +t, n: +a, key: /K/.test(b || '') } : { t: +t, n: +b, key: /K/.test(a || '') }).filter(x => isFinite(x.t)).sort((a, b) => a.t - b.t);
  const n = pk.length, want = Math.round(o.seconds * o.fps), gap = Math.max(0, ...pk.slice(1).map((x, i) => x.t - pk[i].t)), keys = pk.filter(x => x.key).map(x => x.t), kgap = Math.max(0, ...keys.slice(1).map((t, i) => t - keys[i]), n && keys.length ? pk[n - 1].t - keys[keys.length - 1] : 0), kb = pk.reduce((s, x) => s + x.n, 0) * 8 / 1000 / Math.max(o.seconds, 0.1);
  if (n < want * 0.98) bad.push(`${want - n} of ${want} pictures never arrived`); if (gap > 3.5 / o.fps) bad.push(`the picture stood still for ${gap.toFixed(2)} s`); if (!keys.length || kgap > 4.05) bad.push(`${keys.length ? kgap.toFixed(1) + ' s between key frames' : 'no key frame'}: platforms ask for one every 2 s, 4 at most, or viewers wait to join`); if (kb > o.bitrate * 1.3) bad.push(`${Math.round(kb)} kbit/s arrived, over the ${o.bitrate} planned: the line chokes`);
  if (took > o.seconds * 1.25 + 3) bad.push(`${o.seconds} s took ${took.toFixed(1)} s to send: this computer cannot keep up live. Use a smaller size, or a hardware encoder in the streaming app`);
  let sound = ''; if (!p.a) bad.push('no sound arrived'); else { const L = loud(f); sound = isFinite(L.lufs) && L.lufs > -69 ? `${L.lufs} LUFS, peak ${L.peak} dBTP` : 'silence'; if (L.peak > 0) bad.push(`its sound peaks at ${L.peak} dBTP: it cracks. Bring it down before the show`) }
  return { bad, sound, facts: `${n} pictures, longest wait ${gap.toFixed(2)} s, key frame every ${kgap.toFixed(1)} s at most, ${Math.round(kb)} kbit/s, sound ${sound || 'none'}` };
}
export async function rehearse(d, o) {
  const text = fs.readFileSync(path.join(d, 'live.md'), 'utf8'), { rows, bad } = readOrder(text), L = [], hand = [], dir = path.join(d, 'live'); if (bad.length) return { bad, L, hand }; fs.mkdirSync(dir, { recursive: true });
  const jobs = new Map(); for (const r of rows) for (const [k, c] of [['source', r.source], ['backup', r.backup]]) { if (HAND.test(c)) { hand.push(`${r.time} ${r.what}: ${c}`); continue } const f = fileOf(d, c); if (!jobs.has(f)) jobs.set(f, { c, f, for: [] }); jobs.get(f).for.push(`${r.time} ${k}`) }
  for (const j of jobs.values()) {
    if (!fs.existsSync(j.f)) { bad.push(`${j.c} (${j.for.join(', ')}) is not there`); continue } const p = probe(j.f); if (!p.v) { bad.push(`${j.c} (${j.for.join(', ')}) has no picture: a stream needs one, even for music (a card)`); continue }
    const got = path.join(dir, `.received-${process.pid}.flv`); try { const s = await send(j.f, got, o), m = measure(got, o, s.took); if (s.err && !fs.existsSync(got)) m.bad = [`it could not be sent: ${s.err}`]; if (m.sound === 'silence' && !s.silent) m.bad.push('its sound track is silent'); for (const b of m.bad) bad.push(`${j.c} (${j.for.join(', ')}): ${b}`); L.push(`${m.bad.length ? 'FAIL' : 'ok  '}  ${j.c} (${j.for.join(', ')}): ${m.facts}${s.silent ? ' (it has no sound of its own)' : ''}`) } finally { fs.rmSync(got, { force: true }) }
  }
  if (!jobs.size) bad.push('nothing to send: every source is a camera or a screen, and there is no backup file');
  const R = { when: new Date().toISOString().slice(0, 16).replace('T', ' '), pass: !bad.length, stamp: stamp(d, rows, text), size: o.size.join('x'), fps: o.fps, bitrate: o.bitrate, seconds: o.seconds, hand }; fs.writeFileSync(path.join(dir, 'rehearsal.json'), JSON.stringify(R, null, 2) + '\n');
  fs.appendFileSync(path.join(dir, 'rehearsal.md'), `## ${R.when}: ${R.pass ? 'passed' : bad.length + ' fault(s)'}\n\n${[...L, ...bad.map(b => 'FIX   ' + b), ...hand.map(h => 'BY HAND  ' + h)].map(x => '- ' + x).join('\n')}\n\n`); return { bad, L, hand };
}
export function check(d) {
  const f = path.join(d, 'live.md'); if (!fs.existsSync(f)) return [`no live.md: node scripts/live.mjs sheet ${d}`]; const text = fs.readFileSync(f, 'utf8'), { rows, bad } = readOrder(text); if (bad.length) return bad; let R; try { R = JSON.parse(fs.readFileSync(path.join(d, 'live', 'rehearsal.json'), 'utf8')) } catch { return ['never rehearsed: node scripts/live.mjs rehearse <project> (it sends everything to this computer only)'] }
  if (R.stamp !== stamp(d, rows, text)) return ['the running order or one of its files changed after the last rehearsal: rehearse again']; return R.pass ? [] : [`the rehearsal of ${R.when} failed: read live/rehearsal.md, fix it, rehearse again`];
}
async function selfTest() {
  let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.error('FAIL ' + m) } }, d = fs.mkdtempSync(path.join(os.tmpdir(), 'live test ')), ff = (...a) => { const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...a], { encoding: 'utf8' }); if (r.status) throw Error('test clip: ' + r.stderr) }, F = n => path.join(d, n), O = { seconds: 3, size: [640, 360], fps: 30, bitrate: 1500 };
  const write = (rows, b = 'yes, named') => fs.writeFileSync(F('live.md'), SHEET.replace(/<!--[\s\S]*?-->\n/, rows.map(r => `| ${r.join(' | ')} |\n`).join('')).replace(/\| \|$/gm, `| ${b} |`)), good = [['0:00', 'Opening card', 'open.mp4', 'hold.mp4', 'Mara'], ['0:30', 'The talk', 'camera', 'hold.mp4', 'Mara']], one = (rows, re, m) => { write(rows); const r = readOrder(fs.readFileSync(F('live.md'), 'utf8')).bad; ok(r.length === 1 && re.test(r[0]), `${m}: ${r.join(' / ')}`) };
  try {
    write(good); ok(!readOrder(fs.readFileSync(F('live.md'), 'utf8')).bad.length, 'a sound running order passes untouched: ' + readOrder(fs.readFileSync(F('live.md'), 'utf8')).bad); ok(readOrder(SHEET).bad.some(x => /empty/.test(x)), 'an empty running order is named'); one([good[0], ['0:30', 'The talk', 'camera', '', 'Mara']], /no backup/, 'a source with no backup is named'); one([good[0], ['0:30', 'The talk', 'camera', 'camera', 'Mara']], /a backup is a file/, 'a camera as a backup is named'); one([good[0], ['0:30', 'Clip', 'open.mp4', 'open.mp4', 'Mara']], /both fail/, 'a file as its own backup is named'); const at0 = (r, v) => [v, ...r.slice(1)]; one([at0(good[1], '0:30'), ['0:10', 'Clip', 'open.mp4', 'hold.mp4', 'Mara']].map((r, i) => i ? r : at0(r, '0:00')).concat([['0:05', 'End', 'hold.mp4', 'open.mp4', 'Mara']]), /at or before the row above/, 'rows out of order are named'); one([['0:10', 'Opening card', 'open.mp4', 'hold.mp4', 'Mara']], /the first row is 0:00/, 'a stream that opens on nothing is named'); write(good, ''); ok(readOrder(fs.readFileSync(F('live.md'), 'utf8')).bad.filter(x => /has no answer/.test(x)).length === 5, 'the five questions before the start must be answered');
    ff('-f', 'lavfi', '-i', 'testsrc2=s=640x360:r=30:d=2', '-f', 'lavfi', '-i', 'sine=r=48000:d=2', '-pix_fmt', 'yuv420p', F('open.mp4')); ff('-f', 'lavfi', '-i', 'color=navy:s=640x360:r=30:d=2', '-f', 'lavfi', '-i', 'sine=f=220:r=48000:d=2', '-pix_fmt', 'yuv420p', F('hold.mp4')); write(good);
    ok(/never rehearsed/.test(check(d)[0]), 'a stream never rehearsed is refused'); let r = await rehearse(d, O); ok(!r.bad.length && r.L.length === 2 && r.hand.length === 1, 'a real rehearsal on this computer: both files arrive whole, the camera is left to the maker: ' + [...r.bad, ...r.L].join(' / ')); ok(!check(d).length, 'after it the check passes'); ok(!fs.readdirSync(F('live')).some(f => /received/.test(f)), 'the received stream is not left behind');
    fs.appendFileSync(F('hold.mp4'), ' '); ok(/changed after the last rehearsal/.test(check(d)[0]), 'a changed backup file asks for a new rehearsal'); fs.rmSync(F('hold.mp4')); r = await rehearse(d, O); ok(r.bad.length === 1 && /hold\.mp4 .*is not there/.test(r.bad[0]) && /failed/.test(check(d)[0]), 'a missing backup fails the rehearsal and the check: ' + r.bad); ff('-f', 'lavfi', '-i', 'color=navy:s=640x360:r=30:d=2', '-f', 'lavfi', '-i', 'anullsrc=r=48000:d=2', '-t', '2', '-pix_fmt', 'yuv420p', F('hold.mp4')); r = await rehearse(d, O); ok(r.bad.length === 1 && /its sound track is silent/.test(r.bad[0]), 'a backup with a dead sound track is named: ' + r.bad);
    // the receiver's numbers, on streams made wrong on purpose
    ff('-f', 'lavfi', '-i', 'testsrc2=s=640x360:r=30:d=6', '-f', 'lavfi', '-i', 'sine=r=48000:d=6', '-g', '300', '-keyint_min', '300', '-sc_threshold', '0', '-pix_fmt', 'yuv420p', '-f', 'flv', F('keys.flv')); let m = measure(F('keys.flv'), { ...O, seconds: 6, bitrate: 9000 }); ok(m.bad.length === 1 && /between key frames/.test(m.bad[0]), 'one key frame in 6 s is named: ' + m.bad); ff('-i', F('open.mp4'), '-vf', "select='not(between(n,20,39))'", '-fps_mode', 'passthrough', '-g', '60', '-f', 'flv', F('hole.flv')); m = measure(F('hole.flv'), { ...O, seconds: 2, bitrate: 9000 }); ok(m.bad.some(x => /20 of 60 pictures never arrived/.test(x)) && m.bad.some(x => /stood still for 0\.7/.test(x)), 'pictures lost on the way are named: ' + m.bad); ok(measure(F('open.mp4'), { ...O, seconds: 2, bitrate: 9000 }, 12).bad.some(x => /cannot keep up/.test(x)), 'a computer too slow to send live is named'); ok(/nothing arrived/.test(measure(F('none.flv'), O).bad[0]), 'an empty receiver is named');
  } catch (e) { bad++; console.error('FAIL the self-test stopped: ' + (e.stack || e)) } finally { try { fs.rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) } catch { } }
  console.log(bad ? `live self-test: ${bad} failed` : 'live self-test: ok'); return bad;
}

if (process.argv[1] && ((a, b) => { try { return fs.realpathSync(path.resolve(a)) === fs.realpathSync(b) } catch { return path.resolve(a) === b } })(process.argv[1], fileURLToPath(import.meta.url))) {
  const a = process.argv.slice(2), o = {}, pos = []; for (let i = 0; i < a.length; i++) if (a[i].startsWith('--')) o[a[i].slice(2)] = a[i + 1] === undefined || a[i + 1].startsWith('--') ? true : a[++i]; else pos.push(a[i]);
  const [cmd, d] = pos;
  if (cmd === 'test') process.exit(await selfTest() ? 1 : 0);
  if (!['sheet', 'rehearse', 'check'].includes(cmd) || !d || !fs.existsSync(d)) { console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').filter(l => l.startsWith('//')).map(l => l.slice(3)).join('\n')); process.exit(cmd ? 1 : 0) }
  if (cmd === 'sheet') { const f = path.join(d, 'live.md'); if (fs.existsSync(f)) { console.log(`${f} already exists: fill it in, then rehearse.`); process.exit(0) } fs.writeFileSync(f, SHEET); console.log(`Wrote ${f}. Fill every row, then: node scripts/live.mjs rehearse "${d}"`); process.exit(0) }
  if (cmd === 'check') { const b = check(d); console.log(b.length ? b.map(x => 'FIX   ' + x).join('\n') + `\nLive: not ready, ${b.length} fault(s).` : 'Live: the running order is sound and its rehearsal still stands. The maker presses start.'); process.exit(b.length ? 2 : 0) }
  if (!fs.existsSync(path.join(d, 'live.md'))) throw Error(`no live.md in ${d}: node scripts/live.mjs sheet "${d}"`);
  const size = String(o.size || '1920x1080').split('x').map(Number), O = { seconds: +(o.seconds || 8), size, fps: +(o.fps || 30), bitrate: +(o.bitrate || 6000) }; if (!(O.seconds >= 2 && O.seconds <= 600) || size.length !== 2 || size.some(x => !(x > 0) || x % 2) || !(O.fps > 0) || !(O.bitrate > 0)) throw Error('--seconds is 2 to 600, --size is even numbers like 1920x1080, --fps and --bitrate are numbers');
  const r = await rehearse(d, O); for (const l of r.L) console.log(l); for (const b of r.bad) console.log('FIX   ' + b); for (const h of r.hand) console.log('BY HAND  ' + h + ' (rehearse it in the streaming app; this only sends files)');
  console.log(r.bad.length ? `Rehearsal: ${r.bad.length} fault(s). ${path.join(d, 'live', 'rehearsal.md')}` : `Rehearsal passed: ${r.L.length} file(s) sent and received whole on this computer. The real internet line was not tried: do a private test stream from the streaming app the day before.`); process.exit(r.bad.length ? 2 : 0);
}
