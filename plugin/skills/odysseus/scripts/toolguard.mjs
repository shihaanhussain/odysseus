#!/usr/bin/env node
// The guard: run by the plugin's PreToolUse hook (plugin/hooks/hooks.json) before every tool call, so Odysseus's rules hold even when
// the agent forgets them. It never blocks on its own: when a rule would be broken it has Claude Code ask the maker, with the reason.
//   - posting or publishing anywhere: Odysseus never posts; the maker does
//   - a paid generation with no `spend.mjs <project> --check` passed in the last 10 minutes, in this chat, for this project: the
//     price is said before every spend (a check made in another chat, or for a project this chat is not working in, does not count)
//   - a destructive command (deleting folders in any shape guard-shell.js reads, force push, hard reset, git clean): nothing is deleted without the maker's yes
//   - a key or password written out in a command or a connector call (it would sit in the chat log and may leave the machine): shown masked
//   - a delete or a move of something outside the open project's folder (for a move the temp and Old folders are allowed; for both, ODYSSEUS_GUARD_FOLDERS),
//     also in loops, pipes, brackets and other shells (guard-shell.js), and one whose place cannot be known
//   - any other command with a delete word in it, unless every target is written out and is one file inside the project (unproven, guard-shell.js)
//   - the maker's private words (a name, an address) or an email or phone number on their way out: a connector call, a web search, a curl
//   - the maker's own ask-first rules (in the brain, guard-rules.json): added after the maker rejects an action and says never again
// ODYSSEUS_GUARD=off turns it off. Anything it cannot read lets the tool run: a broken guard must never stop the maker's work.
//   node scripts/toolguard.mjs --replay commands.txt [--in <project>]   past shell commands, one a line: how many it would have asked about, and which
//   node scripts/toolguard.mjs --rule "<words>" --why "<the maker's reason>"   ask first whenever a command or tool name holds every word (with the maker's yes)
//   node scripts/toolguard.mjs --rules | --unrule <number>                     list them; take one off
//   node scripts/toolguard.mjs --private "<a name or detail>" [--but "gmail notion"]   ask before it leaves this machine, except to those tools
//   node scripts/toolguard.mjs --private-list | --unprivate <number>            list them (masked); take one off
//   node scripts/toolguard.mjs --keep <file or folder>                          a checked copy in the Old folder beside it, before a delete; deletes nothing
// Built from: garrytan/gstack (MIT, a destructive-command hook measured on past commands), anthropics/claude-plugins-official (hooks in a plugin).
// Ideas only, our own code: coo-quack/sensitive-canary (MIT) and pipelab-org/pipelock (Apache-2.0), keys kept out of what an agent sends;
// IgorGanapolsky/ThumbGate (MIT), a rejected action becomes a check before the next one; justi/claude-code-project-boundary (MIT), deletes
// and moves kept inside the project; termaxa/termaxa (Apache-2.0), what a delete would take is said first, with a copy; DavidCarliez/cover
// (Apache-2.0), private names kept out of cloud calls.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { find } from './hud.mjs';
import { touches, unproven } from './guard-shell.js';
export { touches };

