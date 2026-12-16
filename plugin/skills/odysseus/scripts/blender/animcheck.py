# Animation checks run inside Blender by rendercheck.mjs anim (ideas from wrong-nebula/bonedry, MIT; our own code).
# Prints one line: ANIMCHECK {"checked": n, "ran": [...], "faults": [{"frame": f, "say": "..."}]}
import bpy, sys, json, math
from mathutils import Vector
from mathutils.bvhtree import BVHTree

opt = json.loads(sys.argv[sys.argv.index('--') + 1]) if '--' in sys.argv else {}
sc = bpy.context.scene
f0, f1 = sc.frame_start, sc.frame_end
if opt.get('frames'):
    a, _, b = str(opt['frames']).partition('-'); f0, f1 = int(a), int(b or a)
faults, ran = [], []
def fault(fr, say): faults.append({'frame': round(fr, 3), 'say': say})
def deps(): return bpy.context.evaluated_depsgraph_get()

def evmesh(ob):  # the posed, modified mesh in world space
    ev = ob.evaluated_get(deps()); me = ev.to_mesh(); mw = ob.matrix_world
    pts = [mw @ v.co for v in me.vertices]; me.calc_loop_triangles()
    tri = [t.vertices[:] for t in me.loop_triangles]; polys = [p.vertices[:] for p in me.polygons]; ev.to_mesh_clear()
    return pts, tri, polys

def area(p, t): return ((p[t[1]] - p[t[0]]).cross(p[t[2]] - p[t[0]])).length / 2

# 1. skin that collapses at a twisting joint, judged per bone region against the real rest pose
skinned = [o for o in sc.objects if o.type == 'MESH' and any(m.type == 'ARMATURE' and m.object for m in o.modifiers)]
rest = {}
if skinned:
    ran.append('skin volume')
    arms = {m.object for o in skinned for m in o.modifiers if m.type == 'ARMATURE' and m.object}
    keep = {a.name: a.data.pose_position for a in arms}
    for a in arms: a.data.pose_position = 'REST'
    sc.frame_set(f0)
    for o in skinned:
        p, t, _ = evmesh(o)
        groups = {g.index: g.name for g in o.vertex_groups}
        region = []  # each triangle belongs to the bone that moves its first corner most
        for tri in t:
            v = o.data.vertices[tri[0]] if tri[0] < len(o.data.vertices) else None
            g = max(v.groups, key=lambda x: x.weight).group if v and len(v.groups) else -1
            region.append(groups.get(g, 'unweighted'))
        rest[o.name] = ([area(p, x) for x in t], region)
    for a in arms: a.data.pose_position = keep[a.name]

# 2. two hands on a held prop
hands = [h for h in str(opt.get('hands') or '').split(',') if h]
prop = sc.objects.get(opt.get('prop') or '') if opt.get('prop') else None
rig = sc.objects.get(opt.get('rig') or '') if opt.get('rig') else next((o for o in sc.objects if o.type == 'ARMATURE'), None)
if hands:
    if not prop or prop.type != 'MESH': fault(f0, f'no mesh named {opt.get("prop") or "(none given: --prop)"} to hold'); hands = []
    elif not rig or rig.type != 'ARMATURE': fault(f0, f'no armature {opt.get("rig") or "in the scene"} for the hands (--rig <name>)'); hands = []
    else:
        miss = [h for h in hands if h not in rig.pose.bones]
        if miss: fault(f0, f'no bone named {", ".join(miss)} in {rig.name}'); hands = []
        else: ran.append('hands on the prop')

# 3. objects that pass through each other, sampled finely enough that nothing skips across
pairs = []
for p in str(opt.get('pairs') or '').split(','):
    if ':' not in p: continue
    a, b = p.split(':', 1); oa, ob_ = sc.objects.get(a), sc.objects.get(b)
    bad = [n for n, o in ((a, oa), (b, ob_)) if not o or o.type != 'MESH']
    if bad: fault(f0, f'{", ".join(bad)}: no mesh by that name to check for collisions')
    else: pairs.append((oa, ob_))
if pairs: ran.append('swept collision')

def shape(ob):
    p, _, polys = evmesh(ob)
    if not p: return None
    lo = Vector((min(v.x for v in p), min(v.y for v in p), min(v.z for v in p))); hi = Vector((max(v.x for v in p), max(v.y for v in p), max(v.z for v in p)))
    return BVHTree.FromPolygons(p, polys), (lo + hi) / 2, max(1e-4, min(hi - lo))

def inside(tree, c):  # a point behind the nearest face of a closed mesh is inside it
    n = tree.find_nearest(c)
    return n[0] is not None and (c - n[0]).dot(n[1]) < 0

def touching(oa, ob_):
    sa, sb = shape(oa), shape(ob_)
    if not sa or not sb: return False, None, None
    hit = sa[0].overlap(sb[0]) or inside(sb[0], sa[1]) or inside(sa[0], sb[1])
    return hit, sa, sb

checked = 0
for f in range(f0, f1 + 1):
    sc.frame_set(f); checked += 1
    for o in skinned:
        p, t, _ = evmesh(o); r, region = rest[o.name]
        if len(t) != len(r): continue
        per, tot = {}, {}
        for i, (x, a0) in enumerate(zip(t, r)):
            tot[region[i]] = tot.get(region[i], 0) + 1
            if a0 > 1e-12 and area(p, x) < 0.2 * a0: per[region[i]] = per.get(region[i], 0) + 1
        for g, n in per.items():
            if n >= 3 and n > 0.015 * tot[g]:
                fault(f, f'{o.name}, {g}: {n} of {tot[g]} triangles collapsed under 20 % of their rest area: the joint loses volume; add twist bones or corrective shape keys')
    if hands:
        tree = shape(prop)[0]
        for h in hands:
            tip = rig.matrix_world @ rig.pose.bones[h].tail; n = tree.find_nearest(tip)
            if n[0] is not None and n[3] > 0.02: fault(f, f'{h} is {n[3]*100:.1f} cm off {prop.name}: the hand does not hold it')
    if f == f1: continue
    for oa, ob_ in pairs:  # substeps from how far the two move relative to each other over this frame
        _, sa, sb = touching(oa, ob_)
        if sa is None:
            fault(f, f'{oa.name} or {ob_.name} has no geometry'); continue
        sc.frame_set(f + 1); sa2, sb2 = shape(oa), shape(ob_); sc.frame_set(f)
        move = ((sa2[1] - sa[1]) - (sb2[1] - sb[1])).length
        steps = max(2, min(64, math.ceil(move / (0.5 * min(sa[2], sb[2])))))
        for k in range(steps):
            sc.frame_set(f, subframe=k / steps)
            hit, _, _ = touching(oa, ob_)
            if hit: fault(f + k / steps, f'{oa.name} passes through {ob_.name}'); break
        checked += steps - 1
print('ANIMCHECK ' + json.dumps({'checked': checked, 'ran': ran, 'faults': faults[:200]}))
