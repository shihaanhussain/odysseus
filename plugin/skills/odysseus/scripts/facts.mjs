#!/usr/bin/env node
// Research and fact-checking. See guides/research.md.
//   node scripts/facts.mjs --sheet "the Great Molasses Flood" facts.md    a blank fact sheet to fill in
//   node scripts/facts.mjs --check facts.md                             every claim has two independent sources, a primary one where it counts, no weak sources
//   node scripts/facts.mjs --script script.txt --facts facts.md         every number, year, name and quote in the script is on the fact sheet
//        --script also takes the captions (.srt, .vtt, .ass) or a voiceover text: only the words said or shown are checked, not the timings
//   node scripts/facts.mjs --before-voice script.txt --facts facts.md [--voice sound/voice.wav] [--timeless]
//        the one gate every road to a voice goes through, light mode too (light.mjs, longform.mjs, say.mjs --voice, greenlight.mjs sign):
//        a number, year, quote, "biggest" or "was the first ... to" claim with no source, a number that is not the one its claim has, a source page that does
//        not hold the number (sources.mjs), or a stale topical fact (--fresh) stops it, exit 2, with the script's own line. No fact sheet is
//        needed for a script that claims nothing. --timeless leaves the 24 hours of topical facts to the day of the voice.
//   node scripts/facts.mjs --cite facts.md                              on-screen source lines and a description source list
//   node scripts/facts.mjs --fresh facts.md [--voice sound/voice.wav]   topical facts (news, leaks, anything still moving) were checked in the
//        24 hours before the voice is made: exit 2 when one is older, has no check date, or no label. With --voice the file's own time is
//        "when the voice was made"; without it, now. A sheet with no topical facts passes untouched. A fact checked again after the
//        voice was made passes: that is the way back for a take already recorded (if the fact moved, the script changes and the take is new).
//   node scripts/facts.mjs test
// Topical facts: Kind "topical" plus two more columns, Checked (2026-12-21 14:30; a date alone counts from the start of that day) and
// Label (confirmed, leak or theory). A film was voiced on leaks that had moved by the time it was made: 13 lines wrong, a whole re-voice.
// Fact sheet: a markdown table whose first column is the claim, then sources (URLs or "Author, Title, Year"), then kind and notes:
//   | Claim | Source 1 | Source 2 | Kind | Note |
//   | 21 people died | https://www.boston.gov/... | Puleo, Dark Tide, 2003 | primary | death records |
import './oops.js'; // plain-English errors
import { SCRIPTS } from './skillpin.mjs'; // printed commands name the current copy
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { NUMWORD, norm, valuesIn, wordNumbers } from './saidnumbers.mjs';

const argv = process.argv.slice(2), o = {}, pos = [];
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) o[argv[i].slice(2)] = argv[i + 1] === undefined || argv[i + 1].startsWith('--') ? true : argv[++i]; else pos.push(argv[i]);

// ---- source judgement
const WEAK = [[/chat\.openai|chatgpt|gemini\.google|claude\.ai|perplexity|copilot\.microsoft|\bai answer\b|\bchatbot\b|\bchatgpt\b/i, 'a chatbot is not a source; find where it got the fact'], [/tiktok\.com|instagram\.com|facebook\.com|x\.com\/|twitter\.com|reddit\.com|quora\.com|pinterest\./i, 'social media: find the original'], [/youtube\.com|youtu\.be/i, 'a video: cite what the video cites, unless the video itself is the primary record'], [/medium\.com|substack\.com|blogspot|wordpress\.com/i, 'a blog: fine for leads, weak as proof'], [/listverse|ranker\.com|boredpanda|buzzfeed|thefactsite|factretriever|mentalfloss\.com\/list/i, 'a list site: they copy each other; find the original'], [/\bunknown\b|\bsomewhere\b|\bi read\b|\bi heard\b|\bcommon knowledge\b|\beveryone knows\b/i, 'not a source']];
const START = [[/wikipedia\.org/i, 'Wikipedia is a starting point: cite the source in its footnote']];
const PRIMARY = /\.gov\b|\.gov\.|\.mil\b|\.edu\b|\.ac\.[a-z]{2}\b|doi\.org|pubmed|ncbi\.nlm|arxiv\.org|nature\.com|science\.org|sciencedirect|springer|wiley|jstor|archive\.org|nationalarchives|loc\.gov|britishnewspaperarchive|newspapers\.com|census|statistic|who\.int|un\.org|worldbank|oecd|imf\.org|europa\.eu|ons\.gov|data\.|court|patent/i;
const isSource = s => s && s.trim() && !/^(-|—|n\/?a|none|tbd|todo|\?)$/i.test(s.trim());
const domain = s => { const m = s.match(/https?:\/\/(?:www\.)?([^/\s)]+)/i); if (m) return m[1].toLowerCase().split('.').slice(-2).join('.'); return s.trim().toLowerCase().split(/[,.]/)[0].trim(); };

