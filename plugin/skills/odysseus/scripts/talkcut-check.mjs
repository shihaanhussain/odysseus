// The check of a talking cut: what a machine can find, and which joins the maker's ear has really heard. A right spelling is never taken as proof.
// The kinds of fault and playing every edge for the ear come from sirioberati/YouTube-AI-Video-Editing-System (MIT), docs/cutting.md and
// tools/qa_cut.py. Ideas only, our own code.
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { read } from './studio-store.mjs';
import { changedTakes, frameOf, ownFile, record, talkDir, timeOf } from './talkcut-store.mjs';
import { cutFrames, loudAt, loudness, pcmFile, soundSeconds } from './talkcut-sound.mjs';
import { findTries, joins, norm, rows, takeOf, tryOf } from './talkcut-edit.mjs';
import { measureSync, others } from './talkcut.mjs';

const q = w => '"' + String(w).replace(/[.,!?;:]+$/, '') + '"';
// Every finding: { kind, line, at (seconds in the cut), text }.
export function findings(cut, root, { sync = false } = {}) {
  const out = [], all = rows(cut), say = (kind, line, at, text) => out.push({ kind, line, at, text }), step = timeOf(1, cut.fps);
  // a word cut off, or a sound still running, at an edge that is a cut
  all.forEach((r, i) => {
    const take = takeOf(cut, r.take), snd = loudness(root, take), edges = [...(r.on ? [] : [['start', r.start, r.at]]), ...(all[i + 1]?.on ? [] : [['end', r.end, r.at + r.seconds]])];
    for (const [side, t, at] of edges) {
      const w = take.words.find(w => t > w.a + .015 && t < w.b - .015), loud = loudAt(snd, t - .01) && loudAt(snd, t);
      if (w) { const inside = r.words.some(x => take.words[x.i] === w); say('clipped', r.line, at, inside ? 'The ' + side + ' of ' + q(w.w) + ' is cut off in line ' + r.line + '.' : 'A piece of ' + q(w.w) + ' is left at the ' + side + ' of line ' + r.line + '.') }
      else if (loud) say('clipped', r.line, at, 'A sound is still running at the ' + side + ' of line ' + r.line + '.');
    }
  });
  // the same words, or the same moment of a take, twice in a row
  const words = all.flatMap(r => r.words.map(w => ({ ...w, row: r, n: norm(w.w) }))).filter(w => w.n), script = ' ' + cut.lines.map(l => norm(l.text)).join(' ') + ' ';
  for (let k = 1; k < words.length; k++) for (let n = Math.min(8, k, words.length - k); n > 0; n--) {
    const a = words.slice(k - n, k).map(w => w.n), b = words.slice(k, k + n).map(w => w.n); if (a.join(' ') !== b.join(' ') || script.includes(' ' + a.join(' ') + ' ' + b.join(' ') + ' ')) continue;
    say('twice', words[k].line ?? words[k].row.line, words[k].at, q(words.slice(k, k + n).map(w => w.w).join(' ')) + ' is said twice' + (words[k - 1].row !== words[k].row ? ' across the join' : '') + ' at line ' + words[k].row.line + '.'); k += n - 1; break;
  }
  for (let i = 1; i < all.length; i++) { const a = all[i - 1], b = all[i]; if (a.take === b.take && b.start < a.end && b.end > a.start) say('twice', b.line, b.at, 'The same moment of ' + b.take + ' plays twice, before and after the join at line ' + b.line + '.') }
  // silence
  for (let k = 1; k < words.length; k++) { const gap = words[k].at - words[k - 1].end; if (gap > cut.gap + step) say('gap', words[k].row.line, words[k - 1].end, 'A gap of ' + gap.toFixed(1) + ' s after ' + q(words[k - 1].w) + '. The line is ' + cut.gap + ' s.') }
  for (const r of all) if (!r.words.length) say('gap', r.line, r.at, 'A part of line ' + r.line + ' has no words in it.');
  // the right try: is the line said, whole, and not one marked as a flub
  for (const l of cut.lines) {
    const mine = all.filter(r => r.line === l.n); if (!mine.length) { say('missing', l.n, undefined, 'Line ' + l.n + ' is not in the cut: ' + l.text); continue }
    const said = mine.flatMap(r => r.words.map(w => ({ w: w.w, a: w.at, b: w.end }))), found = findTries(cut.lines, said), own = found.filter(t => t.line === l.n).sort((a, b) => b.match - a.match)[0], at = mine[0].at;
    if (mine.some(r => tryOf(cut, r.try)?.flub)) say('try', l.n, at, 'Line ' + l.n + ' uses a try that was marked as a flub.');
    if (!own && found[0]) say('try', l.n, at, 'The part placed for line ' + l.n + ' says line ' + found[0].line + '.');
    else if (!own || own.missing.length) say('try', l.n, at, 'Line ' + l.n + ' is not whole. Missing: ' + (own ? own.missing.join(', ') : l.text) + '.');
    if (own?.as.length) say('try', l.n, at, 'Line ' + l.n + ' says ' + others(own.as) + '. Listen: another try may say it right.');
  }
  // sound against picture
  for (const c of changedTakes(cut, root)) say('sync', undefined, all.find(r => r.take === c.take).at, c.text);
  for (const id of new Set(all.map(r => r.take))) {
    const take = takeOf(cut, id), at = all.find(r => r.take === id).at, file = ownFile(root, take.file), dead = take.seconds - soundSeconds(pcmFile(root, take));
    if (dead > .25 && all.some(r => r.take === id && r.end > take.seconds - dead + .02)) say('sync', undefined, at, 'The sound of ' + id + ' stops ' + dead.toFixed(1) + ' s before its picture.');
    if (take.sound && sync) { const s = measureSync(file, ownFile(root, take.sound.file)), off = s && Math.max(Math.abs(s.offset - take.sound.offset), s.spread);
      if (!s || s.match < .3) say('sync', undefined, at, 'The microphone of ' + id + ' does not match its camera.'); else if (off > step + .001) say('sync', undefined, at, 'Sound and picture of ' + id + ' are ' + Math.round(off * 1000) + ' ms apart, more than one frame.') }
  }
  return out.sort((a, b) => (a.at ?? -1) - (b.at ?? -1));
}

