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

**From Blender to the page.** Export with `bpy.ops.export_scene.gltf(export_format='GLB', export_apply=True, export_materials='EXPORT', export_texcoords=True, export_normals=True, export_image_format='AUTO')`; `export_apply` bakes the modifiers in. A Draco-compressed GLB needs the DRACOLoader with its decoder path from the same three.js version as the page. Product viewer values that work: fov 40, near 0.01, far 100; ACES Filmic, exposure 1.2, sRGB output; a PMREM environment from a dark grey (0x222222) scene; key DirectionalLight 0xfff5e6 at 3, fill 0xe6f0ff at 1.5, rim white at 2, ambient 0.4; frame the model from its Box3 centre and size.

**Maps on a tilted plane** (from the free finn-vox-maps kit; no licence stated, so ideas and numbers only).
- **The map is one texture on a flat plane.** Paint the stitched map into a 2048 × 2048 canvas: a power of two, or WebGL 1 draws black when mipmaps are on. Min filter linear-mipmap-linear, anisotropy the smaller of 16 and the card's maximum. Scale the plane to the map's real height ÷ width so the picture is not stretched.
- **Pins are HTML, placed every frame.** Longitude and latitude to map pixels, to a point on the plane, then `point.project(camera)` to screen pixels, on every frame, so a pin stays on its place at any tilt or zoom. Anchor the pin's dot, not its box, on that pixel.
- **Lines go on top, in screen space.** Project the route's points and stroke them on an overlay canvas at a fixed pixel width: core 2.4 to 2.8 px white with an 8 px glow; a border core 4.0 px with a 14 px glow; the glow stroke about 2.1 times the core at 0.6 alpha, blurred about 1.8 times the glow. A line painted into the map texture gets fatter as the camera pushes in.
- **Pad the map.** Stitch 6 to 15 degrees beyond the area in view (an ocean-wide shot, latitude −24 to 72), so a steep tilt never shows a tile edge or a black sky. A route across the Pacific uses longitudes past 180 (say 75 to 290) and wraps the tile column (x mod 2^z).
- **Tile math.** n = 2^z; x = (lon + 180) / 360 × n; y = (1 − asinh(tan(lat)) / π) / 2 × n; 256 px per tile. Fetch at most 4 tiles at a time and wait 0.4 s × the attempt number between retries.
- **True area.** To compare two places' size, scale the moved shape east–west by cos(source latitude) ÷ cos(target latitude).
- **Black frames from local pictures.** A local image painted into a canvas under `file://` can taint it, and the texture upload then fails silently. Keep the allow-file-access flag that `render.mjs` passes, or serve the folder on 127.0.0.1.

## Pitfalls

`Math.random` or the clock in a frame (frames differ per render: seed everything, and drive AnimationMixer from `t`); fonts or models still loading in the first frames (wait for every loader before the first capture); a 3D scene with flat default light (one key, a rim, fog); a model at the wrong scale (read its bounding box and scale it to metres before placing it); a model whose licence line was never written down.  For sparks, smoke and trails, see `guides/tools/three-quarks.md`.

## Styles it makes best

`stick-figure`, `pixel-art`, `kinetic-type`, `paper-cut-outs`, `vector-icons`, `low-poly`, every style whose plan says "Drawn in code", and with loaded models the near-real "camera's world" shots of vehicles, creatures and landscapes.

Measured three.js looks, with lens, light, fill and render numbers: the Zack D. Films look and the night toy-world explainer (48 sub-frames per frame for blur, soft shadows and clean edges) in `guides/style-kits.md`.
