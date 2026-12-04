# Direction guide

The style decides how a video looks. The director decides everything else: what the video is really about, what is shown and what is hidden, in what order, from where, for how long, and how it sounds. Two people can use the same style, the same script and the same pictures and make two different films. The difference is direction.

If you make videos alone, you are the director. This guide shows how to direct on purpose, and how to borrow the method of a famous director without copying their films.

```sh
node scripts/find.mjs --director list
node scripts/find.mjs --director nolan
node scripts/find.mjs --video stick-figure --subject "why bridges collapse" --seconds 60 --director nolan
node scripts/script.mjs --director villeneuve --seconds 60
node scripts/rank.mjs --idea "why bridges collapse" --for youtube --goal explain
```

## What a director decides

| Stage | The director's question | Bad default |
|---|---|---|
| Idea | What is this really about, underneath the topic? | The topic is the meaning |
| Story order | In what order does the viewer learn things, and what is held back? | Start at the beginning, end at the end |
| Point of view | Whose eyes are we looking through? | Nobody's: a floating camera |
| Camera | How close, how high, how still, and why? | Every shot moves "to keep it interesting" |
| Light and colour | What does the light feel like, and what is the one accent colour? | Teal and orange because it looks "cinematic" |
| Time | How long does each shot stay, and where does time stretch or jump? | Every shot the same length |
| People | What does each person do in this moment? One action, not an emotion | "Look sad" |
| Sound | What do we hear before we see? Where is the silence? | Music from start to end |
| Ending | What should the viewer feel and do in the last five seconds? | "Thanks for watching" |

## Write the vision first

Before the script, write one page. Keep it beside you for every decision. If a choice does not serve the vision, cut it.

1. **The vision in one sentence.** Not the topic: what it means. "Bridges do not fall in a second; they fall over forty years and we only see the last second."
2. **The feeling.** One or two words the viewer should feel at the end: awe, unease, warmth, anger, relief.
3. **The viewer's path.** What they believe at the start, what they believe at the end, and the moment it flips.
4. **Three rules and three nevers.** "Every shot shows a human for scale. Time stamps on every timeline. Silence before the reveal. Never a drone shot. Never music under the facts. Never a stock clip."
5. **Two directors and one outside reference.** For example Christopher Nolan's timelines, Denis Villeneuve's scale and silence, and a painting or a song. Three references, not ten.
6. **The one image.** The picture that would be the poster. Every other shot leads to it or away from it.

## Direct the story order

The same facts in a different order are a different film. Choose the order, do not inherit it.

| Order | How it works | Use it when | Directors who use it |
|---|---|---|---|
| Straight line | Start to finish | The process is the pleasure | Fincher, Wiseman |
| Effect first | Show the result, then how it happened | Disasters, mysteries, crimes | Nolan, Errol Morris |
| Cross-cut timelines | Two or three times of different lengths, cut together, meeting at the end | The cause is slow and the moment is fast | Nolan, Soderbergh, Gerwig |
| Chapters out of order | Titled parts, not in time order | Several players and one event | Tarantino |
| Suspense | Tell the viewer the danger, then make them wait | Deadlines, risks, failures | Hitchcock |
| Slow burn | Calm, one thing wrong, getting closer | Dread, mysteries, the unknown | Villeneuve, Peele |
| Rise and fall | Peak first, then how it was built and how it broke | Companies, people, empires | Scorsese, Kapadia |
| Frame story | A teller and a tale inside it | History, legend, family | Wes Anderson |
| Loop | The ending is the start, changed | Shorts, cycles, systems | Gondry |

Rules for any order that is not a straight line:

- **Label every timeline:** a date, a colour, a texture or a place. A viewer who is lost leaves.
- **Plant before you pay.** The fact that explains the ending must be visible earlier. A twist that hides information is a cheat.
- **The ending re-reads the opening.** Bring back the first shot, so the viewer sees it with new eyes.

## Direct the camera

Every camera choice answers "why". If you cannot say why, keep the camera still.

