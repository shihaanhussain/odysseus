# Blender: the default for stylised 3D

**Use it for** stylised, inked, toon, clay-like and explainer 3D: hero objects, x-rays, cutaways, exploded views, maps and data in 3D, sets the camera flies through, drawn 2D in 3D (`guides/tools/grease-pencil.md`). **Not for** near-real people (Unreal with MetaHuman) or quick flat 2D (the 2D tools).

**Licence and install.** Free and open source (GPL), any use: https://www.blender.org/download/. About 400 MB; a graphics card helps a lot.

**How Claude drives it.** A Blender connector (MCP) runs Python inside the open Blender: the community Blender MCP add-on (https://github.com/ahujasid/mcp-for-blender, open source, GPL) or another connector the maker has; without one, Claude writes a script the maker pastes into the Scripting tab, or runs `blender -b file.blend --python build.py` from the command line.

**The Blender kit** (`scripts/bkit.mjs`): 137 checked tools from the MIT add-on of MifBlender, run headless or through the connector. Before every render, `bkit.mjs check` (`guides/blender.md`, "Test still, then render").

## Method

The full method for one filmed-looking shot, with the house rules, fixes, timing and render budget, is `guides/blender.md`. In short: approved key still, shot brief, build in small steps, one 4K test still, then a render under three hours under `watch.mjs`.

**Which renderer.** Cycles for film light, glass, x-rays, haze and anything near-real (tens of seconds a frame). Eevee for toon, inked, flat-shaded and Grease Pencil looks (seconds a frame); with ray tracing on in Eevee, many stylised shots look close to Cycles at a fraction of the time. Test one frame in each when unsure.

**Inked and painted looks.** Toon shading (Shader to RGB into a colour ramp), Line Art or Freestyle for ink lines, painted image textures from Krita (`guides/tools/krita.md`) projected on simple geometry.

**Ready-made assets: BlenderKit.** The BlenderKit add-on (free, open source, GPL: https://www.blenderkit.com/get-blenderkit/) searches a large library of models (furniture, cars, buildings, props), materials and HDRI skies from inside Blender and drops them into the scene. Some assets are free without an account; a paid Full plan unlocks the whole library, so say which before using a paid one. Each asset shows its own licence: check it allows use in a posted film and note it in the rights sheet (`guides/rights.md`). Install: download the add-on zip, then Edit > Preferences > Add-ons > Install from disk, and enable it. Other free sources: Poly Haven (CC0 models, materials and HDRIs), Kenney (CC0 low-poly kits of props, buildings and characters: https://kenney.nl) and, through a Blender connector, Sketchfab and Poly Pizza. Ready-made assets fill a set fast; restyle them (materials, toon shading, the film's palette) so they match the look and do not read as stock.

**People.** MPFB bodies (`guides/tools/mpfb.md`), a rigged low-poly character from two pictures (`guides/tools/meshy.md`), Mixamo motions (`guides/tools/mixamo.md`), Rhubarb mouths (`guides/tools/rhubarb.md`). Never a hand-modelled hero person.

**Agent rules for Blender 5: blender-skills.** When the maker has the free blender-skills pack installed (EL4CTEO, MIT, 28 skills for Blender 5.2 and newer), use it for the how: blender-core first (running bpy live or headless, the 5.x API changes, finding nodes by type), then the one for the job (blender-stylized-npr for toon and outlines, blender-character-rigging, blender-animation, blender-lighting-lookdev, blender-time-of-day, blender-weather-fx, blender-rendering). Run blender-asset-qa on every model before it goes in a shot: it catches flipped normals, floating parts, z-fighting and bad weights that read as AI slop. Odysseus still owns the look, the shot list and the gates. Install, if they want it: `/plugin marketplace add EL4CTEO/blender-skills`.

**Other free Blender skill packs** (all MIT; one pack is enough, blender-skills above is the default): blender-modeler (calebrisc: a spec first, a geometry checker and an eight-view critique sheet for each model), blender-agent-studio (ifBars: an editable .blend plus the Python that built it, Mixamo and Poly Haven imports, renders it checks itself), blender-claude-plugin (ra100: eight Blender 5 scripting packs, geometry and shader nodes, compositing, physics), and arjun988/blender-skills (94 skills with a loop that compares screenshots to a reference image until they match). Borrow their checks; keep Odysseus for the look and the gates.

**Free add-ons worth having** (all free; install only what the film needs):

| Add-on | Licence | For |
|---|---|---|
| Camera Shakify | Free | Real recorded handheld shake on a Blender camera, instead of noise that looks fake |
| Commotion | Free | Offsetting the timing of many objects at once: cascades, crowds of icons, a wall of tiles flipping |
| Wiggle 2 (shteeve3d) | GPL | Secondary motion on bones: tails, ears, antennae, hair, a hanging sign. Bake it to keys before render |
| Ucupaint | GPL | Layered texture painting inside Blender: dirt, wear, hand-painted marks on a prop |
| QRemeshify | GPL (free on GitHub) | Clean quads from a messy or generated mesh, so it bends well when rigged. Keep it under 100k triangles |
| fSpy | GPL | Matching a Blender camera to a photo's perspective, to set a 3D object into a real picture |
| NodeToPython | MIT | Turning a node setup that works into a Python script Claude can rebuild in any file |
| Malt, Goo Engine | MIT, GPL | Anime and painterly render looks beyond Eevee's toon shading |
| CloudRig | GPL | Film-grade character rigs from Blender Studio, when a Rigify rig is not enough |

Free asset libraries: Poly Haven (CC0 models, textures and skies) and the Quaternius Universal Animation Library (CC0 humanoid motions in FBX and GLB). Skip paid ones (Auto-Rig Pro, FLIP Fluids) unless the maker already owns them.

**Rigging something that is not a person.** UniRig (VAST-AI, MIT) predicts a skeleton and skin weights for any mesh, creatures and objects included, where Mixamo only takes humanoids. It needs a CUDA graphics card with 8 GB or more and a Python install, and its output is checked like any rig (blender-asset-qa, a bend test) before animation.

## Styles it makes best

`callout-hero-object`, `x-ray-anatomy-3d`, `exploded-view`, `product-turntable`, `low-poly`, `claymorphism`, `2d-in-3d-grease-pencil-blender`, `handcrafted-miniature-world-tilt-shift-diorama`, and every style in 3D and miniature > Blender shots.
