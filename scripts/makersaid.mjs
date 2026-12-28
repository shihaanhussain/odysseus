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
//   - one yes counts for one thing: a message that was the yes to one gate is refused at another
//   - it has to agree: a no, a question, a "wait" and talk about something else are refused (yeswords.mjs). For the Greenlight, its off
//     switch, a pilot and an upload the very question must have been put to them, and a plain yes be their reply to it (needYes, ask)
//   - a yes typed at a terminal counts only at a real one (the system says so, not process.stdin.isTTY) with no assistant's session around it
//   - the maker's chats are private: the claimed words are compared in here and the answer is yes or no, with the time and the last 6
//     characters of the chat's id. No message, or piece of one, is ever printed, saved or hinted at, whoever runs this
// What this does not stop: a process running as the same user that writes a forged line into the host's transcript or into
// the records in ~/.odysseus, opens a made-up terminal with the session variables taken out, or loads this file in a program of its own with
// its checks replaced. The guard hook (toolguard.mjs) refuses the plain commands for that, not a script saved to a file first. That is
// tampering with the host's records, not a command any script here offers; only another account or a service could close it.
//   node scripts/makersaid.mjs check "<their whole message>" [--since <ms>]   is it there? exit 2 when not
//   node scripts/makersaid.mjs trust <folder> --maker-said "<words>"   another host transcript folder (a CLAUDE_CONFIG_DIR install)
// Hosts without these transcripts: the maker runs the command at a terminal, where it asks them to type their yes.
import './oops.js'; // plain-English errors; a script of an old installed copy says so, and its checks stop
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import tty from 'node:tty';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { UN, about, agrees, askedLast, ends, holds, isNo, isYes, leftOut, plain, refuses, replyYes, saysUnlimited, sentences, shotKey, takesBack } from './yeswords.mjs'; // what counts as a yes, a no, a choice: rules about words, no reading

const HOME = os.userInfo().homedir; // the account's home, not an environment variable
export const PINNED = path.join(HOME, '.odysseus'); // F8 records live here whatever ODYSSEUS_BRAIN says
const TRUST = path.join(PINNED, 'trusted-transcripts.json');
export const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');

function roots() {
  const r = [path.join(HOME, '.claude', 'projects')];
  try { for (const x of JSON.parse(fs.readFileSync(TRUST, 'utf8'))) r.push(path.resolve(String(x))); } catch {}
  return [...new Set(r)].filter(x => fs.existsSync(x));
}
const CODEX = path.join(HOME, '.codex', 'sessions');

