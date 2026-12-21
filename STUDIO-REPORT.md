# Odysseus Studio build report

## Round 6 · Credits, the film tree and sound

Start with the [Ant-Man tree](tmpfilm/studio-round6/antman-whole-1440.png), [opening review on a phone](tmpfilm/studio-round6/antman-waiting-390.png), [shot actions](tmpfilm/studio-round6/antman-shots-1440.png), [real voice](tmpfilm/studio-round6/antman-timeline-1440.png), [all lanes on a phone](tmpfilm/studio-round6/mix-seek-390.png), [tablet zoom](tmpfilm/studio-round6/mix-zoom-820.png), [finished train](tmpfilm/studio-round6/train-whole-1920.png) and [Board links](tmpfilm/studio-round6/train-board-1440.png). The [capture folder](tmpfilm/studio-round6/) contains the test projects, checks and screenshots. Earlier reports below are historical.

### What changed

- Zeus gets the three navy rejection reasons in the Ant-Man fixture. The owner's choice of opening B stays separate. Handwriting requires recorded owner authorship. Unknown credits say “not recorded”. New picks, rejects and notes keep their author. Moving a note preserves its original credit. Agents can supply a name with `--by`.
- The wide overview spreads the branches, increases heading and picture sizes and carries the crimson route through intermediate rows to accepted work. Stage credits use the road's department leads and show missing hand-ins. Look holds the cast. Package precedes the master. Five smaller release stages follow it. Board messages have direct picture links, with short arrows for adjacent notes.
- The opening preview appears on shot 1. All 27 planned shots remain unrendered. Opening B v3 still waits for the owner. Clicking **1 waiting for you** brings the picture and reply box into view. An imported picture reply goes to Board. A separate [disposable reply check](tmpfilm/studio-round6/answer.mjs) verified that the count cleared, no gate or project was created, and undo restored the reminder. No answer was sent in the Ant-Man project.
- Timeline uses one audio clock and one ruler. The waveform comes from decoded samples, each clip has its own length and offset, and captions, note markers, zoom, mute and solo share that ruler. A deliberately broken WAV shows its name and a readable explanation. The source edit is unchanged. A sound without placement metadata starts at zero. See the [guide](plugin/skills/odysseus/guides/studio.md) for the audio array and file naming.

### Verification

Windows, Node 24.22.1 and installed headless Google Chrome. The [browser log](tmpfilm/studio-round6/browser.log) and [capture script](tmpfilm/studio-round6/check.mjs) cover 1440 × 900, 390 × 844 and 820 × 1180, plus 1920 × 1080 for both film trees and the real voice. All eleven browser runs finished with empty error lists. Top-level tree boxes did not intersect. The waiting picture, answer field and button fit at all four sizes. Checked the on-screen Zeus credit and absence of that rejection in handwriting. The phone mix was tightened after the first capture cut off the caption controls.

Maximum sampled playhead drift in milliseconds, rounded to two decimal places across viewport sizes.

| Source | Play | Resume after paused seek | Seek during play |
| --- | ---: | ---: | ---: |
| Ant-Man MP3, 41.848 seconds | 21.33 | 10.67 | 10.68 |
| Generated 42-second voice and 56-second music with SFX and ambience | 10.67 | 10.67 | 10.67 |

The check compared the playhead position in pixels with the Web Audio clock and recorded source start and offset for 35 animation frames per interval. It checked that time held while paused, sought to 7.1 seconds, resumed, then jumped to 8 seconds while playing. The synthetic tracks agreed on a common timeline origin within 1 ms after accounting for ambience at 2 seconds and the effect at 6.25 seconds. Mute and solo were exercised. An early solo check exposed an unset boolean, now fixed. The first multi-track probe assumed the first decoded file started at zero. The corrected probe accounts for each file's offset.

The measurements cover browser scheduling and playhead position. Chrome was muted. Speaker latency, perceived sync, long uninterrupted playback, every codec, physical mobile devices, other engines, operating systems and Node 18 were not tested. Large projects decode audio into memory. Fine print on a whole tree still needs zoom. Only Studio checks ran. No install, download, paid call, commit or push. Test servers closed.

### Files changed

Under plugin/skills/odysseus/scripts/ the edits are in studio.mjs, studio-store.mjs, studio-tree.mjs, studio-tree.js, studio-tree.css, studio.html and studio-test.mjs. Updated guides/studio.md and this report. In the ignored Round 5 Ant-Man copy only film-notes.json and studio/inbox.json received attribution and preview metadata. The original artwork, audio and film plan were left alone. Round 6 checks and captures are under tmpfilm/studio-round6/. Prior workspace changes were preserved.

### Studio test output

`node plugin/skills/odysseus/scripts/studio.mjs test` exited successfully.

```text
ok   tree layout at 3, 12 and 27 shots, mixed heights, clear curves and stems
ok   agent rejection stays navy, maker and unknown credits, continuous accepted path
ok   imported shot plan leaves frames empty and creates no approval
ok   numbered draft linked to its department
ok   empty project, path escape, linked folder, Host, Origin and token
ok   300 pictures, spaces, Unicode and only existing sound lanes
ok   timed audio placements, repeated cues, missing files and imported shot times
ok   two simultaneous writers, agent messages never delivered as answers, timeout
ok   moving an agent note preserves its author and colour
ok   labels, message positions and rough cut persist, undo and stay out of the edit and queue
ok   rejection keeps the file, undo persists, wait delivers once, no automatic approval
ok   tree keeps the road, missing work stays absent, checks follow the real script, board cannot gate
ok   board ink persists, validates coordinates and undoes
ok   timing file and card round trip, undo leaves source alone
ok   intake offers once and remembers either answer in a throwaway brain
ok   live road and real gate approve, redo and replay refusal
studio self-test: ok
```

## Round 5 · One sheet from idea to film

