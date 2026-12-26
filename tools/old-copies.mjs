// node tools/old-copies.mjs : no check runs from an old installed copy.
// A made-up home holds several installed versions side by side, as the plugin manager leaves them (3.9.1, 3.97.0, 3.120.0, 3.135.0),
// and one small project goes down the normal road from each. A check from an old copy stops with the right path, reading goes on,
// every printed next step names the current copy, a project kept on an old version on purpose keeps its rule, and a git folder is left alone.
// Prints ok/FAIL lines; exits 1 on any FAIL.
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoSkill = fileURLToPath(new URL('../plugin/skills/odysseus', import.meta.url)), repoHooks = fileURLToPath(new URL('../plugin/hooks', import.meta.url));
const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'old copies '))), home = path.join(tmp, 'home of maker'), root = path.join(home, '.claude', 'plugins', 'cache', 'odysseus', 'odysseus'), brain = path.join(tmp, 'brain');
const OLD = '3.97.0', MID = '3.120.0', NOW = '3.135.0', f = p => p.replace(/\\/g, '/'), S = (v, n) => path.join(root, v, 'skills', 'odysseus', 'scripts', n);
const SQLITE = (([a, b]) => a > 22 || (a === 22 && b >= 5))(process.versions.node.split('.').map(Number)); // the brain, megamind and toolbox need Node 22.5; an older one says so in plain words, which the harness checks by itself
let bad = 0; const T = (name, pass, got = '') => { if (!pass) bad++; console.log((pass ? 'ok   ' : 'FAIL ') + name + (pass ? '' : '\n       got: ' + String(got).trim().slice(0, 700))); };
const away = path.join(tmp, 'elsewhere'); fs.mkdirSync(away);
const env = { ...process.env, HOME: home, USERPROFILE: home, ODYSSEUS_BRAIN: brain }; for (const k of ['ODYSSEUS_OLD_SAID', 'CLAUDE_PLUGIN_ROOT']) delete env[k];
const run = (file, args = [], o = {}) => { const q = spawnSync(process.execPath, [file, ...args], { encoding: 'utf8', cwd: away, env, timeout: 120000, ...o }); return { s: q.status, out: q.stdout || '', err: q.stderr || '', all: (q.stdout || '') + (q.stderr || '') }; };
const put = (dir, v) => { fs.cpSync(repoSkill, path.join(dir, 'skills', 'odysseus'), { recursive: true, filter: s => !/[\\/](vendor|examples|node_modules)$/.test(s) }); fs.cpSync(repoHooks, path.join(dir, 'hooks'), { recursive: true }); fs.writeFileSync(path.join(dir, 'skills', 'odysseus', 'VERSION'), v + '\n'); };
const print = d => { const h = crypto.createHash('sha1'); (function w(x) { for (const e of fs.readdirSync(x, { withFileTypes: true }).sort((a, b) => a.name < b.name ? -1 : 1)) { const p = path.join(x, e.name); h.update(p); if (e.isDirectory()) w(p); else h.update(fs.readFileSync(p)).update(String(fs.statSync(p).mtimeMs)); } })(d); return h.digest('hex'); };

