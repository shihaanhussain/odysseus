#!/usr/bin/env node
// Ask, never guess. When a stage lacks something it needs (dashboard numbers, a reference video, a fact, a file, a picture) its
// agent stops, names exactly what is missing and why, and asks the maker for a screenshot, a file or a link, or for a yes to look
// in the browser. The stage waits until it arrives. A value nobody gave is marked "MISSING: <what>", never filled in.
// Who calls it: agents.mjs brief <stage> (finds what is missing, locks it, prints ONE message for the maker; craft briefs too)
//               agents.mjs gate <stage>  (not handed in and not approved while an ask is open, or when a value nobody gave is there)
// Reads: project.json (results, redo, notes, "ask": {"off": "why"}), brief.md, refs/refs.json, the stage's hand-in files, studio/asks.json
// Locks: studio/asks.json (one sealed file; every change is an "Ask" line in studio/run.log)
//   node scripts/ask.mjs list <folder>                      what was asked, what was given and how
//   node scripts/ask.mjs need <folder> <stage> --what "the year the bridge opened" --why "the hook states it" [--kind number|fact|file|picture|reference|taste]
//   node scripts/ask.mjs given <folder> <id> --file <path> | --link <url> | --said "the maker's own words" | --browser
//        (given again, e.g. the numbers at 2, 7 and 28 days: every one is kept and results are compared with all of them)
//        (--default "value": a stated default, for a taste ask only, never for a fact, a number, a file, a picture or a reference)
//   node scripts/ask.mjs browser <folder> --yes "the maker's own words"    their yes to look in the browser; nothing comes from there without it
//   node scripts/ask.mjs check <folder> <stage>             what the gate runs: exit 2 while the stage waits or holds a guess
//   node scripts/ask.mjs test
// The maker's off switch and way back (never an agent's): "ask": {"off": "why"} in project.json; logged every time it is used.
import './oops.js'; // plain-English errors
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { seal } from './crewcall.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const LEDGER = 'studio/asks.json', KINDS = ['number', 'fact', 'file', 'picture', 'reference', 'taste'];
const sha = t => createHash('sha256').update(t).digest('hex');
const slug = t => String(t).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48);
const rd = f => { try { return fs.readFileSync(f, 'utf8'); } catch { return ''; } };
const HOW = 'a screenshot, a file or a link, or your yes for me to look in the browser';

// ---- the sealed ledger
export function ledger(d) {
  const f = path.join(d, LEDGER);
  if (!fs.existsSync(f)) return { asks: [] };
  const { digest, ...data } = JSON.parse(fs.readFileSync(f, 'utf8'));
  if (digest !== sha(JSON.stringify(data))) throw Error(`Ask, never guess: ${LEDGER} changed outside the workflow. What the maker gave is recorded with ask.mjs given, never typed into the file.`);
  return data;
}
function save(d, L, stage, detail) {
  const f = path.join(d, LEDGER);
  if (fs.existsSync(f) && JSON.stringify(ledger(d)) === JSON.stringify(L)) return;
  seal(d, 'Ask', L, stage, detail, LEDGER);
}

