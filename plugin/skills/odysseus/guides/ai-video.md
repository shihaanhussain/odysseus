# AI video guide

Video models can make shots nobody could film: the past, the impossible, places you can't reach. Used carelessly they make the same glossy, floaty, forgettable video everyone else makes, cost a lot of credits, and drift faces from shot to shot. This guide covers when to use them, the still-first workflow, prompts, keeping characters consistent, what models do badly, credits, fixing shots, joining them, sound, and the rules, at three levels. Read `guides/no-slop.md` alongside it, `guides/models.md` for notes on the current tools (refreshed monthly), and `guides/characters.md` for keeping people the same.

```sh
node scripts/make.mjs --video script.txt --style <slug> --character card.txt --light "..." --shape 9:16 --cost 140 --tries 3 --out prompts.md
node scripts/make.mjs --lint "the motion prompt"         # checks a prompt for what models do badly
node scripts/camera.mjs --say "MCU, low, slow push in"   # one camera sentence
node scripts/blockout.mjs shot01.blockout.json            # grey-box camera move for a video reference (Camera reference)
```

<!-- contents -->
**Contents:** When to use a video model · Still first, then motion · Writing the motion prompt · Keeping characters consistent · Camera reference: a 3D move the model copies · Several pictures in one clip (a batch of shots) · What models do badly · Credits · Fixing a shot · Editing a still before you animate it · Joining shots · Sound · Rules and disclosure · No slop with video models · Check before the edit · Stage gates for realistic AI video · Levels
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

## Camera reference: a 3D move the model copies

**On a local model:** the same camera-move.mp4 drives a camera template on the maker's own card (guides/local-ai.md, "Acting it yourself").

For a shot whose camera move must be exact (an orbit round a character, a push-in that ends on a face, a pass behind a pillar), block the room with grey boxes, record the camera in Blender and give that video to the model as a reference. The model copies the move; the picture comes from your start frame and character sheet. Tested on the storybook test shot (2026-12-09): an 8 s orbit round an old clockmaker in a painted attic, the maker's favourite result so far.

**1. Blockout (free).** Write one JSON per shot: the room (walls and a window), boxes for the furniture, a stand-in for each character, a foreground pillar if the shot ends in a wipe, and a camera path. `node scripts/blockout.mjs example` prints a filled-in one; `node scripts/blockout.mjs paths` lists the paths (orbit, push in, pull out, truck, pan, crane, static).

```sh
node scripts/blockout.mjs shot01.blockout.json --out make/shot01
# camera-move.mp4 (the video reference), first-frame.png, last-frame.png, blockout.py (rebuilds it), blockout.plan.json
```

Keep the camera slow and the move single (guides/camera.md). The script refuses what the model will not take: under 24 fps, or shorter than 2 s or longer than 30 s. Open the first and last frames before anything else: the first frame's framing becomes the start frame's.

**2. Start frame (one picture).** Paint over first-frame.png with an image model that takes references: the blockout frame for the layout, the approved character sheet for the face and clothes, and a prompt made of the style prompt, the character card and the location card, all word for word from the bible. The boxes give the framing; the prompt gives everything else. Then the face gate: put the start frame's face beside the character sheet and get the maker's yes before any clip.

**3. The clip (Seedance 2.5 with references).** A start frame cannot go with references on Magnific's Seedance 2.5, so the start frame goes in as an image reference, beside the character sheet, and camera-move.mp4 goes in as the video reference. The prompt says what each reference controls, in the order the tool lists them:

```
Image 1 is the first frame: the room, the layout, the light and the painted look. Start exactly on it.
Image 2 is the character sheet: his face, hair, spectacles, clothes and hands stay like this in every frame.
Video 1 controls only the camera: copy its path, speed and framing exactly. Ignore its grey boxes and colours.
He lifts a tiny gear with tweezers and sets it into the clock movement. Dust drifts in the window light.
Keep the same face, clothes, room and light as image 1.
```

One action, no hype words, under about 80 words; `make.mjs --lint` checks it. Name what the video must not lend: its grey look, its stand-ins, its flat light.

**4. Joining shots with a pillar wipe.** Give shot A a pillar at the end (`"pillar": { "at": "end" }`) and shot B a pillar at the start; the script sizes each so it fills the whole frame and says when the wipe starts and ends. With a pillar the camera eases in only (or out only, at the start), so it passes the pillar at full speed: the wipe takes a few frames, not a second of plain wood. For shot B, paint the start frame over clear-frame.png, the first frame the pillar has left, because the first frame is all pillar. In the edit, cut on a frame where both clips show only the pillar; colour-match B to A first (`grade.mjs --match`), since the two painted pillars must read as one.

