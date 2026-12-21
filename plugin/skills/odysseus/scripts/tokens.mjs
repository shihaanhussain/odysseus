#!/usr/bin/env node
// The token learner: how many tokens each stage of a video used, and where the maker's tokens go across videos.
// Read from the chat's own log (Claude Code keeps one per chat), so the numbers are measured, not guessed.
//   node scripts/tokens.mjs log <project> --stage <stage> [--tokens <n> [--model <name>]] [--session <id>]
//        adds the tokens used since the last log to that stage. agents.mjs gate does it at every hand-in, yes and send-back, and
//        watchdog.mjs verdict at every review. The chat's helpers are read too (its subagent logs): a watchdog or critic helper goes
//        on its own row (watchdog-<stage>, critic-<stage>), any other helper on the stage's row. Every row is split by model.
//        --tokens when the host has no log (the number from /cost or /usage, or what another tool said it used);
//        --session counts another chat whole, once (critic.mjs run does this for the model it ran).
//   node scripts/tokens.mjs mark <project> [--keep]      a stage starts here (agents.mjs brief does this by itself; --keep leaves
//        this chat's place where it is when it has one: a review started in the chat that made the stage)
//   node scripts/tokens.mjs report <project>              this video, stage by stage, the reviews in all, and by model
//   node scripts/tokens.mjs chat [--session <id>]         one whole chat with its helpers, by model: run it before and after a
//        change (a token-saving skill, a shorter brief) on the same job, and the saving is measured, not guessed
//   node scripts/tokens.mjs learn [--in <folder of videos>]   across videos: the usual cost per stage, the heavy stages, and how to cut them
//   node scripts/tokens.mjs tips <project>                 one line for a new video: what the last ones cost and what to do about it
//   node scripts/tokens.mjs --test
import './oops.js'; // plain-English errors
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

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
const ZERO = () => ({ fresh: 0, reread: 0, out: 0, turns: 0 }), KEYS = ['fresh', 'reread', 'out', 'turns'];
const plus = (a, b) => { for (const x of KEYS) a[x] = (a[x] || 0) + (b[x] || 0); for (const [m, u] of Object.entries(b.models || {})) { a.models = a.models || {}; plus(a.models[m] ||= ZERO(), u); } return a; };
// A log is read line by line in pieces, never whole: a long chat's log is bigger than the longest string Node can hold, and the
// meter then read nothing at all (found on a real 600 MB chat log). fn(line, number) for every line from fromLine on; false stops.
// Returns the number of lines, counted as text.split('\n') would.
export function eachLine(file, fromLine, fn, piece = 1 << 22) {
  const fd = fs.openSync(file, 'r'), buf = Buffer.alloc(piece); let rest = Buffer.alloc(0), n = 0, r, go = true;
  try {
    while ((r = fs.readSync(fd, buf, 0, piece, null)) > 0) {
      const chunk = rest.length ? Buffer.concat([rest, buf.subarray(0, r)]) : buf.subarray(0, r); let from = 0, i;
      while ((i = chunk.indexOf(10, from)) >= 0) { if (go && n >= fromLine && fn(chunk.toString('utf8', from, i), n) === false) go = false; n++; from = i + 1; }
      rest = Buffer.from(chunk.subarray(from));
    }
    if (go && n >= fromLine) fn(rest.toString('utf8'), n);
  } finally { fs.closeSync(fd); }
  return n + 1;
}
export const lineCount = (file, piece) => eachLine(file, Infinity, () => {}, piece);
// fresh = what was newly written or read this turn (input, cache writes, output); reread = the cached conversation sent again each turn
export function usage(file, fromLine = 0, piece) {
  const seen = new Set(), t = { ...ZERO(), models: {} };
  const lines = eachLine(file, fromLine, l => {
    if (!l.includes('"usage"')) return;
    let m; try { m = JSON.parse(l).message; } catch { return; }
    if (!m || !m.usage || seen.has(m.id)) return; // one reply is logged once per content block: count it once
    seen.add(m.id); const u = m.usage;
    const one = { fresh: (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.output_tokens || 0), reread: u.cache_read_input_tokens || 0, out: u.output_tokens || 0, turns: 1 };
    if (!one.fresh && !one.reread) return; // a line the host wrote itself (no model ran)
    plus(t, one); plus(t.models[m.model || 'model not named'] ||= ZERO(), one);
  }, piece);
  return { ...t, lines };
}
// The chat's helpers keep their own logs beside it (<chat id>/subagents/agent-*.jsonl, with a .meta.json naming the agent). The meter
// read the main chat only, so a watchdog or critic run as a helper cost nothing on paper (audit fault F12).
// who: 'watchdog' or 'critic' when the helper is that reviewer (its agent name or description, else what it was first told to do), else ''.
const firstAsk = f => { let ask = ''; eachLine(f, 0, (l, n) => { if (n >= 40) return false; let j; try { j = JSON.parse(l); } catch { return; } const c = j?.message?.role === 'user' ? j.message.content : null; if (c) { ask = typeof c === 'string' ? c : c.map(x => x.text || '').join(' '); return false; } }); return ask; };
export function helpers(file) {
  const dir = path.join(file.replace(/\.jsonl$/, ''), 'subagents'); if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter(n => /^agent-.*\.jsonl$/.test(n)).sort().map(n => {
    const f = path.join(dir, n); let meta = ''; try { const m = JSON.parse(fs.readFileSync(f.replace(/\.jsonl$/, '.meta.json'), 'utf8')); meta = `${m.agentType || ''} ${m.description || ''}`; } catch {}
    const ask = /watchdog|critic/i.test(meta) ? '' : firstAsk(f);
    const who = /watchdog/i.test(meta) ? 'watchdog' : /critic/i.test(meta) ? 'critic' : /brief watchdog\b|\(watchdog\), reviewing|watchdog\.mjs (review|verdict)/i.test(ask) ? 'watchdog' : /brief critic\b|\(critic\), reviewing|critic\.mjs (brief|run|read)/i.test(ask) ? 'critic' : '';
    return { name: n, file: f, who };
  });
}
// this chat's place in its logs, per chat: two chats on one video (the maker's and a reviewer's) each keep their own
const placeOf = (p, id) => (p.tokensMarks || {})[id] || (p.tokensMark && p.tokensMark.session === id ? { line: p.tokensMark.line, old: true } : null);
const here = f => ({ line: lineCount(f) - 1, subs: Object.fromEntries(helpers(f).map(h => [h.name, lineCount(h.file) - 1])) });
// what the chat and its helpers used since that place: { rows: { <row>: totals }, place: the new place }
export function since(f, at, stage) {
  const base = stage.replace(/^(watchdog|critic)-/, ''), rows = {}, main = usage(f, at.line), place = { line: main.lines - 1, subs: {} };
  plus(rows[stage] = ZERO(), main);
  for (const h of helpers(f)) {
    // a place saved by an older version did not note the helpers: they are counted from now on, never twice
    const u = usage(h.file, at.old ? Infinity : (at.subs || {})[h.name] || 0); place.subs[h.name] = u.lines - 1;
    plus(rows[h.who ? `${h.who}-${base}` : stage] ||= ZERO(), u);
  }
  return { rows, place };
}
function add(d, rows, id, place) {
  const p = load(d); p.tokens = p.tokens || {};
  for (const [s, t] of Object.entries(rows)) if (t.turns || p.tokens[s] || s === Object.keys(rows)[0]) p.tokens[s] = plus(p.tokens[s] || ZERO(), t);
  if (id) { p.tokensMarks = { ...(p.tokensMarks || {}), [id]: place }; if (p.tokensMark && p.tokensMark.session === id) delete p.tokensMark; }
  store(d, p); return p.tokens;
}
const said = (rows, T) => Object.entries(rows).filter(([, t], i) => !i || t.turns).map(([s, t]) => `${s}: ${k(t.fresh)} new tokens and ${k(t.reread)} re-read over ${t.turns} replies (so far: ${k(T[s].fresh)} new)`).join('\n');

