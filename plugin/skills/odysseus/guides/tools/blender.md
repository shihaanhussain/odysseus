# Blender: the default for stylised 3D

**Use it for** stylised, inked, toon, clay-like and explainer 3D: hero objects, x-rays, cutaways, exploded views, maps and data in 3D, sets the camera flies through, drawn 2D in 3D (`guides/tools/grease-pencil.md`). **Not for** near-real people (Unreal with MetaHuman) or quick flat 2D (the 2D tools).

**Licence and install.** Free and open source (GPL), any use: https://www.blender.org/download/. About 400 MB; a graphics card helps a lot.

**How Claude drives it.** A Blender connector (MCP) runs Python inside the open Blender: the community Blender MCP add-on (https://github.com/ahujasid/mcp-for-blender, open source, GPL) or another connector the maker has; without one, Claude writes a script the maker pastes into the Scripting tab, or runs `blender -b file.blend --python build.py` from the command line.

## Method

The full method for one filmed-looking shot, with the house rules, fixes, timing and render budget, is `guides/blender.md`. In short: approved key still, shot brief, build in small steps, one 4K test still, then a render under three hours under `watch.mjs`.

**Which renderer.** Cycles for film light, glass, x-rays, haze and anything near-real (tens of seconds a frame). Eevee for toon, inked, flat-shaded and Grease Pencil looks (seconds a frame); with ray tracing on in Eevee, many stylised shots look close to Cycles at a fraction of the time. Test one frame in each when unsure.

**Inked and painted looks.** Toon shading (Shader to RGB into a colour ramp), Line Art or Freestyle for ink lines, painted image textures from Krita (`guides/tools/krita.md`) projected on simple geometry.

**Ready-made assets: BlenderKit.** The BlenderKit add-on (free, open source, GPL: https://www.blenderkit.com/get-blenderkit/) searches a large library of models (furniture, cars, buildings, props), materials and HDRI skies from inside Blender and drops them into the scene. Some assets are free without an account; a paid Full plan unlocks the whole library, so say which before using a paid one. Each asset shows its own licence: check it allows use in a posted film and note it in the rights sheet (`guides/rights.md`). Install: download the add-on zip, then Edit > Preferences > Add-ons > Install from disk, and enable it. Other free sources: Poly Haven (CC0 models, materials and HDRIs), Kenney (CC0 low-poly kits of props, buildings and characters: https://kenney.nl) and, through a Blender connector, Sketchfab and Poly Pizza. Ready-made assets fill a set fast; restyle them (materials, toon shading, the film's palette) so they match the look and do not read as stock.

**People.** MPFB bodies (`guides/tools/mpfb.md`), a rigged low-poly character from two pictures (`guides/tools/meshy.md`), Mixamo motions (`guides/tools/mixamo.md`), Rhubarb mouths (`guides/tools/rhubarb.md`). Never a hand-modelled hero person.

## Styles it makes best

`callout-hero-object`, `x-ray-anatomy-3d`, `exploded-view`, `product-turntable`, `low-poly`, `claymorphism`, `2d-in-3d-grease-pencil-blender`, `handcrafted-miniature-world-tilt-shift-diorama`, and every style in 3D and miniature > Blender shots.
