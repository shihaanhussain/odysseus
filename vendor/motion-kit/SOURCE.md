# motion-kit, bundled in Odysseus

Part of Unparalleled Motion Design: 66 ways to join two shots, 25 film directions, 21 light set-ups, 21 Remotion moves, 12 finished Remotion looks, and two tools that measure how a film moves and joins. `node scripts/motionkit.mjs` is the way in.

- From: https://github.com/Phantom-Con-Artist/unparalleled-motion-design
- Commit: 180c1ff01fe61a95466b5a5c8305eec2894061ce
- Licence: MIT (LICENSE in this folder). The colour combinations in `palettes/` are Sanzo Wada's, through Matt DesLauriers' dataset (MIT, `palettes/SOURCES.md`).
- Changes: none to the files kept. Left upstream: its commands, installer, camera, sound and brand guides, the other checks and the xkcd colour names, because Odysseus has its own.
- Update: replace this folder with the newer upstream copy, then run `node scripts/toolbox.mjs vet vendor/motion-kit` and the full check.

Changed here: `motion-pulses` reads the film in two decodes instead of one with a third stream, because some Windows builds of ffmpeg cannot write to it.
