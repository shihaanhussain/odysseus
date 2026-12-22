#!/usr/bin/env node
// What a project has spent on paid tools, against a cap the maker set. Run --check before every paid call: it says the total
// so far and stops the call when it would go over the cap. Each unit (credits, dollars, Fish credits...) has its own total.
//   node scripts/spend.mjs <project> --cap 2000 [--unit credits]          the maker's limit for this project
//   node scripts/spend.mjs <project> --total 1400 [--unit credits]        a whole batch against the cap: a quote only, it opens nothing
// Free first. A paid call needs four things on record for its shot: the free try, what was wrong with it, the price, the maker's yes.
//   node scripts/spend.mjs <project> --free "Blender" --shot "shot 3" --file make/shot03_free.mp4 --wrong "the water looks like plastic"
//   node scripts/spend.mjs <project> --no-free "<why no free route exists>" --shot "shot 3"
//   node scripts/spend.mjs <project> --ask 140 --tool "Kling 720p" --shot "shot 3" [--tries 2] [--plan "<what changes>"]
//                                      prints the one question for the maker, with everything in it. Asked once a shot
//   node scripts/spend.mjs <project> --check 140 --tool "Kling 720p" --shot "shot 3" [--unit credits]    before a paid call: ok, or exit 2:
//                                      no Greenlight (greenlight.mjs), one of the four missing, two rejected results, or over the cap.
//                                      The yes is read from what the maker typed in the chat's own log; an assistant cannot write it
//   node scripts/spend.mjs <project> --check 40 --tool "<tool>" --shot "<shot>" --pilot "voice take"     a small test before the Greenlight,
//                                      against a pilot the maker allowed (greenlight.mjs pilot): under the pilot's own cap. The --add
//                                      after it counts against that pilot by itself (--pilot "voice take" on --add names it outright)
//   node scripts/spend.mjs <project> --add 140 --tool "Kling 720p" --shot "shot 3" [--what "..."] [--unit credits] [--quoted 120]    after it, log it
//                                      (the price told to the maker is kept beside it; a miss over 20% is said out loud)
//   node scripts/spend.mjs <project> --result kept --tool "Kling 720p" --shot "shot 3" --file make/shot03_v01.mp4
//   node scripts/spend.mjs <project> --result rejected --tool "Kling 720p" --shot "shot 3" --why "the hand melts"
//                                      two rejected results from one tool in a project stop its paid work: change the plan, or the maker says go on
//   node scripts/spend.mjs <project> --add 0 --tool "Kling 720p" --shot "shot 3" --what "failed: timed out"    a call that failed and cost nothing
//   node scripts/spend.mjs <project> --accept "shot 5"                    a try paid with no record: asks the maker, and reads their own yes to it
//   node scripts/spend.mjs --own "Magnific" [--unlimited]                 a tool the maker already pays for; unlimited only in their own words
//   node scripts/spend.mjs <project> --audit                              paid tries with no record, or not judged yet (exit 2)
//   node scripts/spend.mjs <project>                                      every spend, totals and what is left
//   node scripts/spend.mjs --price "seedance 720p"                        what that tool really cost before, across every project
//   node scripts/spend.mjs test
// For the maker only, in a terminal window of their own (where no assistant runs): --answer "shot 3" (answer the question),
//   --own "<tool>" --unlimited, and --free-first off|on (switch this gate off for a project, and back).
// Every --add also goes into the brain folder's prices.jsonl (ODYSSEUS_BRAIN, default ~/.odysseus), so the next quote starts from
// real prices, not a guess: a video reference once doubled a Seedance clip that had been quoted from the price table.
import './oops.js'; // plain-English errors
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { state as greenlight, pilotOf } from './greenlight.mjs';
import { CHAT_ID, NEG, SAID, flat, logFile, readSaid, turns, writeSaid } from './harvest.mjs'; // the chat's own log: what the maker really typed

const here = path.dirname(fileURLToPath(import.meta.url)), argv = process.argv.slice(2), o = {}, pos = [];
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) o[argv[i].slice(2)] = argv[i + 1] === undefined || argv[i + 1].startsWith('--') ? true : argv[++i]; else pos.push(argv[i]);
const str = k => (o[k] && o[k] !== true ? String(o[k]) : ''), num = k => +str(k).replace(/[,$£€]/g, '');
const pj = d => path.join(path.resolve(d), 'project.json');
export const totals = p => (p.spend || []).reduce((t, x) => ({ ...t, [x.unit]: (t[x.unit] || 0) + x.amount }), {});
// the verdict for one more spend: [ok, sentence]
export function verdict(p, amount, unit) {
  const spent = totals(p)[unit] || 0, cap = (p.caps || {})[unit];
  if (cap === undefined) return [false, `No cap set for ${unit} on this project. Ask the maker for one (how many ${unit} at most) before spending.`];
  return spent + amount > cap ? [false, `Over the cap: ${spent} ${unit} spent, this needs ${amount}, the cap is ${cap}. Do not spend. Ask the maker to raise the cap or choose a cheaper way.`]
    : [true, `OK: ${spent} ${unit} spent so far, this ${amount} brings it to ${spent + amount} of ${cap} (${cap - spent - amount} left). Log it after: --add.`];
}

// a quote that missed: the sentence to say, or '' when it was within 20%
export const miss = (quoted, actual) => !(quoted > 0) || Math.abs(actual - quoted) / quoted <= 0.2 ? ''
  : `The quote was ${quoted}, the real price ${actual} (${actual > quoted ? '+' : ''}${Math.round((actual - quoted) / quoted * 100)}%). Tell the maker, and quote from spend.mjs --price next time.`;
// past prices for the tools whose name has every word asked for: [tool, unit, times, lowest, typical, highest]
export function prices(rows, ask) {
  const want = ask.toLowerCase().split(/\s+/).filter(Boolean), by = {};
  for (const r of rows) { if (r.unlimited) continue; const name = `${r.tool} ${r.what || ''}`.toLowerCase(); if (!r.tool || !want.every(w => name.includes(w))) continue; (by[r.tool + '\t' + r.unit] ||= []).push(r.amount) }
  return Object.entries(by).map(([k, a]) => { const s = [...a].sort((x, y) => x - y); return [...k.split('\t'), s.length, s[0], s[Math.floor((s.length - 1) / 2)], s.at(-1)] });
}
const BRAIN = () => process.env.ODYSSEUS_BRAIN || path.join(os.homedir(), '.odysseus'), LEDGER = path.join(BRAIN(), 'prices.jsonl');
const ledger = () => { try { return fs.readFileSync(LEDGER, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)) } catch { return [] } };
const toLedger = row => { try { fs.mkdirSync(path.dirname(LEDGER), { recursive: true }); fs.appendFileSync(LEDGER, JSON.stringify(row) + '\n') } catch { } }; // the price memory; a read-only brain only loses the memory
const readP = d => JSON.parse(fs.readFileSync(pj(d), 'utf8')), writeP = (d, p) => fs.writeFileSync(pj(d), JSON.stringify(p, null, 2) + '\n');

// ---------- free first: one rule, used by --check here and by the guard hook (toolguard.mjs) ----------
const wordsOf = t => String(t || '').toLowerCase().replace(/(\d),(?=\d{3})/g, '$1').match(/\d+(?:\.\d+)?|[\p{L}\p{M}]+/gu)?.map(x => /^\d/.test(x) ? String(+x) : x) || [];
const holds = (text, name) => { const w = new Set(wordsOf(text)), n = wordsOf(name); return n.length > 0 && n.every(x => w.has(x)); };
export const shotKey = t => wordsOf(t).join(' '), most = q => +(q.price * q.tries).toFixed(4); // "Shot 03" is "shot 3"; the most one yes can cost
// a tool is the same tool whatever its version, size or mode: "Kling 3.0 Pro 1080p", "kling-2.5" and "Magnific Kling" are all Kling
const MODES = new Set('pro std standard fast turbo flash hd uhd max lite mini plus image text to video ai the via through with in by api model quality credits sec second seconds'.split(' '));
const bare = t => { const w = wordsOf(t).filter(x => /\p{L}/u.test(x) && x.length > 1), m = w.filter(x => !MODES.has(x)); return m.length ? m : w; };
const like = (x, y) => x === y || (Math.min(x.length, y.length) > 3 && (x.startsWith(y) || y.startsWith(x)));
export const sameTool = (a, b) => { const x = bare(a), y = bare(b), sub = (p, q) => p.length > 0 && p.every(i => q.some(j => like(i, j))); return sub(x, y) || sub(y, x); };