if (cmd === 'log') {
  const d = path.resolve(rest[0] || '.'), stage = o.stage && o.stage !== true ? String(o.stage) : 'other';
  if (!fs.existsSync(pj(d))) { console.error(`No project.json in ${d}.`); process.exit(1); }
  if (o.tokens && o.tokens !== true) { const n = +String(o.tokens).replace(/[,_]/g, ''), one = { fresh: n, turns: 1 }; add(d, { [stage]: { ...one, models: { [o.model && o.model !== true ? String(o.model) : 'logged by hand']: one } } }); console.log(`${stage}: ${k(n)} tokens logged by hand.`); process.exit(0); }
  if (o.session && o.session !== true) { // another chat, counted whole and once: a review run through a second model
    const id = String(o.session), f = logFile(id); if (!f) { console.log(`No log found for chat ${id}: nothing counted.`); process.exit(0); }
    const r = since(f, placeOf(load(d), id) || { line: 0 }, stage), T = add(d, r.rows, id, r.place); console.log(said(r.rows, T)); process.exit(0);
  }
  const id = process.env.CLAUDE_CODE_SESSION_ID || '', f = logFile(id);
  if (!f) { console.log(`No chat log found to read. Log it by hand from /cost or /usage: node scripts/tokens.mjs log ${rest[0] || '.'} --stage ${stage} --tokens <n>`); process.exit(0); }
  const p = load(d), at = placeOf(p, id); if (!at) { console.log(`No start mark in this chat, so nothing is counted (the chat may hold other work). Stages started with agents.mjs brief are counted by themselves.`); process.exit(0); }
  const r = since(f, at, stage), T = add(d, r.rows, id, r.place);
  console.log(said(r.rows, T)); process.exit(0);
}

