// Edits of a talking cut, by its words: used by the proposal and by the Studio page. Each edit is a plain function on the cut
// (guides/talk-cut.md); talkcut-store.mjs checks the result, saves it and keeps undo. Edges are placed by the sound (talkcut-sound.mjs).
import { frameOf, timeOf } from './talkcut-store.mjs';
import { heardSpan, layout, loudness, quietEdge } from './talkcut-sound.mjs';

export const PRE = .05; // air before a word, as tighten.mjs keeps it
export const norm = s => String(s).toLowerCase().replace(/[\u2019']/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
export const takeOf = (cut, id) => cut.takes.find(t => t.id === id), tryOf = (cut, id) => cut.tries.find(t => t.id === id);
export const clock = t => Math.floor(t / 60) + ':' + (t % 60).toFixed(2).padStart(5, '0');
// the words a clip plays: those whose middle lies inside it
export const wordsIn = (cut, c) => takeOf(cut, c.take).words.flatMap((w, i) => { const m = (w.a + w.b) / 2; return m >= c.start && m < c.end ? [i] : [] });
const nextId = cut => { let n = Math.max(0, ...cut.clips.map(c => +/^c(\d+)$/.exec(c.id)?.[1] || 0)); return () => 'c' + ++n };

// where the cut may open before word i and close after word i: in the quiet beside it
export function openAt(cut, snd, words, i) {
  const at = heardSpan(snd, words, i).a, lo = i ? Math.min(at, heardSpan(snd, words, i - 1).b) : 0;
  return quietEdge(snd, lo, at, Math.max(lo, at - PRE), cut.fps);
}
export function closeAt(cut, snd, words, i, seconds) {
  const at = heardSpan(snd, words, i).b, hi = words[i + 1] ? Math.max(at, heardSpan(snd, words, i + 1).a) : seconds;
  return quietEdge(snd, at, hi, Math.min(hi, at + cut.air), cut.fps);
}
// Runs of words of one take, each run as one clip.
function clipsOf(cut, root, takeId, runs, base) {
  const take = takeOf(cut, takeId), snd = loudness(root, take);
  return runs.filter(r => r.length).map(r => { const start = openAt(cut, snd, take.words, r[0]).t, end = closeAt(cut, snd, take.words, r.at(-1), take.seconds).t;
    return { ...base, take: takeId, start, end: Math.max(end, timeOf(frameOf(start, cut.fps) + 1, cut.fps)) } });
}
// A try as clips: its words, without the fillers and long pauses tighten.mjs named.
export function clipsForTry(cut, root, t) {
  const words = takeOf(cut, t.take).words, runs = [[]];
  for (let i = t.from; i <= t.to; i++) { if (words[i].out) { if (runs.at(-1).length) runs.push([]); continue } if (words[i].pause && runs.at(-1).length) runs.push([]); runs.at(-1).push(i) }
  return clipsOf(cut, root, t.take, runs, { id: '', line: t.line, try: t.id });
}
// Two clips said straight on in one take, with nothing but a normal pause between them, meet in the middle of it: no join to hear.
export function meet(cut, root) {
  for (let i = 1; i < cut.clips.length; i++) {
    const a = cut.clips[i - 1], b = cut.clips[i]; if (a.take !== b.take || b.start < a.start) continue;
    const take = takeOf(cut, a.take), last = wordsIn(cut, a).at(-1), first = wordsIn(cut, b)[0]; if (last === undefined || first !== last + 1) continue;
    const snd = loudness(root, take), lo = heardSpan(snd, take.words, last).b, hi = heardSpan(snd, take.words, first).a;
    if (hi - lo <= cut.gap && !take.words[first].pause && a.end !== b.start) a.end = b.start = quietEdge(snd, lo, hi, (lo + hi) / 2, cut.fps).t;
  }
}
export function number(cut) { const id = nextId(cut); for (const c of cut.clips) if (!c.id) c.id = id(); return cut }
const quote = (cut, c, list) => { const w = list.map(i => takeOf(cut, c.take).words[i].w); return '"' + (w.length > 6 ? [...w.slice(0, 3), '...', ...w.slice(-2)] : w).join(' ') + '"' };
const mark = (cut, what, line) => { cut.changes.push({ what, ...(line ? { line } : {}) }); return cut };
const clipAt = (cut, id) => { const i = cut.clips.findIndex(c => c.id === id); if (i < 0) throw Error('That part is no longer in the cut.'); return i };

export const edits = {
  // words: [{ clip, word }], word is its place in the take
  words(cut, root, { words }) {
    if (!Array.isArray(words) || !words.length || words.length > 20000) throw Error('Select some words first.');
    const gone = new Map(); for (const w of words) { const c = cut.clips[clipAt(cut, w?.clip)]; if (!wordsIn(cut, c).includes(w.word)) throw Error('That word is no longer in the cut.'); (gone.get(c.id) || gone.set(c.id, new Set()).get(c.id)).add(w.word) }
    const said = [], id = nextId(cut);
    cut.clips = cut.clips.flatMap(c => {
      const out = gone.get(c.id); if (!out) return [c];
      const all = wordsIn(cut, c), runs = [[]]; said.push([quote(cut, c, all.filter(i => out.has(i))), c.line]);
      for (const i of all) if (out.has(i)) { if (runs.at(-1).length) runs.push([]) } else runs.at(-1).push(i);
      const keep = runs.filter(r => r.length), made = clipsOf(cut, root, c.take, keep, { id: '', line: c.line, ...(c.try ? { try: c.try } : {}) });
      return made.map((m, k) => ({ ...m, id: k ? id() : c.id, start: keep[k][0] === all[0] ? c.start : m.start, end: keep[k].at(-1) === all.at(-1) ? c.end : m.end }));
    });
    return mark(cut, 'Took out ' + said.map(s => s[0]).join(' and ') + '.', said[0][1]);
  },
  // another try for a line, or the first one for a line that has none
  swap(cut, root, { line, to }) {
    const t = tryOf(cut, to); if (!t || t.line !== line) throw Error('Choose a try of that line.');
    const first = cut.clips.findIndex(c => c.line === line), order = n => cut.lines.findIndex(l => l.n === n), rest = cut.clips.filter(c => c.line !== line);
    let at = first >= 0 ? cut.clips.slice(0, first).filter(c => c.line !== line).length : rest.findIndex(c => order(c.line) > order(line)); if (at < 0) at = rest.length;
    cut.clips = [...rest.slice(0, at), ...clipsForTry(cut, root, t), ...rest.slice(at)];
    return mark(number(cut), 'Line ' + line + ' now uses the try in ' + t.take + ' at ' + clock(takeOf(cut, t.take).words[t.from].a) + '.', line);
  },
  // an edge, anywhere in the full take
  edge(cut, root, { clip, side, time }) {
    const c = cut.clips[clipAt(cut, clip)], take = takeOf(cut, c.take); if (!['start', 'end'].includes(side) || !Number.isFinite(time)) throw Error('Choose an edge and a time.');
    const max = Math.floor(take.seconds * cut.fps.num / cut.fps.den + 1e-6), f = frameOf(time, cut.fps), s = frameOf(c.start, cut.fps), e = frameOf(c.end, cut.fps), was = c[side];
    c[side] = timeOf(side === 'start' ? Math.max(0, Math.min(e - 2, f)) : Math.min(max, Math.max(s + 2, f)), cut.fps);
    if (c[side] === was) throw Error('The edge is already there.');
    return mark(cut, 'Moved the ' + side + ' of line ' + c.line + ' from ' + clock(was) + ' to ' + clock(c[side]) + ' in ' + take.id + '.', c.line);
  },
  // a part one place earlier or later
  move(cut, root, { clip, by }) {
    const i = clipAt(cut, clip), j = i + by; if (![1, -1].includes(by) || !cut.clips[j]) throw Error('It is already at that end.');
    [cut.clips[i], cut.clips[j]] = [cut.clips[j], cut.clips[i]]; return mark(cut, 'Moved a part of line ' + cut.clips[j].line + (by < 0 ? ' earlier.' : ' later.'), cut.clips[j].line);
  },
};
// The new tries of a fresh proposal, with the maker's clips left as they are.
export function bringIn(cut, proposal) {
  const lost = cut.clips.find(c => { const t = takeOf(proposal, c.take); return !t || t.file !== takeOf(cut, c.take).file || t.seconds + 1e-6 < c.end || !proposal.lines.some(l => l.n === c.line) });
  if (lost) throw Error('Your cut still uses ' + lost.take + ', which the new proposal no longer has in the same form. Put the take back, or start again from the proposal.');
  const next = { ...structuredClone(proposal), kind: 'maker', clips: cut.clips.map(c => { const keep = tryOf(proposal, c.try); const { try: _, ...bare } = c; return keep && keep.line === c.line ? c : bare }), changes: cut.changes };
  return mark(next, 'Brought in the new takes. The parts already in the cut stayed as they were.');
}

// The cut as the page draws it: each part with its words, on the clock of the cut and of its take.
export function rows(cut) {
  return layout(cut).map(x => { const t = takeOf(cut, x.clip.take), at = timeOf(x.at, cut.fps);
    return { ...x.clip, at, seconds: timeOf(x.frames, cut.fps), on: x.on, words: wordsIn(cut, x.clip).map(i => ({ i, w: t.words[i].w, at: +(at + t.words[i].a - x.clip.start).toFixed(3), end: +(at + t.words[i].b - x.clip.start).toFixed(3) })) } });
}
// Every join the ear must judge. Its name holds both edges, so a changed edge is a join not heard yet, and undo brings the heard one back.
export const joins = cut => rows(cut).flatMap((r, i, all) => i && !r.on ? [{ key: all[i - 1].take + '@' + all[i - 1].end + '>' + r.take + '@' + r.start, at: r.at, before: all[i - 1].id, after: r.id, line: r.line }] : []);

// ---- the tries ---------------------------------------------------------------
const close = (a, b) => { if (Math.min(a.length, b.length) < 4) return false; const d = Array.from({ length: b.length + 1 }, (_, k) => k); for (let x = 1; x <= a.length; x++) { let p = d[0]; d[0] = x; for (let y = 1; y <= b.length; y++) { const t = d[y]; d[y] = Math.min(d[y] + 1, d[y - 1] + 1, p + (a[x - 1] === b[y - 1] ? 0 : 1)); p = t } } return d[b.length] <= Math.max(a.length, b.length) / 4 };
// the stretch of heard words (null where a word is taken or left out of the count) that fits the line best: a local alignment
function bestFit(L, H) {
  const m = H.length, S = [new Int16Array(m + 1)], from = [new Uint8Array(m + 1)]; let top = { s: 0 };
  for (let i = 1; i <= L.length; i++) { S.push(new Int16Array(m + 1)); from.push(new Uint8Array(m + 1));
    for (let j = 1; j <= m; j++) { const h = H[j - 1]; if (h === null) continue;
      const hit = L[i - 1] === h ? 2 : close(L[i - 1], h) ? 1 : -1, d = S[i - 1][j - 1] + hit, u = S[i - 1][j] - 1, l = S[i][j - 1] - 1, s = Math.max(0, d, u, l);
      S[i][j] = s; from[i][j] = !s ? 0 : s === d ? 1 : s === u ? 2 : 3; if (s > top.s) top = { s, i, j } } }
  if (!top.s) return null; const pairs = []; let { i, j } = top; const to = j - 1; let start = to;
  while (from[i][j]) { const k = from[i][j]; if (k === 1) { if (L[i - 1] === H[j - 1] || close(L[i - 1], H[j - 1])) pairs.unshift([i - 1, j - 1]); start = j - 1; i--; j-- } else if (k === 2) i--; else j-- }
  return { s: top.s, from: pairs[0][0], pairs, a: pairs[0][1], b: to, start };
}
export function findTries(lines, words) {
  const heard = words.map(w => w.out ? null : norm(w.w).replace(/ /g, '')), index = heard.flatMap((h, i) => h ? [i] : []), free = [], tries = [];
  index.forEach((w, k) => { if (k && words[w].a - words[index[k - 1]].b > 5) free.push({ w: -1, h: null }); free.push({ w, h: heard[w] }) }); // a silence over 5 s ends a try
  const groups = new Map(); for (const l of lines) { const key = norm(l.text); (groups.get(key) || groups.set(key, { L: key.split(' '), lines: [] }).get(key)).lines.push(l.n) }
  const all = [...groups.values()], look = g => g.fit = bestFit(g.L, free.map(f => f.h)); all.forEach(look);
  for (;;) {
    for (const g of all) if (g.fit && g.fit.pairs.length < Math.max(Math.min(2, g.L.length), g.L.length * .4)) g.fit = null;
    const g = all.filter(g => g.fit).sort((a, b) => b.fit.s - a.fit.s || a.fit.a - b.fit.a)[0]; if (!g) break;
    const { pairs, a, b } = g.fit, said = new Set(pairs.map(p => p[0])), used = new Set(pairs.map(p => p[1]));
    const span = free.slice(a, b + 1).filter(f => f.w >= 0), missing = g.L.filter((_, i) => !said.has(i)), extra = free.slice(a, b + 1).filter((f, k) => f.w >= 0 && !used.has(a + k)).map(f => words[f.w].w);
    for (const line of g.lines) tries.push({ line, from: span[0].w, to: span.at(-1).w, match: +(pairs.length / g.L.length).toFixed(2), missing, extra, ends: said.has(g.L.length - 1), lastSaid: words[free[pairs.at(-1)[1]].w].w, as: pairs.filter(([i, j]) => g.L[i] !== free[j].h).map(([i, j]) => [g.L[i], free[j].h]) });
    for (let k = a; k <= b; k++) free[k].h = null;
    for (const x of all) if (x === g || x.fit && x.fit.a <= b && x.fit.b >= a) look(x);
  }
  return tries.sort((x, y) => x.from - y.from || x.line - y.line);
}
