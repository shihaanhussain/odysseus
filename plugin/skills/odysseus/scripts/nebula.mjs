#!/usr/bin/env node
// The wrong-nebula 3D tools as Odysseus routes. They feed the pipeline or check it; Blender and three.js stay the pipeline and make
// every final frame (guides/engines.md, "wrong-nebula tools"). Each is run as an installed program, never copied in.
//   node scripts/nebula.mjs check                                   which of the four are installed, and their versions
//   node scripts/nebula.mjs install <tool> [--yes]                  the install steps; --yes runs the npm install where there is one
//   node scripts/nebula.mjs prop <part.sculta> --out part.glb [--step] [--project <folder>]
//        sculta: an exact mechanical part from a short script, a quad preview beside it, and a STEP file with --step
//   node scripts/nebula.mjs clean <in.glb|obj|stl> --out ready.glb [--tris 1500] [--lods 0.5,0.25] [--hulls] [--project <folder>]
//        hullyeah: a scan or AI mesh made watertight, grounded, decimated, with LODs, packed UVs and baked maps, before Blender
//   node scripts/nebula.mjs preview <model.glb> --out still.png [--sheet 4view|turn6] [--project <folder>]
//        jolteon: a quick still or contact sheet on the CPU (no graphics card), with its strict render checks
//   node scripts/nebula.mjs rig <rig.bd> --out walk.glb [--sheet walk.png] [--project <folder>]      (cycle is the same command)
//        bonedry: a quick rig or procedural cycle for a three.js film or a 2D rig, with its 8-frame sheet and collision checks
// Every output gets a build record (provenance.mjs) and, with --project, a row in rights.md naming the tool and its licence.
// ODYSSEUS_NEBULA_<TOOL>=<path> points at a program (a .mjs runs with node), for tests or a build outside PATH.
import './oops.js'; // plain-English errors
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { addRights } from './stock.mjs';

const T = {
  sculta: { licence: 'GPL-3.0-or-later', repo: 'https://github.com/wrong-nebula/sculta', npm: 'sculta-3d', ver: ['--version'], what: 'exact mechanical parts from a short script (GLB, STEP)',
    steps: 'npm install -g sculta-3d   (Node 18+; or the release zip sculta-windows-x86_64.zip from the repository\'s Releases page)' },
  hullyeah: { licence: 'MIT OR Apache-2.0', repo: 'https://github.com/wrong-nebula/hullyeah', npm: 'hullyeah-3d', ver: ['--version'], what: 'mesh clean-up: watertight, grounded, decimated, LODs, UVs, bakes, collision hulls',
    steps: 'npm install -g hullyeah-3d   (Node 18+; or the release zip hullyeah-v0.4.0-windows-x86_64.zip)' },
  jolteon: { licence: 'MIT', repo: 'https://github.com/wrong-nebula/jolteon', ver: ['--help'], what: 'a headless renderer for quick stills and contact sheets on the CPU',
    steps: 'no ready-made download yet: install Rust (rustup.rs), then in a clone of the repository run  cargo build --release --bin jolteon  and put target/release/jolteon on PATH. Never "npm install jolteon": that name is an unrelated package.' },
  bonedry: { licence: 'MIT', repo: 'https://github.com/wrong-nebula/bonedry', ver: ['--version'], what: 'rigging, IK and procedural cycles, 2D and 3D',
    steps: 'download bonedry-windows-x86_64.zip (or the build for your system) from the repository\'s Releases page, unzip it and put bonedry on PATH. The npm name in its README does not exist.' },
};
const argv = process.argv.slice(2), o = {}, pos = [];
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) o[argv[i].slice(2)] = argv[i + 1] === undefined || argv[i + 1].startsWith('--') ? true : argv[++i]; else pos.push(argv[i]);
const [cmd, ...rest] = pos, die = (m, c = 1) => { console.error(m); process.exit(c); };

