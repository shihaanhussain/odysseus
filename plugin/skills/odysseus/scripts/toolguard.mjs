#!/usr/bin/env node
// The guard: run by the plugin's PreToolUse hook (plugin/hooks/hooks.json) before every tool call, so Odysseus's rules hold even when
// the agent forgets them. It never blocks on its own: when a rule would be broken it has Claude Code ask the maker, with the reason.
//   - posting or publishing anywhere: Odysseus never posts; the maker does
//   - a paid generation with no `spend.mjs <project> --check` passed in the last 10 minutes, in this chat, for this project: the
//     price is said before every spend (a check made in another chat, or for a project this chat is not working in, does not count)
//   - a destructive command (deleting folders, force push, hard reset, git clean): nothing is deleted without the maker's yes
// ODYSSEUS_GUARD=off turns it off only with the maker's logged yes (node scripts/toolguard.mjs --off --said "their words" [--hours 24],
// kept in the brain's guard-off.json; --on ends it). Without it the switch is ignored and the guard says so.
//   node scripts/toolguard.mjs --post    the PostToolUse hook: a paid tool's own reported cost goes into the project's spend (spend.mjs)
//   node scripts/toolguard.mjs test Anything it cannot read lets the tool run: a broken guard must never stop the maker's work.
//   node scripts/toolguard.mjs --replay commands.txt      past shell commands, one a line: how many it would have asked about, and which
// Built from: garrytan/gstack (MIT, a destructive-command hook measured on past commands), anthropics/claude-plugins-official (hooks in a plugin).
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
// fail closed: every connector tool counts as paid unless it is on the free list below, so a new paid tool (edit_video,
// stitch_videos, swap_character, video_dubbing, models3d_rig, run_workflow ...) is asked about, never let through by a missed name
// tools that only arrange, read or drive the computer: a whole word of the name, or a whole server
const SAFE_WORDS = new Set('folder folders tag tags rename move share unshare pin unpin label labels comment comments draft drafts trash untrash delete like hide archive unarchive bookmarks feedback connect authorize profile settings defaults naming appearance mark watch unwatch notifications update execute look import export download navigate click screenshot type scroll'.split(' '));
const FREE_SERVERS = /^(Claude_Browser|claude-in-chrome|computer-use|playwright|claude-artifacts|terminal|visualize|scheduled-tasks|mcp-registry|headroom|craft-anything|ccd_\w+|claude-code-remote)$/;
export const paid = tool => { if (!String(tool).includes('__')) return !String(tool).toLowerCase().split(/[^a-z0-9]+/).some(x => FREE_WORDS.has(x) || SAFE_WORDS.has(x)); const [, server = '', ...rest] = String(tool).split('__'), name = rest.join('__') || server; if (FREE_SERVERS.test(server)) return false; const w = name.toLowerCase().split(/[^a-z0-9]+/); return !w.some(x => FREE_WORDS.has(x) || SAFE_WORDS.has(x)) };
// free when one whole word of the name is one of these ("models3d_generate" is not free: "models" is not a word of it)
const FREE_WORDS = new Set('estimate estimates quote cost costs price balance list get status search show read help guide poll wait check simulate'.split(' '));
const FREE = { test: n => n.toLowerCase().split(/[^a-z0-9]+/).some(w => FREE_WORDS.has(w)) };