// ---- joins heard. The page plays a join from one second before it to one second after it (less at the ends of the cut).
export const AROUND = 1;
export const heardJoins = (root, cut) => { const seen = read(path.join(talkDir(root), 'heard.json'), { joins: {} }).joins; return joins(cut).map(j => ({ ...j, heard: Object.hasOwn(seen, j.key) })) };
const plays = new Map();
// A play is announced when it starts and claimed when it ends: a claim that comes sooner than the sound lasts was not a real play.
export function playing(root, hash, from) {
  if (!Number.isFinite(from) || from < 0) throw Error('Where does the play start?'); for (const [k, p] of plays) if (Date.now() - p.at > 7200000) plays.delete(k);
  const id = randomUUID(); plays.set(id, { root, hash, from, at: Date.now() }); return id;
}
export function heard(root, now, { play, key, to }) {
  const p = plays.get(play), j = joins(now.cut).find(j => j.key === key), end = timeOf(cutFrames(now.cut), now.cut.fps);
  if (!p || p.root !== root || p.hash !== now.hash) throw Error('That play was of another cut.'); if (!j) throw Error('That join is not in the cut.');
  if (!Number.isFinite(to) || p.from > Math.max(0, j.at - AROUND) + .05 || to < Math.min(end, j.at + AROUND) - .05) throw Error('The join was not played through.');
  if (Date.now() - p.at < (to - p.from) * 950 - 100) throw Error('That was too quick to be a real play.');
  record(root, 'heard', { joins: {} }, h => { h.joins[key] = { heard: new Date().toISOString(), times: (h.joins[key]?.times || 0) + 1 }; return true });
}