**What it really cost** (Magnific, 2026-12-09; check the tool's own estimate before spending, prices move):

| Step | Credits |
|---|---|
| Character design, 2 options (Nano Banana 2) | 150 |
| Character sheet from the chosen design | 145 |
| Start frame painted over the blockout (Nano Banana 2) | 75 |
| Seedance 2.5, 720p, 8 s, one video reference | 4,160 |
| The same at 1080p | 8,640 |

A finished 720p shot came to 4,530 credits with no retakes, about 520 credits a second of clip. Video references raise the price over plain image-to-video, so draft the move first with a cheaper model that takes references (Seedance 2.5 Flash or 2.0 Fast, guides/models.md) and pay for 2.5 only once the move is right. State the price, run `spend.mjs --check`, and log it with `spend.mjs --add`. For a series, `series.mjs budget` totals every episode before episode 1.

**What still needs a person:** the face gate on every start frame, the audit of every clip at 4 frames a second (face drift, hands, things that appear from nowhere), and the choice of the cut frame in the wipe.

## Several pictures in one clip (a batch of shots)

Some models take many reference pictures and make one clip with hard cuts between them. Use it for a still-picture story: it costs less per shot than one clip per picture, and is less exact than one clip per shot.

- **Five pictures make one 15 s clip, 3 s each.** Scenes 1 to 5 are clip 1, 6 to 10 are clip 2, and so on.
- **The last batch may be short.** Split its 15 s by how much each scene matters. Never repeat a picture to fill the time.
- **Number the references from 1 in every batch.** In each clip the first picture is @image1 again, not @image6.
- **Open the prompt with the rule:** a 15 s film from @image1 to @image5 in exact order, each one a separate full-screen shot, never a collage. Keep faces, style, backgrounds, light and grade as in the pictures.
- **One block per shot:**

  ```
  SHOT 01 — 00:00–00:03 | @image1
  She looks up from the letter; her breath catches; candle light flickers on the wall.
  Camera: slow push-in.
  SFX: paper rustle, a faint wind.
  ```

  Each shot has one main action plus small life (breathing, blinking, hair, cloth, dust, flame). Its camera move comes from the menu in `guides/camera.md`, chosen for what the shot must say. The SFX line is a note for the edit: the clip itself carries no voice, music or text, and its own audio is never the soundtrack.
- **Never morph one picture into the next.** Every change of picture is a clean cut at the exact time written. No shot is skipped, merged, repeated or reordered.
- **End with the clip's facts:** 15 s, 9:16, the style name. Save the clips as `clip01.mp4`, `clip02.mp4`… in story order.
- Each shot block passes `make.mjs --lint` on its own: the word limit counts per shot, not for the whole prompt.
- **Price it per clip and pilot one batch first.** Seedance 2.5 through Magnific is about 2,200 credits per 5 s (`guides/models.md`), so about 6,600 per 15 s clip and about 40,000 for a 28-scene story in six clips. State it and run `spend.mjs --check` before the first clip.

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

No credits at all: the same method runs on the maker's own graphics card with open models (Wan 2.2 and others through ComfyUI, `local.mjs`); what fits which card, and each model's licence: `guides/local-ai.md`.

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


### Repair a face locally

When a clip is right except for a few moments where the face drifts, repair those moments on the maker's own card instead of paying for the whole clip again. `face.mjs` writes a report of which moments fail; `facefix.mjs` sends only those frames through a face-restore template against the approved reference. It rebuilds the clip with its own timing and sound, keeps the original, and runs the face gate again.

```
node scripts/face.mjs cast/face.jpg shots/03.mp4
node scripts/facefix.mjs shots/03.mp4 --report shots/03.mp4.face.json --ref cast/face.jpg --template face-restore --project . --cast M1
```

- **The template is the maker's own.** It needs a restore add-on in ComfyUI (for example a crop, restore and blend-back add-on). Add it once: `node scripts/local.mjs templates add face-restore <exported file> --slots image=<node>.image,ref=<node>.image`.
- **A real person's face** is changed only with their consent on the rights sheet. `--project` and `--cast` let the script check it.
- **If the gate still fails** after repair, redo the shot from its still. Under the reel gates, a still that fails the face gate is always redone, never repaired.

Built from: [Carasibana/ComfyUI-H3-FaceRefine](https://github.com/Carasibana/ComfyUI-H3-FaceRefine) (MIT), crop, restore and blend back; [wildminder/ComfyUI-KEEP](https://github.com/wildminder/ComfyUI-KEEP) (Apache-2.0), restore without flicker across a clip; [cosmicrealm/ComfyUI-Flux-FaceIR](https://github.com/cosmicrealm/ComfyUI-Flux-FaceIR) (Apache-2.0), still repair; [Pixelailabs/ComfyUI-H3-FaceFix-PixelAILabs](https://github.com/Pixelailabs/ComfyUI-H3-FaceFix-PixelAILabs) (MIT); ideas only: [luxdelux7/ComfyUI-Forbidden-Vision](https://github.com/luxdelux7/ComfyUI-Forbidden-Vision) (AGPL-3.0), [Merserk/ComfyUI-Ultimate-Face-Fix](https://github.com/Merserk/ComfyUI-Ultimate-Face-Fix) (AGPL-3.0), [Gourieff/ComfyUI-ReActor](https://github.com/Gourieff/ComfyUI-ReActor) (GPL-3.0; only ever to put a character's own approved face back).

## Editing a still before you animate it

Method rewritten from prompts collected in samuxbuilds/awesome-prompts (MIT; each prompt credited to its own author there). Write every edit prompt in four parts:

1. **Keep:** what must not move (face and expression, hair, body, clothes and colours, background, light, composition, art style).
2. **Change:** one thing, and where it is.
3. **Fill:** what goes in any gap, using the light, perspective and texture already there.
4. **Out:** the frame size.

Common jobs: widen a picture to 16:9 or 9:16 (extend the scenery, add no new subjects, match the light); remove passers-by (fill with the surface behind them); translate signs or speech bubbles (keep the font weight and the surface: wall paint, grease, paper grain); lift a product onto a studio set (remove hands and clutter, keep the label exact). Feed the result back in for the next change; never stack several changes in one prompt. A character's face still follows `guides/characters.md`: always from the fresh references, never an edit of an edit.

## Joining shots

- **End frame to start frame:** use the last frame of one clip as the start still of the next for a continuous move.
- **Cut on action:** end a clip in the middle of a movement and start the next shot in the same movement.
- **Match the colour** of all clips to one hero shot: `grade.mjs --match` (see `guides/colour.md`).
- **One frame rate** for the whole video; convert all clips to it.


### Long takes on a local model

A take longer than the model makes in one go is built from segments, each starting on the last frame of the one before:

```
node scripts/local.mjs chain plan.json --image start.png --template extend --out take.mp4
```

- **The plan:** `plan.json` is a list of segments, each `{ "prompt": "she opens the door", "seconds": 4 }`, one action each. Every segment's seed is kept in `chain.json`.
- **Every join is measured:** the picture's step at each join is compared with the take's usual frame-to-frame step. A join that jumps stops the run and names the time. `node scripts/local.mjs seams film.mp4 --at 4,8` measures the joins of any film.
- **Redo only what failed:** `--redo 3` keeps segments 1 and 2 and makes segment 3 and the ones after it again (each depends on the last frame before it). A redone segment gets a new seed, so it really comes out different; `--keep-seed yes` keeps the planned one.
- **Loops:** `--loop yes` gives the last segment the first frame as its end frame, so the take closes on itself (the template needs an end-frame slot).
- **Transitions:** a template that takes a start and an end frame also makes a generated move between two shots.

Built from: [stuttlepress/ComfyUI-Wan-VACE-Prep](https://github.com/stuttlepress/ComfyUI-Wan-VACE-Prep) (MIT), extending and joining on frames; [harlixay7/Kinoloom](https://github.com/harlixay7/Kinoloom) (MIT); [supElement/ComfyUI_MinimaxH3_AutoContext](https://github.com/supElement/ComfyUI_MinimaxH3_AutoContext) (Apache-2.0), continuity anchors; [ZenHG/ComfyUI-H3-Latent-Relay](https://github.com/ZenHG/ComfyUI-H3-Latent-Relay) (MIT); [jdnichollsc/seam](https://github.com/jdnichollsc/seam) (MIT), transitions; [Saganaki22/ComfyUI-VDN-H3](https://github.com/Saganaki22/ComfyUI-VDN-H3) (Apache-2.0); ideas only: [1113800942/comfy-h3md-director](https://github.com/1113800942/comfy-h3md-director) (AGPL-3.0, only failed seconds made again), [NikoDemon80/ComfyUI-H3-Motion-Context](https://github.com/NikoDemon80/ComfyUI-H3-Motion-Context) and [seesee75-commits/ComfyUI-MiniMaxH3-Director](https://github.com/seesee75-commits/ComfyUI-MiniMaxH3-Director) (GPL-3.0, motion carried across joins), [Artificial-Sweetener/WhiteRabbit](https://github.com/Artificial-Sweetener/WhiteRabbit) (AGPL-3.0, loops), [pixelaigc/ComfyUI-MiniMax-H3-pi-H3-Workflow](https://github.com/pixelaigc/ComfyUI-MiniMax-H3-pi-H3-Workflow) (no licence).

## Sound

**A talking character made locally:** `local.mjs talk` (guides/local-ai.md, "Talking heads"), checked for lip sync with `sync.mjs --mouth`.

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

## Stage gates for realistic AI video

For any AI video of a person doing real work (a repair, a build, a recipe, a craft), one rule sits above the rest: **the viewer can tell what changed, who changed it and how it happened.** A plain shot of someone doing the work convincingly beats a cinematic shot with a missing step. The model fills in everything you leave out (the face, the room, the tools, the order of the steps, the light) with the average of every AI video: golden light, a clean person posing, a wall that crumbles at a touch, a tool from nowhere. So decide it all first, and ask of every picture and clip: *if a real person did this and a phone propped up nearby filmed it, what would we see?*

Each stage ends with a check; do not start the next stage until it passes.

1. **Plan before you generate.** What the video is, who it is for, the one feeling it leaves. Write the real process first, including setup, fastening, drying and checks wherever they change the result, in the order a tradesperson would use: fix the cause, not only the surface; clear or cover the area before spraying; pull old nails before new board goes on; the right tool, held the way people hold it. A beat sheet, one line per shot: what is in the hands, where it came from, where it goes next. Real effort: walls do not fall at a touch, results take many strokes, the mess grows and never resets. AI only for shots you cannot film or draw; text, logos, numbers and charts go in the edit. *Check: a stranger reads the beat sheet and says "yes, that's how it really happens".*
2. **Lock the character and the world.** A character card (face shape, eyes, hair and parting, skin, body, outfit, one detail such as hoops or a scar) pasted word for word; front, three-quarter and profile references given on every still; a location card (walls, floor, fixtures, window, light source) pasted every time; a kit list with a home for every tool (the tote by the door, the bucket by the wall, gloves and mask in the clean kit), so tools come out of the kit and go back to it. Dirty jobs get work clothes, and the dirt fits the job (white dust for drywall, wet patches for plumbing). *Check: someone could recognise the person and the room from the cards alone.*
3. **Stills first, always.** Every start still made fresh from the references with the best image model to hand, never an edit of an edit (each edit drifts the face). Plain prompts: plain light (a ceiling bulb, an overcast window, a work light), sweat, flyaway hair, pores, cords, offcuts, footprints, a handmade result a little uneven; a focused or tired face, never a pose. Never write phone, camera or tripod in a still prompt: the model draws them. End a realistic still with "Real unedited photo, plain light, ordinary colours, mild noise. Fills the entire frame edge to edge, no border." `make.mjs --lint "..." --still` checks it. *Check, the face gate:* `gate.mjs face still.png ref.jpg` puts the still beside the references; same face, hair and body? five fingers and a real grip? no border, rounded frame or warped corner? Then all the stills on one sheet: the same room (a new angle that looks like another room is cut), the same outfit, dirt and progress only moving forward. **No clip until every still passes and the maker says the face is theirs.**
4. **Motion prompts.** One clip, one camera move and one action, under 60 words, in the order camera, action, what else moves, what stays: "The camera stays still. She scrapes the wet drywall off the studs in slow, heavy strokes; chunks fall onto the drop cloth. Keep the same face, hair, clothes, room and light as the start frame." "Left hand steadies the square while the right hand draws one line" is easier to make and to check than "measure and cut the board". Slow, simple moves, an angle a person could set up, the point of contact in frame; one or two people; unwanted things in the negative field. Animate the hardest shot first and approve it before the rest. *Check: `make.mjs --lint` finds no hype words, no list of actions, no text or logos.*
5. **Check every clip frame by frame.** `gate.mjs clip clip.mp4` lays it out at 4 frames a second. Cut or retake on: face drift, an extra person or stray hand, melting, a pop-in, floating, fake contact, a pose snap or a look at the camera, wrong physics, a glossy look, a change before the tool arrives. Then watch it at normal speed, pausing where the tool touches the material: is the grip right, does the other hand steady the piece, does the material change only after the action? Small pauses and re-grips stay. Keep the two good seconds. Three failed tries: change the shot (wider, another angle, hide the hands), never a fourth rewording. State the price before every retake.
6. **Edit for a human feel.** The hook in the first second: the result or the problem, with the person visible. The pace of a real timelapse: the first stroke or cut at normal speed so the viewer learns the movement, the repeated middle at 2 to 8 times with light motion blur (`setpts`, `tmix`), back to normal speed when the technique changes, for a check or a fix, and an ending at real speed on the finished job. Waiting (glue, plaster, paint) shows the application, then a caption with the real wait ("4 hours later"). Speed only after the clip has been reviewed at normal speed; speed never hides a broken motion. Hard cuts, rhythm that varies, the end frame of one clip leading into the next (the last frame as the next start still, or Extend), tools where they were left. Colour matched to one hero clip; plain light, ordinary colours, very light grain (`noise=alls=2` at 4K), a slight hand drift, no movie grade. One frame rate; 2160x3840 for a vertical 4K export. `gate.mjs cut a.mp4 b.mp4` shows both sides of a cut: same outfit and dirt, the object facing the same way, the same stage of work or a time jump a viewer can account for.
7. **Sound.** Never the model's own audio. A voice in short plain lines, loud and clear; room tone under every shot; real tool sounds (sanding, scraping, drilling, a tool set down) landing when and where the action happens.
8. **Final check: would anyone comment "AI"?** A frame strip of the whole video with the face checked against the reference on every frame of the person. Watch once muted at normal speed: can you follow the work from setup to result? Once as a stranger scrolling, with sound. Once at publishing speed: are the important actions still visible? Cover the captions: could this frame come from any other AI video? Then it is not specific enough. Check every caption and label separately. The thumbnail is a real frame with the face visible and the text clear of it. Label AI where the platform asks. **The last test:** could someone who has never done this job explain the order of the work from the video? If they can only describe the result, find the missing shot.

### A shot brief for every clip

`gate.mjs brief` prints the form; fill one per clip in `shots.md`, and `gate.mjs briefs shots.md` checks that every part is there, each clip has one main action, and each start carries on from the last end.

```
## Shot 04
Starting state: Unmarked board flat on the bench. Same rolled denim sleeves and square as the last clip.
Visible action: Left hand holds the square against the board edge. Right hand draws one line, then lifts the pencil.
Ending state: One line is visible. The board stays in place.
Camera and pace: Fixed overhead view at normal speed. Both hands and the pencil tip stay in frame.
Reject if: The line appears ahead of the pencil, the square shifts without being moved, or the sleeves change.
```

Track the object from brief to brief: marks, holes, screws, scraps, wet surfaces, clamps and debris carry forward, and every new change needs a visible cause or a labelled time jump.

### Hard rules

- No clip before the face is approved, and no still made from another still.
- No skipped step, impossible grip or object that changes by itself left in: regenerate the shot, or film that insert on a phone with matching framing when it keeps failing. Never hide it with speed.
- No hype words in prompts. When in doubt about a frame, cut it.
- The price is stated before every spend.

## Levels

**First video.** Use the model for two or three shots only, each from an approved still, one move and one action each. Everything else filmed or drawn in code.

**Getting good.** A character card and a light card for every scene, prompts from `make.mjs --video`, linted, a pilot of the hardest shot, drafts at low resolution, colour matched to one hero shot.

**Pro.** Reference sheets per character, shot lists that hide what drifts, end-frame to start-frame continuity, a measured record of tries and credits per kind of shot, and AI shots that sit unnoticed between filmed and drawn ones.

For AI clips that must land on the narration word by word, see "Flat-ink 2D world, 3D camera" in `guides/style-kits.md`: pinned keyframes every 0.7 s, at most 9 pictures a take, and retiming each pin onto its word.
