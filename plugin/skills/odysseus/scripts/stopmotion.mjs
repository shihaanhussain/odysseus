#!/usr/bin/env node
// The puppet (stop-motion) look in Blender, built right the first time (guides/blender-recipes.md, "Puppet look"): the set holds
// still, the cast moves on twos with a boil on twos, the camera moves smooth on ones. Until now this lived only as an audit
// fault (guides/audit.md, "Anything on twos over a camera on ones"), so it was built wrong first and caught late.
//   node scripts/stopmotion.mjs apply <shot.blend> --cast Hero,Dog [--no-boil] [--boil-mm 1.5]   steps the cast's animation on
//        twos (a Stepped F-modifier, frame step 2, on the cast and its armature), adds a boil on twos to the cast's meshes, and
//        leaves the camera and the set smooth. Saves the .blend (keep a copy first).
//   node scripts/stopmotion.mjs check <shot.blend> --cast Hero,Dog [--frames 1-120]   measured frame by frame, however the scene
//        was built: the cast changes only every second frame and always on the same beat, the camera never holds a frame inside
//        its move, nothing in the set or the props steps or boils. Exit 2 on a fault.
//   node scripts/stopmotion.mjs test
// Then the audit's no-cast pass proves the set still on the render (guides/audit.md): the cast on twos is expected there,
// and motioncheck's CADENCE on the cast goes in planned.txt with what was checked ("cast on twos, puppet look, stopmotion.mjs check clean").
// Needs Blender (BLENDER=<path>, on PATH, or in Program Files).
import './oops.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url)), PY = path.join(HERE, 'blender', 'stopmotion.py');
function findBlender() {
  if (process.env.BLENDER) return process.env.BLENDER;
  const w = spawnSync(process.platform === 'win32' ? 'where' : 'which', ['blender'], { encoding: 'utf8' });
  if (w.status === 0) return w.stdout.split(/\r?\n/).map(s => s.trim()).find(Boolean);
  if (process.platform === 'win32') { const d = 'C:/Program Files/Blender Foundation'; try { return fs.readdirSync(d).sort((a, b) => b.localeCompare(a, undefined, { numeric: true })).map(v => path.join(d, v, 'blender.exe')).find(f => fs.existsSync(f)) } catch { } }
  for (const f of ['/Applications/Blender.app/Contents/MacOS/Blender', '/snap/bin/blender']) if (fs.existsSync(f)) return f;
  return null;
}
export function stopmotion(blend, o) {
  const bl = findBlender(); if (!bl) throw new Error('Blender is not installed or not found. Install it from blender.org (free), or set BLENDER=<path to blender>.');
  const r = spawnSync(bl, ['-b', path.resolve(blend), '--python', PY, '--', JSON.stringify(o)], { encoding: 'utf8', maxBuffer: 1 << 26, timeout: 20 * 60e3 });
  const line = String(r.stdout || '').split(/\r?\n/).find(l => l.startsWith('STOPMOTION '));
  if (!line) throw new Error('Blender gave no result. Its last words:\n' + String(r.stderr || r.stdout || '').trim().split('\n').slice(-12).join('\n'));
  return JSON.parse(line.slice(11));
}

const argv = process.argv.slice(2), opt = k => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : undefined; };
const main = !!process.argv[1] && ((a, b) => { try { return fs.realpathSync(path.resolve(a)) === fs.realpathSync(b) } catch { return path.resolve(a) === b } })(process.argv[1], fileURLToPath(import.meta.url));
if (main) {
  const [cmd, blend] = argv;
  if (cmd === 'test') selfTest();
  else if ((cmd === 'apply' || cmd === 'check') && blend) {
    if (!fs.existsSync(blend)) { console.error('No file ' + blend); process.exit(1) }
    const cast = (opt('cast') || '').split(',').map(s => s.trim()).filter(Boolean);
    if (!cast.length) { console.error('Name the cast: --cast Hero,Dog (the objects that act; everything else is the set)'); process.exit(1) }
    const r = stopmotion(blend, { mode: cmd, cast, frames: opt('frames') || '', boil: !argv.includes('--no-boil'), boil_mm: +(opt('boil-mm') || 1.5) });
    if (cmd === 'apply') console.log(`Applied: ${r.applied.stepped_curves} animation curves of the cast now step on twos, ${r.applied.boil} boil(s) on twos; the camera and the set stay smooth. Saved ${blend}. Now: node scripts/stopmotion.mjs check ${blend} --cast ${cast.join(',')}`);
    for (const f of r.faults) console.log('FAULT ' + f);
    if (cmd === 'check') console.log(r.faults.length ? `${r.faults.length} fault(s) in ${r.frames} frames. Fix them before the render.` : `${r.frames} frames: ${r.ran.join(', ')}. The puppet look holds.`);
    process.exitCode = r.faults.length ? 2 : 0;
  } else { console.error('node scripts/stopmotion.mjs apply|check <shot.blend> --cast Hero,Dog [--frames 1-120] | test'); process.exit(1) }
}

