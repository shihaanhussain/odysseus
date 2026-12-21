#!/usr/bin/env node
// The guard: run by the plugin's PreToolUse hook (plugin/hooks/hooks.json) before every tool call, so Odysseus's rules hold even when
// the agent forgets them. It never blocks on its own: when a rule would be broken it has Claude Code ask the maker, with the reason.
//   - posting or publishing anywhere: Odysseus never posts; the maker does
//   - a paid generation with no `spend.mjs <project> --check` passed in the last 10 minutes, in this chat, for this project: the
//     price is said before every spend (a check made in another chat, or for a project this chat is not working in, does not count)
//   - a destructive command (deleting folders, force push, hard reset, git clean): nothing is deleted without the maker's yes
//   - an install (npm, pip, winget and the like with a package named, npx -y, a piped install): nothing is installed without the
//     maker's yes; a name one or two letters from a well-known package is called out as a possible look-alike, and npx, bunx or pnpx
//     with such a name asks even with no -y (any other npx name with no -y is not checked: the guard cannot see what a project has)
//   - reading a file that holds keys (.env, an SSH private key, cloud credentials), by a command or the Read tool: keys stay out of the
//     chat. A word searched for (grep .env) and the place a copy lands (cp .env.example .env) are not reads
// ODYSSEUS_GUARD=off turns it off. Anything it cannot read lets the tool run: a broken guard must never stop the maker's work.
//   node scripts/toolguard.mjs --replay commands.txt      past shell commands, one a line: how many it would have asked about, and which
//   node scripts/toolguard.mjs test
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

export function judge(input, now = Date.now()) {
  const tool = String(input?.tool_name || ''), t = input?.tool_input || {};
  if (tool === 'Read') return KEYFILE.test(String(t.file_path || '')) ? `This ${KEYWHY}` : null;
  if (/^(Bash|PowerShell)$/.test(tool)) {
    // a key file named after a command that prints or copies it (the path may sit in quotes, so this reads the command as typed)
    for (const seg of segments(String(t.command || ''))) if (readsKey(seg)) return `This command ${KEYWHY}`;
    // quoted text (a commit message, an echo) is words, not a command
    const cmd = String(t.command || '').replace(/"(?:[^"\\]|\\.)*"|'[^']*'/g, '""');
    for (const [re, why] of DESTRUCTIVE) if (re.test(cmd)) return `This command ${why}. Odysseus deletes nothing without the maker's yes (and moves to an Old folder when it can).`;
    return installs(cmd);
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

function replay(file) {
  if (!file || !fs.existsSync(file)) { console.error('node scripts/toolguard.mjs --replay commands.txt   (one shell command a line)'); process.exit(1) }
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/).map(s => s.trim()).filter(Boolean), hits = [];
  for (const c of lines) { const w = judge({ tool_name: 'Bash', tool_input: { command: c } }); if (w) hits.push(`  ${c.slice(0, 90)}\n    ${w.split('. ')[0]}`) }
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
  if (a[0] === '--replay') replay(a[1]);
  else if (a[0] === 'test') selfTest();
  else {
    // the hook: read the tool call from stdin; print an ask, or nothing; always exit 0 so a fault never stops the tool
    let raw = ''; try { raw = fs.readFileSync(0, 'utf8') } catch {}
    try { if (String(process.env.ODYSSEUS_GUARD || '').toLowerCase() !== 'off') { const w = judge(JSON.parse(raw)); if (w) process.stdout.write(ask(w)) } } catch {}
    process.exit(0);
  }
}