export const STAMP = () => path.join(process.env.ODYSSEUS_BRAIN || path.join(os.homedir(), '.odysseus'), 'spend-checked.json');
const FRESH = 10 * 60 * 1000;
// shell commands that remove or overwrite work for good; each with the reason said to the maker
const DESTRUCTIVE = [
  [/(^|[;&|]\s*|\b(?:sudo|xargs)\s+)rm\s+(-[a-z]*[rf][a-z]*\s+)+/im, 'deletes files or folders for good'],
  [/\bRemove-Item\b[^;|]*-(Recurse|r)\b/i, 'deletes a folder and everything in it for good'],
  [/(^|[;&|]\s*)(rd|rmdir)\s+\/s\b/im, 'deletes a folder and everything in it for good'],
  [/(^|[;&|]\s*)del\s+(\/[a-z]\s+)*\/s\b/im, 'deletes files in every subfolder for good'],
  [/\bgit\s+push\b[^;|]*\s(--force\b|-f\b|--force-with-lease\b)/i, 'force-pushes, which can overwrite other people\'s work on the server'],
  [/\bgit\s+reset\s+--hard\b/i, 'throws away uncommitted work'],
  [/\bgit\s+clean\s+-[a-z]*f/i, 'deletes every untracked file'],
  [/\bgit\s+(checkout|restore)\s+(--\s+)?\.(\s|$)/i, 'throws away every uncommitted change'],
  [/\bgit\s+branch\s+-D\b/i, 'deletes a branch that may not be merged'],
  [/(^|[;&|]\s*|\bsudo\s+)(mkfs(\.\w+)?\s+\/dev\/|format(\.com)?\s+[a-z]:)/im, 'formats a drive'],
  [/\bdrop\s+(table|database)\b/i, 'deletes a database table for good'],
];
// tools that post, publish or reply in public: by name, in any connector
const POSTING = /(^|_)(publish|social_post_publish|instagram_publish\w*|post_publish|video_upload|update_video\w*|reply_to_comment|send_message|send_email|create_post|tweet|upload_video)(_|$)/i;
// tools that spend money or credits making something; quotes, estimates, lists and reads are not spending
const PAID = /(generate|text_to_speech|\btts\b|speech|upscale|voice_clone|voiceover|_music|sound_effect|create_video|video_extend|animate|restyle|relight|lipsync|talking)/i;
// free when one whole word of the name is one of these ("models3d_generate" is not free: "models" is not a word of it)
const FREE_WORDS = new Set('estimate estimates quote cost costs price balance list get status search show read help guide poll wait check simulate'.split(' '));
const FREE = { test: n => n.toLowerCase().split(/[^a-z0-9]+/).some(w => FREE_WORDS.has(w)) };

