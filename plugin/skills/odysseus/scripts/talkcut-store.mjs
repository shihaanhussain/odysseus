// The cut file of a talking video: one JSON format, its checker, and the two files it lives in. Used by talkcut.mjs and Studio.
//   talk/proposal.json   what the assistant proposes (talkcut.mjs propose). Written again on every run.
//   talk/cut.json        the maker's own cut. Only the maker's edits in Studio write it; a proposal never does.
//   talk/versions/       the last versions of both. talk/history.json holds undo and redo.
// The format is written out in guides/talk-cut.md. Times are seconds on the clock of the full take. An edge sits on a whole frame.
// The split between a proposal and the maker's cut, and clips as intervals of the full take, come from sirioberati/YouTube-AI-Video-Editing-System
// (MIT), docs/formats.md. Ideas only, our own code.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { atomic, change, read } from './studio-store.mjs';

export const FORMAT = 'odysseus-talkcut', VERSION = 1, KEEP = 30, UNDO = 100;
export const frameOf = (t, r) => Math.round(t * r.num / r.den), timeOf = (f, r) => +(f * r.den / r.num).toFixed(6);
export const hashOf = cut => createHash('sha256').update(JSON.stringify(cut)).digest('hex').slice(0, 20);

export function talkDir(root, make) {
  const real = fs.realpathSync(root), dir = path.join(real, 'talk');
  if (make) fs.mkdirSync(dir, { recursive: true });
  if (fs.existsSync(dir) && fs.realpathSync(dir) !== dir) throw Error('Linked talk folder refused.');
  return dir;
}
const at = (root, name) => path.join(talkDir(root), name);
// A file of this project by the name the cut gives it: never outside the folder, never through a link.
export function ownFile(root, name) {
  if (typeof name !== 'string' || !name || /[\\\0]|^[a-z]:|^\/|(^|\/)\.\.?(\/|$)/i.test(name)) throw Error('"' + name + '" is outside the project');
  const real = fs.realpathSync(root), file = path.join(real, ...name.split('/')), st = fs.statSync(file, { throwIfNoEntry: false });
  for (let p = file; p !== real; p = path.dirname(p)) if (fs.lstatSync(p, { throwIfNoEntry: false })?.isSymbolicLink()) throw Error('"' + name + '" is a linked file, or sits in a linked folder');
  if (!st?.isFile()) throw Error('"' + name + '" was not found');
  return file;
}

// What a recording is known by: its size and three stretches of it, so another recording under the same name is seen.
export function fingerprint(file) {
  const size = fs.statSync(file).size, h = createHash('sha256').update(String(size)), b = Buffer.alloc(65536), fd = fs.openSync(file, 'r');
  try { for (const from of [0, Math.floor(size / 2), Math.max(0, size - b.length)]) h.update(b.subarray(0, fs.readSync(fd, b, 0, b.length, from))) } finally { fs.closeSync(fd) }
  return h.digest('hex').slice(0, 20);
}
// The takes the cut plays whose picture or microphone is no longer the file its words were read from: { take, text }.
export function changedTakes(cut, root) {
  const out = []; for (const t of cut.takes) if (cut.clips.some(c => c.take === t.id)) for (const [f, mark, size, what] of [[t.file, t.mark, t.size, t.id], ...(t.sound ? [[t.sound.file, t.sound.mark, undefined, 'The microphone of ' + t.id]] : [])]) {
    let file; try { file = ownFile(root, f) } catch (e) { out.push({ take: t.id, text: what + ': ' + e.message + '. Put it back, or start again from a new proposal.' }); continue }
    if (mark ? fingerprint(file) !== mark : size && fs.statSync(file).size !== size) out.push({ take: t.id, text: what + ' was changed after its words were read. Propose again, then bring in the new takes.' }) }
  return out;
}

