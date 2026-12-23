#!/usr/bin/env node
// Rights and safety: a sheet for every asset, and checks for licences, consent, AI labels and paid promotion. See guides/rights.md.
//   node scripts/rights.mjs --sheet rights.md
//   node scripts/rights.mjs --scan <project folder>            files in assets/ make/ sound/ the sheet does not list
//   node scripts/rights.mjs --check rights.md [--money yes]    exit 0 passes, 2 has problems
//   node scripts/rights.mjs --choose free|copyrighted --project <folder> --words "<the maker's own words>"
//        One rights choice per project, read by music, sound, pictures, fonts, footage and AI models alike. Nothing chosen is copyright free:
//        one item without a clean licence blocks release, by name. Copyrighted is the maker's own knowing choice: recorded with their words, the
//        risk said once, listed at the next stop, and release goes on. Inside a chat the words must be whole sentences the maker wrote, and a later
//        no of theirs ends it; anywhere else only a person at a terminal can. An assistant never makes this choice. free is the way back and needs no words.
//   node scripts/rights.mjs --release <project>                the check every film meets on its way out (framegate.mjs handover, light.mjs)
//   node scripts/rights.mjs --disclose --for youtube|tiktok|instagram|facebook
//   node scripts/rights.mjs --credits rights.md [--out out/credits.md]   ready-to-paste credit lines for every CC BY or
//        credit-required asset (and every bound cue in sound/spots.json with a credit), with the edit notice CC BY asks for
// An optional last column, Decision, says what happened to each asset: cleared, rejected, unresolved or not used.
// Unresolved fails --check (and so the rights and publish stages); rejected and not used are out of the film.
import './oops.js'; // plain-English errors
import { SCRIPTS } from './skillpin.mjs'; // printed commands name the current copy
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NEG, flat, logFile, readSaid, turnsIn, writeSaid } from './harvest.mjs'; // what the maker really wrote in a chat, and their own file, which no assistant may write
import { sha } from './provenance.mjs';
import { peopleIn, readAnswer, WRITE } from './lora.mjs'; // the one reader of the People table and its Consent cell, the same one the face and voice gates use

const argv = process.argv.slice(2), o = {};
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) o[argv[i].slice(2)] = argv[i + 1] === undefined || argv[i + 1].startsWith('--') ? true : argv[++i];
const KINDS = ['music', 'sound', 'footage', 'image', 'font', 'voice', 'person', 'brand', 'ai', 'code', 'data'];
const DECISIONS = ['cleared', 'rejected', 'unresolved', 'not used'];

const SHEET = `# Rights: ______

Every thing in the video you did not make yourself, and everything made with a tool whose terms matter. See guides/rights.md.
Kinds: ${KINDS.join(', ')}.

| Asset | Kind | Source | Licence | Proof | Credit |
|---|---|---|---|---|---|
| voice.wav | voice | my own recording | my own | - | - |

## People and voices

<!-- Everyone recognisable, and every cloned voice or face. Consent, for a real person who said yes: yes, 2026-12-01 (the day they did). For a made-up one: invented. -->
| Who | In which shot | Consent | Where it is kept |
|---|---|---|---|

## Labels

**AI made or changed something that looks real:** no
<!-- yes / no. If yes, set the platform's AI label: rights.mjs --disclose --for youtube -->

**Paid promotion, free product or affiliate links:** no
<!-- yes / no. If yes: said in the video, the platform's paid box ticked, links marked -->

**Made for kids:** no
`;

const DISCLOSE = {
  youtube: ['AI: tick "altered or synthetic content" when realistic people, places or events were made or changed by AI (a real person saying what they did not, a real place changed, a made-up real-looking event). Not needed for clearly unreal, animated or stylised work, colour, captions or script help.', 'Paid promotion: tick "includes paid promotion" in Details for any sponsor, free product or paid mention, and say it in the video.', 'Made for kids: answer truthfully in Audience; it turns off comments and personalised ads.', 'Music: use YouTube Audio Library or a licence you can prove; Content ID claims can take the ad money.'],
  tiktok: ['AI: turn on "AI-generated content" for realistic AI pictures, video or voices; TikTok may also add the label itself from content credentials.', 'Paid promotion: turn on the "branded content" or "your brand" switch, and say it.', 'Music: TikTok\'s Commercial Music Library for business accounts and branded posts; the full sound library is for personal, non-commercial posts.'],
  instagram: ['AI: Meta adds "AI info" labels and asks you to label realistic AI video and audio yourself.', 'Paid promotion: use the "paid partnership" label and tag the brand.', 'Music: in-app music is licensed for use inside Instagram only.'],
  facebook: ['AI: Meta adds "AI info" labels and asks you to label realistic AI video and audio yourself.', 'Paid promotion: use the "paid partnership" label and tag the brand.', 'Music: in-app music is licensed for use inside Facebook only; Rights Manager claims block or take earnings.'],
};