const norm = s => String(s || '').toLowerCase().replace(/[“”"'‘’`]/g, '').replace(/\s+/g, ' ').trim().replace(/^[\s.,!?;:]+|[\s.,!?;:]+$/g, '');
const TAGGED = /<([a-z][\w-]*)\b[^>]*>[\s\S]*?<\/\1\b[^>]*>|<artifact-content-authored-by-others\/>\s*[^\n]*|<[a-z][\w-]*\b[^>]*\/>/gi; // a notice's own sentence goes with it
// the words the maker typed in a turn: its text blocks, without anything the host wrapped in tags (reminders, pasted text, notices)
const typed = c => (typeof c === 'string' ? c : Array.isArray(c) ? c.filter(b => b && b.type === 'text').map(b => b.text).join('\n') : '').replace(TAGGED, ' ').trim();
const words = q => q.split(' ').filter(w => /[\p{L}\p{N}]/u.test(w)).length;

// a file's lines from the end, so only what was written after `since` is read (a session's transcript can be hundreds of MB)
function* backLines(file) {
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

// one chat's turns the maker typed, newest first: { id, at, ms, text, chat, answered (the host has replied to it), picked, shown }. shown is what
// the assistant had put in front of them since their turn before; it is read only when asked for (withShown), and so are answers picked in a
// question box. Null when the file no longer reads as a chat. Private: never exported, never printed.
function chatTurns(f, since, withShown = false) {
  const sid = path.basename(f, '.jsonl'), answered = new Set(), out = [], boxes = new Map(); let lines = 0, sids = 0, turns = 0, known = 0, users = 0, origin = 0, later = null;
  try {
    for (const l of backLines(f)) {
      const t = stamp(l); if (t && t < since) break;
      lines++; if (l.includes('"sessionId"')) sids++; const turn = /"type":\s*"(user|assistant)"/.exec(l), box = l.includes('"tool_use_id"'); if (turn) { turns++; if (l.includes('"uuid"')) known++; if (turn[1] === 'user' && !box) { users++; if (l.includes('"turnOrigin"')) origin++; } }
      const human = l.includes('"turnOrigin":"human"'), pick = withShown && box && turn?.[1] === 'user' && l.includes('"answers"');
      if (human || pick || (withShown && turn && (l.includes('"text"') || l.includes('AskUserQuestion')))) {
        let r; try { r = JSON.parse(l); } catch { r = null; }
        const own = r && !r.isMeta && !r.isSidechain && !r.isCompactSummary && r.sessionId === sid, row = text => ({ id: r.uuid || '', at: r.timestamp, ms: t, text, chat: sid.slice(-6), session: sid, answered: answered.has(r.uuid), shown: '' });
        if (own && r.type === 'user' && r.turnOrigin === 'human' && typed(r.message && r.message.content)) {
          const text = typed(r.message && r.message.content);
          if (text && !/^(this session is being continued from a previous conversation|\[request interrupted)/i.test(text)) { later = row(text); out.push(later); }
        } else if (own && pick && r.type === 'user' && Array.isArray(r.message?.content) && r.toolUseResult?.answers) {
          const at = r.message.content.find(b => b?.type === 'tool_result')?.tool_use_id; if (at) { later = { ...row(Object.values(r.toolUseResult.answers).flat().join(', ')), picked: true }; boxes.set(at, later); }
        } else if (own && withShown && r.type === 'assistant') {
          const c = r.message?.content, S = [];
          for (const p of typeof c === 'string' ? [{ type: 'text', text: c }] : Array.isArray(c) ? c : []) {
            if (p.type === 'text') S.push(p.text);
            else if (p.type === 'tool_use' && p.name === 'AskUserQuestion') { S.push(JSON.stringify(p.input).replace(/\\[nt]/g, ' ')); if (boxes.has(p.id)) out.push(Object.assign(boxes.get(p.id), { box: (Array.isArray(p.input?.questions) ? p.input.questions : []).map(x => String(x?.question || '')) })); }
          }
          if (later && S.length) later.shown = '\n' + S.join('\n') + later.shown;
        }
      }
      const p = (l.match(/^\{"parentUuid":"([^"]+)"/) || [])[1]; if (p) answered.add(p);
    }
  } catch { return null; }
  return lines && (!sids || (turns && !known) || (users && !origin)) ? null : out; // the host changed its format: nothing in it can be read as a yes
}
const logs = pick => roots().flatMap(root => kids(root, e => e.isDirectory()).filter(pick).flatMap(dir => kids(dir, e => e.isFile() && e.name.endsWith('.jsonl'))));
// every message the maker typed after `since`, newest first, each answered by the host; out.unread counts files that no longer read.
// `pick` chooses which chat folders are opened
function said({ since = 0, pick = () => true } = {}) {
  const out = []; out.unread = 0;
  for (const f of logs(pick)) {
    let st; try { st = fs.statSync(f); } catch { continue; } if (st.mtimeMs < since) continue;
    const T = chatTurns(f, since); if (T) out.push(...T.filter(t => t.answered)); else out.unread++;
  }
  return out.sort((a, b) => b.ms - a.ms);
}
// the named chats' turns, oldest first, with what was shown before each, or null when none of them can be read. An id, never a path: a log
// somewhere else is not the maker's chat
function inChats(ids, since = 0) {
  const want = new Set(ids.filter(x => /^[\w-]+$/.test(String(x || '')))), L = want.size ? logs(() => true).filter(f => want.has(path.basename(f, '.jsonl'))).map(f => chatTurns(f, since, true)).filter(Boolean) : [];
  return L.length ? L.flat().sort((a, b) => a.ms - b.ms) : null;
}

// The one name a project's folder has in the maker's record: its true place, whatever link or spelling led there (a Mac's /var and /tmp are
// links, so is a junction). Everything that writes or reads the record asks here
export const place = d => {
  const p = path.resolve(d || '.');
  // a folder that is not there yet stands inside one that is: the true place of that one, then the rest of the name
  for (let up = p, rest = ''; ; rest = path.join(path.basename(up), rest), up = path.dirname(up)) { for (const f of [fs.realpathSync.native, fs.realpathSync]) try { return rest ? path.join(f(up), rest) : f(up); } catch {} if (path.dirname(up) === up) return p; }
};
// the names it may have in a record kept before that, its true place first: as typed, with no link on the way, and a Mac's own short names. A
// yes kept under the name of any other link is asked for again: nobody can tell whether that link led here when they said it
export function places(d) {
  const t = place(d), drive = x => path.parse(x).root.toLowerCase(); let r = t; try { const x = fs.realpathSync(path.resolve(d || '.')); if (drive(x) === drive(t)) r = x; } catch {}
  return [...new Set([t, r, process.platform === 'darwin' ? t.replace(/^\/private(?=\/(?:var|tmp|etc)\/)/, '') : t].flatMap(x => [x, x.replace(/^[a-z]:/i, c => c.toUpperCase()), x.replace(/^[a-z]:/i, c => c.toLowerCase())]))];
}
// what a yes is kept under: the first is written, any of them is found
export const keysAt = (what, d, end = '') => places(d).map(x => `${what}|${x}${end}`);

// one yes, one thing: which gate a message was the yes to, by a mark that says nothing about its words
const USED = path.join(PINNED, 'used-yes.json'), mark = id => crypto.createHash('sha256').update(String(id)).digest('hex').slice(0, 20), marks = key => [key].flat().map(mark);
// only a missing record is an empty one. One that cannot be read is never taken for empty, and never written over
const readUsed = () => { let s; try { s = fs.readFileSync(USED, 'utf8'); } catch (e) { if (e.code === 'ENOENT') return {}; throw e; } const m = JSON.parse(s); if (!m || typeof m !== 'object' || Array.isArray(m)) throw Error('not a record'); return m; };
const usedMap = () => { try { return readUsed(); } catch { console.error(`Stopped: the record of which yes was used for what cannot be read (${USED}). Nothing was done, and the file was left as it is. Put back a good copy of it, or move it away and answer the open questions again.`); process.exit(2); } };
const usedElsewhere = (id, key) => { const k = usedMap()[mark(id)]; return !!k && !marks(key).includes(k); };
const onceFile = id => path.join(PINNED, 'used-once-' + mark(id)), usedAtAll = id => !!usedMap()[mark(id)] || fs.existsSync(onceFile(id));
const LOCK = USED + '.lock', nap = ms => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms), again = (f, ms) => { for (const end = Date.now() + ms; ;) try { return f(); } catch (e) { if (!/^(EEXIST|EPERM|EACCES|EBUSY)$/.test(e.code) || Date.now() > end) throw e; nap(25); } };
// Writes down that this yes was used: true, 'used' (it was already, for something else, or at all for once), or false when it cannot be written.
// once: a small file of its own, which only one of two runs at the same moment can make. The shared record is changed by one run at a time, and
// swapped in whole, so no run loses what another wrote
function use(id, key, once = false) {
  const k = mark(id), own = marks(key), v = own[0], part = `${USED}.${process.pid}.tmp`; let held = false;
  try {
    fs.mkdirSync(PINNED, { recursive: true });
    if (once) try { fs.writeFileSync(onceFile(id), v + '\n', { flag: 'wx' }); } catch (e) { return e.code === 'EEXIST' ? 'used' : false; }
    again(() => fs.writeFileSync(LOCK, String(process.pid), { flag: 'wx' }), 5000); held = true;
    const m = readUsed(); if (m[k]) return once || !own.includes(m[k]) ? 'used' : true;
    fs.writeFileSync(part, JSON.stringify({ ...m, [k]: v }) + '\n'); again(() => fs.renameSync(part, USED), 2000); return true;
  } catch { try { fs.rmSync(part, { force: true }); } catch { } return false; } finally { if (held) try { again(() => fs.rmSync(LOCK, { force: true }), 1000); } catch { } }
}
const UNWRITTEN = `that it was used cannot be written down, so it does not count (~/.odysseus cannot be written, or ${path.basename(LOCK)} was left in it by a run that was cut off: then the maker deletes that one file). Free that folder first`;

// was the maker's yes to exactly this, in this folder, taken here before? What a project's own files say is only a claim: this record is the proof
export function granted(what, folder) {
  const m = new Set(Object.values(usedMap())); return marks(keysAt(what, folder)).some(x => m.has(x));
}

// the host names a chat's folder after the folder it was opened in: this one, or one it sits in, by the path as
// given or its real one (a Mac's /tmp and /var are links, so is a junction)
function ownChats(folder) {
  const names = new Set(), given = path.resolve(folder); let real = given; try { real = fs.realpathSync(given); } catch {}
  for (const start of [given, real]) for (let x = start; ; x = path.dirname(x)) { names.add(x.replace(/[^a-z0-9]/gi, '-').toLowerCase()); if (path.dirname(x) === x) break; }
  return dir => names.has(path.basename(dir).toLowerCase());
}
// the messages that quote says, each with `no` when it was not their reply to this very question. What was shown to them is read only in the
// chats that hold the message, and in the one this runs in (an answer picked in a question box is kept with what was shown)
const putLast = (t, line) => t.picked ? t.box?.length === 1 && askedLast(t.box[0], line) : askedLast(t.shown, line); // a pick answers its own box, never the text above it
function replies(ask, { since, pick, q }) {
  const out = []; out.unread = 0; const here = process.env.CLAUDE_CODE_SESSION_ID || '-';
  for (const f of logs(pick)) {
    try { if (fs.statSync(f).mtimeMs < since) continue; } catch { continue; } const T = chatTurns(f, since); if (!T) { out.unread++; continue; }
    if (path.basename(f, '.jsonl') !== here && !T.some(t => norm(t.text) === q)) continue;
    const L = (chatTurns(f, since - 864e5, true) || []).sort((a, b) => a.ms - b.ms); // the question may have been put a day before their reply
    L.forEach((t, i) => { if (t.answered && t.ms >= since) out.push({ ...t, no: !putLast(t, ask) ? 'the question was not put to them just before it, word for word, as the last thing asked' : L.slice(i + 1).some(x => ends(x.text)) ? 'something they typed after it takes it back' : '' }); });
  }
  return out.sort((a, b) => b.ms - a.ms);
}
// is the quote a whole message the maker typed after `since`? This folder's own chats are read first, the others only when it is not there.
// A no never says how close it was: "part of a message" would let anyone fish for the rest
// once: a yes to something that can be done twice (an upload) is used up by the first time, and does not count when that cannot be written down
export function find(quote, { since = 0, folder = process.cwd(), key = '', fits, ask = '', once = false } = {}) {
  const q = norm(quote);
  if (!words(q)) return { why: 'the quote is empty: quote the maker\'s whole message, as they typed it' };
  if (!roots().length) return { why: 'this assistant keeps no chat record Odysseus can read' };
  const own = ownChats(folder); let unread = 0, taken = false, other = '';
  for (const pick of [own, d => !own(d)]) { const all = ask ? replies(ask, { since, pick, q }) : said({ since, pick }), here = all.filter(r => norm(r.text) === q), same = here.filter(r => !(r.no ||= fits && !fits(r.text) ? 'it is not a yes: a no, a question, a "wait", a condition or talk about something else' : '')); other ||= here.find(r => r.no)?.no || ''; const hit = same.find(r => !key || !(once ? usedAtAll(r.id) : usedElsewhere(r.id, key))); if (hit) { const u = !key || use(hit.id, key, once); if (!u) return { why: 'they said yes, but ' + UNWRITTEN }; if (u === true) return { row: { at: hit.at, chat: hit.chat } }; } taken ||= same.length > 0; unread += all.unread; }
  if (taken && once) return { why: 'that message was already used as their yes, and one yes counts once, also when the first try failed. Ask them again and quote their new answer' };
  if (taken) return { why: 'that message was already their yes to something else, and one yes counts for one thing. Show them this one and quote their new answer' };
  if (other) return { why: `"${quote}" does not count as their yes, because ${other}. Ask them again; a plain "yes" settles it` };
  if (unread) return { why: `can't read the approval record (the host's transcript format changed: ${unread} file(s) written since then no longer read as one). Ask the maker again` };
  return { why: `"${quote}" is not a message the maker typed after this was shown to them (a piece of a longer message, and text from other assistants, tools and summaries, do not count): show it to them and quote their whole answer` };
}

// this same command without their words, for the maker to type themselves where the chat cannot be read (another assistant, or Claude run
// by a program). Quoted for PowerShell and bash (PowerShell also reads curly quotes as quotes): nothing in it can run as a command
const quoted = s => /^[\w./:=,@+-]+$/.test(s) ? s : /[$`"!%\r\n\u2018-\u201f]/.test(s) ? "'" + s.replace(/['"\u2018-\u201f]/g, '\u02bc') + "'" : '"' + s + '"';
function terminalHelp() {
  const a = process.argv.slice(2); for (const k of ['--maker-said', '--words']) { const i = a.indexOf(k); if (i >= 0) a.splice(i, a[i + 1] === undefined || a[i + 1].startsWith('--') ? 1 : 2); }
  return `If this is not a normal Claude Code chat (another assistant, or Claude started by a program), their yes cannot be read here, and an assistant's word never counts. The maker opens a terminal, types this, and then their yes when it asks:\n  cd ${quoted(process.cwd())}\n  node ${[path.resolve(process.argv[1]), ...a].map(quoted).join(' ')}`;
}

// a person at the keys of a real terminal, with no assistant's session around it
const SESSION = ['CLAUDECODE', 'CLAUDE_CODE_SESSION_ID', 'CODEX_THREAD_ID', 'CODEX_SANDBOX', 'GEMINI_CLI', 'CURSOR_AGENT'];
export const atKeys = () => !SESSION.some(k => process.env[k]) && tty.isatty(0);
// the question a yes is the reply to, as it has to be put to the maker
export const askLine = (what, folder) => `Project ${path.basename(path.resolve(folder || '.'))}: do you say yes to ${what.replace(/[.\s]+$/, '')}?`;

// the yes a gate needs: --maker-said "<their whole message>", or typed at a terminal. Exits 2 when there is none. chatOnly: the caller
// always passes a quote and takes no terminal yes (a check passed by hand, a second opinion from a person), so the refusal offers none.
// ask: the question itself (askLine) must have been put to them, and a plain yes be their reply; its text is the words that belong to this one
// question ("sign it", "switch it off"), and no other word than those and a yes may stand in the reply. once: one yes, one time. any: their own words are enough (turning a note down)
export function needYes(quote, what, { since = 0, folder, chatOnly = false, key, ask = '', once = false, any = false, flag = '--maker-said' } = {}) {
  const line = ask ? askLine(what, folder) : '', fits = any ? null : ask ? t => replyYes(t, ask) : agrees;
  if ((!quote || quote === true) && atKeys()) {
    process.stdout.write(`${line || what}\nType your yes in your own words (or nothing to stop): `);
    const b = Buffer.alloc(2048); let n = 0; try { n = fs.readSync(0, b, 0, b.length, null); } catch {}
    const t = b.slice(0, n).toString('utf8').trim(); if (!t || (fits && !fits(t))) { console.error(t ? 'Stopped: that is not a plain yes. Nothing was done.' : 'Stopped: no yes.'); process.exit(2); }
    const at = new Date().toISOString(); if (use('terminal ' + at, key || keysAt(what, folder), once) !== true) { console.error(`Stopped: your yes was read, but ${UNWRITTEN}.`); process.exit(2); }
    return { said: t, at, via: 'terminal' };
  }
  const put = `Put this question to the maker, word for word, and wait for their reply:\n\n  ${line}\n\nThen run this again with ${flag} "<their whole reply>". Only the maker's own words count, typed in the chat after they saw it; a plain yes is enough.`;
  if (ask && (!quote || quote === true)) { console.error(`This needs the maker's own yes. ${put}\n${terminalHelp()}`); process.exit(2); }
  if (!quote || quote === true) { console.error(`${what}\nThis needs the maker's own yes: show it to them, then quote their whole answer: --maker-said "<their message>". It is checked against what they typed in the chat; an agent's own words are refused.\n${terminalHelp()}`); process.exit(2); }
  const r = find(quote, { since, folder, fits, ask: line, once, key: key || keysAt(what, folder) });
  if (!r.row) { console.error(`Refused: ${r.why}.${ask ? '\n' + put : ''}${chatOnly ? ' This one counts only from words typed in a normal Claude Code chat.' : '\n' + terminalHelp()}`); process.exit(2); }
  return { said: String(quote), at: r.row.at, chat: r.row.chat };
}

// ---------- what the scripts ask about the maker's words. Each judges in here and gives back yes, no or a plain reason, with the time and the
// chat's id: never a message, and never what a message was about.
// The answer to one written question about paid work (spend.mjs): { yes, by, id, at, session } | { no } | { why }. chats: the ids of the chats
// it was asked and answered in; typed: what the maker answered in their own terminal ({ at, yes }). Only a plain yes, typed after they saw
// the shot, the tool, the price and the free try, counts. The last word wins: a no or a stop typed after the yes ends it.
export function answer(q, { asks = [], chats = [], typed = [], key = '' } = {}) {
  const most = +(q.price * q.tries).toFixed(4), names = q.shot + ' ' + q.tool, L = inChats(chats, Date.parse(q.at) || 0);
  if (!L && !typed.length) return { why: 'this chat has no log to read their answer from', blind: true };
  let last = null, since = 0;
  for (const t of [...(L || []), ...typed.map(x => ({ ...x, ms: Date.parse(x.at) || 0, terminal: true }))].filter(t => t.at >= q.at).sort((a, b) => a.ms - b.ms)) {
    const yes = by => { last = { yes: true, by, id: t.id || '', at: t.at, session: t.session || '' }; since = 0; }, no = () => { last = { no: true, at: t.at, session: t.session || '' }; };
    if (t.terminal) { t.yes ? yes('their own terminal') : no(); continue; }
    const isPlain = isYes(t.text, most, q.price, names), gap = leftOut(q, t.shown), A = about(t.text, q, asks); since++;
    if (last?.yes) { const b = takesBack(t.text, t.shown, q, asks, since === 1); if (b === 'no') { no(); continue; } if (b) { last = { why: 'something they typed after their yes may take it back' }; continue; } }
    if (gap.length) { if (isYes(t.text) && gap.length < 5 && !last?.yes && !last?.no) last = { why: `the question they saw left out ${gap.join(', ')}` }; continue; }
    const put = new Set([...t.shown.matchAll(/^\W*(.+?): may I pay for it with (.+?)\?/gm)].map(m => shotKey(m[1] + ' with ' + m[2])));
    if (A.other && !A.mine) { if (!last?.yes) last = { why: 'their answer is not a plain yes to this one' }; }
    else if (isPlain && put.size > 1 && !A.mine && !/\b(?:both|all)\b/i.test(t.text)) last = { why: `they saw ${put.size} questions at once, and their answer does not say which one it is for` };
    else if (isPlain && put.size && !A.mine && /[?\u061F\uFF1F](?![\w=&])/.test(/\byes or no\?/i.test(t.shown) ? t.shown.split(/\byes or no\?/i).at(-1) : t.shown.split(/: may I pay for it with .+?\?/).at(-1).replace(/Go on with it\?|what is the most it may spend, in [^?\n]*\?/g, ' '))) last = { why: 'something else was asked after this question, and their answer does not say which one it is for' };
    else if (isPlain && !t.answered) last = { why: 'the chat has not taken up their last message yet: run this again' };
    else if (isPlain && key && usedElsewhere(t.id, key)) last = { why: 'that message was already their yes to something else, and one yes counts for one thing' };
    else if (isPlain) yes('this chat'); else if (isNo(t.text)) no(); else last = { why: 'their answer is not a plain yes' };
  }
  if (last?.yes && last.id && key && use(last.id, key) === 'used') return { why: 'that message was already their yes to something else, and one yes counts for one thing' };
  return last || { why: 'they have not answered it in this chat' };
}
// Did the maker say these words, as whole sentences of a message of theirs, and has nothing they typed since taken it back (rights.mjs --choose)?
// { read, said, ended, at }. from: only look for a later no, after that time.
export function chose(words, { chats = [], from = '', key = '' } = {}) {
  const L = inChats(chats); if (!L) return { read: false }; const want = plain(words), S = { read: true, said: !!from, ended: false, at: from, used: false };
  for (const t of L) {
    if (from && !(t.at > from)) continue; const Z = sentences(t.text); let whole = false, no = refuses(t.text);
    if (!from) for (let i = 0; i < Z.length && !whole; i++) for (let j = i; j < Z.length && !whole; j++) if (Z.slice(i, j + 1).map(plain).join(' ') === want) { whole = true; no = [...Z.slice(0, i).filter(x => !/chang\w+ my mind/i.test(x)), ...Z.slice(j + 1)].some(refuses); } // the rest of the same message may say no
    if (whole && !no && t.answered) { if (key && usedElsewhere(t.id, key)) S.used = true; else { S.said = true; S.ended = false; S.at = t.at; S.id = t.id; } } else if (S.said && no) S.ended = true;
  }
  if (S.said && !S.ended && key && S.id && use(S.id, key) === 'used') { S.said = false; S.used = true; } delete S.id; if (S.said) S.used = false;
  return S;
}
// Has the maker said this tool is unlimited for them? { read, says: true | false (they said it is not) | null, at }. The last word on it counts.
export function unlimited(name, { chats = [], from = '' } = {}) {
  const L = inChats(chats, Date.parse(from) || 0), S = { read: !!L, says: null, at: '' };
  for (const t of L || []) {
    if (from && !(t.at > from)) continue; const asked = t.shown.split(/(?<=[.!?])\s|\n/).some(x => /\?/.test(x) && holds(x, name) && UN.test(x)), v = /\?/.test(t.text) ? null : saysUnlimited(t.text, name);
    const says = v !== null ? v : asked ? (isYes(t.text, 0, 0, name + ' unlimited') ? true : isNo(t.text) ? false : null) : null; if (says === false || (says && t.answered)) { S.says = says; S.at = t.at; }
  }
  return S;
}
// Was this very line the last thing put to the maker, is the last answer to it a plain yes, and has nothing since taken it back? { at, session } or null.
// once: as in find
export function yesToLine(line, { chats = [], easy = '', key = '', once = false } = {}) {
  const L = inChats(chats) || [], i = L.findLastIndex(x => shotKey(x.shown).includes(shotKey(line))), t = L[i];
  if (!t || !t.answered || !putLast(t, line) || !replyYes(t.text, easy) || L.slice(i + 1).some(x => ends(x.text)) || (key && (once ? usedAtAll(t.id) : usedElsewhere(t.id, key)))) return null;
  if (key) { const u = use(t.id, key, once); if (u === 'used' || (!u && once)) return null; } return { at: t.at, session: t.session };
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
    if (r.row) { console.log(`Yes: the maker typed it at ${r.row.at} (chat ...${r.row.chat}).`); process.exit(0); }
    console.error(`No: ${r.why}.`); process.exit(2);
  }
  if (cmd === 'trust') {
    const dir = a[0] && path.resolve(a[0]); if (!dir || !fs.existsSync(dir)) { console.error('node scripts/makersaid.mjs trust <folder of host transcripts> --maker-said "<words>"'); process.exit(1); }
    needYes(opt('--maker-said'), `Trusting ${dir} as a host's transcripts needs the maker's yes.`, { since: Date.now() - 36e5 });
    let t = []; try { t = JSON.parse(fs.readFileSync(TRUST, 'utf8')); } catch {}
    fs.mkdirSync(PINNED, { recursive: true }); fs.writeFileSync(TRUST, JSON.stringify([...new Set([...t, dir])], null, 2) + '\n');
    console.log(`Trusted: ${dir}`); process.exit(0);
  }
  console.log('node scripts/makersaid.mjs check "<their whole message>" [--since <ms>] | trust <folder> --maker-said "<words>"'); process.exit(1);
}
