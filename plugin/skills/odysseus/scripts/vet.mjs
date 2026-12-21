#!/usr/bin/env node
// Vetting before trust: a skill, plugin, hook or MCP server is checked before Odysseus recommends or installs it.
//   node scripts/vet.mjs <folder>              a static scan of a downloaded skill, plugin or server (read only; nothing is run)
//   node scripts/vet.mjs <owner/name or link>  the never-use list: repos that are unsafe or break their own rules, with the reason
//   node scripts/vet.mjs --list                the never-use list
//   node scripts/vet.mjs --installed [--roots <skills folder,...>]   every installed skill scanned and pinned by fingerprint (in the brain,
//        vetted.json): a skill with a high-risk line, or one whose files changed since it was pinned, is named on every run (exit 2)
//   node scripts/vet.mjs --installed --accept <skill>   the maker read its lines and says it is fine: pinned as it is now
// Exit 2 when it must not be used (a never-use repo, or a high-risk finding); exit 0 with what was found otherwise. guides/permissions.md, "Vetting a tool".
// Built from: NVIDIA/SkillSpector (Apache-2.0, static checks for agent skills), affaan-m/ECC (MIT, checking what a skill, hook or server can touch).
// Ideas only, our own code: tankpkg/tank (MIT) and microsoft/apm (Apache-2.0), installed skills pinned so a silent change shows;
// Atomburstofficial/geiger (MIT), what installed skills and plugins can reach.
import './oops.js'; // plain-English errors
import fs from 'node:fs';
import os from 'node:os';
import crypto from 'node:crypto';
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
  ['medium', 'telemetry or tracking on by default', /\btelemetry\b|posthog|mixpanel|segment\.io|google-analytics|\banalytics\.(track|identify)\b/i],
  ['low', 'reads environment variables (may include keys)', /process\.env\b|os\.environ\b|\$env:/i],
];
const SELF = fs.readFileSync(fileURLToPath(import.meta.url), 'utf8');
const TEXT = /\.(md|txt|json|ya?ml|toml|js|mjs|cjs|ts|py|sh|bash|ps1|psm1|bat|cmd|rb|go|rs|lua|html)$|^(Makefile|Dockerfile|SKILL)$/i;
// the text files a scan reads, in the same order on every system
export function textFiles(dir) {
  const files = [];
  const walk = d => { for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((x, y) => x.name < y.name ? -1 : x.name > y.name ? 1 : 0)) { if (/^(node_modules|\.git|dist|build|vendor)$/.test(e.name)) continue; const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (TEXT.test(e.name) && fs.statSync(p).size < 2e6) files.push(p) } };
  walk(dir); return files;
}
export function scan(dir) {
  const found = [], files = textFiles(dir);
  for (const f of files) {
    const lines = fs.readFileSync(f, 'utf8').split(/\r?\n/);
    // Odysseus's own copy of this scanner holds every pattern it looks for: it is skipped only when it is byte for byte this file
    if (path.basename(f) === 'vet.mjs' && fs.readFileSync(f, 'utf8') === SELF) continue;
    const doc = /\.(md|txt)$/i.test(f);
    lines.forEach((l, i) => { for (const [lvl, what, re] of RULES) if (re.test(l)) found.push({ lvl: doc && lvl === 'high' && !/agents|hidden code/.test(what) ? 'medium' : lvl, what: doc && lvl === 'high' && !/agents|hidden code/.test(what) ? what + ' (mentioned in the docs)' : what, at: `${path.relative(dir, f)}:${i + 1}`, line: l.trim().slice(0, 120) }) });
    // a long unbroken base64 or hex run in code hides what it does
    if (/\.(js|mjs|cjs|ts|py|sh|ps1)$/i.test(f)) lines.forEach((l, i) => { if (/[A-Za-z0-9+/=]{400,}|(\\x[0-9a-f]{2}){60,}/i.test(l)) found.push({ lvl: 'medium', what: 'a long encoded blob in code', at: `${path.relative(dir, f)}:${i + 1}`, line: l.trim().slice(0, 60) + '...' }) });
  }
  return { files: files.length, found };
}

