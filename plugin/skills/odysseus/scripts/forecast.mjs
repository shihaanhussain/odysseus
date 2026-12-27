#!/usr/bin/env node
// One forecast for the whole film, shown with the maker's first OK: money per tool, Claude tokens, render time on this machine and
// days, each as a range with the sum it came from. After the film the same lines are set beside what it really took, and the miss is
// kept in the brain, so the next forecast starts closer. agents.mjs calls it at both stops; spend.mjs says when the money passes it.
//   node scripts/forecast.mjs <project>                 the forecast; exit 2 with what is missing when it cannot be made
//   node scripts/forecast.mjs <project> --show          the same, and remember that these numbers went to the maker (agents.mjs gate light)
//   node scripts/forecast.mjs <project> --approve       the maker said yes: keep it; refused when the plan changed after they saw it
//   node scripts/forecast.mjs <project> --actual        forecast beside what it really took, so far
//   node scripts/forecast.mjs <project> --learn         the same, and keep the miss in the brain (agents.mjs gate package --approve)
//   node scripts/forecast.mjs <project> --off --because "why" | --on      no forecast for this film (said on the approval page), and back
//   node scripts/forecast.mjs test
// Where the numbers come from, nothing guessed in silence:
//   money    budget.txt (item | how many | cost each | tries | tool): lowest = every first try works, likely = with tries, highest = 20% more
//   render   "render minutes:" in budget.txt, else the *.estimate.json files (estimate.mjs), else what earlier films took per second
//   days     "days:" in budget.txt, else what earlier films took. A length, never a date: the post date is the maker's
//   tokens   what earlier finished films used (tokens.mjs). With none it says "not known yet"
// Then each likely number is multiplied by how far earlier forecasts missed (the middle one of the last 10 films).
import './oops.js'; // plain-English errors
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const EXAMPLE = `# Budget. One line per paid step:  item | how many | cost each | tries | tool
# "tries" is how many attempts one usable result takes (start with 2 for pictures, 3 for video).
# Costs are in your unit: credits, dollars, minutes of a plan. Free steps can stay as a reminder with cost 0.
# A new "unit:" line starts the lines paid in another unit. "render minutes" and "days" go into the forecast: your best guess is fine.
unit: credits
video clips, 5 s, 720p     | 12 | 140 | 3 | your video model
start stills               | 12 | 30  | 2 | your picture model
voice-over, per 1,000 characters | 1 | 50 | 2 | your voice tool
music                      | 1  | 0   | 1
upscale finished film      | 1  | 200 | 1 | your upscaler
seconds: 60
render minutes: 20
days: 2`;

// the unit is kept as written; a second spelling of it (usd, USD) is the same unit
export function readBudget(text) {
  const rows = [], bad = [], units = {}; let unit = 'credits', secs = 0, render = null, days = null;
  for (const line of String(text).replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const l = line.trim(); if (!l || l.startsWith('#')) continue;
    let m = l.match(/^unit:\s*(.+)$/i); if (m) { unit = units[m[1].trim().toLowerCase()] ||= m[1].trim(); continue; }
    m = l.match(/^(seconds|render minutes|days):\s*(.*)$/i);
    if (m) {
      const v = m[2].trim() === '' ? null : +m[2].replace(/,/g, ''), k = m[1].toLowerCase();
      if (v !== null && !(v >= 0)) bad.push('Numbers needed in: ' + l);
      else if (k === 'seconds') secs = v || 0; else if (k === 'days') days = v; else render = v;
      continue;
    }
    const c = l.split('|').map(x => x.trim());
    if (c.length < 3) { bad.push('Cannot read: ' + l + '\n  Write: item | how many | cost each | tries | tool'); continue; }
    const num = s => /\d/.test(s) ? +s.replace(/[^\d.-]/g, '') : NaN, n = num(c[1]), cost = num(c[2]), tries = c[3] ? num(c[3]) : 1;
    if (![n, cost, tries].every(x => isFinite(x) && x >= 0)) { bad.push('Numbers needed in: ' + l); continue; }
    rows.push({ item: c[0], n, cost, tries, tool: c[4] || '', unit, once: n * cost, total: n * cost * tries });
  }
  return { rows, unit, secs, render, days, bad };
}
const key = b => b.rows.map(r => [r.item, r.n, r.cost, r.tries].join('|')).join('\n');
// the example nobody filled in (the tool column is left out, so an older example is known too)
export const untouched = text => key(readBudget(text)) === key(readBudget(EXAMPLE));
// brief.md's Budget line says the film is made for nothing
export const saysFree = brief => { const m = String(brief).replace(/<!--[\s\S]*?-->/g, '').match(/\*\*Budget:\*\*([^\n]*)/), v = m ? m[1].trim() : ''; return /free tools only/i.test(v) || /^(free|none|nothing|0)\b(?![.,]\d)/i.test(v) ? v : ''; };