Start with the [Ant-Man overview](tmpfilm/studio-round5/final/antman-whole-1440.png), [opening](tmpfilm/studio-round5/final/antman-opening-1440.png), [script](tmpfilm/studio-round5/final/antman-script-1440.png), [camera](tmpfilm/studio-round5/final/antman-camera-1440.png), [pending review](tmpfilm/studio-round5/final/antman-waiting-1440.png) and [missing film](tmpfilm/studio-round5/final/antman-final-1440.png). Compare the [finished tree](tmpfilm/studio-round5/final/train-whole-1440.png) and [playing film](tmpfilm/studio-round5/final/train-final-1440.png).

[All 31 screenshots](tmpfilm/studio-round5/final/) include five views of each project at 1920 × 1080, 1440 × 900 and 390 × 844, plus the pending opening at 1440. See the [three review passes](tmpfilm/studio-round5/REVIEW.md) and [six comparisons with t_23 and t_37](tmpfilm/studio-round5/compare/). The previous rounds below are historical.

### What works

- The page starts on the idea. One pannable sheet carries the script, scene strip, direction, camera work, shots, tries, departments, release work and final film. The layout uses measured sizes and reserves room for the curves. A tick and heavier crimson path mark maker choices. Rejected pictures retain their reason and X. Numbered draft pages, stage notes, crew credits, checks, references, sound and video appear where available.
- Use **0** to fit the sheet, **I** for the idea, **W** for waiting work and **F** for the film. Use the arrows to pan and **+** or **−** to zoom. Select a heading to move closer. The phone uses the same spatial layout.
- From the repo root, run `node plugin/skills/odysseus/scripts/studio.mjs open tmpfilm/studio-round5/antman` or use `tmpfilm/studio-round4/finished` for the train. Both fixture folders are ignored by Git.
- The Ant-Man fixture contains 18 byte-checked copies including the brief, plan, five opening images, nine cast PNGs, MP3 and heard text. The imported notes file uses the plan and transcript. The inbox holds display labels, rejections and parent links. The opening B choice and supplied words concern the composition. The code-drawn people in the first tries were rejected. B v3 is waiting. No shot was rendered and there is no master. No synthetic approval, production stage, agent quotation or result was added to this project. The train remains the earlier staged example.
- The imported reminder points at a picture and has no approval buttons. A real project stop still runs the existing gate. Changing the imported reminder requires updating film-notes.json. It does not track replies on Board.

### Verification and limits

Only Studio tests and local Studio browser checks ran. Windows, Node 24.22.1 and locally installed headless Chromium were used. The [capture log](tmpfilm/studio-round5/capture.log) shows zero intersecting top-level branch boxes for all six overviews. Picture and player rectangles occupied 42.0–42.5% of the summed node rectangles, rounded to one decimal place. This layout measure includes transparent or letterboxed areas inside media elements and excludes the paper between nodes. It is not a pixel count of painted ink.

The [browser checks](tmpfilm/studio-round5/verify.log) used temporary in-page data for 3, 12 and 27 shots with seven drafts and mixed tries. No branch boxes intersected. The waiting button centred the real pending picture without a gate and the separate half-finished train stop with a form. The first keyboard probe dispatched a synthetic event on the window instead of a focused element. I corrected the probe and the bubbling key event passed. No Studio server was left running.

Small captions and some headings on the narrowest overview need zoom. A close-up can extend beyond the screen. File names and Board parent links determine grouping. A planned shot without a recognised picture stays empty. The first three scenes form the screenplay preview and every shot appears below the camera. No independent reviewers, physical phone, other browser engines, macOS, Linux, Node 18, complete repository suite, exhaustive gesture or codec checks, downloads, paid services or production renders were used.

### Files changed this round

- Under `plugin/skills/odysseus/scripts/` the changes are in studio-tree.js, studio-tree.css, studio-tree.mjs, studio.html, studio.mjs and studio-test.mjs.
- Updated `plugin/skills/odysseus/guides/studio.md` and `STUDIO-REPORT.md`. The ignored `tmpfilm/studio-round5/` holds the project, capture and verification scripts, review iterations, screenshots, comparisons and logs. Existing unrelated changes were left in place.

### Studio test output

From the scripts folder, `node studio.mjs test` exited 0.


```text
ok   tree layout at 3, 12 and 27 shots, mixed heights, clear curves and stems
ok   imported shot plan leaves frames empty and creates no approval
ok   numbered draft linked to its department
ok   empty project, path escape, linked folder, Host, Origin and token
ok   300 pictures, spaces, Unicode and only existing sound lanes
ok   two simultaneous writers, agent messages never delivered as answers, timeout
ok   labels, message positions and rough cut persist, undo and stay out of the edit and queue
ok   rejection keeps the file, undo persists, wait delivers once, no automatic approval
ok   tree keeps the road, missing work stays absent, checks follow the real script, board cannot gate
ok   board ink persists, validates coordinates and undoes
ok   timing file and card round trip, undo leaves source alone
ok   intake offers once and remembers either answer in a throwaway brain
ok   live road and real gate approve, redo and replay refusal
studio self-test: ok
```

## Round 4 · Film tree

Start with the [finished tree](tmpfilm/studio-round4/final/folded-1440.png), [camera and tries](tmpfilm/studio-round4/final/camera-1440.png), [script](tmpfilm/studio-round4/final/script-1440.png), [unfinished tree](tmpfilm/studio-round4/final/half-1440.png) and [maker stop](tmpfilm/studio-round4/final/waiting-1440.png). The matching phone views are [tree](tmpfilm/studio-round4/final/folded-390.png), [camera](tmpfilm/studio-round4/final/camera-390.png), [script](tmpfilm/studio-round4/final/script-390.png), [unfinished](tmpfilm/studio-round4/final/half-390.png) and [stop](tmpfilm/studio-round4/final/waiting-390.png). Also see [Board](tmpfilm/studio-round4/final/Board-1440.png), [phone Board](tmpfilm/studio-round4/final/Board-390.png) and [Timing](tmpfilm/studio-round4/final/Timing-1440.png).

The [visual review](tmpfilm/studio-round4/REVIEW.md) records three ten-point critiques, changes and differences from the reference. [Compare the views](tmpfilm/studio-round4/compare/all.png) or open the individual pairs in `tmpfilm/studio-round4/compare/`. The baseline, r1, r2, r3, r4 and final directories preserve the iterations. The supplied reference replaced the earlier art direction exercise and dark treatment.

