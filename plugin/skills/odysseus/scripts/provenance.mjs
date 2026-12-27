#!/usr/bin/env node
// Provenance: every delivered file is rebuilt from its sources, never patched by hand. A build record names the sources and their
// fingerprints; the check refuses a file whose sources changed after it was built, or that changed after its build (a hand patch).
//   node scripts/provenance.mjs record out/film.mp4 --from script.txt,edit/edit.json,sound/mix.wav [--by "render.mjs"]
//   node scripts/provenance.mjs check out/film.mp4            exit 2: no record, a source changed since, or the file was touched after the build
// render.mjs and export.mjs write the record themselves; framegate.mjs handover runs the check.
import './oops.js'; // plain-English errors
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { skillVersion } from './skillpin.mjs'; // the build record says which Odysseus built the file

const [cmd, file, ...rest] = process.argv.slice(2), opt = k => { const i = rest.indexOf('--' + k); return i < 0 ? null : rest[i + 1]; };
const usage = () => { console.log('node scripts/provenance.mjs record out/film.mp4 --from a,b,c [--by tool] | check out/film.mp4'); process.exit(1); };
const isMain = process.argv[1] && ((a, b) => { try { return fs.realpathSync(path.resolve(a)) === fs.realpathSync(b); } catch { return path.resolve(a) === b; } })(process.argv[1], fileURLToPath(import.meta.url)); // used by another script: only sha and record
if (isMain && (!cmd || !file)) usage();
export const sha = f => { const h = crypto.createHash('sha1'), st = fs.statSync(f); if (st.isDirectory()) { for (const x of fs.readdirSync(f).sort()) { const p = path.join(f, x); if (fs.statSync(p).isFile()) h.update(x).update(fs.readFileSync(p)); } } else h.update(fs.readFileSync(f)); return h.digest('hex').slice(0, 16); };
export const record = (out, from, by) => { const srcs = from.filter(fs.existsSync).map(f => ({ file: path.resolve(f), sha: sha(f) })), st = fs.statSync(out); const r = { file: path.resolve(out), bytes: st.size, mtimeMs: st.mtimeMs, sha: sha(out), by: by || '', skill: skillVersion(), sources: srcs, built: new Date().toISOString() }; fs.writeFileSync(out + '.build.json', JSON.stringify(r, null, 2) + '\n'); return r; };

if (isMain && cmd === 'record') {
  if (!fs.existsSync(file)) { console.error('No file ' + file); process.exit(1); }
  const from = (opt('from') || '').split(',').map(s => s.trim()).filter(Boolean); if (!from.length) { console.error('Say what it was built from: --from script.txt,edit/edit.json'); process.exit(1); }
  const r = record(file, from, opt('by')); console.log(`Build record: ${file}.build.json, ${r.sources.length} sources${from.length > r.sources.length ? ` (${from.length - r.sources.length} named sources do not exist)` : ''}.`); process.exit(0);
}
if (isMain && cmd === 'check') {
  if (!fs.existsSync(file)) { console.error('No file ' + file); process.exit(1); }
  const rf = file + '.build.json'; if (!fs.existsSync(rf)) { console.log(`REFUSED no build record for ${path.basename(file)}: it cannot be shown to come from its sources. Rebuild it with render.mjs or export.mjs, or record it: node scripts/provenance.mjs record ${file} --from <sources>`); process.exit(2); }
  const r = JSON.parse(fs.readFileSync(rf, 'utf8')), P = [];
  if (sha(file) !== r.sha) P.push('the file changed after it was built: a hand patch, a re-encode or an overwrite. Rebuild it from the sources instead.');
  for (const s of r.sources) { if (!fs.existsSync(s.file)) P.push(`source gone: ${s.file}`); else if (sha(s.file) !== s.sha) P.push(`source changed after the build: ${path.basename(s.file)}. Rebuild, then check again.`); }
  for (const p of P) console.log('REFUSED ' + p);
  console.log(P.length ? `Provenance: ${P.length} problem${P.length > 1 ? 's' : ''}.` : `Provenance: built by ${r.by || 'a script'}${r.skill ? ' (Odysseus ' + r.skill + ')' : ''} from ${r.sources.length} sources, none changed since, the file untouched.`);
  process.exit(P.length ? 2 : 0);
}
if (isMain) usage();
