# Cutaway films: machines that open up to show every part

`scripts/cutaway.mjs` draws a real machine as a careful technical illustration: an isometric view, solid parts shaded flat
with ink outlines, cut faces hatched, labels on leader lines, arrows for what flows through it. A sequence assembles it,
opens the casing, labels the parts as the voice names them, runs the air, fuel or current through it and explodes it
along the way it really comes apart. Everything is drawn in code from a JSON spec: no AI pictures, no credits, no network.

The ideas come from the MIT-licensed anatomy skill (github.com/wheresryan22/anatomy): the object is the explanation, many
small precise parts beat a few big ones, every line ends on something, one accent colour, explode along the real
disassembly direction, fill about 60% of the frame, the truth goes in the notes. No code was copied from it.

<!-- contents -->
**Contents:** Commands · Framing, label dots, 9:16 · The spec · Look (guides/no-slop.md applies) · A machine that runs on real numbers · An organ, a joint, or anything a stranger must recognise · Weak spots
<!-- /contents -->

## Commands

```
node scripts/cutaway.mjs example <jet-engine|phone|heart-pump|all|list> [--out <folder>]
node scripts/cutaway.mjs make <spec.json|folder> --out <folder> [--size 1920x1080] [--fps 24] [--seconds S] [--seed N] [--theme manual|slate|mono]
node scripts/cutaway.mjs check <spec.json> [--size 1920x1080] [--seconds S] [--step 0.25] [--theme ...]
node scripts/cutaway.mjs test
```

`make` writes `film.html` (the `window.film` contract: `seconds, fps, ready, draw(t), params, set()`; painted on a canvas),
`spec.json` and `poster.svg` (a vector copy of the busiest frame), runs `check`, and prints the render line:

```
node "…/scripts/render.mjs" "…/film.html" "…/cutaway.mp4" --fps 24 --shape 1920x1080
```

Live settings on the page: `theme`, `labels`, `flows`, `explode` (0.5 to 2 times the spec's distances), `seed` (paper grain
and the phase of the flow arrows). Same seed, same film; `draw(t)` gives the same picture for the same `t` after any jump.

