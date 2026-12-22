#!/usr/bin/env node
// The token learner: how many tokens each stage of a video used, and where the maker's tokens go across videos.
// Read from the chat's own log (Claude Code and Codex each keep one per chat), so the numbers are measured, not guessed.
//   node scripts/tokens.mjs read <log.jsonl>   any one log, either host: tokens, replies, commands run and how many failed, files written
//        (Codex logs: ~/.codex/sessions; CODEX_HOME moves it. Reading both hosts: idea from letta-ai/trajectory, Apache-2.0, written fresh)
//   node scripts/tokens.mjs log <project> --stage <stage> [--tokens <n>]   add the tokens used since the last log to that stage
//        (agents.mjs gate does this by itself on every hand-in; --tokens when the host has no log: the number from /cost or /usage)
//   node scripts/tokens.mjs mark <project>               a stage starts here (agents.mjs brief does this by itself)
//   node scripts/tokens.mjs report <project>              this video, stage by stage
//   node scripts/tokens.mjs learn [--in <folder of videos>]   across videos: the usual cost per stage, the heavy stages, and how to cut them
//   node scripts/tokens.mjs tips <project>                 one line for a new video: what the last ones cost and what to do about it
//   node scripts/tokens.mjs --test
import './oops.js'; // plain-English errors
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const argv = process.argv.slice(2), o = {}, pos = [];
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) o[argv[i].slice(2)] = argv[i + 1] === undefined || argv[i + 1].startsWith('--') ? true : argv[++i]; else pos.push(argv[i]);
const main = process.argv[1] && ((a, b) => { try { return fs.realpathSync(path.resolve(a)) === fs.realpathSync(b) } catch { return path.resolve(a) === b } })(process.argv[1], fileURLToPath(import.meta.url)); // imported by upkeep.mjs and evidence.mjs: then no command runs
const [cmd, ...rest] = main ? pos : ['(imported)'];
const pj = d => path.join(d, 'project.json'), load = d => JSON.parse(fs.readFileSync(pj(d), 'utf8')), store = (d, p) => fs.writeFileSync(pj(d), JSON.stringify(p, null, 2) + '\n');
const k = n => n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? Math.round(n / 1e3) + 'k' : String(n);
const med = a => { const b = [...a].sort((x, y) => x - y), m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };

