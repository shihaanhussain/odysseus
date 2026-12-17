#!/usr/bin/env node
// Honest timelines and a usage budget, from real measured times (F4). Never a made-up date: the post date is only ever the maker's
// (project.mjs date). Every stage's real time is logged; estimates come from those logs, or from the starter table
// (data/stage-times.json) on a fresh install. When the maker's date does not fit, a smaller version is offered.
//   node scripts/timeline.mjs start <project> <stage>      a stage starts (agents.mjs brief does this by itself)
//   node scripts/timeline.mjs end <project> <stage>        it ends: the real minutes (and tokens) go to ~/.odysseus/times.jsonl
//   node scripts/timeline.mjs plan <project> [--hours 6]   work left per stage, from real times; against the maker's date, if any;
//                                                         when it will not fit: smaller versions (light, shorter, fewer stages)
//   node scripts/timeline.mjs cost <project>               the light and heavy cost of the work left, said before a job starts
//   node scripts/timeline.mjs render <project> [--ok "the maker's words"]   before a full re-render: the first 2 go, the third and
//                                                         later stop and ask, naming what one costs in plain words (exit 2)
//   node scripts/timeline.mjs rendered <project> --minutes <n>   after a full render: how long it took (the next ask says so)
//   node scripts/timeline.mjs ran <project> --check <name> --exit <n> [--out "<its last words>"]   after a check: the same check
//                                                         failing 3 times in a row with the same words is a loop: stop and ask (exit 2)
//   node scripts/timeline.mjs quick <format> [--seconds 54]   one line before a light one-command route: how long, from measured runs
//   node scripts/timeline.mjs test
import './oops.js'; // plain-English errors
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const BRAIN = () => process.env.ODYSSEUS_BRAIN || path.join(os.homedir(), '.odysseus');
const TABLE = JSON.parse(fs.readFileSync(path.join(here, '..', 'data', 'stage-times.json'), 'utf8'));
const DAY = 86400000, RENDERS_FREE = 2, LOOP = 3;
const pj = d => path.join(d, 'project.json'), load = d => JSON.parse(fs.readFileSync(pj(d), 'utf8')), store = (d, p) => fs.writeFileSync(pj(d), JSON.stringify(p, null, 2) + '\n');
const med = a => { const b = [...a].sort((x, y) => x - y), m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2 };
const hrs = m => m < 60 ? `${Math.round(m)} minute${Math.round(m) === 1 ? "" : "s"}` : `${(m / 60).toFixed(m < 600 ? 1 : 0)} hours`;
const tok = n => n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : Math.round(n / 1e3) + 'k';
// the post date only when the maker said it (PR 98's { date, said }); an old bare string or nothing means no date
export const postDate = p => { const v = p && p.post; return v && typeof v === 'object' && v.date && v.said ? String(v.date) : '' };
const timesFile = () => path.join(BRAIN(), 'times.jsonl');
const logged = () => { try { return fs.readFileSync(timesFile(), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)) } catch { return [] } };
const scale = (k, secs) => TABLE.scale.includes(k) ? Math.max(0.5, (secs || 60) / 60) : 1;

