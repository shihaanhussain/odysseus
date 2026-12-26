// node tools/harness-part.mjs 3/8 [the harness's own flags] : runs the third of eight equal shares of tools/harness-test.mjs, so CI can run them side by side
// node tools/harness-part.mjs check [8]                     : every test sits in exactly one share, and each share is a file that parses
// The harness stays one file. It is cut at its top-level statements: a statement that tests something goes to one share, a statement that
// only sets something up goes to all of them. The tests around one small film hand its files on (the page, the film, the sound, the sheet):
// whoever names one of those files is in the same share. Any other test that needs the one before says so above it:  // same share as the one before
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), file = path.join(here, 'harness-test.mjs');
const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
const START = lines.findIndex(l => /^run\('spawnargs/.test(l)), END = lines.findIndex(l => /^fs\.rmSync\(root/.test(l));
const CHAIN = /'(a film(\/film\.html)?|pic film(\/film\.html)?|p\.mp4|o\.mp4|s\.wav|q\.png|sheet\.jpg|sheet\.json|flags\.jpg|grade sheet\.jpg|lines\.txt|words\.json|voiced\.json)'/;
const parses = s => { try { new vm.Script('(async()=>{' + s.replace(/import\.meta/g, '({})') + '\n})'); return true } catch { return false } };
export function units() {
  const out = []; let buf = [], tie = false;
  for (let i = START; i < END; i++) {
    buf.push(lines[i]); const next = lines[i + 1] || '';
    if (/^\s*else\b/.test(next) || !parses(buf.join('\n'))) continue; // not a whole statement yet
    const text = buf.join('\n'), bare = text.split('\n').filter(l => !/^\s*\/\//.test(l)).join('\n').trim(); buf = [];
    if (/^\/\/ same share as the one before/m.test(text)) tie = true;
    if (!bare) { out.push({ text, test: false }); continue }
    const test = /\b(run|refuse|judge|T)\(|\bbad\s*(\+\+|\+=)/.test(bare) && !/^(const|let|function|var)\b/.test(bare);
    out.push({ text, test, tie: test && tie, chain: test && CHAIN.test(bare) }); if (test) tie = false;
  }
  if (buf.join('').trim()) throw Error('harness-part: the end of the harness does not parse on its own');
  return out;
}
export function share(U, k, n) { let t = 0, at = 0; return U.map(u => { if (!u.test) return u.text; if (u.chain) at = 0; else if (!u.tie) at = ++t % n; return at === k - 1 ? u.text : '' }) }
if (START < 0 || END < 0) throw Error('harness-part: the first test or the last line of the harness was not found');
const [what, ...rest] = process.argv.slice(2), U = units();
if (what === 'check') {
  const n = +(rest[0] || 8), T = U.filter(u => u.test), parts = [...Array(n)].map((_, i) => share(U, i + 1, n));
  let bad = 0; U.forEach((u, i) => { const c = parts.filter(p => p[i]).length; if (u.test ? c !== 1 : c !== (u.text ? n : 0)) { bad++; console.log('FAIL in ' + c + ' shares: ' + u.text.slice(0, 80)) } });
  if (U.map(u => u.text).join('\n') !== lines.slice(START, END).join('\n')) { bad++; console.log('FAIL: the shares together are not the harness') }
  console.log(bad ? bad + ' failed' : `harness shares: ok, ${T.length} groups of tests (${T.filter(u => u.chain).length} around the one small film) in ${n} shares, none lost, none twice`); process.exit(bad ? 1 : 0);
}
const [k, n] = String(what || '').split('/').map(Number);
if (!(k >= 1 && k <= n)) { console.log('node tools/harness-part.mjs 3/8 | check [8]'); process.exit(1) }
const part = path.join(here, `harness-share-${k}-of-${n}.tmp.mjs`);
fs.writeFileSync(part, [...lines.slice(0, START), ...share(U, k, n), ...lines.slice(END)].join('\n'));
let r; try { r = spawnSync(process.execPath, [part, ...rest], { stdio: 'inherit' }) } finally { fs.rmSync(part, { force: true }) }
process.exit(r.status ?? 1);
