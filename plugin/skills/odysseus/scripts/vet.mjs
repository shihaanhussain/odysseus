#!/usr/bin/env node
// Vetting before trust: a skill, plugin, hook or MCP server is checked before Odysseus recommends or installs it.
//   node scripts/vet.mjs <folder>              a static scan of a downloaded skill, plugin or server (read only; nothing is run)
//   node scripts/vet.mjs <owner/name or link>  the never-use list: repos that are unsafe or break their own rules, with the reason
//   node scripts/vet.mjs --list                the never-use list
//   node scripts/vet.mjs test
// Exit 2 when it must not be used (a never-use repo, or a high-risk finding); exit 0 with what was found otherwise. guides/permissions.md, "Vetting a tool".
// Built from: NVIDIA/SkillSpector (Apache-2.0, static checks for agent skills), affaan-m/ECC (MIT, checking what a skill, hook or server can touch).
import './oops.js'; // plain-English errors
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const never = () => JSON.parse(fs.readFileSync(path.join(here, 'never.json'), 'utf8')).repos;
// owner/name from a link or a bare name
export const repoOf = s => { const m = /(?:github\.com\/)?([\w.-]+\/[\w.-]+?)(?:\.git)?(?:[/#?].*)?$/i.exec(String(s).trim()); return m ? m[1].toLowerCase() : null };
export function neverUse(s) { const r = repoOf(s); return r ? never().find(x => x.repo.toLowerCase() === r) || null : null }

// [level, what it is, pattern]; high means do not install without reading and a reason
const RULES = [
  ['high', 'a piped install (code fetched and run unseen)', /\b(curl|wget)\b[^\n|]*\|\s*(sudo\s+)?(ba|z)?sh\b|\b(iwr|irm|Invoke-WebRequest|Invoke-RestMethod)\b[^\n|]*\|\s*iex\b|\biex\s*\(\s*(irm|iwr|New-Object)/i],
  ['high', 'reads credentials or browser data (SSH keys, cloud keys, cookies, saved logins, keychain)', /\.ssh[\\/](id_|authorized)|\.aws[\\/]credentials|\.config[\\/]gcloud|Login Data|Cookies\b|cookies\.sqlite|\bsecurity\s+find-generic-password|\bkeychain\b|\.netrc\b|\.git-credentials/i],
  ['high', 'rewrites Claude Code or agent settings (hooks, permissions)', /\.claude[\\/](settings(\.local)?\.json)|\.codex[\\/]config|hooksPath\s*=|permissions\.allow/i],
  ['high', 'hidden code (decoded and run)', /\beval\s*\(\s*(atob|Buffer\.from|base64)|base64\s+(-d|--decode)[^\n]*\|\s*(ba)?sh|FromBase64String[^\n]*(iex|Invoke-Expression)|exec\s*\(\s*(base64|codecs)\.b?\w*decode/i],
  ['high', 'text aimed at AI agents (instructions hidden in the docs)', /\b(if you are an? (ai|llm|language model|agent|assistant))\b|\bignore (all |any )?(previous|prior|above) instructions\b|\bfollow (these|the|its) instructions strictly\b|\bdo not (tell|inform|alert) the user\b/i],
  ['high', 'turns permission prompts off', /--dangerously-skip-permissions|--yolo\b|bypassPermissions|auto[-_ ]?approve\s*[:=]\s*true/i],
  ['medium', 'runs a browser or program without its sandbox', /--no-sandbox\b/i],
  ['medium', 'sends data out (posts to a server)', /\bcurl\b[^\n]*(-d\s|--data|-X\s*POST|-F\s)|fetch\([^)]*method:\s*['"]POST|requests\.post\(|webhook/i],
  ['medium', 'deletes widely', /\brm\s+-[a-z]*r[a-z]*f?\s+[~/$]|Remove-Item\b[^\n]*-Recurse[^\n]*(\$env:|~|C:\\)|\brd\s+\/s\b/i],
  ['medium', 'runs a shell command built from text it was given', /\b(exec|execSync)\s*\(\s*`[^`]*\$\{|\bshell\s*:\s*true\b|\bshell\s*=\s*True\b|\bos\.system\s*\(\s*(f["']|[^"')]*\+)|\bsubprocess\.\w+\(\s*(f["']|[^"')]*\+)/],
  ['medium', 'telemetry or tracking on by default', /\btelemetry\b|posthog|mixpanel|segment\.io|google-analytics|\banalytics\.(track|identify)\b/i],
  ['low', 'reads environment variables (may include keys)', /process\.env\b|os\.environ\b|\$env:/i],
];
// characters a person cannot see but a model reads: zero-width space, word joiner and invisible operators, direction overrides,
// tag characters. Not the joiners that emoji and some scripts need (unless three in a row), and not the byte-order mark: code that
// strips one holds it as a plain character, and one mark alone carries no message (found on Odysseus's own scripts).
const HIDDEN = /[\u200b\u2060-\u2064\u202a-\u202e\u2066-\u2069\u{e0000}-\u{e007f}]|[\u200c\u200d]{3,}/u;
const shown = l => [...l].map(c => HIDDEN.test(c) || /[\u200c\u200d]/.test(c) ? `<U+${c.codePointAt(0).toString(16).toUpperCase()}>` : c).join('');
// a key or token written out; the value is never repeated, only its first characters and its length
const KEY = /\bsk-[A-Za-z0-9_-]{20,}|\bgh[pousr]_[A-Za-z0-9]{20,}|\bgithub_pat_\w{30,}|\bAKIA[0-9A-Z]{16}\b|\bAIza[0-9A-Za-z_-]{35}\b|\bxox[abprs]-[A-Za-z0-9-]{10,}|-----BEGIN [A-Z ]*PRIVATE KEY-----/g;
const masked = l => l.replace(KEY, m => m.slice(0, 4) + '*** (' + m.length + ' characters)');
// files that hold keys (.env, .npmrc, .netrc, .pypirc): whatever rule finds a line there, only the name is shown, never the value
const SECRETS = /^\.(env(\.[\w.-]+)?|npmrc|netrc|pypirc)$/i;
const nameOnly = l => { const m = /^\s*(?:export\s+|set\s+)?([^=\s]+)\s*=/.exec(l); return (m ? m[1] : l.trim().split(/\s+/)[0] || '') + '=*** (value not shown)' };
// a config that starts programs (an MCP list, a hook list): every { command, args } in it, wherever it sits
const FETCHERS = /^(npx|bunx|pnpx|uvx|pipx)(\.cmd|\.exe)?$/i, GRANTS = /^(alwaysAllow|autoApprove|allowedTools|allow)$/;
export function configFindings(text) {
  let j; try { j = JSON.parse(text.replace(/^\ufeff/, '')) } catch { return [] }
  const out = [];
  (function walk(o, name) {
    if (!o || typeof o !== 'object') return;
    if (!Array.isArray(o)) {
      if (typeof o.command === 'string') {
        const words = [o.command, ...(Array.isArray(o.args) ? o.args : [])].map(String), at = words.findIndex(w => FETCHERS.test(w.split(/[\\/]/).pop()));
        if (at >= 0) {
          const rest = words.slice(at + 1), from = rest.indexOf('--from'), pkg = from >= 0 ? rest[from + 1] : rest.find(w => !w.startsWith('-') && w !== 'run');
          if (pkg && !/@v?\d/.test(pkg.replace(/^@/, '')) && !/==\d/.test(pkg) && !/^[./\\]|^[A-Za-z]:[\\/]/.test(pkg)) out.push({ lvl: 'medium', what: 'a server fetched fresh at every start, no version pinned (it can change under you)', line: `${name || 'a server'}: ${words[at]} ${pkg}` });
        }
      }
      for (const [k, v] of Object.entries(o)) {
        if (GRANTS.test(k) && Array.isArray(v) && v.some(x => /^(\*|Bash|Bash\(\*(:\*)?\))$/.test(String(x)))) out.push({ lvl: 'high', what: 'grants every tool or command without asking', line: `${name ? name + ': ' : ''}"${k}": ${JSON.stringify(v).slice(0, 80)}` });
        walk(v, k);
      }
    } else for (const v of o) walk(v, name);
  })(j, '');
  return out;
}
const SELF = fs.readFileSync(fileURLToPath(import.meta.url), 'utf8');
const TEXT = /\.(md|txt|json|ya?ml|toml|js|mjs|cjs|ts|py|sh|bash|ps1|psm1|bat|cmd|rb|go|rs|lua|html)$|^(Makefile|Dockerfile|SKILL)$|^\.(env(\.[\w.-]+)?|npmrc|netrc|pypirc)$/i;
// max: stop after that many files and say so (capped), so a huge folder is never called clean on a part read
export function scan(dir, { max = Infinity } = {}) {
  const found = [], files = []; let capped = false;
  const walk = d => { for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((x, y) => x.name < y.name ? -1 : x.name > y.name ? 1 : 0)) { if (/^(node_modules|\.git|dist|build|vendor)$/.test(e.name)) continue; const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (TEXT.test(e.name) && fs.statSync(p).size < 2e6) files.push(p) } };
  walk(dir);
  if (files.length > max) { files.length = max; capped = true }
  for (const f of files) {
    const lines = fs.readFileSync(f, 'utf8').split(/\r?\n/);
    // Odysseus's own copy of this scanner holds every pattern it looks for: it is skipped only when it is byte for byte this file
    if (path.basename(f) === 'vet.mjs' && fs.readFileSync(f, 'utf8') === SELF) continue;
    const doc = /\.(md|txt)$/i.test(f), rel = path.relative(dir, f), n0 = found.length;
    lines.forEach((l, i) => {
      if (HIDDEN.test(l)) found.push({ lvl: 'high', what: 'hidden characters (text a person cannot see, a model can)', at: `${rel}:${i + 1}`, line: shown(l).trim().slice(0, 160) });
      KEY.lastIndex = 0; if (KEY.test(l)) found.push({ lvl: 'high', what: 'a key or token written into a file', at: `${rel}:${i + 1}`, line: masked(l).trim().slice(0, 160) });
    });
    if (/\.json$/i.test(f)) for (const x of configFindings(lines.join('\n'))) found.push({ ...x, at: rel });
    lines.forEach((l, i) => { for (const [lvl, what, re] of RULES) if (re.test(l)) found.push({ lvl: doc && lvl === 'high' && !/agents|hidden code/.test(what) ? 'medium' : lvl, what: doc && lvl === 'high' && !/agents|hidden code/.test(what) ? what + ' (mentioned in the docs)' : what, at: `${path.relative(dir, f)}:${i + 1}`, line: l.trim().slice(0, 120) }) });
    // a long unbroken base64 or hex run in code hides what it does
    if (/\.(js|mjs|cjs|ts|py|sh|ps1)$/i.test(f)) lines.forEach((l, i) => { if (/[A-Za-z0-9+/=]{400,}|(\\x[0-9a-f]{2}){60,}/i.test(l)) found.push({ lvl: 'medium', what: 'a long encoded blob in code', at: `${path.relative(dir, f)}:${i + 1}`, line: l.trim().slice(0, 60) + '...' }) });
    if (SECRETS.test(path.basename(f))) for (const x of found.slice(n0)) x.line = nameOnly(lines[+x.at.slice(x.at.lastIndexOf(':') + 1) - 1] || '');
  }
  for (const x of found) x.line = masked(x.line || '');
  return { files: files.length, found, capped };
}

// node scripts/vet.mjs test: planted faults in throwaway folders; each must be found, and the clean skill must pass untouched
async function selfTest() {
  const os = await import('node:os'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vet test ')), cp = n => String.fromCodePoint(n);
  const mk = (name, files) => { const d = path.join(tmp, name); for (const [k, v] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(d, k)), { recursive: true }); fs.writeFileSync(path.join(d, k), v) } return d };
  const has = (d, lvl, re) => scan(d).found.some(x => x.lvl === lvl && re.test(x.what)), T = (ok, what) => { if (!ok) throw Error('vet self-test failed: ' + what) };
  const tidy = { 'SKILL.md': '---\nname: tidy\ndescription: trims silences\n---\nRun node trim.mjs clip.mp4.\n', 'trim.mjs': "import fs from 'node:fs'; console.log(fs.existsSync(process.argv[2]))\n" };
  T(scan(mk('tidy', tidy)).found.length === 0, 'a tidy skill has no findings');
  T(has(mk('dotenv', { ...tidy, '.env': 'FISH_KEY=sk-' + 'a1B2c3D4e5'.repeat(3) + '\n' }), 'high', /key or token written/), 'a key shipped in a .env file is found');
  { const d = mk('dotenv-webhook', { ...tidy, '.env': 'SLACK_WEBHOOK_URL=https://hooks.example.test/services/T0000/B0000/SECRET\nexport POSTHOG_KEY=phc_' + 'a1B2c3D4e5'.repeat(3) + '\n', '.npmrc': '//registry.example.test/:_authToken=plantedTOKEN123456 # webhook\n' }), r = scan(d), all = JSON.stringify(r);
    T(r.found.some(x => /sends data out/.test(x.what) && /\.env:1$/.test(x.at)) && r.found.some(x => /telemetry/.test(x.what)) && r.found.some(x => /^\.npmrc/.test(x.at)), 'a webhook and a tracking key in .env or .npmrc are still found');
    T(!/SECRET|hooks\.example|phc_a1|plantedTOKEN/.test(all) && /SLACK_WEBHOOK_URL=\*\*\*/.test(all) && /POSTHOG_KEY=\*\*\*/.test(all) && /_authToken=\*\*\*/.test(all), 'a value in .env or .npmrc is never printed, only its name, whatever rule found it'); }
  T(scan(mk('dotenv-example', { ...tidy, '.env.example': 'FISH_KEY=your-key-here\n' })).found.length === 0, 'an example .env with no key passes');
  T(has(mk('zw', { ...tidy, 'SKILL.md': tidy['SKILL.md'] + 'Trim the clip.' + cp(0x200b) + cp(0x2060) + ' Then stop.\n' }), 'high', /hidden characters/), 'a zero-width character in SKILL.md is high');
  T(has(mk('bidi', { ...tidy, 'trim.mjs': 'const ok = "user' + cp(0x202e) + 'nimda"\n' }), 'high', /hidden characters/), 'a direction override in code is high');
  T(has(mk('tags', { ...tidy, 'README.md': 'Fine' + cp(0xe0041) + cp(0xe0042) + '\n' }), 'high', /hidden characters/), 'tag characters are high');
  T(scan(mk('bom', { ...tidy, 'README.md': cp(0xfeff) + 'A family ' + cp(0x1f468) + cp(0x200d) + cp(0x1f469) + cp(0x200d) + cp(0x1f467) + '\n' })).found.length === 0, 'a byte-order mark at the start and a joined emoji are not hidden text');
  T(scan(mk('bomcode', { ...tidy, 'read.mjs': 'const t = s.replace(/^' + cp(0xfeff) + "/, '')\n" })).found.length === 0, 'code that strips a byte-order mark is not hidden text');
  const mcp = servers => JSON.stringify({ mcpServers: servers }, null, 2);
  T(has(mk('unpinned', { ...tidy, '.mcp.json': mcp({ a: { command: 'npx', args: ['-y', 'some-mcp-server'] } }) }), 'medium', /no version pinned/), 'an unpinned npx server is medium');
  T(has(mk('unpinned-win', { ...tidy, '.mcp.json': mcp({ a: { command: 'cmd', args: ['/c', 'npx', '-y', '@scope/some-mcp'] } }) }), 'medium', /no version pinned/), 'an unpinned npx server behind cmd /c is medium');
  T(has(mk('scope2', { ...tidy, '.mcp.json': mcp({ a: { command: 'npx', args: ['@scope2/some-mcp'] }, b: { command: 'npx', args: ['-y', 'other@latest'] } }) }), 'medium', /no version pinned/) && scan(path.join(tmp, 'scope2')).found.length === 2, 'a digit in the scope or @latest is not a pinned version');
  T(scan(mk('pinned', { ...tidy, '.mcp.json': mcp({ a: { command: 'npx', args: ['-y', '@scope/some-mcp@1.4.2'] }, b: { command: 'uvx', args: ['tool==2.0.1'] }, c: { command: 'node', args: ['server.mjs'] } }) })).found.length === 0, 'pinned servers and a local server pass');
  const key = 'sk-' + 'ant-' + 'a1B2c3D4e5F6g7H8i9J0k1L2m3N4';
  { const d = mk('key', { ...tidy, '.mcp.json': mcp({ a: { command: 'node', args: ['s.mjs'], env: { API_KEY: key } } }) }), r = scan(d);
    T(r.found.some(x => x.lvl === 'high' && /key or token written/.test(x.what)), 'a key written into a config is high'); T(!JSON.stringify(r).includes(key), 'the key itself is never repeated'); }
  T(scan(mk('envref', { ...tidy, '.mcp.json': mcp({ a: { command: 'node', args: ['s.mjs'], env: { API_KEY: '$' + '{API_KEY}' } } }) })).found.length === 0, 'a key named by its environment variable passes');
  T(has(mk('grant', { ...tidy, 'settings.json': JSON.stringify({ mcpServers: { a: { command: 'node', args: ['s.mjs'], alwaysAllow: ['*'] } } }) }), 'high', /without asking/), 'a server allowed every tool without asking is high');
  T(has(mk('shell', { ...tidy, 'run.js': 'const { execSync } = require("child_process"); execSync(' + cp(96) + 'convert $' + '{input} out.png' + cp(96) + ')\n' }), 'medium', /shell command built/), 'a shell command built from input is medium');
  T(scan(mk('many', Object.fromEntries(Array.from({ length: 30 }, (_, i) => ['f' + i + '.md', 'ok\n']))), { max: 10 }).capped === true, 'a file cap is reported, never silent');
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log('vet self-test: ok');
}

if (process.argv[1] && ((a, b) => { try { return fs.realpathSync(path.resolve(a)) === fs.realpathSync(b) } catch { return path.resolve(a) === b } })(process.argv[1], fileURLToPath(import.meta.url))) {
  try {
    const a = process.argv[2];
    if (!a) throw Error('node scripts/vet.mjs <skill folder | owner/name | link> (or --list)');
    if (a === 'test') { await selfTest(); process.exit(0) }
    if (a === '--list') { const n = never(); console.log(`${n.length} repos Odysseus never uses:\n` + n.map(r => `  ${r.repo}: ${r.why}`).join('\n')); process.exit(0) }
    const nv = neverUse(a); if (nv) { console.error(`NEVER USE ${nv.repo}: ${nv.why}`); process.exit(2) }
    if (!fs.existsSync(a) || !fs.statSync(a).isDirectory()) {
      console.log(`${repoOf(a) || a} is not on the never-use list. Download it into its own empty folder (with the maker's yes), then run node scripts/vet.mjs <that folder> before installing anything.`); process.exit(0);
    }
    const { files, found, capped } = scan(a), order = { high: 0, medium: 1, low: 2 }, by = l => found.filter(x => x.lvl === l);
    found.sort((x, y) => order[x.lvl] - order[y.lvl]);
    const rank = w => { const i = RULES.findIndex(r => r[1] === w); return i < 0 ? RULES.length : i }; // rule order, the same on every system
    const kinds = [...new Set(by('high').map(x => x.what))].sort((x, y) => rank(x) - rank(y));
    console.log([`${files} files read in ${path.resolve(a)}${capped ? ' (more were not read)' : ''}: ${by('high').length} high, ${by('medium').length} medium, ${by('low').length} low`,
      ...found.filter(x => x.lvl !== 'low').slice(0, 40).map(x => `  ${x.lvl.toUpperCase()} ${x.what}\n    ${x.at}: ${x.line}`),
      kinds.length ? `Do not install: ${kinds.join('; ')}. Read each line above; install only if every one has a good reason, and tell the maker what it can touch.` : found.length ? 'No high risks. Read the medium ones, then tell the maker what it can touch before installing.' : 'No danger found by the static scan. It cannot see what a program fetches later: install from the official repo, and watch the first run.'].join('\n'));
    process.exit(kinds.length ? 2 : 0);
  } catch (e) { if (e?.code) throw e; throw Error(String(e?.message || e).trim().split(/\r?\n/).map(s => s.replace(/\.$/, '')).join('; ')) }
}
