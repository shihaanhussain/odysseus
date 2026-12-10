# three.js and the built-in kit: HTML canvas, JavaScript, a headless browser and ffmpeg

**Use it for** any drawn-in-code style with nothing to install: 2D drawings on an HTML canvas with `kit.js`, 3D in the browser with three.js through `film.mjs`, pictures moved in layers. This is the skill's own free route, and with free models loaded it reaches a near-real 3D shot too: a textured truck on a beach, a winged dragon over the sea, dunes, sky and water, every frame drawn by a headless browser and joined by ffmpeg, no Blender anywhere. **Not for** film-lit interiors with soft shadows and many bounces (Blender) or near-real people (Unreal or AI video): procedural shapes with default light still read as a toy, so the look comes from the models, the light and the water, not from the engine.

**Licence and install.** three.js is free and open source (MIT) and loads in the page. The route needs a browser (Chrome, Edge or Chromium; or `npx playwright install chromium`) and ffmpeg. `doctor.mjs` checks both.

**How it runs.** The film is one HTML page whose `draw(t)` paints the frame for time `t` from `t` alone. `render.mjs` opens it in a headless browser (driven directly over the DevTools protocol; it uses Playwright's Chromium if that is the only browser), captures every frame, and ffmpeg encodes them. `sound.mjs` writes the sound from the same page, `finish.mjs` adds the style's finish.

## Method

The step-by-step is `parts/make.md` (section 3, Video), with the examples in `examples/`. In short: plan from `find.mjs --video`, one finished frame first, `render.mjs --still` to look, then render, sound, finish and review. For a 3D-looking style, `film.mjs <style> <folder>` builds the page; the `zack-d-films` cartoon 3D look is three.js too.

## Models and worlds: the near-real route with no Blender

1. **Models come from free libraries, each with its licence line in rights.md.** CC0 (no credit needed): Poly Haven (models, HDRI skies and PBR textures), Quaternius (low-poly packs, rigged animals and people), Kenney. CC BY (credit the author in the description): Poly Pizza, Sketchfab filtered to downloadable CC models. Keep the glTF or GLB file; the maker's own models export from any 3D tool as GLB.
2. **Load with GLTFLoader; a rigged model plays its clips with AnimationMixer.** Set the mixer's time from `t` (`mixer.setTime(t)` or `update(dt)` from the previous frame's `t`), never from the clock, so a wing flap at second 12 is the same wing flap on every render. Shrink a heavy file first with gltfpack (meshoptimizer, MIT, `npx gltfpack -i in.glb -o out.glb -cc`) and load the meshopt decoder.
3. **The world is three stock pieces.** Sky: the three.js `Sky` example (sun position sets the hour) or a Poly Haven HDRI as background and environment light. Water: the `Water` example (moving normals, the sun's reflection, a tint). Ground: a plane displaced by a heightmap (a Poly Haven displacement texture, or noise seeded from a constant) with a sand or grass PBR set. Fog in the sky's colour hides the far edge.
4. **Light like a film, not a demo.** One directional sun with shadows (a shadow map of 2048 or more, a tight shadow camera around the hero), an HDRI or hemisphere light for fill, tone mapping on (ACES Filmic), exposure set on the hero's face or paint, not on the sky. No default ambient grey.
5. **Camera on a path.** A smooth curve (`CatmullRomCurve3`) sampled by `t`, looking at the hero or a point ahead of it; one move per shot, as `guides/camera.md` says. A wheel turning, a wing flapping and the camera moving are three motions; the shot needs no more.
6. **Sound from the motion.** Each flap, splash and engine note is placed at the time the model does it (`sound.mjs` cues from the same `t`), then room tone, wind and waves under it (`mix.mjs`). Never the clip with no sound.
7. **Check it like any film:** one still per shot beside the reference (`lookgate.mjs test`), then `render.mjs --still`, `frames.mjs`, `review.mjs`, `physics.mjs` (a model that pops in is a pop-in here too) and `real.mjs` when the look is meant to pass as a camera's.

A rough budget: a 36 second film at 30 fps is 1,080 frames; a headless browser draws a textured scene with shadows at about 2 to 6 frames a second on a laptop, so the render is minutes, not hours. Cut the shadow map or the water's resolution before cutting the frame rate.

## Pitfalls

`Math.random` or the clock in a frame (frames differ per render: seed everything, and drive AnimationMixer from `t`); fonts or models still loading in the first frames (wait for every loader before the first capture); a 3D scene with flat default light (one key, a rim, fog); a model at the wrong scale (read its bounding box and scale it to metres before placing it); a model whose licence line was never written down.  For sparks, smoke and trails, see `guides/tools/three-quarks.md`.

## Styles it makes best

`stick-figure`, `pixel-art`, `kinetic-type`, `paper-cut-outs`, `vector-icons`, `low-poly`, every style whose plan says "Drawn in code", and with loaded models the near-real "camera's world" shots of vehicles, creatures and landscapes.

Measured three.js looks, with lens, light, fill and render numbers: the Zack D. Films look and the night toy-world explainer (48 sub-frames per frame for blur, soft shadows and clean edges) in `guides/style-kits.md`.
