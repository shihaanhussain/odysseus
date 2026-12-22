#!/usr/bin/env node
// The guard: run by the plugin's PreToolUse hook (plugin/hooks/hooks.json) before every tool call, so Odysseus's rules hold even when
// the agent forgets them. When a rule would be broken it has Claude Code ask the maker, with the reason. It blocks on its own in
// two cases only, each with the way forward:
//   - a paid call inside an Odysseus project that has no valid Greenlight (greenlight.mjs: the maker's logged yes on this exact
//     script) and no pilot the maker allowed, or no free try, price and maker's yes on record for its shot, or a tool stopped after
//     two rejected results (spend.mjs, "free first"). A tool the maker said is unlimited is logged and never blocked
//   - an assistant writing the maker's own answers: their answer file, their chat log, the commands only they may type
//   - posting or publishing anywhere: Odysseus never posts; the maker does
//   - a paid generation with no `spend.mjs <project> --check` passed in the last 10 minutes, in this chat, for this project: the
//     price is said before every spend (a check made in another chat, or for a project this chat is not working in, does not count)
//   - a shell command that posts to a known paid host (curl, PowerShell or a line of code): the same rules as a paid tool. A script
//     file that calls a paid service is not seen from here; spend.mjs --check before it is still the rule.
//   - a destructive command (deleting folders, force push, hard reset, git clean): nothing is deleted without the maker's yes
// ODYSSEUS_GUARD=off turns it off. Anything it cannot read lets the tool run: a broken guard must never stop the maker's work.
//   node scripts/toolguard.mjs --replay commands.txt      past shell commands, one a line: how many it would have asked about, and which
// Built from: garrytan/gstack (MIT, a destructive-command hook measured on past commands), anthropics/claude-plugins-official (hooks in a plugin).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { state as greenlight, projectOf, pilotOf } from './greenlight.mjs';
import { freeFirst, anyOpen, freeRoute, unlimitedTool, logUse, countCall, brandsIn, shotNums, SAID } from './spend.mjs'; // the one rule for paid work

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