`check` walks the film in steps and lists, once each with the first time it happens: a part off the frame, the machine too
small (under 60% of the drawing area's tighter side for 1.5 s or more, outside assembly and fades), a label leaving the
frame, a label written over the drawing, a label whose dot is not on its own part as drawn (another part, the blur of a
spinning part, or empty paper), a leader running backwards, labels overlapping, leaders crossing. Fix every one before rendering. The usual fixes: give the part an `anchor` (a point on
it, in the spec's units), give the label a `side` (`left`/`right`), or spread the label cues further apart.

## Framing, label dots, 9:16

- **Framing follows the film.** The camera fits what is on show at each moment (opened, exploded, lifted; hidden parts left
  out) to about 88% of the drawing area's tighter side, zooms out with an explode (0.7 s ahead) and eases, so a small
  machine is never lost in a frame sized for its exploded state. Assembly fly-ins are shortened to start inside the frame.
- **Dots on their part.** A label's dot goes at the heart of the biggest patch of its part that stays painted on top for
  the label's whole life. A part that turns while the label shows counts as its whole blur, so nothing is labelled through
  a spinning fan. Parts that turn and come apart together (a rotor and its vanes) count as one body. Spins end on a whole
  number of blade pitches, so a dot set on a blade is on a blade again once the part stops. If no spot works (a stage
  wholly behind a spinning fan), label it later, when the casing is off or the machine is exploded.
- **Labels near their part.** Touching labels settle as a block on the mean height of their parts; a crowded column hands
  its middle-most label to the other side.
- **9:16 (any frame taller than 1.15 times its width).** The machine takes the full width in the upper part, sitting low;
  the labels go in two columns in a band beneath it, each leader dropping to its own rail in the outer gutter (deeper
  labels further out). Title and subtitle wrap; the flow key is one row above the caption.

## The spec

```json
{
  "title": "Heart pump, cut open", "subtitle": "…(mm)", "units": "mm", "seconds": 27,
  "camera": { "azimuth": 38, "elevation": 24 },
  "parts": [ { "id": "housing-top", "shape": "lathe", "axis": "z", "at": [0, 0, 0],
               "profile": [[2, 27, 25.4], [8, 27, 25.4], [12, 22, 20.4]], "colour": "titanium",
               "cut": { "width": 115 }, "layer": "casing", "explode": [0, 0, 26],
               "label": "Pump housing", "note": "Titanium, polished inside" } ],
  "flows": [ { "id": "blood", "kind": "blood", "label": "Blood", "on": "housing-top", "points": [[40, 0], [10, 0], [0, 15]] } ],
  "sequence": [ { "at": 0, "do": "assemble", "dur": 3, "layer": "core" },
                { "at": 4, "do": "open", "dur": 1.6, "layer": "casing" },
                { "at": 6, "do": "labels", "gap": 0.7, "parts": ["rotor", "housing-top"] } ]
}
```

Use real sizes in one unit and real part counts (blade rows, stages, nozzles, lenses). Write the units in the subtitle.

**Part fields.** `id`, `shape`, `axis` (`x|y|z` or a vector), `at`, `colour` (a material or a hex), `layer`, `label`,
`note`, `explode` (the offset when exploded), `from` (where it flies in from on assemble), `lift`, `cut` (`true` or
`{ width, turn }` in degrees: the wedge removed when the part opens, centred towards the viewer), `repeat`
(`{ count, axis, at }` copies round an axis: nozzles, bolts, stator coils), `rotate`, `anchor`, `side`, `spinAxis`, `spinAt`.

**Shapes.** `lathe` (a `profile` of `[s, rOuter, rInner?]` turned round the axis: drums, casings, discs, cannulas; the only
shape that cuts open with hatched faces), `cylinder`, `cone`, `ring`, `box`, `slab` (rounded rectangle, optional wall
frame: phone frames, boards, glass), `sphere`, `tube` (a bent pipe through points), `coil` (a helix), `blades` (a blade row,
or several with `rows: [[s, rHub, rTip], …]`; `count`, `twist`, `chord`, `chordTip`, `camber`, `stagger`, `thick`), `vanes`
(centrifugal impeller vanes with `sweep`).

**Materials.** steel, darksteel, aluminium, titanium, nickel, brass, copper, chrome, gold, glass, rubber, plastic, white,
ceramic, paint, pcb, silicon, battery, fabric, tissue, foam, carbon. **Flow kinds** (fixed colours): air, bypass, fuel,
hot, exhaust, current, blood, venous, water, oil, heat, signal. A flow's `points` are world points, or `[s, r]` on the
`on` part's cut plane (the flow then runs just in front of the cut face you see).

**Actions** (`do`): `assemble`, `explode`, `collapse`, `open`, `close`, `label`, `labels` (one after another, `gap`
apart), `unlabel`, `highlight` (dims everything else), `flow`, `unflow`, `spin` (`speed` in turns a second), `stop`,
`camera` (`azimuth`, `elevation`, `zoom`, `target`, `reset`), `caption` (`text`), `hide`, `show`. A step names its parts by
`part`, `parts` or `layer`; `at` and `dur` in seconds; `for` holds a label or caption.

## Look (guides/no-slop.md applies)

- Paper `#e5e7e2` (manual), dark `slate` or `mono`; never cream, pure white or pure black. Faint seeded grain, still.
- Flat shading in steps, one light from the upper left, heavy ink silhouettes, light creases, cut faces hatched.
- Labels in two columns outside the drawing, name bold, one-line note muted, dot on the part, leader with one elbow.
  Leaders draw on, then the text fades in. No pills, no boxes, no glow, no bounce.
- One flow colour per thing that moves; the key sits bottom right only while a flow runs.
- Motion eases in and out; explode distances follow the real order of disassembly.

## A machine that runs on real numbers

`cutaway.mjs` draws a machine that opens. When the point is how it works (an engine cycle, a landing gear, a walking linkage), build it so that it runs. The method is from [Teardown](https://github.com/elvarofficial/teardown) (MIT), a skill whose V8, Cessna landing gear and Strandbeest are three.js pages people can drive, and films recorded from the same code. Its V8 was built and pictured here on 2026-12-23: a 670 KB offline page, stills in seconds.

1. **A reference first.** A manual's cutaway drawing, a photo or a clip of the real thing beside every still. A machine made up from a sentence comes out generic.
2. **One input moves everything.** Crank angle, stroke or wind goes in; every part's place comes out of a formula in real units. Nothing is keyed by hand, so nothing drifts.
3. **Gauges read the same formula.** A number on screen can then never disagree with the motion. Check one by hand: 32 teeth of module 4 mm is a 128 mm wheel, and half its rim is a 201 mm stroke.
4. **Open the part that is working.** Pull it out, cut it or turn its wall to glass while it runs. A camera inside is worth ten orbits. A flat linkage is seen from three quarters, never face on.
5. **Parts that poke through each other are fixed in the numbers,** never hidden by the camera.
6. **One accent colour, for what is changing now.** Frame 1 already shows the machine.

Look: the ink rules above still hold in a drawn film; take the formulas and leave the grey studio. **Using Teardown itself** needs its own install (esbuild, three.js, Playwright; Python for its sound), so ask first. Its sound is made by code: use recorded sounds instead (`guides/sound.md`).

three.js traps it lists: `smoothstep(a, b, x)` with a above b gives 0 on Windows, so write `1.0 - smoothstep(b, a, x)`; one NaN pixel blacks out the frame through bloom, so clamp every `pow()`; a decal just above the floor needs `polygonOffset`; a cutaway needs the same clipping planes on the ambient occlusion pass, or the cut half comes back as a ghost.

## An organ, a joint, or anything a stranger must recognise

Learned from reading [illustrate](https://github.com/boraiks/illustrate) (MIT), which makes one web page that cuts a machine or an organ open. For any cutaway, drawn here, in Blender or by hand:

1. **Write the likeness first.** The real width, height and depth as shares, and three to eight parts it is known by. Every one of them shows in the opening frame, or a stranger will not name the thing.
2. **Take the cut that anatomy books take** (an eye from top to bottom, a heart from the front) and say on screen which side is seen. Left and right are then fixed for every vessel, muscle and nerve.
3. **Never change an order or a side.** A thin layer may be drawn two or three times too thick so it can be seen; say so. Red is blood from the lungs, blue is blood going back, all through the film.
4. **Outline, then hollows, then fine structure.** Look at it after each. A large bare surface is a fault: ask what the real one has there (vessels, folds, fibres) and add it.
5. **What moves is the point.** A chamber squeezes, a pupil narrows. One clock drives the beat or the breath, slow enough to watch, one change to a step.
6. **Four to six steps, one plain sentence each,** each following from the one before. The working part keeps its colour and the rest steps back. Up to seven full labels, each saying what the part does: "Turbines. The hot gas spins them."
7. **Nothing hangs in the air.** Everything touches what holds it, and every moving part has a driver you can see.
8. **Hold it beside a real section drawing before it moves:** outline, proportions, hollow or solid, order of the layers, which way things flow, what is missing. Say on screen what was left out. No health advice.

`cutaway.mjs` draws machines from solid shapes, not soft organs: use Blender for those, or `heart.mjs` for a heart.

**A page people explore themselves** (turn it, open it, a slider, a magnifier on each step) is what illustrate makes, in about 1.6 MB that works offline. It is a separate skill of about 5 MB that needs Python 3: install it only after the maker's yes. Its author says joints are its weakest kind. Its code was read here, never run, and it makes a web page, not a film.

## Weak spots

- A painter's sort, not a depth buffer: two long parts that pierce each other can draw in the wrong order for a frame.
  Split the long part or move the camera a little.
- Label dots stay put while a part spins (the dot sits in the part's blur), then land back on a blade when it stops.
- Only `lathe` parts cut open; a box or slab opens by `explode`/`lift` or `hide`.
- About half a second a frame at 1920x1080 for the 25 000-facet jet engine (a 33 s film renders in about 6 minutes).
- In 9:16 the leaders are long diagonals across the drawing to the gutter rails; with many labels (the phone has 13) they
  fan out widely.
- `check` on the 25 000-facet jet engine takes about 17 s (finding good label spots is the slow part).