function readSheet(f, none) {
  if (!fs.existsSync(f)) { if (none) return []; console.error('No file ' + f); process.exit(1); }
  const rows = [];
  let head = null;
  for (const line of fs.readFileSync(f, 'utf8').split(/\r?\n/)) {
    if (!/^\s*\|/.test(line)) { head = null; continue; }
    const cells = line.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim());
    if (cells.every(c => /^:?-{2,}:?$/.test(c) || c === '')) continue;
    if (!head) { head = cells.map(c => c.toLowerCase()); if (!head.some(h => /claim|fact/.test(h))) head = ['skip']; continue; }
    if (head[0] === 'skip') continue;
    const get = re => { const i = head.findIndex(h => re.test(h)); return i >= 0 ? cells[i] || '' : ''; };
    const srcCols = head.map((h, i) => /source|ref|link|cite/.test(h) ? i : -1).filter(i => i >= 0);
    const claim = cells[head.findIndex(h => /claim|fact/.test(h))] ?? cells[0];
    if (!claim || /^e\.g\./i.test(claim)) continue;
    rows.push({ claim, sources: srcCols.map(i => cells[i] || '').flatMap(s => s.split(/\s*;\s*/)).filter(isSource), kind: get(/kind|type|primary/), note: get(/note/), checked: get(/checked|as of/), label: get(/label|status/) });
  }
  return rows;
}

