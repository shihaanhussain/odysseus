// The crew called only when a job needs it: Solon (legal), Cerberus (licences and secrets), Daedalus (model versions), Ariadne (cut-outs),
// Aristarchus (proofreading), Pheme (trends), Eris (packaging tests), Eunomia (client and brand), Themis (release), and the second half below them.
// Who is needed for which format is one table, TABLE, near the end: agents.mjs casts from it. No command of its own: agents.mjs calls it at every gate and at the make brief, through
// callCrew in crewcall.mjs. Each role reads the project, runs the check the skill already has, and gives back one of three answers:
//   { idle: why }                    this job does not need it: "not called: why" in studio/run.log
//   { faults: [...] }                refused, in plain words with the next step
//   { value, say }                   locked in the role's own file under studio/
// Off for one project: "<role>": {"off": "why"} in project.json, the maker's word, logged at every use.
import './exepath.js'; // programs come from PATH, never from the current folder
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url)), skill = path.join(here, '..');
const load = f => { try { return fs.readFileSync(f, 'utf8'); } catch { return ''; } }, read = (d, f) => load(path.join(d, f));
const node = (script, args) => spawnSync(process.execPath, [path.join(here, script), ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const linesOf = r => (String(r.stdout || '') + String(r.stderr || r.error || '')).split(/\r?\n/);
// every file under one folder of the project, named from the project with forward slashes; the crew's own papers are not the film
const PAPERS = /^(\..*|node_modules|studio|watchdog|departments|coldread|ghost)$/;
const walk = (d, sub = '', test = () => true) => { let e = []; try { e = fs.readdirSync(path.join(d, sub), { withFileTypes: true }); } catch { return []; }
  return e.sort((a, b) => a.name < b.name ? -1 : 1).flatMap(x => { const f = sub ? sub + '/' + x.name : x.name; return x.isDirectory() ? (PAPERS.test(x.name) ? [] : walk(d, f, test)) : test(x.name) ? [f] : []; }); };
const field = (text, k) => { const m = text.replace(/<!--[\s\S]*?-->/g, '').match(new RegExp('\\*\\*' + k + ':\\*\\*([^\\n]*)')); return m && !/^_*$/.test(m[1].trim()) ? m[1].trim() : ''; };
// every markdown table row, by its own column names
function tables(text) {
  const out = []; let head = null;
  for (const l of text.replace(/<!--[\s\S]*?-->/g, '').split(/\r?\n/)) {
    if (!/^\s*\|/.test(l)) { head = null; continue; }
    const c = l.trim().replace(/^\||\|$/g, '').split('|').map(x => x.trim());
    if (c.every(x => /^:?-*:?$/.test(x))) continue;
    if (!head) head = c.map(x => x.toLowerCase()); else out.push(Object.fromEntries(head.map((h, i) => [h, c[i] || ''])));
  }
  return out;
}
const assets = d => tables(read(d, 'rights.md')).filter(r => r.asset && r.asset !== '-' && !/^(rejected|not used)$/i.test(r.decision || ''));
const own = r => /^(my own|own|mine)\b/i.test(r.licence || '');

// ---- the skill's own English, from its guides: which words are words. No dictionary to install; it says what it does not know.
let WORDS; const LOWER = new Map(), NAMED = new Map(); // how often the guides write it small, and how often with a capital inside a sentence: five times as often is a name (YouTube), not a word; between the two (Rust, Meta) is said, never refused
function words() {
  if (WORDS) return WORDS;
  WORDS = new Map();
  const add = t => { for (const w of t.toLowerCase().match(/[a-z]+/g) || []) WORDS.set(w, (WORDS.get(w) || 0) + 1);
    const prose = t.replace(/```[\s\S]*?```|`[^`\n]*`|https?:\S+|[\w-]+(?:[./][\w-]+)+/g, ' '); for (const w of prose.match(/(?<![\w-])[a-z]+(?![\w-])/g) || []) LOWER.set(w, (LOWER.get(w) || 0) + 1); for (const [, w] of prose.matchAll(/[a-z,;] ([A-Z][A-Za-z]+)/g)) NAMED.set(w.toLowerCase(), (NAMED.get(w.toLowerCase()) || 0) + 1); };
  for (const sub of ['guides', 'parts']) for (const f of walk(skill, sub, n => /\.md$/.test(n))) add(read(skill, f));
  for (const f of ['departments.json', 'crew.json']) add(load(path.join(here, f)));
  return WORDS;
}
const stem = w => [w, ...[/'s$/, /s$/, /es$/, /ed$/, /ing$/, /ly$/, /er$/, /ers$/, /d$/, /r$/, /ness$/, /ful$/, /less$/, /est$/, /able$/].filter(x => x.test(w)).flatMap(x => { const b = w.replace(x, ''); return [b, b + 'e', b.replace(/(.)\1$/, '$1'), b.replace(/i$/, 'y')]; })];
const isWord = w => stem(w.toLowerCase()).some(x => x.length > 1 && words().has(x));
const isName = w => { words(); const l = w.toLowerCase().replace(/['\u2019]s$/, ''); return (NAMED.get(l) || 0) > 4 * (LOWER.get(l) || 0); }, plainWord = w => { words(); const l = w.toLowerCase(); return LOWER.has(l) ? !isName(l) : !isName(l) && stem(l).some(x => x.length > 1 && LOWER.has(x)); };

// ---- Solon: legal counsel
const ACCUSE = /\b(stole|steals?|stealing|stolen|embezzl\w+|defraud\w*|fraud\w*|scam\w*|swindl\w+|con (?:man|artist)|lied|liars?|brib\w+|corrupt\w*|crooks?|criminals?|murder\w*|rap(?:ed|ist)|molest\w+|assault\w*|abus(?:ed|es|er|ing)|launder(?:ed|s|ing)|plagiari[sz]\w+|cheat(?:s|ed|er)|covered up|sex offender|paedophile|pedophile|terrorist|blackmail\w*|extort\w*)\b/i;
const PLAIN = new Set('A I Monday Tuesday Wednesday Thursday Friday Saturday Sunday January February March April May June July August September October November December God Mr Mrs Ms Dr Thief Thieves Robbers Burglars Pirates'.split(' '));
const G = (re, flags = 'iu') => new RegExp(re, flags), ACC = ACCUSE.source;
function namesIn(s, title) { // capitalised words inside a sentence, with their place; the first word, and any word of a title, only when it is not plain English
  const found = [], start = s.match(/^[^\p{L}\p{N}]*/u)[0].length;
  for (const m of s.matchAll(/\p{Lu}[\p{L}'\u2019-]*(?:\s+(?:(?:of|the|and|de|van|von)\s+)?\p{Lu}[\p{L}'\u2019-]*)*/gu)) {
    let w = m[0].split(/\s+/); const loud = x => x.length > 1 && x === x.toUpperCase(), end = m.index + m[0].length;
    if (m.index === start && (w.length > 1 ? plainWord(w[0]) : isWord(w[0]) && !isName(w[0]))) w = w.slice(1);
    w = w.filter(x => !PLAIN.has(x) && !ACCUSE.test(x) && !(/^\p{Lu}/u.test(x) && (title || loud(x)) && plainWord(x)));
    while (w.length && /^(of|the|and|de|van|von)$/.test(w[0])) w = w.slice(1); while (w.length && /^(of|the|and|de|van|von)$/.test(w.at(-1))) w = w.slice(0, -1);
    // "YouTube scammers stole it" accuses the scammers, not YouTube
    if (w.length === 1 && isWord(w[0]) && G('^\\s+\\p{Ll}+s\\s+(?:' + ACC + '|(?:were|are|have|had|who|that|often|still|once)\\b)', 'u').test(s.slice(end))) continue;
    if (w.some(x => /^\p{Lu}/u.test(x))) found.push({ name: w.join(' '), at: m.index + m[0].indexOf(w[0]), end });
  }
  return found;
}
// what a text says somebody did, by kind, and how sure it is: 2 it says so, 1 accused of it, 0 cleared of it. One kind never proves another.
const KINDS = Object.entries({ theft: /^(st[eo]|embezzl|theft|thie|larcen|robb)/i, fraud: /^(defraud|fraud|scam|swindl|con |cheat|embezzl)/i, lying: /^(lie|liar|covered)/i, bribery: /^(brib|corrupt)/i, murder: /^(murder|manslaughter|homicide)/i, sex: /^(rap|molest|sex|p(a)?edo)/i, violence: /^(assault|abus)/i, laundering: /^launder/i, copying: /^plagiari/i, terror: /^terror/i, blackmail: /^(blackmail|extort)/i, crime: /^(criminal|crook)/i });
const SAID = G('(?<not>\\b(?:never|not|cannot)\\b(?! guilty)|n[\'\u2019]t\\b)|(?<no>\\b(?:cleared|acquitted|not guilty|innocent|exonerated|denie[sd]|no evidence|wrongly|falsely)\\b)|(?<open>\\b(?:accused|alleg\\w+|charged with|suspected|sued|indicted|investigated|said to have)\\b)|(?<yes>\\b(?:convicted|guilty|admitted|confessed|sentenced|jailed)\\b)|(?<over>\\b(?:quashed|overturned|dismissed|withdrawn|proved false)\\b)|(?<turn>\\bbut\\b|;|\\.\\s)|(?<wrong>' + ACC + '|\\b(?:theft|thief|thieves|larceny|robbed|robbery|manslaughter|homicide)\\b)', 'giu');
function wrongs(text) {
  const each = [], out = new Map(); let sure = 2, not = -1, last = '';
  for (const m of text.matchAll(SAID)) { const g = m.groups, end = m.index + m[0].length;
    if (g.not) { not = end; continue; } if (g.no) sure = 0; else if (g.open) sure = Math.min(sure, 1); else if (g.yes || g.turn) sure = 2; if (!g.turn) last = g.yes ? 'yes' : g.over ? 'over' : '';
    if (g.wrong) { const v = not >= 0 && text.slice(not, m.index).trim().split(/\s+/).length <= 3 ? 0 : sure; each.push({ v, kinds: KINDS.filter(([, re]) => re.test(m[0])).map(([k]) => k) }); } }
  if (last === 'yes') for (const x of each) x.v = 2; if (last === 'over') for (const x of each) x.v = 0; // "denied the fraud but was convicted"; "her conviction for fraud was quashed"
  for (const x of each) for (const k of [...x.kinds, 'crime']) out.set(k, Math.max(out.get(k) ?? 0, x.v)); return { each, out };
}
// one person or company under two spellings of the name: the full name, or the surname with nobody else's first name before it. Never half a word, never the first name alone.
const fold = s => s.normalize('NFKD').replace(/\p{M}/gu, '').replace(/['\u2019]s(?!\p{L})/gu, ''), TITLED = /^(mr|mrs|ms|miss|dr|sir|lady|lord|captain|prof|professor|king|queen|president|judge|the|ltd|limited|inc|llc|corp|company|co|plc|gmbh)\.?$/i;
const nameWords = s => fold(s).replace(/\([^)]*\)/g, ' ').split(/[\s,]+/).map(x => x.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}.]+$/gu, '')).filter(x => x && !TITLED.test(x));
function sameName(name, text) {
  const t = nameWords(name), s = fold(text), one = x => '(?<![\\p{L}\\p{N}])' + esc(x) + '(?![\\p{L}\\p{N}])'; if (!t.length) return false; if (t.length === 1) return G(one(t[0])).test(s);
  if (G(one(t[0]) + "(?:\\s+\\p{L}[\\p{L}.'\\-]*){0,2}?\\s+" + t.slice(1).map(one).join('\\s+')).test(s)) return true;
  for (const m of s.matchAll(G('(?:(\\S+)\\s+(?:\\p{L}\\.\\s+)*)?' + one(t.at(-1)), 'giu'))) { const b = m[1] || ''; if (!/^\p{Lu}/u.test(b) || /[.:;,)]$/.test(b) && b.length > 2 || TITLED.test(b) || plainWord(b) || (/^\p{Lu}\.?$/u.test(b) && b[0] === t[0][0]) || (b.length > 2 && b.slice(0, 3).toLowerCase() === t[0].slice(0, 3).toLowerCase())) return true; } // "Bernie" and "Bernard"
  return false;
}
const shortName = n => { const h = n.split(/\s+(?:of|from)\s+/)[0]; return nameWords(h).length > 1 ? h : n; }; // "Marcus Vell of Harbour Town" is Marcus Vell
// who a sentence accuses. sure: they stand right at the accusing word, and each needs proof; otherwise one proved name in the sentence is enough
function accused(q, title) {
  const names = namesIn(q, title), sure = new Set();
  for (const a of q.matchAll(G(ACC, 'giu'))) { const end = a.index + a[0].length, before = names.filter(n => n.end <= a.index).at(-1), after = names.find(n => n.at >= end);
    if (/(ed|stolen)$/i.test(a[0]) && /\b(was|were|been|be|being|is|are|got)\s+(\p{L}+ly\s+)?$/iu.test(q.slice(0, a.index))) { if (after && /\bby\s+(\p{Ll}+\s+){0,3}$/u.test(q.slice(end, after.at))) sure.add(after); continue; } // "was robbed by ..."
    if (before && /^['\u2019s]*[\s,]*((\p{Ll}+ly|also|never|once|always|often|then|had|has|have|is|was|were|are|a|an|the|been)\s+){0,4}$/u.test(q.slice(before.end, a.index))) sure.add(before);
    if (after && /(er|or|ist|man|artist|crook|criminal|liar|fraud|cheat)s?$/i.test(a[0]) && /^\s+$/.test(q.slice(end, after.at))) sure.add(after); }
  return { names, sure: [...sure] };
}
const PLACED = /\b(in|to|at|from|near|of|on|for|with|by|into|towards?)\s+(the\s+)?$/i; // "in London" names a place, not who did it
const beside = (q, all, from) => { const out = new Set(from), names = all.filter(n => out.has(n) || !PLACED.test(q.slice(0, n.at))); for (let i = 1; i < names.length; i++) if (/^\s*(,|and|&|,\s*and)\s*$/.test(q.slice(names[i - 1].end, names[i].at)) && (out.has(names[i - 1]) || out.has(names[i]))) { out.add(names[i - 1]); out.add(names[i]); } return [...out]; }; // "Vell and Hale stole it"
// an accusing sentence with no name: "He stole every penny" is about the last person named; "He was robbed" and "He stole a glance" accuse nobody
function byPronoun(q) {
  for (const a of q.matchAll(G(ACC, 'giu'))) { const before = q.slice(0, a.index), m = before.match(/\b(he|she|they|it)\b((?:\s+[\p{L}'\u2019]+,?){0,4})\s*$/iu), his = before.match(/\b(his|her|their|its)\s+(?:\p{L}+\s+)?$/iu);
    if (his && /^(fraud|scam|embezzl|swindl|plagiar|brib|corrupt|launder|cover)/i.test(a[0]) && !/(er|ster|or)s?$/i.test(a[0])) return his[1].toLowerCase();
    if (!m || /\b(\w+(body|one)|thieves|people|that|who|said|says|told|knew|heard|thought|believed)\b/i.test(m[2])) continue;
    if (/(ed|stolen)$/i.test(a[0]) && /\b(was|were|been|got|being|is|are)\s+(\p{L}+(ed|en|ly),?\s+(and\s+)?)*$/iu.test(before)) continue;
    if (/^it$/i.test(m[1]) && /\b(he|she|him|his|her)\b/i.test(q)) continue; // "It stole his sleep"
    if (/^st[eo]/i.test(a[0]) && /^\s+((a|an|another|the|his|her)\s+)?(\p{L}+\s+)?(glance|look|kiss|moment|nap|show|scene|heart|away|into|past|out|up|across)\b/iu.test(q.slice(a.index + a[0].length))) continue;
    return m[1].toLowerCase(); }
  return '';
}
function claims(d) {
  const at = [], eye = [];
  const say = (f, l, title, last) => { for (const s of l.split(/(?<=[.!?])["\u201d']?\s+/)) { const q = s.trim(); if (!q) continue; last.ago++; const { names, sure } = accused(q, title);
    if (ACCUSE.test(q)) { if (names.length) at.push({ where: f, quote: q, name: names[0].name, names, sure, kinds: wrongs(q).each });
      else { const who = byPronoun(q); const him = /^(he|she|his|her)$/.test(who), firm = last.name.includes(' ') || isName(last.name); if (who && last.name && !him && last.ago === 1 && !firm) eye.push('"' + q.slice(0, 60) + '" in ' + f + ' ("' + who + '" may be ' + last.name + ')'); else if (who && last.name && last.ago <= (him ? 4 : 1)) at.push({ where: f, quote: q, name: last.name, names: [{ name: last.name, at: 0, end: 0 }], sure: [], kinds: wrongs(q).each, who });
        else { const w = q.match(G('^[^\\p{L}]*(\\p{Lu}\\p{L}+)\\s+(?:\\p{L}+ly\\s+)?' + ACC, 'u')); if (w && !/^(I|You|We|He|She|They|It|Who|What|All|Both|One|People|Men|Women|(Every|No|Some|Any)\w*|\w*s)$/.test(w[1])) eye.push('"' + q.slice(0, 60) + '" in ' + f); } } }
    const main = names.find(n => !PLACED.test(q.slice(0, n.at))); if (main && !title) { last.name = main.name; last.ago = 0; }
    else if (/\b(an?|another|one|some)\s+(\w+\s+){0,2}(man|woman|boy|girl|stranger|guy|lady|friend|neighbou?r|thief|burglar|robber|keeper|sailor|child)\b/i.test(q)) last.name = ''; } };
  for (const f of ['script.txt', 'package.txt', 'out/package.txt']) { const last = { name: '', ago: 0 }; for (const l of read(d, f).split(/\r?\n/)) if (!/^\s*(#|SHOT:|LIGHT:|SFX:|MUSIC:|WHO:)/i.test(l)) {
    const t = l.replace(/^\s*[A-Z][A-Z ]{1,14}:\s*/, ''), big = t.split(/\s+/).filter(x => x.length > 3);
    say(f, t, big.length > 1 && big.filter(x => /^\p{Lu}/u.test(x)).length / big.length > 0.6, last);
  } }
  for (const k of ['Three titles', 'Title', 'The promise']) say('brief.md', field(read(d, 'brief.md'), k), k !== 'The promise', { name: '', ago: 0 });
  return { at, eye };
}
// a year long gone, written as a date; never a sum, a count or a page ("1500 dollars", "page 1204", "Vancouver, BC")
const YEAR = '(?:1[0-8]\\d\\d|19[0-2]\\d)', LONG_AGO = [/\b\d+\s*BCE?\b|\bcentury\s+BCE?\b/, G('^\\s*' + YEAR + '\\s*$'), G('\\(\\s*(?:[cbd]\\.?\\s*)?' + YEAR + '\\s*(?:[\\-\u2013]\\s*\\d{2,4}\\s*)?\\)'), G('\\b' + YEAR + '(?:-\\d\\d-\\d\\d\\b|s\\b|\\s*[\\-\u2013]\\s*' + YEAR + ')'), G('\\b' + YEAR + '\\s+(?:trial|court|case|record|census|edition|newspaper|inquiry|report|verdict|judge?ment|hearing)\\b'),
  G('\\b(?:in|by|of|since|until|before|after|around|circa|died|born|year|early|late|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*(?:\\s+\\d{1,2}(?:st|nd|rd|th)?)?),?\\s+' + YEAR + '(?=\\s*(?:$|[,.;:)]|(?:and|or|when|where|while|at|by|for|from|to|the|an?|he|she|they|his|her|it|was|were|is|on|in|as|with|after|before|but|until)\\b))'), G('\\b(?:[Ii]n|[Bb]y|[Ss]ince|[Dd]ied)\\s+' + YEAR + '\\s+\\p{Lu}', 'u')];
async function solon(d, p, { stage }) {
  const { peopleIn, readAnswer } = await import('./lora.mjs'); // here, not at the top: it brings the plain-error handler with it, which would hide a test's own error
  const faults = [], facts = tables(read(d, 'facts.md')).map(r => ({ claim: Object.entries(r).find(([h]) => /claim|fact/.test(h))?.[1] || '', kind: Object.entries(r).find(([h]) => /kind|type|primary/.test(h))?.[1] || '',
    old: Object.entries(r).filter(([h]) => /claim|fact|note/.test(h)).some(x => LONG_AGO.some(re => re.test(x[1]))), sources: Object.entries(r).filter(([h, v]) => /source|ref|link|cite/.test(h) && v && v !== '-').map(x => x[1]) }));
  const invented = peopleIn(read(d, 'rights.md')).filter(r => r.name && readAnswer(r.answer, r.name) === 'invented').map(r => r.name), { at: all, eye } = claims(d), said = [];
  const rows = facts.map(f => ({ ...f, says: wrongs(f.claim).out })).filter(f => f.says.size && (/primary/i.test(f.kind) || f.old) && f.sources.length);
  const fits = (name, text) => sameName(name, text) || sameName(shortName(name), text), isMade = name => invented.some(x => fits(name, x)), proves = (name, c) => { const got = c.kinds.map(({ v, kinds }) => rows.find(f => kinds.some(k => (f.says.get(k) ?? -1) >= v) && fits(name, f.claim))); return got.every(Boolean) ? got : null; };
  for (const c of all) {
    const ok = n => isMade(n) || proves(n, c), open = n => ok(n.name) ? [] : n.name.split(/\s+(?:and|&)\s+/).filter(x => !ok(x)), good = c.names.filter(n => !open(n).length);
    const must = beside(c.quote, c.names, c.sure.length ? c.sure : good), bad = must.length ? must.flatMap(open) : [c.name];
    if (!bad.length && must.every(n => isMade(n.name))) continue; // an invented character
    const { names, sure, kinds, who, ...keep } = c; said.push(keep);
    if (!bad.length) { const row = must.map(n => proves(n.name, c)).find(Boolean)?.[0] || rows.find(f => c.name.split(/\s+(?:and|&)\s+/).some(x => fits(x, f.claim))); keep.proof = row.claim + ' (' + row.sources[0] + ')'; keep.name = must[0].name; }
    else faults.push(c.where + ' says "' + c.quote + '": that accuses ' + bad.join(' and ') + ' of something a court may be asked about' + (who ? ' ("' + who + '" is read as the last one named; when somebody else is meant, say who)' : '') + ', and facts.md has no row that proves it with a primary source. Add that row with the record itself (a court file, an official finding; Kind: primary), with the name and the same wrong in its claim, say only what the record shows, or cut the line (guides/research.md, "Living people"). For somebody long dead a sourced row with the year (in 1893) is enough. An invented character needs one row under People and voices in rights.md: Consent: invented.');
  }
  const later = stage !== 'script', deal = /^## Deal:/m.test(read(d, 'money.md')), used = later ? assets(d).filter(r => !own(r)) : [];
  if (deal) { const r = node('money.mjs', ['--deal', d]); if (r.status) faults.push('money.md: a deal is not written down in full, so nobody can hold the other side to it. Read what is missing with node scripts/money.mjs --deal <folder>, then ask the maker for it:\n' + linesOf(r).filter(l => /^\s*(-|FIX)/.test(l)).slice(0, 6).join('\n')); }
  if (used.length) { const r = node('rights.mjs', ['--check', path.join(d, 'rights.md'), '--money', p.money ? 'yes' : 'no']);
    if (r.status) faults.push(...linesOf(r).filter(l => /^\s+FIX/.test(l)).map(l => 'rights.md: ' + l.replace(/^\s+FIX\s+/, '')), ...(linesOf(r).some(l => /^\s+FIX/.test(l)) ? [] : ['rights.md could not be read: ' + linesOf(r)[0]])); }
  const look = eye.length ? '. Read by eye, somebody may be meant: ' + eye.slice(0, 5).join('; ') : '';
  if (!faults.length && !said.length && !deal && !used.length) return { idle: 'nobody named is accused in the script or titles' + (later ? ', nothing borrowed, bought or AI-made is on the rights sheet,' : '') + ' and no deal is on file' + look };
  return { faults, value: { claims: said, rights: used.map(r => r.asset + ': ' + r.licence), deal, by: ['rights.mjs --check', 'money.mjs --deal'] },
    say: said.length + ' accusation' + (said.length === 1 ? '' : 's') + ' with a primary source, ' + used.length + ' borrowed or AI-made thing' + (used.length === 1 ? '' : 's') + ' cleared on the rights sheet' + (deal ? ', deals written in full' : '') + '. Not legal advice: a film that names someone in a bad light is still read by a lawyer before it goes out' + look };
}

// ---- which AI models this job uses, and the skill's own notes on them (one register: guides/local-ai.md "Licences" and guides/models.md)
const esc = s => s.replace(/[.*+?^$\x7b\x7d()|[\]\\]/g, '\\$&');
function licences() {
  const part = (read(skill, 'guides/local-ai.md').split(/^## Licences$/m)[1] || '').split(/^## /m)[0], out = [];
  for (const r of tables(part)) for (const n of (r.model || '').replace(/\*\*/g, '').replace(/\([^)]*\)/g, '').split(/,\s*|\s+and\s+/)) { const name = n.trim(); if (/[a-z]/i.test(name) && name.length > 3 && !/\btools?\b/.test(name)) out.push({ name, licence: r.licence, verdict: (r['for a monetised channel'] || '').replace(/\*\*/g, '') }); }
  return out.sort((a, b) => b.name.length - a.name.length);
}
// where a job names its tools: the plan, the prompts, the rights sheet, what was paid for, and the record every local run leaves
function named(d, p) {
  const at = [], brief = read(d, 'brief.md');
  for (const k of ['Way of making', 'Test first', 'Look']) if (field(brief, k)) at.push({ where: 'brief.md', text: field(brief, k) });
  for (const f of ['prompts.md', 'shoot.md']) for (const l of read(d, f).split(/\r?\n/)) if (l.trim()) at.push({ where: f, text: l });
  for (const r of assets(d)) at.push({ where: 'rights.md, ' + r.asset, text: [r.asset, r.kind, r.source, r.licence, r.credit].filter(Boolean).join(' | ') }); // "my own" is who made it, not what it was made with
  for (const s of p.spend || []) if (s.tool) at.push({ where: 'project.json, spend', text: String(s.tool) });
  for (const f of walk(d, '', n => /local-run\.json$/.test(n))) { let r = {}; try { r = JSON.parse(read(d, f)); } catch { at.push({ where: f, text: '', unread: true }); } for (const m of r.models || []) at.push({ where: f + ', ' + m, text: String(m), file: true }); }
  return at;
}
// "never Wav2Lip", "not used: Wav2Lip" and "avoid: Wav2Lip" name it without using it; "no. 3:", "not only" and "no sound: Wav2Lip" do not
const no = (text, i) => /(\b(not|never|without|instead of|avoid)\b:?\s+((ever|again|to)\s+)?((?!(only|just|merely|simply|enough)\b)[a-z][\w'\u2019-]*(:\s*|\s+))?|\bno\s+([a-z][\w'\u2019-]*\s+)?)["'\u2018\u201c*(]*$/i.test(text.slice(0, i));
function modelsUsed(d, p) {
  const L = licences(), used = [];
  for (const a of named(d, p)) { let text = a.text;
    for (const m of L) { const re = new RegExp('(?<![A-Za-z0-9])' + m.name.split(/[\s._-]+/).map(esc).join('[\\s._-]*') + '(?![A-Za-z0-9])', a.file || !/^[A-Z]+$/.test(m.name) ? 'i' : ''), hit = re.exec(text.replace(/_/g, ' '));
      if (hit) { if (!no(text, hit.index) && !used.some(u => u.name === m.name && u.where === a.where)) used.push({ ...m, where: a.where }); text = text.slice(0, hit.index) + ' '.repeat(hit[0].length) + text.slice(hit.index + hit[0].length); } } }
  return used;
}

// ---- Cerberus: licences, tools and secrets
const NOT_SOLD = /(?<![a-z])nc(?![a-z])|non[\s-]*commercial|\b(no|not)\s+((for|any|allowed for|permitted for|licen[cs]ed for)\s+)?commercial|\b(research|academic|education(al)?|personal|private|evaluation)\b((?!commercial)[\w\s]){0,20}\bonly\b/i;
const MAY_SELL = /(?<!\b(non|no|not|not for)[\s-]+)\bcommercial\s*((and|or|&|\/|as well as)\s*non[\s-]*commercial|(use|licen[cs]e)\s+(is\s+)?(allowed|ok|permitted|included|granted|bought|paid))|non[\s-]*commercial\s*(and|or|&|\/|as well as)\s*commercial/i;
const NC = { test: s => NOT_SOLD.test(s) && !MAY_SELL.test(s) }; // "commercial and non-commercial use" allows both
async function cerberus(d, p) {
  const faults = [], earns = p.money !== false, at = named(d, p);
  if (at.some(a => !a.where.startsWith('brief') && a.text) && !licences().length) throw Error('Cerberus cannot read the model licences (guides/local-ai.md, "Licences"): that part of the skill is missing. Install the whole skill again; nothing was passed.');
  for (const a of at.filter(x => x.unread)) faults.push(a.where + ' cannot be read, so the models of that run are unknown. Run it again with local.mjs, or take its pictures out.');
  const models = modelsUsed(d, p), bad = models.filter(m => /^(no\b|not until)/i.test(m.verdict));
  const way = ' Use a model marked Yes in guides/local-ai.md ("Licences") and make those files again. A film that will never earn money: only the maker says so, "money": false in project.json.';
  if (earns) for (const m of bad) faults.push(m.name + ' (' + m.where + ') may not be used for work that can earn: its licence is "' + m.licence + '".' + way);
  for (const r of assets(d)) if (earns && NC.test(r.licence || '') && !models.some(m => m.where === 'rights.md, ' + r.asset && (bad.includes(m) || NC.test(m.licence)))) faults.push(r.asset + ' (rights.md) is non-commercial ("' + r.licence + '"), and this film can earn.' + way.replace('a model marked Yes in guides/local-ai.md ("Licences") and make those files again', 'one with a licence that allows it (guides/rights.md)'));
  const { neverUse, scan } = await import('./vet.mjs'), { leaks } = await import('./upkeep.mjs');
  for (const a of at) for (const link of a.text.match(/github\.com\/[\w.-]+\/[\w.-]+/gi) || []) { const n = neverUse(link); if (n) faults.push(n.repo + ' (' + a.where + ') is on the never-use list: ' + n.why); }
  const tools = ['tools', 'skills', '.claude/skills'].flatMap(s => { try { return fs.readdirSync(path.join(d, s), { withFileTypes: true }).filter(e => !e.name.startsWith('.')).map(e => s + '/' + e.name).sort(); } catch { return []; } }); // a folder, or one loose file
  for (const t of tools) { const high = [...new Set(scan(path.join(d, t)).found.filter(x => x.lvl === 'high').map(x => x.what))]; if (high.length) faults.push(t + ' holds ' + high.join('; ') + '. Do not run it. Read each line with node scripts/vet.mjs "' + path.join(d, t) + '", show the maker, or take it out.'); }
  const texts = walk(d, '', n => /\.(md|txt|json|jsonl|csv|ya?ml|env|log|srt|vtt|m?js|py|sh|ps1)$/i.test(n) || /^\.env/.test(n)), kept = [];
  for (const h of (await leaks(texts.map(f => path.join(d, f)))).hits) if (h.type === 'secret') kept.push(h);
  for (const h of kept.slice(0, 5)) { const [, f, n] = /^(.*):(\d+)$/.exec(h.at); faults.push(path.relative(d, f).split(path.sep).join('/') + ' line ' + n + ' holds ' + h.kind + ' (' + h.masked + '). Take it out of the project, and tell the maker to change it: a key that was in a file is no longer secret.'); }
  const checked = assets(d).filter(r => !own(r));
  // a model the licence table does not have (most paid, hosted ones): said, never passed off as cleared
  const known = f => models.some(m => versions(m.name, f).length), unlisted = [...new Set(at.flatMap(a => { const fam = FAMILIES.filter(f => versions(a.text, f).length); return a.file && !fam.length && !models.some(m => m.where === a.where) ? [a.text] : fam.filter(f => !known(f)); }))];
  if (!faults.length && !models.length && !unlisted.length && !tools.length && !checked.length) return { idle: 'no model, borrowed file or downloaded tool in this project, and no key in its ' + texts.length + ' text files' };
  const ask = models.filter(m => !/^(yes|pictures yes)/i.test(m.verdict) && !bad.includes(m));
  return { faults, value: { unlisted, models: models.map(({ name, licence, verdict, where }) => ({ name, licence, verdict, where })), assets: checked.map(r => r.asset + ': ' + r.licence), tools, earns, texts: texts.length },
    say: [[models.length, 'model'], [checked.length, 'borrowed or made file'], [tools.length, 'downloaded tool']].filter(x => x[0]).map(([n, w]) => n + ' ' + w + (n === 1 ? '' : 's') + ' checked, none refused').concat(earns ? [] : ['the maker says this film never earns']).join('; ').replace(/$/, models.length + checked.length + tools.length || !earns ? '; ' : '') + 'no key in ' + texts.length + ' text files' + (ask.length ? '. For the maker to answer: ' + ask.map(m => m.name + ' (' + m.verdict + ')').join('; ') : '') + (unlisted.length ? '. Not in the licence table, so not cleared: ' + unlisted.join(', ') + '. Read the terms of the app it runs in and put them on the rights sheet' : '') };
}

// ---- Daedalus: model versions, this computer, the fallback
const FAMILIES = ['Seedance', 'Wan', 'Kling', 'Veo', 'Sora', 'GPT Image', 'Nano Banana', 'MiniMax H', 'LTX', 'HunyuanVideo', 'ACE Step', 'LatentSync', 'Hallo', 'Grok Imagine', 'Runway Gen', 'Midjourney', 'Hailuo', 'Pika', 'Luma Ray'];
// the number after the name is its version, unless it is a shape (16:9), a length, a size or a count (12 shots)
const COUNTED = /^[\s-]*(fps|hz|secs?|seconds?|mins?|minutes?|hours?|days?|px|pixels?|credits?|frames?|shots?|clips?|takes?|tries|stills?|images?|pictures?|scenes?|parts?|times|cuts?|videos?|euros?|dollars?|gb|[bpks])\b(?!\s+to\b)/i, MANY = /^\s+(?!(is|was|has|does|makes|gives|looks|needs|costs|moves|always|this|its|his|as|per)\b)(\p{Ll}+\s+)?(?!this\b|is\b|its\b|always\b)\p{Ll}{2,}s\b/u;
const versions = (text, fam) => { const out = [];
  for (const m of text.matchAll(new RegExp('(?<![A-Za-z])' + fam.split(' ').join('[\\s._-]*') + '(?![A-Za-z])(?:([\\s._-]*)(v?)(\\d{1,2}(?:\\.\\d{1,2})?)(?!\\d|\\.\\d))?', 'gi'))) {
    const [, gap, mark, num] = m, rest = text.slice(m.index + m[0].length), whole = num && !num.includes('.'); let v = num === undefined ? null : Number(num);
    if (/^\s*([:%\u00d7]|x\s*\d|x\b)/i.test(rest) || (!mark && (whole ? COUNTED.test(rest) || (v > 1 && gap && MANY.test(rest)) : /^[\s-]*(s|secs?|seconds?|mins?|minutes?)\b/i.test(rest)))) v = null;
    if (v >= 10 && whole && /^[._-]?$/.test(gap)) v /= 10; // "wan22" is 2.2
    if (!no(text, m.index)) out.push(v); }
  return out; };
async function daedalus(d, p) {
  const notes = read(skill, 'guides/models.md'), local = read(skill, 'guides/local-ai.md'), book = notes + '\n' + (local.split(/^## Licences$/m)[1] || '').split(/^## /m)[0], at = named(d, p), models = [], faults = [], asks = [];
  for (const a of at) for (const fam of FAMILIES) for (const v of versions(a.text, fam)) if (!models.some(m => m.fam === fam && m.v === v && m.where === a.where)) models.push({ fam, v, where: a.where, name: fam + (v === null ? '' : ' ' + (Number.isInteger(v) && v < 2 ? v.toFixed(1) : v)) });
  const other = modelsUsed(d, p).filter(m => !FAMILIES.some(f => versions(m.name, f).length));
  if (!models.length && !other.length) return { idle: 'no AI model is named in the plan, the prompts, the rights sheet or a run record' };
  if (!notes || !local) throw Error('Daedalus cannot read the model notes (guides/models.md and guides/local-ai.md): that part of the skill is missing. Install the whole skill again; nothing was passed.');
  const checked = notes.match(/Checked: (\d{4}-\d{2}-\d{2})/)?.[1] || 'an unknown day';
  for (const m of models) {
    const known = versions(book, m.fam).filter(v => v !== null), low = Math.min(...known), high = Math.max(...known), show = v => m.fam + ' ' + v;
    if (m.v === null || !known.length) asks.push(m.name + ' (' + m.where + '): ' + (known.length ? 'no version named; the notes have ' + [...new Set(known)].sort((a, b) => a - b).join(', ') : 'the notes have no version to hold it to'));
    else if (m.v < low) faults.push(m.name + ' (' + m.where + ') is a stale version: the model notes (guides/models.md, checked ' + checked + ') start at ' + show(low) + '. Write ' + show(high) + (high === low ? '' : ' or ' + show(low)) + ' there instead, and make one test still with it before the rest.');
    else if (m.v > high) asks.push(m.name + ' is newer than the notes (' + show(high) + '): read its own page first');
  }
  let due = []; try { due = JSON.parse(load(path.join(here, 'fresh.json'))).items.filter(i => /guides\/(models|local-ai)\.md/.test(i.where) && (Date.now() - Date.parse(i.checked)) / 864e5 > i.days).map(i => i.what.split(':')[0] + ' (checked ' + i.checked + ', good for ' + i.days + ' days)'); } catch { due = ['scripts/fresh.json cannot be read']; }
  const { machine, classOf } = await import('./engines.mjs'), m = machine(), kind = classOf(m), brief = read(d, 'brief.md'), fallback = field(brief, 'Backup') || 'MISSING: the Backup line in brief.md';
  const runs = [...new Set([...models, ...other].map(x => x.where))].filter(w => /local-run\.json/.test(w)).length;
  return { faults, value: { models: [...models, ...other].map(({ name, where }) => ({ name, where })), computer: { kind, runs }, fallback, asks, due },
    say: [...new Set([...models, ...other].map(x => x.name))].join(', ') + ' held to the notes of ' + checked + '; this computer is ' + kind + ', ' + runs + ' run' + (runs === 1 ? '' : 's') + ' made on it; fallback: ' + fallback + (asks.length ? '. To check: ' + asks.join('; ') : '') + (due.length ? '. Notes past their date, open each model\u2019s own page before spending: ' + due.join('; ') : '') };
}

// ---- Ariadne: cut-outs
const clear = f => { try { const fd = fs.openSync(f, 'r'), b = Buffer.alloc(4096), n = fs.readSync(fd, b); fs.closeSync(fd); return n > 25 && b.toString('latin1', 1, 4) === 'PNG' && (b[25] === 4 || b[25] === 6 || (b[25] === 3 && b.includes('tRNS'))); } catch { return false; } };
async function ariadne(d, p) {
  const cuts = ['make', 'assets', 'cutouts'].flatMap(s => walk(d, s, n => /\.png$/i.test(n))).filter(f => clear(path.join(d, f)));
  if (!cuts.length) return { idle: 'no cut-out (a PNG with a clear background) in make/, assets/ or cutouts/' };
  for (const t of ['ffmpeg', 'ffprobe']) if (spawnSync(t, ['-version']).error) throw Error('Ariadne needs ' + t + ' to measure the edge of ' + cuts.length + ' cut-out(s), and it is not on this computer. Ask the maker to install ffmpeg (node scripts/doctor.mjs says how); nothing was passed.');
  const { halo } = await import('./cutout.mjs'), faults = [], done = [], bare = f => path.posix.basename(f).replace(/\.\w+$/, '').replace(/[ ._-]*(cut([ ._-]?out)?|no[ ._-]?bg|matte|alpha|transparent)$/i, '').toLowerCase(), originals = ['make', 'assets', 'cutouts', 'refs'].flatMap(s => walk(d, s, n => /\.(png|jpe?g|webp)$/i.test(n)));
  for (const f of cuts) {
    const r = node('picturecheck.mjs', ['--fringe', path.join(d, f)]), l = linesOf(r).find(x => /^(FRINGE  |ok |skip )/.test(x)) || '';
    if (/fully opaque|no alpha/.test(l)) continue;
    const pc = l.match(/([\d.]+)% white edge/)?.[1], again = ' Cut it again from the original: node scripts/cutout.mjs <original> --matting, or pull the matte in 1 to 2 px (guides/clean.md), then look at it on dark and on light.';
    if (pc === undefined) { faults.push(f + ' could not be measured (' + (l.replace(/^skip\s+/, '') || linesOf(r)[0]) + '). Save it again as a plain PNG.'); continue; }
    if (r.status) faults.push(f + ' has a white rim (' + pc + '% of its edge).' + again);
    // the picture it was cut from: the one the maker named, or one of the same name and size anywhere in the project's pictures, the nearest first
    const named = p.ariadne?.from?.[f], near = x => f.startsWith(path.posix.dirname(x)) ? 0 : 1, old = (named ? [named] : originals.filter(x => x !== f && bare(x) === bare(f)).sort((a, b) => near(a) - near(b)).slice(0, 6)).filter(x => fs.existsSync(path.join(d, x))).map(x => halo(path.join(d, f), path.join(d, x))).find(x => x !== null) ?? null;
    if (old !== null && old > 0.25) faults.push(f + ' keeps the old background on ' + Math.round(old * 100) + '% of its edge.' + again);
    done.push({ file: f, white: Number(pc), background: old === null ? 'not measured: no original of its name and size' : Math.round(old * 100) + '%' });
  }
  const blind = done.filter(x => /^not measured/.test(x.background)).map(x => x.file);
  if (!faults.length && !done.length) return { idle: 'no cut-out: the PNGs in make/, assets/ and cutouts/ are filled to the edge' };
  return { faults, files: done.map(x => x.file), value: { cutouts: done, by: ['picturecheck.mjs --fringe', 'cutout.mjs check'] }, say: done.length + ' cut-out' + (done.length === 1 ? '' : 's') + ' with no white rim: ' + done.map(x => x.file).slice(0, 6).join(', ') + (blind.length ? '. Not measured against the old background, no original of the same name and size was found: ' + blind.slice(0, 6).join(', ') + '. Name it in project.json: "ariadne": {"from": {"' + blind[0] + '": "<the picture it was cut from>"}}' : '') + '. Not judged: hair, holes and whether the cut follows the right shape; look at it' };
}

// ---- Aristarchus: proofreader
const WRONG = Object.fromEntries(('recieve:receive recieved:received beleive:believe acheive:achieve wierd:weird seperate:separate seperated:separated definately:definitely definitly:definitely occured:occurred occuring:occurring occurence:occurrence untill:until teh:the adn:and thier:their becuase:because becasue:because wich:which whcih:which goverment:government enviroment:environment tommorow:tomorrow tommorrow:tomorrow '
  + 'neccessary:necessary necesary:necessary accomodate:accommodate acommodate:accommodate embarass:embarrass existance:existence foriegn:foreign freind:friend happend:happened harrass:harass independant:independent knowlege:knowledge libary:library maintainance:maintenance millenium:millennium mispell:misspell noticable:noticeable orignal:original peice:piece persue:pursue posession:possession prefered:preferred priviledge:privilege probaly:probably publically:publicly '
  + 'recomend:recommend refered:referred religous:religious rember:remember resistence:resistance rythm:rhythm sieze:seize succesful:successful successfull:successful suprise:surprise suprised:surprised temperture:temperature tounge:tongue truely:truly vaccum:vacuum writting:writing alot:a_lot begining:beginning calender:calendar cemetary:cemetery collegue:colleague comming:coming concious:conscious curiousity:curiosity dissapear:disappear dissapeared:disappeared dissapoint:disappoint').split(/\s+/).map(x => x.split(':')));
const TWICE = /(?<![\p{L}'\u2019-])(the|a|an|and|of|to|in|for|on|with|was|at|by|from|you|we|they|are|this|be|as|or|if|but|not|it|that)\s+\1(?![\p{L}'\u2019-])/giu;
const FINE_TWICE = /^(that|it)\s/i; // "that that" can be right; it is refused only in a title
function oneOff(w) { // every spelling one slip away: a letter lost, added, changed, or two swapped
  const out = new Set(), A = 'abcdefghijklmnopqrstuvwxyz';
  for (let i = 0; i <= w.length; i++) { const a = w.slice(0, i), b = w.slice(i); if (b) out.add(a + b.slice(1)); if (b.length > 1) out.add(a + b[1] + b[0] + b.slice(2)); for (const c of A) { if (b) out.add(a + c + b.slice(1)); out.add(a + c + b); } }
  out.delete(w); return out;
}
// sure enough to refuse, in a word of eight letters or more: two letters swapped, a double letter lost or added, or three letters together that no word in the
// guides has. A shorter one may be a word the guides never use (angel beside angle, fjord beside ford, bridle): shown to read, never refused.
let THREES; const threes = w => { const x = '^' + w + '$'; return Array.from({ length: x.length - 2 }, (_, i) => x.slice(i, i + 3)); };
const sure = (w, near) => { THREES ||= new Set([...words()].filter(x => x[1] > 2).flatMap(x => threes(x[0]))); const flat = x => x.replace(/(.)\1/g, '$1'); if (w.length < 8) return false;
  return (w.length === near.length && [...w].sort().join('') === [...near].sort().join('')) || (flat(w) === flat(near) && !/(.)\1(ing|ed|ers?|y)$|^dessert/.test(w.length > near.length ? w : near)) || threes(w).some(x => !THREES.has(x)); };
const sameWord = (a, b) => a.startsWith(b) || b.startsWith(a) || [a, b].map(x => x.replace(/ou(?=r)/g, 'o').replace(/ys(?=e|i)/g, 'yz').replace(/is(?=e|i|a)/g, 'iz').replace(/re$/, 'er').replace(/grey/, 'gray').replace(/ll/g, 'l')).reduce((x, y) => x === y);
function slips(text, { names = new Map(), right = new Set(), title = false } = {}) {
  const out = [], look = [], all = text.match(/[\p{L}][\p{L}'\u2019-]*/gu) || [], count = new Map(); for (const w of all) count.set(w, (count.get(w) || 0) + 1);
  const english = all.length < 8 || all.filter(isWord).length / all.length > 0.6; // another language: only the captions are held to the script
  if (!english) return { out, look, english };
  for (const m of text.matchAll(TWICE)) if (!/\n/.test(m[0]) && (title || !FINE_TWICE.test(m[0]))) out.push('"' + m[0] + '": the word stands there twice');
  for (const [w, n] of count) {
    const l = w.toLowerCase().replace(/['\u2019]s$/, '');
    if (right.has(l)) continue;
    if (Object.hasOwn(WRONG, l)) { out.push('"' + w + '" (' + WRONG[l].replace('_', ' ') + ')'); continue; }
    if (/^\p{Lu}/u.test(w) && l.length > 4 && names.size && !names.has(l) && !isWord(l)) { const near = [...oneOff(l)].find(x => names.has(x)); if (near) { out.push('"' + w + '" (' + names.get(near).name + ', as in ' + names.get(near).where + ')'); continue; } }
    if (!/^[a-z]{5,}$/.test(w) || n > 2 || isWord(w)) continue; // a word used three times is meant
    const near = [...oneOff(w)].filter(x => (words().get(x) || 0) > 2 && !sameWord(w, x)).sort((a, b) => words().get(b) - words().get(a))[0];
    if (near && (w.length > 5 || [...w].sort().join('') === [...near].sort().join(''))) (sure(w, near) ? out : look).push('"' + w + '" (' + near + (sure(w, near) ? ')' : '?)'));
  }
  return { out, look, english };
}
// the language a caption file is named for ("lamp.es.srt", "lamp.en-US.srt"): '' when its name ends in no language. A name can end like one by chance (how-to, film_ig): then its words decide.
const LANGS = new Set('aa ab af ak am ar as ay az ba be bg bm bn bo br bs ca ce co cs cv cy da de dv dz ee el en eo es et eu fa ff fi fj fo fr fy ga gd gl gn gu ha he hi hr ht hu hy ia id ig is it iu ja jv ka kg ki kk kl km kn ko ku kw ky la lb lg li ln lo lt lu lv mg mi mk ml mn mr ms mt my nb ne nl nn no nv ny oc om or pa pl ps pt qu rm rn ro ru rw sa sc sd se sg si sk sl sm sn so sq sr ss st su sv sw ta te tg th ti tk tl tn to tr ts tt tw ty ug uk ur uz ve vi wo xh yi yo za zh zu'.split(' ')), TAIL = /[._-]([a-z]{2})(?:[-_](?:[a-z]{2}|[a-z]{4}|\d{3}))?(?=\.(?:srt|vtt|ass)$)/i;
const tongue = f => { const k = (f.match(TAIL) || [])[1]?.toLowerCase(); return k && LANGS.has(k) ? k : ''; };
const inEnglish = (d, f) => { const w = read(d, f).replace(/^(WEBVTT|\d+|.*-->.*)$/gm, ' ').match(/\p{L}[\p{L}'\u2019]*/gu) || []; return w.length > 3 && w.filter(plainWord).length / w.length > 0.75; };
async function aristarchus(d, p, { stage }) {
  const faults = [], done = [], gaps = [], right = new Set([].concat(p.aristarchus?.words || []).map(w => String(w).toLowerCase())), names = new Map();
  for (const f of ['facts.md', 'say.md']) for (const w of read(d, f).match(/(?<!\/)\b\p{Lu}[\p{Ll}]{4,}/gu) || []) if (!names.has(w.toLowerCase())) names.set(w.toLowerCase(), { name: w, where: f });
  const fix = ' Correct it. A word that is right as it stands (a name, a term of the trade) goes in project.json: "aristarchus": {"words": ["it"]}.';
  const proof = (f, text, title) => { const r = slips(text, { names, right, title }); if (!text.trim()) return; if (r.out.length) faults.push(f + ' has ' + r.out.length + ' to correct: ' + r.out.slice(0, 12).join(', ') + '.' + fix); if (r.look.length) gaps.push('read these again in ' + f + ': ' + r.look.slice(0, 8).join(', ')); if (!r.english) gaps.push(f + ' is not in English: only the captions were held to the script'); done.push({ file: f, words: (text.match(/[\p{L}\p{N}][\p{L}\p{N}'\u2019-]*/gu) || []).length }); };
  const any = stage === 'publish', script = read(d, 'script.txt').split(/\r?\n/).filter(l => l.trim() && !l.trim().startsWith('#')).join('\n');
  if (stage === 'script' || any) proof('script.txt', script);
  if (stage === 'package' || any) { for (const f of ['package.txt', 'out/package.txt', 'title.txt', 'description.txt', 'out/title.txt', 'out/description.txt']) proof(f, read(d, f), true); proof('brief.md, titles', ['Three titles', 'Title'].map(k => field(read(d, 'brief.md'), k)).filter(Boolean).join('\n'), true); }
  if (stage === 'finish' || any) {
    const { readCues, compareToScript } = await import('./captions.mjs');
    for (const f of [...walk(d, 'out', n => /\.(srt|vtt|ass)$/i.test(n)), ...walk(d, 'edit', n => /\.(srt|vtt|ass)$/i.test(n)), ...walk(d, 'captions', n => /\.(srt|vtt|ass)$/i.test(n))]) {
      if (!/^(en)?$/.test(tongue(f)) && !inEnglish(d, f)) { gaps.push(f + ' is named as another language (' + tongue(f) + '): not held to the script'); continue; }
      let cues; try { cues = readCues(path.join(d, f)); } catch (e) { faults.push(f + ' cannot be read as captions (' + e.message + '). Make it again: node scripts/captions.mjs.'); continue; }
      if (!cues.length) { faults.push(f + ' holds no caption at all. Make it again: node scripts/captions.mjs.'); continue; }
      const clock = t => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0'), differ = script ? compareToScript(cues, script) : [], real = differ.filter(x => x.hard || slip(x.want, x.got));
      for (const x of real.slice(0, 8)) faults.push(f + ' at ' + clock(x.t) + ': "' + x.got + '" where the script says "' + x.want + '". Correct the caption (the script\u2019s spelling wins), build it again with node scripts/captions.mjs, and export.');
      const text = cues.map(c => c.text).join('\n'); if (!script) { proof(f, text); continue; }
      const its = slips(script, { names, right }).out, own = slips(text, { names, right }).out.filter(x => !its.includes(x)), other = differ.length - real.length; // a slip of the caption's own; what the script says too was judged at the script gate
      if (own.length) faults.push(f + ' has ' + own.length + ' to correct: ' + own.slice(0, 12).join(', ') + '.' + fix); if (other) gaps.push(other + ' other word' + (other === 1 ? ' differs' : 's differ') + ' from the script in ' + f + ': read ' + (other === 1 ? 'it' : 'them'));
      done.push({ file: f, words: cues.reduce((n, c) => n + c.text.split(/\s+/).length, 0), otherWords: other });
    }
  }
  if (!faults.length && !done.length) return { idle: stage === 'finish' ? (gaps.length ? 'no caption in the film\u2019s own language: ' + gaps.join('; ') : 'no caption file in out/, edit/ or captions/') : 'no words to read yet at this stage' };
  return { faults, files: done.map(x => x.file).filter(f => !f.includes(',')), value: { read: done, gaps }, say: done.map(x => x.file + ' (' + x.words + ' words)').join(', ') + ' with no slip found' + (gaps.length ? '; ' + gaps.join('; ') : '') + '. Not seen: a right word in the wrong place, and words inside the pictures (the watchdog reads those, ocr.mjs)' };
}
// a caption word that is a slip of the script's word, not another word: close in letters and more than another ending
const slip = (want, got) => { const a = want.toLowerCase().replace(/[^\p{L}]/gu, ''), b = got.toLowerCase().replace(/[^\p{L}]/gu, ''); if (a.length < 4 || b.length < 3 || got === '(missing)' || sameWord(a, b)) return false;
  let i = 0; while (i < a.length && a[i] === b[i]) i++; if (i >= 4 && [a, b].every(x => /^(s|es|d|ed|ing|er|ly|)$/.test(x.slice(i)))) return false;
  return oneOff(b).has(a) || [...a].sort().join('') === [...b].sort().join(''); };

// ---- Pheme: the trend an idea rides
const MON = 'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?', TH = '(?:st|nd|rd|th)?';
function daysIn(text) { // the days a line names, as 2026-12-01, in the order they stand: "2026-12-01", "1 December 2026", "Dec 1, 2026", "December 1 to 7, 2026"
  const out = [], put = (y, m, day) => { const k = isNaN(m) ? 'janfebmaraprmayjunjulaugsepoctnovdec'.indexOf(m.slice(0, 3).toLowerCase()) / 3 + 1 : Number(m), t = new Date(Date.UTC(+y, k - 1, +day)); if (t.getUTCMonth() === k - 1 && t.getUTCDate() === +day) out.push(t.toISOString().slice(0, 10)); };
  for (const m of text.matchAll(new RegExp('\\b(\\d{4})-(\\d{1,2})-(\\d{1,2})\\b|\\b(\\d{1,2})' + TH + '\\s+(?:of\\s+)?(' + MON + ')\\.?,?\\s+(\\d{4})\\b|\\b(' + MON + ')\\.?\\s+(?:\\d{1,2}' + TH + '\\s*(?:to|-|\u2013)\\s*)?(\\d{1,2})' + TH + ',?\\s+(\\d{4})\\b', 'gi'))) if (m[1]) put(m[1], m[2], m[3]); else if (m[4]) put(m[6], m[5], m[4]); else put(m[9], m[7], m[8]);
  return out;
}
const SOCIAL = /^(shorts|youtube|reels|tiktok|facebook|instagram)/i;
function pheme(d, p, { stage }) {
  const t = field(read(d, 'brief.md'), 'Trend') || (read(d, 'ideas.txt').match(/^\s*Trend:\s*(.+)$/im) || [])[1]?.trim() || '', how = ' Look it up with node scripts/demand.mjs "<topic>" or scroll.mjs, then write in brief.md: **Trend:** <what is rising>, seen on <where>, <first day> to <last day>, each day with its year (2026-12-01, or 1 December 2026). Nothing to show for it: write (guess) in that line, or: none, evergreen.';
  if (!t && !SOCIAL.test(p.for || 'shorts')) return { idle: 'this video is not for a social platform, so it rides no trend' };
  const guess = !t || /\bguess/i.test(t), none = /^(none|no trend|evergreen)\b/i.test(t), days = daysIn(t), faults = [];
  if (!guess && !none) {
    const real = days.map(x => Date.parse(x)).filter(x => !Number.isNaN(x)), age = Math.floor((Date.now() - Math.max(...real)) / 864e5);
    if (!real.length) faults.push('brief.md names a trend ("' + t.slice(0, 90) + '") with no dates, so nobody can tell whether it is still rising.' + how);
    else if (age < -1) faults.push('the trend in brief.md has a day that has not come yet (' + days.join(', ') + ').' + how);
    else if (stage === 'idea' && age > 60) faults.push('the trend in brief.md was last seen ' + age + ' days ago: it is no longer known to be rising.' + how);
    if (real.length && !/https?:\/\/|\bseen (on|in|at)\b|scroll\.md|demand\.mjs/i.test(t)) faults.push('the trend in brief.md does not say where it was seen.' + how);
  }
  return { faults, value: { trend: t || null, dates: days, mark: guess ? 'guess' : none ? 'evergreen' : 'dated' },
    say: guess ? (t ? 'the trend in brief.md is marked as a guess' : 'no trend is named in brief.md: this idea is marked as a guess') + ', so nobody may sell it as rising' : none ? 'the brief says it rides no trend' : 'the trend is dated: ' + t };
}

// ---- Eris: titles and thumbnails tested against each other
const titlesOf = line => line.split(/\s*(?:;|\||\s\/\s|(?:^|\s)\d[.)]\s)\s*/).map(x => x.replace(/^["'\u201c]+|["'\u201d]+$/g, '').trim()).filter(Boolean); // "a; b; c", "a | b", "1. a 2. b"
const LUCK = k => [1.96, 2.39, 2.64, 2.81, 2.94, 3.04, 3.12, 3.2][k - 2] ?? 3.3; // 1 in 20 by luck, either way round, however many variants were compared
function eris(d, p) {
  const sheet = read(d, 'packtest.md'), brief = read(d, 'brief.md'), faults = [], titles = titlesOf(field(brief, 'Three titles'));
  const pics = walk(d, 'out', n => /^(thumb|cover)[a-z]*([ ._-]*\w+)*\.(jpe?g|png|webp)$/i.test(n) && !/check|sheet/i.test(n)), one = f => path.posix.basename(f).toLowerCase().replace(/\.\w+$/, '').replace(/[ ._-]*(youtube|vertical|shorts|reels|tiktok|facebook|instagram|wide|tall|square|\d+x\d+)$/, ''); // the same picture in another shape is no variant
  const kinds = ['thumb', 'cover'].map(k => pics.filter((f, i) => one(f).startsWith(k) && pics.findIndex(x => one(x) === one(f)) === i)), thumbs = kinds[0].length >= kinds[1].length ? kinds[0] : kinds[1];
  const winner = (sheet.replace(/\*\*/g, '').match(/^\s*Winner:\s*(.+)$/im) || [])[1]?.trim() || field(brief, 'Winner');
  const rows = tables(sheet).filter(r => r.variant).map(r => { const n = k => Number(String(r[k] || '').replace(/[,\s]/g, '')) || 0; return { variant: r.variant, shown: n('impressions'), clicks: n('clicks') }; });
  if (!sheet && !winner && thumbs.length < 2 && titles.length < 2) return { idle: 'one title and one thumbnail: nothing to test against each other' };
  const how = ' Put the maker\u2019s own numbers in packtest.md: | Variant | Impressions | Clicks |, one row each, and a line "Source: <which dashboard, which days>". A choice by taste is not a winner: the maker makes it, and the line is "Pick: <variant>".';
  const rate = r => r.shown ? r.clicks / r.shown : 0, best = [...rows].sort((a, b) => rate(b) - rate(a)), pc = r => (100 * rate(r)).toFixed(1) + '%'; let sure = null;
  if (best.length > 1 && best.every(r => r.shown > 0)) { const [a, b] = best, all = (a.clicks + b.clicks) / (a.shown + b.shown), se = Math.sqrt(all * (1 - all) * (1 / a.shown + 1 / b.shown)); sure = se ? (rate(a) - rate(b)) / se : 0; }
  if (rows.some(r => r.clicks > r.shown)) faults.push('packtest.md has more clicks than impressions for ' + rows.find(r => r.clicks > r.shown).variant + '. Read the numbers again from the dashboard.');
  if (winner) {
    const said = winner.toLowerCase().replace(/^(the\s+)?(variant|title|thumbnail)\s+|["'\u201c\u201d]/g, ''), mine = rows.filter(r => said.startsWith(r.variant.toLowerCase()) && !/^([\p{L}\p{N}]|[-_]\w)/u.test(said.slice(r.variant.length))).sort((a, b) => b.variant.length - a.variant.length)[0]; // "Blue bold" is not Blue
    if (sure === null) faults.push('"' + winner + '" is called the winner and there are no numbers for two variants.' + how);
    else if (!/^\s*\**Source:?\**:?\s*\S/im.test(sheet)) faults.push('packtest.md does not say where its numbers come from.' + how);
    else if (mine !== best[0]) faults.push('"' + winner + '" is called the winner, but the numbers say ' + best[0].variant + ' (' + pc(best[0]) + ' of ' + best[0].shown + ', against ' + pc(best[1]) + '). Correct the Winner line.');
    else if (sure < LUCK(rows.length) || best[0].clicks < 20) faults.push('"' + winner + '" leads by too little to call: ' + pc(best[0]) + ' of ' + best[0].shown + ' against ' + pc(best[1]) + ' of ' + best[1].shown + ' can still be luck. Let the test run longer, or take the Winner line out and let the maker pick.');
  }
  return { faults, value: { variants: rows, thumbs, titles, winner: winner || null, lead: sure === null ? null : Number(sure.toFixed(2)) }, say: faults.length ? '' : winner ? best[0].variant + ' wins on the numbers: ' + pc(best[0]) + ' of ' + best[0].shown + ' against ' + pc(best[1]) + ' of ' + best[1].shown + ', more than luck (19 times in 20)' : [[rows.length, 'variants'], [thumbs.length, 'thumbnails'], [titles.length, 'titles']].filter(x => x[0] > 1).map(x => x.join(' ')).join(' and ') + ' and no winner named: the maker picks, and it is called a pick, not a winner' };
}

// ---- Eunomia: the client and the brand sheet
const hue = ([r, g, b]) => { const x = Math.max(r, g, b), n = Math.min(r, g, b), c = x - n; return { sat: x ? c / x : 0, val: x / 255, hue: !c ? 0 : (60 * (x === r ? (g - b) / c : x === g ? 2 + (b - r) / c : 4 + (r - g) / c) + 360) % 360 }; };
function eunomia(d, p, { stage }) {
  const file = '.agents/brand.md', text = read(d, file); if (!text && !p.client) return { idle: 'no client and no brand sheet (.agents/brand.md) in this project' };
  const faults = [], r = node('brand.mjs', ['check', d]); if (r.status) faults.push(linesOf(r).filter(Boolean)[0]);
  const hexes = [...new Set((text.replace(/^.*\bavoid\b.*$/gim, '').match(/#[0-9a-f]{6}\b/gi) || []).map(x => x.toLowerCase()))], brand = hexes.map(h => hue([1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)))).filter(c => c.sat >= 0.2), seen = [];
  const pictures = stage === 'look' ? [] : walk(d, 'out', n => /\.(mp4|mov|webm|mkv|png|jpe?g|webp)$/i.test(n) && !/check|sheet/i.test(n));
  if (text && hexes.length) for (const f of pictures) {
    const film = /\.(mp4|mov|webm|mkv)$/i.test(f), x = spawnSync('ffmpeg', ['-nostdin', '-v', 'error', '-i', path.join(d, f), '-vf', (film ? 'fps=2,' : '') + 'scale=32:32:flags=area', ...(film ? [] : ['-frames:v', '1']), '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 2 ** 30 });
    if (x.error) throw Error('Eunomia needs ffmpeg to look at the frames, and it is not on this computer. Ask the maker to install it (node scripts/doctor.mjs says how); nothing was passed.');
    if (x.status || !x.stdout.length) { faults.push(f + ' cannot be opened, so no frame was held to the brand sheet. Export it again.'); continue; }
    const off = [];
    for (let i = 0; i + 3072 <= x.stdout.length; i += 3072) { let n = 0; const sum = [0, 0, 0];
      for (let k = i; k < i + 3072; k += 3) { const px = [x.stdout[k], x.stdout[k + 1], x.stdout[k + 2]], c = hue(px); if (c.sat < 0.5 || c.val < 0.3 || brand.some(b => Math.min(Math.abs(b.hue - c.hue), 360 - Math.abs(b.hue - c.hue)) <= 35)) continue; n++; px.forEach((v, j) => { sum[j] += v; }); }
      if (n / 1024 > 0.35) off.push({ t: i / 3072 / 2, part: Math.round(n / 10.24), colour: '#' + sum.map(v => Math.round(v / n).toString(16).padStart(2, '0')).join('') }); }
    seen.push({ file: f, frames: Math.floor(x.stdout.length / 3072), off: off.length });
    if (off.length) faults.push(f + (film ? ' at ' + off.slice(0, 5).map(o => o.t + ' s').join(', ') + (off.length > 5 ? ' and ' + (off.length - 5) + ' more' : '') : '') + ' breaks the brand sheet: ' + off[0].part + '% of the frame is ' + off[0].colour + ', and the sheet has ' + hexes.join(', ') + '. Change the colour of that shot, or, when the client wants it, have the maker add it to ' + file + '.');
  }
  if (p.client && stage === 'publish' && !/\d{4}-\d{2}-\d{2}/.test(String(p.client.yes || ''))) faults.push('the client\u2019s own yes to this film is not on file. Ask the maker for it, then write their words and the day in project.json: "client": {"name": "' + (p.client.name || 'the client') + '", "yes": "<day>, <who>: <their words>"}.');
  return { faults, files: seen.map(x => x.file), value: { client: p.client?.name || null, yes: p.client?.yes || null, colours: hexes, seen }, say: 'the brand sheet is approved' + (seen.length ? ', and ' + seen.reduce((n, x) => n + x.frames, 0) + ' frames of ' + seen.map(x => x.file).join(', ') + ' keep its colours' : '; no picture to hold to it yet') + (hexes.length ? '' : ' (it names no colour, so none was measured)') + '. By eye: the type, the logo and the voice' };
}

// ---- Themis: the release gate
async function themis(d, p, { rows, others, outputs = Object.values(roleRows).map(r => r.output) }) {
  const list = rows().map(r => ({ row: r.k, pass: r.state === 'done', note: r.note || (r.state === 'done' ? '' : 'its check says ' + r.state) }));
  for (const o of others) list.push(...(o.faults?.length ? o.faults.map(f => ({ row: o.name, pass: false, note: f })) : [{ row: o.name, pass: true, note: o.off ? 'off by the maker: ' + o.off : o.idle ? 'not called: ' + o.idle : o.say }]));
  const { createHash } = await import('node:crypto');
  let locks = []; try { locks = fs.readdirSync(path.join(d, 'studio')).filter(f => f.endsWith('.json')); } catch { /* none yet */ }
  // the digest inside the file, and the one its role wrote in the run record when it locked it: taking it out, or working out a new one, shows
  const logged = {}; for (const l of read(d, 'studio/production.jsonl').split('\n')) try { const x = JSON.parse(l); if (x.output !== '-') logged[x.output] = x.digest; } catch { /* a line cut short */ }
  for (const f of locks) { const at = 'studio/' + f; let good = false, ours = outputs.includes(at) || at in logged; try { const { digest, ...rest } = JSON.parse(read(d, at)); ours ||= digest !== undefined; good = digest === createHash('sha256').update(JSON.stringify(rest)).digest('hex') && (!logged[at] || logged[at] === digest); } catch { /* not good */ }
    if (!ours) { list.push({ row: at, pass: true, note: 'no role of the crew locks this file: it was not checked' }); continue; }
    list.push({ row: at, pass: good, note: good ? 'as its role locked it' : 'changed by hand after it was locked. Take the file away and run that stage\u2019s gate again' }); }
  const bad = list.filter(r => !r.pass);
  return { plain: true, faults: bad.length ? ['not released, ' + bad.length + ' of ' + list.length + ' rows fail' + (bad.length === 1 ? 's' : '') + '.\n' + bad.map(r => '- ' + r.row + ': ' + r.note).join('\n') + '\nPut each one right, hand that stage in again, then run this gate again. A yes given earlier does not turn a failing row into a passing one.'] : [],
    value: { rows: list }, say: list.length + ' of ' + list.length + ' rows pass (' + list.map(r => r.row + (/by hand: |off by the maker|not checked$/.test(r.note) ? ' [' + r.note + ']' : '')).join(', ') + ')' };
}


// ======== the second half of the crew. Each calls the check the skill already has; where there was none, the measurement is here.
const ff = (args, who, binary) => { const r = spawnSync('ffmpeg', ['-nostdin', '-nostats', ...args], { ...(binary ? {} : { encoding: 'utf8' }), maxBuffer: 2 ** 30 });
  if (r.error) throw Error(who + ' needs ffmpeg to measure this, and it is not on this computer. Ask the maker to install it (node scripts/doctor.mjs says how); nothing was passed.'); return r; };
const probe = (file, who, args) => { const r = spawnSync('ffprobe', ['-v', 'error', ...args, '-of', 'json', file], { encoding: 'utf8', maxBuffer: 2 ** 28 });
  if (r.error) throw Error(who + ' needs ffprobe to read this, and it is not on this computer. Ask the maker to install ffmpeg (node scripts/doctor.mjs says how); nothing was passed.'); try { return r.status ? null : JSON.parse(r.stdout); } catch { return null; } };
const FILM = /\.(mp4|mov|webm|mkv)$/i, SOUND = /\.(wav|mp3|m4a|flac|aac|ogg)$/i, SUBS = /\.(srt|vtt|ass)$/i;
const films = d => walk(d, 'out', n => FILM.test(n)), some = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
// the recorded takes: voice.wav, voice_01.wav, vo_final.mp3, voiceover.wav, narration.wav; the one at the top named voice first, never a stem the mix made or the reference
const TAKE = /^(voice[ ._-]?over|voice|vo|narration|narrator)(?![a-z])/i, takesOf = d => walk(d, 'sound', n => TAKE.test(n) && SOUND.test(n) && !/reference/i.test(n)).filter(f => !/\/(stems|reference)\//.test(f)).map(f => [f.split('/').length, /\/voice\.\w+$/i.test(f) ? 0 : 1, f]).sort((a, b) => a[0] - b[0] || a[1] - b[1] || (a[2] < b[2] ? -1 : 1)).map(x => x[2]);
const speaks = d => /^\s*(HEAR|SAY):\s*\S/im.test(read(d, 'script.txt')) || takesOf(d).length > 0;

// ---- Calliope: the told story, held to the reference the maker picked
const told = (file, who) => { const p = probe(file, who, ['-show_entries', 'format=duration']), r = ff(['-v', 'info', '-i', file, '-af', 'silencedetect=noise=-38dB:d=0.25,ebur128', '-f', 'null', '-'], who), t = String(r.stderr);
  if (!p || r.status) return null; const all = Number(p.format.duration), gaps = [...t.matchAll(/silence_duration: ([\d.]+)/g)].map(m => Number(m[1])), quiet = gaps.reduce((a, b) => a + b, 0);
  return { seconds: Number(all.toFixed(1)), pauses: Number((60 * gaps.length / all).toFixed(1)), quiet: Math.round(100 * quiet / all), range: Number(t.match(/LRA:\s+([\d.]+) LU\s+Threshold/)?.[1] ?? [...t.matchAll(/LRA:\s+([\d.]+) LU/g)].at(-1)?.[1] ?? 0) }; };
function calliope(d) {
  const take = takesOf(d)[0], ref = [...walk(d, 'sound', n => /^reference\b/i.test(n) && SOUND.test(n)), ...walk(d, 'refs', n => SOUND.test(n))][0], faults = [];
  if (!take) return { faults: ['no telling to hear yet: sound/voice.wav is missing. Record the whole story in one take and save it there.'] };
  if (!ref) return { faults: ['no sound reference: nobody said how this story should sound. Ask the maker for a telling they love, and save it as sound/reference.wav (it is only measured, never used in the film).'] };
  const a = told(path.join(d, take), 'Calliope'), b = told(path.join(d, ref), 'Calliope'); if (!a || !b) return { faults: [(a ? ref : take) + ' cannot be read as sound. Save it again as a plain WAV.'] };
  if (Math.abs(a.quiet - b.quiet) > 12) faults.push(take + ' is ' + a.quiet + '% silence and the reference is ' + b.quiet + '%: the telling ' + (a.quiet < b.quiet ? 'rushes; leave the listener the pauses' : 'drags; close the gaps that carry nothing') + ', in a new whole take.');
  if (b.pauses > 2 && (a.pauses < b.pauses * 0.5 || a.pauses > b.pauses * 2)) faults.push(take + ' pauses ' + a.pauses + ' times a minute and the reference ' + b.pauses + '. Tell it again with the rhythm of the reference (direct.mjs sheet marks the pauses line by line).');
  if (a.range < b.range - 3) faults.push(take + ' has a loudness range of ' + a.range + ' LU and the reference ' + b.range + ' LU: it is told at one level. Tell it again, quieter where it is close and fuller where it opens up.');
  return { faults, files: [take, ref], value: { take: a, reference: b }, say: take + ' keeps the shape of ' + ref + ': silence ' + a.quiet + '% (' + b.quiet + '%), ' + a.pauses + ' pauses a minute (' + b.pauses + '), range ' + a.range + ' LU (' + b.range + '). Not judged: the acting and the words; listen to it' };
}

// ---- Echo: dialogue editor
function echo(d) {
  const takes = takesOf(d), faults = [], listen = [];
  // voicestuck.mjs also flags ordinary speech (a long vowel matches itself at 0.93 to 0.96, or holds for 160 ms): only what is far past that is refused, the rest is named to listen to
  const clear = x => Number(x.match(/match ([\d.]+)/)?.[1] || 0) >= 0.98 || Number(x.match(/for (\d+) ms/)?.[1] || 0) >= 300; if (!takes.length) return { idle: 'no voice take in sound/' };
  for (const f of takes) { const r = node('voicestuck.mjs', [path.join(d, f)]), l = linesOf(r), flags = l.filter(x => /^(FROZEN|STUTTER)/.test(x)), bad = flags.filter(clear); listen.push(...flags.filter(x => !clear(x)).map(x => f + ' at ' + (x.match(/[\d.]+ s/) || [''])[0]));
    if (!l.some(x => /^STUCK (PASS|WARNING|FAIL)/.test(x))) throw Error('Echo could not measure ' + f + ' (voicestuck.mjs): ' + l.find(Boolean) + '. Nothing was passed.');
    if (bad.length) faults.push(f + ' has ' + some(bad.length, 'fault') + ' a listener hears as a stuck voice: ' + bad.slice(0, 5).map(x => x.trim()).join('; ') + '. Record or generate that take again, whole; never patch one word in.'); }
  const fit = ['sound/fit.txt', 'sound/voice.fit.txt'].find(f => fs.existsSync(path.join(d, f)));
  if (fit) { const r = node('voicecheck.mjs', [path.join(d, takes[0]), '--fit', path.join(d, fit)]); if (r.status) faults.push(takes[0] + ' was cut into pieces and it can be heard (voicecheck.mjs): ' + linesOf(r).filter(x => /OVERLAP|SPEED/.test(x)).slice(0, 3).join('; ') + '. Use one whole take.'); }
  return { faults, files: takes, value: { takes, listen, fit: fit || null, by: ['voicestuck.mjs', ...(fit ? ['voicecheck.mjs'] : [])] }, say: some(takes.length, 'voice take') + ' with no frozen or repeated syllable: ' + takes.join(', ') + (listen.length ? '. Listen again at ' + listen.slice(0, 6).join(', ') + ': a long vowel, or a small stumble' : '') + '. Not judged: clicks, breaths and the read; listen once with headphones' };
}

// ---- Callimachus: books. A PDF is read here, with nothing to install: its pages, its fonts
async function pdf(file) {
  const { inflateSync } = await import('node:zlib'), raw = fs.readFileSync(file).toString('latin1'); if (!raw.startsWith('%PDF')) return null; let text = raw;
  for (const m of raw.matchAll(/<<(?:[^<>]|<<[^<>]*>>)*\/Type\s*\/ObjStm(?:[^<>]|<<[^<>]*>>)*>>\s*stream\r?\n/g)) { const from = m.index + m[0].length, to = raw.indexOf('endstream', from); try { text += '\n' + inflateSync(Buffer.from(raw.slice(from, to), 'latin1')).toString('latin1'); } catch { return null; } }
  const boxes = [...text.matchAll(/\/MediaBox\s*\[\s*([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s*\]/g)].map(m => [m[3] - m[1], m[4] - m[2]].map(x => Math.round(x * 25.4 / 72)).join(' x '));
  const loose = [...text.matchAll(/<<(?:[^<>]|<<[^<>]*>>|<[0-9A-Fa-f\s]*>)*>>/g)].map(m => m[0]).filter(o => (/\/Type\s*\/FontDescriptor/.test(o) && !/\/FontFile[23]?\b/.test(o)) || (/\/Type\s*\/Font\b/.test(o) && /\/Subtype\s*\/(Type1|TrueType)\b/.test(o) && !/\/FontDescriptor\b/.test(o)))
    .map(o => (o.match(/\/(?:FontName|BaseFont)\s*\/([^\s/<>[\]()]+)/) || [])[1] || 'a font with no name');
  return { pages: (text.match(/\/Type\s*\/Page\b(?!s)/g) || []).length, sizes: [...new Set(boxes)], loose: [...new Set(loose)] };
}
async function callimachus(d) {
  const books = walk(d, 'out', n => /\.pdf$/i.test(n)), faults = [], done = [];
  if (!books.length) return { faults: ['no laid-out chapter in out/: a book is handed in as a PDF. Lay the chapter out as one page of HTML with its page size, print it to PDF from the browser, and save it in out/.'] };
  for (const f of books) { const p = await pdf(path.join(d, f)); if (!p || !p.pages || !p.sizes.length) { faults.push(f + ' cannot be read as a PDF with pages. Export it again.'); continue; }
    if (p.sizes.length > 1) faults.push(f + ' has pages of ' + p.sizes.length + ' sizes (' + p.sizes.join(', ') + ' mm): a printer takes one. Set one page size and export again.');
    if (p.loose.length) faults.push(f + ' does not carry its own letters (' + p.loose.slice(0, 5).join(', ') + '): the printer\u2019s computer would put another font in. Export again with fonts embedded.');
    done.push({ file: f, ...p }); }
  return { faults, files: done.map(x => x.file), value: { books: done }, say: done.map(x => x.file + ': ' + some(x.pages, 'page') + ' of ' + x.sizes[0] + ' mm, every font inside').join('; ') + '. Not measured: bleed, picture sharpness and widows; look at every page, then ask the printer for their sheet' };
}

// ---- Mnemosyne: a restored clip beside the original it came from
const FAULT = /^(FLASH|STUB|FREEZE|JITTER|DUP|BLINK)\b/;
function mnemosyne(d, p, { format }) {
  const old = walk(d, 'restore/original', n => FILM.test(n)), faults = [], done = [], moved = [];
  if (!old.length) return format?.has.includes('old') ? { faults: ['no original to hold the restoration to. Keep the damaged clips, untouched, in restore/original/, and save each restored one under the same name in restore/.'] } : { idle: 'nothing old is restored (restore/original/ is empty)' };
  const film = f => { const v = probe(path.join(d, f), 'Mnemosyne', ['-count_packets', '-show_entries', 'stream=codec_type,nb_read_packets,r_frame_rate,duration']), pic = v?.streams.find(s => s.codec_type === 'video'); if (!pic) return null;
    const r = node('frames.mjs', [path.join(d, f)]), l = linesOf(r); if (!l.some(x => /^\d+ frames, /.test(x))) throw Error('Mnemosyne could not read the frames of ' + f + ' (frames.mjs): ' + l.find(Boolean) + '. Nothing was passed.');
    return { frames: Number(pic.nb_read_packets), rate: pic.r_frame_rate, sound: v.streams.some(s => s.codec_type === 'audio'), flags: l.filter(x => FAULT.test(x)) }; };
  for (const o of old) { const name = o.slice('restore/original/'.length), base = name.replace(/\.\w+$/, ''), mine = walk(d, 'restore', n => FILM.test(n)).filter(f => !f.startsWith('restore/original/')).find(f => f.slice(8).replace(/\.\w+$/, '') === base);
    if (!mine) { faults.push(o + ' has no restored clip beside it: save it as restore/' + base + '.mp4 (clipfix.mjs denoise, deinterlace, steady; guides/clean.md).'); continue; }
    const a = film(o), b = film(mine); if (!a || !b) { faults.push((a ? mine : o) + ' cannot be opened as a film. Export it again.'); continue; }
    if (a.frames !== b.frames || a.rate !== b.rate) faults.push(mine + ' has ' + b.frames + ' frames at ' + b.rate + ' and the original ' + a.frames + ' at ' + a.rate + ': the restoration dropped or invented pictures. Restore again at the original\u2019s own rate.');
    if (a.sound && !b.sound) faults.push(mine + ' lost its sound. Copy the track over, or restore it too.');
    // each fault of the restored clip needs its own in the original, of the same kind at the same moment. A flicker in one part (BLINK) and a shake move about with the grain: more of them is refused, a moved one is said
    const at = x => Number(x.match(/([\d.]+) s\b/)?.[1]), kind = x => x.match(FAULT)[1], left = [...a.flags], count = (x, k) => x.flags.filter(y => kind(y) === k).length;
    const added = b.flags.filter(x => { const i = left.findIndex(y => kind(y) === kind(x) && Math.abs(at(y) - at(x)) <= 0.25); if (i >= 0) left.splice(i, 1); return i < 0; }), fresh = added.filter(x => !/^(BLINK|JITTER)/.test(x) || count(b, kind(x)) > count(a, kind(x))); moved.push(...added.filter(x => !fresh.includes(x)).map(x => mine + ' at ' + at(x) + ' s'));
    if (fresh.length) faults.push(mine + ' has faults the original did not have: ' + fresh.slice(0, 4).join('; ') + '. A restoration never adds damage: do that stretch again, lighter.');
    done.push({ original: o, restored: mine, frames: b.frames, flagsBefore: a.flags.length, flagsAfter: b.flags.length }); }
  return { faults, files: done.flatMap(x => [x.original, x.restored]), value: { clips: done, by: ['frames.mjs'] }, say: done.map(x => x.restored + ' keeps all ' + x.frames + ' frames of its original, flags ' + x.flagsBefore + ' before and ' + x.flagsAfter + ' after').join('; ') + (moved.length ? '. Look at ' + moved.slice(0, 5).join(', ') + ': a flicker or a shake that the original has at other moments' : '') + '. Not judged: whether faces and grain still look like the film; watch both side by side' };
}

// ---- a run sheet, for a stage (Thespis) and for a live show (Talthybius)
const clockOf = t => { const m = String(t).trim().match(/^(?:(\d+):)?(\d{1,2}):(\d{2})$/); return m ? (Number(m[1] || 0) * 60 + Number(m[2])) * 60 + Number(m[3]) : NaN; };
function runsheet(d, want) { // the faults, and the rows
  const rows = tables(read(d, 'runsheet.md')).filter(r => r.cue !== undefined), faults = [], ask = ' runsheet.md is one table: | ' + want.map(w => w[0].toUpperCase() + w.slice(1)).join(' | ') + ' |, one row a cue, the time as 0:00, and the word none where a cue has nothing.';
  if (!rows.length) return { rows, faults: ['no run sheet, so nobody backstage knows what comes next.' + ask] };
  const gone = want.filter(w => rows[0][w] === undefined); if (gone.length) return { rows, faults: ['the run sheet has no column for ' + gone.join(', ') + '.' + ask] };
  for (const r of rows) { const blank = want.filter(w => !r[w] || /^(-|\?|tbd|tbc|_+)$/i.test(r[w])); if (blank.length) faults.push('cue ' + (r.cue || '?') + ' has no ' + blank.join(', no ') + '. Fill it, or write none.'); }
  const t = rows.map(r => clockOf(r.time)); t.forEach((x, i) => { if (Number.isNaN(x)) faults.push('cue ' + rows[i].cue + ': "' + rows[i].time + '" is not a time (write 0:45 or 1:02:10).'); else if (i && x < t[i - 1]) faults.push('cue ' + rows[i].cue + ' at ' + rows[i].time + ' comes after a later one (' + rows[i - 1].time + '). Put the cues in order.'); });
  return { rows, faults };
}
function thespis(d) {
  const { rows, faults } = runsheet(d, ['cue', 'time', 'who', 'moves', 'light', 'sound', 'props']);
  const cast = [...new Set([...read(d, 'script.txt').matchAll(/^\s*WHO:\s*(.+)$/gim)].flatMap(m => m[1].split(/,|\band\b|&/)).map(x => x.replace(/\(.*?\)/g, '').trim()).filter(x => x && !/^none$/i.test(x)))], on = rows.map(r => (r.who || '').toLowerCase()).join(' | ');
  if (rows.length) for (const c of cast) if (!on.includes(c.toLowerCase())) faults.push(c + ' is in the script (WHO:) and on no cue of the run sheet: nobody calls them on. Add their entrance.');
  return { faults, files: rows.length ? ['runsheet.md'] : [], value: { cues: rows.length, cast }, say: some(rows.length, 'cue') + ' in order, each with who, moves, light, sound and props' + (cast.length ? '; on the sheet: ' + cast.join(', ') : '') + '. Not judged: whether it can be walked in the time; rehearse it once with a clock' };
}
function talthybius(d) {
  const { rows, faults } = runsheet(d, ['cue', 'time', 'source', 'sound', 'backup']), test = walk(d, 'live', n => /^test\b/i.test(n) && FILM.test(n) || /^test\b.*\.(ts|flv)$/i.test(n))[0]; let got = null;
  if (!test) faults.push('no test stream on record. Send one minute of the real set-up to a private address, record what arrives, and save it as live/test.mp4: the show is not opened on an untested line.');
  else { const v = probe(path.join(d, test), 'Talthybius', ['-select_streams', 'v:0', '-show_entries', 'stream=r_frame_rate:packet=pts_time']), t = (v?.packets || []).map(x => Number(x.pts_time)).filter(x => !Number.isNaN(x)).sort((a, b) => a - b), [n, m] = String(v?.streams?.[0]?.r_frame_rate || '0/1').split('/').map(Number);
    // the picture's own step, from the file, so a rate the container guesses wrong hides nothing
    const steps = t.slice(1).map((x, i) => x - t[i]), step = [...steps].sort((a, b) => a - b)[Math.floor(steps.length / 2)], gaps = steps.map((x, i) => ({ at: t[i], lost: Math.round(x / step) - 1 })).filter(x => x.lost > 0), secs = t.length ? t.at(-1) - t[0] + (step || 0) : 0; // the last frame lasts one step too
    if (!t.length || !(step > 0)) faults.push(test + ' holds no picture that can be read. Record the test stream again.');
    else { if (secs < 30 - step / 2) faults.push(test + ' is only ' + Number(secs.toFixed(1)) + ' s: a line is known after 30 s or more. Run the test longer.');
      if (gaps.length) faults.push(test + ' dropped ' + some(gaps.reduce((a, g) => a + g.lost, 0), 'frame') + ' (first at ' + gaps[0].at.toFixed(1) + ' s). Lower the picture size or the bitrate, use a cable instead of wifi, and test again.');
      got = { file: test, seconds: Number(secs.toFixed(1)), frames: t.length, rate: Number((1 / step).toFixed(2)), says: n && m ? Number((n / m).toFixed(2)) : null }; } }
  return { faults, files: test ? [test] : [], value: { cues: rows.length, test: got }, say: got ? some(rows.length, 'cue') + ' in order, and a test stream of ' + got.seconds + ' s, ' + got.frames + ' frames, none dropped. Not known: the line on the day; test again an hour before' : '' };
}

// ---- Agon: plays the build
function agon(d) {
  if (!fs.existsSync(path.join(d, 'game', 'index.html'))) return { faults: ['no game to play: game/index.html is missing. Write the promises first (node scripts/play.mjs brief <folder>), then build the page (guides/game.md, "Make the game").'] };
  const r = node('play.mjs', ['test', d]), l = linesOf(r), count = l.find(x => /^\d+\/\d+ built/.test(x)), bad = l.map((x, i) => /^(BROKEN|MISSING)/.test(x) ? x.replace(/\s+/g, ' ').trim() + (l[i + 1]?.startsWith('   ') ? ' (' + l[i + 1].trim().slice(0, 160) + ')' : '') : '').filter(Boolean);
  if (!count) throw Error('Agon could not play the game (play.mjs test): ' + l.filter(Boolean).at(-1) + '. Nothing was passed.');
  return { faults: r.status ? ['the game does not do what it promises, ' + count.replace(/\..*/, '') + ': ' + bad.slice(0, 6).join('; ') + '. Fix the game (never the check), then play it again: node scripts/play.mjs test <folder>.'] : [],
    files: ['game/index.html'], value: { count: count.replace(/\..*/, ''), by: ['play.mjs test'] }, say: 'played with real keys: ' + count.replace(/\..*/, '') + ' and it fits a phone. Not judged: whether it is fun; hand it to one person who has never seen it' };
}

// ---- Apollo: a track as a release
function apollo(d) {
  const songs = walk(d, 'out', n => /\.(wav|flac|mp3|m4a|aac|ogg)$/i.test(n)), faults = [], done = []; if (!songs.length) return { faults: ['no finished track in out/. Master the mix (node scripts/mix.mjs) and save the release there as a WAV or FLAC.'] };
  for (const f of songs) { const at = path.join(d, f), v = probe(at, 'Apollo', ['-show_entries', 'stream=codec_name,sample_rate,channels:format=duration']), a = v?.streams?.[0]; if (!a) { faults.push(f + ' cannot be read as sound. Export it again.'); continue; }
    if (!/^(pcm_|flac|alac)/.test(a.codec_name)) faults.push(f + ' is ' + a.codec_name + ', already squeezed once: shops squeeze it again. Export a WAV or FLAC from the mix, never from an MP3.');
    if (Number(a.sample_rate) < 44100 || a.channels !== 2) faults.push(f + ' is ' + a.sample_rate + ' Hz with ' + some(a.channels, 'channel') + ': a release is 44100 Hz or more, in stereo.');
    const r = node('mix.mjs', ['--check', at, '--for', 'youtube']), l = linesOf(r), n = l.join(' ').match(/loudness (-?[\d.]+) LUFS.*?true peak (-?[\d.]+) dBTP/);
    if (r.status === 2) faults.push(f + ' does not meet the streaming level (-14 LUFS, true peak -1 dBTP; mix.mjs --check): ' + l.filter(x => x.startsWith('- ')).map(x => x.slice(2)).join(' ')); else if (r.status || !n) throw Error('Apollo could not measure ' + f + ' (mix.mjs --check): ' + l.filter(Boolean).at(-1) + '. Nothing was passed.');
    if (n) done.push({ file: f, codec: a.codec_name, rate: Number(a.sample_rate), lufs: Number(n[1]), peak: Number(n[2]), seconds: Number(Number(v.format.duration).toFixed(1)) }); }
  return { faults, files: songs, value: { tracks: done, by: ['mix.mjs --check'] }, say: done.map(x => x.file + ': ' + x.lufs + ' LUFS, true peak ' + x.peak + ' dBTP, ' + x.codec + ' at ' + x.rate + ' Hz').join('; ') + '. Not judged: the music. Who wrote and owns it goes on the rights sheet before a shop takes it' };
}

// ---- Thamyris: the paper behind every piece of music
const TUNE = /(^|[^a-z])(music|song|theme|score|track|bed|tune|jingle)([^a-z]|$)/i;
// a sound that is no song by its own name or folder: a voice, an effect, room tone, a mix. Anything else may be a song under its title, and needs its row.
const KNOWN = /\/(sfx|fx|foley|effects?|rooms?|ambien(ce|t)|voices?|vo|takes)\/|\/((voice|vo|narration|narrator|dialogue|sfx|fx|foley|effects?|room|ambien(ce|t)|atmos|mix|master|reference)(?=[._-]|\s*\d)|voice[ ._-]?over|room ?tone|sound ?effects?)[^/]*$/i;
async function thamyris(d) {
  const { mixedFrom } = await import('./rights.mjs'), layer = mixedFrom(d), as = f => layer.get(f) || f; // a layer mix.mjs saved is read as the file it was made from
  const isTune = f => TUNE.test(f.replace(/^music\//, 'music ')), files = ['sound', 'assets', 'music'].flatMap(s => walk(d, s, n => SOUND.test(n))).filter(f => !/\/(stems|mix|reference)\b|\/mix\./i.test(f) && (isTune(as(f)) || !KNOWN.test(as(f)))), rowsOf = assets(d), faults = [], done = [];
  if (!files.length) return { idle: 'no music file in sound/, assets/ or music/' };
  for (const f of files) { const n = path.posix.basename(as(f)), r = rowsOf.find(x => x.asset.toLowerCase().includes(n.toLowerCase()));
    if (!r) faults.push(f + (layer.has(f) ? ' (made from ' + n + ')' : '') + ' has no row on the rights sheet, so nobody can show it may be used. Add it to rights.md (Asset: ' + n + ', Kind: ' + (isTune(f) ? 'music' : 'music, or what it is') + ', where it is from, its licence, the proof' + (isTune(f) ? '' : '; made by the maker: Licence: my own') + '), or take it out.' + (isTune(f) ? '' : ' A sound effect may also say so in its name (sfx-...) or stand in sound/sfx/.'));
    else if (!own(r) && (!r.source || !r.licence || r.source === '-' || r.licence === '-')) faults.push(f + ': its row in rights.md has no ' + (!r.source || r.source === '-' ? 'source' : 'licence') + '. Fill it from the page it came from.');
    else done.push({ file: f, licence: r.licence, credit: r.credit || '-' }); }
  return { faults, files, value: { music: done }, say: done.map(x => x.file + ' (' + x.licence + ')').join(', ') + ', each on the rights sheet. Not judged: whether the song fits the scene' };
}

// ---- Antigone: nobody is in a film who did not say yes
async function antigone(d) {
  const { peopleIn, readAnswer, WRITE } = await import('./lora.mjs'), rows = peopleIn(read(d, 'rights.md')).filter(r => r.name), faults = [];
  const cast = tables(read(d, 'crew.md')).filter(r => r.role && (r.actor || r.who || r.name || r.person)).map(r => r.actor || r.who || r.name || r.person).filter(n => n !== '-' && !/^_*$/.test(n));
  // whole names, in any order; a short name (Ana for Ana Reed) counts only when it can be one person
  const key = n => nameWords(n).map(x => x.toLowerCase().replace(/\.$/, '')), inside = (a, b) => a.length > 0 && a.every(x => b.includes(x)), same = (a, b) => a.length === b.length && inside(a, b), like = (a, b) => inside(a, b) || inside(b, a);
  const find = n => { const k = key(n), exact = rows.find(r => same(key(r.name), k)); if (exact) return [exact]; const some = rows.filter(r => like(key(r.name), k)), others = cast.filter(c => !same(key(c), k) && some.length === 1 && like(key(c), key(some[0].name)) && !rows.some(r => same(key(r.name), key(c)))); return some.length === 1 && others.length ? [some[0], some[0]] : some; };
  const people = n => rows.some(r => same(key(r.name), key(n))) ? [n] : n.replace(/\([^)]*\)/g, '').split(/\s*(?:,|&|\/|\band\b)\s*/).filter(Boolean);
  if (!rows.length && !cast.length) return { idle: 'no real person is named on the rights sheet or cast in crew.md' };
  for (const n of new Set(cast.flatMap(people))) if (find(n).length > 1) faults.push(n + ' is cast in crew.md, and that name can be more than one person beside People and voices in rights.md. Write the full name in both, one row a person.'); else if (!find(n).length) faults.push(n + ' is cast in crew.md and has no row under People and voices in rights.md. Ask them, then write their answer there: Consent: ' + WRITE + '.');
  for (const r of rows) { const a = readAnswer(r.answer, r.name); if (a !== 'yes' && a !== 'invented') faults.push(r.name + ' has not said yes (rights.md says "' + (r.answer || 'nothing') + '"). Take them out, or ask them; their own yes and its day go in the Consent cell: ' + WRITE + '. Nobody else can say it for them.'); }
  return { faults, value: { people: rows.map(r => ({ name: r.name, answer: readAnswer(r.answer, r.name) })) }, say: some(rows.length, 'person').replace('persons', 'people') + ' on the sheet, each with a yes or invented: ' + rows.map(r => r.name).join(', ') + '. Not known: whether the yes covers this very use; ask when the film turned out differently' };
}

// ---- Arges: continuity
function arges(d, p, { stage }) {
  const f = ['board/continuity.md', 'continuity.md'].find(x => fs.existsSync(path.join(d, x)));
  if (!f) return { idle: 'no continuity ledger (continuity.mjs sheet script.txt --out board/continuity.md makes one when a person or a prop comes back)' };
  const r = node('continuity.mjs', ['check', path.join(d, f)]), l = linesOf(r).filter(Boolean);
  return { faults: r.status ? l.filter(x => x.startsWith('REFUSED')).slice(0, 6).map(x => f + ': ' + x.slice(8) + '. Show the change on screen and write it as that scene\u2019s Note, or put it back.').concat(l.some(x => x.startsWith('REFUSED')) ? [] : [f + ': ' + l.at(-1)]) : [],
    files: [f], value: { ledger: f, by: ['continuity.mjs check'] }, say: (l.at(-1) || '').replace(/\.$/, '') + ' (' + f + '). Not seen: the pictures; hold each scene against its row' };
}

// ---- Rhadamanthus: every file that goes out, not only the newest
function rhadamanthus(d) {
  const list = films(d), faults = [], done = []; if (!list.length) return { idle: 'no film in out/' };
  for (const f of list) { const r = node('qc.mjs', [path.join(d, f)]), l = linesOf(r).filter(Boolean), res = l.find(x => /^RESULT:/.test(x)), bad = l.filter(x => /^(FLASHING|Frame audit: .*[1-9]\d* unplanned|- )/.test(x));
    if (!res) throw Error('Rhadamanthus could not check ' + f + ' (qc.mjs): ' + l.at(-1) + '. Nothing was passed.');
    if (r.status) faults.push(f + ' fails quality control: ' + (bad.slice(0, 3).join(' ') || res) + ' Fix the cut and export it again: node scripts/qc.mjs ' + f + ' shows it.'); else done.push(f); }
  return { faults, files: done, value: { films: done, by: ['qc.mjs'] }, say: some(done.length, 'film') + ' checked for flashing and stray frames, each on its own: ' + done.join(', ') };
}

// ---- Lysias: other languages
function lysias(d) {
  const all = ['out', 'edit', 'captions'].flatMap(s => walk(d, s, n => /\.srt$/i.test(n))), stemOf = f => f.replace(TAIL, '').replace(/\.srt$/i, ''), foreign = f => !/^(en)?$/.test(tongue(f)), faults = [], done = [];
  // how-to.srt and film_ig.srt end like a language and are the film's own English: no master beside them, and English words
  const other = all.filter(f => foreign(f) && !((/[_-][a-z]{2}\.srt$|\.(ig|tt|sd)\.srt$/i.test(f)) && !all.includes(stemOf(f) + '.srt') && inEnglish(d, f)));
  if (!other.length) return { idle: 'no subtitles in another language' };
  for (const f of other) { const stem = stemOf(f), from = [stem + '.srt', stem + '.en.srt'].find(x => all.includes(x)) || all.find(x => !other.includes(x) && stemOf(x) === stem) || all.find(x => !other.includes(x));
    if (!from) { faults.push(f + ' has no master to be held to. Put the film\u2019s own captions beside it as ' + stem + '.srt.'); continue; }
    const r = node('translate.mjs', ['--check', path.join(d, f), '--from', path.join(d, from)]), l = linesOf(r).filter(Boolean);
    if (r.status) faults.push(f + ' is not ready (translate.mjs --check, against ' + from + '): ' + l.filter(x => !/^\d+ (cues|lines)/.test(x)).slice(0, 4).map(x => x.replace(/^- /, '')).join('; ') + '. Correct those lines and keep the times.'); else done.push({ file: f, from, language: tongue(f) }); }
  return { faults, files: done.map(x => x.file), value: { languages: done, by: ['translate.mjs --check'] }, say: done.map(x => x.file + ' keeps every line and time of ' + x.from).join('; ') + '. Not judged: whether it is well said; one native speaker reads it, or the maker is told that nobody did' };
}

// ---- Melampus: everyone can follow it
function melampus(d) {
  const list = films(d); if (!list.length) return { idle: 'no film in out/' }; if (!speaks(d)) return { idle: 'nobody speaks in this film' };
  const subs = ['out', 'edit', 'captions'].flatMap(s => walk(d, s, n => SUBS.test(n))), inside = f => (probe(path.join(d, f), 'Melampus', ['-show_entries', 'stream=codec_type'])?.streams || []).some(s => s.codec_type === 'subtitle'), carried = list.filter(inside);
  // whose captions they are, by name: lamp.srt, lamp.en.srt and lamp-captions.srt belong to lamp.mp4 and to lamp-youtube.mp4. A file that carries no film's name (words.srt) is taken for any, and said.
  const base = f => path.posix.basename(f).toLowerCase().replace(/\.\w+$/, ''), capOf = f => base(f.replace(TAIL, '')).replace(/(^|[._ -]+)(captions?|subs|subtitles?|words)$/, ''), begins = (a, b) => a === b || (b && a.startsWith(b) && /[._ -]/.test(a[b.length]));
  const owns = (s, f) => begins(base(f), capOf(s)) || begins(capOf(s), base(f)), loose = subs.filter(s => !list.some(f => owns(s, f))), has = f => carried.includes(f) || subs.some(s => owns(s, f)), long = f => Number(probe(path.join(d, f), 'Melampus', ['-show_entries', 'format=duration'])?.format?.duration || 0);
  const place = f => /^(youtube|shorts|reels|tiktok|facebook|instagram|linkedin|x)$/.test(base(f)), twin = f => place(f) && list.some(g => g !== f && place(g) && has(g) && Math.abs(long(g) - long(f)) <= 0.5); // one cut exported for two platforms
  const bare = list.filter(f => !has(f) && !twin(f)), guess = loose.length ? bare : [];
  if (bare.length > guess.length) return { faults: ['somebody speaks in ' + bare.join(', ') + ' and there are no captions: a deaf viewer, and everyone watching with the sound off, gets nothing. Make them from the voice (node scripts/captions.mjs words.srt out/captions --style bold) and save them in out/ under the film\u2019s own name.'] };
  return { faults: [], files: subs, value: { films: list, captions: subs, carried, unmatched: guess }, say: 'captions are there for ' + some(list.length, 'film') + ' (' + [...subs, ...carried].slice(0, 5).join(', ') + ')' + (guess.length ? '; not matched to a film by name: ' + loose.slice(0, 5).join(', ') + ', so look that ' + guess.join(', ') + ' has its own' : '') + '. Not seen: whether they are switched on in the post, and the colour-blind sheet; look at it' };
}

// ---- Zeuxis: the thumbnail, at the size a phone shows it. thumb.mjs leaves thumb.json beside its pictures: where each line of
// words is and how big; the light and dark of those very places are read here from the picture itself.
const PICTURE = /\.(jpe?g|png|webp)$/i, PHONE = { wide: 168, tall: 135 }; // the sidebar, and a cover in a grid: the sizes thumb.mjs draws in check.jpg
export const thumbsIn = (d, sub = 'out') => walk(d, sub, n => PICTURE.test(n)).filter(f => /thumb|cover/i.test(f.slice(sub.length)) && !/check|sheet/i.test(path.posix.basename(f)));
// how far the letters stand out from the picture right around them (thumb.mjs keeps the letters alone, black on white, in .words/): the
// contrast that seven in ten of the places at their edge reach. A busy picture behind them has light and dark of its own, and that is not counted.
function standsOut(at, mask, main, small, n, light) {
  const k = small * 4, W = Math.round(n.width * k), H = Math.round(n.height * k), [pic, let1] = [at, mask].map(f => ff(['-v', 'error', '-i', f, '-vf', 'scale=' + W + ':' + H + ':flags=area,format=gray', '-frames:v', '1', '-f', 'rawvideo', '-'], 'Zeuxis', true).stdout); if (pic.length < W * H || let1.length < W * H) return null;
  const edge = Math.max(2, Math.round(main.size * k * 0.06)), tile = Math.max(8, Math.round(main.size * k)), [x0, y0, x1, y1] = [main.x, main.y, main.x + main.w, main.y + main.h].map((v, i) => Math.min(i % 2 ? H : W, Math.max(0, Math.round(v * k)))), all = [];
  for (let ty = y0; ty < y1; ty += tile) for (let tx = x0; tx < x1; tx += tile) { let sum = 0, count = 0; const ring = [];
    for (let y = ty; y < Math.min(y1, ty + tile); y++) for (let x = tx; x < Math.min(x1, tx + tile); x++) { const m = let1[y * W + x]; if (m < 60) { sum += light(pic[y * W + x]); count++; } else if (m > 245) { let near = false; for (let j = -edge; j <= edge && !near; j++) for (let i = -edge; i <= edge; i++) if (y + j >= 0 && y + j < H && x + i >= 0 && x + i < W && let1[(y + j) * W + x + i] < 60) { near = true; break; } if (near) ring.push(light(pic[y * W + x])); } }
    if (count > 12) { const ink = sum / count; for (const v of ring) all.push((Math.max(ink, v) + 0.05) / (Math.min(ink, v) + 0.05)); } }
  if (all.length < 30) return null; all.sort((a, b) => a - b); return all[Math.floor(all.length * 0.3)];
}
export async function readable(d, list, sub = 'out') { // { faults, done } for each picture
  const { createHash } = await import('node:crypto'), faults = [], done = [], notes = walk(d, sub, n => n === 'thumb.json').flatMap(f => { try { return JSON.parse(read(d, f)).pictures.map(x => ({ ...x, dir: path.posix.dirname(f) })); } catch { return []; } });
  for (const f of list) { const at = path.join(d, f), n = notes.find(x => x.sha256 === createHash('sha256').update(fs.readFileSync(at)).digest('hex')), again = ' Make it again with fewer, bigger words: node scripts/thumb.mjs --pic <frame> --text "Two|*WORDS*" <folder>, then look at check.jpg.';
    if (!n) { const r = node('ocr.mjs', [at, '--project', d]), l = linesOf(r).filter(Boolean); if (r.status === 0) done.push({ file: f, by: 'ocr.mjs' });
      else faults.push(f + (r.status === 2 ? ' cannot be read at phone size: ' + l.slice(0, 2).join(' ') + again : ' was not made by thumb.mjs and the reading model is not on this computer, so nothing shows its words can be read on a phone. Make it with thumb.mjs (its words are then measured), or ask the maker whether to install the model: ' + (l.find(x => /pip install/.test(x)) || 'node scripts/ocr.mjs says how') )); continue; }
    const small = PHONE[n.width > n.height ? 'wide' : 'tall'] / n.width, words = n.words.map(w => ({ ...w, phone: w.size * small })); if (!words.length) { done.push({ file: f, words: 0 }); continue; }
    const main = words.reduce((a, b) => b.size > a.size ? b : a), least = n.width > n.height ? 7.8 : 8.7; // 60 px of 1280 and 70 px of 1080, the limits thumb.mjs warns at
    if (main.phone < least) { faults.push(f + ' cannot be read at phone size: its biggest words, "' + main.text + '", are ' + main.phone.toFixed(1) + ' px high there (' + least + ' needed).' + again); continue; }
    const W = Math.round(n.width * small), H = Math.round(n.height * small), r = ff(['-v', 'error', '-i', at, '-vf', 'scale=' + W + ':' + H + ':flags=area,format=gray', '-frames:v', '1', '-f', 'rawvideo', '-'], 'Zeuxis', true); if (r.status || r.stdout.length < W * H) { faults.push(f + ' cannot be opened as a picture. Make it again.'); continue; }
    const light = v => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }, px = [];
    for (let y = Math.max(0, Math.floor(main.y * small)); y < Math.min(H, Math.ceil((main.y + main.h) * small)); y++) for (let x = Math.max(0, Math.floor(main.x * small)); x < Math.min(W, Math.ceil((main.x + main.w) * small)); x++) px.push(r.stdout[y * W + x]);
    px.sort((a, b) => a - b); const q = k => light(px[Math.min(px.length - 1, Math.floor(px.length * k))] ?? 0), stand = n.mask && fs.existsSync(path.join(d, n.dir, n.mask)) ? standsOut(at, path.join(d, n.dir, n.mask), main, small, n, light) : null, spread = (q(0.9) + 0.05) / (q(0.1) + 0.05), ratio = stand === null ? spread : Math.min(spread, stand);
    if (ratio < 3) { faults.push(f + ' cannot be read at phone size: "' + main.text + '" hardly stands out from the picture behind it (contrast ' + ratio.toFixed(1) + ' to 1 there, 3 needed). Put the words on a darker or lighter part, or use --look yellow-box.'); continue; }
    done.push({ file: f, words: words.length, phone: Number(main.phone.toFixed(1)), contrast: Number(ratio.toFixed(1)), small: words.filter(w => w.phone < least).map(w => w.text), ...(stand === null ? { old: true } : {}) }); }
  return { faults, done };
}
async function zeuxis(d, p, { format }) {
  if (format?.online && format.has.every(x => x === 'picture') && !thumbsIn(d).length && walk(d, 'out', n => PICTURE.test(n)).length) return { idle: 'the picture in out/ is its own thumbnail: the post shows it whole' };
  if (!format?.online) return { idle: 'this job does not go on the internet, so it needs no thumbnail' };
  const list = thumbsIn(d); if (!list.length) return { faults: ['no thumbnail in out/, and everything that goes on the internet has one. Make it from a real frame: node scripts/thumb.mjs --pic <frame> --text "Two|*WORDS*" <folder>/out/thumb.'] };
  const { faults, done } = await readable(d, list);
  return { faults, files: done.map(x => x.file), value: { thumbs: done }, say: some(done.length, 'thumbnail') + ' read at phone size: ' + done.map(x => x.file + (x.phone ? ' (words ' + x.phone + ' px high, contrast ' + x.contrast + ' to 1' + (x.small.length ? '; too small to count on: "' + x.small.join('", "') + '"' : '') + ')' : x.words === 0 ? ' (no words on it)' : '')).join(', ') + (done.some(x => x.old) ? '. Made by an older thumb.mjs, so whether the words stand out from a busy picture was not measured: ' + done.filter(x => x.old).map(x => x.file).join(', ') + '; make it again to know' : '') + '. Not judged: whether anyone would tap it; the maker picks' };
}

// ---- Dike: the title and text, held to the platform's own limits
function dike(d, p, { format }) {
  if (!format?.online) return { idle: 'this job does not go on the internet' };
  const pack = ['package.txt', 'out/package.txt'].find(f => read(d, f).trim()), brief = read(d, 'brief.md'), faults = [];
  const from = pack && /^TITLE:\s*\S|^TITLE:\s*\n\s*\S/im.test(read(d, pack)) ? pack : ['title.txt', 'out/title.txt'].find(f => read(d, f).trim()) || (p.picks?.title ? 'project.json' : field(brief, 'Title') || titlesOf(field(brief, 'Three titles')).length === 1 ? 'brief.md' : '');
  if (!from && titlesOf(field(brief, 'Three titles')).length) return { faults: ['brief.md has three titles to choose from and none is picked, so nobody knows which one goes out. Ask the maker, then: node scripts/project.mjs pick title "<their title>" <folder>.'] };
  if (!from) return { faults: ['no title anywhere (package.txt, title.txt, or the Title line in brief.md), and everything that goes on the internet has one. Write it with the packager and let the maker pick.'] };
  const site = /^(youtube|shorts|reels|tiktok|facebook)$/.test(p.for || 'shorts') ? p.for || 'shorts' : p.for === 'instagram' ? 'reels' : 'youtube', tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'dike-'));
  try { const title = from === pack ? '' : from.endsWith('.txt') ? read(d, from).trim().split(/\r?\n/)[0] : String(p.picks?.title || field(brief, 'Title') || titlesOf(field(brief, 'Three titles'))[0]).trim(), f = path.join(tmp, 'package.txt');
    fs.writeFileSync(f, from === pack ? read(d, pack) : 'TITLE:\n' + title + '\n'); const l = linesOf(node('publish.mjs', ['--check', f, '--for', site])); if (!l.some(x => /things to fix/.test(x))) throw Error('Dike could not read the platform\u2019s limits (publish.mjs --check): ' + l.filter(Boolean).at(-1) + '. Nothing was passed.');
    const over = l.filter(x => /^! /.test(x) && /the limit is|no TITLE/.test(x)).map(x => x.slice(2)); if (over.length) faults.push(from + ': ' + over.join(' ') + ' Shorten it: the platform cuts it or refuses the post.');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  return { faults, files: from.endsWith('.json') ? [] : [from], value: { title: from, site, by: ['publish.mjs --check'] }, say: 'there is a title (' + from + ') and it keeps to the limits of ' + site + '. Not judged: whether it is true; the packager and the watchdog hold it to the film' };
}

// ---- Prometheus: a format nobody has made before gets its row first
function prometheus(d, p, { format }) {
  if (!format?.unknown) return { faults: [], quiet: true, value: { format: format.id, name: format.name, from: format.from, has: format.has, crew: format.crew }, say: 'the crew table has a row for it: ' + format.name + ' (' + format.from + ')' };
  return { faults: ['"' + format.unknown + '" is a format the crew table does not know, so nobody can say who it needs. Pick the nearest one it has (node scripts/agents.mjs cast <folder> --format <name>; with no name it lists them all), or, for something truly new, add its row to TABLE in scripts/roles.mjs with its crew, and run node scripts/agents.mjs coverage.'] };
}

const row = (name, call, inputs, output, handoff, rule, pass, fault) => ({ name, call, inputs, output, handoff, card: rule, pass, fault, test: 'crewcall-test.mjs' });
const LANE = ' You are called only when the job needs you: studio/run.log says why you were or were not. The maker switches you off for one project with "KEY": {"off": "why"} in project.json, and back on by taking that line out.';
const lane = (k, r) => ({ ...r, card: r.card + LANE.replace('KEY', k) });
export const roleRows = {
  solon: lane('solon', row('Solon', 'Any project, all platforms, at the script, light (greenlight), package and publish gates, when somebody named is accused, something is borrowed, bought or AI-made, or a deal is on file', 'script.txt, the titles, facts.md, rights.md and money.md', 'studio/legal.json', 'Writer and rights clearer to Solon to the greenlight and the publisher',
    'Legal counsel: stop what can end in court before it is made or posted. Four things only: defamation (a named person or company accused of wrongdoing needs a primary source in facts.md, or the row that says the character is invented; the record names the same person and the same wrong), contracts (money.mjs --deal), music and other claims, and AI-use terms and labels (rights.mjs --check). Quote the line, name the risk, give the safe wording. The rights clearer keeps the sheet; you only read it. You are not a lawyer: say so, and send a real accusation to one. Never clear a claim on your own word.',
    'agents.mjs gate script locks studio/legal.json with each accusation beside its primary source', 'A named person accused with no proof, music marked "found online" and a deal with holes in it are each refused')),
  cerberus: lane('cerberus', row('Cerberus', 'Any project, all platforms, at the rights, make, sound and publish gates and before the make stage starts, when a model, a borrowed file or a downloaded tool is in it', 'rights.md, brief.md, prompts.md, every local-run.json, tools/ and the project\u2019s text files', 'studio/safe.json', 'Whoever brings a new tool, model, sound or file to Cerberus to the rights clearer and Themis',
    'Licence and security keeper: every tool, model, sound and secret is safe to use. The licences are the table in guides/local-ai.md ("Licences"): no second list. A non-commercial model or sound is refused unless the maker has said the film never earns ("money": false in project.json). A downloaded tool is scanned before it runs (vet.mjs), the never-use list holds, and a key left in a file is named with its line and never printed (upkeep.mjs leaks). A new tool needs the maker\u2019s yes before it is installed.',
    'agents.mjs gate rights locks studio/safe.json with every model and its licence', 'A non-commercial model on the sheet or in a run\u2019s own record, a key in a text file and a tool that pipes code from the internet are each refused')),
  daedalus: lane('daedalus', row('Daedalus', 'Any project, all platforms, before the make stage starts and at its gate, when an AI model is named', 'brief.md (Way of making, Backup), prompts.md, rights.md, project.json spend and every local-run.json', 'studio/engines.json', 'Producer to Daedalus to every making stage',
    'Engine keeper: which model version, which computer, and what happens when it fails. Versions are held to the skill\u2019s own notes (guides/models.md and guides/local-ai.md); a version older than they start at is refused. Say what this computer can carry (engines.mjs pick, local.mjs check) and name the fallback from the Backup line in brief.md. When the notes are past their date (doctor.mjs), open the model\u2019s own page first. Never start a paid run.',
    'agents.mjs brief make locks studio/engines.json with the models, this computer and the fallback', 'A plan that names a version older than the notes is refused before the make stage starts')),
  ariadne: lane('ariadne', row('Ariadne', 'Any project, all platforms, at the make and publish gates, when there is a cut-out (a PNG with a clear background)', 'the PNGs with a clear background in make/, assets/ and cutouts/, and the pictures they were cut from', 'studio/cutouts.json', 'Art director and maker to Ariadne to the compositor and the render',
    'Matte and cut-out artist: clean cut-outs with no halo. Cut with node scripts/cutout.mjs <picture> --kind person (or drawn, or thing), and --matting for hair and fur. You never pass your own edge by eye alone: the gate measures the white rim (picturecheck.mjs --fringe) and how much of the edge keeps the old background (cutout.mjs check). An original under another name goes in project.json: "ariadne": {"from": {"<cut-out>": "<original>"}}. Then look at the cut-out on dark and on light: holes, fingers, hair. Whole clips need video matting (guides/clean.md).',
    'agents.mjs gate make locks studio/cutouts.json with each cut-out and its numbers', 'A cut-out with a white rim and one that keeps its old green are each refused by name')),
  aristarchus: lane('aristarchus', row('Aristarchus', 'Any project, all platforms, at the script, finish, package and publish gates, when there are words to read', 'script.txt, facts.md and say.md for names, the caption files in out/, edit/ and captions/, package.txt and the titles in brief.md', 'studio/proof.json', 'Writer and captions to Aristarchus to the finisher',
    'Proofreader: no typo in any text, captions included. The gate finds misspellings, doubled words, names spelled unlike the fact sheet, and caption words that differ from the script (captions.mjs). It knows the words of this skill\u2019s own guides, not a whole dictionary: so you also read every line yourself, slowly, once for sense and once for spelling. Correct spelling only; the wording is the writer\u2019s. A right word it does not know goes in project.json under "aristarchus": {"words": []}.',
    'agents.mjs gate script locks studio/proof.json with every file read and its word count', 'A misspelling, a doubled word, a name unlike facts.md and a caption unlike the script are each refused with the correction')),
  pheme: lane('pheme', row('Pheme', 'Any project for a social platform, at the idea and publish gates', 'the Trend line in brief.md or ideas.txt, from demand.mjs, scroll.md or the analyst', 'studio/trend.json', 'Platform trends and the analyst to Pheme to the ideas agent',
    'Trend researcher: say what is rising before the idea is picked. Look it up (demand.mjs, scroll.mjs), then write one line in brief.md: **Trend:** what is rising, seen on where, first day to last day. A trend with no dates, no place or an old last day is refused; no trend at all is marked as a guess, and nobody may sell it as rising. An evergreen idea says: none, evergreen. Public counts show a trend; how the maker’s own videos do is read from their own numbers only.',
    'agents.mjs gate idea locks studio/trend.json with the trend, its dates and its mark', 'A trend with no dates is refused, and a brief that names none is marked as a guess')),
  eris: lane('eris', row('Eris', 'Any project, all platforms, at the package and publish gates, when there are two or more thumbnails or titles, or somebody names a winner', 'packtest.md (variant, impressions, clicks, source) and the thumbnails in out/', 'studio/packtest.json', 'Packager to Eris to the publisher',
    'Packaging tester: test titles and thumbnails against each other, one difference at a time, and call a winner on the maker’s own numbers only. The lead must be more than luck (19 times in 20, and more for three variants than for two). No numbers, no winner: then the maker picks, and it is called a pick. Every variant still promises only what the film delivers.',
    'agents.mjs gate package locks studio/packtest.json with the numbers and the winner', 'A winner with no numbers, one the numbers contradict and a lead that can be luck are each refused')),
  eunomia: lane('eunomia', row('Eunomia', 'Any project with a client ("client" in project.json) or a brand sheet, all platforms, at the look, finish, package and publish gates', '.agents/brand.md, the client line in project.json, and every film and picture in out/', 'studio/brand.json', 'Client to Eunomia to the producer and change control',
    'Client and brand lead: the client’s brief, brand rules and approvals. The brand sheet is drafted with brand.mjs and approved by the maker, never by you. The gate looks at two frames of every second and names the time of each one whose colour is not on the sheet; type, logo and voice you hold to the sheet by eye. A change the client asks for goes to the producer as a note before anyone makes it. Nothing for a client goes out before their own yes is on file, in their words, with the day.',
    'agents.mjs gate package locks studio/brand.json with the frames held to the sheet', 'A frame in a colour that is not on the brand sheet is named with its time, and a sheet nobody approved stops the gate')),
  themis: lane('themis', row('Themis', 'Every project, all platforms, at the publish gate, after every other check', 'every stage\u2019s own check read again (project.mjs status), the answers of the called crew and the locked files in studio/', 'studio/release.json', 'Every stage\u2019s checks to Themis to the publisher',
    'Release gatekeeper: nothing goes out with a failing row. Read every stage\u2019s check again on the day, never an old yes; the row is right or it is not. Athena is asked after you and her answer is your last row: a refusal by either takes studio/release.json back. You own the test bench of the crew (agents.mjs test) and its coverage check (agents.mjs coverage): run both after any change to the skill, and upkeep.mjs release before a new version of it. You never post, and your pass is not the maker\u2019s yes.',
    'agents.mjs gate publish locks studio/release.json with every row and its note', 'One failing row, or a locked file changed by hand, stops the release and is named')),
  calliope: lane('calliope', row('Calliope', 'A spoken story, audiobook or radio drama, any platform, at the sound and publish gates', 'sound/voice.wav, and the telling the maker loves in sound/reference.wav or refs/', 'studio/telling.json', 'Writer to Calliope to the voice director and the sound designer', 'Head of spoken stories: the telling carries it, with no picture to help. Ask the maker for one telling they love; it is measured, never used in the film. One whole take, never line by line. Mark the pauses and the stressed word first (node scripts/direct.mjs sheet script.txt). The gate holds the take to the reference: how much of it is silence, how often it pauses, how far it moves between quiet and full. You do not write the words and you do not mix.', 'agents.mjs gate sound locks studio/telling.json with the take and the reference side by side', 'A telling with its pauses gone, and one with no reference, are each refused')),
  callimachus: lane('callimachus', row('Callimachus', 'A book, magazine or newspaper, at the finish and publish gates', 'the laid-out PDF files in out/', 'studio/book.json', 'Writer to Callimachus to Aristarchus and the printer', 'Head of books: a chapter that can go to the printer as it is. One page size all through, every font inside the file, no page left out. The gate reads the PDF itself. Look at every page after it: a single line left alone at the top, a heading at the foot, a picture gone soft. Ask the printer for their sheet (bleed, spine) before the cover.', 'agents.mjs gate finish locks studio/book.json with the pages, the size and the fonts', 'A chapter whose font is not inside the file and one with two page sizes are each refused')),
  mnemosyne: lane('mnemosyne', row('Mnemosyne', 'Any project with an old clip to restore (restore/original/), all platforms, at the make and publish gates', 'restore/original/ and the restored clip of the same name in restore/', 'studio/restored.json', 'Researcher to Mnemosyne to the maker and the editor', 'Restorer: old film made clean, with nothing added that was not there. Keep the damaged original untouched in restore/original/. Work light: node scripts/clipfix.mjs denoise, deinterlace, steady or bars, one at a time, looking after each. The gate counts the frames of both, and refuses any flash, freeze or flicker the original did not have (frames.mjs). Grain is not dirt, and a face is never redrawn. Say on the rights sheet where the old film is from.', 'agents.mjs gate make locks studio/restored.json with the frames and flags of both', 'A restored clip with a frozen stretch the original did not have, and one that lost frames, are each refused')),
  thespis: lane('thespis', row('Thespis', 'A play or any piece for a stage, at the light and publish gates', 'runsheet.md and the WHO lines of script.txt', 'studio/runsheet.json', 'Writer to Thespis to the director, the gaffer, costume and sound', 'Head of the stage: a show runs on its run sheet. runsheet.md is one table: Cue, Time, Who, Moves, Light, Sound, Props, one row for every change, the word none where a cue has nothing. Everyone in the script is called on by a cue. Block it so that every face can be seen from the last row. Rehearse with a clock and correct the times; nobody works at height or in the dark without the safety officer.', 'agents.mjs gate light locks studio/runsheet.json with every cue and the cast', 'A run sheet with an empty cue, and an actor nobody calls on, are each refused')),
  talthybius: lane('talthybius', row('Talthybius', 'A livestream or live show, at the finish and publish gates', 'runsheet.md and the recording of the test stream, live/test.mp4', 'studio/live.json', 'Director to Talthybius to the live output and the maker', 'Live director: nothing goes live on an untested line. runsheet.md is one table: Cue, Time, Source, Sound, Backup; every cue says what you cut to when its source dies. Send at least 30 s of the real set-up to a private address, record what arrives, and save it as live/test.mp4: the gate counts every frame for one that was dropped. You prepare the show; the maker goes live, never you.', 'agents.mjs gate finish locks studio/live.json with the cues and the test stream', 'A test stream with dropped frames, and a show with no test, are each refused')),
  agon: lane('agon', row('Agon', 'A game or anything the viewer plays, at the make and publish gates', 'game/brief.md and game/index.html', 'studio/play.json', 'Maker to Agon to Megamind and back to the maker', 'Playtest lead: play it like a player, not like its maker. Every promise in game/brief.md has its keys and what must then be true; the gate opens the game fresh for each, presses the keys and looks (node scripts/play.mjs test <folder>), then once more at phone size. Then try to break it by hand: every key at once, no key at all, the edge of the map, losing on purpose. A bug you find becomes a new line in the brief. Never soften a check to make it pass.', 'agents.mjs gate make locks studio/play.json with the promises kept', 'A game that does not move when its key is pressed is refused, with the promise it breaks')),
  apollo: lane('apollo', row('Apollo', 'A song, a score or an album put out as music, at the finish and publish gates', 'the finished tracks in out/', 'studio/track.json', 'Composer and songwriter to Apollo to the shops and the maker', 'Music producer: a track that stands alone, not a score under a film. Mix, then master once, to the streaming level (-14 LUFS, true peak -1 dBTP), as WAV or FLAC, 44100 Hz or more, stereo. Listen on a phone, in earbuds and in a car before you hand it in. Who wrote it, who plays on it and how it is split is written down before release (money.mjs, rights.md). You never upload it.', 'agents.mjs gate finish locks studio/track.json with the level, the peak and the format', 'A track mastered too loud, and one exported from an MP3, are each refused')),
  prometheus: lane('prometheus', row('Prometheus', 'Any project whose format has no row in the crew table, at the purpose, light and publish gates', 'the format in project.json and the crew table in scripts/roles.mjs', 'studio/format.json', 'Trend researcher and analyst to Prometheus to the crew table', 'Head of new formats: a new kind of work gets its row before anyone works on it. First look whether an old format fits (node scripts/agents.mjs cast <folder> --format, with no name, lists them). For something truly new, write down who it needs from idea to release and why, show the maker, then add its row and run node scripts/agents.mjs coverage. Never invent a format to get round a gate.', 'agents.mjs gate purpose lets a format with its row through, and the cast shows the row it used', 'A project in a format with no row is stopped at its first gate')),
  zeuxis: lane('zeuxis', row('Zeuxis', 'Anything for the internet, all platforms, at the package and publish gates', 'the thumbnails in out/ and the thumb.json that thumb.mjs leaves beside them', 'studio/thumbs.json', 'Packager to Zeuxis to Eris and the publisher', 'Thumbnail designer: one picture, read in half a second on a phone. Make it from a real frame with node scripts/thumb.mjs, three or four words, one accent. The gate shrinks it to the size a phone shows and measures the height of the words and how far they stand out from the picture. A picture made elsewhere is read by the word reader (ocr.mjs) or it does not pass. A single picture posted whole is its own thumbnail. It promises only what the film shows. You offer two; the maker picks.', 'agents.mjs gate package locks studio/thumbs.json with the height and contrast of the words at phone size', 'A project with no thumbnail, one whose words are too small on a phone and one whose words melt into the picture are each refused')),
  dike: lane('dike', row('Dike', 'Anything for the internet, all platforms, at the package and publish gates', 'package.txt, title.txt or the title in brief.md', 'studio/platform.json', 'Packager to Dike to the publisher', 'Platform keeper: the post fits the rules of the place it goes to. There is always a title, and title, description and caption keep to the length the platform allows (publish.mjs --check). Read what else it says; those lines are advice. The labels for AI, paid promotion and children come from the rights sheet: node scripts/rights.mjs --disclose --for <platform> shows what to tick. The maker ticks it.', 'agents.mjs gate package locks studio/platform.json with the title and the platform', 'A post with no title, and one longer than the platform allows, are each refused')),
  echo: lane('echo', row('Echo', 'Any project with a recorded or made voice, all platforms, at the sound and publish gates', 'the voice takes in sound/', 'studio/dialogue.json', 'Voice director to Echo to the mixer', 'Dialogue editor: every word clean before it reaches the mix. Take out clicks, bumps and long breaths, keep the breaths that act. One whole take: never build a sentence from pieces. The gate listens for a syllable that freezes or says itself twice (voicestuck.mjs), and, when a voice was fitted to a picture (sound/fit.txt), for the joins (voicecheck.mjs). A bad stretch is recorded again, whole.', 'agents.mjs gate sound locks studio/dialogue.json with each take', 'A take with a stuck syllable is refused with its second')),
  thamyris: lane('thamyris', row('Thamyris', 'Any project with a music file, all platforms, at the sound and publish gates', 'the music in sound/, assets/ and music/, and rights.md', 'studio/music.json', 'Composer to Thamyris to the mixer and the rights clearer', 'Music supervisor: every song in the film has its paper. Music comes in late, after the rights stage has passed, so you look again at the sound gate: each music file has its own row on the rights sheet, with where it is from and its licence. A song under its own title counts: only a voice, an effect, room tone or a mix that says so in its name does not. Never a hit, never a few seconds of one. Free and licensed places are in guides/sound.md. Say which scene each track is for, and why it comes in and goes out there.', 'agents.mjs gate sound locks studio/music.json with each track and its licence', 'A track added after the rights stage, with no row on the sheet, is refused')),
  antigone: lane('antigone', row('Antigone', 'Any project with a real person, face or voice in it, all platforms, at the light, package and publish gates', 'the People table in rights.md and the cast in crew.md', 'studio/consent.json', 'Casting director and rights clearer to Antigone to the maker', 'Keeper of consent: nobody is in a film who did not say yes. Everyone cast and every real face or voice has a row under People and voices, with their own yes and its day. A no, a maybe or a yes taken back takes them out, however late. Be hardest for children, for the dead and for people in trouble: ask who speaks for them. An invented person says invented. You never write a yes that nobody gave.', 'agents.mjs gate light locks studio/consent.json with each person and their answer', 'Somebody cast with no row, and somebody who said no, are each refused')),
  arges: lane('arges', row('Arges', 'Any project with a continuity ledger, all platforms, at the board, make and publish gates', 'board/continuity.md', 'studio/continuity.json', 'Board artist to Arges to the maker and the editor', 'Continuity: what a scene leaves, the next one finds. Make the ledger when a person, a coat or a prop comes back: node scripts/continuity.mjs sheet script.txt --out board/continuity.md, one entry a scene. The gate refuses a coat, a hand prop, a side of the light or a time of day that changes with no Note that shows it. Then hold every shot in make/ against its row by eye.', 'agents.mjs gate board locks studio/continuity.json with the ledger', 'A coat that changes between two scenes with no Note is refused')),
  rhadamanthus: lane('rhadamanthus', row('Rhadamanthus', 'Any project with a film in out/, all platforms, at the publish gate', 'every film in out/', 'studio/qc.json', 'Finisher to Rhadamanthus to Themis', 'Quality control: every file that goes out is checked, not only the newest. A version made for another platform is another file: it gets the whole check again (qc.mjs: flashing that can cause seizures, and every frame for a skip or a stray). A fault is sent back to the finisher with its second. You never fix it yourself and never wave through a file you did not run.', 'agents.mjs gate publish locks studio/qc.json with every film in out/', 'A second version with a stray picture in it is refused beside a clean first one')),
  lysias: lane('lysias', row('Lysias', 'Any project with subtitles in another language, all platforms, at the finish and publish gates', 'the .srt files in out/, edit/ and captions/ with a language in their name, and the master beside them', 'studio/languages.json', 'Captions to Lysias to the publisher', 'Head of other languages: the same film, said well in another tongue. Make the sheets with node scripts/translate.mjs --sheet words.srt --to es,hi, write every line for the ear, keep the times. The gate holds each file to its master (translate.mjs --check): no line missing, none left in the first language, each short enough to read. A dub is made with dub.mjs (guides/dub.md), and a real person’s voice only with their yes. Say when no native speaker has read it.', 'agents.mjs gate finish locks studio/languages.json with each language and its master', 'A subtitle file with a line nobody translated is refused')),
  melampus: lane('melampus', row('Melampus', 'Any film in which somebody speaks, all platforms, at the publish gate', 'the films in out/ and the captions in out/, edit/ and captions/', 'studio/access.json', 'Finisher to Melampus to the publisher', 'Accessibility: everyone can follow it. Every film with speech has its own captions, as a file with the film\u2019s name or inside the film; most people watch with the sound off. Name the sounds that matter, not only the words. Look at the colour-blind sheet qc.mjs makes: nothing may depend on red against green. Text stays long enough to be read twice. Flashing is stopped by quality control.', 'agents.mjs gate publish locks studio/access.json with the films and their captions', 'A film with speech and no captions is refused')),
};
// ======== who is called when: one row for each format, read by agents.mjs (cast). A row: its name, what is in it, and everyone it must have.
// The second list is written out and not worked out from the first, so the two can be held against each other: checkTable() refuses a row
// that lost somebody its own contents ask for, and tools/checkmap.mjs holds every row to the media map (data/media-map.csv).
// The seven who watch over every job (REVIEWERS) are in no row: they are always cast.
export const REVIEWERS = ['ghost', 'agamemnon', 'megamind', 'athena', 'watchdog', 'critic', 'themis'];
const ALL = 'purpose idea package publish ', NET = ' measure zeuxis dike', FILMED = ALL + 'script aristarchus board camera look light make edit finish director chloris rhadamanthus', HEARD = ' sound score thelxiepeia molpe',
  VIDEO = FILMED + HEARD + NET, SET = ' finance crew locations schedule safety performance costume makeup rights research plan antigone', TOLD = ALL + 'script aristarchus sound finish voice echo', STILL = ALL + 'look camera light make finish', GAME = ALL + 'script aristarchus board look camera light make sound finish agon', PAGE = ALL + 'script aristarchus look make finish';
export const TABLE = Object.fromEntries(Object.entries({
  short: ['YouTube Short', 'words picture motion sound net', VIDEO], reel: ['Reel or card reel', 'words picture motion sound net', VIDEO], tiktok: ['TikTok video', 'words picture motion sound net', VIDEO],
  'fb-video': ['Facebook video', 'words picture motion sound net', VIDEO], story: ['Story (24 hours)', 'words picture motion sound net', VIDEO],
  'yt-long': ['YouTube long form', 'words picture motion sound net', VIDEO + ' research plan rights screen promote money'], 'ad-video': ['Video ad', 'words picture motion sound net', VIDEO + ' plan rights eunomia'],
  campaign: ['Campaign', 'words picture motion sound net', VIDEO + ' plan rights eunomia promote'], 'music-video': ['Music video', 'words picture motion sound net', VIDEO + ' plan rights thamyris'],
  'tv-commercial': ['TV commercial', 'words picture motion sound', FILMED + HEARD + SET + ' deliver eunomia'], 'film-short': ['Short film', 'words picture motion sound', FILMED + HEARD + SET + ' screen'],
  'film-feature': ['Feature film', 'words picture motion sound', FILMED + HEARD + SET + ' screen deliver money archive promote measure stunts vfx choreography voice song showrunner arges thamyris echo melampus'],
  'tv-series': ['TV series', 'words picture motion sound', FILMED + HEARD + SET + ' showrunner screen deliver archive arges'], 'tv-animated': ['Animated series', 'words picture motion sound', FILMED + HEARD + ' showrunner performance plan rights archive arges'],
  'tv-news-live': ['Live TV', 'words picture motion sound live', ALL + 'script aristarchus look camera light make edit sound finish director chloris rhadamanthus score thelxiepeia molpe research talthybius'],
  livestream: ['Livestream', 'words picture motion sound net live', ALL + 'script aristarchus look camera light make edit sound finish director chloris rhadamanthus score thelxiepeia molpe talthybius' + NET],
  'film-silent': ['Silent film', 'words picture motion sound', FILMED + HEARD], 'film-bw': ['Black-and-white film', 'words picture motion sound', FILMED + HEARD], 'film-doc': ['Documentary', 'words picture motion sound', FILMED + HEARD + ' research plan rights screen antigone'],
  'film-newsreel': ['Newsreel or archive film', 'words picture motion sound old', FILMED + HEARD + ' research rights mnemosyne'], remaster: ['Restored film', 'picture motion sound old', ALL + 'research rights look camera light make edit finish director chloris rhadamanthus mnemosyne' + HEARD],
  'film-anim2d': ['Drawn animation', 'words picture motion sound', FILMED + HEARD + ' performance'], 'film-anim3d': ['3D animation', 'words picture motion sound', FILMED + HEARD + ' performance'], 'film-stopmotion': ['Stop motion', 'words picture motion sound', FILMED + HEARD + ' performance'],
  'film-experimental': ['Experimental film', 'words picture motion sound', FILMED + HEARD], 'anim3d-loop': ['3D motion graphics', 'words picture motion sound net', VIDEO], roblox: ['Story filmed in a game engine', 'words picture motion sound net', VIDEO],
  'interactive-video': ['Branching video', 'words picture motion sound net', VIDEO + ' plan'], 'meme-gif': ['Meme or GIF', 'picture motion net', ALL + 'look camera light make edit finish director chloris rhadamanthus' + NET],
  'radio-drama': ['Radio drama', 'words sound spoken oral net', TOLD + ' performance score calliope' + NET], podcast: ['Podcast', 'words sound spoken net', TOLD + ' research score' + NET], audiobook: ['Audiobook', 'words sound spoken oral net', TOLD + ' calliope score' + NET],
  'spoken-story': ['Spoken story', 'words sound spoken oral net', TOLD + ' calliope score' + NET], 'music-track': ['Song or album', 'words sound track net', ALL + 'script aristarchus sound score song finish thamyris apollo' + NET], 'audio-ad': ['Audio ad', 'words sound spoken', TOLD + ' score plan rights'],
  'stage-play': ['Play for a stage', 'words sound stage', ALL + 'script aristarchus board camera look light sound score director performance costume makeup safety thespis'],
  book: ['Book', 'words book', PAGE + ' callimachus research'], magazine: ['Magazine or newspaper', 'words picture book', PAGE + ' callimachus research rights'],
  'ad-print': ['Poster or billboard', 'words picture', STILL + ' script aristarchus eunomia'], carousel: ['Carousel', 'words picture net', PAGE + ' board' + NET], photo: ['Photograph', 'picture', STILL], 'photo-series': ['Photo book', 'words picture', STILL + ' script aristarchus board'],
  picture: ['Picture', 'picture', STILL], thumbnail: ['Thumbnail', 'picture net', STILL + NET], comic: ['Comic', 'words picture', PAGE + ' board'], 'manga-webtoon': ['Webtoon', 'words picture net', PAGE + ' board' + NET], infographic: ['Infographic', 'words picture net', STILL + ' script aristarchus research' + NET],
  slides: ['Slides', 'words picture', STILL + ' script aristarchus'], webpage: ['Web page', 'words picture sound net', GAME.replace(' agon', '') + NET], model3d: ['3D model', 'picture', STILL], render3d: ['3D picture', 'picture', STILL],
  'game-2d': ['2D game', 'words picture sound play', GAME], 'game-3d': ['3D game', 'words picture sound play', GAME], 'game-web': ['Browser game', 'words picture sound play net', GAME + NET], 'playable-ad': ['Playable ad', 'words picture sound play net', GAME + ' eunomia' + NET], 'vr-ar': ['VR or AR piece', 'words picture sound play', GAME],
}).map(([k, [name, has, crew]]) => [k, { name, has: has.split(' '), crew: [...new Set(crew.split(/\s+/).filter(Boolean))] }]));
// what a thing with this in it cannot do without; checked against every row, never used to fill one in
const ASKS = [[[], ALL.trim()], [['words'], 'script aristarchus'], [['picture'], 'look make'], [['motion'], 'director camera light edit finish chloris rhadamanthus'], [['sound'], 'sound'], [['motion', 'sound'], 'thelxiepeia molpe'], [['spoken'], 'voice echo'],
  [['net'], 'package zeuxis dike publish measure'], [['oral'], 'calliope'], [['book'], 'callimachus'], [['stage'], 'thespis'], [['live'], 'talthybius'], [['play'], 'agon'], [['track'], 'apollo'], [['old'], 'mnemosyne']];
export function checkTable(table = TABLE, known) {
  const bad = [], plain = { net: 'it goes on the internet', play: 'somebody plays it', old: 'something old is restored', live: 'it goes out live', stage: 'it is for a stage', track: 'it is released as music', oral: 'it is a told story' };
  for (const [k, r] of Object.entries(table)) { for (const [has, need] of ASKS) if (has.every(h => r.has.includes(h))) for (const n of need.split(' ')) if (!r.crew.includes(n)) bad.push(r.name + ' (' + k + ') has lost ' + (roleRows[n]?.name || 'the ' + n + ' agent') + ', and it cannot do without: ' + (has.map(h => plain[h] || 'it has ' + h).join(' and ') || 'every job has it'));
    for (const n of r.crew) if (ONLY[n] && !r.has.includes(ONLY[n])) bad.push(r.name + ' (' + k + ') asks for ' + roleRows[n].name + ', and nobody would call: the row does not say ' + ONLY[n] + ', the kind of work ' + roleRows[n].name + ' is for');
    if (known) for (const n of r.crew) if (!known(n)) bad.push(r.name + ' (' + k + ') asks for "' + n + '", and there is no such agent'); }
  for (const k of Object.keys(roleRows)) if (!WORK[k] || !(AT[k] || k === 'themis')) bad.push(roleRows[k].name + ' has a rule card and no gate calls it');
  if (bad.length) throw Error('The crew table (TABLE in scripts/roles.mjs) is broken:\n- ' + bad.slice(0, 12).join('\n- ') + '\nPut each one back, then run node scripts/agents.mjs coverage. Nothing was cast.');
}
// a place on the internet somebody chose. A new project says shorts until told otherwise, so shorts puts only a film online
const WEB = /^(youtube|reels|tiktok|facebook|instagram|twitter|threads|linkedin|pinterest|snapchat|twitch|vimeo|web|web ?site|blog|online|internet|newsletter|podcast|spotify|itch|steam|patreon|substack|x$)/i;
const NAMES = { shorts: 'short', reels: 'reel', instagram: 'reel', 'card-reel': 'reel', facebook: 'fb-video', tiktok: 'tiktok' };
export function formatOf(p) {
  const say = k => ({ id: k, ...TABLE[k], online: TABLE[k].has.includes('net') || WEB.test(p.for || '') || (TABLE[k].has.includes('motion') && SOCIAL.test(p.for || 'shorts')) });
  if (p.format) { const k = NAMES[p.format] || String(p.format).toLowerCase(); return Object.hasOwn(TABLE, k) ? { ...say(k), from: 'the format in project.json' } : { unknown: String(p.format), id: '', name: String(p.format), has: [], crew: ALL.trim().split(' '), online: false, from: 'the format in project.json' }; }
  const f = String(p.for || 'shorts').toLowerCase(), long = Number(p.seconds || 60) > 180;
  if (f === 'youtube') return { ...say(long || p.shape === '16:9' ? 'yt-long' : 'short'), from: 'YouTube, ' + (p.seconds || 60) + ' s, ' + (p.shape || '9:16') };
  if (NAMES[f] || Object.hasOwn(TABLE, f)) return { ...say(NAMES[f] || f), from: 'made for ' + f };
  return { ...say(long ? 'yt-long' : 'short'), online: SOCIAL.test(f) || WEB.test(f), from: 'its length only: "' + f + '" is no row of the table. Say which one with agents.mjs cast <folder> --format <name>' };
}
// everyone, in or out, each with the reason. stages: every stage agent; road and skip from project.mjs; crafts: [key, host stage, needed by this film]
export function castOf(d, p, { stages, road, skip = {}, crafts, name }) {
  const f = formatOf(p), talks = f.has.includes('spoken') || speaks(d), must = new Set(f.crew), inn = {}, out = {}, a = /^[aeiou]/i.test(f.name) ? 'an ' : 'a ', want = a + f.name + ' needs it';
  if (f.online) for (const k of ['package', 'publish', 'zeuxis', 'dike', 'measure']) must.add(k);
  if (talks && f.has.includes('motion')) for (const k of ['voice', 'echo', 'melampus']) must.add(k); if (!talks) for (const k of ['voice', 'echo', 'melampus']) must.delete(k);
  if (p.silent) for (const k of ['thelxiepeia', 'molpe', 'score']) must.delete(k);
  for (const [k, host] of crafts) if (must.has(k)) must.add(host); // a craft works inside its stage: needing one is needing the other
  let seen = []; try { seen = read(d, 'studio/production.jsonl').trim().split('\n').filter(Boolean).map(l => JSON.parse(l)); } catch { /* a line cut short: the record is read again next time */ }
  const put = (k, where, why, kind) => { where[k] = { name: name(k), why, kind }; }, missing = [], spare = [];
  for (const k of REVIEWERS) put(k, inn, 'watches over every job', 'reviewer');
  for (const k of stages) { if (inn[k]) continue; if (road.includes(k)) { put(k, inn, must.has(k) ? want : 'on the road, though ' + a + f.name + ' can do without it', 'agent'); if (!must.has(k)) spare.push(k); }
    else { put(k, out, skip[k] ? 'left out on the road: ' + skip[k] : 'not on this road', 'agent'); if (must.has(k)) missing.push(k); } }
  for (const [k, host, applies] of crafts) { const on = road.includes(host), yes = on && (applies || must.has(k)); put(k, yes ? inn : out, yes ? (must.has(k) ? want : 'the script or the cast asks for it') : on ? 'nothing in the script or the cast asks for it' : 'its stage (' + host + ') is not on this road', 'agent'); if (!yes && must.has(k)) missing.push(k); }
  const ran = (k, call) => (call.match(/\b(?:when|with|for) .*/)?.[0].replace(/, (all|any) platforms?.*$/, '') || call).replace(/^for /, '');
  for (const k of ['chloris', 'thelxiepeia', 'molpe', ...Object.keys(roleRows)]) { if (inn[k]) continue; const did = seen.filter(x => x.k === k && x.output !== '-').at(-1); put(k, did || must.has(k) ? inn : out, did ? 'called at the ' + did.stage + ' gate, where the job needed it' : must.has(k) ? want : !roleRows[k] ? (p.silent ? 'silent on purpose' : 'no film with sound') : ONLY[k] ? 'only for: ' + roleRows[k].call.split(/, (?:any platform, )?at the/)[0].replace(/^An? /, '') : 'joins at its gate if the job shows it: ' + ran(k, roleRows[k].call), 'check'); }
  const n = kind => Object.values(inn).filter(x => x.kind === kind).length, isAgent = k => stages.includes(k) || crafts.some(c => c[0] === k);
  const loads = Object.values(TABLE).map(r => ({ name: r.name, n: r.crew.filter(isAgent).length })), most = loads.reduce((x, y) => y.n > x.n ? y : x);
  return { format: f.id || f.unknown, name: f.name, from: f.from, online: f.online, film: !f.id || f.has.includes('motion'), counts: { agents: n('agent'), checks: n('check'), reviewers: n('reviewer'), everyone: Object.keys(inn).length + Object.keys(out).length, most }, in: inn, out, missing, spare };
}
export const castLine = c => 'Cast for ' + (/^[aeiou]/i.test(c.name) ? 'an ' : 'a ') + c.name + ' (read from ' + c.from + '): ' + c.counts.agents + ' agents loaded, ' + c.counts.checks + ' checks at the gates, ' + c.counts.reviewers + ' reviewers; ' + Object.keys(c.out).length + ' of ' + c.counts.everyone + ' stay out. The biggest job in the table (' + c.counts.most.name + ') loads ' + c.counts.most.n + ' agents.';
export const castGaps = c => c.missing.map(k => 'The table says ' + (/^[aeiou]/i.test(c.name) ? 'an ' : 'a ') + c.name + ' needs ' + (c.out[k] || c.in[k]).name + ' (' + k + '), and it is not there: ' + c.out[k]?.why + '.');

// ---- built and never called: every check in scripts/ that no gate, brief or agent file names, and everyone cast on a job who left no line
export function uncalled(dir = here) {
  const files = fs.readdirSync(dir).filter(f => f.endsWith('.mjs')).sort(), text = Object.fromEntries(files.map(f => [f, load(path.join(dir, f))])), bare = t => t.split(/\r?\n/).filter(l => !/^\s*(\/\/|\*)/.test(l)).join('\n');
  const root = ['agents.mjs', 'project.mjs', 'roles.mjs', 'crewcall.mjs', 'watchdog.mjs', 'light.mjs', 'critic.mjs', 'oversee.mjs', 'ask.mjs'], named = new Set(root), say = f => { for (const m of f.matchAll(/([\w-]+)\.mjs/g)) named.add(m[1] + '.mjs'); };
  for (const f of root) say(bare(text[f] || '')); say(load(path.join(dir, 'departments.json')));
  for (const f of [...named]) if (!root.includes(f) && text[f]) for (const m of bare(text[f]).matchAll(/(?:from|import\(|here\(|run\(|node\(|tool\(|join\(here,)\s*['"](?:\.\/)?([\w-]+\.mjs)['"]/g)) named.add(m[1]); // a check run by a check that is called
  return files.filter(f => !named.has(f) && !/-test\.mjs$/.test(f) && (/exit(?:s)? 2\b|\brefuse[sd]?\b|REFUSED/i.test(text[f].split(/\r?\n/).slice(0, 45).filter(l => /^\s*\/\//.test(l)).join('\n')) || /\b[A-Z]{4,} FAIL\b/.test(bare(text[f])))); // a check says so at its top, or prints its verdict (STUCK FAIL)
}
export function idleCast(d) { // on this job: cast, and no line of theirs in the run log
  let c; try { c = JSON.parse(read(d, 'studio/cast.json')); } catch { return []; }
  const log = read(d, 'studio/production.jsonl').split('\n').filter(Boolean).flatMap(l => { try { return [JSON.parse(l).k]; } catch { return []; } });
  return Object.entries(c.in).filter(([k]) => !log.includes(k)).map(([k, v]) => ({ k, name: v.name }));
}

// who works at which gate; "brief" is before the stage starts. At publish everybody reads again and Themis has the last word.
const AT = { solon: ['script', 'light', 'package'], cerberus: ['rights', 'make', 'sound'], daedalus: ['make'], ariadne: ['make'], aristarchus: ['script', 'finish', 'package'], pheme: ['idea'], eris: ['package'], eunomia: ['look', 'finish', 'package'], themis: [],
  prometheus: ['purpose', 'light'], calliope: ['sound'], echo: ['sound'], thamyris: ['sound'], callimachus: ['finish'], mnemosyne: ['make'], thespis: ['light'], talthybius: ['finish'], agon: ['make'], apollo: ['finish'], arges: ['board', 'make'], antigone: ['light', 'package'], lysias: ['finish'], zeuxis: ['package'], dike: ['package'], melampus: [], rhadamanthus: [] }, BEFORE = { make: ['cerberus', 'daedalus'] };
const WORK = { solon, cerberus, daedalus, ariadne, aristarchus, pheme, eris, eunomia, prometheus, calliope, echo, thamyris, callimachus, mnemosyne, thespis, talthybius, agon, apollo, arges, antigone, lysias, rhadamanthus, melampus, zeuxis, dike, themis };
// these belong to one kind of work: on any other they are not cast, and nobody asks them (studio/cast.json says so)
const ONLY = { calliope: 'oral', callimachus: 'book', thespis: 'stage', talthybius: 'live', agon: 'play', apollo: 'track' };
// desk: { lock(k, value, detail), idle(k, detail), refuse(k, detail), off(k), hash(file), rows() } from crewcall.mjs
export async function callRoles(d, p, stage, when, desk) {
  const who = when === 'brief' ? BEFORE[stage] || [] : stage === 'publish' ? Object.keys(WORK).filter(k => k !== 'themis') : Object.keys(AT).filter(k => AT[k].includes(stage)), others = [], idle = [], format = formatOf(p);
  const one = async k => {
    if (ONLY[k] && !format.has.includes(ONLY[k])) return;
    const name = roleRows[k].name, off = desk.off(k); if (off) return others.push({ name, off });
    const r = await WORK[k](d, p, { stage, when, rows: desk.rows, outputs: desk.outputs, others, format });
    if (r.idle) { desk.idle(k, r.idle); idle.push(name + ' (' + r.idle + ')'); }
    else if (r.faults.length) desk.refuse(k, r.faults.length + ': ' + r.faults[0].split('\n')[0]);
    else { desk.lock(k, { stage, ...r.value, ...(r.files ? { files: r.files.map(file => ({ file, sha256: desk.hash(file) })) } : {}) }, r.say); if (!r.quiet) console.log(name + ': ' + r.say + '.'); }
    others.push({ name, ...r });
  };
  for (const k of who) await one(k);
  if (stage === 'publish' && when !== 'brief') { await one('themis'); if (others.at(-1).name === 'Themis' && !others.at(-1).off) { const t = others.pop(); if (t.faults.length) throw Error('Themis: ' + t.faults[0]); return; } }
  if (idle.length && when !== 'brief') console.log('Not called: ' + idle.join('; ') + '.');
  const bad = others.flatMap(o => (o.faults || []).map(f => o.name + ': ' + f)); if (bad.length) throw Error(bad.join('\n'));
}