// the stages still to do: the starter road (extras only when added), minus skipped and approved ones
export function road(p) {
  return Object.keys(TABLE.minutes).filter(k => (!TABLE.extra.includes(k) || (p.extras || []).includes(k)) && !(p.skip || {})[k] && !(p.approved || {})[k]);
}
// minutes and tokens for one stage: the median of real logs (normalised to the video's length), else the starter table
export function stageCost(k, secs, light, logs = logged()) {
  const real = logs.filter(x => x.stage === k && x.minutes > 0), s = scale(k, secs), f = light ? (TABLE.light[k] || TABLE.light.default) : 1;
  const m = real.length ? med(real.map(x => x.minutes / scale(k, x.seconds))) * s : TABLE.minutes[k] * s * f;
  const tr = real.filter(x => x.tokens > 0), t = tr.length ? med(tr.map(x => x.tokens / scale(k, x.seconds))) * s : TABLE.tokens[k] * s * f;
  return { minutes: real.length && light ? m * f : m, tokens: tr.length && light ? t * f : t, from: real.length ? `${real.length} real` : 'starter' };
}
export function estimate(p, { light = false, secs = p.seconds, stages = road(p) } = {}) {
  const logs = logged(), rows = stages.map(k => ({ stage: k, ...stageCost(k, secs, light, logs) }));
  return { rows, minutes: rows.reduce((a, r) => a + r.minutes, 0), tokens: rows.reduce((a, r) => a + r.tokens, 0) };
}
// working hours until the post date (today counts as half a day)
export const hoursUntil = (date, perDay, now = Date.now()) => { const t0 = new Date(new Date(now).toISOString().slice(0, 10) + 'T00:00:00Z').getTime(), days = (new Date(date + 'T00:00:00Z').getTime() - t0) / DAY; return days <= 0 ? perDay / 2 : days * perDay };
const OPTIONAL = ['research', 'screen', 'promote', 'measure', 'money'];
export function plan(p, { perDay = TABLE.hoursPerDay, now } = {}) {
  const full = estimate(p), date = postDate(p), out = { full, date, fits: true, offers: [] };
  if (!date) return out;
  out.hours = hoursUntil(date, perDay, now); out.fits = full.minutes / 60 <= out.hours;
  if (!out.fits) {
    const cut = road(p).filter(k => !OPTIONAL.includes(k)), short = Math.max(15, Math.round((p.seconds || 60) / 2));
    for (const [name, e] of [['light mode: fewer tries, free routes, no extras', estimate(p, { light: true })],
      [`light mode and ${short} s instead of ${p.seconds || 60} s`, estimate(p, { light: true, secs: short })],
      [`light mode, ${short} s, and the optional stages left out (${OPTIONAL.filter(k => road(p).includes(k)).join(', ')})`, estimate(p, { light: true, secs: short, stages: cut })]])
      out.offers.push({ name, minutes: e.minutes, tokens: e.tokens, fits: e.minutes / 60 <= out.hours });
  }
  return out;
}
// one line for a light one-command route (data/stage-times.json routes): measured, never a guess
export function quickLine(format, secs = 60) {
  const r = (TABLE.routes || {})[format]; if (!r) return '';
  const s = Math.max(0.5, secs / 60), steps = Object.entries(r).map(([k, m]) => [k, m * s]), all = steps.reduce((a, [, m]) => a + m, 0);
  return `About ${hrs(all)} on this computer for a ${secs} s ${format} (${steps.filter(([, m]) => m >= 1).map(([k, m]) => `${k} ${Math.round(m)} min`).join(', ')}), from measured runs.`;
}
export const costLine = p => { const L = estimate(p, { light: true }), H = estimate(p); return `Cost of the work left: light about ${hrs(L.minutes)} and ${tok(L.tokens)} tokens; heavy (the full road) about ${hrs(H.minutes)} and ${tok(H.tokens)} tokens.` };

// re-renders: two full ones go, the third and later need the maker's yes, with the cost named in plain words
export function renderAsk(p) {
  const r = p.renders || { full: 0, minutes: [] }, n = (r.full || 0) + 1;
  if (n <= RENDERS_FREE) return { ok: true, n };
  const m = r.minutes && r.minutes.length ? med(r.minutes) : null, make = stageCost('make', p.seconds, false).tokens;
  return { ok: false, n, ask: `Stop and ask the maker: this would be full render number ${n} of this video. ${m ? `Each full render has taken about ${hrs(m)} of computer time` : 'A full render takes a while of computer time'}, and fixing and rendering again uses about ${tok(make / 4)} tokens of the weekly usage. Ask: "Render it again (about ${m ? hrs(m) : 'the same time'} more), or fix only the part that is wrong first?" Go on only with their words: --ok "<what they said>".` };
}
// a looping check: the same check failing LOOP times in a row with the same last words
export function loopCheck(p, name, exit, said) {
  const runs = [...((p.checkRuns || {})[name] || []), { exit: +exit, h: crypto.createHash('sha1').update(String(said || '').trim()).digest('hex').slice(0, 10), at: Date.now() }].slice(-10);
  const last = runs.slice(-LOOP), loop = last.length === LOOP && last.every(x => x.exit !== 0 && x.h === last[0].h);
  return { runs, loop };
}

