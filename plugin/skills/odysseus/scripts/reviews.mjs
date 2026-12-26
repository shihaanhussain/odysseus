#!/usr/bin/env node
// The reviews that were made, kept by the hash of the exact files and of the checks that made them, and what each approved stage
// rests on. watchdog.mjs, critic.mjs and agents.mjs ask here before anything is reviewed or re-opened. Guide: guides/watchdog.md.
//   node scripts/reviews.mjs touches <folder> line:12|shot:3|file:sound/voice.wav   what that change touches (the lines, shots, sounds, captions and stages)
//   node scripts/reviews.mjs changed <folder>                                      what changed since each stage was approved, and what re-opens for it
//   node scripts/reviews.mjs list <folder>                                         every kept result: the stage, the files, the verdict
// An unchanged file with an unchanged check is not reviewed again. A changed byte, a changed check or a result edited by hand is.
import './oops.js'; // plain-English errors
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { touches, isRecord, isOwn, roadOf, ROAD } from './touches.js';
import { BRAIN } from './brain-store.js';

const here = path.dirname(fileURLToPath(import.meta.url)), sha = x => crypto.createHash('sha256').update(x).digest('hex');
const VIDEO = /\.(mp4|mov|mkv|webm)$/i, SOUND = /\.(wav|mp3|m4a|aac|flac|ogg)$/i, CAPS = /\.(ass|srt|vtt)$/i;
const rd = f => { try { return fs.readFileSync(f, 'utf8'); } catch { return ''; } }, js = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
export const CRAFT_HOST = { director: 'board', showrunner: 'script', safety: 'schedule', performance: 'make', stunts: 'board', costume: 'look', makeup: 'look', vfx: 'make', score: 'sound', voice: 'sound', choreography: 'board', song: 'sound' };

const once = {}; // a film's hash inside one run

// a file of any size, in pieces: a long master does not fit in memory
export function fileSha(f) { const h = crypto.createHash('sha256'), fd = fs.openSync(f, 'r'), b = Buffer.allocUnsafe(1 << 22); try { for (let n; (n = fs.readSync(fd, b, 0, b.length, null)) > 0;) h.update(b.subarray(0, n)); } finally { fs.closeSync(fd); } return h.digest('hex'); }

// the film a stage is about: the newest video in edit/ for the edit, in out/ for every stage after it, whatever it is called
export function filmFor(d, k) { const p = path.join(d, k === 'edit' ? 'edit' : 'out'); if (!fs.existsSync(p)) return null; const L = fs.readdirSync(p).filter(f => VIDEO.test(f)).map(f => path.join(p, f)).map(f => ({ f, s: fs.statSync(f, { throwIfNoEntry: false }) })).filter(x => x.s?.isFile()); return L.sort((a, b) => b.s.mtimeMs - a.s.mtimeMs)[0]?.f || null; }

