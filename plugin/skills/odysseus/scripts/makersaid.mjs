#!/usr/bin/env node
// The maker's own words (F8): a yes, a forced pass or a hand mark counts only when it quotes a message the maker really typed.
// No log of ours is trusted, because any code we ship that can write a log can be called by an agent. The proof is the host's own
// record: Claude Code writes every turn to its session transcript (<home>/.claude/projects/<project>/<session>.jsonl), and a turn the
// maker typed is marked "turnOrigin":"human"; messages from other chats, tools, schedules and summaries are marked otherwise.
//   - the home folder is the account's (os.userInfo), never $HOME, $USERPROFILE, $CLAUDE_CONFIG_DIR or $ODYSSEUS_BRAIN: an agent sets those
//   - the quote is a whole message (a short "yes" is fine; a piece of a longer one is not; tags the host wraps in are dropped),
//     typed after the thing was shown
//   - the transcript format is the host's, not a public contract: a file written after it was shown that no longer reads as one
//     (no sessionId on any line, turns with no uuid, or typed user turns with no turnOrigin) fails closed, and the maker is asked again
//   - the host has answered it (a later line names it as its parent), so a line appended on its own does not count
// What this does not stop: a process running as the same user that writes a forged line into the host's transcript. That is
// tampering with the host's records, not a command any script here offers; only another account or a service could close it.
//   node scripts/makersaid.mjs check "<their whole message>" [--since <ms>]   is it there? exit 2 when not
//   node scripts/makersaid.mjs tail [n]           the last n messages the maker typed (default 5), to quote from
//   node scripts/makersaid.mjs trust <folder> --maker-said "<words>"   another host transcript folder (a CLAUDE_CONFIG_DIR install)
// Hosts without these transcripts: the maker runs the command at a terminal, where it asks them to type their yes.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const HOME = os.userInfo().homedir; // the account's home, not an environment variable
export const PINNED = path.join(HOME, '.odysseus'); // F8 records live here whatever ODYSSEUS_BRAIN says
const TRUST = path.join(PINNED, 'trusted-transcripts.json');
export const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');

export function roots() {
  const r = [path.join(HOME, '.claude', 'projects')];
  try { for (const x of JSON.parse(fs.readFileSync(TRUST, 'utf8'))) r.push(path.resolve(String(x))); } catch {}
  return [...new Set(r)].filter(x => fs.existsSync(x));
}
export const CODEX = path.join(HOME, '.codex', 'sessions');

