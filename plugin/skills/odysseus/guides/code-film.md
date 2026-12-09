# A film written as code by a model

Some short films are not filmed, drawn or generated as video. A code model writes the whole film as one HTML page (Canvas, SVG, three.js or WebGL), and the page is recorded to a video. The results are sharp, exact and cheap, and text and numbers come out right. Use this route for motion graphics, kinetic type, logo reels, data and recipe explainers, product headers, sand-art or mosaic stories, and loops. Do not use it for real people or real places.

```
node scripts/make.mjs --code script.txt --style <slug> --shape 9:16 --bpm 120 --out code-prompt.md
```

This writes one prompt from a board script. Each SEE/HEAR/TEXT block becomes a scene with its own times. With `--bpm`, every scene is rounded to whole bars. Fill in each `[YOU: ...]` and paste the prompt to the model in one go. Then record the page frame by frame (HyperFrames, `guides/tools/hyperframes.md`, or a browser recording), and edit, add sound and finish it like any other shot.

## What the good ones have in common

This list comes from reading the 703 prompts collected in [awesome-opus5-5-videos](https://github.com/yihui-dev/awesome-opus5-5-videos) (MIT, December 2026):

- Each prompt is tagged with the tools it uses. Canvas is the most common (267), then SVG (183), three.js (131), shaders (92) and GSAP (86).
- The middle prompt is only about 220 characters long. Short prompts went viral, but the remakes that held up came from the long ones.

| Pattern | What it does | How `--code` writes it |
|---|---|---|
| **One file, one clock** | One HTML file, no outside files, every frame drawn from time t with seeded random numbers, so the film can be recorded frame by frame and comes out the same every time | First paragraph |
| **One material** | Everything is made of one thing (tiles that lift and click back, paper, ink, sand), the figures included. This is the strongest single idea in the collection | `[YOU: the one material]` |
| **Readable figures** | The material marks a figure, it does not replace its shape: a gun built only of letters read as "Gn" in our own test, the same gun as a solid silhouette with GUN cut into it read at once | Sentence after the material |
| **One idea per scene** | Each scene is one strong visual idea, not a pile of effects. This is what makes a film feel designed rather than "AI" | `[YOU: one visual idea]` per scene |
| **One continuous take** | Each scene is made out of the one before: a shape grows, a mask wipes, a mark becomes the next object. No crossfades | Each scene after the first |
| **A design system** | Two typefaces at most, a small palette, one grid, all taken from the style | From the style's prompt |
| **Cut to the music** | The tempo is given, scenes are whole bars long, and big changes land on the downbeat and the drop | `--bpm` |
| **Exact text** | Words and numbers are typed in, never invented | From TEXT: lines |
| **Decide, then report** | The model makes its own choices without asking, then lists them and shows a strip of frames | The last paragraph |

## Tested

A 16 s, 9:16 film about Chekhov's gun (kinetic type, 120 BPM) went from script to a clean frame audit in one sitting: `make.mjs --code` wrote the prompt, the film was one HTML file drawn from render(t), and a Playwright script recorded it frame by frame into an MP4. Three faults the test found are fixed in the writer: [PLANT]/[PAYOFF] marks leaked into the voice lines and padded the timing, thin library styles gave an empty design system (it now adds the palette measured from the style's picture, its signature move and its avoid list), and a figure made only of the material did not read (the readable-figures rule). The delivery gate then caught dead holds (half a second with nothing moving), so the prompt now asks for movement on every beat. Check a strip of frames before the full recording: that is where all three showed.

## Fits with the rest of the road

- The script and its story rules come first (`guides/script.md`). A code film still needs its set-ups and payoffs.
- The look is a style from the library. Its palette and marks become the design system.
- The recorded file goes through the same gates as any other clip: `framegate.mjs audit`, then the edit, sound and finish stages.
- Borrow the patterns, never a creator's prompt, brand or film (`guides/rights.md`).
