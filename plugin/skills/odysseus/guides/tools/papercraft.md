# papercraft and Papertrails: pop-up paper worlds made in code

**Use it for** anything that should look, move or sound like paper or card: a pop-up book explainer whose scenes fold up from the page on each step, a paper diorama of a city waking up, a vertical Reel of a paper town at dawn, a storybook landing page. Printed cardstock pieces with thin cut edges fold up on hinges from a printed ground, soft shadows take the world's colour, and a tilt-shift macro lens looks down into it, all built in the browser with three.js (or Canvas, SVG and CSS for flat paper), with no image model needed. **Not for** real folding patterns or printable craft templates, flat paper textures on an otherwise 3D film, or a still where an image prompt from the library is enough.

**Licence and install.** Both are free and open source (MIT) by the same author. The papercraft skill (github.com/xikhar/papercraft): install it next to Odysseus with `npx skills add xikhar/papercraft -g`, or copy its `skills/papercraft/` folder into the agents' skills folder. Its capture script needs Python with Playwright and Chrome, and ffmpeg for MP4. Papertrails (github.com/xikhar/papertrails) is the finished three.js game the skill's numbers come from, an endless paper world with a traveller, animals, lanterns and day and night; play it at xikhar.github.io/papertrails, or run it locally with `npm install` and `npm run dev` (its only package is three.js). After installing, `node scripts/toolbox.mjs scan` files the skill under the make department.

**How it runs.** The agent writes a paper spec before any code (the world's palette, the ground, the pieces and how each one is built: slotted crosses, layered flats, folded boxes and prisms, domes, printed water, decks and stairs), then builds the scene in three.js on the skill's plumbing (paper material, cards with thickness, the layered print, hinges, light, lens, walking, life). `capture.py <project> --size reel "clip:timeline=8,30" --audio` renders a 9:16 clip with its paper sounds and encodes the MP4; `--size square` and `--size 4k` give the other formats, and the lens keeps to the frame's short side so a vertical frame comes closer and keeps the subject clear of the captions.

## Method inside an Odysseus project

1. **Pick the style first, then the tool.** The style's video plan sets the one action, what must show and what to avoid; papercraft is how it gets made. Its palette comes from the brief or the maker's references, never from the gallery.
2. **Papertrails is the quality bar, not the content.** Hold the first frame beside a Papertrails frame: matte paper, a thin dark cut edge with a pale lit edge, shadows tinted by the world, chunky dense pieces. Its villages, animals and traveller are the author's designs: rebuild the maker's own subject in paper, do not copy them.
3. **Footage from Papertrails** (a walk through the paper world as a background plate or B-roll) is allowed by its MIT licence: record it at the film's size, keep the licence line in `rights.md` (Papertrails, MIT, Copyright (c) 2026 Shikhar, link to the repo) and credit it in the description.
4. **One finished frame before any motion**, then `capture.py` with `--verify-frames`, then the usual sound, captions, `frames.mjs`, `review.mjs` and the audit. Paper moves calmly on hinges: no bounce, no spin, no squash.

## Pitfalls

Glossy or plastic paper (it is matte); cut edges missing or too thick; grey shadows (tint them with the world's colour); a sparse world of thin flat cards (chunky, dense pieces read as a photographed model); fast or springy motion; a character whose cards cut into each other (`capture.py` reports it).

## Styles it makes best

`pop-up-book-explainer`, `papercraft-render`, `papercraft-game-paper-mario-tearaway`, `paper-cut-outs`, `paper-cut`, `paper-cut-multiplane`, `paper-cut-layered-map`, `kirigami`, `dioramas`, `handcrafted-miniature-world-tilt-shift-diorama`, `cardboard`, `cardboard-stop-motion`.
