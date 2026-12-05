# Roadmap

The goal: the one guide for making any video, end to end, from the first thought to publishing, promoting and reading the numbers. A beginner can follow it, and an advanced maker still learns from it. Every stage has rules against AI slop. When the skill loads, it asks what the video is for, then walks the person through every stage at their level.

This file is checked at every release. Each stage is held to four tests: a guide, a tool where a tool helps, three levels (first video, getting good, pro) and its own no-slop rules.

Legend: **Done**, **Partly**, **Not started**.

## Stage by stage

| # | Stage | State | What exists | What is missing |
|---|---|---|---|---|
| 0 | What is it for | Done (2.39.0) | Lifecycle guide stage 0; `project.mjs ask` gives the five questions and `new --who --where --after --have` saves the answers in brief.md and project.json | Nothing big |
| 1 | Idea | Done (2.26.0) | Idea guide; `ideas.mjs` (angles, series, outliers from any video list, scoring a list) | A log that compares idea scores with real results (with the measure guide) |
| 2 | Research | Done (2.27.0) | Research and fact-check guide; `facts.mjs` (fact sheet, source check, script against the sheet, citations) | A source library kept across videos (with `project.mjs`) |
| 3 | Plan | Done (2.28.0) | Plan guide; `brief.mjs` (brief and check, budget with tries, schedule worked back from the post date) | Real hours and tries per shot fed back from the measure log |
| 3b | Direction | Done (2.22.0) | Direction guide, 51 directors with pictures, `--director` in find.mjs and script.mjs, Direction stage in rank.mjs | More directors (ask the user); a worked example directed two ways |
| 4 | Script | Done | Script guide, triple hook, 19 methods, dialogue, `script.mjs` | More worked examples per method; voice-over performance notes |
| 5 | Storyboard | Done | Storyboard guide, `board.mjs` (shot list, boards, animatic) | Board pictures drawn in code for people with no image tool |
| 6 | Look and style | Done | Thousands of styles with pictures, prompts, negatives, video plans; mixing; no-slop guide; character guide (2.39.0) | Colour grade and palette depth; typography |
| 7 | Camera | Done (2.25.0) | Camera guide with size, angle and lens sheets; `camera.mjs` (recipes, sentences for video models, board check); 204 camera styles with 3D pictures | Worked examples of one scene covered two ways |
| 8 | Light | Done | 297 lighting styles, lighting guide with levels | Nothing big |
| 9 | Make | Done (2.29.0) | Shooting guide; AI video guide; model notes refreshed monthly (2.39.0); `make.mjs` (video prompts per shot with credits, prompt check, shooting order); code films (28), film.mjs, render, finish | Keep guides/models.md current (monthly) |
| 10 | Edit | Done (2.23.0) | Editing guide, `edit.mjs` (26 kinds of video, cut lists, mockups drawn in code), 79 editing styles | More edit styles; an edit check that reads a finished video's shot lengths |
| 11 | Sound | Done (2.21.0) | Sound guide with a free effects list (2.39.0), `mix.mjs` (clean, duck, loudness, check), `beats.mjs`, sound.mjs | Voice recording demo |
| 12 | Finish | Done (2.24.0) | Colour guide and `grade.mjs` (check, scopes, sheet, balance, match, 13 looks, LUTs); VFX guide; captions and export guide, `captions.mjs` (6 styles, burn-in, SRT, check) and `export.mjs` (a file per platform, check); finish.mjs screen finishes | A VFX tool for code films (particles, weather) |
| 13 | Package | Done (2.20.0) | Publishing guide, `thumb.mjs` (10 looks, badge, test sheet), `publish.mjs` checks, 14 thumbnail and cover styles with pictures, hooks per platform | Thumbnail A/B log template (in the measure guide) |
| 14 | Publish | Mostly done (2.20.0) | Publishing guide checklists; studies of thumbnail and title changes that lifted views, breakout long videos, Shorts, Reels and TikToks | A Facebook-only study; best posting times per platform |
| 15 | Promote | Done (2.31.0) | Promote guide, `promote.mjs` (dated plan, cut-down moments, post check) | A study of which promotion brought viewers who stayed |
| 16 | Measure | Done (2.31.0) | Measure guide, `measure.mjs` (read an export, retention line, experiment log, project results), sample data | Facebook and TikTok export formats tested on real files |

## Across every stage

| Item | State | Missing |
|---|---|---|
| Three levels | Done in lifecycle, script, storyboard, publishing, lighting | No-slop guide |
| No-slop rules | Done in every guide so far | Add to each new guide |
| A worked example | Done (2.39.0) | `examples/project-molasses/`: a 30-second Short taken through all 17 stages |
| The content loop | Done (2.40.0) | `loop.mjs`: channel formula, one test per video, publish gate, 2/7/28-day results, script rules from retention. Needs real videos: 10 to 20 per channel before a part is proven |
| The guided skill | Done (2.30.0) | `project.mjs`: new, status (17 stages read from the files), next, done, undo, log |
| Learning | Ongoing | Research outliers for each stage before writing its guide; keep sources |

## Order of work

1. Done: publishing (2.18.0), thumbnail and cover styles with pictures and the per-platform studies (2.20.0).
2. Done (2.21.0): the sound guide and `mix.mjs`; hooks and story checked against what top teachers say; `rank.mjs` (SS to F for the whole road); accents not always yellow; first style pictures made in ChatGPT instead of Blender.
3. Done (2.22.0): direction: the guide, 51 directors that steer story, camera, cuts and sound, ranked in `rank.mjs`.
4. Done (2.33.1, 2.33.2, 2.35.0): the Blender people pictures remade with image models: 291 lighting photographs, then 204 camera pictures in one shared harbour scene so they compare side by side.
5. Done (2.24.0): colour, VFX, captions and export.
6. Done (2.23.0): the editing guide and edit recipes by kind of video, with code mockups.
7. Camera guide (done, 2.25.0), idea guide (done, 2.26.0), research guide (done, 2.27.0), plan template (done, 2.28.0).
8. Done (2.29.0): make: shooting guide, AI video guide.
9. Done (2.30.0): the guided project: `project.mjs` and the worked example.
10. Done (2.31.0): promote and measure guides.
11. Done (2.32.0): audit of the thinner sections. Typography, logos and product films were less thin than they looked (many sat in Graphic design and Television); 54 styles fill the real gaps: 8 colour grades, 8 type, 8 transitions, 8 logos and branding, 8 hooks, 6 adverts, 8 character design. 40 have pictures made in code (`tools/audit-pics.mjs`).
12. Done (2.33.0): pictures for the 6 advert and 8 character design styles, made with the GPT image model on Fish Audio (ChatGPT was out of image credits); their palettes are measured from the pictures.

## Keeping it current

The craft guides change slowly. What goes out of date fast is listed in `scripts/fresh.json` with a check date; `doctor.mjs` says what is due. Refresh those in one release a month instead of many small ones.

## Next big steps (asked for on 2026-12-04)

- **Pictures from chat image makers.** Done: lighting in 2.33.1, camera in 2.35.0.
- **A second brain.** Done in 2.36.0: `project.mjs pick` and `learn` keep the picks and learn hints and rules from the maker's own numbers.
- **An agentic operating system.** Done in 2.36.0: `agents.mjs`, one agent per stage with a gate the maker approves, shipped as Claude Code subagents.
