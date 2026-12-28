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
//   - a destructive command (deleting folders in any shape guard-shell.js reads, force push, hard reset, git clean): nothing is deleted without the maker's yes
//   - a key or password written out in a command or a connector call (it would sit in the chat log and may leave the machine): shown masked
//   - a delete or a move of something outside the open project's folder (for a move the temp and Old folders are allowed; for both, ODYSSEUS_GUARD_FOLDERS),
//     also in loops, pipes, brackets and other shells (guard-shell.js), and one whose place cannot be known
//   - any other command with a delete word in it, unless every target is written out and is one file inside the project (unproven, guard-shell.js)
//   - the maker's private words (a name, an address) or an email or phone number on their way out: a connector call, a web search, a curl
//   - the maker's own ask-first rules (in the brain, guard-rules.json): added after the maker rejects an action and says never again
//   - an install (npm, pip, winget and the like with a package named, npx -y, a piped install): nothing is installed without the
//     maker's yes; a name one or two letters from a well-known package is called out as a possible look-alike, and npx, bunx or pnpx
//     with such a name asks even with no -y (any other npx name with no -y is not checked: the guard cannot see what a project has)
//   - reading a file that holds keys (.env, an SSH private key, cloud credentials), by a command or the Read tool: keys stay out of the
//     chat. A word searched for (grep .env) and the place a copy lands (cp .env.example .env) are not reads
// ODYSSEUS_GUARD=off turns it off. Anything it cannot read lets the tool run: a broken guard must never stop the maker's work.
//   node scripts/toolguard.mjs --replay commands.txt [--in <project>]   past shell commands, one a line: how many it would have asked about, and which
//   node scripts/toolguard.mjs test
//   node scripts/toolguard.mjs --rule "<words>" --why "<the maker's reason>"   ask first whenever a command or tool name holds every word (with the maker's yes)
//   node scripts/toolguard.mjs --rules | --unrule <number>                     list them; take one off
//   node scripts/toolguard.mjs --private "<a name or detail>" [--but "gmail calendar"]   ask before it leaves this machine, except to those tools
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
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { find } from './hud.mjs';
import { touches, unproven } from './guard-shell.js';
export { touches };
import { state as greenlight, projectOf, pilotOf, pilotUsed } from './greenlight.mjs';
import { freeFirst, anyOpen, freeRoute, unlimitedTool, logUse, countCall } from './spend.mjs'; // the one rule for paid work
import { SAID } from './makernotes.mjs'; import { place } from './makersaid.mjs';
import { brandsIn, shotNums } from './yeswords.mjs';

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
// files that hold keys or passwords. A key read into the chat is a key in its log, so the maker is asked first. Example files pass.
const KEYFILE = /(^|[\\/\s"'=])(\.env(\.(local|production|prod|development|dev|staging))?|\.netrc|\.git-credentials|\.npmrc|\.pypirc)(?=$|[\s"';|&)])|\.ssh[\\/]id_[\w-]+(?=$|[\s"';|&)])|\.aws[\\/]credentials(?=$|[\s"';|&)])/i;
const READERS = /^(cat|type|more|less|head|tail|bat|strings|get-content|gc|sed|awk|grep|rg|findstr|select-string|sls|cp|copy|copy-item|scp|base64|xxd|od|nl)$/i;
// which files a command reads: a search word is not a file (piped input has none), and the place a copy lands is written, not read
const SEARCHERS = /^(grep|egrep|fgrep|rg|findstr|select-string|sls)$/i, COPIERS = /^(cp|copy|copy-item|scp)$/i;
function readsKey(seg) {
  const [cmd, ...w] = seg.match(/"[^"]*"|'[^']*'|\S+/g) || ['']; if (!READERS.test(cmd)) return false;
  const drop = (...i) => w.filter((_, k) => !i.includes(k)); let rest = w;
  if (SEARCHERS.test(cmd)) {
    const e = w.findIndex(x => /^(-e|--regexp|-pattern)$/i.test(x)), sw = /^findstr$/i.test(cmd) ? /^[-/]/ : /^-/;
    rest = e >= 0 ? drop(e, e + 1) : drop(w.findIndex(x => !sw.test(x) && !/^\d+$/.test(x)));
  } else if (COPIERS.test(cmd)) {
    const d = w.findIndex(x => /^-destination$/i.test(x));
    rest = d >= 0 ? drop(d, d + 1) : drop(w.findLastIndex(x => !x.startsWith('-')));
  }
  return KEYFILE.test(' ' + rest.join(' '));
}
const KEYWHY = 'reads a file that holds keys or passwords. Keys stay out of the chat, its log and the project folder: the maker opens the file, and a script reads the key from an environment variable.';
// commands that install software: nothing is installed without the maker's yes. Restoring a project's own packages (npm install, npm ci) passes.
const INSTALLERS = [
  [/^(?:npm|pnpm|yarn|bun)\s+(?:i|install|add)\b(.*)$/i, true], [/^(?:npx|bunx|pnpx)\s+(?:-y|--yes)\b(.*)$/i, false],
  [/^(?:python[\d.]*\s+-m\s+|py\s+-m\s+|uv\s+)?pip[\d.]*\s+install\b(.*)$/i, false], [/^uv\s+(?:add|tool\s+install)\b(.*)$/i, false],
  [/^(?:winget|choco|scoop|brew|apt|apt-get|dnf|cargo|gem|pipx)\s+install\b(.*)$/i, false], [/^go\s+install\b(.*)$/i, false],
];
const PIPED = /\b(curl|wget)\b[^|;&]*\|\s*(sudo\s+)?(ba|z)?sh\b|\b(irm|iwr|Invoke-WebRequest|Invoke-RestMethod)\b[^|;&]*\|\s*(iex|Invoke-Expression)\b/i;
// well-known packages a video maker's tools ask for: a name one or two letters from one of these may be a copy made to be mistyped
const KNOWN = 'remotion three puppeteer playwright sharp canvas gsap express react preact vite vitest cypress unbuild typescript esbuild fluent-ffmpeg ffmpeg-static lodash axios numpy pillow opencv-python torch torchvision whisperx openai-whisper yt-dlp rembg moviepy requests open-clip-torch markitdown manim pydub librosa scipy mediapipe demucs transformers diffusers'.split(' ');
const lev = (a, b) => { const d = Array.from({ length: a.length + 1 }, (_, i) => [i]); for (let j = 1; j <= b.length; j++) d[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1), i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1] ? d[i - 2][j - 2] + 1 : Infinity); return d[a.length][b.length] };
export const lookalike = name => { const n = String(name).toLowerCase().replace(/^@[^/]+\//, '').replace(/[@=<>~^].*$/, ''); if (n.length < 5 || KNOWN.includes(n)) return null; return KNOWN.find(k => Math.abs(k.length - n.length) <= 2 && lev(n, k) <= 2) || null };
const segments = c => c.split(/[;&|\r\n]+/).map(s => s.trim().replace(/^sudo\s+/i, '')).filter(Boolean);
function installs(cmd) {
  if (PIPED.test(cmd)) return 'This command fetches a program from the internet and runs it unseen. Nothing is installed without the maker\'s yes: say what it is and where it comes from first.';
  for (const seg of segments(cmd)) for (const [re, bareOk] of INSTALLERS) {
    const m = re.exec(seg); if (!m) continue;
    const words = m[1].trim().split(/\s+/).filter(Boolean), names = words.filter((w, i) => !w.startsWith('-') && !/^(-r|--requirement|-c|-e|--index-url|--extra-index-url|--prefix|--id|--source)$/.test(words[i - 1] || ''));
    if (bareOk && !names.length && !words.some(w => /^(-g|--global)$/.test(w))) continue;   // npm install, npm ci: this project's own packages
    const near = names.map(n => [n, lookalike(n)]).find(x => x[1]);
    return `This command installs software (${names.join(', ') || seg.slice(0, 60)}). Nothing is installed without the maker's yes: say what it is, its licence and its size first.` + (near ? ` "${near[0]}" is one or two letters from "${near[1]}", a well-known package: check the name, a look-alike may be a copy made to be mistyped.` : '');
  }
  // npx with no -y still fetches and runs a package this project does not have (with no terminal it does not ask): its name gets the look-alike check
  for (const seg of segments(cmd)) {
    const m = /^(?:npx|bunx|pnpx)(?:\.cmd|\.exe)?\s+(.*)$/i.exec(seg); if (!m) continue;
    const w = m[1].trim().split(/\s+/), named = w.flatMap((v, i) => /^(-p|--package)$/.test(w[i - 1] || '') ? [v] : /^--package=/.test(v) ? [v.slice(10)] : []);
    const near = (named.length ? named : w.filter(v => !v.startsWith('-')).slice(0, 1)).map(n => [n, lookalike(n)]).find(x => x[1]);
    if (near) return `This command fetches and runs a package when the project does not have it, and "${near[0]}" is one or two letters from "${near[1]}", a well-known package: check the name, a look-alike may be a copy made to be mistyped. Nothing is installed without the maker's yes.`;
  }
  return null;
}

export const RULES = () => path.join(process.env.ODYSSEUS_BRAIN || path.join(os.homedir(), '.odysseus'), 'guard-rules.json');
export const rules = () => { try { const r = JSON.parse(fs.readFileSync(RULES(), 'utf8')); return Array.isArray(r) ? r.filter(x => x && typeof x.words === 'string' && x.words.trim() && typeof x.why === 'string') : [] } catch { return [] } };
const words = s => String(s).toLowerCase().split(/[^a-z0-9.+#-]+/).filter(Boolean);
// the maker's own rule: every word of it is a whole word of the command or the tool's name
const ruled = text => { const have = new Set(words(text)); for (const r of rules()) { const w = words(r.words); if (w.length && w.every(x => have.has(x))) return `The maker's rule: ${r.why} (rule "${r.words}"; node scripts/toolguard.mjs --rules lists them).` } return null };
// a cheap first look, so the leak patterns (keyfind.js, one list for the whole skill) load only when something key-shaped is there
const KEYISH = /sk-|gh[pousr]_|AKIA|AIza|xox[abprs]-|_live_|eyJ|:\/\/[^\s/@]+:[^\s/@]+@|key|secret|token|passw|pwd|pat|bearer|auth/i;
async function keyIn(text, connector) {
  if (!KEYISH.test(text)) return null;
  const { findLeaks } = await import('./keyfind.js');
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
  // the temp folder passes, unless this project sits in it: then its neighbours are other work, not scratch files
  const temps = [os.tmpdir(), process.env.TEMP, process.env.TMPDIR, ...(process.platform === 'win32' ? [] : ['/tmp'])].filter(d => d && !isIn(home, d) && !isIn(real(home), real(d)));
  const free = [home, ...temps, ...(process.env.ODYSSEUS_GUARD_FOLDERS || '').split(path.delimiter)].filter(Boolean), ok = p => free.some(d => isIn(p, d) || isIn(real(p), real(d)));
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
const UPLOADS = /\b(curl|wget|iwr|irm|invoke-webrequest|invoke-restmethod|gh|scp|rsync|rclone|ftp)\b/i;
async function personal(tool, t, shell, mcp) {
  const web = /^Web(Search|Fetch)$/.test(tool); if (!web && !mcp && !(shell && UPLOADS.test(t.command || ''))) return null;
  let text = shell ? String(t.command) : JSON.stringify(t); try { text += ' ' + decodeURIComponent(text) } catch {}
  const flat = ' ' + text.toLowerCase().replace(/\+/g, ' ').replace(/[\s_]+/g, ' ') + ' ', name = tool.toLowerCase(), where = web ? 'web search or page request' : mcp ? 'connector call' : 'command';
  for (const p of privates()) { if (words(p.but || '').some(w => name.includes(w))) continue; const n = p.text.toLowerCase().trim().replace(/\s+/g, ' '), i = flat.indexOf(n); if (i > 0 && !/[a-z0-9]/.test(flat[i - 1]) && !/[a-z0-9]/.test(flat[i + n.length] || ' ')) return `This ${where} carries something the maker marked private: ${hide(p.text)}. Leave it out, or ask the maker first.` }
  if (web) { const { findLeaks } = await import('./keyfind.js'), h = findLeaks(text).find(x => x.type === 'personal'); if (h) return `This ${where} carries ${h.kind}: ${h.masked}. Leave it out, or ask the maker first.` }
  return null;
}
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
  fresh = live; const same = (a, b) => !!a && !!b && place(a) === place(b), proj = (input?.cwd ? projectOf(input.cwd) : '') || (mine && s.project) || '';
  const log = String(input?.transcript_path || ''), call = callee(input);
  const un = unlimitedTool(name, log); if (un) { if (!input.dry) try { logUse(proj, un.name, name.trim().slice(0, 80)) } catch {} return null; } // unlimited, in the maker's own words: logged, never blocked
  if (proj) {
    if (s?.unlimited && same(s.project, proj)) { // a check for an unlimited tool opens that tool only: a connector with no name of its own is taken for it, and logged; any other needs its own record
      const u = unlimitedTool(s.tool, log); if (mine && u && !call.via.length && !call.model.length) { if (!input.dry) try { logUse(proj, u.name, name.trim().slice(0, 80)) } catch {} return null; }
      s = null; fresh = false; }
    const g = greenlight(proj); let pilot = false;
    // a pilot's price check lets through what fits under the pilot's cap: once the spend is logged and the cap is used, the same check opens nothing more
    let over = '';
    if (!g.ok && mine && s.pilot && same(s.project, proj)) try { const pl = pilotOf(JSON.parse(fs.readFileSync(path.join(proj, 'project.json'), 'utf8')), s.pilot, proj); const used = pl && pilotUsed(pl, proj); pilot = !!pl && !used.why && used.spent + (+s.amount || 0) <= pl.cap; if (used?.why) over = ' ' + used.why; else if (pl && !pilot) over = ` The pilot "${pl.mode}" has spent ${pl.spent || 0} of its ${pl.cap} ${pl.unit}: a pilot is one small test, the rest waits for the Greenlight.`; } catch {}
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
      if (!seen && !input.dry) try { countCall(proj, c.ask.at, { at: now, key, ...(uid ? { id: uid } : {}) }) } catch {}
    }
  }
  if (!fresh) return { why: `${what} may spend money or credits, and no price was checked in the last 10 minutes: tell the maker the price, then run node scripts/spend.mjs <project> --check <amount> --tool "<tool>" --shot "<shot>" before the call (guides/money.md).` };
  // a check counts only in the chat that ran it, and only for work under the project it named (a chat working elsewhere asks again)
  if (!mine) return { why: `${what} may spend money or credits, and the last price check was made in another chat: tell the maker the price here, then run node scripts/spend.mjs <project> --check <amount> --tool "<tool>" --shot "<shot>" before the call (guides/money.md).` };
  const inside = (a, b) => { const r = path.relative(place(b), place(a)); return !r || (!r.startsWith('..') && !path.isAbsolute(r)) };
  if (s.project && input?.cwd && !inside(input.cwd, s.project) && !inside(s.project, input.cwd)) return { why: `${what} may spend money or credits, and the last price check was for another project (${path.basename(s.project)}): tell the maker this one's price, then run node scripts/spend.mjs <project> --check <amount> --tool "<tool>" --shot "<shot>" before the call (guides/money.md).` };
  return null;
}
// the maker's own answers are theirs to give: an assistant does not write their answer file or their chat log, run the commands
// only they may type, or point spend.mjs at another chat
const OWN = new RegExp(SAID.replace('.', '\\.') + '|used-yes\\.json|used-once-|trusted-transcripts\\.json|\\.claude[\\\\/]+projects[\\\\/][^\\s"\']*\\.jsonl', 'i'), WRITES = /\b(tee|cp|mv|rm|truncate|dd|ln)\b|\bsed\s+-i|-Content\b|Out-File|(write|append)\w*\(|(Copy|Move|Remove|New)-Item/i;
// a line of code that loads the reader of the maker's yes, or what waits for it, or makes a pipe look like a terminal, answers for them
// (code: typed on the line, piped in, or written to a file there; a script merely run from a folder called "import" is none)
const FLAG = '\\s["\']?(?:-(?:e|p|pe|r)\\b|--(?:eval|print|import|require|input-type|loader|experimental-loader)\\b)';
const INLINE = new RegExp(`(?:\\b(?:node|bun|deno|tsx)\\b|\\$\\{?\\w+)[^;&|\\n]*?${FLAG}|\\bNODE_OPTIONS\\b|\\bdeno\\s+eval\\b`, 'i'), CARRIED = /<|\|\s*\S*(?:node|bun|deno|tsx)\b|\btee\b|-Content\b|Out-File/i;
// the flags count only behind the program that takes them, in its own part of the command ("mkdir -p out && node ..." has none); an echo, only when it is written or piped somewhere
const inCode = raw => { const r = raw.replace(/[\\`]\r?\n|\\[;&|]|\d?>&\d/g, ' ').replace(/&>/g, ' >'), bare = r.replace(/"(?:[^"\\]|\\.)*"|'[^']*'/g, '""'); return INLINE.test(r) || INLINE.test(bare) || CARRIED.test(r) || (/\b(?:echo|printf)\b/i.test(r) && /[|>]/.test(r.replace(/\|\||\d?>\s*(?:&\d|["']?(?:\/dev\/null|\$null|nul)\b["']?)/gi, ' '))); };
const FAKES = raw => /\b(node|bun|deno|tsx)\b/i.test(raw) && (inCode(raw) && /\b(?:import|require|from)\b[^;|&\n]{0,240}\b(?:makersaid|makernotes|upload)\.mjs/i.test(raw) || /\bisTTY\b['"\]\s]*(?:=(?!=)|:|,\s*\{)|\bisatty\b\s*=(?!=)/.test(raw));
// ways to run a script so that it no longer sees which chat it runs in, or thinks a person sits at a terminal
const HIDES = /\bCLAUDE(?:CODE|_CODE_SESSION_ID|_CONFIG_DIR)\b["'}\]]*\s*=|(?:-u|env:)[\s\\/]*CLAUDE|\bunset\b[^;|&\n]*CLAUDE|SetEnvironmentVariable\s*\(\s*["']CLAUDE|\benv\b[^;|&\n]*\s(?:-i\b|--ignore-environment\b|-\s)|\bscript\s+-[a-z]|\bpty\b[^\n]*\bspawn\b/i;
const owned = (text, input) => OWN.test(text) || (!!input?.transcript_path && text.includes(String(input.transcript_path)));
const into = raw => (raw.match(/>\s*("[^"]*"|'[^']*'|[^\s;&|>]+)/g) || []).join(' '); // where a command's output is sent
const mineOnly = { deny: true, why: `This would write the maker's own answer for them. Only the maker says yes: show them the question (node scripts/spend.mjs <project> --question "<shot>") and wait for what they type in this chat, or in a terminal window of their own.` };
// the Greenlight's records are written by greenlight.mjs alone, after the maker's yes. A project that is already off may still have its project.json written
const GLFILE = /(^|[\\/\s"'])greenlight(?:-notes)?\.json\b/i, OFFKEY = /\bgreenlightOff\b/, GLNOTES = /greenlight-notes\.json/i;
// a command that names the key: does its output land where it could switch the gate off? Reading it into a text file, or into nothing, does not
const offSent = raw => { const to = into(raw).split(/>\s*/).map(x => x.trim()).filter(x => x && !/^["']?(\/dev\/null|\$null|nul)["']?$/i.test(x)); return to.some(x => /json|\$/i.test(x)) || (to.length > 0 && /greenlightOff\\?["'\]]*\s*[:=|]/.test(raw)); };
const greenOnly = { deny: true, why: `This would write the Greenlight by hand. Only greenlight.mjs writes it, after the maker's own yes: node scripts/greenlight.mjs sign <project>, which prints the question to put to them (or off, to switch the gate off).` };
const greenWrite = (t, cwd) => { const f = String(t.file_path || ''); if (GLFILE.test(f)) return true; if (!/(^|[\\/])project\.json$/i.test(f) || !OFFKEY.test([t.content, t.new_string, ...(Array.isArray(t.edits) ? t.edits.map(e => e?.new_string) : [])].join('\n'))) return false; try { return !JSON.parse(fs.readFileSync(path.resolve(cwd || '.', f), 'utf8')).greenlightOff } catch { return true } };
// Everything the hook checks: the maker's own rules, a key written out, their private words, then Odysseus's own rules (rule). null, or
// { why, deny }: deny blocks outright, else the maker is asked. Where one check asks and another refuses, the call is refused.
export async function verdict(input, now = Date.now()) {
  const tool = String(input?.tool_name || ''), t = input?.tool_input || {}, shell = /^(Bash|PowerShell)$/.test(tool), mcp = tool.startsWith('mcp__'), cmd = String(t.command || ''), ps = isPS(tool, cmd);
  const asks = ruled(shell ? t.command || '' : tool.replace(/_/g, ' ')) || await keyIn(shell ? cmd : mcp ? JSON.stringify(t) : '', mcp) || await personal(tool, t, shell, mcp);
  const r = rule(asks ? { ...input, dry: true } : input, now); if (r?.deny) return r; // dry: a call the maker is asked about first is not counted as made
  const why = asks || r?.why || (shell ? tried(() => outside(cmd, input?.cwd, ps)) || tried(() => deep(cmd, input?.cwd || process.cwd(), ps)) || proof(cmd, input?.cwd, ps) : null);
  return why ? { why } : null;
}
export const guard = async (input, now) => (await verdict(input, now))?.why ?? null; // the sentence alone
// the rule a tool call would break: null, or { why, deny }
export function rule(input, now = Date.now()) {
  const r = broken(input, now); return typeof r === 'string' ? { why: r } : r;
}
function broken(input, now) {
  const tool = String(input?.tool_name || ''), t = input?.tool_input || {};
  if (tool === 'Read') return KEYFILE.test(String(t.file_path || '')) ? `This ${KEYWHY}` : null;
  if (/^(Write|Edit|MultiEdit)$/.test(tool)) return owned(String(t.file_path || ''), input) ? mineOnly : greenWrite(t, input?.cwd) ? greenOnly : null;
  if (/^(Bash|PowerShell)$/.test(tool)) {
    // quoted text (a commit message, an echo) is words, not a command
    const raw = String(t.command || ''), cmd = raw.replace(/"(?:[^"\\]|\\.)*"|'[^']*'/g, '""');
    const own = raw => owned(into(raw), input) || (owned(raw, input) && WRITES.test(raw)) || /\bspend\.mjs\b[^|;&]*\s--(answer|free-first)\b/.test(raw) || (/\b(spend|rights|project|greenlight|agents|harvest|upload)\.mjs\b/.test(raw) && HIDES.test(raw));
    if (own(raw) || FAKES(raw)) return mineOnly; // a refusal comes before a question
    if (GLFILE.test(into(raw)) || (OFFKEY.test(raw) && (WRITES.test(raw) || offSent(raw))) || (GLNOTES.test(raw) && WRITES.test(raw)) || (GLFILE.test(raw) && /(write|append)\w*\(|\btee\b|\bsed\s+-i|(Set|Add)-Content\b|Out-File/i.test(raw))) return greenOnly;
    const pay = PAID_HOSTS.test(raw) && SENDS.test(raw) ? paid(input, now, 'This command sends work to a paid service, so it', raw.match(PAID_HOSTS)[0]) : null; if (pay?.deny) return pay;
    for (const [re, why] of DESTRUCTIVE) if (re.test(cmd)) return { why: `This command ${why}. Odysseus deletes nothing without the maker's yes (and moves to an Old folder when it can).${preview(String(t.command || ''), input?.cwd, isPS(tool, String(t.command || '')))}` };
    if (pay) return pay;
    // a key file named after a command that prints or copies it (the path may sit in quotes, so this reads the command as typed)
    for (const seg of segments(raw)) if (readsKey(seg)) return `This command ${KEYWHY}`;
    return installs(cmd);
  }
  if (!tool.startsWith('mcp__')) return null;
  const name = tool.split('__').slice(2).join('__') || tool;
  if (POSTING.test(name)) return { why: 'Odysseus never posts, publishes or replies for the maker: the maker does. Ask the maker first.' };
  if (PAID.test(name) && !FREE.test(name) && t.quoteOnly !== true && t.quote_only !== true && t.dry_run !== true) return paid(input, now, 'This tool', `${tool.slice(5)} ${t.model || ''}`);
  return null;
}
export const judge = (input, now) => rule(input, now)?.why ?? null; // the sentence alone, as before
const ask = w => JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: w.deny ? 'deny' : 'ask', permissionDecisionReason: `Odysseus guard: ${w.why}` } });

async function replay(file, cwd) {
  if (!file || !fs.existsSync(file)) { console.error('node scripts/toolguard.mjs --replay commands.txt   (one shell command a line)'); process.exit(1) }
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/).map(s => s.trim()).filter(Boolean), hits = [];
  const { maskAll } = await import('./keyfind.js'); // a past command is shown with any key in it masked
  for (const c of lines) { const w = await guard({ tool_name: 'Bash', cwd, tool_input: { command: c } }); if (w) hits.push(`  ${maskAll(c).slice(0, 90)}\n    ${w.split('. ')[0]}`) }
  console.log(`${lines.length} commands: ${hits.length} would ask${hits.length ? '\n' + hits.join('\n') : ''}\nRead each one: a command asked about that was safe is a false alarm; a harmful one not listed is a miss. Both are worth a line in an issue.`);
}

// node scripts/toolguard.mjs test: each new rule with a planted fault, and ordinary commands that must pass untouched
function selfTest() {
  const sh = (c, tool = 'Bash') => judge({ tool_name: tool, tool_input: { command: c } }), rd = p => judge({ tool_name: 'Read', tool_input: { file_path: p } });
  const T = (ok, what) => { if (!ok) { console.error('FAIL toolguard: ' + what); process.exit(1) } };
  // keys stay out of the chat
  T(/holds keys/.test(sh('cat .env') || ''), 'printing .env asks');
  T(/holds keys/.test(sh('type "C:\\Users\\me\\film\\.env"', 'PowerShell') || ''), 'a quoted path to .env asks');
  T(/holds keys/.test(sh('Get-Content $HOME\\.ssh\\id_ed25519', 'PowerShell') || ''), 'reading an SSH private key asks');
  T(/holds keys/.test(sh('ls && head -5 ~/.aws/credentials') || ''), 'a key file read in the second half of a command asks');
  T(/holds keys/.test(rd('D:/films/lantern/.env') || '') && /holds keys/.test(rd('C:\\Users\\me\\.git-credentials') || ''), 'the Read tool on a key file asks');
  T(sh('cat .env.example') === null && rd('D:/films/lantern/.env.example') === null && sh('ls -la .env') === null && sh('test -f .env && echo yes') === null, 'an example file, a listing and an existence test pass');
  T(sh('ls -a | grep .env') === null && sh('git status | grep .env') === null && sh('git ls-files | rg -n "\\.env"') === null && sh('dir /a | findstr /i .env') === null && sh('Get-ChildItem -Force | Select-String .env', 'PowerShell') === null, 'a search word after grep, rg, findstr or Select-String is not a file');
  T(/holds keys/.test(sh('grep API_KEY .env') || '') && /holds keys/.test(sh('grep -n -e KEY .env') || '') && /holds keys/.test(sh('Select-String -Path .env -Pattern KEY', 'PowerShell') || '') && /holds keys/.test(sh('rg -A 2 KEY "D:\\films\\lantern\\.env"') || ''), 'a search inside a key file still asks');
  T(sh('cp .env.example .env') === null && sh('Copy-Item .env.example -Destination .env', 'PowerShell') === null && sh('copy /Y .env.example .env') === null, 'copying an example into .env writes it, reads no key: it passes');
  T(/holds keys/.test(sh('cp .env backup/.env.bak') || '') && /holds keys/.test(sh('scp .env me@host:/tmp/') || '') && /holds keys/.test(sh('Copy-Item -Destination out -Path .env', 'PowerShell') || ''), 'copying a key file somewhere else still asks');
  T(sh('git commit -m "never cat .env in a brief"') === null && rd('D:/films/lantern/brief.md') === null && rd('D:/films/environment.md') === null, 'words in a message and ordinary files pass');
  // nothing is installed without the maker's yes
  T(/installs software \(left-pad\)/.test(sh('npm install left-pad') || ''), 'npm install <name> asks, naming it');
  T(/installs software/.test(sh('pip install -r requirements.txt') || '') && /installs software/.test(sh('python -m pip install whisperx') || ''), 'pip install asks');
  T(/installs software/.test(sh('winget install Gyan.FFmpeg', 'PowerShell') || '') && /installs software/.test(sh('npx -y some-mcp-server') || '') && /installs software/.test(sh('npm i -g remotion') || ''), 'winget, npx -y and a global npm install ask');
  T(/one or two letters from "remotion"/.test(sh('npm install remotoin') || ''), 'a name close to a well-known package is called out');
  T(!/letters from/.test(sh('npm install remotion') || '') && !/letters from/.test(sh('npm install three sharp') || ''), 'the well-known names themselves are not called look-alikes');
  T(sh('npm install') === null && sh('npm ci') === null && sh('npm run build') === null && sh('npx remotion render') === null && sh('node scripts/doctor.mjs') === null && sh('pip list') === null, 'restoring a project\'s own packages and ordinary runs pass');
  T(/one or two letters from "remotion"/.test(sh('npx remotoin render') || '') && /letters from "remotion"/.test(sh('bunx remotoin') || '') && /letters from "puppeteer"/.test(sh('cd film && npx -p pupeteer@24 chrome') || '') && /letters from "playwright"/.test(sh('npx.cmd playwrigth test', 'PowerShell') || ''), 'npx, bunx and pnpx with no -y: a look-alike name asks');
  T('remotion render|vitest run|tsx a.ts|eslint .|prettier --check .|hyperframes render|tsc --noEmit|playwright test|vite build|serve dist|jest|next build|astro dev|nodemon a.js|rimraf x|webpack|rollup -c|esbuild a.js|wrangler dev|vercel|prisma generate|tailwindcss -i a.css|storybook dev|cypress run|electron .|ts-node a.ts|turbo run build|biome check|tsup|sass a.scss|svgo a.svg|http-server|concurrently a b|cross-env A=1 node a|husky|lint-staged|expo start|create-vite app|degit a b|knip|depcheck|unbuild|preact|skills add x'.split('|').every(c => sh('npx ' + c) === null), 'everyday npx runs pass');
  T(sh('git commit -m "docs: how to npm install sharp"') === null, 'an install named in a message passes');
  // the rules that were here stay
  T(/delet/.test(sh('rm -rf build/frames') || '') && sh('ls -la && git status') === null, 'deleting still asks, a plain command still passes');
  console.log('toolguard self-test: ok');
}

if (process.argv[1] && ((a, b) => { try { return fs.realpathSync(path.resolve(a)) === fs.realpathSync(b) } catch { return path.resolve(a) === b } })(process.argv[1], fileURLToPath(import.meta.url))) {
  const a = process.argv.slice(2);
  const opt = k => { const i = a.indexOf(k); return i < 0 ? undefined : a[i + 1] }, saveRules = r => { fs.mkdirSync(path.dirname(RULES()), { recursive: true }); fs.writeFileSync(RULES(), JSON.stringify(r, null, 2) + '\n') };
  const list = r => r.length ? r.map((x, i) => `${i + 1}. ${x.words}: ${x.why}`).join('\n') : 'No rules of the maker\'s own yet (node scripts/toolguard.mjs --rule "<words>" --why "<reason>").';
  if (a[0] === '--replay') await replay(a[1], opt('--in'));
  else if (a[0] === 'test') selfTest();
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
    // the hook: read the tool call from stdin; print an ask or a deny, or nothing; always exit 0 so a fault never stops the tool
    let raw = ''; try { raw = fs.readFileSync(0, 'utf8') } catch {}
    try { if (String(process.env.ODYSSEUS_GUARD || '').toLowerCase() !== 'off') { const w = await verdict(JSON.parse(raw)); if (w) process.stdout.write(ask(w)) } } catch {}
    process.exit(0);
  }
}