// Every fault in a cut file, in plain words. An empty list means it can be used. Give the project folder to check the files too. A take the cut
// does not play may be gone; with files: false so may one it plays, so the maker can still look, undo and start again.
export function checkCut(cut, root, { files = true } = {}) {
  const bad = [], say = s => { if (bad.length < 50) bad.push(s) }, num = v => typeof v === 'number' && Number.isFinite(v), text = v => typeof v === 'string';
  if (!cut || typeof cut !== 'object') return ['This is not a cut file.'];
  if (cut.format !== FORMAT) say('The format must be "' + FORMAT + '".');
  if (cut.version !== VERSION) say('This tool reads version ' + VERSION + ' of the format.');
  if (!['proposal', 'maker'].includes(cut.kind)) say('The kind must be proposal or maker.');
  for (const k of ['lines', 'takes', 'tries', 'clips', 'picks', 'missing', 'changes']) if (!Array.isArray(cut[k])) say('There is no list called ' + k + '.');
  if (!(Number.isInteger(cut.fps?.num) && Number.isInteger(cut.fps?.den) && cut.fps.num > 0 && cut.fps.den > 0 && cut.fps.num / cut.fps.den <= 240)) say('The frame rate must be two whole numbers, num and den.');
  if (bad.length) return bad;
  const once = (list, key, what) => { const seen = new Map(); for (const x of list) { if (seen.has(x?.[key])) say(what + ' ' + x?.[key] + ' is there twice.'); seen.set(x?.[key], x) } return seen };
  const lines = once(cut.lines, 'n', 'Line'), takes = once(cut.takes, 'id', 'Take'), tries = once(cut.tries, 'id', 'Try'); once(cut.clips, 'id', 'Clip');
  for (const l of cut.lines) if (!Number.isInteger(l?.n) || !text(l.text) || !l.text.trim()) say('A script line needs a number and its words.');
  for (const t of cut.takes) {
    if (!text(t?.id) || !/^[\p{L}\p{N}][\p{L}\p{N} ._()-]{0,99}$/u.test(t.id)) { say('A take needs a short plain name.'); continue }
    if (!num(t.seconds) || t.seconds <= 0) say(t.id + ': its length is not a number.');
    for (const f of [t.file, t.sound?.file].filter(f => f !== undefined)) if (root) try { ownFile(root, f) } catch (e) { if (!/ was not found$/.test(e.message) || files && cut.clips.some(c => c?.take === t.id)) say(t.id + ': ' + e.message + '.') }
    if (!Array.isArray(t.words) || !Array.isArray(t.flubs)) { say(t.id + ' needs a list of words and a list of flubs.'); continue }
    let last = -1;
    for (const [i, w] of t.words.entries()) if (!text(w?.w) || !num(w.a) || !num(w.b) || w.b < w.a || w.a < last || w.a < 0 || w.a > t.seconds) { say(t.id + ': word ' + i + ' is out of order or has no time.'); break } else last = w.a;
  }
  for (const t of cut.tries) {
    const words = takes.get(t?.take)?.words;
    if (!words) say('Try ' + t?.id + ': there is no take called ' + t?.take + '.');
    else for (const k of [t.from, t.to]) if (!Number.isInteger(k) || !words[k] || t.from > t.to) { say('Try ' + t.id + ': there is no word ' + k + ' there.'); break }
    if (!lines.has(t?.line)) say('Try ' + t?.id + ': there is no line ' + t?.line + '.');
  }
  for (const c of cut.clips) {
    const id = 'Clip ' + c?.id, take = takes.get(c?.take), t = tries.get(c?.try);
    if (!text(c?.id) || !c.id) { say('A clip needs a name.'); continue }
    if (!take) { say(id + ': there is no take called ' + c.take + '.'); continue }
    if (!lines.has(c.line)) say(id + ': there is no line ' + c.line + '.');
    if (c.try !== undefined && !t) say(id + ': there is no try called ' + c.try + '.');
    if (t && (t.line !== c.line || t.take !== c.take)) say(id + ' is for line ' + c.line + ', but ' + t.id + ' is a try of line ' + t.line + ' in ' + t.take + '.');
    if (!num(c.start) || !num(c.end)) { say(id + ': its start or end is not a number.'); continue }
    if (c.end <= c.start) say(id + ' ends before it starts.');
    if (c.start < 0 || c.end > take.seconds + 1e-6) say(id + ' runs past the end of ' + take.id + '.');
    for (const v of [c.start, c.end]) if (Math.abs(timeOf(frameOf(v, cut.fps), cut.fps) - v) > 1e-5) say(id + ': ' + v + ' s is not on a whole frame.');
  }
  return bad;
}
const sound = (cut, root, o) => { const bad = checkCut(cut, root, o); if (bad.length) throw Error(bad.slice(0, 5).join(' ')); return cut };

