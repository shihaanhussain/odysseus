#!/usr/bin/env node
// Renders on this PC, one after the other: two on one graphics card at once are both slow, and have crashed a machine.
// watch.mjs takes a turn here by itself before every Blender, Unreal, Godot or Resolve job (or any job with --card), across every chat
// and project on this PC, and also waits for a background render somebody started outside it. So a job you simply start is already safe.
// The list below is for more than one: put them in, say yes to the total once, and leave it running (a failed one never stops the rest).
//   node scripts/queue.mjs add <project> --out <folder> --minutes N [--done frames] [--name "shot 3"] [--card] -- <command> [args...]
//   node scripts/queue.mjs run [--ok]          runs what is on the list now, each under watch.mjs. Over 30 minutes in all it needs the maker's yes (--ok)
//   node scripts/queue.mjs [list] [<project>]  what waits, runs, is done or failed, and the time it adds up to
//   node scripts/queue.mjs again <n> | drop <n>        a failed one back on the list; one taken off it (its files stay)
//   node scripts/queue.mjs cloud <project> [--price 0.60 --source <page the price is on> --speed 3 --setup 30 --unit USD]
//        a written plan for a rented machine beside the free way. It never rents, uploads or signs in to anything.
//   node scripts/queue.mjs cloud <project> --check      is that plan priced, inside the cap, and paid for with the maker's own yes:
//        the same Greenlight, free-first record and typed yes as any paid call (spend.mjs, --tool "rented machine" --shot "renders")
//   node scripts/queue.mjs test
// A folder that already holds --done files is refused: move the old frames away, or render into a new folder (make/shot03_v02).
// A job stopped halfway (the PC was switched off) goes back on the list at the next run; the command must skip work already done to carry on.
import './oops.js'; // plain-English errors
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url)), WIN = process.platform === 'win32';
const brain = () => process.env.ODYSSEUS_BRAIN || path.join(os.homedir(), '.odysseus'), at = f => path.join(brain(), f); // read at use: a test has its own
const nap = ms => new Promise(r => setTimeout(r, ms)), age = f => { try { return Date.now() - fs.statSync(f).mtimeMs } catch { return Infinity } };
const alive = pid => { if (!(pid > 0)) return false; try { process.kill(pid, 0); return true } catch (e) { return e.code === 'EPERM' } };
const J = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')) } catch { return null } };
const rm = f => { try { fs.rmSync(f, { force: true }) } catch { } };
const long = m => m >= 90 ? (m / 60).toFixed(1) + ' hours' : Math.max(1, Math.round(m)) + ' minute' + (Math.round(m) > 1 ? 's' : '');

// ---- one turn at a time on the graphics card
export const onCard = cmd => /(^|[\s"'\\/])(blender|unrealeditor|godot|resolve)[\w.-]*(["'\s]|$)|\.blend(["'\s]|$)/i.test(cmd.join(' '));
// a lock is a file that only one program can make; its owner touches it every few seconds, so one left by a program that is gone is seen
function grab(f, what) { fs.mkdirSync(path.dirname(f), { recursive: true }); try { fs.writeFileSync(f, JSON.stringify({ pid: process.pid, what, since: Date.now() }), { flag: 'wx' }) } catch (e) { if (e.code === 'EEXIST' || e.code === 'EPERM' || e.code === 'EBUSY') return null; throw e }
  const t = setInterval(() => { try { fs.utimesSync(f, new Date(), new Date()) } catch { } }, 10000); t.unref(); const free = () => { clearInterval(t); process.off('exit', free); if ((J(f) || {}).pid === process.pid) rm(f) }; process.once('exit', free); return free }
