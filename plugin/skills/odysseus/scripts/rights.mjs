#!/usr/bin/env node
// Rights and safety: a sheet for every asset, and checks for licences, consent, AI labels and paid promotion. See guides/rights.md.
//   node scripts/rights.mjs --sheet rights.md
//   node scripts/rights.mjs --scan <project folder>            files in assets/ make/ sound/ the sheet does not list
//   node scripts/rights.mjs --check rights.md [--money yes] [--policy copyright-free|licensed --credit-ok yes]    exit 0 passes, 2 has problems
//        every asset is held to the project's one rights choice (project.json "rights"; rightspolicy.mjs). Nothing chosen is copyright-free.
//   node scripts/rights.mjs --choose copyright-free|licensed|copyrighted --project <folder> [--credit-ok yes|no] [--words "<the maker's own words>"]
//        One rights choice per project, read by music, sound, pictures, fonts, footage and AI models alike (project.mjs policy writes the same
//        place). Copyrighted is the maker's own knowing choice: recorded with their words, the risk said once, listed at the next stop, and
//        release goes on. The words must be whole sentences the maker typed in this chat (makersaid.mjs), and a later no of theirs ends it;
//        anywhere else only a person at a terminal can. An assistant never makes this choice. copyright-free is the way back, with no words.
//   node scripts/rights.mjs --release <project>                the check every film meets on its way out (framegate.mjs handover, light.mjs)
//   node scripts/rights.mjs --disclose --for youtube|tiktok|instagram|facebook
//   node scripts/rights.mjs --risk script.txt [--sheet-file rights.md] [--for douyin,...]   the Safety lines of guides/rights.md as a
//        word check on what the video says: health claims, promised money, things a viewer could copy and get hurt, proof words
//        with no proof, and (only when --for names a China platform) sending viewers to another app. It names lines to read, with
//        their numbers; it holds no platform's rule text, and a clean result is not a platform's yes. exit 0 clean, 2 lines to read.
//        --check runs it by itself on the script.txt beside the sheet. To keep a line on purpose, with the maker's reason, add
//        "## Risky lines kept" to the sheet: | the whole line | why it is fine |
//   node scripts/rights.mjs --documentary <project>           writes documentary.md: the consent log (what each person agreed to, where
//        the paper is, whether they were shown their part) and the archive log (what each clip really shows, where and when, until
//        when it is licensed, real or made). --check reads it by itself when the film is a documentary (its brief says so, or
//        project.mjs pick kind documentary; any other kind says it is not one)
//   node scripts/rights.mjs test                              self-check
//   node scripts/rights.mjs --credits rights.md [--out out/credits.md]   ready-to-paste credit lines for every CC BY or
//        credit-required asset (and every bound cue in sound/spots.json with a credit), with the edit notice CC BY asks for
// An optional last column, Decision, says what happened to each asset: cleared, rejected, unresolved or not used.
// Unresolved fails --check (and so the rights and publish stages); rejected and not used are out of the film.
import './oops.js'; // plain-English errors
import { SCRIPTS } from './skillpin.mjs'; // printed commands name the current copy
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { atKeys, chose, keysAt, place, places } from './makersaid.mjs'; // did the maker really type it: yes or no, never their words
import { readSaid, writeSaid } from './makernotes.mjs'; // the maker's own file, which no assistant may write
import { unclear } from './yeswords.mjs';
import { sha } from './provenance.mjs';
import { createHash } from 'node:crypto';
const shaOf = f => createHash('sha256').update(fs.readFileSync(f)).digest('hex');
import { peopleIn, readAnswer, WRITE } from './lora.mjs'; // the one reader of the People table and its Consent cell, the same one the face and voice gates use
import { ASK, describe, isOwn, licenceFaults, needsCredit, pickPolicy, savedRights, setRights } from './rightspolicy.mjs'; // the one place the choice is kept, and the one judge of a licence
export { licenceFaults, OPEN_LICENCE } from './rightspolicy.mjs';
import { tables } from './specs.mjs';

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

