#!/usr/bin/env node
// The token learner: how many tokens each stage of a video used, and where the maker's tokens go across videos.
// Read from the chat's own log (Claude Code keeps one per chat), so the numbers are measured, not guessed.
//   node scripts/tokens.mjs log <project> --stage <stage> [--tokens <n>]   add the tokens used since the last log to that stage
//        (agents.mjs gate does this by itself on every hand-in; --tokens when the host has no log: the number from /cost or /usage)
//   node scripts/tokens.mjs mark <project>               a stage starts here (agents.mjs brief does this by itself)
//   node scripts/tokens.mjs report <project>              this video, stage by stage
//   node scripts/tokens.mjs why [session.jsonl] [--top 5] [--cache 5]   where this chat's tokens went: what was loaded before the first
//        word, which tools filled the chat, files read again unchanged, pauses past the cache's life, and how to cut each (log says
//        the one line that stands out by itself on every hand-in)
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
// fresh = what was newly written or read this turn (input, cache writes, output); reread = the cached conversation sent again each turn
export function usage(file, fromLine = 0) {
  const lines = fs.readFileSync(file, 'utf8').split('\n'), seen = new Set(), t = { fresh: 0, reread: 0, out: 0, turns: 0 };
  for (let i = fromLine; i < lines.length; i++) {
    if (!lines[i].includes('"usage"')) continue;
    let m; try { m = JSON.parse(lines[i]).message; } catch { continue; }
    if (!m || !m.usage || seen.has(m.id)) continue; // one reply is logged once per content block: count it once
    seen.add(m.id); const u = m.usage;
    t.fresh += (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.output_tokens || 0); t.reread += u.cache_read_input_tokens || 0; t.out += u.output_tokens || 0; t.turns++;
  }
  return { ...t, lines: lines.length };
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
  const id = process.env.CLAUDE_CODE_SESSION_ID || '', f = logFile(id);
  if (!f) { console.log(`No chat log found to read. Log it by hand from /cost or /usage: node scripts/tokens.mjs log ${rest[0] || '.'} --stage ${stage} --tokens <n>`); process.exit(0); }
  const p = load(d); if (!p.tokensMark || p.tokensMark.session !== id) { console.log(`No start mark in this chat, so nothing is counted (the chat may hold other work). Stages started with agents.mjs brief are counted by themselves.`); process.exit(0); }
  const m = p.tokensMark.line;
  const t = usage(f, m), s = add(d, stage, t, { session: id, line: t.lines - 1 });
  console.log(`${stage}: ${k(t.fresh)} new tokens and ${k(t.reread)} re-read over ${t.turns} replies (this stage so far: ${k(s.fresh)} new).`);
  try { const w = whyLine(why(f, { from: m })); if (w) console.log(w) } catch {}   // what stood out in this stage, said by itself on every hand-in
  process.exit(0);
}

if (cmd === 'mark') {
  const d = path.resolve(rest[0] || '.'), id = process.env.CLAUDE_CODE_SESSION_ID || '', f = logFile(id);
  if (!fs.existsSync(pj(d)) || !f) process.exit(0);
  const p = load(d); p.tokensMark = { session: id, line: fs.readFileSync(f, 'utf8').split('\n').length - 1 }; store(d, p); process.exit(0);
}

