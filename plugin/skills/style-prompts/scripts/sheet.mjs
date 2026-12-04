// node sheet.mjs <style> --subject "..." [--seconds 120] [--json sheet.json]
//   the action sheet: every object in every shot as timed keys (frames at the style's fps), as text or as JSON for film.html
// node sheet.mjs sheet.json [--json sheet.json]
//   after you change shot times, roles or intensity in a saved sheet, this rebuilds every key to fit, then checks the pace
import fs from 'fs'; import { args } from './browser.mjs'; import { shots, sheet, sheetText, pace } from './plan.js';
const a = args(process.argv.slice(2)), x = a._[0], read = f => JSON.parse(fs.readFileSync(new URL(f, import.meta.url), 'utf8'));
if (!x) { console.error('node sheet.mjs <style> --subject "..." [--seconds 120] [--json sheet.json]   or   node sheet.mjs sheet.json'); process.exit(1) }
const S = read('../styles.json'), P = read('../plans.json'), old = x.endsWith('.json') ? JSON.parse(fs.readFileSync(x, 'utf8')) : null;
const o = S.find(s => s.slug === (old ? old.style : x));
if (!o) { console.error('No style ' + (old ? old.style : x) + '. Find one: node scripts/find.mjs "words"'); process.exit(1) }
const list = old ? old.shots.map((s, i) => ({ ...s, n: i + 1 })) : shots(o, P, +(a.seconds || 30));
const X = sheet(o, P, list); if (a.subject || old?.subject) X.subject = a.subject || old.subject;
const bad = pace(X);
if (a.json) { fs.writeFileSync(a.json, JSON.stringify(X, null, 1)); console.log('wrote ' + a.json + ': ' + X.shots.length + ' shots, ' + X.seconds.toFixed(1) + ' s at ' + X.fps + ' fps') }
else console.log(sheetText(X));
console.log(bad.length ? 'Pace check: FIX\n- ' + bad.join('\n- ') : 'Pace check: passes');
process.exitCode = bad.length ? 1 : 0;