- **Distance is emotion.** Wide shows where we are and how small people are. A close shot puts us inside one person. Change distance when the feeling changes, not at random.
- **Height is power.** Looking up makes something stronger; looking down makes it trapped or small.
- **Movement needs a motive.** The camera moves because someone moves, because we discover something, or because the feeling grows. A slow push-in says "pay attention"; a pull-out says "now see the whole".
- **Point of view.** Decide whose eyes we share in each scene. Cut from a face to what it sees, and back.
- **One rule held for the whole video** beats ten clever shots: all centred, or all handheld, or all from above.

See `guides/storyboard.md` for shot sizes, angles and moves, and `guides/lighting.md` for light.

## Direct time

- **Shot length is a choice.** Long shots ask the viewer to look; short shots push them on. A video where every shot lasts three seconds feels like a slideshow.
- **Hold the important shot longer than feels safe.** Villeneuve and Tarkovsky hold for many seconds; even on a Short, hold the reveal for two.
- **Stretch the decisive moment** with several short cuts of the same second (Hitchcock). **Compress** the boring parts with a fast montage (Edgar Wright, Aronofsky).
- **Speed up towards the end** when timelines meet; slow down after the climax.

## Direct every second: keep them watching

A long video loses people in the quiet parts. The plan from `find.mjs --video` is built so there are no quiet parts. From 20 seconds up, every plan has this shape:

1. **Triple hook, first 4 seconds.** Context (say and show the subject), Lean (tip the viewer one way), Snapback (tip them back, with a hard picture change). See `guides/script.md`.
2. **Loops, one every 10 to 15 seconds.** Each loop is Stakes > Question > Headfake > Rehook. The headfake is the peak: the biggest change of picture, camera and sound. The stakes shot after a rehook is the release: calmer, so the next peak can climb.
3. **Each loop is bigger than the last.** The plan names how: the everyday case, then more at stake, then closer to the viewer, then faster, then stranger, then a hidden cause, and so on. Never the same loop twice.
4. **Payoff and tease.** The payoff closes the first question with the biggest image. The tease opens the next video.

Every shot is labelled with its role and an intensity out of 100. It starts at 70, climbs, and the payoff is 100. The style's own beats (for stick figure: the wrong answer, a question, a better wrong answer, the example that breaks it, the learner says it right) decide what each loop is about, and its signature move lands on every peak.

A 2-minute plan has about 40 shots of 1 to 5 seconds, all different lengths. That is normal: five shots of the same length in a row feel machine-made, and the check below fails them.

### One moment per shot, frame by frame

Under the story, the plan prints an **action sheet**: for every shot, one row per object (subject, prop, background, camera, text, sound) with the time and frame of each key. Each strike has four keys:

- **Anticipation:** a small move the opposite way, 2 to 4 frames.
- **Release:** the action itself, on the stressed word of the voice line.
- **Shock:** the overshoot past the pose, and on a peak the camera punch, the hit sound and the reveal in the background, all on the same frame.
- **Settle:** back to the pose and hold, with a blink or a breath so it stays alive.

Move a strike to the real voice word once you have the voice recording; keep the gaps around it. Words on screen are drawn into the picture and point at the thing they name, never a pop-up card. See `guides/storyboard.md` for how to read and edit the sheet, and `examples/bridges-2min.md` for a full 2-minute example.

### Check it before and after you build

```sh
node scripts/sheet.mjs stick-figure --subject "why bridges collapse" --seconds 120 --json sheet.json
node scripts/pace.mjs sheet.json
node scripts/pace.mjs film.mp4
```

The check fails when there is no triple hook in the first 5 seconds, more than 15 seconds between two turns, more than 4 seconds where nothing changes, or five shots in a row of about the same length. On a finished film it finds still pictures and even cuts; listen for the rehooks yourself.

## Direct people

Whether it is you on camera, a voice actor, a friend or an AI character:

- **Give actions, not emotions.** "Put the cup down and do not look at her" works; "be sad" does not.
- **One thing per take.** One action, one look, one line.
- **Say why, not how.** "You have just found out the bridge was never inspected" gives a better read than "say it more serious".
- **For your own voice:** read to one friend, stand up, and do the hook three times. Keep the take with energy, not the cleanest.
- **For AI characters:** one action per clip, the same description of the face and clothes every time, and the approved still as the first frame. A director's job with AI is continuity: same face, same light direction, same world.

