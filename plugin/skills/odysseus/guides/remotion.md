# Remotion: when the film is built in React

Read this only when a film is built in Remotion (2D motion, collage, kinetic type, a Vox-style explainer). Films drawn with `kit.js` or `film.mjs` do not need it. The official Remotion skill (`npx skills add remotion-dev/skills`) goes deeper; these are the rules that most often break a render.

- **Every move comes from the frame.** Drive motion with `useCurrentFrame()` and `interpolate()` or `spring()`. CSS transitions, CSS animations and Tailwind animation classes do not render: the frames come out still or jumping.
- **Times in seconds, written with fps.** `const { fps } = useVideoConfig()`, then `from={2 * fps}` or `trimBefore={4 * fps}`, so a change of frame rate does not break the timing and the editor can read it.
- **Read the frame low in the tree.** Call `useCurrentFrame()` in the smallest component that moves, not at the top of the scene, so a render does not redraw everything on every frame.
- **Files from `public/`.** Put footage, pictures, fonts and sound in `public/` and load them with `staticFile()`. Use `<OffthreadVideo>` (or `<Video>` from `@remotion/media`) for footage and `<Audio>` for sound; `<AnimatedImage>` for GIF, APNG, animated WebP.
- **Fonts loaded before the first frame.** Load with `@remotion/google-fonts` or `@remotion/fonts`; a font still loading shows the fallback in the first frames.
- **Add packages with `npx remotion add <package>`**, so their version matches Remotion's.
- **Captions as data.** Keep word timings as `{ text, startMs, endMs }` in milliseconds and draw them from the frame; check them with `qc.mjs` like any other captions.
- **Render by composition name.** `npx remotion compositions` lists them; `npx remotion render <Id> out.mp4`. Look at stills first: `npx remotion still <Id> --frame=90` or `render --frames=0,30,90`. Run long renders under `watch.mjs`, with `--concurrency` set to what the machine can hold.
- **Grain that holds on still shots.** An overlay grain moved to a new random spot every frame kicks a near-still shot. Make `grain.json` from the base render (`node scripts/grainhold.mjs base.mp4 --out public/grain.json`, guides/audit.md 1b): one number per frame, the grain frame to show. Pick the grain offset from it, never from the frame itself: `const g = grain[frame] ?? frame; const x = (g * 7919) % 512, y = (g * 104729) % 512;` (any steady hash of g). Same g as the frame before = the grain stays put. Every grain layer changes every frame or holds: never on 2s or 3s (motioncheck CADENCE).
- **Sound goes on after.** Render the picture `--muted` when the mix is made apart (`sound.mjs` or `mix.mjs`), then mux it with ffmpeg and level it for the platform.
- **Licence.** Remotion is free for people and small companies; larger companies need a company licence. Say so to a maker who works for one.
