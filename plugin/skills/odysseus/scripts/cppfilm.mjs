import './oops.js'; // plain-English errors
// C++ films: 630 looks written as real 3D programs (wet neon streets, enamel, stop motion, glass, smoke) that draw every frame on
// the maker's own processor. Free, no AI, no credits. Find a look, fetch only its code, change the scene, render.
//   node scripts/cppfilm.mjs find "<what it should look like>" [--limit 5]
//   node scripts/cppfilm.mjs show <number>              what it does and where the code to change starts
//   node scripts/cppfilm.mjs get <number> --out <folder> [--yes]   says the size first; --yes downloads it (every file checked)
//   node scripts/cppfilm.mjs still <folder> [--frames 76,120] [--size 1024x576]     pictures in <folder>/stills
//   node scripts/cppfilm.mjs film <folder> --out <film.mp4> [--size 1024x576] [--count 144] [--jobs N]   silent, 24 fps
//   node scripts/cppfilm.mjs doctor                     is there a C++ compiler
//   node scripts/cppfilm.mjs test                       self-test (no download)
// How to change a scene and what to check: guides/cpp-films.md. Looks and code: petergpt/cpp-3d-styles (MIT), one pinned commit.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { Refuse, fail, num, isMain } from './livefilm.js';

const DATA = JSON.parse(fs.readFileSync(new URL('./cppstyles.json', import.meta.url), 'utf8'));
const FRAMES = 144, FPS = 24, WIN = process.platform === 'win32';
const RAW = `https://raw.githubusercontent.com/${DATA.repo}/${DATA.commit}/skills/code-to-video-cpp/library/`;
const HELP = 'Use: cppfilm.mjs find "<words>" | show <number> | get <number> --out <folder> | still <folder> | film <folder> --out <film.mp4> | doctor | test';

export const blobHash = b => crypto.createHash('sha1').update(`blob ${b.length}\0`).update(b).digest('hex');
const words = s => (s.toLowerCase().match(/[a-z0-9]+/g) || []).map(w => w.length > 3 ? w.replace(/(ies)$/, 'y').replace(/([^s])s$/, '$1') : w);
const SKIP = new Set('a an the of in on at with and or for to like look looks style film video scene make me something that is it my'.split(' '));

export function find(query, limit = 5) {
  const q = [...new Set(words(query))].filter(w => !SKIP.has(w)); if (!q.length) fail('say what it should look like in a few words: light, material, weather, movement');
  const docs = DATA.styles.map(s => ({ s, name: new Set(words(s.name)), tags: new Set(words(s.words)), rest: new Set(words([s.action, s.group, s.light, s.mood, s.camera].join(' '))) }));
  const rare = Object.fromEntries(q.map(w => [w, Math.log(1 + docs.length / (1 + docs.filter(d => d.name.has(w) || d.tags.has(w) || d.rest.has(w)).length))]));
  return docs.map(d => ({ s: d.s, score: q.reduce((t, w) => t + rare[w] * (d.name.has(w) ? 3 : d.tags.has(w) ? 2 : d.rest.has(w) ? 1 : 0), 0) }))
    .filter(x => x.score > 0).sort((a, b) => b.score - a.score || a.s.n - b.s.n).slice(0, limit).map(x => x.s);
}
const pick = n => DATA.styles.find(s => String(s.n) === String(n)) || fail(`there is no look number ${n}: find one with cppfilm.mjs find "<words>"`);

export function sizeFor(s = '1024x576') {
  const m = /^(\d{2,4})x(\d{2,4})$/.exec(s); if (!m) fail(`--size must look like 1024x576, not "${s}"`);
  const [w, h] = [+m[1], +m[2]]; if (w % 32 || h % 2 || w < 64 || w > 3840 || h < 36 || h > 3840) fail('--size: the width must be a multiple of 32 (1024, 1280, 1920), the height even, neither over 3840');
  return [w, h];
}
// Windows changes some bytes in anything a program prints as text, which breaks a picture: this makes the output raw.
// Windows also owns the name "access", which four looks use for their own code: theirs gets another name.
const WINFIX = '#include <io.h>\n#include <fcntl.h>\n#include <cstdio>\nstatic const int raw_output = _setmode(_fileno(stdout), _O_BINARY);\n#define access look_access\n';

