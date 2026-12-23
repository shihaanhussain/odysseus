#!/usr/bin/env node
// Long form, light: one command from a script to a YouTube video of the asked length, 16:9 unless the maker says otherwise.
//   node scripts/longform.mjs plan --minutes 5 [--voice computer]   before anything: how many words to write and how long the making takes
//   node scripts/longform.mjs <folder> --minutes 5 --style <slug> --voice computer|--vo voice.mp3 [--shape 16:9] [--still a.png,b.png] [--music a.mp3,b.mp3]
//   node scripts/longform.mjs test
// Steps: the voice is made (or the maker's file read, kept at 48 kHz) and measured against the asked length. One whole take, never
// stretched (the pictures, the captions and the sound follow it: shotplan.mjs, assemble.mjs, mixplan.mjs; the first run stops with the list
// of pictures to make, one per shot, and the second run with them in stills/ makes the film): when the film it makes is within 10 % of the ask it is used as it is; outside that it stops before anything else is made
// and says how many words to cut or add, from the take's own measured pace, for one whole new take (audit of 15 Dec, G3: the old
// 0.87 to 1.15 speed change warbled). Then light.mjs builds the film from that voice (its own steps and its frame-by-frame audit),
// with a progress line every five minutes; the sound is levelled once there (levelonce.mjs). Then the delivered file is measured (plays to the end, length within 10 % of the ask, size, loudness) and its build record
// is written. The real minutes of each step go to <folder>/times.json, so the next plan is measured, not guessed (timeline.mjs).
import './oops.js'; // plain-English errors
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url'; import { createHash } from 'node:crypto';
import { say } from './ways.mjs';
import { levelFilter } from './levelonce.mjs'; import { stepOf } from './rates.mjs';
import { unmarked } from './planned.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url)), node = process.execPath;
// words a second: the computer voice measured on Windows 2026-12-16 (856 words in 389.6 s, 726 in 309 s); a person or Kokoro about 2.5
// FIT.ok: how far the finished film may be from the ask. FIT.tail: light mode holds the picture this long after the last word.
export const WPS = { computer: 2.3, other: 2.5 }, FIT = { ok: 0.10, tail: 0.8 };
// minutes per minute of video for each step, measured: a 5.16-minute real-science film on 2026-12-16 took 43 minutes (voice 0.03,
// the film through light mode 42.2: picture about 33, captions and voice about 3, its frame-by-frame audit about 6; checks 0.6).
// timeline.mjs quick long is used instead when it has measured runs of its own.
export const PACE = { voice: 0.05, picture: 6.4, captions: 0.6, checks: 1.4 };
const dur = f => +spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f], { encoding: 'utf8' }).stdout;
const ff = (...a) => { const r = spawnSync('ffmpeg', ['-hide_banner', '-v', 'error', '-y', ...a], { encoding: 'utf8' }); if (r.status) throw Error('ffmpeg: ' + (r.stderr || '').trim().split('\n').slice(-1)[0]) };
const mins = m => m < 1.5 ? 'about a minute' : `about ${Math.round(m)} minutes`;