### What changed

- Film tree opens first. Its paper view uses real project stages, roles, script and shot text, lighting, media, recorded answers, redo reasons and an after-film fold. The vertical phone view scrolls. Direction is a role and Screenplay uses the board stage. Neither adds a gate. Automatic approvals get their own label. The normal gate still requires a live stop and an explicit maker action.
- The checker returns a structured result for Studio. Hook checks the first sentence and greeting, Loops checks marked openings and closures, and Structure reports the existing story rules. The cold reader checks the actual answer sheet. No marked loops or no answer sheet means not run. These checks are mechanical and cannot judge writing quality.
- The tree extracts explicit technique, style, edit pattern and shot recipe captions with a reason and source where available. It does not infer choices from images. Shot names, order pins, the board table and explicit Board parents supply the grouping. Media without a recognised association remains available on Board. The newest eligible video directly inside out/ is treated as the delivery. Several masters or unusual filenames can require a folder cleanup by the maker.
- Board uses the same warm paper, bare frames, looping clips, lavender reads, crimson notes, optional chat, rejection reasons and an eight-tool strip. Picture finds an already listed project asset. The layout reserves space for automatic placement. A person can still move or draw marks across other work. At very small overview scales, zoom in to read. Timing stays dark with a grid, phase descriptions, coloured blocks and a curve graph. Round 3 remains outstanding. Timeline sound lanes were left alone.
- No font was bundled. Handwriting tries Segoe Print, Bradley Hand, Comic Sans MS and the system cursive face. Rendering varies by platform.

### Fixtures and checks

The two local projects are `tmpfilm/studio-round4/finished` and `tmpfilm/studio-round4/half`. Open either with `node plugin/skills/odysseus/scripts/studio.mjs open tmpfilm/studio-round4/finished` from the repository root, substituting half for finished as needed. The first uses staged approvals and maker words, gallery images, three shots with alternatives, music, and a [short silent WebM](tmpfilm/studio-round4/finished/out/After%20Midnight.webm) synthesized with a local canvas recorder. The second has an unanswered camera stop. These are display fixtures. Staged decisions do not certify production checks, and the real project checks can still list unfinished work in the detail view. Windows speech synthesis was unavailable, so there is no narration fixture.

Only Studio checks ran this round. The full suite was deliberately skipped. The Windows Chromium check exercised folded fit, advancing video time, the release fold, playable music, script detail, three shot groups, rejected alternatives, a pen gesture, undo, hiding chat and frame stepping. The screenshot runs covered 1440×900 and 390×844. The real gate was exercised by the Studio self-test on a disposable project. No production job, external service, physical phone, second browser, Node 18, macOS or Linux was tested. I did not verify every gesture, codec, combination of long text and aspect ratio, or every project variant. No Studio server was left running.

From the scripts folder, `node studio.mjs test` printed

```text
ok   empty project, path escape, linked folder, Host, Origin and token
ok   300 pictures, spaces, Unicode and only existing sound lanes
ok   two simultaneous writers, agent messages never delivered as answers, timeout
ok   labels, message positions and rough cut persist, undo and stay out of the edit and queue
ok   rejection keeps the file, undo persists, wait delivers once, no automatic approval
ok   tree keeps the road, missing work stays absent, checks follow the real script, board cannot gate
ok   board ink persists, validates coordinates and undoes
ok   timing file and card round trip, undo leaves source alone
ok   intake offers once and remembers either answer in a throwaway brain
ok   live road and real gate approve, redo and replay refusal
studio self-test: ok
```

Round 4 added `scripts/studio-tree.mjs`, `scripts/studio-tree.js` and `scripts/studio-tree.css` under `plugin/skills/odysseus/`. It changed `scripts/studio.mjs`, `scripts/studio.html`, `scripts/studio-store.mjs`, `scripts/studio-test.mjs`, `scripts/script.mjs`, `guides/studio.md` and this report. Temporary fixture builders, browser checks and images live in the ignored round folder. Earlier round reports below describe earlier runs only.

## Round 2

Open the [desktop board](tmpfilm/studio-round2/board-1440.png), [phone board](tmpfilm/studio-round2/board-390.png), [six portrait stills](tmpfilm/studio-round2/portraits-1440.png), [flow chart](tmpfilm/studio-round2/flow-chart-1440.png), [rough order](tmpfilm/studio-round2/rough-1440.png) or [practice jump](tmpfilm/studio-round2/timing-1440.png). All screenshots and two local projects are in `tmpfilm/studio-round2/`.

To explore the example from the repository root, run `node plugin/skills/odysseus/scripts/studio.mjs open tmpfilm/studio-round2/fixture`. Use **Stop Studio** when finished.

### What changed

- Pictures keep their proportions. The board fits the whole project on first open. Drag, scroll, pinch, use the map or zoom at the pointer. Tries run across each shot’s row with arrows. Unrelated stills share a row. On narrow screens with spare space the overview includes a larger still with previous and next buttons.
- Pick and Reject stay visible. Hover, focus or tap the dots for other actions. Rename changes a label only. Sticky notes stay on the image. Agent messages with a matching `--card` connect to the picture. Messages without a match start beside the first row. Drag messages to reposition them. References have a separate row and an empty-state hint.
- Develop, Plan, Make and Finish show the live road, maker stops and each stage’s status. The task description summarizes the current stage’s job. It does not monitor a running agent’s private activity.
- Without a shot list or numbered shots, drag or tap board stills to make a three-second-per-picture preview. Labels, positions and rough order are undoable in the Studio inbox and stay out of the agent queue. No edit or media file changes. Timing opens a practice jump when there is no saved timing. Practice changes stay in memory. Select a real source to save.
- Round 2 changed `studio.html`, `studio-store.mjs`, `studio-test.mjs` and `agents.mjs` under `plugin/skills/odysseus/scripts/`, plus `guides/studio.md` in the skill, `CHANGELOG.md` and this report. The examples, Chrome checks and captures are in the ignored screenshot folder.

