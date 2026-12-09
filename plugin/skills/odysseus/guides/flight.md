# Continuous-flight cartoon Shorts: the measured bar

From a frame-by-frame study of 19 Ricks Clips Shorts (about 33,000 frames), shared as the free Ricks Clips style kit by @caesarscales (MIT). These are our own words; the numbers are theirs. The style: 2D characters acting in a detailed inked 3D world, filmed as one continuous camera flight and narrated.

## The targets (3 in 4 of the studied videos reach them)

| Measure | Target |
|---|---|
| Frames where anything moves | 95 % or more |
| Frames where something moves on its own (not just the camera) | 91 % or more |
| Dead frames (nothing moves) | 4.5 % or less; the longest dead stretch is 0.7 s or less |
| Share of the picture moving | 30 % or more |
| New composition | at least every 2.2 s, made by camera moves, not cuts |
| Hard cuts | 2 or fewer, each on a word |
| Narration | about 3.7 words a second, no pause longer than 0.5 s |

`node scripts/flight.mjs film.mp4` measures all of these on a preview, before the full render. When it fails, add story actions, people reacting, background life and foreground objects for the camera to glide past. Moving the camera more is not the fix. Our measurement uses block matching in JavaScript, not the study's optical flow, so treat a NEAR as a borderline. For reference, our approved Odyssey Short scored 28 % dead frames and a new composition every 2.8 s. It is a slower inked explainer, so this bar is for the continuous-flight style, not every film.

## Seven motion layers: stack at least four in every shot, always A or D, plus F and G

A. The story action: the character does what the narrator says, on that word. B. The face changes with the meaning every 0.3 to 0.8 s. C. The body sways and fidgets. D. Other people react. E. Props and effects: sparks, pours, smoke, glints. F. Background life that is always on: water, weather, flames, clocks, birds, crowds. G. Depth: foreground objects slide past the lens.

There is no motion pulsed on syllables. The world moves all the time, and the actions follow what the words mean.

## Camera

The camera never parks. A fast eased move of 0.3 to 0.6 s brings in each picture, then it drifts slowly with 1 to 3 degrees of roll. Transitions are moves: a moving dissolve of 6 to 10 frames with both shots moving the same way, a pull-back from a macro detail, a tilt up to the face, following the object, an orbit, a foreground wipe, pushing through a door or into an object, a look-through (mirror or porthole), a speed whip, or an X-ray dive into the mechanism. Alternate scale (macro, wide, face) and never put two medium shots in a row. Heads are small, about 7 % of the frame width; save close-ups for reactions.

## Story and look

- **The idea decides the views, not the craft.** The study found no production measure that predicts views. Every video is a story with a person, a trick and a twist. A title that could be a school lesson flopped ("The Science Behind Slot Machines" got 123K); the same money topic told as a story got millions.
- The first frame shows the hook already happening, and a second visual beat lands by 2.5 s.
- Abstract ideas become labelled props in the world: three to six signs or labels per video that carry a fact or a joke.
- Character faces stay pure white and unlit in every scene. Grade the world, never the faces.
- The ending is the biggest spectacle, then a reaction or an ironic sign, and the film ends about 0.3 s after the last word.

## Sound: blended under a voice, lifted without one

- **With a voice:** the music sits about 20 dB under the voice and never drops to silence. Effects land about 8 times every 10 s, around 12 dB under the voice: whooshes on moves, chimes on reveals, and foley locked to every action (footsteps, scrapes, thuds, a door, a cash register). `mix.mjs` ducks the music, and `voiceclear.mjs` checks that the voice stays on top.
- **Without a voice:** the music and effects carry the film, so lift them to lead level, and still master to the platform's loudness.
- **Always:** room tone or quiet air (a little noise, never digital silence) under every shot, and the small sounds the picture needs, such as footsteps, cloth, wind and a cup set down. Master at −14 LUFS with true peak at −2 dBTP (`mix.mjs --check`).
- **Before delivery:** run `flight.mjs`, then the frame gates (`framegate.mjs audit`: skips, flashes, strobes), `pace.mjs` (pauses, dead stretches) and `mix.mjs --check`.
