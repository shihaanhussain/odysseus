#!/usr/bin/env node
// Is it interesting? What a machine can measure of that, from the script, the shot list and the finished film; and, in plain words,
// what it cannot know. Never a score: it names each dull stretch by its times, says why, and gives one thing to change.
//   node scripts/interest.mjs words <project or script.txt>      the script stage: new information, questions, repeats, tension, the moment to tell
//   node scripts/interest.mjs film <project or film.mp4> [--script script.txt] [--shots shots.json] [--words words.json]     the edit stage: the same on the film, with its pictures
//       (a project: the newest cut in edit/; with --finish the export in out/, as the finish stage runs it)
//   node scripts/interest.mjs numbers [--set gap_short=8]        every number it judges by, each a guess until viewing results correct it
//   node scripts/interest.mjs test
// Marks it reads in script.txt, beside the ones script.mjs knows (they are never spoken):
//   [TELL: the gull steals the ring]   on the line a viewer would tell a friend about. Named by the maker or the writer; one a film.
//   [HOLD: let the empty chair sink in]   on a shot held on purpose, with the reason. "Hold on ..." in a SEE or SHOT line counts too. It
//       excuses that shot and no other; in a script of spoken words only, the line it follows and the pause after it.
// Exit 2 only when a slide show is certain: still pictures, all with the same slow move (or none), under a list of facts. Everything else is a
// warning: taste is the maker's. Exit 1 when it could not measure. pace.mjs keeps frozen pictures, cut rhythm and light; motioncheck.mjs
// keeps stutter; match.mjs keeps picture against line. None of that is repeated here.
import './oops.js'; // plain-English errors
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { wordTimes, ears } from './wordtimes.mjs';
import { readPlanned } from './planned.mjs'; // a hold needs a real reason, judged by the one place that judges them
import { BRAIN } from './brain-store.js';
import { checkPrints, filmFor } from './reviews.mjs';

