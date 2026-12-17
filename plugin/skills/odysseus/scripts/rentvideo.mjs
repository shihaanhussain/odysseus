#!/usr/bin/env node
// Open long-form video models on a rented GPU (guides/local-ai.md, "Rented long video models"): off by default, a price before
// any spend, and never for a film the maker builds in Blender or three.js. Prints the GPU, the rough price a minute of video and
// the spend.mjs line; it rents nothing and runs nothing itself (the machine is started on the provider's own page).
//   node scripts/rentvideo.mjs routes                                              the routes, their GPU and licence
//   node scripts/rentvideo.mjs quote <helios|movieroll> --project <folder> --minutes 2 [--rate 2.5] [--region XX] [--measured 40]
//     --rate: the provider's own price an hour (rough table otherwise); --measured: GPU seconds per second of video from the pilot
//   node scripts/rentvideo.mjs test
// A project turns a route on with "rented_video": ["helios"] in project.json and "pipeline": "ai" (the whole frame from a model).
import './oops.js'; // plain-English errors
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// rough rented prices an hour, checked 2026-12-16; the provider's own price (--rate) wins
export const RATE = { 'H100 80 GB': 2.5, 'A100 80 GB': 1.6, 'L40S 48 GB': 1.0, 'RTX 4090 24 GB': 0.5 };
export const ROUTES = {
  helios: {
    name: 'Helios (PKU-YuanGroup)', licence: 'Apache-2.0', repo: 'https://github.com/PKU-YuanGroup/Helios', gpu: 'H100 80 GB',
    note: 'minute-long video (1449 frames is about 60 s at 24 fps); 19.5 frames a second of generation on one H100 (its README); group offloading runs it in about 6 GB but far slower',
    perSecond: 24 / 19.5, // GPU seconds per second of 24 fps video, from the stated throughput
    regions: null,
  },
  movieroll: {
    name: 'MovieRoll (Tencent Hunyuan)', licence: 'Tencent Hunyuan Community License', repo: 'https://github.com/Tencent-Hunyuan/MovieRoll', gpu: 'L40S 48 GB',
    note: 'up to a minute at 864x480, 24 fps (distilled, 5 steps); 12 GB+ with --vram-mode auto, 48 GB to run it whole; 32 GB of host memory',
    perSecond: null, // its README gives no generation time: the pilot measures it
    regions: ['EU', 'UK', 'GB', 'KR', 'EL', 'AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE'],
    limits: 'the licence does not apply in the European Union, the United Kingdom or South Korea; over 100 million monthly users needs a licence from Tencent; outputs may not train other models; its acceptable use policy applies',
  },
};
const SETUP_H = 0.5; // starting the machine, installing, fetching weights: billed while nothing renders

export function quote(route, o) {
  const R = ROUTES[route]; if (!R) throw Error(`No route "${route}": ${Object.keys(ROUTES).join(' or ')}`);
  if (!o.project) throw Error('--project <folder> is needed: the project turns the route on');
  const pf = path.join(o.project, 'project.json'), P = fs.existsSync(pf) ? JSON.parse(fs.readFileSync(pf, 'utf8')) : {};
  if (!(P.rented_video || []).includes(route)) throw Error(`${route} is off for this project. It is opt-in: the maker says yes, then "rented_video": ["${route}"] goes in ${pf}`);
  if (P.pipeline !== 'ai') throw Error(`This project is not made by a video model ("pipeline" is ${P.pipeline ? '"' + P.pipeline + '"' : 'not set'}): a film built in Blender or three.js never uses a rented video model`);
  if (R.regions) { const reg = String(o.region || P.region || '').trim().toUpperCase(); if (reg && !/^[A-Z]{2}$/.test(reg)) throw Error('--region is a two-letter country code (US, IN, DE)'); if (!reg) throw Error(`${R.name}: say where the maker is (--region, two letters): ${R.limits}`); if (R.regions.includes(reg)) throw Error(`${R.name} cannot be used in ${reg}: ${R.limits}`); }
  const rate = Number(o.rate || RATE[R.gpu]), minutes = Number(o.minutes || 1), per = Number(o.measured || R.perSecond || 0);
  if (!(minutes > 0)) throw Error('--minutes is the length of video wanted, over 0');
  if (!(rate > 0)) throw Error("--rate is the provider's price in dollars an hour, over 0");
  if (o.measured !== undefined && !(per > 0)) throw Error('--measured is GPU seconds per second of video from the pilot, over 0');
  if (!per) {
    const pilot = +(rate * (SETUP_H + 0.25)).toFixed(2);
    return { route, gpu: R.gpu, rate, pilot, total: null, lines: [`${R.name} on a rented ${R.gpu}, about $${rate} an hour${o.rate ? '' : ' (rough; give the provider\'s own price with --rate)'}.`, `Its README gives no generation time, so the price a minute is measured first: a pilot of one 10 s clip, about $${pilot} (${SETUP_H} h to set up, 15 minutes to render).`, `Then quote again with --measured <GPU seconds per second of video> from the pilot.`] };
  }
  const hours = SETUP_H + minutes * 60 * per * 1.5 / 3600, total = +(rate * hours).toFixed(2), perMin = +(rate * 60 * per * 1.5 / 3600).toFixed(2); // 1.5: retakes and loading
  return { route, gpu: R.gpu, rate, perMin, total, lines: [`${R.name} on a rented ${R.gpu}, about $${rate} an hour${o.rate ? '' : ' (rough; give the provider\'s own price with --rate)'}.`, `About $${perMin} a minute of video (${per.toFixed(2)} GPU seconds a second, half again for retakes), plus ${SETUP_H} h to set up: about $${total} for ${minutes} min.`] };
}

