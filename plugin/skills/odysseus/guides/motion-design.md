# Motion design that is directed

For product films, title pieces, showreels and any film made of designed frames. The faults this guide stops: every shot joined by the same fade, a push in on everything, pictures that sit still between cuts. `scripts/motionkit.mjs` is free, offline and uses no AI. Its library and measuring tools are Unparalleled Motion Design (MIT, `vendor/motion-kit/`).

## The order

1. **A direction before a style.** `node scripts/motionkit.mjs deal --for software --tone calm` offers three, and leaves out the ones it offered lately, so two films never start from the same idea. Each names the risk it takes and the usual answer it refuses. The maker picks one, mixes two, or says none. `show <id>` gives its blueprint, light, sound and joins.
2. **One or two joins that carry something.** The best join comes from what the subject really does: a kettle pours, a lock turns. `find joins "pouring liquid"`, then `show <id>` for how it is done, how long, its sound and its payoff. The other cuts are straight cuts.
3. **Write each join in the board**, on its CUT: line (`guides/storyboard.md`): what crosses over, and what the viewer gets for it. `check <board>` counts them and stops a plan that is all stock effects.
4. **Light with positions.** `find lights "glass bottle"`, then `show <id>`: every lamp with its size, strength and place, ready for three.js and Blender, with the subject at 0, 0, 0. Meaning and mood stay in `guides/lighting.md`.
5. **Colour.** `palette "#e8452c"` finds the nearest of Sanzo Wada's 348 printed combinations to a brand colour. Check the contrast of any words after.
6. **Measure the film.** `measure film.mp4` finds the hard cuts and soft joins, the seconds where nothing moves, and what happens around each cut.

## What the numbers mean

- **Stillness.** Product films and graphic reels that hold up are still in 4 to 13% of their frames. Over 20% is stopped. A hold you mean is fine: name it with `--holds 2-3.5`. A quiet story film can be stiller than this, so use it for motion design only.
- **Cuts on motion.** A cut hides best while both shots move the same way, the first speeding up into it and the second slowing down after it. The report gives the share. It judges nothing: look at the cuts it counts.
- **The beat.** In 13 studied films at most 45% of hard cuts sat within 2 frames of a beat. Cut the big moments on the beat and let the rest breathe. A cut on every beat sounds like a machine.
- **Soft joins** are found from the picture alone. A fast camera move can be counted as one.

## Ready looks and moves

`looks` lists 12 finished Remotion looks (a cloud in the shape of a chair, molten gold, marbled ink, a room inside its own painting) and 21 moves (fly through a letter, ink bleed, torn paper, an object that wipes the frame). For a Remotion project only (`guides/remotion.md`).

- **Never use one as it came.** Change the subject, the words, the colours and the camera, or it is somebody else's film.
- **Set the fonts** with `useFonts` in `kit.tsx`. Without it the words fall back to the computer's plain serif.
- **Check the words over the picture** with `textfit.mjs`: in some looks they cross the subject.
- **Do not chain moves.** One or two in a film.
- Tried here: all 12 looks drew a frame in Remotion on Windows. The 21 moves were not each tried.
