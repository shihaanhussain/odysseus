# Roadmap

The goal: the one guide for making any video, end to end, from the first thought to publishing, promoting and reading the numbers. A beginner can follow it, and an advanced maker still learns from it. Every stage has rules against AI slop. When the skill loads, it asks what the video is for, then walks the person through every stage at their level.

This file is checked at every release. Each stage is held to four tests: a guide, a tool where a tool helps, three levels (first video, getting good, pro) and its own no-slop rules.

Legend: **Done**, **Partly**, **Not started**.

## Stage by stage

| # | Stage | State | What exists | What is missing |
|---|---|---|---|---|
| 0 | What is it for | Partly | Lifecycle guide stage 0; the skill asks first | A real guided start: questions, a project folder, a brief file, a record of the answers |
| 1 | Idea | Done (2.26.0) | Idea guide; `ideas.mjs` (angles, series, outliers from any video list, scoring a list) | A log that compares idea scores with real results (with the measure guide) |
| 2 | Research | Done (2.27.0) | Research and fact-check guide; `facts.mjs` (fact sheet, source check, script against the sheet, citations) | A source library kept across videos (with `project.mjs`) |
| 3 | Plan | Done (2.28.0) | Plan guide; `brief.mjs` (brief and check, budget with tries, schedule worked back from the post date) | Real hours and tries per shot fed back from the measure log |
| 3b | Direction | Done (2.22.0) | Direction guide, 51 directors with pictures, `--director` in find.mjs and script.mjs, Direction stage in rank.mjs | More directors (ask the user); a worked example directed two ways |
| 4 | Script | Done | Script guide, triple hook, 19 methods, dialogue, `script.mjs` | More worked examples per method; voice-over performance notes |
| 5 | Storyboard | Done | Storyboard guide, `board.mjs` (shot list, boards, animatic) | Board pictures drawn in code for people with no image tool |
| 6 | Look and style | Done | 4,730 styles with pictures, prompts, negatives, video plans; mixing; no-slop guide | Character design and consistency guide; colour grade and palette depth; typography |
| 7 | Camera | Done (2.25.0) | Camera guide with size, angle and lens sheets; `camera.mjs` (recipes, sentences for video models, board check); 204 camera styles with 3D pictures | Worked examples of one scene covered two ways |
| 8 | Light | Done | 297 lighting styles, lighting guide with levels | Nothing big |
| 9 | Make | Done (2.29.0) | Shooting guide; AI video guide; `make.mjs` (video prompts per shot with credits, prompt check, shooting order); code films (28), film.mjs, render, finish | Per-model notes as models change |
| 10 | Edit | Done (2.23.0) | Editing guide, `edit.mjs` (26 kinds of video, cut lists, mockups drawn in code), 79 editing styles | More edit styles; an edit check that reads a finished video's shot lengths |
| 11 | Sound | Done (2.21.0) | Sound guide, `mix.mjs` (clean, duck, loudness, check), `beats.mjs`, sound.mjs | Voice recording demo; a free effects library list |
| 12 | Finish | Done (2.24.0) | Colour guide and `grade.mjs` (check, scopes, sheet, balance, match, 13 looks, LUTs); VFX guide; captions and export guide, `captions.mjs` (6 styles, burn-in, SRT, check) and `export.mjs` (a file per platform, check); finish.mjs screen finishes | Caption styles as library entries with pictures; a VFX tool for code films (particles, weather) |
| 13 | Package | Done (2.20.0) | Publishing guide, `thumb.mjs` (10 looks, badge, test sheet), `publish.mjs` checks, 14 thumbnail and cover styles with pictures, hooks per platform | Thumbnail A/B log template (in the measure guide) |
| 14 | Publish | Mostly done (2.20.0) | Publishing guide checklists; studies of thumbnail and title changes that lifted views, breakout long videos, Shorts, Reels and TikToks | A Facebook-only study; best posting times per platform |
| 15 | Promote | Done (2.31.0) | Promote guide, `promote.mjs` (dated plan, cut-down moments, post check) | A study of which promotion brought viewers who stayed |
| 16 | Measure | Done (2.31.0) | Measure guide, `measure.mjs` (read an export, retention line, experiment log, project results), sample data | Facebook and TikTok export formats tested on real files |

## Across every stage

| Item | State | Missing |
|---|---|---|
| Three levels | Done in lifecycle, script, storyboard, publishing, lighting | No-slop guide |
| No-slop rules | Done in every guide so far | Add to each new guide |
| A worked example | Partly (2.30.0) | `examples/project-molasses/`: a 30-second Short taken through stages 0 to 7 with every check passing. Next: light to measure, once those tools exist |
| The guided skill | Done (2.30.0) | `project.mjs`: new, status (17 stages read from the files), next, done, undo, log |
| Learning | Ongoing | Research outliers for each stage before writing its guide; keep sources |

## Order of work

1. Done: publishing (2.18.0), thumbnail and cover styles with pictures and the per-platform studies (2.20.0).
2. Done (2.21.0): the sound guide and `mix.mjs`; hooks and story checked against what top teachers say; `rank.mjs` (SS to F for the whole road); accents not always yellow; first style pictures made in ChatGPT instead of Blender.
3. Done (2.22.0): direction: the guide, 51 directors that steer story, camera, cuts and sound, ranked in `rank.mjs`.
4. Next: remake the Blender people pictures (lighting, camera, movement, shot plans, storyboards) with chat image makers, in batches.
5. Done (2.24.0): colour, VFX, captions and export.
6. Done (2.23.0): the editing guide and edit recipes by kind of video, with code mockups.
7. Camera guide (done, 2.25.0), idea guide (done, 2.26.0), research guide (done, 2.27.0), plan template (done, 2.28.0).
8. Done (2.29.0): make: shooting guide, AI video guide.
9. Done (2.30.0): the guided project: `project.mjs` and the worked example.
10. Done (2.31.0): promote and measure guides.
11. Done (2.32.0): audit of the thinner sections. Typography, logos and product films were less thin than they looked (many sat in Graphic design and Television); 54 styles fill the real gaps: 8 colour grades, 8 type, 8 transitions, 8 logos and branding, 8 hooks, 6 adverts, 8 character design. 40 have pictures made in code (`tools/audit-pics.mjs`).
12. Next: pictures for the 6 advert and 8 character design styles from ChatGPT or Grok (they show "No picture yet" and borrow a related style's palette in `palettes.json` until then; delete those rows when the pictures arrive).

## Next big steps (asked for on 2026-12-04)

- **Pictures from chat image makers.** Blender pictures for people (lighting and camera) look the same after a while. Remake them in ChatGPT or Grok, in batches, after a look at the pilot (6 lighting portraits done in 2.21.0).
- **A second brain.** The skill recommends for the whole pipeline once the maker says what they want (`rank.mjs` is the first part). Next: `project.mjs` keeps the brief, the picks and every stage's files, and learns from the maker's own numbers.
- **An agentic operating system.** After the pipeline is complete: agents for each stage (research, script, board, make, edit, sound, package, publish, measure) that hand work to each other, with the maker approving at each gate.