// ---- a script against the sheet: every thing it says that the sheet does not back. [kind, what, line, stops the voice, why, whole line]
const STOPWORDS = new Set('that this with from have were they their there then than when what which about into over only just more most some many each after before during while would could been being also very much such like your you its the and for was are but not had has his her him she out one all who how why did does can will people years year'.split(' '));
const wordsOf = s => [...new Set(String(s).toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(w => w.length > 3 && !/^\d/.test(w) && !STOPWORDS.has(w) && !NUMWORD.test(w)).map(w => w.replace(/(ies|es|ed|ing|s)$/, '')))];
// the script's own counting, judged at the number itself and not by what stands near it: "step 12", "10 simple ways", "in 60 seconds". A year never is
const LISTED = 'tips|ways|reasons|things|steps|rules|facts|ideas|mistakes|lessons|signs|tricks|questions|habits|myths|secrets';
const BEFORE = new RegExp(`\\b(?:top|step|part|chapter|episode|page|line|scene|tip|rule|lesson|number|day|week|level|round|take|${LISTED})\\s+(?:the\\s+)?(?:next\\s+)?(?:[\\w]+\\s*(?:to|and|or|-|–)\\s*)?$`, 'i'), AFTER = new RegExp(`^(?:\\s*(?:to|or|and|-|–)\\s*\\d+)?\\s*(?:more\\s+)?(?:(?!(?:people|men|women|children|soldiers|workers|of|and)\\b)[\\w-]+\\s+)?(?:${LISTED})\\b`, 'i');
const SPAN = /\b(?:in|next|last)\s+(?:the\s+)?(?:next\s+|last\s+|under\s+|about\s+|just\s+)?$/i, SAID = /\b(?:thanks|one in|never in) a (?:hundred|thousand|million|billion)\b|\ba (?:hundred|thousand|million|billion) (?:times|words|reasons|ways|miles|things|to one|per ?cent)\b/i;
const counting = (line, at, end, claim = '') => { const v = line.slice(at, end), b = line.slice(0, at), a = line.slice(end), unit = a.match(/^[\s-]*(second|sec|minute|min)s?\b/i); return !/^(1[0-9]|20)\d\d$/.test(v) && (BEFORE.test(b) || AFTER.test(a) || (!!unit && SPAN.test(b) && !new RegExp('\\d\\s*' + unit[1], 'i').test(claim))); };
// each number of a line with the two words after it, and whether two of them count the same thing (7 years against 4 years)
const KINDS = [/^(second|minute|hour|day|week|month|year|decade|centur)/, /^(people|person|live|victim|dead)/, /^(metre|meter|feet|foot|inch|mile|kilomet|km|yard)/, /^(kg|kilo|ton|pound|gram|ounce)/, /^(percent|per|%)/];
const after = s => (s.match(/^[\s-]*([\p{L}%]+)(?:\s+([\p{L}]+))?/u) || []).slice(1).filter(Boolean).map(w => w.toLowerCase()), counted = t => { const s = norm(t); return [...[...s.matchAll(/\d+(?:\.\d+)?/g)].map(m => ({ v: +m[0], w: after(s.slice(m.index + m[0].length)) })), ...wordNumbers(t).map(m => ({ v: m.v, w: after(t.slice(m.at + m.text.length)) }))]; };
const alike = (A, B) => A.some(a => B.some(b => a.replace(/s$/, '') === b.replace(/s$/, '') || KINDS.some(k => k.test(a) && k.test(b))));
// "was the first woman to", "is the only bridge that": not "the first thing", "the only way", or the video's own parts
const FIRST = /(?<!\b(?:you|we|i) )\b(?:was|were|is|are|became|become)\s+(?:also\s+)?(?:the|its|their|his|her|one of the)\s+(?:very\s+)?(?:first|only)\s+(?!(?:thing|step|time|way|one|day|reason|rule|sign|question|part|place|of|tip|video|episode|chapter|lesson|scene|shot|film|story|clip|word|line|move|mistake|problem|option|choice|chance|hope|goal|job|morning|night|evening|week|month|year)s?\b)(?:[\w'-]+\s+){1,3}?(?:to|who|that|which|on|in|ever)\b/i;
// a source that is one: a chatbot, "common knowledge" and "I read it somewhere" are none (the list above)
const real = r => r.sources.filter(s => !WEAK[0][0].test(s) && !WEAK[WEAK.length - 1][0].test(s));
function unbacked(script, rows) {
  const sheet = rows.map(r => r.claim + ' ' + r.note).join(' \n ').toLowerCase();
  const N = rows.map(r => ({ ...r, nums: valuesIn(r.claim + ' ' + r.note), words: new Set(wordsOf(r.claim)), good: real(r) })), onSheet = new Set(N.filter(r => r.good.length).flatMap(r => r.nums));
  const text = script.split(/\r?\n/).filter(l => !l.trim().startsWith('#')).map(l => l.replace(/^\s*\[[^\]]*\]\s*/, '').replace(/\b(SEE|SHOT|SOUND|CUT):.*?(?=\b(?:HEAR|TEXT):|$)/gi, '')).join('\n');
  // a line's own claim, looked for over the line before it too: a script puts one sentence on a line ("It killed 21 people.")
  const near = line => { const k = lines.indexOf(line); return about(line) || (k > 0 ? about(lines[k - 1] + ' ' + line) : null); };
  // a real number on the wrong claim: another claim is plainly the one this line is about, and it has its own, different numbers
  const elsewhere = (line, v) => { const r = about(line); if (!r || !r.nums.length || r.nums.includes(v)) return null; const w = new Set(wordsOf(line)); return N.some(x => x.nums.includes(v) && wordsOf(x.claim).filter(y => w.has(y)).length >= [...r.words].filter(y => w.has(y)).length) ? null : r; };
  const miss = [], seen = new Set();
  const add = (kind, v, line, stop = false, why = '') => { const k = kind + v.toLowerCase() + (why ? line : ''); if (seen.has(k)) return; seen.add(k); miss.push([kind, v, line.trim().slice(0, 90), stop, why, line.replace(/^\s*(HEAR|VO|SAY|TEXT):\s*/i, '').trim()]); };
  // the sheet's claim a line is about: the row that shares the most words with it, two at least
  const about = line => { const w = new Set(wordsOf(line)); return N.map(r => ({ r, n: [...w].filter(x => r.words.has(x)).length })).filter(x => x.n >= 2 || (x.n && x.n === r1(x.r))).sort((a, b) => b.n - a.n)[0]?.r || null; }, r1 = r => r.words.size;
  const says = r => r ? `the fact sheet says "${r.claim}"${r.good.length ? ` (${r.good[0]})` : ''}` : 'it is not on the fact sheet, so it has no source';
  // a small number (2 to 10) is compared when the line is about a claim that counts the same thing; else it is listed, never called checked
  const small = (v, said, line, at, end) => { const r = near(line), w = after(line.slice(end)), own = new Set(wordsOf(line)); if (v < 2 || counting(line, at, end, r?.claim)) return;
    if (r && !r.nums.includes(v) && [...r.words].some(x => own.has(x) && !w.some(y => y.startsWith(x)))) { const C = counted(r.claim).filter(c => !(c.v > 1000 && c.v < 2100)), rival = w.length ? C.find(c => alike(c.w, w)) : C.length === 1 ? C[0] : null; if (rival && !counted(line).some(c => c.v === rival.v)) return add('number', said, line, true, says(r)); }
    if (!onSheet.has(v)) add('small number', (said + ' ' + (w[0] || '')).trim(), line); };
  const lines = text.split('\n');
  const WORDNUM = /\b(two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|thirty|forty|fifty|hundred|thousand|million|billion|half|dozen)\b/i;
  for (const line of lines) {
    for (const m of line.matchAll(/\$?\d[\d,]*(?:\.\d+)?\s?(?:%|percent|million|billion|thousand|km|kilometres|miles|metres|meters|feet|tons|tonnes|kg|years?|days?|hours?|minutes?|°)?/gi)) {
      const v = m[0].trim(), core = norm(v).match(/\d[\d.]*/)[0].replace(/\.$/, '');
      const end = m.index + m[0].match(/^\$?\d[\d,]*(?:\.\d+)?/)[0].replace(/,$/, '').length;
      if (core.length < 2 && !/%|million|billion|thousand/.test(v)) { small(+core, core, line, m.index, end); continue; }
      const counts = counting(line, m.index, end, near(line)?.claim);
      if (!onSheet.has(+core)) { const un = N.find(r => !r.good.length && r.nums.includes(+core)); add(/^(1[0-9]|20)\d\d$/.test(core) ? 'year' : 'number', v, line, !counts, un ? `"${un.claim}" is on the fact sheet with no source` : says(near(line))); }
      else { const r = elsewhere(line, +core); if (r) add('number', v, line, !counts, says(r)); }
    }
    const wn = line.match(WORDNUM); if (wn && !new RegExp('\\d\\s?' + wn[0], 'i').test(line) && !sheet.includes(wn[0].toLowerCase()) && !wordNumbers(line).some(w => w.v > 10 && w.text.toLowerCase().includes(wn[0].toLowerCase()))) add('number in words', wn[0], line);
    for (const w of wordNumbers(line)) if (w.v <= 10) small(w.v, w.text, line, w.at, w.at + w.text.length); else if (!counting(line, w.at, w.at + w.text.length, near(line)?.claim) && !SAID.test(line) && (!w.bare || near(line)?.nums.length || N.some(r => r.nums.length && wordsOf(line).some(x => r.words.has(x))))) { if (!onSheet.has(w.v)) { const un = N.find(r => !r.good.length && r.nums.includes(w.v)); add('number', w.text, line, true, un ? `"${un.claim}" is on the fact sheet with no source` : says(near(line))); } else { const r = elsewhere(line, w.v); if (r) add('number', w.text, line, true, says(r)); } }
    for (const q of line.matchAll(/["“]([^"”]{12,})["”]/g)) if (!sheet.includes(q[1].toLowerCase().slice(0, 30))) add('quote', q[1].slice(0, 40), line, /\b(said|says|wrote|told|called|according)\b/i.test(line), 'a quote needs the place it was said or written');
    for (const r of N.filter(r => !r.good.length && r.words.size > 1)) { const w = new Set(wordsOf(line)), n = [...r.words].filter(x => w.has(x)).length; if (n >= 2 && n >= r.words.size * 0.5) add('claim', r.claim.slice(0, 40), line, true, `"${r.claim}" is on the fact sheet with no source`); }
    const clean = line.replace(/^\s*(HEAR|TEXT):\s*/i, '');
    for (const m of clean.matchAll(/(?:^|(?<=[\s(]))((?:[A-Z][a-z]+(?:\s(?:of|de|van|von|the)\s|\s)){0,3}[A-Z][a-z]+)/g)) {
      const atStart = m.index === 0 || /[.!?:]\s*$/.test(clean.slice(0, m.index));
      if (atStart && !/\s/.test(m[0].trim())) continue;
      const v = m[0].trim().replace(/^(The|This|That|But|And|When|Then|In|On|At|By|For|So|If|A|An|From|To|Of)\s+/, ''); if (/^(The|This|That|But|And|When|Then|What|Why|How|Here|There|They|Their|It|In|On|At|By|For|So|If|We|You|He|She|His|Her|One|A|An|I)$/.test(v)) continue;
      if (!sheet.includes(v.toLowerCase())) add('name', v, line);
    }
    // "biggest", and "was the first ... to", are claims: the sheet's claim with that word has to be about the same thing as the line
    for (const m of line.matchAll(/\b(first|only|never|always|everyone|nobody|biggest|largest|smallest|oldest|deadliest|fastest|richest|invented|discovered)\b/gi)) {
      const hard = /^(biggest|largest|smallest|oldest|deadliest|fastest|richest|invented|discovered)$/i.test(m[0]) || (/^(first|only)$/i.test(m[0]) && FIRST.test(line)), k = lines.indexOf(line), w = new Set(wordsOf((k > 0 ? lines[k - 1] + ' ' : '') + line).filter(x => !wordsOf(m[0]).includes(x)));
      if (hard ? !N.some(r => new RegExp('\\b' + m[0] + '\\b', 'i').test(r.claim + ' ' + r.note) && [...r.words].some(x => w.has(x))) : !sheet.includes(m[0].toLowerCase())) add('strong word', m[0], line, hard, 'a claim like this needs a source'); }
  }
  return miss;
}

// ---- topical facts: still true when the voice is made
const LABELS = /\b(confirmed|leak|theory)\b/i, DAY = 864e5;
const when = s => { const m = String(s || '').match(/(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{1,2}):(\d{2}))?/); if (!m) return null; const d = new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0)); return isNaN(d) || d.getDate() !== +m[3] ? null : d; };
const topical = r => /topical/i.test(r.kind) || LABELS.test(r.label) || /\b(leak|theory|rumou?r)\b/i.test(r.kind);
const short = c => `"${c.slice(0, 50)}${c.length > 50 ? '...' : ''}"`, stamp = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
// what is wrong with the topical rows at the moment the voice is made: [] when they are all fresh
function stale(rows, at) {
  const bad = [];
  for (const r of rows.filter(topical)) {
    const d = when(r.checked);
    if (!LABELS.test(r.label)) bad.push(`${short(r.claim)}: no label. Say what it is in the Label column: confirmed, leak or theory.`);
    if (!d) bad.push(`${short(r.claim)}: no date it was checked on. Check it, then write when in the Checked column (2026-12-21 14:30).`);
    else if (at - d > DAY) bad.push(`${short(r.claim)}: checked ${stamp(d)}, ${((at - d) / 36e5).toFixed(0)} hours before the voice (${stamp(at)}). Over 24 hours: check it again, write the new date, and fix the script if it moved.`);
  }
  return bad;
}
if (o.fresh) {
  const rows = readSheet(o.fresh), top = rows.filter(topical);
  if (o.voice && o.voice !== true && !fs.existsSync(o.voice)) { console.error('No voice file at ' + o.voice); process.exit(1); }
  const at = o.now && o.now !== true ? when(o.now) : o.voice && o.voice !== true ? fs.statSync(o.voice).mtime : new Date();
  if (!at) { console.error('--now is a date and time: 2026-12-21 14:30'); process.exit(1); }
  if (!top.length) { console.log(`No topical facts on the sheet (${rows.length} claims): nothing to check again before the voice.`); process.exit(0); }
  const bad = stale(rows, at);
  if (!bad.length) { console.log(`${top.length} topical fact${top.length > 1 ? 's' : ''}, each labelled and checked in the 24 hours before the voice (${stamp(at)}).`); process.exit(0); }
  console.log(`NOT FRESH: ${new Set(bad.map(b => b.split(': ')[0])).size} of ${top.length} topical facts. No voice is made on these until they are checked again:\n- ` + bad.join('\n- '));
  process.exit(2);
}
if (pos[0] === 'test') {
  const fail = [], ok = (c, m) => { if (!c) fail.push(m) }, d = fs.mkdtempSync(path.join(os.tmpdir(), 'facts test ')), me = fileURLToPath(import.meta.url);
  const run = (...a) => { const r = spawnSync(process.execPath, [me, ...a], { encoding: 'utf8' }); return { s: r.status, o: (r.stdout || '') + (r.stderr || '') }; };
  const sheet = (name, rows) => { const f = path.join(d, name); fs.writeFileSync(f, '# Fact sheet\n\n| Claim | Source 1 | Source 2 | Kind | Checked | Label | Note |\n|---|---|---|---|---|---|---|\n' + rows.map(r => '| ' + r.join(' | ') + ' |').join('\n') + '\n'); return f; };
  try {
    const src = ['https://www.loc.gov/item/1', 'Smith, The Film Year, 2026'];
    // the real failure: a film voiced on leaks checked days before. One had moved by the time of the voice
    const old = sheet('old.md', [['The film runs 150 minutes', ...src, 'topical', '2026-12-10 09:00', 'leak', ''], ['The studio opened in 1923', ...src, 'primary', '', '', '']]);
    let r = run('--fresh', old, '--now', '2026-12-16 10:00');
    ok(r.s === 2 && /NOT FRESH: 1 of 1 topical/.test(r.o) && /145 hours before the voice/.test(r.o), 'a leak checked six days before the voice blocks it: ' + r.o.trim());
    r = run('--fresh', old, '--now', '2026-12-10 20:00'); ok(r.s === 0 && /1 topical fact, each labelled and checked/.test(r.o), 'the same sheet eleven hours after the check passes: ' + r.o.trim());
    r = run('--fresh', old, '--now', '2026-12-11 09:01'); ok(r.s === 2, 'one minute past 24 hours is refused');
    // the way back for a voice already made: check the facts again; when none moved, the new date goes in and the take stands
    r = run('--fresh', old, '--now', '2026-12-09 09:00'); ok(r.s === 0, 'a fact checked again after the voice was made passes: ' + r.o.trim().split('\n').pop());
    // a voice file's own time is when the voice was made
    const vo = path.join(d, 'voice.wav'); fs.writeFileSync(vo, 'x'); fs.utimesSync(vo, new Date(2026, 11, 16, 10, 0), new Date(2026, 11, 16, 10, 0));
    r = run('--fresh', old, '--voice', vo); ok(r.s === 2 && /145 hours/.test(r.o), 'with --voice the file\'s own time is used: ' + r.o.trim().split('\n').pop());
    // no label, no date
    r = run('--fresh', sheet('nolabel.md', [['The trailer lands on Friday', ...src, 'topical', '2026-12-16 09:00', '', '']]), '--now', '2026-12-16 10:00'); ok(r.s === 2 && /no label/.test(r.o), 'a topical fact with no label is refused: ' + r.o.trim().split('\n').pop());
    r = run('--fresh', sheet('nodate.md', [['The villain is recast', ...src, 'topical', '', 'theory', '']]), '--now', '2026-12-16 10:00'); ok(r.s === 2 && /no date it was checked on/.test(r.o), 'a topical fact with no check date is refused: ' + r.o.trim().split('\n').pop());
    r = run('--fresh', sheet('labelonly.md', [['The villain is recast', ...src, 'secondary', '2026-12-01', 'leak', '']]), '--now', '2026-12-16 10:00'); ok(r.s === 2, 'a row labelled leak is topical whatever its Kind says');
    // the good piece: a history sheet with no topical facts passes untouched, and its ordinary check is unchanged
    const hist = path.join(d, 'hist.md'); fs.writeFileSync(hist, '| Claim | Source 1 | Source 2 | Kind | Note |\n|---|---|---|---|---|\n| The studio opened in 1923 | ' + src.join(' | ') + ' | primary | |\n');
    r = run('--fresh', hist, '--now', '2031-01-01 10:00'); ok(r.s === 0 && /No topical facts/.test(r.o), 'a sheet with no topical facts passes, years later: ' + r.o.trim());
    r = run('--check', hist); ok(r.s === 0, 'the ordinary check of that sheet still passes: ' + r.o.trim().split('\n').pop());
    r = run('--check', sheet('nolabel2.md', [['The trailer lands on Friday 12', ...src, 'topical, primary', '', '', '']])); ok(r.s === 2 && /topical/.test(r.o), 'the research check names a topical fact with no date or label: ' + r.o.trim().split('\n').pop());
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
  if (fail.length) { console.log('facts self-test: FAILED\n' + fail.join('\n')); process.exit(2); }
  console.log('facts self-test: ok (a stale leak blocks the voice, a fresh one passes, no label or date is refused, a sheet with no topical facts is untouched)'); process.exit(0);
}

// ---- blank sheet
if (o.sheet) {
  const topic = String(o.sheet === true ? 'TOPIC' : o.sheet), out = pos[0];
  const md = `# Fact sheet: ${topic}

The question the video answers: ______
The one surprising fact (the hook): ______

| Claim | Source 1 | Source 2 | Kind | Note |
|---|---|---|---|---|
| e.g. 21 people died | https://... (the record itself) | Author, Book, Year | primary | where exactly: page, table, timestamp |
|  |  |  |  |  |

Kind: primary (the record, study, document, data or witness itself), secondary (someone reporting it), or estimate.
Anything still moving (news, a leak, a release not out yet) is also topical: write "topical" in Kind and add two columns, Checked
(the day and time you last checked it, 2026-12-21 14:30) and Label (confirmed, leak or theory). The voice is made within 24 hours of
the oldest check: node scripts/facts.mjs --fresh facts.md

## Disputed or uncertain

| Claim | Version A and source | Version B and source | What the video will say |
|---|---|---|---|
|  |  |  |  |

## People to quote

| Who | What they said, word for word | Where and when | Permission or licence |
|---|---|---|---|
|  |  |  |  |

## Pictures, footage and maps

| What | Source | Licence | Credit line |
|---|---|---|---|
|  |  |  |  |
`;
  if (out) { fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true }); fs.writeFileSync(out, md); console.log('Wrote ' + out); } else console.log(md);
  process.exit(0);
}

