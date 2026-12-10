# pixelcore: lit pixel art made in code (stills, loops, small games, character sheets)

**Use it for** any pixel style that has to move or be played: a seamless pixel loop for a Short, a parallax scene that lights its windows at dusk, a pixel-game explainer whose level actually plays, a creature or hero with a model sheet and walk and idle loops, a pixel poster or menu screen. Every frame is drawn by a small WebGL2 engine that computes the light (key, lamps, cast and contact shadows, haze, reflections, glow) and then snaps the lit frame to a chosen palette, so the light is never painted in and nothing is drawn from a sprite sheet. **Not for** vector, 3D or photoreal looks, or a one-off pixel picture where an image prompt from the library is enough.

**Licence and install.** pixelcore is free and open source (MIT, github.com/xikhar/pixelcore). Install it as a skill next to Odysseus: `npx skills add xikhar/pixelcore -g`, or copy its `skills/pixelcore/` folder into the agents' skills folder. It needs Node 22 or newer, Chrome or Chromium, and ffmpeg for MP4 and GIF; nothing else to install. `node <skills>/pixelcore/scripts/selftest.mjs` checks the machine. After installing, `node scripts/toolbox.mjs scan` files it under the make department.

**How it runs.** `new-project.mjs --kind still|loop|film|game|character|ui --size WxH` writes a first page for the deliverable. The plan is one row per visible thing (its plane, shape, form, material, light and motion, in fractions of the frame); the first page shows it as a first lit frame. `round.mjs` runs timed look rounds: the frame with close-up crops, measures, what is still open and the next step. `record.mjs` steps the page frame by frame into an MP4 or GIF with scripted input and sound, and says whether a loop's seam is clean. Everything runs on this computer: a local preview server and a headless Chrome, no account and no credits.

## Method inside an Odysseus project

1. **Pick the style first, then the tool.** `find.mjs` and the style's video plan (`data/video/*.txt`: one action, what must show, what to avoid) set the brief; pixelcore is how it gets made. Paste the style's look line and palette into its plan.
2. **Size for the platform.** A Short is `--size 270x480` (scaled up by whole numbers to 1080x1920, so pixels stay square); a 16:9 film `480x270`. Never scale by a fraction.
3. **One finished frame before any motion**, beside the reference, as for every look (`lookgate.mjs test`).
4. **Record, then finish like any film.** `record.mjs` writes the clip; then the usual sound, captions, `frames.mjs`, `review.mjs` and the audit. Give the record's seam verdict to the loop check.
5. **A game is a film too.** For a pixel-game explainer, script the input (`--hold right`, scripted pads) so the level plays the same on every render, and record that.

## Pitfalls

Scaling by a fraction (blurred, uneven pixels: scale by 2, 3 or 4); light painted into the colours (let the engine light it, then snap to the palette); a loop whose first and last frames differ (read the seam verdict); spending the whole budget on the first surface (the round clock says CAPTURE NOW at about 80 %: capture then).

## Styles it makes best

`pixel-art`, `pixel-game-explainer`, `pixel-dither-light`, `dithered-pixel-illustration`, `8-bit-pixel-nes`, `snes-rpg-village`, `arcade-fighter-sprites`, `pixel-farming`, `zelda-style-16-bit-overworld`, `undertale-minimal-pixel`, `celeste-mountain-pixel`, `dead-cells-pixel-action`, `nes-godzilla`.

For the pixel science explainer look (360x640 ×3, a 22-level Bayer-dithered finish, captions on a fixed layer, chiptune sounds in code), see `guides/style-kits.md`.