const left = f => { const L = J(f); return fs.existsSync(f) && (L ? !alive(L.pid) || age(f) > 120000 : age(f) > 30000) };
// background Blender or Unreal at work: its processor time grows (one that only sits there, such as a tool server, is not a render)
function background() {
  const re = /(^|\s)(-b|--background|-RenderOffscreen|-MoviePipelineConfig\S*)(\s|$)/i; let rows = null;
  if (WIN) { const r = spawnSync('powershell', ['-NoProfile', '-Command', "ConvertTo-Json -Compress @(Get-CimInstance Win32_Process -Filter \"Name='blender.exe' OR Name='UnrealEditor-Cmd.exe'\" | ForEach-Object { @{ pid = $_.ProcessId; cpu = ($_.KernelModeTime + $_.UserModeTime) / 1e7; name = $_.Name; args = [string]$_.CommandLine } })"], { encoding: 'utf8' }); if (r.status === 0) try { rows = [].concat(JSON.parse(r.stdout.trim() || '[]')) } catch { } }
  else { const r = spawnSync('ps', ['-eo', 'pid=,time=,args='], { encoding: 'utf8' }); if (r.status === 0) rows = r.stdout.split('\n').map(l => l.trim().match(/^(\d+)\s+(?:(\d+)-)?([\d:.]+)\s+(.*)$/)).filter(m => m && /^\S*(blender|UnrealEditor)/i.test(m[4])).map(m => ({ pid: +m[1], cpu: +(m[2] || 0) * 86400 + m[3].split(':').reduce((s, x) => s * 60 + +x, 0), name: 'Blender', args: m[4] })) }
  return rows && rows.filter(x => re.test(x.args));
}
export async function atWork(ms = 4000) { const a = background(); if (!a || !a.length) return a; await nap(ms); const b = background(); return b && b.filter(x => { const y = a.find(z => z.pid === x.pid); return !y || x.cpu - y.cpu > ms / 1000 * 0.05 }) }

// waits until this PC is free, in the order they asked, then gives back the function that ends the turn
export async function takeTurn(what, { log = console.log, poll = 5000, outside = atWork } = {}) {
  const f = at('render.lock'), T = at('render-turns'); { const L = J(f); if (L && String(L.pid) === process.env.ODYSSEUS_TURN && alive(L.pid)) return () => { } } // inside a job that already has the turn
  fs.mkdirSync(T, { recursive: true }); const mine = String(Date.now()).padStart(15, '0') + '-' + process.pid; fs.writeFileSync(path.join(T, mine), what); const drop = () => { process.off('exit', drop); rm(path.join(T, mine)) }; process.once('exit', drop);
  let said = ''; const say = t => { if (t !== said) log(said = t) };
  try {
    for (; ; await nap(poll)) {
      const line = fs.readdirSync(T).sort().filter(x => alive(+x.split('-')[1]) || (rm(path.join(T, x)), false)), L = J(f);
      if (line[0] !== mine || (fs.existsSync(f) && !left(f))) { say(`Waiting for its turn: one render at a time on this PC. Now: ${L ? L.what : 'another one'}${line.indexOf(mine) > 0 ? `, and ${line.indexOf(mine)} before this one` : ''}. (--now starts beside it.)`); continue }
      const o = await outside(); if (o === null) say('(Could not look for renders started outside Odysseus on this PC.)');
      if (o && o.length) { say(`Waiting: ${o.map(x => `${x.name} ${x.pid}`).join(', ')} is rendering, started outside the queue. (watch.mjs --clean shows it; --now starts beside it.)`); continue }
      if (left(f)) { if (L && alive(L.pid)) { await nap(12000); if (!left(f)) continue } rm(f) } // its owner lives but is silent: the PC may just have woken up, so look twice
      const free = grab(f, what); if (free) { process.env.ODYSSEUS_TURN = String(process.pid); return () => { delete process.env.ODYSSEUS_TURN; free() } }
    }
  } finally { drop() }
}