// why: where a chat's tokens went, read from its log. Sizes of tool results are estimates (4 characters a token); the
// rest is the log's own count. --cache: minutes the prompt cache lives (5 unless the log shows the hour-long one).
export function why(file, { from = 0, cache } = {}) {
  const lines = fs.readFileSync(file, 'utf8').split('\n'), seen = new Set(), calls = new Map(), tools = {}, results = [], reads = new Map(), finished = [], pauses = [];
  let start = 0, turns = 0, last = 0, cost = null, hour = false, pics = 0;
  for (let i = from; i < lines.length; i++) {
    const l = lines[i]; if (!l.includes('"message"') && !l.includes('totalCostUSD')) continue;
    let j; try { j = JSON.parse(l) } catch { continue }
    if (typeof j.totalCostUSD === 'number') cost = j.totalCostUSD;
    const m = j.message; if (!m) continue;
    const t = Date.parse(j.timestamp || '') || 0, blocks = Array.isArray(m.content) ? m.content : [];
    if (j.type === 'assistant') {
      if (m.usage && m.id && !seen.has(m.id)) {
        seen.add(m.id); turns++; const u = m.usage, wrote = u.cache_creation_input_tokens || 0;
        if (u.cache_creation?.ephemeral_1h_input_tokens > 0) hour = true;
        if (turns === 1) start = (u.input_tokens || 0) + wrote + (u.cache_read_input_tokens || 0);
        const life = (cache || (hour ? 60 : 5)) * 60000;
        if (last && t && t - last > life) pauses.push({ minutes: Math.round((t - last) / 60000), rewritten: wrote, at: j.timestamp });
        if (t) last = t;
      }
      for (const b of blocks) if (b.type === 'tool_use') {
        const inp = b.input || {}, arg = String(inp.file_path || inp.command || inp.pattern || inp.url || inp.prompt || inp.query || '').replace(/\s+/g, ' ').slice(0, 80);
        calls.set(b.id, { name: /^mcp__/.test(b.name) ? b.name.split('__').slice(0, 2).join('__') : b.name, arg, path: b.name === 'Read' ? String(inp.file_path || '') : '', file: b.name === 'Read' ? String(inp.file_path || '') + (inp.offset || inp.limit ? ` (lines ${inp.offset || 1} on${inp.limit ? ', ' + inp.limit : ''})` : '') : '' });
        if (/^(Edit|Write|NotebookEdit)$/.test(b.name) && inp.file_path) for (const [key, r] of reads) if (r.path === String(inp.file_path)) { if (r.times > 1) finished.push(r); reads.delete(key) }   // changed: the next read is a new read
      }
    } else for (const b of blocks) if (b.type === 'tool_result') {
      const c = calls.get(b.tool_use_id) || { name: 'unknown', arg: '', file: '', path: '' };
      const parts = Array.isArray(b.content) ? b.content : [{ type: 'text', text: String(b.content ?? '') }];
      const chars = parts.reduce((n, p) => n + (p.type === 'text' ? String(p.text || '').length : 0), 0); pics += parts.filter(p => p.type === 'image').length;
      const tok = Math.ceil(chars / 4), g = tools[c.name] ||= { name: c.name, tokens: 0, results: 0 }; g.tokens += tok; g.results++;
      results.push({ tool: c.name, arg: c.arg, tokens: tok });
      if (c.file) { const r = reads.get(c.file) || { file: c.file, path: c.path, times: 0, wasted: 0 }; r.times++; if (r.times > 1) r.wasted += tok; reads.set(c.file, r) }
    }
  }
  const done = new Map(); for (const r of [...finished, ...reads.values()]) if (r.times > 1) { const d = done.get(r.file); if (d) { d.times += r.times; d.wasted += r.wasted } else done.set(r.file, { file: r.file, times: r.times, wasted: r.wasted }) }
  return { start, turns, cost, pics, cacheMinutes: cache || (hour ? 60 : 5), tools: Object.values(tools).sort((a, b) => b.tokens - a.tokens), biggest: results.sort((a, b) => b.tokens - a.tokens).slice(0, 5),
    repeats: [...done.values()].sort((a, b) => b.wasted - a.wasted), pauses, lines: lines.length };
}
// one line for the stage's token log: only what stands out, nothing when the chat was tidy
export function whyLine(W) {
  const out = [], r = W.repeats[0], p = W.pauses.reduce((n, x) => n + x.rewritten, 0), b = W.biggest[0];
  if (r && (r.times >= 3 || r.wasted >= 2000)) out.push(`${path.basename(r.file.replace(/ \(lines .*$/, ''))} read ${r.times} times unchanged (about ${k(r.wasted)} tokens again)`);
  if (b && b.tokens >= 8000) out.push(`one ${b.tool} result of about ${k(b.tokens)} tokens`);
  if (p >= 5000) out.push(`${W.pauses.length} pause${W.pauses.length > 1 ? 's' : ''} past the cache's ${W.cacheMinutes} minutes wrote ${k(p)} tokens again`);
  return out.length ? `Where it went: ${out.join('; ')}. Details: node scripts/tokens.mjs why` : '';
}
if (cmd === 'why') {
  const a = rest[0] || '', f = /\.jsonl$/i.test(a) ? path.resolve(a) : logFile(process.env.CLAUDE_CODE_SESSION_ID || '');
  if (!f || !fs.existsSync(f)) { console.log('No chat log found to read. Name one: node scripts/tokens.mjs why <session.jsonl> (Claude Code keeps them under .claude/projects in your home folder).'); process.exit(0); }
  const W = why(f, { cache: o.cache && o.cache !== true ? +o.cache : undefined }), top = +(o.top || 5), all = W.tools.reduce((n, t) => n + t.tokens, 0);
  console.log(`${W.turns} replies read from ${path.basename(f)}.${W.cost != null ? ` Claude Code's own count of the cost: $${W.cost.toFixed(2)}.` : ''}`);
  console.log(`Before your first word: ${k(W.start)} tokens (the system text, the tool lists and every installed skill's description).`);
  if (all) { console.log(`\nWhat the tools put into the chat, about ${k(all)} tokens (estimated from the text, 4 characters a token${W.pics ? `; ${W.pics} pictures not counted` : ''}):`); for (const t of W.tools.slice(0, top + 3)) console.log(`  ${t.name.padEnd(28)} ${k(t.tokens).padStart(6)}  in ${t.results} result${t.results > 1 ? 's' : ''}  ${Math.round(100 * t.tokens / all)}%`);
    console.log('The biggest single results:'); for (const b of W.biggest.slice(0, top)) console.log(`  ${k(b.tokens).padStart(6)}  ${b.tool}  ${b.arg}`); }
  if (W.repeats.length) { console.log('\nRead again with no change in between:'); for (const r of W.repeats.slice(0, top)) console.log(`  ${r.file}  ${r.times} times, about ${k(r.wasted)} tokens again`); }
  const p = W.pauses.reduce((n, x) => n + x.rewritten, 0);
  if (W.pauses.length) console.log(`\n${W.pauses.length} pause${W.pauses.length > 1 ? 's' : ''} longer than the cache's ${W.cacheMinutes} minutes (the longest ${Math.max(...W.pauses.map(x => x.minutes))} min). The reply after each wrote the chat into the cache again: ${k(p)} tokens at ${W.cacheMinutes >= 60 ? 'twice the full price' : 'the full price and a quarter'}, where a warm cache charges a tenth.`);
  const tips = [];
  if (W.repeats.length) tips.push('Read a file once and keep a note of what mattered, or read only the lines needed (offset and limit).');
  if (W.biggest[0]?.tokens >= 8000) tips.push('Send long output to a file and read its end; ask a script for its summary, not its whole list.');
  if (p >= 5000) tips.push(`After a pause past ${W.cacheMinutes} minutes, start the next stage in a fresh chat (agents.mjs brief <stage>) instead of waking a long one; the status line shows when the cache goes cold (hud.mjs setup).`);
  if (W.start >= 40000) tips.push('Much is loaded before the first word: node scripts/upkeep.mjs skills lists the heavy skills never used.');
  console.log(tips.length ? '\nTo cut it:\n' + tips.map(t => '- ' + t).join('\n') : '\nNothing stands out: no repeat reads, no huge result, no cold-cache pause.');
  process.exit(0);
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

if (o.test) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tok-')), f = path.join(tmp, 'chat.jsonl');
  const line = (id, u) => JSON.stringify({ message: { id, usage: u } });
  fs.writeFileSync(f, [line('a', { input_tokens: 10, cache_creation_input_tokens: 100, cache_read_input_tokens: 5000, output_tokens: 50 }), line('a', { input_tokens: 10, cache_creation_input_tokens: 100, cache_read_input_tokens: 5000, output_tokens: 50 }), line('b', { input_tokens: 1, output_tokens: 9 })].join('\n'));
  const u = usage(f), ok1 = u.fresh === 170 && u.reread === 5000 && u.turns === 2;
  for (const [n, t] of [['v1', { make: { fresh: 900, reread: 90000, out: 0, turns: 10 }, script: { fresh: 100, reread: 0, out: 0, turns: 5 } }], ['v2', { make: { fresh: 1100, reread: 99000, out: 0, turns: 12 } }]]) { fs.mkdirSync(path.join(tmp, n)); fs.writeFileSync(pj(path.join(tmp, n)), JSON.stringify({ title: n, tokens: t })); }
  const L = learn(tmp), ok2 = L.videos === 2 && L.heavy[0] === 'make' && /fresh chat/.test(L.tips[0] || '');
  // why: what filled the chat, files read again unchanged, pauses past the cache life (a planted case of each; a tidy chat stays quiet)
  const at = m => new Date(Date.UTC(2026, 0, 5, 10, m)).toISOString(), big = 'x'.repeat(40000), doc = 'y'.repeat(2000);
  const A = (id, min, u, blocks = []) => JSON.stringify({ type: 'assistant', timestamp: at(min), message: { id, usage: u, content: blocks } });
  const use = (id, name, input) => ({ type: 'tool_use', id, name, input }), res = (id, text, min) => JSON.stringify({ type: 'user', timestamp: at(min), message: { content: [{ type: 'tool_result', tool_use_id: id, content: [{ type: 'text', text }] }] } });
  const g = path.join(tmp, 'why.jsonl');
  fs.writeFileSync(g, [
    A('m1', 0, { input_tokens: 5, cache_creation_input_tokens: 30000, cache_read_input_tokens: 0, output_tokens: 20 }, [use('t1', 'Read', { file_path: 'guides/a.md' })]), res('t1', doc, 0),
    A('m2', 1, { input_tokens: 5, cache_creation_input_tokens: 600, cache_read_input_tokens: 30000, output_tokens: 20 }, [use('t2', 'Read', { file_path: 'guides/a.md' })]), res('t2', doc, 1),
    A('m3', 2, { input_tokens: 5, cache_creation_input_tokens: 600, cache_read_input_tokens: 30600, output_tokens: 20 }, [use('t3', 'Bash', { command: 'ffprobe -show_frames film.mp4' })]), res('t3', big, 2),
    A('m3', 2, { input_tokens: 5, cache_creation_input_tokens: 600, cache_read_input_tokens: 30600, output_tokens: 20 }, [use('t4', 'Edit', { file_path: 'guides/b.md' })]), res('t4', 'ok', 2),
    A('m4', 3, { input_tokens: 5, cache_creation_input_tokens: 10000, cache_read_input_tokens: 31200, output_tokens: 20 }, [use('t5', 'Read', { file_path: 'guides/a.md' }), use('t6', 'Read', { file_path: 'guides/b.md' })]), res('t5', doc, 3), res('t6', doc, 3),
    A('m5', 30, { input_tokens: 5, cache_creation_input_tokens: 52000, cache_read_input_tokens: 0, output_tokens: 20, cache_creation: { ephemeral_5m_input_tokens: 52000 } }, [use('t7', 'Edit', { file_path: 'guides/a.md' })]), res('t7', 'ok', 30),
    A('m6', 31, { input_tokens: 5, cache_creation_input_tokens: 300, cache_read_input_tokens: 52000, output_tokens: 20 }, [use('t8', 'Read', { file_path: 'guides/a.md' })]), res('t8', doc, 31),
    'not json', JSON.stringify({ type: 'cost-state', totalCostUSD: 1.25 }),
  ].join('\n'));
  const W = why(g), ok3 = W.start === 30005 && W.tools[0].name === 'Bash' && W.tools[0].tokens === 10000 && W.biggest[0].arg.startsWith('ffprobe')
    && W.repeats.length === 1 && W.repeats[0].file === 'guides/a.md' && W.repeats[0].times === 3 && W.repeats[0].wasted === 1000   // the read after the edit is a new read
    && W.pauses.length === 1 && W.pauses[0].minutes === 27 && W.pauses[0].rewritten === 52000 && W.cost === 1.25 && W.turns === 6;
  const tidy = path.join(tmp, 'tidy.jsonl'); fs.writeFileSync(tidy, [A('n1', 0, { input_tokens: 5, cache_creation_input_tokens: 900, output_tokens: 20 }, [use('u1', 'Read', { file_path: 'a.md' })]), res('u1', 'short', 0), A('n2', 1, { input_tokens: 5, cache_read_input_tokens: 900, output_tokens: 20 })].join('\n'));
  const W2 = why(tidy), ok4 = !W2.repeats.length && !W2.pauses.length && whyLine(W2) === '' && /read 3 times/.test(whyLine(W)) && /pause/.test(whyLine(W));
  const { cacheNote } = await import('./hud.mjs'), ok5 = /cache warm to \d\d:\d\d/.test(cacheNote(g, Date.parse(at(33)))) && /cache cold/.test(cacheNote(g, Date.parse(at(45)))) && cacheNote(path.join(tmp, 'none.jsonl'), Date.now()) === '';
  fs.rmSync(tmp, { recursive: true, force: true });
  const ok = ok1 && ok2 && ok3 && ok4 && ok5;
  console.log(ok ? 'tokens.mjs: all checks pass' : `tokens.mjs: FAILED (usage ${ok1}, learn ${ok2}, why ${ok3}, quiet when tidy ${ok4}, cache note ${ok5})`); process.exit(ok ? 0 : 1);
}

console.log(fs.readFileSync(new URL(import.meta.url), 'utf8').split('\n').filter(l => l.startsWith('//')).map(l => l.slice(3)).join('\n'));