const med = a => { const b = [...a].sort((x, y) => x - y), m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };
const fmt = n => n >= 100 || Number.isInteger(n) ? Math.round(n).toLocaleString('en-US') : String(+n.toFixed(n < 10 ? 2 : 1));
const big = n => n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? Math.round(n / 1e3) + 'k' : String(Math.round(n));
const mins = m => m < 1 ? (m ? 'under a minute' : '0 minutes') : m < 90 ? `${Math.round(m)} minutes` : `${(m / 60).toFixed(1)} hours`;
const day = n => `${fmt(n)} day${n === 1 ? '' : 's'}`;
const read = (d, f) => { try { return fs.readFileSync(path.join(d, f), 'utf8'); } catch { return ''; } };
const load = d => JSON.parse(fs.readFileSync(path.join(d, 'project.json'), 'utf8'));
const sumTokens = p => Object.values(p.tokens || {}).reduce((s, x) => s + (+x.fresh || 0), 0);
const ledger = () => path.join(process.env.ODYSSEUS_BRAIN || path.join(os.homedir(), '.odysseus'), 'forecasts.jsonl');
const name = d => path.basename(path.resolve(d));
// what earlier films took: the last line kept for each
export function history(not) {
  const by = new Map(); let t = ''; try { t = fs.readFileSync(ledger(), 'utf8'); } catch { }
  for (const l of t.split('\n')) { try { const r = JSON.parse(l); if (r && r.project && r.project !== not) { by.delete(r.project); by.set(r.project, r); } } catch { } }
  return [...by.values()].slice(-10);
}
function estimates(d, depth = 3) {
  let m = 0, n = 0;
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const f = path.join(d, e.name);
    if (e.isDirectory()) { if (depth && !/^(node_modules|\.|old$)/.test(e.name)) { const x = estimates(f, depth - 1); m += x.m; n += x.n; } }
    else if (/\.estimate\.json$/.test(e.name)) try { const v = +JSON.parse(fs.readFileSync(f, 'utf8')).minutes; if (v >= 0) { m += v; n++; } } catch { }
  }
  return { m, n };
}

