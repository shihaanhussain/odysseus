#!/usr/bin/env node
// A person talking to the camera in several takes: a cut proposed from the words, edited in Studio, checked, and made into a film.
//   node scripts/talkcut.mjs propose "<project>" [--script script.txt] [--whisper exe] [--model ggml.bin]
//        reads the takes in <project>/takes (take1.mp4; a sound file with the same name is its separate microphone), gets the words of each
//        from tighten.mjs, finds every try of every script line, picks the best and says why. Writes talk/proposal.json, never the maker's cut.
//   node scripts/talkcut.mjs check "<project>" [--sync no]
//        what a machine can find in the cut: a word end cut off, a word said twice across a join, sound against picture (sync.mjs), a wrong
//        try, a gap, a line that is missing. Exit 2 when it finds something or a join was not heard yet. It never says a word was said right.
//   node scripts/talkcut.mjs render "<project>" [--burn film|doc|bold|karaoke|boxed|pop|quiet]
//        the approved cut as a film, out/talk_v01.mp4 (never over an older one): whole frames, joined sound, captions from the same words in
//        talk/captions.srt (yours are kept when you corrected them). --burn also writes a copy with the captions in the picture. --draft yes makes talk/draft.mp4 before the approval.
//        For an editor app: node scripts/handoff.mjs "<project>" --from talk --format all
//   node scripts/talkcut.mjs test
// The maker edits and approves on the Talk page of Studio: node scripts/studio.mjs open "<project>". There is no approve command here on purpose.
// Guide: guides/talk-cut.md.
import './oops.js'; // plain-English errors
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { loadWords } from './multicam.mjs';
import { parseScript, spoken } from './prompter.mjs';
import { studio } from './studio-store.mjs';
import { FORMAT, VERSION, current, fingerprint, saveProposal, timeOf } from './talkcut-store.mjs';
import { heardSpan, loudness, pcmFile, probe, quietAt, soundSeconds } from './talkcut-sound.mjs';
import { clipsForTry, clock, findTries, joins, meet, norm, number, takeOf } from './talkcut-edit.mjs';
import { findings, heardJoins } from './talkcut-check.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
export const tool = (name, ...args) => { const r = spawnSync(process.execPath, [path.join(here, name), ...args], { encoding: 'utf8', timeout: 3600000, maxBuffer: 1 << 26 }); return { status: r.status, text: ((r.stdout || '') + (r.stderr || '')).trim() } };
export const PICTURE = /\.(mp4|mov|m4v|webm)$/i, SOUND = /\.(wav|mp3|m4a|flac|ogg|aac)$/i;

