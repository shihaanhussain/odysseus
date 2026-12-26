// The Talk page's side of Studio (studio.mjs): what the page shows, and what it may ask for. Every edit goes through talkcut-store.mjs,
// which checks the whole cut, keeps the versions and undo, and refuses a change made on an older cut.
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { takeFiles } from './talkcut.mjs';
import { canTurn, changedTakes, current, edit, load, redo, timeOf, undo } from './talkcut-store.mjs';
import { bringIn, edits, rows, takeOf } from './talkcut-edit.mjs';
import { findings, heard, heardJoins, playing } from './talkcut-check.mjs';
import { approve, approved } from './talkcut-render.mjs';
import { keepTake } from './studio-talk-record.mjs';
import { cutFrames, loudness, soundOf, wavBytes } from './talkcut-sound.mjs';

const working = new Map(); // project folder -> the job that runs or ran last: { what, at (when it ended), text, failed }
const stamp = root => ['talk/proposal.json', 'talk/cut.json', 'talk/heard.json', 'talk/approved.json', 'takes'].map(n => fs.statSync(path.join(root, n), { throwIfNoEntry: false })?.mtimeMs || 0).join('|') + '|' + (working.has(root) ? working.get(root)?.at ?? 'busy' : '');
// For /state: is there a talk here at all? Nothing is written by looking.
export function talkSummary(root) {
  let files; try { files = takeFiles(root) } catch { return undefined }
  return files.length || fs.existsSync(path.join(root, 'talk', 'proposal.json')) ? { takes: files.length, stamp: stamp(root) } : undefined;
}
const pool = c => JSON.stringify([c.lines, c.takes, c.tries]);
export function talkView(root) {
  const now = current(root, { files: false }), run = working.get(root), base = { stamp: stamp(root), takes: takeFiles(root).map(t => t.file), busy: run && !run.at ? run.what : '', did: run?.at ? run.what : '', said: run?.text, failed: run?.failed };
  if (!now) return base;
  const { cut } = now, latest = load(root, 'proposal', { files: false }), proposal = now.saved ? latest : null, all = rows(cut), faults = () => { const gone = changedTakes(cut, root).filter(c => / was not found\./.test(c.text)); return gone.length ? gone.map(c => ({ kind: 'sync', text: c.text })) : findings(cut, root) };
  return { ...base, hash: now.hash, saved: now.saved, unread: base.takes.filter(f => !(latest || cut).takes.some(t => t.file === f)).length, fps: cut.fps, seconds: timeOf(cutFrames(cut), cut.fps), rows: all, joins: heardJoins(root, cut), findings: faults(), approved: approved(root), ...canTurn(root),
    fresh: !!proposal && pool(proposal) !== pool(cut), changes: cut.changes.slice(-200),
    takes: cut.takes.map(t => ({ id: t.id, file: t.file, picture: t.picture, seconds: t.seconds, words: t.words })),
    lines: cut.lines.map(l => ({ ...l, why: (cut.picks.find(p => p.line === l.n) || cut.missing.find(m => m.line === l.n))?.why || '', used: cut.clips.find(c => c.line === l.n)?.try,
      tries: cut.tries.filter(t => t.line === l.n).map(t => ({ id: t.id, take: t.take, at: takeOf(cut, t.take).words[t.from].a, good: t.good, notes: t.notes, text: takeOf(cut, t.take).words.slice(t.from, t.to + 1).map(w => w.w).join(' ') })) })) };
}
// One long job at a time: propose a cut, make the film, write the files for an editor app. The page shows what it said.
const jobs = { propose: ['talkcut.mjs', 'propose'], film: ['talkcut.mjs', 'render'], editor: ['handoff.mjs'] };
function work(root, what) {
  if (working.has(root) && !working.get(root).at) throw Error('Studio is still at work on this talk.'); working.set(root, { what });
  const [script, ...first] = jobs[what], after = what === 'editor' ? ['--from', 'talk', '--format', 'all'] : [];
  execFile(process.execPath, [path.join(path.dirname(fileURLToPath(import.meta.url)), script), ...first, root, ...after], { timeout: 3600000, maxBuffer: 1 << 26 }, (e, out, err) => working.set(root, { what, at: Date.now(), failed: !!e, text: ((out || '') + (err || '')).trim().slice(-4000) }));
}
export function talkAct(root, a) {
  const kind = a?.do;
  if (kind === 'playing' || kind === 'heard') { // a play in progress: a short answer, the page is not drawn again
    const now = current(root); if (!now || now.hash !== a.hash) throw Error('The cut changed since this play began.');
    if (kind === 'playing') return { play: playing(root, a.hash, a.from) };
    heard(root, now, a); return { joins: heardJoins(root, now.cut), stamp: stamp(root) };
  }
  if (kind === 'keep') return keepTake(root, a);
  if (Object.hasOwn(edits, kind)) edit(root, a.hash, c => edits[kind](c, root, a));
  else if (kind === 'undo') undo(root, a.hash);
  else if (kind === 'redo') redo(root, a.hash);
  else if (kind === 'again') edit(root, a.hash, () => { const p = load(root, 'proposal', { files: false }); if (!p) throw Error('There is no proposal here.'); return { ...p, kind: 'maker', changes: [{ what: 'Started again from the proposal.' }] } });
  else if (kind === 'bring') edit(root, a.hash, c => { const p = load(root, 'proposal', { files: false }); if (!p) throw Error('There is no proposal here.'); return bringIn(c, p) });
  else if (kind === 'approve') approve(root, a.hash, a.text);
  else if (Object.hasOwn(jobs, kind)) work(root, kind);
  else throw Error('Unknown change to the talk.');
  return talkView(root);
}
let mixed = { hash: '' };
// GET /talk (the page's data), /talk/wave/<take> (loudness, one byte per 10 ms) and /talk/sound/<cut>.wav (the joined sound of the cut)
export function talkGet(root, req, res, send) {
  const part = decodeURIComponent(req.url.slice(5).split('?')[0]);
  if (!part) return send(200, JSON.stringify(talkView(root)), 'application/json');
  const now = current(root); if (!now) return send(404, 'Not listed.');
  if (part.startsWith('/wave/')) {
    const take = takeOf(now.cut, part.slice(6)); if (!take) return send(404, 'Not listed.');
    const { db, line } = loudness(root, take), floor = line - 14; return send(200, Buffer.from(db.map(v => Math.max(0, Math.min(255, 255 * (v - floor) / Math.max(20, -6 - floor))))), 'application/octet-stream');
  }
  if (part !== '/sound/' + now.hash + '.wav') return send(404, 'Not listed.');
  if (mixed.hash !== now.hash || mixed.root !== root) mixed = { root, hash: now.hash, snd: soundOf(root, now.cut) };
  const size = 44 + mixed.snd.total * 4, m = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || ''), start = m ? +m[1] : 0; if (start >= size) return send(416, 'No sound here.');
  const end = Math.min(size - 1, m?.[2] ? +m[2] : size - 1, start + 4e6 - 1); // a browser asks again for the rest
  const whole = !m && end === size - 1; res.writeHead(whole ? 200 : 206, { 'Content-Type': 'audio/wav', 'Content-Length': end - start + 1, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store', ...(whole ? {} : { 'Content-Range': 'bytes ' + start + '-' + end + '/' + size }) });
  res.end(wavBytes(mixed.snd, start, end));
}