// ---- the list
const real = d => { try { return fs.realpathSync(path.resolve(d)) } catch { return path.resolve(d) } }, same = (a, b) => WIN ? a.toLowerCase() === b.toLowerCase() : a === b;
export const jobs = () => { const f = at('render-queue.json'); if (!fs.existsSync(f)) return []; const j = J(f); if (!Array.isArray(j)) throw new Error(`${f} cannot be read. Move it away to start a new list.`); return j };
export const ofProject = d => jobs().filter(j => same(j.project, real(d)));
function change(fn) { // one writer at a time, and never a half-written file
  const f = at('render-queue.json'), k = f + '.lock'; let free; for (let i = 0; !(free = grab(k, 'the list')); i++) { if (left(k)) rm(k); if (i > 100) throw new Error('The render list is busy. Try again.'); Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50) }
  try { const L = jobs(), r = fn(L); fs.writeFileSync(f + '.new', JSON.stringify(L, null, 2)); fs.renameSync(f + '.new', f); return r } finally { free() }
}
export function add(o) { const old = full(o.out, o.done); if (old) throw new Error(old); return change(L => {
  if (L.some(j => same(j.out, o.out) && ['waiting', 'running'].includes(j.state))) throw new Error(`${o.out} already has a job on the list: two renders in one folder overwrite each other.`);
  const j = { id: L.reduce((m, x) => Math.max(m, x.id), 0) + 1, ...o, state: 'waiting', added: new Date().toISOString() }; L.push(j); return j }) }
const set = (id, x) => change(L => Object.assign(L.find(j => j.id === id) || {}, x)), sum = L => L.reduce((s, j) => s + j.minutes, 0);
// what one line of a project's render list means for its make stage: null when nothing is open
export function openLine(d) { const L = ofProject(d), f = L.filter(j => j.state === 'failed'), w = L.filter(j => ['waiting', 'running'].includes(j.state)); return !f.length && !w.length ? null : [f.length && `${f.length} render(s) failed (${f[0].name}: ${f[0].why})`, w.length && `${w.length} render(s) still on the list, about ${long(sum(w))}`].filter(Boolean).join('; ') }
const files = (d, n = 3) => { let F = []; try { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) { if (n) F = F.concat(files(p, n - 1)) } else if (!p.endsWith('.empty')) { const s = fs.statSync(p); F.push({ p, at: s.mtimeMs, size: s.size }) } } } catch { } return F };
// --done counts files, so a folder that already holds them all would be called finished with the old frames in it. Fewer is a half-finished render: it may carry on
export const full = (out, done) => { const F = done ? files(out) : [], n = F.filter(f => f.size).length, bare = F.filter(f => !f.size).map(f => path.basename(f.p)); if (bare.length) return `${out} holds ${bare.length} empty file${bare.length > 1 ? 's' : ''} from a stopped render (${bare.slice(0, 5).join(', ')}${bare.length > 5 ? ', ...' : ''}), and Blender skips those frames. Move them away first, then put the job back.`; return n && n >= done ? `${out} already holds ${n} file${n > 1 ? 's' : ''}, and the job is done at ${done}: old frames would be taken for new ones. Give it a new folder, or move the old files away first.` : null };
// a program that ends well is not a render that worked: Blender says 0 after a script error. The files say it
export function result(j, code, began, last = '') {
  if (code) return { state: 'failed', why: last || `it stopped with code ${code}` };
  const F = files(j.out), fresh = F.filter(x => x.at >= began - 2000), empty = fresh.filter(x => !x.size);
  if (empty.length) return { state: 'failed', why: `${path.basename(empty[0].p)} is empty` };
  if (j.done && F.length < j.done) return { state: 'failed', why: `it ended with ${F.length} of ${j.done} files` };
  if (!fresh.length) return { state: 'failed', why: 'it ended well but made nothing new' };
  return { state: 'done', why: null };
}
async function run(yes) {
  const k = at('render-queue.run'); if (left(k)) rm(k); const free = grab(k, 'the list'); if (!free) { console.log('The list is already running in another chat. What you add now waits for the next run.'); return 2 }
  try {
    change(L => { for (const j of L) if (j.state === 'running') j.state = 'waiting' }); // left by a run that was cut off
    const W = jobs().filter(j => j.state === 'waiting'), m = sum(W); if (!W.length) { console.log('Nothing waits on the render list.'); return 0 }
    if (m > 30 && !yes) { console.log(`Not started: ${W.length} render(s), about ${long(m)} in all, over 30 minutes. Show the maker one test frame of each and this total; on their yes: queue.mjs run --ok\n` + W.map(line).join('\n')); return 2 }
    for (const { id } of W) {
      const j = jobs().find(x => x.id === id && x.state === 'waiting'); if (!j) continue; // dropped meanwhile
      set(id, { state: 'running' }); console.log(`\n--- ${j.id}. ${j.name}, about ${long(j.minutes)}`); const t0 = Date.now(); let tail = '';
      const code = await new Promise(res => { const c = spawn(process.execPath, [path.join(here, 'watch.mjs'), '--out', j.out, '--minutes', String(j.minutes), ...(yes ? ['--ok'] : []), ...(j.done ? ['--done', String(j.done)] : []), ...(j.card ? ['--card'] : []), '--', ...j.cmd], { cwd: fs.existsSync(j.cwd) ? j.cwd : undefined, stdio: ['ignore', 'pipe', 'pipe'] });
        c.stdout.on('data', x => { process.stdout.write(x); tail = (tail + x).slice(-4000) }); c.stderr.on('data', x => process.stderr.write(x)); c.on('close', res); c.on('error', () => res(1)) });
      const r = result(j, code, t0, (tail.split(/\r?\n/).filter(l => /^(Render refused|Not started|Gave up|Try \d)/.test(l)).pop() || '').slice(0, 300)); set(id, { ...r, took: +((Date.now() - t0) / 60000).toFixed(2) }); console.log(r.state === 'done' ? `--- ${j.name}: done` : `--- ${j.name}: FAILED, ${r.why}. Going on with the next one.`);
    }
    const E = jobs().filter(j => W.some(w => w.id === j.id)), bad = E.filter(j => j.state === 'failed'), late = jobs().filter(j => j.state === 'waiting');
    console.log(`\n${E.length - bad.length} of ${E.length} done.${bad.length ? ' Failed: ' + bad.map(j => `${j.id}. ${j.name} (${j.why})`).join('; ') + '. Fix it, then queue.mjs again <n>.' : ''}${late.length ? ` ${late.length} added since: run the list again.` : ''}`); return bad.length ? 2 : 0;
  } finally { free() }
}
const line = j => `  ${j.id}. ${j.name} [${path.basename(j.project)}] ${j.state}${j.state === 'done' ? ` in ${long(j.took || 0)}` : `, about ${long(j.minutes)}`}${j.why ? ': ' + j.why : ''}`;