// the forecast of one project: { problems, money, render, days, tokens }
export function forecast(d) {
  const p = load(d), text = read(d, 'budget.txt'), brief = read(d, 'brief.md'), free = saysFree(brief), ex = !!text && untouched(text), problems = [], H = history(name(d));
  const many = (n, w) => `${n} earlier ${w}${n > 1 ? 's' : ''}`;
  let b = readBudget(text);
  problems.push(...b.bad.map(x => 'budget.txt: ' + x.replace(/\n\s*/g, '. ')));
  if (ex) { if (!free) problems.push('budget.txt is still the example nobody filled in: write this film\'s own steps (free tools only: every cost 0)'); b = { ...b, rows: [], render: null, days: null }; }
  else if (!text && !free) problems.push('there is no budget.txt: node scripts/brief.mjs --budget new > budget.txt, then fill it in');
  else if (!b.rows.length && !free) problems.push('budget.txt has no steps: write one line per step, paid or free');
  const paid = b.rows.filter(r => r.n > 0 && r.cost > 0);
  if (free && paid.length) problems.push(`two answers: brief.md says the budget is "${free}", budget.txt has paid steps (${paid.map(r => r.item).join(', ')}). Ask the maker which is right`);
  for (const r of paid) {
    if (!r.tool) problems.push(`budget.txt: "${r.item}" is paid but names no tool (fifth column)`);
    if (r.tries < 1) problems.push(`budget.txt: "${r.item}" has ${r.tries} tries; one is the least`);
  }
  const learn = pick => { const R = H.map(pick).filter(x => x && x.base > 0 && x.actual > 0).map(x => x.actual / x.base); return R.length ? { factor: med(R), worst: Math.max(...R), films: R.length } : { factor: 1, worst: 1, films: 0 }; };
  const money = {};
  for (const unit of [...new Set(paid.map(r => r.unit))]) { // looked up in small letters, shown as written
    const u = unit.toLowerCase(), rows = paid.filter(r => r.unit === unit), once = rows.reduce((a, r) => a + r.once, 0), base = rows.reduce((a, r) => a + r.total, 0), L = learn(h => (h.money || {})[u]), likely = base * L.factor;
    money[u] = { unit, base, low: Math.min(once, likely), likely, high: Math.max(likely * 1.2, base * L.worst), factor: L.factor, films: L.films, rows: rows.map(({ item, tool, n, cost, tries, total }) => ({ item, tool, n, cost, tries, total })) };
  }
  // a time the plan gives, corrected by how far earlier plans missed; the highest is one full re-render, or half as many days again
  const given = (k, base, from) => { const L = learn(h => h[k]), likely = base * L.factor; return { base, low: Math.min(base, likely), likely, high: Math.max(likely * (k === 'render' ? 2 : 1.5), base * L.worst), factor: L.factor, films: L.films, from }; };
  const taken = (a, extra, from) => ({ base: med(a), low: Math.min(...a), likely: med(a), high: Math.max(...a) * (a.length < 3 ? extra : 1), factor: 1, films: a.length, from });
  const secs = +p.seconds || b.secs || 60, est = b.render === null ? estimates(d) : { n: 0 }, rates = H.filter(h => h.render && h.render.actual > 0 && h.seconds > 0).map(h => h.render.actual / h.seconds * secs), past = H.map(h => h.days && h.days.actual).filter(x => x > 0);
  const plan = 'the plan\'s own guess in budget.txt';
  const render = b.render !== null ? given('render', b.render, plan) : est.n ? given('render', est.m, `${est.n} timed test${est.n > 1 ? 's' : ''} (estimate.mjs)`) : rates.length ? taken(rates, 2, `what ${many(rates.length, 'film')} took for each second`) : null;
  const days = b.days !== null ? given('days', b.days, plan) : past.length ? taken(past, 1.5, `what ${many(past.length, 'film')} took`) : null;
  if (!render) problems.push('no render time: add "render minutes: <n>" to budget.txt (0 when nothing is rendered here), or time a few frames with estimate.mjs');
  if (!days) problems.push('no working time: add "days: <n>" to budget.txt (how many days the work takes, never a date)');
  // tokens: finished films only (the brain's, and the ones beside this folder); a half-made one would pull the number down
  const T = new Map(H.filter(h => h.tokens > 0).map(h => [h.project, h.tokens])), up = path.dirname(path.resolve(d));
  for (const e of fs.readdirSync(up)) { if (e === name(d) || T.has(e)) continue; try { const q = load(path.join(up, e)), n = sumTokens(q); if (n && ((q.approved || {}).package || q.posted)) T.set(e, n); } catch { } }
  const tk = [...T.values()], used = sumTokens(p), tokens = tk.length ? { ...taken(tk, 1.5, ''), used } : { unknown: true, used };
  if (tokens.likely && used > tokens.likely) { tokens.likely = used; tokens.high = Math.max(tokens.high, used * 1.5); } // already past the usual: it cannot end lower
  const print = crypto.createHash('sha1').update(JSON.stringify([money, render && [render.base, render.likely], days && [days.base, days.likely], p.caps || {}])).digest('hex').slice(0, 16);
  return { made: new Date().toISOString().slice(0, 10), print, problems, money, render, days, tokens, free: !paid.length };
}

