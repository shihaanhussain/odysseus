# AI video guide

Video models can make shots nobody could film: the past, the impossible, places you can't reach. Used carelessly they make the same glossy, floaty, forgettable video everyone else makes, cost a lot of credits, and drift faces from shot to shot. This guide covers when to use them, the still-first workflow, prompts, keeping characters consistent, what models do badly, credits, fixing shots, joining them, sound, and the rules, at three levels. Read `guides/no-slop.md` alongside it, `guides/models.md` for notes on the current tools (refreshed monthly), and `guides/characters.md` for keeping people the same.

```sh
node scripts/make.mjs --video script.txt --style <slug> --character card.txt --light "..." --shape 9:16 --cost 140 --tries 3 --out prompts.md
node scripts/make.mjs --lint "the motion prompt"         # checks a prompt for what models do badly
node scripts/camera.mjs --say "MCU, low, slow push in"   # one camera sentence
```

<!-- contents -->
**Contents:** When to use a video model · Still first, then motion · Writing the motion prompt · Keeping characters consistent · What models do badly · Credits · Fixing a shot · Joining shots · Sound · Rules and disclosure · No slop with video models · Check before the edit · Levels
<!-- /contents -->

## When to use a video model

Use the cheapest way that keeps the promise (see `guides/plan.md`):

| Use a video model for | Use something else for |
|---|---|
| History you can't film, fantasy, the impossible, scale (a city flooding, a planet forming) | Words, charts, maps and diagrams (code: exact and free) |
| A short atmospheric shot between filmed or drawn parts | Your face and your hands (film them: trusted and consistent) |
| A camera move through a picture you already made | Long dialogue scenes (lip sync and faces drift) |
| Background plates behind real foregrounds | Anything with readable text, logos or exact numbers |

## Still first, then motion

The most reliable workflow is image to video:

1. **Make the start still** in the style (from the library prompt), with the character card and the light card. Choose and approve it as a picture: size, angle, faces, hands, light.
2. **Animate it** with a short motion prompt: the camera move and one action.
3. **Review at full size,** frame by frame at the start and the end, where models go wrong most.

Text-only video is fine for tests; for anything that must match other shots, start from an approved still. Approve stills before you spend credits on motion.

`make.mjs --video` writes both prompts for every shot of a board script. The still prompt holds the style, the framing without moves, the character card (only in shots with a person) and the light card. The motion prompt holds one camera sentence, the action and "keep the style, the face, the clothes and the light". It also counts clips and credits.

## Writing the motion prompt

One shot, one camera move, one action, in plain words:

```
The camera pushes in slowly. The man lifts the cup to his mouth and stops. The steam rises.
Keep the style, the face, the clothes and the light of the start frame.
```

- **Camera first,** then the subject's one action, then what else moves (steam, leaves, water), then what stays.
- **Say what does not change:** "the background stays the same street", "the camera does not move".
- **Short:** under about 60 words. The look is already in the start still.
- **No hype words** ("cinematic, epic, 8k, masterpiece"): they pull every shot toward the same average look.
- **Describe instead of naming artists.**
- **Put unwanted things in the negative prompt** when the model has one; in the main prompt "no rain" can produce rain.

`make.mjs --lint` flags hype words, more than one camera move, several actions in sequence, negatives, requests for text or logos, moves models fake badly, crowds, detailed hand work and named artists.

### A labelled shot sheet for every clip

Turn the idea into labelled parts before writing the prompt, so none is forgotten and each clip of a set is written the same way. Keep it as `shots.json` (or a table) in the project:

- **scene:** the set (from `assets/sets/`), the time of day, the light.
- **character:** the card from the bible, pasted word for word, and the reference sheet as an image.
- **action:** one action, and what is in hand (a product named exactly as in the script).
- **camera:** the shot size and one move, or locked off.
- **timing:** the length, and on which second the action lands.
- **negative:** what must not appear; it goes in the tool's negative field, not in the motion prompt.

Then write each motion prompt from its fields, in plain words (`make.mjs --lint` checks it).

## Keeping characters consistent

Faces and clothes drifting between shots is the biggest problem with video models.

- **A character card:** one fixed sentence (age, build, face, hair, clothes, one detail) pasted word for word into every still with that person.
- **Reference pictures:** a front, three-quarter and profile picture of the character, made once and given to the model as references wherever it accepts them.
- **The face in the start still.** Make sure the face is right in the still; models keep a face they are given far better than one they invent.
- **Few characters, simple clothes.** One or two people per shot; solid colours over patterns.
- **Hide what drifts:** silhouettes, backs of heads, hands, wide shots and shadows carry story without a face.
- **Same light, same lens** in a scene; a change of light changes faces.

