#!/usr/bin/env node
// The token learner: how many tokens each stage of a video used, and where the maker's tokens go across videos.
// Read from the chat's own log (Claude Code keeps one per chat), so the numbers are measured, not guessed.
//   node scripts/tokens.mjs log <project> --stage <stage> [--tokens <n>]   add the tokens used since the last log to that stage
//        (agents.mjs gate does this by itself on every hand-in; --tokens when the host has no log: the number from /cost or /usage)
//   node scripts/tokens.mjs mark <project>               a stage starts here (agents.mjs brief does this by itself)
//   node scripts/tokens.mjs report <project>              this video, stage by stage
//   node scripts/tokens.mjs learn [--in <folder of videos>]   across videos: the usual cost per stage, the heavy stages, and how to cut them
//   node scripts/tokens.mjs tips <project>                 one line for a new video: what the last ones cost and what to do about it
//   node scripts/tokens.mjs waste <chat log .jsonl | project>   where one chat wasted tokens and time, worst first: the cache lost to an idle
//        gap, an unchanged file read again, the same call repeated, failed calls, heavy tool output, each subagent's share, the cache hit rate
//   node scripts/tokens.mjs trace <chat log .jsonl> [--out trace.md]   every tool call on one plain line (time, agent, tool, target, ok or FAILED),
//        the files each agent wrote, and a fingerprint of the whole list (a changed or dropped line changes it)
//   node scripts/tokens.mjs cap <project> <n | off>       the maker's token limit for this video; every hand-in says when it is passed
//   node scripts/tokens.mjs check <project>               under the cap or no cap: exit 0; over it: exit 2 with the sum
//   node scripts/tokens.mjs --test
// Tokens, not dollars: on a plan the price of a token is not fixed, and price tables go stale. A chat log is read in pieces and never changed.
// Built from (ideas only, our own code): addyosmani/agent-house (MIT, a ranked report of where a run wasted tokens), d-date/retok and
// serkankorkut/tokenmeter (MIT, cache hit rate from local logs), nicobailon/pi-cached-compaction (an idle chat loses its cache),
// MaxonT/TRACES.md and dreadnode/agent-lens (MIT, one plain trace of every tool call and who wrote which file), ronitgupta138/BurnRate (MIT, a token cap).
import './oops.js'; // plain-English errors
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { StringDecoder } from 'node:string_decoder';
import { maskAll } from './upkeep.mjs'; // a key in a command is masked before the line is cut, so a cut key is never shown either

const argv = process.argv.slice(2), o = {}, pos = [];
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) o[argv[i].slice(2)] = argv[i + 1] === undefined || argv[i + 1].startsWith('--') ? true : argv[++i]; else pos.push(argv[i]);
const [cmd, ...rest] = pos;
const pj = d => path.join(d, 'project.json'), load = d => JSON.parse(fs.readFileSync(pj(d), 'utf8')), store = (d, p) => fs.writeFileSync(pj(d), JSON.stringify(p, null, 2) + '\n');
const k = n => n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? Math.round(n / 1e3) + 'k' : String(n);
const med = a => { const b = [...a].sort((x, y) => x - y), m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };

