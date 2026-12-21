#!/usr/bin/env node
// The guard: run by the plugin's PreToolUse hook (plugin/hooks/hooks.json) before every tool call, so Odysseus's rules hold even when
// the agent forgets them. It never blocks on its own: when a rule would be broken it has Claude Code ask the maker, with the reason.
//   - posting or publishing anywhere: Odysseus never posts; the maker does
//   - a paid generation with no `spend.mjs <project> --check` passed in the last 10 minutes, in this chat, for this project: the
//     price is said before every spend (a check made in another chat, or for a project this chat is not working in, does not count)
//   - a destructive command (deleting folders, force push, hard reset, git clean): nothing is deleted without the maker's yes
//   - a key or password written out in a command or a connector call (it would sit in the chat log and may leave the machine): shown masked
//   - the maker's own ask-first rules (in the brain, guard-rules.json): added after the maker rejects an action and says never again
// ODYSSEUS_GUARD=off turns it off. Anything it cannot read lets the tool run: a broken guard must never stop the maker's work.
//   node scripts/toolguard.mjs --replay commands.txt      past shell commands, one a line: how many it would have asked about, and which
//   node scripts/toolguard.mjs --rule "<words>" --why "<the maker's reason>"   ask first whenever a command or tool name holds every word (with the maker's yes)
//   node scripts/toolguard.mjs --rules | --unrule <number>                     list them; take one off
// Built from: garrytan/gstack (MIT, a destructive-command hook measured on past commands), anthropics/claude-plugins-official (hooks in a plugin).
// Ideas only, our own code: coo-quack/sensitive-canary (MIT) and pipelab-org/pipelock (Apache-2.0), keys kept out of what an agent sends;
// IgorGanapolsky/ThumbGate (MIT), a rejected action becomes a check before the next one.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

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
const KEYISH = /sk-|gh[pousr]_|github_pat_|AKIA|AIza|xox[abprs]-|_live_|PRIVATE KEY|eyJ|:\/\/[^\s/@]+:[^\s/@]+@|(api[_-]?key|secret|_key|token|passw(or)?d|pwd)\w*[\\"']*\s*[:=,\s]|\bbearer\s|\bauthorization\b/i;
async function keyIn(text, connector) {
  if (!KEYISH.test(text)) return null;
  const { findLeaks } = await import('./upkeep.mjs');
  // a signed media link carries a login-shaped token on purpose: connectors hand them out and must get them back whole
  const hit = findLeaks(text).find(x => x.type === 'secret' && !(connector && /JWT/.test(x.kind)));
  return hit ? `This ${connector ? 'connector call' : 'command'} carries what looks like ${hit.kind}, written out: ${hit.masked}. It would stay in the chat log${connector ? ' and go to that service' : ' and may leave the machine'}. A key belongs in an environment variable the maker sets; ask the maker first.` : null;
}
// everything the hook checks: the maker's own rules, a key written out, then Odysseus's three rules (judge)
export async function guard(input, now = Date.now()) {
  const tool = String(input?.tool_name || ''), t = input?.tool_input || {}, shell = /^(Bash|PowerShell)$/.test(tool), mcp = tool.startsWith('mcp__');
  return ruled(shell ? t.command || '' : tool.replace(/_/g, ' ')) || await keyIn(shell ? String(t.command || '') : mcp ? JSON.stringify(t) : '', mcp) || judge(input, now);
}
export function judge(input, now = Date.now()) {
  const tool = String(input?.tool_name || ''), t = input?.tool_input || {};
  if (/^(Bash|PowerShell)$/.test(tool)) {
    // quoted text (a commit message, an echo) is words, not a command
    const cmd = String(t.command || '').replace(/"(?:[^"\\]|\\.)*"|'[^']*'/g, '""');
    for (const [re, why] of DESTRUCTIVE) if (re.test(cmd)) return `This command ${why}. Odysseus deletes nothing without the maker's yes (and moves to an Old folder when it can).`;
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

async function replay(file) {
  if (!file || !fs.existsSync(file)) { console.error('node scripts/toolguard.mjs --replay commands.txt   (one shell command a line)'); process.exit(1) }
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/).map(s => s.trim()).filter(Boolean), hits = [];
  const { maskAll } = await import('./upkeep.mjs'); // a past command is shown with any key in it masked
  for (const c of lines) { const w = await guard({ tool_name: 'Bash', tool_input: { command: c } }); if (w) hits.push(`  ${maskAll(c).slice(0, 90)}\n    ${w.split('. ')[0]}`) }
  console.log(`${lines.length} commands: ${hits.length} would ask${hits.length ? '\n' + hits.join('\n') : ''}\nRead each one: a command asked about that was safe is a false alarm; a harmful one not listed is a miss. Both are worth a line in an issue.`);
}

if (process.argv[1] && ((a, b) => { try { return fs.realpathSync(path.resolve(a)) === fs.realpathSync(b) } catch { return path.resolve(a) === b } })(process.argv[1], fileURLToPath(import.meta.url))) {
  const a = process.argv.slice(2);
  const opt = k => { const i = a.indexOf(k); return i < 0 ? undefined : a[i + 1] }, saveRules = r => { fs.mkdirSync(path.dirname(RULES()), { recursive: true }); fs.writeFileSync(RULES(), JSON.stringify(r, null, 2) + '\n') };
  const list = r => r.length ? r.map((x, i) => `${i + 1}. ${x.words}: ${x.why}`).join('\n') : 'No rules of the maker\'s own yet (node scripts/toolguard.mjs --rule "<words>" --why "<reason>").';
  if (a[0] === '--replay') await replay(a[1]);
  else if (a[0] === '--rules') console.log(list(rules()));
  else if (a[0] === '--rule') {
    const w = String(opt('--rule') || '').trim(), why = opt('--why');
    if (!w || w.startsWith('--') || !why || why.startsWith('--') || !words(w).length) { console.error('Give the words and the maker\'s reason: node scripts/toolguard.mjs --rule "<words>" --why "<reason>"'); process.exit(1) }
    const r = [...rules(), { words: w, why: String(why).trim().replace(/\.$/, ''), at: new Date().toISOString().slice(0, 10) }]; saveRules(r); console.log(`Added. The guard now asks the maker first when a command or tool name holds: ${words(w).join(', ')}\n${list(r)}`);
  } else if (a[0] === '--unrule') {
    const r = rules(), n = +a[1]; if (!Number.isInteger(n) || n < 1 || n > r.length) { console.error(`Give the rule's number, 1 to ${r.length}: node scripts/toolguard.mjs --rules lists them`); process.exit(1) }
    const [gone] = r.splice(n - 1, 1); saveRules(r); console.log(`Taken off: ${gone.words}\n${list(r)}`);
  } else {
    // the hook: read the tool call from stdin; print an ask, or nothing; always exit 0 so a fault never stops the tool
    let raw = ''; try { raw = fs.readFileSync(0, 'utf8') } catch {}
    try { if (String(process.env.ODYSSEUS_GUARD || '').toLowerCase() !== 'off') { const w = await guard(JSON.parse(raw)); if (w) process.stdout.write(ask(w)) } } catch {}
    process.exit(0);
  }
}
