#!/usr/bin/env node
// Vetting before trust: a skill, plugin, hook or MCP server is checked before Odysseus recommends or installs it.
//   node scripts/vet.mjs <folder>              a static scan of a downloaded skill, plugin or server (read only; nothing is run)
//   node scripts/vet.mjs <owner/name or link>  the never-use list: repos that are unsafe or break their own rules, with the reason
//   node scripts/vet.mjs package <name> [--pip yes]   before npm install or pip install: is the package real, or a made-up or look-alike name?
//        An AI invents package names, and others register them. Checked here: one letter off a known name; asked of the registry (only the
//        name is sent): does it exist, how old is it, who can publish it, does it run a script when installed. Idea from SlopSquatShield (Apache-2.0)
//   node scripts/vet.mjs --list                the never-use list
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
  ['medium', 'telemetry or tracking on by default', /\btelemetry\b|posthog|mixpanel|segment\.io|google-analytics|\banalytics\.(track|identify)\b/i],
  ['low', 'reads environment variables (may include keys)', /process\.env\b|os\.environ\b|\$env:/i],
];
const SELF = fs.readFileSync(fileURLToPath(import.meta.url), 'utf8');
const TEXT = /\.(md|txt|json|ya?ml|toml|js|mjs|cjs|ts|py|sh|bash|ps1|psm1|bat|cmd|rb|go|rs|lua|html)$|^(Makefile|Dockerfile|SKILL)$/i;
export function scan(dir) {
  const found = [], files = [];
  const walk = d => { for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((x, y) => x.name < y.name ? -1 : x.name > y.name ? 1 : 0)) { if (/^(node_modules|\.git|dist|build|vendor)$/.test(e.name)) continue; const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (TEXT.test(e.name) && fs.statSync(p).size < 2e6) files.push(p) } };
  walk(dir);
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