// The takes in the project's takes folder: pictures, each with a separate microphone when one has the same name; or sound alone.
export function takeFiles(root) {
  const dir = path.join(root, 'takes'), st = fs.lstatSync(dir, { throwIfNoEntry: false }); if (!st?.isDirectory()) return [];
  const names = fs.readdirSync(dir, { withFileTypes: true }).filter(f => f.isFile() && !f.name.startsWith('.')).map(f => f.name).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  const stem = f => f.replace(/\.[^.]+$/, ''), pictures = names.filter(f => PICTURE.test(f)), sounds = names.filter(f => SOUND.test(f)), used = new Set();
  const list = pictures.map(f => { const mic = pictures.filter(p => stem(p) === stem(f)).length === 1 && sounds.find(s => stem(s) === stem(f)); if (mic) used.add(mic); return { file: 'takes/' + f, ...(mic ? { mic: 'takes/' + mic } : {}) } });
  for (const f of sounds) if (!used.has(f)) list.push({ file: 'takes/' + f });
  const ids = new Set(); for (const t of list) { const name = path.posix.basename(t.file); let id = stem(name).replace(/[^\p{L}\p{N} ._()-]+/gu, ' ').replace(/^[^\p{L}\p{N}]+/u, '').slice(0, 80) || 'take'; if (ids.has(id)) id += ' ' + path.extname(name).slice(1); for (let k = 2; ids.has(id); k++) id = id.replace(/ \d+$/, '') + ' ' + k; ids.add(id); t.id = id }
  return list;
}
export function scriptLines(file) {
  const raw = fs.readFileSync(file, 'utf8').split(/\r?\n/), hear = raw.map(l => /\bHEAR:\s*(.*)$/i.exec(l)?.[1]?.replace(/\[YOU:[^\]]*\]/g, '').trim()).filter(Boolean);
  const text = hear.length ? hear : spoken(parseScript(raw.filter(l => !/^\s*(#|SEE:)/i.test(l)).join('\n'))).map(l => l.text);
  return text.filter(t => norm(t)).map((t, i) => ({ n: i + 1, text: t }));
}
// Flubs and keeps the prompter wrote: takes.json in the project or in takes/.
function marks(root) {
  const out = new Map(); for (const f of ['takes.json', path.join('takes', 'takes.json')]) { let j; try { j = JSON.parse(fs.readFileSync(path.join(root, f), 'utf8')) } catch { continue }
    for (const t of [...(Array.isArray(j.takes) ? j.takes : []), ...(Array.isArray(j.lines) ? j.lines : []).flatMap(l => l.takes || [])]) if (t?.file) out.set(path.posix.basename(String(t.file).replaceAll('\\', '/')), { keep: !!t.keep, flub: t.flub === true, flubs: (Array.isArray(t.flubs) ? t.flubs : []).filter(Number.isFinite) }) }
  return out;
}
// Where a separate microphone sits against the camera's own sound, by sync.mjs.
export function measureSync(film, voice) {
  const r = tool('sync.mjs', film, '--voice', voice), at = [...r.text.matchAll(/^\s*(?:start|middle|end)\s+voice (late|early) by (\d+) ms.*match (-?[\d.]+)/gm)].map(m => ({ ms: (m[1] === 'late' ? 1 : -1) * m[2], match: +m[3] }));
  if (at.length !== 3) return null; const ms = at.map(a => a.ms).sort((a, b) => a - b);
  return { offset: ms[1] / 1000, spread: (ms[2] - ms[0]) / 1000, match: Math.min(...at.map(a => a.match)) };
}

// ---- the best try ----------------------------------------------------------
const bare = w => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''), some = (list, n = 4) => list.slice(0, n).map(w => '"' + bare(w) + '"').join(', ') + (list.length > n ? ' and ' + (list.length - n) + ' more' : '');
export const others = as => as.slice(0, 3).map(([a, b]) => '"' + b + '" where the script has "' + a + '"').join(' and ') + (as.length > 3 ? ' and ' + (as.length - 3) + ' more' : '');
// what is wrong with a try, in plain words; the first that rules it out is said first
function faults(t) {
  const f = []; if (t.flub) f.push('was marked as a flub');
  if (!t.ends && t.missing.length) f.push('stopped after "' + bare(t.lastSaid) + '"'); else if (t.missing.length) f.push('is missing ' + some(t.missing));
  if (t.extra.length) f.push('has ' + some(t.extra) + ' added'); if (t.as.length) f.push('says ' + others(t.as)); return f;
}
export function pick(lines, tries, words) {
  const picks = [], missing = [], used = new Set(), key = t => t.take + ':' + t.from, twin = new Map(); for (const l of lines) twin.set(norm(l.text), (twin.get(norm(l.text)) || 0) + 1);
  for (const l of [...lines].reverse()) { // from the end, so a line the script repeats takes its last saying for its last place
    const list = tries.filter(t => t.line === l.n), name = t => 'try ' + (list.indexOf(t) + 1) + ' (' + t.take + ' at ' + clock(words(t)[t.from].a) + ')';
    const open = list.filter(t => t.good && !used.has(key(t))), rank = t => [t.keep ? 1 : 0, -(t.missing.length + t.extra.length + t.as.length), -t.cutOut.length, t.quiet ? 1 : 0, list.indexOf(t)];
    const best = [...open].sort((a, b) => { const x = rank(a), y = rank(b), i = x.findIndex((v, k) => v !== y[k]); return i < 0 ? 0 : y[i] - x[i] })[0];
    if (!best) { missing.unshift({ line: l.n, why: !list.length ? 'It was not heard in any take.' : list.every(t => !t.good) ? list.map(t => name(t) + ' ' + faults(t).join(' and ')).join('; ').replace(/^t/, 'T') + '.' : 'Its only good try is already used for the same words in another line.' }); continue }
    used.add(key(best)); const rest = list.filter(t => t !== best && !(twin.get(norm(l.text)) > 1));
    const why = [(list.length > 1 ? 'try ' + (list.indexOf(best) + 1) + ' of ' + list.length : 'the only try') + ', ' + best.take + ' at ' + clock(words(best)[best.from].a) + '.', best.keep ? 'You marked it keep.' : '',
      best.missing.length || best.extra.length || best.as.length ? 'It ' + faults(best).join(' and ') + ', the best there is.' + (best.as.length ? ' Listen to it.' : '') : 'Every word of the line was heard.',
      best.cutOut.length ? 'Left out: ' + some(best.cutOut) + '.' : '', best.quiet ? '' : 'It has no real quiet around it: listen to its edges.',
      rest.length ? 'Not used: ' + rest.map(t => name(t) + ' ' + (faults(t).join(' and ') || (t.cutOut.length > best.cutOut.length ? 'needs more cutting' : 'is as complete, but the last good try wins'))).join('; ') + '.' : ''].filter(Boolean).join(' ');
    picks.unshift({ line: l.n, try: best.id, why });
  }
  return { picks, missing };
}

export function propose(root, o = {}) {
  root = fs.realpathSync(root); const said = [], script = path.resolve(root, o.script || 'script.txt'); if (!fs.existsSync(script)) throw Error('No script here: write one spoken line per line in script.txt, or give --script.');
  const lines = scriptLines(script); if (!lines.length) throw Error('The script has no lines to say.');
  const files = takeFiles(root); if (!files.length) throw Error('No takes here: put the recordings in the takes folder of the project, take1.mp4 and so on.');
  const cache = path.join(studio(root), 'talk'), clean = path.join(cache, 'script.txt'), flags = marks(root), takes = []; fs.mkdirSync(cache, { recursive: true }); fs.writeFileSync(clean, lines.map(l => 'HEAR: ' + l.text).join('\n') + '\n');
  let gap = 0, air = 0;
  for (const f of files) {
    const file = path.join(root, f.file), p = probe(file), flag = flags.get(path.posix.basename(f.file)) || { flubs: [] }, take = { id: f.id, file: f.file, size: fs.statSync(file).size, mark: fingerprint(file), picture: p.picture, fps: p.fps };
    if (f.mic) { const s = p.sound && measureSync(file, path.join(root, f.mic)), step = p.fps ? p.fps.den / p.fps.num : 1 / 30;
      if (s && s.match >= .3 && s.spread <= step) { take.sound = { file: f.mic, mark: fingerprint(path.join(root, f.mic)), offset: s.offset, match: s.match, drift: s.spread }; said.push(f.id + ': the microphone ' + f.mic + ' is lined up with the camera (' + Math.round(s.offset * 1000) + ' ms, sync.mjs).') }
      else said.push(f.id + ': the microphone ' + f.mic + ' could not be lined up' + (s ? s.spread > step ? ', it drifts by ' + Math.round(s.spread * 1000) + ' ms' : ', it does not match the camera\'s sound' : '') + '. The camera\'s own sound is used.') }
    else if (!p.sound) { said.push(f.id + ': no sound in it, so it was left out.'); continue }
    const long = soundSeconds(pcmFile(root, take)); take.seconds = +(p.seconds || long).toFixed(3); take.flubs = flag.flubs; take.keep = !!flag.keep; take.flub = !!flag.flub;
    const has = w => fs.existsSync(w + '.words.json') || fs.existsSync(w + '.transcript.json'), mic = take.sound && path.join(root, f.mic), heard = mic && (has(mic) || !has(file)) ? mic : file, out = path.join(cache, f.id + '.tighten.json'); fs.rmSync(out, { force: true });
    const r = tool('tighten.mjs', heard, clean, '--out', out, ...['whisper', 'model'].flatMap(k => o[k] ? ['--' + k, o[k]] : []));
    if (!fs.existsSync(out)) { said.push(f.id + ': no word times, so it was left out. ' + (r.text.split('\n')[0] || '') + ' A word file goes beside it as ' + path.basename(heard) + '.words.json, newer than the take.'); continue }
    const T = JSON.parse(fs.readFileSync(out, 'utf8')), beside = ['.words.json', '.transcript.json'].map(e => heard + e).find(w => fs.existsSync(w) && fs.statSync(w).mtimeMs >= fs.statSync(heard).mtimeMs), shift = heard === mic ? take.sound.offset : 0; gap = Math.max(gap, T.gap); air = Math.max(air, T.air);
    const drop = T.drops.filter(d => /^(filler|restart)/.test(d.why)), pauses = T.cuts.filter(c => c.kind === 'gap'), W = loadWords(JSON.parse(fs.readFileSync(beside, 'utf8'))).filter(w => /[\p{L}\p{N}]/u.test(w.w));
    take.words = W.map((w, i) => { const mid = (w.start + w.end) / 2, d = drop.find(d => mid >= d.start - .001 && mid <= d.end + .001), before = W[i - 1]; const a = Math.min(take.seconds, Math.max(0, w.start + shift));
      return { w: w.w, a: +a.toFixed(3), b: +Math.min(take.seconds, Math.max(a, w.end + shift)).toFixed(3), ...(d ? { out: d.why } : {}), ...(before && pauses.some(c => c.from >= before.end - .001 && c.to <= w.start + .001) ? { pause: true } : {}) } });
    const snd = loudness(root, take), fit = take.words.map((_, i) => heardSpan(snd, take.words, i)); take.words.forEach((w, i) => Object.assign(w, fit[i])); // the times of the sound itself
    take.words.forEach((w, i, all) => { w.a = Math.max(w.a, all[i - 1]?.a ?? 0); w.b = Math.max(w.a, w.b) }); // never before the word said before it
    if (/whisper\.cpp/.test(T.source)) said.push(f.id + ': word times from whisper.cpp are loose, so every edge was placed by the sound.');
    takes.push(take);
  }
  if (!takes.length) throw Error('No take could be read.\n' + said.join('\n'));
  if (takes.some(t => t.picture) && takes.some(t => !t.picture)) { const alone = takes.filter(t => !t.picture); for (const t of alone) { said.push(t.id + ': sound without a picture, left out because the other takes have one.'); takes.splice(takes.indexOf(t), 1) } }
  const cut = { format: FORMAT, version: VERSION, kind: 'proposal', script: path.relative(root, script).replaceAll('\\', '/'), fps: takes.find(t => t.fps)?.fps || { num: 30, den: 1 }, air, gap, lines, takes, tries: [], picks: [], missing: [], changes: [], clips: [] };
  for (const t of takes) { delete t.fps; const snd = loudness(root, t), found = findTries(lines, t.words);
    found.forEach((x, i) => { const next = found.find(y => y.from > x.to), a = t.words[x.from].a, until = Math.min(t.words[x.to].b + 4, next ? t.words[next.from].a : Infinity);
      const one = { ...x, take: t.id, id: t.id + ':' + x.from + '-' + x.to + ':' + x.line, flub: t.flub || t.flubs.some(f => f >= a - .1 && f < until), keep: t.keep, cutOut: t.words.slice(x.from, x.to + 1).filter(w => w.out).map(w => w.w) };
      one.good = !one.flub && one.match >= .8 && one.ends; const c = clipsForTry(cut, root, one); one.quiet = c.length > 0 && c.every(c => quietAt(snd, c.start) && quietAt(snd, c.end)); cut.tries.push(one) }) }
  const got = pick(lines, cut.tries, t => takeOf(cut, t.take).words); cut.picks = got.picks; cut.missing = got.missing;
  cut.clips = got.picks.flatMap(p => clipsForTry(cut, root, cut.tries.find(t => t.id === p.try))); number(cut); meet(cut, root);
  for (const t of cut.tries) t.notes = faults(t), ['missing', 'extra', 'lastSaid', 'ends', 'as', 'keep'].forEach(k => delete t[k]);
  for (const t of takes) { delete t.keep; delete t.flub }
  saveProposal(root, cut); return { cut, said };
}

export async function main([cmd, folder, ...args]) {
  if (cmd === 'test') return (await import('./studio-talk-test.mjs')).talkTest(folder);
  const opt = k => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : undefined };
  if (!folder || !fs.existsSync(folder)) throw Error('node scripts/talkcut.mjs propose "<project folder>" (see the top of the file, and guides/talk-cut.md)');
  if (cmd === 'propose') {
    const own = fs.existsSync(path.join(folder, 'talk', 'cut.json')), { cut, said } = propose(folder, { script: opt('script'), whisper: opt('whisper'), model: opt('model') }), J = joins(cut), end = cut.clips.reduce((n, c) => n + c.end - c.start, 0);
    for (const s of said) console.log(s);
    for (const l of cut.lines) { const p = cut.picks.find(p => p.line === l.n); console.log('Line ' + l.n + ': ' + (p ? p.why : 'NO GOOD TRY. ' + cut.missing.find(m => m.line === l.n).why + ' Record it again, or choose a try in Studio.')) }
    console.log('Proposed: ' + cut.picks.length + ' of ' + cut.lines.length + ' lines, ' + J.length + ' join' + (J.length === 1 ? '' : 's') + ', ' + end.toFixed(1) + ' s. Written: ' + path.join(folder, 'talk', 'proposal.json') + (own ? '. The maker\'s own cut was left alone.' : '.'));
    console.log('A word that is spelled right was not always said right. Next: node scripts/studio.mjs open "' + folder + '" and the Talk page.'); return;
  }
  if (cmd === 'check') {
    const now = current(folder); if (!now) throw Error('There is no cut yet. Run propose first.');
    const list = findings(now.cut, folder, { sync: opt('sync') !== 'no' }), h = heardJoins(folder, now.cut); for (const f of list) console.log((f.at === undefined ? '' : clock(f.at) + '  ') + f.text);
    console.log('Checked ' + (now.saved ? 'the maker\'s cut' : 'the proposal') + ': ' + (list.length ? list.length + ' thing' + (list.length > 1 ? 's' : '') + ' to look at' : 'the machine found no fault') + '. ' + h.filter(j => j.heard).length + ' of ' + h.length + ' joins heard by the maker. A right spelling is not proof that a word was said right.');
    if (list.length || h.some(j => !j.heard)) process.exitCode = 2; return;
  }
  if (cmd === 'render') {
    const r = await (await import('./talkcut-render.mjs')).render(folder, { draft: opt('draft') === 'yes', burn: opt('burn') }); for (const s of r.said) console.log(s);
    console.log((r.draft ? 'Draft: ' : 'Film: ') + r.film + ', ' + r.frames + ' frames, ' + r.seconds.toFixed(2) + ' s.' + (r.sync ? ' ' + r.sync : '') + (r.burned ? ' With captions: ' + r.burned + '.' : '') + ' Captions: ' + r.captions); return;
  }
  throw Error('Use propose, check, render or test. Approving is the maker\'s own press in Studio.');
}
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) main(process.argv.slice(2)).catch(e => { console.error(process.env.STYLE_DEBUG ? e : e.message); process.exitCode = 1 });