const rows = t => t.split(/\r?\n/).filter(l => /^\|/.test(l) && !/^\|\s*-/.test(l)).map(l => l.split('|').slice(1, -1).map(c => c.trim()));
function table(t, head) { const i = t.indexOf(head); if (i < 0) return []; const after = t.slice(i); const end = after.slice(1).search(/\n## /); return rows(end < 0 ? after : after.slice(0, end + 1)).slice(1); }
const label = (t, k) => { const m = t.replace(/<!--[\s\S]*?-->/g, '').match(new RegExp(`\\*\\*${k}[^*]*:\\*\\*\\s*([^\\n]*)`, 'i')); return m ? m[1].trim().toLowerCase() : ''; };

// ---- the one judgement of a licence, for every script that meets one (stock.mjs, music.mjs, local.mjs, sounddesign.mjs, light.mjs, this file)
export const OPEN_LICENCE = /^(cc0|cc[ -]by(-sa)?(?![-\w])|public domain|pd\b|no restrictions)/i; // the open ones a card reel's photos are held to
const OWN = /^((the )?maker'?s own|my own|own|mine)\b/;
// words that say who holds it, not that it may be used; and words a licence that allows use is named with
const RESERVED = /all rights reserved|standard youtube|(?<!\b(?:not|no|crown|free of) )\bcopyright(ed)?\b(?![ -]free)|©|\bspotify\b|\bapple music\b|personal (use|licen[cs]e)|private use|editorial|research (use )?only|not licen[cs]ed|unlicen[cs]ed\b|no licen[cs]e\b|ripped|bootleg/;
const NAMED = /\bcc|creative commons|public domain|free|licen[cs]e|\bmit\b|apache|\bbsd|\bofl\b|gpl|gfdl|\bogl\b|odbl|open (font|government|data)|attribution|permission|release|consent|paid|\bplan\b|commercial|terms|subscription|purchase|bought|unlicense|nasa|government|no restrictions|invented|library|creator'?s own/;
// what is wrong with a licence, in plain words: [] when it may be used as this project uses it
export function licenceFaults(lic, { money = false, why = '', kind = '' } = {}) {
  const raw = String(lic || '').trim(), L = raw.toLowerCase().replace(/\b(?:non-?commercial (?:and|or|&) commercial|commercial (?:and|or|&) non-?commercial)\b/, 'commercial'), out = [];
  if (!L || L === '-' || /^licence not written down/.test(L)) return ['no licence'];
  if (OWN.test(L)) return [];
  const nc = /\bnc\b|\bnon[\s\u2010-\u2015-]*commercial|\b(?:no|not|never|without)\s+(?:(?:for|any|a|allow\w*|ok|okay|licen[cs]ed|cleared|valid|to be used)\s+){0,4}commercial|\bcommercial(?: (?:use|projects?|work))?(?: is| are|:)*\s*(?:not\b|forbidden|prohibited|excluded|no(?=\s*(?:$|[).,;])))/.test(L), fair = /fair use|fair dealing/.test(L);
  if (/google|no copyright intended|credit to|found (it )?online|unknown|not sure|\?/.test(L)) out.push(`"${raw}" is not a permission. Replace it with something you can prove (guides/rights.md, the licence ladder)`);
  else if (fair && !/comment|critic|teach|review|parod|news/.test((L + ' ' + why).toLowerCase())) out.push('fair use is a defence, not a licence. Write the reason (commentary, criticism, teaching) and keep the clip short and transformed');
  else if (fair) out.push('fair use is a defence for using copyrighted material, so it is not copyright free');
  if (nc) out.push(money ? `${raw} forbids commercial use, and this video earns money` : `${raw} is for non-commercial use only, so it is not copyright free`);
  if (money && /sampling\+/.test(L)) out.push(`${raw} forbids advertising use, and this video earns money`);
  if (/\bnd\b|no-?deriv/.test(L)) out.push(`${raw} forbids changes: no cutting, cropping, grading or remixing`);
  if (!out.length && RESERVED.test(L)) out.push(`"${raw}" means someone else holds the rights, so it is not copyright free`);
  if (!out.length && !NAMED.test(L) && !/^(data|brand|code|person|voice)$/.test(kind)) out.push(`"${raw}" is not the name of a licence. Write its exact name (CC0, CC BY 4.0, SIL Open Font License, written permission from ...)`);
  return out;
}

// ---- the project's one rights choice, kept in project.json as rights: { choice, words, date, how }
const RISK = 'The risk: the platform can mute, block or take down the video, its owner can claim the money it earns or file a strike (three close a YouTube channel), and you can be asked to pay. Odysseus cannot clear it for you: the permission is yours to get.';
const plain = s => String(s).toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const readP = d => { try { const p = JSON.parse(fs.readFileSync(path.join(d, 'project.json'), 'utf8').replace(/^\uFEFF/, '')); return p && typeof p === 'object' && !Array.isArray(p) ? p : null; } catch { return null; } };
const homeOf = from => { let x = path.resolve(from || '.'); for (let i = 0; i < 5; i++) { if (fs.existsSync(path.join(x, 'project.json'))) return x; const up = path.dirname(x); if (up === x) break; x = up; } return ''; };
// The maker's words are free text, read sentence by sentence. Only a plain, knowing yes counts; anything else is asked again.
const EASY = /\b(?:i )?(?:don't|do not|doesn't|never) (?:mind|care|worry)\b[^.;!?,]*|\bno problem\b|\bnot (?:a problem|worried|bothered)\b|\b(?:even )?if [^,.;]{0,30}?\b(?:claim\w*|block\w*|mut\w*|strikes?|struck|down|remov\w*|complain\w*|sue\w*|flag\w*)\b|\bnot (?:copyright|royalty)[ -]?free\b|\bno licen[cs]e\b|\bnot licen[cs]ed\b|\bwithout (?:a |any )?(?:licen[cs]e|permission)\b/gi;
const FREE = /(?:copyright|royalty)[ -]?free|free of copyright/i, TURN = /\b(?:avoid|instead|something else|another (?:song|track|one)|replace|remove|swap|skip|drop|refuse|hate|(?:keep|stay|steer|well) (?:away|clear|off|out)|leave (?:it |them )?out|too (?:high|big|risky|much)|scared|afraid|unless|until|only if|as long as|provided|if)\b/i;
const TAKES = /\b(?:(?:use|using|choose|chose|take|taking|keep|go with|want|include|put)(?:\W+[\w']+){0,4}?\W+(?:copyright\w*|songs?|tracks?|music|it|that|this|them|risks?|material|footage|clips?|pictures?|photos?|images?|scenes?|one)|accept|allow|approve|go ahead|go for it|fine with|ok(?:ay)? with|happy (?:with|to)|anyway|my (?:own )?(?:choice|risk|responsibility|call))\b/i;
// is this a knowing choice of copyrighted material? '' when it is, else what to ask
function unclear(words) {
  const w = flat(words), s = w.replace(EASY, ' ');
  if (/\?/.test(w)) return `"${w}" is a question, not a choice`;
  if (FREE.test(s)) return `"${w}" asks for copyright free, which is what the project has`;
  if (NEG.test(s) || TURN.test(s)) return `"${w}" says no to it, or yes only on a condition`;
  if (w.split(/\s+/).length < 3 || !/copyright|licen[cs]|rights|permission|\brisk|\bclaim|strike|fair use/i.test(w)) return `"${w || 'nothing'}" does not say that the maker knows it is copyrighted`;
  return TAKES.test(s) ? '' : `"${w}" does not say that the maker chooses to use it`;
}
const sentences = t => flat(t).split(/(?<=[.!?;])\s+/).filter(x => plain(x));
// does a message take the choice back (or never make it)? Talk about one picture, a question or "I don't know" does not
const refuses = t => sentences(t).some(x => { const s = x.replace(EASY, ' '); if (/\?/.test(s) || /\b(?:know|sure|think)\b/i.test(s) && !TAKES.test(s)) return false;
  if (FREE.test(s)) return !/\b(?:is|are|was|were)\b(?: \w+)?(?: all)? (?:copyright|royalty|free)/i.test(s) && /\b(?:keep|make|go|switch|change|want|only|use|everything|all|back|must|should|stay|please|let's|prefer|need)\b/i.test(s);
  if (/\bchang(?:e|ed|ing) my mind\b/i.test(s)) return /copyright|\brisk|\brights|\bsong/i.test(s) ? !TAKES.test(s.replace(/chang\w+ my mind/i, '')) : plain(s).split(' ').length <= 6;
  return /copyright|\bthat risk|\bthe risk/i.test(s) && (NEG.test(s) || /\b(?:avoid|remove|replace|swap|stop|cancel|take (?:it |that )?back)\b/i.test(s)); });
const ASK = 'Ask the maker once, in plain words: "Copyright free only, or do you choose to use copyrighted material, knowing the video can be muted, blocked or taken down?" and record their answer as they wrote it';
// where one chat stands: said (these words, as whole sentences of a message), part (only inside a longer sentence), no (a later message that takes it back)
const read = new Map();
function stands(f, words, from = '') {
  const key = [f, fs.statSync(f).size, words, from].join('|'); if (read.has(key)) return read.get(key);
  const want = plain(words), S = { said: !!from, part: '', no: '' };
  for (const t of turnsIn(f)) { if (from && !(t.at > from)) continue;
    const L = sentences(t.text); let whole = false, no = refuses(t.text);
    if (!from) for (let i = 0; i < L.length && !whole; i++) for (let j = i; j < L.length && !whole; j++) if (L.slice(i, j + 1).map(plain).join(' ') === want) { whole = true; no = [...L.slice(0, i).filter(x => !/chang\w+ my mind/i.test(x)), ...L.slice(j + 1)].some(refuses); } // the rest of the same message may say no
    if (whole && !no) { S.said = true; S.no = ''; } else if (S.said && no) S.no = t.text; else if (!from && (' ' + plain(t.text) + ' ').includes(' ' + want + ' ')) S.part = t.text; }
  read.set(key, S); return S;
}
const kept = (d, r) => (readSaid().rights || []).filter(x => x.project === path.resolve(d) && x.words === r.words).at(-1);
export function choiceOf(from) {
  const d = homeOf(from), p = d ? readP(d) : null, r = p?.rights, base = { copyrighted: false, money: !!p?.money, dir: d, note: d && !p ? `${path.join(d, 'project.json')} cannot be read, so nothing is chosen` : '' };
  if (r?.choice !== 'copyrighted') return base;
  // a record the maker's words are not behind is no choice: written into the file by hand, or its words are not in the chat it names.
  // Proof is the chat itself, or the note kept in the maker's own file when the words were checked (a chat log is cleared away one day)
  const logged = (p.overrides || []).some(x => x.by === 'rights.mjs --choose' && x.because === r.words), f = logFile(r.chat), S = f ? stands(f, r.words) : null, K = kept(d, r);
  if (unclear(r.words) || !r.date || !logged || !(S?.said || K)) return { ...base, note: 'project.json says copyrighted, but not as a choice the maker made (rights.mjs --choose records it), so it does not count' };
  const now = logFile(process.env.CLAUDE_CODE_SESSION_ID), no = K?.ended || S?.no || (now && now !== f ? stands(now, r.words, r.at || r.date).no : '');
  if (no) { if (K && !K.ended) try { const s = readSaid(); s.rights = s.rights.map(x => x.project === K.project && x.at === K.at ? { ...x, ended: no.slice(0, 300) } : x); writeSaid(s); } catch {} // remembered for the chats after this one
    return { ...base, note: `the maker chose copyrighted material, and later wrote "${no.slice(0, 160)}", so it is copyright free again. If that is not what they meant, ask them once more` }; }
  return { ...base, copyrighted: true, words: r.words, date: r.date };
}
export function rightsLine(from) {
  const c = choiceOf(from);
  return c.copyrighted ? `Rights: copyrighted material allowed, the maker's own choice (${c.date}: "${c.words}").` : `Rights: copyright free (${c.note || 'music, sounds, pictures, fonts, footage and AI models all need a clean licence'}).`;
}
export function choose(dir, what, words, { env = process.env, tty = !!process.stdin.isTTY && !!process.stdout.isTTY } = {}) {
  const d = homeOf(dir) || path.resolve(dir), p = readP(d) || { title: path.basename(d) }, today = new Date().toISOString().slice(0, 10), save = () => fs.writeFileSync(path.join(d, 'project.json'), JSON.stringify(p, null, 2) + '\n');
  if (!fs.existsSync(d)) return { ok: false, say: `No folder ${d}.` };
  if (fs.existsSync(path.join(d, 'project.json')) && !readP(d)) return { ok: false, say: `Nothing recorded and nothing changed: ${path.join(d, 'project.json')} cannot be read (a missing bracket, or a comma too many). Mend that file, or put back its last good copy, then run this again.` };
  if (/^(copyright[ -]?)?free$/i.test(what)) { p.rights = { choice: 'copyright free', date: today }; save(); return { ok: true, say: `Recorded. ${rightsLine(d)}` }; }
  if (!/^copyrighted$/i.test(what)) return { ok: false, say: 'The choice is free or copyrighted: rights.mjs --choose free --project <folder>' };
  const w = String(words || '').trim(), no = unclear(w), id = env.CLAUDE_CODE_SESSION_ID || '', at = new Date().toISOString(), not = 'Not recorded, the project stays copyright free: ', terminal = `The maker runs this line in their own terminal: node ${path.join(SCRIPTS, 'rights.mjs')} --choose copyrighted --project "${d}" --words "${w}"`;
  if (no) return { ok: false, say: `${not}${no}. ${ASK}: rights.mjs --choose copyrighted --project ${d} --words "<their own words>"` };
  let how = 'typed in a terminal';
  if (id || env.CLAUDECODE) {
    const f = logFile(id), S = f ? stands(f, w) : null;
    if (!S) return { ok: false, say: `${not}an assistant is running this and its chat log cannot be read, so nobody can see that the maker said it. ${terminal}` };
    if (S.said && S.no) return { ok: false, say: `${not}the maker wrote that, and later "${S.no.slice(0, 160)}". The later word counts. ${ASK}` };
    if (!S.said && S.part) return { ok: false, say: `${not}"${w}" is only a part of what the maker wrote: "${S.part.slice(0, 300)}". Record the whole sentence, or ask again. ${ASK}` };
    if (!S.said) return { ok: false, say: `${not}"${w}" is not in any message the maker wrote in this chat. An assistant never makes this choice. ${ASK}` };
    how = 'their message in this chat';
  } else if (!tty) return { ok: false, say: `${not}this did not come from a person at a terminal, and there is no chat log to read, so nobody can see that the maker said it. ${terminal}` };
  try { const s = readSaid(); s.rights = [...(s.rights || []).filter(x => x.project !== path.resolve(d)), { project: path.resolve(d), words: w, at }]; writeSaid(s); } catch {}
  p.rights = { choice: 'copyrighted', words: w, date: today, at, how, ...(id ? { chat: id } : {}) };
  p.overrides = [...(p.overrides || []), { date: today, stage: 'rights', by: 'rights.mjs --choose', because: w }]; // shown to the maker at the next stop and in project.mjs status
  save(); return { ok: true, say: `Recorded as the maker's own choice: copyrighted material is allowed in this project ("${w}").\n${RISK}\nBack to copyright free: rights.mjs --choose free --project ${d}` };
}

// ---- release: every item in the film against that one choice
const HERE = path.dirname(fileURLToPath(import.meta.url)), SKILL = path.join(HERE, '..');
const FONT = /\.(ttf|otf|woff2?)$/i, MEDIA = /\.(wav|mp3|m4a|aac|flac|ogg|opus|png|jpe?g|webp|gif|avif|tiff?|svg|mp4|mov|webm|mkv|ttf|otf|woff2?)$/i;
// files this toolkit makes itself out of the listed ones, and the voice (its row and its consent are the rights stage's own check)
// by their exact names: a bought sound called mixkit-... or master-of-... is somebody else's
const MADE = /^(?:(?:pre)?mix(?:raw)?|mix\.before-[\d.]+|master|effects|room|music-bed|captions?|card\d+|voice|vo|narration|narrator)(?:[-_. ]?(?:stems?|raw|fitted|clean|over|full|final|edit|levelled|long|short|whole|take|ass|v?\d+|[a-z]{2}))*\.\w+$/i;
// made here: its build record is beside it and is about this very file (a song put in its place is not), or the page or scene it was drawn from is
const builtHere = f => { try { const r = JSON.parse(fs.readFileSync(f + '.build.json', 'utf8')); if (!r.sha || (r.bytes === fs.statSync(f).size && sha(f) === r.sha)) return true; } catch {} return ['.html', '.blend'].some(x => fs.existsSync(f.replace(/\.\w+$/, x))); };
const slash = f => f.split(path.sep).join('/');
const assetRows = t => table(t, '| Asset').filter(r => r[0] && r[0] !== '-');
// the row an item stands under: its own file name, a stock preview's name, or a folder row ("make/" or "stills/*.png" covers every file in it)
const rowFor = (R, f) => { const n = slash(f).toLowerCase(), b = path.posix.basename(n), stem = b.replace(/\.\w+$/, '').replace(/-preview$/, '');
  return R.find(r => { const a = r[0].toLowerCase().replace(/\\/g, '/').replace(/[`"]/g, '').replace(/^\.\//, ''); return path.posix.basename(a) === b || a === stem || a.split(/[\s,]+/).includes(b); })
    || R.find(r => { const m = r[0].toLowerCase().replace(/\\/g, '/').replace(/[`"]/g, '').replace(/^\.\//, '').match(/^(.*\/)(\*(\.\w+)?)?$/); return m && ('/' + n).includes('/' + m[1]) && (!m[3] || n.endsWith(m[3])); }); };
// a small CSV reader: quoted cells with commas and doubled quotes (music.mjs reads its library with it too)
export const csv = t => t.replace(/^\uFEFF/, '').split(/\r?\n/).filter(l => l.trim()).map(l => { const c = []; let cur = '', q = false; for (let i = 0; i < l.length; i++) { const ch = l[i]; if (q) { if (ch === '"' && l[i + 1] === '"') { cur += '"'; i++ } else if (ch === '"') q = false; else cur += ch } else if (ch === '"') q = true; else if (ch === ',') { c.push(cur.trim()); cur = '' } else cur += ch } c.push(cur.trim()); return c });
// the licence a music library's own sheet gives a track (licences.csv beside it: file,licence,source,commercial, in any order)
export function csvLicence(f, money = false) {
  const c = path.join(path.dirname(f), 'licences.csv'); if (!fs.existsSync(c)) return '';
  const L = csv(fs.readFileSync(c, 'utf8')), head = (L[0] || []).map(h => h.toLowerCase()), col = re => head.findIndex(h => re.test(h)), named = col(/^file/) >= 0, at = (re, or) => named ? col(re) : or, [fi, li, co] = [at(/^file/, 0), at(/^licen[cs]e/, 1), at(/^commercial/, 3)];
  const l = L.find((l, i) => (!named || i) && (l[fi] || '').toLowerCase() === path.basename(f).toLowerCase()); if (!l || li < 0) return '';
  const use = co < 0 ? null : l[co] || ''; return (l[li] || '') + (use !== null && l[li] && (/^n/i.test(use) || (money && named && !/^y/i.test(use))) ? ' (commercial use: no)' : '');
}
const itemsIn = d => {
  const inside = ['assets', 'make', 'sound', 'music', 'footage', 'stills', 'photos'].flatMap(s => walk(path.join(d, s))).filter(f => MEDIA.test(f) && !(MADE.test(path.basename(f)) && /^sound(\/|$)/.test(slash(path.relative(d, path.dirname(f))))) && !builtHere(f));
  const fonts = walk(d).filter(f => FONT.test(f) && !/(^|\/)(node_modules|vendor|out)\//.test(slash(path.relative(d, f))));
  return [...new Set([...inside, ...fonts])].map(f => ({ name: slash(path.relative(d, f)) }));
};
// uses: files given on a command line (light.mjs --music, --still), wherever they are
export function release(dir, { uses = [] } = {}) {
  const d = path.resolve(dir), C = choiceOf(d), sf = [d, C.dir, path.basename(d) === 'short' ? path.dirname(d) : ''].filter(Boolean).map(x => path.join(x, 'rights.md')).find(f => fs.existsSync(f)) || path.join(d, 'rights.md'), // a Short cut (longform.mjs --cut short) stands under its project's sheet
     R = fs.existsSync(sf) ? assetRows(fs.readFileSync(sf, 'utf8')) : [], found = new Map(), put = (name, faults) => { if (!found.has(name)) found.set(name, faults); };
  const c = R.length ? check(fs.readFileSync(sf, 'utf8'), C.money, C) : { faults: [], held: [] }, held = [...c.held];
  for (const [name, faults] of c.faults) put(name, faults);
  // used: it is in the film, not only in a folder. Then "rejected" on the sheet is the maker's no, and it holds in both choices
  const loose = (name, lic, used) => { const r = rowFor(R, name); if (r && used && /^(rejected|not used)$/i.test(r[6] || '')) { if (!held.some(x => x[0] === r[0])) held.push([r[0], [`marked "${r[6]}" in rights.md, but it is still in the film: take it out, or clear it and change its Decision`]]); return; }
    if (r) return put(r[0], found.get(r[0]) || []); const f = lic ? licenceFaults(lic, C) : ['no licence row in rights.md']; put(name, f); };
  for (const x of itemsIn(d)) loose(x.name);
  for (const f of uses.filter(f => f && fs.existsSync(f))) loose(slash(path.relative(d, path.resolve(f))).replace(/^(\.\.\/)+(.*\/)?/, ''), csvLicence(f, C.money), true);
  const js = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
  for (const m of js(path.join(d, 'mix.json'))?.music || []) if (m?.file) loose(m.file, m.licence, true);
  for (const s of js(path.join(d, 'sound', 'spots.json'))?.spots || []) if (s?.asset) { const f = path.resolve(d, 'sound', s.asset); if (!slash(f).startsWith(slash(path.resolve(SKILL)) + '/')) loose(path.basename(s.asset), s.licence, true); }
  // footage cut in by the edit list, wherever it lies (framegate.mjs cuts keeps its full path)
  const E = js(path.join(d, 'edit', 'edit.json')); for (const k of new Set((E?.pieces || []).map(x => x?.src))) { const f = E.sources?.[k]?.file; if (f && !builtHere(path.resolve(d, f))) loose(path.basename(slash(String(f).replace(/\\/g, '/'))), '', true); }
  // a shot made on the maker's own machine names the models that made it (local.mjs): their licence is the shot's
  const text = R.map(r => r.join(' ')).join('\n').toLowerCase();
  for (const f of walk(d).filter(f => /local-run\.json$/.test(f))) for (const m of js(f)?.models || []) { const b = path.basename(String(m).replace(/\\/g, '/')), stem = b.replace(/\.\w+$/, ''); if (!text.includes(stem.toLowerCase())) put(`the AI model ${b}`, ['it made a shot and has no licence row in rights.md (guides/local-ai.md, "Licences")']); else put(`the AI model ${b}`, []); }
  const wrong = [...found].filter(([, f]) => f.length);
  // "unresolved" is the maker's own open question about one asset: it holds in both choices
  const bad = [...held, ...(C.copyrighted ? [] : wrong)].map(([a, f]) => `${a}: ${f.join('; ')}`), show = bad.length > 8 ? [...bad.slice(0, 8), `and ${bad.length - 8} more (rights.mjs --release ${d} lists what is left once these are fixed)`] : bad;
  const line = C.copyrighted ? `${rightsLine(d)}${wrong.length ? ` Not cleared: ${wrong.map(([a]) => a).slice(0, 12).join(', ')}.` : ''}` : `Rights: copyright free, ${found.size ? `${found.size} item${found.size === 1 ? '' : 's'}${bad.length ? '' : ', each with a clean licence'}` : 'nothing here that needs a licence row'}.`;
  const fix = `Give each a row in ${sf} with its true licence and proof (one row can cover a folder: "make/"), or replace it. Only if the maker knowingly chooses copyrighted material: ask them, then node ${path.join(SCRIPTS, 'rights.mjs')} --choose copyrighted --project ${d} --words "<their own words>"`;
  return { bad, line, fix, say: bad.length ? `this project is ${C.copyrighted ? 'open to copyrighted material, but' : 'copyright free and'} ${bad.length === 1 ? 'one item stops' : bad.length + ' items stop'} its release: ${show.join(' | ')}. ${C.note ? C.note + '. ' : ''}${fix}` : '' };
}

function check(t, money, C = { copyrighted: false }) {
  const probs = [], ok = [], faults = [], held = [];
  const assets = assetRows(t);
  if (!assets.length) probs.push('no assets listed: list every file you did not make from nothing (even "my own" ones that use a tool)');
  for (const [a, kind = '', src = '', lic = '', proof = '', credit = '', decision = ''] of assets) {
    const L = lic.toLowerCase(), K = kind.toLowerCase(), own = OWN.test(L), D = decision.toLowerCase();
    if (D && D !== '-' && !DECISIONS.includes(D)) probs.push(`${a}: decision "${decision}" is not one of ${DECISIONS.join(', ')}`);
    if (D === 'unresolved') { const m = 'unresolved: clear it (licence and proof) or replace it before publishing'; probs.push(`${a}: ${m}`); held.push([a, [m]]); continue; }
    if (D === 'rejected' || D === 'not used') { faults.push([a, []]); continue; } // out of the film: nothing to clear
    if (K && !KINDS.includes(K)) probs.push(`${a}: kind "${kind}" is not one of ${KINDS.join(', ')}`);
    const F = licenceFaults(lic, { money, why: credit + ' ' + src, kind: K });
    if (F[0] !== 'no licence') {
      if (!own && /public domain/.test(L) && !/\d{4}|nasa|government|cc0|expired|before/.test(L + ' ' + proof)) F.push('public domain, but why? Add the year or the reason');
      if (!own && (!proof || proof === '-')) F.push('no proof (link, dated screenshot, invoice or email)');
      if (!own && /\bby\b/.test(L) && /cc/.test(L) && (!credit || credit === '-')) F.push(`${lic} needs a credit line`);
      if (K === 'brand' && /thumb|title|sponsor/.test((src + ' ' + credit).toLowerCase()) && !/permission|licen/.test(L)) F.push('a brand used to sell the video needs written permission');
    }
    faults.push([a, F]);
    for (const f of F) if (C.copyrighted) ok.push(`${a}: ${f}. Kept: the maker chose copyrighted material (${C.date}: "${C.words}")`); else probs.push(`${a}: ${f}`);
  }
  const persons = peopleIn(t).filter(r => r.name && r.name !== '-');
  for (const r of persons) {
    const says = readAnswer(r.answer, r.name), who = `${r.name}${r.shot ? ' (' + r.shot + ')' : ''}`;
    if (says === 'no') probs.push(`${who}: the Consent cell says no, not yet or no longer ("${r.answer}"). Take them out of the film, or get their yes first`);
    if (says === 'none') probs.push(`${who}: ${r.answer ? `the Consent cell is unclear ("${r.answer}")` : 'the Consent cell is empty'}. If they said yes, write it like this: ${WRITE}. For a made-up person: invented`);
  }
  // a person on screen, or a voice cloned from a real person, needs consent; a stock voice from a tool's library is covered by its licence row
  const needsPeople = assets.filter(r => !/^(my own|own|mine)/i.test(r[3] || '') && (/^person$/i.test(r[1] || '') || (/^voice$/i.test(r[1] || '') && /clon|real person|likeness/i.test(r.join(' ')))));
  for (const r of needsPeople) if (!persons.some(p => r[0].toLowerCase().includes(p.name.toLowerCase()) || p.shot.toLowerCase().includes(r[0].toLowerCase()))) probs.push(`${r[0]}: a ${r[1]} that is not yours needs a row under People and voices with consent`);
  const ai = label(t, 'AI made'), paid = label(t, 'Paid promotion');
  if (!/^(yes|no)/.test(ai)) probs.push('Labels: answer "AI made or changed something that looks real" with yes or no');
  if (!/^(yes|no)/.test(paid)) probs.push('Labels: answer "Paid promotion" with yes or no');
  if (assets.some(r => /^ai$/i.test(r[1] || '')) && /^no/.test(ai)) ok.push('AI assets listed and labelled "no": fine only if nothing looks like a real person, place or event');
  if (/^yes/.test(paid)) ok.push('Paid promotion: say it in the video, tick the platform box, mark affiliate links');
  return { probs, ok, n: assets.length, faults, held };
}

const walk = d => fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.name.startsWith('.') ? [] : e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]) : [];

const isMain = process.argv[1] && ((a, b) => { try { return fs.realpathSync(path.resolve(a)) === fs.realpathSync(b); } catch { return path.resolve(a) === b; } })(process.argv[1], fileURLToPath(import.meta.url));
if (!isMain) { /* used by another script: only its functions */ } else if (o.choose) {
  const r = choose(o.project && o.project !== true ? o.project : '.', String(o.choose), o.words === true ? '' : o.words);
  (r.ok ? console.log : console.error)(r.say); process.exit(r.ok ? 0 : 2);
} else if (o.release) {
  const d = o.release === true ? '.' : o.release; if (!fs.existsSync(d)) { console.error('No folder ' + d); process.exit(1); }
  const r = release(d); console.log(r.line);
  if (r.bad.length) { console.log('NOT CLEARED FOR RELEASE:\n- ' + r.bad.join('\n- ') + '\nNext: ' + r.fix); const c = choiceOf(d); if (c.note) console.log('Note: ' + c.note + '.'); process.exit(2); }
} else if (o.sheet) {
  const f = o.sheet === true ? 'rights.md' : o.sheet;
  if (fs.existsSync(f)) { console.error(`${f} already exists.`); process.exit(1); }
  fs.writeFileSync(f, SHEET); console.log(`wrote ${f}: one row per asset, then rights.mjs --check ${f}`);
} else if (o.scan) {
  const d = o.scan === true ? '.' : o.scan, sheet = path.join(d, 'rights.md'), t = fs.existsSync(sheet) ? fs.readFileSync(sheet, 'utf8').toLowerCase() : '';
  const fl = ['assets', 'make', 'sound'].flatMap(s => walk(path.join(d, s))).map(f => path.relative(d, f));
  const R = assetRows(t), missing = fl.filter(f => !t.includes(path.basename(f).toLowerCase()) && !rowFor(R, f));
  if (!fs.existsSync(sheet)) console.log(`No rights.md yet: rights.mjs --sheet ${path.join(d, 'rights.md')}`);
  console.log(missing.length ? `${missing.length} of ${fl.length} files are not on the rights sheet:\n${missing.map(f => '  ' + f).join('\n')}` : `All ${fl.length} files are on the rights sheet.`);
  process.exit(missing.length ? 2 : 0);
} else if (o.check) {
  const f = o.check; if (!fs.existsSync(f)) { console.error(`No ${f}. Start one: rights.mjs --sheet ${f}`); process.exit(1); }
  const C = choiceOf(path.dirname(path.resolve(f))), r = check(fs.readFileSync(f, 'utf8'), o.money === undefined ? C.money : /^(y|yes|true)$/i.test(String(o.money)), C);
  console.log(rightsLine(path.dirname(path.resolve(f))));
  console.log(`${r.n} assets, ${r.probs.length} problems`);
  for (const p of r.probs) console.log('  FIX  ' + p);
  for (const p of r.ok) console.log('  NOTE ' + p);
  console.log(r.probs.length ? 'Fix these before publishing. guides/rights.md has the licence ladder.' : 'Passes. Check it again the day before posting: licences and platform rules change.');
  process.exit(r.probs.length ? 2 : 0);
} else if (o.credits) {
  const f = o.credits === true ? 'rights.md' : o.credits; if (!fs.existsSync(f)) { console.error(`No ${f}. Start one: rights.mjs --sheet ${f}`); process.exit(1); }
  const t = fs.readFileSync(f, 'utf8'), lines = [], seen = new Set();
  for (const [a, kind = '', src = '', lic = '', , credit = '', decision = ''] of table(t, '| Asset').filter(r => r[0] && r[0] !== '-')) {
    if (/^(rejected|not used)$/i.test(decision)) continue;
    const needs = (/\bby\b|attribution/i.test(lic) && /cc|creative commons|attribution/i.test(lic)) || (credit && credit !== '-');
    if (!needs || /^(my own|own|mine)\b/i.test(lic)) continue;
    const line = `- ${credit && credit !== '-' ? credit : a + ' (credit line missing: write it from the licence page)'}. ${lic}${src && src !== '-' ? ', ' + src : ''}.`; if (!seen.has(line)) { seen.add(line); lines.push(line); }
  }
  const sj = path.join(path.dirname(f), 'sound', 'spots.json');
  if (fs.existsSync(sj)) for (const s of (JSON.parse(fs.readFileSync(sj, 'utf8')).spots || []).filter(s => s.asset && s.credit)) { const line = `- ${s.credit}${s.licence ? '. ' + s.licence : ''}.`; if (!seen.has(line)) { seen.add(line); lines.push(line); } }
  const out = o.out && o.out !== true ? o.out : path.join(path.dirname(f), 'out', 'credits.md');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, ['# Credits', '', 'Paste into the description (or the end card).', '', ...(lines.length ? lines : ['- Nothing here needs a credit line.']), '', lines.length ? 'Changes: cut to length, faded, levels changed and timed to the picture. (Say any other change you made: pitch, speed, layering, remix.)' : '', ''].join('\n'));
  console.log(`Wrote ${out}: ${lines.length} credit line(s).${lines.some(l => /credit line missing/.test(l)) ? ' Some need their credit written: see the lines marked.' : ''}`);
} else if (o.disclose) {
  const p = String(o.for || 'youtube').toLowerCase().replace(/shorts?|long/, 'youtube').replace(/reels?/, 'instagram');
  const L = DISCLOSE[p]; if (!L) { console.error('Platforms: ' + Object.keys(DISCLOSE).join(', ')); process.exit(1); }
  console.log(`${p}: what to label (checked 2026-12; read the platform's help page before each upload)\n` + L.map(l => '  - ' + l).join('\n'));
} else {
  const L = fs.readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(1); console.log(L.slice(0, L.findIndex(l => !l.startsWith('//'))).map(l => l.slice(3)).join('\n')); // the comment at the top, no others
}
