#!/usr/bin/env node
// What a project has spent on paid tools, against a cap the maker set. Run --check before every paid call: it says the total
// so far and stops the call when it would go over the cap. Each unit (credits, dollars, Fish credits...) has its own total.
//   node scripts/spend.mjs <project> --cap 2000 [--unit credits]          the maker's limit for this project
//   node scripts/spend.mjs <project> --check 140 [--unit credits]         before a paid call: ok, or over the cap (exit 2)
//   node scripts/spend.mjs <project> --add 140 --tool "Kling 720p" --what "shot 3" [--unit credits]   after it, log it
//   node scripts/spend.mjs <project>                                      every spend, totals and what is left
//   node scripts/spend.mjs test
import './oops.js'; // plain-English errors
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const argv = process.argv.slice(2), o = {}, pos = [];
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) o[argv[i].slice(2)] = argv[i + 1] === undefined || argv[i + 1].startsWith('--') ? true : argv[++i]; else pos.push(argv[i]);
const str = k => (o[k] && o[k] !== true ? String(o[k]) : ''), num = k => +str(k).replace(/[,$£€]/g, '');
const pj = d => path.join(path.resolve(d), 'project.json');
export const totals = p => (p.spend || []).reduce((t, x) => ({ ...t, [x.unit]: (t[x.unit] || 0) + x.amount }), {});
// the verdict for one more spend: [ok, sentence]
export function verdict(p, amount, unit) {
  const spent = totals(p)[unit] || 0, cap = (p.caps || {})[unit];
  if (cap === undefined) return [false, `No cap set for ${unit} on this project. Ask the maker for one (how many ${unit} at most) before spending.`];
  return spent + amount > cap ? [false, `Over the cap: ${spent} ${unit} spent, this needs ${amount}, the cap is ${cap}. Do not spend. Ask the maker to raise the cap or choose a cheaper way.`]
    : [true, `OK: ${spent} ${unit} spent so far, this ${amount} brings it to ${spent + amount} of ${cap} (${cap - spent - amount} left). Still quote it to the maker and wait for a yes.`];
}

if (pos[0] === 'test') {
  const ok = (c, t) => { if (!c) { console.error('FAIL ' + t); process.exit(1); } }, p = { caps: { credits: 300 }, spend: [{ amount: 140, unit: 'credits' }, { amount: 5, unit: 'dollars' }] };
  ok(verdict(p, 140, 'credits')[0] === true, 'under the cap'); ok(verdict(p, 200, 'credits')[0] === false, 'over the cap stops');
  ok(verdict(p, 1, 'dollars')[0] === false, 'no cap for a unit stops'); ok(totals(p).credits === 140 && totals(p).dollars === 5, 'totals per unit');
  console.log('spend self-test: ok'); process.exit(0);
}
const d = pos[0]; if (!d || !fs.existsSync(pj(d))) { console.error('spend.mjs <project folder> --cap | --check | --add  (a folder with project.json)'); process.exit(1); }
const p = JSON.parse(fs.readFileSync(pj(d), 'utf8')), unit = str('unit') || 'credits', save = () => fs.writeFileSync(pj(d), JSON.stringify(p, null, 2) + '\n');
if (str('cap')) { p.caps = { ...(p.caps || {}), [unit]: num('cap') }; save(); console.log(`Cap set: ${num('cap')} ${unit} for this project.`); process.exit(0); }
if (str('check')) { const [ok, s] = verdict(p, num('check'), unit); console.log(s); process.exit(ok ? 0 : 2); }
if (str('add')) { p.spend = [...(p.spend || []), { amount: num('add'), unit, tool: str('tool'), what: str('what'), date: new Date().toISOString().slice(0, 10) }]; save();
  const t = totals(p)[unit], cap = (p.caps || {})[unit]; console.log(`Logged ${num('add')} ${unit}${str('tool') ? ' on ' + str('tool') : ''}. Total ${t}${cap !== undefined ? ` of ${cap} (${cap - t} left)` : ''} ${unit}.${cap !== undefined && t > cap ? ' OVER THE CAP: tell the maker now.' : ''}`); process.exit(0); }
const T = totals(p);
console.log((p.spend || []).length ? (p.spend.map(x => `${x.date}  ${x.amount} ${x.unit}  ${x.tool || ''}${x.what ? ': ' + x.what : ''}`).join('\n') + '\n\n') + Object.entries(T).map(([u, t]) => `${u}: ${t} spent${(p.caps || {})[u] !== undefined ? ` of ${p.caps[u]} (${p.caps[u] - t} left)` : ', no cap set'}`).join('\n') : `Nothing spent yet.${Object.keys(p.caps || {}).length ? ' Caps: ' + Object.entries(p.caps).map(([u, c]) => `${c} ${u}`).join(', ') + '.' : ' No cap set.'}`);