// ---- the project as it is now
const BRIEF = [['for', /^(who|where|after watching they will|length and shape|what we already have)$/i], ['idea', /^(the idea in one sentence|the promise)$/i], ['titles', /^three titles$/i], ['plan', /^(way of making|budget|test first|backup)$/i], ['post', /^post date$/i], ['look', /^(look|style)$/i], ['direction', /^(direction|the vision)$/i], ['method', /^(story method|method|viral style)$/i]];
const shotPart = l => (l.match(/\bSHOT:.*?(?=\s(?:SEE|HEAR|SAY|AT|WHO|TEXT):|$)/g) || []).join(' ');
// script.txt by line: which shot each belongs to, its words (without the camera's SHOT: part, which the camera agent writes later)
function script(text) {
  const lines = [], cam = []; let shot = 0, seen = false;
  text.split(/\r?\n/).forEach((raw, i) => { const s = raw.trim(); if (/^#\s*signature:/i.test(s)) cam.push(s); if (!s || s.startsWith('#')) return;
    if (s.startsWith('[') || (seen && /^SEE:/i.test(s)) || !shot) { shot++; seen = false; } if (/\bSEE:/i.test(s)) seen = true;
    const c = shotPart(s); if (c) cam.push(shot + ' ' + c); lines.push({ line: i + 1, shot, text: s.replace(c && c.length ? c : '\0', '').replace(/\s+/g, ' ').trim() }); });
  return { lines, cam: cam.join('\n') };
}
const plain = (t, f) => (/\.md$/i.test(f) ? t.replace(/<!--[\s\S]*?-->/g, '') : t).split(/\r?\n/).map(l => l.trimEnd()).filter(Boolean).join('\n');
// every file that is somebody's work, by its hash; brief.md, script.txt and project.json by the part each stage owns. Folders inside
// folders (frames of a render) count as one part. A folder that is a link is read like any other. In a text file blank lines, spaces at the
// end of a line and (in .md) comments are nobody's work. The film itself is always read again; another file only when its date or size moved.
export function survey(d) {
  const parts = {}, p = js(path.join(d, 'project.json')) || {}, cacheF = path.join(d, '.hashes.json'), old = js(cacheF) || {}, memo = {}, deep = {};
  const hash = (f, rel) => { const s = fs.statSync(f), key = [s.size, s.mtimeMs, s.ctimeMs, s.ino].join(':'); if (VIDEO.test(rel) && /^(edit|out)\//.test(rel)) return (once[f + key] ||= fileSha(f)); const h = old[rel]?.[0] === key ? old[rel][1] : /\.(md|txt)$/i.test(rel) ? sha(plain(rd(f), rel)) : fileSha(f); memo[rel] = [key, h]; return h; };
  const walk = (dir, rel, up) => { const real = fs.realpathSync(dir); if (up.includes(real)) return; const on = [...up, real]; // a link back to a folder it is in: read once
    for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) { const r = rel ? rel + '/' + e.name : e.name, f = path.join(dir, e.name);
    if (isRecord(r) || isRecord(r + '/x')) continue; let dirLike = e.isDirectory(); if (e.isSymbolicLink()) try { dirLike = fs.statSync(f).isDirectory(); } catch { continue; } // a link to nothing
    if (dirLike) { walk(f, r, on); continue; }
    if (['brief.md', 'script.txt', 'project.json'].includes(r)) continue; const seg = r.split('/'), h = hash(f, r); if (seg.length > 2) (deep[seg.slice(0, 2).join('/') + '/'] ||= []).push(r + h); else parts[r] = h; } };
  walk(d, '', []); for (const [k, v] of Object.entries(deep)) parts[k] = sha(v.join('\n'));
  if (JSON.stringify(memo) !== JSON.stringify(old)) try { fs.writeFileSync(cacheF, JSON.stringify(memo)); } catch { /* read-only folder: hashed again next time */ }
  const B = {}; let at = 'text'; for (const l of rd(path.join(d, 'brief.md')).replace(/<!--[\s\S]*?-->/g, '').split(/\r?\n/)) { if (!l.trim()) continue; const m = /^\s*\**([^:*]{2,45})\**:/.exec(l), k = m && (BRIEF.find(([, r]) => r.test(m[1].trim())) || [])[0]; at = k || (/^\s*(?:[-*]\s|\d+[.)]\s)/.test(l) ? at : 'text'); (B[at] ||= []).push(l.trim()); } // a list under a line belongs to it
  for (const [k, v] of Object.entries(B)) parts['brief.md#' + k] = sha(v.join('\n'));
  // the script the maker approved, and the cuts named since: not a stage's own work, so saving them re-opens nothing; a kept result of the
  // script does rest on them, for as long as the words differ from that copy (resultRests)
  const asWords = f => script(rd(path.join(d, f))).lines.map(x => x.text).filter(Boolean).join('\n'), approved = parts['script.approved.txt'] && asWords('script.approved.txt') !== asWords('script.txt') ? sha([parts['script.approved.txt'], parts['script.removed.txt'] || ''].join('\n')) : null; delete parts['script.approved.txt']; delete parts['script.removed.txt'];
  const sc = script(rd(path.join(d, 'script.txt'))); for (const x of sc.lines) if (x.text) /* a line that is only a SHOT: is the camera's */ parts['script.txt#line:' + x.line] = sha(x.text); if (sc.cam) parts['script.txt#shots'] = sha(sc.cam);
  const pk = p.picks || {}, J = { look: [pk.look, pk.style], voice: [pk.voice, pk.music], method: [pk.method || p.method, pk.hook], director: [pk.director], package: [pk.title, pk.thumb], film: [p.seconds, p.shape, p.silent, p.loop, p.musicLed, p.watermark, p.channel, pk.study || p.study, p.voiceOnly], pipeline: [p.pipeline], paid: [p.make], rights: [p.rights, p.money, p.creditOk, p.rightsSaid?.date], results: [(p.results || []).length ? p.results : undefined] };
  for (const [k, v] of Object.entries(J)) if (v.some(x => x !== undefined && x !== null && x !== '')) parts['project.json#' + k] = sha(JSON.stringify(v));
  const names = Object.keys(parts), spots = js(path.join(d, 'sound', 'spots.json'))?.spots || [], bound = f => spots.filter(s => s.asset && path.posix.basename(String(s.asset).replace(/\\/g, '/')) === path.posix.basename(f)).map(s => +(s.shot ?? s.n)).filter(Boolean);
  const board = [...rd(path.join(d, 'board', 'shots.md')).matchAll(/^\|\s*(\d+)\s*\|/gm)].map(m => +m[1]);
  return { d, p, parts, approved, project: { road: roadOf(p), lines: sc.lines.map(({ line, shot }) => ({ line, shot })), shots: [...new Set([...sc.lines.map(x => x.shot), ...board])].sort((a, b) => a - b), sounds: names.filter(f => SOUND.test(f)).map(f => ({ file: f, shots: bound(f) })), captions: names.filter(f => CAPS.test(f)), crafts: CRAFT_HOST } };
}
// what a stage rests on: every part whose change touches it. An unknown file touches every stage, so it is part of every hash.
export const restsOn = (V, k) => Object.fromEntries(Object.entries(V.parts).filter(([f]) => (V.memo ||= {})[f] ? V.memo[f].includes(k) : (V.memo[f] = touches(V.project, 'file:' + f).stages).includes(k)));
export const resultRests = (V, k) => ({ ...restsOn(V, k), ...(k === 'script' && V.approved ? { 'script.approved.txt': V.approved } : {}) });
export const print = o => sha(JSON.stringify(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : 1))));
// two versions side by side, and the parts that differ. The script's lines are held against each other in their order, never by their number
// in the file: a blank line or a # note above them moves nothing. A line that was taken out is named script.txt#cut:<its old number>.
const LINE = /^script\.txt#line:(\d+)$/, spoken = o => Object.entries(o).filter(([f]) => LINE.test(f)).map(([f, h]) => ({ n: +LINE.exec(f)[1], h })).sort((a, b) => a.n - b.n);
export function moved(was, now) {
  const out = Object.keys({ ...was, ...now }).filter(f => !LINE.test(f) && was[f] !== now[f]), a = spoken(was), b = spoken(now); let i = 0, j = 0;
  while (i < a.length && i < b.length && a[i].h === b[i].h) i++; while (j < a.length - i && j < b.length - i && a.at(-1 - j).h === b.at(-1 - j).h) j++;
  const mid = b.slice(i, b.length - j); return [...(mid.length ? mid.map(x => 'script.txt#line:' + x.n) : a.slice(i, a.length - j).map(x => 'script.txt#cut:' + x.n)), ...out];
}
const show = f => f.replace(/^script\.txt#cut:(\d+)$/, 'a line taken out of script.txt (it was line $1)').replace('script.txt#shots', 'the SHOT lines of script.txt').replace(/^(brief\.md|project\.json)#(.*)$/, '$1 ($2)');

// ---- what each approved stage rested on, and what changed since: only that re-opens
const restsFile = d => path.join(d, 'watchdog', 'rests.json');
export function remember(d, p, ks, V = survey(d)) { // ks: stages approved now; their record is kept, and its print in project.json
  const all = js(restsFile(d)) || {}; p.rests = { ...(p.rests || {}) };
  for (const k of ks) { all[k] = restsOn(V, k); p.rests[k] = print(all[k]).slice(0, 16); }
  fs.mkdirSync(path.join(d, 'watchdog'), { recursive: true }); fs.writeFileSync(restsFile(d), JSON.stringify(all, null, 1) + '\n');
}
export function changed(d, V = survey(d)) { // -> { stages: { k: [why] }, reach: {what the change touches}, fresh: [approved before records were kept] }
  const all = js(restsFile(d)) || {}, stages = {}, fresh = [], ons = new Set(), reach = { lines: new Set(), shots: new Set(), sounds: new Set(), captions: new Set(), unknown: new Set() };
  for (const k of Object.keys(V.p.approved || {})) {
    const seal = (V.p.rests || {})[k]; if (!seal) { fresh.push(k); continue; }
    if (!all[k] || print(all[k]).slice(0, 16) !== seal) { stages[k] = ['the record of what it was approved on is missing or was changed by hand (watchdog/rests.json)']; continue; }
    const why = moved(all[k], restsOn(V, k));
    if (why.length) { stages[k] = why; for (const f of why) ons.add(f); }
  }
  for (const f of ons) { const t = touches(V.project, 'file:' + f); for (const x of Object.keys(reach)) t[x].forEach(y => reach[x].add(y)); }
  return { stages, fresh, reach: Object.fromEntries(Object.entries(reach).map(([k, v]) => [k, [...v]])) };
}
export const sayWhy = why => (/^(a check changed|the record of)/.test(why[0]) ? why[0] : named(why) + ' changed');
export function named(why) { const l = why.filter(f => /^script\.txt#line:/.test(f)).map(f => +f.split(':')[1]).sort((a, b) => a - b), rest = why.filter(f => !/^script\.txt#line:/.test(f)).map(show); if (l.length) rest.unshift(`script.txt line${l.length > 1 ? 's' : ''} ${l.length > 6 ? l.slice(0, 6).join(', ') + ' and ' + (l.length - 6) + ' more' : l.join(', ')}`); return rest.length > 5 ? rest.slice(0, 5).join(', ') + ` and ${rest.length - 5} more` : rest.join(', '); }
export function sayReach(r) { const n = (w, a) => a.length ? `${w}${a.length > 1 ? 's' : ''} ${a.length > 8 ? a.slice(0, 8).join(', ') + ' and ' + (a.length - 8) + ' more' : a.join(', ')}` : ''; return [n('line', r.lines), n('shot', r.shots), r.sounds.length ? 'sound: ' + r.sounds.join(', ') : '', r.captions.length ? 'captions: ' + r.captions.join(', ') : ''].filter(Boolean).join('; '); }

// ---- where the Watchdog looks: Stop 1, the cut and the finish. Its scripts still run on every stage; its own look, a chat that costs
// tokens, comes at three points and covers every stage handed in since. (project.mjs road --watchdog every: its look at every stage.)
export const points = road => ['light', 'edit', road.includes('finish') ? 'finish' : 'package'].filter(k => road.includes(k));
export function lookAt(k, p, road) { // the stage at which this one is looked at; '' after the last point: its checks pass and the maker sees it at the next stop
  if (p.reviews === 'every') return k; const P = points(road), at = ROAD.indexOf(k); if (P.includes(k)) return k;
  return P.find(x => ROAD.indexOf(x) > at && !(p.approved || {})[x]) || (P.length && at < ROAD.indexOf(P.at(-1)) ? k : ''); // an early stage re-opened after the last look gets its own
}

// approved stages whose checks changed since: one the watchdog has not looked at yet is checked again, and so is the newest film until the
// maker's yes to post. (An early stage it already looked at stays: its files did not change, and the film is what goes out.)
export function newChecks(d, V, road) {
  const ap = V.p.approved || {}, film = ap.finish ? 'finish' : 'edit', out = {};
  for (const k of road) if (ap[k] && (V.p.rests || {})[k] && ((V.p.watchdog?.[k]?.verdict === 'held' && lookAt(k, V.p, road)) || (k === film && !ap.publish))) { const f = find(d, k, V); if (!f.r && /^a check changed/.test(f.why)) out[k] = [f.why]; }
  return out;
}

// ---- the kept results
const dir = d => path.join(d, 'watchdog', 'results'), seal = r => { const { seal: _, ...x } = r; return sha('odysseus review ' + JSON.stringify(x)); };
// the checks behind a result: every script it ran, what those import, the scripts the first ones name, and every table of numbers any of them reads
const OWN_NUMBERS = "the maker's own interest-numbers.json", INTEREST = ['script', 'edit', 'finish']; // interest.mjs runs at these, and reads the numbers viewing results corrected (kept outside the skill)
const where = n => n === OWN_NUMBERS ? path.join(BRAIN, 'interest-numbers.json') : [path.join(here, n), path.join(here, '..', n)].find(f => fs.existsSync(f)), printOf = n => { const f = where(n); return f && fs.existsSync(f) ? sha(fs.readFileSync(f)) : 'none'; };
// Checks a stage's work passed on its way in (a build, a rig, a saved file, a write) that the two scripts below do not name themselves: a kept result rests on them too.
const ON_THE_WAY = ['makersaid.mjs', 'rightspolicy.mjs', 'rigcheck.mjs', 'bodies.mjs', 'living.mjs', 'bakecheck.mjs', 'writegate.mjs', 'savecheck.mjs', 'handkeep.mjs', 'quick.mjs'];
export const checksFor = k => ({ ...checkPrints(['watchdog.mjs', 'project.mjs', ...ON_THE_WAY]), ...(INTEREST.includes(k) ? { [OWN_NUMBERS]: printOf(OWN_NUMBERS) } : {}) });
export function checkPrints(names) {
  const seen = {}, add = (n, deep) => { if (seen[n] && !(deep && seen[n] === 1)) return; const f = where(n); if (!f) return; seen[n] = deep ? 2 : 1; const t = rd(f); if (!/\.(mjs|js)$/.test(n)) return;
    for (const m of t.matchAll(/(?:from|import)\s*\(?\s*['"]\.\/([\w-]+\.(?:mjs|js))['"]/g)) add(m[1], false); for (const m of t.matchAll(/['"]([\w-]+\.(?:mjs|js|json|py))['"]/g)) if (deep || /\.(json|py)$/.test(m[1])) add(m[1], false); };
  names.forEach(n => add(n, true)); return Object.fromEntries(Object.keys(seen).sort().map(n => [n, printOf(n)]));
}
export function keep(d, r) { // r: { stage, inputs, checks, ... }; the file is named by the stage, its inputs and its checks
  const x = { ...r }; x.inputsHash = print(x.inputs); x.checksHash = print(x.checks); x.seal = seal(x);
  fs.mkdirSync(dir(d), { recursive: true }); const f = path.join(dir(d), `${x.stage}-${x.inputsHash.slice(0, 12)}-${x.checksHash.slice(0, 12)}.json`); fs.writeFileSync(f, JSON.stringify(x, null, 1) + '\n'); return { ...x, file: f };
}
// every result of a stage, newest first; one whose seal does not fit was changed by hand: it is set aside and named, never used
export function results(d, stage) {
  const ok = [], refused = []; if (!fs.existsSync(dir(d))) return { ok, refused };
  for (const n of fs.readdirSync(dir(d)).filter(n => new RegExp('^' + stage + '-[0-9a-f]{12}-[0-9a-f]{12}\\.json$').test(n))) { const f = path.join(dir(d), n), r = js(f);
    if (r && r.stage === stage && r.seal === seal(r) && n === `${stage}-${print(r.inputs).slice(0, 12)}-${print(r.checks).slice(0, 12)}.json`) ok.push({ ...r, file: f });
    else { const to = f.replace(/\.json$/, '.refused'); try { fs.renameSync(f, to); } catch { /* named all the same */ } refused.push(`REFUSED: watchdog/results/${n} was changed by hand after it was written, so it proves nothing. It is not used, and ${stage === 'critic' ? 'the second opinion is given' : stage + ' is reviewed'} again in full.`); } }
  return { ok: ok.sort((a, b) => b.made - a.made), refused };
}
const same = (a, b) => !moved(a, b).length, checksNow = r => Object.entries(r.checks).filter(([n, h]) => printOf(n) !== h).map(([n]) => n);
export function find(d, k, V = survey(d)) { // the result for these exact files and these exact checks, or why there is none
  const { ok, refused } = results(d, k), inputs = resultRests(V, k), back = refusedBefore(ok, k, V); if (back) return { r: back, refused, inputs, why: '' };
  const hit = ok.filter(r => same(r.inputs, inputs)), r = hit.find(x => !checksNow(x).length);
  if (r) return { r, refused, inputs, why: '' };
  if (hit.length) return { refused, inputs, why: `a check changed since the earlier result (${checksNow(hit[0]).slice(0, 4).join(', ')})` };
  const last = ok[0]; return { refused, inputs, why: last ? `changed since the earlier result: ${named(moved(last.inputs, inputs))}` : '' };
}
export const when = t => new Date(t).toISOString().slice(0, 16).replace('T', ' ');
export const stands = (k, r, d) => `Not reviewed again: ${k} is unchanged, and so are its checks. The result of ${when(r.decided || r.made)} stands: ${r.verdict}${r.film ? `, ${r.film.file} sha256 ${r.film.sha256.slice(0, 12)}` : ''} (${path.relative(d, r.file).split(path.sep).join('/')}). No check ran twice and no model was called.`;
// the watchdog's yes on this exact version; a stage between two points is held on its checks until the next one
export function passed(d, k, p, road, V = survey(d)) { const { r } = find(d, k, V); return !!r && (r.verdict === 'approved' || (r.verdict === 'held' && lookAt(k, { ...V.p, ...p }, road) !== k)); }
// sent back, by the watchdog or the maker: the same version is not taken in again until the stage's own work changed (touches.js: isOwn), or the
// maker decides (oversee.mjs decide). A new clip, a Done line or a changed check does not make a refused script a new one. The watchdog's
// send-back may be about the department sheet, so there that sheet counts too. A stage with no file of its own: what it rests on.
const pick = (o, f) => Object.fromEntries(Object.entries(o).filter(([x]) => f(x))), sheets = x => /^departments\//.test(x);
function ownWork(k, V, by) { const own = pick(V.parts, f => isOwn(k, f)), on = restsOn(V, k); return { ...(Object.keys(own).length ? own : pick(on, f => !sheets(f))), ...(by === 'watchdog' ? pick(on, sheets) : {}) }; }
function refusedBefore(ok, k, V) { const g = (V.p.ghost || {})[k] || {}, said = g.maker || (g.times ? 0 : g.since) || 0; return ok.find(r => r.verdict === 'sent back' && r.own && !(said > r.decided) && same(r.own, ownWork(k, V, r.by))); }
export function sendBack(d, k, by, notes) { const V = survey(d), { r, inputs } = find(d, k, V); keep(d, { ...(r ? { ...r, file: undefined } : { stage: k, inputs, checks: {}, made: Date.now() }), verdict: 'sent back', by, notes: String(notes), decided: Date.now(), own: ownWork(k, V, by) }); }
export function stillBack(d, k, p, V = survey(d)) { const { refused: _, ...x } = results(d, k); return refusedBefore(x.ok, k, { ...V, p: { ...V.p, ghost: p.ghost } }) || null; }

// ---- the critic's second opinion: on the film and its words, whichever stage asks. Every signed verdict is kept and the newest one counts: a
// yes stands only while no later no was given, by a model or by a person who wrote it in watchdog/<stage>-second.md
export const criticSaw = (d, film, V = survey(d)) => ({ film: fileSha(film), words: sha(JSON.stringify([spoken(V.parts).map(x => x.h), V.parts['script.txt#shots']])), about: sha(JSON.stringify([V.p.title, V.p.for, V.p.shape, V.p.seconds])) });
export const verdictIn = t => { const all = [...String(t).matchAll(/^[\s*_>#-]*SECOND VERDICT[\s*_]*:[\s*_]*(agree|disagree)\b/gim)]; return all.length ? all.at(-1)[1].toLowerCase() : ''; };
export function criticStands(d, film, V = survey(d)) {
  if (!film) return { r: null, refused: [] }; const { ok, refused } = results(d, 'critic'), i = criticSaw(d, film, V), r = ok.find(x => same(x.inputs, i)), wd = path.join(d, 'watchdog');
  if (!r || r.verdict !== 'agree' || checksNow(r).length) return { r: null, refused };
  const no = (film.startsWith(path.join(d, 'edit') + path.sep) ? ['edit'] : ['finish', 'package']).map(k => path.join(wd, k + '-second.md')).find(f => { const t = rd(f); return verdictIn(t) === 'disagree' && fs.statSync(f).mtimeMs > r.made && !ok.some(x => x.text === t); });
  return { r: no ? null : r, refused };
}
// proof: whose review it was, as the watchdog checked it (the critic's own session, or the person the maker named). Without it a kept review is read again
export const criticKeep = (d, film, text, quoted, saw = criticSaw(d, film), proof = null) => keep(d, { stage: 'critic', inputs: saw, checks: checkPrints(['critic.mjs']), film: { file: path.relative(d, film).split(path.sep).join('/'), sha256: saw.film }, verdict: verdictIn(text), quoted: !!quoted && !!proof, ...(proof ? { proof } : {}), text, made: Date.now() });

if (process.argv[1] && ((a, b) => { try { return fs.realpathSync(path.resolve(a)) === fs.realpathSync(b); } catch { return false; } })(process.argv[1], fileURLToPath(import.meta.url))) {
  const [cmd, d0, on] = process.argv.slice(2), usage = () => { console.error('node scripts/reviews.mjs touches <folder> line:12|shot:3|file:sound/voice.wav | changed <folder> | list <folder>'); process.exit(1); };
  if (!d0) usage(); const d = path.resolve(d0); if (!fs.existsSync(path.join(d, 'project.json'))) { console.error(`No project.json in ${d}. Give the project's folder, or start one: project.mjs new "title".`); process.exit(1); }
  if (cmd === 'touches' && on) console.log(JSON.stringify(touches(survey(d).project, on), null, 1));
  else if (cmd === 'changed') { const c = changed(d), ks = Object.keys(c.stages); console.log(ks.length ? ks.map(k => `${k}: ${sayWhy(c.stages[k])}`).join('\n') + (sayReach(c.reach) ? '\nReaches: ' + sayReach(c.reach) : '') : 'Nothing an approved stage rests on has changed.'); }
  else if (cmd === 'list') { const L = fs.existsSync(dir(d)) ? [...new Set(fs.readdirSync(dir(d)).map(n => n.split('-')[0]))].flatMap(k => { const x = results(d, k); return [...x.refused, ...x.ok.map(r => `${k.padEnd(9)} ${when(r.decided || r.made)}  ${r.verdict}  ${r.film ? r.film.file + ' ' + r.film.sha256.slice(0, 12) : Object.keys(r.inputs).length + ' parts'}`)]; }) : []; console.log(L.join('\n') || 'No results kept yet.'); }
  else usage();
}
