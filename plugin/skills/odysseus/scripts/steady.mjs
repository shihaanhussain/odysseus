#!/usr/bin/env node
// Is the film steady, to its last frame? The checks that see jitter, stutter, a dead stretch and a stuck voice, run together on one
// finished film, so every road calls them: light.mjs and longform.mjs through assemble.mjs, and full mode through watchdog.mjs.
//   node scripts/steady.mjs film.mp4 [--folder <project>] [--voice voice.wav] [--live 12.5-18,40-44] [--sound yes] [--json out.json]
// pathcheck (the camera's path), motioncheck (stutter, freeze, steps), pace (dead stretches, 15 s with nothing new): FAIL refuses.
// wobblecheck (one thing shaking) and voicestuck only point: people moving and held vowels look the same to them. LOOK names the place.
// What the folder says about the film is read there: rate.json (a style on twos), captions.ass (the band to leave out), live.json
// (where assemble.mjs put camera clips), and what is planned: the maker's planned.json and film.planned.json, and build.planned.json, which
// film.mjs writes, each with its reason (planned.mjs). --live: camera footage, where a hand-held move is real, so the path only points
// there (a project whose pipeline is talk or footage is live all through).
// Exit 0 steady, 2 a fault, 1 a check could not run (never read that as a pass).
import './oops.js';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawn } from 'node:child_process'; import { fileURLToPath } from 'node:url';
import { stepOf } from './rates.mjs'; import { readPlanned } from './planned.mjs'; import { probe } from './framestream.mjs';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const node = (s, a) => new Promise(r => { const p = spawn(process.execPath, [path.join(HERE, s), ...a], { stdio: ['ignore', 'pipe', 'pipe'] }); let out = '', err = ''; p.stdout.on('data', d => { out += d }); p.stderr.on('data', d => { err += d }); p.on('error', e => r({ code: 1, out, err: e.message })); p.on('close', code => r({ code, out, err })) });
const clock = t => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`, one = s => s.trim().split('\n').filter(Boolean).pop() || 'it gave no reason';
// where burned-in captions sit, from the caption file's own size and place: the checks that follow the picture leave that band out
export function captionBand(ass) {
  if (!fs.existsSync(ass)) return null; const t = fs.readFileSync(ass, 'utf8'), H = +(t.match(/PlayResY: (\d+)/) || [])[1], y = +(t.match(/\\pos\(\d+,(\d+)\)/) || [])[1], size = +(t.match(/^Style: Main,[^,]*,(\d+)/m) || [])[1];
  if (!H || !y || !size) return null; const two = /\\N/.test(t.split('[Events]')[1] || ''), half = size * (two ? 1.7 : 1.1); return `${Math.max(0, (y - half) / H).toFixed(3)}-${Math.min(1, (y + half) / H).toFixed(3)}`;
}
// { rows: [[ok true|false|null, text]], look: [text], faults: [text] }: null = could not run
export async function steady(film, { folder = null, voice = null, live = [], sound = false } = {}) {
  const dir = folder || path.dirname(film), rows = [], look = [], faults = []; let P; try { P = probe(film) } catch (e) { return { rows: [[null, e.message]], look, faults } }
  // someone filming by hand (project.json says so): the camera's own shake is real, so its path is only pointed at
  try { if (['talk', 'footage'].includes(JSON.parse(fs.readFileSync(path.join(dir, 'project.json'), 'utf8')).pipeline)) live = [[0, 1e9]] } catch { }
  // what film.mjs, finish.mjs and assemble.mjs wrote about this film: beside the film first, then in the project's folder
  const near = f => [path.dirname(film), dir].map(d => path.join(d, f)).find(f => fs.existsSync(f)), lf = near('live.json');
  if (!live.length && lf) try { live = JSON.parse(fs.readFileSync(lf, 'utf8')).map(([a, b]) => [+a, +b]) } catch { return { rows: [[null, `${lf} cannot be read, so where the camera footage plays is not known: run assemble.mjs again, or give the times with --live`]], look, faults } }
  const rate = near('rate.json'), step = rate ? await stepOf(path.dirname(rate)) : null, band = captionBand(path.join(dir, 'captions.ass')), long = P.frames / P.fps >= 60, tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'steady '));
  try {
    const list = ['build.planned.json', 'film.planned.json', 'planned.json'].map(f => path.join(dir, f)).filter(f => fs.existsSync(f)).flatMap(f => readPlanned(f)), pf = path.join(tmp, 'planned.json'); fs.writeFileSync(pf, JSON.stringify(list));
    const hold = step && Math.round(P.fps) === step.fps ? step.hold : 1, held = !step?.smooth, twos = hold > 1 && !held ? ['--step', String(hold)] : [], common = [...(list.length ? ['--planned', pf] : []), ...(hold > 1 && held ? ['--hold', String(hold)] : []), ...(band ? ['--skip', band] : [])];
    // a clip ends on the frame its next shot starts on: that frame is the next shot's
    const half = .5 / P.fps, isLive = t => live.some(([a, b]) => t >= a - half && t <= b - half);
    const [path_, motion, wobble, pace, stuck, heard] = await Promise.all([node('pathcheck.mjs', [film, ...common, ...twos]), node('motioncheck.mjs', [film, ...common, ...twos]), node('wobblecheck.mjs', [film, ...common]), node('pace.mjs', [film]),
      voice ? node('voicestuck.mjs', [voice]) : null, sound ? node('soundcheck.mjs', [film, ...(fs.existsSync(path.join(dir, 'words.json')) ? ['--voice', '--words', path.join(dir, 'words.json')] : [])]) : null]);
    const flagged = (r, name, what, blocks, live = false) => {
      const read = (r.out.match(/(\d+) frames.*?, read to ([\d.]+) s/) || []); if (!read[1] || ![0, 2].includes(r.code)) { rows.push([null, `${name} did not run: ${one(r.err || r.out)}`]); return }
      if (+read[1] < P.frames - 1) { rows.push([null, `${name} read ${read[1]} of ${P.frames} frames: the end of the film was not checked`]); return }
      const F = []; for (const l of r.out.split('\n')) { const m = l.match(/^([A-Z]+(?:-[A-Z]+)?)  ([\d.]+)(?:-([\d.]+))? s:? ?(.*)$/); if (!m) continue; const own = live && isLive(+m[2]), p = F.findLast(f => f.kind === m[1] && f.own === own); if (p && +m[2] - p.to <= 1) { p.to = +(m[3] || m[2]); p.n++ } else F.push({ kind: m[1], own, t: +m[2], to: +(m[3] || m[2]), n: 1, txt: m[4].replace(/^: /, '') }) } // the same fault within a second is one place, but never a clip's own shake and a fault in the drawn shot beside it
      const bad = blocks ? F.filter(f => !f.own) : [], soft = F.filter(f => !bad.includes(f)), say = f => `${name} ${f.kind} at ${f.t.toFixed(2)} s (${clock(f.t)}${f.n > 1 ? `, ${f.n} times` : ''}): ${f.txt}`;
      faults.push(...bad.map(say)); look.push(...soft.slice(0, 8).map(say));
      const end = `read to the last frame (${read[1]}, ${clock(+read[2])})`; rows.push([!bad.length, bad.length ? `${what}: ${bad.length} fault${bad.length > 1 ? 's' : ''}, first ${say(bad[0])}. Fix the move or the frame and render again (${end})` : `${what}: steady, ${end}${soft.length ? `, ${soft.length} place${soft.length > 1 ? 's' : ''} to look at, first at ${clock(soft[0].t)}` : ''}`]);
    };
    flagged(path_, 'pathcheck', 'The camera\'s path', true, true); flagged(motion, 'motioncheck', 'The motion', true); flagged(wobble, 'wobblecheck', 'Each part of the picture', false);
    if (!/^(FIX|passes)/m.test(pace.out)) rows.push([null, 'pace did not run: ' + one(pace.err || pace.out)]);
    else { const L = pace.out.split('\n').filter(l => l.startsWith('- ')).map(l => l.slice(2)), hard = L.filter(l => long && /^(dead stretch|no cut or big change)/.test(l)); faults.push(...hard.map(l => 'pace ' + l)); look.push(...L.filter(l => !hard.includes(l)).map(l => 'pace ' + l)); rows.push([!hard.length, hard.length ? `The pace: ${hard.slice(0, 3).join('; ')}` : `The pace: something new often enough, read to ${(pace.out.match(/^([\d.]+) s read/m) || [])[1]} s${L.length ? `, ${L.length} thing${L.length > 1 ? 's' : ''} to look at` : ''}`]) }
    if (stuck) { const n = stuck.out.split('\n').filter(l => /^(FROZEN|STUTTER)/.test(l)), to = (stuck.out.match(/read to ([\d.]+) s/) || [])[1]; if (!to) rows.push([null, 'voicestuck did not run: ' + one(stuck.err || stuck.out)]); else { look.push(...n.slice(0, 8).map(l => 'voicestuck ' + l)); rows.push([true, n.length ? `The voice, read to ${to} s: WARNING, ${n.length} place${n.length > 1 ? 's' : ''} that may be stuck, first ${n[0].replace(/ +/g, ' ')}. Listen there: a held vowel is fine, a buzz or a repeat means one new take` : `The voice: nothing stuck, read to ${to} s`]) } }
    if (heard) { const bad = heard.out.split('\n').filter(l => /^FAIL/.test(l)).map(l => l.replace(/ +/g, ' ')); look.push(...bad.map(l => 'soundcheck ' + l)); rows.push(/^PASS|^FAIL|no sound track/m.test(heard.out) ? [true, bad.length ? `The sound: WARNING, ${bad.join('; ')}` : `The sound: ${/no sound track/.test(heard.out) ? 'there is none in this file' : 'level, peaks, silence and hits are right, to the last second'}`] : [null, 'soundcheck did not run: ' + one(heard.err || heard.out)]) }
  } catch (e) { rows.push([null, e.message]) } finally { fs.rmSync(tmp, { recursive: true, force: true }) }
  return { rows, look, faults };
}
// the voice this film was made with, where the roads keep it
export const voiceOf = dir => ['sound/voice-stem.wav', 'vo.wav', 'voice.wav', 'sound/voice.wav', 'sound/voice.mp3'].map(f => path.join(dir, f)).find(f => fs.existsSync(f)) || null;
export const say = r => [...r.rows.map(([k, t]) => `${k === null ? 'NOT RUN' : k ? 'ok' : 'FAIL'}: ${t}`), ...r.look.map(l => 'LOOK: ' + l)].join('\n');

const main = (() => { try { return fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url)) } catch { return false } })();
if (main) {
  const v = process.argv.slice(2), a = {}, pos = []; for (let i = 0; i < v.length; i++) v[i].startsWith('--') ? a[v[i].slice(2)] = v[++i] : pos.push(v[i]);
  if (!pos[0] || !fs.existsSync(pos[0])) { console.error(pos[0] ? 'No film at ' + pos[0] : 'node scripts/steady.mjs film.mp4 [--folder <project>] [--voice voice.wav]'); process.exit(1) }
  const dir = a.folder || path.dirname(pos[0]), r = await steady(pos[0], { folder: dir, voice: a.voice || voiceOf(dir), live: (a.live || '').split(',').filter(Boolean).map(s => s.split('-').map(Number)), sound: a.sound === 'yes' });
  console.log(say(r)); if (a.json) fs.writeFileSync(a.json, JSON.stringify(r)); const bad = r.rows.filter(x => x[0] === false).length, off = r.rows.filter(x => x[0] === null).length;
  console.log(`Steady: ${bad ? bad + ' of ' + r.rows.length + ' checks found a fault' : off ? 'not known' : 'yes, to the last frame'}${off ? `, ${off} could not run` : ''}, ${r.look.length} place${r.look.length === 1 ? '' : 's'} to look at.`); process.exitCode = bad ? 2 : off ? 1 : 0;
}