// ---- a rented machine: a plan on paper, never an action
const PLAN = 'render-cloud.md', PAID = ['--tool', 'rented machine', '--shot', 'renders']; // what spend.mjs knows it by
function cloud(d, o) {
  const f = path.join(d, PLAN), t = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '', get = k => ((t.match(new RegExp(`^${k}:[ \\t]*(.*)$`, 'mi')) || [])[1] || '').trim(), num = k => parseFloat(get(k).replace(/,/g, ''));
  if (o.check) {
    const bad = [], price = num('Price per hour'), hours = num('Rented hours'), setup = num('Of them for setting up'), total = num('Total'), unit = get('Total').split(/\s+/)[1] || ''; if (!t) bad.push(`no ${PLAN} yet: queue.mjs cloud <project>`);
    else { const now = sum(ofProject(d).filter(j => j.state !== 'done')), was = num('On this PC, minutes');
      if (!(price > 0)) bad.push('no price per hour'); if (!/^https?:\/\/\S+/.test(get('Price from'))) bad.push('no page the price was read on'); if (!(num('Speed') > 0) || /guess/i.test(get('Speed'))) bad.push('the speed is a guess: time ten frames here and there first');
      if (price > 0 && !(Math.abs(price * hours - total) < 0.011)) bad.push(`the total does not add up: ${price} x ${hours} = ${(price * hours).toFixed(2)}, the plan says ${total}`); if (!(hours > setup)) bad.push('the hours do not cover the setting up and the render'); if (now !== was) bad.push(`the render list changed (${now} minutes now, ${was} in the plan): write the plan again`);
      if (total > 0) { const s = spawnSync(process.execPath, [path.join(here, 'spend.mjs'), d, '--check', String(total), '--unit', unit, ...PAID], { encoding: 'utf8' }); if (s.status) bad.push((s.stdout + s.stderr).trim().split('\n').slice(0, 2).join('\n  ')) } }
    console.log(bad.length ? 'Not ready:\n- ' + bad.join('\n- ') : `Priced, inside the cap and signed: ${total} ${unit}. The maker rents and signs in themselves; log it with spend.mjs --add ${total} --unit ${unit} --tool "rented machine" --shot renders.`); return bad.length ? 2 : 0;
  }
  const W = ofProject(d).filter(j => j.state !== 'done'), m = sum(W); if (!W.length) { console.log('No renders of this project wait on the list, so there is nothing to rent a machine for.'); return 2 }
  const n = (k, v) => { if (o[k] === undefined) return v; const x = +o[k]; if (o[k] === true || !(x > 0)) throw new Error(`--${k} is a number above 0`); return x }, price = n('price', 0), speed = n('speed', 0), setup = n('setup', 30), hrs = +((m / (speed || 1) + setup) / 60).toFixed(2), unit = o.unit && o.unit !== true ? String(o.unit) : 'USD';
  fs.writeFileSync(f, `# A rented machine for the renders: a plan, nothing is rented\n\n## The free way\nThis PC does the same work for nothing in about ${long(m)}, one after the other (queue.mjs run). Fewer samples with a denoiser, or a smaller test size, is quicker still.\n\n## What would be rendered there\n${W.map(j => `- ${j.name}: ${j.minutes} minutes here`).join('\n')}\n\n## The sum\nOn this PC, minutes: ${m}\nSpeed: ${speed || '1 (a guess'}${speed ? ' times this PC' : ': time ten frames here and there)'}\nOf them for setting up: ${+(setup / 60).toFixed(2)} (sending files, installing, a test frame, fetching the frames)\nRented hours: ${hrs}\nPrice per hour: ${price ? price + ' ' + unit : '____'}\nPrice from: ${o.source && o.source !== true ? o.source : '____'}\nTotal: ${price ? (price * hrs).toFixed(2) + ' ' + unit : '____'}\n\n## Before the yes\n- The scene, its textures and any face or voice in them leave this PC: name them to the maker.\n- The machine costs money until it is stopped: who stops it, and when.\n\nThe yes is not written here: cloud <project> --check says what is missing, and reads it from what the maker typed.\n`);
  console.log(`Wrote ${f}: about ${long(m)} here for nothing${price ? `, or ${(price * hrs).toFixed(2)} ${unit} rented (${hrs} hours x ${price})` : '; no price yet'}. Nothing is rented: it needs a price from a real page and the maker's own yes (cloud <project> --check).`); return 0;
}

