# A person talking, in several takes: the Talk page

**Use it for** a talking video recorded in more than one take: a talk to camera, a lesson, a voice with a picture. **Not for** a finished talk in one take (`tighten.mjs` and `cutjoin.mjs` are quicker) or an AI talking head (`guides/talking-head-ai.md`).

Everything runs on the maker's own computer. The takes are never changed.

## The short way

1. `node scripts/talkcut.mjs propose "project folder"` reads the takes and proposes a cut. Read its lines to the maker, most of all a line that says NO GOOD TRY.
2. `node scripts/studio.mjs open "project folder"` opens Studio. With takes in the project the **Talk** page shows by itself. The maker edits, hears every join and approves there.
3. `node scripts/talkcut.mjs render "project folder"` makes the film, or `node scripts/handoff.mjs "project folder" --from talk --format all` writes the files for an editor app.

**The approval is the maker's own press.** No command gives it. Never call Studio's address, write `talk/approved.json` or mark a join as heard for them. When the cut is ready, say so and wait.

## What goes in the project

- `script.txt`: one spoken line per line. Scripts with `SAY:` or `HEAR:` lines work too.
- `takes/take1.mp4`, `takes/take2.mp4` and so on: mp4, mov, m4v or webm. Sound alone works too (wav, mp3, m4a, flac, ogg, aac), and then the film is a sound file.
- `takes/take1.wav` beside `takes/take1.mp4` is that take's separate microphone. `sync.mjs` lines it up when it was started within one second of the camera. When it was not, drifts or does not match, the camera's sound is used and this is said.
- Word times: `tighten.mjs` finds them with whisperX or whisper.cpp on this computer. A list of `{word, start, end}` saved as `takes/take1.mp4.words.json`, newer than the take, is used first. A take with no words is named and left out.
- `takes/takes.json` holds flubs and keeps. The teleprompter writes it.

## Propose

It finds every try of every script line in every take, and picks one. A try marked as a flub is out. Then come: the try the maker marked keep, the fewest missing, added or different words, the fewest fillers, quiet around it, and the last one said. Each pick has its reason in plain words.

Edges sit on a whole frame in real quiet, measured in the sound, not taken from the word times. A line with no good try is said and left out. It is never filled in. Run it again after a new take: it writes `talk/proposal.json` and never touches the maker's own cut. A word that only sounds like the script's ("tower" for "power") is named, there and in the check.

## Edit by the words

| To do this | Do this |
|---|---|
| Go to a word | Click it, or use the left and right arrows |
| Take words out | Drag over them, or hold Shift and press an arrow. Then press Delete or **Take out** |
| Use another try of a line | Press **Try 2 of 3** at the end of the line, then **Use this try** |
| Move an edge | Drag the red edge in the sound wave. It plays when you let go. Tab to it and the arrows move it one frame, with Shift ten |
| Open an edge again | Drag it out. **Show the whole take** shows all there is |
| Change the order | **Earlier** and **Later** under the wave |
| Undo and redo | Ctrl or Command and Z. Add Shift to redo |
| Play and stop | Space |

**What I changed** lists every edit, and can start again from the proposal. When there are new takes, **Listen to 1 new take** proposes again, and **Bring in the new takes** adds the new tries and leaves the parts in the cut as they are. Parts follow the words of their line, so a line added to the script moves nothing. A take recorded again under its old name is different: its lines take the proposal's parts, and this is said.

## Check

`node scripts/talkcut.mjs check "project folder"` and the page look for the same things: a word cut off at an edge, a word or a moment said twice, a gap, a try that is a flub or belongs to another line, a line that is missing, and a take that changed. The command also measures a separate microphone against its picture again.

**Play every join** plays each join from a second before to a second after. The page counts a join only when that sound really played, not muted and not skipped. Move an edge and that join must be heard again.

A machine can say a word was found. It cannot say it was said right. Never tell the maker that a cut is good because the check found nothing.

## Approve and hand over

The maker writes a few words and presses **Approve this cut** once every join was heard. The words, and anything the check still found, are kept in `talk/approved.json` and sent to you: `node scripts/studio.mjs wait "project folder" --timeout 5`. One changed frame takes the approval back. Undo returns it. A take or microphone that is no longer the file that was heard stops the film and the handover too.

- **The film:** `talkcut.mjs render` writes `out/talk_v01.mp4`, then v02 and so on. Every frame is counted. The sound is joined as `cutjoin.mjs` does it, and is exactly as long as the picture. `sync.mjs` measures the result. To look before the approval: `node scripts/talkcut.mjs render "project folder" --draft yes` writes `talk/draft.mp4`, with its own captions and sound.
- **Captions:** `talk/captions.srt` and `talk/captions.ass`, from the same words. `--burn film` also writes a copy with them in the picture. Corrections made in `talk/captions.srt` are kept: the same cut uses them again, also in the picture, and a changed cut sets them aside under their own name and says so. The words are spelled as they were heard, so check names first: `node scripts/captions.mjs --check "project folder/talk/captions.srt" --script "project folder/script.txt"`.
- **An editor app:** the EDL, Final Cut XML and OTIO files put each part at its place in the full take, so an edge can still be opened there. The joined sound lies under them, in its own file in `edit` that no later film changes.

Loudness, music and the usual checks come after this (`guides/sound.md`, `guides/watchdog.md`).

## Record

**Record a take** on the Talk page opens the teleprompter. R starts and stops, F marks a flub, and the tries of each line are counted under it. Takes go straight into `takes`. **Follow my voice** uses the browser's own speech recognition. It is off, because it may send the sound to the browser's maker. Only the maker ticks it.

## The cut file

`talk/proposal.json` and `talk/cut.json` have the same form. The last 30 versions of each are in `talk/versions`. Every tool checks a file before using it and names what is wrong.

| Field | What it holds |
|---|---|
| `format`, `version`, `kind` | `"odysseus-talkcut"`, 1, and `proposal` or `maker` |
| `fps` | the frame rate as `{ "num": 30, "den": 1 }` |
| `lines` | the script: `n`, `text` |
| `takes` | `id`, `file`, `mark` (what the file is known by), `seconds`, `sound` for a separate microphone, `flubs`, and `words` as `{ "w": "house", "a": 1.7, "b": 1.92 }` |
| `tries` | which words of a take are a try of which line, and what is wrong with it |
| `clips` | the cut, in order: `take`, `start`, `end`, `line`, `try`. Seconds on the clock of the full take |
| `picks`, `missing`, `changes` | the reasons, the lines with no good try, and what the maker changed |

Built from: sirioberati/YouTube-AI-Video-Editing-System (MIT). Ideas only: a proposal apart from the maker's cut, clips as parts of the full take, and playing every edge for the ear. Our own code.
