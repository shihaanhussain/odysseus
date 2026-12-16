# Animation checks run inside Blender by rendercheck.mjs anim (ideas from wrong-nebula/bonedry, MIT; our own code).
# Prints one line: ANIMCHECK {"checked": n, "faults": [{"frame": f, "say": "..."}]}
import bpy, sys, json
from mathutils.bvhtree import BVHTree

opt = json.loads(sys.argv[sys.argv.index('--') + 1]) if '--' in sys.argv else {}
sc = bpy.context.scene
f0, f1 = sc.frame_start, sc.frame_end
if opt.get('frames'):
    a, _, b = str(opt['frames']).partition('-'); f0, f1 = int(a), int(b or a)
faults, deps = [], bpy.context.evaluated_depsgraph_get()

def tris(ob):
    ev = ob.evaluated_get(deps); me = ev.to_mesh(); me.calc_loop_triangles()
    mw = ob.matrix_world; pts = [mw @ v.co for v in me.vertices]
    out = [[pts[i] for i in t.vertices] for t in me.loop_triangles]; ev.to_mesh_clear(); return out

def area(t): return ((t[1] - t[0]).cross(t[2] - t[0])).length / 2

def bvh(ob):
    ev = ob.evaluated_get(deps); me = ev.to_mesh(); mw = ob.matrix_world
    b = BVHTree.FromPolygons([mw @ v.co for v in me.vertices], [p.vertices[:] for p in me.polygons]); ev.to_mesh_clear(); return b

skinned = [o for o in sc.objects if o.type == 'MESH' and any(m.type == 'ARMATURE' for m in o.modifiers)]
sc.frame_set(f0); rest = {o.name: [area(t) for t in tris(o)] for o in skinned}
pairs = [p.split(':') for p in str(opt.get('pairs') or '').split(',') if ':' in p]
hands = [h for h in str(opt.get('hands') or '').split(',') if h]; prop = sc.objects.get(opt.get('prop') or '')
arm = next((o for o in sc.objects if o.type == 'ARMATURE'), None)
checked = 0
for f in range(f0, f1 + 1):
    for sub in (0.0, 0.5):  # the half-frame catches a pass-through that two whole frames miss
        if sub and f == f1: continue
        sc.frame_set(f, subframe=sub); deps = bpy.context.evaluated_depsgraph_get(); checked += 1; fr = f + sub
        if not sub:
            for o in skinned:  # SKIN_COLLAPSE: a twisting joint flattens triangles
                now = [area(t) for t in tris(o)]; r = rest[o.name]
                if len(now) == len(r):
                    bad = sum(1 for a, b in zip(now, r) if b > 1e-12 and a < 0.2 * b)
                    if bad > 0.015 * len(r): faults.append({'frame': fr, 'say': f'{o.name}: {bad} triangles collapsed under 20 % of their rest area ({100*bad/len(r):.1f} %): the joint loses volume; add twist bones or corrective shape keys'})
            if hands and prop and arm:  # two hands on a held prop
                pb = bvh(prop)
                for h in hands:
                    b = arm.pose.bones.get(h)
                    if not b: faults.append({'frame': fr, 'say': f'no bone named {h}'}); hands = []; break
                    tip = arm.matrix_world @ b.tail; hit = pb.find_nearest(tip)
                    if hit[0] is not None and hit[3] > 0.02: faults.append({'frame': fr, 'say': f'{h} is {hit[3]*100:.1f} cm off {prop.name}: the hand does not hold it'})
        for a, b in pairs:  # SWEPT: two objects pass through each other
            oa, ob_ = sc.objects.get(a), sc.objects.get(b)
            if not oa or not ob_: faults.append({'frame': fr, 'say': f'no object named {a if not oa else b}'}); pairs = []; break
            ba, bb = bvh(oa), bvh(ob_)
            # faces crossing, or one wholly inside the other (its centre behind the other's nearest face)
            def inside(t, ob):
                c = ob.matrix_world @ (sum((v.co for v in ob.data.vertices), ob.data.vertices[0].co * 0) / max(1, len(ob.data.vertices)))
                n = t.find_nearest(c); return n[0] is not None and (c - n[0]).dot(n[1]) < 0
            if ba.overlap(bb) or inside(bb, oa) or inside(ba, ob_): faults.append({'frame': fr, 'say': f'{a} passes through {b}'})
print('ANIMCHECK ' + json.dumps({'checked': checked, 'faults': faults[:200]}))