## Directed like...

Every director in `scripts/directors.json` is a full set of directing rules: vision, a five-beat story shape, camera, light, editing, sound, words, people, signature moves, how to use it in an explainer and in a Short, what to avoid, and checks. Add one to any style:

```sh
node scripts/find.mjs --video watercolor --subject "the life of a river" --director malick
```

The style keeps the look of every frame. The director changes the story beats, adds camera, cut and sound rules, adds a direction line to the key still prompt, and adds checks.

### Examples

| Video | Director | What changes |
|---|---|---|
| Why bridges collapse (explainer) | Christopher Nolan | Opens on the fallen bridge; forty years of small cracks cross-cut with the last ten minutes; one inspection report shown early and explained at the end |
| How a dam holds back a lake | Denis Villeneuve | A silent wide of the dam, a tiny worker at its foot, few words, a low drone, a final scale reveal |
| How a hospital runs at night | Frederick Wiseman | No narrator and no music: long observed scenes of the night shift |
| Life in a retirement town | Lance Oppenheim | Pastel symmetrical tableaux, the residents' own words, a tender score |
| My morning routine (Reel) | Edgar Wright | A two-second montage of tiny actions, a sound on each, the routine paid off at the end |
| The rise and fall of a startup | Martin Scorsese | A freeze frame at the peak, a confessing voice, a fast montage of the money years |
| Which phone is better | Sergio Leone | A stand-off: extreme close-ups of each phone's key number, cut faster, one winner |
| How rent works in a big city | Bong Joon-ho | Staged vertically: the higher, the richer; funny, then a reveal of who pays |
| A history of letters home from war | Ken Burns | Slow moves across photographs, letters read aloud, one returning melody |
| I tried to plan the perfect day | Nathan Fielder | A deadpan plan, a full-size rehearsal, an awkward honest ending |

### Borrow the method, never the image

- Take how they **order** the story, **frame** people, **cut** and **use sound**. Never take their scenes, characters, famous props, music or titles.
- **One director per video.** Two at most: one for the story order and one for the image. More than that is a mix of tricks.
- **Fit the director to the idea,** not to your favourite film. `rank.mjs` ranks every director for your idea, goal and platform from SS to F.
- **Say it in your own words.** "Directed like" is your working method, not a claim. Do not put a director's name in a title or thumbnail to borrow their fame.

## Before you shoot or generate

1. The vision sentence is written and every section serves it.
2. The story order is chosen, and every timeline is labelled.
3. Every camera move has a reason. Where there is none, the camera is still.
4. There is one held shot, one silence and one sound that arrives before its picture.
5. The ending brings back something from the opening.
6. You can name what you took from your reference director, and none of it is their image.

## No slop in direction

- No camera that moves in every shot "to keep it interesting". No drone or orbit in every scene.
- No slow motion everywhere. Slow motion is for one moment.
- No "cinematic" teal and orange, letterbox bars and lens flares stuck on a video with no point of view.
- No copying famous shots, hallways, spinning tops or title designs. Copies read as cheap and can break copyright.
- No story told in the order the research was found.
- No five directors in one video.
- No AI clips joined together with no shot list, no continuity and no reason for the order. That is the slop viewers leave.

## Levels

**First video.** Write the vision sentence. Choose one order (effect first is the easiest win). Keep the camera still unless something moves. Hold the most important shot for two seconds longer. Pick one director from `rank.mjs` and use only their story beats.

**Getting good.** A one-page vision with rules and nevers. Point-of-view cutting. Shot lengths chosen per section. One director's full plan with `find.mjs --director`, adapted to your subject, and the checks passed.

**Pro.** Your own direction, built from many influences, that viewers recognise without your name on it. A vision document every collaborator or AI tool follows, continuity held across every shot, timelines that pay off on rewatch, and sound designed as part of the story from the first draft.
