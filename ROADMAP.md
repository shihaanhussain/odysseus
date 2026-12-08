# Roadmap

The goal: the one guide for making any video, end to end, from the first thought to publishing, earning and the next video. A beginner can follow it, and an advanced maker still learns from it. Every stage has rules against AI slop. When the skill loads, it asks what the video is for (`project.mjs questions`), gives links to anyone unsure, then walks the person through every stage at their level.

**3.0.0 (2026-12-05): complete.** Every stage passes the four tests: a guide, a tool where a tool helps, three levels (first video, getting good, pro) and its own no-slop rules. The parts that describe the outside world are listed with check dates in `scripts/fresh.json` (`doctor.mjs` says which are due); `LIVING.md` has the release rules.

## The 21 stages

| # | Stage | Guide | Tools | Agent |
|---|---|---|---|---|
| 0 | What is it for | lifecycle (stage 0) | `project.mjs questions`, `new`, `rank.mjs` | producer |
| 1 | Idea | idea | `ideas.mjs` | ideas |
| 2 | Research | research | `facts.mjs` | researcher |
| 3 | Plan | plan | `brief.mjs` | planner |
| 3b | Direction | direction | `find.mjs --director`, `treat.mjs` | (inside plan and script) |
| 3c | Rights and safety | rights | `rights.mjs` | rights clearer |
| 4 | Script | script | `script.mjs`, `sheet.mjs` | writer |
| 5 | Storyboard | storyboard | `board.mjs` | board artist |
| 6 | Look | no-slop, characters, the library | `find.mjs` | art director |
| 7 | Camera | camera | `camera.mjs` | cinematographer |
| 8 | Light | lighting | light cards | gaffer |
| 9 | Make | shooting, ai-video, models | `make.mjs`, `film.mjs`, `render.mjs` | maker |
| 10 | Edit | editing | `edit.mjs`, `pace.mjs` | editor |
| 11 | Sound | sound | `mix.mjs`, `beats.mjs`, `sound.mjs` | sound designer |
| 12 | Finish | colour, vfx, captions | `grade.mjs`, `captions.mjs`, `export.mjs`, `finish.mjs` | finisher |
| 12b | Test screening | screening | `screen.mjs` | test screener |
| 13 | Package | publishing | `thumb.mjs`, `publish.mjs` | packager |
| 14 | Publish | publishing | `publish.mjs --plan` | publisher |
| 15 | Promote | promote | `promote.mjs` | promoter |
| 16 | Measure | measure | `measure.mjs`, `project.mjs log`, `learn` | analyst |
| 17 | Make money | money | `money.mjs` | business manager |
| 18 | Archive and reuse | archive | `archive.mjs` | archivist |

Worked examples: `examples/project-molasses/` (a first video through the first eight stages, example numbers labelled) and `examples/project-launch/` (the real launch film, all 21 stages; screening and the numbers are filled in after it is posted).

## The content loop

Done (3.1.0): `loop.mjs` and `guides/loop.md`. One folder per channel, a formula file (proven, testing, ruled out), one test per video, a publish gate, numbers at 2, 7 and 28 days, each pick scored on its own, script rules from retention. It needs real videos: 10 to 20 per channel before a part is proven.

## Wish list

Nice to have, not needed for the skill to be complete. Open an issue to ask for one.

- More directors, edit styles and worked examples per script method.
- A worked example of one scene covered two ways (camera, direction).
- More caption styles with pictures; a VFX tool for code films (particles, weather).
- A voice recording demo.
- An edit check that reads a finished video's shot lengths.
- A Facebook-only publishing study; best posting times per platform.
- TikTok and Facebook exports tested on real files in `measure.mjs`.
- A study of which promotion brought viewers who stayed.
- Real hours and tries per shot fed back from the measure log into the plan.