export function judge(input, now = Date.now()) {
  const tool = String(input?.tool_name || ''), t = input?.tool_input || {};
  if (/^(Bash|PowerShell)$/.test(tool)) {
    // quoted text (a commit message, an echo) is words, not a command
    const cmd = String(t.command || '').replace(/"(?:[^"\\]|\\.)*"|'[^']*'/g, '""');
    for (const [re, why] of DESTRUCTIVE) if (re.test(cmd)) return `This command ${why}. Odysseus deletes nothing without the maker's yes (and moves to an Old folder when it can).`;
    return null;
  }
  // a connector tool: mcp__server__name, or a bare snake_case name (edit_video) from a host that drops the prefix; built-ins are CamelCase
  const bare = !tool.startsWith('mcp__') && /^[a-z0-9]+(_[a-z0-9]+)+$/i.test(tool);
  if (!tool.startsWith('mcp__') && !bare) return null;
  const name = bare ? tool : tool.split('__').slice(2).join('__') || tool;
  if (POSTING.test(name)) return 'Odysseus never posts, publishes or replies for the maker: the maker does. Ask the maker first.';
  if (paid(tool) && t.quoteOnly !== true && t.quote_only !== true && t.dry_run !== true) {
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
// the off switch counts only with the maker's logged yes, still in time
export const OFF = () => path.join(process.env.ODYSSEUS_BRAIN || path.join(os.homedir(), '.odysseus'), 'guard-off.json');
export function guardOff(now = Date.now()) {
  const asked = String(process.env.ODYSSEUS_GUARD || '').toLowerCase() === 'off'; if (!asked) return { ok: false, asked };
  try { const o = JSON.parse(fs.readFileSync(OFF(), 'utf8')); return { ok: !!o.said && now < o.until, asked } } catch { return { ok: false, asked } }
}
// the cost a paid tool reports about itself (credits, cost, charged ...), found anywhere in its reply
export function reportedCost(resp) {
  let o = resp; if (typeof o === 'string') { try { o = JSON.parse(o) } catch { const m = o.match(/"?(credits_?(used|spent|charged)?|cost|charged|price)"?\s*[:=]\s*(\d+(\.\d+)?)/i); return m ? { amount: +m[3], unit: 'credits' } : null } }
  if (Array.isArray(o)) { for (const x of o) { const r = reportedCost(x && x.text !== undefined ? x.text : x); if (r) return r } return null }
  if (!o || typeof o !== 'object') return null;
  for (const [k, v] of Object.entries(o)) if (/^(credits?(_?(used|spent|charged|cost))?|cost|charged|price|amount_charged)$/i.test(k) && typeof v === 'number' && v >= 0) return { amount: v, unit: /dollar|usd|price|cost/i.test(k) && o.currency ? String(o.currency).toLowerCase() : 'credits' };
  for (const v of Object.values(o)) { const r = v && typeof v === 'object' ? reportedCost(v) : null; if (r) return r }
  return null;
}
// PostToolUse: a paid call's own reported cost goes into the spend of the project its price check named (src: tool)
export function recordCost(input) {
  if (!paid(String(input?.tool_name || '')) || input?.tool_input?.quoteOnly === true) return null;
  const c = reportedCost(input?.tool_response); if (!c) return null;
  let st = null; try { st = JSON.parse(fs.readFileSync(STAMP(), 'utf8')) } catch {} if (!st || !st.project) return null;
  const f = path.join(st.project, 'project.json'), p = JSON.parse(fs.readFileSync(f, 'utf8'));
  const row = { amount: c.amount, unit: c.unit, tool: String(input.tool_name).split('__').slice(2).join('__') || String(input.tool_name), what: 'reported by the tool', src: 'tool', date: new Date().toISOString().slice(0, 10), at: Date.now() };
  p.spend = [...(p.spend || []), row]; fs.writeFileSync(f, JSON.stringify(p, null, 2) + '\n'); return row;
}
function selfTest() {
  const ok = [], bad = [], T = (t, c) => (c ? ok : bad).push(t);
  for (const n of ['edit_video', 'expand_video', 'stitch_videos', 'swap_character', 'video_dubbing', 'models3d_rig', 'run_workflow', 'video_vfx', 'images_retouch', 'generate_video']) T('paid, fails closed: ' + n, paid('mcp__4fe113a4-x__' + n));
  for (const n of ['list_models', 'get_task', 'estimate_cost', 'video_models_list', 'creations_search', 'folders_create', 'tags_assign']) T('free: ' + n, !paid('mcp__4fe113a4-x__' + n));
  T('free server: the browser', !paid('mcp__Claude_Browser__computer'));
  T('a bare tool name with no mcp__ prefix asks too (edit_video)', /may spend money/.test(judge({ tool_name: 'edit_video', tool_input: {} }) || '') && /never posts/.test(judge({ tool_name: 'social_post_publish', tool_input: {} }) || ''));
  T('built-in tools (Read, Write, Agent) are not connector calls', !judge({ tool_name: 'Read', tool_input: {} }) && !judge({ tool_name: 'Agent', tool_input: {} }));
  T('an unpriced paid call is asked about', /may spend money/.test(judge({ tool_name: 'mcp__x__stitch_videos', tool_input: {} }, Date.now()) || ''));
  const old = process.env.ODYSSEUS_GUARD; process.env.ODYSSEUS_GUARD = 'off';
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ody-guard-')), ob = process.env.ODYSSEUS_BRAIN; process.env.ODYSSEUS_BRAIN = tmp;
  T('ODYSSEUS_GUARD=off without the maker\'s logged yes is ignored', guardOff().ok === false && guardOff().asked === true);
  fs.writeFileSync(OFF(), JSON.stringify({ said: 'turn it off for the test render', at: Date.now(), until: Date.now() + 3600000 }));
  T('with the logged yes, still in time, it is off', guardOff().ok === true);
  T('after its time it is on again', guardOff(Date.now() + 2 * 3600000).ok === false);
  process.env.ODYSSEUS_GUARD = old || '';
  const proj = path.join(tmp, 'p'); fs.mkdirSync(proj); fs.writeFileSync(path.join(proj, 'project.json'), '{}'); fs.writeFileSync(STAMP(), JSON.stringify({ at: Date.now(), project: proj }));
  T('a tool\'s own reported cost is logged as the spend', recordCost({ tool_name: 'mcp__x__video_dubbing', tool_input: {}, tool_response: [{ type: 'text', text: JSON.stringify({ status: 'ok', billing: { credits_used: 120 } }) }] })?.amount === 120 && JSON.parse(fs.readFileSync(path.join(proj, 'project.json'), 'utf8')).spend[0].src === 'tool');
  T('a free tool\'s reply is never logged as spend', recordCost({ tool_name: 'mcp__x__list_models', tool_input: {}, tool_response: { cost: 5 } }) === null);
  process.env.ODYSSEUS_BRAIN = ob || '';
  console.log([...ok.map(x => 'ok   ' + x), ...bad.map(x => 'FAIL ' + x)].join('\n')); console.log(`toolguard self-test: ${bad.length ? bad.length + ' failed' : 'ok'}`); process.exit(bad.length ? 1 : 0);
}
const ask = why => JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'ask', permissionDecisionReason: `Odysseus guard: ${why}` } });

