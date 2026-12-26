// What the maker does inside the film tree: change words, leave notes, point to a film kept elsewhere.
// Everything is recorded in studio/inbox.json (studio-store.mjs). Nothing here renders, spends or approves.
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { add, atomic, change, empty, inbox, read, studio, swap } from './studio-store.mjs';
import { holderId, isLive, list, local } from './guard.mjs';
import { load as recipe } from './rebuild.mjs';

const KEYS = /\b(SEE|HEAR|TEXT|SOUND|SHOT|CUT):/gi;
const cap = (s, n = 90) => s.length > n ? s.slice(0, n - 1) + '…' : s;
const hash = s => createHash('sha256').update(s).digest('hex').slice(0, 16);

// ---- the words on a line, and where they sit, so a change leaves every mark around them alone
function piece(line, key) {
  const end = line.endsWith('\r') ? line.length - 1 : line.length;
  const marks = [...line.slice(0, end).matchAll(KEYS)];
  let a = 0, b = end;
  if (marks.length) {
    const i = marks.findIndex(m => m[1].toUpperCase() === key);
    if (i < 0) return null;
    a = marks[i].index + marks[i][0].length;
    b = marks[i + 1]?.index ?? end;
  } else {
    if (key !== 'HEAR' || /^\s*(#|$)/.test(line)) return null;
    a = /^\s*(?:\[[^\]]*\]\s*)*/.exec(line)[0].length;
  }
  const body = line.slice(a, b);
  a += body.length - body.trimStart().length;
  b = a + line.slice(a, b).replace(/(?:\s*\[[^\]]*\])*\s*$/, '').length;
  return b > a ? { a, b, raw: line.slice(a, b) } : null;
}
// Every line of the script that is spoken, with the shot it belongs to (numbered as board-script.js numbers them).
export function spoken(script) {
  const all = script.split('\n'), rows = all.map(s => s.trim()).filter(s => s && !s.startsWith('#'));
  const shotList = rows.some(s => /\b(SEE|SHOT):/i.test(s)), result = [];
  let shot = 0, seen = false, time = null;
  all.forEach((line, i) => {
    const s = line.trim();
    if (!s || s.startsWith('#')) return;
    if (s.startsWith('[') || seen && /^SEE:/i.test(s) || !shot) { shot++; seen = false; time = null }
    const t = /^(?:\[[^\]]*\]\s*)*?\[(\d+):(\d{1,2}(?:\.\d+)?)\]/.exec(s);
    if (t) time = +t[1] * 60 + +t[2];
    if (/\bSEE:/i.test(s)) seen = true;
    const p = piece(line, 'HEAR');
    if (!p) return;
    const text = p.raw.replace(/\[[^\]]*\]/g, '').replaceAll('*', '').replace(/\s+/g, ' ').trim();
    if (text) result.push({ line: i, raw: p.raw, text, ...(shotList ? { shot } : {}), ...(time !== null ? { at: time } : {}) });
    time = null;
  });
  return result;
}