### Verification on Windows

Installed Chrome, Node 24.22.1. The example uses nine repository gallery images across three shots, a pick, a rejection, two pins, three agent cards, two references and two playable test-tone WAV files for the voice and music lanes. The separate portrait project uses six 1080 × 1920 crops. I inspected repeated 1440 × 900 and 390 × 844 captures. I fixed a style collision that overlaid notes on chat, made phone overview space useful, shortened phone timing labels and fitted all 21 stages on both screens.

Chrome measured each portrait at 280 × 498 CSS pixels inside a 280 × 554 card at 100%. Browser checks passed for layout, connectors, rename, dragging notes and agent cards, persistence after reload, rough ordering by tap and simulated drop, wheel zoom, mouse and simulated touch panning, four chart lanes, practice playback and single-frame stepping. Chrome reported no page exceptions. All test servers closed.

`node scripts/studio.mjs test` exited 0 from the skill folder.

```text
ok   empty project, path escape, linked folder, Host, Origin and token
ok   300 pictures, spaces, Unicode and only existing sound lanes
ok   two simultaneous writers, agent messages never delivered as answers, timeout
ok   labels, message positions and rough cut persist, undo and stay out of the edit and queue
ok   rejection keeps the file, undo persists, wait delivers once, no automatic approval
ok   timing file and card round trip, undo leaves source alone
ok   intake offers once and remembers either answer in a throwaway brain
ok   live road and real gate approve, redo and replay refusal
studio self-test: ok
```

All nine pick checks and `git diff --check` passed. `node tools/ready.mjs --full` exited 1. The build, style and link checks, coverage and platform checks passed. The home page rebuild was skipped because the site dependencies were absent. The harness reported the known media failures and stopped at the missing cold brief. Later checks and Mac-mode reruns did not run. See [full output](tmpfilm/studio-round2/ready.log).

```text
Running the harness test... FAILED
FAIL doctor
MISSING ffmpeg and ffprobe
ok   studio: local review and maker stops
FAIL see
FAIL master
FAIL asset loop: every gate on tiny pictures (self-test)
A file or folder is missing (r01-cold.md).
```

I did not test a physical phone, multi-finger pinch, other browsers or systems, Node 18, real speech or music synchronization, production footage or paid workflows. Fit all scales the whole canvas, so large collections need zooming to read individual cards. The 300-file self-test covers scanning and lanes. I did not repeat the first round’s large browser fixture. No installs, external web calls, paid calls or Git publishing actions were made.

---

## Round 1 record

Built and tested on Windows with Node 24.22.1 and installed Chrome. No server was left running. No install, external web request for the build, paid call, branch, commit or push was needed.

From the repository root, open a film folder with `node plugin/skills/odysseus/scripts/studio.mjs open "project folder"`. Use **Stop Studio** to close the local server. See [the guide](plugin/skills/odysseus/guides/studio.md) for the conversation and intake commands.

## Working

- The flow chart reads the project's road through the existing progress page. An explicit response to a current maker stop uses the real gate. Its words are preserved. Picks, messages, refreshes and timeouts have no approval authority.
- The board and stills grid share branches, choices, pins, comparison, mentions, replies, undo and export. Rejected files stay in place. The agent posts its reading, questions, notes and round summary through the same inbox.
- The timeline follows order.json or the storyboard, with a labelled three-second fallback for numbered shots. It shows available sound and caption lanes and accepts timed notes.
- Timing previews a clip, numbered pictures or a self-contained HTML animation. The saved instructions appear on the board and in studio/timing.json for the next agent. The source stays unchanged.
- Studio is off until chosen. The intake remembers a yes or no. The per-user location uses the existing brain directory, with the studio boolean in its config.json. I found no shared JSON preferences file already defined in the scripts. Tests used a throwaway brain. No personal preference was added to the repository.

## Verification

From plugin/skills/odysseus, `node scripts/studio.mjs test` exited 0 without a network listener.

```text
ok   empty project, path escape, linked folder, Host, Origin and token
ok   300 pictures, spaces, Unicode and only existing sound lanes
ok   two simultaneous writers, agent messages never delivered as answers, timeout
ok   rejection keeps the file, undo persists, wait delivers once, no automatic approval
ok   timing file and card round trip, undo leaves source alone
ok   intake offers once and remembers either answer in a throwaway brain
ok   live road and real gate approve, redo and replay refusal
studio self-test: ok
```

`node scripts/pick.mjs test` passed all nine checks. `git diff --check` passed.

Separate loopback checks with the repo's Chrome driver opened all views, read 21 stages, rejected a card, linked a branch, sent a card mention, opened the slider, saved sequence timing, received a draw call from the sandbox and displayed a script-like note as literal text. A browser-recorded WebM advanced on the timeline and sought to 0.166666 seconds after four frame steps at 24 fps. The large fixture showed 305 board cards and 304 stills. Body width was 375 at a 375-pixel viewport. Chrome reported no page exceptions. Foreign Origin and wrong token returned 403, an oversized body 413. These browser tests used temporary projects and closed their servers.

From the root, `node tools/ready.mjs --full` exited 1 on both runs. The final run included the following output.

```text
Building the gallery, guides and plugin files... ok
Home page not rebuilt: run "npm ci" in site/ once, then this again. (The site check on the pull request will catch it otherwise.)
Checking the styles and links... ok
Checking the summit coverage... ok
Checking for platform traps (Linux, Mac, Windows)... ok
Running the harness test... FAILED
FAIL doctor
MISSING ffmpeg and ffprobe: install ffmpeg (winget install ffmpeg, brew install ffmpeg, apt-get install ffmpeg)
ok   studio: local review and maker stops
FAIL see: rolling captions merged, frame budget, pinned seconds, near-identical frames dropped, a real clip read
FAIL master: one rate, sound as long as the picture, no stream-copy joins, flash cuts, stutter, cadence judder, dead stretches by cut
FAIL asset loop: every gate on tiny pictures (self-test)
A file or folder is missing (r01-cold.md). Check the name and the folder, or make that stage first.
```