// ---- check a sheet
if (o.check) {
  const rows = readSheet(o.check);
  if (!rows.length) { console.error('No claims found. The sheet needs a markdown table whose first column is the claim (node scripts/facts.mjs --sheet "topic" facts.md).'); process.exit(1); }
  const warn = [];
  rows.forEach((r, i) => {
    const n = `Claim ${i + 1} ("${r.claim.slice(0, 50)}${r.claim.length > 50 ? '...' : ''}")`;
    const hard = /\d|\b(first|last|only|never|always|every|all|most|biggest|largest|smallest|oldest|fastest|invented|discovered|said|wrote)\b/i.test(r.claim);
    if (!r.sources.length) { warn.push(`${n}: no source.`); return; }
    const weak = r.sources.flatMap(s => WEAK.filter(([re]) => re.test(s)).map(([, why]) => why));
    const start = r.sources.flatMap(s => START.filter(([re]) => re.test(s)).map(([, why]) => why));
    const good = r.sources.filter(s => !WEAK.some(([re]) => re.test(s)) && !START.some(([re]) => re.test(s)));
    const doms = new Set(good.map(domain));
    for (const w of new Set(weak)) warn.push(`${n}: ${w}.`);
    for (const w of new Set(start)) warn.push(`${n}: ${w}.`);
    if (hard && doms.size < 2) warn.push(`${n}: ${doms.size ? 'one independent source' : 'no strong source'}. Numbers, dates, names, quotes and "first/only/biggest" need two that did not copy each other.`);
    const prim = /primary/i.test(r.kind) || good.some(s => PRIMARY.test(s));
    const est = /estimate/i.test(r.kind) && /\b(about|around|roughly|estimated|up to|as many as|nearly)\b/i.test(r.claim);
    if (/\d/.test(r.claim) && !prim && !est) warn.push(`${n}: a number with no primary source (the study, record, dataset or document itself).`);
    if (/\b(studies show|scientists say|experts say|research shows|it is said|some say|many believe)\b/i.test(r.claim)) warn.push(`${n}: "${r.claim.match(/studies show|scientists say|experts say|research shows|it is said|some say|many believe/i)[0]}" hides who. Name the study or the person.`);
    if (/\b(\d+)0{3,}\b/.test(r.claim.replace(/,/g, '')) && !/about|around|roughly|nearly|over|more than|estimate/i.test(r.claim + ' ' + r.kind)) warn.push(`${n}: a round number. Is it exact, or should the video say "about"?`);
    if (/\bestimate/i.test(r.kind) && !/about|around|roughly|estimated|up to|as many as/i.test(r.claim)) warn.push(`${n}: marked as an estimate; say "about" or "an estimated" in the video.`);
    if (topical(r) && (!when(r.checked) || !LABELS.test(r.label))) warn.push(`${n}: topical, with ${[!when(r.checked) && 'no Checked date', !LABELS.test(r.label) && 'no Label (confirmed, leak or theory)'].filter(Boolean).join(' and ')}. It is checked again in the 24 hours before the voice: facts.mjs --fresh`);
  });
  const ok = rows.length - new Set(warn.map(w => w.split(':')[0])).size;
  console.log(`${rows.length} claims, ${ok} with no problems.`);
  if (warn.length) { console.log('\nTo fix:\n- ' + warn.join('\n- ')); process.exit(2); }
  console.log('Every claim has strong sources. Now run --script to check the script against the sheet.');
  process.exit(0);
}

