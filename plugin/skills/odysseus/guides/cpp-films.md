# C++ films

630 looks, each a small 3D program that draws every frame on the maker's own processor: a wet neon street, claymation, glass, enamel, underwater, paper, smoke. Free, no AI, no credits, no graphics card needed. The looks and their code are petergpt/cpp-3d-styles (MIT); `cppfilm.mjs` finds one, fetches only its code (usually about 80 KB, at most 130), and renders it.

**Use it when** the maker wants a rich 3D look with real light and reflections and no AI pictures, and the shot is one strong scene of a few seconds. **Use something else when** the film needs long acting with a recurring cast (Blender), live controls (three.js), or flat graphics.

## The road
1. `node scripts/cppfilm.mjs doctor`. No compiler: say what it is, that it is free, and install it only after a yes.
2. `find "<light, material, weather, movement>"`. Leave the story out of the search. Show the maker three by name, then `show <number>`.
3. `get <number> --out <folder>` says the size. Run it again with `--yes` after the maker's yes: it is code that will run on their computer. Every file is checked against the version we read.
4. `still <folder>` before touching anything. That picture is the proof that the look works here.
5. Read `recipe.json`: `recipe` says how the look is made, `entry` says what to keep, what to change and the line to start at.
6. Change one thing, then `still` again with the same frame, and look at it. The new picture ends in -2, so the earlier one stays beside it.
7. `film <folder> --out <film.mp4>`, then `qc.mjs`, the watchdog and the sound like any other film. It comes out silent, at 24 frames a second.

## Changing a scene
- **Look after every edit.** A colour is often a named constant used in several places. On the street, the tram's red was called `lacquer`; changing `cherry` turned a tail light blue and left the tram red.
- **Longer words need smaller letters.** Shop signs are built letter by letter, so a five-letter word can run behind an awning. Check the last letter.
- **Move the light with the thing that carries it.** A headlamp, its beam and its reflection are separate lines of code.
- **Prove the hardest moment first,** in motion, before the easy parts.
- **Hands and feet:** start from where they touch, work back up the arm or leg, and keep every bone the same length in every frame.
- **It looks jumpy:** measure how far the thing moves between two frames before blaming the frame rate.
- **Longer than 6 seconds:** each scene is timed for 144 frames. `--count` draws more, but the movement has to be retimed in the code, or join several scenes with a cut.

## Sizes and time
Widths go in steps of 32: 1024x576 for tests, 1920x1080 for a wide final. For a 1080x1920 Short draw 1088x1920 and crop 8 pixels. Upright works on the street because its camera follows the frame; other looks were composed wide, so check a still first. Measured on one 2026 desktop: the street, 6 seconds at 1024x576, took 34 to 44 seconds with 12 parts at once. Four times the picture takes about four times as long. It uses half the processor unless `--jobs` says more.

## Rights
MIT: free for any use, also paid. `CREDIT.txt` stays with the code. The scenes are examples: change the subject, the action and the words so the film is the maker's own. The three long films in that repository that rebuild other people's footage are not part of this list and are not to be copied.
