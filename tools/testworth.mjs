#!/usr/bin/env node
// Are Odysseus's own tests worth having? Two looks, both read only:
//   node tools/testworth.mjs scan [test file ...]         tests that can never fail (a pattern that matches nothing at all, a check that is always true, an
//        error swallowed as a pass) and tests that break for no reason (a wait on the clock, a whole sentence matched word for word, a live web page)
//   node tools/testworth.mjs break <script.mjs> [--n 12] [--seed 1] [--secs 120]    breaks the script in small ways, one at a time, and runs its self-test:
//        a break the test does not notice is a line nobody checks (exit 1 when one gets through)
//   node tools/testworth.mjs test
// The rule for taking a test out or loosening it: it guards nothing a maker would notice, or another test already fails on the same break. Never
// because it is red. The breaks run in a hidden copy beside the script (its neighbours are imported as they are); the script itself is never touched.
// Ideas only, our own code: voidmatcha/e2e-skills (Apache-2.0), tests that pass whatever happens; tt-a1i/test-value (MIT), which tests earn their keep.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
// ---- scan
export function scan(text) {
  const out = [], add = (n, sure, what, l) => out.push({ line: n, sure, what, text: l.trim().slice(0, 110) });
  text.split(/\r?\n/).forEach((l, i) => {
    const n = i + 1; if (/^\s*\/\//.test(l) || /testworth-ok/.test(l)) return;
    for (const m of l.matchAll(/^\s*(?:run|refuse)\((['"])(?:(?!\1).)*\1,\s*(\/(?:\\.|\[(?:\\.|[^\]\\])*\]|[^/\\[])+\/[a-z]*)/g)) { let re; try { const q = m[2].lastIndexOf('/'); re = new RegExp(m[2].slice(1, q), m[2].slice(q + 1).replace('g', '')) } catch { continue } if (re.test('')) add(n, true, `its pattern ${m[2]} matches an empty answer, so it passes whatever is printed`, l) }
    if (/\b(T|ok|assert)\(\s*(['"`]).*?\2,\s*(?:\(\)\s*=>\s*)?(true|1)\s*\)|\b(T|ok|assert)\(\s*(true|1)\s*,/.test(l)) add(n, true, 'the check is always true', l);
    if (/(\|\|\s*(true|1)\b(?!\s*[<>=.]))\s*[),;]/.test(l.replace(/(['"`])(?:\\.|(?!\1).)*\1/g, "''")) && /\b(T|ok|run|refuse|assert)\(/.test(l)) add(n, true, '"|| true" makes the check pass whatever happens', l);
    if (/catch\s*(\([^)]*\))?\s*\{\s*(return true|ok\s*=\s*true)\s*;?\s*\}/.test(l)) add(n, true, 'any error at all counts as a pass: look at what the error says', l);
    if (/setTimeout\([^,]+,\s*[2-9]\d{3,}\)/.test(l) && /\bawait\b/.test(l) && !/race|kill|TMO|(?<!set)timeout/i.test(l)) add(n, false, 'waits a fixed time: wait for the thing itself, or a slow machine turns it red', l);
    for (const m of l.matchAll(/\/((?:\\.|[^/\\\n]){90,})\/[a-z]*\.test\(/g)) if (/^[\w ,.'"\\():;-]+$/.test(m[1])) add(n, false, 'a whole sentence matched word for word: match the fact in it, so a better wording does not break it', l);
    if (/(?<!['"`])\bfetch\(\s*['"]https?:\/\/(?!127|localhost|example)/.test(l)) add(n, false, 'reads a live web page: red when the page or the network is down', l);
  });
  return out;
}
// ---- break: small faults, never inside the script's own test
const SWAPS = [[/&&/g, '||'], [/\|\|/g, '&&'], [/===/g, '!=='], [/!==/g, '==='], [/ < /g, ' >= '], [/ > /g, ' <= '], [/ <= /g, ' > '], [/ >= /g, ' < '], [/\btrue\b/g, 'false'], [/\bfalse\b/g, 'true'], [/ \+ /g, ' - '], [/ \* /g, ' / '], [/\bMath\.max\b/g, 'Math.min'], [/\bMath\.min\b/g, 'Math.max'], [/(?<=process\.exit\()2(?=\))/g, '0']];
// the places a break may go: code only, not comments, strings, patterns or the self-test
export function places(src) {
  const cut = src.search(/^(?:async )?function selfTest|^\s*(?:if|else if) \([^\n]*(?:=== 'test'|o\.test)[^\n]*\{\s*$/m), end = cut < 0 ? src.length : cut, mask = src.replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\/|'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`|(?<=[(,=:[!&|?{};]\s*)\/(?![/*])(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\[\n])+\/[a-z]*/g, m => m.replace(/[^\n]/g, ' ')), out = [];
  for (const [re, to] of SWAPS) for (const m of mask.slice(0, end).matchAll(re)) { const from = mask.lastIndexOf('\n', m.index) + 1, line = src.slice(from, src.indexOf('\n', m.index)); if (/^\s*(import|if \(process\.argv\[1\])|test(worth)?-ok|const MAIN/.test(line)) continue; out.push({ at: m.index, was: m[0], to, line: src.slice(0, m.index).split('\n').length, near: src.slice(Math.max(from, m.index - 45), m.index + 45).replace(/\s+/g, ' ').trim() }) } return out;
}
export function breakIt(script, { n = 12, seed = 1, secs = 120, say = () => {} } = {}) {
  const src = fs.readFileSync(script, 'utf8'), all = places(src), copy = path.join(path.dirname(script), `.testworth-${process.pid}-${path.basename(script)}`), run = t => { fs.writeFileSync(copy, t); return spawnSync(process.execPath, [copy, 'test'], { encoding: 'utf8', timeout: secs * 1000, env: { ...process.env, ODYSSEUS_BRAIN: path.join(os.tmpdir(), 'testworth-brain') } }) };
  let r = seed >>> 0 || 1; const rand = () => ((r = Math.imul(r ^ (r >>> 15), 2246822519) + 0x6d2b79f5 >>> 0) / 4294967296), pick = []; const pool = [...all]; while (pool.length && pick.length < n) pick.push(...pool.splice(Math.floor(rand() * pool.length), 1));
  try {
    const clean = run(src); if (clean.status !== 0) throw Error(`The self-test of ${path.basename(script)} is not green to begin with${clean.error ? ' (it took too long)' : ': ' + (clean.stderr || clean.stdout || '').trim().split('\n').pop().slice(0, 160)}`);
    const got = []; for (const p of pick) { const q = run(src.slice(0, p.at) + p.to + src.slice(p.at + p.was.length)), hung = q.error?.code === 'ETIMEDOUT', x = { ...p, noticed: hung || q.status !== 0 }; got.push(x); say(x) } return { places: all.length, tried: got };
  } finally { fs.rmSync(copy, { force: true }) }
}

if (process.argv[1] && ((a, b) => { try { return fs.realpathSync(path.resolve(a)) === fs.realpathSync(b) } catch { return path.resolve(a) === b } })(process.argv[1], fileURLToPath(import.meta.url))) {
  const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : +a.splice(i, 2)[1] }, n = opt('n', 12), seed = opt('seed', 1), secs = opt('secs', 120), cmd = a.shift();
  if (cmd === 'scan') {
    let sure = 0, maybe = 0; for (const f of a.length ? a : ['harness-test.mjs', 'mcp-test.mjs'].map(x => path.join(root, 'tools', x))) for (const x of scan(fs.readFileSync(f, 'utf8'))) { x.sure ? sure++ : maybe++; console.log(`${x.sure ? 'CANNOT FAIL' : 'brittle    '} ${path.basename(f)}:${x.line} ${x.what}\n    ${x.text}`) }
    console.log(`${sure} tests that cannot fail, ${maybe} that may break for no reason. A line that is meant so: add // testworth-ok: why.`); process.exit(sure ? 1 : 0);
  }
  if (cmd === 'break' && a[0]) {
    if (!fs.existsSync(a[0])) { console.error('There is no script at ' + a[0]); process.exit(1) }
    try { const r = breakIt(path.resolve(a[0]), { n, seed, secs, say: x => console.log(`${x.noticed ? 'noticed   ' : 'GOT THROUGH'} line ${x.line}: ${x.was.trim()} -> ${x.to.trim()}   ${x.near}`) }), through = r.tried.filter(x => !x.noticed).length; console.log(`${r.tried.length} breaks tried of ${r.places} places: ${r.tried.length - through} noticed, ${through} got through.${through ? ' Read each: either a check is missing, or the line changes nothing anybody sees.' : ''}`); process.exit(through ? 1 : 0) } catch (e) { console.error(String(e.message)); process.exit(2) }
  }
  if (cmd !== 'test') { console.error('node tools/testworth.mjs scan [files] | break <script.mjs> [--n 12] | test'); process.exit(1) }
  const T = (c, m) => { if (!c) { console.error('FAIL testworth: ' + m); process.exit(1) } }, d = fs.mkdtempSync(path.join(os.tmpdir(), 'testworth '));
  try {
    const bad = scan(["run('a', /.*/, S('x.mjs'));", "run('b', /ok|/, S('x.mjs'));", "T('c', () => true);", "ok(true, 'd');", "T('e', () => /x/.test(q.t) || true);", "T('f', () => { try { go() } catch { return true } });", 'await new Promise(r => setTimeout(r, 5000));'].join('\n'));
    T(bad.filter(x => x.sure).length === 6 && new Set(bad.map(x => x.line)).size === 7, 'each planted empty test is found: ' + JSON.stringify(bad.map(x => [x.line, x.what.slice(0, 30)])));
    const good = scan(["run('a', /all passed/, S('x.mjs'), 'test');", "refuse('b', /not found|missing/i, S('x.mjs'));", "T('c', () => q.status === 0 && /3 files/.test(q.t));", "ok(a === 1, 'says || true in words');", "T('d', () => { try { go(); return false } catch (e) { return /no such/.test(e.message) } });"].join('\n')); T(!good.length, 'good tests are left alone: ' + JSON.stringify(good));
    const s = path.join(d, 'sum.mjs'); fs.writeFileSync(s, "const big = n => n > 10 && n < 20; // n > 5 in a comment\nconst spare = n => n > 99;\nfunction selfTest() { if (!big(15) || big(5) || big(25) || big(10)) { console.error('FAIL'); process.exit(1) } console.log('ok') }\nif (process.argv[2] === 'test') selfTest(); else console.log(spare(+process.argv[2]));\n");
    const p = places(fs.readFileSync(s, 'utf8')); T(p.length === 4 && p.every(x => x.line < 3), 'only the code is broken, not comments or the test: ' + JSON.stringify(p)); const r = breakIt(s, { n: 10 }), by = Object.fromEntries(r.tried.map(x => [x.line + x.was.trim(), x.noticed]));
    T(by['1&&'] && by['1<'] && by['1>'] && by['2>'] === false, 'a break in a checked line is noticed, one in an unchecked line gets through: ' + JSON.stringify(by)); T(fs.readdirSync(d).join() === 'sum.mjs' && fs.readFileSync(s, 'utf8').includes('n > 10 && n < 20'), 'the script is untouched and nothing is left behind');
    fs.writeFileSync(s, "if (process.argv[2] === 'test') process.exit(1)"); let m = ''; try { breakIt(s) } catch (e) { m = e.message } T(/not green to begin with/.test(m), 'a red test is said first');
  } finally { fs.rmSync(d, { recursive: true, force: true }) }
  console.log('testworth self-test: ok');
}