// ---- one package: the names makers of video really install, and the names one slip away from them
const KNOWN = { npm: 'three remotion @remotion/cli @napi-rs/canvas sharp gsap hyperframes animejs playwright puppeteer puppeteer-core express react react-dom vite typescript lottie-web p5 pixi.js d3 matter-js planck tone wavesurfer.js fluent-ffmpeg ffmpeg-static tesseract.js postprocessing lodash axios chalk commander zod openai @anthropic-ai/sdk @modelcontextprotocol/sdk skills'.split(' '), pip: 'numpy opencv-python opencv-python-headless pillow torch torchvision torchaudio transformers diffusers openai-whisper whisperx faster-whisper moviepy manim manimpost rembg rapidocr-onnxruntime scipy pandas requests yt-dlp demucs librosa soundfile pydub kokoro comfyui huggingface-hub onnxruntime mediapipe scenedetect fake-bpy-module crawl4ai montreal-forced-aligner'.split(' ') };
const slips = (a, b) => { const d = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { let p = d[0]; d[0] = i; for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, p + (a[i - 1] === b[j - 1] ? 0 : 1)); p = t } } return d[b.length] };
export async function vetPackage(name, { pip = false, get } = {}) {
  const bad = [], look = [], n = String(name).trim().toLowerCase().replace(/(?<=.)@[\w.^~<>=*-]+$|[=<>!~]=.*$/, ''), K = KNOWN[pip ? 'pip' : 'npm'], flat = s => s.replace(/[-_.@/]/g, ''); if (!(pip ? /^[a-z0-9][a-z0-9._-]*$/ : /^(@[a-z0-9~-][a-z0-9._~-]*\/)?[a-z0-9~-][a-z0-9._~-]*$/).test(n)) return { name: n, bad: [`"${name}" is not a package name`], look };
  if (!K.includes(n)) { const near = K.find(k => flat(k) === flat(n) || (k.length > 4 && slips(k, n) === 1) || (k.length > 5 && slips(k, n) === 2 && (k.length > 8 || [...k].sort().join() === [...n].sort().join()))); if (near) bad.push(`one slip away from "${near}": did you mean that one?`) }
  get ||= async u => { const r = await fetch(u, { signal: AbortSignal.timeout(15000), headers: { 'user-agent': 'odysseus-vet/1.0' } }); return r.status === 404 ? null : r.ok ? r.json() : Promise.reject(Error('HTTP ' + r.status)) };
  let j; try { j = await get(pip ? `https://pypi.org/pypi/${n}/json` : `https://registry.npmjs.org/${n.replace('/', '%2f')}`) } catch (e) { look.push(`the registry could not be asked (${String(e.message || e).slice(0, 60)}): look the name up by hand before installing`); return { name: n, bad, look } }
  if (!j) { bad.push('no such package: the name is made up. Whoever registers it later decides what it does'); return { name: n, bad, look } }
  const times = pip ? Object.values(j.releases || {}).flat().map(f => f.upload_time_iso_8601).filter(Boolean).sort() : [j.time?.created, j.time?.modified].filter(Boolean), days = times[0] ? Math.round((Date.now() - Date.parse(times[0])) / 864e5) : null, latest = pip ? j.info : j.versions?.[j['dist-tags']?.latest] || {}, home = pip ? Object.values(j.info?.project_urls || {}).join(' ') + (j.info?.home_page || '') : JSON.stringify(latest.repository || j.repository || '');
  if (days !== null && days < 30) bad.push(`first published ${days} days ago: too new to trust on a name alone`); if (!/github|gitlab|codeberg/i.test(home)) look.push('it names no source code to read'); if (!pip) for (const s of ['preinstall', 'install', 'postinstall']) if (latest.scripts?.[s]) look.push(`it runs a script when installed (${s}: ${String(latest.scripts[s]).slice(0, 60)}); npm install --ignore-scripts holds it back`);
  return { name: n, bad, look, days, licence: String(pip ? j.info?.license || j.info?.license_expression || 'not given' : latest.license || 'not given').slice(0, 40), about: String(pip ? j.info?.summary : j.description || '').slice(0, 120) };
}
async function selfTest() {
  let bad = 0; const T = (ok, n, got) => { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + n + (ok ? '' : '\n     ' + JSON.stringify(got))) }, old = { time: { created: '2014-01-01T00:00:00Z' }, 'dist-tags': { latest: '1.0.0' }, versions: { '1.0.0': { license: 'MIT', repository: { url: 'https://github.com/a/b' } } } }, is = j => ({ get: async () => j });
  let r = await vetPackage('sharp@0.33', is(old)); T(!r.bad.length && !r.look.length && r.name === 'sharp', 'a known package passes', r); r = await vetPackage('remotoin', is(old)); T(/did you mean/.test(r.bad[0]) && /"remotion"/.test(r.bad[0]), 'planted fault: a look-alike name', r); r = await vetPackage('ffmpeg-easy-captions-pro', is(null)); T(/made up/.test(r.bad[0]), 'planted fault: a name nobody registered', r);
  r = await vetPackage('motion-kit-new', is({ time: { created: new Date(Date.now() - 3 * 864e5).toISOString() }, 'dist-tags': { latest: '1.0.0' }, versions: { '1.0.0': { scripts: { postinstall: 'node steal.js' } } } })); T(/3 days ago/.test(r.bad[0]) && r.look.length === 2, 'planted fault: three days old, no source, a script at install', r); r = await vetPackage('whisperx', { pip: true, get: async () => { throw Error('offline') } }); T(!r.bad.length && /by hand/.test(r.look[0]), 'offline: it says so and does not guess', r); T(/not a package name/.test((await vetPackage('rm -rf /', is(old))).bad[0]), 'a command is not a package name', 0);
  if (bad) { console.log(`vet self-test: ${bad} failed`); process.exit(1) } console.log('vet self-test: ok');
}
if (process.argv[1] && ((a, b) => { try { return fs.realpathSync(path.resolve(a)) === fs.realpathSync(b) } catch { return path.resolve(a) === b } })(process.argv[1], fileURLToPath(import.meta.url))) {
  try {
    const a = process.argv[2];
    if (!a) throw Error('node scripts/vet.mjs <skill folder | owner/name | link> (or --list)');
    if (a === 'test') { await selfTest(); process.exit(0) }
    if (a === 'package') { const rest = process.argv.slice(3), pip = rest.includes('--pip'), N = rest.filter((x, i) => !x.startsWith('--') && rest[i - 1] !== '--pip'); if (!N.length) throw Error('node scripts/vet.mjs package <name> [--pip yes]'); let no = 0; for (const n of N) { const r = await vetPackage(n, { pip }); no += r.bad.length; console.log(`${r.bad.length ? 'DO NOT INSTALL' : r.look.length ? 'look' : 'ok'}  ${r.name}${r.days ? `, ${Math.round(r.days / 365 * 10) / 10} years old, ${r.licence}: ${r.about}` : ''}`); for (const x of [...r.bad, ...r.look]) console.log('    ' + x) } process.exit(no ? 2 : 0) }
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