## What models do badly

| Weak spot | Work around it |
|---|---|
| Hands doing detailed work | Frame wider, cut to your own filmed hands |
| Text, signs and logos | Add them in the edit or in code |
| Fast or complex camera moves (orbits, whip pans, dolly zooms) | Slow simple moves; make fast ones in the edit |
| Several people interacting | One or two people, simple action |
| Physics (liquids, cloth, collisions) over many seconds | Short clips, cut on the action |
| Long clips | Several short clips joined on action |
| Exact facts (the right uniform, the right ship) | Check against the fact sheet; regenerate or cut |
| Mouths and lip sync | Voice over pictures, not on-camera speech |

## Credits

- **Pilot one shot first:** the hardest one. If it fails three times, change the shot, not the prompt.
- **Plan for tries:** about two per still and three per clip until your own numbers say otherwise. `make.mjs --video --cost --tries` and `brief.mjs --budget` add it up.
- **Draft cheaply:** low resolution and short clips while choosing; full quality only for the shots in the cut.
- **Don't queue while deciding.** Each queued clip spends credits before you have judged the last one.
- **Upscale last,** once, after the edit is locked.

## Fixing a shot

- **Wrong from the first frame:** fix the start still, not the motion prompt.
- **Good start, bad end:** trim; most clips have two good seconds.
- **One bad moment:** cut away to a reaction or detail and back.
- **Small flaws:** mask and patch in the edit, or cover with a caption only if the caption belongs there.
- **Still wrong after three tries:** change the shot (a wider size, a different angle, a still with a camera move).

## Joining shots

- **End frame to start frame:** use the last frame of one clip as the start still of the next for a continuous move.
- **Cut on action:** end a clip in the middle of a movement and start the next shot in the same movement.
- **Match the colour** of all clips to one hero shot: `grade.mjs --match` (see `guides/colour.md`).
- **One frame rate** for the whole video; convert all clips to it.

## Sound

Model audio is usually thin or wrong. Plan the sound separately (`guides/sound.md`): voice, music, and effects added in the edit, with room tone and ambience under every shot.

## Rules and disclosure

- **Label realistic AI content.** YouTube asks creators to disclose realistic altered or synthetic content, and TikTok and Meta label AI content. Read each platform's current rule.
- **No real people's likenesses** without permission, and no AI pictures of real events passed off as records (`guides/research.md`).
- **No copyrighted characters,** logos or a living artist's recognisable style.
- **Generated pictures and clips carry hidden marks.** Most image and video models stamp an invisible watermark or a content record (such as SynthID or C2PA) that platforms can read, so assume they know it is AI. A film drawn in code or rendered in Blender has no such mark, which is one more reason the free ways suit a channel; it is not a way round the rules: realistic content still needs its label, and copied or mass-made work is still not paid.
- **Mass-made, near-identical AI videos** are not paid on YouTube ("inauthentic content"). AI as a tool inside a real process is fine; AI as the whole process is not what people watch (`guides/lifecycle.md` stage 0).

## No slop with video models

- No slow push in on every shot, no floating weightless camera.
- No glossy, over-sharp, over-saturated default look; choose a style and grade it.
- No drifting faces between shots: use cards, references and approved stills.
- No warped hands, melting backgrounds or garbled signs left in the cut.
- No model audio left as the soundtrack.
- No AI shot where a filmed or drawn one would be better and cheaper.

## Check before the edit

1. Every start still approved as a picture.
2. `make.mjs --lint` shows no problems in the motion prompts you used.
3. Faces, clothes and light match across shots.
4. Hands, text, edges and backgrounds checked frame by frame.
5. Credits spent are within the budget, with 20% left.
6. AI content labelled where the platform asks.

## Levels

**First video.** Use the model for two or three shots only, each from an approved still, one move and one action each. Everything else filmed or drawn in code.

**Getting good.** A character card and a light card for every scene, prompts from `make.mjs --video`, linted, a pilot of the hardest shot, drafts at low resolution, colour matched to one hero shot.

**Pro.** Reference sheets per character, shot lists that hide what drifts, end-frame to start-frame continuity, a measured record of tries and credits per kind of shot, and AI shots that sit unnoticed between filmed and drawn ones.
