# The numbers other makers measured: thresholds to check against, by stage

Eighty-seven community video skills (the Subclip directory, plus LumReels, posts.design and REA) were read prompt by prompt against this skill in December 2026. Their methods were already here: the intake, the two stops, the watchdog, the frame sheets, honest verdicts, the brain. What some of them had and this skill did not was a **number**: a line a check can refuse on instead of an eye that may be tired. Those numbers are collected here, in our own words, with the stage that uses each. A number here is a starting line, not a law: the maker's own measurements (`guides/faults.md`, "How to use the catalogue") replace it once they exist.

Calibrated against the maker's own approved films in evals/calibration.md; where they disagree, that file wins.

Each row says what to measure, the line, and what runs it today: a script of this skill, or **eye** (the department sheet) until a script measures it. In 3.50.0 four eye rows became scripts: retakes, fillers and gaps (`tighten.mjs`), the loop seam (`review.mjs --loop`), the music-led hits (`cues.mjs --music-led`) and the stricter app safe zone (`qc.mjs --strict-safe`). An eye row is a gap this skill knows about, not a gap it hides.

<!-- contents -->
**Contents:** Edit (talking footage, podcasts, interviews) · Edit (code films, explainers, launch films) · Sound · Words on screen and safe areas · Script and pace · Make (AI pictures and clips) · Delivery · Where the numbers came from
<!-- /contents -->

## Edit (talking footage, podcasts, interviews)

| Measure | Line | Runs it |
|---|---|---|
| A retake: the same sentence said twice in a row | The last take wins; the earlier ones go | `tighten.mjs --check` (a sentence said again within 10 s; a line the script repeats is kept) |
| A filler (um, uh, a restart) | Cut; its caption is dropped, never shown | `tighten.mjs --check` (um, uh, er, a cut-off word, a doubled word the script does not double) |
| A gap between sentences | Over 0.7 s on a vertical Short, over 1.0 s on a wide talk (calibrated on edited finals; the borrowed line was 0.6 s) is tightened to about 0.25 s; a comic beat or the pause before a number stays | `tighten.mjs --check` (keeps a pause before a number word and a `[beat]` the script marks); `mix.mjs --check` dead air |
| A trim at a cut | 0.15 s of air on a vertical clip, 0.30 s on a wide one; the first word is never clipped | `tighten.mjs` cut list (the air after, 0.05 s before the next word) |
| Speeding the audio to fit a length | Never; cut words instead | `provenance.mjs` (a re-timed voice re-opens the edit) |
| A clip for a Short cut from a long talk | 20 to 60 s; it stands alone, has one idea, a hook in its first line and an ending that lands; ad reads and intros are dropped | eye, scored 1 to 5 on each of the four |
| A face under a caption | The caption sits below the chin's lowest usual point plus 6% of the frame, clamped to 70 to 80% down; the reframe follows the face smoothly, never chasing it keyframe by keyframe | `qc.mjs` safe area; eye for the face |
| Lead-in and tail | About 1.0 s before the first word, 0.15 s after the last | eye |

## Edit (code films, explainers, launch films)