// where the program is: the override first, then PATH; null when it is not installed
export function find(tool) {
  const env = process.env['ODYSSEUS_NEBULA_' + tool.toUpperCase()];
  if (env) return fs.existsSync(env) ? env : null;
  const r = spawnSync(process.platform === 'win32' ? 'where' : 'which', [tool], { encoding: 'utf8' }), all = r.status === 0 ? r.stdout.split(/\r?\n/).map(s => s.trim()).filter(Boolean) : [];
  // on Windows `where` lists npm's extensionless shell script first: take the .exe, else the .cmd (run without a shell, below)
  return (process.platform === 'win32' ? all.find(l => /\.exe$/i.test(l)) || all.find(l => /\.cmd$/i.test(l)) : all[0]) || null;
}
// an npm .cmd shim is never run through cmd.exe (file names with & | or spaces would break or run commands): its JavaScript
// entry is read from the shim and run with this node, with the arguments passed as they are
const entry = cmd => { const m = /"%(?:~?dp0%?|dp0%)\\?([^"]+?\.(?:c?js|mjs))"/i.exec(fs.readFileSync(cmd, 'utf8')); return m && path.join(path.dirname(cmd), m[1]); };
const exec = (bin, args) => {
  const opt = { encoding: 'utf8', timeout: 30 * 60e3, maxBuffer: 1 << 28 };
  if (/\.(c?js|mjs)$/i.test(bin)) return spawnSync(process.execPath, [bin, ...args], opt);
  if (/\.(cmd|bat)$/i.test(bin)) { const js = entry(bin); if (!js || !fs.existsSync(js)) return { status: null, error: { code: `cannot run ${path.basename(bin)} without a shell; reinstall it, or set ODYSSEUS_NEBULA_<TOOL> to its .exe or .js` } }; return spawnSync(process.execPath, [js, ...args], opt); }
  return spawnSync(bin, args, opt);
};
const version = (tool, bin) => { const r = exec(bin, T[tool].ver); return ((r.stdout || '') + (r.stderr || '')).match(/\d+\.\d+\.\d+/)?.[0] || '?'; };
const need = tool => { const b = find(tool); if (!b) die(`${tool} is not installed (${T[tool].what}). To install, after the maker's yes:\n  ${T[tool].steps}\nOr: node scripts/nebula.mjs install ${tool}. Until then the Blender route does this job (guides/engines.md, "wrong-nebula tools").`); return b; };
// out is the product; extra are the pictures it writes beside it (a preview, a sheet). Old copies go first, so a file left
// from an earlier run never passes for this one, and a failed run leaves nothing a later step could load.
const run = (tool, bin, args, out, from, extra = []) => {
  const files = [out, ...extra], clear = () => files.forEach(f => fs.rmSync(f, { force: true })); clear();
  const r = exec(bin, args), said = ((r.stdout || '') + (r.stderr || '')).trim();
  if (said) console.log(said.split(/\r?\n/).slice(-12).join('\n'));
  // the tools disagree on exit codes: 3 is a failed strict check for sculta and hullyeah, 2 for bonedry, 1 for jolteon
  const strictFail = { sculta: 3, hullyeah: 3, bonedry: 2 }[tool] === r.status || (tool === 'jolteon' && r.status === 1 && /strict\s*=\s*FAIL/i.test(said));
  if (r.status !== 0) { clear(); die(strictFail ? `${tool}: its strict checks failed (above). Fix the cause, never loosen the check.` : `${tool} stopped (exit ${r.status ?? r.error?.code}).`, 2); }
  if (!fs.existsSync(out)) die(`${tool} ran but wrote no ${out}.`, 2);
  const v = version(tool, bin), prov = fileURLToPath(new URL('./provenance.mjs', import.meta.url)), recs = files.filter(f => fs.existsSync(f)).map(f => spawnSync(process.execPath, [prov, 'record', f, '--from', from.filter(Boolean).join(','), '--by', `${tool} ${v} via nebula.mjs`], { encoding: 'utf8' }).status === 0);
  if (o.project && o.project !== true) addRights(String(o.project), path.basename(out), { kind: '3D', page: T[tool].repo, licence: `made with ${tool} ${v} (${T[tool].licence}); the output is the maker's`, title: path.basename(out), source: tool });
  console.log(`${tool} ${v}: ${path.resolve(out)} (${recs.every(Boolean) ? 'build record written' : 'BUILD RECORD FAILED: run provenance.mjs record by hand'}${o.project && o.project !== true ? ', rights.md row added' : ''}). It feeds Blender or three.js; the final frames are rendered there.`);
  return r;
};
const outOf = def => { const f = o.out && o.out !== true ? String(o.out) : def; fs.mkdirSync(path.dirname(path.resolve(f)), { recursive: true }); return f; };
const input = (f, re, what) => { if (!f || !fs.existsSync(f)) die(`Give the ${what}: node scripts/nebula.mjs ${cmd} <${what}> --out <file>`); if (re && !re.test(f)) die(`${f} is not a ${what}.`); return f; };

