# The puppet (stop-motion) look, run inside Blender by stopmotion.mjs. guides/blender-recipes.md, "Puppet look".
#   apply: the cast's animation steps on twos (a Stepped modifier on every F-curve of the cast and its armature), a boil on twos
#          on the cast's meshes (a tiny Displace whose noise moves every second frame), the camera and the set left smooth
#   check: measured frame by frame, whatever way the scene was built: the cast changes only every second frame, the camera
#          never holds a frame inside a move, nothing in the set steps
# Prints one line: STOPMOTION {"frames": n, "ran": [...], "faults": [...]}
import bpy, sys, json

opt = json.loads(sys.argv[sys.argv.index('--') + 1]) if '--' in sys.argv else {}
sc = bpy.context.scene
cast = [sc.objects.get(n) for n in opt.get('cast', [])]
faults, ran = [], []
missing = [n for n, o in zip(opt.get('cast', []), cast) if o is None]
if missing: faults.append('no object named ' + ', '.join(missing) + ' (--cast takes the cast objects\' names)')
cast = [o for o in cast if o]
def rig_of(o):
    if o.type == 'ARMATURE': return o
    for m in getattr(o, 'modifiers', []):
        if m.type == 'ARMATURE' and m.object: return m.object
    return o.parent if o.parent and o.parent.type == 'ARMATURE' else None
rigs = {r for r in (rig_of(o) for o in cast) if r}
castset = set(cast) | rigs | {c for o in cast for c in o.children_recursive} | {c for r in rigs for c in r.children_recursive}   # a jacket on the rig is cast too
castset.discard(sc.camera)

def fcurves(idb):   # Blender 4.4+ keeps F-curves in a layered action's channelbag; older ones on action.fcurves
    ad = getattr(idb, 'animation_data', None)
    if not ad or not ad.action: return []
    try:
        from bpy_extras import anim_utils
        cb = anim_utils.action_get_channelbag_for_slot(ad.action, ad.action_slot)
        if cb: return list(cb.fcurves)
    except Exception: pass
    return list(getattr(ad.action, 'fcurves', []) or [])

if opt.get('mode') == 'apply':
    def step(idb):
        n = 0
        for fc in fcurves(idb):
            if not any(m.type == 'STEPPED' for m in fc.modifiers):
                m = fc.modifiers.new('STEPPED'); m.frame_step = 2; m.frame_offset = 0; n += 1
        return n
    stepped = sum(step(o) for o in castset) + sum(step(o.data) for o in castset if o.data and hasattr(o.data, 'animation_data')) + sum(step(o.data.shape_keys) for o in castset if getattr(o.data, 'shape_keys', None))   # mouths and blinks on shape keys too
    boil = 0
    if opt.get('boil', True):
        for o in sorted(castset, key=lambda x: x.name):   # every mesh of the cast, whatever object was named
            if o.type != 'MESH' or 'Boil' in o.modifiers: continue
            tex = bpy.data.textures.new(o.name + '_boil', 'CLOUDS'); tex.noise_scale = 0.4
            e = bpy.data.objects.new(o.name + '_boil_offset', None); sc.collection.objects.link(e); e.hide_render = e.hide_viewport = True
            for i in range(3):
                d = e.driver_add('location', i).driver; d.type = 'SCRIPTED'; d.expression = '((frame // 2) * %s) %% 10' % (7.13 + i * 3.7)
            m = o.modifiers.new('Boil', 'DISPLACE'); m.texture = tex; m.texture_coords = 'OBJECT'; m.texture_coords_object = e
            m.strength = float(opt.get('boil_mm', 1.5)) / 1000; m.mid_level = 0.5; boil += 1
    for o in [sc.camera] if sc.camera else []:
        for fc in fcurves(o):
            for m in [m for m in fc.modifiers if m.type == 'STEPPED']: fc.modifiers.remove(m)
    bpy.ops.wm.save_mainfile()
    print('STOPMOTION ' + json.dumps({'applied': {'stepped_curves': stepped, 'boil': boil}, 'faults': faults}))
    raise SystemExit(0)

f0, f1 = sc.frame_start, sc.frame_end
if opt.get('frames'):
    a, _, b = str(opt['frames']).partition('-'); f0, f1 = int(a), int(b or a)
deps = lambda: bpy.context.evaluated_depsgraph_get()
def sig(o):
    """everything about an object that can move on a frame: its place, its pose, and for a deformed mesh its first vertices"""
    v = [round(x, 5) for row in o.matrix_world for x in row]
    if o.type == 'ARMATURE' and o.pose: v += [round(x, 5) for b in o.pose.bones for row in b.matrix for x in row]
    if o.type == 'MESH' and (o.modifiers or getattr(o.data, 'shape_keys', None)):
        me = o.evaluated_get(deps()).to_mesh(); v += [round(c, 5) for p in me.vertices[:64] for c in p.co]; o.evaluated_get(deps()).to_mesh_clear()
    return tuple(v)
watch = [o for o in sc.objects if o.type in ('MESH', 'ARMATURE', 'CAMERA', 'LIGHT', 'EMPTY', 'CURVE', 'GPENCIL', 'GREASEPENCIL') and not o.name.endswith('_boil_offset')]
seq = {o.name: [] for o in watch}
for f in range(f0, f1 + 1):
    sc.frame_set(f)
    for o in watch: seq[o.name].append(sig(o))
ch = {k: [s[i] != s[i - 1] for i in range(1, len(s))] for k, s in seq.items()}   # ch[k][i]: changed from frame f0+i to f0+i+1
def ones(c):   # it changed on two frames in a row somewhere: it moves on ones
    return any(c[i] and c[i - 1] for i in range(1, len(c)))
def holds_in_move(c):   # change, hold, change: a held frame inside a move (on twos, or a dropped frame)
    return [f0 + i + 1 for i in range(1, len(c) - 1) if not c[i] and c[i - 1] and c[i + 1]]
ran.append('cast on twos')
for g in sorted(castset, key=lambda x: x.name):
    if True:
        c = ch.get(g.name, [])
        if not any(c): continue
        if ones(c): faults.append('%s moves on ones (it changes on two frames in a row): step its animation on twos (a Stepped F-modifier, frame step 2)' % g.name)
        elif len({i % 2 for i, x in enumerate(c) if x}) > 1: faults.append('%s steps on twos but changes phase: its holds must start on the same frame parity all shot long' % g.name)
if opt.get('boil', True) and cast and not any(o.type == 'MESH' and 'Boil' in o.modifiers for o in castset):
    faults.append('the cast has no boil: run stopmotion.mjs apply, or pass --no-boil for a puppet with no boil')
if sc.camera and sc.camera.name in ch:
    ran.append('camera on ones')
    h = holds_in_move(ch[sc.camera.name])
    if h: faults.append('the camera holds a frame inside its move at frame %s: the camera moves on ones, smooth (no Stepped modifier, no constant keys)' % ', '.join(map(str, h[:6])))
ran.append('set holds still')
for o in watch:
    if o in castset or o == sc.camera: continue
    h = holds_in_move(ch[o.name])
    if h: faults.append('%s (set or prop) steps (held at frame %s inside a move): rigid things move smooth or not at all, never on twos, and never boil' % (o.name, ', '.join(map(str, h[:4]))))
    if o.type == 'MESH' and 'Boil' in o.modifiers: faults.append('%s (set or prop) has a Boil modifier: boil only on the cast' % o.name)
print('STOPMOTION ' + json.dumps({'frames': f1 - f0 + 1, 'ran': ran, 'faults': faults}))