const learned = x => x.films && Math.abs(x.factor - 1) >= 0.05 ? ` (the plan said ${fmt(x.base)}; ${x.films} earlier film${x.films > 1 ? 's' : ''} took ${x.factor.toFixed(1)} times the plan)` : '';
// the cap of a unit, however it was spelled when it was set; two spellings: the lower cap counts
const capOf = (p, u) => { const c = Object.entries(p.caps || {}).filter(([k]) => k.toLowerCase() === u.toLowerCase()).map(x => x[1]); return c.length ? Math.min(...c) : undefined; };
// the lines the maker reads
export function lines(f, p = {}, now = new Date()) {
  const L = ['What the whole film should take (a range, not a promise):'];
  if (f.free) L.push('- Money: 0. Free tools only; a paid tool added later is a new question to you.');
  for (const m of Object.values(f.money)) {
    const u = m.unit; L.push(`- ${u[0].toUpperCase() + u.slice(1)}: ${fmt(m.low)} to ${fmt(m.high)}, likely ${fmt(m.likely)}${learned(m)}`, ...m.rows.map(r => `    ${r.item}, ${r.tool}: ${fmt(r.n)} x ${fmt(r.cost)} x ${fmt(r.tries)} ${r.tries === 1 ? 'try' : 'tries'} = ${fmt(r.total)}`));
    if (m.rows.length > 1) L.push(`    together ${fmt(m.base)} ${u}`);
    const cap = capOf(p, u);
    L.push(cap === undefined ? `    No cap set: say the most this film may spend in ${u}.` : m.likely > cap ? `    OVER YOUR CAP of ${fmt(cap)} ${u}, by ${fmt(m.likely - cap)}: raise the cap, or say what to cut.` : m.high > cap ? `    Your cap is ${fmt(cap)} ${u}: the likely cost fits, a bad run (${fmt(m.high)}) does not.` : `    Your cap is ${fmt(cap)} ${u}: it fits.`);
  }
  if (f.render) L.push(`- Render time on this machine: ${mins(f.render.low)} to ${mins(f.render.high)}, likely ${mins(f.render.likely)}${learned(f.render)}. From ${f.render.from}.`);
  if (f.days) {
    L.push(`- Working time: ${day(f.days.low)} to ${day(f.days.high)}, likely ${day(f.days.likely)}${learned(f.days)}. From ${f.days.from}.`);
    const post = p.post && typeof p.post === 'object' ? p.post.date : '';
    if (post) { const left = Math.ceil((new Date(post + 'T23:59:59') - now) / 864e5); L.push(left < 0 ? `    Your post date, ${post}, has passed.` : f.days.likely > left ? `    Your post date is ${post}, ${day(left)} away: this does not fit. Keep the date and choose a smaller film, or say what to change.` : `    Your post date is ${post}, ${day(left)} away: it fits.`); }
  }
  L.push(f.tokens.unknown ? `- Claude tokens: not known yet, no finished film to measure from (${big(f.tokens.used)} used so far). This film will be the first number.` : `- Claude tokens: ${big(f.tokens.low)} to ${big(f.tokens.high)}, likely ${big(f.tokens.likely)}, from ${f.tokens.films} finished film${f.tokens.films > 1 ? 's' : ''} (${big(f.tokens.used)} used so far).`);
  if (p.forecast) { // nothing the maker approved changes in silence
    const was = p.forecast, ch = [];
    for (const u of new Set([...Object.keys(was.money || {}), ...Object.keys(f.money)])) { const a = (was.money || {})[u]?.likely || 0, b = f.money[u]?.likely || 0; if (Math.round(a) !== Math.round(b)) ch.push(`${(f.money[u] || was.money[u]).unit || u} ${fmt(a)} to ${fmt(b)}`); }
    for (const [k, s] of [['render', mins], ['days', day]]) if (was[k] && f[k] && Math.abs(was[k].likely - f[k].likely) > 0.01) ch.push(`${k} ${s(was[k].likely)} to ${s(f[k].likely)}`);
    if (ch.length) L.push(`Changed since the forecast you approved on ${was.approved}: ${ch.join('; ')}.`);
  }
  return L;
}

