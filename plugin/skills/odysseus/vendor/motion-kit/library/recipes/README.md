# Recipes: tested Remotion moves

Copy `kit.tsx` and the recipe you need into the project's `src/`. Pass your own scenes, words, colours and timing. A recipe is the mechanics only: name what it carries and its payoff in the storyboard first.

| File | Move | Use when |
|---|---|---|
| `push-through-type.tsx` | the camera flies through a letter's hole | the word names what is behind it |
| `numeral-carry.tsx` | a huge number becomes the working number | a figure is the claim |
| `caret-grows-ground.tsx` | the typing caret becomes the next ground | typing is the product's action |
| `object-wipe.tsx` | an object crosses the lens, the next scene is behind it | the product has a form that can pass by |
| `masked-lines.tsx` | lines rise from an unseen edge (type, not a join) | two or three line statements |
| `hinged-panels.tsx` | rigid panels fold in real 3D (object, not a join) | the product folds, opens or stacks |
| `camera-into-card.tsx` | a card becomes the world; `reverse` for the opposite | one contains the other |
| `iris-ground-flip.tsx` | a dot grows into the next ground | the story turns |
| `surface-becomes-ground.tsx` | the camera falls into a flat face | a small element holds the next scene |
| `whip-pan-pair.tsx` | both shots whip the same way at the same speed; the cut sits on the fastest, most blurred frame | energy between two places, loud sections |
| `impact-kit.tsx` | a hard cut that lands: speed ramp in, zoom punch, 3-frame colour split, exposure kick | cuts on the music's accents |
| `light-sweep.tsx` | a soft bar of light crosses; the next scene is lit behind it | light is the world: studio products, glass, metal |
| `blind-shadow-wipe.tsx` | slatted shadow crosses; the next scene appears in the lit gaps | time or place changes with mood |
| `rack-focus.tsx` | focus moves from a near plane to a far one in the same frame | two things at different depths answer each other |
| `dolly-zoom.tsx` | layered dolly zoom: the subject holds its size while the world behind it stretches | the story's turn, once a film |
| `torn-paper.tsx` | the picture tears along a seeded edge and the pieces lift away | paper, print and hand-made worlds |
| `ink-bleed.tsx` | ink spreads from a point with a turbulent edge and becomes the next ground | slow, organic changes; ink and folk worlds |
| `studio.tsx` | 3D lit like a product shoot: soft shadows, reflections, lens blur, glow, words lit by the scene | an object or a material is the hero; read [light](../../references/light.md) first |
| `shader.tsx` | a full-frame GLSL shader with the frame as its clock, GLSL helpers, and `Finish` (grain, vignette) for SVG and DOM | a finish meshes cannot give: silk, caustics, marbled ink, cloud, molten metal |
| `box-probe.tsx` | logs text boxes for `tools/collect-boxes.mjs` (a check, not a move) | every project; mark text with `data-umd-text` |
| `motion-blur.tsx` | real shutter blur around any of these | fast moves; only for their frames |

- **Joins take** `from`, `to`, `at` (first frame) and `frames`. `to` is already running under the join: start its entrances near `at + frames`.
- **Fonts:** call `useFonts` from the kit before anything measures text.
- **Flat endings:** where a colour fills the frame, `to` must start on that exact colour.
- **Do not chain several in a row.** One or two signature joins per film; the rest are cuts.
- **Needs:** `remotion`; `hinged-panels` and `studio` also need `three`, `@react-three/fiber` and `@remotion/three`. Tested on Remotion 4.0.549, 1920x1080, 30 fps.

Check each join on a strip: `node tools/contact-sheet.mjs <video> --out evidence/j1 --range 4.9-5.9 --count 10 --cols 10`.
