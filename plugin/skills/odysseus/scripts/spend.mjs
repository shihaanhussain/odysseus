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
//   node scripts/spend.mjs <project> --refund 40 --tool "Kling 720p" --what "charged twice"    money that came back: asks the maker, and only
//                                      their own yes takes it off the total, once and never below zero
//   node scripts/spend.mjs --own "Magnific" [--unlimited]                a tool the maker already pays for; unlimited only in their own words
//   node scripts/spend.mjs <project> --audit                              paid tries with no record, or not judged yet (exit 2)
//   node scripts/spend.mjs <project> --failed timeout|refused|error|bad|charged --tool "Kling 720p" --what "shot 3" [--why "..."] [--json]
//                                      a paid step failed: the next steps in order (look, log, ask, retake only after a yes);
//                                      the third failed try of one --what says change the shot. Kept in project.json (failed).
//   node scripts/spend.mjs <project>                                      every spend, totals and what is left
//   node scripts/spend.mjs --price "seedance 720p"                        what that tool really cost before, across every project
//   node scripts/spend.mjs --audit <chat log .jsonl> [--json]             the same after the fact, from the chat's own log: did every paid call have a price check
//                                      in the 10 minutes before it? exit 2 names each one that did not. Also notes a paid call the maker was never told a price for.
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
import { judge } from './toolguard.mjs';
import { state as greenlight, keepSpent, pilotOf, pilotUsed } from './greenlight.mjs';
import { linesOf } from './chatlog.mjs'; // a chat's log, line by line, for the audit
import { answer, unlimited, yesToLine } from './makersaid.mjs'; // the one reader of the maker's chat: it answers yes or no, never with their words
import { readSaid, terminal, writeSaid } from './makernotes.mjs'; // what the maker settled for themselves
import { bare, holds, isNo, isYes, like, sameTool, shotKey, shotNums, wordsOf } from './yeswords.mjs'; // how words are read
import { pastForecast } from './forecast.mjs';

const here = path.dirname(fileURLToPath(import.meta.url)), argv = process.argv.slice(2), o = {}, pos = [];
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) o[argv[i].slice(2)] = argv[i + 1] === undefined || argv[i + 1].startsWith('--') ? true : argv[++i]; else pos.push(argv[i]);
const str = k => (o[k] && o[k] !== true ? String(o[k]) : ''), num = k => +str(k).replace(/[,$£€]/g, '');
const pj = d => path.join(path.resolve(d), 'project.json');
export const totals = p => (p.spend || []).reduce((t, x) => ({ ...t, [x.unit]: (t[x.unit] || 0) + x.amount }), {});
// the cap that holds: the maker's own, or the tighter limit Mentes (executive producer, project.json mentes.caps) set under it; Mentes never raises it
export const capOf = (p, unit) => { const own = (p.caps || {})[unit], ep = (p.mentes?.caps || {})[unit]; return own === undefined || !(ep < own) ? own : ep; };
const whose = (p, unit) => capOf(p, unit) < (p.caps || {})[unit] ? ` (the limit Mentes set; the maker's cap is ${p.caps[unit]})` : '';
// the verdict for one more spend: [ok, sentence]
export function verdict(p, amount, unit) {
  const spent = totals(p)[unit] || 0, cap = capOf(p, unit);
  if (cap === undefined) return [false, `No cap set for ${unit} on this project. Ask the maker for one (how many ${unit} at most) before spending.`];
  return spent + amount > cap ? [false, `Over the cap: ${spent} ${unit} spent, this needs ${amount}, the cap is ${cap}${whose(p, unit)}. Do not spend. Ask the maker to raise the cap or choose a cheaper way.`]
    : [true, `OK: ${spent} ${unit} spent so far, this ${amount} brings it to ${spent + amount} of ${cap} (${cap - spent - amount} left). Log it after: --add.`];
}