const here = path.dirname(fileURLToPath(import.meta.url)), VIDEO = /\.(mp4|mov|webm|mkv)$/i;
const J = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
export const mmss = t => { const s = Math.max(0, Math.round(t)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const short = (s, n = 70) => s.length <= n ? s : s.slice(0, s.lastIndexOf(' ', n)).replace(/[,;:]$/, '') + '...';
const span = d => mmss(d.from) + ' to ' + mmss(d.to);

// ---- the numbers: one table (interest-numbers.json), each a guess until 3 films' viewing results are in (measure.mjs --interest)
const OWN = path.join(BRAIN, 'interest-numbers.json'), RESULTS = path.join(BRAIN, 'interest-results.json'), ENOUGH = 3;
export const TABLE = J(path.join(here, 'interest-numbers.json')).numbers;
export function numbers() { const own = J(OWN) || {}; return Object.fromEntries(Object.entries(TABLE).map(([k, x]) => [k, own[k]?.value ?? x.value])); }
export function resultsFor(kind) { // the films that say something about a number: every film for "all", the ones with a moment for "tell"; for the rest the ones it flagged, and the ones where viewers left and it flagged nothing (a limit too loose never flags)
  const R = Object.values(J(RESULTS) || {}); if (kind === 'tell') { const F = R.filter(r => r.tell); return { films: F.length, flagged: F.length, left: F.filter(r => r.tell.left).length, missed: 0 }; }
  const S = R.flatMap(r => r.stretches.filter(s => kind === 'all' || s.kind === kind)), F = R.filter(r => kind === 'all' || r.missed || r.stretches.some(s => s.kind === kind)); return { films: F.length, flagged: S.length, left: S.filter(s => s.left).length, missed: F.reduce((n, r) => n + (r.missed || 0), 0) }; }

// ---- the words
const STOP = new Set(('a an the and or but so nor of to in on at by for from with without into onto over under up down out off as than that this these those it its is are was were be been being am do does did done doing have has had having will would can could should may might must shall not no yes i you he she we they me him her us them my your his our their mine yours who whom whose which what when where why how if then there here just also too very really quite even still ever never only more most much many some any all both each every other another such own same again about after before because while until though although yet however instead'
  + ' s t re ve ll d m don isn aren wasn weren doesn didn won wouldn couldn shouldn hasn haven let get gets got go goes going went come comes came').split(' '));
// words that sound like something and say nothing by themselves
const EMPTY = new Set('important importance matter matters mattered need needs needed key vital essential crucial critical good better great best nice thing things stuff way ways lot lots truly actually simply basically totally people person everyone everybody anyone someone anything something everything know knows known want wants make makes made become becomes really sure enough always often today amazing incredible interesting fascinating wonderful special powerful fact facts remember word words ends end part parts one ones'.split(' '));
// the same idea in other words: a small list on purpose. A repeat in words outside it is not seen here (the cold read sees it).
const SAME = ['early earlier soon sooner young younger start starts started begin begins beginning', 'late later', 'rich richer wealth wealthy wealthier money fortune cash riches', 'save saves saving saved savings', 'sleep sleeps sleeping slept rest rests resting slumber nap naps asleep', 'health healthy healthier body bodies wellbeing', 'big bigger large larger huge giant enormous massive', 'small smaller tiny little', 'fast faster quick quicker quickly rapid speed swift', 'die dies died death dead kill kills killed deadly', 'danger dangerous risk risks risky unsafe hazard', 'hard harder difficult tough', 'easy easier simple', 'happy happier glad joy joyful happiness', 'see sees saw seen look looks looking watch watches', 'say says said tell tells told speak speaks', 'work works working job jobs', 'home homes house houses', 'car cars vehicle vehicles', 'child children kid kids', 'food foods eat eats eating meal meals diet', 'strong stronger power strength', 'grow grows growing growth rise rises increase increases', 'fall falls drop drops decrease shrink', 'learn learns learning study studies', 'hot hotter warm warmer heat', 'cold colder cool cooler chill', 'cheap cheaper inexpensive', 'expensive costly', 'brain brains mind minds', 'tired tiredness exhausted fatigue', 'town towns city cities', 'sea seas ocean oceans', 'ship ships boat boats vessel', 'doctor doctors physician', 'exercise exercising workout training', 'win wins winning won victory', 'fail fails failure lose loses losing lost', 'smart smarter clever intelligent', 'old older ancient', 'new newer modern', 'walk walks walking stroll'];
const SAMEOF = new Map(SAME.flatMap(g => g.split(' ').map(w => [w, '=' + g.split(' ')[0]])));
const stem = w => w.length < 4 ? w : w.replace(/'s$/, '').replace(/(?:(?<=ss|sh|ch|x|z)es|(?<!s)s)$/, '').replace(/(?<=\w{3})(?:ing|ed|ly)$/, '').replace(/(.)\1$/, '$1').replace(/e$/, '');
const NUMWORD = /^(two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million|billion|half|third|quarter|double|twice)s?$/;
const raws = s => s.toLowerCase().replace(/[’]/g, "'").match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}'.,]*/gu)?.map(w => w.replace(/[.,']+$/, '')) || [];
export const ideas = s => [...new Set(raws(s).filter(w => !STOP.has(w) && !STOP.has(w.replace(/'.*$/, '')) && !EMPTY.has(w)).map(w => SAMEOF.get(w) || stem(w)))];
const figures = s => raws(s).filter(w => /\d/.test(w) || NUMWORD.test(w));
const names = s => (s.replace(/^["“'‘]?\S+\s*/, '').match(/(?<![.!?]\s)\b\p{Lu}[\p{L}'’-]+/gu) || []).filter(w => !/^I('|’|$)/.test(w)).map(w => w.toLowerCase());
const TURN = /\b(but|until|yet|however|instead|except|unless|suddenly|nobody|no one|turns out|the problem|the catch|then one)\b/i;
const JOIN = /\b(but|so|because|until|therefore|which is why|that is why|that's why|yet|instead|unless|when|once|if|means|made it|turned out|then)\b/i;
const STAKES = /\b(danger\w*|die[ds]?|death|lose|lost|risk\w*|fail(s|ed|ure)?|trapped|too late|last chance|deadline|break(s|ing)?|broke|wrong|afraid|escape\w*|survive\w*|warning|mistake)\b/i;
const STEP = /^(?:(?:first|second|third|next|then|now|finally|last|step \w+)\b[,:]?\s+)?(?:you\s+)?(add|attach|bake|boil|brush|chop|clamp|clean|click|close|connect|cool|cover|cut|dig|download|drag|draw|drill|dry|empty|fill|fit|flip|fold|glue|hammer|hang|heat|hold|install|knead|lay|leave|lift|line|loosen|mark|measure|mix|nail|open|paint|peel|pick|place|plant|plug|pour|press|pull|push|put|remove|repeat|rinse|roll|sand|save|score|scoop|screw|select|set|slice|slide|snap|soak|spread|stir|strip|take|tap|test|tie|tighten|trim|turn|twist|type|wait|wash|water|wipe|wrap|write)\b/i;
const ORDER = /^(first|second|third|next|then|now|finally|last|step \w+)\b/i;
const STATES = /\b(is|are|was|were|has|have|had|can|weighs?|lives?|costs?|contains?|makes?|eats?|grows?)\b|\d/i, PERSON = /\b(I|we|my|he|she|him|her|his|our)\b/;

// a camera that holds: "hold on the ring", "the camera stays on her", "held for 6 s". Never a man who holds a cup or holds on to a rope, a lamp that stays on, or a hand-held camera
const HOLDS = /(?:(?<=^|[.,;:]\s*|\b(?:camera|shot|frame|picture|we|and|then|to|a|long|slow|static|still|locked)\s+)(?:holds?|lingers?|stays?) on\b(?! to\b)|\bwe hold\b|\bnothing moves\b)[^.;]*/i;
const HOLDSHOT = /(?<!\bhand[- ]?)\b(?:holds?|held|lingers?|stays? on)\b(?!\s+(?:on to|onto|up|out|hands|by|in)\b)(?!\s+(?:an?|the|her|his|their|my|its)\s+(?!frame|shot|wide|close|picture))[^.;]*/i;
const HOLDMARK = /\[\s*HOLD\b[\s:,-]*([^\]]*)\]/i;
// stretches of time laid together, so seconds that two of them share count once
export const union = A => A.map(x => ({ from: x.from, to: x.to })).sort((a, b) => a.from - b.from).reduce((o, x) => { const l = o.at(-1); if (l && x.from <= l.to + .3) l.to = Math.max(l.to, x.to); else o.push(x); return o; }, []);
const seconds = A => A.reduce((s, x) => s + x.to - x.from, 0);
// a hold needs a reason a person could check, the same rule as every planned moment
const reasoned = why => { try { return readPlanned('0-1=' + String(why).replace(/;|,(?=\s*\d)/g, ' ')).length > 0; } catch { return false; } };

// script.txt as blocks (one shot each, as board.mjs reads them) and spoken lines with their times
export function readScript(text, { pace = 2.5, seconds = 0, heard = null } = {}) {
  const blocks = [], labelled = /\bHEAR:/i.test(text); let cur = null; const start = () => blocks.push(cur = { see: '', shot: '', hear: '', stamp: null, raw: '', loose: [] });
  for (const l0 of text.replace(/\r/g, '').split('\n')) {
    let l = l0.trim(); if (!l || l.startsWith('#')) continue;
    const st = l.match(/^\[(\d+):(\d{1,2}(?:\.\d+)?)\]/); if (st || /^\[(?!TELL|HOLD|OPEN|CLOSE|PLANT|PAYOFF|TURN)[^\]:]+\]/i.test(l) || !cur || (/^SEE:/i.test(l) && cur.see)) start();
    if (st) cur.stamp = +st[1] * 60 + +st[2]; cur.raw += l + '\n';
    const f = k => (l.match(new RegExp('\\b' + k + ':\\s*(.*?)(?=\\s+(?:SEE|HEAR|SHOT|TEXT|SOUND|CUT|WHO|AT):|$)', 'i')) || [])[1]?.trim() || '';
    for (const [k, v] of [['see', f('SEE')], ['shot', f('SHOT')]]) if (v) cur[k] += (cur[k] ? ' ' : '') + v;
    const h = labelled ? f('HEAR') : /^(?:\[[^\]]*\]\s*)?(SEE|SHOT|TEXT|SOUND|CUT|WHO|AT):/i.test(l) ? '' : l; if (h) cur.hear += (cur.hear ? '\n' : '') + h; else if (HOLDMARK.test(l)) cur.loose.push({ after: cur.hear ? cur.hear.split('\n').length : 0, why: HOLDMARK.exec(l)[1] });
  }
  const lines = [];
  blocks.forEach((b, i) => {
    b.i = i; b.tell = ((b.raw.match(/\[TELL:\s*([^\]]+)\]/i) || [])[1] || '').trim();
    const marked = [...b.raw.matchAll(new RegExp(HOLDMARK, 'gi'))].map(m => m[1].trim()), said = b.see.match(HOLDS) || b.shot.match(HOLDSHOT), first = lines.length;
    b.hold = marked.length ? marked.find(reasoned) || '' : said && reasoned(said[0]) ? said[0].trim() : ''; b.bareHold = marked.length > 0 && !b.hold;
    const hold = (l, why) => { const x = l || lines.slice(first).at(-1) || b; (x.marks ||= []).push(why.trim()); }; // on the sentence it follows; before the first one: b, handed to the first below
    for (const [no, part] of b.hear.split('\n').entries()) {
      for (const x of b.loose) if (x.after === no) hold(null, x.why); // sentence by sentence as wordtimes.mjs splits them, each mark on the sentence it follows (or opens)
      const marks = []; let bare = ''; part.replace(/\*/g, '').split(/(\[[^\]]*\])/).forEach(x => { if (/^\[/.test(x)) { marks.push({ at: bare.trimEnd().length, x }); bare += ' '; } else bare += x; });
      if (/^\s*none\.?\s*$/i.test(bare)) continue; let pos = 0; const from = lines.length;
      for (const s of bare.split(/((?<=[.!?…]["”’)]?)\s+)/)) { const at = pos; pos += s.length; if (raws(s).length) lines.push({ text: s.replace(/\s+/g, ' ').trim(), block: i, at, tell: '', open: false, pay: false, turnMark: false, n: raws(s).length }); }
      for (const m of marks) { const l = lines.slice(from).filter(l => l.at < m.at).at(-1) || lines[from], h = HOLDMARK.exec(m.x); if (h) hold(l, h[1]); if (!l) continue; const v = (m.x.match(/^\[TELL:\s*([^\]]+)\]/i) || [])[1]; if (v) l.tell ||= v.trim(); l.open ||= /^\[OPEN:/i.test(m.x); l.pay ||= /^\[(PAYOFF|CLOSE):/i.test(m.x); l.turnMark ||= /^\[TURN:/i.test(m.x); }
    }
    for (const x of b.loose) if (x.after >= b.hear.split('\n').length || !b.hear) hold(null, x.why);
    if (b.marks && lines[first]) lines[first].marks = [...b.marks, ...(lines[first].marks || [])];
  });
  // times: the words as heard; else the script's own stamps; else the pace of speech, stretched to the film when its length is known
  let how;
  if (heard) { how = 'heard'; let k = 0; for (const l of lines) { const W = heard.words.filter(w => w.line === k); k++; if (W.length) { l.t = W[0].start; l.to = W.at(-1).end; l.said = W.filter(w => w.heard).length / W.length; } } lines.forEach((l, i) => { if (l.t === undefined) { l.t = lines[i - 1]?.to || 0; l.to = l.t + .1; l.said = 0; } }); }
  else {
    const stamped = blocks.length > 1 && blocks.every(b => b.stamp !== null) && blocks.every((b, i) => !i || b.stamp >= blocks[i - 1].stamp) && (!seconds || blocks.at(-1).stamp < seconds);
    how = stamped ? 'stamps' : 'pace'; let t = 0;
    for (const b of blocks) { const L = lines.filter(l => l.block === b.i), room = stamped ? (blocks[b.i + 1]?.stamp ?? Infinity) - b.stamp : Infinity; if (stamped) t = b.stamp; const need = L.reduce((s, l) => s + l.n / pace, 0), k = Math.min(1, room / (need || 1)); b.t = t; for (const l of L) { l.t = t; t += l.n / pace * k; l.to = t; } if (!L.length) t += 2; b.to = t; }
    if (!stamped && seconds && t) { const k = seconds / t; for (const x of [...blocks, ...lines]) { x.t *= k; x.to *= k; } }
  }
  const end = seconds || Math.max(0, ...lines.map(l => l.to), ...blocks.map(b => b.to || 0));
  blocks.forEach(b => { const L = lines.filter(l => l.block === b.i); if (how === 'heard') b.t = L.length ? L[0].t : undefined; });
  if (how === 'heard') blocks.forEach((b, i) => { if (b.t === undefined) b.t = i ? (lines.filter(l => l.block < i).at(-1)?.to ?? 0) : 0; });
  blocks.forEach((b, i) => { b.to = i + 1 < blocks.length ? Math.max(b.t, blocks[i + 1].t) : Math.max(end, b.t); });
  // a hold excuses its own shot. A block with a SEE or SHOT line is one shot; in a script of spoken words alone every line is its own, up to the next line
  const holds = [], bare = []; for (const b of blocks) { const L = lines.filter(l => l.block === b.i);
    if (b.see || b.shot || !L.length) { if (b.hold) holds.push({ from: b.t, to: b.to, why: b.hold }); else if (b.bareHold) bare.push(b.t); continue; }
    L.forEach((l, i) => { if (!l.marks) return; const why = l.marks.find(reasoned); if (why) holds.push({ from: l.t, to: Math.max(l.to, L[i + 1]?.t ?? b.to), why }); else bare.push(l.t); }); }
  return { blocks, lines, how, end, holds, bare, held: l => holds.some(h => h.from <= l.t + .01 && h.to >= l.to - .01) };
}

// what each line adds: a new number, name, question or idea; or the line it says again
export function judgeWords(S, N = numbers()) {
  const seen = new Set(), figs = new Set(), who = new Set(), L = S.lines;
  L.forEach((l, i) => {
    l.keys = ideas(l.text); const fresh = l.keys.filter(k => !seen.has(k)), nf = figures(l.text).filter(x => !figs.has(x)), nn = names(l.text).filter(x => !who.has(x) && !seen.has(SAMEOF.get(x) || stem(x)));
    const prior = L.slice(0, i).map((p, j) => ({ j, share: l.keys.length ? l.keys.filter(k => p.keys.includes(k)).length / l.keys.length : 0 })).sort((a, b) => b.share - a.share || a.j - b.j)[0];
    l.step = STEP.test(l.text) || ORDER.test(l.text); const asks = /\?["”’)]?$/.test(l.text), was = l.keys.length ? (l.keys.length - fresh.length) / l.keys.length : 0;
    const say = [];
    if (nf.length) say.push('new number ' + nf[0]); else if (nn.length) say.push('new name ' + nn[0][0].toUpperCase() + nn[0].slice(1)); else if (l.keys.length && (fresh.length === l.keys.length || fresh.length >= N.new_ideas && was < N.repeat_share)) say.push('new: ' + fresh.slice(0, 2).map(k => raws(l.text).find(w => (SAMEOF.get(w) || stem(w)) === k) || k).join(', '));
    if ((asks || l.open) && (!prior || prior.share < .75)) say.unshift('a new question');
    l.adds = say; l.again = !say.length && l.keys.length && was >= N.repeat_share && prior?.share > 0 ? prior.j : null;
    l.turn = l.turnMark || TURN.test(l.text); l.pull = (say.includes('a new question') ? 2 : 0) + (l.turn ? 2 : 0) + (l.pay ? 2 : 0) + (STAKES.test(l.text) ? 1 : 0) + (l.step && say.length ? 1 : 0);
    l.keys.forEach(k => seen.add(k)); figures(l.text).forEach(x => figs.add(x)); names(l.text).forEach(x => who.add(x));
  });
  // the lists above are English. In another language only new numbers, names, questions and pictures are judged, and the answer says so
  const all = L.flatMap(l => raws(l.text)), foreign = all.length >= 12 && all.filter(w => STOP.has(w)).length / all.length < .15; if (foreign) L.forEach(l => { l.again = null; if (!l.adds.length && l.keys.length) l.adds = ['words not judged']; });
  const n = L.length || 1, steps = L.filter(l => l.step).length, joined = L.slice(1).filter(l => JOIN.test(l.text)).length / Math.max(1, n - 1);
  const marks = L.some(l => l.open || l.pay || l.turnMark), asked = L.some(l => /\?/.test(l.text)), howto = steps >= 3 && steps / n >= N.step_share;
  const list = !foreign && n >= 4 && !howto && !asked && !marks && joined <= N.list_joins && L.filter(l => STATES.test(l.text)).length / n >= N.fact_share && !L.some(l => PERSON.test(l.text));
  return { lines: L, howto, list, joined, foreign };
}

// How the picture is read (frames a second, grid, codec noise) is measuring, not taste, so those few constants stay here, out of the table.
// ---- the picture: small grey frames twice a second; a zoom or a pan between two frames is undone before they are compared
const FPS = 2, LONG = 96, CELL = 6;
function frames(file) {
  const p = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height:format=duration', '-of', 'json', file], { encoding: 'utf8' });
  if (p.error) throw Error('ffmpeg is needed to look at the film. Run node scripts/doctor.mjs: it says how to install it.');
  const j = p.status ? null : JSON.parse(p.stdout), v = j?.streams?.[0], seconds = +j?.format?.duration; if (!v || !(seconds > 0)) throw Error('ffprobe could not read a picture in ' + path.basename(file) + '. Render the cut again, or give the right file.');
  const k = LONG / Math.max(v.width, v.height), W = Math.max(CELL * 2, Math.round(v.width * k)), H = Math.max(CELL * 2, Math.round(v.height * k));
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-an', '-vf', 'fps=' + FPS + ',scale=' + W + ':' + H + ':flags=area,format=gray', '-f', 'rawvideo', '-'], { maxBuffer: 2 ** 30 });
  if (r.error || r.status) throw Error('ffmpeg could not read the film: ' + ((r.stderr || '').toString().trim().split('\n').pop() || r.error?.message));
  const F = []; for (let i = 0; (i + 1) * W * H <= r.stdout.length; i++) F.push(r.stdout.subarray(i * W * H, (i + 1) * W * H));
  return { F: F.map(f => soft(soft(f, W, H), W, H)), W, H, seconds };
}
// a little blur first: a sharp edge lines up best with itself unmoved, which hides a slow zoom
function soft(f, W, H) { const h = new Float32Array(f.length), o = new Float32Array(f.length); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; h[i] = (f[x ? i - 1 : i] + 2 * f[i] + f[x < W - 1 ? i + 1 : i]) / 4; } for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; o[i] = (h[y ? i - W : i] + 2 * h[i] + h[y < H - 1 ? i + W : i]) / 4; } return o; }
function aligner(W, H) {
  // B at x is A at (x - c - t) / s + c. Mean of the capped difference over every 'step'th point, off the masked parts
  const cost = (A, B, s, tx, ty, step, mask) => { let sum = 0, n = 0, all = 0; const cx = W / 2, cy = H / 2;
    for (let y = step >> 1; y < H; y += step) { const v = (y - cy - ty) / s + cy; for (let x = step >> 1; x < W; x += step) { if (mask && mask[y * W + x]) continue; all++; const u = (x - cx - tx) / s + cx; if (u < 0 || v < 0 || u >= W - 1 || v >= H - 1) continue;
      const i = u | 0, j = v | 0, a = u - i, b = v - j, o = j * W + i, p = (A[o] * (1 - a) + A[o + 1] * a) * (1 - b) + (A[o + W] * (1 - a) + A[o + W + 1] * a) * b, d = Math.abs(p - B[y * W + x]); sum += d > 40 ? 40 : d; n++; } }
    return n < all * .3 ? 99 : sum / n + 12 * (1 - n / all); }; // what the move pushes out of view counts against it, or a blank wall could slide anywhere
  const fit = (A, B, mask, near = null) => { const starts = [...(near ? [near] : []), ...[1, .97, 1.03, .92, 1.08].map(s => ({ s, x: 0, y: 0 }))].map(m => ({ ...m, c: cost(A, B, m.s, m.x, m.y, 2, mask) })).sort((a, b) => a.c - b.c);
    if (starts[0].c > 1.5) { let far = null; for (const s of [.6, .7, .8, .9, 1, 1.1, 1.25, 1.4, 1.6]) for (let x = -.24; x <= .25; x += .08) for (let y = -.24; y <= .25; y += .08) { const c = cost(A, B, s, x * W, y * H, 6, mask); if (!far || c < far.c) far = { s, x: x * W, y: y * H, c }; } starts.unshift({ ...far, c: cost(A, B, far.s, far.x, far.y, 2, mask) }); }
    let best = null; for (let b of starts.slice(0, 3)) { let ds = .04, dt = 2; for (let r = 0; r < 7; r++) { for (let again = 0; again < 4; again++) { const b0 = b; for (const [a, x, y] of [[ds, 0, 0], [-ds, 0, 0], [0, dt, 0], [0, -dt, 0], [0, 0, dt], [0, 0, -dt]]) { const m = { s: b0.s + a, x: b0.x + x, y: b0.y + y }; m.c = cost(A, B, m.s, m.x, m.y, 2, mask); if (m.c < b.c - 1e-6) b = m; } if (b === b0) break; } ds /= 2; dt /= 2; } if (!best || b.c < best.c) best = b; if (best.c < .12) break; }
    return best; };
  // the share of small squares that still differ once the move is undone, how much of A is still in view, and which rows differ
  const left = (A, B, m, mask, thr = 12) => { const cells = []; let bad = 0, n = 0, inside = 0, all = 0; const rows = new Array(H).fill(0), cx = W / 2, cy = H / 2;
    for (let y0 = 0; y0 + CELL <= H; y0 += CELL) for (let x0 = 0; x0 + CELL <= W; x0 += CELL) { let d = 0, k = 0; if (mask && mask[y0 * W + x0]) continue;
      for (let y = y0; y < y0 + CELL; y++) for (let x = x0; x < x0 + CELL; x++) { all++; const u = (x - cx - m.x) / m.s + cx, v = (y - cy - m.y) / m.s + cy; if (u < 0 || v < 0 || u >= W - 1 || v >= H - 1) continue; inside++; const i = u | 0, j = v | 0, a = u - i, b = v - j, o = j * W + i; d += (A[o] * (1 - a) + A[o + 1] * a) * (1 - b) + (A[o + W] * (1 - a) + A[o + W + 1] * a) * b - B[y * W + x]; k++; }
      if (k < CELL * CELL / 2) continue; n++; if (Math.abs(d / k) > thr) { const c = y0 * W + x0; cells.push(c); bad++; for (let y = y0; y < y0 + CELL; y++) rows[y]++; } }
    return { share: n ? bad / n : 1, bad, cells, seen: all ? inside / all : 1, rows }; };
  const same = (A, B, mask) => { let d = 0, n = 0; for (let i = 0; i < A.length; i += 5) { if (mask && mask[i]) continue; d += Math.abs(A[i] - B[i]); n++; } return d / Math.max(1, n); };
  return { fit, left, same };
}
export function look(file, N = numbers()) {
  const { F, W, H, seconds } = frames(file), A = aligner(W, H), t = i => i / FPS; if (!F.length) throw Error('No frame could be read from ' + path.basename(file));
  // one frame against the next: a cut is a change no zoom or pan explains, over much of the frame
  const pair = F.map((f, i) => { if (!i) return null; if (A.same(F[i - 1], f) < .4) return { share: 0, rows: [], bad: 0, cells: [] }; const m = A.fit(F[i - 1], f); return { ...A.left(F[i - 1], f, m), m }; }), all = Math.floor(W / CELL) * Math.floor(H / CELL);
  // water, leaves, a talking face: squares that change all the time are movement, not something new. When most of the frame is like that, all of it counts
  const round = (b, x) => { const u = x % W, v = (x - u) / W; for (const y of [-CELL, 0, CELL]) for (const z of [-CELL, 0, CELL]) if (u + z >= 0 && u + z + CELL <= W && v + y >= 0 && v + y + CELL <= H) b.add((v + y) * W + u + z); }; // a square and the ones beside it, inside the frame
  const busy = F.map((_, i) => { const w = pair.slice(Math.max(1, i - 5), i + 7).filter(Boolean), c = new Map(); w.forEach(p => p.cells.forEach(x => c.set(x, (c.get(x) || 0) + 1))); const b = new Set(); for (const [x, k] of c) if (k >= Math.max(3, w.length * .3)) round(b, x); return b.size > all * .6 ? new Set() : b; }); // and the squares round them
  pair.forEach((p, i) => { if (p) p.net = p.cells.filter(x => !busy[i].has(x)).length / all; });
  const cutAt = [0], fade = new Map(); // a dissolve up to 1.5 s long is one cut, seen by the frames either side of it
  for (let i = 1; i < F.length; i++) { let k = i; while (k + 1 < F.length && k - i < 3 && pair[k + 1].net >= .05) k++; const soft = k > i && k - i < 3 && pair[i].net >= .05 && (pair[i - 1]?.net || 0) < .05 && A.left(F[i - 1], F[k], A.fit(F[i - 1], F[k])).share >= N.new_shot;
    if (soft) { cutAt.push(k); fade.set(k, k - i); i = k; } else if (pair[i].net >= N.new_shot) cutAt.push(i); } cutAt.push(F.length);
  // slow waves change a square too little from one look to the next, but it goes up and down again all shot long (three swings or more); a new thing changes it once and stays. Something new that floats on the waves themselves is not seen
  for (let c = 0; c + 1 < cutAt.length; c++) { const from = cutAt[c], to = cutAt[c + 1], w = new Set(); if (to - from < 8) continue;
    for (let y = 0; y + CELL <= H; y += CELL) for (let x = 0; x + CELL <= W; x += CELL) { let lo = Infinity, hi = -Infinity, way = 0, swings = 0; for (let i = from; i < to; i++) { let m = 0; for (let v = y; v < y + CELL; v++) for (let u = x; u < x + CELL; u++) m += F[i][v * W + u]; m /= CELL * CELL; lo = Math.min(lo, m); hi = Math.max(hi, m); if (way <= 0 && m - lo > 12) { way = 1; swings++; hi = m; } else if (way >= 0 && hi - m > 12) { way = -1; swings++; lo = m; } } if (swings >= 3) round(w, y * W + x); }
    if (!w.size || w.size > all * .6) continue; for (let i = from + 1; i < to; i++) { const b = new Set([...busy[i], ...w]); busy[i] = b.size > all * .6 ? w : b; pair[i].net = pair[i].cells.filter(x => !busy[i].has(x)).length / all; } }
  // burned-in captions: a band of rows, at most a third of the height, that keeps changing while the rest stands still
  let mask = null, band = false; { const in_ = pair.filter((p, i) => p && !cutAt.includes(i)), act = Array.from({ length: H }, (_, y) => in_.length ? in_.filter(p => p.rows[y]).length / in_.length : 0), hot = act.map((x, y) => x > .1 ? y : -1).filter(y => y >= 0);
    if (hot.length && hot.at(-1) - hot[0] < H * .34 && act.every((x, y) => (y >= hot[0] - 1 && y <= hot.at(-1) + 1) || x < .03)) { band = true; mask = new Uint8Array(W * H).map((_, i) => { const y = (i / W) | 0; return y >= hot[0] - 1 && y <= hot.at(-1) + 1 ? 1 : 0; }); } }
  const off = busy.map(b => { if (!b.size) return mask; const m = mask ? mask.slice() : new Uint8Array(W * H); for (const c of b) for (let y = 0; y < CELL; y++) for (let x = 0; x < CELL; x++) if (c + y * W + x >= 0 && c + y * W + x < m.length) m[c + y * W + x] = 1; return m; });
  // each shot: is it one still picture, and how is it moved
  const shots = []; for (let c = 0; c + 1 < cutAt.length; c++) { const a = cutAt[c], z = cutAt[c + 1]; if (z - a - (fade.get(z) || 0) < FPS * 1.5) { shots.push({ from: t(a), to: t(z), still: false, brief: true, a, z }); continue; }
    const p = z - a > 5 ? a + 1 : a, q = z - 1 - (fade.get(z) || (z - a > 5 ? 1 : 0)), mid = (p + q) >> 1; let worst = 0, moved = 0; for (const way of [-1, 1]) for (let i = mid + way, near = null; i >= p && i <= q; i += way) if (A.same(F[mid], F[i], mask) >= .4) { near = A.fit(F[mid], F[i], mask, near); const w = A.left(F[mid], F[i], near, mask, 9).bad; worst = Math.max(worst, w); if (w > 1) moved++; }
    const m = A.same(F[p], F[q], mask) < .4 ? { s: 1, x: 0, y: 0 } : A.fit(F[p], F[q], mask), T = (q - p) / FPS || 1;
    shots.push({ from: t(a), to: Math.min(seconds, t(z)), a, z, still: worst <= 3 && moved <= 1, zoom: Math.log(m.s) / T, pan: [m.x / W / T, m.y / H / T] }); }
  shots.at(-1).to = seconds;
  // the pictures shown so far: a sample is new when it differs from every one of them after the move is undone, and stays so
  const bank = [{ f: F[0], size: 1 }], events = [{ t: 0, what: 'the first picture' }], tiny = f => { const o = []; for (let y = 0; y < 6; y++) for (let x = 0; x < 6; x++) { let s = 0, n = 0; for (let v = (y * H / 6) | 0; v < ((y + 1) * H / 6 | 0); v += 2) for (let u = (x * W / 6) | 0; u < ((x + 1) * W / 6 | 0); u += 2) { s += f[v * W + u]; n++; } o.push(s / (n || 1)); } return o; }; bank[0].k = tiny(F[0]);
  const closest = (f, cut, moving) => { const k = tiny(f), near = bank.map((b, i) => ({ b, i, d: b.k.reduce((s, x, j) => s + Math.abs(x - k[j]), 0) })).sort((a, b) => a.d - b.d).slice(0, 4), pick = [...new Set([bank.length - 1, ...near.map(x => x.i)])]; let best = null;
    for (const i of pick) { const m = A.fit(bank[i].f, f, moving), r = { ...A.left(bank[i].f, f, m, moving), m, i }; if (!best || r.share < best.share) best = r; if (best.share < N.new_picture / 2 && !cut) break; } return best; };
  let calm = true, way = [0, 0, 0], since = events.length; // how far the camera has really travelled since the last new picture
  for (let i = 1; i < F.length; i++) {
    if (cutAt.some(c => i < c && i >= c - (fade.get(c) || 0))) continue; // inside a dissolve
    const cut = cutAt.includes(i); if (events.length !== since || cut) { way = [0, 0, 0]; since = events.length; } const pm = pair[i].m && busy[i].size ? A.fit(F[i - 1], F[i], off[i]) : pair[i].m; if (pm && !cut) { way[0] += pm.x / W; way[1] += pm.y / H; way[2] += Math.log(pm.s); }
    if (!cut && calm && A.same(F[i - 1], F[i], mask) < .1) continue; const r = closest(F[i], cut, off[i]), nxt = F[i + 1], far = Math.hypot(way[0], way[1]), glides = !cut && pair[i].net < .02 && far >= .12;
    if (glides && far < .4) continue; // a slow pan or push over the same picture
    if (r.share >= N.new_picture && !glides) { calm = false; if (!cut && nxt && pair[i + 1].net >= N.new_picture) continue; events.push({ t: t(i), what: cut ? 'a new picture' : 'a new state', cut }); bank.push({ f: F[i], k: tiny(F[i]) }); calm = true; }
    else if (far >= .4 && glides || r.seen < .6 && way[2] <= -.3) { if (A.left(bank.at(-1).f, F[i], { s: 1, x: 0, y: 0 }, off[i]).share < .3 || busy[i].size > all * .2) { way = [0, 0, 0]; continue; } /* waves that roll, not a camera that travels */ events.push({ t: t(i), what: 'the view reaches a new place' }); bank.push({ f: F[i], k: tiny(F[i]) }); calm = true; }
    else if (!cut && pair[i].net >= .01 && (!pair[i + 1] || pair[i + 1].net < .01) && r.share >= N.new_thing) { let a = i; while (a > i - 3 && pair[a - 1]?.net >= .01 && !cutAt.includes(a - 1)) a--; const old = F[a - 1]; if (F.slice(i + 1, i + 5).some((f, j) => !cutAt.slice(1).some(c => c > i && c <= i + 1 + j) && A.left(old, f, { s: 1, x: 0, y: 0 }, off[i]).share < N.new_thing)) continue; /* it went back: a sway, not a new thing */ events.push({ t: t(a), what: 'something new appears' }); bank.push({ f: F[i], k: tiny(F[i]) }); }
    else { calm = r.share < N.new_picture / 2; if (cut && (r.m.s >= N.new_size || r.m.s <= 1 / N.new_size)) { events.push({ t: t(i), what: r.m.s > 1 ? 'closer' : 'wider', cut }); bank.push({ f: F[i], k: tiny(F[i]) }); } else if (cut) shots.find(s => s.a === i).seenBefore = true; }
  }
  for (let i = events.length - 1; i > 0; i--) if (events[i].t - events[i - 1].t < 1.1 && !events[i].cut) events.splice(i, 1); // one change, seen twice
  return { seconds, shots, events, band };
}
// runs of still pictures all moved the same way; "locked" when none of them moves
function runs(P, N) {
  const S = P.shots.filter(s => !s.brief), out = []; const still = s => s.still, z = s => Math.abs(s.zoom) < .004 ? 0 : s.zoom, p = s => Math.hypot(...s.pan) < .006 ? 0 : 1;
  const alike = (a, b) => p(a) === p(b) && (p(a) ? Math.hypot(a.pan[0] - b.pan[0], a.pan[1] - b.pan[1]) < .01 : true) && (z(a) === 0 || z(b) === 0 ? z(a) === z(b) : Math.sign(z(a)) === Math.sign(z(b)) && Math.abs(z(a) - z(b)) <= N.same_move * Math.max(Math.abs(z(a)), Math.abs(z(b))));
  for (let i = 0; i < S.length;) { if (!still(S[i])) { i++; continue; } let j = i + 1; while (j < S.length && still(S[j]) && alike(S[i], S[j])) j++; out.push({ shots: S.slice(i, j), locked: !z(S[i]) && !p(S[i]), move: !z(S[i]) ? (p(S[i]) ? 'pan' : 'no move') : z(S[i]) > 0 ? 'slow zoom in' : 'slow zoom out' }); i = j; }
  return out;
}

// ---- both together
const quote = l => '"' + short(l.text) + '"';
function repeats(L, N) { // runs of lines that say again what was said; an empty line between them does not break the run
  const out = []; for (let i = 0; i < L.length;) { if (L[i].again === null) { i++; continue; } let j = i, k = i; while (j + 1 < L.length && !L[j + 1].adds.length) { j++; if (L[j].again !== null) k = j; } const R = L.slice(i, k + 1); if (R.filter(l => l.again !== null).length >= N.repeat_lines) out.push(R); i = k + 1; } return out;
}
const nextNew = (L, t) => L.find(l => l.t >= t - .05 && l.adds.length);
function repeatStretch(R, L) {
  const first = L[R[0].again], next = nextNew(L, R.at(-1).to), all = [first, ...R], best = all.find(l => figures(l.text).length) || first;
  return { kind: 'repeat', from: R[0].t, to: R.at(-1).to, why: 'it says the same thing again: ' + quote(R[0]) + ' repeats ' + quote(first) + ' from ' + mmss(first.t) + (R.length > 1 ? ', and so ' + (R.length > 2 ? 'do ' + (R.length - 1) + ' more lines' : 'does the next line') : '') + '.',
    change: 'Say it once: keep ' + quote(best) + ' and cut the other ' + (all.length - 1) + '. ' + (next ? 'Go straight to ' + quote(next) + '.' : 'Put a new fact, or the answer to a question, in their place.') };
}
function emptyStretch(a, z, L, B, film) {
  if (!B.length) return { kind: 'empty', from: a, to: z, why: Math.round(z - a) + ' s in which the picture shows nothing it had not shown (the words were not judged: no script).', change: 'At ' + mmss(a + (z - a) / 2) + ' cut to something not seen yet, or end the stretch at ' + mmss(a + 2) + '.' };
  const next = nextNew(L, z), prev = L.filter(l => l.adds.length && l.t < a + .05).at(-1), at = B.filter(b => b.t <= a + .1).at(-1), see = B.find(b => b.t >= z - .1 && b.see);
  return { kind: 'empty', from: a, to: z, why: Math.round(z - a) + ' s with nothing new: no new fact, name, number or question in the words' + (film ? ', and the picture shows nothing it had not shown' : '') + (prev ? ' since ' + quote(prev) : '') + '.',
    change: next && next.t <= z + 6 ? 'Move ' + quote(next) + ' up from ' + mmss(next.t) + ' to ' + mmss(a + 1) + ', and cut what is between.' : film ? 'At ' + mmss(a + (z - a) / 2) + ' cut to something not seen yet' + (see ? ' (the shot list has: "' + short(see.see) + '")' : at?.see ? ' in "' + short(at.see, 50) + '"' : '') + ', or end the stretch at ' + mmss(a + 2) + '.' : 'Cut it, or put one new fact or question at ' + mmss(a + 1) + '.' };
}
// the table: stretches of about N.stretch seconds, on line starts; what is new in each, the longest gap, and where the tension goes
function table(end, L, E, holds, N, howto) {
  const rows = []; let a = 0; while (a < end - .5) { let z = Math.min(end, a + N.stretch); const near = L.map(l => l.t).filter(t => t > a + N.stretch * .5 && t < a + N.stretch * 1.4).sort((x, y) => Math.abs(x - z) - Math.abs(y - z))[0]; if (near) z = near; if (end - z < N.stretch * .4) z = end; rows.push({ from: a, to: z }); a = z; }
  let last = 0, was = 0; for (const r of rows) {
    const l = L.filter(x => x.t >= r.from - .01 && x.t < r.to - .01), e = E.filter(x => x.t >= r.from - .01 && x.t < r.to - .01), news = [...l.filter(x => x.adds.length).map(x => x.t), ...e.map(x => x.t)].sort((p, q) => p - q);
    let gap = 0; for (const t of news) { gap = Math.max(gap, t - last); last = t; } r.gap = Math.max(gap, r.to - last);
    const words = [...new Set(l.flatMap(x => x.adds))]; r.words = words.length ? words.slice(0, 3).join('; ') : l.length ? 'nothing new' : 'no words'; r.picture = e.length ? e.map(x => x.what + ' ' + mmss(x.t)).slice(0, 2).join('; ') : 'nothing new';
    const pull = l.reduce((s, x) => s + x.pull, 0) / Math.max(1, r.to - r.from) * 10; r.pull = pull; r.hold = holds.some(h => Math.min(h.to, r.to) - Math.max(h.from, r.from) >= (r.to - r.from) / 2);
    r.tension = r.hold ? 'held on purpose' : pull === 0 ? 'flat' : howto && l.some(x => x.step) ? 'the next step' : pull > was + .1 ? 'rises' : pull < was - .1 ? 'eases' : 'level'; was = pull; }
  return rows;
}
function tensionNote(rows, W, S, N) { // one line for the whole film: does anything pull the viewer on after the opening
  if (W.foreign || W.howto || seconds(union(S.holds)) >= N.hold_share * S.end || rows.length < 2) return null; const from = rows[1].from, all = W.lines.filter(l => l.t >= from), pulls = all.filter(l => l.pull >= 2), later = all.filter(l => !S.held(l));
  if (pulls.length || later.length < 3) return null; const fresh = later.filter(l => l.adds.length), target = (fresh.filter(l => l.t > from + 2).length ? fresh.filter(l => l.t > from + 2) : fresh).sort((a, b) => (figures(b.text).length - figures(a.text).length) || b.t - a.t)[0], before = target && W.lines[W.lines.indexOf(target) - 1];
  return { from, to: rows.at(-1).to, text: 'Tension does not rise after ' + mmss(from) + ': no question is left open and nothing turns (no but, until, or answer to wait for).', change: target && before ? 'Before ' + quote(target) + ' at ' + mmss(target.t) + ', ask the question it answers, as early as ' + mmss(from) + '.' : 'Open a question at ' + mmss(from) + ' and answer it near the end.' };
}
const merge = D => D.sort((a, b) => a.from - b.from || a.to - b.to).filter((d, i, a) => !a.some((x, j) => j !== i && x.kind !== 'empty' && d.kind === 'empty' && x.from <= d.from + 1 && x.to >= d.to - 1));

const CANNOT = ['whether it is funny, moving or true, or worth this viewer\'s time', 'what a picture is of: only that it changed, and what the shot list says it is', 'a repeat told in wholly different words, and what the music and the voice do to a slow part'];
export function words(text, { seconds = 0, retell = '', pace } = {}) {
  const N = numbers(), S = readScript(text, { seconds, pace }), W = judgeWords(S, N), L = S.lines, dull = repeats(L, N).map(R => repeatStretch(R, L)), gap = S.end > 90 ? N.gap_long : N.gap_short;
  const { holds, held } = S;
  for (let i = 0; i < L.length;) { if (L[i].adds.length || held(L[i])) { i++; continue; } let j = i; while (j + 1 < L.length && !L[j + 1].adds.length && !held(L[j + 1])) j++; if (L[j].to - L[i].t > gap) dull.push(emptyStretch(L[i].t, L[j].to, L, S.blocks, false)); i = j + 1; }
  const rows = table(S.end, L, [], holds, N, W.howto).map(r => ({ ...r, picture: undefined })), tell = named(S); let told = null;
  if (tell && retell) { const k = ideas(tell.text), r = ideas(retell); told = k.filter(x => r.includes(x)).length / Math.max(1, k.length) >= .4; }
  return { stage: 'script', seconds: S.end, how: S.how, rows, dull: merge(dull), tension: tensionNote(rows, W, S, N), holds, bare: S.bare, tell: tell && { ...tell, told }, tells: S.tells, list: W.list, howto: W.howto, foreign: W.foreign, spoken: L.length };
}
function named(S) { // the moment, from the line it sits on; the first when several are marked
  const l = S.lines.find(x => x.tell), b = S.blocks.find(x => x.tell); S.tells = [...new Set((S.lines.map(x => x.tell).concat(S.blocks.map(x => x.tell))).filter(Boolean))]; if (!b) return null;
  return l && l.block <= b.i ? { text: l.tell, t: l.t, to: l.to, line: l.text, said: l.said } : { text: b.tell, t: b.t, to: b.to, line: '', see: b.see };
}
export function film(file, text = '', { shots = null, heard = null, hearWhy = '', captions = false, before = null } = {}) {
  if (!String(text || '').split('\n').some(l => l.trim() && !l.trim().startsWith('#'))) text = ''; // a script with nothing in it is no script
  const N = numbers(), P = look(file, N), end = P.seconds, S = readScript(text || '', { seconds: end, heard }), W = judgeWords(S, N), L = S.lines, gap = end > 90 ? N.gap_long : N.gap_short;
  const { holds } = S, U = union(holds), covered = (a, z) => U.some(h => h.from <= a + 1 && h.to >= z - 1), heldShot = s => U.reduce((t, h) => t + Math.max(0, Math.min(h.to, s.to) - Math.max(h.from, s.from)), 0) >= (s.to - s.from) * .6;
  // the shot list: a cut whose shot names nothing not named before is a cut, not a change (only when its times are real)
  const plan = shots?.length ? shots.map(s => ({ from: s.from, see: s.action || '' })) : S.how !== 'pace' ? S.blocks.map(b => ({ from: b.t, see: b.see })) : []; const known = new Set();
  plan.forEach(p => { const k = ideas(p.see); p.adds = !k.length || k.some(x => !known.has(x)); k.forEach(x => known.add(x)); });
  let E = P.events.filter(e => { if (!e.cut) return true; const p = plan.filter(x => Math.abs(x.from - e.t) <= 1).at(-1); return !p || p.adds; });
  const R = runs(P, N), dull = repeats(L, N).map(r => repeatStretch(r, L));
  for (const r of R) if (!r.locked && r.shots.length >= N.same_stills) for (const late of r.shots.slice(N.same_stills - 1).reduce((o, s) => { if (heldShot(s)) o.push([]); else o.at(-1).push(s); return o; }, [[]]).filter(g => g.length)) { E = E.filter(e => !late.some(s => Math.abs(s.from - e.t) < 1)); // each shot held on purpose is left out, and only that one
    const s = late[0], b = S.blocks.filter(x => x.t <= s.from + 1).at(-1), l = L.filter(x => x.t <= s.from + 1).at(-1); dull.push({ kind: 'stills', from: late[0].from, to: late.at(-1).to, why: r.shots.length + ' still pictures in a row with the same ' + r.move + '; from the third on the viewer knows what the next will do, and nothing in any of them happens.',
      change: 'Make the shot at ' + mmss(s.from) + ' a clip in which one thing changes in front of us' + (b?.see ? ': "' + short(b.see) + '"' : l ? ', the thing its line names: ' + quote(l) : '') + '.' }); }
  // stretches with nothing new in either; a hold the script asks for is left alone. With no script only the picture is known.
  const fed = [...L.filter(l => l.adds.length).map(l => [l.t, l.to]), ...E.map(e => [e.t, e.t + N.picture_holds_for]), ...holds.map(h => [h.from, h.to]), [end, end]].sort((a, b) => a[0] - b[0]); let at = 0;
  for (const [a, z] of fed) { if (a - at > gap) dull.push(emptyStretch(at, a, L, S.blocks, true)); at = Math.max(at, z); }
  const rows = table(end, L, E, holds, N, W.howto), tell = text ? named(S) : null, real = P.shots.filter(s => !s.brief), stillTime = real.filter(s => s.still).reduce((s, x) => s + x.to - x.from, 0), realTime = real.reduce((s, x) => s + x.to - x.from, 0), one = R.find(r => r.shots.length === real.length);
  const slide = !!one && real.length >= N.slide_stills && stillTime / realTime >= N.slide_share && realTime / end >= .75, held = seconds(U) / end >= N.hold_share, sure = slide && W.list && !held && (!P.band || captions);
  let found = null; if (tell) { const near = P.events.filter(e => e.t && E.includes(e) && e.t >= tell.t - N.tell_window && e.t <= tell.to + N.tell_window).sort((a, b) => Math.abs(a.t - tell.t) - Math.abs(b.t - tell.t))[0]; found = { picture: near || null, held: covered(tell.t, tell.to), said: heard && tell.line ? tell.said >= .5 : null }; }
  return { stage: 'edit', film: path.basename(file), seconds: end, how: text ? S.how : 'none', hearWhy, rows, dull: merge(dull), tension: text ? tensionNote(rows, W, S, N) : null, holds, bare: S.bare, tell: tell && { ...tell, found }, tells: S.tells, gone: before && !tell ? before : null,
    slide: slide ? { sure, stills: real.length, move: one.move, list: W.list, band: P.band && !captions } : null, plan: shots?.length ? 'shots.json' : plan.some(p => p.see) ? 'the SEE lines' : '', howto: W.howto, foreign: W.foreign, spoken: L.length, text: !!text, slideWhy: slide && !sure ? (!text ? 'there is no script to read' : held ? 'the script holds most of it on purpose' : P.band && !captions ? 'part of the frame keeps changing and no caption file says why' : 'the words are more than a list of facts') : '' };
}

// ---- the answer in plain words
export function report(R) {
  const O = [], where = { heard: 'timed on the words as heard', stamps: 'timed by the times written in the script', pace: 'timed by estimate, at the pace of speech' }[R.how];
  O.push('Interest, ' + (R.stage === 'script' ? 'read from the words (' + where + '); the pictures are judged on the cut.' : 'measured on ' + R.film + ', ' + mmss(R.seconds) + ', looked at twice a second; ' + (R.text ? 'its words ' + where + (R.how === 'heard' ? '' : ' (not heard: ' + (R.hearWhy || 'no voice was checked') + ')') : 'no script was given, so the words are not judged') + (R.plan ? '; shot list: ' + R.plan : '; no shot list') + '.'));
  const no = [], refuse = x => no.push('', x); if (R.slide?.sure) refuse('REFUSED: this is a slide show. ' + R.slide.stills + ' still pictures, ' + (R.slide.move === 'no move' ? 'none of them moving' : 'every one with the same ' + R.slide.move) + ', under a list of facts that would read the same in any order. Next step: turn at least one still into a shot where something happens, and join the facts (one asks, a later one answers). If the stillness is meant, write [HOLD: why] on those shots in script.txt.');
  else if (R.slide) O.push('! It looks like a slide show: ' + R.slide.stills + ' still pictures, ' + (R.slide.move === 'no move' ? 'none moving' : 'all with the same ' + R.slide.move) + '. Not refused, because ' + R.slideWhy + '.');
  O.push('', '| Stretch | New in the words | ' + (R.stage === 'script' ? '' : 'New in the picture | ') + 'Longest wait | Tension |', '|---|---|' + (R.stage === 'script' ? '' : '---|') + '---|---|', ...R.rows.map(r => '| ' + span(r) + ' | ' + (R.stage === 'edit' && !R.text ? 'not known' : r.words) + ' | ' + (R.stage === 'script' ? '' : r.picture + ' | ') + r.gap.toFixed(0) + ' s | ' + (R.stage === 'edit' && !R.text ? 'not known' : r.tension) + ' |'), '');
  if (R.dull.length) R.dull.forEach(d => O.push('! Dull ' + span(d) + ': ' + d.why + ' Change: ' + d.change)); else O.push(R.stage === 'edit' && !R.text ? 'No dull stretch found in the picture alone; the words were not judged, because there is no script.' : R.spoken || R.stage === 'edit' ? 'No dull stretch found: something new comes before each wait gets long' + (R.holds.length ? ', or the script holds on purpose' : '') + '.' : 'No spoken words: the cut will be judged on its pictures.');
  if (R.tension) O.push('! ' + R.tension.text + ' Change: ' + R.tension.change);
  for (const h of R.holds) O.push('Held on purpose ' + span(h) + ', as the script says: "' + short(h.why) + '".');
  for (const t of R.bare) O.push('! The hold at ' + mmss(t) + ' gives no reason, so it is not counted. Write why: [HOLD: what the viewer should feel or notice].');
  const T = R.tell; if (R.gone) O.push('! The moment to tell a friend, "' + R.gone + '", was named at the script stage and is no longer in the script. Put its [TELL: ...] back, or ask the maker which moment replaces it.');
  else if (!T) { if (R.text !== false) O.push('! No moment to tell a friend is named. Ask the maker or the writer which one it is, and mark its line in script.txt: [TELL: what a viewer would say to a friend].'); }
  else if (R.stage === 'script') O.push('The moment to tell a friend: "' + T.text + '", at ' + mmss(T.t) + '.' + (T.told === true ? ' The stranger who read it cold told it back.' : T.told === false ? ' ! The stranger who read it cold did not tell it back (coldread/answers.md, RETELL): make that line plainer, or name the moment they did tell.' : ''));
  else { const f = T.found, w = 'The moment to tell a friend, "' + T.text + '"'; if (f.said === false) O.push('! ' + w + ', is not in the film: its line ' + quote({ text: T.line }) + ' was not heard. Put it back, or ask the maker which moment replaces it.');
    else { const at = (f.said ? 'is said at ' : T.line ? 'should be said at about ' : 'should be seen at about ') + mmss(T.t); O.push(f.picture ? w + ', found: it ' + at + ', and the picture changes with it at ' + mmss(f.picture.t) + '.' : f.held ? w + ', found: it ' + at + ', on a shot held on purpose.' : '! ' + w + ', ' + at + ', but the picture does nothing new there. Change: put a new picture on it at ' + mmss(T.t) + '.'); } }
  if (R.tells?.length > 1) O.push('! ' + R.tells.length + ' moments are marked [TELL: ...]; keep the one that matters most: ' + R.tells.map(x => '"' + short(x, 40) + '"').join(', ') + '.');
  if (R.foreign) O.push('! These words are not in English, so repeats and tension were not judged; only new numbers, names and questions' + (R.stage === 'edit' ? ', and the pictures' : '') + '. The cold read judges the rest.');
  O.push('It cannot know: ' + CANNOT.join('; ') + '. Every limit here is a guess until viewing results correct it (node scripts/interest.mjs numbers).');
  return [...O, ...no].join('\n'); // the refusal last, where a gate that shows only the end shows it
}
// one line for a stage's note: the worst first, always with its times
export function brief(R) {
  if (R.slide?.sure) return 'a slide show: ' + R.slide.stills + ' stills, ' + (R.slide.move === 'no move' ? 'none moving' : 'all with the same ' + R.slide.move) + ', under a list of facts; make one a shot where something happens, or write [HOLD: why] in script.txt';
  const w = []; if (R.dull.length) w.push('dull ' + R.dull.slice(0, 3).map(d => span(d) + ' (' + { repeat: 'says the same again', empty: 'nothing new', stills: 'stills with the same move' }[d.kind] + ')').join(', ')); if (R.tension) w.push('tension flat after ' + mmss(R.tension.from));
  if (R.slide) w.push('looks like a slide show');
  if (R.gone) w.push('the moment to tell a friend is gone from the script'); else if (!R.tell) { if (R.text !== false) w.push('no moment to tell a friend named'); } else if (R.tell.found && (R.tell.found.said === false || !R.tell.found.picture && !R.tell.found.held)) w.push('the moment to tell a friend is ' + (R.tell.found.said === false ? 'not heard' : 'said, but the picture does nothing new') + ' at ' + mmss(R.tell.t));
  // what was not judged is said on the same line: a pass never covers it
  const un = R.stage === 'script' ? (R.spoken ? '' : 'no spoken words, so nothing was judged yet: the cut is judged on its pictures') : R.text ? '' : 'the words were not judged: no script.txt', lang = R.foreign ? 'repeats and tension were not judged: the words are not in English' : ''; if (un || lang) w.length && w.push(un || lang);
  if (!w.length && R.stage === 'script' && un) return 'interest: ' + un;
  return w.length ? 'interest, a warning: ' + w.join('; ') + '; what to change: interest.mjs ' + (R.stage === 'script' ? 'words' : 'film') : 'interest: something new in every stretch' + (R.stage === 'edit' && !R.text ? ' of the picture' : '') + (R.holds.length ? ', ' + R.holds.length + ' held on purpose' : '') + (un || lang ? '; ' + (un || lang) : '');
}

// ---- where the numbers are corrected: a real retention line beside what was flagged (measure.mjs --retention curve.csv --interest <project>).
// lost(a, b) is the audience lost between two seconds. Kept per film in the maker's own folder; the same film again replaces its row.
export const judged = d => { const C = J(path.join(d, '.interest.json')); return (C?.finish || C?.edit)?.result; }; // the film that went out, else the cut
export function viewers(d, lost, dips = []) {
  const R = judged(d), N = numbers(); if (!R) throw Error('No interest check of a cut in ' + d + ' yet. Run node scripts/interest.mjs film ' + d + ' on the film that was posted, then this again.');
  const open = Math.min(30, R.seconds * .1), flagged = R.dull.filter(x => x.to > open).map(x => ({ ...x, from: Math.max(open, x.from) })), U = union(flagged), inside = seconds(U), gone = U.reduce((s, x) => s + lost(x.from, x.to), 0), rest = R.seconds - open - inside; // two flags on the same seconds count them once
  if (flagged.length && rest < Math.max(3, (R.seconds - open) * .15)) return ['', 'Against the interest check of ' + R.film + ':', '- Not judged, and not kept: ' + U.map(span).join(', ') + ' was flagged, which leaves only ' + Math.max(0, rest).toFixed(0) + ' s to compare it with. This film says nothing about the numbers.'].join('\n');
  const usual = Math.max(.01, (lost(open, R.seconds) - gone) / rest), O = ['', 'Against the interest check of ' + R.film + ':'], S = flagged.map(x => { const rate = lost(x.from, x.to) / Math.max(.5, x.to - x.from) / usual; return { kind: x.kind, from: x.from, to: x.to, left: rate >= N.viewers_leave }; });
  S.forEach(s => O.push('- ' + span(s) + ', flagged as ' + { repeat: 'saying the same again', empty: 'nothing new', stills: 'stills with the same move' }[s.kind] + ': viewers ' + (s.left ? 'left faster here than elsewhere. The flag was right.' : 'stayed as well as elsewhere. The flag was wrong for this film.')));
  if (!S.length) O.push('- No stretch after the opening was flagged.'); const missed = dips.filter(x => !flagged.some(f => f.from <= x.to && f.to >= x.from)); missed.forEach(x => O.push('- ' + span(x) + ': viewers left and nothing was flagged. The numbers missed it.'));
  let told = null; if (R.tell) { const t = R.tell.t, rate = lost(t, Math.min(R.seconds, t + 5)) / 5 / usual; told = { at: t, left: rate > 1 }; O.push('- The moment to tell a friend, "' + R.tell.text + '" at ' + mmss(t) + ': ' + (rate < 0 ? 'viewers went back for it.' : rate <= 1 ? 'viewers stayed for it.' : 'viewers left through it; the next film needs a stronger one, or an earlier one.')); }
  const all = J(RESULTS) || {}; all[path.resolve(d)] = { film: R.film, stretches: S, missed: missed.length, ...(told ? { tell: told } : {}) }; fs.mkdirSync(BRAIN, { recursive: true }); fs.writeFileSync(RESULTS, JSON.stringify(all, null, 1) + '\n');
  for (const k of new Set(S.map(s => s.kind))) O.push('  ' + standing(k)); if (missed.length) O.push('  Missed stretches count towards changing a number too: after ' + ENOUGH + ' films, make one stricter (node scripts/interest.mjs numbers --set gap_short=<fewer seconds>).'); return O.join('\n');
}
function standing(kind) { const r = resultsFor(kind), ks = Object.keys(TABLE).filter(k => TABLE[k].bears_on === kind).join(', '); if (r.films < ENOUGH) return 'The numbers behind this (' + ks + ') stay guesses: ' + r.films + ' of ' + ENOUGH + ' films have results.'; const s = r.left / r.flagged; return r.films + ' films: viewers left in ' + r.left + ' of ' + r.flagged + ' stretches flagged for this. ' + (s >= 2 / 3 ? 'The numbers (' + ks + ') hold.' : s <= 1 / 3 ? 'Too strict: loosen one of ' + ks + ' (node scripts/interest.mjs numbers --set <name>=<value>).' : 'Mixed: keep the numbers and add films.'); }

// ---- a project: script.txt, shots.json, the newest cut. Measured once for each version (.interest.json)
export function project(stage, d) {
  const sf = path.join(d, 'script.txt'), text = fs.existsSync(sf) ? fs.readFileSync(sf, 'utf8') : '', cf = path.join(d, '.interest.json'), C = J(cf) || {}, h = createHash('sha1'), ans = path.join(d, 'coldread', 'answers.md');
  const own = fs.existsSync(OWN) ? fs.readFileSync(OWN) : ''; h.update(stage).update(text).update(own).update(JSON.stringify(checkPrints(['interest.mjs']))); // the check itself, what it imports and its numbers
  const save = R => { const print = h.digest('hex'); if (C[stage]?.print !== print) { C[stage] = { print, result: R() }; for (const x of Object.values(C)) if (x) delete x.key; /* the old name of the print, which reads as a password (keyfind.js) */ if (stage === 'script') { if (C.script.result.tell) C.tell = C.script.result.tell.text; } const tmp = cf + '.' + process.pid; fs.writeFileSync(tmp, JSON.stringify(C, null, 1) + '\n'); fs.renameSync(tmp, cf); } return C[stage].result; };
  if (stage === 'script') { if (!text) throw Error('No script.txt in ' + d + ' yet: write it first.'); const a = fs.existsSync(ans) ? fs.readFileSync(ans, 'utf8') : '', retell = (a.match(/^RETELL:\s*([\s\S]*?)(?=^\w+:|(?![\s\S]))/m) || [])[1] || ''; h.update(retell); return save(() => words(text, { retell })); }
  const dir = path.join(d, stage === 'edit' ? 'edit' : 'out'), cut = filmFor(d, stage); if (!cut) throw Error('No film in ' + dir + ' yet: put the ' + (stage === 'edit' ? 'cut' : 'export') + ' there first.');
  const st = fs.statSync(cut), captions = hasCaptions(d), pj = J(path.join(d, 'shots.json')); h.update(cut + st.size + ':' + st.mtimeMs).update(JSON.stringify(pj?.shots || 0)).update(JSON.stringify([captions, ears()])); // a caption file, or whisper.cpp, that came later changes the answer
  return save(() => filmOf(cut, text, { shots: pj?.shots, before: C.tell, captions }));
}
const hasCaptions = d => ['', 'out', 'edit', 'captions'].some(s => { const p = path.join(d, s); return fs.existsSync(p) && fs.readdirSync(p).some(f => /\.(ass|srt|vtt)$/i.test(f)); });
function filmOf(cut, text, { words: timed = null, ...o }) { // the words as really said, when the film has a voice and whisper.cpp is here
  let heard = null, hearWhy = ''; const snd = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'a', '-show_entries', 'stream=index', '-of', 'csv=p=0', cut], { encoding: 'utf8' });
  if (timed?.words) heard = timed; else if (text && (snd.stdout || '').trim()) { const W = wordTimes(cut, text); if (W.why) hearWhy = W.why.split(/[,:.](?:\s|$)/)[0]; else heard = W; } else hearWhy = 'the film has no sound yet';
  return film(cut, text, { ...o, heard, hearWhy });
}

function selfTest() {
  const bad = [], t = (n, ok, x) => { if (!ok) bad.push(n + (x === undefined ? '' : ': ' + JSON.stringify(x))); };
  const three = words('Saving early makes you rich.\nIf you start saving young, you end up with more money.\nThe sooner you save, the wealthier you become.\n'); t('one thing said three ways is a dull stretch with its times', three.dull[0]?.kind === 'repeat' && three.dull[0].from > 1, three.dull);
  const steps = words('Mark the board at 40 centimetres.\nCut along the line.\nSand both edges smooth.\nDrill two holes near the top.\nHang it on the hooks.\n'); t('a how-to with real steps has no dull stretch', !steps.dull.length && steps.howto && !steps.tension, steps);
  t('a man holding a cup is not a held shot', !words('[0:00] SEE: a man holding a cup SHOT: MS\nHEAR: She left.\n').holds.length);
  const es = words('El barco sale del puerto por la noche.\nEl capitan mira el mar y la luna.\nLa tormenta llega del norte con el viento.\nEl barco vuelve al puerto por la manana.\n'); t('another language is said to be unjudged, never called a repeat', es.foreign && !es.dull.length && /not in English/.test(report(es)), es.dull);
  const N = numbers(), f = 'Octopuses have three hearts.\nTheir blood is blue.\nAn octopus has nine brains.\nThe largest weighs 50 kilograms.\nMost live for two years.\n'; t('a list of facts is seen as one', judgeWords(readScript(f), N).list); t('facts joined to each other are not a bare list', !judgeWords(readScript('An octopus has three hearts.\nBut two stop when it swims.\nSo it crawls.\nWhy crawl? It is less tired.\n'), N).list);
  t('a hold with no reason is not a hold', words('[0:00] SEE: a chair [HOLD]\nHEAR: She left.\n').bare.length === 1); t('a hold the shot line asks for is one', words('[0:00] SEE: a chair by the door SHOT: WS, hold on the empty chair until the tap stops\nHEAR: She left.\n').holds.length === 1);
  t('every number is in the table with its place and mark', Object.values(TABLE).every(x => x.status === 'guess' && x.what && x.unit && Number.isFinite(x.value)));
  if (bad.length) { console.log('interest self-test: FAILED\n' + bad.join('\n')); process.exit(2); } console.log('interest self-test: ok (a repeat found, real steps left alone, a list of facts told from a story, holds need a reason, every number marked a guess)');
}

const main = !!process.argv[1] && ((a, b) => { try { return fs.realpathSync(path.resolve(a)) === fs.realpathSync(b); } catch { return path.resolve(a) === b; } })(process.argv[1], fileURLToPath(import.meta.url));
if (main) {
  const argv = process.argv.slice(2), o = {}, pos = []; for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) o[argv[i].slice(2)] = argv[i + 1] === undefined || argv[i + 1].startsWith('--') ? true : argv[++i]; else pos.push(argv[i]);
  const [cmd, what] = pos, stop = m => { console.error(m); process.exit(1); }, need = f => { if (!fs.existsSync(f)) stop('No file ' + f); return f; }, isDir = f => fs.statSync(need(f)).isDirectory(), end = R => { console.log(o.brief ? brief(R) : report(R)); process.exitCode = R.slide?.sure ? 2 : 0; };
  if (cmd === 'test') selfTest();
  else if (cmd === 'words' && what) end(isDir(what) ? project('script', path.resolve(what)) : words(fs.readFileSync(what, 'utf8')));
  else if (cmd === 'film' && what) end(isDir(what) ? project(o.finish ? 'finish' : 'edit', path.resolve(what)) : filmOf(what, typeof o.script === 'string' ? fs.readFileSync(need(o.script), 'utf8') : '', { shots: typeof o.shots === 'string' ? J(need(o.shots))?.shots : null, words: typeof o.words === 'string' ? J(need(o.words)) : null, captions: hasCaptions(path.dirname(path.resolve(what))) }));
  else if (cmd === 'numbers') {
    if (o.set) { const [k, v] = String(o.set).split('='), x = TABLE[k]; if (!x || !Number.isFinite(+v) || !(+v > 0)) stop('Say which number and its new value: --set gap_short=8. The names: ' + Object.keys(TABLE).join(', '));
      const r = resultsFor(x.bears_on); if (r.films < ENOUGH) stop('Not changed: ' + k + ' stays a guess (' + numbers()[k] + ' ' + x.unit + '). It bears on "' + x.bears_on + '", and ' + r.films + ' film' + (r.films === 1 ? ' has' : 's have') + ' viewing results for that; ' + ENOUGH + ' are needed. Add one: node scripts/measure.mjs --retention curve.csv --interest <project>');
      fs.mkdirSync(BRAIN, { recursive: true }); fs.writeFileSync(OWN, JSON.stringify({ ...(J(OWN) || {}), [k]: { value: +v, was: numbers()[k], films: r.films } }, null, 1) + '\n'); }
    const own = J(OWN) || {}, N = numbers(); for (const [k, x] of Object.entries(TABLE)) { const r = resultsFor(x.bears_on); console.log(k.padEnd(18) + String(N[k]).padEnd(6) + x.unit + (own[k] ? ', corrected on ' + own[k].films + ' films (was ' + own[k].was + ')' : ', a guess') + (r.films ? '; viewers left in ' + r.left + ' of ' + r.flagged + (x.bears_on === 'tell' ? ' moments to tell, ' : ' flagged stretches, ') + (r.missed ? r.missed + ' missed, ' : '') + r.films + ' film' + (r.films > 1 ? 's' : '') : '') + '\n    ' + x.what); }
    console.log('\nCorrected by: node scripts/measure.mjs --retention curve.csv --interest <project>, once for each film. After ' + ENOUGH + ' films: node scripts/interest.mjs numbers --set <name>=<value>');
  } else { console.log('node scripts/interest.mjs words <project or script.txt> | film <project or film.mp4> [--script script.txt] [--shots shots.json] | numbers [--set name=value] | test'); process.exitCode = 1; }
}