// paid services reached from the shell, and the marks of a call that sends work to one (reading a list or a balance is free)
const PAID_HOSTS = /\b(api\.elevenlabs\.io|api\.fish\.audio|api\.freepik\.com|api(\.dev)?\.runwayml\.com|api\.klingai\.com|api\.lumalabs\.ai|api\.replicate\.com|(queue\.)?fal\.run|api\.stability\.ai|api\.heygen\.com|api\.minimax\.io|api\.openai\.com\/v1\/(images|audio|videos))/i;
const SENDS = /(-X\s*(POST|PUT)\b|--request\s+(POST|PUT)\b|\s-d\b|--data\b|--data-\w+|--json\b|\s-F\b|--form\b|-Method\s+(Post|Put)\b|-Body\b|-InFile\b|\.post\(|method\s*[:=]\s*['"](POST|PUT)|requests\.(post|put))/i;
const LOCAL = /^[\w-]*(blender|comfy|unreal|godot|krita|gimp|remotion|excalidraw|roblox|ffmpeg)[\w-]*__(?!.*(hyper3d|rodin|meshy|tripo|hunyuan|fal|replicate))/i;
// ---- which tool a call really goes to, against the one the last price check named: a yes belongs to one tool and one shot
// a company first, then its tools, each under its several names: a yes to the company covers its tools, a yes to one of them covers no other
const KIN = [[['openai'], ['sora'], ['gpt', 'dalle', 'dall'], ['whisper']], [['google', 'vertex'], ['veo'], ['imagen'], ['gemini', 'nano', 'banana']], [['bytedance', 'volcengine'], ['seedance'], ['seedream'], ['dreamina', 'jimeng']], [['minimax'], ['hailuo']], [['freepik', 'magnific'], ['mystic']], [['stability'], ['stable', 'sdxl']], [['elevenlabs', 'eleven']], [['kuaishou'], ['kling']], [['bfl'], ['flux']], [['alibaba'], ['wan'], ['qwen']], [['xai'], ['grok']]];
const MODELS = ['flux', 'wan', 'ltx', 'gpt', 'gen']; // short names that are plain words in a sentence, but not in a tool's own name
const SERVICES = /^(magnific|freepik|fal|replicate|higgsfield|krea|openart|leonardo|scenario|google|openai|bytedance)$/; // each of these runs many models
const COMMON = new Set('api dev com io ai run queue app www mcp claude plugin server connector tool tools audio labs studio media video videos image images voice music speech sound text to generate generation create creations tts auto default none latest v model models pro turbo std standard fast hd preview edit new test picture pictures clip clips take sample render'.split(' '));
const parts = t => String(t || '').toLowerCase().match(/[a-z]+/g)?.filter(w => w.length > 1 && !COMMON.has(w)) || [];
const starts = (x, w) => x === w || (x.length > 3 && w.startsWith(x)), spot = (k, w) => k.findIndex(g => g.some(x => starts(x, w)));
const self = (a, b) => a === b || (Math.min(a.length, b.length) > 3 && (a.startsWith(b) || b.startsWith(a))) || KIN.some(k => spot(k, a) >= 0 && spot(k, a) === spot(k, b)); // the same tool
const near = (a, b) => self(a, b) || KIN.some(k => { const i = spot(k, a), j = spot(k, b); return i >= 0 && j >= 0 && (!i || !j); }); // or one is the other's company
const meets = (A, B, by = near) => A.some(a => B.some(b => by(a, b)));
const modelsOf = (t, deep = 0) => !t || typeof t !== 'object' || deep > 3 ? [] : Object.entries(t).flatMap(([k, v]) => typeof v === 'string' ? (/^(model|engine|provider)([_-]?(id|name|slug|version))?$/i.test(k) ? [v] : []) : modelsOf(v, deep + 1));
// { via: the service, model: the model named, label } of a connector call, or of a shell command to a paid host
function callee(input) {
  const tool = String(input?.tool_name || ''), t = input?.tool_input || {}; let via, model;
  if (tool.startsWith('mcp__')) { const [, conn = '', ...fn] = tool.split('__'); // a connector known only by an id (24fcc2db-...) names nothing
    via = /^[0-9a-f-]+$/i.test(conn) ? [] : parts(conn).length ? parts(conn) : [conn.toLowerCase()]; const f = fn.join('_'); model = [...modelsOf(t).flatMap(parts), ...brandsIn(f), ...parts(f).filter(w => MODELS.includes(w))]; }
  else { const raw = String(t.command || ''), h = raw.match(PAID_HOSTS)?.[0] || '', url = raw.slice(raw.indexOf(h) + h.length).match(/^[^\s"'?]*/)[0]; via = parts(h.split('/')[0]); model = [url.replace(/[/-]/g, ' '), ...[...raw.matchAll(/["']?model(?:_?id|_?name)?["']?\s*[:=]\s*["']([^"']+)/gi)].map(m => m[1])].flatMap((x, i) => i ? parts(x) : [...brandsIn(x), ...parts(x).filter(w => MODELS.includes(w))]); }
  return { via, model: [...new Set(model)], label: [...new Set([...via, ...model])].join(' ') };
}
// 'same', 'other' (another tool, by name), or 'unsure' (the name does not say): only 'same' is behind the maker's yes
function fits(c, want) {
  const W = parts(want), known = w => brandsIn(w).length || MODELS.includes(w) || SERVICES.test(w), joined = w => W.join('').length > 3 && (w.startsWith(W.join('')) || W.join('').startsWith(w)) && w.length > 3;
  if (!c.via.length && !c.model.length) return 'same'; // nothing in the call says which tool it is: the check it follows is all there is
  if (!W.length) return 'same'; // the maker said yes to words that name no tool ("test picture"): there is nothing to hold the call against
  if (c.model.length) { if (meets(W, c.model) || c.model.some(joined)) { const exact = W.filter(w => !meets([w], c.via, self) && known(w)); return exact.length && !c.model.some(m => exact.some(e => near(e, m))) ? 'other' : 'same'; }
    if (c.via.length && W.every(w => meets([w], c.via, self) || !known(w)) && meets(W, c.via, self)) return 'same'; // the yes was to the service, whatever it runs
    return c.model.some(known) && !(!c.via.length && W.every(w => SERVICES.test(w))) ? 'other' : 'unsure'; }
  return meets(W, c.via) || c.via.some(joined) ? 'same' : c.via.every(w => known(w) && !SERVICES.test(w)) ? 'other' : 'unsure';
}
// a paid call: denied inside a project with no valid Greenlight and no allowed pilot; else asked about unless its price was just checked
function paid(input, now, what, name) {
  let s = null; try { s = JSON.parse(fs.readFileSync(STAMP(), 'utf8')) } catch {}
  let fresh; const sid = String(input?.session_id || process.env.CLAUDE_CODE_SESSION_ID || ''), live = !!s && now - s.at < FRESH, mine = live && !(s.session && sid && s.session !== sid);
  fresh = live; const same = (a, b) => !!a && !!b && path.resolve(a) === path.resolve(b), proj = (input?.cwd ? projectOf(input.cwd) : '') || (mine && s.project) || '';
  const log = String(input?.transcript_path || ''), call = callee(input);
  const un = unlimitedTool(name, log); if (un) { try { logUse(proj, un.name, name.trim().slice(0, 80)) } catch {} return null; } // unlimited, in the maker's own words: logged, never blocked
  if (proj) {
    if (s?.unlimited && same(s.project, proj)) { // a check for an unlimited tool opens that tool only: a connector with no name of its own is taken for it, and logged; any other needs its own record
      const u = unlimitedTool(s.tool, log); if (mine && u && !call.via.length && !call.model.length) { try { logUse(proj, u.name, name.trim().slice(0, 80)) } catch {} return null; }
      s = null; fresh = false; }
    const g = greenlight(proj); let pilot = false;
    // a pilot's price check lets through what fits under the pilot's cap: once the spend is logged and the cap is used, the same check opens nothing more
    let over = '';
    if (!g.ok && mine && s.pilot && same(s.project, proj)) try { const pl = pilotOf(JSON.parse(fs.readFileSync(path.join(proj, 'project.json'), 'utf8')), s.pilot); pilot = !!pl && (pl.spent || 0) + (+s.amount || 0) <= pl.cap; if (pl && !pilot) over = ` The pilot "${pl.mode}" has spent ${pl.spent || 0} of its ${pl.cap} ${pl.unit}: a pilot is one small test, the rest waits for the Greenlight.`; } catch {}
    if (!g.ok && !pilot) return { deny: true, why: `${what} would spend money or credits in ${path.basename(proj)}. ${g.why}${over}` };
    // free first: the shot the last price check named, judged again now (a result logged or rejected since counts); with none, any shot that holds a yes
    const ours = s && s.tool && same(s.project, proj), about = `the last price check was for ${s?.tool}, ${s?.shot}`, fit = ours ? fits(call, s.tool) : 'same', own = `node scripts/spend.mjs ${proj} --check <amount> --tool "${call.label || '<tool>'}" --shot "<shot>" says what this one still needs`;
    if (fit === 'other' && !LOCAL.test(name)) return { deny: true, why: `${what} goes to ${call.label}, but ${about}. A yes belongs to one tool and one shot, and opens no other: ${own}.` };
    // the same call seen again (the hook installed twice, or, where the host gives calls no id, the same request within a minute) is one call
    const key = crypto.createHash('sha1').update(JSON.stringify([input?.tool_name, input?.tool_input])).digest('hex').slice(0, 16), uid = input?.tool_use_id || '';
    let asks = []; try { asks = JSON.parse(fs.readFileSync(path.join(proj, 'project.json'), 'utf8')).asks || [] } catch {}
    const seen = ours && !!asks.find(q => q.at === s.asked)?.calls?.some(x => uid && x.id ? x.id === uid : x.key === key && now - x.at < 60000);
    const c = ours ? freeFirst(proj, s, log, seen) : { ok: anyOpen(proj, log), why: `Nothing is on record for it: no free try, no price, no yes. Free first: ${freeRoute(name)}. Then node scripts/spend.mjs ${proj} --check <amount> --tool "<tool>" --shot "<shot>" says what is still missing. If this tool costs the maker nothing, they say so once, and node scripts/spend.mjs --own "<tool>" --unlimited records it.` };
    // a program on this computer (Blender, ComfyUI) is the free route itself: only the older rules hold for it, and the maker is asked as before
    if (!c.ok && !LOCAL.test(name)) return { deny: true, why: `${what} would spend money or credits in ${path.basename(proj)}. ${c.why}` };
    if (ours && c.ok && s.refused !== undefined && !LOCAL.test(name)) return { deny: true, why: `${what} would spend money or credits, and the last price check here was refused${s.refused ? ': ' + s.refused : ''}. Settle that first, then: ${own}.` };
    if (ours && c.ok && c.ask && fresh && mine && !LOCAL.test(name)) {
      // the yes itself names the tool (a check may use a wider name than the question did), and the call may name another shot
      const f2 = fits(call, c.ask.tool), nums = shotNums(JSON.stringify(input?.tool_input || {}).replace(/[_-]/g, ' ')), n = shotNums(c.ask.shot)[0];
      if (f2 === 'other') return { deny: true, why: `${what} goes to ${call.label}, but the maker's yes was to ${c.ask.tool}, ${c.ask.shot}. A yes belongs to one tool and one shot, and opens no other: ${own}.` };
      if (fit === 'unsure' || f2 === 'unsure') return { why: `The maker's yes was to ${c.ask.tool} for ${c.ask.shot}, and this call goes through "${call.label}", which does not say it is that tool. Is it the same one? If not, say no: ${own}.` };
      if (n !== undefined && nums.length && !nums.includes(n)) return { why: `The maker's yes was for ${c.ask.shot}, and this call names shot ${nums[0]}. Is it for ${c.ask.shot}? If not, say no: that shot needs its own free try, price and yes.` };
      if (!seen) try { countCall(proj, c.ask.at, { at: now, key, ...(uid ? { id: uid } : {}) }) } catch {}
    }
  }
  if (!fresh) return { why: `${what} may spend money or credits, and no price was checked in the last 10 minutes: tell the maker the price, then run node scripts/spend.mjs <project> --check <amount> --tool "<tool>" --shot "<shot>" before the call (guides/money.md).` };
  // a check counts only in the chat that ran it, and only for work under the project it named (a chat working elsewhere asks again)
  if (!mine) return { why: `${what} may spend money or credits, and the last price check was made in another chat: tell the maker the price here, then run node scripts/spend.mjs <project> --check <amount> --tool "<tool>" --shot "<shot>" before the call (guides/money.md).` };
  const inside = (a, b) => { const r = path.relative(path.resolve(b), path.resolve(a)); return !r || (!r.startsWith('..') && !path.isAbsolute(r)) };
  if (s.project && input?.cwd && !inside(input.cwd, s.project) && !inside(s.project, input.cwd)) return { why: `${what} may spend money or credits, and the last price check was for another project (${path.basename(s.project)}): tell the maker this one's price, then run node scripts/spend.mjs <project> --check <amount> --tool "<tool>" --shot "<shot>" before the call (guides/money.md).` };
  return null;
}
// the maker's own answers are theirs to give: an assistant does not write their answer file or their chat log, run the commands
// only they may type, or point spend.mjs at another chat
const OWN = new RegExp(SAID.replace('.', '\\.') + '|\\.claude[\\\\/]+projects[\\\\/][^\\s"\']*\\.jsonl', 'i'), WRITES = /\b(tee|cp|mv|rm|truncate|dd|ln)\b|\bsed\s+-i|-Content\b|Out-File|(write|append)\w*\(|(Copy|Move|Remove|New)-Item/i;
const owned = (text, input) => OWN.test(text) || (!!input?.transcript_path && text.includes(String(input.transcript_path)));
const into = raw => (raw.match(/>\s*("[^"]*"|'[^']*'|[^\s;&|>]+)/g) || []).join(' '); // where a command's output is sent
const mineOnly = { deny: true, why: `This would write the maker's own answer for them. Only the maker says yes: show them the question (node scripts/spend.mjs <project> --question "<shot>") and wait for what they type in this chat, or in a terminal window of their own.` };
// the rule a tool call would break: null, or { why, deny } (deny: blocked outright; else the maker is asked)
export function rule(input, now = Date.now()) {
  const tool = String(input?.tool_name || ''), t = input?.tool_input || {};
  if (/^(Write|Edit|MultiEdit)$/.test(tool)) return owned(String(t.file_path || ''), input) ? mineOnly : null;
  if (/^(Bash|PowerShell)$/.test(tool)) {
    // quoted text (a commit message, an echo) is words, not a command
    const raw = String(t.command || ''), cmd = raw.replace(/"(?:[^"\\]|\\.)*"|'[^']*'/g, '""');
    for (const [re, why] of DESTRUCTIVE) if (re.test(cmd)) return { why: `This command ${why}. Odysseus deletes nothing without the maker's yes (and moves to an Old folder when it can).` };
    if (owned(into(raw), input) || (owned(raw, input) && WRITES.test(raw))) return mineOnly;
    if (/\bspend\.mjs\b[^|;&]*\s--(answer|free-first)\b/.test(raw) || (/\b(spend|rights|project)\.mjs\b/.test(raw) && /\bCLAUDE(CODE|_CODE_SESSION_ID|_CONFIG_DIR)\s*=|(-u|unset|env:)\s*CLAUDE/.test(raw))) return mineOnly;
    if (PAID_HOSTS.test(raw) && SENDS.test(raw)) return paid(input, now, 'This command sends work to a paid service, so it', raw.match(PAID_HOSTS)[0]);
    return null;
  }
  if (!tool.startsWith('mcp__')) return null;
  const name = tool.split('__').slice(2).join('__') || tool;
  if (POSTING.test(name)) return { why: 'Odysseus never posts, publishes or replies for the maker: the maker does. Ask the maker first.' };
  if (PAID.test(name) && !FREE.test(name) && t.quoteOnly !== true && t.quote_only !== true && t.dry_run !== true) return paid(input, now, 'This tool', `${tool.slice(5)} ${t.model || ''}`);
  return null;
}
export const judge = (input, now) => rule(input, now)?.why ?? null; // the sentence alone, as before
const ask = w => JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: w.deny ? 'deny' : 'ask', permissionDecisionReason: `Odysseus guard: ${w.why}` } });

function replay(file) {
  if (!file || !fs.existsSync(file)) { console.error('node scripts/toolguard.mjs --replay commands.txt   (one shell command a line)'); process.exit(1) }
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/).map(s => s.trim()).filter(Boolean), hits = [];
  for (const c of lines) { const w = judge({ tool_name: 'Bash', tool_input: { command: c } }); if (w) hits.push(`  ${c.slice(0, 90)}\n    ${w.split('. ')[0]}`) }
  console.log(`${lines.length} commands: ${hits.length} would ask${hits.length ? '\n' + hits.join('\n') : ''}\nRead each one: a command asked about that was safe is a false alarm; a harmful one not listed is a miss. Both are worth a line in an issue.`);
}

if (process.argv[1] && ((a, b) => { try { return fs.realpathSync(path.resolve(a)) === fs.realpathSync(b) } catch { return path.resolve(a) === b } })(process.argv[1], fileURLToPath(import.meta.url))) {
  const a = process.argv.slice(2);
  if (a[0] === '--replay') replay(a[1]);
  else {
    // the hook: read the tool call from stdin; print an ask or a deny, or nothing; always exit 0 so a fault never stops the tool
    let raw = ''; try { raw = fs.readFileSync(0, 'utf8') } catch {}
    try { if (String(process.env.ODYSSEUS_GUARD || '').toLowerCase() !== 'off') { const w = rule(JSON.parse(raw)); if (w) process.stdout.write(ask(w)) } } catch {}
    process.exit(0);
  }
}
