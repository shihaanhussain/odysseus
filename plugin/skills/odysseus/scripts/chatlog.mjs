// Where a chat's log is, and its lines, for the meter (tokens.mjs) and the paid-call audit (spend.mjs): numbers and tool calls only.
// What the maker said is read in one place, makersaid.mjs, and nowhere else.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { StringDecoder } from 'node:string_decoder';

// the chat's log: ~/.claude/projects/<folder>/<session id>.jsonl (CLAUDE_CONFIG_DIR moves it)
export function logFile(id) {
  if (!/^[\w-]+$/.test(String(id || ''))) return ''; // an id, never a path
  const cx = path.join(process.env.CODEX_HOME || path.join(os.homedir(), '.codex'), 'sessions'); if (process.env.CODEX_THREAD_ID === id && fs.existsSync(cx)) { const f = fs.readdirSync(cx, { recursive: true }).map(String).find(n => n.endsWith(id + '.jsonl')); if (f) return path.join(cx, f); }
  const base = path.join(process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude'), 'projects');
  if (!fs.existsSync(base)) return '';
  for (const d of fs.readdirSync(base)) { const f = path.join(base, d, id + '.jsonl'); if (fs.existsSync(f)) return f; }
  return '';
}
// every line of a file, one at a time, without holding the file: a chat log can be larger than one string may be (one here was 617 MB). fn may return false: it is not called again, and the lines are still counted
export function eachLine(file, fn, piece = 1 << 20, from = 0) {
  const fd = fs.openSync(file, 'r'), buf = Buffer.alloc(piece), dec = new StringDecoder('utf8'); let rest = '', i = 0, n, at = from, go = true;
  try { while ((n = fs.readSync(fd, buf, 0, piece, at)) > 0) { at += n; const parts = (rest + dec.write(buf.subarray(0, n))).split('\n'); rest = parts.pop(); for (const l of parts) if (go && fn(l, i++) === false) go = false; else if (!go) i++; } } finally { fs.closeSync(fd); }
  if (go) fn(rest + dec.end(), i); return i + 1;
}
// the same as a list to loop over
export function* linesOf(file, piece = 8 << 20) {
  const fd = fs.openSync(file, 'r'), buf = Buffer.alloc(piece), dec = new StringDecoder('utf8'); let rest = '', n;
  try { while ((n = fs.readSync(fd, buf, 0, piece, null)) > 0) { const parts = (rest + dec.write(buf.subarray(0, n))).split('\n'); rest = parts.pop(); yield* parts; } } finally { fs.closeSync(fd); }
  if (rest) yield rest;
}