export const norm = s => String(s || '').toLowerCase().replace(/[“”"'‘’`]/g, '').replace(/\s+/g, ' ').trim().replace(/^[\s.,!?;:]+|[\s.,!?;:]+$/g, '');
const TAGGED = /<([a-z][\w-]*)\b[^>]*>[\s\S]*?<\/\1\b[^>]*>|<artifact-content-authored-by-others\/>\s*[^\n]*|<[a-z][\w-]*\b[^>]*\/>/gi; // a notice's own sentence goes with it
// the words the maker typed in a turn: its text blocks, without anything the host wrapped in tags (reminders, pasted text, notices)
export const typed = c => (typeof c === 'string' ? c : Array.isArray(c) ? c.filter(b => b && b.type === 'text').map(b => b.text).join('\n') : '').replace(TAGGED, ' ').trim();
const words = q => q.split(' ').filter(w => /[\p{L}\p{N}]/u.test(w)).length;

// a file's lines from the end, so only what was written after `since` is read (a session's transcript can be hundreds of MB)
export function* backLines(file) {
  const fd = fs.openSync(file, 'r'); let pos = fs.fstatSync(fd).size, rest = Buffer.alloc(0), partial = false; const B = 1 << 20;
  try {
    if (pos) { const e = Buffer.alloc(1); fs.readSync(fd, e, 0, 1, pos - 1); partial = e[0] !== 10; } // a line the host is still writing is not read yet
    while (pos > 0) {
      const n = Math.min(B, pos); pos -= n; const buf = Buffer.alloc(n); fs.readSync(fd, buf, 0, n, pos);
      const all = Buffer.concat([buf, rest]), i = all.indexOf(10);
      if (i < 0) { rest = all; continue; }
      rest = all.subarray(0, i); const ls = all.subarray(i + 1).toString('utf8').split('\n');
      for (let j = ls.length - 1; j >= 0; j--) { if (partial) { partial = false; continue; } if (ls[j].trim()) yield ls[j]; }
    }
    if (rest.length && !partial) yield rest.toString('utf8');
  } finally { fs.closeSync(fd); }
}
const kids = (d, f) => { try { return fs.readdirSync(d, { withFileTypes: true }).filter(f).map(e => path.join(d, e.name)); } catch { return []; } };
const stamp = l => Date.parse((l.match(/"timestamp":"([^"]+)"/) || [])[1] || '') || 0;

// every message the maker typed after `since`, newest first, each answered by the host; out.unread lists files that no longer read
export function said({ since = 0 } = {}) {
  const out = []; out.unread = [];
  for (const root of roots()) for (const dir of kids(root, e => e.isDirectory())) for (const f of kids(dir, e => e.isFile() && e.name.endsWith('.jsonl'))) {
    let st; try { st = fs.statSync(f); } catch { continue; } if (st.mtimeMs < since) continue;
    const sid = path.basename(f, '.jsonl'), answered = new Set(); let lines = 0, sids = 0, turns = 0, known = 0, users = 0, origin = 0;
    try {
      for (const l of backLines(f)) {
        const t = stamp(l); if (t && t < since) break;
        lines++; if (l.includes('"sessionId"')) sids++; const turn = /"type":\s*"(user|assistant)"/.exec(l); if (turn) { turns++; if (l.includes('"uuid"')) known++; if (turn[1] === 'user' && !l.includes('"tool_use_id"')) { users++; if (l.includes('"turnOrigin"')) origin++; } }
        if (l.includes('"turnOrigin":"human"')) {
          let r; try { r = JSON.parse(l); } catch { r = null; }
          if (r && r.type === 'user' && r.turnOrigin === 'human' && !r.isMeta && !r.isSidechain && r.sessionId === sid && answered.has(r.uuid)) {
            const text = typed(r.message && r.message.content);
            if (text && !/^this session is being continued from a previous conversation/i.test(text)) out.push({ at: r.timestamp, ms: t, text, session: sid, file: f });
          }
        }
        const p = (l.match(/^\{"parentUuid":"([^"]+)"/) || [])[1]; if (p) answered.add(p);
      }
    } catch { out.unread.push(f); continue; }
    if (lines && (!sids || (turns && !known) || (users && !origin))) out.unread.push(f); // the host changed its format: nothing in it can be read as a yes
  }
  return out.sort((a, b) => b.ms - a.ms);
}

// is the quote a whole message the maker typed after `since`?
export function find(quote, { since = 0 } = {}) {
  const q = norm(quote);
  if (!words(q)) return { why: 'the quote is empty: quote the maker\'s whole message, as they typed it' };
  if (!roots().length) return { why: 'this host keeps no transcript Odysseus can read. Ask the maker to run this command themselves in a terminal, where it asks them to type their yes' };
  const all = said({ since }), hit = all.find(r => norm(r.text) === q);
  if (hit) return { row: hit };
  const part = all.find(r => norm(r.text).includes(q));
  if (!part && all.unread.length) return { why: `can't read the approval record (the host's transcript format changed: ${all.unread.length} file(s) written since then no longer read as one). Ask the maker again, here or by running this command themselves in a terminal, where it asks them to type their yes` };
  return { why: part ? `"${quote}" is only part of what the maker typed ("${part.text.slice(0, 120)}"): quote their whole message` : `"${quote}" is not a message the maker typed after this was shown to them (other chats, tools and summaries do not count): show it to them and quote their answer` };
}

// the yes a gate needs: --maker-said "<their whole message>", or typed at a terminal. Exits 2 when there is none.
export function needYes(quote, what, { since = 0 } = {}) {
  if ((!quote || quote === true) && process.stdin.isTTY) {
    process.stdout.write(`${what}\nType your yes in your own words (or nothing to stop): `);
    const b = Buffer.alloc(2048); let n = 0; try { n = fs.readSync(0, b, 0, b.length, null); } catch {}
    const t = b.slice(0, n).toString('utf8').trim(); if (!t) { console.error('Stopped: no yes.'); process.exit(2); }
    return { said: t, at: new Date().toISOString(), via: 'terminal', message: t.slice(0, 300) };
  }
  if (!quote || quote === true) { console.error(`${what}\nThis needs the maker's own yes: show it to them, then quote their whole answer: --maker-said "<their message>". It is checked against what they typed in the chat; an agent's own words are refused.`); process.exit(2); }
  const r = find(quote, { since });
  if (!r.row) { console.error(`Refused: ${r.why}.`); process.exit(2); }
  return { said: String(quote), at: r.row.at, session: r.row.session, message: r.row.text.slice(0, 300) };
}

const strings = (v, out = []) => { if (typeof v === 'string') out.push(v); else if (v && typeof v === 'object') for (const x of Object.values(v)) strings(x, out); return out; };
// did the critic's model really write this? Its own session log, kept by its host, holds the text: claude -p in the transcripts
// above (an assistant turn), codex exec in <home>/.codex/sessions/**/rollout-*-<session>.jsonl.
export function hostWrote(tool, session, text) {
  const want = norm(text).slice(0, 240); if (!session || words(want) < 3) return false;
  const files = [];
  if (tool === 'claude') for (const root of roots()) for (const dir of kids(root, e => e.isDirectory())) { const f = path.join(dir, session + '.jsonl'); if (fs.existsSync(f)) files.push(f); }
  if (tool === 'codex') { const walk = d => { for (const e of kids(d, () => true)) { let s; try { s = fs.statSync(e); } catch { continue; } if (s.isDirectory()) walk(e); else if (path.basename(e).startsWith('rollout-') && e.endsWith(session + '.jsonl')) files.push(e); } }; walk(CODEX); }
  for (const f of files) for (const l of backLines(f)) {
    if (!l.includes('"type"')) continue; let r; try { r = JSON.parse(l); } catch { continue; }
    if (tool === 'claude' && (r.type !== 'assistant' || r.sessionId !== session)) continue;
    if (strings(tool === 'claude' ? r.message : r).some(s => norm(s).includes(want))) return true;
  }
  return false;
}

if (process.argv[1] && ((a, b) => { try { return fs.realpathSync(path.resolve(a)) === fs.realpathSync(b) } catch { return path.resolve(a) === b } })(process.argv[1], fileURLToPath(import.meta.url))) {
  const [cmd, ...a] = process.argv.slice(2), opt = k => { const i = a.indexOf(k); return i < 0 ? null : a[i + 1]; };
  if (cmd === 'check') {
    const r = find(a[0], { since: +opt('--since') || 0 });
    if (r.row) { console.log(`The maker typed it at ${r.row.at}: "${r.row.text.slice(0, 200)}"`); process.exit(0); }
    console.error(r.why); process.exit(2);
  }
  if (cmd === 'tail') {
    const rows = said({ since: Date.now() - 7 * 864e5 }).slice(0, +a[0] || 5).reverse();
    for (const r of rows) console.log(`${r.at}  ${r.text.replace(/\s+/g, ' ').slice(0, 160)}`);
    if (!rows.length) console.log('Nothing the maker typed in the last 7 days is in a host transcript here.');
    process.exit(0);
  }
  if (cmd === 'trust') {
    const dir = a[0] && path.resolve(a[0]); if (!dir || !fs.existsSync(dir)) { console.error('node scripts/makersaid.mjs trust <folder of host transcripts> --maker-said "<words>"'); process.exit(1); }
    needYes(opt('--maker-said'), `Trusting ${dir} as a host's transcripts needs the maker's yes.`, { since: Date.now() - 36e5 });
    let t = []; try { t = JSON.parse(fs.readFileSync(TRUST, 'utf8')); } catch {}
    fs.mkdirSync(PINNED, { recursive: true }); fs.writeFileSync(TRUST, JSON.stringify([...new Set([...t, dir])], null, 2) + '\n');
    console.log(`Trusted: ${dir}`); process.exit(0);
  }
  console.log('node scripts/makersaid.mjs check "<their whole message>" [--since <ms>] | tail [n] | trust <folder> --maker-said "<words>"'); process.exit(1);
}
