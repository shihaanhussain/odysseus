# Studio audit, 2026-12-06 (Style Bible 3.20.1)

Each of the 21 stages was compared with what a professional studio does there: the tool, what goes wrong, and what checks it. The evidence is searches of the guides and scripts. This audit only reads; nothing was changed.

## Covered well (no action)

Purpose and intake, idea scoring with search demand, research with sources, plan and budget, rights (licences, consent, AI labels, fonts, music, logos), the script on the retention arc, boards and animatic, look, camera, light, character continuity, the edit with pace checks, sound with loudness, grade, captions, safe areas, test screening, package, publish (chapters, end screens), promotion and comments, measuring (retention), money, and archive with a reusable-parts library. Safety: credit cap, watchdog, resuming renders, backups of the brain, the project lock, plain-English errors, the tool advisor.

## Missing, most important first

| # | Stage | What is missing | What can go wrong | The fix | Size |
|---|---|---|---|---|---|
| 1 | finish | **A flashing check.** The only mention is one "avoid" line for kids' cartoons. Broadcasters run a Harding test before anything airs. | Fast cuts, glows, explosions and strobes (the Dune Part Two cel effects) can trigger seizures in viewers with photosensitive epilepsy. Platforms can take a video down. | A check in finish: measure brightness changes frame to frame with ffmpeg, flag more than 3 flashes a second or large red flashes, and refuse to export until it is fixed. | small |
| 2 | finish, package | **Accessibility.** Nothing on caption contrast, colour-blind-safe colours, text size on a phone, or audio description. | Captions vanish on bright frames; maps and charts that rely on red against green cannot be read by about 1 viewer in 12 men. | A check in finish: caption contrast against the frame behind it, a colour-blind simulation of the thumbnail and key frames, minimum text size. | small |
| 3 | script, sound | **A pronunciation sheet.** No mention anywhere. | The voice says names wrong (already hit in audits: misspoken names), and captions copy the mistake. | In script: every name with how to say it, fed to the voice tool and to the caption check. | small |
| 4 | archive | **Project backup off this drive.** The brain is backed up; project folders are not. Archive lists heavy files to delete. | One dead disk loses every film and its sources. | A rule plus `archive.mjs --backup <second drive or rclone remote>`, run before anything heavy is deleted. | small |
| 5 | edit, screen | **Review notes at exact times.** No mention. | Notes from the maker, a client or a teammate ("at 0:42 the map is too fast") get lost in chat and are not checked off. | `notes.md` with timestamps, read by the editor agent as tasks, each one marked done before the next stop. | medium |
| 6 | edit | **Handing the cut to an editor app.** The guide names Resolve and Premiere, but nothing exports the cut to them. | A code or Blender film cannot be finished by hand in a real editor; every change means a full re-render. | Export the shot list and timings as FCPXML or OpenTimelineIO, so Resolve, Premiere or FilmCraft opens the cut with its shots in place. | medium |
| 7 | every stage | **Updates.** Nothing says a new version exists, and copying the new version over the old leaves deleted files behind. | Makers run old rules for months; removed scripts linger. | `doctor.mjs` compares the installed version with the latest tag, and an update command that replaces the folder cleanly. | small |
| 8 | finish, publish | **Dubbing.** Subtitles in other languages exist; voice in other languages does not. | A channel that grows abroad has to start over. | translate.mjs hands the checked lines to a voice tool (paid, quoted first). | medium |
| 9 | money | **Invoices and contracts.** Pricing a sponsor exists; the paperwork does not. | Deals agreed in DMs with no record of what was promised. | money.md gets a deal sheet (deliverables, dates, payment), and PdfCraft is suggested for signing. | small |
| 10 | all | **Proof on a real channel.** Every test runs on demo projects. | Rules that read well but break on real work. | One real video through all 21 stages, and the 13 test requests run in fresh chats. | large, uses plan |

## Known limits, already accepted

- The project lock tells chats apart only in Claude Code.
- The tool advisor's list is kept by hand. Fix 11 below keeps it from going stale.

## So it does not happen again

11. Make this audit part of every release: keep the table above as a checklist in `evals/`, add a test that each stage names at least one check and one tool, and re-run the sweep whenever a new roadblock is hit, so a fix also becomes a rule.