| Measure | Line | Runs it |
|---|---|---|
| A cut rate for a fast story reel | 63 to 93 cuts a minute, no picture under 0.4 s (that format only; this maker's approved Shorts run 4 to 27 changes a minute, see evals/calibration.md) | `framegate.mjs audit` (the 0.4 s skip); `pace.mjs` for the rate |
| Something new on screen | Every 1.5 to 3 s in an explainer; a label pops within 0.3 s of its word and holds at least 1.2 s | `frames.mjs` LAZY (2.5 s); `captime.mjs` for a captioned label |
| A number on screen | Reaches its value by the spoken word, never before; a word is never on screen before it is said | `match.mjs`; eye |
| Shot sizes | Five sized shots per 10 s block; two shots next to each other are never the same size; a return to a place comes closer than the last time | eye (storyboard artist) |
| A flat run | No more than 3 identical frames in a row inside motion; the last shot is no more than 25% of the film; an end card held no longer than 1.4 s | `frames.mjs` FREEZE; eye for the two lengths |
| UI text size | At least 4% of the frame height; about 25 readable words in a frame at most | `ocr.mjs` min text height; eye |
| One hero per frame | One thing the eye lands on; a frame with two heroes is two shots | eye |
| Motion on twos | Hand-drawn looks step at 12 changes a second (each drawing held two frames at 24) | `render.mjs --hold 2` |
| A loop seam | The last frame joins the first: the step from last to first is no more than twice the median step between frames, or 1.5 times its neighbours; check frames 0, 1, last and last-but-one | `review.mjs --loop` (the watchdog runs it on edit and finish when the brief says loop) |
| A cut on a beat | Snapped to the nearest frame; the cut frame is checked at plus and minus 2 frames; a beat the detector is under 0.6 sure of is replaced by a cut on the phrase | `cues.mjs` window; eye |
| A hit sound on a cut | The whoosh starts 0.2 to 0.6 s before the cut and lands on it; at least 70% of the cuts that matter carry a hit | `cues.mjs` (refuses under half); `cues.mjs --music-led` refuses under 70% and a whoosh starting under 0.2 or over 0.6 s before its cut |
| Easing | An entrance is 30 to 50% longer than its exit; a stagger totals under 500 ms; a close is quicker than an open (250 ms open, 150 ms close for a menu; 400 in, 350 out for a panel); overshoot on entrances only | eye (motion designer) |
| Arrival | An object arriving from oversize starts about 3.5 times its final size; it decelerates to land and accelerates to leave; cut on motion, never on rest | eye |

## Sound

| Measure | Line | Runs it |
|---|---|---|
| Loudness and peaks | -14 LUFS integrated, true peak at or under -1.0 dBTP for YouTube and Reels (the line mix.mjs enforces; -1.5 only as spare headroom before a re-encode); -12 LUFS is the louder line some Shorts channels use | `mix.mjs --check` |
| Music under the voice | 4 dB under is too loud, 25 dB under is inaudible; 12 LU clear is the floor | `voiceclear.mjs` |
| Silence | No stretch over 0.6 s inside a line; room tone under every shot | `mix.mjs --check` |
| Overlapping effects | Two hits within 80 ms of each other read as one smear | `cues.mjs --music-led` (at a cut); eye elsewhere |
| A hit on a music beat | Lands at 0 ms on hard hits; an entrance may lead the beat by 40 to 190 ms | `cues.mjs` |
| The model's own clip audio | Never the soundtrack | eye (sound designer) |

## Words on screen and safe areas

| Measure | Line | Runs it |
|---|---|---|
| Caption length | 1 to 4 words a page on a vertical reel, never ending on a function word; one size for the whole film; no commas, periods or quotes | eye (caption designer); `captime.mjs` for timing |
| Caption timing | Within 120 ms of its word on a story reel; 0.3 s is the refusal line | `captime.mjs` |
| Safe zone on 1080 by 1920 | Everything that must be read inside x 60 to 960, y 160 to 1420; under the stricter app overlays, x 71 to 1027, y 347 to 1426, and below y 868 only x 71 to 886 | `qc.mjs` safe area; `qc.mjs --strict-safe` (every caption and title box the OCR reads; the watchdog runs it on finish) |
| Safe zone on 1920 by 1080 | Keep text off the bottom 12% unless it is the caption rail; the one caption rail sits in the bottom 80 px centre span and nothing else parks there | `qc.mjs` |
| A word over a face | Never; captions move, faces do not | eye; `face.mjs` boxes when they exist |
| A thumbnail | Readable at 25% size; the hook words sit lower-middle where the grid does not crop | `ocr.mjs` thumbnail check; `thumb.mjs` |
| Digits in speech | Numbers are written as words in the voice script and as digits on screen | `say.mjs`; `script.mjs --check` |
| A word repeated | No word twice within six words of narration unless it is the subject | eye (writer) |

## Script and pace

| Measure | Line | Runs it |
|---|---|---|
| Speaking rate | 2.5 to 2.9 words a second for an explainer (150 to 175 a minute); 220 to 260 a minute for a deadpan fast format; 80 to 90 sung words a minute | `script.mjs --check`; `pace.mjs` |
| A 10 s block of narration | 20 to 23 words, 7.8 to 9.5 s of speech, so the block breathes | `pace.mjs` |
| A beat | 6 to 12 s spoken, one picture, one idea; 45 to 60 s is 6 to 8 beats | `coldread.mjs` |
| A hook | Reads with the sound off in the first 3 s; under 8 words when it is text; the result or the subject is visible in the first second | `coldread.mjs`; eye on frame 0 |
| A code film's end | A loop closes 1.2 s after the last word; nothing is still moving when a scene ends | eye |
| Facts | Two sources for every fact in a history or science piece, opened on the day, with a "left out" list for what could not be backed | `facts.mjs --check`; `sources.mjs` |

## Make (AI pictures and clips)

| Measure | Line | Runs it |
|---|---|---|
| References per locked character or product | 5 to 8 pictures, or a sheet of 8 panels; one still is never a sheet | `lookgate.mjs test`; the dailies sheet |
| Generations per finished 30 s film | About 10, with about 15% kept for retakes; a retake changes one thing and is tried twice at most, then the shot changes | `spend.mjs` cap; the three-tries rule in `guides/faults.md` |
| A batch | Four at a time, each with a written "judge on" list before it is looked at | `lookgate.mjs`; eye |
| A clip that comes back short | Check the imported length against the plan before cutting on it; a model may return fewer frames than asked | `export.mjs --check` lengths; `framegate.mjs edl` |
| A plate as a start frame | Never: a character sheet as the first frame shows the grey sheet for a second | eye (dailies supervisor) |
| A relit still before a relit clip | The light is a setup table (key, fill, practical, window), tested on one still, not a grade applied after | `lookgate.mjs test` |

Blender shots (`guides/blender-recipes.md`):

| Measure | Line | Runs it |
|---|---|---|
| Odd one out held | About 2 s alone before the payoff | eye; the shot's Check frame |
| Callout reveal | Dot, then line over 12 f, then label; next callout 18 f later | eye |
| Window lights in a night city | 30 to 60 percent on | eye |
| Network edges | 3 to 4 per node | eye |
| Evidence items on one board | 6 to 9 | eye |
| Light table emission | 1.5 to 3 | test still |
| Label cap height at 4K | 1.8 percent of frame height or more | `ocr.mjs`; eye |

Still-picture stories (AI stills cut into a narrated Short):

| Measure | Line | Runs it |
|---|---|---|
| Scenes in a still-picture story | 20 to 30 for 60 to 90 s; 170 to 200 words of narration | `script.mjs --check`; eye |
| Pictures per multi-shot clip | 5 per 15 s, 3 s each; the short last batch split by importance, never padded with a repeat | eye; `framegate.mjs cuts` |

## Delivery

| Measure | Line | Runs it |
|---|---|---|
| A phone copy | Under 29 MB for a messaging app; the platform copy at the platform's own limit | `export.mjs --check` |
| One frame rate | The whole film at one rate; a resample is a judder | `export.mjs --check` |
| A blind rater | A fresh reader who has seen nothing scores the film row by row; GOOD needs every row at 7 of 10 and about three quarters of the total; three rounds of its top fix at most | `critic.mjs run` (the early-screening critic) |
| Self-certification | A "checked" with no file, number or timecode behind it is not a check | the watchdog's evidence rule |

## Where the numbers came from

LumReels, posts.design, REA and the Subclip community directory of 87 skills, read in full on 2026-12-08: in particular the cooked edit numbers (ai-video-editor-cooked), the six frame gates and 53 measured eases (motionmaxxing), the cue sheet and warning list (earshot), the beat map rules (cut-to-the-beat), the caption zone and lead-in (long-to-shorts), the seam rule (perfect-loop), the shot-size rule (faceless-channel-video), the duration and easing tables (motion-design-principles, transitions-dev), the safe zones (trendjack-animator, motion-reel-studio, tvhead-story-looks), the asset and batch rules (commercial-pipeline, ugc-ad-director) and the rater (stickman-whatif-studio, story-video-studio). Each is named in CREDITS.md; the numbers are facts, the words are ours, and no text of theirs is included.
