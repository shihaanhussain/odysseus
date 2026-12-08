# three.js and the built-in kit: HTML canvas, JavaScript, a headless browser and ffmpeg

**Use it for** any drawn-in-code style with nothing to install: 2D drawings on an HTML canvas with `kit.js`, simple 3D with three.js through `film.mjs`, pictures moved in layers. This is the skill's own free route. **Not for** polished film-lit 3D (Blender) or near-real looks (Unreal or AI video): next to those, simple three.js reads as a toy.

**Licence and install.** three.js is free and open source (MIT) and loads in the page. The route needs a browser (Chrome, Edge or Chromium; or `npx playwright install chromium`) and ffmpeg. `doctor.mjs` checks both.

**How it runs.** The film is one HTML page whose `draw(t)` paints the frame for time `t` from `t` alone. `render.mjs` opens it in a headless browser (driven directly over the DevTools protocol; it uses Playwright's Chromium if that is the only browser), captures every frame, and ffmpeg encodes them. `sound.mjs` writes the sound from the same page, `finish.mjs` adds the style's finish.

## Method

The step-by-step is `parts/make.md` (section 3, Video), with the examples in `examples/`. In short: plan from `find.mjs --video`, one finished frame first, `render.mjs --still` to look, then render, sound, finish and review. For a 3D-looking style, `film.mjs <style> <folder>` builds the page; the `zack-d-films` cartoon 3D look is three.js too.

## Pitfalls

`Math.random` or the clock in a frame (frames differ per render: seed everything); fonts still loading in the first frames; a 3D scene with flat default light (one key, a rim, fog). A heavy GLB model slowing every frame: shrink it first with gltfpack (meshoptimizer, MIT, `npx gltfpack -i in.glb -o out.glb -cc`) and load the meshopt decoder. For sparks, smoke and trails, see `guides/tools/three-quarks.md`.

## Styles it makes best

`stick-figure`, `pixel-art`, `kinetic-type`, `paper-cut-outs`, `vector-icons`, `low-poly`, and every style whose plan says "Drawn in code".
