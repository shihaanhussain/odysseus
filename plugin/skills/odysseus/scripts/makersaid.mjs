#!/usr/bin/env node
// The maker's own words (F8): a yes, a forced pass or a hand mark counts only when it quotes words the maker really typed.
// The plugin's UserPromptSubmit hook logs every message the maker types to the prompt log (<brain>/prompts.jsonl), each line
// chained to the one before by a hash, so an edited or deleted line breaks the chain and nothing after it counts. The guard
// (PreToolUse, --guard) refuses any tool call that writes the log or the critic's run record. Every approval then takes
// --maker-said "<their words>", and the words must be in a message logged after the thing was shown to them.
//   node scripts/makersaid.mjs --hook                 (UserPromptSubmit) logs the maker's message; prints nothing
//   node scripts/makersaid.mjs --guard                (PreToolUse) refuses a hand-written prompt log or critic record
//   node scripts/makersaid.mjs check "<words>" [--since <ms>]   is it there? exit 2 when not
//   node scripts/makersaid.mjs tail [n]               the last n messages logged (default 5), for the maker to see
// A maker at a terminal (stdin is a TTY) can also type the yes when the script asks; it is logged the same way.
// Messages a host injects for other chats or tools (they start with a <tag>) are not the maker's and are not logged.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const brain = () => process.env.ODYSSEUS_BRAIN || path.join(os.homedir(), '.odysseus');
export const LOG = () => path.join(brain(), 'prompts.jsonl');
export const RUNS = () => path.join(brain(), 'critic-runs.jsonl');
const PROTECTED = ['prompts.jsonl', 'critic-runs.jsonl'];
const hash = s => crypto.createHash('sha256').update(s).digest('hex');
export const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');

// an append-only ledger: each row carries h = sha256(previous h + the row without h); the first break ends what counts
export function append(file, row) {
  const { rows } = ledger(file), prev = rows.length ? rows[rows.length - 1].h : '';
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const body = JSON.stringify(row); fs.appendFileSync(file, JSON.stringify({ ...row, h: hash(prev + body) }) + '\n');
}
export function ledger(file) {
  let lines = []; try { lines = fs.readFileSync(file, 'utf8').split('\n').filter(Boolean); } catch { return { rows: [], broken: null }; }
  const rows = []; let prev = '';
  for (let i = 0; i < lines.length; i++) {
    let r; try { r = JSON.parse(lines[i]); } catch { return { rows, broken: i + 1 }; }
    const { h, ...rest } = r; if (h !== hash(prev + JSON.stringify(rest))) return { rows, broken: i + 1 };
    rows.push(r); prev = h;
  }
  return { rows, broken: null };
}

export const norm = s => String(s || '').toLowerCase().replace(/[“”"'‘’`]/g, '').replace(/\s+/g, ' ').trim();
const injected = t => /^\s*<[a-z][\w-]*[\s>]/i.test(t); // a <task-notification>, <side-sessions-event> and the like: not typed by the maker

// is the quote in a message the maker typed after `since`?
export function find(quote, { since = 0 } = {}) {
  const q = norm(quote);
  if (q.replace(/[^a-z0-9]/g, '').length < 2) return { why: 'the quote is empty: give the maker\'s own words, as they typed them' };
  const { rows, broken } = ledger(LOG());
  if (!rows.length && !broken) return { why: `no message from the maker is logged (${LOG()}). The prompt log hook is not running in this host: ask the maker to run this command themselves in a terminal, where it asks them to type their yes` };
  const hit = [...rows].reverse().find(r => r.ms >= since && norm(r.text).includes(q));
  if (hit) return { row: hit };
  const older = rows.some(r => norm(r.text).includes(q));
  return { why: (older ? `"${quote}" was said before this was shown to the maker, so it is not their yes to it` : `"${quote}" is not in anything the maker typed`) + (broken ? ` (the prompt log was edited at line ${broken}; nothing from there on counts)` : '') + ': show it to them and quote their answer' };
}

// the yes a gate needs: --maker-said "<words>" found in the log, or typed at a terminal. Exits 2 when there is none.
export function needYes(said, what, { since = 0 } = {}) {
  if ((!said || said === true) && process.stdin.isTTY) {
    process.stdout.write(`${what}\nType your yes in your own words (or nothing to stop): `);
    const b = Buffer.alloc(2048); let n = 0; try { n = fs.readSync(0, b, 0, b.length, null); } catch {}
    const t = b.slice(0, n).toString('utf8').trim(); if (!t) { console.error('Stopped: no yes.'); process.exit(2); }
    append(LOG(), { at: new Date().toISOString(), ms: Date.now(), via: 'terminal', text: t }); said = t;
  }
  if (!said || said === true) { console.error(`${what}\nThis needs the maker's own yes: show it to them, then quote what they typed: --maker-said "<their words>". The words are checked against the prompt log; an agent's own words are refused.`); process.exit(2); }
  const r = find(said, { since });
  if (!r.row) { console.error(`Refused: ${r.why}.`); process.exit(2); }
  return { said: String(said), at: r.row.at, message: r.row.text.slice(0, 300) };
}

const stdin = () => { try { return JSON.parse(fs.readFileSync(0, 'utf8') || '{}'); } catch { return {}; } };
if (process.argv[1] && ((a, b) => { try { return fs.realpathSync(path.resolve(a)) === fs.realpathSync(b) } catch { return path.resolve(a) === b } })(process.argv[1], fileURLToPath(import.meta.url))) {
  const [cmd, ...a] = process.argv.slice(2);
  if (cmd === '--hook') {
    const i = stdin(), t = String(i.prompt || '');
    if (t.trim() && !injected(t)) try { append(LOG(), { at: new Date().toISOString(), ms: Date.now(), session: i.session_id || '', text: t.slice(0, 4000) }); } catch {}
    process.exit(0); // prints nothing: whatever a UserPromptSubmit hook prints goes into the chat
  }
  if (cmd === '--guard') {
    const i = stdin(), n = String(i.tool_name || ''), inp = i.tool_input || {};
    const target = /^(Write|Edit|MultiEdit|NotebookEdit)$/.test(n) ? String(inp.file_path || inp.notebook_path || '') : /^(Bash|PowerShell)$/.test(n) ? String(inp.command || '') : '';
    const hit = PROTECTED.find(f => target.toLowerCase().includes(f));
    if (hit) console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: `Odysseus: ${hit} is written only by its hook or by critic.mjs run. The maker's yes is what they type in the chat; quote it with --maker-said.` } }));
    process.exit(0);
  }
  if (cmd === 'check') {
    const i = a.indexOf('--since'), r = find(a[0], { since: i < 0 ? 0 : +a[i + 1] || 0 });
    if (r.row) { console.log(`Found in the maker's message of ${r.row.at}: "${r.row.text.slice(0, 200)}"`); process.exit(0); }
    console.error(r.why); process.exit(2);
  }
  if (cmd === 'tail') {
    const { rows, broken } = ledger(LOG());
    for (const r of rows.slice(-(+a[0] || 5))) console.log(`${r.at}  ${r.text.replace(/\s+/g, ' ').slice(0, 160)}`);
    if (!rows.length) console.log('Nothing logged yet.'); if (broken) console.log(`The log was edited at line ${broken}: nothing from there on counts.`);
    process.exit(0);
  }
  console.log('node scripts/makersaid.mjs --hook | --guard | check "<words>" [--since <ms>] | tail [n]'); process.exit(1);
}