// what it really took: money from spend.mjs, render time from watch.mjs, tokens from tokens.mjs, days since the project was made
export function actual(p, now = new Date()) {
  const money = {};
  for (const x of p.spend || []) { const u = String(x.unit || 'credits').toLowerCase(), m = money[u] ||= { unit: x.unit || u, total: 0, tools: {} }, t = x.tool || 'tool not named'; m.total += +x.amount || 0; m.tools[t] = (m.tools[t] || 0) + (+x.amount || 0); }
  const start = p.created ? new Date(p.created + 'T00:00:00Z') : null;
  return { money, render: (p.renders || []).reduce((a, r) => a + (+r.minutes || 0), 0), renders: (p.renders || []).length, tokens: sumTokens(p), days: start && !isNaN(start) ? Math.max(1, Math.floor((now - start) / 864e5) + 1) : 0 };
}
export function compare(p, now = new Date()) {
  const f = p.forecast, a = actual(p, now), L = [];
  if (!f) return [p.forecastOff ? `No forecast was made for this film (${p.forecastOff.because}), so there is nothing to compare.` : 'No forecast was approved at the first stop, so there is nothing to compare what it took with.'];
  const one = (what, x, real, s) => `- ${what}: forecast ${s(x.likely)} (${s(x.low)} to ${s(x.high)}), really ${s(real)}: ${x.likely ? (Math.abs(real - x.likely) / x.likely < 0.05 ? 'as forecast' : `${Math.round(Math.abs(real - x.likely) / x.likely * 100)}% ${real > x.likely ? 'over' : 'under'}`) : real ? 'not in the forecast' : 'as forecast'}${real > x.high ? ', PAST THE RANGE you approved' : ''}`;
  L.push(`Forecast against what it took (approved ${f.approved}):`);
  for (const u of new Set([...Object.keys(f.money || {}), ...Object.keys(a.money)])) {
    const x = (f.money || {})[u] || { low: 0, likely: 0, high: 0, rows: [] }, r = a.money[u], plan = {}, say = x.unit || (r && r.unit) || u;
    if (!r) { L.push(`- ${say}: forecast ${fmt(x.likely)}, nothing logged. If a paid tool was used, log it: spend.mjs --add.`); continue; }
    L.push(one(say, x, r.total, fmt));
    for (const y of x.rows || []) plan[y.tool.toLowerCase()] = (plan[y.tool.toLowerCase()] || 0) + y.total;
    for (const [t, n] of Object.entries(r.tools)) L.push(`    ${t}: ${fmt(n)}${plan[t.toLowerCase()] !== undefined ? ` (planned ${fmt(plan[t.toLowerCase()])})` : ' (no line of its own in the plan)'}`);
  }
  if (f.free && !Object.keys(a.money).length) L.push('- Money: 0, as forecast (nothing logged).');
  if (f.render) L.push(a.renders ? one('render time', f.render, a.render, mins) : `- render time: forecast ${mins(f.render.likely)}, no render logged (watch.mjs logs each one).`);
  if (f.days && a.days) L.push(one('working time', f.days, a.days, day));
  L.push(!a.tokens ? '- tokens: none logged (this chat\'s log could not be read).' : f.tokens.unknown ? `- tokens: ${big(a.tokens)}; the first film measured.` : one('tokens', f.tokens, a.tokens, big));
  return L;
}
// one line for the brain: only what was really logged, so a spend nobody logged never teaches "free"
export function lesson(p, project, now = new Date()) {
  const f = p.forecast, a = actual(p, now), money = {}; if (!f) return null;
  for (const [u, x] of Object.entries(f.money || {})) if (a.money[u] && a.money[u].total > 0) money[u] = { base: x.base, actual: a.money[u].total };
  return { project, date: now.toISOString().slice(0, 10), seconds: +p.seconds || 0, money, ...(a.render > 0 && f.render ? { render: { base: f.render.base, actual: +a.render.toFixed(2) } } : {}), ...(a.days && f.days ? { days: { base: f.days.base, actual: a.days } } : {}), ...(a.tokens ? { tokens: a.tokens } : {}) };
}
// a spend that takes the total past the range the maker approved ('' while inside it)
export function pastForecast(p, unit) {
  const f = p.forecast; if (!f) return '';
  const u = String(unit).toLowerCase(), t = (actual(p).money[u] || { total: 0 }).total, x = (f.money || {})[u];
  if (!x) return t > 0 ? `The forecast the maker approved has no ${unit} in it: tell them now, before the next paid call.` : '';
  return t > x.high ? `PAST THE FORECAST: ${fmt(t)} ${unit}, the maker approved ${fmt(x.low)} to ${fmt(x.high)}. Tell them now, before the next paid call.` : '';
}