const main = !!process.argv[1] && (() => { try { return fs.realpathSync(path.resolve(process.argv[1])) === fs.realpathSync(fileURLToPath(import.meta.url)) } catch { return false } })();
if (main) {
  const argv = process.argv.slice(2), cut = argv.indexOf('--'), opts = cut < 0 ? argv : argv.slice(0, cut), cmd = cut < 0 ? [] : argv.slice(cut + 1), o = {}, pos = []; for (let i = 0; i < opts.length; i++) if (opts[i].startsWith('--')) { const k = opts[i].slice(2); o[k] = ['ok', 'card', 'check'].includes(k) || opts[i + 1] === undefined || opts[i + 1].startsWith('--') ? true : opts[++i] } else pos.push(opts[i]);
  const die = m => { console.error(m); process.exit(1) }, proj = d => { if (!d || !fs.existsSync(path.join(d, 'project.json'))) die(`queue: ${d || 'no folder given'} is not a project folder (no project.json in it)`); return real(d) }, val = k => o[k] && o[k] !== true ? String(o[k]) : '';
  const c = pos[0] || 'list';
  if (c === 'test') await selfTest();
  else if (c === 'add') { const d = proj(pos[1]), m = +val('minutes'), done = val('done') ? +val('done') : undefined; if (!cmd.length || !val('out')) die('Use: queue.mjs add <project> --out <folder> --minutes N -- <command>'); if (!(m > 0)) die('--minutes: time a few frames first and say how long the whole job takes (estimate.mjs measures a page)'); if (done !== undefined && !(Number.isInteger(done) && done > 0)) die('--done is the number of files a finished job leaves in its folder');
    const out = path.resolve(val('out')); if (same(out, d) || same(out, path.join(d, 'make'))) die('--out: give the job a folder of its own (make/shot03), so its files can be counted'); // the project folder changes all the time
    const j = add({ project: d, out, minutes: m, done, name: val('name') || path.basename(out), card: !!o.card || onCard(cmd), cmd, cwd: process.cwd() }), w = jobs().filter(x => x.state === 'waiting'); console.log(`On the list as ${j.id}: ${j.name}, about ${long(m)}. ${w.length} wait, about ${long(sum(w))} in all. Start them: queue.mjs run${sum(w) > 30 ? " --ok (after the maker's yes to that time)" : ''}`) }
  else if (c === 'run') process.exitCode = await run(!!o.ok);
  else if (c === 'again' || c === 'drop') { const n = +pos[1], j = jobs().find(x => x.id === n); if (!j) die(`queue: no job ${pos[1] || '(give its number)'} on the list`); if (j.state === 'running' && !left(at('render-queue.run')) && fs.existsSync(at('render-queue.run'))) die('It is running now: let it finish first.'); if (c === 'again') { if (j.state === 'done') die('That one is done.'); const old = full(j.out, j.done); if (old) die('queue: ' + old); set(n, { state: 'waiting', why: null }) } else change(L => { L.splice(L.findIndex(x => x.id === n), 1) }); console.log(c === 'again' ? `${j.name} waits again.` : `${j.name} is off the list. Its files stay.`) }
  else if (c === 'cloud') process.exitCode = cloud(proj(pos[1]), o);
  else if (c === 'list' || fs.existsSync(c)) { const d = c === 'list' ? pos[1] : c, L = d ? ofProject(proj(d)) : jobs(), w = L.filter(j => j.state === 'waiting'), k = J(at('render.lock')); if (k && !left(at('render.lock'))) console.log(`Rendering now: ${k.what}`); console.log(L.length ? L.map(line).join('\n') : 'The render list is empty.'); if (w.length) console.log(`${w.length} wait, about ${long(sum(w))} on this PC.${sum(w) > 480 ? ' Over a working day: show the maker the free ways to shorten it, and queue.mjs cloud <project> writes what a rented machine would cost (a plan only).' : ''}`) }
  else die(`queue: no command "${c}". Commands: add, run, list, again, drop, cloud, test`);
}