// the chat's log: ~/.claude/projects/<folder>/<session id>.jsonl (CLAUDE_CONFIG_DIR moves it)
function logFile(id) {
  if (!id) return '';
  const base = path.join(process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude'), 'projects');
  if (!fs.existsSync(base)) return '';
  for (const d of fs.readdirSync(base)) { const f = path.join(base, d, id + '.jsonl'); if (fs.existsSync(f)) return f; }
  return '';
}
// every line of a file, one at a time, without holding the file: a chat log can be larger than one string may be (one here was 617 MB)
export function eachLine(file, fn, piece = 1 << 20) {
  const fd = fs.openSync(file, 'r'), buf = Buffer.alloc(piece), dec = new StringDecoder('utf8'); let rest = '', i = 0, n;
  try { while ((n = fs.readSync(fd, buf, 0, piece, null)) > 0) { const parts = (rest + dec.write(buf.subarray(0, n))).split('\n'); rest = parts.pop(); for (const l of parts) fn(l, i++); } } finally { fs.closeSync(fd); }
  fn(rest + dec.end(), i++); return i;
}
// fresh = what was newly written or read this turn (input, cache writes, output); reread = the cached conversation sent again each turn
// read = reread, written = cache writes, secs = from the first counted reply to the last
export function usage(file, fromLine = 0, piece) {
  const seen = new Set(), t = { fresh: 0, reread: 0, out: 0, turns: 0 }; let first = 0, last = 0, base = 0;
  const lines = eachLine(file, (l, i) => {
    if (i < fromLine || !l.includes('"usage"')) return;
    let j; try { j = JSON.parse(l); } catch { return; }
    const m = j.message; if (!m || !m.usage || seen.has(m.id)) return; // one reply is logged once per content block: count it once
    seen.add(m.id); const u = m.usage, ts = Date.parse(j.timestamp || '');
    if (ts) { first ||= ts; last = ts; }
    t.fresh += (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.output_tokens || 0); t.reread += u.cache_read_input_tokens || 0; t.out += u.output_tokens || 0; t.turns++;
    base += (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0);
  }, piece);
  return { ...t, lines, ...(last > first ? { secs: Math.round((last - first) / 1000) } : {}), ...(base ? { hit: Math.round(100 * t.reread / base) } : {}) };
}

// ---- one chat taken apart: every reply and tool call of the main chat, in order
const chars = c => typeof c === 'string' ? c.length : Array.isArray(c) ? c.reduce((n, x) => n + (typeof x?.text === 'string' ? x.text.length : 0), 0) : 0;
const target = (name, i = {}) => maskAll(String(i.file_path || i.path || i.command || i.pattern || i.url || i.query || i.description || i.prompt || '').replace(/\s+/g, ' ')).slice(0, 80);
function read(file) {
  const replies = [], calls = [], byId = new Map(), seen = new Set(); let compact = false, n = 0;
  n = eachLine(file, l => {
    if (l.includes('"isCompactSummary":true')) compact = true;
    const as = l.includes('"type":"assistant"'), us = l.includes('"tool_result"');
    if (!as && !us) return;
    let j; try { j = JSON.parse(l); } catch { return; }
    const m = j.message, ts = Date.parse(j.timestamp || '') || 0; if (!m || j.isSidechain) return;
    if (j.type === 'assistant') {
      if (m.usage && m.id && !seen.has(m.id)) { seen.add(m.id); const u = m.usage; replies.push({ ts, inp: u.input_tokens || 0, read: u.cache_read_input_tokens || 0, write: u.cache_creation_input_tokens || 0, out: u.output_tokens || 0, hour: (u.cache_creation?.ephemeral_1h_input_tokens || 0) > 0, compact }); compact = false; }
      for (const c of Array.isArray(m.content) ? m.content : []) if (c?.type === 'tool_use' && !byId.has(c.id)) { const x = { ts, name: c.name, input: c.input || {}, what: target(c.name, c.input), chars: 0, failed: false, done: false }; byId.set(c.id, x); calls.push(x); }
    } else if (j.type === 'user') for (const c of Array.isArray(m.content) ? m.content : []) if (c?.type === 'tool_result') { const x = byId.get(c.tool_use_id); if (x && !x.done) { x.done = true; x.chars = chars(c.content); x.failed = c.is_error === true; } }
  });
  return { replies, calls, lines: n };
}
const subagentLogs = file => { const d = path.join(file.replace(/\.jsonl$/i, ''), 'subagents'); return fs.existsSync(d) ? fs.readdirSync(d).filter(f => f.endsWith('.jsonl')).sort().map(f => path.join(d, f)) : []; };
const HEAVY = 5000, WRITES = /^(Edit|Write|MultiEdit|NotebookEdit)$/;

// where one chat wasted tokens, worst first. Every number is counted from the log's own lines; tokens of a tool result are its characters / 4.
export function waste(file) {
  const { replies, calls, lines } = read(file), findings = [], ttl = replies.some(r => r.hour) ? 60 : 5;
  const inp = replies.reduce((n, r) => n + r.inp, 0), rd = replies.reduce((n, r) => n + r.read, 0), wr = replies.reduce((n, r) => n + r.write, 0), out = replies.reduce((n, r) => n + r.out, 0);
  // the cache lost: a reply that could reuse under half of the conversation before it, with no compaction in between
  let idle = { n: 0, tokens: 0, longest: 0 }, other = { n: 0, tokens: 0 };
  for (let i = 1; i < replies.length; i++) { const p = replies[i - 1], r = replies[i], ctx = p.inp + p.read + p.write; if (ctx < 20000 || r.read >= ctx / 2 || r.compact) continue; const gap = (r.ts - p.ts) / 60000, t = Math.min(r.write, ctx); if (gap > ttl) { idle.n++; idle.tokens += t; idle.longest = Math.max(idle.longest, Math.round(gap)); } else { other.n++; other.tokens += t; } }
  if (idle.n) findings.push({ kind: 'idle', n: idle.n, tokens: idle.tokens, what: `the chat sat idle past the cache's ${ttl}-minute life ${idle.n} time${idle.n > 1 ? 's' : ''} (longest ${idle.longest} min) and the whole conversation was billed again`, fix: 'finish the stage before a break; after a long one start a fresh chat from card.md (agents.mjs brief <stage>)' });
  if (other.n) findings.push({ kind: 'cache', n: other.n, tokens: other.tokens, what: `the cache was lost ${other.n} time${other.n > 1 ? 's' : ''} with no idle gap (the start of the chat changed: a model, tool or settings change)`, fix: 'change the model, connectors and settings between stages, not in the middle of one' });
  // an unchanged file read again
  const last = new Map(); let rr = { n: 0, tokens: 0, files: new Map() };
  for (const c of calls) { const f = c.input.file_path; if (!f) continue; if (WRITES.test(c.name)) { for (const k of [...last.keys()]) if (k.startsWith(f + '|')) last.delete(k); } else if (c.name === 'Read') { const k = f + '|' + (c.input.offset ?? '') + '|' + (c.input.limit ?? ''); if (last.has(k)) { rr.n++; rr.tokens += Math.round(c.chars / 4); rr.files.set(f, (rr.files.get(f) || 0) + 1); } last.set(k, 1); } }
  if (rr.n) { const top = [...rr.files].sort((a, b) => b[1] - a[1])[0]; findings.push({ kind: 'reread', n: rr.n, tokens: rr.tokens, what: `an unchanged file was read again ${rr.n} time${rr.n > 1 ? 's' : ''} (most: ${path.basename(top[0])}, ${top[1]} extra)`, fix: 'read a file once and keep notes; read one section of a long guide (load.mjs gives the map)' }); }
  // the same call three times or more
  const same = new Map(); for (const c of calls) if (c.name !== 'Read' && Object.keys(c.input).length && !/update_plan|TodoWrite|Task(Create|Update|List)/.test(c.name)) { const k = c.name + ' ' + JSON.stringify(c.input); const e = same.get(k) || { n: 0, tokens: 0, c }; e.n++; if (e.n > 1) e.tokens += Math.round(c.chars / 4); same.set(k, e); }
  const reps = [...same.values()].filter(e => e.n >= 3).sort((a, b) => b.n - a.n);
  if (reps.length) findings.push({ kind: 'repeat', n: reps[0].n, tokens: reps.reduce((n, e) => n + e.tokens, 0), what: `the same call ran ${reps[0].n} times (${reps[0].c.name}: ${reps[0].c.what})${reps.length > 1 ? `, and ${reps.length - 1} more call${reps.length > 2 ? 's' : ''} ran three times or more` : ''}`, fix: 'a call that gave the same answer twice will not give a new one: change something first, or wait with one command (watch.mjs)' });
  const failed = calls.filter(c => c.failed); if (failed.length) { const by = {}; for (const c of failed) by[c.name] = (by[c.name] || 0) + 1; const top = Object.entries(by).sort((a, b) => b[1] - a[1])[0]; findings.push({ kind: 'failed', n: failed.length, tokens: failed.reduce((n, c) => n + Math.round(c.chars / 4), 0), what: `${failed.length} of ${calls.length} tool calls failed (most: ${top[0]}, ${top[1]})`, fix: 'each failure costs a reply: read the error once, fix the cause, and put a step that keeps failing into a script' }); }
  const heavy = calls.filter(c => c.chars / 4 > HEAVY).sort((a, b) => b.chars - a.chars); if (heavy.length) findings.push({ kind: 'heavy', n: heavy.length, tokens: heavy.reduce((n, c) => n + Math.round(c.chars / 4), 0), what: `${heavy.length} tool result${heavy.length > 1 ? 's' : ''} over ${k(HEAVY)} tokens (largest: ${heavy[0].name} ${heavy[0].what}, ${k(Math.round(heavy[0].chars / 4))}); each is sent again with every later reply`, fix: 'send long output to a file and read its end; ask scripts for their summary' });
  findings.sort((a, b) => b.tokens - a.tokens);
  const ts = replies.map(r => r.ts).filter(Boolean), subagents = subagentLogs(file).map(f => { const u = usage(f); return { name: path.basename(f, '.jsonl'), fresh: u.fresh, turns: u.turns }; }).sort((a, b) => b.fresh - a.fresh);
  return { lines, replies: replies.length, calls: calls.length, input: inp, read: rd, written: wr, out, hit: inp + rd + wr ? Math.round(100 * rd / (inp + rd + wr)) : 0, ttl, minutes: ts.length > 1 ? Math.round((ts[ts.length - 1] - ts[0]) / 60000) : 0, subagents, findings };
}
// every tool call of the main chat and of each subagent on one plain line, the files each wrote, and a fingerprint of the list
export function trace(file) {
  const calls = [], wrote = {};
  for (const [who, f] of [['main', file], ...subagentLogs(file).map(f => [path.basename(f, '.jsonl'), f])]) for (const c of read(f).calls) { calls.push({ ...c, who }); if (WRITES.test(c.name) && c.input.file_path) (wrote[c.input.file_path] ||= {})[who] = (wrote[c.input.file_path][who] || 0) + 1; }
  calls.sort((a, b) => a.ts - b.ts);
  const text = calls.map(c => `${c.ts ? new Date(c.ts).toISOString().slice(0, 19).replace('T', ' ') : '(no time)         '}  ${c.who}  ${c.name}  ${c.what}  ${c.failed ? 'FAILED' : c.done ? 'ok' : 'no answer logged'}`);
  return { calls, wrote, text, print: crypto.createHash('sha256').update(text.join('\n')).digest('hex').slice(0, 16) };
}
// a chat log named outright, or the chat a project's stages were counted from
function logOf(a) {
  if (a && /\.jsonl$/i.test(a) && fs.existsSync(a)) return path.resolve(a);
  const d = path.resolve(a || '.'); let id = process.env.CLAUDE_CODE_SESSION_ID || ''; try { id = load(d).tokensMark?.session || id; } catch {}
  return logFile(id);
}

function add(d, stage, t, mark) {
  const p = load(d); p.tokens = p.tokens || {}; const s = p.tokens[stage] || { fresh: 0, reread: 0, out: 0, turns: 0 };
  for (const x of ['fresh', 'reread', 'out', 'turns']) s[x] += t[x] || 0;
  if (t.secs) s.secs = (s.secs || 0) + t.secs; if (t.hit !== undefined) s.hit = t.hit; // time on the stage, and how much of its last stretch came from the cache
  p.tokens[stage] = s; if (mark) p.tokensMark = mark; store(d, p); return s;
}

const total = t => Object.values(t || {}).reduce((s, x) => s + x.fresh, 0);
// the maker's token limit for one video: said at every hand-in once it is passed, never a block on a gate
const overCap = p => p.tokenCap && total(p.tokens) > p.tokenCap ? `OVER the token cap: ${total(p.tokens)} of ${p.tokenCap} tokens. Tell the maker; a fresh chat or a cheaper model for the routine stages is the usual cut (tokens.mjs waste shows where they went).` : '';

if (cmd === 'log') {
  const d = path.resolve(rest[0] || '.'), stage = o.stage && o.stage !== true ? String(o.stage) : 'other';
  if (!fs.existsSync(pj(d))) { console.error(`No project.json in ${d}.`); process.exit(1); }
  if (o.tokens && o.tokens !== true) { const n = +String(o.tokens).replace(/[,_]/g, ''); add(d, stage, { fresh: n, turns: 1 }); console.log(`${stage}: ${k(n)} tokens logged by hand.`); const oc = overCap(load(d)); if (oc) console.log(oc); process.exit(0); }
  const id = process.env.CLAUDE_CODE_SESSION_ID || '', f = logFile(id);
  const said = () => { const oc = overCap(load(d)); if (oc) console.log(oc); }; // a cap already passed is said at every hand-in, counted or not
  if (!f) { console.log(`No chat log found to read. Log it by hand from /cost or /usage: node scripts/tokens.mjs log ${rest[0] || '.'} --stage ${stage} --tokens <n>`); said(); process.exit(0); }
  const p = load(d); if (!p.tokensMark || p.tokensMark.session !== id) { console.log(`No start mark in this chat, so nothing is counted (the chat may hold other work). Stages started with agents.mjs brief are counted by themselves.`); said(); process.exit(0); }
  const m = p.tokensMark.line;
  const t = usage(f, m), s = add(d, stage, t, { session: id, line: t.lines - 1 });
  console.log(`${stage}: ${k(t.fresh)} new tokens and ${k(t.reread)} re-read over ${t.turns} replies${t.secs ? ` in ${Math.round(t.secs / 60)} min` : ''} (this stage so far: ${k(s.fresh)} new).`); const oc = overCap(load(d)); if (oc) console.log(oc); process.exit(0);
}

if (cmd === 'mark') {
  const d = path.resolve(rest[0] || '.'), id = process.env.CLAUDE_CODE_SESSION_ID || '', f = logFile(id);
  if (!fs.existsSync(pj(d)) || !f) process.exit(0);
  const p = load(d); p.tokensMark = { session: id, line: eachLine(f, () => {}) - 1 }; store(d, p); process.exit(0);
}

if (cmd === 'report') {
  const d = path.resolve(rest[0] || '.'), p = load(d), t = p.tokens || {};
  if (!Object.keys(t).length) { console.log('No tokens logged for this video yet. They are logged on every hand-in (agents.mjs gate), or by hand: tokens.mjs log <project> --stage <stage>.'); process.exit(0); }
  const all = total(t);
  console.log(`${p.title}: ${k(all)} new tokens${p.seconds ? `, ${k(Math.round(all / (p.seconds / 60)))} per minute of film` : ''}\n`);
  for (const [s, x] of Object.entries(t).sort((a, b) => b[1].fresh - a[1].fresh)) console.log(`${s.padEnd(10)} ${k(x.fresh).padStart(6)} new  ${k(x.reread).padStart(6)} re-read  ${String(x.turns).padStart(4)} replies  ${Math.round(100 * x.fresh / all)}%${x.secs ? `  ${Math.round(x.secs / 60)} min` : ''}${x.hit !== undefined ? `  ${x.hit}% from cache` : ''}`);
  const oc = overCap(p); if (oc) console.log('\n' + oc); else if (p.tokenCap) console.log(`\nToken cap: ${all} of ${p.tokenCap} used.`);
  process.exit(0);
}

if (cmd === 'cap' || cmd === 'check') {
  const d = path.resolve(rest[0] || '.'); if (!fs.existsSync(pj(d))) { console.error(`No project.json in ${d}`); process.exit(1); }
  const p = load(d);
  if (cmd === 'cap') { const v = String(rest[1] ?? '').replace(/[,_]/g, ''); if (v === 'off') { delete p.tokenCap; store(d, p); console.log('Token cap off.'); process.exit(0); } if (!/^\d+$/.test(v) || !+v) { console.error('Give the cap as a whole number of tokens, or off: node scripts/tokens.mjs cap <project> 2000000'); process.exit(1); } p.tokenCap = +v; store(d, p); console.log(`Token cap for this video: ${p.tokenCap} new tokens (${total(p.tokens)} used so far). Every hand-in says when it is passed.`); process.exit(0); }
  const oc = overCap(p); console.log(oc || (p.tokenCap ? `Under the token cap: ${total(p.tokens)} of ${p.tokenCap} tokens.` : 'No token cap set (tokens.mjs cap <project> <n>).')); process.exit(oc ? 2 : 0);
}
if (cmd === 'waste' || cmd === 'trace') {
  const f = logOf(rest[0]); if (!f) { console.error(`No chat log found. Name it: node scripts/tokens.mjs ${cmd} <the chat's .jsonl file> (Claude Code keeps them under .claude/projects in the home folder)`); process.exit(1); }
  if (cmd === 'trace') {
    const T = trace(f), body = [`# Trace of ${path.basename(f)}`, `${T.calls.length} tool calls, ${T.calls.filter(c => c.failed).length} failed. Fingerprint ${T.print} (of the lines below: a changed or dropped line changes it).`, '', ...T.text, '', '## Files written', ...(Object.keys(T.wrote).length ? Object.entries(T.wrote).map(([file, by]) => `${maskAll(file)}  (${Object.entries(by).map(([w, n]) => `${w} ${n}`).join(', ')})`) : ['none'])].join('\n') + '\n';
    if (o.out && o.out !== true) { fs.writeFileSync(o.out, body); console.log(`${T.calls.length} tool calls, ${T.calls.filter(c => c.failed).length} failed, ${Object.keys(T.wrote).length} files written. Fingerprint ${T.print}. Written to ${o.out}`); } else process.stdout.write(body);
    process.exit(0);
  }
  const W = waste(f), wasted = W.findings.reduce((n, x) => n + x.tokens, 0), fresh = W.input + W.written + W.out;
  console.log(`Read all ${W.lines} lines of ${path.basename(f)}: ${W.replies} replies and ${W.calls} tool calls of the main chat over ${W.minutes} min${W.subagents.length ? `, and ${W.subagents.length} subagent log${W.subagents.length > 1 ? 's' : ''}` : ''}.`);
  console.log(`${k(fresh)} new tokens (${k(W.input)} input + ${k(W.written)} written to the cache + ${k(W.out)} output); ${k(W.read)} re-read from the cache. Cache hit rate ${W.hit}% (${k(W.read)} of ${k(W.input + W.read + W.written)} sent; the cache lives ${W.ttl} min).`);
  if (W.subagents.length) console.log(`Subagents: ${k(W.subagents.reduce((n, s) => n + s.fresh, 0))} new tokens in ${W.subagents.length}; the heaviest: ${W.subagents.slice(0, 3).map(s => `${s.name} ${k(s.fresh)} over ${s.turns} replies`).join(', ')}.`);
  if (!W.findings.length) { console.log('Nothing stands out: no lost cache, repeated read, repeated call, failed call or heavy result.'); process.exit(0); }
  console.log(`\nWhere it went wrong, worst first (about ${k(wasted)} tokens, ${fresh ? Math.round(100 * wasted / fresh) : 0}% of the new ones; a result's tokens are its characters / 4):`);
  W.findings.forEach((x, i) => console.log(`${i + 1}. ~${k(x.tokens)}: ${x.what}\n   Fix: ${x.fix}`));
  process.exit(0);
}

// across videos: the usual per stage, the heavy ones, and what to do
export function learn(dir) {
  const vids = fs.existsSync(dir) ? fs.readdirSync(dir).map(f => path.join(dir, f)).filter(f => fs.existsSync(pj(f))).map(f => load(f)).filter(p => p.tokens && total(p.tokens)) : [];
  const per = {}; for (const p of vids) for (const [s, x] of Object.entries(p.tokens)) (per[s] ||= []).push(x);
  const usual = Object.fromEntries(Object.entries(per).map(([s, xs]) => [s, { fresh: med(xs.map(x => x.fresh)), reread: med(xs.map(x => x.reread)), turns: med(xs.map(x => x.turns)), videos: xs.length }]));
  const all = vids.length ? med(vids.map(p => total(p.tokens))) : 0, heavy = Object.entries(usual).sort((a, b) => b[1].fresh - a[1].fresh).slice(0, 3);
  const tips = [];
  for (const [s, u] of heavy) {
    if (u.reread > 20 * u.fresh) tips.push(`${s}: the conversation is re-sent ${Math.round(u.reread / Math.max(1, u.fresh))} times over; run it in a fresh chat (agents.mjs brief ${s})`);
    else if (u.turns > 60) tips.push(`${s}: ${Math.round(u.turns)} replies; batch steps into the stage's scripts and read their summaries, not whole files`);
    else if (all && u.fresh > all / 3) tips.push(`${s} is a third of every video; start from the last video's files for it instead of from scratch (archive.mjs --keep)`);
  }
  return { videos: vids.length, usual, all, heavy: heavy.map(([s]) => s), tips };
}
if (cmd === 'learn') {
  const dir = path.resolve(o.in && o.in !== true ? o.in : (fs.existsSync('project.json') ? '..' : '.')), L = learn(dir);
  if (!L.videos) { console.log(`No videos with tokens logged in ${dir} yet.`); process.exit(0); }
  console.log(`${L.videos} videos with tokens logged; a video usually takes ${k(L.all)} new tokens${L.videos < 3 ? ' (fewer than 3: rough)' : ''}.\n`);
  for (const [s, u] of Object.entries(L.usual).sort((a, b) => b[1].fresh - a[1].fresh)) console.log(`${s.padEnd(10)} ${k(u.fresh).padStart(6)} new (usual)  ${k(u.reread).padStart(6)} re-read  over ${u.videos} video${u.videos > 1 ? 's' : ''}`);
  console.log(L.tips.length ? '\nTo cut it:\n' + L.tips.map(t => '- ' + t).join('\n') : '\nNothing stands out: no stage is far heavier than the rest.');
  process.exit(0);
}
if (cmd === 'tips') {
  const d = path.resolve(rest[0] || '.'), L = learn(path.dirname(d));
  console.log(L.videos ? `Your last ${L.videos} video${L.videos > 1 ? 's' : ''} took about ${k(L.all)} new tokens each, most in ${L.heavy.join(', ')}.${L.tips.length ? ' ' + L.tips[0] + '.' : ''}` : '');
  process.exit(0);
}

if (o.test || cmd === 'test') {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tok-')), f = path.join(tmp, 'chat.jsonl'), bad = [], ok = (name, pass) => { if (!pass) bad.push(name); };
  const line = (id, u) => JSON.stringify({ message: { id, usage: u } });
  fs.writeFileSync(f, [line('a', { input_tokens: 10, cache_creation_input_tokens: 100, cache_read_input_tokens: 5000, output_tokens: 50 }), line('a', { input_tokens: 10, cache_creation_input_tokens: 100, cache_read_input_tokens: 5000, output_tokens: 50 }), line('b', { input_tokens: 1, output_tokens: 9 })].join('\n'));
  const u = usage(f); ok('usage', u.fresh === 170 && u.reread === 5000 && u.turns === 2 && u.lines === 3);
  // a log is read in pieces, never whole (a real one here was 617 MB, more than one string can hold): a line cut by a piece's edge is still one line
  ok('usage in small pieces', JSON.stringify(usage(f, 0, 7)) === JSON.stringify(u));
  ok('usage from a line on', usage(f, 2).turns === 1 && usage(f, 2).fresh === 10);
  for (const [n, t] of [['v1', { make: { fresh: 900, reread: 90000, out: 0, turns: 10 }, script: { fresh: 100, reread: 0, out: 0, turns: 5 } }], ['v2', { make: { fresh: 1100, reread: 99000, out: 0, turns: 12 } }]]) { fs.mkdirSync(path.join(tmp, n)); fs.writeFileSync(pj(path.join(tmp, n)), JSON.stringify({ title: n, tokens: t })); }
  const L = learn(tmp); ok('learn', L.videos === 2 && L.heavy[0] === 'make' && /fresh chat/.test(L.tips[0] || ''));
  // ---- waste: one chat with every planted fault, and a clean chat that must come back clean
  const at = m => new Date(Date.UTC(2026, 0, 1, 10, m)).toISOString(), U = (read, write, out = 100) => ({ input_tokens: 5, cache_read_input_tokens: read, cache_creation_input_tokens: write, output_tokens: out, cache_creation: { ephemeral_5m_input_tokens: write, ephemeral_1h_input_tokens: 0 } });
  const A = (id, m, usage, tools = []) => JSON.stringify({ type: 'assistant', timestamp: at(m), message: { id, usage, content: tools.map(([tid, name, input]) => ({ type: 'tool_use', id: tid, name, input })) } });
  const R = (m, tid, text, err) => JSON.stringify({ type: 'user', timestamp: at(m), message: { content: [{ type: 'tool_result', tool_use_id: tid, content: text, ...(err ? { is_error: true } : {}) }] } });
  const big = 'x'.repeat(40000), w = path.join(tmp, 'waste.jsonl');
  fs.writeFileSync(w, [
    A('m1', 0, U(0, 30000), [['t1', 'Read', { file_path: 'guides/sound.md' }]]), R(0, 't1', big),
    A('m2', 1, U(30000, 10000), [['t2', 'Read', { file_path: 'guides/sound.md' }]]), R(1, 't2', big),            // the same unchanged file again
    A('m3', 2, U(40000, 10000), [['t3', 'Bash', { command: 'node scripts/qc.mjs film.mp4' }]]), R(2, 't3', 'boom', true),
    A('m4', 3, U(50000, 500), [['t4', 'Bash', { command: 'node scripts/qc.mjs film.mp4' }]]), R(3, 't4', 'boom', true),
    A('m5', 4, U(50500, 500), [['t5', 'Bash', { command: 'node scripts/qc.mjs film.mp4' }]]), R(4, 't5', 'boom', true), // the same call three times, each failing
    A('m6', 30, U(0, 51000), [['t6', 'Edit', { file_path: 'guides/sound.md' }]]), R(30, 't6', 'ok'),                    // 26 idle minutes: the 5-minute cache is gone
    A('m7', 31, U(51000, 300), [['t7', 'Read', { file_path: 'guides/sound.md' }]]), R(31, 't7', big),                   // read after an edit: not a repeat
  ].join('\n') + '\n');
  fs.mkdirSync(path.join(tmp, 'waste', 'subagents'), { recursive: true });
  fs.writeFileSync(path.join(tmp, 'waste', 'subagents', 'agent-a1.jsonl'), A('s1', 5, U(0, 7000, 900)) + '\n');
  const W = waste(w), find = k => W.findings.find(x => x.kind === k);
  ok('waste: the idle gap that lost the cache', find('idle')?.n === 1 && find('idle').tokens === 51000 && W.ttl === 5);
  ok('waste: the unchanged file read twice (and the read after an edit is not counted)', find('reread')?.n === 1 && find('reread').tokens === 10000);
  ok('waste: the same call three times', find('repeat')?.n === 3 && /qc\.mjs/.test(find('repeat').what));
  ok('waste: three failed calls', find('failed')?.n === 3);
  ok('waste: three heavy results', find('heavy')?.n === 3);
  ok('waste: cache hit rate from its own lines', W.replies === 7 && W.read === 221500 && W.written === 102300 && W.hit === Math.round(100 * 221500 / (221500 + 102300 + 35)));
  ok('waste: time and the subagent', W.minutes === 31 && W.subagents.length === 1 && W.subagents[0].fresh === 7905 && W.subagents[0].turns === 1);
  ok('waste: worst first', W.findings[0].kind === 'idle' && W.findings.every((x, i, a) => !i || a[i - 1].tokens >= x.tokens));
  const clean = path.join(tmp, 'clean.jsonl');
  fs.writeFileSync(clean, [A('c1', 0, U(0, 30000), [['k1', 'Read', { file_path: 'a.md' }]]), R(0, 'k1', 'short'), A('c2', 1, U(30000, 400), [['k2', 'Read', { file_path: 'b.md' }]]), R(1, 'k2', 'short'), A('c3', 2, U(30400, 300), [['k3', 'TodoWrite', {}], ['k4', 'TodoWrite', {}], ['k5', 'TodoWrite', {}], ['k6', 'mcp__x__status', {}], ['k7', 'mcp__x__status', {}], ['k8', 'mcp__x__status', {}]])].join('\n')); // a plan kept up to date, or a call logged with no input, is not a repeated call
  ok('waste: a clean chat has no finding', waste(clean).findings.length === 0);
  // ---- trace: every tool call on one plain line, the files each agent wrote, and a fingerprint that changes when a line does
  const T1 = trace(w); ok('trace: seven calls, three failed, the file written', T1.calls.length === 7 && T1.calls.filter(c => c.failed).length === 3 && T1.wrote['guides/sound.md']?.main === 1 && /^[0-9a-f]{16}$/.test(T1.print));
  fs.writeFileSync(w, fs.readFileSync(w, 'utf8').replace('"Edit"', '"Write"')); ok('trace: a changed call changes the fingerprint', trace(w).print !== T1.print);
  { // ---- a key in a command never leaves the log: trace, trace --out and waste show it masked, also when the 80-character cut falls inside it
    const key = 'sk-ant-' + 'api03-' + 'A1b2C3d4E5f6G7h8I9j0K1l2M3n4', hex = '9f8e7d6c5b4a3928' + '1706f5e4d3c2b1a0', s = path.join(tmp, 'secret.jsonl'), outf = path.join(tmp, 'trace.md');
    const c1 = `curl -H "x-api-key: ${key}" https://api.example.com`, c2 = `curl https://api.fish.audio/v1/text-to-speech/x -H "Authorization: Bearer ${hex}"`, big2 = 'x'.repeat(40000);
    fs.writeFileSync(s, [c1, c1, c1, c2, c2, c2, c2].flatMap((c, i) => [A('k' + i, i, U(0, 100), [['q' + i, 'Bash', { command: c }]]), R(i, 'q' + i, i === 0 ? big2 : 'no', i > 0)]).join('\n') + '\n');
    const go = (...a) => { const q = spawnSync(process.execPath, [fileURLToPath(import.meta.url), ...a], { encoding: 'utf8' }); return q.stdout + q.stderr }, leaky = t => t.includes('sk-ant') || t.includes('api03') || t.includes(hex.slice(0, 6));
    const tr = go('trace', s), wa = go('waste', s); go('trace', s, '--out', outf);
    ok('trace: a key is masked', /7 tool calls/.test(tr) && /characters\)/.test(tr) && !leaky(tr)); ok('trace --out: a key is masked in the file', fs.existsSync(outf) && !leaky(fs.readFileSync(outf, 'utf8')));
    ok('waste: a key is masked', /ran 4 times/.test(wa) && /largest: Bash curl/.test(wa) && !leaky(wa));
  }
  // ---- the cap, the time and the cache hit rate per stage
  const pd = path.join(tmp, 'film'); fs.mkdirSync(pd); fs.writeFileSync(pj(pd), JSON.stringify({ title: 'film', tokens: { make: { fresh: 900, reread: 9000, out: 0, turns: 10, secs: 600, hit: 91 } } }));
  const run = (...a) => spawnSync(process.execPath, [fileURLToPath(import.meta.url), ...a], { encoding: 'utf8', env: { ...process.env, CLAUDE_CODE_SESSION_ID: '' } });
  ok('cap: under it passes', run('cap', pd, '1000').status === 0 && run('check', pd).status === 0);
  const over = (run('log', pd, '--stage', 'edit', '--tokens', '200'), run('check', pd)); ok('cap: over it is refused with the sum', over.status === 2 && /1,?100 of 1,?000/.test(over.stdout.replace(/k/g, '')) || over.status === 2 && /1\.1k|1100/.test(over.stdout));
  ok('cap: the log line says it is over', /OVER the token cap/.test(run('log', pd, '--stage', 'edit', '--tokens', '1').stdout));
  ok('report: time and cache hit per stage, and the total is the sum of its lines', (r => /make\b.*10 min.*91% from cache/.test(r) && /film: 1101 new tokens|film: 1k new tokens/.test(r))(run('report', pd).stdout));
  ok('cap: off again', run('cap', pd, 'off').status === 0 && run('check', pd).status === 0);
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(bad.length ? 'tokens.mjs: FAILED (' + bad.join('; ') + ')' : 'tokens.mjs: all checks pass'); process.exit(bad.length ? 1 : 0);
}

console.log(fs.readFileSync(new URL(import.meta.url), 'utf8').split('\n').filter(l => l.startsWith('//')).map(l => l.slice(3)).join('\n'));