// ---- what this stage needs and nobody gave
// "like that Veritasium video", "like Kurzgesagt videos", "like MrBeast's last video", "same style as the Johnny Harris video on maps",
// "copy the pacing of that Fern short", "like the videos from Fern", "see my reference videos", "Reference: the Vox video on borders"
const NOUN = '(?:videos?|reels?|shorts?|clips?|films?|ads?|trailers?|channels?)', THEIRS = '(?:this|that|these|those|my|his|her|their|our)', HOW_OF = '(?:style|look|pace|pacing|feel|vibe|format|tone|editing)';
// "I'd like a ...", "people who like ...": there "like" is a verb and leads to no reference (only "like that/those ..." still points at one)
const VERB = "(?<!\\b(?:[a-z]+['’]d|would|do|don['’]t|who|they|we|you|to|people|viewers|fans|kids|children|teens)\\s+(?:(?:also|just|all|still|[a-z]+ly)\\s+)?)";
const GAP = "(?:(?!\\bwho\\s+(?:(?:also|just|all|still|[a-z]+ly)\\s+)?(?:watch|want|love|like|need|enjoy|scroll))[^.;\\n]){0,60}?"; // "like Sam who watches short videos" is a viewer, not a video
const NOBODY = /\b(?:YouTube|TikTok|Instagram|Facebook|Snapchat|LinkedIn|Shorts?|Reels?|AI|TV)\b/gi; // a platform or a kind of video names nobody
const LEAD = '(?:' + VERB + 'like|like(?=\\s+(?:that|those)\\b)|as in|same as|similar to|same\\s+' + HOW_OF + '\\s+as|match(?:es|ing)?|copy(?:ing)?(?!\\s+for\\b)|based on|in the style of|inspired by|' + HOW_OF + '\\s+of)';
const REF = new RegExp('\\b(?:reference\\s+' + NOUN + '|' + LEAD + '\\s+' + THEIRS + '\\b' + GAP + '\\b' + NOUN + ')\\b', 'i');
const REF_LINE = /\breferences?(?:\*\*)?\s*:(?:\*\*)?\s*[a-z]/i; // a line that starts its own "Reference:" and says something
const REF_NAMED = new RegExp('\\b' + LEAD + '\\s+(' + GAP + ')\\b' + NOUN + '\\b(?:\\s+(?:from|by)\\s+([^.;\\n]{0,30}))?', 'gi');
const named = l => [...l.matchAll(REF_NAMED)].some(m => /\b(?!I\b|I')[A-Z]/.test((m[1] + ' ' + (m[2] || '')).replace(NOBODY, ''))); // a name (a capital) before the noun, or after "from"/"by"
const titleCase = l => !/\b[a-z]{4,}/.test(l); // Every Word Capital: a capital there names nobody
export const namesRef = (l, title) => REF.test(l) || REF_LINE.test(l) || (!(title && titleCase(l)) && named(l));
const NO_REF = /\b(?:no|not|none|without|never)\b[^.;\n]{0,30}\breference|\breferences?[^.;\n]{0,20}\b(?:none|not needed|nothing|nil|n\/a)(?![\w-])/i;
const VIDEO = /^https?:\/\/|\.(?:mp4|mov|webm|mkv|m4v|gif)$/i;
const PUBLIC = /youtube\.com\/(?:watch|shorts\/)|youtu\.be\/|tiktok\.com\/@[^/]+\/video|instagram\.com\/(?:reels?|p)\//i; // what anyone can open: public counts
const NUMS = ['views', 'ctr', 'retention', 'likes', 'comments', 'shares', 'subs', 'watch', 'earned'];
const textFiles = (d, files) => (files || []).flatMap(f => { const at = path.join(d, f);
  if (!fs.existsSync(at)) return [];
  return fs.statSync(at).isDirectory() ? fs.readdirSync(at).filter(x => /\.(md|txt)$/i.test(x)).sort().map(x => path.posix.join(f, x)) : /\.(md|txt)$/i.test(f) ? [f] : []; });
const marks = (d, files) => [...new Set(['brief.md', ...textFiles(d, files)])].flatMap(f => rd(path.join(d, f)).split(/\r?\n/).map(l => l.match(/\bMISSING:\s*(.+?)\s*$/)).filter(Boolean).map(m => ({ file: f, text: m[1].replace(/[*_`]+$/, '') })));
export function needs(s, k) {
  const d = s.folder, p = s.project, out = [];
  if (k === 'measure') out.push({ id: 'dashboard-numbers', kind: 'number', what: 'dashboard numbers',
    why: `the ${k} stage learns from your own back-end numbers for "${p.title}" (views, click-through, retention, watch time, what it earned); public counts are different numbers and are never used in their place` });
  const refs = (() => { try { return JSON.parse(fs.readFileSync(path.join(d, 'refs', 'refs.json'), 'utf8')); } catch { return []; } })();
  const said = [...rd(path.join(d, 'brief.md')).replace(/<!--[\s\S]*?-->/g, '').split(/\r?\n/), (p.redo || {})[k], ...(p.notes || []).filter(n => !n.done).map(n => n.note)].filter(l => l && namesRef(l))
    .concat(p.title && namesRef(p.title, true) ? [p.title] : []).filter(l => !NO_REF.test(l) && !/https?:\/\//i.test(l));
  if (said.length) { const have = refs.find(r => VIDEO.test(r.ref || ''));
    out.push({ id: 'reference-video', kind: 'reference', what: 'reference video', quote: said[0].replace(/\*\*/g, '').trim().slice(0, 160),
      why: 'the brief names a reference video and it is not in the project, so nobody here has watched it', ...(have ? { got: { how: 'refs', value: have.ref } } : {}) }); }
  for (const m of marks(d, s.stage?.files)) out.push({ id: slug(m.text), kind: 'fact', what: m.text, why: `marked missing in ${m.file}`, mark: m.file });
  return out;
}
// bring the ledger up to date with what the stage needs now; returns the asks this stage waits for
function sync(s, k) {
  const d = s.folder, L = ledger(d), was = JSON.stringify(L), today = new Date().toISOString().slice(0, 10), found = needs(s, k), fresh = [];
  for (const n of found) {
    let a = L.asks.find(x => x.id === n.id);
    if (!a) { a = { id: n.id, stage: k, kind: n.kind, what: n.what, why: n.why, ...(n.quote ? { quote: n.quote } : {}), asked: today }; L.asks.push(a); fresh.push(a.what); }
    if (n.got && !a.given) a.given = { ...n.got, at: today };
  }
  if (JSON.stringify(L) !== was) save(d, L, k, fresh.length ? 'asked: ' + fresh.join('; ') : 'given: ' + L.asks.filter(a => a.given).map(a => a.what).join('; '));
  const mine = L.asks.filter(a => a.stage === k || found.some(n => n.id === a.id));
  return { L, found, mine, open: mine.filter(a => !a.given) };
}
// everything the maker gave for one ask, oldest first ("given" is the newest; "gave" is there once a second thing arrives)
export const gave = a => a?.gave || (a?.given ? [a.given] : []);
const off = p => typeof p.ask?.off === 'string' && p.ask.off.trim();
const line = (a, i) => `${i + 1}. ${a.what}${a.quote ? ` ("${a.quote}")` : ''}: ${a.why}. Give it as ${a.kind === 'taste' ? 'your pick in a few words' : HOW}.`;

// ---- the brief: one message of everything missing, and the rule
export function briefLines(s, k, S = n => 'node ' + path.join(here, n)) {
  const d = (r => /\s/.test(r) ? `"${r}"` : r)(s.folder.split(path.sep).join('/')); // forward slashes, quoted when it has a space, as every printed command
  if (off(s.project)) return ['', '## Ask, never guess', `Switched off for this project by the maker (${off(s.project)}). Still: never fill in a number, a fact or a reference nobody gave.`];
  const { open } = sync(s, k), rule = `A value nobody gave stays "MISSING: <what> (why you need it)" in your files, never a filled-in number, fact, reference, file or picture; the gate reads those marks and asks for you. Never open the browser to look for it without the maker's yes (${S('ask.mjs')} browser ${d} --yes "their words"). A stated default is for taste only, never for a fact or a number.`;
  if (!open.length) return ['', '## Ask, never guess', `Nothing this check can see is missing. If you lack anything you need, stop and ask: ${S('ask.mjs')} need ${d} ${k} --what "..." --why "...". ${rule}`];
  return ['', '## MISSING: ask the maker, never guess (ONE message, then wait)',
    `This stage needs ${open.length === 1 ? 'this' : 'these ' + open.length + ' things'} and nobody gave ${open.length === 1 ? 'it' : 'them'}. Stop, send the maker one message with everything on this list, and wait: the gate stays locked until each one arrives.`,
    ...open.map(line),
    `Record what they give, each as it arrives: ${S('ask.mjs')} given ${d} <${open.map(a => a.id).join(' | ')}> --file <path> | --link <url> | --said "their words" | --browser`, rule];
}

// ---- the gate: the stage waits, and a value nobody gave is refused
export function gate(s, k) {
  const d = s.folder, p = s.project, faults = [];
  if (off(p)) { const L = ledger(d); seal(d, 'Ask', L, k, 'off by the maker: ' + off(p), LEDGER); return { off: off(p), faults }; }
  const { L, open, mine } = sync(s, k);
  for (const a of open) faults.push(`waits for ${a.what}${a.quote ? ` ("${a.quote}")` : ''}: ${a.why}`);
  for (const m of marks(d, s.stage?.files)) { const a = L.asks.find(x => x.id === slug(m.text));
    if (a?.given) faults.push(`${m.file} still says "MISSING: ${m.text}" though it was given (${a.given.how}: ${a.given.value}): put what the maker gave in its place`); }
  for (const a of mine) if (gave(a).some(g => g.how === 'browser') && !L.browser) faults.push(`${a.what} came from the browser and the maker never said yes to that`);
  for (const a of mine) if (a.given?.how === 'default' && a.kind !== 'taste') faults.push(`${a.what} is a ${a.kind}, filled with a default ("${a.given.value}"): defaults are for taste only`);
  if (k === 'measure' || k === 'money') {
    const got = gave(L.asks.find(a => a.id === 'dashboard-numbers')), rs = (p.results || []).flatMap(r => NUMS.filter(n => r[n] !== undefined).map(n => [n, r[n]]));
    if (rs.length && !got.length) faults.push(`project.json holds numbers nobody gave (${rs.map(x => x.join(' ')).join(', ')}): no dashboard screenshot, export, link or words of the maker are on record for them. Take them out or record their source`);
    // numbers come at 2, 7 and 28 days: each result is compared with ALL the maker's words, not only the newest
    if (got.length && got.every(g => g.how === 'said')) { const told = got.flatMap(g => numbers(g.value));
      for (const [n, v] of rs) if (!told.some(t => Math.abs(t - v) < 1e-9)) faults.push(`${n} ${v} is not in ${got.length > 1 ? 'anything' : 'what'} the maker gave (${got.map(g => `"${g.value}"`).join('; ')}). If the maker did give it, record their words (ask.mjs given <folder> dashboard-numbers --said "..."); a true number is never taken out`); }
  }
  return { faults };
}
// every number in the maker's words: 12,000 / 12 000 / 12k / 1.2 million / 6.1%
export function numbers(t) {
  return [...String(t).matchAll(/(\d{1,3}(?:[, ]\d{3})+|\d+)(\.\d+)?\s*(k|m|thousand|million)?\b/gi)].map(m => (+(m[1].replace(/[, ]/g, '') + (m[2] || ''))) * ({ k: 1e3, thousand: 1e3, m: 1e6, million: 1e6 }[(m[3] || '').toLowerCase()] || 1));
}
export function gateText(k, faults, d, S = n => 'node ' + path.join(here, n)) {
  return `Ask, never guess: the ${k} stage is not handed in.\n${faults.map((f, i) => `${i + 1}. ${f}`).join('\n')}\nSend the maker ONE message naming everything above and why, and ask for ${HOW}. Then record it (${S('ask.mjs')} given ${d} <id> --file | --link | --said "their words"; ids: ${S('ask.mjs')} list ${d}) and hand in again. Nothing is filled in meanwhile.`;
}

// ---- command line
const isMain = (() => { try { return fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url)) } catch { return false } })();
if (isMain) {
  const argv = process.argv.slice(2), o = {}, pos = [];
  for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) o[argv[i].slice(2)] = argv[i + 1] === undefined || argv[i + 1].startsWith('--') ? true : argv[++i]; else pos.push(argv[i]);
  const [cmd, dir, a2] = pos, str = v => typeof v === 'string' && v.trim() ? v.trim() : '';
  const stop = (m, c = 2) => { console.error(m); process.exit(c); };
  if (cmd === 'test') { await test(); process.exit(0); }
  if (!['list', 'need', 'given', 'browser', 'check'].includes(cmd) || !dir || !fs.existsSync(path.join(dir, 'project.json'))) stop('node ask.mjs list|check|need|given|browser <project folder> ... (see the top of scripts/ask.mjs)', 1);
  const d = path.resolve(dir), today = new Date().toISOString().slice(0, 10);
  const stageOf = k => { const r = spawnSync(process.execPath, [path.join(here, 'project.mjs'), 'stage', k, d], { encoding: 'utf8' }); if (r.status) stop((r.stderr || r.stdout).trim(), 1); return JSON.parse(r.stdout); };
  try {
    if (cmd === 'list') { const L = ledger(d);
      if (!L.asks.length) console.log('Nothing asked yet.');
      for (const a of L.asks) console.log(`${a.id}  [${a.stage}, ${a.kind}]  ${a.what}: ${a.given ? `given (${gave(a).map(g => `${g.how}: ${g.value}`).join('; ')})` : 'MISSING, the stage waits'}`);
      console.log(L.browser ? `Browser: the maker said yes ("${L.browser.said}", ${L.browser.at}).` : 'Browser: no yes from the maker; nothing may be looked up there.'); }
    if (cmd === 'need') { const what = str(o.what), kind = str(o.kind) || 'fact';
      if (!a2 || !what || !str(o.why) || !KINDS.includes(kind)) stop(`Name it exactly: ask.mjs need <folder> <stage> --what "..." --why "..." [--kind ${KINDS.join('|')}]`, 1);
      const L = ledger(d), id = slug(what);
      if (!L.asks.some(a => a.id === id)) { L.asks.push({ id, stage: a2, kind, what, why: str(o.why), asked: today }); save(d, L, a2, 'asked: ' + what); }
      console.log(`Asked (${id}): ${what}. The ${a2} gate waits for it. Tell the maker in one message with anything else missing: ${line(L.asks.find(a => a.id === id), 0).slice(3)}`); }
    if (cmd === 'browser') { if (!str(o.yes)) stop('Only with the maker\'s own yes: ask.mjs browser <folder> --yes "their words". Never opened without it.');
      const L = ledger(d); L.browser = { said: str(o.yes), at: today }; save(d, L, 'browser', 'the maker said yes to the browser: ' + str(o.yes));
      console.log('Recorded: the maker said yes to looking in the browser. Look only; never sign in, post or change anything there.'); }
    if (cmd === 'given') { const L = ledger(d), a = L.asks.find(x => x.id === a2);
      if (!a) stop(`No ask "${a2 || ''}" here. Asked so far: ${L.asks.map(x => x.id).join(', ') || 'nothing'}.`, 1);
      let g;
      if (str(o.file)) { const f = path.resolve(str(o.file)); if (!fs.existsSync(f)) stop(`No file at ${f}: record it once the maker has dropped it in.`); g = { how: 'file', value: f, sha256: sha(fs.readFileSync(f)) }; }
      else if (str(o.link)) { if (!/^https?:\/\/\S+$/i.test(str(o.link))) stop('A link starts with http:// or https://');
        if (a.id === 'dashboard-numbers' && PUBLIC.test(str(o.link))) stop('Refused: that is the public page, and public counts are not the maker\'s dashboard numbers. Ask for a screenshot or an export of their own dashboard (YouTube Studio, TikTok or Instagram insights), or their yes to look there in the browser.');
        g = { how: 'link', value: str(o.link) }; }
      else if (str(o.said)) g = { how: 'said', value: str(o.said) };
      else if (o.browser) { if (!L.browser) stop(`Refused: the browser is never opened without the maker's yes. Ask first, then: ask.mjs browser ${dir} --yes "their words".`); g = { how: 'browser', value: str(o.browser) || 'looked up with the maker\'s yes' }; }
      else if (str(o.default)) { if (a.kind !== 'taste') stop(`Refused: "${a.what}" is a ${a.kind}. A stated default is for taste only, never for a fact, a number, a reference, a file or a picture. It stays MISSING until the maker gives it.`); g = { how: 'default', value: str(o.default) }; }
      else stop('Say how it arrived: --file <path> | --link <url> | --said "the maker\'s words" | --browser', 1);
      const before = gave(a), now = { ...g, at: today }; // kept as a list: a second thing given never wipes the first
      if (!before.some(x => x.how === now.how && x.value === now.value)) { if (before.length) a.gave = [...before, now]; a.given = now; save(d, L, a.stage, `given: ${a.what} (${g.how}: ${g.value})`); }
      console.log(g.how === 'default' ? `Stated default for ${a.what}: ${g.value} (default). Say it to the maker as a default, never as their pick.` : `Recorded: ${a.what} given (${g.how}).`); }
    if (cmd === 'check') { if (!a2) stop('Which stage? ask.mjs check <folder> <stage>', 1);
      const r = gate(stageOf(a2), a2);
      if (r.off) console.log(`Ask, never guess is switched off for this project by the maker (${r.off}).`);
      else if (r.faults.length) stop(gateText(a2, r.faults, dir));
      else console.log(`Ask, never guess: nothing the ${a2} stage needs is missing, and nothing nobody gave is in it.`); }
  } catch (e) { stop(e.message); }
}

async function test() {
  const assert = (await import('node:assert/strict')).default;
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'ask-')), env = { ...process.env, ODYSSEUS_BRAIN: path.join(temp, 'memory') };
  const run = (script, args, status = 0) => { const r = spawnSync(process.execPath, [path.join(here, script + '.mjs'), ...args], { cwd: temp, encoding: 'utf8', env, maxBuffer: 64 * 1024 * 1024 });
    if (status !== null) assert.equal(r.status, status, `${script} ${args.join(' ')} (wanted exit ${status})\n${(r.stdout + r.stderr).slice(-1500)}`); return r.stdout + r.stderr; };
  const make = t => run('project', ['new', t, '--in', temp]).match(/^Made (.+)$/m)[1];
  const log = d => rd(path.join(d, 'studio/run.log')), led = d => ledger(d);
  let n = 0; const ok = t => console.log(`ok ${++n}  ${t}`);

  // 1. no dashboard numbers: a normal project's measure brief asks for them by name, by itself, and the run log says so
  const a = make('No numbers'); let t = run('agents', ['brief', 'measure', a, '--force']);
  assert.match(t, /## MISSING: ask the maker, never guess \(ONE message, then wait\)[\s\S]*1\. dashboard numbers: /); assert.match(t, /a screenshot, a file or a link, or your yes for me to look in the browser/);
  assert.match(log(a), / Ask measure studio\/asks\.json \w{64} "asked: dashboard numbers"/); assert.equal(led(a).asks[0].id, 'dashboard-numbers'); assert.equal(led(a).asks[0].given, undefined);
  ok('a brief with no dashboard numbers asks for "dashboard numbers" by name (agents.mjs brief measure; run log line)');
  // 2. the stage waits: the gate does not hand it in
  t = run('agents', ['gate', 'measure', a], 2); assert.match(t, /Ask, never guess: the measure stage is not handed in\.\n1\. waits for dashboard numbers/); assert.ok(!JSON.parse(rd(path.join(a, 'project.json'))).handedIn?.measure);
  ok('the measure gate waits, locked, while the numbers are missing');
  // 3. PLANTED GUESS: numbers logged that nobody gave are refused, at the hand-in and at the maker's yes
  run('project', ['log', a, '--views', '12000', '--ctr', '6.1']);
  t = run('agents', ['gate', 'measure', a], 2); assert.match(t, /project\.json holds numbers nobody gave \(views 12000, ctr 6\.1\)/);
  t = run('agents', ['gate', 'measure', a, '--approve'], 2); assert.match(t, /numbers nobody gave/); assert.ok(!JSON.parse(rd(path.join(a, 'project.json'))).approved?.measure);
  ok('planted guess: logged numbers with no source are refused (gate and --approve)');
  // 4. given in the maker's words: the same numbers pass, a number the maker did not say is refused
  run('ask', ['given', a, 'dashboard-numbers', '--said', '12,000 views and 6.1% click-through so far']);
  assert.match(run('ask', ['check', a, 'measure']), /nothing the measure stage needs is missing/);
  assert.doesNotMatch(run('agents', ['gate', 'measure', a], null), /Ask, never guess/); // its other checks (the watchdog) still have their say
  run('project', ['log', a, '--views', '15000']);
  assert.match(run('ask', ['check', a, 'measure'], 2), /views 15000 is not in what the maker gave/);
  ok('good piece passes untouched once given; planted guess: a number the maker did not say is refused');
  // 5. PLANTED FAULT: a "given" typed into the ledger by hand
  const b = make('Hand edit'); run('agents', ['brief', 'measure', b, '--force']);
  const lf = path.join(b, LEDGER), j = JSON.parse(rd(lf)); j.asks[0].given = { how: 'said', value: '1,000,000 views' }; fs.writeFileSync(lf, JSON.stringify(j));
  assert.match(run('ask', ['check', b, 'measure'], 2), /changed outside the workflow/); assert.match(run('agents', ['gate', 'measure', b], 2), /changed outside the workflow/);
  ok('planted fault: asks.json edited by hand is refused');
  // 6. the browser is never opened without the maker's yes
  const c = make('Browser'); run('agents', ['brief', 'measure', c, '--force']);
  assert.match(run('ask', ['given', c, 'dashboard-numbers', '--browser'], 2), /never opened without the maker's yes/);
  assert.match(run('ask', ['browser', c], 2), /Only with the maker's own yes/);
  assert.match(run('ask', ['given', c, 'dashboard-numbers', '--link', 'https://www.youtube.com/watch?v=abc'], 2), /public counts are not the maker's dashboard numbers/); assert.equal(led(c).asks[0].given, undefined);
  run('ask', ['browser', c, '--yes', 'yes, look at my YouTube Studio']); run('ask', ['given', c, 'dashboard-numbers', '--browser']);
  assert.match(run('ask', ['check', c, 'measure']), /nothing the measure stage needs is missing/); assert.match(log(c), /Ask browser .*the maker said yes to the browser/);
  ok('the browser: refused without the maker\'s yes, allowed and logged with it; planted fault: the public page is not the dashboard');
  // 7. no reference video: the brief names one, the project has none; asked by name with the maker's line
  const r = make('No reference'), bf = path.join(r, 'brief.md');
  fs.writeFileSync(bf, rd(bf).replace('**Who:** ', '**Who:** home cooks. Make it like that Veritasium video about glass'));
  t = run('agents', ['brief', 'purpose', r]); assert.match(t, /1\. reference video \("Who: home cooks\. Make it like that Veritasium video about glass"\): the brief names a reference video and it is not in the project/);
  assert.match(log(r), / Ask purpose studio\/asks\.json \w{64} "asked: reference video"/);
  assert.match(run('ask', ['check', r, 'purpose'], 2), /waits for reference video/);
  run('refs', ['add', r, 'https://example.com/watch?v=glass', '--for', 'purpose', '--note', 'the pace']);
  assert.match(run('ask', ['check', r, 'purpose']), /nothing the purpose stage needs is missing/); assert.equal(led(r).asks[0].given.how, 'refs');
  ok('a brief with no reference video asks for "reference video" by name; the stage opens when the maker\'s link is in refs');
  // 8. a clean project is never held up, and "no reference" is not a reference
  const g = make('Clean'); fs.writeFileSync(path.join(g, 'brief.md'), rd(path.join(g, 'brief.md')).replace('**Who:** ', '**Who:** home cooks; no reference video, start from the library'));
  t = run('agents', ['brief', 'purpose', g]); assert.match(t, /## Ask, never guess\nNothing this check can see is missing/); assert.doesNotMatch(t, /## MISSING/);
  assert.match(run('ask', ['check', g, 'purpose']), /nothing the purpose stage needs is missing/); assert.ok(!fs.existsSync(path.join(g, LEDGER)));
  ok('good piece: a project with nothing missing gets no ask and no ledger');
  // 9. a value nobody gave is marked missing: every mark of a stage in ONE message; given, then the mark must go
  fs.writeFileSync(path.join(g, 'facts.md'), '# Facts\n- The bridge opened in MISSING: the year the bridge opened\n- MISSING: a picture of the first cable\n');
  t = run('ask', ['check', g, 'research'], 2); assert.match(t, /1\. waits for the year the bridge opened[^\n]*\n2\. waits for a picture of the first cable[^\n]*\nSend the maker ONE message/);
  run('ask', ['given', g, 'the-year-the-bridge-opened', '--said', '1937']); run('ask', ['given', g, 'a-picture-of-the-first-cable', '--file', path.join(g, 'brief.md')]);
  assert.match(run('ask', ['check', g, 'research'], 2), /facts\.md still says "MISSING: the year the bridge opened" though it was given \(said: 1937\)/);
  fs.writeFileSync(path.join(g, 'facts.md'), '# Facts\n- The bridge opened in 1937 (the maker said)\n- First cable: refs/cable.jpg\n');
  assert.match(run('ask', ['check', g, 'research']), /nothing the research stage needs is missing/);
  assert.match(run('ask', ['given', g, 'the-year-the-bridge-opened', '--file', path.join(g, 'nope.png')], 2), /No file at/);
  ok('MISSING marks: all of a stage in one message, the stage waits, and a given value replaces its mark');
  // 10. a stated default is for taste only
  run('ask', ['need', g, 'look', '--what', 'the accent colour', '--why', 'the title card needs one', '--kind', 'taste']);
  assert.match(run('ask', ['given', g, 'the-accent-colour', '--default', 'the style card\'s own palette']), /Stated default for the accent colour: the style card's own palette \(default\)/);
  run('ask', ['need', g, 'look', '--what', 'the launch year', '--why', 'it is on the title card']);
  assert.match(run('ask', ['given', g, 'the-launch-year', '--default', '2024'], 2), /A stated default is for taste only, never for a fact, a number/);
  assert.match(run('ask', ['check', g, 'look'], 2), /1\. waits for the launch year/); assert.doesNotMatch(run('ask', ['check', g, 'look'], 2), /accent colour/);
  ok('a stated default closes a taste ask; planted fault: a default for a fact is refused and the stage still waits');
  // 11. the maker's off switch, logged
  const pj = path.join(a, 'project.json'), P = JSON.parse(rd(pj)); P.ask = { off: 'numbers come next week' }; fs.writeFileSync(pj, JSON.stringify(P, null, 2));
  assert.match(run('ask', ['check', a, 'measure']), /switched off for this project by the maker \(numbers come next week\)/); assert.match(log(a), /Ask measure .*off by the maker: numbers come next week/);
  ok('the off switch is the maker\'s line in project.json and every use is logged');
  // 12. every agent's rule card carries the rule, craft briefs too
  const { card, rows } = await import('./crewcall.mjs');
  for (const k of Object.keys(rows)) assert.match(card(k), /stop, name exactly what is missing and why, and ask the maker/, k);
  assert.match(run('agents', ['brief', 'voice', g, '--force']), /## Ask, never guess/);
  ok(`all ${Object.keys(rows).length} rule cards carry the rule; a craft brief prints it`);
  // 13. numbers at 2, 7 and 28 days: every set the maker gave stays on record, and each result is compared with all of them
  const m = make('Three days'); run('agents', ['brief', 'measure', m, '--force']);
  for (const [said, views, ctr] of [['day 2: 1,200 views, 5.4% ctr', '1200', '5.4'], ['day 7: 9,800 views, 4.9% ctr', '9800', '4.9'], ['day 28: 31k views, 4.1% ctr', '31000', '4.1']]) {
    run('ask', ['given', m, 'dashboard-numbers', '--said', said]); run('project', ['log', m, '--views', views, '--ctr', ctr]);
    assert.match(run('ask', ['check', m, 'measure']), /nothing the measure stage needs is missing/, said); }
  assert.equal(led(m).asks[0].gave.length, 3); assert.match(run('ask', ['list', m]), /day 2: 1,200 views[\s\S]*day 7: 9,800 views[\s\S]*day 28: 31k views/);
  run('ask', ['given', m, 'dashboard-numbers', '--said', 'day 28: 31k views, 4.1% ctr']); assert.equal(led(m).asks[0].gave.length, 3);
  run('project', ['log', m, '--views', '45000']);
  assert.match(run('ask', ['check', m, 'measure'], 2), /views 45000 is not in anything the maker gave \("day 2: 1,200 views, 5\.4% ctr"; "day 7: 9,800 views, 4\.9% ctr"; "day 28: 31k views, 4\.1% ctr"\)/);
  assert.doesNotMatch(run('ask', ['check', m, 'measure'], 2), /views (?:1200|9800|31000) is not/);
  ok('numbers given at 2, 7 and 28 days all pass (each set is kept); planted guess: a number in none of them is refused');
  // 14. the usual ways of naming a reference video all ask; lines that name none stay quiet (the real brief template, through needs())
  const w = make('Wordings'), wb = rd(path.join(w, 'brief.md')), wp = JSON.parse(rd(path.join(w, 'project.json')));
  const asks = l => { fs.writeFileSync(path.join(w, 'brief.md'), wb.replace('**The vision:** ', '**The vision:** ' + l)); return needs({ folder: w, project: wp, stage: { files: [] } }, 'purpose').filter(x => x.id === 'reference-video').length; };
  assert.equal(asks(''), 0, 'the bare template');
  for (const l of ['like Kurzgesagt videos', 'like MrBeast\'s last video', 'similar to this video I saw on TikTok', 'Reference: the Vox video on borders', 'same style as the Johnny Harris video on maps',
    'like the videos from Fern', 'copy the pacing of that Fern short', 'see my reference videos', 'like that Veritasium video', 'I have a reference clip', 'like those reels', 'in the style of Vox\'s explainer videos', 'References: two Fern shorts',
    // "like" as a verb or a platform beside a real reference does not hide it
    'I\'d like a YouTube Short like that Veritasium video', 'I would like it to feel like Kurzgesagt videos', 'we like that Veritasium video', 'like a YouTube video from Fern', 'I\'d like to copy the pacing of that Fern short', 'people who like Formula 1 videos, in the style of Vox\'s films'])
    assert.equal(asks(l), 1, 'no ask for: ' + l);
  for (const l of ['no reference video, start from the library', 'Reference: none', 'for people who like short videos about cooking', 'a calm film, like a slow morning', 'the ad copy for the spring sale ad', 'https://youtu.be/abc is my reference video',
    // "like" as a verb, a platform name and a viewer someone describes name no reference
    'I\'d like a YouTube Short about how tides work', 'I\u2019d really like a TikTok video about tides', 'We would like an Instagram reel for our bakery', 'people who would like a YouTube video about tides', 'people who like Formula 1 videos', 'They like Marvel films and gaming',
    'make it feel more like a real YouTube Short, faster cuts', 'I would like the TikTok video to be shorter', 'I\'d like this video to be shorter', 'people like Sam who watch short videos on the bus', 'someone like Sam who watches short videos on the bus', 'home cooks like my dad who want a quick video', 'it must not look like an AI video'])
    assert.equal(asks(l), 0, 'asked for: ' + l);
  const tl = (title, l = '') => { fs.writeFileSync(path.join(w, 'brief.md'), wb.replace('**The vision:** ', '**The vision:** ' + l)); return needs({ folder: w, project: { ...wp, title }, stage: { files: [] } }, 'purpose').filter(x => x.id === 'reference-video').length; };
  assert.equal(tl('Like Kurzgesagt videos but for tides'), 1); assert.equal(tl('Why Cats Like Short Videos'), 0); assert.equal(tl('Tides', 'the look of what I filmed, one short'), 0);
  ok('reference wordings: plurals, possessives, names, "similar to", "same style as", "pacing of", "Reference:" all ask; "no reference video", "I\'d like a YouTube Short", "people who like Formula 1 videos" stay quiet');
  assert.deepEqual(numbers('12,000 views, 6.1%, 1.2 million and 3k'), [12000, 6.1, 1200000, 3000]);
  fs.rmSync(temp, { recursive: true, force: true });
  console.log(`Ask, never guess: ${n} checks passed.`);
}