// ---- check a script against the sheet
if (o.script) {
  if (!fs.existsSync(o.script)) { console.error('No file ' + o.script); process.exit(1); }
  if (!o.facts) { console.error('Add --facts facts.md'); process.exit(1); }
  const raw = fs.readFileSync(o.script, 'utf8'), ext = path.extname(o.script).toLowerCase();
  // captions: keep only the words (an index line, a timing line, an ASS header and its {\tags} are not claims)
  const words = ext === '.ass' || ext === '.ssa' ? raw.split(/\r?\n/).filter(l => /^Dialogue:/i.test(l)).map(l => l.split(',').slice(9).join(',').replace(/\{[^}]*\}/g, '').replace(/\\N/gi, ' '))
    : ext === '.srt' || ext === '.vtt' ? raw.replace(/\r/g, '').split(/\n\s*\n/).flatMap(b => { const ls = b.split('\n'), t = ls.findIndex(l => /-->/.test(l)); return t < 0 ? [] : ls.slice(t + 1).filter(l => l.trim()).map(l => l.replace(/<[^>]+>/g, '')); })
    : raw.split(/\r?\n/);
  const rows = readSheet(o.facts, !!o['no-sheet']), miss = unbacked(words.join('\n'), rows).filter(m => m[0] !== 'small number' && !(o['no-sheet'] && m[0] === 'number' && !m[3])); // those are read out at the gate before the voice
  if (!miss.length) { console.log(`Every number, year, name, quote and strong claim in the script is on the fact sheet (${rows.length} claims).`); process.exit(0); }
  console.log(`${miss.length} things in the script are not on the fact sheet. Add each with its sources, or cut it:\n`);
  for (const [k, v, l, , why] of miss) console.log(`- ${k.padEnd(16)} ${v.padEnd(22)} in: ${l}${why ? '  (' + why + ')' : ''}`);
  process.exit(2);
}

