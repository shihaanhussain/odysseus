# Blender Grease Pencil: drawn 2D with a real 3D camera

**Use it for** a hand-drawn look in a world the camera can move through: drawn characters in a 3D set, 2D effects over 3D, storyboards and animatics drawn in 3D space, comic-book hybrids. **Not for** plain flat 2D (OpenToonz, Synfig) or near-real 3D (Unreal).

**Licence and install.** Part of Blender, free and open source. Blender 4.3 and later have the rewritten Grease Pencil (v3); scripts from older versions need changes. See `guides/blender.md` for the render method. For 2.5D characters in a 3D world, flat curve or mesh cut-outs on an empty rig are more stable than v3 Grease Pencil scripts (`guides/blender-recipes.md`).

**How Claude drives it.** Through the Blender connector or Python: Claude can build sets, cameras, line art and strokes in code; hand-drawn strokes are drawn by the maker or generated from curves.

## Method

1. **Set and camera first** in 3D, as in `guides/blender.md`.
2. **Drawn layers** as Grease Pencil objects on planes at different depths, so the camera move gives parallax while the drawing stays drawn.
3. **Line Art modifier** turns 3D models into inked lines automatically, for a 2D look on 3D sets and props.
4. **Animate on twos** (keys every 2 frames, or the Time Offset modifier) so it moves like drawn animation, not like smooth 3D.
5. **Render** with Eevee (fast; Grease Pencil does not need Cycles), PNG frames under `watch.mjs`, then the usual finish.

## Pitfalls

Smooth 3D camera with drawings on ones (looks like a filter, not drawn); line thickness changing with distance (set thickness to screen space); code written for the old Grease Pencil API.

## Styles it makes best

`2d-in-3d-grease-pencil-blender`, `2d-characters-in-3d`, `comic-book-2d-3d-hybrid-spider-verse`, `storybook-2d-painterly-3d`, `painterly-drama-comic-hybrid`.