export const RULES = () => path.join(process.env.ODYSSEUS_BRAIN || path.join(os.homedir(), '.odysseus'), 'guard-rules.json');
export const rules = () => { try { const r = JSON.parse(fs.readFileSync(RULES(), 'utf8')); return Array.isArray(r) ? r.filter(x => x && typeof x.words === 'string' && x.words.trim() && typeof x.why === 'string') : [] } catch { return [] } };
const words = s => String(s).toLowerCase().split(/[^a-z0-9.+#-]+/).filter(Boolean);
// the maker's own rule: every word of it is a whole word of the command or the tool's name
const ruled = text => { const have = new Set(words(text)); for (const r of rules()) { const w = words(r.words); if (w.length && w.every(x => have.has(x))) return `The maker's rule: ${r.why} (rule "${r.words}"; node scripts/toolguard.mjs --rules lists them).` } return null };
// a cheap first look, so the leak patterns (upkeep.mjs, one list for the whole skill) load only when something key-shaped is there
const KEYISH = /sk-|gh[pousr]_|AKIA|AIza|xox[abprs]-|_live_|eyJ|:\/\/[^\s/@]+:[^\s/@]+@|key|secret|token|passw|pwd|pat|bearer|auth/i;
async function keyIn(text, connector) {
  if (!KEYISH.test(text)) return null;
  const { findLeaks } = await import('./upkeep.mjs');
  // a signed media link carries a login-shaped token on purpose: connectors hand them out and must get them back whole
  const hit = findLeaks(text).find(x => x.type === 'secret' && !(connector && /JWT|web address/.test(x.kind)));
  return hit ? `This ${connector ? 'connector call' : 'command'} carries what looks like ${hit.kind}, written out: ${hit.masked}. It would stay in the chat log${connector ? ' and go to that service' : ' and may leave the machine'}. A key belongs in an environment variable the maker sets; ask the maker first.` : null;
}
// ---- what a command deletes or moves, and where that is (the shell is read in guard-shell.js)
// PowerShell by the tool's name, or by how the command starts (a past command in a list has no tool's name)
const isPS = (tool, cmd) => tool === 'PowerShell' || /^\s*(foreach\s*\(|\$\w+\s*=|(get|remove|move|set)-\w+\b)/i.test(cmd);
const isIn = (a, b) => { const r = path.relative(path.resolve(b), path.resolve(a)); return !r || (!r.startsWith('..') && !path.isAbsolute(r)) };
const TOUCHES = /\b(rm|del|erase|rd|rmdir|unlink|shred|ri|mv|mi|move|remove-item|move-item)\b|\s-delete\b/i;
// a delete that goes through folders, in any shape the list above does not see (a loop, brackets, a pipe, another shell, the flag last)
function deep(cmd, cwd, ps) {
  if (!TOUCHES.test(cmd) || !touches(cmd, cwd, ps).some(t => t.deep)) return null;
  return `This command deletes a folder, or files in every subfolder, and everything in it for good. Odysseus deletes nothing without the maker's yes (and moves to an Old folder when it can).${preview(cmd, cwd, ps)}`;
}
// inside an Odysseus project, a delete or a move that reaches past the project's folder is asked about
function outside(cmd, cwd, ps) {
  if (!TOUCHES.test(cmd)) return null;
  const home = cwd && find(cwd); if (!home) return null;
  const real = p => { try { return fs.realpathSync(p) } catch { return p } };
  const free = [home, os.tmpdir(), process.env.TEMP, process.env.TMPDIR, ...(process.platform === 'win32' ? [] : ['/tmp']), ...(process.env.ODYSSEUS_GUARD_FOLDERS || '').split(path.delimiter)].filter(Boolean), ok = p => free.some(d => isIn(p, d) || isIn(real(p), real(d)));
  for (const t of touches(cmd, cwd, ps)) {
    const p = t.from.find(x => !ok(x)); if (p) return `This command would ${t.verb} ${p}, which is outside this project's folder (${home}). ${took(p)}Ask the maker first.`;
    if (t.to && !ok(t.to) && !/[\\/]old([\\/]|$)/i.test(t.to)) return `This command would move ${t.from.map(x => path.basename(x)).join(', ') || 'something'} to ${t.to}, outside this project's folder (${home}). Ask the maker first (an Old folder passes).`;
    if (t.unknown.length) return `This command would ${t.verb} something whose place cannot be known before it runs (${t.unknown[0].slice(0, 80)}), so it may be outside this project's folder (${home}). Write the path out, or ask the maker first.`;
  }
  return null;
}
// the last word on deletes: quiet only when it is proven harmless, and a command that cannot be read is not
function proof(cmd, cwd = process.cwd(), ps) {
  let why; const home = find(cwd) || path.resolve(cwd); try { why = unproven(cmd, cwd, home, (process.env.ODYSSEUS_GUARD_FOLDERS || '').split(path.delimiter).filter(Boolean), ps) } catch { why = 'the command could not be read' }
  return why ? `This command holds a delete, and it is not certain that it takes only single files inside this project: ${why}. Name each file by its path in a command of its own, or ask the maker first.` : null;
}
const tried = f => { try { return f() } catch { return null } }; // a reader that stumbles leaves the decision to proof()
const size = n => n >= 1e9 ? (n / 1e9).toFixed(1) + ' GB' : n >= 1e6 ? (n / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
// what a path holds: files and bytes, stopped after 20,000 files or 1.5 seconds so the ask never waits long
export function holds(p) {
  let n = 0, bytes = 0, newest = 0, more = false; const t0 = Date.now();
  const walk = x => { if (more) return; const st = fs.lstatSync(x); if (st.isDirectory()) { for (const e of fs.readdirSync(x)) { if (n >= 20000 || Date.now() - t0 > 1500) { more = true; return } walk(path.join(x, e)) } } else { n++; bytes += st.size; newest = Math.max(newest, st.mtimeMs) } };
  try { walk(p) } catch { if (!n) return null } return { files: n, bytes, newest, more };
}
const took = p => { if (!fs.existsSync(p)) return 'nothing is there now. '; const h = holds(p); return h ? `${h.more ? 'At least ' : ''}${h.files} file${h.files === 1 ? '' : 's'}, ${size(h.bytes)}${h.newest ? ', newest changed ' + new Date(h.newest).toISOString().slice(0, 10) : ''}. ` : '' };
// what a destructive command would take, and the way to keep a copy first
export function preview(cmd, cwd = process.cwd(), ps = false) {
  const del = touches(cmd, cwd, ps).filter(t => t.verb === 'delete').flatMap(t => t.from).slice(0, 3);
  if (del.length) return ` It would take: ${del.map(p => `${path.basename(p) || p}: ${took(p).trim()}`).join(' ')}${del.some(p => fs.existsSync(p)) ? ` To keep a copy first: node scripts/toolguard.mjs --keep "${del.find(p => fs.existsSync(p))}"` : ''}`;
  if (/\bgit\s+(reset|clean|checkout|restore)\b/i.test(cmd)) { const q = spawnSync('git', ['status', '--porcelain'], { cwd: fs.existsSync(cwd) ? cwd : undefined, encoding: 'utf8', timeout: 3000 }); if (q.status === 0) { const l = q.stdout.split('\n').filter(Boolean), u = l.filter(x => x.startsWith('??')).length; return ` Now in this folder: ${l.length - u} changed and ${u} untracked files${l.length ? '; git stash -u keeps them all' : ''}.` } }
  return '';
}
// a checked copy in the Old folder beside it; nothing is deleted
export function keep(p) {
  p = path.resolve(p); if (!fs.existsSync(p)) throw Error(`There is nothing at ${p}`);
  const e = path.parse(p), to = path.join(e.dir, 'Old', `${e.name}-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}${e.ext}`);
  fs.mkdirSync(path.dirname(to), { recursive: true }); fs.cpSync(p, to, { recursive: true, errorOnExist: true, force: false });
  const list = (d, r = '') => fs.statSync(path.join(d, r)).isDirectory() ? fs.readdirSync(path.join(d, r)).flatMap(x => list(d, path.join(r, x))) : [r], files = list(p), bad = files.filter(r => !fs.readFileSync(path.join(p, r)).equals(fs.readFileSync(path.join(to, r))));
  if (bad.length) throw Error(`The copy at ${to} differs in ${bad.length} files: do not delete the original`);
  return { to, files: files.length };
}

// ---- the maker's private words
export const PRIVATE = () => path.join(process.env.ODYSSEUS_BRAIN || path.join(os.homedir(), '.odysseus'), 'guard-private.json');
export const privates = () => { try { const r = JSON.parse(fs.readFileSync(PRIVATE(), 'utf8')); return Array.isArray(r) ? r.filter(x => x && typeof x.text === 'string' && x.text.trim()) : [] } catch { return [] } };
const hide = t => `${t.trim()[0]}*** (${t.trim().length} characters)`;
const SENDS = /\b(curl|wget|iwr|irm|invoke-webrequest|invoke-restmethod|gh|scp|rsync|rclone|ftp)\b/i;
async function personal(tool, t, shell, mcp) {
  const web = /^Web(Search|Fetch)$/.test(tool); if (!web && !mcp && !(shell && SENDS.test(t.command || ''))) return null;
  let text = shell ? String(t.command) : JSON.stringify(t); try { text += ' ' + decodeURIComponent(text) } catch {}
  const flat = ' ' + text.toLowerCase().replace(/\+/g, ' ').replace(/[\s_]+/g, ' ') + ' ', name = tool.toLowerCase(), where = web ? 'web search or page request' : mcp ? 'connector call' : 'command';
  for (const p of privates()) { if (words(p.but || '').some(w => name.includes(w))) continue; const n = p.text.toLowerCase().trim().replace(/\s+/g, ' '), i = flat.indexOf(n); if (i > 0 && !/[a-z0-9]/.test(flat[i - 1]) && !/[a-z0-9]/.test(flat[i + n.length] || ' ')) return `This ${where} carries something the maker marked private: ${hide(p.text)}. Leave it out, or ask the maker first.` }
  if (web) { const { findLeaks } = await import('./upkeep.mjs'), h = findLeaks(text).find(x => x.type === 'personal'); if (h) return `This ${where} carries ${h.kind}: ${h.masked}. Leave it out, or ask the maker first.` }
  return null;
}
// everything the hook checks: the maker's own rules, a key written out, then Odysseus's three rules (judge)
export async function guard(input, now = Date.now()) {
  const tool = String(input?.tool_name || ''), t = input?.tool_input || {}, shell = /^(Bash|PowerShell)$/.test(tool), mcp = tool.startsWith('mcp__'), cmd = String(t.command || ''), ps = isPS(tool, cmd);
  return ruled(shell ? t.command || '' : tool.replace(/_/g, ' ')) || await keyIn(shell ? String(t.command || '') : mcp ? JSON.stringify(t) : '', mcp) || await personal(tool, t, shell, mcp) || judge(input, now) || (shell ? tried(() => outside(cmd, input?.cwd, ps)) || tried(() => deep(cmd, input?.cwd || process.cwd(), ps)) || proof(cmd, input?.cwd, ps) : null);
}
export function judge(input, now = Date.now()) {
  const tool = String(input?.tool_name || ''), t = input?.tool_input || {};
  if (/^(Bash|PowerShell)$/.test(tool)) {
    // quoted text (a commit message, an echo) is words, not a command
    const cmd = String(t.command || '').replace(/"(?:[^"\\]|\\.)*"|'[^']*'/g, '""');
    for (const [re, why] of DESTRUCTIVE) if (re.test(cmd)) return `This command ${why}. Odysseus deletes nothing without the maker's yes (and moves to an Old folder when it can).${preview(String(t.command || ''), input?.cwd, isPS(tool, String(t.command || '')))}`;
    return null;
  }
  if (!tool.startsWith('mcp__')) return null;
  const name = tool.split('__').slice(2).join('__') || tool;
  if (POSTING.test(name)) return 'Odysseus never posts, publishes or replies for the maker: the maker does. Ask the maker first.';
  if (PAID.test(name) && !FREE.test(name) && t.quoteOnly !== true && t.quote_only !== true && t.dry_run !== true) {
    let s = null; try { s = JSON.parse(fs.readFileSync(STAMP(), 'utf8')) } catch {}
    if (!s || !(now - s.at < FRESH)) return `This tool may spend money or credits, and no price was checked in the last 10 minutes: tell the maker the price, then run node scripts/spend.mjs <project> --check <amount> before the call (guides/money.md).`;
    // a check counts only in the chat that ran it, and only for work under the project it named (a chat working elsewhere asks again)
    const sid = String(input?.session_id || process.env.CLAUDE_CODE_SESSION_ID || '');
    if (s.session && sid && s.session !== sid) return `This tool may spend money or credits, and the last price check was made in another chat: tell the maker the price here, then run node scripts/spend.mjs <project> --check <amount> before the call (guides/money.md).`;
    const inside = (a, b) => { const r = path.relative(path.resolve(b), path.resolve(a)); return !r || (!r.startsWith('..') && !path.isAbsolute(r)) };
    if (s.project && input?.cwd && !inside(input.cwd, s.project) && !inside(s.project, input.cwd)) return `This tool may spend money or credits, and the last price check was for another project (${path.basename(s.project)}): tell the maker this one's price, then run node scripts/spend.mjs <project> --check <amount> before the call (guides/money.md).`;
  }
  return null;
}
const ask = why => JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'ask', permissionDecisionReason: `Odysseus guard: ${why}` } });

