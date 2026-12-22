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
import { touches, isRecord, ROAD } from './touches.js';

const here = path.dirname(fileURLToPath(import.meta.url)), sha = x => crypto.createHash('sha256').update(x).digest('hex');
const VIDEO = /\.(mp4|mov|mkv|webm)$/i, SOUND = /\.(wav|mp3|m4a|aac|flac|ogg)$/i, CAPS = /\.(ass|srt|vtt)$/i;
const rd = f => { try { return fs.readFileSync(f, 'utf8'); } catch { return ''; } }, js = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
export const CRAFT_HOST = { director: 'board', showrunner: 'script', safety: 'schedule', performance: 'make', stunts: 'board', costume: 'look', makeup: 'look', vfx: 'make', score: 'sound', voice: 'sound', choreography: 'board', song: 'sound' };

const OFF = ['finance', 'crew', 'locations', 'schedule', 'deliver'], once = {}; // film-set stages: on the road only when project.mjs road adds them; once: a film's hash inside one run

// a file of any size, in pieces: a long master does not fit in memory
export function fileSha(f) { const h = crypto.createHash('sha256'), fd = fs.openSync(f, 'r'), b = Buffer.allocUnsafe(1 << 22); try { for (let n; (n = fs.readSync(fd, b, 0, b.length, null)) > 0;) h.update(b.subarray(0, n)); } finally { fs.closeSync(fd); } return h.digest('hex'); }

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
// every file that is somebody's work, by its hash; brief.md, script.txt and project.json by the part each stage owns. Folders inside
// folders (frames of a render) count as one part. The film itself is always read again; another file only when its date or size moved.
export function survey(d) {
  const parts = {}, p = js(path.join(d, 'project.json')) || {}, cacheF = path.join(d, '.hashes.json'), old = js(cacheF) || {}, memo = {}, deep = {};
  const hash = (f, rel) => { const s = fs.statSync(f), key = [s.size, s.mtimeMs, s.ctimeMs, s.ino].join(':'); if (VIDEO.test(rel) && /^(edit|out)\//.test(rel)) return (once[f + key] ||= fileSha(f)); const h = old[rel]?.[0] === key ? old[rel][1] : fileSha(f); memo[rel] = [key, h]; return h; };
  const walk = (dir, rel) => { for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) { const r = rel ? rel + '/' + e.name : e.name, f = path.join(dir, e.name);
    if (isRecord(r) || isRecord(r + '/x')) continue; let dirLike = e.isDirectory(); if (e.isSymbolicLink()) try { dirLike = fs.statSync(f).isDirectory(); } catch { continue; } // a link to nothing
    if (dirLike) { if (!e.isSymbolicLink()) walk(f, r); continue; }
    if (['brief.md', 'script.txt', 'project.json'].includes(r)) continue; const seg = r.split('/'), h = hash(f, r); if (seg.length > 2) (deep[seg.slice(0, 2).join('/') + '/'] ||= []).push(r + h); else parts[r] = h; } };
  walk(d, ''); for (const [k, v] of Object.entries(deep)) parts[k] = sha(v.join('\n'));
  if (JSON.stringify(memo) !== JSON.stringify(old)) try { fs.writeFileSync(cacheF, JSON.stringify(memo)); } catch { /* read-only folder: hashed again next time */ }
  const B = {}; let at = 'text'; for (const l of rd(path.join(d, 'brief.md')).replace(/<!--[\s\S]*?-->/g, '').split(/\r?\n/)) { if (!l.trim()) continue; const m = /^\s*\**([^:*]{2,45})\**:/.exec(l), k = m && (BRIEF.find(([, r]) => r.test(m[1].trim())) || [])[0]; at = k || (/^\s*(?:[-*]\s|\d+[.)]\s)/.test(l) ? at : 'text'); (B[at] ||= []).push(l.trim()); } // a list under a line belongs to it
  for (const [k, v] of Object.entries(B)) parts['brief.md#' + k] = sha(v.join('\n'));
  const sc = script(rd(path.join(d, 'script.txt'))); for (const x of sc.lines) parts['script.txt#line:' + x.line] = sha(x.text); if (sc.cam) parts['script.txt#shots'] = sha(sc.cam);
  const pk = p.picks || {}, J = { look: [pk.look, pk.style], voice: [pk.voice, pk.music], method: [pk.method || p.method, pk.hook], director: [pk.director], package: [pk.title, pk.thumb], film: [p.seconds, p.shape, p.silent, p.loop, p.musicLed, p.watermark, p.pipeline, p.channel, pk.study || p.study, p.voiceOnly], rights: [p.rights], results: [(p.results || []).length ? p.results : undefined] };
  for (const [k, v] of Object.entries(J)) if (v.some(x => x !== undefined && x !== null && x !== '')) parts['project.json#' + k] = sha(JSON.stringify(v));
  const names = Object.keys(parts), spots = js(path.join(d, 'sound', 'spots.json'))?.spots || [], bound = f => spots.filter(s => s.asset && path.posix.basename(String(s.asset).replace(/\\/g, '/')) === path.posix.basename(f)).map(s => +(s.shot ?? s.n)).filter(Boolean);
  const board = [...rd(path.join(d, 'board', 'shots.md')).matchAll(/^\|\s*(\d+)\s*\|/gm)].map(m => +m[1]);
  return { d, p, parts, project: { road: ROAD.filter(k => !(p.skip || {})[k] && (!OFF.includes(k) || (p.extras || []).includes(k))), lines: sc.lines.map(({ line, shot }) => ({ line, shot })), shots: [...new Set([...sc.lines.map(x => x.shot), ...board])].sort((a, b) => a - b), sounds: names.filter(f => SOUND.test(f)).map(f => ({ file: f, shots: bound(f) })), captions: names.filter(f => CAPS.test(f)), crafts: CRAFT_HOST } };
}
// what a stage rests on: every part whose change touches it. An unknown file touches every stage, so it is part of every hash.
export const restsOn = (V, k) => Object.fromEntries(Object.entries(V.parts).filter(([f]) => (V.memo ||= {})[f] ? V.memo[f].includes(k) : (V.memo[f] = touches(V.project, 'file:' + f).stages).includes(k)));
export const print = o => sha(JSON.stringify(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : 1))));
const show = f => f.replace(/^script\.txt#line:/, 'script.txt line ').replace('script.txt#shots', 'the SHOT lines of script.txt').replace(/^(brief\.md|project\.json)#(.*)$/, '$1 ($2)');

// ---- what each approved stage rested on, and what changed since: only that re-opens
const restsFile = d => path.join(d, 'watchdog', 'rests.json');
export function remember(d, p, ks, V = survey(d)) { // ks: stages approved now; their record is kept, and its print in project.json
  const all = js(restsFile(d)) || {}; p.rests = { ...(p.rests || {}) };
  for (const k of ks) { all[k] = restsOn(V, k); p.rests[k] = print(all[k]).slice(0, 16); }
  fs.mkdirSync(path.join(d, 'watchdog'), { recursive: true }); fs.writeFileSync(restsFile(d), JSON.stringify(all, null, 1) + '\n');
}
export function changed(d, V = survey(d)) { // -> { stages: { k: [why] }, reach: {what the change touches}, fresh: [approved before records were kept] }
  const all = js(restsFile(d)) || {}, stages = {}, fresh = [], ons = new Set(), reach = { lines: new Set(), shots: new Set(), sounds: new Set(), captions: new Set(), unknown: new Set() };
  const was = {}; for (const r of Object.values(all)) for (const [f, h] of Object.entries(r)) if (/^script\.txt#line:/.test(f)) was[f] = h;
  for (const k of Object.keys(V.p.approved || {})) {
    const seal = (V.p.rests || {})[k]; if (!seal) { fresh.push(k); continue; }
    if (!all[k] || print(all[k]).slice(0, 16) !== seal) { stages[k] = ['the record of what it was approved on is missing or was changed by hand (watchdog/rests.json)']; continue; }
    const now = restsOn(V, k), moved = Object.keys({ ...all[k], ...now }).filter(f => all[k][f] !== now[f]);
    if (moved.length) { stages[k] = moved; for (const f of moved) ons.add(/^script\.txt#line:/.test(f) && !now[f] ? 'script.txt#words' : f); }
  }
  for (const f of ons) { const t = touches(V.project, 'file:' + f); for (const x of Object.keys(reach)) t[x].forEach(y => reach[x].add(y)); }
  return { stages, fresh, reach: Object.fromEntries(Object.entries(reach).map(([k, v]) => [k, [...v]])) };
}
export const sayWhy = why => (/^(a check changed|the record of)/.test(why[0]) ? why[0] : named(why) + ' changed');
function named(why) { const l = why.filter(f => /^script\.txt#line:/.test(f)).map(f => +f.split(':')[1]).sort((a, b) => a - b), rest = why.filter(f => !/^script\.txt#line:/.test(f)).map(show); if (l.length) rest.unshift(`script.txt line${l.length > 1 ? 's' : ''} ${l.length > 6 ? l.slice(0, 6).join(', ') + ' and ' + (l.length - 6) + ' more' : l.join(', ')}`); return rest.length > 5 ? rest.slice(0, 5).join(', ') + ` and ${rest.length - 5} more` : rest.join(', '); }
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
// the checks behind a result: every script it ran, what those import, and the scripts and data files the ones it ran name
export function checkPrints(names) {
  const seen = {}, add = (n, deep) => { if (seen[n] && !(deep && seen[n] === 1)) return; const f = path.join(here, n); if (!fs.existsSync(f)) return; seen[n] = deep ? 2 : 1; const t = rd(f); if (!/\.(mjs|js)$/.test(n)) return;
    for (const m of t.matchAll(/(?:from|import)\s*\(?\s*['"]\.\/([\w-]+\.(?:mjs|js))['"]/g)) add(m[1], false); if (deep) for (const m of t.matchAll(/['"]([\w-]+\.(?:mjs|js|json|py))['"]/g)) add(m[1], false); };
  names.forEach(n => add(n, true)); return Object.fromEntries(Object.keys(seen).sort().map(n => [n, sha(fs.readFileSync(path.join(here, n)))]));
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
const same = (a, b) => print(a) === print(b), checksNow = r => Object.entries(r.checks).filter(([n, h]) => { const f = path.join(here, n); return !fs.existsSync(f) || sha(fs.readFileSync(f)) !== h; }).map(([n]) => n);
export function find(d, k, V = survey(d)) { // the result for these exact files and these exact checks, or why there is none
  const { ok, refused } = results(d, k), inputs = restsOn(V, k), hit = ok.filter(r => same(r.inputs, inputs)), r = hit.find(x => !checksNow(x).length);
  if (r) return { r, refused, inputs, why: '' };
  if (hit.length) return { refused, inputs, why: `a check changed since the earlier result (${checksNow(hit[0]).slice(0, 4).join(', ')})` };
  const last = ok[0]; return { refused, inputs, why: last ? `changed since the earlier result: ${named(Object.keys({ ...last.inputs, ...inputs }).filter(f => last.inputs[f] !== inputs[f]))}` : '' };
}
export const when = t => new Date(t).toISOString().slice(0, 16).replace('T', ' ');
export const stands = (k, r, d) => `Not reviewed again: ${k} is unchanged, and so are its checks. The result of ${when(r.decided || r.made)} stands: ${r.verdict}${r.film ? `, ${r.film.file} sha256 ${r.film.sha256.slice(0, 12)}` : ''} (${path.relative(d, r.file).split(path.sep).join('/')}). No check ran twice and no model was called.`;
// the watchdog's yes on this exact version; a stage between two points is held on its checks until the next one
export function passed(d, k, p, road, V = survey(d)) { const { r } = find(d, k, V); return !!r && (r.verdict === 'approved' || (r.verdict === 'held' && lookAt(k, { ...V.p, ...p }, road) !== k)); }
export const allPrint = V => print(Object.fromEntries(Object.entries(V.parts).filter(([f]) => !/^project\.json#results$/.test(f))));
// sent back, by the watchdog or the maker: the same version is not taken in again until something in the project changed
export function sendBack(d, k, by, notes) { const V = survey(d), { r, inputs } = find(d, k, V); keep(d, { ...(r ? { ...r, file: undefined } : { stage: k, inputs, checks: {}, made: Date.now() }), verdict: 'sent back', by, notes: String(notes), decided: Date.now(), all: allPrint(V) }); }
export function stillBack(d, k, p, V = survey(d)) { const { r } = find(d, k, V); return r && r.verdict === 'sent back' && r.all === allPrint(V) && !(((p.ghost || {})[k] || {}).since > r.decided) ? r : null; }

// ---- the critic's second opinion: on the film and its words, whichever stage asks. Only a signed yes is kept; a no is always read again
const criticInputs = (d, film, V) => ({ film: fileSha(film), words: print(Object.fromEntries(Object.entries(V.parts).filter(([f]) => f.startsWith('script.txt')))), about: sha(JSON.stringify([V.p.title, V.p.for, V.p.shape, V.p.seconds])) });
export function criticStands(d, film, V = survey(d)) { if (!film) return { r: null, refused: [] }; const { ok, refused } = results(d, 'critic'), i = criticInputs(d, film, V); return { r: ok.find(x => same(x.inputs, i) && !checksNow(x).length) || null, refused }; }
export const criticKeep = (d, film, text, quoted) => keep(d, { stage: 'critic', inputs: criticInputs(d, film, survey(d)), checks: checkPrints(['critic.mjs']), film: { file: path.relative(d, film).split(path.sep).join('/'), sha256: fileSha(film) }, verdict: 'agree', quoted: !!quoted, text, made: Date.now() });

if (process.argv[1] && ((a, b) => { try { return fs.realpathSync(path.resolve(a)) === fs.realpathSync(b); } catch { return false; } })(process.argv[1], fileURLToPath(import.meta.url))) {
  const [cmd, d0, on] = process.argv.slice(2), usage = () => { console.error('node scripts/reviews.mjs touches <folder> line:12|shot:3|file:sound/voice.wav | changed <folder> | list <folder>'); process.exit(1); };
  if (!d0) usage(); const d = path.resolve(d0); if (!fs.existsSync(path.join(d, 'project.json'))) { console.error(`No project.json in ${d}. Give the project's folder, or start one: project.mjs new "title".`); process.exit(1); }
  if (cmd === 'touches' && on) console.log(JSON.stringify(touches(survey(d).project, on), null, 1));
  else if (cmd === 'changed') { const c = changed(d), ks = Object.keys(c.stages); console.log(ks.length ? ks.map(k => `${k}: ${sayWhy(c.stages[k])}`).join('\n') + (sayReach(c.reach) ? '\nReaches: ' + sayReach(c.reach) : '') : 'Nothing an approved stage rests on has changed.'); }
  else if (cmd === 'list') { const L = fs.existsSync(dir(d)) ? [...new Set(fs.readdirSync(dir(d)).map(n => n.split('-')[0]))].flatMap(k => { const x = results(d, k); return [...x.refused, ...x.ok.map(r => `${k.padEnd(9)} ${when(r.decided || r.made)}  ${r.verdict}  ${r.film ? r.film.file + ' ' + r.film.sha256.slice(0, 12) : Object.keys(r.inputs).length + ' parts'}`)]; }) : []; console.log(L.join('\n') || 'No results kept yet.'); }
  else usage();
}