const MAIN = !!process.argv[1] && ((a, b) => { try { return fs.realpathSync(path.resolve(a)) === fs.realpathSync(b); } catch { return path.resolve(a) === b; } })(process.argv[1], fileURLToPath(import.meta.url));
if (MAIN) {
  const argv = process.argv.slice(2), o = {}, pos = [];
  for (let i = 0; i < argv.length; i++) if (!argv[i].startsWith('--')) pos.push(argv[i]); else if (argv[i] === '--because') o.because = argv[++i]; else o[argv[i].slice(2)] = true;
  if (pos[0] === 'test') selfTest();
  const d = pos[0]; if (!d || !fs.existsSync(path.join(d, 'project.json'))) { console.error('node scripts/forecast.mjs <project folder> [--show | --approve | --actual | --learn | --off --because "why" | --on]'); process.exit(1); }
  const save = f => { const p = load(d); f(p); fs.writeFileSync(path.join(d, 'project.json'), JSON.stringify(p, null, 2) + '\n'); }, p = load(d);
  if (o.off) {
    if (!o.because) { console.error('Say why, in the maker\'s words: --off --because "a two-minute test, no plan needed"'); process.exit(1); }
    save(q => { q.forecastOff = { because: String(o.because), date: new Date().toISOString().slice(0, 10) }; }); console.log(`Forecast off for this film: ${o.because}. The approval page says so. Back on: forecast.mjs ${d} --on`); process.exit(0);
  }
  if (o.on) { save(q => { delete q.forecastOff; }); console.log('Forecast on.'); process.exit(0); }
  if (o.actual || o.learn) {
    console.log(compare(p).join('\n')); const l = o.learn && lesson(p, name(d));
    if (l) { fs.mkdirSync(path.dirname(ledger()), { recursive: true }); fs.appendFileSync(ledger(), JSON.stringify(l) + '\n'); console.log('Kept for the next forecast.'); }
    process.exit(0);
  }
  if (p.forecastOff) { console.log(`No forecast for this film: ${p.forecastOff.because}.`); process.exit(0); }
  const f = forecast(d);
  if (f.problems.length) { console.log('No forecast yet:\n' + f.problems.map(x => '- ' + x).join('\n')); process.exit(2); }
  if (o.approve) {
    if (!p.forecastShown) { console.log('The maker has not seen the forecast: show it first (agents.mjs gate light).'); process.exit(2); }
    if (p.forecastShown !== f.print) { console.log('The plan or the cap changed after the maker saw the forecast: show it again (agents.mjs gate light), then approve.'); process.exit(2); }
    save(q => { if (q.forecast) q.forecastWas = [...(q.forecastWas || []), q.forecast]; const { problems, ...keep } = f; q.forecast = { ...keep, approved: new Date().toISOString().slice(0, 10) }; delete q.forecastShown; });
    console.log('Forecast approved and kept.'); process.exit(0);
  }
  if (o.show) save(q => { q.forecastShown = f.print; });
  console.log(lines(f, p).join('\n'));
}