async function replay(file, cwd) {
  if (!file || !fs.existsSync(file)) { console.error('node scripts/toolguard.mjs --replay commands.txt   (one shell command a line)'); process.exit(1) }
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/).map(s => s.trim()).filter(Boolean), hits = [];
  const { maskAll } = await import('./upkeep.mjs'); // a past command is shown with any key in it masked
  for (const c of lines) { const w = await guard({ tool_name: 'Bash', cwd, tool_input: { command: c } }); if (w) hits.push(`  ${maskAll(c).slice(0, 90)}\n    ${w.split('. ')[0]}`) }
  console.log(`${lines.length} commands: ${hits.length} would ask${hits.length ? '\n' + hits.join('\n') : ''}\nRead each one: a command asked about that was safe is a false alarm; a harmful one not listed is a miss. Both are worth a line in an issue.`);
}

if (process.argv[1] && ((a, b) => { try { return fs.realpathSync(path.resolve(a)) === fs.realpathSync(b) } catch { return path.resolve(a) === b } })(process.argv[1], fileURLToPath(import.meta.url))) {
  const a = process.argv.slice(2);
  const opt = k => { const i = a.indexOf(k); return i < 0 ? undefined : a[i + 1] }, saveRules = r => { fs.mkdirSync(path.dirname(RULES()), { recursive: true }); fs.writeFileSync(RULES(), JSON.stringify(r, null, 2) + '\n') };
  const list = r => r.length ? r.map((x, i) => `${i + 1}. ${x.words}: ${x.why}`).join('\n') : 'No rules of the maker\'s own yet (node scripts/toolguard.mjs --rule "<words>" --why "<reason>").';
  if (a[0] === '--replay') await replay(a[1], opt('--in'));
  else if (a[0] === '--rules') console.log(list(rules()));
  else if (a[0] === '--rule') {
    const w = String(opt('--rule') || '').trim(), why = opt('--why');
    if (!w || w.startsWith('--') || !why || why.startsWith('--') || !words(w).length) { console.error('Give the words and the maker\'s reason: node scripts/toolguard.mjs --rule "<words>" --why "<reason>"'); process.exit(1) }
    const r = [...rules(), { words: w, why: String(why).trim().replace(/\.$/, ''), at: new Date().toISOString().slice(0, 10) }]; saveRules(r); console.log(`Added. The guard now asks the maker first when a command or tool name holds: ${words(w).join(', ')}\n${list(r)}`);
  } else if (a[0] === '--unrule') {
    const r = rules(), n = +a[1]; if (!Number.isInteger(n) || n < 1 || n > r.length) { console.error(`Give the rule's number, 1 to ${r.length}: node scripts/toolguard.mjs --rules lists them`); process.exit(1) }
    const [gone] = r.splice(n - 1, 1); saveRules(r); console.log(`Taken off: ${gone.words}\n${list(r)}`);
  } else if (a[0] === '--private-list') { const r = privates(); console.log(r.length ? r.map((x, i) => `${i + 1}. ${hide(x.text)}${x.but ? ' (allowed to: ' + x.but + ')' : ''}`).join('\n') : 'Nothing marked private yet (node scripts/toolguard.mjs --private "<a name or detail>").');
  } else if (a[0] === '--private' || a[0] === '--unprivate') {
    const save = r => { fs.mkdirSync(path.dirname(PRIVATE()), { recursive: true }); fs.writeFileSync(PRIVATE(), JSON.stringify(r, null, 2) + '\n') }, r = privates();
    if (a[0] === '--private') { const text = String(a[1] || '').trim(), but = opt('--but'); if (text.length < 3 || text.startsWith('--')) { console.error('Give the name or detail, 3 letters or more: node scripts/toolguard.mjs --private "<name>" [--but "gmail"]'); process.exit(1) } save([...r.filter(x => x.text.toLowerCase() !== text.toLowerCase()), { text, ...(but && !but.startsWith('--') ? { but } : {}) }]); console.log(`Marked private: ${hide(text)}. The guard asks before it leaves this machine${but ? ', except to: ' + but : ''}. It is kept in the brain folder only.`) }
    else { const n = +a[1]; if (!Number.isInteger(n) || n < 1 || n > r.length) { console.error(`Give its number, 1 to ${r.length}: node scripts/toolguard.mjs --private-list`); process.exit(1) } const [x] = r.splice(n - 1, 1); save(r); console.log('Taken off: ' + hide(x.text)) }
  } else if (a[0] === '--keep') {
    try { if (!a[1]) throw Error('Name the file or folder: node scripts/toolguard.mjs --keep <path>'); const k = keep(a[1]); console.log(`${k.files} file${k.files === 1 ? '' : 's'} copied and checked: ${k.to}\nNothing was deleted.`) } catch (e) { console.error(String(e.message)); process.exit(1) }
  } else {
    // the hook: read the tool call from stdin; print an ask, or nothing; always exit 0 so a fault never stops the tool
    let raw = ''; try { raw = fs.readFileSync(0, 'utf8') } catch {}
    try { if (String(process.env.ODYSSEUS_GUARD || '').toLowerCase() !== 'off') { const w = await guard(JSON.parse(raw)); if (w) process.stdout.write(ask(w)) } } catch {}
    process.exit(0);
  }
}