export function compilers() {
  const works = c => { const r = spawnSync(c, ['--version'], { encoding: 'utf8', windowsHide: true }); return r.status === 0 ? r.stdout.split('\n')[0] : '' };
  const list = [process.env.ODYSSEUS_CXX, 'clang++'];
  if (WIN) {
    const root = path.join(process.env.LOCALAPPDATA || '', 'Microsoft', 'WinGet', 'Packages');
    if (fs.existsSync(root)) for (const d of fs.readdirSync(root).filter(x => /LLVM-MinGW/i.test(x))) for (const e of fs.readdirSync(path.join(root, d))) list.push(path.join(root, d, e, 'bin', 'clang++.exe'));
  }
  list.push('g++'); const found = [];
  for (const c of list.filter(Boolean)) { if (path.isAbsolute(c) && !fs.existsSync(c)) continue; const v = works(c); if (v) found.push({ cmd: c, version: v }) }
  return found;
}
export const compiler = () => compilers()[0] || null;
const NOCC = 'No C++ compiler found. ' + (WIN ? 'With the maker\'s yes: winget install MartinStorsjo.LLVM-MinGW.UCRT (free), then run this again.' : process.platform === 'darwin' ? 'With the maker\'s yes: xcode-select --install (free, from Apple), then run this again.' : 'With the maker\'s yes, install clang from your system\'s own package list, then run this again.');

