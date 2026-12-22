#!/usr/bin/env node
// Harvest: what the maker said outside the gates ("no, slower", "use the Fish voice, not Kokoro", "never a whoosh on every
// cut") read from a chat log and proposed as lessons. Nothing is used until the maker says yes (brain.mjs status, approve).
//   node scripts/harvest.mjs <session.jsonl> [--propose]   list the corrections and decisions; --propose adds them as proposed lessons
//   node scripts/harvest.mjs --hook                        the plugin's Stop hook: reads {transcript_path} from stdin, only the part
//        that is new since the last run, only in a chat that worked on Odysseus; proposes quietly, prints nothing, never blocks.
//        ODYSSEUS_HARVEST=off turns it off.
// Pattern pick-out only: no model, no tokens, nothing leaves the machine. Chat logs: ~/.claude/projects/<folder>/<session>.jsonl.
// Built from: thedotmack/claude-mem (Apache-2.0, a hook that turns a session into memory) and zhayujie/CowAgent (MIT, the
// maker's corrections harvested from a finished job into proposed lessons).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const BRAIN = process.env.ODYSSEUS_BRAIN || path.join(os.homedir(), '.odysseus');
// what the maker said themselves, kept in the brain folder: tools they pay for, answers typed in their own terminal, the off switch.
// The guard hook stops an assistant from writing this file.
export const SAID = 'maker-said.json';
const saidFile = () => path.join(BRAIN, SAID); export const readSaid = () => { try { return JSON.parse(fs.readFileSync(saidFile(), 'utf8')) || {} } catch { return {} } };
export const writeSaid = s => { fs.mkdirSync(BRAIN, { recursive: true }); fs.writeFileSync(saidFile(), JSON.stringify(s, null, 2) + '\n'); };
// what a correction or a decision sounds like
const SAYS = [/^(no|nope|not that|wrong)\b[,.!:\s]/i, /\b(don'?t|do not|never|always|stop|avoid)\b/i, /\buse\b[^.]{1,60}\b(not|instead of|rather than)\b/i, /\btoo (fast|slow|loud|quiet|long|short|dark|bright|big|small|busy|much|many|chubby|skinny|thin|generic|glossy|ai|stiff)\b/i,
  /\b(slower|faster|louder|quieter|darker|brighter|bigger|smaller|shorter|longer)\b/i, /\bfrom now on\b/i, /\bi (love|loved|hate|hated|like|liked|don'?t like|prefer)\b/i, /\b(approved?|that's it|perfect, keep)\b/i, /\binstead\b/i, /\bmust (look|be|sound|stay)\b/i];
const ODY = /odysseus/i; // every Odysseus chat runs the skill's own scripts by their path, which names it; "project.json" alone is any Node repo
const clean = s => s.replace(/<(system-reminder|command-[\w-]+|local-command-stdout)>[\s\S]*?<\/\1>/g, '').replace(/\s+/g, ' ').trim();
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
export const CHAT_ID = /^[\w-]+$/;
// the maker's free text, read one way by every gate that waits for their words (spend.mjs, rights.mjs): straight quotes, one space
export const flat = t => String(t ?? '').replace(/[\u2018\u2019\u02BC\u0060\u00B4]/g, "'").replace(/\s+/g, ' ').trim();
// a word that turns a sentence round, every "n't" too
export const NEG = /(?<!\p{L})(?:no|nor|not|none|never|nobody|nothing|neither|cannot|cant|without|\p{L}+n't|dont|isnt|wont|nope|nah|nein|nicht|kein\p{L}*|non|pas|nada|нет|не|nahi|नहीं)(?!\p{L})/iu;
// the chat's log: ~/.claude/projects/<folder>/<session id>.jsonl (CLAUDE_CONFIG_DIR moves it). Read by tokens.mjs and spend.mjs too.
export function logFile(id) {
  if (!CHAT_ID.test(String(id || ''))) return ''; // an id, never a path: a log somewhere else is not the maker's chat
  const base = path.join(process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude'), 'projects');
  if (!fs.existsSync(base)) return '';
  for (const d of fs.readdirSync(base)) { const f = path.join(base, d, id + '.jsonl'); if (fs.existsSync(f)) return f; }
  return '';
}
// every message the maker typed (or picked in a question box), with what the assistant had shown them since their last one:
// [{ text, at, id, picked, shown }]. A helper's instructions, a summary of the chat, tool output and notices are also logged as
// "user", but an assistant or the program wrote them: never the maker's words.
export function turns(jsonl) { const r = reader(); for (const l of jsonl.split('\n')) r.push(l); return r.out; }
// the same, a line at a time: a long chat's log is bigger than the longest string Node can hold
export const turnsIn = file => { const r = reader(); eachLine(file, 0, l => { r.push(l); }); return r.out; };
function reader() {
  const out = [], boxes = new Set(); let shown = '';
  const push = line => {
    let e; try { e = JSON.parse(line) } catch { return }
    if (!e || e.isSidechain) return;
    const c = e.message?.content, parts = Array.isArray(c) ? c : [];
    if (e.type === 'assistant') {
      for (const p of typeof c === 'string' ? [{ type: 'text', text: c }] : parts) if (p.type === 'text') shown += '\n' + p.text; else if (p.type === 'tool_use' && p.name === 'AskUserQuestion') { boxes.add(p.id); shown += '\n' + JSON.stringify(p.input).replace(/\\[nt]/g, ' ') }
      return;
    }
    if (e.type !== 'user' || e.isMeta || e.isCompactSummary || e.isVisibleInTranscriptOnly || (e.origin?.kind && e.origin.kind !== 'human')) return;
    const picked = parts.some(p => p.type === 'tool_result' && boxes.has(p.tool_use_id)) && e.toolUseResult?.answers;
    if (e.toolUseResult && !picked) return;
    const text = picked ? Object.values(e.toolUseResult.answers).flat().join(', ') : clean(typeof c === 'string' ? c : parts.filter(p => p.type === 'text').map(p => p.text).join(' '));
    if (!text || /^(<|\[Request interrupted)/.test(text)) return;
    out.push({ text, at: e.timestamp || '', id: e.uuid || '', picked: !!picked, shown }); shown = '';
  };
  return { out, push };
}
// only the maker's own words, one entry a message or picked answer
export const typed = jsonl => turns(jsonl).map(t => t.text);
export const said = jsonl => [...new Set(turns(jsonl).filter(t => !t.picked && t.text.length >= 6 && t.text.length <= 400 && SAYS.some(r => r.test(t.text))).map(t => t.text))];
async function propose(list, source) {
  const B = await import('./brain-store.js'), d = await B.open(); let n = 0;
  for (const t of list) { const text = `The maker said: "${t}"`.replace(/\s+/g, ' ').trim(); if (!d.prepare('SELECT 1 FROM lessons WHERE text = ?').get(text)) { B.propose(d, text, source); n++ } }
  return n;
}

if (process.argv[1] && ((a, b) => { try { return fs.realpathSync(path.resolve(a)) === fs.realpathSync(b) } catch { return path.resolve(a) === b } })(process.argv[1], fileURLToPath(import.meta.url))) {
  const a = process.argv.slice(2);
  if (a[0] === '--hook') {
    // never stops the chat: any fault is swallowed and the exit is 0
    try {
      if (String(process.env.ODYSSEUS_HARVEST || '').toLowerCase() !== 'off') {
        const inp = JSON.parse(fs.readFileSync(0, 'utf8')), f = inp.transcript_path;
        if (f && fs.existsSync(f)) {
          const sf = path.join(BRAIN, 'harvest.json'); let st = {}; try { st = JSON.parse(fs.readFileSync(sf, 'utf8')) } catch {}
          const seen = st[f] || { at: 0, ody: false }, size = fs.statSync(f).size;
          if (size > seen.at) {
            // the place is saved first, so a failure never makes the next run read the whole log again
            const save = ody => { st[f] = { at: size, ody }; fs.mkdirSync(BRAIN, { recursive: true }); fs.writeFileSync(sf, JSON.stringify(st)) };
            const MAX = +process.env.ODYSSEUS_HARVEST_MAX || 4e6, fd = fs.openSync(f, 'r');
            try {
              // did this chat touch Odysseus? read in 1 MB pieces, never the whole log as one string
              let ody = seen.ody; for (let p = seen.at, b = Buffer.alloc(1 << 20); !ody && p < size; p += b.length - 256) { const n = fs.readSync(fd, b, 0, b.length, p); ody = ODY.test(b.toString('utf8', 0, n)); if (n < b.length) break }
              save(ody);
              if (ody) { const from = Math.max(seen.at, size - MAX), buf = Buffer.alloc(size - from); fs.readSync(fd, buf, 0, buf.length, from); await propose(said(buf.toString('utf8')), 'harvest ' + path.basename(f)) } // only the newest MAX bytes
            } finally { fs.closeSync(fd) }
          }
        }
      }
    } catch {}
    process.exit(0);
  }
  try {
    const f = a.find(x => !x.startsWith('--')); if (!f || !fs.existsSync(f)) throw Error('node scripts/harvest.mjs <session.jsonl> [--propose]  |  --hook');
    const list = said(fs.readFileSync(f, 'utf8'));
    console.log(list.length ? `${list.length} correction(s) or decision(s):\n${list.map(t => '  - ' + t).join('\n')}` : 'Nothing that reads as a correction or a decision.');
    if (a.includes('--propose')) { const n = await propose(list, 'harvest ' + path.basename(f)); console.log(`${n} proposed as new lessons (the rest were already in the brain). The maker approves or drops each: node scripts/brain.mjs status`) }
  } catch (e) { console.error(String(e?.message || e).replace(/\.$/, '')); process.exit(1) }
}