try {
  for (const v of [OLD, MID, NOW]) put(path.join(root, v), v);
  for (const v of ['3.9.1', '3.98.2']) { fs.mkdirSync(path.dirname(S(v, 'x')), { recursive: true }); fs.writeFileSync(path.join(root, v, 'skills', 'odysseus', 'VERSION'), v); }
  for (const v of ['3.140.0', 'temp_git_1', '4.0.0-beta']) fs.mkdirSync(path.join(root, v), { recursive: true }); // a download that never finished, and names that are no version
  const film = path.join(tmp, 'film.mp4'); fs.writeFileSync(film, 'not a film');
  const made = run(S(NOW, 'project.mjs'), ['new', 'Night bus', '--in', tmp]), proj = (made.out.match(/^Made (.+)$/m) || [])[1];
  T('the current copy makes a project and says nothing about copies', made.s === 0 && proj && !/old copy/i.test(made.all), made.all);
  // a project from before pins existed, so the pin rule does not answer first
  const pj = path.join(proj, 'project.json'), P = JSON.parse(fs.readFileSync(pj, 'utf8')), save = pin => fs.writeFileSync(pj, JSON.stringify({ ...P, pin }, null, 2)); save();

  // ---- 2. an old copy says so; a check stops, reading goes on
  const stops = (r, n, v = OLD) => r.s === 2 && r.all.trim().split('\n').length === 1 && r.all.includes('Odysseus ' + v) && r.all.includes(NOW) && r.all.includes(`node "${f(S(NOW, n))}"`) && /did not run/.test(r.all);
  for (const [n, ...a] of [['soundcheck.mjs', film], ['picturecheck.mjs', film], ['qc.mjs', film], ['framegate.mjs', 'handover', film], ['captions.mjs', '--check', film], ['rights.mjs', '--check', film], ['pace.mjs', film], ['motioncheck.mjs', film], ['watchdog.mjs', 'verdict', 'script', proj, '--approve'], ['light.mjs', proj], ['agents.mjs', 'go', proj], ['agents.mjs', 'gate', 'script', proj], ['project.mjs', 'done', 'script', proj]]) { const r = run(S(OLD, n), a); T(`stop: ${n} ${/^[-\w]+$/.test(a[0]) ? a[0] : ''} from ${OLD} stops in one plain line with the current path`, stops(r, n), r.s + ' ' + r.all); }
  T('stop: 3.120.0 is older than 3.135.0 too', stops(run(S(MID, 'qc.mjs'), [film]), 'qc.mjs', MID));
  T('stop: nothing was written by a stopped command', !JSON.parse(fs.readFileSync(pj, 'utf8')).done.script);
  { const r = run(S(NOW, 'qc.mjs'), [film]); T('good: the same check from the current copy runs and says nothing about copies', !/old copy|did not run/i.test(r.all), r.all); }
  { const r = run(S(OLD, 'project.mjs'), ['status', proj]), note = r.err.trim().split('\n').filter(l => /^Old copy/.test(l)); T('read: project.mjs status from an old copy still reads, with one line on top', r.s === 0 && /Script/.test(r.out) && note.length === 1 && note[0].includes(f(S(NOW, 'project.mjs'))), r.all); }
  { const r = run(S(OLD, 'project.mjs'), ['next', proj]); T('read: project.mjs next from an old copy names the current copy in the next command, never the old one', r.s === 0 && r.out.includes(f(root) + '/' + NOW) && !r.out.includes('/' + OLD + '/'), r.all); }
  { const r = run(S(OLD, 'project.mjs'), ['status', proj, '--json']); let j = null; try { j = JSON.parse(r.out); } catch { } T('read: what another program reads (status --json) is still clean JSON', !!j, r.all); }
  { const r = run(S(OLD, 'agents.mjs'), ['list']); T('read: agents.mjs list still reads and names the current copy', r.s === 0 && r.out.includes('/' + NOW + '/') && !r.out.includes('/' + OLD + '/'), r.all.slice(-500)); }
  for (const [n, a] of [['find.mjs', ['stick']], ['brain.mjs', ['status']], ['doctor.mjs', []], ['wake.mjs', [proj]]].filter(([n]) => SQLITE || n !== 'brain.mjs')) { const r = run(S(OLD, n), a); T(`read: ${n} still works from an old copy`, r.s === 0 && (r.err.match(/^Old copy/gm) || []).length === 1, r.s + ' ' + r.all.slice(0, 500)); }
  { const r = run(S(OLD, 'humanize.mjs'), ['test']); T('read: a self-test is not a film check and still runs', r.s === 0 && /ok/.test(r.all), r.all); }

  // ---- a project kept on an old version on purpose keeps its rule
  { save({ skill: MID, on: 'x', log: [{ on: 'x', did: '3.135.0 -> ' + MID, because: 'the maker: finish this film on the version it began with' }] });
    const r = run(S(MID, 'project.mjs'), ['done', 'publish', proj]); T('pin: a project pinned to 3.120.0 on purpose may be worked on by 3.120.0, and is told so', r.s === 0 && /kept on Odysseus 3\.120\.0/.test(r.err), r.s + ' ' + r.all);
    const n = run(S(MID, 'project.mjs'), ['next', proj]); T('pin: its next command stays with the copy it is pinned to', n.s === 0 && n.out.includes('/' + MID + '/') && !n.out.includes('/' + NOW + '/'), n.all);
    const q = run(S(MID, 'qc.mjs'), [film], { cwd: proj }); T('pin: a check on it runs from 3.120.0 (the project is found from the folder)', !/did not run/.test(q.all), q.all);
    const o = run(S(OLD, 'agents.mjs'), ['go', proj]); T('pin: 3.97.0 is older than its pin and still refused', o.s === 2, o.all); }
  { save({ skill: MID, on: 'x' }); const r = run(S(MID, 'agents.mjs'), ['go', proj]); T('pin: the pin every new project gets by itself is not a choice: an old copy still stops', stops(r, 'agents.mjs', MID), r.all); }
  { save({ skill: MID, on: 'x' }); const a = run(S(MID, 'project.mjs'), ['pin', proj, '--to', MID]), b = run(S(MID, 'agents.mjs'), ['go', proj]); T('pin: pinning again without the maker\'s words opens nothing', stops(b, 'agents.mjs', MID), a.all + b.all);
    const c = run(S(MID, 'project.mjs'), ['pin', proj, '--to', MID, '--because', 'the maker said stay on this one']), d = run(S(MID, 'project.mjs'), ['done', 'publish', proj]); T('pin: with the maker\'s words, project.mjs pin keeps the project on 3.120.0', c.s === 0 && d.s === 0, c.all + d.all); }
  save();

  // ---- a developer is never bothered
  { const dev = path.join(tmp, 'dev', 'odysseus'); put(path.join(dev, 'plugin'), OLD); fs.mkdirSync(path.join(dev, '.git'));
    const r = run(path.join(dev, 'plugin', 'skills', 'odysseus', 'scripts', 'qc.mjs'), [film]), s = run(path.join(dev, 'plugin', 'skills', 'odysseus', 'scripts', 'project.mjs'), ['next', proj]);
    T('dev: a git folder at 3.97.0 is never stopped or told anything, and prints its own paths', !/old copy|did not run/i.test(r.all + s.all) && s.out.includes(f(path.join(dev, 'plugin'))) && !s.out.includes(f(root)), r.all + s.all); }

  { const g = path.join(root, OLD, '.git'); fs.mkdirSync(g); const r = run(S(OLD, 'qc.mjs'), [film]); T('dev: a git clone kept inside the versions folder is left alone too', !/old copy|did not run/i.test(r.all), r.all); fs.rmdirSync(g); }

  // ---- 1. what is remembered finds the current copy
  { const r = run(S(OLD, 'recap.mjs'), [proj]); T('recap: a chat opened on an old copy is given the current agents.mjs', r.out.includes(`node "${f(S(NOW, 'agents.mjs'))}"`) && !r.out.includes('/' + OLD + '/'), r.all); }
  { const h = JSON.parse(fs.readFileSync(path.join(root, OLD, 'hooks', 'hooks.json'), 'utf8')), cmds = Object.values(h.hooks).flat().flatMap(e => e.hooks.map(x => x.command)); fs.writeFileSync(S(NOW, 'recap.mjs'), fs.readFileSync(S(NOW, 'recap.mjs'), 'utf8').replace('Odysseus project "', 'FROM THE CURRENT COPY "'));
    const c = cmds.find(x => /recap/.test(x)).replace(/\$\{CLAUDE_PLUGIN_ROOT\}/g, f(path.join(root, OLD))), q = spawnSync(c, { shell: true, encoding: 'utf8', env, cwd: tmp, input: JSON.stringify({ cwd: proj }) }); // portable-ok: a hook is run by the host through a shell
    T('hooks: a hook of an old copy runs the current copy\'s script, with no noise', q.status === 0 && /FROM THE CURRENT COPY/.test(q.stdout) && !q.stderr, q.stdout + q.stderr);
    const g = cmds.find(x => /toolguard/.test(x)).replace(/\$\{CLAUDE_PLUGIN_ROOT\}/g, f(path.join(root, OLD))), ask = () => spawnSync(g, { shell: true, encoding: 'utf8', env, cwd: tmp, input: JSON.stringify({ tool_name: 'Bash', tool_input: { command: 'rm -rf ' + f(proj) }, cwd: proj }) }); // portable-ok: as above
    T('hooks: the guard still guards through the hand-over', /"ask"|"deny"/.test(ask().stdout), JSON.stringify(ask().stdout + ask().stderr));
    const tg = S(NOW, 'toolguard.mjs'), was = fs.readFileSync(tg, 'utf8'); fs.writeFileSync(tg, 'import "./gone.mjs";\n' + was); T('hooks: when the newer copy is broken, the guard of the old one answers instead of nobody', /"ask"|"deny"/.test(ask().stdout), JSON.stringify(ask().stdout + ask().stderr)); fs.writeFileSync(tg, was); }
  { const r = run(S(OLD, 'hud.mjs'), ['setup']), line = (r.out.match(/"command": "(node .*)"(?:, "refreshInterval": \d+)? \}/) || [])[1]; T('status line: the line for the maker\'s settings holds no version folder', r.s === 0 && line && !/\d+\.\d+\.\d+/.test(line), r.all);
    const m = line && JSON.parse('"' + line + '"').match(/^node "([^"]+)" (\S+)$/), h = m && run(m[1], [m[2]], { input: JSON.stringify({ cwd: proj }) }); T('status line: that line runs and shows the project', h && h.s === 0 && /Odysseus \| Night bus/.test(h.out), h && h.all);
    fs.renameSync(path.join(root, OLD), path.join(tmp, 'gone')); const k = m && run(m[1], [m[2]], { input: '{}' }); T('status line: it still runs when the copy that printed it is gone', k && k.s === 0 && /^Odysseus/.test(k.out), k && k.all); fs.renameSync(path.join(tmp, 'gone'), path.join(root, OLD)); }
  { const r = run(S(NOW, 'loops.mjs'), ['schedule', proj]); T('schedule: the lines for a scheduler hold no version folder', r.s === 0 && /schtasks/.test(r.out) && !r.out.includes(NOW), r.all); }
  { const card = path.join(proj, 'card.md'); fs.writeFileSync(card, `# Card\n\n- **Next step:** node "${f(S(OLD, 'agents.mjs'))}" go .\n- **Lease:** -\n`); const r = run(S(NOW, 'guard.mjs'), ['card', proj]); T('card: a saved card that names an old copy is read back with the current one', r.out.includes('/' + NOW + '/') && !r.out.includes('/' + OLD + '/'), r.all); fs.rmSync(card); }
  { const d = path.join(tmp, 'recipe'), log = path.join(d, 'out.txt'); fs.mkdirSync(d); fs.writeFileSync(path.join(d, 'in.txt'), 'x'); fs.writeFileSync(path.join(d, 'say.mjs'), 'import fs from "node:fs"; fs.writeFileSync("out.txt", process.argv[2]);');
    fs.writeFileSync(path.join(d, 'rebuild.json'), JSON.stringify({ goals: ['a'], products: { a: { cmd: `node say.mjs "${f(S(OLD, 'mix.mjs'))}"`, inputs: ['in.txt'], output: 'out.txt' } } }));
    const r = run(S(NOW, 'rebuild.mjs'), ['run', path.join(d, 'rebuild.json')]); T('recipe: a rebuild recipe that names an old copy runs the current one', r.s === 0 && fs.existsSync(log) && fs.readFileSync(log, 'utf8') === f(S(NOW, 'mix.mjs')), r.all); }
  { const pg = path.join(tmp, 'pages', 'film.html'); fs.mkdirSync(path.dirname(pg)); fs.writeFileSync(pg, `<script type="importmap">{"imports":{"three":"file://${f(path.join(root, OLD))}/skills/odysseus/vendor/three.js"}}</script>`); const r = run(S(NOW, 'render.mjs'), [pg, path.join(tmp, 'pages', 'film.mp4')], { timeout: 20000 }); T('film page: a saved page that loads parts from an old copy is said before it renders', /loads parts from an older copy/.test(r.err) && r.err.includes('skillpin.mjs" old'), r.all); }
  if (SQLITE) { fs.writeFileSync(path.join(root, OLD, 'skills', 'odysseus', 'SKILL.md'), '---\nname: odysseus\ndescription: old\n---\n'); const r = run(S(NOW, 'toolbox.mjs'), ['refresh']), b = fs.readdirSync(brain).filter(x => /sqlite/.test(x)).map(x => fs.readFileSync(path.join(brain, x), 'latin1')).join(''), has = v => b.includes(path.join('odysseus', v, 'skills')); T('toolbox: the list of installed skills keeps the current copy only', r.s === 0 && has(NOW) && !has(OLD) && !has(MID), r.all.slice(0, 300) + has(NOW) + has(OLD) + has(MID)); }

  // ---- 4. what can refuse is found by what it does (its code can end with exit 2), not by a list (a file that never reads a command line or exits has no command to stop); what only reads is answered by the current copy
  { const lines = n => fs.readFileSync(S(OLD, n), 'utf8').split('\n').filter(l => !/^\s*\/\//.test(l)).join('\n'), two = /exit(Code ?= ?|\()[^;\n]*\b2\b|\breturn 2 ?[;}]|[)'"`], 2\) ?[;}]|\b(code|exit): [^,;{}\n]*\b2 ?\}/;
    const can = fs.readdirSync(path.dirname(S(OLD, 'x'))).filter(n => /\.mjs$/.test(n) && n !== 'skillpin.mjs' && /process\.(argv|exit)/.test(lines(n)) && two.test(lines(n))), ran = can.filter(n => { const r = run(S(OLD, n), ['film.mp4']); return !stops(r, n); });
    T(`stop: every script whose code can refuse (${can.length} found by their exit 2) stops from ${OLD}`, can.length > 120 && !ran.length, ran.join(' ')); }
  { const sc = path.join(tmp, 'say.txt'), fm = path.join(tmp, 'sheet.md'); fs.writeFileSync(sc, 'HEAR: A quiet morning.\n'); fs.writeFileSync(fm, '# Fact sheet\n');
    for (const [n, ...a] of [['facts.mjs', '--before-voice', sc, '--facts', fm], ['facts.mjs', '--script', sc, '--facts', fm], ['facts.mjs', '--fresh', fm], ['agents.mjs', 'tree', 'costume', proj], ['fit.mjs', 'ghosts', film], ['presenter.mjs', 'make', film], ['dub.mjs', 'check', proj], ['greenlight.mjs', 'pilot', proj], ['shotplan.mjs', 'plan', proj], ['mix.mjs', '--voice', film]]) { const r = run(S(OLD, n), a); T(`stop: ${n} ${a[0]} from ${OLD} stops`, stops(r, n), r.s + ' ' + r.all); }
    const g = run(S(NOW, 'facts.mjs'), ['--before-voice', sc, '--facts', fm]); T('good: the same gate from the current copy passes a script that claims nothing', g.s === 0 && /^Facts:/.test(g.out) && !g.err, g.all); }
  // finished work reads as finished from an old copy: every answer is the one the current copy gives
  { const row = (c, a, b) => `| ${c} | ${a} | ${b} | primary | read |\n`; fs.writeFileSync(path.join(proj, 'facts.md'), '# Fact sheet\n\n| Claim | Source 1 | Source 2 | Kind | Note |\n|---|---|---|---|---|\n' + row('The night bus ran until 1984', 'https://www.nationalarchives.gov.uk/bus', 'Smith, Night Buses, 1990') + row('The route was 21 miles long', 'https://www.loc.gov/item/1', 'Jones, City Routes, 1988'));
    fs.writeFileSync(path.join(proj, 'rights.md'), '# Rights\n\n| Asset | Kind | Source | Licence | Proof | Credit |\n|---|---|---|---|---|---|\n| board/one.png | image | drawn by the maker | the maker\'s own | - | - |\n');
    const plain = t => t.replace('FROM THE CURRENT COPY', 'Odysseus project').replace(/(== Programs left running[^\n]*\n)[\s\S]*?(?=\n== )/, '$1'); // what else runs on this computer changes from one second to the next
    const from = (v, n, ...a) => run(S(v, n), a), same = (n, ...a) => { const o = from(OLD, n, ...a), c = from(NOW, n, ...a); return { ok: o.s === c.s && plain(o.out) === plain(c.out) && /^Old copy/.test(o.err), o, c }; };
    const st = from(NOW, 'project.mjs', 'status', proj); T('good: Research is finished, seen from the current copy', /done\s+Research|Research\s+done|\[x\][^\n]*Research|Research[^\n]*done/i.test(st.out) && !/Research[^\n]*claims need sources/.test(st.out), st.all);
    from(NOW, 'wake.mjs', proj); // its once-a-day skills list is out of the way, whatever is installed on this computer
    for (const [n, ...a] of [['project.mjs', 'status', proj], ['project.mjs', 'next', proj], ['project.mjs', 'status', proj, '--json'], ['recap.mjs', proj], ['project.mjs', 'road', proj], ['light.mjs', 'status', proj], ['loops.mjs', 'due', proj], ['wake.mjs', proj]]) { const r = same(n, ...a); T(`read: ${n} ${/^[-\w]+$/.test(a[0]) ? a[0] : ''} from ${OLD} says what the current copy says, with one line on top`, r.ok, r.o.s + ' ' + r.o.all.slice(0, 340) + '\n--- current: ' + r.c.all.slice(0, 340)); }
    // the rules moved on since: a stage the old copy cannot judge is still judged by the current one
    const pf = S(OLD, 'project.mjs'), was = fs.readFileSync(pf, 'utf8'); fs.writeFileSync(pf, was.replace("if (!exists(d, 'facts.md')) return ['todo'];", "return ['todo'];")); const r = same('project.mjs', 'status', proj); T('read: status is right even where the old copy\'s own rules differ', was !== fs.readFileSync(pf, 'utf8') && r.ok, r.o.all.slice(0, 600)); fs.writeFileSync(pf, was);
    save({ skill: MID, on: 'x', log: [{ on: 'x', did: '3.135.0 -> ' + MID, because: 'the maker: finish this film on the version it began with' }] }); const k = from(MID, 'project.mjs', 'status', proj), kc = from(NOW, 'project.mjs', 'status', proj), body = t => t.split('\n').filter(l => /Research|Rights/.test(l)).join('\n').replaceAll(MID, NOW); T('pin: status from the version a project is kept on shows its finished stages as finished', k.s === 0 && /kept on Odysseus/.test(k.err) && body(k.out) === body(kc.out), k.all.slice(0, 700)); save(); }
  { const w = [['agents.mjs', 'list'], ['megamind.mjs', 'status'], ['brain.mjs', 'recall', 'bus'], ['captions.mjs', '--styles'], ['export.mjs', '--specs'], ['script.mjs', '--list'], ['humanize.mjs', 'list'], ['project.mjs', 'questions']].filter(([n]) => SQLITE || !/^(megamind|brain)\.mjs$/.test(n)); for (const [n, ...a] of w) { const o = run(S(OLD, n), a), c = run(S(NOW, n), a); T(`good: ${n} ${a[0]} only reads, so it still answers from an old copy`, o.s === c.s && !/^REFUSED: .*did not run/m.test(o.all) && o.out.length > 20, o.s + ' ' + c.s + ' ' + o.all.slice(0, 400)); } }
  { const r = run(S(OLD, 'grade.mjs'), []), c = run(S(NOW, 'grade.mjs'), []); T('good: a script that makes and never refuses is not stopped', r.s === c.s && !/did not run/.test(r.all), r.all.slice(0, 400)); }
  // the limit, said where a reader meets it: a copy released before this change holds none of it
  { const d = path.join(tmp, 'before', 'plugins', 'cache', 'odysseus', 'odysseus'), q = path.join(d, OLD, 'skills', 'odysseus', 'scripts'); fs.cpSync(path.dirname(S(OLD, 'x')), q, { recursive: true }); fs.copyFileSync(path.join(repoSkill, 'package.json'), path.join(q, '..', 'package.json')); // without it Node 18 cannot tell that the .js files are modules
    fs.mkdirSync(path.join(d, NOW, 'skills', 'odysseus', 'scripts'), { recursive: true }); const sp = path.join(q, 'skillpin.mjs'); fs.writeFileSync(sp, fs.readFileSync(sp, 'utf8').replace(/^const STALE = .*$/m, 'const STALE = false;'));
    const r = run(path.join(q, 'qc.mjs'), [film]), guide = fs.readFileSync(path.join(repoSkill, 'guides', 'faults.md'), 'utf8'), said = guide.split('\n').find(l => /old installed copy/.test(l)) || ''; T('limit: a copy released before this change does not stop, and the guide says so', r.out.length > 20 && !/did not run/.test(r.all) && /released before/.test(said) && /cannot stop (itself|themselves)/.test(said), r.all.slice(0, 200) + '\n' + said); }

  // ---- 3. the list: reads only, the exact replacement for each
  { const d = path.join(tmp, 'settings'), old = S(OLD, 'hud.mjs'), win = 'C:\\Users\\Ann Lee\\.claude\\plugins\\cache\\odysseus\\odysseus\\3.97.0\\skills\\odysseus\\scripts\\qc.mjs';
    fs.mkdirSync(path.join(d, '.git', 'hooks'), { recursive: true }); fs.writeFileSync(path.join(d, 'settings.json'), JSON.stringify({ statusLine: { command: `node "${f(old)}"` } }, null, 1)); fs.writeFileSync(path.join(d, '.git', 'hooks', 'pre-commit'), `#!/bin/sh\nnode ~/.claude/plugins/cache/odysseus/odysseus/3.97.0/skills/odysseus/scripts/rights.mjs --check rights.md\n`);
    fs.writeFileSync(path.join(d, 'win.json'), JSON.stringify({ hook: 'node "' + win + '"', two: 'node "' + f(S(MID, 'gone-script.mjs')) + '"' })); fs.writeFileSync(path.join(d, 'fine.json'), JSON.stringify({ a: f(S(NOW, 'hud.mjs')), b: 'odysseus 3.97.0 was good' }));
    const before = print(d), all = print(root), r = run(S(NOW, 'skillpin.mjs'), ['old', d]);
    T('list: the status line, with its file, line and exact replacement', r.s === 0 && r.out.includes(path.join(d, 'settings.json') + ':3') && r.out.includes('old: ' + f(old)) && r.out.includes('new: ' + f(S(NOW, 'hud.mjs'))), r.all);
    T('list: a git hook with a ~ path', r.out.includes('new: ~/.claude/plugins/cache/odysseus/odysseus/3.135.0/skills/odysseus/scripts/rights.mjs'), r.all);
    T('list: a Windows path in JSON is replaced as it is written there, back slashes and spaces kept', r.out.includes('new: ' + win.replace(OLD, NOW).replace(/\\/g, '\\\\')), r.all);
    T('list: a script the current copy no longer has is said', /gone-script\.mjs.*\n?.*not in 3\.135\.0/.test(r.out), r.all);
    T('list: what is current, or only talks about a version, is left out', !/fine\.json/.test(r.out) && /4 old paths in 3 files/.test(r.out), r.all);
    T('list: nothing was changed, in the folder or in any installed copy', print(d) === before && print(root) === all);
    const c = path.join(tmp, 'clean'); fs.mkdirSync(c); fs.writeFileSync(path.join(c, 'a.json'), '{}'); const k = run(S(NOW, 'skillpin.mjs'), ['old', c]); T('list: a clean folder says so', k.s === 0 && /No old paths/.test(k.out), k.all);
    const n = run(S(NOW, 'skillpin.mjs'), ['old', path.join(tmp, 'nowhere')]); T('list: a folder that is not there is said, not passed', n.s === 1 && /no folder/i.test(n.all), n.all); }
  { const r = run(S(NOW, 'doctor.mjs')); T('doctor (part of every first look-around) counts the old copies and gives the list command', r.out.includes('skillpin.mjs" old') && /4 older copies/.test(r.out), r.all.slice(-600)); }

  // ---- it costs next to nothing
  { const t = (file, n = 15) => { let m = Infinity; for (let i = 0; i < n; i++) { const a = process.hrtime.bigint(); spawnSync(process.execPath, ['--input-type=module', '-e', `const t = performance.now(); await import(${JSON.stringify(new URL('file:///' + f(file).replace(/^\//, '')).href)}); console.log(performance.now() - t)`], { encoding: 'utf8', env }); const ms = Number(process.hrtime.bigint() - a) / 1e6; m = Math.min(m, ms); } return m; };
    const bare = path.join(tmp, 'bare.mjs'); fs.writeFileSync(bare, "import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';"); const a = t(bare), b = t(S(NOW, 'oops.js')); T('cost: the look at the copies adds under 25 ms to a start', b - a < 25, b - a); console.log(`     a bare start ${a.toFixed(1)} ms, with the look ${b.toFixed(1)} ms`); }
} finally { fs.rmSync(tmp, { recursive: true, force: true }); }
console.log(bad ? `old copies: ${bad} FAILED` : 'old copies: all passed'); process.exit(bad ? 1 : 0);