// ---- the gate before the voice
if (o['before-voice']) {
  // a made-up story has no facts to back: the maker says so once (project.mjs policy --kind fiction), and every road to a voice reads it here
  { let kind = o.kind; try { kind = JSON.parse(fs.readFileSync(path.join(path.dirname(path.resolve(String(o['before-voice']))), 'project.json'), 'utf8')).kind || kind; } catch {} if (kind === 'fiction') { console.log('Fiction: the script is not checked against a fact sheet (kind fiction).'); process.exit(0); } }
  const sf = o['before-voice'], ff = o.facts && o.facts !== true ? o.facts : path.join(path.dirname(path.resolve(String(sf))), 'facts.md'), has = fs.existsSync(ff);
  if (sf === true || !fs.existsSync(sf)) { console.error('No script at ' + sf); process.exit(1); }
  const script = fs.readFileSync(sf, 'utf8'), rows = readSheet(ff, true), M = unbacked(script, rows), stop = M.filter(m => m[3]), soft = M.filter(m => !m[3] && m[0] !== 'small number'), little = [...new Set(M.filter(m => !m[3] && m[0] === 'small number').map(m => m[1]))];
  if (stop.length) {
    const by = new Map(); for (const [k, v, , , why, line] of stop) by.set(line, [...(by.get(line) || []), `${k} ${v}: ${why}`]);
    console.log(`NOT BACKED: ${by.size} line${by.size === 1 ? '' : 's'} of the script claim${by.size === 1 ? 's' : ''} what no source here says. No voice is made on ${by.size === 1 ? 'it' : 'them'}:\n` + [...by].map(([l, w]) => `- "${l}"\n    ${[...new Set(w)].slice(0, 3).join('\n    ')}`).join('\n')
      + `\nNext: correct the line in ${sf}, or ${has ? 'add the claim to' : 'write the claim in a fact sheet at'} ${ff} with where it comes from${has ? '' : ` (node ${path.join(SCRIPTS, 'facts.mjs')} --sheet "the topic" ${ff})`}. The maker's own figure counts: write "the maker" and the day they said it as the source. A made-up story: write "made up for this film".`);
    process.exit(2);
  }
  const top = rows.filter(topical), at = o.voice && o.voice !== true && fs.existsSync(o.voice) ? fs.statSync(o.voice).mtime : new Date(), old = o.timeless ? [] : stale(rows, at);
  if (old.length) { console.log(`NOT FRESH: ${new Set(old.map(b => b.split(': ')[0])).size} of ${top.length} topical facts. No voice is made on these until they are checked again:\n- ` + old.join('\n- ')); process.exit(3); }
  // the source says it: every web source is opened once per version of the sheet (sources.mjs); a page that does not open is said, never passed over in silence
  let src = '';
  if (rows.some(r => /https?:\/\/|\b10\.\d{4,9}\//.test(r.sources.join(' ')))) {
    const sj = ff + '.sources.json', sum = crypto.createHash('sha1').update(fs.readFileSync(ff)).digest('hex'); let S = null; try { S = JSON.parse(fs.readFileSync(sj, 'utf8')); } catch {}
    if (S?.sha1 === sum && S.bad === 0 && S.offline === 0) src = '; their web sources were opened and hold the numbers';
    else {
      const r = spawnSync(process.execPath, [path.join(path.dirname(fileURLToPath(import.meta.url)), 'sources.mjs'), ff, '--timeout', '8'], { encoding: 'utf8', maxBuffer: 1 << 26 });
      if (r.status === 2) {
        const no = r.stdout.split(/\r?\n/).filter(l => /^REFUSED/.test(l)), L = script.split(/\r?\n/).map(l => l.trim()).filter(l => l && !l.startsWith('#')), used = rows.filter(x => no.some(l => l.includes(`"${x.claim.slice(0, 60)}"`)));
        const quoted = used.map(x => { const v = valuesIn(x.claim), l = L.find(l => valuesIn(l).some(n => n > 10 && !(n > 1000 && n < 2100) && v.includes(n))) || L.find(l => valuesIn(l).some(n => n > 10 && v.includes(n))) || L.find(l => { const w = new Set(wordsOf(l)); return wordsOf(x.claim).filter(y => w.has(y)).length > 1; }); return l ? `- "${l}"\n    the script says it from the claim "${x.claim}"` : ''; }).filter(Boolean);
        if (quoted.length) { console.log(`THE SOURCE DOES NOT SAY IT: ${quoted.length} line${quoted.length === 1 ? '' : 's'} of the script. No voice is made on ${quoted.length === 1 ? 'it' : 'them'}:\n${quoted.join('\n')}\n${no.join('\n')}\nNext: open the source, put its real number in ${ff} and in the script, or give a source that has it.`); process.exit(2); }
        src = '; a claim the script does not use is not in its source (sources.mjs)';
      } else src = r.status === 0 ? '; their web sources were opened and hold the numbers' : '; NOT OPENED: some web sources could not be reached or read as a page (offline, blocked, or a PDF), so check those by hand';
    }
  }
  console.log(`Facts: ${stop.length ? '' : rows.length ? `every number ${little.length ? 'over 10 ' : ''}and claim in the script is on the fact sheet with a source (${rows.length} claims${top.length && !o.timeless ? `, ${top.length} topical and fresh` : ''})${src}` : 'the script makes no claim that needs a source'}.${little.length ? ` Small numbers, not checked against anything: ${little.slice(0, 8).join(', ')}.` : ''}${soft.length ? ` Read these once yourself: ${[...new Set(soft.map(m => m[1]))].slice(0, 8).join(', ')}.` : ''}`);
  process.exit(0);
}

// ---- citations
if (o.cite) {
  const rows = readSheet(o.cite);
  const short = s => { const u = s.match(/https?:\/\/(?:www\.)?([^/\s)]+)/i); if (u) return u[1]; const y = s.match(/\b(?:1[5-9]|20)\d\d\b/); return [s.split(',')[0].trim(), y && y[0]].filter(Boolean).join(', '); };
  console.log('On screen (small, bottom corner, while the fact is shown):');
  rows.forEach(r => r.sources.length && console.log(`  ${r.claim.slice(0, 40)} -> Source: ${short(r.sources[0])}`));
  console.log('\nDescription:\nSources');
  const all = [...new Set(rows.flatMap(r => r.sources))];
  all.forEach(s => console.log('- ' + s));
  process.exit(0);
}

console.log(`node scripts/facts.mjs --sheet "topic" facts.md
node scripts/facts.mjs --check facts.md
node scripts/facts.mjs --script script.txt --facts facts.md
node scripts/facts.mjs --before-voice script.txt --facts facts.md
node scripts/facts.mjs --cite facts.md
node scripts/facts.mjs --fresh facts.md [--voice sound/voice.wav]`);