function selfTest() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'rentvideo test ')), bad = [], ok = (c, m) => { if (!c) bad.push(m) }, refused = (f, re) => { try { f(); return false } catch (e) { return re.test(e.message) } };
  try {
    const put = P => fs.writeFileSync(path.join(d, 'project.json'), JSON.stringify(P));
    put({ pipeline: 'ai' }); ok(refused(() => quote('helios', { project: d }), /off for this project/), 'off by default');
    put({ pipeline: 'blender', rented_video: ['helios'] }); ok(refused(() => quote('helios', { project: d }), /never uses a rented video model/), 'never for a Blender or three.js film');
    put({ pipeline: 'ai', rented_video: ['helios', 'movieroll'] }); const q = quote('helios', { project: d, minutes: 2 });
    ok(q.total > 0 && q.perMin > 0 && /H100/.test(q.lines[0]), 'helios is priced a minute: ' + q.lines.join(' '));
    ok(refused(() => quote('movieroll', { project: d }), /say where the maker is/), 'movieroll asks the region');
    ok(refused(() => quote('movieroll', { project: d, region: 'de' }), /cannot be used in DE/), 'movieroll refuses the EU');
    const m = quote('movieroll', { project: d, region: 'US' }); ok(m.total === null && m.pilot > 0, 'movieroll starts with a priced pilot');
    ok(quote('movieroll', { project: d, region: 'US', measured: 40, rate: 1 }).total > 0, 'a measured pilot gives the full price');
    ok(refused(() => quote('movieroll', { project: d, region: 'Germany' }), /two-letter/) && refused(() => quote('movieroll', { project: d, region: 'EL' }), /cannot be used/), 'a region name or the EU code for Greece does not slip through');
    ok(refused(() => quote('helios', { project: d, rate: 'abc' }), /--rate/) && refused(() => quote('helios', { project: d, measured: 'abc' }), /--measured/), 'a price that is not a number is refused');
  } finally { fs.rmSync(d, { recursive: true, force: true }) }
  if (bad.length) { console.log('rentvideo self-test: FAILED\n' + bad.join('\n')); process.exit(2) }
  console.log('rentvideo self-test: ok (off by default, never for Blender or three.js films, priced a minute, MovieRoll region limits and pilot)');
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  const a = process.argv.slice(2), o = {}, pos = []; for (let i = 0; i < a.length; i++) if (a[i].startsWith('--')) o[a[i].slice(2)] = a[++i]; else pos.push(a[i]);
  const [cmd, route] = pos;
  if (cmd === 'test') selfTest();
  else if (cmd === 'routes') for (const [k, R] of Object.entries(ROUTES)) console.log(`${k}: ${R.name}, ${R.licence}, a rented ${R.gpu}. ${R.note}.${R.limits ? ' Limits: ' + R.limits + '.' : ''}`);
  else if (cmd === 'quote' && route) {
    const q = quote(route, o); console.log(q.lines.join('\n'));
    console.log(`Before any spend: node scripts/spend.mjs ${o.project} --check ${q.total ?? q.pilot} --unit dollars, and the maker's yes. Start the machine on the provider's page; run the batch with its stop command on the end (guides/local-ai.md, "No graphics card").`);
  } else { console.error('node scripts/rentvideo.mjs routes | quote <helios|movieroll> --project <folder> --minutes 2 [--rate 2.5] [--region US] [--measured 40] | test'); process.exit(1) }
}