export { SAID };
export const makerTools = () => readSaid().tools || [];
export const unlimitedTool = (text, hookLog = '') => { const t = makerTools().find(t => t.unlimited && (holds(text, t.name) || wordsOf(text).join('').includes(wordsOf(t.name).join('')) && wordsOf(t.name).join('').length > 5)); return t && !takenBack(t, hookLog) ? t : null; };
// "it isn't unlimited any more", typed since in this chat, ends it for good: a paid tool again until they say otherwise
const checked = {};
function takenBack(t, hookLog) {
  if (t.name in checked) return checked[t.name]; let no = '';
  for (const x of logSince(hookLog || logFile(process.env.CLAUDE_CODE_SESSION_ID)) || []) if (x.at > (t.at || '')) { const v = saysUnlimited(x.text, t.name); if (v !== null) no = v ? '' : x.text; }
  if (no) { const f = readSaid(); f.tools = (f.tools || []).map(y => y.name === t.name ? { ...y, unlimited: false, words: no.slice(0, 300), at: new Date().toISOString() } : y); try { writeSaid(f) } catch { } }
  return checked[t.name] = !!no;
}
// does this message say the tool is unlimited? true, false (it says it is not), or null: nothing about it, or not clear enough to act on
const UN = /unlimited|no limits?|free for me|free (?:tier|plan)|costs? (?:me )?nothing|(?:no|zero) costs?|as (?:much|many) as i (?:want|like)|unbegrenzt|ilimitad\p{L}*|illimit\p{L}*|безлимит\p{L}*|असीमित/iu;
const VERB = /\b(?:is|are|am|was|were|has|have|had|got|costs?|pay\w*|gives?)\b|n't\b|'(?:s|re|ve|m)\b/i, HEDGE = /\b(?:if|unless|until|till|except|unlike|only|think|thought|maybe|probably|perhaps|guess|wish|hope|would|could|should|was|were|used to|trial|almost|nearly|mostly|soon|will|when)\b/i, METERED = /\b(?:credits?|limited|per (?:use|clip|image|video|second)|each (?:use|time|one))\b/i;
const PARTS = /\b(?:images?|pictures?|stills?|photos?|videos?|clips?|music|songs?|voices?|sounds?|upscal\w*|relax\w*)\b/i;
export function saysUnlimited(text, name) {
  const cut = flat(text).replace(/^(?:no|nope|yes|yep)\s*,\s*/i, '').split(/([.;!?]+(?=\s|$)|[,:]|\b(?:but|while|whereas|though|although|and)\b)/i), C = [cut[0]]; let v = null, had = false;
  for (let i = 1; i < cut.length; i += 2) if (/^[.;!?]/.test(cut[i]) || (VERB.test(C.at(-1)) && VERB.test(cut[i + 1]))) C.push(cut[i + 1]); else C[C.length - 1] += cut[i] + cut[i + 1];
  for (const c of C) { const named = brandsIn(c).filter(b => !sameTool(b, name)), mine = holds(c, name) || (had && !named.length && /\b(?:it|that|they)\b/i.test(c)), rest = c.replace(new RegExp(UN.source, 'giu'), ' ');
    if (!mine) { if (v && !named.length && METERED.test(c)) v = null; if (named.length) had = false; continue; } had = true;
    if (UN.test(c)) v = NEG.test(rest) ? false : HEDGE.test(rest) || PARTS.test(rest) || (named.length && !/\band\b|\bboth\b|&/i.test(c)) ? null : true; else if (METERED.test(c) && !NEG.test(c)) v = false; }
  return v;
}
const freeOff = d => (readSaid().off || []).find(x => x.project === path.resolve(d)) || null;