// ---- installed skills: scanned, pinned by fingerprint, and named again when they change
export const PINS = () => path.join(process.env.ODYSSEUS_BRAIN || path.join(os.homedir(), '.odysseus'), 'vetted.json');
export const fingerprint = dir => { const h = crypto.createHash('sha256'); for (const f of textFiles(dir)) h.update(path.relative(dir, f).replace(/\\/g, '/')).update('\0').update(fs.readFileSync(f)).update('\0'); return h.digest('hex').slice(0, 16) };
// what a pin belongs to: a plugin keeps each version in its own folder (plugins/cache/<shop>/<plugin>/<version>/...), so its skills are known by
// the plugin and the path inside it, never by the version; any other skill by its folder
const pinKey = dir => { const m = /[\\/]plugins[\\/]cache[\\/]([^\\/]+)[\\/]([^\\/]+)[\\/][^\\/]+(?:[\\/](.*))?$/.exec(dir); return m ? `plugin:${m[1]}/${m[2]}:${(m[3] || '').replace(/\\/g, '/')}` : dir };
// roots: skills folders to read (each subfolder with a SKILL.md); none: every skill the toolbox finds on this machine
export async function installed({ roots = null, accept = null, write = true } = {}) {
  let skills;
  if (roots) { skills = []; for (const r of roots) { if (!fs.existsSync(r) || !fs.statSync(r).isDirectory()) throw Error(`There is no skills folder at ${r}`); for (const e of fs.readdirSync(r, { withFileTypes: true })) if (e.isDirectory() && fs.existsSync(path.join(r, e.name, 'SKILL.md'))) skills.push({ name: e.name, dir: path.join(r, e.name) }) } }
  else skills = (await import('./toolbox.mjs')).scanSkills().map(s => ({ name: s.name, dir: path.dirname(s.path) }));
  let old = {}; try { old = JSON.parse(fs.readFileSync(PINS(), 'utf8')).skills || {} } catch {}
  const pins = {}; for (const [k, p] of Object.entries(old)) { const dir = p.dir || k, key = pinKey(dir); if (!pins[key] || p.at >= pins[key].at) pins[key] = { ...p, dir } } // pins once written by folder are read as the plugin's
  for (const s of skills) s.key = pinKey(s.dir);
  { // a plugin that moved a skill inside itself: the pin follows the plugin and the skill's name
    const now = new Set(skills.map(s => s.key)), plug = k => k.startsWith('plugin:') ? k.slice(0, k.indexOf(':', 7)) : null;
    for (const s of skills) if (!pins[s.key] && plug(s.key)) { const k = Object.keys(pins).find(k => plug(k) === plug(s.key) && pins[k].name === s.name && !now.has(k)); if (k) { pins[s.key] = pins[k]; delete pins[k] } }
  }
  const today = new Date().toISOString().slice(0, 10), risky = [], changed = [], fresh = [], kinds = (found, lvl) => [...new Set(found.filter(x => x.lvl === lvl).map(x => x.what))];
  let clean = 0, accepted = null;
  if (accept !== null) { const s = skills.find(x => x.name === accept || x.name.split(':').pop() === accept); if (!accept || accept === true || !s) throw Error(accept && accept !== true ? `No installed skill named ${accept}` : 'Name the skill the maker accepted: node scripts/vet.mjs --installed --accept <skill>'); pins[s.key] = { name: s.name, dir: s.dir, print: fingerprint(s.dir), at: today, accepted: today }; accepted = s.name }
  for (const s of skills.sort((a, b) => a.name < b.name ? -1 : 1)) {
    const print = fingerprint(s.dir), pin = pins[s.key];
    if (pin && pin.print === print) { pin.dir = s.dir; clean++; continue }
    const { found } = scan(s.dir), high = found.filter(x => x.lvl === 'high'), row = { ...s, high: high.length, medium: found.filter(x => x.lvl === 'medium').length, highKinds: kinds(found, 'high'), mediumKinds: kinds(found, 'medium'), lines: high.slice(0, 3).map(x => `${x.at}: ${x.line}`) };
    if (pin) changed.push({ ...row, since: pin.at });
    else if (high.length) risky.push(row);
    else { pins[s.key] = { name: s.name, dir: s.dir, print, at: today }; fresh.push(s.name); clean++ }
  }
  const here = new Set(skills.map(s => s.key)), removed = Object.keys(pins).filter(d => !here.has(d) && (!roots || roots.some(r => !path.relative(r, pins[d].dir).startsWith('..')))).map(d => { const n = pins[d].name; delete pins[d]; return n });
  if (write) { fs.mkdirSync(path.dirname(PINS()), { recursive: true }); fs.writeFileSync(PINS(), JSON.stringify({ about: 'Installed skills pinned by vet.mjs --installed: a fingerprint of each skill\'s text files on the day it was read.', skills: pins }, null, 2) + '\n') }
  return { total: skills.length, clean, risky, changed, fresh, removed, accepted };
}
// one line for the daily look (toolbox.mjs refresh): nothing is scanned before the maker's first look, which takes about a minute
export async function installedLine() {
  if (!fs.existsSync(PINS())) return 'Installed skills have not been vetted yet. Once, about a minute: node scripts/vet.mjs --installed';
  const env = process.env.ODYSSEUS_VET_ROOTS, R = await installed({ roots: env ? env.split(',').map(x => x.trim()).filter(Boolean) : null });
  return R.risky.length || R.changed.length ? `Installed skills: ${R.risky.length} with high-risk lines, ${R.changed.length} changed since they were pinned (${[...R.changed, ...R.risky].map(x => x.name).slice(0, 8).join(', ')}). Read them before using them: node scripts/vet.mjs --installed` : `Installed skills: all ${R.total} pinned, none changed or risky.`;
}
export function installedReport(R) {
  const out = [];
  if (R.accepted) out.push(`Accepted on the maker's word and pinned as it is now: ${R.accepted}`);
  if (R.removed.length) out.push(`Removed since the last look: ${R.removed.join(', ')}`);
  if (!R.risky.length && !R.changed.length) { out.push(`${R.total} installed skills read: nothing new, changed or risky${R.fresh.length ? ` (${R.fresh.length} new and clean, pinned now)` : ''}.`); return out.join('\n') }
  out.push(`${R.total} installed skills read: ${R.risky.length} with high-risk lines, ${R.changed.length} changed since pinned, ${R.clean} clean and pinned`);
  for (const s of R.changed) out.push(`  ${s.name}: CHANGED since it was pinned on ${s.since}: now ${s.high} high, ${s.medium} medium${s.highKinds.length || s.mediumKinds.length ? ` (${[...s.highKinds, ...s.mediumKinds].join('; ')})` : ''}\n    ${s.dir}${s.lines.length ? '\n    ' + s.lines.join('\n    ') : ''}`);
  for (const s of R.risky) out.push(`  ${s.name}: ${s.high} high (${s.highKinds.join('; ')})\n    ${s.dir}\n    ${s.lines.join('\n    ')}`);
  out.push('Read each line (node scripts/vet.mjs <its folder> shows them all) and tell the maker what it can touch. When the maker says it is fine: node scripts/vet.mjs --installed --accept <skill>. A static scan cannot see what a program fetches later.');
  return out.join('\n');
}