function selfTest() {
  if (!findBlender()) { console.log('stopmotion self-test: ok (Blender not found, so nothing ran)'); return; }
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'stopmotion test ')), blend = path.join(d, 'shot.blend'), bad = [];
  try {
    const make = path.join(d, 'make.py');
    fs.writeFileSync(make, `import bpy
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene; sc.frame_start, sc.frame_end = 1, 24
def cube(name, loc):
    bpy.ops.mesh.primitive_cube_add(location=loc); o = bpy.context.object; o.name = name; return o
p = cube('Puppet', (0, 0, 1)); cube('Wall', (0, 4, 1)); door = cube('Door', (3, 0, 1))
for f in range(1, 25):
    p.location.x = f * 0.1; p.keyframe_insert('location', frame=f)
door.location.z = 1; door.keyframe_insert('location', frame=1); door.location.z = 3; door.keyframe_insert('location', frame=24)
bpy.ops.object.camera_add(location=(0, -9, 2)); cam = bpy.context.object; sc.camera = cam
cam.location.x = -2; cam.keyframe_insert('location', frame=1); cam.location.x = 2; cam.keyframe_insert('location', frame=24)
bpy.ops.wm.save_as_mainfile(filepath=r"${blend}")
`);
    spawnSync(findBlender(), ['-b', '--factory-startup', '--python', make], { encoding: 'utf8' });
    let r = stopmotion(blend, { mode: 'check', cast: ['Puppet'] });
    if (!r.faults.some(f => /Puppet moves on ones/.test(f))) bad.push('a cast on ones is caught: ' + JSON.stringify(r.faults));
    stopmotion(blend, { mode: 'apply', cast: ['Puppet'], boil: true, boil_mm: 1.5 });
    r = stopmotion(blend, { mode: 'check', cast: ['Puppet'] });
    if (r.faults.length) bad.push('after apply the puppet look holds (cast on twos with a boil, camera and door smooth): ' + JSON.stringify(r.faults));
    const plant = path.join(d, 'plant.py');
    fs.writeFileSync(plant, `import bpy
from bpy_extras import anim_utils
door = bpy.data.objects['Door']; ad = door.animation_data
try: fcs = anim_utils.action_get_channelbag_for_slot(ad.action, ad.action_slot).fcurves
except Exception: fcs = ad.action.fcurves
for fc in fcs: m = fc.modifiers.new('STEPPED'); m.frame_step = 2
bpy.ops.wm.save_mainfile()
`);
    spawnSync(findBlender(), ['-b', blend, '--python', plant], { encoding: 'utf8' });
    r = stopmotion(blend, { mode: 'check', cast: ['Puppet'] });
    if (!r.faults.some(f => /Door \(set or prop\) steps/.test(f))) bad.push('a prop stepping on twos is caught: ' + JSON.stringify(r.faults));
    r = stopmotion(blend, { mode: 'check', cast: ['Pupet'] });
    if (!r.faults.some(f => /no object named Pupet/.test(f))) bad.push('a misspelled cast name is a fault, not a silent pass');
    // a rigged puppet: the jacket hangs on the rig, the mouth is a shape key keyed on ones; only the body is named
    const rigged = path.join(d, 'rigged.blend'), mk2 = path.join(d, 'rig.py');
    fs.writeFileSync(mk2, `import bpy
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene; sc.frame_start, sc.frame_end = 1, 24
bpy.ops.object.armature_add(location=(0, 0, 0)); rig = bpy.context.object; rig.name = 'Rig'
for f in range(1, 25):
    rig.location.x = f * 0.1; rig.keyframe_insert('location', frame=f)
def part(name, loc):
    bpy.ops.mesh.primitive_cube_add(location=loc, size=0.5); o = bpy.context.object; o.name = name; o.parent = rig
    m = o.modifiers.new('Armature', 'ARMATURE'); m.object = rig; return o
body = part('Body', (0, 0, 1)); part('Jacket', (0, 0, 1.4))
body.shape_key_add(name='Basis'); k = body.shape_key_add(name='Mouth'); k.data[0].co.z += 0.3
for f in range(1, 25):
    k.value = (f % 5) / 4; k.keyframe_insert('value', frame=f)
bpy.ops.object.camera_add(location=(0, -9, 2)); sc.camera = bpy.context.object
bpy.ops.wm.save_as_mainfile(filepath=r"${rigged}")
`);
    spawnSync(findBlender(), ['-b', '--factory-startup', '--python', mk2], { encoding: 'utf8' });
    stopmotion(rigged, { mode: 'apply', cast: ['Body'], boil: true, boil_mm: 1.5 });
    r = stopmotion(rigged, { mode: 'check', cast: ['Body'] });
    if (r.faults.length) bad.push('a rigged puppet with a jacket on the rig and a shape-key mouth holds after apply: ' + JSON.stringify(r.faults));
    r = stopmotion(blend, { mode: 'check', cast: ['Wall'] });
    if (!r.faults.some(f => /the cast has no boil/.test(f))) bad.push('a cast with no boil is a fault unless --no-boil');
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
  if (bad.length) { console.log('stopmotion self-test: FAILED\n' + bad.join('\n')); process.exit(2); }
  console.log('stopmotion self-test: ok (cast on ones caught, applied look holds, a stepping prop caught, a wrong cast name caught, a rigged puppet with a jacket and a shape-key mouth holds, a cast with no boil caught)');
}
