# Blender: the default for stylised 3D

**Use it for** stylised, inked, toon, clay-like and explainer 3D: hero objects, x-rays, cutaways, exploded views, maps and data in 3D, sets the camera flies through, drawn 2D in 3D (`guides/tools/grease-pencil.md`). **Not for** near-real people (Unreal with MetaHuman) or quick flat 2D (the 2D tools).

**Licence and install.** Free and open source (GPL), any use: https://www.blender.org/download/. About 400 MB; a graphics card helps a lot.

**How Claude drives it.** A Blender connector (MCP) runs Python inside the open Blender: the community Blender MCP add-on (https://github.com/ahujasid/mcp-for-blender, open source, GPL) or another connector the maker has; without one, Claude writes a script the maker pastes into the Scripting tab, or runs `blender -b file.blend --python build.py` from the command line.

## Method

The full method for one filmed-looking shot, with the house rules, fixes, timing and render budget, is `guides/blender.md`. In short: approved key still, shot brief, build in small steps, one 4K test still, then a render under three hours under `watch.mjs`.

**Which renderer.** Cycles for film light, glass, x-rays, haze and anything near-real (tens of seconds a frame). Eevee for toon, inked, flat-shaded and Grease Pencil looks (seconds a frame); with ray tracing on in Eevee, many stylised shots look close to Cycles at a fraction of the time. Test one frame in each when unsure.

**Inked and painted looks.** Toon shading (Shader to RGB into a colour ramp), Line Art or Freestyle for ink lines, painted image textures from Krita (`guides/tools/krita.md`) projected on simple geometry.

**People.** MPFB bodies (`guides/tools/mpfb.md`), Mixamo motions (`guides/tools/mixamo.md`), Rhubarb mouths (`guides/tools/rhubarb.md`). Never a hand-modelled hero person.

## Styles it makes best

`callout-hero-object`, `x-ray-anatomy-3d`, `exploded-view`, `product-turntable`, `low-poly`, `claymorphism`, `2d-in-3d-grease-pencil-blender`, `handcrafted-miniature-world-tilt-shift-diorama`, and every style in 3D and miniature > Blender shots.