const argv = process.argv.slice(2), o = {}, pos = [];
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) o[argv[i].slice(2)] = argv[i + 1] === undefined || argv[i + 1].startsWith('--') ? true : argv[++i]; else pos.push(argv[i]);
const [cmd, dir, stage] = pos, str = v => v && v !== true ? String(v) : '';
if (isMainQuick()) { const l = quickLine(pos[1], +str(o.seconds) || 60); console.log(l || `No measured route for "${pos[1]}" yet: say "I don't know yet, I'll time it" and log the real time.`); process.exit(l ? 0 : 1) }
function isMainQuick() { return pos[0] === 'quick' && process.argv[1] && ((a, b) => { try { return fs.realpathSync(path.resolve(a)) === fs.realpathSync(b) } catch { return path.resolve(a) === b } })(process.argv[1], fileURLToPath(import.meta.url)) }
const isMain = process.argv[1] && ((a, b) => { try { return fs.realpathSync(path.resolve(a)) === fs.realpathSync(b) } catch { return path.resolve(a) === b } })(process.argv[1], fileURLToPath(import.meta.url));
if (isMain && cmd === 'test') await selfTest();
else if (isMain) {
  if (!cmd || !dir || !fs.existsSync(pj(dir))) { console.error('node scripts/timeline.mjs start|end <project> <stage>  |  plan|cost|render|rendered|ran <project>  |  test'); process.exit(1) }
  const p = load(dir);
  if (cmd === 'start' || cmd === 'end') {
    if (!stage) { console.error(`Say which stage: node scripts/timeline.mjs ${cmd} <project> <stage>`); process.exit(1) }
    p.times = p.times || {}; const t = p.times[stage] || {};
    if (cmd === 'start') { if (!t.start || t.end) p.times[stage] = { start: Date.now() }; store(dir, p); console.log(`${stage}: clock started.`); process.exit(0) }
    if (!t.start) { console.log(`${stage}: no start was logged, so no time is recorded.`); process.exit(0) }
    t.end = Date.now(); p.times[stage] = t; store(dir, p);
    const minutes = +((t.end - t.start) / 60000).toFixed(1), tk = p.tokens && p.tokens[stage] ? (p.tokens[stage].fresh || 0) : 0;
    fs.mkdirSync(BRAIN(), { recursive: true }); fs.appendFileSync(timesFile(), JSON.stringify({ stage, minutes, tokens: tk, seconds: p.seconds || 60, for: p.for || '', at: t.end }) + '\n');
    console.log(`${stage}: took ${hrs(minutes)}. Logged, so the next estimate uses it.`); process.exit(0);
  }
  if (cmd === 'plan') {
    const P = plan(p, { perDay: +str(o.hours) || TABLE.hoursPerDay }), real = P.full.rows.filter(r => r.from !== 'starter').length;
    console.log(`Work left: about ${hrs(P.full.minutes)} over ${P.full.rows.length} stage(s) (${real ? `${real} from your own logged times, the rest` : 'all'} from the starter table).`);
    for (const r of P.full.rows) console.log(`  ${r.stage.padEnd(9)} ${hrs(r.minutes).padStart(12)}  (${r.from})`);
    console.log(costLine(p));
    if (!P.date) { console.log('No post date: the maker has not given one, so none is set. Ask once "when do you want to post?" if it matters.'); process.exit(0) }
    console.log(`The maker's post date: ${P.date}, about ${hrs(P.hours * 60)} of working time from now (${+str(o.hours) || TABLE.hoursPerDay} h a day).`);
    if (P.fits) { console.log('It fits.'); process.exit(0) }
    console.log(`It does not fit: the full version needs about ${hrs(P.full.minutes)}. Offer the maker a smaller version:`);
    P.offers.forEach((x, i) => console.log(`  ${i + 1}. ${x.name}: about ${hrs(x.minutes)}, ${tok(x.tokens)} tokens${x.fits ? ' (fits)' : ' (still too long)'}`));
    console.log(`  ${P.offers.length + 1}. Keep the full version and move the date (the maker's call).`);
    process.exit(3);
  }
  if (cmd === 'cost') { console.log(costLine(p)); process.exit(0) }
  if (cmd === 'render') {
    const r = renderAsk(p), ok = str(o.ok).trim();
    if (!r.ok && ok.length < 2) { console.error(r.ask); process.exit(2) }
    p.renders = { ...(p.renders || { full: 0, minutes: [] }), full: r.n }; if (!r.ok) p.renders.yes = [...(p.renders.yes || []), { n: r.n, said: ok, at: Date.now() }]; store(dir, p);
    console.log(`Full render ${r.n}${r.ok ? ` of ${RENDERS_FREE} before asking` : `, with the maker's yes: "${ok}"`}. Go.`); process.exit(0);
  }
  if (cmd === 'rendered') { const m = +str(o.minutes); if (!m) { console.error('Say how long it took: --minutes 25'); process.exit(1) } p.renders = { ...(p.renders || { full: 0 }), minutes: [...((p.renders || {}).minutes || []), m].slice(-10) }; store(dir, p); console.log(`Logged: ${hrs(m)}.`); process.exit(0) }
  if (cmd === 'ran') {
    const name = str(o.check); if (!name || o.exit === undefined) { console.error('node scripts/timeline.mjs ran <project> --check <name> --exit <n> [--out "<its last words>"]'); process.exit(1) }
    const L = loopCheck(p, name, str(o.exit), str(o.out)); p.checkRuns = { ...(p.checkRuns || {}), [name]: L.runs }; store(dir, p);
    if (L.loop) { console.error(`Stop and ask the maker: the check "${name}" has failed ${LOOP} times in a row with the same result, so another try the same way will not help. Say what keeps failing and ask how to go on.`); process.exit(2) }
    console.log(`${name}: ${+o.exit === 0 ? 'passed' : 'failed'}, logged.`); process.exit(0);
  }
  console.error('Unknown command: ' + cmd); process.exit(1);
}

async function selfTest() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ody timeline ')); process.env.ODYSSEUS_BRAIN = path.join(tmp, 'brain');
  const ok = [], bad = [], T = (t, f) => { let r = false; try { r = !!f() } catch (e) { t += ' (' + e.message + ')' } (r ? ok : bad).push(t) };
  const { spawnSync } = await import('node:child_process'), me = fileURLToPath(import.meta.url);
  const tl = (...a) => { const q = spawnSync(process.execPath, [me, ...a], { encoding: 'utf8', env: { ...process.env } }); return { code: q.status, out: (q.stdout || '') + (q.stderr || '') } };
  const mk = (n, extra) => { const d = path.join(tmp, n); fs.mkdirSync(d); store(d, { title: n, for: 'shorts', shape: '9:16', seconds: 60, post: '', ...extra }); return d };
  const today = new Date().toISOString().slice(0, 10), tomorrow = new Date(Date.now() + DAY).toISOString().slice(0, 10);
  const none = mk('no-date'); const r0 = tl('plan', none);
  T('no date from the maker: the plan sets no date and says so', () => r0.code === 0 && /No post date: the maker has not given one/.test(r0.out) && !/\d{4}-\d\d-\d\d/.test(r0.out));
  const bare = mk('bare-date', { post: tomorrow }); T('a bare date with no words from the maker counts as no date', () => /No post date/.test(tl('plan', bare).out));
  const one = mk('one-day', { post: { date: tomorrow, said: 'tomorrow please' } }), r1 = tl('plan', one);
  T('a one-day Short does not fit and gets smaller-version offers, one of which fits', () => r1.code === 3 && /does not fit/.test(r1.out) && /light mode/.test(r1.out) && /\(fits\)/.test(r1.out) && /move the date/.test(r1.out));
  T('every plan states the light and heavy cost', () => /light about .* tokens; heavy .* tokens/.test(r1.out));
  T('estimates come from the starter table on a fresh install', () => /all from the starter table/.test(r1.out));
  const p1 = load(one); p1.times = { idea: { start: Date.now() - 7 * 60000 } }; store(one, p1);
  T('a stage end logs its real minutes to the brain', () => tl('end', one, 'idea').code === 0 && /"stage":"idea"/.test(fs.readFileSync(path.join(tmp, 'brain', 'times.jsonl'), 'utf8')));
  const two = mk('two', {}); T('the next estimate uses the logged time', () => /idea\s+7 minutes\s+\(1 real\)/.test(tl('plan', two).out));
  const rd = mk('renders', { seconds: 60 }); tl('rendered', rd, '--minutes', '25');
  T('the first two full renders go', () => tl('render', rd).code === 0 && tl('render', rd).code === 0);
  const r3 = tl('render', rd);
  T('the third full render stops and asks, naming its cost in plain words', () => r3.code === 2 && /render number 3/.test(r3.out) && /about 25 minutes of computer time/.test(r3.out) && /tokens of the weekly usage/.test(r3.out));
  T('with the maker\'s words it goes, and the words are kept', () => tl('render', rd, '--ok', 'yes, one more').code === 0 && load(rd).renders.yes[0].said === 'yes, one more');
  const lp = mk('loop', {}); for (let i = 0; i < 2; i++) tl('ran', lp, '--check', 'framegate', '--exit', '1', '--out', 'flash at 0:03');
  const l3 = tl('ran', lp, '--check', 'framegate', '--exit', '1', '--out', 'flash at 0:03');
  T('the same check failing 3 times the same way stops and asks (exit 2)', () => l3.code === 2 && /failed 3 times in a row/.test(l3.out));
  const lq = mk('progress', {}); tl('ran', lq, '--check', 'framegate', '--exit', '1', '--out', 'flash at 0:03'); tl('ran', lq, '--check', 'framegate', '--exit', '1', '--out', 'flash at 0:09');
  T('a check that fails differently each time is progress, not a loop', () => tl('ran', lq, '--check', 'framegate', '--exit', '1', '--out', 'flash at 0:12').code === 0);
  T('a light one-command route gets one honest line from measured runs (not "two minutes")', () => { const q = tl('quick', 'short', '--seconds', '54'); return q.code === 0 && /^About 1\d minutes on this computer/.test(q.out) && q.out.trim().split('\n').length === 1 });
  console.log(`one-day Short plan:\n${r1.out.split('\n').filter(l => /fit|Offer|^\s+\d\./.test(l)).join('\n')}`);
  console.log([...ok.map(x => 'ok   ' + x), ...bad.map(x => 'FAIL ' + x)].join('\n'));
  console.log(`timeline self-test: ${bad.length ? bad.length + ' failed' : 'ok'}`); process.exit(bad.length ? 1 : 0);
}