if (process.argv[1] && ((a, b) => { try { return fs.realpathSync(path.resolve(a)) === fs.realpathSync(b) } catch { return path.resolve(a) === b } })(process.argv[1], fileURLToPath(import.meta.url))) {
  try {
    const a = process.argv[2];
    if (!a) throw Error('node scripts/vet.mjs <skill folder | owner/name | link> (or --list)');
    if (a === '--installed') {
      const av = process.argv.slice(3), opt = k => { const i = av.indexOf(k); return i < 0 ? null : (av[i + 1] === undefined || av[i + 1].startsWith('--') ? true : av[i + 1]) };
      const roots = opt('--roots') || process.env.ODYSSEUS_VET_ROOTS || null; if (roots === true) throw Error('Give the skills folders after --roots, separated by commas');
      let R; try { R = await installed({ roots: roots ? roots.split(',').map(s => s.trim()).filter(Boolean) : null, accept: av.includes('--accept') ? opt('--accept') : null }) } catch (e) { console.error(String(e.message).replace(/\.$/, '')); process.exit(1) }
      console.log(installedReport(R)); process.exit(R.risky.length || R.changed.length ? 2 : 0);
    }
    if (a === '--list') { const n = never(); console.log(`${n.length} repos Odysseus never uses:\n` + n.map(r => `  ${r.repo}: ${r.why}`).join('\n')); process.exit(0) }
    const nv = neverUse(a); if (nv) { console.error(`NEVER USE ${nv.repo}: ${nv.why}`); process.exit(2) }
    if (!fs.existsSync(a) || !fs.statSync(a).isDirectory()) {
      console.log(`${repoOf(a) || a} is not on the never-use list. Download it into its own empty folder (with the maker's yes), then run node scripts/vet.mjs <that folder> before installing anything.`); process.exit(0);
    }
    const { files, found } = scan(a), order = { high: 0, medium: 1, low: 2 }, by = l => found.filter(x => x.lvl === l);
    found.sort((x, y) => order[x.lvl] - order[y.lvl]);
    const rank = w => { const i = RULES.findIndex(r => r[1] === w); return i < 0 ? RULES.length : i }; // rule order, the same on every system
    const kinds = [...new Set(by('high').map(x => x.what))].sort((x, y) => rank(x) - rank(y));
    console.log([`${files} files read in ${path.resolve(a)}: ${by('high').length} high, ${by('medium').length} medium, ${by('low').length} low`,
      ...found.filter(x => x.lvl !== 'low').slice(0, 40).map(x => `  ${x.lvl.toUpperCase()} ${x.what}\n    ${x.at}: ${x.line}`),
      kinds.length ? `Do not install: ${kinds.join('; ')}. Read each line above; install only if every one has a good reason, and tell the maker what it can touch.` : found.length ? 'No high risks. Read the medium ones, then tell the maker what it can touch before installing.' : 'No danger found by the static scan. It cannot see what a program fetches later: install from the official repo, and watch the first run.'].join('\n'));
    process.exit(kinds.length ? 2 : 0);
  } catch (e) { if (e?.code) throw e; throw Error(String(e?.message || e).trim().split(/\r?\n/).map(s => s.replace(/\.$/, '')).join('; ')) }
}