The asset-loop fixture failed to create its concept image, then initialization, camera, sheet and cold-brief checks failed. The harness stopped at the missing cold brief. Later checks and the Mac-mode reruns did not run. The build produced no tracked generated changes. Raw output and temporary harness fixtures are under the ignored tmpfilm/studio-checks/ directory. Automatic review blocked recursive cleanup, so I retained the fixtures there.

## Limits and untested work

- No Node 18, macOS, Linux, physical phone, other browser, production film, or real paid workflow was tested. The Windows browser checks used synthetic files. I did not verify every pointer gesture, all audio formats, caption synchronization by ear and eye, or default-browser auto-launch. The gate test used a staged watchdog verdict, not a full film audit.
- The maker or agent must keep versions as distinct files and identify nonstandard branches. Studio cannot recover a source that another program overwrites or deletes. Use **From…** when a filename gives the wrong parent.
- The timeline previews numbered shots and full-length stems. Browser codec support determines playback. Unnamed stems need a lane name. Studio time pins are inbox feedback, separate from the blocking notes recorded by notes.mjs. A Done summary needs the agent to say what was kept and why.
- HTML previews need inline code and assets. Video stepping uses browser seeks at the selected frame rate. Timing saves directions for a new render. No final movie is encoded. A crash during a write can leave a lock directory that needs inspection before further changes.

## Files changed

Added this report, `plugin/skills/odysseus/guides/studio.md` and four files under `plugin/skills/odysseus/scripts/` — `studio.mjs`, `studio-store.mjs`, `studio-test.mjs` and `studio.html`.

Updated `CHANGELOG.md`, `tools/harness-test.mjs`, `plugin/skills/odysseus/SKILL.md` and five existing scripts — `agents.mjs`, `light.mjs`, `pick.mjs`, `project.mjs` and `refs.mjs`. The supplied STUDIO-BRIEF.md was left unchanged.

## Round 7 — Lens picker

Open a shot in Cinematography or select Lens on the waiting picture. The control reads one explicit focal length and aperture from the plan, including values between wheel stops. A range stays open. Camera format and lens look stay unset unless named. An owner request takes precedence when reopened. The suggestion uses a named signature recipe when it supplies a focal length, otherwise a camera recipe chosen from the framing and action. See the guide for provenance.

The canvas shows an example with a fixed subject, foreground foliage and distant buildings. A thin lens focused on a 1.5 m vertical field gives the camera distance. Buildings sit 5 m behind the subject and foliage 35 cm in front. The blur uses the background circle of confusion, approximated by a Gaussian. The two sensor widths are 36 and 24.9 mm. Drawn looks use perspective and lens character only. The wheels have no animated transitions.

The existing /change handler validates against the current shot list and available settings. The newest active maker request for each shot goes to the camera and make briefs. Undo restores the previous request. Existing images stay in place and show “needs making again”. A request does not answer the picture review, approve a gate, run a render or spend money.

### Evidence

- [Four wheels at 390](tmpfilm/studio-round7/station-lens-390.png), [768](tmpfilm/studio-round7/station-lens-768.png) and [1440](tmpfilm/studio-round7/station-lens-1440.png).
- [Ant-Man waiting picture](tmpfilm/studio-round7/antman-waiting-390.png), [drawn controls](tmpfilm/studio-round7/antman-lens-768.png), [saved request](tmpfilm/studio-round7/antman-saved-1440.png) and [reopened choice](tmpfilm/studio-round7/antman-reopened-1440.png).
- [Studio test output](tmpfilm/studio-round7/studio.log) and [browser checks](tmpfilm/studio-round7/check.mjs). Tests were written first and failed on the missing lens module. The camera self-test passed all 102 signature shots. The test films were a fictional station scene and fresh copies of the Round 5 Ant-Man fixture. No original film was opened.
- No physical phone, assistive technology, Blender render or external video generator was tested. Changes are requests for the crew. Studio does not decide whether a later render fulfilled one.
- [Browser results](tmpfilm/studio-round7/verified.log) passed at all six film and width combinations in Chrome. Checks covered touch at 390, mouse drag at 768, arrows and wheel at 1440, opening the waiting picture, saving, reopening and rejecting invalid requests. The review stayed open. The [changed-script run](tmpfilm/studio-round7/changed-final.log), all four standalone Mac-mode checks and git diff --check passed.
- [First full run](tmpfilm/studio-round7/ready.log) failed nine checks after the sandbox denied the default FFmpeg and FFprobe binaries. With the installed Shutter Encoder tools, the [next full run](tmpfilm/studio-round7/full-local.log) reported one failure. Host3D skipped a Python syntax check. The final run uses the installed Blender Python and Shutter Encoder binaries on the test process path only. No packages were installed. The homepage rebuild was skipped because site/node_modules is absent. The sandbox also denied Git’s global ignore file and process inspection. Windows error 1909 temporarily prevented new shell commands.
- The [final full run](tmpfilm/studio-round7/ready-final.log) passed Studio and Host3D but exited 1 with one failure at line 631, “lock: three commands writing one project.json at once all keep their change, and no lock file is left”. That check passed in the previous harness run and [passed all three trials in isolation](tmpfilm/studio-round7/lock.log) after this failure. The cause is unresolved. The full suite is still red. No test, threshold or flaky list was changed to excuse it.

## Round 7 review fixes

The [live waiting picture](tmpfilm/studio-round7/live-waiting-390.png) and [two-wheel picker](tmpfilm/studio-round7/live-lens-390.png) show a temporary project with a lighting stop, a Warli selection and an opening still copied from the Ant-Man fixture. The [live check](tmpfilm/studio-round7/live-check.mjs) saved only 50 mm. Both reminders remained open and project.json was byte-for-byte unchanged.