// the chat's log: ~/.claude/projects/<folder>/<session id>.jsonl (CLAUDE_CONFIG_DIR moves it)
export function logFile(id) {
  if (!id) return '';
  const cx = path.join(process.env.CODEX_HOME || path.join(os.homedir(), '.codex'), 'sessions'); if (process.env.CODEX_THREAD_ID === id && fs.existsSync(cx)) { const f = fs.readdirSync(cx, { recursive: true }).map(String).find(n => n.endsWith(id + '.jsonl')); if (f) return path.join(cx, f); }
  const base = path.join(process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude'), 'projects');
  if (!fs.existsSync(base)) return '';
  for (const d of fs.readdirSync(base)) { const f = path.join(base, d, id + '.jsonl'); if (fs.existsSync(f)) return f; }
  return '';
}
// fresh = what was newly written or read this turn (input, cache writes, output); reread = the cached conversation sent again each turn
export function usage(file, fromLine = 0) {
  const lines = fs.readFileSync(file, 'utf8').split('\n'), seen = new Set(), t = { fresh: 0, reread: 0, out: 0, turns: 0 };
  if (isCodex(lines)) { // Codex writes the running total after every reply; what counts is what each one added
    const at = l => { try { const p = JSON.parse(l).payload; return p?.type === 'token_count' ? p.info?.total_token_usage : null } catch { return null } }; let was = { i: 0, c: 0, o: 0 };
    lines.forEach((l, i) => { if (!l.includes('token_count')) return; const u = at(l); if (!u) return; const now = { i: u.input_tokens || 0, c: u.cached_input_tokens || 0, o: u.output_tokens || 0 }; if (now.i < was.i) was = { i: 0, c: 0, o: 0 }; const d = { i: now.i - was.i, c: now.c - was.c, o: now.o - was.o }; was = now; if (i < fromLine || !(d.i + d.o)) return; t.fresh += d.i - d.c + d.o; t.reread += d.c; t.out += d.o; t.turns++; });
    return { ...t, lines: lines.length };
  }
  for (let i = fromLine; i < lines.length; i++) {
    if (!lines[i].includes('"usage"')) continue;
    let m; try { m = JSON.parse(lines[i]).message; } catch { continue; }
    if (!m || !m.usage || seen.has(m.id)) continue; // one reply is logged once per content block: count it once
    seen.add(m.id); const u = m.usage;
    t.fresh += (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.output_tokens || 0); t.reread += u.cache_read_input_tokens || 0; t.out += u.output_tokens || 0; t.turns++;
  }
  return { ...t, lines: lines.length };
}

const isCodex = lines => lines.slice(0, 40).some(l => /^\{[^\n]{0,200}"type":"(session_meta|response_item|turn_context|event_msg)"/.test(l));
// a very long chat's log is read from its end: the newest 120 MB, from the first whole line
function tailOf(file, max = 12e7) { const size = fs.statSync(file).size; if (size <= max) return fs.readFileSync(file, 'utf8'); const fd = fs.openSync(file, 'r'), b = Buffer.alloc(max); try { fs.readSync(fd, b, 0, max, size - max) } finally { fs.closeSync(fd) } return b.toString('utf8', b.indexOf(10) + 1) }
// one shape for both hosts: { k: user | say | run | write, at, text | cmd | file, id, ok, out }
export function readLog(file) {
  const out = [], runs = new Map(), push = e => out.push(e), clean = s => String(s || '').replace(/<(system-reminder|command-[\w-]+|local-command-\w+|environment_context|user_instructions|INSTRUCTIONS)>[\s\S]*?<\/\1>/g, '').trim();
  for (const l of tailOf(file).split('\n')) { if (!l) continue; let j; try { j = JSON.parse(l) } catch { continue } const at = j.timestamp || '', p = j.payload;
    if (p) { // Codex
      if (p.type === 'message' && Array.isArray(p.content)) { const text = clean(p.content.map(c => c.text || '').join(' ')); if (text && (p.role === 'user' ? !/^(# AGENTS\.md|<)/.test(text) : p.role === 'assistant')) push({ k: p.role === 'user' ? 'user' : 'say', at, text }) }
      else if (/^(function_call|custom_tool_call|local_shell_call)$/.test(p.type)) { let a = p.arguments ?? p.input ?? p.action ?? ''; try { a = typeof a === 'string' ? JSON.parse(a) : a } catch { } const raw = typeof a === 'string' ? a : '', cmd = raw || (Array.isArray(a.command) ? a.command.at(-1) : a.command || a.cmd) || '';
        const files = [...String(raw || a.patch || cmd).matchAll(/^\*\*\* (?:Add|Update) File: (.+)$/gm)].map(m => m[1].trim()); if (files.length) files.forEach(f => push({ k: 'write', at, file: f, id: p.call_id })); else if (cmd) { const e = { k: 'run', at, cmd: String(cmd), id: p.call_id, ok: null }; runs.set(p.call_id, e); push(e) } }
      else if (/_output$/.test(p.type || '')) { const e = runs.get(p.call_id), t = typeof p.output === 'string' ? p.output : JSON.stringify(p.output || ''), m = /(?:exit(?:ed with)? code|exit_code)\W{0,4}(-?\d+)/i.exec(t); if (e) { e.ok = m ? +m[1] === 0 : e.ok; e.out = t.slice(-1500) } }
      continue }
    const c = j.message?.content; if (!c) continue; // Claude Code
    if (typeof c === 'string') { const text = clean(c); if (text && !j.isMeta) push({ k: j.type === 'user' ? 'user' : 'say', at, text }); continue }
    for (const x of c) { if (x.type === 'text') { const text = clean(x.text); if (text && !j.isMeta) push({ k: j.type === 'user' ? 'user' : 'say', at, text }) }
      else if (x.type === 'tool_use') { const i = x.input || {}; if (/^(Bash|PowerShell)$/.test(x.name)) { const e = { k: 'run', at, cmd: String(i.command || ''), id: x.id, ok: null }; runs.set(x.id, e); push(e) } else if (/^(Write|Edit|MultiEdit|NotebookEdit)$/.test(x.name)) push({ k: 'write', at, file: String(i.file_path || i.notebook_path || ''), id: x.id }) }
      else if (x.type === 'tool_result') { const e = runs.get(x.tool_use_id); if (e) { const t = typeof x.content === 'string' ? x.content : (x.content || []).map(y => y.text || '').join('\n'); e.ok = !x.is_error; e.out = t.slice(-1500) } } } }
  return out;
}

function add(d, stage, t, mark) {
  const p = load(d); p.tokens = p.tokens || {}; const s = p.tokens[stage] || { fresh: 0, reread: 0, out: 0, turns: 0 };
  for (const x of ['fresh', 'reread', 'out', 'turns']) s[x] += t[x] || 0;
  p.tokens[stage] = s; if (mark) p.tokensMark = mark; store(d, p); return s;
}

if (cmd === 'log') {
  const d = path.resolve(rest[0] || '.'), stage = o.stage && o.stage !== true ? String(o.stage) : 'other';
  if (!fs.existsSync(pj(d))) { console.error(`No project.json in ${d}.`); process.exit(1); }
  if (o.tokens && o.tokens !== true) { const n = +String(o.tokens).replace(/[,_]/g, ''); add(d, stage, { fresh: n, turns: 1 }); console.log(`${stage}: ${k(n)} tokens logged by hand.`); process.exit(0); }
  const id = process.env.CLAUDE_CODE_SESSION_ID || process.env.CODEX_THREAD_ID || '', f = logFile(id);
  if (!f) { console.log(`No chat log found to read. Log it by hand from /cost or /usage: node scripts/tokens.mjs log ${rest[0] || '.'} --stage ${stage} --tokens <n>`); process.exit(0); }
  const p = load(d); if (!p.tokensMark || p.tokensMark.session !== id) { console.log(`No start mark in this chat, so nothing is counted (the chat may hold other work). Stages started with agents.mjs brief are counted by themselves.`); process.exit(0); }
  const m = p.tokensMark.line;
  const t = usage(f, m), s = add(d, stage, t, { session: id, line: t.lines - 1 });
  console.log(`${stage}: ${k(t.fresh)} new tokens and ${k(t.reread)} re-read over ${t.turns} replies (this stage so far: ${k(s.fresh)} new).`); process.exit(0);
}

if (cmd === 'mark') {
  const d = path.resolve(rest[0] || '.'), id = process.env.CLAUDE_CODE_SESSION_ID || process.env.CODEX_THREAD_ID || '', f = logFile(id);
  if (!fs.existsSync(pj(d)) || !f) process.exit(0);
  const p = load(d); p.tokensMark = { session: id, line: fs.readFileSync(f, 'utf8').split('\n').length - 1 }; store(d, p); process.exit(0);
}

if (cmd === 'read') {
  const f = rest[0]; if (!f || !fs.existsSync(f)) { console.error('Use: tokens.mjs read <log.jsonl>'); process.exit(1); }
  const u = usage(f), E = readLog(f), R = E.filter(e => e.k === 'run'); console.log(`${isCodex(fs.readFileSync(f, 'utf8').split('\n')) ? 'Codex' : 'Claude Code'} log: ${k(u.fresh)} new tokens and ${k(u.reread)} re-read over ${u.turns} replies; ${R.length} commands (${R.filter(e => e.ok === false).length} failed), ${new Set(E.filter(e => e.k === 'write').map(e => e.file)).size} files written.`); process.exit(0);
}
const total = t => Object.values(t || {}).reduce((s, x) => s + x.fresh, 0);
if (cmd === 'report') {
  const d = path.resolve(rest[0] || '.'), p = load(d), t = p.tokens || {};
  if (!Object.keys(t).length) { console.log('No tokens logged for this video yet. They are logged on every hand-in (agents.mjs gate), or by hand: tokens.mjs log <project> --stage <stage>.'); process.exit(0); }
  const all = total(t);
  console.log(`${p.title}: ${k(all)} new tokens${p.seconds ? `, ${k(Math.round(all / (p.seconds / 60)))} per minute of film` : ''}\n`);
  for (const [s, x] of Object.entries(t).sort((a, b) => b[1].fresh - a[1].fresh)) console.log(`${s.padEnd(10)} ${k(x.fresh).padStart(6)} new  ${k(x.reread).padStart(6)} re-read  ${String(x.turns).padStart(4)} replies  ${Math.round(100 * x.fresh / all)}%`);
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

if (main && (o.test || cmd === 'test')) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tok-')), f = path.join(tmp, 'chat.jsonl');
  const line = (id, u) => JSON.stringify({ message: { id, usage: u } });
  fs.writeFileSync(f, [line('a', { input_tokens: 10, cache_creation_input_tokens: 100, cache_read_input_tokens: 5000, output_tokens: 50 }), line('a', { input_tokens: 10, cache_creation_input_tokens: 100, cache_read_input_tokens: 5000, output_tokens: 50 }), line('b', { input_tokens: 1, output_tokens: 9 })].join('\n'));
  const u = usage(f), ok1 = u.fresh === 170 && u.reread === 5000 && u.turns === 2;
  for (const [n, t] of [['v1', { make: { fresh: 900, reread: 90000, out: 0, turns: 10 }, script: { fresh: 100, reread: 0, out: 0, turns: 5 } }], ['v2', { make: { fresh: 1100, reread: 99000, out: 0, turns: 12 } }]]) { fs.mkdirSync(path.join(tmp, n)); fs.writeFileSync(pj(path.join(tmp, n)), JSON.stringify({ title: n, tokens: t })); }
  // the same work in a Codex log: running totals, a failed command, a patch
  const cx = path.join(tmp, 'codex.jsonl'), J = (type, payload) => JSON.stringify({ timestamp: '2026-12-20T10:00:00Z', type, payload }), tot = (i, c, out) => J('event_msg', { type: 'token_count', info: { total_token_usage: { input_tokens: i, cached_input_tokens: c, output_tokens: out } } });
  fs.writeFileSync(cx, [J('session_meta', { id: 'x' }), tot(1000, 0, 50), tot(1000, 0, 50), tot(2100, 1000, 80), J('response_item', { type: 'function_call', name: 'exec_command', call_id: 'a', arguments: '{"cmd":"node scripts/qc.mjs f.mp4"}' }), J('response_item', { type: 'function_call_output', call_id: 'a', output: 'Process exited with code 2\nbad' }), J('response_item', { type: 'custom_tool_call', name: 'apply_patch', call_id: 'b', input: '*** Begin Patch\n*** Update File: a/script.txt\n' })].join('\n'));
  const c = usage(cx), E = readLog(cx), ok3 = c.fresh === 1180 && c.reread === 1000 && c.turns === 2 && E.find(e => e.k === 'run')?.ok === false && E.find(e => e.k === 'write')?.file === 'a/script.txt'; if (!ok3) console.log('codex', c, E);
  const L = learn(tmp), ok2 = L.videos === 2 && L.heavy[0] === 'make' && /fresh chat/.test(L.tips[0] || '');
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(ok1 && ok2 && ok3 ? 'tokens.mjs: all checks pass' : `tokens.mjs: FAILED (usage ${ok1}, learn ${ok2}, codex ${ok3})`); process.exit(ok1 && ok2 && ok3 ? 0 : 1);
}

if (main) console.log(fs.readFileSync(new URL(import.meta.url), 'utf8').split('\n').filter(l => l.startsWith('//')).map(l => l.slice(3)).join('\n'));