// ---- a target is one of: idea, look, line:<line in script.txt>, shot:<number>
const LABEL = { idea: 'The idea in one sentence', look: 'Look' };
export const target = on => typeof on === 'string' && /^(?:line|shot):\d{1,6}$|^[a-z]{2,12}$/.test(on);
function open(root, name) {
  const file = path.join(root, name);
  const st = fs.lstatSync(file, { throwIfNoEntry: false });
  if (!st) return null;
  if (!st.isFile() || path.relative(fs.realpathSync(root), fs.realpathSync(file)).startsWith('..')) throw Error('Linked file refused.');
  return fs.readFileSync(file, 'utf8');
}
function boardCell(text, n, column) {
  const all = text.split('\n');
  for (const [line, s] of all.entries()) {
    const m = /^\s*\|\s*0*(\d+)\s*\|/.exec(s);
    if (!m || +m[1] !== n) continue;
    let a = -1;
    for (let i = 0; i < column; i++) a = s.indexOf('|', a + 1);
    const b = s.indexOf('|', a + 1);
    if (a < 0 || b < 0) return null;
    const raw = s.slice(a + 1, b), lead = raw.length - raw.trimStart().length;
    return { file: 'board/shots.md', line, a: a + 1 + lead, b: a + 1 + lead + raw.trim().length, raw: raw.trim() };
  }
  return null;
}
function locate(root, on, load = open) {
  const [kind, value] = on.split(':'), n = +value, parts = [];
  if (LABEL[kind]) {
    const text = load(root, 'brief.md') ?? '', all = text.split('\n');
    for (const [line, s] of all.entries()) {
      const m = new RegExp('^\\s*(?:\\*\\*)?' + LABEL[kind] + ':(?:\\*\\*)?[ \\t]*', 'i').exec(s);
      if (m) return [{ file: 'brief.md', line, a: m[0].length, b: s.trimEnd().length < m[0].length ? m[0].length : s.trimEnd().length, raw: s.slice(m[0].length).trim(), space: !/[ \t]$/.test(m[0]) }];
    }
    return [{ file: 'brief.md', line: -1, raw: '' }];
  }
  const script = load(root, 'script.txt') ?? '', board = load(root, 'board/shots.md') ?? '', all = script.split('\n');
  if (kind === 'line') {
    const p = piece(all[n] || '', 'HEAR');
    if (!p) return [];
    parts.push({ file: 'script.txt', line: n, ...p });
    const shot = spoken(script).find(w => w.line === n)?.shot, cell = shot && boardCell(board, shot, 7);
    if (cell && cell.raw === p.raw) parts.push(cell);
  } else if (kind === 'shot') {
    const cell = boardCell(board, n, 6);
    if (cell?.raw) parts.push(cell);
    let shot = 0, seen = false;
    for (const [line, x] of all.entries()) {
      const s = x.trim();
      if (!s || s.startsWith('#')) continue;
      if (s.startsWith('[') || seen && /^SEE:/i.test(s) || !shot) { shot++; seen = false }
      if (/\bSEE:/i.test(s)) seen = true;
      const p = shot === n && piece(x, 'SEE');
      if (p) { if (!parts.length || p.raw === parts[0].raw) parts.push({ file: 'script.txt', line, ...p }); break }
    }
  }
  return parts;
}
// One reader for one look at the page: a film of 45 shots opens its script once, not 45 times.
function keeper() {
  const kept = new Map();
  return (root, name) => { if (!kept.has(name)) kept.set(name, open(root, name)); return kept.get(name) };
}
export function wordsReader(root) {
  const once = keeper();
  return on => { try { return locate(root, on, once)[0]?.raw } catch { } };
}
// What the project's own rebuild.json says is made from the script, straight or through another step.
export function madeFromScript(root) {
  try {
    const { P, deps, files } = recipe(path.join(root, 'rebuild.json')), script = path.join(root, 'script.txt'), hit = new Set();
    for (let grew = true; grew;) { grew = false; for (const n of Object.keys(P)) if (!hit.has(n) && (files(n).includes(script) || deps(n).some(x => hit.has(x)))) { hit.add(n); grew = true } }
    return [...hit];
  } catch { return [] }
}
// An agent may add lines above a changed one. The maker's words are followed by what they say, then by their place.
function settle(root, e, load = open) {
  if (e.on.startsWith('line:')) {
    const words = spoken(load(root, 'script.txt') ?? ''), old = +e.on.slice(5), same = words.filter(w => w.raw === e.after);
    if (same.length) return { on: 'line:' + same.sort((a, b) => Math.abs(a.line - old) - Math.abs(b.line - old))[0].line, now: e.after };
    // His words are gone. The lines that stood before and after them say where they were.
    const [prev, next] = e.beside || [], after = i => (words[i - 1]?.raw ?? null) === prev, before = i => (words[i + 1]?.raw ?? null) === next;
    const all = words.map((_, i) => i), i = !e.beside ? -1 : all.find(i => after(i) && before(i)) ?? all.find(i => prev && after(i)) ?? all.find(i => next && before(i)) ?? -1;
    const w = words[i] || words.find(w => w.line === old) || [...words].sort((a, b) => Math.abs(a.line - old) - Math.abs(b.line - old))[0];
    return w ? { on: 'line:' + w.line, now: w.raw } : { on: e.on, now: '' };
  }
  return { on: e.on, now: locate(root, e.on, load)[0]?.raw ?? '' };
}
// The file as it was is kept first, then the words are changed in one step.
function write(root, on, id, text) {
  const parts = locate(root, on);
  if (!parts.length) throw Error('These words are no longer in the project. Copy yours and reload.');
  const box = path.join(studio(root), 'versions', id), files = [];
  for (const name of new Set(parts.map(p => p.file))) {
    const old = open(root, name) ?? '', all = old.split('\n');
    for (const p of parts.filter(p => p.file === name)) {
      if (p.line < 0) { all.splice(old.endsWith('\n') || !old ? -1 : all.length, 0, '**' + LABEL[on] + ':** ' + text); continue }
      all[p.line] = all[p.line].slice(0, p.a) + (p.space ? ' ' : '') + text + all[p.line].slice(p.b);
    }
    const kept = path.join(box, new Date().toISOString().replace(/[:.]/g, '-') + '-' + randomUUID().slice(0, 4) + '-' + path.basename(name));
    fs.mkdirSync(box, { recursive: true });
    fs.writeFileSync(kept, old, { flag: 'wx' });
    const file = path.join(root, name), tmp = file + '.' + randomUUID();
    try { fs.writeFileSync(tmp, all.join('\n'), { flag: 'wx' }); swap(tmp, file) } finally { fs.rmSync(tmp, { force: true }) }
    files.push({ file: name, kept: path.relative(root, kept).replaceAll('\\', '/') });
  }
  return files;
}
const place = on => on === 'idea' ? 'the idea' : on === 'look' ? 'the look' : on.startsWith('shot:') ? 'what shot ' + on.slice(5) + ' shows' : 'a script line';
const quote = s => s ? '"' + s + '"' : 'nothing';
function tidy(on, text) {
  if (typeof text !== 'string') throw Error('Write the new words.');
  const s = text.replace(/\s+/g, ' ').trim();
  if (!s || s.length > 4000) throw Error('Write between 1 and 4,000 characters.');
  if (/^(line|shot):/.test(on) && (/\b(SEE|HEAR|TEXT|SOUND|SHOT|CUT):/i.test(s) || /^[#[]/.test(s) || s.includes('|')))
    throw Error('Leave out the sign | , a first # or [ , and marks such as SEE: or HEAR:. The script uses them.');
  return s;
}

// ---- a live lease in another chat's name: the project opens read only
export function lockOf(root) {
  try {
    const L = list(root).find(x => isLive(x) && x.holder !== holderId());
    return L ? { holder: /^[0-9a-f]{8}-[0-9a-f-]{20,}$/i.test(L.holder) ? 'another chat (' + L.holder.slice(0, 8) + ')' : String(L.holder).slice(0, 80), work: L.name, until: local(L.expires) } : null;
  } catch { return null }
}

export const treeKinds = new Set(['words', 'wordsAnswer', 'noteState', 'redo', 'film']);
export function treeChange(root, a, touch) {
  if (a.kind === 'film') return setFilm(root, a.path);
  return change(inbox(root), empty(), d => {
    d.edits ||= [];
    const iso = new Date().toISOString();
    if (a.kind === 'noteState') {
      const n = d.notes.find(n => n.id === a.id);
      if (!n) throw Error('Note missing.');
      if (a.done) n.done = iso.slice(0, 10); else delete n.done;
      add(d, 'maker', a.done ? 'done' : 'note', (a.done ? 'Closed the note: ' : 'Opened the note again: ') + n.text, { about: n.id });
      return true;
    }
    if (a.kind === 'redo') {
      if (!target(a.on)) throw Error('Choose a part of the tree.');
      const n = d.notes.find(n => n.id === a.note);
      add(d, 'maker', 'redo', 'Please redo ' + (a.on.startsWith('shot:') ? 'shot ' + a.on.slice(5) : a.on) + (n ? '. My note: ' + n.text : '.'), { on: a.on, about: n?.id });
      if (n) n.asked = iso;
      return true;
    }
    if (a.kind === 'words') {
      if (!target(a.on) || !(LABEL[a.on] || /^(line|shot):/.test(a.on)) || typeof a.before !== 'string') throw Error('Choose words that can be changed here.');
      // Lines added above while he was writing move his line: the words he started from find it again.
      if (a.on.startsWith('line:')) a.on = settle(root, { on: a.on, after: a.before }).on;
      const text = tidy(a.on, a.text), parts = locate(root, a.on), now = parts[0]?.raw;
      const e = { id: randomUUID(), at: iso, who: 'maker', on: a.on, before: a.before, after: text };
      // Someone wrote here since the page was read. Both versions are kept and the maker chooses.
      if (now !== a.before) { d.edits.push({ ...e, now: settle(root, e).now, state: 'clash' }); return true }
      if (now === text) throw Error('Those are the words already there.');
      const near = a.on.startsWith('line:') ? spoken(open(root, 'script.txt')) : [], i = near.findIndex(w => 'line:' + w.line === a.on);
      d.edits.push({ ...e, on: a.on, ...(i < 0 ? {} : { beside: [near[i - 1]?.raw, near[i + 1]?.raw].map(x => x ?? null) }), files: write(root, a.on, e.id, text), state: 'saved' });
      add(d, 'maker', 'words', 'I changed ' + place(a.on) + ' from ' + quote(now) + ' to ' + quote(text) + '. Keep my words. Remake nothing until I ask.', { on: a.on, about: e.id });
      return true;
    }
    const e = d.edits.find(e => e.id === a.id);
    if (!e) throw Error('That change is missing.');
    const live = settle(root, e);
    if (a.choice === 'redo') {
      if (!['saved', 'left'].includes(e.state)) throw Error('This was already asked for or taken back.');
      e.state = 'asked';
      add(d, 'maker', 'redo', 'Redo these, because I changed ' + place(e.on) + ' to ' + quote(e.after) + ': ' + (touch?.(live.on)?.items.join(', ') || 'whatever was made from it') + '.', { on: live.on, about: e.id });
    } else if (a.choice === 'leave') e.state = 'left';
    else if (a.choice === 'theirs') e.state = 'theirs';
    else if (a.choice === 'mine') {
      if (live.now === e.after) { e.state = 'saved'; return true }
      if (a.now !== live.now) throw Error('The words changed again just now. Look at both once more.');
      e.files = [...(e.files || []), ...write(root, live.on, e.id, e.after)];
      Object.assign(e, { over: live.now, state: 'saved' });
      if (!e.now) e.before ||= live.now;
      add(d, 'maker', 'words', 'I kept my words for ' + place(e.on) + ': ' + quote(e.after) + '. They replace ' + quote(live.now) + '.', { on: live.on, about: e.id });
    } else if (a.choice === 'undo') {
      if (!['saved', 'asked', 'left', 'done'].includes(e.state)) throw Error('This change is already taken back.');
      if (live.now !== e.after) throw Error('These words were changed again after yours. Choose which to keep.');
      const back = e.over ?? e.before;
      if (!back && LABEL[e.on]) e.files.push(...write(root, live.on, e.id, ''));
      else e.files.push(...write(root, live.on, e.id, back));
      e.state = 'undone';
      add(d, 'maker', 'undo', 'I took back my change to ' + place(e.on) + '. It says ' + quote(back) + ' again.', { on: live.on, about: e.id });
    } else throw Error('Unknown choice.');
    return true;
  });
}
// The record as the page shows it: an agent's done or answer counts, and words an agent wrote over are named.
export function treeRecord(root, d) {
  const said = new Map();
  for (const m of d.messages || []) if (m.who === 'agent' && m.about && !m.undone) said.set(m.about, [...(said.get(m.about) || []), m]);
  const closed = id => (said.get(id) || []).some(m => m.kind === 'done');
  const notes = (d.notes || []).map(n => n.on || n.card ? { ...n, state: n.done || closed(n.id) ? 'Done' : said.has(n.id) ? 'Answered' : 'Open' } : n);
  const newest = new Map(), once = keeper();
  for (const e of d.edits || []) if (e.state !== 'undone' && e.state !== 'theirs') newest.set(e.on, e.id);
  const edits = (d.edits || []).slice(-300).map(e => {
    const x = { ...e, state: e.state === 'asked' && closed(e.id) ? 'done' : e.state };
    if (x.state === 'clash') { try { x.now = settle(root, e, once).now } catch { } return x }
    if (!['saved', 'asked', 'left', 'done'].includes(x.state) || newest.get(e.on) !== e.id) return x;
    try { const live = settle(root, e, once); if (live.now !== e.after) x.changed = live.now || ''; else x.on = live.on } catch { /* an unreadable file is reported by the page itself */ }
    return x;
  });
  return { notes, edits };
}

// ---- a film or its frames kept outside the project folder: the maker points to them once
const VIDEO = { mp4: 'video/mp4', m4v: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime' };
const IMAGE = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp' };
const ext = f => path.extname(f).slice(1).toLowerCase();
const saved = root => {
  for (const f of ['project.json', 'studio/inbox.json']) try { const x = JSON.parse(fs.readFileSync(path.join(root, f), 'utf8')).film; if (x && typeof x === 'object') return x } catch { }
  return {};
};
function setFilm(root, given) {
  const p = typeof given === 'string' ? given.trim().replace(/^["']|["']$/g, '') : '';
  if (!path.isAbsolute(p)) throw Error('Paste the full path, for example D:\\Films\\my-film.mp4');
  const st = fs.statSync(p, { throwIfNoEntry: false });
  if (!st) throw Error('Nothing is there. Check the path.');
  const real = fs.realpathSync(p), key = st.isFile() && VIDEO[ext(p)] ? 'final' : st.isDirectory() && fs.readdirSync(real).some(f => IMAGE[ext(f)]) ? 'frames' : '';
  if (!key) throw Error('Choose a finished video (mp4, mov or webm) or a folder of pictures.');
  const pj = path.join(root, 'project.json'), has = fs.existsSync(pj);
  return change(has ? pj : inbox(root), empty(), d => { d.film = { ...d.film, [key]: real }; return true });
}
// "real" stays on this side: it is not enumerable, so the page never receives a path.
const listing = (name, real, type, kind) => {
  const st = fs.statSync(real);
  return Object.defineProperty({ name, type, kind, url: '/f/' + createHash('sha256').update(real + '\0' + st.mtimeMs + ':' + st.size).digest('hex') }, 'real', { value: real });
};
export function filmFiles(root) {
  const { final } = saved(root);
  try { return final && VIDEO[ext(final)] ? [listing('film/' + path.basename(final), final, VIDEO[ext(final)], 'video')] : [] } catch { return [] }
}

// ---- pictures for shots that have none: the maker's own frames, else stills cut from the finished film at each shot's planned time
const jobs = new Map();
const run = (...args) => new Promise(done => execFile('ffmpeg', args, { timeout: 60000, windowsHide: true, maxBuffer: 1e7 }, (error, out, err) => done({ error, err: String(err) })));
export function shotStills(root, tree, files) {
  const need = tree.shots.filter(s => !s.tries?.length && !s.preview), { frames } = saved(root), found = {};
  if (!need.length) return found;
  try {
    const pictures = frames ? fs.readdirSync(frames).filter(f => IMAGE[ext(f)]).slice(0, 5000) : [];
    const numbered = new Map();
    for (const f of pictures) { const m = /(?:^|[^a-z])(?:shot|s)[-_ ]?0*(\d+)(?:\D|$)/i.exec(f) || pictures.length === tree.shots.length && /0*(\d+)\.[^.]+$/.exec(f); if (m && !numbered.has(+m[1])) numbered.set(+m[1], f) }
    for (const s of need) if (numbered.has(s.n)) found[s.n] = listing('film/' + numbered.get(s.n), path.join(frames, numbered.get(s.n)), IMAGE[ext(numbered.get(s.n))], 'image');
  } catch { }
  if (Object.keys(found).length) return found;
  const film = files.find(f => f.name === tree.final), timed = need.filter(s => s.seconds > 0 && s.at >= 0);
  if (!film || timed.length < need.length) return found;
  const source = film.real || path.join(root, film.name), key = hash(film.url + JSON.stringify(timed.map(s => [s.n, s.at, s.seconds])));
  const box = path.join(studio(root), 'frames', key), ready = path.join(box, 'ready.json'), name = s => path.join(box, 'shot-' + String(s.n).padStart(2, '0') + '.jpg');
  const done = read(ready, null);
  if (done) {
    if (done.match) for (const s of timed) try { found[s.n] = listing('film/shot-' + s.n, name(s), 'image/jpeg', 'image') } catch { }
    return found;
  }
  if (!jobs.has(key)) jobs.set(key, (async () => {
    const m = /Duration: (\d+):(\d+):(\d+(?:\.\d+)?)/.exec((await run('-hide_banner', '-i', source)).err);
    if (!m) return; // no ffmpeg on this computer, or it cannot read the film: shots stay in words
    const length = +m[1] * 3600 + +m[2] * 60 + +m[3], plan = Math.max(...timed.map(s => s.at + s.seconds));
    fs.mkdirSync(box, { recursive: true });
    const match = Math.abs(length - plan) <= Math.max(1.5, plan * .02);
    // Twelve stills a run: starting ffmpeg costs more than cutting one picture.
    if (match) for (let i = 0; i < timed.length; i += 12) {
      const part = timed.slice(i, i + 12);
      await run('-hide_banner', '-loglevel', 'error', '-y', ...part.flatMap(s => ['-ss', String(Math.min(length - .4, s.at + s.seconds * .6)), '-i', source]),
        ...part.flatMap((s, j) => ['-map', j + ':v:0', '-frames:v', '1', '-vf', 'scale=-2:640', '-q:v', '4', name(s)]));
    }
    // A busy computer can drop one: each missing still gets a second, separate try.
    if (match) for (const s of timed) if (!fs.existsSync(name(s))) await run('-hide_banner', '-loglevel', 'error', '-y', '-ss', String(Math.max(0, Math.min(length - 1, s.at + s.seconds * .5))), '-i', source, '-frames:v', '1', '-vf', 'scale=-2:640', '-q:v', '4', name(s));
    atomic(ready, { match, length, plan });
  })().catch(() => { }));
  return found;
}
export const stillsBusy = () => Promise.allSettled([...jobs.values()]);