- Studio and board.mjs now use the same script reader. The first regression run returned no shots for two bracketed lines. The [generated storyboard](tmpfilm/studio-round7/board-83b74e46458545e2a9a518913122e3a0/board/shots.md) shows Station at 24 mm and Train at 85 mm. The Studio test reverses the board rows and verifies the numbers, including a board override. Aperture ranges stay unset.
- A live road reads the waiting picture and opening shot link without importing approvals, credits or plans. The picture has priority when the waiting shortcut has two destinations. Studio checks the chosen look first, including stick figures and Warli. It keeps camera controls for live action with paper cut-out props. Free-text descriptions can still be ambiguous.
- The [Studio suite](tmpfilm/studio-round7/round2-studio-final.log) checks visible controls, the actual button under the pointer, the rejection text and its navy colour, the skyline, shoulder width and window contrast. An early skyline test failed because its sample covered different houses. The final test follows the same roof at both focal lengths and measures aperture separately. [Fault checks](tmpfilm/studio-round7/round2-faults.log) caught a frozen preview, four wheels in 2D and agent feedback rendered in handwriting. Only in-memory copies of the served scripts were altered for those checks.
- [Chrome](tmpfilm/studio-round7/round2-browser.log) passed all six film and width combinations. [Camera](tmpfilm/studio-round7/round2-camera-test.log) passed 102 shots. [Changed-script readiness](tmpfilm/studio-round7/round2-changed-final.log) passed. The sandbox denied access to Git’s global ignore file. Tests used installed Shutter Encoder tools and Blender Python on the process path. Homepage dependencies were absent. No physical phone or screen reader was tested.

## Round 7 follow-up, 20 December

A [failing browser test](tmpfilm/studio-round7/prometheus-red2.log) reproduced an invalid wheel position after a shot plan changed. The picker and the change request now both retain the current owner's custom values for that shot. Undo removes that exception. New tests also cover negative focal lengths, alternatives such as 35 or 50 mm, and a close-up in a room. The [changed checks](tmpfilm/studio-round7/lens7-changed.log) passed, including Studio and Pick.

The [first browser run](tmpfilm/studio-round7/lens7-browser.log) failed at 1440 px after the save click on the Ant-Man copy. Waiting for Studio's pending request to finish in place of the fixed 900 ms sleep passed [all six cases](tmpfilm/studio-round7/verified7-browser.log) with the same assertions. Screenshots show the Ant-Man copy at [390](tmpfilm/studio-round7/verified7-antman-lens-390.png), [768](tmpfilm/studio-round7/verified7-antman-lens-768.png) and [1440](tmpfilm/studio-round7/verified7-antman-lens-1440.png) and the fictional station scene at [390](tmpfilm/studio-round7/verified7-station-lens-390.png), [768](tmpfilm/studio-round7/verified7-station-lens-768.png) and [1440](tmpfilm/studio-round7/verified7-station-lens-1440.png). The [reopened station shot](tmpfilm/studio-round7/verified7-station-reopened-1440.png) shows the saved choice.

## Round 7 lens plan verification, 20 December

Super 35 mm used to select a 35 mm lens even when the shot specified only the camera format. The picker now separates the format from the focal length, including in "Super35mm, 28 mm at f/4". It leaves slash-separated alternatives unset and keeps the other settings. The [Studio tests](tmpfilm/studio-round7/prom7-studio.log) and [changed checks](tmpfilm/studio-round7/prom7-changed.log) passed.

[All six browser checks](tmpfilm/studio-round7/prom7-browser.log) passed. I inspected both phone screenshots. The Ant-Man copy opens with two unset wheels and a labelled example. The fictional station shot starts at 50 mm and f/2.8. Both saved and reopened on desktop.

| Film | 390 px | 768 px | 1440 px | Saved choice |
| --- | --- | --- | --- | --- |
| Ant-Man copy | [Phone](tmpfilm/studio-round7/prom7-antman-lens-390.png) | [Tablet](tmpfilm/studio-round7/prom7-antman-lens-768.png) | [Desktop](tmpfilm/studio-round7/prom7-antman-lens-1440.png) | [Reopened](tmpfilm/studio-round7/prom7-antman-reopened-1440.png) |
| Station | [Phone](tmpfilm/studio-round7/prom7-station-lens-390.png) | [Tablet](tmpfilm/studio-round7/prom7-station-lens-768.png) | [Desktop](tmpfilm/studio-round7/prom7-station-lens-1440.png) | [Reopened](tmpfilm/studio-round7/prom7-station-reopened-1440.png) |

## Round 7 aperture notation, 20 December

The regression test first returned only 50 mm for "50 mm at ƒ/2.8". Studio now reads ƒ like f and leaves ƒ/2.8–4 unset. The [Studio suite](tmpfilm/studio-round7/aperture-studio.log) and [six browser checks](tmpfilm/studio-round7/aperture-browser.log) passed. I inspected both phone screenshots. The fictional station shot shows the planned focal length and aperture. The drawn Ant-Man copy starts with both applicable wheels unset. Both saved and reopened on desktop.

| Film | 390 px | 768 px | 1440 px | Reopened |
| --- | --- | --- | --- | --- |
| Station | [Phone](tmpfilm/studio-round7/aperture-station-lens-390.png) | [Tablet](tmpfilm/studio-round7/aperture-station-lens-768.png) | [Desktop](tmpfilm/studio-round7/aperture-station-lens-1440.png) | [Saved](tmpfilm/studio-round7/aperture-station-reopened-1440.png) |
| Ant-Man copy | [Phone](tmpfilm/studio-round7/aperture-antman-lens-390.png) | [Tablet](tmpfilm/studio-round7/aperture-antman-lens-768.png) | [Desktop](tmpfilm/studio-round7/aperture-antman-lens-1440.png) | [Saved](tmpfilm/studio-round7/aperture-antman-reopened-1440.png) |

## Round 7 · Zoom settings

The [first test](tmpfilm/studio-round7/zoom-red.log) found that “24–70 mm zoom set to 50 mm at ƒ/2.8” opened with the aperture alone. Studio now reads the explicit 50 mm setting and leaves “35 or 50 mm” undecided. [Studio](tmpfilm/studio-round7/zoom-studio.log), [changed checks](tmpfilm/studio-round7/zoom-changed.log) and [six browser checks](tmpfilm/studio-round7/zoom-browser.log) passed using the configured headless shell. Both phone screenshots were inspected. Touch, drag, keyboard and wheel changes worked. Desktop requests reopened, and invalid requests left the saved choice intact.