// a paid step that failed (idea: vibeframe's recovery field; own code): the next steps in order, each an action a script can read and
// a reason a person can. Nothing here spends: a retake always waits for the price and the maker's yes.
const KINDS = {
  timeout: ['unknown', [['look', 'open the tool\'s own history or library: the job often finished after the wait ran out'], ['wait', 'if it is still running there, wait for it; do not send it again, a second send pays twice'], ['log', 'if it was charged, log it: spend.mjs <project> --add'], ['ask', 'tell the maker what the history shows before anything is sent again']]],
  refused: ['usually not', [['change-prompt', 'the tool refused the prompt: change what it objected to; the same prompt is never sent again as it was'], ['look', 'check the balance: most tools do not charge a refusal, some do'], ['ask', 'tell the maker what was refused and what the changed prompt says']]],
  error: ['unknown', [['look', 'check the tool\'s history and balance: an error can still have charged'], ['log', 'if it was charged, log it: spend.mjs <project> --add'], ['ask', 'tell the maker; one more try of the same call needs the price told again and a yes']]],
  bad: ['yes', [['log', 'the result is wrong but it was paid: spend.mjs <project> --add'], ['keep', 'keep the file and say what is wrong with it (the good two seconds may still be used)'], ['retake', 'another take of the same shot', 'price told, then the maker\'s yes']]],
  charged: ['yes', [['log', 'charged with nothing to show: spend.mjs <project> --add'], ['look', 'look for the file in the tool\'s history or library before calling it lost'], ['ask', 'tell the maker: only the maker asks the tool for a refund']]],
};
export function recover(kind, tries) {
  const k = KINDS[kind]; if (!k) return null;
  let next = k[1].map(([action, why, needs]) => ({ action, why, ...(needs ? { needs } : {}) }));
  if (tries >= 3) next = [...next.filter(x => x.action !== 'retake' && x.action !== 'change-prompt'), { action: 'change-shot', why: tries + ' failed tries of this step: change the shot (go wider, another angle, hide what keeps breaking) or the tool; the same idea is not tried again' }];
  return { kind, tries, charged: k[0], ask: true, next };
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
const most = q => +(q.price * q.tries).toFixed(4); // the most one yes can cost
export const makerTools = () => readSaid().tools || [];
export const unlimitedTool = (text, hookLog = '') => { const t = makerTools().find(t => t.unlimited && (holds(text, t.name) || wordsOf(text).join('').includes(wordsOf(t.name).join('')) && wordsOf(t.name).join('').length > 5)); return t && !takenBack(t, hookLog) ? t : null; };
// "it isn't unlimited any more", typed since in this chat, ends it for good: a paid tool again until they say otherwise
const checked = {};
function takenBack(t, hookLog) {
  if (t.name in checked) return checked[t.name];
  const no = unlimited(t.name, { chats: [idOf(hookLog), process.env.CLAUDE_CODE_SESSION_ID], from: t.at || '' }).says === false;
  if (no) { const f = readSaid(); f.tools = (f.tools || []).map(y => y.name === t.name ? { name: y.name, unlimited: false, at: new Date().toISOString() } : y); try { writeSaid(f) } catch { } }
  return checked[t.name] = no;
}
const idOf = log => log ? path.basename(String(log), '.jsonl') : ''; // the chat a hook was called from, by its id: the log itself is read only where the host keeps it (makersaid.mjs)
const freeOff = d => (readSaid().off || []).find(x => x.project === path.resolve(d)) || null;

// the maker's answer to one question: { yes, no, by, id, session } or { why }. Read by makersaid.mjs from the chats Claude Code keeps (the one it was
// asked in, the one it was answered in, this one), or typed by the maker in their own terminal. A "yes" in project.json is only a note.
export function answerTo(q, d, hookLog = '') {
  const chats = [...new Set([idOf(hookLog), q.session, q.yes?.session, q.no?.session, process.env.CLAUDE_CODE_SESSION_ID].filter(Boolean))];
  return answer(q, { asks: readP(d).asks || [], chats, typed: (readSaid().answers || []).filter(x => x.project === path.resolve(d) && x.asked === q.at), key: 'paid|' + path.resolve(d) });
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
  const un = tool && unlimitedTool(tool, hookLog); if (un) return { ok: true, unlimited: un, why: `${un.name} is unlimited for the maker (they said so on ${(un.at || '').slice(0, 10)}): not blocked. Log each use: ${S} ${D} --add 0 --tool ${Q(tool)} --shot "<shot>"` };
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
  if (A.no) return no(`The maker said no to paying for ${shot}. Use the free result, or another method: ${freeRoute(tool, shot)}. Only if they bring it up again, put the question to them again: ${S} ${D} --question ${Q(shot)}`);
  if (!A.yes) return no(`No yes from the maker for ${shot} with ${q.tool} (${q.price} ${q.unit} a try): ${A.why}.${q.yes ? ' project.json says yes, but the maker never typed it: a yes an assistant writes does not count.' : ''}\n${A.blind ? `The maker answers in a terminal window of their own: ${S} ${D} --answer ${Q(shot)}` : `Show them the question word for word and wait for their own reply: ${S} ${D} --question ${Q(shot)}`}`);
  if (unit !== q.unit) return no(`The maker said yes to ${q.price} ${q.unit}, not to a price in ${unit}.`);
  if (amount > q.price) return no(`The maker said yes to ${q.price} ${q.unit} a try for ${shot}; this needs ${amount}. They are asked once a shot: stay within that price (shorter, smaller, a cheaper model), or use the free result.`);
  const used = priced(p, tool).filter(r => shotKey(r.shot) === shotKey(shot) && r.asked === q.at).length, sent = (q.calls || []).length; // tries logged, and calls the guard let through
  if (!seen && sent > used && sent >= q.tries) return no(`The maker's yes for ${shot} was for ${q.tries} ${q.tries === 1 ? 'try' : 'tries'}, and ${sent} ${sent === 1 ? 'call' : 'calls'} went out with ${used} logged. Log each one: ${S} ${D} --add <amount> --tool ${Q(tool)} --shot ${Q(shot)}. A call that failed and cost nothing: --add 0 --what "failed: <what happened>".`);
  if (!seen && used >= q.tries) return no(`The maker's yes for ${shot} was for ${q.tries} ${q.tries === 1 ? 'try' : 'tries'}, and ${used} went. Change the plan: another shot, another method (${freeRoute(tool, shot)}), or a smaller test.`);
  return { ok: true, ask: q, answer: A, why: `Free first: ${f.none ? `no free route (${f.none})` : `${f.tool} was tried on ${shot} (${f.file}): ${f.wrong}`}. The maker said yes to ${q.price} ${q.unit} (${A.by}, ${String(A.at).slice(0, 16).replace('T', ' ')}).` };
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
const question = (p, d, q) => { const spent = totals(p)[q.unit] || 0, cap = capOf(p, q.unit), no = q.goOn ? rejects(p, d, q.tool, q.shot) : [], gone = q.goOn ? [] : (p.spend || []).filter(r => r.result === 'rejected');
  return [`${q.shot}: may I pay for it with ${q.tool}?`,
    q.free.none ? `Free route: none exists for this, because ${q.free.none}.` : `Free try: ${q.free.tool}, ${q.free.file}. What was wrong with it: ${q.free.wrong}.`,
    `Price: ${q.price} ${q.unit} a try, at most ${q.tries} ${q.tries === 1 ? 'try' : 'tries'}, so ${most(q)} ${q.unit} at the most. Spent so far: ${spent}${cap !== undefined ? ` of ${cap}` : ''} ${q.unit}.`,
    ...(q.goOn ? [`${q.goOn} ${q.tool} results were already thrown away in this project (${no.map(r => r.shot).join(', ')}). What changes this time: ${q.plan}. Go on with it?`] : []), ...(gone.length ? [`Paid results thrown away in this project so far: ${gone.length} (${[...new Set(gone.map(r => r.tool))].join(', ')}).`] : []),
    ...(cap === undefined ? [`There is no limit on this project yet: what is the most it may spend, in ${q.unit}?`] : []), 'Yes or no?'].join('\n'); };
const typedLine = async q => { const rl = (await import('node:readline/promises')).createInterface({ input: process.stdin, output: process.stdout }); try { return (await rl.question(q)).trim() } finally { rl.close() } };

const isMain = process.argv[1] && ((a, b) => { try { return fs.realpathSync(path.resolve(a)) === fs.realpathSync(b) } catch { return path.resolve(a) === b } })(process.argv[1], fileURLToPath(import.meta.url));
if (isMain) {
if (pos[0] === 'test') {
  const ok = (c, t) => { if (!c) { console.error('FAIL ' + t); process.exit(1); } }, p = { caps: { credits: 300 }, spend: [{ amount: 140, unit: 'credits' }, { amount: 5, unit: 'dollars' }] };
  ok(verdict(p, 140, 'credits')[0] === true, 'under the cap'); ok(verdict(p, 200, 'credits')[0] === false, 'over the cap stops');
  ok(verdict(p, 1, 'dollars')[0] === false, 'no cap for a unit stops');
  const ep = { caps: { credits: 10 }, mentes: { caps: { credits: 2 } }, spend: [] }; // Mentes, the executive producer, may set a tighter limit than the maker's cap: the lower one holds
  ok(verdict(ep, 3, 'credits')[0] === false && /Mentes/.test(verdict(ep, 3, 'credits')[1]), 'the limit Mentes set stops a spend the maker\'s cap would allow'); ok(verdict(ep, 2, 'credits')[0] === true, 'a spend inside the limit Mentes set goes on');
  ok(verdict({ ...ep, mentes: { caps: { credits: 50 } } }, 11, 'credits')[0] === false, 'Mentes never raises the maker\'s cap'); ok(totals(p).credits === 140 && totals(p).dollars === 5, 'totals per unit');
  ok(miss(4300, 8640).includes('+101%') && miss(4300, 4160) === '' && miss(0, 50) === '', 'a quote that missed by more than 20% is said');
  const rows = [{ tool: 'Magnific Seedance 2.5 720p', unit: 'credits', amount: 4160 }, { tool: 'Magnific Seedance 2.5 720p', unit: 'credits', amount: 4160 }, { tool: 'Magnific Seedance 2.5 1080p', unit: 'credits', amount: 8640 }, { tool: 'Kling 720p', unit: 'credits', amount: 140 }];
  const pr = prices(rows, 'seedance 720p'); ok(pr.length === 1 && pr[0][2] === 2 && pr[0][4] === 4160, 'past prices match every word asked');
  // a paid step that failed: what to do next, as steps a script can read
  const t1 = recover('timeout', 1), b1 = recover('bad', 1), b3 = recover('bad', 3), rf = recover('refused', 1);
  ok(t1.next[0].action === 'look' && !t1.next.some(x => x.action === 'retry') && t1.ask === true, 'planted fault: a timed-out paid call is never sent again before its history is looked at (a second send pays twice)');
  ok(b1.next[0].action === 'log' && b1.next.some(x => x.action === 'retake' && x.needs === 'price told, then the maker\'s yes'), 'a bad result was still paid: log it, and a retake waits for the price and the yes');
  ok(b3.next.some(x => x.action === 'change-shot') && !b3.next.some(x => x.action === 'retake'), 'planted fault: the third failed try of one shot changes the shot, never a fourth take of the same');
  ok(rf.next[0].action === 'change-prompt' && rf.charged === 'usually not', 'a refused prompt is changed, never sent again as it was');
  ok(recover('weird', 1) === null, 'an unknown kind of failure is asked about, not guessed');
  ok(recover('error', 1).next.every(x => x.action && x.why), 'good case: every step has an action and a reason');
  { // --audit: the chat log itself, not the project's files
    const t0 = Date.parse('2026-12-01T10:00:00Z'), at = m => new Date(t0 + m * 60000).toISOString(); let n = 0;
    const say = (m, text) => JSON.stringify({ type: 'assistant', timestamp: at(m), message: { content: [{ type: 'text', text }] } }), maker = (m, text) => JSON.stringify({ type: 'user', timestamp: at(m), message: { content: text } });
    const use = (m, name, input, res, err) => { const id = 'u' + (++n); return [JSON.stringify({ type: 'assistant', timestamp: at(m), message: { content: [{ type: 'tool_use', id, name, input }] } }), JSON.stringify({ type: 'user', timestamp: at(m + 0.1), message: { content: [{ type: 'tool_result', tool_use_id: id, is_error: !!err, content: res || 'done' }] } })] };
    const chk = (m, res) => use(m, 'Bash', { command: 'node scripts/spend.mjs proj --check 140' }, res || 'Fine: 0 credits spent, this needs 140, the cap is 300.'), gen = (m, extra, res, err) => use(m, 'mcp__abc__video_generate', { prompt: 'x', ...extra }, res, err);
    const A = lines => audit(lines.flat().join('\n'));
    const good = A([say(0, 'This clip costs 140 credits. OK?'), maker(1, 'yes'), chk(2), gen(3)]);
    ok(good.paid === 1 && good.unchecked.length === 0 && good.notes.length === 0, 'audit: a price said, a yes, a check, then the paid call: passes untouched ' + JSON.stringify(good));
    const bad = A([say(0, 'This clip costs 140 credits. OK?'), maker(1, 'yes'), gen(3)]);
    ok(bad.unchecked.length === 1 && /video_generate/.test(bad.unchecked[0].tool) && /no price check/.test(bad.unchecked[0].why), 'audit, planted fault: a paid call with no spend.mjs --check before it is named');
    ok(A([say(0, '140 credits'), maker(1, 'yes'), chk(2), gen(20)]).unchecked[0].why.includes('18 minutes'), 'audit: a check older than 10 minutes does not count');
    ok(/over the cap|said no/i.test(A([say(0, '140 credits'), maker(1, 'yes'), chk(2, 'Over the cap: 290 credits spent, this needs 140, the cap is 300. Do not spend.'), gen(3)]).unchecked[0].why), 'audit: a check that said no does not count');
    ok(A([gen(3, { quoteOnly: true }), use(4, 'mcp__abc__models_list', {})]).paid === 0, 'audit: a quote and a list are not spending');
    ok(A([gen(3, {}, 'The user denied this tool call', true)]).paid === 0, 'audit: a call the maker refused was never made');
    const silent = A([maker(0, 'make the clip'), chk(2), gen(3)]);
    ok(silent.unchecked.length === 0 && silent.notes.length === 1 && /never told a price/.test(silent.notes[0].why), 'audit: checked, but no price was ever said to the maker: a note to read, not a fail');
    ok(A([say(0, 'Five clips, 700 credits in all. OK?'), maker(1, 'go'), chk(2), gen(3), gen(4), gen(5)]).notes.length === 0, 'audit: one yes covers the batch it was asked for');
    ok(/1 of 1 paid call/.test(auditText(bad)) && /3 of 3|every one/.test(auditText(A([say(0, '700 credits'), maker(1, 'go'), chk(2), gen(3), gen(4), gen(5)]))), 'audit: the report counts what it read');
  }
  { // a long chat's log is bigger than one string can hold: it is read line by line, in pieces
    const os = await import('node:os'), pth = await import('node:path'), d = fs.mkdtempSync(pth.join(os.tmpdir(), 'audit-')), lf = pth.join(d, 'log.jsonl');
    const L = (o) => JSON.stringify(o), T = m => new Date(Date.UTC(2027, 0, 4, 8, m)).toISOString();
    const text = [L({ type: 'user', timestamp: T(0), message: { content: 'make the café shot — “now”' } }), L({ type: 'other', pad: 'é'.repeat(5000) }), L({ type: 'assistant', timestamp: T(1), message: { content: [{ type: 'tool_use', id: 'g1', name: 'mcp__x__video_generate', input: { prompt: 'a café' } }] } }), L({ type: 'user', timestamp: T(2), message: { content: [{ type: 'tool_result', tool_use_id: 'g1', content: 'ok' }] } })].join('\r\n') + '\n';
    fs.writeFileSync(lf, text); const whole = audit(text), piece = audit(linesOf(lf, 1000));
    if (JSON.stringify(piece) !== JSON.stringify(whole) || piece.unchecked.length !== 1) { console.error('spend self-test failed: audit: a log read in small pieces (lines and letters cut across the pieces) gives the same report as the log read whole: ' + JSON.stringify(piece).slice(0, 300) + ' vs ' + JSON.stringify(whole).slice(0, 300)); process.exit(1) }
    fs.rmSync(d, { recursive: true, force: true });
  }
  console.log('spend self-test: ok'); process.exit(0);
}
// after the fact, from a chat's own log (a file), or from this project's records (--audit with a project: below)
if (o.audit && o.audit !== true) {
  if (!fs.existsSync(o.audit) || fs.statSync(o.audit).isDirectory()) { console.error('No chat log ' + o.audit + '. Give the .jsonl file of the chat (Claude Code keeps them under ~/.claude/projects/<project>/).'); process.exit(1) }
  const r = audit(linesOf(o.audit)); console.log(o.json ? JSON.stringify(r, null, 1) : auditText(r)); process.exit(r.unchecked.length ? 2 : 0);
}
const session = process.env.CLAUDE_CODE_SESSION_ID || '', stop = m => { console.log(m); process.exit(2) }, say = m => { console.log(m); process.exit(0) };
const mineOnly = what => { if (!terminal()) stop(`${what} is the maker's own to type, in a terminal window of their own: no assistant can run it for them.`) };
if (o.yes !== undefined) stop(`An assistant cannot write the maker's yes. Show them the question (${S} <project> --question "<shot>") and wait: --check reads what they type in this chat, or they run ${S} <project> --answer "<shot>" in a terminal window of their own.`);
if (str('own')) {
  const name = str('own'), un = o.unlimited !== undefined; let by = 'this chat';
  if (un && terminal()) { const words = await typedLine(`Is ${name} unlimited for you, with no price or credits for each use? Type yes or no: `); by = 'their own terminal'; if (!isYes(words)) stop(`Not recorded: ${name} stays a tool that costs.`) }
  else if (un) { // their own words, naming the tool; or a plain yes to a question that named it. The last word on it counts
    if (unlimited(name, { chats: [session] }).says !== true) stop(`Not recorded as unlimited: the maker has not said so in this chat. Ask them "Is ${name} unlimited for you, with no credits for each use?" and wait for their reply, then run this again; or they run it in a terminal window of their own.`) }
  const f = readSaid(); f.tools = [...(f.tools || []).filter(t => wordsOf(t.name).join(' ') !== wordsOf(name).join(' ')), { name, unlimited: un, ...(un ? { by } : {}), at: new Date().toISOString() }]; writeSaid(f);
  say(un ? `${name}: unlimited for the maker, on their own word (${by}). It is never blocked; every use is logged.` : `${name}: the maker already pays for it, so it counts as available (advise.mjs lists it). It still costs credits: each paid call needs its free try, price and yes, and is logged with --add.`);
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
// an amount is a number, 0 or more: one below zero would take the total down, and one that is no number would break every total after it
for (const k of ['cap', 'total', 'check', 'add', 'quoted']) if (str(k) && !(/\d/.test(str(k)) && Number.isFinite(num(k)) && num(k) >= 0)) stop(`--${k} takes a number, 0 or more, and "${str(k)}" is not one. Nothing was saved. Money that came back: ${S} ${D} --refund <amount> --tool "<tool>" --what "<why>", which asks the maker.`);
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
if (o.answer !== undefined) { mineOnly("The maker's answer"); const q = lastAsk(str('answer') || shot); if (!q) stop('No question is waiting for that shot.'); console.log(question(p, d, q)); const words = await typedLine('> '); if (!isYes(words, most(q), q.price, q.shot + ' ' + q.tool) && !isNo(words)) stop('Not recorded: type a plain yes or no.'); const f = readSaid(); f.answers = [...(f.answers || []), { project: path.resolve(d), shot: q.shot, asked: q.at, yes: isYes(words, most(q), q.price, q.shot + ' ' + q.tool), at: now() }]; writeSaid(f); say(`Recorded: ${f.answers.at(-1).yes ? 'yes' : 'no'}.`); }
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
  if (A && (A.yes || A.no) && !(halt && (old.goOn || 0) < halt.length)) stop(`The maker was already asked about ${shot} and said ${A.yes ? 'yes' : 'no'} (${old.tool}, ${old.price} ${old.unit} a try). They are asked once a shot. ${A.yes ? 'Stay within that, or use a free route' : 'Use the free result, or another free route'}: ${freeRoute(tool, shot)}.`);
  const q = { shot, tool, price, unit, tries, at: now(), session, free: f.none ? { none: f.none } : { tool: f.tool, file: f.file, wrong: f.wrong }, ...(st ? { goOn: st.length, plan } : {}) };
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
  const K = `${r.shot || s}: ${r.amount} ${r.unit} went to ${r.tool || 'a paid tool'} on ${r.date} with no free try and no yes before it. Do you accept it as spent?`, say1 = x => { r.accepted = { ...x, at: now() }; save(); say(`Recorded: the maker accepts it (${x.by}).`); };
  if (terminal()) { const w = await typedLine(K + ' Type yes or no: '); if (!isYes(w)) stop('Not recorded.'); say1({ by: 'their own terminal' }); }
  const t = yesToLine(K, { chats: [session], easy: 'i know about it', key: 'accept|' + path.resolve(d) + '|' + K }); if (t) say1({ by: 'this chat', session: t.session });
  stop(`${K}\n\n(For the assistant: put the line above to the maker word for word, wait for their own reply, then run this again. Never answer for them.)`);
}
// money that came back: the one thing that takes the total down, and only on the maker's own yes to this one question. One yes, one refund. A pilot's own
// count stays as it is, so a refund never opens room under a pilot's cap
if (o.refund !== undefined) {
  const n = num('refund'), had = totals(p)[unit] || 0, left = +(had - n).toFixed(4), what = str('what').replace(/[?\s]+/g, ' ').trim();
  if (!/\d/.test(str('refund')) || !Number.isFinite(n) || n <= 0) stop('--refund takes a number above 0: the amount that came back.');
  if (!tool || wordsOf(what).length < 2) stop('Say which tool gave it back, and why: --refund 40 --tool "Runway" --what "the clip was charged twice".');
  if (left < 0) stop(`Not taken off: ${had} ${unit} is logged as spent here, so ${n} cannot have come back. A refund never takes the total below zero.`);
  const K = `${tool} gave back ${n} ${unit} (${what}), so what this project has spent goes from ${had} to ${left} ${unit}. Did that money come back?`;
  const back = by => { p.spend = [...(p.spend || []), { amount: -n, unit, tool, what: 'refund: ' + what, date: now().slice(0, 10), refund: true, yes: { ...by, at: now() } }]; save(); say(`Refund logged on the maker's own yes (${by.by}). Total ${left} ${unit}.`); };
  if (terminal()) { const w = await typedLine(K + ' Type yes or no: '); if (!isYes(w)) stop('Not recorded.'); back({ by: 'their own terminal' }); }
  const t = yesToLine(K, { chats: [session], easy: 'it did came back refund refunded', key: 'refund|' + path.resolve(d) + '|' + K, once: true }); if (t) back({ by: 'this chat', session: t.session });
  stop(`${K}\n\n(For the assistant: put the line above to the maker word for word, wait for their own reply, then run this again. Never answer for them.)`);
}
if (o.audit !== undefined) { const [bad, L] = paidState(d); console.log([...L, ...bad.map(x => 'PROBLEM: ' + x)].join('\n') || 'No paid work in this project.'); process.exit(bad.length ? 2 : 0); }
// a check that passed is noted for the guard hook (toolguard.mjs), which lets the paid call through for ten minutes
const stamp = x => { p.lastCheck = { tool, shot, ...x }; save(); try { const st = path.join(BRAIN(), 'spend-checked.json'); fs.mkdirSync(path.dirname(st), { recursive: true }); fs.writeFileSync(st, JSON.stringify({ at: Date.now(), project: path.resolve(d), amount: num('check'), unit, session, tool, shot, ...x })); } catch {} };
if (str('check')) {
  if (tool && unlimitedTool(tool)) { stamp({ unlimited: true }); say('OK: ' + freeFirst(d, { tool, shot }).why); }
  // the Greenlight comes first (audit fault F1: credits were spent on an empty script): no price check passes without the maker's
  // logged yes on this exact script, or a pilot the maker allowed for this one failure mode, under its own cap
  const pl = str('pilot') ? pilotOf(p, str('pilot'), path.resolve(d)) : null, g = str('pilot') ? null : greenlight(path.resolve(d)), n = num('check');
  const used = pl && pilotUsed(pl, d); if (used) pl.spent = used.spent;
  const no = str('pilot') ? (!pl ? `There is no pilot "${str('pilot')}" on this project. The maker allows one first: node scripts/greenlight.mjs pilot <project> --mode "${str('pilot')}" --cap <n> (it prints the question to put to them).`
    : pl.unit !== unit ? `The pilot "${pl.mode}" is capped in ${pl.unit}, not ${unit}.`
    : used.why ? used.why
    : pl.spent + n > pl.cap ? `Over the pilot's cap: "${pl.mode}" has spent ${pl.spent || 0} ${unit}, this needs ${n}, its cap is ${pl.cap}. A pilot is one small test: the rest waits for the Greenlight.` : '') : g.ok ? '' : g.why;
  // a refused check closes what the one before it opened: the guard reads the last check, whatever it said
  const refuse = m => { try { const f = path.join(BRAIN(), 'spend-checked.json'); if (tool && fs.existsSync(f)) fs.writeFileSync(f, JSON.stringify({ at: Date.now(), project: path.resolve(d), amount: n, unit, session, tool, shot, refused: m.split('\n')[0] })); } catch {} stop(m); };
  if (no) refuse(no);
  // then free first: the free try, what was wrong with it, the price and the maker's yes, and no third try after two rejected results
  const F = freeFirst(d, { tool, shot, amount: n, unit }); if (!F.ok) { const q = lastAsk(shot), A = q && answerTo(q, d); if (A?.no) { q.no = { at: A.at, session: A.session }; save(); } refuse(F.why); }
  const [ok, s0] = verdict(p, n, unit); console.log(s0 + (pl ? ` (pilot "${pl.mode}": ${(pl.spent || 0) + n} of ${pl.cap})` : '')); if (!ok) refuse('');
  console.log(F.why); if (F.ask) { const q = p.asks.find(q => q.at === F.ask.at); q.yes = { at: F.answer.at, by: F.answer.by, id: F.answer.id, session: F.answer.session }; q.checked = now(); delete q.no; } // the record; the proof stays in the chat's log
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
  const pl = pilotOf(p, str('pilot') || lc.pilot); if (pl) { pl.spent = pilotUsed(pl, d).spent + Math.max(0, row.amount); keepSpent(pl, d); row.pilot = pl.mode; }
  const g = un ? (p.spend || []).findLastIndex(r => r.by === 'guard' && !r.shot && unlimitedTool(r.tool)?.name === un.name) : -1; // the guard already logged this use: its row is filled in, not doubled
  if (g >= 0) p.spend[g] = { ...p.spend[g], ...row }; else p.spend = [...(p.spend || []), row]; save();
  if (row.tool && g < 0) toLedger({ ...row, project: path.basename(path.resolve(d)) });
  const t = totals(p)[unit], cap = capOf(p, unit), m = miss(row.quoted, row.amount);
  console.log(`Logged ${num('add')} ${unit}${tool ? ' on ' + tool : ''}. Total ${t}${cap !== undefined ? ` of ${cap} (${cap - t} left)` : ''} ${unit}.${cap !== undefined && t > cap ? ' OVER THE CAP: tell the maker now.' : ''}${pl ? ` (pilot "${pl.mode}": ${pl.spent} of ${pl.cap}${pl.spent > pl.cap ? ', OVER THE PILOT\'S CAP: tell the maker now' : ''})` : ''}${m ? '\n' + m : ''}${!un && pastForecast(p, unit) ? '\n' + pastForecast(p, unit) : ''}`);
  if (row.noRecord) console.log(`NO RECORD: this was paid with no price check behind it (no free try, no yes). Tell the maker now. The make stage shows it, and the next call needs the record first: --free, --ask, --check.`);
  else if (row.failed) console.log('It failed and cost nothing, so it does not count as a try.');
  else if (!un && tool && row.shot) console.log(`Look at it with the maker, then: ${S} ${D} --result kept --tool ${Q(tool)} --shot ${Q(row.shot)} --file <file>   or   --result rejected --why "<what is wrong>"`);
  process.exit(0);
}
if (str('failed')) {
  const kind = str('failed'), what = str('what'), tries = (p.failed || []).filter(x => x.what === what && what).length + 1, r = recover(kind, tries);
  if (!r) { console.error('What kind of failure? --failed timeout | refused | error | bad | charged  (timeout: no answer came; refused: the tool rejected the prompt; error: the tool broke; bad: a file came but it is wrong; charged: paid, no file)'); process.exit(1); }
  const row = { ...r, tool: str('tool'), what, why: str('why'), date: new Date().toISOString().slice(0, 10) }; p.failed = [...(p.failed || []), row]; save();
  if (o.json) console.log(JSON.stringify(row, null, 1));
  else console.log(`Failed paid step${row.tool ? ' on ' + row.tool : ''}${what ? ' (' + what + ')' : ''}: ${kind}, try ${tries}. Charged: ${r.charged}.\n` + r.next.map((x, i) => `  ${i + 1}. ${x.action}: ${x.why}${x.needs ? ' (needs: ' + x.needs + ')' : ''}`).join('\n') + '\nNothing is sent again until the maker has heard this.');
  process.exit(0);
}
const T = totals(p);
console.log((p.spend || []).length ? (p.spend.map(x => `${x.date}  ${x.amount} ${x.unit}  ${x.tool || ''}${x.what || x.shot ? ': ' + (x.what || x.shot) : ''}${x.result ? ` (${x.result})` : ''}`).join('\n') + '\n\n') + Object.entries(T).map(([u, t]) => `${u}: ${t} spent${capOf(p, u) !== undefined ? ` of ${capOf(p, u)}${whose(p, u)} (${capOf(p, u) - t} left)` : ', no cap set'}`).join('\n') : `Nothing spent yet.${Object.keys(p.caps || {}).length ? ' Caps: ' + Object.entries(p.caps).map(([u, c]) => `${c} ${u}`).join(', ') + '.' : ' No cap set.'}`);

// ---- --audit: the chat log read after the fact. The guard (toolguard.mjs) asks before a paid call; this proves from the log what really happened,
// with the guard's own idea of what a paid call is. (Reading the log for required steps: the idea in srpadmanabhuni/agentest, Apache-2.0; no code taken.)
function audit(text) {
  const ev = [], results = {}; let n = 0;
  for (const line of (typeof text === 'string' ? text.split('\n') : text)) {
    n++; if (!line.includes('"assistant"') && !line.includes('"user"')) continue;
    let j; try { j = JSON.parse(line) } catch { continue } if ((j.type !== 'assistant' && j.type !== 'user') || !j.message) continue;
    const t = Date.parse(j.timestamp) || 0, c = j.message.content;
    if (j.type === 'user' && typeof c === 'string') { if (!j.isMeta && c.trim() && !/^<(command|local-command|system-reminder|task-notification)/.test(c.trim())) ev.push({ k: 'maker', t, n }); continue }
    if (!Array.isArray(c)) continue;
    for (const b of c) {
      if (b.type === 'tool_result') results[b.tool_use_id] = { err: !!b.is_error, text: typeof b.content === 'string' ? b.content : (b.content || []).map(x => x.text || '').join(' ') };
      else if (j.type === 'user' && b.type === 'text' && !j.isMeta && !c.some(x => x.type === 'tool_result') && !/^\s*<(system-reminder|task-notification|command)/.test(b.text || '')) ev.push({ k: 'maker', t, n });
      else if (j.type === 'assistant' && b.type === 'text' && /\b\d[\d,.]*\s*(credits?|dollars?|usd|cents?)\b|[$£€]\s?\d/i.test(b.text || '')) ev.push({ k: 'price', t, n });
      else if (j.type === 'assistant' && b.type === 'tool_use') ev.push({ k: 'use', t, n, id: b.id, name: b.name, input: b.input || {} });
    }
  }
  const brain = process.env.ODYSSEUS_BRAIN; process.env.ODYSSEUS_BRAIN = path.join(os.tmpdir(), 'odysseus-audit-no-stamp'); // ask the guard with no price check on file: is this a paid call?
  const out = { paid: 0, unchecked: [], notes: [], calls: 0, makerSpoke: 0 }; let check = null, price = 0, yes = 0;
  try {
    for (const e of ev) {
      if (e.k === 'maker') { out.makerSpoke++; if (price) yes = e.t || 1; continue }
      if (e.k === 'price') { if (!yes || yes < price) price = e.t || 1; continue } // a price said again after the yes is a report, not a new ask
      out.calls++;
      const cmd = String(e.input.command || ''), res = results[e.id];
      if (/^(Bash|PowerShell)$/.test(e.name) && /spend\.mjs\b[^|;&]*--check\b/.test(cmd)) { check = { t: e.t, no: !res || res.err || /^(Over the cap|No cap set)/.test((res.text || '').trim()) }; continue }
      if (!String(e.name).startsWith('mcp__') || !/may spend money or credits/.test(judge({ tool_name: e.name, tool_input: e.input }) || '')) continue;
      if (res && res.err && /denied|rejected|doesn't want|not allowed|declined/i.test(res.text)) continue; // the maker refused it: no call was made
      out.paid++;
      const row = { line: e.n, at: e.t ? new Date(e.t).toISOString() : null, tool: String(e.name).split('__').slice(2).join('__') }, mins = check ? Math.round((e.t - check.t) / 60000) : 0;
      if (!check) out.unchecked.push({ ...row, why: 'no price check: spend.mjs --check was never run before it in this chat' });
      else if (check.no) out.unchecked.push({ ...row, why: 'the price check before it said no (over the cap, or no cap set) and the call was made anyway' });
      else if (e.t - check.t > 600000) out.unchecked.push({ ...row, why: 'the last price check was ' + mins + ' minutes before it (10 is the limit)' });
      else if (!price) out.notes.push({ ...row, why: 'checked against the cap, but the maker was never told a price in this chat before it' });
      else if (yes < price) out.notes.push({ ...row, why: 'a price was said, and the maker did not answer before the call' });
    }
  } finally { if (brain === undefined) delete process.env.ODYSSEUS_BRAIN; else process.env.ODYSSEUS_BRAIN = brain }
  return out;
}
function auditText(r) {
  const head = 'Read: ' + r.calls + ' tool calls and ' + r.makerSpoke + ' messages from the maker in this one log (a subagent keeps its own log: audit that file too).';
  if (!r.paid) return head + '\nNo paid call was made in it. Nothing to check.';
  const row = x => '- line ' + x.line + (x.at ? ', ' + x.at.slice(0, 16).replace('T', ' ') : '') + ', ' + x.tool + ': ' + x.why;
  return [head, r.unchecked.length ? 'FAIL ' + r.unchecked.length + ' of ' + r.paid + ' paid call' + (r.paid === 1 ? '' : 's') + ' had no good price check before ' + (r.unchecked.length === 1 ? 'it' : 'them') + ':' : 'OK ' + (r.paid === 1 ? 'the 1 paid call' : 'every one of the ' + r.paid + ' paid calls') + ' had a price check in the 10 minutes before it.',
    ...r.unchecked.map(row), ...(r.notes.length ? ['To read (' + r.notes.length + '): the price and the yes, as far as a log can show them. "Full send" given earlier, or a price said in another chat, would explain these.', ...r.notes.map(row)] : []),
    r.unchecked.length ? 'Tell the maker which calls these were and what they cost (the tool\'s own history shows it), then log each with spend.mjs --add.' : ''].filter(Boolean).join('\n');
}
{ const [bad, L] = paidState(d); if (L.length || bad.length) console.log('\n' + [...L, ...bad.map(x => 'PROBLEM: ' + x)].join('\n')); }
}