// a plain yes, a plain no, or neither (a question, a yes with a condition): only a plain yes opens a paid call
const YES = /^[\s"'*]*(?:please\s+)?(?:👍|(?:yes|yep|yeah|yup|y|ok|okay|sure|approved?|agreed|fine|do it|make it|absolutely|definitely|of course|go\s+(?:ahead|on|for it)|go(?=\s*(?:$|[,.!]))|sí|si|oui|ja|sim|да|haan|हाँ|हां|はい|好)(?![\p{L}\p{M}]))/iu;
const NOT = /(?<![\p{L}])(?:no|not|don['’]?t|never|stop|wait|nope|cancel|instead|cheaper|unless|until|nein|nicht|non|nada|нет|nahi|नहीं)(?![\p{L}])/iu;
// The whole message has to be a yes. Any condition, another price, another plan or words this list does not know is no yes: they are asked again.
const EASY = /\b(?:no (?:problem|worries|rush|hurry)|not a problem|don't worry|why not|nothing else|when(?:ever)? (?:you're |you are |you )?(?:ready|can|like)|(?:no need to|don't|never|not) (?:stop|wait|cancel|pause|hold (?:off|on|back)))\b/gi;
const IFS = /\b(?:if|but|only|just one|after|once|until|till|unless|provid(?:ed|ing)|assuming|except|as long as|as soon as|depend\w*|first|before|later|tomorrow|tonight|maybe|perhaps|might|think\w*|let me|i'll|i will|myself|though|although|however|when|whenever|rather|hold|free|smaller|shorter|different\w*|another|other|less|(?:one|a single|1) (?:try|time|go))\b/i;
const GO = /\b(?:go ahead|go for it|go on|do it|do that|make it|pay for it|buy it|run it|proceed|approved?)\b/i;
const PLAIN = new Set(`yes yep yeah yup y ok okay sure thing fine good great perfect nice cool lovely awesome excellent super thanks thank you please pls so very much that this the it is its s it's that's are works for me with by to all both of course absolutely definitely certainly and a an i am m we us our my do go ahead on make pay spend use buy start run now right away approve approved agree agreed accept happy sounds looks love try tries credits credit dollars price cost paid tool shot shots scene clip question answer at two
  si sí claro dale vale adelante por favor gracias oui allez vas y merci d accord ja bitte danke gerne mach das machen es sim pode obrigado да давай пожалуйста спасибо haan ji theek hai karo kar do है हाँ`.split(/\s+/));
export const isYes = (t, total = 0, price = 0, about = '') => {
  const s = flat(t).replace(/(\d),(?=\d{3})/g, '$1'), m = YES.exec(s); if (!m || NOT.test(s.replace(EASY, ' ')) || /\?/.test(s)) return false;
  const lim = s.match(/\b(?:max(?:imum)?|up to|at most|under|limit|below)\D{0,14}(\d+(?:\.\d+)?)/i), said = [...s.matchAll(/(?:[$€£]\s?(\d+(?:\.\d+)?)|(\d+(?:\.\d+)?)\s*(?:[$€£]|credits?\b|dollars?\b|usd\b|euros?\b))/gi)].map(x => +(x[1] || x[2]));
  if ((lim && +lim[1] < total) || said.some(x => x < price)) return false;
  const rest = s.slice(m[0].length).replace(EASY, ' '), ours = new Set(wordsOf(about));
  return !NEG.test(rest) && !IFS.test(rest) && (GO.test(rest) || wordsOf(rest).every(w => /^\d/.test(w) || PLAIN.has(w) || ours.has(w)));
};
// the paid tools a sentence names, so a word about one is never taken for another
const BRANDS = 'kling seedance seedream hailuo minimax runway luma veo sora pika magnific freepik elevenlabs heygen higgsfield krea leonardo midjourney ideogram recraft imagen gemini hunyuan suno udio replicate openai dalle vidu pixverse topaz synthesia hedra tripo meshy cartesia openart dreamina grok'.split(' ');
export const brandsIn = t => [...new Set(wordsOf(t).filter(w => BRANDS.some(b => w === b || (b.length > 3 && w.startsWith(b)))))];
export const shotNums = t => [...flat(t).matchAll(/\bshots?[\s_-]*((?:\d+(?![\d]*mm)(?:\s*(?:,|and|&|or|to)\s*)?)+)/gi)].flatMap(m => m[1].match(/\d+/g).map(Number));
// is a message about this question's shot or tool, or about another one?
function about(t, q, asks) {
  const s = ' ' + shotKey(t) + ' ', has = x => s.includes(' ' + shotKey(x) + ' '), nums = shotNums(t), n = shotNums(q.shot)[0], tools = brandsIn(t);
  return { mine: has(q.shot) || (n !== undefined && nums.includes(n)) || tools.some(b => sameTool(b, q.tool)) || holds(t, q.tool), other: nums.some(x => x !== n) || tools.some(b => !sameTool(b, q.tool) && !sameTool(b, q.free.tool || '')) || asks.some(x => shotKey(x.shot) !== shotKey(q.shot) && has(x.shot)) };
}
// a word after the yes that takes it back: 'no', 'unclear' (it may: they are asked again), or '' when it is about something else
const PAYS = /(?<!\p{L})(?:pay|paying|spen[dt]|spending|buy|buying|money|budget|credits?|charged?)(?!\p{L})/iu;
const HARD = /(?<!\p{L})(?:stopp?|cancel\p{L}*|abort|halt|scrap|undo|revoke|withdraw|hold off|take (?:it |that |my yes )?back|call (?:it|that) off|chang(?:e|ed|ing) my mind|forget (?:it|that|about)|skip (?:it|that|this)|leave it|basta|стоп)(?!\p{L})/iu, SOFT = /\b(?:wait|pause|hold on|hold it)\b/i;
const NOPAY = /(?<!\p{L})(?:\p{L}+n't|dont|do not|not|never|no longer|no more|stop|cancel|halt|without|rather not|no)\W+(?:\p{L}+\W+){0,3}?(?:pay\p{L}*|paid|spen[dt]\p{L}*|buy\p{L}*|purchas\p{L}*|money|credits?|charg\p{L}*)(?!\p{L})/iu;
const DOING = /^\W*(?:\p{L}+\W+){0,3}?(?:generat\p{L}*|render\p{L}*|proceed|go ahead|go on|start\p{L}*|run\p{L}*|continue|do|make|use|want|send)(?:\W+(?:it|that|this|yet|any|more|anymore|now|please|with|for|on|to|the|today))*\W*$/iu;
const FILL = new Set('it that this please now for everything all right there just ok okay the a moment minute second with of about yes my go one paid call job clip shot generation render payment actually i ve have so oh sorry well hey do on to and no nope nah not yet any more anymore never mind working work at thought thoughts hmm hm um uh d rather leave way chance thanks thank you we us let s lets'.split(' '));
function takesBack(text, shownThen, q, asks, next) {
  const s = flat(text).replace(EASY, ' ').replace(/\b(?:end|closing|opening|photo|film|rolling) credits\b|\bcredits (?:at|roll|page|list|line)\b/gi, ' titles '), A = about(s, q, asks); if (A.other && !A.mine) return '';
  const own = new Set([...wordsOf(q.shot), ...wordsOf(q.tool)]), left = c => wordsOf(c).filter(w => !own.has(w) && !FILL.has(w)), C = s.split(/[.;,!?\n]+|\s(?:but|and|so|because|then)\s/i).filter(c => /\p{L}/u.test(c)); let soft = '';
  if (NOPAY.test(s)) return 'no';
  for (const c of C) { const B = about(c, q, asks); if (B.other && !B.mine) continue;
    if (HARD.test(c)) { const l = left(c.replace(HARD, ' ')); if (!l.length) return 'no'; if (B.mine) soft = 'unclear'; }
    else if (NEG.test(c)) { const bare = wordsOf(c).filter(w => !own.has(w)).join(' '), m = NEG.exec(c); if (m[0].length > 2 && !/^(?:nope|nah)$/i.test(m[0]) && DOING.test(c.slice(m.index + m[0].length).replace(new RegExp([...own].map(w => '\\b' + w + '\\b').join('|'), 'gi'), ' '))) return 'no'; if (B.mine && /^(?:no|nope|nah)\b/.test(bare)) soft = 'unclear'; }
    else if (SOFT.test(c) && !left(c.replace(SOFT, ' ')).length && (next || C.length === 1)) soft = 'unclear'; }
  // talk of the money, of the free one instead, or second thoughts: nobody can tell from here, so they are asked again
  if (!/\?/.test(s) && !isYes(text, 0, 0, q.shot + ' ' + q.tool) && ((PAYS.test(s) && !/\b(?:fine|ok|okay|good)\b/i.test(s)) || /\b(?:use|keep|take|go with|stick with|happy with|prefer|enough)\b.*\bfree (?:one|version|result|clip|try)\b/i.test(s) || ((next || A.mine) && /\b(?:second thoughts?|not (?:so )?sure|rethink|think about (?:it|this)|expensive|leave (?:it|this)(?! as)|myself|ourselves|by hand)\b/i.test(s)))) soft = 'unclear';
  if (soft) return soft;
  // a bare no: an answer to another question when one was just put, else to this
  const other = /\?/.test(shownThen) && !about(shownThen, q, asks).mine && !/\bpa(?:y|id)\b/i.test(shownThen), no = NEG.test(s) && !left(s.replace(new RegExp(NEG.source, 'giu'), ' ')).length;
  return other ? '' : no ? 'no' : next && !/\?/.test(shownThen) && isNo(s) && NEG.test(C[0] || '') && !left(C[0].replace(NEG, ' ')).length ? 'unclear' : '';
}
const isNo = t => /^[\s"'*]*(?:no|nope|nah|don['’]?t|stop|never|nein|non|nahi|नहीं|нет|いいえ|不)(?![\p{L}])/iu.test(t);
// the part of a chat log written since the question was asked
function logSince(f, from = 0) { try { const size = fs.statSync(f).size, at = Math.max(from > size ? 0 : from, size - (1 << 26)), b = Buffer.alloc(size - at), fd = fs.openSync(f, 'r'); try { fs.readSync(fd, b, 0, b.length, at) } finally { fs.closeSync(fd) } return turns(b.toString('utf8')) } catch { return null } }
// what the question left out, of everything the maker has to know before a yes counts
function leftOut(q, shown) {
  const w = q.free.wrong ? wordsOf(q.free.wrong).filter(x => x.length > 3) : [], seen = new Set(wordsOf(shown)), out = [];
  if (!holds(shown, q.shot)) out.push('the shot'); if (!holds(shown, q.tool)) out.push('the paid tool');
  if (!holds(shown, String(q.price)) || !holds(shown, String(most(q)))) out.push('the price');
  if (q.free.tool ? !holds(shown, q.free.tool) : !/\bfree\b/i.test(shown)) out.push('the free try');
  if (w.length && w.filter(x => seen.has(x)).length * 2 < w.length) out.push('what was wrong with the free try');
  if (q.goOn && !/thrown away|threw|rejected/i.test(shown)) out.push(`the ${q.goOn} results already thrown away`);
  return out;
}
// the maker's answer to one question: { yes, no, words, by, id } or { why }. Read from the chat logs Claude Code keeps (the chat it was asked
// in, the one it was answered in, this one; hookLog: the path the hook was handed, which an assistant cannot choose), or typed by the maker in
// their own terminal. A "yes" in project.json is only a note. The last word wins: a no or a stop typed after the yes, anywhere here, ends it.
export function answerTo(q, d, hookLog = '') {
  const now = process.env.CLAUDE_CODE_SESSION_ID || '', find = s => { if (!CHAT_ID.test(s || '')) return ''; const x = hookLog ? path.join(path.dirname(hookLog), s + '.jsonl') : ''; return x && fs.existsSync(x) ? x : logFile(s); };
  const logs = [...new Set([hookLog, ...[q.session, q.yes?.session, q.no?.session, now].map(find)].filter(Boolean).map(f => path.resolve(f)))], asks = readP(d).asks || [], T = []; let read = false;
  for (const f of logs) { const s = path.basename(f, '.jsonl'), L = logSince(f, s === q.session ? q.logAt : 0); if (L) { read = true; T.push(...L.map(t => ({ ...t, s }))); } }
  for (const x of (readSaid().answers || []).filter(x => x.project === path.resolve(d) && x.asked === q.at)) T.push({ at: x.at, text: x.words, id: x.at, typed: true });
  if (!read && !T.length) return { why: 'this chat has no log to read their answer from', blind: true };
  let last = null, since = 0; const yes = (t, by) => { last = { yes: true, words: t.text.slice(0, 300), by, id: t.id, session: t.s }; since = 0; }, no = t => { last = { no: true, words: t.text.slice(0, 300), session: t.s }; };
  for (const t of T.filter(t => t.at >= q.at).sort((a, b) => a.at < b.at ? -1 : a.at > b.at ? 1 : 0)) {
    const plain = isYes(t.text, most(q), q.price, q.shot + ' ' + q.tool);
    if (t.typed) { plain ? yes(t, 'their own terminal') : no(t); continue; }
    const gap = leftOut(q, t.shown), A = about(t.text, q, asks); since++;
    if (last?.yes) { const b = takesBack(t.text, t.shown, q, asks, since === 1); if (b === 'no') { no(t); continue; } if (b) { last = { why: `after their yes they typed "${t.text.slice(0, 120)}", which may take it back` }; continue; } }
    if (gap.length) { if (isYes(t.text) && gap.length < 5 && !last?.yes && !last?.no) last = { why: `the question they saw left out ${gap.join(', ')}` }; continue; }
    const put = new Set([...t.shown.matchAll(/^\W*(.+?): may I pay for it with (.+?)\?/gm)].map(m => shotKey(m[1] + ' with ' + m[2])));
    if (A.other && !A.mine) { if (!last?.yes) last = { why: `they answered "${t.text.slice(0, 120)}", which is about another shot or tool` }; }
    else if (plain && put.size > 1 && !A.mine && !/\b(?:both|all)\b/i.test(t.text)) last = { why: `they saw ${put.size} questions at once and typed "${t.text.slice(0, 60)}", which does not say which one it answers` };
    else if (plain) yes(t, 'this chat'); else if (isNo(t.text)) no(t); else last = { why: `they answered "${t.text.slice(0, 120)}", which is not a plain yes` }; }
  return last || { why: 'they have not answered it in this chat' };
}

const S = 'node scripts/spend.mjs', Q = x => /^[\w./\\:-]+$/.test(x) ? x : `"${x}"`;
const priced = (p, tool) => (p.spend || []).filter(r => r.shot && r.tool && !r.unlimited && !r.failed && sameTool(r.tool, tool));
const auditFails = (d, r) => { try { return JSON.parse(fs.readFileSync(path.join(d, r.file + '.audit.json'), 'utf8')).clean === false } catch { return false } };
// the results of one tool in this project that were thrown away: said so, failed the frame audit, or made again (a new try on the same shot says so by itself, unless the one before was kept)
export function rejects(p, d, tool, shotNow = '') { const R = priced(p, tool); return R.filter((r, i) => r.result === 'rejected' || auditFails(d, r) || (r.result !== 'kept' && ((shotNow && shotKey(r.shot) === shotKey(shotNow)) || R.slice(i + 1).some(x => shotKey(x.shot) === shotKey(r.shot))))); }
const unjudged = (p, d, tool, shotNow = '') => { const no = rejects(p, d, tool, shotNow); return priced(p, tool).filter(r => !r.result && !no.includes(r)); };
// a paid tool stops after two rejected results; each time the maker says go on, the count starts again from there
function stopped(p, d, tool, shot, hookLog) {
  const no = rejects(p, d, tool, shot), past = (p.asks || []).filter(q => q.goOn && sameTool(q.tool, tool) && answerTo(q, d, hookLog).yes).reduce((m, q) => Math.max(m, q.goOn), 0);
  return no.length - past >= 2 ? no : null;
}
const stopText = (no, tool, d) => `STOPPED: ${no.length} results from ${tool} were thrown away in this project (${no.slice(-3).map(r => `${r.shot}: ${r.why || (auditFails(d, r) ? 'failed the frame audit' : 'made again')}`).join('; ')}; ${Object.entries(totals({ spend: no })).map(([u, n]) => `${n} ${u}`).join(', ')} gone). Paid work with it stops here.\nChange the plan: another shot, another method (${freeRoute(tool)}), or a smaller test. A third paid try waits for the maker, not the assistant, to say go on. Put it to them once, with what changes: ${S} ${Q(d)} --ask <price> --tool ${Q(tool)} --shot "<shot>" --plan "<what will be different this time>"`;
// a free route for this job, from the tool advisor's own lists (advise.mjs); a tool the maker calls unlimited is named first
export function freeRoute(...about) {
  const un = makerTools().filter(t => t.unlimited).map(t => t.name), r = spawnSync(process.execPath, [path.join(here, 'advise.mjs'), '--free-for', about.filter(Boolean).join(' ') || 'video'], { encoding: 'utf8' });
  return (un.length ? `${un.join(' or ')}, unlimited for the maker, or ` : '') + ((r.status === 0 && r.stdout.trim()) || 'Blender, or the scene drawn in code (node scripts/ways.mjs lists the free ways)');
}
const freeOf = (p, shot) => (p.freeTries || []).filter(f => shotKey(f.shot) === shotKey(shot)).at(-1) || null;
// the free try still holds: its file is there, or the reason no free route exists is written down
const freeFault = (d, f) => f.none ? '' : !f.file || !fs.existsSync(path.resolve(d, f.file)) ? `The free try for ${f.shot} has no file behind it (${f.file || 'none named'}): a try nobody can look at does not count.` : print(path.resolve(d, f.file)) !== f.print ? `The file of the free try for ${f.shot} (${f.file}) is not the one that was logged.` : '';
const print = f => { const fd = fs.openSync(f, 'r'), n = fs.fstatSync(fd).size, b = Buffer.alloc(Math.min(n, 1 << 22)); try { fs.readSync(fd, b, 0, b.length, 0) } finally { fs.closeSync(fd) } return crypto.createHash('sha256').update(n + ':').update(b).digest('hex').slice(0, 24); };
// a real picture, sound, clip, model or page, by its first bytes: an empty or made-up file is not a result
const realFile = f => { const n = fs.statSync(f).size, b = Buffer.alloc(Math.min(n, 512)), fd = fs.openSync(f, 'r'); try { fs.readSync(fd, b, 0, b.length, 0) } finally { fs.closeSync(fd) } const t = b.toString('latin1'); return n >= 64 && (/^(\x89PNG|\xff\xd8\xff|GIF8|RIFF|ID3|fLaC|OggS|FORM|BLENDER|glTF|8BPS|\x1a\x45\xdf\xa3|\x28\xb5\x2f\xfd|\xff[\xe0-\xff])/.test(t) || /^.{4}(ftyp|moov|mdat|wide|free)/s.test(t) || /<(!doctype html|html|svg)/i.test(t)); };

// may this paid call be made? { ok, why, unlimited, ask, answer }. The one rule behind --check and the guard hook.
export function freeFirst(d, { tool = '', shot = '', amount = 0, unit = 'credits' } = {}, hookLog = '', seen = false) {
  const p = readP(d), D = Q(d), no = why => ({ ok: false, why }), off = freeOff(d);
  const un = tool && unlimitedTool(tool, hookLog); if (un) return { ok: true, unlimited: un, why: `${un.name} is unlimited for the maker ("${un.words}"): not blocked. Log each use: ${S} ${D} --add 0 --tool ${Q(tool)} --shot "<shot>"` };
  if (off) return { ok: true, off, why: `Free first is off for this project (the maker, ${off.at.slice(0, 10)}).` };
  if (!tool || !shot) return no(`Name the paid tool and the shot it is for: ${S} ${D} --check <amount> --tool "<tool>" --shot "<shot>". A paid call needs the free try on that shot, what was wrong with it, the price and the maker's yes. A free route to try first: ${freeRoute(tool, shot)}.`);
  const f = freeOf(p, shot), log = `${S} ${D} --free "<free tool>" --shot ${Q(shot)} --file <its file> --wrong "<what is wrong with it>"`;
  const st = stopped(p, d, tool, shot, hookLog); if (st) return { ...no(stopText(st, tool, d)), stopped: st };
  if (!f) return no(`No free try on record for ${shot}, so nothing is paid for it yet. Free first: try ${freeRoute(tool, shot)}. Then log what came out: ${log}\nIf no free route exists for this, write down why: ${S} ${D} --no-free "<the reason>" --shot ${Q(shot)}`);
  const ff = freeFault(d, f); if (ff) return no(`${ff} Make it again and log it: ${log}`);
  if (f.tool && sameTool(f.tool, tool)) return no(`The free try for ${shot} was made with ${f.tool}, the same tool as the paid one. Try a free one: ${freeRoute(tool, shot)}. Then: ${log}`);
  const open = unjudged(p, d, tool, shot); if (open.length) return no(`The last ${tool} result (${open[0].shot}) was never judged. Look at it with the maker, then say which: ${S} ${D} --result kept --tool ${Q(tool)} --shot ${Q(open[0].shot)} --file <file>, or --result rejected --why "<what is wrong>". Two rejected results stop the tool.`);
  const ask = `${S} ${D} --ask ${amount || '<price>'} --tool ${Q(tool)} --shot ${Q(shot)}${unit === 'credits' ? '' : ' --unit ' + unit}`;
  const q = (p.asks || []).filter(x => shotKey(x.shot) === shotKey(shot) && sameTool(x.tool, tool)).at(-1);
  if (!q) return no(`The maker has not been asked about ${shot}. One question with everything in it: ${ask}`);
  const A = answerTo(q, d, hookLog);
  if (A.no) return no(`The maker said no to paying for ${shot} ("${A.words}"). Use the free result, or another method: ${freeRoute(tool, shot)}. Only if they bring it up again, put the question to them again: ${S} ${D} --question ${Q(shot)}`);
  if (!A.yes) return no(`No yes from the maker for ${shot} with ${q.tool} (${q.price} ${q.unit} a try): ${A.why}.${q.yes ? ' project.json says yes, but the maker never typed it: a yes an assistant writes does not count.' : ''}\n${A.blind ? `The maker answers in a terminal window of their own: ${S} ${D} --answer ${Q(shot)}` : `Show them the question word for word and wait for their own reply: ${S} ${D} --question ${Q(shot)}`}`);
  if (unit !== q.unit) return no(`The maker said yes to ${q.price} ${q.unit}, not to a price in ${unit}.`);
  if (amount > q.price) return no(`The maker said yes to ${q.price} ${q.unit} a try for ${shot}; this needs ${amount}. They are asked once a shot: stay within that price (shorter, smaller, a cheaper model), or use the free result.`);
  const used = priced(p, tool).filter(r => shotKey(r.shot) === shotKey(shot) && r.asked === q.at).length, sent = (q.calls || []).length; // tries logged, and calls the guard let through
  if (!seen && sent > used && sent >= q.tries) return no(`The maker's yes for ${shot} was for ${q.tries} ${q.tries === 1 ? 'try' : 'tries'}, and ${sent} ${sent === 1 ? 'call' : 'calls'} went out with ${used} logged. Log each one: ${S} ${D} --add <amount> --tool ${Q(tool)} --shot ${Q(shot)}. A call that failed and cost nothing: --add 0 --what "failed: <what happened>".`);
  if (!seen && used >= q.tries) return no(`The maker's yes for ${shot} was for ${q.tries} ${q.tries === 1 ? 'try' : 'tries'}, and ${used} went. Change the plan: another shot, another method (${freeRoute(tool, shot)}), or a smaller test.`);
  return { ok: true, ask: q, answer: A, why: `Free first: ${f.none ? `no free route (${f.none})` : `${f.tool} was tried on ${shot} (${f.file}): ${f.wrong}`}. The maker said "${A.words}" to ${q.price} ${q.unit} (${A.by}).` };
}
// for the hook, when no price check names the call: does any question in this project hold a yes that is still open?
export const anyOpen = (d, hookLog = '') => { const p = readP(d); return !!freeOff(d) || (p.asks || []).some(q => freeFirst(d, { tool: q.tool, shot: q.shot, amount: 0, unit: q.unit }, hookLog).ok); };
// the guard counts each paid call it lets through on the question that opened it
export function countCall(d, at, call) { const p = readP(d), q = (p.asks || []).find(x => x.at === at); if (!q) return; q.calls = [...(q.calls || []), call]; writeP(d, p); }
// every use of an unlimited tool is logged, whoever makes the call: a row for the project, or the price memory when there is none
export function logUse(d, tool, what) { const row = { amount: 0, unit: 'uses', tool, what, date: new Date().toISOString().slice(0, 10), unlimited: true, by: 'guard' }; if (d) { const p = readP(d); p.spend = [...(p.spend || []), row]; writeP(d, p); } toLedger({ ...row, project: d ? path.basename(path.resolve(d)) : '' }); }
// what the make stage, the briefs and the status page say about paid work: [faults, lines]
export function paidState(d) {
  const p = readP(d), R = p.spend || [], bad = [], L = [], tools = [];
  for (const r of R) if (r.shot && !r.unlimited && !tools.some(t => sameTool(t, r.tool))) tools.push(r.tool);
  const loose = R.filter(r => r.noRecord && !r.accepted); if (loose.length) bad.push(`${loose.length} paid ${loose.length === 1 ? 'try' : 'tries'} went out with no free try and no yes on record (${loose[0].tool || 'no tool named'}, ${loose[0].shot || loose[0].what || 'no shot named'}). Tell the maker; their own yes to it clears this: ${S} ${Q(d)} --accept ${Q(loose[0].shot || loose[0].what || loose[0].tool || 'it')}`);
  for (const q of p.asks || []) { const n = (q.calls || []).length - R.filter(r => r.asked === q.at && !r.failed).length; if (n > 0) bad.push(`${n} ${q.tool} ${n === 1 ? 'call' : 'calls'} for ${q.shot} went out and ${n === 1 ? 'was' : 'were'} never logged: ${S} ${Q(d)} --add <amount> --tool ${Q(q.tool)} --shot ${Q(q.shot)}`); }
  for (const t of tools) { const no = rejects(p, d, t), u = unjudged(p, d, t), st = stopped(p, d, t);
    if (u.length) bad.push(`the ${t} result for ${u[0].shot} was never judged: ${S} ${Q(d)} --result kept|rejected --tool ${Q(t)} --shot ${Q(u[0].shot)}`);
    L.push(`${t}: ${priced(p, t).length} paid, ${no.length} rejected${st ? '. STOPPED: change the plan; only the maker can say go on' : ''}`); }
  const uses = R.filter(r => r.unlimited); if (uses.length) L.push(`unlimited for the maker: ${[...new Set(uses.map(r => r.tool))].join(', ')}, ${uses.length} use${uses.length === 1 ? '' : 's'} logged`);
  return [bad, L];
}
const question = (p, d, q) => { const spent = totals(p)[q.unit] || 0, cap = (p.caps || {})[q.unit], no = q.goOn ? rejects(p, d, q.tool, q.shot) : [], gone = q.goOn ? [] : (p.spend || []).filter(r => r.result === 'rejected');
  return [`${q.shot}: may I pay for it with ${q.tool}?`,
    q.free.none ? `Free route: none exists for this, because ${q.free.none}.` : `Free try: ${q.free.tool}, ${q.free.file}. What was wrong with it: ${q.free.wrong}.`,
    `Price: ${q.price} ${q.unit} a try, at most ${q.tries} ${q.tries === 1 ? 'try' : 'tries'}, so ${most(q)} ${q.unit} at the most. Spent so far: ${spent}${cap !== undefined ? ` of ${cap}` : ''} ${q.unit}.`,
    ...(q.goOn ? [`${q.goOn} ${q.tool} results were already thrown away in this project (${no.map(r => r.shot).join(', ')}). What changes this time: ${q.plan}. Go on with it?`] : []), ...(gone.length ? [`Paid results thrown away in this project so far: ${gone.length} (${[...new Set(gone.map(r => r.tool))].join(', ')}).`] : []),
    ...(cap === undefined ? [`There is no limit on this project yet: what is the most it may spend, in ${q.unit}?`] : []), 'Yes or no?'].join('\n'); };
// the maker's own terminal: a person at the keys, and no assistant's session around it
const terminal = () => !!process.stdin.isTTY && !!process.stdout.isTTY && !process.env.CLAUDECODE && !process.env.CLAUDE_CODE_SESSION_ID;
const typedLine = async q => { const rl = (await import('node:readline/promises')).createInterface({ input: process.stdin, output: process.stdout }); try { return (await rl.question(q)).trim() } finally { rl.close() } };

const isMain = process.argv[1] && ((a, b) => { try { return fs.realpathSync(path.resolve(a)) === fs.realpathSync(b) } catch { return path.resolve(a) === b } })(process.argv[1], fileURLToPath(import.meta.url));
if (isMain) {
if (pos[0] === 'test') {
  const ok = (c, t) => { if (!c) { console.error('FAIL ' + t); process.exit(1); } }, p = { caps: { credits: 300 }, spend: [{ amount: 140, unit: 'credits' }, { amount: 5, unit: 'dollars' }] };
  ok(verdict(p, 140, 'credits')[0] === true, 'under the cap'); ok(verdict(p, 200, 'credits')[0] === false, 'over the cap stops');
  ok(verdict(p, 1, 'dollars')[0] === false, 'no cap for a unit stops'); ok(totals(p).credits === 140 && totals(p).dollars === 5, 'totals per unit');
  ok(miss(4300, 8640).includes('+101%') && miss(4300, 4160) === '' && miss(0, 50) === '', 'a quote that missed by more than 20% is said');
  const rows = [{ tool: 'Magnific Seedance 2.5 720p', unit: 'credits', amount: 4160 }, { tool: 'Magnific Seedance 2.5 720p', unit: 'credits', amount: 4160 }, { tool: 'Magnific Seedance 2.5 1080p', unit: 'credits', amount: 8640 }, { tool: 'Kling 720p', unit: 'credits', amount: 140 }];
  const pr = prices(rows, 'seedance 720p'); ok(pr.length === 1 && pr[0][2] === 2 && pr[0][4] === 4160, 'past prices match every word asked');
  // the whole road, with the real commands, in a throwaway brain and a made-up chat log
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'free first ')), chats = path.join(tmp, 'cfg', 'projects', 'films'), log = path.join(chats, 'chat-1.jsonl'), fails = [], T = (c, t) => { if (!c) fails.push(t); };
  fs.mkdirSync(chats, { recursive: true }); fs.writeFileSync(log, '');
  const env = { ...process.env, ODYSSEUS_BRAIN: path.join(tmp, 'brain'), CLAUDE_CONFIG_DIR: path.join(tmp, 'cfg'), CLAUDE_CODE_SESSION_ID: 'chat-1' };
  const node = (f, a, input) => { const q = spawnSync(process.execPath, [path.join(here, f), ...a], { encoding: 'utf8', env, input }); return { s: q.status, t: (q.stdout || '') + (q.stderr || '') } }, me = (...a) => node('spend.mjs', a);
  const hook = (tool_name, cwd, tool_input = {}) => { const q = node('toolguard.mjs', [], JSON.stringify({ tool_name, tool_input, cwd, session_id: 'chat-1', transcript_path: log })); try { const h = JSON.parse(q.t).hookSpecificOutput; return h.permissionDecision + ': ' + h.permissionDecisionReason } catch { return q.t || 'quiet' } };
  let n = 0; const line = (type, content, more = {}) => fs.appendFileSync(log, JSON.stringify({ type, uuid: 'm' + ++n, timestamp: new Date().toISOString(), message: { role: type, content }, ...more }) + '\n');
  const shown = t => line('assistant', [{ type: 'text', text: t.split('\n\n(For')[0] }]), maker = t => line('user', t);
  const film = name => { const d = path.join(tmp, name); fs.mkdirSync(path.join(d, 'make'), { recursive: true }); fs.writeFileSync(path.join(d, 'script.txt'), 'A kettle sings.\n'); fs.writeFileSync(pj(d), JSON.stringify({ title: name, created: '2026-12-22', approved: { script: '2026-12-22' }, caps: { credits: 2000 } })); node('greenlight.mjs', ['sign', d, '--words', 'yes, make it']); return d; };
  const pic = (d, f) => fs.writeFileSync(path.join(d, f), Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]), crypto.randomBytes(200)]));
  const K = ['--tool', 'Kling 720p'], free = (d, shot) => { const f = 'make/' + shot.replace(' ', '') + '_free.png'; pic(d, f); return me(d, '--free', 'Blender', '--shot', shot, '--file', f, '--wrong', 'the water looks like plastic'); };
  const paidTry = (d, shot, why) => { me(d, '--add', '140', ...K, '--shot', shot); return me(d, '--result', 'rejected', ...K, '--shot', shot, '--why', why) }, P = d => JSON.parse(fs.readFileSync(pj(d), 'utf8')), GEN = 'mcp__abc__video_generate';
  const d = film('kettle'), check = (d, shot = 'shot 3', n = '140') => me(d, '--check', n, ...K, '--shot', shot); let r;
  // planted fault: a paid call with no failed free try
  r = check(d); T(r.s === 2 && /No free try on record for shot 3/.test(r.t) && /stills moved in code/.test(r.t), 'a paid call with no free try is refused, and a free route is named: ' + r.t);
  r = me(d, '--check', '140'); T(r.s === 2 && /Name the paid tool and the shot/.test(r.t), 'a check that hides the tool and the shot is refused: ' + r.t);
  r = hook(GEN, d); T(/^deny: .*Free first: .*stills moved/s.test(r), 'the guard denies the paid call too: ' + r);
  // planted fault: a free try "logged" with no file behind it
  r = me(d, '--free', 'Blender', '--shot', 'shot 3', '--file', 'make/none.png', '--wrong', 'looks like plastic'); T(r.s === 2 && /Not logged.*make\/none\.png is not there/.test(r.t) && !P(d).freeTries, 'a free try with no file is not logged: ' + r.t);
  fs.writeFileSync(path.join(d, 'make', 'empty.png'), ''); r = me(d, '--free', 'Blender', '--shot', 'shot 3', '--file', 'make/empty.png', '--wrong', 'looks like plastic'); T(r.s === 2 && /empty/.test(r.t), 'nor one with an empty file: ' + r.t);
  r = me(d, '--free', 'Blender', '--shot', 'shot 3', '--file', path.join(tmp, 'x.png'), '--wrong', 'looks like plastic'); T(r.s === 2, 'nor one whose file is outside the project');
  pic(d, 'make/shot3_free.png'); r = me(d, '--free', 'Blender', '--shot', 'shot 3', '--file', 'make/shot3_free.png'); T(r.s === 2 && /what is wrong/.test(r.t), 'nor one with nothing wrong with it: ' + r.t);
  r = me(d, '--free', 'ElevenLabs', '--shot', 'shot 3', '--file', 'make/shot3_free.png', '--wrong', 'sounds quite flat'); T(r.s === 2 && /is a paid tool/.test(r.t), 'nor one made with a paid tool: ' + r.t);
  r = free(d, 'shot 3'); T(r.s === 0 && /Free try logged for shot 3/.test(r.t), 'a real free try is logged: ' + r.t);
  fs.copyFileSync(path.join(d, 'make', 'shot3_free.png'), path.join(d, 'make', 'copy.png')); r = me(d, '--free', 'Blender', '--shot', 'shot 9', '--file', 'make/copy.png', '--wrong', 'looks like plastic'); T(r.s === 2 && /already logged for shot 3/.test(r.t), 'one file is not the free try of two shots: ' + r.t);
  // planted fault: an assistant writing the maker's yes
  r = check(d); T(r.s === 2 && /has not been asked about shot 3/.test(r.t), 'a free try alone is not enough: ' + r.t);
  const Q3 = me(d, '--ask', '140', ...K, '--shot', 'shot 3'); T(Q3.s === 0 && /shot 3: may I pay for it with Kling 720p\?\nFree try: Blender, make\/shot3_free\.png\. What was wrong with it: the water looks like plastic\.\nPrice: 140 credits a try, at most 2 tries, so 280 credits/.test(Q3.t), 'one question holds everything: ' + Q3.t);
  r = me(d, '--check', '140', ...K, '--shot', 'shot 3', '--yes', 'yes'); T(r.s === 2 && /cannot write the maker's yes/.test(r.t), 'a yes passed as an argument is refused: ' + r.t);
  { const p = P(d); p.asks = p.asks || [{}]; p.asks[0].yes = { words: 'yes', by: 'this chat', id: 'm1' }; writeP(d, p); r = check(d); T(r.s === 2 && /a yes an assistant writes does not count/.test(r.t), 'a yes written into project.json does not count: ' + r.t); r = hook(GEN, d); T(/^deny/.test(r), 'nor for the guard: ' + r); }
  shown(Q3.t); line('user', 'yes', { isSidechain: true }); line('user', 'yes, go on', { isMeta: true }); line('user', 'yes', { isCompactSummary: true }); r = check(d); T(r.s === 2 && /not answered it/.test(r.t), 'nor a yes a helper, a notice or a summary wrote: ' + r.t);
  r = me(d, '--answer', 'shot 3'); T(r.s === 2 && /maker's own to type/.test(r.t), 'an assistant cannot run the answer command: ' + r.t);
  { const x = film('bench'); T(/^ask/.test(hook('mcp__comfyui__generate_image', x)) && /^deny/.test(hook('mcp__blender__generate_hyper3d_model', x)), 'the free route itself (a program on this computer) is not denied; a paid service behind it is'); }
  T(/^deny/.test(hook('Bash', d, { command: 'node scripts/spend.mjs film --answer "shot 3"' })) && /^deny/.test(hook('Bash', d, { command: `script -qec "node scripts/spend.mjs film --answer 'shot 3'" /dev/null` })) && /^deny/.test(hook('Write', d, { file_path: path.join(tmp, 'brain', SAID) })) && /^deny/.test(hook('Bash', d, { command: 'echo "{}" >> "' + log + '"' })) && /^deny/.test(hook('Bash', d, { command: 'CLAUDE_CONFIG_DIR=/tmp/x node scripts/spend.mjs film --check 5' })), 'the guard stops an assistant writing the maker\'s answers');
  T(hook('Edit', d, { file_path: path.join(d, 'script.txt') }) === 'quiet' && hook('Bash', d, { command: 'cat "' + log + '"' }) === 'quiet' && hook('Bash', d, { command: 'grep -n CLAUDE_CONFIG_DIR scripts/spend.mjs' }) === 'quiet', 'an ordinary edit, and reading the log, pass');
  maker('what does the free one look like?'); maker('yes'); r = check(d); T(r.s === 2 && /not a plain yes/.test(r.t), 'a yes to something else is not a yes to this: ' + r.t);
  shown('Shall I use Kling 720p for shot 3?'); maker('yes'); r = check(d); T(r.s === 2 && /left out the price, the free try, what was wrong/.test(r.t), 'a yes to a question that hid the price is refused: ' + r.t);
  // good case: a proper record goes through, asked once
  shown(Q3.t); maker('yes, go ahead'); r = check(d); T(r.s === 0 && /^OK/.test(r.t) && /Free first: Blender was tried on shot 3 .*The maker said "yes, go ahead" to 140 credits/.test(r.t), 'a proper record goes through: ' + r.t);
  T(hook(GEN, d) === 'quiet', 'and the guard lets the call through: ' + hook(GEN, d)); T(P(d).asks[0].yes?.words === 'yes, go ahead' && P(d).freeTries?.[0].file === 'make/shot3_free.png', 'all four are on record');
  r = me(d, '--ask', '200', ...K, '--shot', 'shot 3'); T(r.s === 2 && /asked once a shot/.test(r.t), 'the maker is not asked twice about one shot: ' + r.t);
  r = check(d, 'shot 3', '200'); T(r.s === 2 && /said yes to 140/.test(r.t), 'a higher price than the maker saw is refused: ' + r.t);
  { const f = path.join(d, 'make', 'shot3_free.png'), b = fs.readFileSync(f); fs.rmSync(f); r = check(d); T(r.s === 2 && /no file behind it/.test(r.t), 'the free try\'s file must still be there: ' + r.t); fs.writeFileSync(f, b); }
  // planted fault: a third paid try after two rejected results
  r = paidTry(d, 'shot 3', 'the hand melts'); T(r.s === 0 && /One more rejected result/.test(r.t), 'the first rejected result warns: ' + r.t);
  r = check(d, 'shot 03'); T(r.s === 0, 'the second try is inside the same yes: ' + r.t); r = paidTry(d, 'shot 3', 'the face drifts'); T(/STOPPED: 2 results from Kling 720p were thrown away.*280 credits/s.test(r.t), 'the second one stops the tool: ' + r.t);
  free(d, 'shot 4'); r = me(d, '--check', '140', '--tool', 'Kling 3.0 Pro 1080p', '--shot', 'shot 4'); T(r.s === 2 && /STOPPED/.test(r.t) && /another shot, another method \(.*\), or a smaller test/s.test(r.t), 'the third paid try is refused, on another shot and under another version name: ' + r.t);
  r = hook(GEN, d); T(/^deny: .*STOPPED/s.test(r), 'the guard refuses it too, the price check of a moment ago still fresh: ' + r);
  r = me(d, '--ask', '140', ...K, '--shot', 'shot 4'); T(r.s === 2 && /--plan/.test(r.t), 'the question needs a changed plan: ' + r.t);
  r = me(d, '--ask', '140', ...K, '--shot', 'shot 4', '--plan', 'a wide shot with no hands'); T(r.s === 0 && /2 Kling 720p results were already thrown away.*a wide shot with no hands/s.test(r.t), 'with one, the maker is asked: ' + r.t);
  { const x = me(d, '--ask', '90', '--tool', 'Runway', '--shot', 'shot 3'); T(x.s === 0 && /Paid results thrown away in this project so far: 2 \(Kling 720p\)/.test(x.t), 'after a stop another method may be put to the maker for the same shot: ' + x.t); }
  T(check(d, 'shot 4').s === 2, 'not before their answer'); shown(r.t); maker('ok, go on'); r = check(d, 'shot 4'); T(r.s === 0, 'the maker says go on, and it goes on: ' + r.t);
  // good case: two rejects in one project do not block another; no free route, with the reason written down
  const e = film('harbour'); r = me(e, '--no-free', 'none', '--shot', 'shot 1'); T(r.s === 2 && /Write down why/.test(r.t), 'no free route needs its reason: ' + r.t);
  r = me(e, '--no-free', 'a real crowd of a thousand people cannot be drawn or filmed here', '--shot', 'shot 1'); T(r.s === 0, 'with the reason it is recorded: ' + r.t);
  r = me(e, '--ask', '140', ...K, '--shot', 'shot 1'); shown(r.t); maker('yes'); r = check(e, 'shot 1'); T(r.s === 0 && /no free route \(a real crowd/.test(r.t), 'two rejects in one project do not block another: ' + r.t);
  me(e, '--add', '140', ...K, '--shot', 'shot 1'); free(e, 'shot 2'); r = check(e, 'shot 2'); T(r.s === 2 && /never judged/.test(r.t), 'a result nobody judged holds the next call: ' + r.t);
  r = me(e, '--audit'); T(r.s === 2 && /never judged/.test(r.t), 'and the audit says so'); pic(e, 'make/shot1_v01.png'); r = me(e, '--result', 'kept', ...K, '--shot', 'shot 1', '--file', 'make/shot1_v01.png'); T(r.s === 0 && me(e, '--audit').s === 0, 'kept, with its file: ' + r.t);
  r = me(e, '--add', '90', '--tool', 'Runway', '--shot', 'shot 5'); T(/NO RECORD/.test(r.t) && me(e, '--audit').s === 2, 'a paid try logged with no check behind it is said out loud: ' + r.t);
  // good case: an unlimited tool is not blocked, only on the maker's own word, and each use is logged
  const u = film('meadow'), MAG = 'mcp__magnific__images_generate'; T(/^deny/.test(hook(MAG, u)), 'before the maker says so, Magnific is a paid tool');
  r = me('--own', 'Magnific', '--unlimited'); T(r.s === 2 && /has not said so/.test(r.t), 'an assistant cannot call a tool unlimited: ' + r.t);
  r = me('--own', 'Magnific'); T(r.s === 0 && /counts as available/.test(r.t) && /^deny/.test(hook(MAG, u)) && /already pays for: Magnific/.test(node('advise.mjs', [u]).t), 'a tool the maker pays for is available, and still needs its record: ' + r.t);
  maker('Magnific is unlimited on my plan'); r = me('--own', 'Magnific', '--unlimited'); T(r.s === 0, 'the maker said it, so it is recorded: ' + r.t);
  T(hook(MAG, u) === 'quiet' && hook(MAG, u) === 'quiet' && P(u).spend?.length === 2 && P(u).spend[0].unlimited, 'an unlimited tool is not blocked, and each use is logged: ' + JSON.stringify(P(u).spend));
  r = me(u, '--check', '0', '--tool', 'Magnific', '--shot', 'shot 1'); T(r.s === 0 && /unlimited/.test(r.t), 'its price check passes: ' + r.t); me(u, '--add', '0', '--tool', 'Magnific', '--shot', 'shot 1'); T(P(u).spend?.length === 2 && P(u).spend[1].shot === 'shot 1', 'a use the guard logged is filled in, not doubled');
  fs.rmSync(tmp, { recursive: true, force: true });
  if (fails.length) { console.error('FAIL ' + fails.join('\nFAIL ')); process.exit(1); }
  console.log('spend self-test: ok'); process.exit(0);
}
const session = process.env.CLAUDE_CODE_SESSION_ID || '', stop = m => { console.log(m); process.exit(2) }, say = m => { console.log(m); process.exit(0) };
const mineOnly = what => { if (!terminal()) stop(`${what} is the maker's own to type, in a terminal window of their own: no assistant can run it for them.`) };
if (o.yes !== undefined) stop(`An assistant cannot write the maker's yes. Show them the question (${S} <project> --question "<shot>") and wait: --check reads what they type in this chat, or they run ${S} <project> --answer "<shot>" in a terminal window of their own.`);
if (str('own')) {
  const name = str('own'), un = o.unlimited !== undefined; let words = '', by = 'this chat';
  if (un && terminal()) { words = await typedLine(`Is ${name} unlimited for you, with no price or credits for each use? Type yes or no: `); by = 'their own terminal'; if (!isYes(words)) stop(`Not recorded: ${name} stays a tool that costs.`) }
  else if (un) { // their own words, naming the tool; or a plain yes to a question that named it. The last word on it counts
    for (const t of logSince(logFile(session)) || []) { const asked = t.shown.split(/(?<=[.!?])\s|\n/).some(x => /\?/.test(x) && holds(x, name) && UN.test(x));
      const v = /\?/.test(t.text) ? null : saysUnlimited(t.text, name); if (v !== null) words = v ? t.text : ''; else if (asked) words = isYes(t.text, 0, 0, name + ' unlimited') ? t.text : isNo(t.text) ? '' : words; }
    if (!words) stop(`Not recorded as unlimited: the maker has not said so in this chat. Ask them "Is ${name} unlimited for you, with no credits for each use?" and wait for their reply, then run this again; or they run it in a terminal window of their own.`) }
  const f = readSaid(); f.tools = [...(f.tools || []).filter(t => wordsOf(t.name).join(' ') !== wordsOf(name).join(' ')), { name, unlimited: un, ...(words ? { words: words.slice(0, 300), by } : {}), at: new Date().toISOString() }]; writeSaid(f);
  say(un ? `${name}: unlimited for the maker ("${words.slice(0, 120)}"). It is never blocked; every use is logged.` : `${name}: the maker already pays for it, so it counts as available (advise.mjs lists it). It still costs credits: each paid call needs its free try, price and yes, and is logged with --add.`);
}
if (str('price')) {
  const pr = prices(ledger(), str('price'));
  console.log(pr.length ? `Paid before (${LEDGER}):\n` + pr.map(([t, u, n, lo, mid, hi]) => `  ${t}: ${n === 1 ? `${mid} ${u}, once` : `typically ${mid} ${u} (${lo} to ${hi}, ${n} times)`}`).join('\n') + '\nA real price beats a table; still run the tool\'s own estimate before spending.'
    : `Nothing paid yet for "${str('price')}". Quote from the tool's own estimate (or guides/models.md, said to be rough), then log it with --quoted.`);
  process.exit(0);
}
const d = pos[0]; if (!d || !fs.existsSync(pj(d))) { console.error('spend.mjs <project folder> --cap | --free | --ask | --check | --add | --result  (a folder with project.json)'); process.exit(1); }
const p = readP(d), D = Q(d), unit = str('unit') || 'credits', save = () => writeP(d, p), shot = str('shot'), tool = str('tool'), now = () => new Date().toISOString();
const inside = f => { for (const x of [path.resolve(d, f), path.resolve(f)]) { const r = path.relative(path.resolve(d), x); if (r && !r.startsWith('..') && !path.isAbsolute(r) && fs.existsSync(x) && fs.statSync(x).isFile()) return r.split(path.sep).join('/'); } return ''; };
if (str('cap')) { p.caps = { ...(p.caps || {}), [unit]: num('cap') }; save(); say(`Cap set: ${num('cap')} ${unit} for this project.`); }
if (str('total')) { const [ok, s] = verdict(p, num('total'), unit); console.log(`${s.replace(' Log it after: --add.', '')}${ok ? ' A quote only: each shot still needs its own free try and yes (--ask), then --check.' : ''}`); process.exit(ok ? 0 : 2); }
if (str('free-first')) { mineOnly('Switching this gate'); const f = readSaid(), off = str('free-first') === 'off', rest = (f.off || []).filter(x => x.project !== path.resolve(d)); f.off = off ? [...rest, { project: path.resolve(d), at: now() }] : rest; writeSaid(f); say(`Free first is ${off ? `off for this project. Back on: ${S} ${D} --free-first on` : 'on again for this project'}.`); }
// the free try on this real shot: a file somebody can look at, and what was wrong with it
if (o.free !== undefined || o['no-free'] !== undefined) {
  if (!shot) stop('Say which shot: --shot "shot 3".');
  const row = { shot, at: now() }, wrong = str('wrong'), free = str('free'), f = str('file') ? inside(str('file')) : '';
  if (o['no-free'] !== undefined) { const why = str('no-free').replace(/[.\s]+$/, ''); if (wordsOf(why).length < 4) stop(`Write down why no free route exists for ${shot}, in a sentence: --no-free "<the reason>". The maker reads it before they say yes.`);
    p.freeTries = [...(p.freeTries || []), { ...row, none: why }]; save(); say(`Recorded for ${shot}: no free route, because ${why}. On the free list for this kind of job, in case one was missed: ${freeRoute(why)}.\nNext, the one question for the maker: ${S} ${D} --ask <price> --tool "<paid tool>" --shot ${Q(shot)}`); }
  if (!free) stop(`Name the free tool that was tried: --free "Blender". A free route for this: ${freeRoute(shot)}.`);
  if (!f) stop(`Not logged: a free try needs its file, inside the project, and ${str('file') ? str('file') + ' is not there' : 'none was named'}. Make the free version of ${shot} first, then: --file <the file it made>.`);
  if (!realFile(path.resolve(d, f))) stop(`Not logged: ${f} is empty, or not a picture, sound, clip, model or page. A free try is a result the maker can look at: make it, then log it.`);
  if (wordsOf(wrong).length < 2) stop('Say what is wrong with the free result: --wrong "the water looks like plastic". If nothing is wrong with it, use it.');
  if (!unlimitedTool(free)) { // a paid tool is not a free try, whatever it is called here
    const { JOBS } = await import('./ways.mjs'), n = bare(free), col = i => JOBS.some(j => n.every(x => wordsOf(j[i]).some(y => like(x, y))));
    if (priced(p, free).some(r => r.amount > 0) || (col(2) && !col(1))) stop(`Not logged: ${free} is a paid tool, so this is not a free try. Try ${freeRoute(shot)}. If the maker has it unlimited, that counts: ${S} --own ${Q(free)} --unlimited`); }
  const mark = print(path.resolve(d, f)), twin = (p.freeTries || []).find(x => x.print === mark && shotKey(x.shot) !== shotKey(shot)); if (twin) stop(`Not logged: ${f} is the free try already logged for ${twin.shot}. Each shot gets its own.`);
  p.freeTries = [...(p.freeTries || []), { ...row, tool: free, file: f, print: mark, wrong: wrong.replace(/[.\s]+$/, '') }]; save();
  say(`Free try logged for ${shot}: ${free}, ${f}. Wrong with it: ${wrong}.\nFix it for free if you can. If only a paid tool will do, the one question for the maker: ${S} ${D} --ask <price> --tool "<paid tool>" --shot ${Q(shot)}`);
}
const lastAsk = s => (p.asks || []).filter(q => shotKey(q.shot) === shotKey(s)).at(-1);
const put = q => `${question(p, d, q)}\n\n(For the assistant: put the lines above to the maker word for word, then stop and wait. Never answer for them: --check reads what they type.)`;
if (o.question !== undefined) { const q = lastAsk(str('question') || shot); if (!q) stop('No question has been written for that shot yet: --ask.'); say(put(q)); }
if (o.answer !== undefined) { mineOnly("The maker's answer"); const q = lastAsk(str('answer') || shot); if (!q) stop('No question is waiting for that shot.'); console.log(question(p, d, q)); const words = await typedLine('> '); if (!isYes(words, most(q), q.price, q.shot + ' ' + q.tool) && !isNo(words)) stop('Not recorded: type a plain yes or no.'); const f = readSaid(); f.answers = [...(f.answers || []), { project: path.resolve(d), shot: q.shot, asked: q.at, words, at: now() }]; writeSaid(f); say(`Recorded: ${words}`); }
if (str('ask')) {
  const price = num('ask'), tries = str('tries') ? num('tries') : 2, plan = str('plan'), f = shot ? freeOf(p, shot) : null;
  if (!tool || !shot || !(price > 0)) stop('The question needs the price, the paid tool and the shot: --ask 140 --tool "Kling 720p" --shot "shot 3".');
  if (![1, 2].includes(tries)) stop('One yes covers one or two tries (--tries 1 or 2): two rejected results stop the tool, so no question asks for more.');
  const un = unlimitedTool(tool); if (un) say(`${un.name} is unlimited for the maker: nothing to ask. Use it, and log it with --add 0.`);
  const r = freeFirst(d, { tool, shot, amount: price, unit }), st = r.stopped; if (r.ok) say(`Nothing to ask: ${r.why} Go on: ${S} ${D} --check ${price} --tool ${Q(tool)} --shot ${Q(shot)}`);
  if (st && wordsOf(plan).length < 3) stop(r.why);
  const fault = !f ? `No free try on record for ${shot}. Try ${freeRoute(tool, shot)} first, log it with --free, then ask.` : freeFault(d, f) || (f.tool && sameTool(f.tool, tool) ? `The free try for ${shot} was made with ${f.tool}, the paid tool itself.` : '');
  if (st ? fault : fault || unjudged(p, d, tool, shot).length) stop(st ? fault : r.why);
  const old = lastAsk(shot), A = old && answerTo(old, d); // once a shot: a question already answered is not put again, unless two rejected results changed the plan since
  const halt = st || (old && !sameTool(old.tool, tool) && stopped(p, d, old.tool, '')); // another method after a stop is a changed plan too
  if (A && (A.yes || A.no) && !(halt && (old.goOn || 0) < halt.length)) stop(`The maker was already asked about ${shot} and said "${A.words}" (${old.tool}, ${old.price} ${old.unit} a try). They are asked once a shot. ${A.yes ? 'Stay within that, or use a free route' : 'Use the free result, or another free route'}: ${freeRoute(tool, shot)}.`);
  const chat = logFile(session), q = { shot, tool, price, unit, tries, at: now(), session, ...(chat ? { logAt: fs.statSync(chat).size } : {}), free: f.none ? { none: f.none } : { tool: f.tool, file: f.file, wrong: f.wrong }, ...(st ? { goOn: st.length, plan } : {}) };
  p.asks = [...(p.asks || []).filter(x => x !== old || A.yes || A.no), q]; save(); // one never answered is replaced, not kept beside the new one
  const g = greenlight(path.resolve(d)); say(`${put(q)}${g.ok ? '' : `\n(Before the call, the Greenlight too: ${g.why.split(': ')[0]}. node scripts/greenlight.mjs check ${D})`}`);
}
if (str('result')) {
  const v = str('result'), r = priced(p, tool).filter(x => shotKey(x.shot) === shotKey(shot)).at(-1), why = str('why'), f = str('file') ? inside(str('file')) : '';
  if (!['kept', 'rejected'].includes(v)) stop('--result is kept or rejected.'); if (!r) stop(`No paid ${tool || 'tool'} try is logged for ${shot || 'that shot'}. Log it first: --add <amount> --tool "<tool>" --shot "<shot>".`);
  if (v === 'kept' && !f) stop(`A kept result has a file in the project: --file make/<clip>${str('file') ? ` (${str('file')} is not there)` : ''}.`); if (v === 'rejected' && wordsOf(why).length < 2) stop('Say what is wrong with it: --why "the hand melts".');
  if (v === 'kept' && r.result === 'rejected' && !terminal()) stop(`Not changed: this result was already rejected${r.why ? ` (${r.why})` : ''}, and a rejected result is not turned into a kept one from here. If that was a mistake, the maker runs this same line in a terminal window of their own.`);
  if (v === 'kept') { const at = path.resolve(d, f), mark = print(at), twin = (p.freeTries || []).find(x => x.print === mark); if (!realFile(at)) stop(`Not recorded: ${f} is empty, or not a picture, sound, clip, model or page. Name the file the paid try made.`); if (twin) stop(`Not recorded: ${f} is the free try for ${twin.shot}, not the paid result. Name the file the paid try made.`); }
  r.result = v; if (f) r.file = f; if (why) r.why = why; save();
  const no = stopped(p, d, tool, ''); say(`${r.shot} with ${r.tool}: ${v}${why ? ` (${why})` : ''}.${no ? '\n' + stopText(no, tool, d) : v === 'rejected' ? ' One more rejected result from it stops its paid work in this project.' : ''}`);
}
// a try paid with no record: only the maker's own yes to this one question clears it
if (o.accept !== undefined) {
  const s = str('accept'), rows = (p.spend || []).filter(r => r.noRecord && !r.accepted), r = rows.find(x => shotKey(x.shot || x.what || x.tool || 'it') === shotKey(s)); if (!r) stop(rows.length ? `No unrecorded paid try for ${s || 'that shot'}. There is one for: ${rows.map(x => x.shot || x.what || x.tool || 'it').join(', ')}.` : 'No paid try here is waiting for this.');
  const K = `${r.shot || s}: ${r.amount} ${r.unit} went to ${r.tool || 'a paid tool'} on ${r.date} with no free try and no yes before it. Do you accept it as spent?`, say1 = x => { r.accepted = { ...x, at: now() }; save(); say(`Recorded: the maker accepts it ("${x.words}").`); };
  if (terminal()) { const w = await typedLine(K + ' Type yes or no: '); if (!isYes(w)) stop('Not recorded.'); say1({ words: w, by: 'their own terminal' }); }
  const t = (logSince(logFile(session)) || []).filter(x => shotKey(x.shown).includes(shotKey(K))).at(-1); if (t && isYes(t.text, 0, 0, 'i know about it')) say1({ words: t.text.slice(0, 300), by: 'this chat', id: t.id });
  stop(`${K}\n\n(For the assistant: put the line above to the maker word for word, wait for their own reply, then run this again. Never answer for them.)`);
}
if (o.audit !== undefined) { const [bad, L] = paidState(d); console.log([...L, ...bad.map(x => 'PROBLEM: ' + x)].join('\n') || 'No paid work in this project.'); process.exit(bad.length ? 2 : 0); }
// a check that passed is noted for the guard hook (toolguard.mjs), which lets the paid call through for ten minutes
const stamp = x => { p.lastCheck = { tool, shot, ...x }; save(); try { const st = path.join(BRAIN(), 'spend-checked.json'); fs.mkdirSync(path.dirname(st), { recursive: true }); fs.writeFileSync(st, JSON.stringify({ at: Date.now(), project: path.resolve(d), amount: num('check'), unit, session, tool, shot, ...x })); } catch {} };
if (str('check')) {
  if (tool && unlimitedTool(tool)) { stamp({ unlimited: true }); say('OK: ' + freeFirst(d, { tool, shot }).why); }
  // the Greenlight comes first (audit fault F1: credits were spent on an empty script): no price check passes without the maker's
  // logged yes on this exact script, or a pilot the maker allowed for this one failure mode, under its own cap
  const pl = str('pilot') ? pilotOf(p, str('pilot')) : null, g = str('pilot') ? null : greenlight(path.resolve(d)), n = num('check');
  const no = str('pilot') ? (!pl ? `There is no pilot "${str('pilot')}" on this project. The maker allows one first: node scripts/greenlight.mjs pilot <project> --mode "${str('pilot')}" --cap <n> --words "their own words".`
    : pl.unit !== unit ? `The pilot "${pl.mode}" is capped in ${pl.unit}, not ${unit}.`
    : (pl.spent || 0) + n > pl.cap ? `Over the pilot's cap: "${pl.mode}" has spent ${pl.spent || 0} ${unit}, this needs ${n}, its cap is ${pl.cap}. A pilot is one small test: the rest waits for the Greenlight.` : '') : g.ok ? '' : g.why;
  // a refused check closes what the one before it opened: the guard reads the last check, whatever it said
  const refuse = m => { try { const f = path.join(BRAIN(), 'spend-checked.json'); if (tool && fs.existsSync(f)) fs.writeFileSync(f, JSON.stringify({ at: Date.now(), project: path.resolve(d), amount: n, unit, session, tool, shot, refused: m.split('\n')[0] })); } catch {} stop(m); };
  if (no) refuse(no);
  // then free first: the free try, what was wrong with it, the price and the maker's yes, and no third try after two rejected results
  const F = freeFirst(d, { tool, shot, amount: n, unit }); if (!F.ok) { const q = lastAsk(shot), A = q && answerTo(q, d); if (A?.no) { q.no = { words: A.words, session: A.session }; save(); } refuse(F.why); }
  const [ok, s0] = verdict(p, n, unit); console.log(s0 + (pl ? ` (pilot "${pl.mode}": ${(pl.spent || 0) + n} of ${pl.cap})` : '')); if (!ok) refuse('');
  console.log(F.why); if (F.ask) { const q = p.asks.find(q => q.at === F.ask.at); q.yes = { words: F.answer.words, by: F.answer.by, id: F.answer.id, session: F.answer.session }; q.checked = now(); delete q.no; } // the record; the proof stays in the chat's log
  // which pilot the last passed price check was for is kept in the project, so the spend logged after it counts against that pilot
  // by itself (the brief and SKILL.md give --add with no --pilot; 150 credits were once logged against a pilot capped at 60)
  stamp({ ...(pl ? { pilot: pl.mode } : {}), ...(F.ask ? { asked: F.ask.at } : {}) }); process.exit(0);
}
if (str('add')) {
  const lc = p.lastCheck || {}, un = tool && unlimitedTool(tool), last = !!lc.tool && (!tool || sameTool(lc.tool, tool)) && (!shot || shotKey(lc.shot) === shotKey(shot)), gone = q => priced(p, q.tool).filter(r => r.asked === q.at).length;
  // the check behind this try: the last one, or the one its own shot passed earlier with a try still open on it
  const ask = last ? (p.asks || []).find(q => q.at === lc.asked) : tool && shot && (p.asks || []).findLast(q => q.checked && sameTool(q.tool, tool) && shotKey(q.shot) === shotKey(shot) && gone(q) < q.tries), own = last || !!ask;
  const row = { amount: num('add'), unit, tool, ...((shot || (own && lc.shot) || str('what')) ? { shot: shot || (own && lc.shot) || str('what') } : {}), what: str('what'), date: now().slice(0, 10), ...(str('quoted') || ask ? { quoted: str('quoted') ? num('quoted') : ask.price } : {}), ...(str('pilot') ? { pilot: str('pilot') } : {}), ...(ask ? { asked: ask.at } : {}), ...(un ? { unlimited: true } : {}) };
  if (!un && ask && row.amount === 0 && (ask.calls || []).length > gone(ask)) { if (!row.what) stop('A call that cost nothing: say what happened to it: --what "failed: timed out".'); ask.calls = ask.calls.slice(0, -1); row.failed = true; } // it gives its try back
  if (!un && !own && row.amount > 0 && !freeOff(d)) row.noRecord = true;
  // a pilot's spend counts against its own cap too: the pilot named here, else the pilot of the last passed price check
  const pl = pilotOf(p, str('pilot') || lc.pilot); if (pl) { pl.spent = (pl.spent || 0) + row.amount; row.pilot = pl.mode; }
  const g = un ? (p.spend || []).findLastIndex(r => r.by === 'guard' && !r.shot && unlimitedTool(r.tool)?.name === un.name) : -1; // the guard already logged this use: its row is filled in, not doubled
  if (g >= 0) p.spend[g] = { ...p.spend[g], ...row }; else p.spend = [...(p.spend || []), row]; save();
  if (row.tool && g < 0) toLedger({ ...row, project: path.basename(path.resolve(d)) });
  const t = totals(p)[unit], cap = (p.caps || {})[unit], m = miss(row.quoted, row.amount);
  console.log(`Logged ${num('add')} ${unit}${tool ? ' on ' + tool : ''}. Total ${t}${cap !== undefined ? ` of ${cap} (${cap - t} left)` : ''} ${unit}.${cap !== undefined && t > cap ? ' OVER THE CAP: tell the maker now.' : ''}${pl ? ` (pilot "${pl.mode}": ${pl.spent} of ${pl.cap}${pl.spent > pl.cap ? ', OVER THE PILOT\'S CAP: tell the maker now' : ''})` : ''}${m ? '\n' + m : ''}`);
  if (row.noRecord) console.log(`NO RECORD: this was paid with no price check behind it (no free try, no yes). Tell the maker now. The make stage shows it, and the next call needs the record first: --free, --ask, --check.`);
  else if (row.failed) console.log('It failed and cost nothing, so it does not count as a try.');
  else if (!un && tool && row.shot) console.log(`Look at it with the maker, then: ${S} ${D} --result kept --tool ${Q(tool)} --shot ${Q(row.shot)} --file <file>   or   --result rejected --why "<what is wrong>"`);
  process.exit(0);
}
const T = totals(p);
console.log((p.spend || []).length ? (p.spend.map(x => `${x.date}  ${x.amount} ${x.unit}  ${x.tool || ''}${x.what || x.shot ? ': ' + (x.what || x.shot) : ''}${x.result ? ` (${x.result})` : ''}`).join('\n') + '\n\n') + Object.entries(T).map(([u, t]) => `${u}: ${t} spent${(p.caps || {})[u] !== undefined ? ` of ${p.caps[u]} (${p.caps[u] - t} left)` : ', no cap set'}`).join('\n') : `Nothing spent yet.${Object.keys(p.caps || {}).length ? ' Caps: ' + Object.entries(p.caps).map(([u, c]) => `${c} ${u}`).join(', ') + '.' : ' No cap set.'}`);
{ const [bad, L] = paidState(d); if (L.length || bad.length) console.log('\n' + [...L, ...bad.map(x => 'PROBLEM: ' + x)].join('\n')); }
}