| Film | 390 px | 768 px | 1440 px | Reopened |
| --- | --- | --- | --- | --- |
| Station | [Phone](tmpfilm/studio-round7/zoom-station-lens-390.png) | [Tablet](tmpfilm/studio-round7/zoom-station-lens-768.png) | [Desktop](tmpfilm/studio-round7/zoom-station-lens-1440.png) | [Saved](tmpfilm/studio-round7/zoom-station-reopened-1440.png) |
| Ant-Man copy | [Phone](tmpfilm/studio-round7/zoom-antman-lens-390.png) | [Tablet](tmpfilm/studio-round7/zoom-antman-lens-768.png) | [Desktop](tmpfilm/studio-round7/zoom-antman-lens-1440.png) | [Saved](tmpfilm/studio-round7/zoom-antman-reopened-1440.png) |

The [initial full run](tmpfilm/studio-round7/zoom-full.log) failed one Host3D check because Python was absent from PATH. The [full rerun](tmpfilm/studio-round7/zoom-full-python.log) passed with the bundled Codex Python directory prepended to the test process PATH. The homepage rebuild was skipped because site dependencies were missing. Sandbox restrictions blocked Git’s global ignore file, uv and WinGet package directories, and some process start times.

## Round 7 review fixes

A single narrated shot keeps its camera line even without SEE. Plain narration still splits by sentence. Each shot number now has one entry. Populated board fields win and notes fill gaps. Up increases the selected value and Down decreases it.

The [Studio test](tmpfilm/studio-round7/review-studio.log) clicks Send lens request in both drawn and live-action projects, reads the owner request from disk and reopens the picker. The drawn case saves a board-only 55 mm setting over conflicting notes. [Browser checks](tmpfilm/studio-round7/review-browser.log) and [changed checks](tmpfilm/studio-round7/review-changed.log) passed.

| Film | 390 px | 768 px | 1440 px | Reopened |
| --- | --- | --- | --- | --- |
| Station | [Phone](tmpfilm/studio-round7/review-station-lens-390.png) | [Tablet](tmpfilm/studio-round7/review-station-lens-768.png) | [Desktop](tmpfilm/studio-round7/review-station-lens-1440.png) | [Saved](tmpfilm/studio-round7/review-station-reopened-1440.png) |
| Ant-Man copy | [Phone](tmpfilm/studio-round7/review-antman-lens-390.png) | [Tablet](tmpfilm/studio-round7/review-antman-lens-768.png) | [Desktop](tmpfilm/studio-round7/review-antman-lens-1440.png) | [Saved](tmpfilm/studio-round7/review-antman-reopened-1440.png) |

[Full readiness](tmpfilm/studio-round7/review-full.log) passed. Missing site dependencies skipped the homepage rebuild. Git could not read its global ignore file, and the Graphify launcher could not resolve its script path.

## Round 7 follow-up to review 2

For live projects, a current SHOT line replaces the entire storyboard camera direction. A missing direction still falls back to the board. Imported projects keep the board ahead of notes. Only shots with takes get “needs making again” in the request and tree.

The [Studio suite](tmpfilm/studio-round7/r3-studio.log) reproduced both failures before their fixes and passed afterward. It now checks wheel, mouse drag and touch input alongside arrow keys. The [browser checks](tmpfilm/studio-round7/r3-browser.log) also verified that the Ant-Man copy kept its waiting preview without a remake warning in the saved request.

| Film | 390 px | 768 px | 1440 px | Reopened |
| --- | --- | --- | --- | --- |
| Station | [Phone](tmpfilm/studio-round7/r3-station-lens-390.png) | [Tablet](tmpfilm/studio-round7/r3-station-lens-768.png) | [Desktop](tmpfilm/studio-round7/r3-station-lens-1440.png) | [Saved](tmpfilm/studio-round7/r3-station-reopened-1440.png) |
| Ant-Man copy | [Phone](tmpfilm/studio-round7/r3-antman-lens-390.png) | [Tablet](tmpfilm/studio-round7/r3-antman-lens-768.png) | [Desktop](tmpfilm/studio-round7/r3-antman-lens-1440.png) | [Saved](tmpfilm/studio-round7/r3-antman-reopened-1440.png) |

[Changed checks](tmpfilm/studio-round7/r3-changed.log) and [full readiness](tmpfilm/studio-round7/r3-full.log) passed. Missing site dependencies skipped the homepage rebuild. The sandbox denied access to Git's global ignore file and some process start times. Graphify could not resolve its launcher path.

## Round 7 follow-up to review 3

Before the fix, the new regression returned only f/2.8 for a live "50 mm, hold" shot with an old 85 mm f/2.8 camera pin. Studio now keeps the live direction, leaves aperture unset and ignores the old move. Shots without a live direction still use pins.

The [Studio suite](tmpfilm/studio-round7/r4-studio.log) passed, including the saved 85 mm f/2 soft look and Blender values in both camera and make briefs. The make test uses its own temporary film with the required gates satisfied. The [camera test](tmpfilm/studio-round7/r4-camera.log) passed all 102 signature shots. All six [browser checks](tmpfilm/studio-round7/r4-browser.log) used the headless shell selected by CHROME.

| Film | 390 px | 768 px | 1440 px | Reopened |
| --- | --- | --- | --- | --- |
| Station | [Phone](tmpfilm/studio-round7/r4-station-lens-390.png) | [Tablet](tmpfilm/studio-round7/r4-station-lens-768.png) | [Desktop](tmpfilm/studio-round7/r4-station-lens-1440.png) | [Saved](tmpfilm/studio-round7/r4-station-reopened-1440.png) |
| Ant-Man copy | [Phone](tmpfilm/studio-round7/r4-antman-lens-390.png) | [Tablet](tmpfilm/studio-round7/r4-antman-lens-768.png) | [Desktop](tmpfilm/studio-round7/r4-antman-lens-1440.png) | [Saved](tmpfilm/studio-round7/r4-antman-reopened-1440.png) |