if (cmd === 'mark') {
  const d = path.resolve(rest[0] || '.'), id = process.env.CLAUDE_CODE_SESSION_ID || '', f = logFile(id);
  if (!fs.existsSync(pj(d)) || !f) process.exit(0);
  const p = load(d); if (o.keep && placeOf(p, id)) process.exit(0);
  p.tokensMarks = { ...(p.tokensMarks || {}), [id]: here(f) }; if (p.tokensMark && p.tokensMark.session === id) delete p.tokensMark; store(d, p); process.exit(0);
}

const total = t => Object.values(t || {}).reduce((s, x) => s + x.fresh, 0), REVIEW = /^(watchdog|critic)-/;
const byModel = rows => Object.entries(rows.reduce((a, x) => plus(a, { models: x.models || {} }), ZERO()).models || {}).sort((a, b) => b[1].fresh - a[1].fresh);
if (cmd === 'report') {
  const d = path.resolve(rest[0] || '.'), p = load(d), t = p.tokens || {};
  if (!Object.keys(t).length) { console.log('No tokens logged for this video yet. They are logged on every hand-in (agents.mjs gate), or by hand: tokens.mjs log <project> --stage <stage>.'); process.exit(0); }
  const all = total(t);
  console.log(`${p.title}: ${k(all)} new tokens${p.seconds ? `, ${k(Math.round(all / (p.seconds / 60)))} per minute of film` : ''}\n`);
  for (const [s, x] of Object.entries(t).sort((a, b) => b[1].fresh - a[1].fresh)) console.log(`${s.padEnd(16)} ${k(x.fresh).padStart(6)} new  ${k(x.reread).padStart(6)} re-read  ${String(x.turns).padStart(4)} replies  ${Math.round(100 * x.fresh / all)}%`);
  const rev = Object.entries(t).filter(([s]) => REVIEW.test(s)).reduce((n, [, x]) => n + x.fresh, 0), by = byModel(Object.values(t));
  console.log(`\nReviews (watchdog and critic): ${k(rev)} new, ${Math.round(100 * rev / all)}% of the video${rev ? '' : ' (none logged: a review is counted at watchdog.mjs verdict, or when it ran as a helper of a chat that logged)'}`);
  if (by.length) console.log('By model: ' + by.map(([m, x]) => `${m} ${k(x.fresh)} new, ${k(x.reread)} re-read`).join('; ') + (by.reduce((n, [, x]) => n + x.fresh, 0) < all ? '; the rest was logged before models were noted' : ''));
  process.exit(0);
}
if (cmd === 'chat') {
  const id = o.session && o.session !== true ? String(o.session) : process.env.CLAUDE_CODE_SESSION_ID || '', f = logFile(id);
  if (!f) { console.log(id ? `No log found for chat ${id}.` : 'No chat to read here: name one with --session <id>.'); process.exit(0); }
  const hs = helpers(f), all = plus(plus(ZERO(), usage(f)), hs.reduce((a, h) => plus(a, usage(h.file)), ZERO())), rv = hs.filter(h => h.who).reduce((a, h) => plus(a, usage(h.file)), ZERO());
  console.log(`Chat ${id}: ${k(all.fresh)} new tokens, ${k(all.reread)} re-read, ${all.turns} replies, ${hs.length} helpers (${k(all.fresh - usage(f).fresh)} new in them; watchdog and critic helpers ${k(rv.fresh)})`);
  for (const [m, x] of byModel([all])) console.log(`${m.padEnd(28)} ${String(x.fresh).padStart(10)} new  ${String(x.reread).padStart(11)} re-read  ${String(x.turns).padStart(5)} replies`);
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
    if (REVIEW.test(s)) { if (all && u.fresh > all / 3) tips.push(`${s}: the review costs a third of the video; give the reviewer the stage's short checklist and the files to open, not whole guides`); continue; }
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
  const { spawnSync } = await import('node:child_process'), { fileURLToPath } = await import('node:url');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tok-')), f = path.join(tmp, 'chat.jsonl'), fails = [], ok = (c, t) => { if (!c) fails.push(t); };
  const line = (id, u, model) => JSON.stringify({ message: { id, model, usage: u } });
  fs.writeFileSync(f, [line('a', { input_tokens: 10, cache_creation_input_tokens: 100, cache_read_input_tokens: 5000, output_tokens: 50 }), line('a', { input_tokens: 10, cache_creation_input_tokens: 100, cache_read_input_tokens: 5000, output_tokens: 50 }), line('b', { input_tokens: 1, output_tokens: 9 })].join('\n'));
  const u = usage(f); ok(u.fresh === 170 && u.reread === 5000 && u.turns === 2, 'one reply logged twice is counted once');
  // a long chat's log is bigger than the longest string Node can hold (this one was 600 MB): it is read in pieces, never whole.
  // Here the pieces are 64 bytes, so every line, and a letter of several bytes, is cut across two of them.
  { const big = path.join(tmp, 'big.jsonl'); fs.writeFileSync(big, [JSON.stringify({ note: 'é'.repeat(90) }), line('p', { input_tokens: 3, output_tokens: 4 }, 'modèle-é'), '', line('q', { input_tokens: 5, output_tokens: 0 }, 'modèle-é')].join('\n') + '\n');
    const whole = usage(big), cut = usage(big, 0, 64), late = usage(big, 2, 64);
    ok(cut.fresh === 12 && cut.lines === 5 && cut.models['modèle-é'].turns === 2 && JSON.stringify(cut) === JSON.stringify(whole), 'a log read in small pieces counts the same: ' + JSON.stringify(cut));
    ok(late.fresh === 5 && late.lines === 5 && lineCount(big, 64) === 5, 'and from a line on, with the same line count: ' + JSON.stringify(late)); }
  for (const [n, t] of [['v1', { make: { fresh: 900, reread: 90000, out: 0, turns: 10 }, script: { fresh: 100, reread: 0, out: 0, turns: 5 } }], ['v2', { make: { fresh: 1100, reread: 99000, out: 0, turns: 12 } }]]) { fs.mkdirSync(path.join(tmp, n)); fs.writeFileSync(pj(path.join(tmp, n)), JSON.stringify({ title: n, tokens: t })); }
  const L = learn(tmp); ok(L.videos === 2 && L.heavy[0] === 'make' && /fresh chat/.test(L.tips[0] || ''), 'learn finds the heavy stage');
  // a fixture run (audit fault F12): a chat with a watchdog, a critic and a plain helper as subagents, on two models.
  // Before the fix the meter read the main chat only: the reviews cost nothing on paper.
  const cfg = path.join(tmp, 'cfg'), sid = 'sess-1', chats = path.join(cfg, 'projects', 'D--films'), subs = path.join(chats, sid, 'subagents'), d = path.join(tmp, 'film'), main = path.join(chats, sid + '.jsonl');
  fs.mkdirSync(subs, { recursive: true }); fs.mkdirSync(d); fs.writeFileSync(pj(d), JSON.stringify({ title: 'film', seconds: 60 }));
  const env = { ...process.env, CLAUDE_CONFIG_DIR: cfg, CLAUDE_CODE_SESSION_ID: sid }, me = fileURLToPath(import.meta.url);
  const run = (a, e = env) => spawnSync(process.execPath, [me, ...a], { encoding: 'utf8', env: e }), rows = () => load(d).tokens || {};
  const sub = (name, meta, prompt, ls) => { fs.writeFileSync(path.join(subs, name + '.jsonl'), [JSON.stringify({ type: 'user', message: { role: 'user', content: prompt } }), ...ls].join('\n') + '\n'); if (meta) fs.writeFileSync(path.join(subs, name + '.meta.json'), JSON.stringify(meta)); };
  fs.writeFileSync(main, line('old', { input_tokens: 999, output_tokens: 1 }, 'claude-opus') + '\n');
  sub('agent-before', { agentType: 'style-watchdog' }, 'review', [line('w0', { input_tokens: 7000, output_tokens: 0 }, 'claude-haiku')]); // done before this stage started: not this stage's cost
  run(['mark', d]);
  fs.appendFileSync(main, [line('m1', { input_tokens: 100, cache_read_input_tokens: 4000, output_tokens: 20 }, 'claude-opus'), line('m1', { input_tokens: 100, cache_read_input_tokens: 4000, output_tokens: 20 }, 'claude-opus'), line('m2', { input_tokens: 30, output_tokens: 0 }, 'claude-opus')].join('\n') + '\n');
  sub('agent-w', { agentType: 'style-watchdog', description: 'review the edit' }, 'go', [line('w1', { input_tokens: 2000, output_tokens: 500 }, 'claude-opus'), line('w2', { input_tokens: 300, output_tokens: 0 }, 'claude-opus')]);
  sub('agent-c', null, 'Run node scripts/agents.mjs brief critic edit . and do what it says', [line('c1', { input_tokens: 700, output_tokens: 100 }, 'claude-haiku')]); // no meta file: known by its first prompt
  sub('agent-g', { agentType: 'general-purpose', description: 'cut the b-roll' }, 'The watchdog reviews this later. Cut the b-roll.', [line('g1', { input_tokens: 40, output_tokens: 10 }, 'claude-haiku')]); // a stage helper that only mentions the watchdog
  const r1 = run(['log', d, '--stage', 'edit']), t1 = rows();
  ok(t1.edit && t1.edit.fresh === 200, 'the stage has the main chat and its own helper: ' + JSON.stringify(t1.edit));
  ok(t1['watchdog-edit'] && t1['watchdog-edit'].fresh === 2800 && t1['watchdog-edit'].turns === 2, 'the watchdog subagent is counted, on its own row: ' + JSON.stringify(t1['watchdog-edit']));
  ok(t1['critic-edit'] && t1['critic-edit'].fresh === 800, 'the critic subagent is counted, on its own row: ' + JSON.stringify(t1['critic-edit']));
  ok(t1.edit && t1.edit.models && t1.edit.models['claude-opus'].fresh === 150 && t1.edit.models['claude-haiku'].fresh === 50 && t1['critic-edit'].models['claude-haiku'].fresh === 800, 'each row is split by model');
  ok(/watchdog-edit/.test(r1.stdout) && /critic-edit/.test(r1.stdout), 'log says what the reviews cost: ' + r1.stdout.trim());
  run(['log', d, '--stage', 'edit']); ok(rows()['watchdog-edit'].fresh === 2800 && rows().edit.fresh === 200, 'logging twice counts nothing twice');
  fs.appendFileSync(path.join(subs, 'agent-w.jsonl'), line('w3', { input_tokens: 11, output_tokens: 0 }, 'claude-opus') + '\n');
  run(['log', d, '--stage', 'watchdog-edit']); ok(rows()['watchdog-edit'].fresh === 2811, 'a helper that went on working is counted from where it stopped');
  // another chat (the watchdog in a fresh chat) marks and logs without wiping this chat's place
  const sid2 = 'sess-2', e2 = { ...env, CLAUDE_CODE_SESSION_ID: sid2 }; fs.writeFileSync(path.join(chats, sid2 + '.jsonl'), line('x0', { input_tokens: 5, output_tokens: 0 }, 'claude-sonnet') + '\n');
  run(['mark', d], e2); fs.appendFileSync(path.join(chats, sid2 + '.jsonl'), line('x1', { input_tokens: 600, output_tokens: 0 }, 'claude-sonnet') + '\n');
  fs.appendFileSync(main, line('m3', { input_tokens: 9, output_tokens: 0 }, 'claude-opus') + '\n');
  run(['log', d, '--stage', 'watchdog-edit'], e2); run(['log', d, '--stage', 'edit']);
  ok(rows()['watchdog-edit'].fresh === 3411 && rows().edit.fresh === 209, 'two chats on one video each keep their own place: ' + JSON.stringify([rows()['watchdog-edit'].fresh, rows().edit.fresh]));
  run(['mark', d, '--keep']); fs.appendFileSync(main, line('m4', { input_tokens: 4, output_tokens: 0 }, 'claude-opus') + '\n'); run(['mark', d, '--keep']); run(['log', d, '--stage', 'watchdog-edit']);
  ok(rows()['watchdog-edit'].fresh === 3415, 'mark --keep never skips what the chat did since its last log');
  // a review run through another model: a whole other chat, counted once (critic.mjs run --with claude), or a number said by the tool (codex)
  fs.writeFileSync(path.join(chats, 'crit-9.jsonl'), line('k1', { input_tokens: 1200, output_tokens: 300 }, 'claude-sonnet') + '\n');
  run(['log', d, '--stage', 'critic-edit', '--session', 'crit-9']); run(['log', d, '--stage', 'critic-edit', '--session', 'crit-9']); run(['log', d, '--stage', 'critic-edit', '--tokens', '2,000', '--model', 'codex']);
  ok(rows()['critic-edit'].fresh === 800 + 1500 + 2000 && rows()['critic-edit'].models.codex.fresh === 2000, 'a second model\'s review is counted once: ' + JSON.stringify(rows()['critic-edit']));
  const rep = run(['report', d]).stdout; ok(/watchdog-edit/.test(rep) && /Reviews \(watchdog and critic\): 8k/.test(rep) && /claude-opus/.test(rep) && /codex/.test(rep), 'the report shows the reviews and the models:\n' + rep);
  const chat = run(['chat']).stdout; ok(/sess-1/.test(chat) && /4 helpers/.test(chat) && /claude-haiku/.test(chat), 'chat measures one whole chat with its helpers:\n' + chat);
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(fails.length ? 'tokens.mjs: FAILED\n- ' + fails.join('\n- ') : 'tokens.mjs: all checks pass'); process.exit(fails.length ? 1 : 0);
}

console.log(fs.readFileSync(new URL(import.meta.url), 'utf8').split('\n').filter(l => l.startsWith('//')).map(l => l.slice(3)).join('\n'));