function selfTest() {
  const bad = [], ok = (t, c) => { if (!c) bad.push(t); }, tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'forecast-')), was = process.env.ODYSSEUS_BRAIN;
  process.env.ODYSSEUS_BRAIN = path.join(tmp, 'brain');
  const mk = (n, budget, pj = {}, brief = '**Budget:** 5000 credits\n') => { const d = path.join(tmp, 'films', n); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, 'project.json'), JSON.stringify({ title: n, seconds: 60, created: '2026-01-01', ...pj })); fs.writeFileSync(path.join(d, 'budget.txt'), budget); fs.writeFileSync(path.join(d, 'brief.md'), brief); return d; };
  const good = 'unit: credits\nclips | 10 | 100 | 3 | Kling\nstills | 10 | 10 | 2 | Flux\nunit: dollars\nvoice | 1 | 4 | 1 | a voice tool\nrender minutes: 30\ndays: 3\n', free = '**Budget:** 0, free tools only\n';
  try {
    const f = forecast(mk('a', good)), t = lines(f, { caps: { credits: 2000 }, post: { date: '2026-01-02', said: 'Friday' } }, new Date('2026-01-01T12:00:00')).join('\n');
    ok('one unit is never added to another', !f.problems.length && f.money.credits.base === 3200 && f.money.dollars.base === 4);
    ok('the range: first try works, with tries, 20% more', f.money.credits.low === 1100 && f.money.credits.likely === 3200 && Math.round(f.money.credits.high) === 3840);
    ok('each sum is shown, and the total', /10 x 100 x 3 tries = 3,000/.test(t) && /together 3,200 credits/.test(t));
    ok('a likely cost over the cap is said', /OVER YOUR CAP of 2,000 credits, by 1,200/.test(t));
    ok('a missing cap is said', /No cap set: say the most this film may spend in dollars/.test(t));
    const usd = (caps, unit = 'USD') => lines(forecast(mk('usd', `unit: ${unit}\nclips | 7 | 1 | 2 | Kling\nrender minutes: 1\ndays: 1\n`)), { caps }).join('\n');
    ok('a cap is found whatever its capitals, and the unit printed as written', /OVER YOUR CAP of 10 USD, by 4:/.test(usd({ USD: 10 })) && /together|USD: 7 to/.test(usd({ USD: 10 })) && /OVER YOUR CAP of 10 USD, by 4:/.test(usd({ usd: 10 })) && /OVER YOUR CAP of 10 Fish credits, by 4:/.test(usd({ 'Fish credits': 10 }, 'Fish credits')) && /in USD\./.test(usd({})));
    ok('two spellings of one unit in a budget are one total', Object.values(forecast(mk('two', 'unit: USD\na | 1 | 5 | 1 | x\nunit: usd\nb | 1 | 5 | 1 | x\nrender minutes: 1\ndays: 1\n')).money).map(m => m.base).join() === '10');
    ok('days that miss the maker\'s date are said, and the date stays', /this does not fit. Keep the date/.test(t));
    ok('tokens nobody measured are not guessed', /Claude tokens: not known yet/.test(t));
    const P = (n, b, br) => forecast(mk(n, b, {}, br)).problems.join('\n');
    ok('the example is not a budget', /still the example/.test(P('b', EXAMPLE)));
    ok('free tools only needs no money lines, but still a time', /render minutes/.test(P('c', EXAMPLE, free)) && !/example/.test(P('c', EXAMPLE, free)) && P('c2', 'render minutes: 5\ndays: 1\n', free) === '');
    ok('a free brief with paid steps: both sides quoted', /brief\.md says the budget is "0, free tools only", budget\.txt has paid steps \(clips, stills, voice\)/.test(P('d', good, free)));
    ok('a brief of 0.5 dollars is not free', !saysFree('**Budget:** 0.5 dollars') && !!saysFree('**Budget:** Free'));
    ok('a paid step with no tool', /"clips" is paid but names no tool/.test(P('e', good.replace(' | Kling', ''))));
    ok('a line that cannot be read stops it', /Cannot read: nonsense/.test(P('g', good + 'nonsense\n')) && /Numbers needed/.test(P('g2', good + 'x | many | 3 | 1\n')));
    // the past teaches: a film that cost half as much again, with one unit nobody logged
    const p = { ...load(mk('h', good)), forecast: { ...f, approved: '2026-01-01' }, spend: [{ amount: 4000, unit: 'credits', tool: 'kling' }, { amount: 800, unit: 'credits', tool: 'Other' }], renders: [{ minutes: 60 }], tokens: { make: { fresh: 200000 } } };
    const now = new Date('2026-01-06T10:00:00Z'), c = compare(p, now).join('\n');
    ok('forecast beside the real numbers, per tool', /credits: forecast 3,200 \(1,100 to 3,840\), really 4,800: 50% over, PAST THE RANGE/.test(c) && /kling: 4,000 \(planned 3,000\)/.test(c) && /Other: 800 \(no line of its own/.test(c) && /dollars: forecast 4, nothing logged/.test(c) && /working time: forecast 3 days .* really 6 days/.test(c));
    ok('a spend past the range is said', /PAST THE FORECAST: 4,800 credits/.test(pastForecast(p, 'credits')) && pastForecast({ ...p, spend: [{ amount: 3800, unit: 'credits' }] }, 'credits') === '' && /has no euros in it/.test(pastForecast({ ...p, spend: [{ amount: 1, unit: 'euros' }] }, 'euros')));
    fs.mkdirSync(process.env.ODYSSEUS_BRAIN, { recursive: true }); const keep = l => fs.appendFileSync(ledger(), JSON.stringify(l) + '\n'), A = path.join(tmp, 'films', 'a');
    const l1 = lesson(p, 'h', now); ok('a spend nobody logged teaches nothing', l1.money.credits.actual === 4800 && !l1.money.dollars && l1.render.actual === 60 && l1.days.actual === 6);
    keep(l1); keep(l1); fs.appendFileSync(ledger(), '{broken\n');
    const g = forecast(A), gt = lines(g).join('\n');
    ok('the next forecast is raised by the miss, one film counted once', Math.round(g.money.credits.likely) === 4800 && g.money.credits.films === 1 && g.render.likely === 60 && g.days.likely === 6 && /1 earlier film took 1\.5 times the plan/.test(gt));
    ok('tokens come from the film measured', g.tokens.likely === 200000 && /from 1 finished film/.test(gt));
    // measured from the plan, not from the raised forecast: a second film that lands on the raised number keeps the lesson at 1.5
    keep(lesson({ ...p, forecast: { ...g, approved: '2026-02-01' } }, 'i', now)); ok('the lesson does not grow by itself', Math.round(forecast(A).money.credits.likely) === 4800);
    ok('time comes from earlier films when the plan has none', forecast(mk('j', good.replace(/render minutes.*\ndays.*\n/, ''))).render.likely === 60);
    ok('a changed plan is said against the approved one', /Changed since the forecast you approved on 2026-01-01: credits 3,200 to 4,800/.test(lines(g, { forecast: { ...f, approved: '2026-01-01' } }).join('\n')));
    // the yes counts only for the numbers the maker saw
    const run = (...a) => { const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url), ...a], { encoding: 'utf8', env: process.env }); return { code: r.status, out: r.stdout + r.stderr }; };
    ok('no yes before it was shown', run(A, '--approve').code === 2); run(A, '--show'); fs.appendFileSync(path.join(A, 'budget.txt'), 'more clips | 5 | 100 | 1 | Kling\n');
    const late = run(A, '--approve'); ok('a plan changed after it was shown needs showing again', late.code === 2 && /changed after the maker saw/.test(late.out));
    run(A, '--show'); ok('shown, then approved and kept', run(A, '--approve').code === 0 && load(A).forecast.money.dollars.base === 504);
    ok('off needs a reason, and on brings it back', run(A, '--off').code === 1 && run(A, '--off', '--because', 'a test').code === 0 && /No forecast for this film: a test/.test(run(A).out) && run(A, '--on').code === 0 && /What the whole film/.test(run(A).out));
  } finally { if (was === undefined) delete process.env.ODYSSEUS_BRAIN; else process.env.ODYSSEUS_BRAIN = was; fs.rmSync(tmp, { recursive: true, force: true }); }
  if (bad.length) { console.error('FAIL ' + bad.join('\nFAIL ')); process.exit(1); }
  console.log('forecast self-test: ok'); process.exit(0);
}
