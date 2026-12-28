# Production: the film-set stages

Most videos made with this skill never need this guide. A faceless explainer, an animated short or an ad drawn in code has no actors, no locations and no shooting days. This guide is for a project that films real people in real places, raises outside money, or goes to cinemas, festivals or the press.

## Choose the road first

Not every project needs every stage. After the intake, think about what the project really is, and set the road:

```sh
node scripts/project.mjs road <project>                                   # the road now, and what the brief hints at
node scripts/project.mjs road <project> --add crew,locations,schedule      # a shoot with actors
node scripts/project.mjs road <project> --skip screen --why "the maker's reason"   # a core stage that does not fit
node scripts/project.mjs road <project> --back screen                      # undo an add or a skip
```

- **A faceless video** (voice over pictures, code-drawn, AI or stock): the 21 core stages, no film-set stages.
- **A talking head or vlog:** the core stages; add `locations` only if it is filmed away from home.
- **An ad with actors, a music video, a short film:** add `crew`, `locations` and `schedule`.
- **Outside money, insurance or paid people:** add `finance`.
- **Cinemas, festivals, buyers or press:** add `deliver`.

Skip a core stage only when it truly does not fit, and write the maker's reason. The intake (purpose), the maker's two stops (light, package) and posting (publish) are never skipped. The maker sees the whole road at Stop 1 and can add or drop any stage.

## The five film-set stages

Each stage has a sheet to fill in and a check. `node scripts/shoot.mjs --sheet <stage> <project>` writes the sheet; `--check <stage>` passes only when every row is filled and safe. Write "not needed" under a heading that does not apply.

| Stage | Agent | Sheet | Covers |
|---|---|---|---|
| finance | line producer | finance.md | money in (investors, grants, crowdfunding, pre-sales) with its paper, tax incentives, insurance, payroll |
| crew | casting director | crew.md | every role cast (audition or reason) with a signed release, the smallest crew that can make it, each with a deal memo |
| locations | location manager | locations.md | each place scouted (owner yes, permit, power, parking, sun and noise), gear owned or rented and insured, sets built or dressed |
| schedule | 1st assistant director | schedule.md, callsheets/ | scenes grouped by place then actor, call, make-up and hair, rehearsal and wrap times, a call sheet per day |
| deliver | distribution manager | deliver.md | the versions (online, cinema package, screener, subtitled, trailer), festival deadlines, the press kit |

## On the shooting days

- **Call sheets:** `node scripts/shoot.mjs --callsheet <project> --day 1` writes `callsheets/day1.md` from the schedule, the cast and crew and the locations. Send it the evening before.
- **Back up every card twice, the same day:** `node scripts/shoot.mjs --offload <card> --to <drive 1>,<drive 2> --project <project>`. It copies to both and checks every file; the card is wiped only when both copies pass and the drives are stored apart. Each offload is logged in `make/offload.log`.
- **Reshoots:** anything the edit cannot fix goes in `reshoots.md` (shot, why, how) and back to the schedule.

## Cinemas and festivals

`node scripts/shoot.mjs --dcp master.mp4` checks the master against a 2K cinema package: 24 fps (or 25, 48), 1998x1080 flat or 2048x858 scope, 48 kHz sound. Then `node scripts/masters.mjs dcp master.mov --title "Name" --type SHR` makes the package through DCP-o-matic (free, open source, installed once). Play it in its player, and test it on a real projector before a festival. For a buyer or a dub, send the stems too (guides/sound.md, "Stems"). Then check the package itself, a folder: `shoot.mjs --dcp <folder>` reads its three lists against each other and against every file (size, SHA-1, JPEG 2000 in XYZ, 24-bit sound, picture and sound the same length). A package that lost one byte on a USB stick is named before the cinema finds it.

**Festivals.** `deliver.md` has a row per festival: the deadline, the premiere rule, the longest running time and the subtitles, read on the festival's own page. The check refuses a world premiere for a film that is already public, a film over the length, a missed deadline, and a festival that wants subtitles when none are ready. It cannot read a festival's page for you.

The press kit: a one-line logline, a short and a long synopsis, a director's statement, the cast and crew list, five stills, a poster, the trailer link and a contact. Read `guides/promote.md` for where each version goes.

## Every version against its spec

A file named "HDR", "360" or "5.1" that is not one passes every ordinary check and fails on the screen it was made for. So each version in `deliver.md` that says ready is held to the spec its name says, by `shoot.mjs --check deliver`, and so is any file in `out/` that is one of these by its own nature, at the finish stage, with nobody asking: by its 360 or HDR tags, its six channels, its restoration record, or its ending (`film.hdr.mp4`, `film.360.mp4`, `film.dome.mp4`, `film.5.1.mp4`, `film.restored.mp4`). A word in a film's title is not read as a version ("knife restoration"), so give a special version its ending or its row in `deliver.md`. `node scripts/specs.mjs list` prints each spec; `specs.mjs check <file> --as hdr` checks one file. Runs are kept in `logs/specs.md`.

| Version | Make it | What the check measures |
|---|---|---|
| HDR10 | `masters.mjs hdr` | 10 bits, BT.2020, PQ, the tags there, and the film's real brightest pixel against its tag. The master is encoded twice: the tag is what was measured in the finished file |
| 360 film | `masters.mjs 360tag` (the tag players need) | 2:1, 3840 wide or more, tagged, the left and right edges meet, the poles are one point |
| Dome | `masters.mjs dome film.360.mp4` | square, 2048 or more, one circle, black outside it |
| 5.1 | `masters.mjs surround --voice --music --sfx --ambience` | six channels in order, none dead, only bass in the LFE, no clipping when a TV folds it to stereo, the talking in the centre |
| Spatial sound | `masters.mjs spatial --at voice.wav@0,0 --at birds.wav@90,30` | four AmbiX channels, W whole, the levels right |
| Restored film | `masters.mjs restore old.mp4` | every frame kept, framing, light and edges the original's, no more flicker, the original untouched |
| Subtitles, SDH, audio description | `translate.mjs`, by hand | every line translated and readable; in the film's own language (SDH always, unless its row or name says another) every line there and on time; sounds written; descriptions only in the gaps between speech |

- **A fault kept on purpose:** `specs.mjs keep <project> <file> --because "the maker's reason"`. It is still printed every time, as a note.
- **A film made from ordinary pictures is not HDR** because it is in an HDR file: the check says so. Tell whoever ordered it.
- **Restoration invents nothing.** The light is evened and dust and grain calmed, lightly. Scratches, tears, missing frames, colour and smooth motion are not added; a coloured or smoothed copy is another version, said to be one.
- **Not written here:** the package itself (DCP-o-matic, free, GPL), Dolby Vision, Dolby Atmos, and the spatial-sound tag inside a film file (Google's Spatial Media Metadata Injector, Apache-2.0).
- **Not measured:** how it looks and sounds in the room. Play each version once on its own screen: a cinema, a dome, a headset, an HDR TV, six speakers.

## Short output, long logs

Every script prints what the maker and the agent need to decide: a short summary, the verdict, the next command. Long output (ffmpeg and Blender logs, audit lists, frame tables) goes to a file in the project, and the script prints its path. A new script follows the same rule: `logTo(project, name, text)` in `scripts/logs.js` writes it to `<project>/logs/<name>.log` and returns the line to print. Idea from [mksglu/context-mode](https://github.com/mksglu/context-mode) (Elastic-2.0).
