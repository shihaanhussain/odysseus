# Exact parts: a machine, a product or a print, built from its measurements

**Use it for** anything the viewer could measure: a gearbox, a hinge, a bracket, a bottle with its real neck, a cutaway of a named engine, a part that will be 3D printed. The shape is written as code from a list of sizes, so changing one number changes the part, and a gear with 24 teeth has 24. **Not for** characters, cloth, rocks or anything drawn: model those in Blender (`guides/blender.md`).

A model that "looks about right" is the usual failure here. An image-to-3D model has the look and none of the sizes; use one for a background prop, never for the part being explained.

## Which one

| Tool | Licence | Pick it when |
|---|---|---|
| **CadQuery** | Apache-2.0 | The default. Python; true curves, fillets and threads; writes STEP (for a workshop), STL and glTF (for the film) |
| **OpenSCAD** | GPL-2.0 or later: run it, never copy its code | The maker has no Python. One program, one plain text file, blocks added and cut away |
| **FreeCAD** | LGPL-2.1 | The maker wants to open the part and change it by hand, or was sent a STEP file |
| **Manifold** | Apache-2.0 | Cutting many holes or shapes at once has left cracks; its cuts always come out closed. In Python or in the browser |
| **Sculta** (`guides/tools/sculta.md`) | GPL-3.0 or later: run it only | Gears, locks and threads from a few lines, with a preview |

For a film page that already runs in three.js, a simple part (tubes, plates, bores) needs none of them: `cutaway.mjs` and `guides/cutaway.md` draw it.

**Install, only after the maker's yes.** `uv run --with cadquery part.py` runs CadQuery (uv is free: docs.astral.sh/uv) without changing the computer's own Python (the first time it downloads several hundred MB and takes about 1.2 GB of disk; say so when you ask). OpenSCAD: openscad.org. FreeCAD: freecad.org.

## Method

1. **Write the sizes first**, in millimetres, with where each came from: the maker's drawing, a data sheet, a part measured with callipers. A size nobody gave is marked `(guess)` and asked about. In a film, a size said out loud goes in `facts.md` like any other claim.
2. **One name per size**, at the top of the file (`part.py`). No size in the shape is a bare number.

   ```python
   import cadquery as cq
   W, D, H = 80, 50, 12      # plate, mm (maker's drawing)
   BORE, HOLE = 22, 5.5      # bearing seat; M5 clearance
   EDGE, CORNER = 8, 4       # hole centre to edge; corner radius
   plate = (cq.Workplane("XY").box(W, D, H, centered=(True, True, False))   # stands on the floor
            .faces(">Z").workplane().hole(BORE)
            .faces(">Z").workplane().rect(W - 2*EDGE, D - 2*EDGE, forConstruction=True).vertices().hole(HOLE)
            .edges("|Z").fillet(CORNER))
   assert plate.val().isValid()
   box = plate.val().BoundingBox()
   assert max(abs(box.xlen - W), abs(box.ylen - D), abs(box.zlen - H)) < 0.01
   cq.exporters.export(plate, "plate.step")          # millimetres, for a workshop
   film = plate.val().scale(0.001)                   # metres, for the film: glTF is read in metres
   assy = cq.Assembly().add(film, name="plate", color=cq.Color(0.7, 0.7, 0.72))
   assy.export("plate.glb", tolerance=0.00005, angularTolerance=0.1)   # smaller numbers, rounder curves
   ```

3. **Working faces before decoration**: seats, teeth, bores and threads, then fillets. A fillet that fails usually asks for more radius than the edge has.
4. **Each part on its own, with a name.** An exploded view, a cutaway and a moving machine all need the parts apart. What turns gets its axis written beside its size.
5. **Check in numbers**: `node scripts/glb.mjs info plate.glb` (size, holes in the surface), then `node scripts/glb.mjs check plate.glb --height 0.012 --width 0.08 --depth 0.05` (the real size in metres). Then look at it from four sides in Blender, or drop the file into any glTF viewer.
6. **Into the shot**: `node scripts/glb.mjs blender plate.glb --height 0.012` writes a small Python file that brings it in at real size (run it from Blender's Scripting tab); give it the film's materials there. For a cutaway, cut the solid in the code, so the cut face is closed and can be coloured.

## Pitfalls

Millimetres read as metres (a 12 mm plate 12 m thick: CadQuery saves the numbers as they are, so scale by 0.001 as above; `glb.mjs check` names it when you forget); parts that touch at an exact plane and flicker (leave a real gap or overlap them); curves exported too coarse for a close-up (lower the tolerance for the hero part only); a part shown working that would jam: turn it through one whole cycle before rendering (at twelve steps of the cycle, for gears one tooth, `a.val().intersect(b.val()).Volume()` must stay 0).

## A 3D model from a picture: read the licence first

| Model | What its licence says |
|---|---|
| **TripoSR**, **InstantMesh** | MIT and Apache-2.0: free for paid work. Quick; soft detail |
| **TRELLIS** | MIT itself, but it installs a part (nvdiffrast) that is for research and evaluation only: read that before paid work |
| **Hunyuan3D-2** | Its own licence. **It gives no rights at all in the European Union, the United Kingdom and South Korea**: do not use it for a maker there |

Checked at each project's own page on 26 December 2026. CadQuery 2.8 was run here that day on Windows: the plate above came out at its exact volume, and a 24 and a 36 tooth gear (module 2, 20° teeth) turned through a whole tooth without cutting into each other, while the same pair set tooth on tooth was caught by the same check. OpenSCAD, FreeCAD and Manifold are described from their documentation and have not been run.

Built from: [gmidave/ai-motion-studio](https://github.com/gmidave/ai-motion-studio) (MIT), which routes a whole studio of 38 open tools and named the exact-parts group and the Hunyuan3D limit; written fresh, no code copied.
