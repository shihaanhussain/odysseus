// The crew called only when a job needs it: Solon (legal), Cerberus (licences and secrets), Daedalus (model versions), Ariadne (cut-outs),
// Aristarchus (proofreading), Pheme (trends), Eris (packaging tests), Eunomia (client and brand), Themis (release). No command of its own: agents.mjs calls it at every gate and at the make brief, through
// callCrew in studio.mjs. Each role reads the project, runs the check the skill already has, and gives back one of three answers:
//   { idle: why }                    this job does not need it: "not called: why" in studio/run.log
//   { faults: [...] }                refused, in plain words with the next step
//   { value, say }                   locked in the role's own file under studio/
// Off for one project: "<role>": {"off": "why"} in project.json, the maker's word, logged at every use.
import fs from 'node:fs';
import path from 'node:path';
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
let WORDS;
function words() {
  if (WORDS) return WORDS;
  WORDS = new Map();
  const add = t => { for (const w of t.toLowerCase().match(/[a-z]+/g) || []) WORDS.set(w, (WORDS.get(w) || 0) + 1); };
  for (const sub of ['guides', 'parts']) for (const f of walk(skill, sub, n => /\.md$/.test(n))) add(read(skill, f));
  for (const f of ['departments.json', 'crew.json']) add(load(path.join(here, f)));
  return WORDS;
}
const stem = w => [w, ...[/'s$/, /s$/, /es$/, /ed$/, /ing$/, /ly$/, /er$/, /ers$/, /d$/, /r$/, /ness$/, /ful$/, /less$/, /est$/, /able$/].filter(x => x.test(w)).flatMap(x => { const b = w.replace(x, ''); return [b, b + 'e', b.replace(/(.)\1$/, '$1'), b.replace(/i$/, 'y')]; })];
const isWord = w => stem(w.toLowerCase()).some(x => x.length > 1 && words().has(x));

// ---- Solon: legal counsel
const ACCUSE = /\b(stole|steals?|stealing|stolen|embezzl\w+|defraud\w*|fraud\w*|scam\w*|swindl\w+|con (?:man|artist)|lied|liars?|brib\w+|corrupt\w*|crooks?|criminals?|murder\w*|rap(?:ed|ist)|molest\w+|assault\w*|abus(?:ed|es|er|ing)|launder(?:ed|s|ing)|plagiari[sz]\w+|cheat(?:s|ed|er)|covered up|sex offender|paedophile|pedophile|terrorist|blackmail\w*|extort\w*)\b/i;
const PLAIN = new Set('I Monday Tuesday Wednesday Thursday Friday Saturday Sunday January February March April May June July August September October November December God Mr Mrs Ms Dr'.split(' '));
function namesIn(sentence, title) { // capitalised words inside a sentence; the first word, and any word of a title, only when it is not plain English
  const s = sentence.replace(/^[^\p{L}\p{N}]+/u, ''), found = [];
  for (const m of s.matchAll(/\p{Lu}[\p{L}'\u2019-]*(?:\s+(?:(?:of|the|and|de|van|von)\s+)?\p{Lu}[\p{L}'\u2019-]*)*/gu)) {
    let w = m[0].split(/\s+/); const loud = x => x.length > 1 && x === x.toUpperCase();
    if (m.index === 0 && isWord(w[0])) w = w.slice(1);
    w = w.filter(x => !PLAIN.has(x) && !ACCUSE.test(x) && !((title || loud(x)) && isWord(x)));
    while (w.length && /^(of|the|and|de|van|von)$/.test(w[0])) w = w.slice(1);
    if (w.some(x => /^\p{Lu}/u.test(x))) found.push(w.join(' '));
  }
  return found;
}
function claims(d) {
  const at = [], say = (f, l, title) => { for (const q of l.split(/(?<=[.!?])["\u201d']?\s+/)) if (ACCUSE.test(q)) { const name = namesIn(q, title)[0]; if (name) at.push({ where: f, quote: q.trim(), name }); } };
  for (const f of ['script.txt', 'package.txt', 'out/package.txt']) for (const l of read(d, f).split(/\r?\n/)) if (!/^\s*(#|SHOT:|LIGHT:|SFX:|MUSIC:|WHO:)/i.test(l)) {
    const t = l.replace(/^\s*[A-Z][A-Z ]{1,14}:\s*/, ''), big = t.split(/\s+/).filter(x => x.length > 3);
    say(f, t, big.length > 1 && big.filter(x => /^\p{Lu}/u.test(x)).length / big.length > 0.6);
  }
  for (const k of ['Three titles', 'Title', 'The promise']) say('brief.md', field(read(d, 'brief.md'), k), k !== 'The promise');
  return at;
}
async function solon(d, p, { stage }) {
  const { peopleIn, readAnswer } = await import('./lora.mjs'); // here, not at the top: it brings the plain-error handler with it, which would hide a test's own error
  const faults = [], facts = tables(read(d, 'facts.md')).map(r => ({ claim: Object.entries(r).find(([h]) => /claim|fact/.test(h))?.[1] || '', kind: Object.entries(r).find(([h]) => /kind|type|primary/.test(h))?.[1] || '',
    old: /\bBC\b|\b1[0-8]\d\d\b|\b19[0-2]\d\b/.test(Object.entries(r).filter(([h]) => /claim|fact|note/.test(h)).map(x => x[1]).join(' ')), sources: Object.entries(r).filter(([h, v]) => /source|ref|link|cite/.test(h) && v && v !== '-').map(x => x[1]) }));
  const invented = peopleIn(read(d, 'rights.md')).filter(r => r.name && readAnswer(r.answer, r.name) === 'invented').flatMap(r => r.name.toLowerCase().split(/\s+/));
  const said = claims(d).filter(c => !c.name.toLowerCase().split(/\s+/).some(w => w.length > 2 && invented.includes(w)));
  for (const c of said) {
    const parts = c.name.toLowerCase().split(/\s+/).filter(w => w.length > 2), row = facts.find(f => parts.some(w => f.claim.toLowerCase().includes(w)) && ACCUSE.test(f.claim) && (/primary/i.test(f.kind) || f.old) && f.sources.length);
    if (row) c.proof = row.claim + ' (' + row.sources[0] + ')';
    else faults.push(c.where + ' says "' + c.quote + '": that accuses ' + c.name + ' of something a court may be asked about, and facts.md has no row that proves it with a primary source. Add that row with the record itself (a court file, an official finding; Kind: primary), say only what the record shows, or cut the line (guides/research.md, "Living people"). For somebody long dead a sourced row with the year is enough. An invented character needs one row under People and voices in rights.md: Consent: invented.');
  }
  const later = stage !== 'script', deal = /^## Deal:/m.test(read(d, 'money.md')), used = later ? assets(d).filter(r => !own(r)) : [];
  if (deal) { const r = node('money.mjs', ['--deal', d]); if (r.status) faults.push('money.md: a deal is not written down in full, so nobody can hold the other side to it. Read what is missing with node scripts/money.mjs --deal <folder>, then ask the maker for it:\n' + linesOf(r).filter(l => /^\s*(-|FIX)/.test(l)).slice(0, 6).join('\n')); }
  if (used.length) { const r = node('rights.mjs', ['--check', path.join(d, 'rights.md'), '--money', p.money ? 'yes' : 'no']);
    if (r.status) faults.push(...linesOf(r).filter(l => /^\s+FIX/.test(l)).map(l => 'rights.md: ' + l.replace(/^\s+FIX\s+/, '')), ...(linesOf(r).some(l => /^\s+FIX/.test(l)) ? [] : ['rights.md could not be read: ' + linesOf(r)[0]])); }
  if (!faults.length && !said.length && !deal && !used.length) return { idle: 'nobody named is accused in the script or titles' + (later ? ', nothing borrowed, bought or AI-made is on the rights sheet,' : '') + ' and no deal is on file' };
  return { faults, value: { claims: said, rights: used.map(r => r.asset + ': ' + r.licence), deal, by: ['rights.mjs --check', 'money.mjs --deal'] },
    say: said.length + ' accusation' + (said.length === 1 ? '' : 's') + ' with a primary source, ' + used.length + ' borrowed or AI-made thing' + (used.length === 1 ? '' : 's') + ' cleared on the rights sheet' + (deal ? ', deals written in full' : '') + '. Not legal advice: a film that names someone in a bad light is still read by a lawyer before it goes out' };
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
  for (const r of assets(d)) if (!own(r)) at.push({ where: 'rights.md, ' + r.asset, text: r.asset + ' ' + r.source });
  for (const s of p.spend || []) if (s.tool) at.push({ where: 'project.json, spend', text: String(s.tool) });
  for (const f of walk(d, '', n => /local-run\.json$/.test(n))) { let r = {}; try { r = JSON.parse(read(d, f)); } catch { at.push({ where: f, text: '', unread: true }); } for (const m of r.models || []) at.push({ where: f + ', ' + m, text: String(m), file: true }); }
  return at;
}
const no = (text, i) => /\b(no|not|never|without|instead of|avoid)\W+(\w+\W+)?$/i.test(text.slice(0, i)); // "never Wav2Lip" names it without using it
function modelsUsed(d, p) {
  const L = licences(), used = [];
  for (const a of named(d, p)) { let text = a.text;
    for (const m of L) { const re = new RegExp('(?<![A-Za-z0-9])' + m.name.split(/[\s._-]+/).map(esc).join('[\\s._-]*') + '(?![A-Za-z0-9])', a.file || !/^[A-Z]+$/.test(m.name) ? 'i' : ''), hit = re.exec(text.replace(/_/g, ' '));
      if (hit) { if (!no(text, hit.index) && !used.some(u => u.name === m.name && u.where === a.where)) used.push({ ...m, where: a.where }); text = text.slice(0, hit.index) + ' '.repeat(hit[0].length) + text.slice(hit.index + hit[0].length); } } }
  return used;
}

// ---- Cerberus: licences, tools and secrets
const NC = /\bnc\b|non-?commercial|research (use )?only|personal use only/i;
async function cerberus(d, p) {
  const faults = [], earns = p.money !== false, at = named(d, p);
  if (at.some(a => !a.where.startsWith('brief') && a.text) && !licences().length) throw Error('Cerberus cannot read the model licences (guides/local-ai.md, "Licences"): that part of the skill is missing. Install the whole skill again; nothing was passed.');
  for (const a of at.filter(x => x.unread)) faults.push(a.where + ' cannot be read, so the models of that run are unknown. Run it again with local.mjs, or take its pictures out.');
  const models = modelsUsed(d, p), bad = models.filter(m => /^(no\b|not until)/i.test(m.verdict));
  const way = ' Use a model marked Yes in guides/local-ai.md ("Licences") and make those files again. A film that will never earn money: only the maker says so, "money": false in project.json.';
  if (earns) for (const m of bad) faults.push(m.name + ' (' + m.where + ') may not be used for work that can earn: its licence is "' + m.licence + '".' + way);
  for (const r of assets(d)) if (earns && NC.test(r.licence || '') && !models.some(m => m.where === 'rights.md, ' + r.asset)) faults.push(r.asset + ' (rights.md) is non-commercial ("' + r.licence + '"), and this film can earn.' + way.replace('a model marked Yes in guides/local-ai.md ("Licences") and make those files again', 'one with a licence that allows it (guides/rights.md)'));
  const { neverUse, scan } = await import('./vet.mjs'), { leaks } = await import('./upkeep.mjs');
  for (const a of at) for (const link of a.text.match(/github\.com\/[\w.-]+\/[\w.-]+/gi) || []) { const n = neverUse(link); if (n) faults.push(n.repo + ' (' + a.where + ') is on the never-use list: ' + n.why); }
  const tools = ['tools', 'skills', '.claude/skills'].flatMap(s => { try { return fs.readdirSync(path.join(d, s), { withFileTypes: true }).filter(e => e.isDirectory()).map(e => s + '/' + e.name); } catch { return []; } });
  for (const t of tools) { const high = [...new Set(scan(path.join(d, t)).found.filter(x => x.lvl === 'high').map(x => x.what))]; if (high.length) faults.push(t + ' holds ' + high.join('; ') + '. Do not run it. Read each line with node scripts/vet.mjs "' + path.join(d, t) + '", show the maker, or take the folder out.'); }
  const texts = walk(d, '', n => /\.(md|txt|json|jsonl|csv|ya?ml|env|log|srt|vtt|m?js|py|sh|ps1)$/i.test(n) || /^\.env/.test(n)), kept = [];
  for (const h of (await leaks(texts.map(f => path.join(d, f)))).hits) if (h.type === 'secret') kept.push(h);
  for (const h of kept.slice(0, 5)) { const [, f, n] = /^(.*):(\d+)$/.exec(h.at); faults.push(path.relative(d, f).split(path.sep).join('/') + ' line ' + n + ' holds ' + h.kind + ' (' + h.masked + '). Take it out of the project, and tell the maker to change it: a key that was in a file is no longer secret.'); }
  const checked = assets(d).filter(r => !own(r));
  // a model the licence table does not have (most paid, hosted ones): said, never passed off as cleared
  const unlisted = [...new Set(at.flatMap(a => FAMILIES.filter(f => versions(a.text, f).length && !models.some(m => versions(m.name, f).length))))];
  if (!faults.length && !models.length && !unlisted.length && !tools.length && !checked.length) return { idle: 'no model, borrowed file or downloaded tool in this project, and no key in its ' + texts.length + ' text files' };
  const ask = models.filter(m => !/^(yes|pictures yes)/i.test(m.verdict) && !bad.includes(m));
  return { faults, value: { unlisted, models: models.map(({ name, licence, verdict, where }) => ({ name, licence, verdict, where })), assets: checked.map(r => r.asset + ': ' + r.licence), tools, earns, texts: texts.length },
    say: [[models.length, 'model'], [checked.length, 'borrowed or made file'], [tools.length, 'tool folder']].filter(x => x[0]).map(([n, w]) => n + ' ' + w + (n === 1 ? '' : 's') + ' checked, none refused').concat(earns ? [] : ['the maker says this film never earns']).join('; ').replace(/$/, models.length + checked.length + tools.length || !earns ? '; ' : '') + 'no key in ' + texts.length + ' text files' + (ask.length ? '. For the maker to answer: ' + ask.map(m => m.name + ' (' + m.verdict + ')').join('; ') : '') + (unlisted.length ? '. Not in the licence table, so not cleared: ' + unlisted.join(', ') + '. Read the terms of the app it runs in and put them on the rights sheet' : '') };
}

// ---- Daedalus: model versions, this computer, the fallback
const FAMILIES = ['Seedance', 'Wan', 'Kling', 'Veo', 'Sora', 'GPT Image', 'Nano Banana', 'MiniMax H', 'LTX', 'HunyuanVideo', 'ACE Step', 'LatentSync', 'Hallo', 'Grok Imagine', 'Runway Gen', 'Midjourney', 'Hailuo', 'Pika', 'Luma Ray'];
const versions = (text, fam) => { const out = [];
  for (const m of text.matchAll(new RegExp('(?<![A-Za-z])' + fam.split(' ').join('[\\s._-]*') + '(?![A-Za-z])(?:[\\s._-]*v?(\\d{1,2}(?:\\.\\d{1,2})?)(?![\\d]|\\s*(?:[bpk]|fps|s)\\b))?', 'gi'))) {
    let v = m[1] === undefined ? null : Number(m[1]); if (v >= 10 && !m[1].includes('.')) v /= 10; // "wan22" is 2.2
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
async function ariadne(d) {
  const cuts = ['make', 'assets', 'cutouts'].flatMap(s => walk(d, s, n => /\.png$/i.test(n))).filter(f => clear(path.join(d, f)));
  if (!cuts.length) return { idle: 'no cut-out (a PNG with a clear background) in make/, assets/ or cutouts/' };
  for (const t of ['ffmpeg', 'ffprobe']) if (spawnSync(t, ['-version']).error) throw Error('Ariadne needs ' + t + ' to measure the edge of ' + cuts.length + ' cut-out(s), and it is not on this computer. Ask the maker to install ffmpeg (node scripts/doctor.mjs says how); nothing was passed.');
  const { halo } = await import('./cutout.mjs'), faults = [], done = [];
  for (const f of cuts) {
    const r = node('picturecheck.mjs', ['--fringe', path.join(d, f)]), l = linesOf(r).find(x => /^(FRINGE  |ok |skip )/.test(x)) || '';
    if (/fully opaque|no alpha/.test(l)) continue;
    const pc = l.match(/([\d.]+)% white edge/)?.[1], again = ' Cut it again from the original: node scripts/cutout.mjs <original> --matting, or pull the matte in 1 to 2 px (guides/clean.md), then look at it on dark and on light.';
    if (pc === undefined) { faults.push(f + ' could not be measured (' + (l.replace(/^skip\s+/, '') || linesOf(r)[0]) + '). Save it again as a plain PNG.'); continue; }
    if (r.status) faults.push(f + ' has a white rim (' + pc + '% of its edge).' + again);
    // the picture it was cut from, when it stands beside it or one folder up under the same name
    const base = path.basename(f).replace(/\.png$/i, ''), dir = path.dirname(path.join(d, f)), from = [dir, path.dirname(dir)].flatMap(x => ['png', 'jpg', 'jpeg', 'webp'].map(e => path.join(x, base + '.' + e))).find(x => x !== path.join(d, f) && fs.existsSync(x));
    const old = from ? halo(path.join(d, f), from) : null;
    if (old !== null && old > 0.25) faults.push(f + ' keeps the old background on ' + Math.round(old * 100) + '% of its edge.' + again);
    done.push({ file: f, white: Number(pc), background: old === null ? 'not measured: the original is not beside it' : Math.round(old * 100) + '%' });
  }
  if (!faults.length && !done.length) return { idle: 'no cut-out: the PNGs in make/, assets/ and cutouts/ are filled to the edge' };
  return { faults, files: done.map(x => x.file), value: { cutouts: done, by: ['picturecheck.mjs --fringe', 'cutout.mjs check'] }, say: done.length + ' cut-out' + (done.length === 1 ? '' : 's') + ' with no rim: ' + done.map(x => x.file).slice(0, 6).join(', ') + '. Not judged: hair, holes and whether the cut follows the right shape; look at it' };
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
// sure enough to refuse: two letters swapped, a double letter lost or added, or three letters together that no word in the guides has.
// Anything else one slip from a known word may be a word the guides never use (bridle, kettle): shown to read, never refused.
let THREES; const threes = w => { const x = '^' + w + '$'; return Array.from({ length: x.length - 2 }, (_, i) => x.slice(i, i + 3)); };
const sure = (w, near) => { THREES ||= new Set([...words()].filter(x => x[1] > 2).flatMap(x => threes(x[0]))); const flat = x => x.replace(/(.)\1/g, '$1');
  return (w.length === near.length && [...w].sort().join('') === [...near].sort().join('')) || flat(w) === flat(near) || threes(w).some(x => !THREES.has(x)); };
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
    if (near && (w.length > 5 || sure(w, near))) (sure(w, near) ? out : look).push('"' + w + '" (' + near + (sure(w, near) ? ')' : '?)'));
  }
  return { out, look, english };
}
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
      if (/[._-](?!en\b)[a-z]{2}(-[a-z]+)?\.(srt|vtt|ass)$/i.test(f) && !/[._-](v\d|hd)\./i.test(f)) { gaps.push(f + ' looks like a translation: not held to the script'); continue; }
      let cues; try { cues = readCues(path.join(d, f)); } catch (e) { faults.push(f + ' cannot be read as captions (' + e.message + '). Make it again: node scripts/captions.mjs.'); continue; }
      if (!cues.length) { faults.push(f + ' holds no caption at all. Make it again: node scripts/captions.mjs.'); continue; }
      const clock = t => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0'), differ = script ? compareToScript(cues, script) : [], real = differ.filter(x => x.hard || slip(x.want, x.got));
      for (const x of real.slice(0, 8)) faults.push(f + ' at ' + clock(x.t) + ': "' + x.got + '" where the script says "' + x.want + '". Correct the caption (the script\u2019s spelling wins), build it again with node scripts/captions.mjs, and export.');
      if (!script) proof(f, cues.map(c => c.text).join('\n')); else done.push({ file: f, words: cues.reduce((n, c) => n + c.text.split(/\s+/).length, 0), otherWords: differ.length - real.length });
    }
  }
  if (!faults.length && !done.length) return { idle: stage === 'finish' ? 'no caption file in out/, edit/ or captions/' : 'no words to read yet at this stage' };
  return { faults, files: done.map(x => x.file).filter(f => !f.includes(',')), value: { read: done, gaps }, say: done.map(x => x.file + ' (' + x.words + ' words)').join(', ') + ' with no slip found' + (gaps.length ? '; ' + gaps.join('; ') : '') + '. Not seen: a right word in the wrong place, and words inside the pictures (the watchdog reads those, ocr.mjs)' };
}
// a caption word that is a slip of the script's word, not another word: close in letters and more than another ending
const slip = (want, got) => { const a = want.toLowerCase().replace(/[^\p{L}]/gu, ''), b = got.toLowerCase().replace(/[^\p{L}]/gu, ''); if (a.length < 4 || b.length < 3 || got === '(missing)' || sameWord(a, b)) return false;
  let i = 0; while (i < a.length && a[i] === b[i]) i++; if (i >= 4 && [a, b].every(x => /^(s|es|d|ed|ing|er|ly|)$/.test(x.slice(i)))) return false;
  return oneOff(b).has(a) || [...a].sort().join('') === [...b].sort().join(''); };

// ---- Pheme: the trend an idea rides
const SOCIAL = /^(shorts|youtube|reels|tiktok|facebook|instagram)/i;
function pheme(d, p, { stage }) {
  const t = field(read(d, 'brief.md'), 'Trend') || (read(d, 'ideas.txt').match(/^\s*Trend:\s*(.+)$/im) || [])[1]?.trim() || '', how = ' Look it up with node scripts/demand.mjs "<topic>" or scroll.mjs, then write in brief.md: **Trend:** <what is rising>, seen on <where>, <first day> to <last day>. Nothing to show for it: write (guess) in that line, or: none, evergreen.';
  if (!t && !SOCIAL.test(p.for || 'shorts')) return { idle: 'this video is not for a social platform, so it rides no trend' };
  const guess = !t || /\bguess/i.test(t), none = /^(none|no trend|evergreen)\b/i.test(t), days = t.match(/\d{4}-\d{2}-\d{2}/g) || [], faults = [];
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
function eris(d, p) {
  const sheet = read(d, 'packtest.md'), brief = read(d, 'brief.md'), thumbs = walk(d, 'out', n => /^(thumb|cover)[a-z]*[ ._-]+\w+\.(jpe?g|png|webp)$/i.test(n) && !/check/i.test(n)), faults = [];
  const winner = (sheet.replace(/\*\*/g, '').match(/^\s*Winner:\s*(.+)$/im) || [])[1]?.trim() || field(brief, 'Winner');
  const rows = tables(sheet).filter(r => r.variant).map(r => { const n = k => Number(String(r[k] || '').replace(/[,\s]/g, '')) || 0; return { variant: r.variant, shown: n('impressions'), clicks: n('clicks') }; });
  if (!sheet && !winner && thumbs.length < 2) return { idle: 'one title and one thumbnail: nothing to test against each other' };
  const how = ' Put the maker\u2019s own numbers in packtest.md: | Variant | Impressions | Clicks |, one row each, and a line "Source: <which dashboard, which days>". A choice by taste is not a winner: the maker makes it, and the line is "Pick: <variant>".';
  const rate = r => r.shown ? r.clicks / r.shown : 0, best = [...rows].sort((a, b) => rate(b) - rate(a)), pc = r => (100 * rate(r)).toFixed(1) + '%'; let sure = null;
  if (best.length > 1 && best.every(r => r.shown > 0)) { const [a, b] = best, all = (a.clicks + b.clicks) / (a.shown + b.shown), se = Math.sqrt(all * (1 - all) * (1 / a.shown + 1 / b.shown)); sure = se ? (rate(a) - rate(b)) / se : 0; }
  if (rows.some(r => r.clicks > r.shown)) faults.push('packtest.md has more clicks than impressions for ' + rows.find(r => r.clicks > r.shown).variant + '. Read the numbers again from the dashboard.');
  if (winner) {
    if (sure === null) faults.push('"' + winner + '" is called the winner and there are no numbers for two variants.' + how);
    else if (!/^\s*\**Source:?\**:?\s*\S/im.test(sheet)) faults.push('packtest.md does not say where its numbers come from.' + how);
    else if (!winner.toLowerCase().startsWith(best[0].variant.toLowerCase())) faults.push('"' + winner + '" is called the winner, but the numbers say ' + best[0].variant + ' (' + pc(best[0]) + ' of ' + best[0].shown + ', against ' + pc(best[1]) + '). Correct the Winner line.');
    else if (sure < 1.645 || best[0].clicks < 20) faults.push('"' + winner + '" leads by too little to call: ' + pc(best[0]) + ' of ' + best[0].shown + ' against ' + pc(best[1]) + ' of ' + best[1].shown + ' can still be luck. Let the test run longer, or take the Winner line out and let the maker pick.');
  }
  return { faults, value: { variants: rows, thumbs, winner: winner || null, lead: sure === null ? null : Number(sure.toFixed(2)) }, say: faults.length ? '' : winner ? best[0].variant + ' wins on the numbers: ' + pc(best[0]) + ' of ' + best[0].shown + ' against ' + pc(best[1]) + ' of ' + best[1].shown + ', more than luck (19 times in 20)' : Math.max(thumbs.length, rows.length) + ' variants and no winner named: the maker picks, and it is called a pick, not a winner' };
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
async function themis(d, p, { rows, others }) {
  const list = rows().map(r => ({ row: r.k, pass: r.state === 'done', note: r.note || (r.state === 'done' ? '' : 'its check says ' + r.state) }));
  for (const o of others) list.push(...(o.faults?.length ? o.faults.map(f => ({ row: o.name, pass: false, note: f })) : [{ row: o.name, pass: true, note: o.off ? 'off by the maker: ' + o.off : o.idle ? 'not called: ' + o.idle : o.say }]));
  const { createHash } = await import('node:crypto');
  let locks = []; try { locks = fs.readdirSync(path.join(d, 'studio')).filter(f => f.endsWith('.json')); } catch { /* none yet */ }
  for (const f of locks) { let good = false; try { const { digest, ...rest } = JSON.parse(read(d, 'studio/' + f)); good = digest === undefined || digest === createHash('sha256').update(JSON.stringify(rest)).digest('hex'); } catch { /* not good */ }
    list.push({ row: 'studio/' + f, pass: good, note: good ? 'as its role locked it' : 'changed by hand after it was locked. Take the file away and run that stage\u2019s gate again' }); }
  const bad = list.filter(r => !r.pass);
  return { plain: true, faults: bad.length ? ['not released, ' + bad.length + ' of ' + list.length + ' rows fail' + (bad.length === 1 ? 's' : '') + '.\n' + bad.map(r => '- ' + r.row + ': ' + r.note).join('\n') + '\nPut each one right, hand that stage in again, then run this gate again. A yes given earlier does not turn a failing row into a passing one.'] : [],
    value: { rows: list }, say: list.length + ' of ' + list.length + ' rows pass (' + list.map(r => r.row + (/by hand: |off by the maker/.test(r.note) ? ' [' + r.note + ']' : '')).join(', ') + ')' };
}

const row = (name, call, inputs, output, handoff, rule, pass, fault) => ({ name, call, inputs, output, handoff, card: rule, pass, fault, test: 'studio-test.mjs' });
const LANE = ' You are called only when the job needs you: studio/run.log says why you were or were not. The maker switches you off for one project with "KEY": {"off": "why"} in project.json, and back on by taking that line out.';
const lane = (k, r) => ({ ...r, card: r.card + LANE.replace('KEY', k) });
export const roleRows = {
  solon: lane('solon', row('Solon', 'Any project, all platforms, at the script, light (greenlight), package and publish gates, when somebody named is accused, something is borrowed, bought or AI-made, or a deal is on file', 'script.txt, the titles, facts.md, rights.md and money.md', 'studio/legal.json', 'Writer and rights clearer to Solon to the greenlight and the publisher',
    'Legal counsel: stop what can end in court before it is made or posted. Four things only: defamation (a named person or company accused of wrongdoing needs a primary source in facts.md, or the row that says the character is invented), contracts (money.mjs --deal), music and other claims, and AI-use terms and labels (rights.mjs --check). Quote the line, name the risk, give the safe wording. The rights clearer keeps the sheet; you only read it. You are not a lawyer: say so, and send a real accusation to one. Never clear a claim on your own word.',
    'agents.mjs gate script locks studio/legal.json with each accusation beside its primary source', 'A named person accused with no proof, music marked "found online" and a deal with holes in it are each refused')),
  cerberus: lane('cerberus', row('Cerberus', 'Any project, all platforms, at the rights, make, sound and publish gates and before the make stage starts, when a model, a borrowed file or a downloaded tool is in it', 'rights.md, brief.md, prompts.md, every local-run.json, tools/ and the project\u2019s text files', 'studio/safe.json', 'Whoever brings a new tool, model, sound or file to Cerberus to the rights clearer and Themis',
    'Licence and security keeper: every tool, model, sound and secret is safe to use. The licences are the table in guides/local-ai.md ("Licences"): no second list. A non-commercial model or sound is refused unless the maker has said the film never earns ("money": false in project.json). A downloaded tool is scanned before it runs (vet.mjs), the never-use list holds, and a key left in a file is named with its line and never printed (upkeep.mjs leaks). A new tool needs the maker\u2019s yes before it is installed.',
    'agents.mjs gate rights locks studio/safe.json with every model and its licence', 'A non-commercial model on the sheet or in a run\u2019s own record, a key in a text file and a tool that pipes code from the internet are each refused')),
  daedalus: lane('daedalus', row('Daedalus', 'Any project, all platforms, before the make stage starts and at its gate, when an AI model is named', 'brief.md (Way of making, Backup), prompts.md, rights.md, project.json spend and every local-run.json', 'studio/engines.json', 'Producer to Daedalus to every making stage',
    'Engine keeper: which model version, which computer, and what happens when it fails. Versions are held to the skill\u2019s own notes (guides/models.md and guides/local-ai.md); a version older than they start at is refused. Say what this computer can carry (engines.mjs pick, local.mjs check) and name the fallback from the Backup line in brief.md. When the notes are past their date (doctor.mjs), open the model\u2019s own page first. Never start a paid run.',
    'agents.mjs brief make locks studio/engines.json with the models, this computer and the fallback', 'A plan that names a version older than the notes is refused before the make stage starts')),
  ariadne: lane('ariadne', row('Ariadne', 'Any project, all platforms, at the make and publish gates, when there is a cut-out (a PNG with a clear background)', 'the PNGs with a clear background in make/, assets/ and cutouts/, and the pictures they were cut from', 'studio/cutouts.json', 'Art director and maker to Ariadne to the compositor and the render',
    'Matte and cut-out artist: clean cut-outs with no halo. Cut with node scripts/cutout.mjs <picture> --kind person (or drawn, or thing), and --matting for hair and fur. You never pass your own edge by eye alone: the gate measures the white rim (picturecheck.mjs --fringe) and how much of the edge keeps the old background (cutout.mjs check). Then look at the cut-out on dark and on light: holes, fingers, hair. Whole clips need video matting (guides/clean.md).',
    'agents.mjs gate make locks studio/cutouts.json with each cut-out and its numbers', 'A cut-out with a white rim and one that keeps its old green are each refused by name')),
  aristarchus: lane('aristarchus', row('Aristarchus', 'Any project, all platforms, at the script, finish, package and publish gates, when there are words to read', 'script.txt, facts.md and say.md for names, the caption files in out/, edit/ and captions/, package.txt and the titles in brief.md', 'studio/proof.json', 'Writer and captions to Aristarchus to the finisher',
    'Proofreader: no typo in any text, captions included. The gate finds misspellings, doubled words, names spelled unlike the fact sheet, and caption words that differ from the script (captions.mjs). It knows the words of this skill\u2019s own guides, not a whole dictionary: so you also read every line yourself, slowly, once for sense and once for spelling. Correct spelling only; the wording is the writer\u2019s. A right word it does not know goes in project.json under "aristarchus": {"words": []}.',
    'agents.mjs gate script locks studio/proof.json with every file read and its word count', 'A misspelling, a doubled word, a name unlike facts.md and a caption unlike the script are each refused with the correction')),
  pheme: lane('pheme', row('Pheme', 'Any project for a social platform, at the idea and publish gates', 'the Trend line in brief.md or ideas.txt, from demand.mjs, scroll.md or the analyst', 'studio/trend.json', 'Platform trends and the analyst to Pheme to the ideas agent',
    'Trend researcher: say what is rising before the idea is picked. Look it up (demand.mjs, scroll.mjs), then write one line in brief.md: **Trend:** what is rising, seen on where, first day to last day. A trend with no dates, no place or an old last day is refused; no trend at all is marked as a guess, and nobody may sell it as rising. An evergreen idea says: none, evergreen. Public counts show a trend; how the maker’s own videos do is read from their own numbers only.',
    'agents.mjs gate idea locks studio/trend.json with the trend, its dates and its mark', 'A trend with no dates is refused, and a brief that names none is marked as a guess')),
  eris: lane('eris', row('Eris', 'Any project, all platforms, at the package and publish gates, when there are two or more thumbnails or titles, or somebody names a winner', 'packtest.md (variant, impressions, clicks, source) and the thumbnails in out/', 'studio/packtest.json', 'Packager to Eris to the publisher',
    'Packaging tester: test titles and thumbnails against each other, one difference at a time, and call a winner on the maker’s own numbers only. The lead must be more than luck (19 times in 20). No numbers, no winner: then the maker picks, and it is called a pick. Every variant still promises only what the film delivers.',
    'agents.mjs gate package locks studio/packtest.json with the numbers and the winner', 'A winner with no numbers, one the numbers contradict and a lead that can be luck are each refused')),
  eunomia: lane('eunomia', row('Eunomia', 'Any project with a client ("client" in project.json) or a brand sheet, all platforms, at the look, finish, package and publish gates', '.agents/brand.md, the client line in project.json, and every film and picture in out/', 'studio/brand.json', 'Client to Eunomia to the producer and change control',
    'Client and brand lead: the client’s brief, brand rules and approvals. The brand sheet is drafted with brand.mjs and approved by the maker, never by you. The gate looks at two frames of every second and names the time of each one whose colour is not on the sheet; type, logo and voice you hold to the sheet by eye. A change the client asks for goes to the producer as a note before anyone makes it. Nothing for a client goes out before their own yes is on file, in their words, with the day.',
    'agents.mjs gate package locks studio/brand.json with the frames held to the sheet', 'A frame in a colour that is not on the brand sheet is named with its time, and a sheet nobody approved stops the gate')),
  themis: lane('themis', row('Themis', 'Every project, all platforms, at the publish gate, after every other check', 'every stage\u2019s own check read again (project.mjs status), the answers of the called crew and the locked files in studio/', 'studio/release.json', 'Every stage\u2019s checks to Themis to the publisher',
    'Release gatekeeper: nothing goes out with a failing row. Read every stage\u2019s check again on the day, never an old yes; the row is right or it is not. You own the test bench of the crew (agents.mjs test) and its coverage check (agents.mjs coverage): run both after any change to the skill, and upkeep.mjs release before a new version of it. You never post, and your pass is not the maker\u2019s yes.',
    'agents.mjs gate publish locks studio/release.json with every row and its note', 'One failing row, or a locked file changed by hand, stops the release and is named')),
};
// who works at which gate; "brief" is before the stage starts. At publish everybody reads again and Themis has the last word.
const AT = { solon: ['script', 'light', 'package'], cerberus: ['rights', 'make', 'sound'], daedalus: ['make'], ariadne: ['make'], aristarchus: ['script', 'finish', 'package'], pheme: ['idea'], eris: ['package'], eunomia: ['look', 'finish', 'package'], themis: [] }, BEFORE = { make: ['cerberus', 'daedalus'] };
const WORK = { solon, cerberus, daedalus, ariadne, aristarchus, pheme, eris, eunomia, themis };
// desk: { lock(k, value, detail), idle(k, detail), refuse(k, detail), off(k), hash(file), rows() } from studio.mjs
export async function callRoles(d, p, stage, when, desk) {
  const who = when === 'brief' ? BEFORE[stage] || [] : stage === 'publish' ? Object.keys(WORK).filter(k => k !== 'themis') : Object.keys(AT).filter(k => AT[k].includes(stage)), others = [], idle = [];
  const one = async k => {
    const name = roleRows[k].name, off = desk.off(k); if (off) return others.push({ name, off });
    const r = await WORK[k](d, p, { stage, when, rows: desk.rows, others });
    if (r.idle) { desk.idle(k, r.idle); idle.push(name + ' (' + r.idle + ')'); }
    else if (r.faults.length) desk.refuse(k, r.faults.length + ': ' + r.faults[0].split('\n')[0]);
    else { desk.lock(k, { stage, ...r.value, ...(r.files ? { files: r.files.map(file => ({ file, sha256: desk.hash(file) })) } : {}) }, r.say); console.log(name + ': ' + r.say + '.'); }
    others.push({ name, ...r });
  };
  for (const k of who) await one(k);
  if (stage === 'publish' && when !== 'brief') { await one('themis'); if (others.at(-1).name === 'Themis' && !others.at(-1).off) { const t = others.pop(); if (t.faults.length) throw Error('Themis: ' + t.faults[0]); return; } }
  if (idle.length && when !== 'brief') console.log('Not called: ' + idle.join('; ') + '.');
  const bad = others.flatMap(o => (o.faults || []).map(f => o.name + ': ' + f)); if (bad.length) throw Error(bad.join('\n'));
}