// the sound as long as the picture and at -14. Light mode now does both in its one encode (levelonce.mjs), so a film it just made is
// measured here and left alone. Only a file that is off (an older film given to "finish") gets one pass: the gain is found by
// measuring, then written once. Before 21 Dec this re-encoded the sound up to four times on top of light mode's own pass.
const vdur = f => +spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=duration', '-of', 'csv=p=0', f], { encoding: 'utf8' }).stdout;
const lufs = f => +(((spawnSync('ffmpeg', ['-hide_banner', '-i', f, '-map', '0:a', '-af', 'ebur128', '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 1 << 26 }).stderr || '').match(/I:\s+(-?[\d.]+) LUFS/g) || ['I: -70']).pop().split(/\s+/)[1]);
// R2: the hand-over gate on this exact file, run by the route itself: qc (writes out/qc.txt), the frame audit, then framegate handover.
// "ready" is printed only when it passes. Run after the last change to the file (finishSound re-encodes it) and after the build record.
export function handover(out, dir) {
  const r = (s, a) => spawnSync(process.execPath, [path.join(HERE, s), ...a], { encoding: 'utf8', maxBuffer: 1 << 26 });
  const qc = r('qc.mjs', [out, '--project', dir]), fa = r('framegate.mjs', ['audit', out]), ho = r('framegate.mjs', ['handover', out, '--project', dir]);
  return { status: ho.status, why: (ho.stdout.match(/NOT READY TO SEND: (.*)/) || [])[1] || '', log: ['qc exit ' + qc.status, qc.stdout, 'framegate audit exit ' + fa.status, fa.stdout, 'handover exit ' + ho.status, ho.stdout].join('\n') };
}

const adur = f => +spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'a:0', '-show_entries', 'stream=duration', '-of', 'csv=p=0', f], { encoding: 'utf8' }).stdout;
export function finishSound(out) {
  const V = vdur(out) || dur(out), tmp = out.replace(/\.mp4$/, '.sound.mp4'), was = lufs(out);
  if (Math.abs(was + 14) <= 0.5 && Math.abs((adur(out) || V) - V) <= 0.15) return { passes: 0, was }; // already levelled once and as long as the picture
  const pad = `apad=whole_dur=${V.toFixed(3)}`, L = levelFilter(out, { pre: pad });
  ff('-i', out, '-map', '0:v', '-map', '0:a', '-c:v', 'copy', '-af', pad + ',' + L.af, '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-t', V.toFixed(3), tmp);
  fs.renameSync(tmp, out); return { passes: 1, was };
}
// how many words for the asked length, and how long the making takes, said before anything starts
export function plan(minutes, voice = 'computer') {
  const words = Math.round(minutes * 60 * (voice === 'computer' ? WPS.computer : WPS.other));
  const q = spawnSync(node, [path.join(HERE, 'timeline.mjs'), 'quick', 'long', '--seconds', String(minutes * 60)], { encoding: 'utf8' });
  const len = minutes < 1 ? `${Math.round(minutes * 60)}-second` : `${+minutes.toFixed(1)}-minute`;
  const steps = Object.entries(PACE).map(([k, m]) => [k, m * minutes]), all = steps.reduce((a, [, m]) => a + m, 0);
  const time = q.status === 0 && /^About/.test(q.stdout) ? q.stdout.trim() : `About ${Math.round(all)} minutes on this computer for a ${len} video (${steps.map(([k, m]) => `${k} ${Math.max(1, Math.round(m))} min`).join(', ')}), from measured runs.`;
  return { words, minutes: all, line: `A ${len} video needs a script of about ${words} words. ${time} It needs about ${Math.ceil(minutes * 10)} pictures, one for each thing said; the list comes with the voice.` };
}
// the voice against the asked length: keep it as it is, or stop with a word count. Never a change of speed: a stretched voice warbles
// (guides/watchdog.md), and the delivery check takes 10 % either way, so a stretch inside that bought nothing.
export function fit(seconds, want, words) {
  const r = seconds / want;
  if (Math.abs(seconds + FIT.tail - want) / want <= FIT.ok + 1e-9) return { do: 'keep', f: 1 };
  const k = Math.round(Math.abs(seconds - want) / seconds * words); // from this take's own pace: words / seconds
  return { do: 'stop', f: r, say: `The script reads ${(seconds / 60).toFixed(1)} minutes and the video is asked at ${(want / 60).toFixed(1)}: write about ${k} words ${r > 1 ? 'fewer' : 'more'} (this voice reads ${(words / seconds).toFixed(2)} words a second), then record one whole new take. The voice is never slowed or sped up to fit` };
}
// the maker's voice file brought in whole: one channel, 48 kHz (it was cut to 24 kHz before, which removed everything above 12 kHz)
export const voiceIn = (file, raw) => ff('-i', file, '-ac', '1', '-ar', '48000', '-c:a', 'pcm_s16le', raw);

async function make(dir, a) {
  // the master spec (master.mjs): a Short and a long form are two equal cuts of one project, each from its own script and its own
  // whole voice take, rendered clean on its own timeline; neither is made from the other. --cut short reads short.txt, writes short/.
  const short = a.cut === 'short', base = dir; if (a.seconds) a.minutes = +a.seconds / 60;
  if (short) { dir = path.join(base, 'short'); fs.mkdirSync(dir, { recursive: true }) }
  const want = +a.minutes * 60, t0 = Date.now(), times = {}, lap = (k, s) => { times[k] = +((Date.now() - s) / 60000).toFixed(2) };
  if (short ? !(want >= 10 && want <= 180) : !(want >= 60 && want <= 3600)) throw Error(short ? '--seconds is the Short\'s asked length: 10 to 180' : '--minutes is the asked length: 1 to 60');
  if (!a.style) throw Error('Pick a style first (find.mjs "<topic> <mood>"), then --style <its name>');
  const script = a.script || path.join(base, short ? 'short.txt' : 'script.txt'); if (!fs.existsSync(script)) throw Error(`No script yet: write it to ${script} (spoken words only, one sentence a line), about ${plan(+a.minutes, a.voice).words} words`);
  const text = unmarked(fs.readFileSync(script, 'utf8')).trim(), words = text.split(/\s+/).filter(w => /\w/.test(w)).length, shape = a.shape || (short ? '9:16' : '16:9');
  const P = plan(+a.minutes, a.voice); console.log(P.line);
  // 0. the script against its fact sheet, and topical facts (news, leaks) checked again in the 24 hours before the voice: facts.mjs
  // --before-voice, the same gate as light and full mode. Only the 24 hours can be waived, and only with the maker's words.
  // Checked once a run, here, against the maker's own file: light.mjs is told which sheet was checked (factsSeen) and does not check it again
  // against voice-fitted.wav, a copy made today of a take that may be days old.
  let factsSeen = [];
  { const fm = [path.join(base, 'facts.md'), path.join(dir, 'facts.md')].find(f => fs.existsSync(f));
    { const gate = (...x) => spawnSync(node, [path.join(HERE, 'facts.mjs'), '--before-voice', script, '--facts', fm || path.join(base, 'facts.md'), ...(a.vo && fs.existsSync(a.vo) ? ['--voice', a.vo] : []), ...x], { encoding: 'utf8' }); let fr = gate();
      if (fr.status === 3 && a['stale-facts'] && a['stale-facts'] !== true) console.log(`Topical facts are older than 24 hours, and the maker said to go on: "${a['stale-facts']}".`), fr = gate('--timeless');
      if (fr.status === 3) { console.log(`STOPPED before the voice: ${fr.stdout.trim()}\nCheck them again today and write the new date in facts.md. To go on anyway, only on the maker's word: --stale-facts "<what they said>".`); process.exitCode = 2; return }
      if (fr.status) { console.log(`STOPPED before the voice: ${(fr.stdout + fr.stderr).trim()}`); process.exitCode = 2; return } console.log(fr.stdout.trim());
      if (fm) factsSeen = ['--facts', fm, '--facts-checked', createHash('sha1').update(fs.readFileSync(fm)).digest('hex'), ...(a.vo && fs.existsSync(a.vo) ? ['--vo-made', a.vo] : [])] } }
  // 1. the voice, measured against the asked length before anything else is made
  let s = Date.now(), raw = path.join(dir, 'voice-raw.wav'), fitted = path.join(dir, 'voice-fitted.wav');
  if (a.vo) { if (!fs.existsSync(a.vo)) throw Error('No voice file at ' + a.vo); voiceIn(a.vo, raw) }
  else if (a.voice === 'computer') { console.log('Making the voice...'); const tmp = path.join(os.tmpdir(), 'longform-say.txt'); fs.writeFileSync(tmp, text); say(tmp, raw) }
  else throw Error('Which voice? Ask the maker: the free computer voice (--voice computer), or their own voice file (--vo voice.mp3; Kokoro or a paid tool, made there)');
  const F = fit(dur(raw), want, words); lap('voice', s);
  if (F.do === 'stop') { console.log(`STOPPED before the film: ${F.say}.`); process.exitCode = 2; return }
  fs.copyFileSync(raw, fitted); // the same take, untouched: the file keeps its old name for the build record and "finish"
  // 2. the film from that voice: light.mjs, with a progress line every minute while it works
  s = Date.now(); const args = [path.join(HERE, 'light.mjs'), dir, '--style', a.style, '--vo', fitted, '--shape', shape, '--script', script, ...['still', 'music', 'captions', 'look-test'].flatMap(k => a[k] && a[k] !== true ? ['--' + k, a[k]] : []), ...(a.title ? ['--title', a.title] : []), ...(a.credit ? ['--credit', a.credit] : []), ...(a['stale-facts'] && a['stale-facts'] !== true ? ['--stale-facts', a['stale-facts']] : []), ...factsSeen];
  const left = () => { const l = Math.round(P.minutes - (Date.now() - t0) / 60000); return l >= 1 ? `about ${l} min left` : 'taking longer than planned, still going' }, step = () => fs.existsSync(path.join(dir, 'video.mp4')) ? 'checking it frame by frame' : fs.existsSync(path.join(dir, 'picture.mp4')) && dur(path.join(dir, 'picture.mp4')) > 0 ? 'putting the voice under it' : (n => 'drawing the picture' + (n ? `, ${n} pieces done` : ''))(['picture.mp4.parts', 'parts'].map(p => path.join(dir, p)).filter(p => fs.existsSync(p)).flatMap(p => fs.readdirSync(p)).filter(f => /\.mp4$/.test(f)).length);
  console.log(`Making the film (${mins(P.minutes - (Date.now() - t0) / 60000)} left).`);
  const ch = spawn(node, args, { stdio: ['ignore', 'pipe', 'pipe'] }); let log = '';
  ch.stdout.on('data', d => { log += d }); ch.stderr.on('data', d => { log += d });
  const tick = setInterval(() => console.log(`Still working: ${step()}, ${Math.round((Date.now() - t0) / 60000)} min in, ${left()}.`), 300000);
  const code = await new Promise(r => ch.on('close', r)); clearInterval(tick); lap('film', s);
  fs.writeFileSync(path.join(dir, 'light.log'), log);
  if (code && /STOPPED before the film:/.test(log)) { console.log(log.slice(log.indexOf('STOPPED before the film:')).trim()); process.exitCode = 2; return }
  if (code) { console.log(log.trim().split('\n').slice(-6).join('\n')); console.log(`STOPPED: the film step did not finish (its last lines are above; all of it in ${path.join(dir, 'light.log')}).`); process.exitCode = 2; return }
  // 3. the sound finished to the picture, the delivered file measured, its build record written, the times kept
  s = Date.now(); const out = path.join(dir, 'video.mp4'), fs0 = finishSound(out); const got = dur(out), lenOk = Math.abs(got - want) / want <= FIT.ok;
  const dc = spawnSync(node, [path.join(HERE, 'delivercheck.mjs'), out, '--seconds', got.toFixed(3), '--lufs', '-14'], { encoding: 'utf8' });
  const pv = spawnSync(node, [path.join(HERE, 'provenance.mjs'), 'record', out, '--from', [script, fitted, path.join(dir, 'film.html'), path.join(dir, 'words.srt'), path.join(dir, 'shots.json'), path.join(dir, 'mix.json')].join(','), '--by', 'longform.mjs'], { encoding: 'utf8' });
  // one frame rate for the whole project: the first cut made records it (master.json), and every later cut is held to it
  const mj = path.join(base, 'master.json'), M = fs.existsSync(mj) ? JSON.parse(fs.readFileSync(mj, 'utf8')) : {};
  const rate = M.fps || Math.round((([x, y]) => x / (y || 1))(String(spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=r_frame_rate', '-of', 'csv=p=0', out], { encoding: 'utf8' }).stdout.trim() || '0').split('/').map(Number)));
  const own = await stepOf(dir), ho = handover(out, dir), mc = spawnSync(node, [path.join(HERE, 'master.mjs'), 'check', out, '--cut', short ? 'short' : 'long', '--fps', String(rate), own?.smooth ? '--step' : '--hold', String(own?.hold || 1)], { encoding: 'utf8', maxBuffer: 1 << 26 });
  if (!M.fps && mc.status === 0) fs.writeFileSync(mj, JSON.stringify({ fps: rate, rate: 48000, cuts: { [short ? 'short' : 'long']: path.relative(base, out) } }, null, 1) + '\n');
  else if (mc.status === 0) fs.writeFileSync(mj, JSON.stringify({ ...M, cuts: { ...(M.cuts || {}), [short ? 'short' : 'long']: path.relative(base, out) } }, null, 1) + '\n');
  lap('checks', s); times.total = +((Date.now() - t0) / 60000).toFixed(2); times.seconds = +got.toFixed(1); times.planned = +P.minutes.toFixed(1);
  fs.writeFileSync(path.join(dir, 'times.json'), JSON.stringify({ route: 'long', shape, style: a.style, ...times, on: new Date().toISOString() }, null, 1) + '\n');
  fs.writeFileSync(path.join(dir, 'checks.txt'), [log, `sound: levelled once in the film step${fs0.passes ? ', and once more here because it measured ' + fs0.was + ' LUFS or ended before the picture' : '; measured ' + fs0.was + ' LUFS here and left alone'}`, 'delivercheck exit ' + dc.status, dc.stdout, dc.stderr, 'provenance exit ' + pv.status, pv.stdout, ho.log, 'master exit ' + mc.status, mc.stdout].join('\n'));
  const why = [!lenOk && `${(got / 60).toFixed(2)} minutes is more than 10 % from the asked ${a.minutes}`, dc.status && 'the delivery check: ' + (dc.stdout.split('\n').filter(l => /^[A-Z]+ /.test(l) && !/^SOUND/.test(l)).join('; ') || 'failed'), pv.status && 'the build record could not be written', ho.status && 'the hand-over check: ' + (ho.why || 'failed'), mc.status && 'the master check: ' + ((mc.stdout || '').split('\n').filter(l => /^- /.test(l)).map(l => l.slice(2)).join('; ') || 'failed')].filter(Boolean);
  console.log(`${short ? 'Short' : 'Long form'} ${path.basename(path.resolve(base))}: ${(got / 60).toFixed(2)} min (asked ${a.minutes}), ${shape}, made in ${Math.round(times.total)} min (planned ${Math.round(P.minutes)}). Delivery check ${dc.status ? 'FAIL' : 'PASS'}, build record ${pv.status ? 'FAILED' : 'written'}, hand-over ${ho.status ? 'FAIL' : 'PASS'}, master ${mc.status ? 'FAIL' : 'PASS'}.\n  ${path.resolve(out)}\n  checks: ${path.join(dir, 'checks.txt')}`);
  if (why.length) { console.log(`REFUSED, not to be sent: ${why.join('; ')}.`); process.exitCode = 2; return }
  console.log(`For the maker: your video is ready, ${Math.floor(got / 60)} min ${Math.round(got % 60)} s, ${short ? 'upright for phones' : 'wide for YouTube'}, made in ${Math.round(times.total)} minutes. It was checked before showing you: it plays clean to the end, the length matches what you asked, the sound level suits YouTube and nothing flashes. Free: nothing was paid for or uploaded.${a['look-test'] ? " The pictures show the style's own example, not your subject: it is a look test, as you asked." : ' Every shot shows its own line, the captions sit on the words, and there is music and room sound under the voice.'} Nothing was posted; you post it.`);
}

function selfTest() {
  const fail = [], ok = (c, m) => { if (!c) fail.push(m) };
  const p = plan(5); ok(p.words >= 600 && p.words <= 700 && /^A 5-minute video needs a script of about \d+ words\. About/.test(p.line), 'a 5-minute plan says the words and the time: ' + p.line);
  ok(!/--|\.mjs|render|fps|LUFS/i.test(p.line), 'the plan line is plain words: ' + p.line);
  ok(fit(306, 300, 660).do === 'keep', 'within 5 % the voice is kept');
  // F3 (audit of 15 Dec): the take is never stretched. Inside 10 % of the ask it is used as it is; outside, the script is rewritten
  // from the take's own measured pace and one whole new take is recorded.
  ok(fit(325, 300, 715).do === 'keep' && fit(325, 300, 715).f === 1, 'a take 8 % long is kept as it is, never sped up');
  const slow = fit(261, 300, 600); ok(slow.do === 'stop' && /more/.test(slow.say) && /one whole new take/.test(slow.say), 'a take at 0.87 of the ask stops (it was slowed to fit before): ' + (slow.say || slow.do));
  const fast = fit(345, 300, 760); ok(fast.do === 'stop' && /fewer/.test(fast.say), 'a take at 1.15 of the ask stops (it was sped up before): ' + (fast.say || fast.do));
  ok(![slow, fast, fit(325, 300, 715), fit(306, 300, 660)].some(x => x.do === 'fit'), 'no answer asks for a change of speed');
  ok(!/atempo|rubberband|asetrate/.test(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('function selfTest')[0].replace(/^\s*\/\/.*$/gm, '')), 'no speed filter is left in the route');
  const st = fit(389.6, 300, 856); ok(st.do === 'stop' && /about 197 words fewer/.test(st.say), 'the baseline 856-word script (6.5 min) stops with a word count: ' + st.say);
  ok(fit(200, 300, 440).do === 'stop' && /more/.test(fit(200, 300, 440).say), 'a script far too short asks for more words');
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'longform test '));
  try {
    // the real failure: a take at 0.87 of the asked minute. Before 21 Dec it was slowed with a speed filter and the film was made from that.
    const rate = f => +spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'a:0', '-show_entries', 'stream=sample_rate', '-of', 'csv=p=0', f], { encoding: 'utf8' }).stdout;
    const loud = (f, af) => +((spawnSync('ffmpeg', ['-hide_banner', '-i', f, '-map', '0:a:0', '-af', af + ',volumedetect', '-f', 'null', '-'], { encoding: 'utf8' }).stderr || '').match(/mean_volume: (-?[\d.]+)/) || [0, -91])[1];
    const take = path.join(d, 'take.wav'), pd = path.join(d, 'film one'); fs.mkdirSync(pd);
    ff('-f', 'lavfi', '-i', "aevalsrc='0.2*sin(2*PI*220*t)+0.1*sin(2*PI*15000*t)|0.2*sin(2*PI*220*t)':s=48000:d=52.2", take);
    fs.writeFileSync(path.join(pd, 'script.txt'), Array.from({ length: 13 }, (_, i) => 'This is line ' + (i + 1) + ' of the script for the film.').join('\n') + '\n');
    const r87 = spawnSync(node, [fileURLToPath(import.meta.url), pd, '--minutes', '1', '--style', 'warli', '--vo', take], { encoding: 'utf8' }), o87 = r87.stdout + r87.stderr;
    ok(r87.status === 2 && /STOPPED before the film/.test(o87) && /words more/.test(o87) && /one whole new take/.test(o87), 'a real take at 0.87 of the ask stops before the film, with the words to add: ' + o87.trim().split('\n').pop());
    ok(!fs.existsSync(path.join(pd, 'voice-fitted.wav')) && !fs.existsSync(path.join(pd, 'video.mp4')), 'nothing was made from the short take');
    // stale topical facts stop it before the voice; the maker's own words are the only way past
    const sd = path.join(d, 'stale'); fs.mkdirSync(sd); fs.copyFileSync(path.join(pd, 'script.txt'), path.join(sd, 'script.txt'));
    fs.writeFileSync(path.join(sd, 'facts.md'), '| Claim | Source 1 | Source 2 | Kind | Checked | Label |\n|---|---|---|---|---|---|\n| The film runs 150 minutes | https://www.loc.gov/x | Smith, Film Year, 2026 | topical | 2020-01-01 09:00 | leak |\n');
    const rs = spawnSync(node, [fileURLToPath(import.meta.url), sd, '--minutes', '1', '--style', 'warli', '--vo', take], { encoding: 'utf8' }), os_ = rs.stdout + rs.stderr;
    ok(rs.status === 2 && /STOPPED before the voice: NOT FRESH/.test(os_) && !fs.existsSync(path.join(sd, 'voice-raw.wav')), 'a leak checked long before the voice stops it before the voice: ' + os_.trim().split('\n')[1]);
    const rs2 = spawnSync(node, [fileURLToPath(import.meta.url), sd, '--minutes', '1', '--style', 'warli', '--vo', take, '--stale-facts', 'it is history now, go'], { encoding: 'utf8' });
    ok(/the maker said to go on: "it is history now, go"/.test(rs2.stdout) && fs.existsSync(path.join(sd, 'voice-raw.wav')), 'with the maker\'s words it goes on, and says so: ' + rs2.stdout.trim().split('\n')[1]);
    // one facts check a run, against the maker's own file: a take made 5 h after the check, and the film built 48 h later, goes on to the film.
    // (Round 2: light.mjs checked again against voice-fitted.wav, a copy made just now, and stopped a take that was fresh when it was made.)
    { const od = path.join(d, 'old take'); fs.mkdirSync(od); fs.copyFileSync(path.join(pd, 'script.txt'), path.join(od, 'script.txt'));
      const p2 = n => String(n).padStart(2, '0'), c = new Date(Date.now() - 53 * 3600e3), made = new Date(Date.now() - 48 * 3600e3), t58 = path.join(d, 'take58.wav');
      fs.writeFileSync(path.join(od, 'facts.md'), '| Claim | Source 1 | Source 2 | Kind | Checked | Label |\n|---|---|---|---|---|---|\n| The film runs 150 minutes | https://www.loc.gov/x | Smith, Film Year, 2026 | topical | ' + `${c.getFullYear()}-${p2(c.getMonth() + 1)}-${p2(c.getDate())} ${p2(c.getHours())}:${p2(c.getMinutes())}` + ' | leak |\n| The script has 13 lines, and names line 10, line 11 and line 12 | https://www.loc.gov/y | Smith, Film Year, 2026 | secondary | | |\n');
      ff('-f', 'lavfi', '-i', 'sine=f=220:d=58:r=48000', t58); fs.utimesSync(t58, made, made);
      // a picture that is not there ends the film step in seconds, after the voice: enough to see how far it got
      const ro = spawnSync(node, [fileURLToPath(import.meta.url), od, '--minutes', '1', '--style', 'warli', '--vo', t58, '--still', path.join(d, 'no such picture.png')], { encoding: 'utf8', env: { ...process.env, ODYSSEUS_WHISPER: '', HYPERFRAMES_WHISPER_PATH: '' } }), oo = ro.stdout + ro.stderr;
      ok(!/NOT FRESH|STOPPED before the voice/.test(oo) && fs.existsSync(path.join(od, 'vo.wav')), 'a take made 5 h after the fact check goes on to the film 48 h later, checked once against the take\'s own time: ' + (oo.match(/STOPPED before the voice[^\n]*\n[^\n]*/) || [oo.trim().split('\n').slice(-2).join(' / ')])[0]);
      const lt = spawnSync(node, [path.join(HERE, 'light.mjs'), od, '--style', 'warli', '--vo', path.join(od, 'voice-fitted.wav'), '--shape', '16:9', '--still', path.join(d, 'no such picture.png')], { encoding: 'utf8' });
      ok(lt.status === 2 && /STOPPED before the voice: NOT FRESH/.test(lt.stderr), 'light.mjs run by hand on that copy, with no word from longform, still checks and stops: exit ' + lt.status); }
    // 48 kHz kept: a 15 kHz tone in the maker's file is still there after it is brought in (at 24 kHz it was gone)
    const raw = path.join(pd, 'voice-raw.wav'); ok(rate(raw) === 48000, 'the voice is kept at 48 kHz, was 24: ' + rate(raw));
    ok(loud(raw, 'highpass=f=14000') > -40, 'the sound above 12 kHz survives: ' + loud(raw, 'highpass=f=14000') + ' dB');
    // levelled once: a film whose sound is quiet and ends before the picture gets one pass; the same file again gets none
    const film = path.join(d, 'video.mp4');
    ff('-f', 'lavfi', '-i', 'testsrc=s=320x180:r=24:d=4', '-f', 'lavfi', '-i', "aevalsrc='0.01*sin(2*PI*200*t)*(0.5+0.5*gt(sin(2*PI*2*t),0))':s=48000:d=3", '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', film);
    const one = finishSound(film), l1 = lufs(film), a1 = adur(film), v1 = vdur(film), b1 = fs.statSync(film).size;
    ok(one.passes === 1 && Math.abs(l1 + 14) <= 0.5, `a quiet film is brought to -14 in one pass: ${one.passes} pass, ${l1} LUFS (was ${one.was})`);
    ok(Math.abs(a1 - v1) <= 0.15, `the sound runs to the end of the picture: sound ${a1}, picture ${v1}`);
    const two = finishSound(film); ok(two.passes === 0 && fs.statSync(film).size === b1, 'a film already levelled is measured and left alone, not levelled again: ' + two.passes + ' pass');
    ok(!/for \(let k = 0, gain/.test(finishSound.toString()), 'no loop of encodes is left in the finish step'); let e = ''; try { const r = spawnSync(node, [fileURLToPath(import.meta.url), d, '--minutes', '5'], { encoding: 'utf8' }); e = r.stdout + r.stderr } catch { }
    ok(/Pick a style first/.test(e), 'no style: it says to pick one first') } finally { fs.rmSync(d, { recursive: true, force: true }) }
  if (fail.length) { console.log('longform self-test: FAILED\n' + fail.join('\n')); process.exit(2) }
  console.log('longform self-test: ok (words and time said first, the voice kept whole or stopped with a word count and never stretched, 48 kHz kept, levelled once, plain words)');
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  const v = process.argv.slice(2), a = {}, pos = []; for (let i = 0; i < v.length; i++) if (v[i].startsWith('--')) { const k = v[i].slice(2); a[k] = v[i + 1] === undefined || v[i + 1].startsWith('--') ? true : v[++i] } else pos.push(v[i]);
  if (pos[0] === 'test') selfTest();
  else if (pos[0] === 'finish' && pos[1]) { const out = path.join(pos[1], 'video.mp4'); if (!fs.existsSync(out)) throw Error('No video.mp4 in ' + pos[1]); finishSound(out); spawnSync(node, [path.join(HERE, 'provenance.mjs'), 'record', out, '--from', ['script.txt', 'voice-fitted.wav', 'film.html', 'words.srt'].map(f => path.join(pos[1], f)).join(','), '--by', 'longform.mjs finish'], { encoding: 'utf8' }); const got = dur(out), want = +a.minutes * 60, dc = spawnSync(node, [path.join(HERE, 'delivercheck.mjs'), out, '--seconds', got.toFixed(3), '--lufs', '-14'], { encoding: 'utf8' }); console.log(dc.stdout.trim()); const ho = handover(out, pos[1]); console.log(ho.log.split('\n').filter(l => /^- |Ready to send|NOT READY/.test(l)).join('\n')); console.log(want && Math.abs(got - want) / want > FIT.ok ? 'REFUSED: the length is more than 10 % from the ask.' : dc.status ? 'REFUSED, not to be sent.' : ho.status ? 'REFUSED, not to be sent: the hand-over check: ' + (ho.why || 'failed') : 'Finished: the sound fits the picture and the level, and the hand-over check passed.'); process.exitCode = dc.status || ho.status || (want && Math.abs(got - want) / want > FIT.ok ? 2 : 0) }
  else if (pos[0] === 'plan') console.log(plan(+a.minutes || (a.seconds ? a.seconds / 60 : 5), a.voice || 'computer').line);
  else if (pos[0]) await make(pos[0], a);
  else { console.error('node scripts/longform.mjs plan --minutes 5 | <folder> --minutes 5 --style <slug> --voice computer | test'); process.exit(1) }
}