if (cmd === 'check') {
  for (const [k, t] of Object.entries(T)) { const b = find(k); console.log(b ? `${k}: ${version(k, b)} (${b})` : `${k}: not installed. ${t.what}. Install: ${t.steps}`); }
  process.exit(0);
}
if (cmd === 'install') {
  const t = T[rest[0]]; if (!t) die('node scripts/nebula.mjs install sculta|hullyeah|jolteon|bonedry [--yes]');
  if (find(rest[0])) { console.log(`${rest[0]} is already installed.`); process.exit(0); }
  if (!o.yes || !t.npm) { console.log(`${rest[0]} (${t.licence}): ${t.steps}${t.npm ? '\nWith the maker\'s yes: node scripts/nebula.mjs install ' + rest[0] + ' --yes' : ''}`); process.exit(0); }
  const r = spawnSync('npm', ['install', '-g', t.npm], { stdio: 'inherit', shell: process.platform === 'win32' }); process.exit(r.status ?? 1);
}
if (cmd === 'prop') {
  const src = input(rest[0], /\.sculta$/i, 'part script (.sculta)'), b = need('sculta'), out = outOf(src.replace(/\.sculta$/i, '.glb')), png = out.replace(/\.\w+$/, '.png');
  run('sculta', b, ['eval', '--strict', '--scene', '--out', out, '--render', png, src], out, [src], [png]); // --scene: every part, not only the last one changed
  if (o.step) { const step = out.replace(/\.\w+$/, '.step'); run('sculta', b, ['eval', '--strict', '--scene', '--out', step, src], step, [src]); }
  process.exit(0);
}
if (cmd === 'clean') {
  const src = input(rest[0], /\.(glb|gltf|obj|stl|ply)$/i, 'mesh (.glb, .obj, .stl or .ply)'), b = need('hullyeah'), out = outOf(src.replace(/\.\w+$/, '-clean.glb'));
  const tris = Math.max(50, +o.tris || 1500), lods = String(o.lods || '0.5,0.25').split(',').map(Number).filter(x => x > 0 && x < 1);
  const chain = `| weld() | keep_largest(1) | fix_normals() | fill_holes() | normalize(ground=true) | decimate(tris=${tris})${lods.length ? ` | lod(${lods.join(',')})` : ''} | uv_pack() | bake_maps(res=256)${o.hulls ? ' | decompose(max_hulls=8)' : ''} | assert(watertight)`;
  run('hullyeah', b, ['eval', '--in', src, '--out', out, '--render', out.replace(/\.\w+$/, '.png'), ...(o.hulls ? [] : ['--no-hulls']), '-e', chain], out, [src], [out.replace(/\.\w+$/, '.png')]);
  process.exit(0);
}
if (cmd === 'preview') {
  const src = input(rest[0], /\.(glb|gltf)$/i, 'model (.glb)'), b = need('jolteon'), out = outOf(src.replace(/\.\w+$/, o.sheet ? '-sheet.png' : '-still.png'));
  const sheet = o.sheet && o.sheet !== true ? String(o.sheet) : o.sheet ? '4view' : ''; if (sheet && !/^(4view|turn6)$/.test(sheet)) die('--sheet is 4view or turn6');
  run('jolteon', b, ['render', src, '--mode', 'fast', '--backend', 'cpu', '--res', String(o.res || '1280x720'), ...(sheet ? ['--sheet', sheet] : []), '--out', out], out, [src]);
  process.exit(0);
}
if (cmd === 'rig' || cmd === 'cycle') {
  const src = input(rest[0], /\.bd$/i, 'rig script (.bd)'), b = need('bonedry'), out = outOf(src.replace(/\.bd$/i, '.glb')), sheet = o.sheet && o.sheet !== true ? String(o.sheet) : out.replace(/\.\w+$/, '-8f.png');
  run('bonedry', b, ['eval', '--strict', '--deny-warnings', '--out', sheet, '--out', out, src], out, [src], [sheet]);
  console.log(`The 8-frame sheet: ${path.resolve(sheet)} (collisions in red). Look at it before the cycle goes into the film.`);
  process.exit(0);
}
console.log('node scripts/nebula.mjs check | install <tool> | prop <part.sculta> | clean <mesh> | preview <model.glb> | rig <rig.bd>  (--out <file> [--project <folder>])');
process.exit(1);