function version(root, name) {
  const from = at(root, name + '.json'); if (!fs.existsSync(from)) return;
  const dir = at(root, 'versions'); fs.mkdirSync(dir, { recursive: true });
  const list = () => fs.readdirSync(dir).filter(f => new RegExp('^' + name + '-\\d{6}\\.json$').test(f)).sort();
  fs.copyFileSync(from, path.join(dir, name + '-' + String(+(list().at(-1)?.match(/\d{6}/)[0] ?? 0) + 1).padStart(6, '0') + '.json'));
  for (const old of list().slice(0, -KEEP)) fs.rmSync(path.join(dir, old));
}
export const record = (root, name, start, fn) => { talkDir(root, true); return change(at(root, name + '.json'), start, fn) };
const history = (root, fn) => record(root, 'history', { back: [], forward: [] }, fn); // its lock covers cut.json too
export const load = (root, name, o) => { const cut = read(at(root, name + '.json'), null); return cut && sound(cut, root, o) };
export function saveProposal(root, cut) {
  if (cut.kind !== 'proposal') throw Error('Only a proposal is saved here. The maker\'s cut is changed in Studio.');
  sound(cut, root);
  history(root, () => { version(root, 'proposal'); atomic(at(root, 'proposal.json'), cut) });
}
// The maker's cut. Before the first edit it is the proposal, not yet written. null when nothing was proposed.
export function current(root, o) {
  const own = load(root, 'cut', o), proposal = own ? null : load(root, 'proposal', o), cut = own || (proposal && { ...proposal, kind: 'maker' });
  return cut && { cut, hash: hashOf(cut), saved: !!own };
}
// What an undo step needs. The takes and their words stay the same through ordinary edits, so only the edited part is kept.
const part = c => ({ clips: c.clips, changes: c.changes }), same = (a, b) => JSON.stringify({ ...a, ...part({}) }) === JSON.stringify({ ...b, ...part({}) });
function step(root, base, fn) {
  let result;
  history(root, h => {
    const now = current(root, { files: false }); if (!now) throw Error('There is no cut yet. Propose one first.');
    if (now.hash !== base) throw Error('The cut changed in another window. Look at it again, then repeat your change.');
    const next = sound(fn(h, now.cut), root);
    version(root, 'cut'); atomic(at(root, 'cut.json'), next);
    result = { cut: next, hash: hashOf(next), saved: true };
    return true;
  });
  return result;
}
export const edit = (root, base, fn) => step(root, base, (h, now) => {
  let next = structuredClone(now); next = fn(next) || next;
  if (JSON.stringify(next) === JSON.stringify(now)) return next; // nothing changed: no undo step
  h.back.push(same(now, next) ? part(now) : now); h.back = h.back.slice(-UNDO); h.forward = [];
  return next;
});
const turn = (from, to, none) => (root, base) => step(root, base, (h, now) => {
  const last = h[from].pop(); if (!last) throw Error(none);
  const next = { ...now, ...last };
  h[to].push(last.format ? now : part(now));
  return next;
});
export const undo = turn('back', 'forward', 'Nothing left to undo.'), redo = turn('forward', 'back', 'Nothing left to redo.');
export const canTurn = root => { const h = read(at(root, 'history.json'), { back: [], forward: [] }); return { undo: h.back.length, redo: h.forward.length } };