const DOC = `# Documentary: consent and archive

A real person's yes and a real picture's truth, written down while they are fresh. Keep the signed papers out of any public folder.

## Consent log
| Who | Release signed | Agreed to | Paper | Shown their part |
|---|---|---|---|---|
<!-- | Ana Ruiz | yes, 2026-12-01 | this film, festivals and online, any language | releases/ana.pdf | not asked, promised, or yes, 2026-12-10 | -->

Someone who changes their mind: write "withdrawn" and the date in Release signed. They come out of the film.

## Archive log
| Clip | What it shows, where and when | From | Licence until | Real or made | In the film at |
|---|---|---|---|---|---|
<!-- | harbour-1931.mp4 | the harbour at low tide, Lisbon, 1931 | City Archive, item 4411 | no end | real | 0:40 | -->
<!-- Real or made: real; reconstruction, labelled; illustration, labelled; AI, labelled. Only "real" may pass without a label on screen. -->
`;
// is this film a documentary: the maker's own pick wins, else the brief says so (a "documentary look" is not one)
function isDoc(d) {
  const rd = f => fs.existsSync(path.join(d, f)) ? fs.readFileSync(path.join(d, f), 'utf8') : '', P = (() => { try { return JSON.parse(rd('project.json') || '{}') } catch { return {} } })(), kind = String((P.picks || {}).kind || '').toLowerCase(); if (kind) return /documentary/.test(kind);
  return /\b(?:an?|the|our|my|this|short|mini|feature)[ -](?:\w+ )?documentary\b(?!\s+(?:look|style|feel|photo|camera|tone))|\bdocumentary (?:film|series|short|about|on)\b(?!\s+(?:look|style|feel))/i.test(P.title + '\n' + rd('brief.md').replace(/<!--[\s\S]*?-->/g, '').replace(/^\*\*Look:.*$/gm, ''));
}
function docCheck(d) {
  const f = path.join(d, 'documentary.md'), has = fs.existsSync(f); if (!has && !isDoc(d)) return { on: false, probs: [] };
  if (!has) return { on: true, probs: [`this film is a documentary and there is no documentary.md: node scripts/rights.mjs --documentary "${d}" writes the consent log and the archive log to fill in. Not a documentary? node scripts/project.mjs pick kind explainer "${d}"`] };
  const probs = [], sheet = fs.readFileSync(path.join(d, 'documentary.md'), 'utf8').replace(/<!--[\s\S]*?-->/g, ''), rt = fs.existsSync(path.join(d, 'rights.md')) ? fs.readFileSync(path.join(d, 'rights.md'), 'utf8') : '', T = tables(sheet), get = h => (T.tables.find(t => t.h.toLowerCase().startsWith(h))?.rows || []).filter(r => r[0]), none = c => !c || /^(-|\?|tbd|todo)$/i.test(c), key = s => String(s).toLowerCase().replace(/\s+/g, ' ').trim(), today = new Date().toISOString().slice(0, 10);
  const log = get('consent'), people = peopleIn(rt).filter(r => r.name && r.name !== '-' && readAnswer(r.answer, r.name) !== 'invented');
  for (const [who, yes = '', to = '', paper = '', shown = ''] of log) {
    if (/withdr[ae]w|revoked|took it back/i.test(yes)) { probs.push(`${who}: consent withdrawn (${yes}): take them out of every version, and out of the archive copies you may still publish`); continue }
    if (readAnswer(yes, who) !== 'yes') probs.push(`${who}: no signed release ("${yes}"): write it as ${WRITE}, the day they signed`); if (none(to)) probs.push(`${who}: what did they agree to? This film only, festivals, online, other languages: a yes to nothing in particular protects nobody`);
    if (none(paper)) probs.push(`${who}: where is the paper?`); else if (/^[\w./ \\-]+\.\w{2,4}$/.test(paper) && !fs.existsSync(path.resolve(d, paper))) probs.push(`${who}: ${paper} is not there: a release nobody can find is no release`);
    if (/promis/i.test(shown) && !/\d{4}-\d{2}-\d{2}/.test(shown)) probs.push(`${who}: you promised to show them their part before it is out: show them, then write the date`); if (!people.some(p => key(p.name) === key(who))) probs.push(`${who} is in the consent log and not under People and voices in rights.md: add the row, the face and voice checks read it there`);
  }
  for (const p of people) if (!log.some(r => key(r[0]) === key(p.name))) probs.push(`${p.name} is on the rights sheet and not in the consent log (documentary.md)`);
  const clips = get('archive'), all = ['assets', 'make', 'edit'].flatMap(s => walk(path.join(d, s))).map(x => path.basename(x).toLowerCase());
  for (const [clip, what = '', from = '', until = '', real = '', at = ''] of clips) {
    if (/^not used$/i.test(at)) continue; if (!all.includes(path.basename(clip.replace(/`/g, '')).toLowerCase())) probs.push(`${clip}: no file of that name in assets/, make/ or edit/`);
    if (!/\b(1[789]\d\d|20\d\d)\b|\b(date|year) (is )?(not known|unknown)\b/i.test(what)) probs.push(`${clip}: what does it show, where and when? Write the year, or "date unknown" (and say so in the film if it matters)`); if (none(from)) probs.push(`${clip}: from which archive, and its number there?`);
    const end = (until.match(/\d{4}-\d{2}-\d{2}/) || [])[0]; if (end ? end < today : !/no end|public domain|forever|perpetual|own/i.test(until)) probs.push(end ? `${clip}: its licence ran out on ${end}: renew it or cut the clip` : `${clip}: until when is it licensed? A date, or "no end"`);
    if (!/^real\b/i.test(real) && !/label/i.test(real)) probs.push(`${clip}: ${real || 'real or made?'}: a made scene in a documentary says so on screen. Add the label, then write "${real || 'reconstruction'}, labelled"`); if (!/\d+:\d\d/.test(at)) probs.push(`${clip}: where in the film is it (m:ss)? Or "not used"`);
  }
  for (const [a, kind = '', , lic = '', , , dec = ''] of table(rt, '| Asset')) if (/^footage$/i.test(kind) && !/^(my own|own|mine)\b/i.test(lic) && !/^(rejected|not used)$/i.test(dec) && !clips.some(r => key(r[0]) === key(a))) probs.push(`${a} is footage on the rights sheet and not in the archive log (documentary.md)`);
  return { on: true, probs, n: `${log.length} people, ${clips.length} clips` };
}

const DISCLOSE = {
  youtube: ['AI: tick "altered or synthetic content" when realistic people, places or events were made or changed by AI (a real person saying what they did not, a real place changed, a made-up real-looking event). Not needed for clearly unreal, animated or stylised work, colour, captions or script help.', 'Paid promotion: tick "includes paid promotion" in Details for any sponsor, free product or paid mention, and say it in the video.', 'Made for kids: answer truthfully in Audience; it turns off comments and personalised ads.', 'Music: use YouTube Audio Library or a licence you can prove; Content ID claims can take the ad money.'],
  tiktok: ['AI: turn on "AI-generated content" for realistic AI pictures, video or voices; TikTok may also add the label itself from content credentials.', 'Paid promotion: turn on the "branded content" or "your brand" switch, and say it.', 'Music: TikTok\'s Commercial Music Library for business accounts and branded posts; the full sound library is for personal, non-commercial posts.'],
  instagram: ['AI: Meta adds "AI info" labels and asks you to label realistic AI video and audio yourself.', 'Paid promotion: use the "paid partnership" label and tag the brand.', 'Music: in-app music is licensed for use inside Instagram only.'],
  facebook: ['AI: Meta adds "AI info" labels and asks you to label realistic AI video and audio yourself.', 'Paid promotion: use the "paid partnership" label and tag the brand.', 'Music: in-app music is licensed for use inside Facebook only; Rights Manager claims block or take earnings.'],
};

// What a video says, read against the Safety lines of guides/rights.md. Odysseus's own word lists (written 2026-12-21; no platform page
// was read for them: scripts/fresh.json). Idea from liuxingqitd/content-risk-detector (MIT): a script is checked before it is posted.
const ILL = 'cancer|diabetes|depression|anxiety|adhd|autism|arthritis|acne|eczema|alzheimer\'?s|dementia|asthma|covid|hiv|aids|obesity|baldness|hair loss|high blood pressure|heart disease|tumou?rs?|infections?|diseases?|illness(?:es)?';
const RISK = [
  ['health', 'a health claim. Platforms remove medical claims that go against health authorities: say what one named study found, with its source in facts.md, or cut it', [
    new RegExp(`\\b(?:cures?|cured|heals?|healed|reverses?|reversed|eliminates?|gets? rid of)\\s+(?:your\\s+|the\\s+|all\\s+|any\\s+)?(?:${ILL})\\b`, 'i'),
    /\b(?:doctors?|big pharma) hate\b|\b(?:doctors?|big pharma|they)\s+(?:don'?t want you to know|won'?t tell you)\b/i,
    /\b(?:stop|quit|throw away|ditch|you don'?t need)\s+(?:taking\s+)?(?:your\s+)?(?:medication|medicine|meds|insulin|antidepressants|chemo(?:therapy)?|vaccines?)\b/i,
    /\binstead of (?:seeing |going to )?(?:a |your |the )?(?:doctor|chemo(?:therapy)?|medication|medicine|vaccine|surgery)\b/i,
    /\b(?:miracle|secret) (?:cure|pill|remedy|treatment)\b/i, /\blose \d+ ?(?:kg|kilos?|lbs?|pounds?|stone) in \d+ (?:days?|weeks?)\b/i, /\bno side effects\b/i]],
  ['money', 'a promised result with money. Say what happened in one named case, with its number, or cut it', [
    /\bguaranteed (?:income|returns?|profits?|results?|approval|wins?|money)\b/i, /\b(?:risk[- ]free|zero risk|you (?:can'?t|cannot) lose)\b/i, /\bget rich (?:quick|fast|overnight)\b/i,
    /\b(?:make|earn) \$?\d[\d,.]*k? (?:a|per|every) (?:day|week|month|hour)\b/i, /\bdouble your (?:money|income|investment)\b/i]],
  ['danger', 'something a viewer could copy and get hurt. Show the safe way, or say plainly not to copy it', [
    /\btry this at home\b/i, /\b(?:mix|mixing|combine|combining) (?:bleach|ammonia) (?:and|with) (?:ammonia|bleach|vinegar|alcohol)\b/i,
    /\b(?:without|no need for|no need to wear|(?:you )?don'?t need|skip the|skip your) (?:a |an |any |the |your )?(?:mask|respirator|gloves|goggles|safety glasses|helmet|harness|seat ?belt|life ?jacket|eye protection|hearing protection|electrician|permit)\b/i,
    /\b(?:with|while|leave|leaving) the (?:power|mains|breaker|gas) (?:still )?on\b/i, /\bwithout (?:turning|switching|shutting) off the (?:power|mains|breaker|gas|water)\b/i]],
  ['proof', 'a proof word with no proof beside it. Name the study or the body that said so (facts.md), or cut the word', [
    /\b(?:clinically|scientifically|medically) proven\b/i, /\bdoctor[- ]recommended\b/i, /\bfda[- ]approved\b/i, /(?:^|[^\d.])100 ?% (?:safe|guaranteed|effective)\b/i]],
  ['off-platform', 'sending viewers to another app or a phone number. Chinese platforms limit this (not read on their own pages here: read the platform\'s rule before posting)', [
    /\b(?:wechat|weixin|whatsapp|telegram|qq)\b|微信|加我|私信/i, /\b(?:dm|text|message|call) me (?:on|at)\b/i, /(?<![\d-])\+?\d(?:[ -]?\d){9,13}(?![\d-])/]]
];
const CHINA = ['douyin', 'xiaohongshu', 'bilibili', 'kuaishou', 'channels'];
// a safe-way line ("never work with the power on", "do not try this at home") is the opposite of the fault
const NOT = /\b(?:don'?t|do not|never|not|nobody should|no one should)\b[^.!?]{0,60}$/i;
function riskLines(text, { china = false } = {}) {
  const out = [];
  String(text || '').split(/\r?\n/).forEach((line, i) => {
    if (!line.trim() || line.trim().startsWith('#')) return;
    for (const [kind, why, res] of RISK) {
      if (kind === 'off-platform' && !china) continue;
      for (const re of res) { const m = re.exec(line); if (!m) continue; if (kind === 'danger' && !/^\W*(?:you )?don'?t need|^\W*no need/i.test(m[0]) && NOT.test(line.slice(0, m.index))) continue; out.push({ n: i + 1, kind, quote: m[0].trim(), line: line.trim(), why }); break }
    }
  });
  return out;
}
const flat = l => String(l).toLowerCase().replace(/\s+/g, ' ').replace(/^[\s"'“”]+|[\s"'“”.!?]+$/g, '');
// the risky lines of the script that the sheet does not keep with a reason ("## Risky lines kept": | the whole line | why it is fine |)
function riskOpen(sheetText, script, opt) {
  const kept = table(sheetText || '', '| Line').filter(r => r[0] && r[1] && !/^[-?\s]*$/.test(r[1])).map(r => flat(r[0]));
  return riskLines(script, opt).filter(h => !kept.includes(flat(h.line)));
}
const riskSay = (h, file) => `${file} line ${h.n}: "${h.quote}": ${h.why}. To keep it on purpose, in the maker's words: add "## Risky lines kept" to the sheet with | ${h.line} | why it is fine |`;

const rows = t => t.split(/\r?\n/).filter(l => /^\|/.test(l) && !/^\|\s*-/.test(l)).map(l => l.split('|').slice(1, -1).map(c => c.trim()));
function table(t, head) { const i = t.indexOf(head); if (i < 0) return []; const after = t.slice(i); const end = after.slice(1).search(/\n## /); return rows(end < 0 ? after : after.slice(0, end + 1)).slice(1); }
const label = (t, k) => { const m = t.replace(/<!--[\s\S]*?-->/g, '').match(new RegExp(`\\*\\*${k}[^*]*:\\*\\*\\s*([^\\n]*)`, 'i')); return m ? m[1].trim().toLowerCase() : ''; };

// ---- the project's one rights choice (rightspolicy.mjs says where it is kept)
const DANGER = 'The risk: the platform can mute, block or take down the video, its owner can claim the money it earns or file a strike (three close a YouTube channel), and you can be asked to pay. Odysseus cannot clear it for you: the permission is yours to get.';
const readP = d => { try { const p = JSON.parse(fs.readFileSync(path.join(d, 'project.json'), 'utf8').replace(/^\uFEFF/, '')); return p && typeof p === 'object' && !Array.isArray(p) ? p : null; } catch { return null; } };
const homeOf = from => { let x = path.resolve(from || '.'); for (let i = 0; i < 5; i++) { if (fs.existsSync(path.join(x, 'project.json'))) return x; const up = path.dirname(x); if (up === x) break; x = up; } return ''; };
const ASK_COPY = 'Ask the maker once, in plain words: "Copyright free only, or do you choose to use copyrighted material, knowing the video can be muted, blocked or taken down?" and record their answer as they wrote it';
const wordKey = d => keysAt('rights', d), kept = (d, r) => (readSaid().rights || []).filter(x => places(d).includes(x.project) && x.at === r.at).at(-1);
// the choice every check uses: { rights, creditOk, chosen, copyrighted, money, dir, note, words, date }
export function choiceOf(from) {
  const d = homeOf(from), p = d ? readP(d) : null, s = savedRights(p), r = s.said, base = { rights: s.rights === 'licensed' ? 'licensed' : 'copyright-free', creditOk: s.creditOk, chosen: !!s.rights, copyrighted: false, money: !!p?.money, dir: d, note: d && !p ? `${path.join(d, 'project.json')} cannot be read, so nothing is chosen` : '' };
  if (s.rights !== 'copyrighted') return base;
  // a record the maker's words are not behind is no choice: written into the file by hand, or its words are not in the chat it names.
  // Proof is the chat itself, or the note kept in the maker's own file when the words were checked (a chat log is cleared away one day)
  const logged = (p.overrides || []).some(x => x.by === 'rights.mjs --choose' && x.because === r.words), S = r.chat ? chose(r.words, { chats: [r.chat], key: wordKey(d) }) : {}, K = kept(d, r);
  if (unclear(r.words) || !r.date || !logged || !(S.said || K)) return { ...base, note: 'project.json says copyrighted, but not as a choice the maker made (rights.mjs --choose records it), so it does not count' };
  const here = process.env.CLAUDE_CODE_SESSION_ID, no = K?.ended || S.ended || (here && here !== r.chat && chose(r.words, { chats: [here], from: r.at || r.date }).ended);
  if (no) { if (K && !K.ended) try { const f = readSaid(); f.rights = f.rights.map(x => x.project === K.project && x.at === K.at ? { ...x, ended: true } : x); writeSaid(f); } catch {} // remembered for the chats after this one
    return { ...base, note: 'the maker chose copyrighted material, and something they typed later takes it back, so it is copyright free again. If that is not what they meant, ask them once more' }; }
  return { ...base, rights: 'copyrighted', copyrighted: true, words: r.words, date: r.date };
}
export function rightsLine(from) {
  const c = choiceOf(from), by = c.creditOk ? ', CC BY with its credit line' : '';
  return c.copyrighted ? `Rights: copyrighted material allowed, the maker's own choice (${c.date}: "${c.words}").` : c.rights === 'licensed' ? 'Rights: licensed (each item with a licence and proof).' : `Rights: copyright free (${c.note || `music, sounds, pictures, fonts, footage and AI models all need a clean licence${by}`}).`;
}
export function choose(dir, what, words, { env = process.env, tty = atKeys() && !!process.stdout.isTTY, creditOk } = {}) {
  const d = homeOf(dir) || path.resolve(dir), p = readP(d) || { title: path.basename(d) }, today = new Date().toISOString().slice(0, 10), save = () => fs.writeFileSync(path.join(d, 'project.json'), JSON.stringify(p, null, 2) + '\n');
  if (!fs.existsSync(d)) return { ok: false, say: `No folder ${d}.` };
  if (fs.existsSync(path.join(d, 'project.json')) && !readP(d)) return { ok: false, say: `Nothing recorded and nothing changed: ${path.join(d, 'project.json')} cannot be read (a missing bracket, or a comma too many). Mend that file, or put back its last good copy, then run this again.` };
  if (creditOk !== undefined && creditOk !== true) p.creditOk = /^(y|yes|true)$/i.test(String(creditOk));
  const plainChoice = /^(copyright[ -]?)?free$/i.test(what) ? 'copyright-free' : /^licen[cs]ed$/i.test(what) ? 'licensed' : '';
  if (plainChoice) { setRights(p, plainChoice); save(); return { ok: true, say: `Recorded. ${rightsLine(d)}` }; }
  if (!/^copyrighted$/i.test(what)) return { ok: false, say: 'The choice is copyright-free, licensed or copyrighted: rights.mjs --choose copyright-free --project <folder>' };
  const w = String(words || '').trim(), no = unclear(w), id = env.CLAUDE_CODE_SESSION_ID || '', at = new Date().toISOString(), not = 'Not recorded, the project stays as it was: ', terminal = `The maker runs this line in their own terminal: node ${path.join(SCRIPTS, 'rights.mjs')} --choose copyrighted --project "${d}" --words "${w}"`;
  if (no) return { ok: false, say: `${not}${no}. ${ASK_COPY}: rights.mjs --choose copyrighted --project ${d} --words "<their own words>"` };
  let how = 'typed in a terminal';
  if (id || env.CLAUDECODE) {
    const S = chose(w, { chats: [id], key: wordKey(d) });
    if (!S.read) return { ok: false, say: `${not}an assistant is running this and its chat cannot be read, so nobody can see that the maker said it. ${terminal}` };
    if (S.said && S.ended) return { ok: false, say: `${not}the maker wrote that, and something they typed later takes it back. The later word counts. ${ASK_COPY}` };
    if (S.used) return { ok: false, say: `${not}the maker said that about something else, and one yes counts for one thing. ${ASK_COPY}` };
    if (!S.said) return { ok: false, say: `${not}"${w}" is not in any message the maker wrote in this chat, as a whole sentence. An assistant never makes this choice. ${ASK_COPY}` };
    how = 'their message in this chat';
  } else if (!tty) return { ok: false, say: `${not}this did not come from a person at a terminal, and there is no chat to read, so nobody can see that the maker said it. ${terminal}` };
  try { const s = readSaid(); s.rights = [...(s.rights || []).filter(x => !places(d).includes(x.project)), { project: place(d), at }]; writeSaid(s); } catch {}
  setRights(p, 'copyrighted', { words: w, date: today, at, how, ...(id ? { chat: id } : {}) });
  p.overrides = [...(p.overrides || []), { date: today, stage: 'rights', by: 'rights.mjs --choose', because: w }]; // shown to the maker at the next stop and in project.mjs status
  save(); return { ok: true, say: `Recorded as the maker's own choice: copyrighted material is allowed in this project ("${w}").\n${DANGER}\nBack to copyright free: rights.mjs --choose copyright-free --project ${d}` };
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
// the layers mix.mjs saves beside a mix, by their exact bytes: each stands under the file it was made from (sound/mix-stems.json, "from"). A file
// put in a layer's place has other bytes, so it stands under its own name
export function mixedFrom(d) {
  const home = path.join(d, 'sound'), out = new Map(); let j; try { j = JSON.parse(fs.readFileSync(path.join(home, 'mix-stems.json'), 'utf8')); } catch { return out; }
  for (const x of Object.values(j || {})) { const f = x?.file && path.join(home, path.basename(x.file)); if (f && x.from && fs.existsSync(f) && shaOf(f) === x.sha256) out.set(slash(path.relative(d, f)), slash(path.resolve(home, x.from))); }
  return out;
}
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
  const layer = mixedFrom(d), of = f => { const n = slash(path.relative(d, f)), from = layer.get(n); return from ? (MADE.test(path.posix.basename(from)) ? '' : slash(path.relative(d, from)).replace(/^(\.\.\/)+(.*\/)?/, '')) : n; };
  return [...new Set([...inside, ...fonts].map(of).filter(Boolean))].map(name => ({ name }));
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
  const line = C.copyrighted ? `${rightsLine(d)}${wrong.length ? ` Not cleared: ${wrong.map(([a]) => a).slice(0, 12).join(', ')}.` : ''}` : `Rights: ${C.rights === 'licensed' ? 'licensed' : 'copyright free'}, ${found.size ? `${found.size} item${found.size === 1 ? '' : 's'}${bad.length ? '' : `, each with a ${C.rights === 'licensed' ? 'licence and proof' : 'clean licence'}`}` : 'nothing here that needs a licence row'}.`;
  const fix = `Give each a row in ${sf} with its true licence and proof (one row can cover a folder: "make/"), or replace it. Only if the maker knowingly chooses copyrighted material: ask them, then node ${path.join(SCRIPTS, 'rights.mjs')} --choose copyrighted --project ${d} --words "<their own words>"`;
  return { bad, line, fix, say: bad.length ? `this project is ${C.copyrighted ? 'open to copyrighted material, but' : C.rights === 'licensed' ? 'licensed (each item needs a licence and proof), and' : 'copyright free and'} ${bad.length === 1 ? 'one item stops' : bad.length + ' items stop'} its release: ${show.join(' | ')}. ${C.note ? C.note + '. ' : ''}${fix}` : '' };
}

// C: the project's choice (choiceOf), or { rights, creditOk }; script: the script beside the sheet, read for risky lines
function check(t, money, C = {}, script = '', opt) {
  const probs = [], ok = [], faults = [], held = [];
  if (!C?.rights) C = { ...(C || {}), rights: 'copyright-free' };
  if (!C.chosen && C.chosen !== undefined) ok.push(ASK);
  if (script) { const open = riskOpen(t, script, opt), kept = riskLines(script, opt).length - open.length; for (const h of open) probs.push(riskSay(h, 'script.txt')); if (kept) ok.push(`${kept} risky line(s) of the script kept with a reason (Risky lines kept): read the reasons again before posting`); }
  const assets = assetRows(t);
  if (!assets.length) probs.push('no assets listed: list every file you did not make from nothing (even "my own" ones that use a tool)');
  for (const [a, kind = '', src = '', lic = '', proof = '', credit = '', decision = ''] of assets) {
    const L = lic.toLowerCase(), K = kind.toLowerCase(), own = isOwn(lic), D = decision.toLowerCase();
    if (D && D !== '-' && !DECISIONS.includes(D)) probs.push(`${a}: decision "${decision}" is not one of ${DECISIONS.join(', ')}`);
    if (D === 'unresolved') { const m = 'unresolved: clear it (licence and proof) or replace it before publishing'; probs.push(`${a}: ${m}`); held.push([a, [m]]); continue; }
    if (D === 'rejected' || D === 'not used') { faults.push([a, []]); continue; } // out of the film: nothing to clear
    if (K && !KINDS.includes(K)) probs.push(`${a}: kind "${kind}" is not one of ${KINDS.join(', ')}`);
    const F = licenceFaults(lic, { money, why: credit + ' ' + src, kind: K, rights: C.rights, creditOk: C.creditOk });
    if (F[0] !== 'no licence') {
      if (!own && /public domain/.test(L) && !/\d{4}|nasa|government|cc0|expired|before/.test(L + ' ' + proof)) F.push('public domain, but why? Add the year or the reason');
      if (!own && (!proof || proof === '-')) F.push('no proof (link, dated screenshot, invoice or email)');
      if (!own && needsCredit(lic) && (!credit || credit === '-')) F.push(`${lic} needs a credit line`);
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
  const loose = argv.slice(argv.indexOf('--choose') + 2).find((a, i, A) => !a.startsWith('--') && !(A[i - 1] || '').startsWith('--')); // a folder given with no --project before it is still the project, never quietly this folder
  const r = choose(o.project && o.project !== true ? o.project : loose || '.', String(o.choose), o.words === true ? '' : o.words, { creditOk: o['credit-ok'] });
  (r.ok ? console.log : console.error)(r.say); process.exit(r.ok ? 0 : 2);
} else if (o.release) {
  const d = o.release === true ? '.' : o.release; if (!fs.existsSync(d)) { console.error('No folder ' + d); process.exit(1); }
  const r = release(d); console.log(r.line);
  if (r.bad.length) { console.log('NOT CLEARED FOR RELEASE:\n- ' + r.bad.join('\n- ') + '\nNext: ' + r.fix); const c = choiceOf(d); if (c.note) console.log('Note: ' + c.note + '.'); process.exit(2); }
} else if (argv[0] === 'test') { // node scripts/rights.mjs test: the risk check and the sheet check, one planted fault each
  let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.error('FAIL ' + m) } }, one = (t, kind, re, opt) => { const r = riskLines(t, opt); return r.length === 1 && r[0].kind === kind && re.test(r[0].quote) };
  const good = 'In 1919 a tank of molasses burst in Boston.\nDoctors once thought leeches could cure a fever.\nHe earned three dollars a day.\nDo not try this at home.\nNever work with the power on.\nWear a mask and gloves for this part.\nThe study found no risk to the fish.';
  ok(riskLines(good).length === 0, 'risk: a plain script, history and safe-way lines included, has no line to read (got ' + JSON.stringify(riskLines(good)[0]) + ')');
  ok(one('Hello.\nThis tea cures diabetes in a week.', 'health', /cures diabetes/) && riskLines('Hello.\nThis tea cures diabetes in a week.')[0].n === 2, 'risk: "cures diabetes" is a health claim, named with its line number');
  ok(one('You can stop taking your medication.', 'health', /stop taking your medication/) && one('This is what doctors don\'t want you to know.', 'health', /doctors don't want you to know/) && one('Lose 10 kg in 7 days.', 'health', /lose 10 kg in 7 days/i), 'risk: stopping medicine, "doctors don\'t want you to know" and a weight promise are health claims');
  ok(one('Guaranteed approval for every driver.', 'money', /guaranteed approval/i) && one('You can make $500 a day with this.', 'money', /make \$500 a day/) && one('It is risk-free.', 'money', /risk-free/), 'risk: guaranteed approval, a daily income and "risk-free" are money promises');
  ok(one('Go on, try this at home.', 'danger', /try this at home/) && one('You don\'t need a mask for this.', 'danger', /don't need a mask/) && one('I changed the socket with the power on.', 'danger', /with the power on/) && one('Mix bleach with ammonia for a stronger cleaner.', 'danger', /mix bleach with ammonia/i), 'risk: copying a stunt, skipping safety gear, live power and a toxic mix are danger lines');
  ok(one('It is clinically proven.', 'proof', /clinically proven/) && one('100% safe for children.', 'proof', /100% safe/), 'risk: "clinically proven" and "100% safe" are proof words');
  ok(riskLines('Add me on WeChat for the list.').length === 0 && one('Add me on WeChat for the list.', 'off-platform', /wechat/i, { china: true }), 'risk: sending viewers to another app is looked for only when a China platform is named');
  ok(riskLines('They hate the cold.\nOn 2026-06-21 the tank burst, 2 300 000 gallons of it.', { china: true }).length === 0 && one('Call 138 0013 8000 for the list.', 'off-platform', /138 0013 8000/, { china: true }), 'risk: "they hate", a date and a big number are not faults; a phone number is, on a China platform: ' + JSON.stringify(riskLines('They hate the cold.\nOn 2026-06-21 the tank burst, 2 300 000 gallons of it.', { china: true }).map(h => h.quote)));
  ok(riskLines('This tea cures diabetes. It is risk-free.').length === 2, 'risk: two kinds in one line are both named');
  const sheet = (rows) => '# Rights\n\n| Asset | Kind | Source | Licence | Proof | Credit |\n|---|---|---|---|---|---|\n| voice.wav | voice | my own recording | my own | - | - |\n\n## Labels\n\n**AI made or changed something that looks real:** no\n\n**Paid promotion, free product or affiliate links:** no\n' + (rows ? '\n## Risky lines kept\n\n| Line | Why it is fine |\n|---|---|\n' + rows + '\n' : '');
  const scr = 'A calm opening.\nIn 1850 a salesman said his tonic cures cancer.\nIt did not.';
  const P = { rights: 'copyright-free', creditOk: false }; // the maker's policy: main's rule, checked beside the script
  ok(check(sheet(), false, P).probs.length === 0, 'sheet: a sound sheet with no script passes untouched');
  ok(check(sheet(), false, P, good).probs.length === 0, 'sheet: a sound sheet beside a plain script passes untouched');
  { const p = check(sheet(), false, P, scr).probs; ok(p.length === 1 && /script\.txt line 2/.test(p[0]) && /cures cancer/.test(p[0]) && /Risky lines kept/.test(p[0]), 'sheet: a risky line in the script beside the sheet is a problem, with its line, its words and the way to keep it: ' + JSON.stringify(p)); }
  ok(check(sheet('| In 1850 a salesman said his tonic cures cancer. | a quoted false claim from 1850, said to be false in the next line; source in facts.md |'), false, P, scr).probs.length === 0 && check(sheet('| In 1850 a salesman said his tonic cures cancer. | a quoted false claim from 1850 |'), false, P, scr).ok.some(x => /1 risky line\(s\) of the script kept/.test(x)), 'sheet: a line kept with its reason passes, and the sheet says one was kept');
  ok(check(sheet('| In 1850 a salesman said his tonic cures cancer. | - |'), false, P, scr).probs.length === 1 && check(sheet('| In 1850 a salesman said his tonic cures cancer. |  |'), false, P, scr).probs.length === 1, 'sheet: a kept line with no reason is still a problem');
  ok(check(sheet('| a calm opening | fine |'), false, P, scr).probs.length === 1, 'sheet: a reason given for another line keeps nothing');
  ok(check(sheet('| In 1850 a salesman said his tonic cures cancer. | a quoted false claim from 1850 |'), false, P, scr + '\nThis new tea cures cancer too.').probs.length === 1, 'sheet: keeping one line does not keep a second line with the same words');
  { const p = check(sheet(), false, null, scr).probs; const q = check(sheet(), false, { rights: 'copyright-free', chosen: false }, scr).ok; ok(p.length === 1 && q.includes(ASK) && /script\.txt line 2/.test(p[0]), 'sheet: a project with no rights choice and a risky line is told both, and only the line stops it: ' + JSON.stringify(p)); }
  { // a documentary: the consent log and the archive log, one planted fault each
    const dd = fs.mkdtempSync(path.join(os.tmpdir(), 'doc test ')), W = (f, t) => { fs.mkdirSync(path.dirname(path.join(dd, f)), { recursive: true }); fs.writeFileSync(path.join(dd, f), t) }, R = (people = '| Ana Ruiz | 0:12 | yes, 2026-12-01 | releases/ana.pdf |', assets = '| harbour-1931.mp4 | footage | City Archive | public domain, 1931 | letter.pdf | - |') => W('rights.md', '# Rights\n\n| Asset | Kind | Source | Licence | Proof | Credit |\n|---|---|---|---|---|---|\n' + assets + '\n\n## People and voices\n\n| Who | In which shot | Consent | Where it is kept |\n|---|---|---|---|\n' + people + '\n');
    const D = (c, a) => W('documentary.md', DOC.replace(/<!--[\s\S]*?-->\n/g, '').replace(/(\| Who \|.*\n\|[-|]+\n)/, '$1' + c + '\n').replace(/(\| Clip \|.*\n\|[-|]+\n)/, '$1' + a + '\n')), C = '| Ana Ruiz | yes, 2026-12-01 | this film, festivals and online | releases/ana.pdf | yes, 2026-12-10 |', A = '| harbour-1931.mp4 | the harbour, 1931 | City Archive | no end | real | 0:40 |', one = (re, m) => { const p = docCheck(dd).probs; ok(p.length === 1 && re.test(p[0]), m + ' (got ' + p.length + ': ' + p.join(' / ') + ')') };
    W('project.json', '{"title":"A knife explainer"}'); W('brief.md', '# Brief\n**Look:** documentary-photography\n'); ok(!docCheck(dd).on, 'doc: a film that only looks like a documentary is not asked for the logs');
    W('brief.md', '# Brief\n\nA short documentary about the harbour.\n'); R(); one(/no documentary\.md/, 'doc: a documentary with no logs is told how to start them'); W('project.json', '{"title":"T","picks":{"kind":"explainer"}}'); ok(!docCheck(dd).on, 'doc: the maker can say it is not one'); W('project.json', '{"title":"T","picks":{"kind":"documentary"}}');
    W('releases/ana.pdf', 'x'); W('assets/harbour-1931.mp4', 'x'); D(C, A); ok(docCheck(dd).on && !docCheck(dd).probs.length, 'doc: sound logs pass untouched: ' + docCheck(dd).probs.join(' / '));
    D(C.replace('yes, 2026-12-01', 'withdrawn 2026-12-12'), A); one(/Ana Ruiz.*take them out of every version/, 'doc: a consent taken back is named'); { const q = spawnSync(process.execPath, [fileURLToPath(import.meta.url), '--check', path.join(dd, 'rights.md')], { encoding: 'utf8' }); ok(q.status === 2 && /READ the documentary logs/.test(q.stdout) && /take them out of every version/.test(q.stdout), 'doc: rights.mjs --check reads the logs by itself: ' + q.stdout.slice(0, 200)); } D(C.replace('releases/ana.pdf', 'releases/anna.pdf'), A); one(/releases\/anna\.pdf is not there/, 'doc: a release that is not on the disk is named'); D(C.replace('yes, 2026-12-10', 'promised'), A); one(/promised to show/, 'doc: a promise to show them their part, not kept, is named'); D(C.replace('this film, festivals and online', ''), A); one(/what did they agree to/, 'doc: a consent to nothing in particular is named');
    R('| Ana Ruiz | 0:12 | yes, 2026-12-01 | releases/ana.pdf |\n| Ben Oyelaran | 1:10 | yes, 2026-12-02 | releases/ben.pdf |'); D(C, A); one(/Ben Oyelaran.*not in the consent log/, 'doc: a person on the rights sheet and not in the log is named'); R(); D(C + '\n| Cy Lund | yes, 2026-12-03 | this film | paper, in the office folder | not asked |', A); one(/Cy Lund.*not under People/, 'doc: a person in the log and not on the rights sheet is named');
    D(C, A.replace('the harbour, 1931', 'the harbour')); one(/harbour-1931\.mp4.*when/, 'doc: archive with no date is named'); D(C, A.replace('no end', '2020-01-01')); one(/ran out on 2020-01-01/, 'doc: a licence that has run out is named'); D(C, A.replace('| real |', '| reconstruction |')); one(/reconstruction.*says so on screen/, 'doc: a made scene passed off as archive is named'); D(C, A.replace('| real |', '| reconstruction, labelled |')); ok(!docCheck(dd).probs.length, 'doc: a labelled reconstruction passes'); D(C, ''); one(/harbour-1931\.mp4.*not in the archive log/, 'doc: footage on the rights sheet and not in the log is named'); D(C, A.replace('| 0:40 |', '| |')); one(/where in the film/, 'doc: archive with no time in the film is named'); D(C, A.replace('harbour-1931.mp4', 'harbor.mp4') + '\n' + A); one(/harbor\.mp4.*no file/, 'doc: a logged clip with no file is named');
    fs.rmSync(dd, { recursive: true, force: true });
  }
  console.log(bad ? 'rights self-test: ' + bad + ' failed' : 'rights self-test: ok'); process.exit(bad ? 1 : 0);
} else if (o.documentary) {
  const f = path.join(o.documentary === true ? '.' : String(o.documentary), 'documentary.md'); if (!fs.existsSync(path.dirname(f))) { console.error(`No folder ${path.dirname(f)}`); process.exit(1) } if (fs.existsSync(f)) console.log(`${f} already exists: fill it in, then rights.mjs --check.`); else { fs.writeFileSync(f, DOC); console.log(`Wrote ${f}: a row for every person and every clip that is not yours, then rights.mjs --check ${path.join(path.dirname(f), 'rights.md')}`) }
} else if (o.sheet) {
  const f = o.sheet === true ? 'rights.md' : o.sheet;
  if (fs.existsSync(f)) { console.error(`${f} already exists.`); process.exit(1); }
  fs.writeFileSync(f, SHEET); console.log(`wrote ${f}: one row per asset, then rights.mjs --check ${f}`);
} else if (o.scan) {
  const d = o.scan === true ? '.' : o.scan, sheet = path.join(d, 'rights.md'), t = fs.existsSync(sheet) ? fs.readFileSync(sheet, 'utf8').toLowerCase() : '';
  const fl = ['assets', 'make', 'sound'].flatMap(s => walk(path.join(d, s))).map(f => path.relative(d, f));
  const layer = mixedFrom(d), R = assetRows(t), missing = fl.filter(f => { const n = layer.get(slash(f)) || f; return slash(f) !== 'sound/mix-stems.json' && !t.includes(path.basename(n).toLowerCase()) && !rowFor(R, n); });
  if (!fs.existsSync(sheet)) console.log(`No rights.md yet: rights.mjs --sheet ${path.join(d, 'rights.md')}`);
  console.log(missing.length ? `${missing.length} of ${fl.length} files are not on the rights sheet:\n${missing.map(f => '  ' + f).join('\n')}` : `All ${fl.length} files are on the rights sheet.`);
  process.exit(missing.length ? 2 : 0);
} else if (o.check) {
  const f = o.check; if (!fs.existsSync(f)) { console.error(`No ${f}. Start one: rights.mjs --sheet ${f}`); process.exit(1); }
  const sf = path.join(path.dirname(f), 'script.txt'), china = String(o.for || '').toLowerCase().split(',').some(k => CHINA.includes(k.trim())); // the script beside the sheet is read by itself
  const C0 = choiceOf(path.dirname(path.resolve(f))), flag = pickPolicy(o.policy, o['credit-ok'], C0.dir && C0.chosen ? C0 : null), C = flag && flag !== C0 ? { ...C0, rights: flag.rights, creditOk: flag.creditOk, chosen: true } : C0;
  const r = check(fs.readFileSync(f, 'utf8'), o.money === undefined ? C.money : /^(y|yes|true)$/i.test(String(o.money)), C, fs.existsSync(sf) ? fs.readFileSync(sf, 'utf8') : '', { china });
  console.log(C === C0 ? rightsLine(C0.dir || path.dirname(path.resolve(f))) : `Rights: ${describe(C)}.`);
  const doc = docCheck(path.dirname(path.resolve(f))); r.probs.push(...doc.probs);
  console.log(`${r.n} assets, ${r.probs.length} problems`);
  console.log(`Rights policy: ${describe(C)}`);
  if (doc.on) console.log(`  READ the documentary logs (documentary.md): ${doc.n || 'none yet'}, ${doc.probs.length} to fix`);
  if (fs.existsSync(sf)) console.log(`  READ script.txt against the Safety lines (rights.mjs --risk): ${r.probs.filter(p => p.startsWith('script.txt line')).length} line(s) to read`);
  for (const p of r.probs) console.log('  FIX  ' + p);
  for (const p of r.ok) console.log('  NOTE ' + p);
  console.log(r.probs.length ? 'Fix these before publishing. guides/rights.md has the licence ladder.' : 'Passes. Check it again the day before posting: licences and platform rules change.');
  process.exit(r.probs.length ? 2 : 0);
} else if (o.risk) {
  const f = o.risk; if (f === true || !fs.existsSync(f)) { console.error(`No ${f === true ? 'file given' : f}. Use: rights.mjs --risk script.txt [--sheet-file rights.md] [--for douyin]`); process.exit(1); }
  const sh = o['sheet-file'] && o['sheet-file'] !== true ? o['sheet-file'] : path.join(path.dirname(f), 'rights.md'), china = String(o.for || '').toLowerCase().split(',').some(k => CHINA.includes(k.trim()));
  const text = fs.readFileSync(f, 'utf8'), all = riskLines(text, { china }), open = riskOpen(fs.existsSync(sh) ? fs.readFileSync(sh, 'utf8') : '', text, { china }), n = text.split(/\r?\n/).filter(l => l.trim() && !l.trim().startsWith('#')).length;
  for (const h of open) console.log('  READ ' + riskSay(h, path.basename(f)));
  if (all.length > open.length) console.log(`  NOTE ${all.length - open.length} line(s) kept with a reason in ${sh}`);
  console.log(`${n} lines read, ${open.length} to read against the platform's rules${china ? '' : ' (sending viewers to another app is only looked for with --for a China platform)'}. This is a word check from guides/rights.md, "Safety lines": it holds no platform's rule text, and a clean result is not a platform's yes.`);
  process.exit(open.length ? 2 : 0);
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