function project(dir) {
  const f = path.join(path.resolve(dir || ''), 'cppfilm.json'); if (!dir || !fs.existsSync(f)) fail('give a folder made by cppfilm.mjs get');
  const p = JSON.parse(fs.readFileSync(f, 'utf8')); return { ...p, root: path.dirname(f) };
}
export function buildArgs(p, cmd, out) {
  const a = ['-std=c++20', '-O3', ...(p.fast ? ['-ffast-math'] : ['-fno-math-errno', '-ffp-contract=fast'])];
  if (p.narrow && /clang/.test(cmd)) a.push('-Wno-c++11-narrowing');
  if (WIN) a.push('-include', path.join(p.root, 'windows-output.hpp'), '-static');
  return [...a, ...p.cpp, '-o', out];
}
function build(p) {
  const all = compilers(); if (!all.length) fail(NOCC);
  const cwd = path.join(p.root, p.dir), exe = path.join(p.root, WIN ? 'render.exe' : 'render');
  const src = fs.readdirSync(cwd).filter(f => /\.(cpp|hpp|h|inc)$/.test(f)).map(f => fs.statSync(path.join(cwd, f)).mtimeMs);
  if (fs.existsSync(exe) && fs.statSync(exe).mtimeMs > Math.max(...src)) return exe;
  let r; for (const cc of all) { r = spawnSync(cc.cmd, buildArgs(p, cc.cmd, exe), { cwd, encoding: 'utf8', windowsHide: true }); if (r.status === 0) break } // a compiler older than the library beside it refuses everything (clang next to a newer Visual Studio): the next one may not
  if (r.status !== 0) { fs.rmSync(exe, { force: true }); const l = (r.stderr || '').split('\n').filter(x => /error/.test(x)).slice(0, 4).join('\n'); fail(`the C++ did not compile:\n${l || (r.stderr || String(r.error || '')).slice(0, 400)}`) }
  return exe;
}
// frames first..first+count-1 written to a raw file; refuses a short or long one
const draw = (exe, p, w, h, first, count, file, kids = new Set()) => new Promise((ok, no) => {
  const fd = fs.openSync(file, 'w'), c = spawn(exe, [p.letter, w, h, first, count].map(String), { cwd: path.join(p.root, p.dir), stdio: ['ignore', fd, 'pipe'], windowsHide: true });
  kids.add(c); let err = ''; c.stderr.on('data', d => { err = (err + d).slice(-400) }); c.on('error', no);
  c.on('close', code => { kids.delete(c); fs.closeSync(fd); const n = fs.statSync(file).size; code || n !== w * h * 3 * count ? no(new Refuse(`the program stopped or drew the wrong amount at frame ${first} (exit ${code}, ${n} bytes of ${w * h * 3 * count}). ${err.trim()}`)) : ok() });
});
const ff = (args, input) => { const r = spawnSync('ffmpeg', ['-v', 'error', '-nostdin', '-y', ...args], { input, windowsHide: true, encoding: 'utf8' }); if (r.error) throw r.error; if (r.status !== 0) fail('ffmpeg: ' + r.stderr.split('\n')[0]) };
// raw frames live in a folder of their own; one left by a crash more than three days ago is cleared here
const temp = root => { for (const f of fs.readdirSync(root)) if (/^\.draw-\w{6}$/.test(f) && Date.now() - fs.statSync(path.join(root, f)).mtimeMs > 3 * 864e5) fs.rmSync(path.join(root, f), { recursive: true, force: true }); return fs.mkdtempSync(path.join(root, '.draw-')) };
const wipe = t => fs.rmSync(t, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
// Ctrl-C or a closed window: stop the drawing programs and take the half-made files away before leaving
async function guarded(kids, clean, work) {
  const stop = async () => { for (const k of kids) k.kill(); await Promise.all([...kids].map(k => new Promise(r => k.once('close', r)))); try { clean() } catch { } process.exit(130) }, signs = ['SIGINT', 'SIGTERM', 'SIGHUP'];
  for (const s of signs) process.once(s, stop);
  try { await work() } finally { for (const s of signs) process.off(s, stop) }
}

async function get(n, o) {
  const s = pick(n), U = DATA.units[s.unit], list = Object.entries(U.files), kb = Math.ceil(list.reduce((t, [, v]) => t + v[1], s.recipe[1]) / 1024);
  if (!o.out) fail('say where: --out <folder>');
  const root = path.resolve(o.out); if (fs.existsSync(root) && fs.readdirSync(root).length) fail('that folder already has files: choose a new one, so nothing is overwritten');
  if (!o.yes) { console.log(`${s.name} (${s.n}): ${list.length + 2} files, ${kb} KB of source code from github.com/${DATA.repo} (MIT).\nIt will be compiled and run on this computer. With the maker's yes, run the same command with --yes.`); return }
  const load = async (rel, want) => { const r = await fetch(RAW + rel.split('/').map(encodeURIComponent).join('/')); if (!r.ok) fail(`could not download ${rel} (${r.status}): check the internet connection and try again`); const b = Buffer.from(await r.arrayBuffer()); if (blobHash(b) !== want) fail(`${rel} is not the file we checked, so nothing was kept`); return b };
  const files = await Promise.all(list.map(async ([f, v]) => [f, await load(`source/${s.unit}/${f}`, v[0])]));
  const recipe = await load(`recipes/${s.n}.json`, s.recipe[0]);
  for (const [f, b] of files) { const t = path.join(root, f); fs.mkdirSync(path.dirname(t), { recursive: true }); fs.writeFileSync(t, b) }
  fs.writeFileSync(path.join(root, 'recipe.json'), recipe);
  fs.writeFileSync(path.join(root, 'windows-output.hpp'), WINFIX);
  fs.writeFileSync(path.join(root, 'CREDIT.txt'), `Look and code: ${DATA.repo}, look ${s.n} "${s.name}", commit ${DATA.commit}\nhttps://github.com/${DATA.repo}\n${DATA.licence}. Keep this note with the code.\n\n` + fs.readFileSync(new URL('./MIT-NOTICES.txt', import.meta.url), 'utf8').replace(/\r/g, '').split('\n\n').slice(-3).join('\n\n'));
  fs.writeFileSync(path.join(root, 'cppfilm.json'), JSON.stringify({ look: s.n, name: s.name, letter: s.id.slice(-1), dir: U.dir || '', cpp: U.cpp, fast: !!U.fast, narrow: !!U.narrow, poster: s.poster }, null, 1));
  console.log(`${root}\n${files.length} code files, all checked. Next: node scripts/cppfilm.mjs still "${root}"`);
}
function show(n) {
  const s = pick(n), U = DATA.units[s.unit];
  console.log(`${s.n}  ${s.name}\n${s.action}\n${[s.group, s.light, s.mood, s.camera && 'camera: ' + s.camera].filter(Boolean).join(', ')}\nWords: ${s.words}\nCode: ${Object.keys(U.files).length} files. After get, recipe.json says what to keep, what to change and where to start.\nNext: node scripts/cppfilm.mjs get ${s.n} --out <folder>`);
}
async function still(dir, o) {
  const p = project(dir), [w, h] = sizeFor(o.size), list = String(o.frames ?? p.poster).split(',').map(x => num(x, '--frames', 0, 1e6, 0, true)), exe = build(p), t = temp(p.root), out = path.join(p.root, 'stills'), kids = new Set();
  fs.mkdirSync(out, { recursive: true });
  // a still is never written over: the second one of a frame ends in -2, so before and after sit side by side
  const free = f => { const name = `${w}x${h}-${String(f).padStart(4, '0')}`; let k = 1, png; do png = path.join(out, name + (k > 1 ? '-' + k : '') + '.png'); while (fs.existsSync(png) && k++); return png };
  try { await guarded(kids, () => wipe(t), async () => { for (const f of list) { const raw = path.join(t, 'f.rgb'), png = free(f); await draw(exe, p, w, h, f, 1, raw, kids); ff(['-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${w}x${h}`, '-i', raw, '-frames:v', '1', png]); console.log(png) } }) } finally { wipe(t) }
}
async function film(dir, o) {
  const p = project(dir), [w, h] = sizeFor(o.size), count = num(o.count, '--count', 1, 14400, FRAMES, true); if (!o.out || !/\.mp4$/i.test(o.out)) fail('say where: --out <film.mp4>');
  const out = path.resolve(o.out); if (fs.existsSync(out)) fail('that film already exists: choose a new name, so nothing is overwritten');
  // half the processor by default, so the computer stays usable; a few GB left free for the raw frames
  const jobs = num(o.jobs, '--jobs', 1, 64, Math.max(1, Math.floor(os.cpus().length / 2)), true), need = w * h * 3 * count, free = fs.statfsSync(p.root); if (free.bavail * free.bsize < need + 5e9) fail(`this needs ${(need / 1e9).toFixed(1)} GB for a moment and 5 GB left over on that drive: free some space or use a smaller --size`);
  const exe = build(p), t = temp(p.root), t0 = Date.now(), n = Math.min(jobs, count), cut = i => Math.floor(i * count / n), kids = new Set(); let begun = false;
  try { await guarded(kids, () => { wipe(t); if (begun) fs.rmSync(out, { force: true }) }, async () => {
    const parts = Array.from({ length: n }, (_, i) => path.join(t, `${String(i).padStart(3, '0')}.rgb`));
    let first; await Promise.all(parts.map((f, i) => draw(exe, p, w, h, cut(i), cut(i + 1) - cut(i), f, kids).catch(e => { first ??= e; for (const k of kids) k.kill() }))); if (first) throw first; // one part fails: the others stop too
    fs.mkdirSync(path.dirname(out), { recursive: true }); begun = true;
    await new Promise((ok, no) => {
      const c = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${w}x${h}`, '-r', String(FPS), '-i', 'pipe:0', '-an', '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-c:v', 'libx264', '-preset', 'medium', '-tune', 'film', '-crf', '15', '-colorspace', 'bt709', '-color_trc', 'bt709', '-color_primaries', 'bt709', '-movflags', '+faststart', out], { stdio: ['pipe', 'ignore', 'pipe'], windowsHide: true });
      kids.add(c); c.once('close', () => kids.delete(c)); let e = ''; const gone = new Promise(r => c.once('close', r)); c.stderr.on('data', d => { e += d }); c.stdin.on('error', () => { }); c.on('error', no); c.on('close', k => k ? no(new Refuse('ffmpeg: ' + e.split('\n')[0])) : ok());
      (async () => { for (const f of parts) for await (const b of fs.createReadStream(f, { highWaterMark: 1 << 22 })) if (!c.stdin.write(b)) await Promise.race([new Promise(r => c.stdin.once('drain', r)), gone]); c.stdin.end() })().catch(no);
    });
  }) } catch (e) { if (begun) fs.rmSync(out, { force: true, maxRetries: 10, retryDelay: 100 }); throw e } finally { wipe(t) }
  console.log(`${out}\n${count} frames, ${(count / FPS).toFixed(1)} s, ${w}x${h}, no sound, drawn in ${Math.round((Date.now() - t0) / 1000)} s.${count > FRAMES ? ` The original scene is timed for ${FRAMES} frames: check the end moves as you want.` : ''}\nNext: node scripts/qc.mjs "${out}"`);
}

// A tiny program with the same four-number command line, so the whole road is tested without a download
const TINY = '#include <cstdio>\n#include <cstdlib>\nint main(int c,char**v){if(c!=6)return 2;int w=atoi(v[2]),h=atoi(v[3]),a=atoi(v[4]),n=atoi(v[5]);for(int f=a;f<a+n;f++)for(int y=0;y<h;y++)for(int x=0;x<w;x++){putchar(10);putchar((x+f*4)&255);putchar(13);}}\n';
async function test() {
  let n = 0; const is = (ok, m) => { if (!ok) throw new Error('self-test: ' + m); n++ }, refuses = async (f, rx, m) => { try { await f() } catch (e) { return is(e instanceof Refuse && rx.test(e.message), `${m}: ${e.message}`) } is(false, m + ': was not refused') };
  is(DATA.styles.length === 630 && DATA.styles.every(s => DATA.units[s.unit]), 'every look has its code');
  is(Object.values(DATA.units).every(U => U.cpp.length && U.cpp.every(f => U.files[(U.dir ? U.dir + '/' : '') + f])), 'every code folder has a program to compile');
  is(Object.values(DATA.units).every(U => Object.keys(U.files).every(f => !/(^|\/)\.\.(\/|$)|^\/|\\|:/.test(f))), 'no file name leaves its folder');
  is(find('wet neon street at night in the rain').some(s => s.n === 503), 'finds the wet street'); is(!find('zzzqqq').length, 'finds nothing for nonsense');
  is(blobHash(Buffer.from('hello\n')) === 'ce013625030ba8dba906f756967f9e9ca394464a', 'file check');
  await refuses(() => find('the of a'), /few words/, 'empty search'); await refuses(() => pick(9999), /no look/, 'unknown look'); await refuses(() => sizeFor('1000x576'), /multiple of 32/, 'bad width');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cpp film 'q' "));
  try {
    await refuses(() => still(dir, {}), /made by cppfilm/, 'a folder that is not ours'); fs.writeFileSync(path.join(dir, 'x'), ''); await refuses(() => get(503, { out: dir, yes: true }), /already has files/, 'a folder with files');
    if (!compiler()) { console.log(`cppfilm self-test: ${n} passed (no C++ compiler here, so nothing was drawn)`); return }
    fs.writeFileSync(path.join(dir, 'main.cpp'), TINY); fs.writeFileSync(path.join(dir, 'windows-output.hpp'), WINFIX); fs.writeFileSync(path.join(dir, 'cppfilm.json'), JSON.stringify({ look: 0, letter: 'a', dir: '', cpp: ['main.cpp'], poster: 1 }));
    const log = console.log; console.log = () => { }; try { await still(dir, { size: '64x36' }); await film(dir, { size: '64x36', count: '10', jobs: '3', out: path.join(dir, 'a.mp4') }) } finally { console.log = log }
    is(fs.existsSync(path.join(dir, 'stills', '64x36-0001.png')), 'a still');
    console.log = () => { }; try { await still(dir, { size: '64x36' }) } finally { console.log = log } is(fs.existsSync(path.join(dir, 'stills', '64x36-0001-2.png')), 'the second still of a frame keeps the first');
    const pr = spawnSync('ffprobe', ['-v', 'error', '-count_frames', '-show_entries', 'stream=nb_read_frames,width', '-of', 'csv=p=0', path.join(dir, 'a.mp4')], { encoding: 'utf8' }); is(pr.stdout.trim() === '64,10', 'the film has every frame: ' + pr.stdout.trim());
    await refuses(() => film(dir, { size: '64x36', out: path.join(dir, 'a.mp4') }), /already exists/, 'writing over a film');
    fs.writeFileSync(path.join(dir, 'main.cpp'), 'int main(){ nonsense }'); fs.utimesSync(path.join(dir, 'main.cpp'), new Date(Date.now() + 5e3), new Date(Date.now() + 5e3)); await refuses(() => still(dir, { size: '64x36' }), /did not compile/, 'broken code');
    fs.writeFileSync(path.join(dir, 'main.cpp'), 'int main(){ return 0; }'); fs.utimesSync(path.join(dir, 'main.cpp'), new Date(Date.now() + 1e4), new Date(Date.now() + 1e4)); await refuses(() => still(dir, { size: '64x36' }), /wrong amount/, 'a program that draws nothing');
    // part one fails at once, the others would sleep 20 s: the true fault is said, and soon
    fs.writeFileSync(path.join(dir, 'main.cpp'), '#include <cstdio>\n#include <cstdlib>\n#include <thread>\nint main(int c,char**v){if(atoi(v[4])==0){fprintf(stderr,"BOOM");return 3;}std::this_thread::sleep_for(std::chrono::seconds(20));}\n'); fs.utimesSync(path.join(dir, 'main.cpp'), new Date(Date.now() + 15e3), new Date(Date.now() + 15e3));
    fs.rmSync(path.join(dir, WIN ? 'render.exe' : 'render'), { force: true }); const t1 = Date.now(); await refuses(() => film(dir, { size: '64x36', count: '9', jobs: '3', out: path.join(dir, 'b.mp4') }), /BOOM/, 'one part of a film fails'); is(Date.now() - t1 < 15e3 && !fs.existsSync(path.join(dir, 'b.mp4')), 'the other parts are stopped and no broken film is left');
    is(!fs.readdirSync(dir).some(f => f.startsWith('.draw-')), 'no temporary files left');
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }
  console.log(`cppfilm self-test: ${n} passed`);
}

if (isMain(process.argv[1], import.meta.url)) {
  const [cmd, ...rest] = process.argv.slice(2);
  try {
    const { rest: pos, flags: o } = split(rest);
    if (cmd === 'find') { const l = find(pos.join(' '), num(o.limit, '--limit', 1, 50, 5, true)); console.log(l.length ? l.map(s => `${s.n}  ${s.name}: ${s.action}`).join('\n') + `\nNext: node scripts/cppfilm.mjs show ${l[0].n}` : 'Nothing fits those words. Try the light, the material or the weather.') }
    else if (cmd === 'show') show(pos[0]);
    else if (cmd === 'get') await get(pos[0], o);
    else if (cmd === 'still') await still(pos[0], o);
    else if (cmd === 'film') await film(pos[0], o);
    else if (cmd === 'doctor') { const c = compiler(); console.log(c ? `C++ compiler found: ${c.version}` : NOCC); if (!c) process.exitCode = 1 }
    else if (cmd === 'test') await test();
    else fail(HELP);
  } catch (e) { if (!(e instanceof Refuse)) throw e; console.error('Not done: ' + e.message); process.exitCode = 1 }
}
function split(list) {
  const rest = [], flags = {}, known = { limit: 1, out: 1, yes: 0, frames: 1, size: 1, count: 1, jobs: 1 };
  for (let i = 0; i < list.length; i++) { const m = /^--([a-z]+)$/.exec(list[i]); if (!m) { rest.push(list[i]); continue } if (!(m[1] in known)) fail(`there is no --${m[1]} here. ${HELP}`); if (!known[m[1]]) flags[m[1]] = true; else { if (list[i + 1] === undefined || /^--[a-z]/.test(list[i + 1])) fail(`--${m[1]} needs a value`); flags[m[1]] = list[++i] } }
  return { rest, flags };
}