[Changed checks](tmpfilm/studio-round7/r4-changed.log) and [full readiness](tmpfilm/studio-round7/r4-full.log) both exited 0. The homepage rebuild was skipped because site dependencies were missing. The sandbox denied access to Git's global ignore file. Graphify could not resolve its launcher path.

## Round 7, second pass

The [new test before the fix](tmpfilm/studio-round7/p2-red.log) saved a remake warning for a film containing only a waiting picture. Studio now excludes that file from filename matching while honoring an explicit order.json placement. The [Studio suite](tmpfilm/studio-round7/p2-studio.log) passed for live and drawn films. It waits up to three seconds for a stable, reachable button and opens the picker with a pointer on both visits. The story checker also rejects a close before its open on the same line.

All 102 camera checks and [six browser checks](tmpfilm/studio-round7/p2-browser.log) passed. Only the headless shell in CHROME was used.

| Film | 390 px | 768 px | 1440 px | Reopened |
| --- | --- | --- | --- | --- |
| Station | [Phone](tmpfilm/studio-round7/p2-station-lens-390.png) | [Tablet](tmpfilm/studio-round7/p2-station-lens-768.png) | [Desktop](tmpfilm/studio-round7/p2-station-lens-1440.png) | [Saved](tmpfilm/studio-round7/p2-station-reopened-1440.png) |
| Ant-Man copy | [Phone](tmpfilm/studio-round7/p2-antman-lens-390.png) | [Tablet](tmpfilm/studio-round7/p2-antman-lens-768.png) | [Desktop](tmpfilm/studio-round7/p2-antman-lens-1440.png) | [Saved](tmpfilm/studio-round7/p2-antman-reopened-1440.png) |

The branch remains at 3.122.0 behind origin/main 3.131.0. Site dependencies were missing, so readiness skipped the homepage rebuild. The sandbox denied access to Git's global ignore file. Graphify could not resolve its launcher path.

[Changed checks](tmpfilm/studio-round7/p2-changed.log) and [full readiness](tmpfilm/studio-round7/p2-full.log) exited 0, including the harness and four Mac-mode tests. Both staged and unstaged whitespace checks passed.

## Round 7, review fixes on 20 December

A waiting picture stays out of rendered tries even when the import omits openingShot. The Studio tests cover both import formats with and without explicit order.json assignments. Story checks now match each close to one earlier open, including repeated names.

The Windows Studio test requires a file in CHROME and uses that path directly. Missing, nonexistent and directory paths failed before launch in a separate check with process spawning disabled. The [initial regression](tmpfilm/studio-round7/p3-red.log) caught the previous fallback.

[Studio](tmpfilm/studio-round7/p3-studio.log), [102 camera checks](tmpfilm/studio-round7/p3-camera-test.log) and [six browser checks](tmpfilm/studio-round7/p3-browser.log) passed using only the configured headless shell.

| Film | 390 px | 768 px | 1440 px | Reopened |
| --- | --- | --- | --- | --- |
| Station | [Phone](tmpfilm/studio-round7/p3-station-lens-390.png) | [Tablet](tmpfilm/studio-round7/p3-station-lens-768.png) | [Desktop](tmpfilm/studio-round7/p3-station-lens-1440.png) | [Saved](tmpfilm/studio-round7/p3-station-reopened-1440.png) |
| Ant-Man copy | [Phone](tmpfilm/studio-round7/p3-antman-lens-390.png) | [Tablet](tmpfilm/studio-round7/p3-antman-lens-768.png) | [Desktop](tmpfilm/studio-round7/p3-antman-lens-1440.png) | [Saved](tmpfilm/studio-round7/p3-antman-reopened-1440.png) |

[Changed checks](tmpfilm/studio-round7/p3-changed.log) and [full readiness](tmpfilm/studio-round7/p3-full.log) exited 0. Both Git whitespace checks passed. Missing dependencies prevented the homepage build. The sandbox denied access to the global Git ignore file. Graphify failed to resolve its launcher. This branch is at 3.122.0, 42 commits behind the local origin/main at 3.131.0.

## Round 7, owner's rules of 21 December (Claude helper)

A lens the maker chose in Studio can no longer drop out silently. The camera brief asks for it in that shot's SHOT line with its reason, and `camera.mjs --check` stops until it is there or the maker takes it back with Undo. The cinematographer's card now asks for the reason behind size, angle, lens and move on every piece.

The [new test before the change](tmpfilm/studio-round7/c1-red.log) failed on the missing brief line. The [Studio suite](tmpfilm/studio-round7/c1-studio.log) then passed, as did all 102 camera checks and the [changed checks](tmpfilm/studio-round7/c1-changed.log). On a scratch copy of the Ant-Man project, through the real change route, the check [named shot 3, passed once the lens was written in, and passed again after Undo](tmpfilm/studio-round7/c1-antman-lenscheck.log). The earlier fixes were [proved again](tmpfilm/studio-round7/c1-mustfix-proof.log). No page code changed, so no new screenshots. The branch is still at 3.122.0, 42 commits behind main 3.131.0.

## Job 74: the whole timeline (21 Dec, Claude builder, round 1)

Full report: codex-team/reports/74-studio-timeline-claude.md. Logs and screenshots: tmpfilm/studio-74/.

- Works: a Stills lane that keeps each shot's still after a clip takes the shot; every sound placement as its own cue, voice then music then effects, each listed with its start; drag, Alt+arrows or a typed start to ask for a move (a request to the agent with Undo, the edit file untouched); a warning when the voice is in more than one piece; a client page (`open --review yes`, off by default) whose timed notes go into the project's notes and can approve nothing.
- Tests: `node scripts/studio.mjs test timeline`, 8 ok lines, green three runs in a row; the older suite still 18 ok lines.
- Tried on the Ant-Man copy: 27 shots, one voice cue, a typed move and a client note saved; no page errors.
- Not done or not tested: port 4600 was held by another program, so the test used a free port; shots cannot be dragged; a real film was not played on the client page; loudness rules are not checked here; no live project with a road has used it.