async function selfTest() {
  const T = fs.mkdtempSync(path.join(os.tmpdir(), 'queue test ')), bad = [], ok = (c, t) => { if (!c) bad.push(t) }, keep = process.env.ODYSSEUS_BRAIN; process.env.ODYSSEUS_BRAIN = path.join(T, 'brain'); delete process.env.ODYSSEUS_TURN;
  const none = async () => [], q = { log: () => { }, poll: 30, outside: none };
  try {
    ok(onCard(['C:\\Program Files\\Blender Foundation\\Blender 5.3\\blender.exe', '-b', 'a.blend']) && onCard(['blender -b x']) && onCard(['/opt/UnrealEditor-Cmd', 'x']) && !onCard(['node', 'render.mjs', 'film.html']) && !onCard(['ffmpeg', '-i', 'a.mp4']), 'which jobs use the card');
    const a = await takeTurn('first', q); let got = false; process.env.ODYSSEUS_TURN = ''; const p = takeTurn('second', q).then(f => { got = true; return f }); await nap(200); ok(!got, 'a second render waits while the first runs'); a(); const b = await p; ok(got, 'it starts when the first ends');
    ok((await takeTurn('inside', q)) && J(at('render.lock')).what === 'second', 'a job inside the one that has the turn does not wait for itself'); b(); ok(!fs.existsSync(at('render.lock')), 'the turn is given back');
    fs.writeFileSync(at('render.lock'), JSON.stringify({ pid: 999999999, what: 'gone' })); (await takeTurn('after a crash', q))(); ok(true, 'a turn left by a program that is gone is taken over');
    { let n = 0, said = []; const f = await takeTurn('beside a hand-started one', { ...q, log: t => said.push(t), outside: async () => n++ < 2 ? [{ pid: 42, name: 'Blender' }] : [] }); f(); ok(n === 3 && said.length === 1 && /Blender 42/.test(said[0]), 'it waits for a render started outside the queue, and says so once') }
    const out = path.join(T, 'o'); fs.mkdirSync(out); const j = { out, done: 2 }; ok(result({ out }, 0, Date.now()).state === 'failed', 'a job that ends well and makes nothing has failed'); fs.writeFileSync(path.join(out, 'a.png'), 'x'); ok(result(j, 0, 0).state === 'failed' && result({ out }, 0, Date.now()).state === 'done', 'too few files is a failure'); fs.writeFileSync(path.join(out, 'b.png'), ''); ok(/empty/.test(result(j, 0, 0).why), 'an empty file is a failure');
    { const o5 = path.join(T, 'begun'); fs.mkdirSync(o5); fs.writeFileSync(path.join(o5, 'f0.png'), 'x'); fs.writeFileSync(path.join(o5, 'f1.png'), ''); ok(/1 empty file .*f1\.png.*Move them away/.test(full(o5, 2) || ''), 'an empty frame left by a stopped render is named'); fs.renameSync(path.join(o5, 'f1.png'), path.join(o5, 'f1.png.empty')); ok(full(o5, 2) === null, 'once it is moved the half-finished folder may carry on'); fs.writeFileSync(path.join(o5, 'f1.png'), 'x'); ok(result({ out: o5, done: 2 }, 0, 0).state === 'done', 'a set-aside empty frame does not fail the finished job'); }
    { const o3 = path.join(T, 'old'), old = n => { fs.mkdirSync(o3, { recursive: true }); for (let i = 0; i < 3; i++) { const f = path.join(o3, `f${i}.png`); fs.rmSync(f, { force: true }); if (i < n) { fs.writeFileSync(f, 'old'); fs.utimesSync(f, 1e9, 1e9) } } }, put = () => add({ project: real(T), out: o3, minutes: 1, done: 3, name: 'old', cmd: ['x'], cwd: T });
      old(3); ok(result({ out: o3, done: 3 }, 0, Date.now()).state === 'failed', 'three old frames and nothing new is a failure with --done too'); let e = ''; try { put() } catch (x) { e = x.message } ok(/already holds 3/.test(e) && !jobs().length, 'a folder that is already full is refused');
      old(2); ok(put().id === 1, 'a half-finished folder is taken'); change(L => { L.length = 0 }); fs.writeFileSync(path.join(o3, 'f2.png'), 'new'); ok(result({ out: o3, done: 3 }, 0, Date.now()).state === 'done', 'and carrying it on is done') }
    const mk = n => add({ project: real(T), out: path.join(T, n), minutes: 10, name: n, cmd: ['x'], cwd: T }); mk('s1'); mk('s2'); let e = ''; try { mk('s1') } catch (x) { e = x.message } ok(/already has a job/.test(e) && ofProject(T).length === 2 && /2 render\(s\) still on the list, about 20 minutes/.test(openLine(T)), 'one job a folder, and the project sees what waits');
    ok(Array.isArray(background()), 'the programs on this PC can be listed');
  } finally { if (keep === undefined) delete process.env.ODYSSEUS_BRAIN; else process.env.ODYSSEUS_BRAIN = keep; fs.rmSync(T, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) }
  if (bad.length) { console.log('queue self-test: FAILED\n' + bad.join('\n')); process.exit(2) } console.log('queue self-test: ok');
}