function replay(file) {
  if (!file || !fs.existsSync(file)) { console.error('node scripts/toolguard.mjs --replay commands.txt   (one shell command a line)'); process.exit(1) }
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/).map(s => s.trim()).filter(Boolean), hits = [];
  for (const c of lines) { const w = judge({ tool_name: 'Bash', tool_input: { command: c } }); if (w) hits.push(`  ${c.slice(0, 90)}\n    ${w.split('. ')[0]}`) }
  console.log(`${lines.length} commands: ${hits.length} would ask${hits.length ? '\n' + hits.join('\n') : ''}\nRead each one: a command asked about that was safe is a false alarm; a harmful one not listed is a miss. Both are worth a line in an issue.`);
}

if (process.argv[1] && ((a, b) => { try { return fs.realpathSync(path.resolve(a)) === fs.realpathSync(b) } catch { return path.resolve(a) === b } })(process.argv[1], fileURLToPath(import.meta.url))) {
  const a = process.argv.slice(2);
  const opt = k => { const i = a.indexOf(k); return i < 0 || a[i + 1] === undefined || a[i + 1].startsWith('--') ? '' : a[i + 1] };
  if (a[0] === '--replay') replay(a[1]);
  else if (a[0] === 'test') selfTest();
  else if (a[0] === '--off') {
    const said = opt('--said').trim(), h = +opt('--hours') || 24;
    if (said.length < 2 || /^(yes|y|ok|true|on|off)$/i.test(said)) { console.error('The guard goes off only with the maker\'s own words: --off --said "<what they said>" [--hours 24]'); process.exit(1) }
    fs.mkdirSync(path.dirname(OFF()), { recursive: true }); fs.writeFileSync(OFF(), JSON.stringify({ said, at: Date.now(), until: Date.now() + h * 3600000 }));
    console.log(`Guard off for ${h} h, with the maker's words: "${said}". ODYSSEUS_GUARD=off now works; it comes back on by itself, or: node scripts/toolguard.mjs --on`);
  } else if (a[0] === '--on') { try { fs.renameSync(OFF(), OFF() + '.ended-' + Date.now()) } catch {} console.log('Guard on.') }
  else if (a[0] === '--post') { let raw = ''; try { raw = fs.readFileSync(0, 'utf8') } catch {} try { recordCost(JSON.parse(raw)) } catch {} process.exit(0) }
  else {
    // the hook: read the tool call from stdin; print an ask, or nothing; always exit 0 so a fault never stops the tool
    let raw = ''; try { raw = fs.readFileSync(0, 'utf8') } catch {}
    try { const off = guardOff(); if (!off.ok) { let w = judge(JSON.parse(raw)); if (w) { if (off.asked) w += ' (ODYSSEUS_GUARD=off is ignored: the maker has not said yes to it. node scripts/toolguard.mjs --off --said "their words")'; process.stdout.write(ask(w)) } } } catch {}
    process.exit(0);
  }
}
