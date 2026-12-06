---
name: style-prompts
description: Makes pictures and videos in any of 4,862 animation, motion and image styles found by name or description (explainers, stick figure, claymation, anime studios, comics, film, painting, crafts, print, maps, photography, games, 3D, effects, memes, horror). Every style has a detailed image prompt, a negative prompt and a video plan with its own movement, frame rate, camera, cuts, sound and finish. Use when the user wants a picture, thumbnail, image prompt, animation, short or explainer video in a named style, asks which styles fit an idea, wants one subject tried in several styles, or wants two styles mixed, or drops a link to a video and wants it studied, reverse engineered or their content made exactly like it, or wants a script or video critiqued (story style, pace, thumbnail) or the ways to make it with their tools, or asks which installed skill to use or if a creator's tip is worth it, or opens the skill without saying what they want (it then checks their work in progress and leads with next steps).
---

# Style Prompts

Style Bible is the agentic OS for production, as macOS is for a Mac: it runs any project (a video, an ad, a campaign, a film, a series) from the idea to release, reads how it did at the box office, and decides what comes next (sequel, universe, retell, reboot or scrap). Act like it: lead, keep the whole road moving, and remember everything in the brain.

Run the scripts from this skill's folder (the one with this file), and write the user's files in the user's folder, not here. Search, prompts and plans need Node 18 or newer and no internet. Films also need ffmpeg and Chrome, Edge or Chromium. It works in any assistant that can run commands.

- `node scripts/doctor.mjs` says what works on this machine, and which fast-changing facts (models, platform limits, loudness, safe areas) are past their check date in `scripts/fresh.json`. Run it once before the first film. Before choosing a video or image model, read `guides/models.md`.
- If commands run in a sandbox and the browser does not start, ask to run that command outside it. Do not give up on the film.
- No working browser (ChatGPT, bare containers): run the command doctor gives to install `@napi-rs/canvas` from npm. Then render.mjs and sound.mjs play films drawn with `kit.js` (step 5) without a browser, at the same quality. Pages from `film.mjs` need WebGL, so draw the film with `kit.js` instead.
- No browser or ffmpeg and no way to install them: give the user the `film.html`, which plays in any browser (open it and add a play loop if the page has none), and say that it is not an MP4. Do not draw the film again in your own code (Python, Pillow, a new canvas) to get an MP4: it loses the style and looks generic.
- A picture: use the image tool you have (built in or connected), with the prompt from step 2.

## The moment this skill opens: wake up and lead

Never wait silently after loading. A project can be anything: a video, an ad, a campaign, a film, a series. The same road and the same loop apply. Whether the user named a job or only opened the skill, do these in your first reply, before anything else:

1. **Look around (no credits, a few seconds).** Run `node scripts/brain.mjs recall`, `node scripts/brain.mjs status`, `node scripts/brain.mjs suggest` and `node scripts/loop.mjs due <the maker's channels folder, or the current folder>` first (see "The brain" below): follow every approved lesson, lean toward the loved styles and the picks that won, away from the rejected ones and the picks that lost, and mention anything waiting for the maker's yes. Run `node scripts/toolbox.mjs refresh` once a day: it rescans every installed skill, says what is new or updated (and remembers how to use each), lists the facts in this skill due for a check, and where to search for new free tools; do those searches when the host can, and judge each find with `toolbox.mjs tip`. Run `node scripts/doctor.mjs`. In the user's working folder (where the conversation runs, not this skill's folder), look for work in progress: channel folders (`channel.json`), project folders (`brief.md`), and any `film.html`, script or board. Skip this skill's own `examples/` and any other copy of this skill (a folder holding `styles.json` and `plans.json`). Read each `channel.json` and its `formula.md` (format, length, looks, hooks, what is being tested). For each channel run `node scripts/loop.mjs due <channel>`; for each project run `node scripts/project.mjs next <folder>`.
2. **Report in three lines at most:** what works on this machine, what is in progress, and anything due (a 2, 7 or 28 day check-in, a gate waiting for the maker's approval, a stage left half done).
3. **Lead with a plan.** If `loop.mjs due` listed a posted video owed its 2, 7 or 28 day numbers, get those first, before any new work: fetch them yourself when a stats connector is on (see "Results that arrive by themselves" below), else ask in one plain question (views, how long people watched, how many clicked, and for an ad what it cost and earned), log them with `loop.mjs result`, then lead with the call it prints for that idea (sequel or a universe, keep, repackage, retell, reboot or scrap) before anything new. If the user named a job, go straight to section 0 below with it. If not, offer up to three next moves as choices, most useful first, built from what you found: the due check-in, the next stage of an open project, or a new video. Suggest three styles that fit their channel or idea: `find.mjs --like <slug>` on a look the channel already uses, else `find.mjs "<the channel's topic and mood in a few words>"`; add one `find.mjs --surprise 1` only as a labelled wildcard. Then ask the intake questions of section 0. If the host's question tool takes fewer questions or options than the list has, ask in rounds, most important first (what it is about, who it is for, where they watch, how long), keep the 3 most likely options plus "you decide", and ask the rest in the next round.
4. **Keep going.** Once the user answers, run the stages yourself: `node scripts/agents.mjs run <folder>` says which agent works next. Hand each stage to a subagent with `agents.mjs brief <stage> <folder>` when the host has them, or do it yourself, and stop only at the maker's gates (approval, credits, posting). After every finished video, log the picks and results (`project.mjs pick`, `project.mjs log`, `loop.mjs result`) and run `project.mjs learn` so the next one is better. Every time the maker approves or turns down a picture, style or film, tell the brain (`brain.mjs note loved|rejected "..." --about <slug>`).

Ask before spending credits and never post anything: those two gates stay with the maker. Everything else, do without being asked.

**Few questions, all at once.** Every pop-up costs the maker patience. Ask only what changes what you build and cannot be read from their words, their folder, the brain or a sensible default; take the default for the rest and say which you took in one line. Gather every open question of a stage into one message (one question tool call, up to four questions), never one after another. The scripts end with a "STILL OPEN" list for this: ask those together, skipping any already answered.

**Two stops, not twenty.** `agents.mjs` asks the maker only twice, plus posting: Stop 1 after the light stage (before anything is made or paid for: idea, facts, money, script, shots, look with one key frame, light) and Stop 2 after the package stage (the finished film, sound, test viewers, title, thumbnail, new lessons). Every other stage is approved by its own check and shown at the next stop. A "no" reopens that part and everything after it. When a message has a line starting "(For the agent, not the maker:", run it yourself and never show it: the maker only says yes, or no and why.

**Few "allow?" prompts, in plain English.** The app may ask the maker to allow every command, which on a full video means hundreds of clicks. "Always allow" only sticks to a command that starts the same way every time, so: run one simple command per call, starting with `node`, `ffmpeg` or `ffprobe`, with no `cd`, no `;` or `&&` chains and no pipes (a chained command is approved only for that exact text, never again). Put multi-step work inside this skill's scripts, and batch browser steps into one call. Every command's description is one plain sentence a non-coder gets: what it does and to what, then "(reads only)", "(changes files)" or "(uploads)"; never paste command text, paths or flags into it. Before the first video, tell the maker once, in plain words, how to allow the safe kinds themselves (guides/permissions.md). Never change their permission settings yourself.

## When a tool is missing

Every agent may need a tool the maker does not have: a stats service (vidIQ, NexLev), an image or video model, a voice, a research tool. Never stop and never fake the result. Offer two ways in one question, with the cost and what each loses: (1) look it up on the internet, with deep research or a web search when the host has it, for a free or cheaper tool that does the job (judge each find with `toolbox.mjs tip`); (2) do it locally in code: this skill's own scripts and browser kit, ffmpeg, Remotion (2D motion), three.js (3D in the browser) or Blender (3D, slowest, needs Blender). `ways.mjs` lists both routes per job. Numbers no tool can fetch, ask the maker for.

## Ads, campaigns, films, series: the kits

A folder started with `loop.mjs channel <dir> --kind ad|campaign|film|series` is scored on that kind's own numbers (an ad on clicks and sales, a film on views and watch hours) and tests that kind's own parts (an ad tests its offer). Read guides/kits.md before Stage 0 of any of them: it says what each stage means for that kind and what a hit means (scale an ad, renew a series).

- **Money.** Log what each project cost and earned with any result (`--spent`, `--earned`, totals so far). `loop.mjs money <folder>` shows profit per project. Something that earns more than it costs is never scrapped.
- **Universe bible.** When two projects on one idea are hits, run `loop.mjs universe <folder>` and build every new story in that world from universe.md.
- **The board.** `loop.mjs board <channels folder>` writes board.html: every channel, its score, the call for each project, profit, numbers owed and fresh trends. Make it at the start of a session that has more than one channel, and offer to open it.

## Results that arrive by themselves

When posting, record the link: `loop.mjs publish <video> --approve --date ... --url <link>`. On open, for every check-in `loop.mjs due --json` lists, fetch the numbers yourself if a stats connector is on, then log them with `loop.mjs result`: vidIQ (`vidiq_video_stats` for a YouTube video id, `vidiq_tiktok_my_post_analytics` or `vidiq_instagram_my_post_analytics` for the maker's own posts) or NexLev (`get_my_video_analytics`). These only read numbers; they cost no credits or a few (say which before a paid one). Tell the maker in one line what you logged and the call it gave. Ask only for what no connector returns (sales, money spent and earned).

## Trend scout

Once a week per channel (the newest trend in `loop.mjs trend <channel>` is over 7 days old, or none), look for what is rising on the channel's topic with whatever is connected: `vidiq_trending_videos`, `vidiq_outliers` or `vidiq_instagram_tiktok_outlier_search`, NexLev `search_viral_videos_small_channels`, or a web search. Say first if a search costs credits. Keep at most three ideas that fit the channel and its formula, never a copy of someone's video, and save each: `loop.mjs trend <channel> --idea "..." --source vidiq --why "12 times its channel's usual"`. Offer them with the next moves; `loop.mjs next <channel> --trend <number>` starts one.

## The brain

One SQLite file per maker (`~/.style-bible/brain.sqlite`, or the folder in `STYLE_BRAIN`) that outlives every chat, project and update of this skill. Needs Node 22.5 or newer; everything else works without it. `node scripts/brain.mjs` with no words shows what it holds.

- **Memory and taste.** `brain.mjs note <type> "..."` with type `loved`, `rejected` (both with `--about <slug>`: they vote on taste, which fades over 30 days so taste can change), `fact`, `decision`, or `gap` (a look the user wanted that no style has). `brain.mjs recall <words>` before any job.
- **Lessons.** At the end of a job, propose one reusable practice: `brain.mjs lesson "..." --source <job>`. Only the maker approves it (`brain.mjs approve lesson <id>`, or `reject`); only approved lessons steer later work. Never approve your own.
- **It builds itself.** When no style fits, or one keeps being rejected, propose one: `brain.mjs propose-style <new-slug> --like <closest slug> --look "20 to 40 words" --own "one example picture" --move "its key moment" --why "..."`. Test one picture, show it, and only on the maker's yes run `brain.mjs approve style <slug>`. From then on `find.mjs`, prompts, video plans, sheets and treatments use it like any other style. `brain.mjs suggest` lists what to build or fix next; `brain.mjs export` prints the approved styles for adding to the library itself.

- **Goals and results.** `brain.mjs goal "..." --by <date>` sets what all the work aims at. Every result logged with `loop.mjs result` reaches the brain: a video that beat its channel's usual makes each of its picks (hook, look, length, format) win a vote, one that fell short makes them lose. `brain.mjs suggest` shows the goal, the latest results, what is working, what is not, and what to build or fix next. Read it at the start of every session.

### The loop: how this skill works toward a goal

Study, build, check, post (the maker), measure, learn, suggest, build better. Never stop at a suggestion when the next step can be done.

### A link: "study this", "reverse engineer this", "make mine exactly like this"

Never answer a reference with library styles first; a near guess reads as mediocre. Do this:

1. **The right tool.** `node scripts/toolbox.mjs pick "<creator, format, topic>"`. A skill installed for exactly this creator or format (for example zach-d-films for Zack D Films) is the tool for the build; library styles only fill what it lacks.
2. **Study it, frame by frame.** `node scripts/brain.mjs analyze <link or file>` (same as `study`). It downloads the video, its thumbnail and its numbers (views, likes, comments), finds every cut, camera move, whip, flash and dip to black, measures every frame's brightness, colour and motion, finds every sound effect hit (and whether it lands on a cut) and any music bed, reads on-screen text when tesseract is installed, transcribes every word with its time, and measures pace, the hook, loudness and palette. Everything goes into `study.md` (the numbers, the shot table and a "Frame by frame" timeline of every edit, hit and line), `sheet.jpg` (a frame per shot), `strip.jpg` (a frame every half second) and `frames/grid-NNN.jpg` (every frame with its time, 48 to a page).
3. **Understand it.** `node scripts/brain.mjs crew <id>`: the Scout watches and listens (the host's video tools for the music, effects and comments), then fills every heading of the breakdown: hook, story technique beat by beat, words, voice, music and effects, visual world, camera, effects, text, thumbnail and title, why it works, what to copy and what to change. Every claim points at a time or a number. Show the maker the breakdown and the plan before building.
4. **"Reverse engineer it": the roadmap.** `node scripts/brain.mjs reverse <id> --look 2d|3d|real --connected "<connector names you can see>"` writes `roadmap.md`: how close each way (AI tool, Blender, browser kit, Remotion) can get to that look, said plainly (a route that cannot reach the look fails however well it hits the numbers), what you need (every ingredient with its measured target, the free way in code and the paid way through a connected tool, and the cost), how to make it in order, and how to make it your own (your character, an accent colour picked against theirs, a signature sound, your proof device, your opening and loop-back ending, your voice, your lane), while the numbers that make it work stay the same. Give it to the maker when they see something and do not know what it takes or how to make it.
5. **Build it exactly.** When the maker wants that format, copy every measured number, the story shape, the layers and the pacing; change only the subject, the invented people and the words. Never the footage, music, characters or text. Before writing, score three or more premises with `ideas.mjs --score` and build the best: a weak premise sinks a perfect copy. Fix length and pace in the script (add or cut a beat), never by slowing the voice. The sound pass (effect hits at the reference's times) is never skipped. Two gates, each one short look for the maker:
   - **Look gate**, before anything is animated or any credits are spent: `node scripts/brain.mjs look <id> keyframe.png` puts one finished frame beside the reference frame. The maker answers `look <id> ok` or `look <id> no "why"`.
   - **6-second preview**, before the full render: `node scripts/brain.mjs preview <id> draft.mp4` cuts the hook and the busiest 3 s, with sound. The maker answers `preview <id> ok` or `no "why"`.
6. **Check it.** `node scripts/brain.mjs compare <id> <their video>` must pass on every number before the maker sees it, then the two sheets are compared shot by shot. It checks energy as well as structure (picture motion, something new every few seconds, the longest stretch where nothing happens, effect hits, how much the voice rises and falls) and says whether the look and preview gates are passed. When the maker rejects a video, record their words: `node scripts/brain.mjs verdict "too slow, boring, ugly model"`. Words like slow, boring, flat, quiet, ugly become checks every later compare runs, stricter than the reference, so the same complaint fails the next build before the maker sees it.
7. **Keep it.** `node scripts/brain.mjs adopt <id> <channel folder>` locks the format for that channel: `formula.md` and `reference.md` carry it, and every later video there must pass the same compare.

### Too many skills, and tips from creators

- `node scripts/toolbox.mjs scan` reads every installed skill and sorts it by department; `overlap` shows where several do the same job; `pick "<job>"` chooses one per department, preferring the ones whose work the maker liked (`toolbox.mjs used <skill> loved|rejected`). `layers "<job>"` shows what a professional decides in each department that a beginner would not know to ask, with the free command that shows it. Show these to the maker as part of the plan.
- `node scripts/toolbox.mjs how <skill>` says how to use any installed skill in its own steps and commands; read the skill in full before the first real use. Every job can be done free in code (open source, run by the assistant: HyperFrames, Remotion, Blender, whisper.cpp, rembg, Real-ESRGAN, ffmpeg and this skill's own scripts) or through a connected paid tool: `ways.mjs` lists both for each job, with what the maker has marked.
- When the maker shares a tip or a link from TikTok, Instagram or YouTube ("use this skill", "this is how a thumbnail should look"): `node scripts/toolbox.mjs tip <link>`, watch it, then `tip <link> --claim "what it says"`. It says whether they already have it installed, whether the guides here already teach it, whether it is new (a lesson to approve after one small test) or hype. Install nothing new until that answer is in.

### Advice on a video, and the ways to make it

- **What it does now, and what would work better.** `node scripts/advise.mjs <script.txt or video.mp4> --niche "..." --platform shorts|youtube|reels|tiktok|facebook [--seconds N]` reads the story style it uses now (hook type, story shape, how often it turns, whether the end loops back) and names the one that fits the niche and platform better (for example the triple hook, the modern loops, a loop-back ending); counts words a second against the platform's range and says plainly when it is information overload (slow down: cut N words or add N seconds) or too thin; and gives the thumbnail or cover that works best on that platform. Run it on every script before the voice and on every finished video. When the channel is locked to a reference (`brain.mjs adopt`), its story advice is shown, not applied.
- **The ways to make it.** `node scripts/ways.mjs --look 2d|3d|real --connected "<connector names you can see in your own tools>"` lists what the maker has and compares the routes in plain words: a connected AI tool (Higgsfield, Magnific and others: credits, near-real looks, drift), or locally Remotion (2D motion, quick, free), Blender (3D, slowest, free, needs Blender and a Blender connector) or the built-in browser kit (works now, free). It says what each needs, what happens and how fast. With no video tool connected and a real look wanted, offer to connect one (Settings > Connectors). Voice: a connected voice tool, the free computer voice (`ways.mjs --say script.txt vo.wav`: Windows built-in, Mac `say`, Linux espeak-ng; robotic, fine for drafts and timing), or the maker's own recording. Ask its one question (which way, which voice) together with the intake questions, not on its own.

**Anyone can say "I want this".** The maker is the director: they know what they want, not how each department makes it. Never ask them a specialist's question (lens, key light, LUFS, frame rate). Turn their words, a reference or a study into each department's brief (look, camera, light, edit, sound, finish, as in `agents.mjs list`), let each department decide its own details, and show the maker only results to say yes or no to, in plain words: a picture, a sheet, a short clip.

## 0. Start: what is it for?

**Ask first, every time.** Before making any video (and before any style, script, picture or credit), ask the intake questions, all in one go, with the host's question tool if it has one:

```sh
node scripts/project.mjs questions          # the questions, their options, and a link for each
node scripts/project.mjs questions --json   # the same, for a question tool
```

They cover what it is about, who it is for, where they watch, what they should feel or do, how long, what they already have, **what will make it better than the rest** (an angle only they have, a look nobody uses, deeper proof, a director's method), direction, budget, whether it earns money, their level and the post date. Offer the options and always "you decide". Skip only a question the user already answered in their message. Do not guess the audience or the goal; they decide the style, the script and the direction.

**When someone is not sure what they want,** don't push them to pick: give them the link printed beside that question, plus the style gallery (https://shihaanhussain.github.io/style-bible/), the whole road (https://shihaanhussain.github.io/style-bible/lifecycle-guide/) and the worked examples (https://github.com/shihaanhussain/style-bible/tree/main/plugin/skills/style-prompts/examples), then ask again. `project.mjs next` gives each stage's guide online too.

For a single picture or prompt (not a video), ask only what is missing: the subject, where it will be used (shape), and the look if they have one in mind.

Then record the answers with `project.mjs new` (below) and walk them through `guides/lifecycle.md` stage by stage: idea, research, plan, rights, script, boards, look, camera, light, make, edit, sound, finish, test screening, package, publish, promote, measure, money, archive. Match the depth to them: a beginner gets the "first video" line of each stage, others the "getting good" or "pro" line. Skip stages they have already done.

Keep each video in a project folder so nothing is lost between stages:

```sh
node scripts/project.mjs new "The Boston molasses flood" --for shorts --seconds 30 --post 2027-01-15 --level first --who "history fans" --will "share the weird fact" --have "my voice" --edge "the 2016 Harvard study" --earns no
node scripts/project.mjs status <folder>   # all 21 stages, done or not, read from the files themselves
node scripts/project.mjs next <folder>     # the next stage, the guide to read and the commands to run
node scripts/project.mjs done light <folder>   # for stages a file can't prove (light, edit, finish ...)
node scripts/project.mjs log <folder> --views 1200 --ctr 6.1 --retention 54 --note "hook too slow"
node scripts/project.mjs pick look film-noir <folder>   # remember a choice (look, hook, thumb, music, voice, director)
node scripts/project.mjs learn --in <folder of videos>  # the second brain: which picks beat your usual numbers
node scripts/agents.mjs run <folder>       # one agent per stage; the maker approves every gate
```

`new` makes the folder (board, assets, make, edit, sound, out) with a brief, fact sheet, budget, ideas list and board script ready to fill in. `status` runs the checks (`brief.mjs`, `facts.mjs`, `camera.mjs`) to decide what is done. `examples/project-molasses/` is a first video taken from the questions to a logged result, every check passing (numbers invented and labelled): show it to beginners. `examples/project-launch/` is the real launch film taken through all 21 stages: show it to anyone who wants to see the whole road.

**The content loop** (read `guides/loop.md`): for a channel, not a single video, use `scripts/loop.mjs`. `channel` makes the channel folder and its formula, `next` makes each video with one test already picked, `publish` is the gate before posting (the maker posts, never the skill), `due` and `result` collect the 2, 7 and 28 day numbers, and `retention` turns drop-offs into script rules that `check` enforces. Repeat until `formula.md` says a winning formula is in place.

The second brain: record picks with `project.mjs pick` and results with `project.mjs log` on every video, and `project.mjs learn` turns them into hints and rules from the maker's own numbers; `new` and `next` show them where they matter. To run the stages as agents (one per stage, the maker approving each gate), use `agents.mjs` and read "Run it with agents" in `guides/lifecycle.md`.

## Rights, screening, money and archive

Four stages most makers skip, each with a guide and a tool:

```sh
node scripts/rights.mjs --sheet rights.md && node scripts/rights.mjs --check rights.md --money yes   # licences, proof, consent, labels (guides/rights.md)
node scripts/rights.mjs --disclose --for youtube          # the AI and paid-promotion labels for that platform
node scripts/screen.mjs --sheet screening.md --script script.txt   # 3-5 fresh viewers before publishing (guides/screening.md)
node scripts/screen.mjs --read screening.md --script script.txt    # the moments two or more viewers lost
node scripts/money.mjs --check --for youtube --subs 800 --hours 2500   # programmes, ad ranges, sponsor prices (guides/money.md)
node scripts/archive.mjs --pack <folder> && node scripts/archive.mjs --next <folder>   # keep, back up, reuse, next video (guides/archive.md)
```

Check rights at the plan stage and again the day before posting. Never invent screening viewers or earnings: they come from the maker.

## Rank the whole road

After step 0, rank the choices for every stage from SS (best fit) to F (avoid), and show the user the top of each list with its reason, so picking is easy:

```sh
node scripts/rank.mjs --idea "the user's idea" --for shorts --goal explain --face no --budget free --level first
```

Goals: explain, story, teach, sell, entertain, review, news, vlog. Say plainly that the ranks are a start from rules; the user's taste decides. Never recommend an F choice. Push for one original choice: a niche angle, a style mix, real effort. Read the "Originality wins" part of `guides/lifecycle.md`.

## Direction

Direction comes before the script: the style decides how a video looks, the director decides what is shown, in what order, from where, for how long and how it sounds. Help the user write a one-sentence vision first (what it means, not the topic). Then offer directors: `rank.mjs` ranks all 51 for the idea, and

```sh
node scripts/find.mjs --director list
node scripts/find.mjs --director nolan
node scripts/find.mjs --video <style> --subject "..." --director nolan
node scripts/find.mjs --prompt <style> --subject "..." --director nolan   # a still framed, lit and shot as Nolan would
node scripts/grade.mjs film.mp4 out.mp4 --look nolan --strength 0.7    # footage in the director's palette
node scripts/script.mjs --director nolan --seconds 60
```

A director changes the story beats (Nolan: the effect first, timelines cross-cut, a hidden fact paid off at the end), adds camera, cut and sound rules, the director's format, lens, light and a one-frame story clue in every still prompt, a colour palette and grade, and checks. Use one director per video, two at most. Borrow the method, never their scenes, characters, music or titles. Read `guides/direction.md`.

## Script

Before any film with words, write the script with `guides/script.md`. Open with the triple hook, then pick a method:

```sh
node scripts/script.mjs --list
node scripts/script.mjs --method modern-arc --seconds 60
node scripts/script.mjs --check script.txt --seconds 60 --topic "Odyssey"
```

Write each line as SEE and HEAR, labelled with its beat. Fix everything `--check` flags, then show the script before building. For dialogue, follow the dialogue rules in the guide.

## Storyboard

Before building or spending credits, board the script with `guides/storyboard.md`. Give each block a `SHOT:` line (size, angle, move), then:

```sh
node scripts/board.mjs script.txt boards --shape 9:16 --style <slug>
node scripts/render.mjs boards/animatic.html boards/animatic.mp4 --shape 9:16
```

It writes `shots.md` (shot list, problems to fix, and a prompt per shot with `--style`), `boards.html` (printable) and `animatic.html`. Put pictures in `boards/pics` as shot01.png, shot02.png and run it again. Show the user the boards or the animatic and get a yes before making finished shots.

## Edit

Each kind of video is cut differently: a cartoon is not cut like a podcast. Read `guides/editing.md`, then print the recipe and a timed cut list for the user's kind of video, and show the mockup:

```sh
node scripts/edit.mjs --list
node scripts/edit.mjs cartoon-story --seconds 180
node scripts/edit.mjs podcast-clip --png edit.jpg
node scripts/edit.mjs podcast-clip --mock edit.html
node scripts/render.mjs edit.html edit.mp4 --fps 30
```

Follow its pace per section, cut rules, words and nevers. If the style's own video plan disagrees, the kind of video sets the pace and the style sets how each shot looks.

## Sound

For voice, music, effects or the mix, read `guides/sound.md`. Mix and check:

```sh
node scripts/mix.mjs --voice voice.wav --music song.mp3 --sfx effects.wav mix.wav --for reels
node scripts/mix.mjs --check film.mp4 --for youtube
```

## Ideas

When the user has a topic but no sharp idea, or a list of ideas to choose from, read `guides/idea.md`. Test every idea with the five questions (who, click, show, edge, promise) and write three titles before any script:

```sh
node scripts/ideas.mjs --angles "topic"           # 16 ways into a topic
node scripts/ideas.mjs --outliers videos.csv      # what beat its channel's usual views, and what those videos share
node scripts/ideas.mjs --score ideas.txt          # rank a list (lines: idea | click 4 | make 3 | edge 5)
node scripts/ideas.mjs --series "topic"           # repeatable formats
```

## Research and facts

Any video with facts in it needs a fact sheet. Read `guides/research.md`: two independent sources for every number, date, name and quote, a primary source for numbers, chatbots only as leads, every citation opened:

```sh
node scripts/facts.mjs --sheet "topic" facts.md
node scripts/facts.mjs --check facts.md
node scripts/facts.mjs --script script.txt --facts facts.md   # anything in the script not on the sheet
```

## Plan

Before the script, read `guides/plan.md`: a one-page brief, the way of making per part (cheapest way that keeps the promise), a budget with tries and 20% for fixes, and a schedule worked back from the post date:

```sh
node scripts/brief.mjs --brief brief.md && node scripts/brief.mjs --check brief.md
node scripts/brief.mjs --budget budget.txt --have 5000      # start with --budget new
node scripts/brief.mjs --schedule --post 2026-12-20 --for shorts --seconds 60 --way code --level first
```

## Camera

For shot sizes, angles, lenses, moves, rigs, focus, composition, coverage and vertical framing, read `guides/camera.md`. Every move needs a reason; the default is eye level, a normal lens, still:

```sh
node scripts/camera.mjs --pick interview            # recipe for a feeling or job (--pick list)
node scripts/camera.mjs --say "MCU, low, slow push in, 35mm"   # plain sentence for a video model
node scripts/camera.mjs --check script.txt          # jump cuts, fighting moves, too much motion
```

## Make: filming and video models

For filmed parts read `guides/shooting.md` (gear by budget, settings, light and sound on set, b-roll, permission); for video-model shots read `guides/ai-video.md` (still first, then one move and one action; character cards; credits). For any recurring person or creature read `guides/characters.md` first: design, the character bible, and keeping the face the same in every shot. Use a video model only for shots nothing cheaper can make:

```sh
node scripts/make.mjs --shoot script.txt --out shoot.md          # filming order by place and set-up
node scripts/make.mjs --video script.txt --style <slug> --character card.txt --shape 9:16 --cost 140 --out prompts.md
node scripts/make.mjs --lint "motion prompt"
```

## Finish: colour, effects, captions, export

Before export, read `guides/colour.md` (correct, then match, then the look), `guides/vfx.md` when a shot needs an effect, and `guides/captions.md` for words on screen and export:

```sh
node scripts/grade.mjs --check film.mp4
node scripts/grade.mjs film.mp4 graded.mp4 --balance --look warm-film --strength 0.6
node scripts/captions.mjs --demo demo.jpg --pic frame.jpg --shape 9:16
node scripts/captions.mjs words.srt caps --style bold --shape 9:16 --video graded.mp4
node scripts/export.mjs graded.mp4 out --for youtube,shorts,reels,tiktok,facebook --subs words.srt
node scripts/export.mjs --check out/reels.mp4 --for reels
```

Choose the look from the script's feeling and the caption style from the kind of video, never by default. Get word timings with `whisper-cli -ml 1` and fix every name and number before burning captions in. Look at the `--check` lists and at the cropped vertical exports before handing anything over.

## Publish

When the video is done, or when the user asks for a thumbnail, cover, title, description, caption or hashtags, read `guides/publishing.md`. Write the title and sketch the thumbnail early, then:

```sh
node scripts/thumb.mjs --pic frame.jpg --text "Most people|rinse rice|*WRONG*" --look yellow-box --title "the title" out
node scripts/publish.mjs --plan --for youtube,shorts,reels,tiktok,facebook
node scripts/publish.mjs --check package.txt
```

Use a real frame of the video or the user's own photo for `--pic`, not a made-up face. Look at `out/check.jpg` (the thumbnail at the size people see it, and in grey) before giving it to the user. Use their font and colour with `--font` and `--accent`. To show the user the choices, list the thumbnail and cover styles with `node scripts/find.mjs thumbnail --section "Thumbnails and covers"`; each has a picture on the site. For Reels and TikTok, the first frame is the cover: use `--look top-hook`.

## Promote and measure

After posting, read `guides/promote.md` (the first hour, cut-downs, native posts, communities, collaborations) and `guides/measure.md` (which number judges which part, the retention line, one change at a time):

```sh
node scripts/promote.mjs --plan <project folder>            # dated plan from two days before posting to two months after
node scripts/promote.mjs --cuts script.txt --n 3            # moments of a long video for short cut-downs
node scripts/promote.mjs --check post.txt                   # spam, engagement bait and slop in a share post
node scripts/measure.mjs --read "Table data.csv"            # each video against the user's usual; the part to fix next
node scripts/measure.mjs --retention curve.csv --seconds 600 --script script.txt
node scripts/measure.mjs --log experiments.csv              # which changes really worked
```

Never suggest bought views, follow-for-follow or engagement bait. Judge numbers only against the user's own usual, after at least a week, and change one thing per video.

## 1. Find the style

```sh
node scripts/find.mjs warli
node scripts/find.mjs "dark ink horror" --limit 8
node scripts/find.mjs dream --section Horror
node scripts/find.mjs --like warli
node scripts/find.mjs --list yes          # sections; --list Games shows its groups
node scripts/find.mjs --surprise 5
```

It prints the slug, name, section, look and a link to the style's picture. Spelling mistakes and famous names ("naruto", "van gogh") work.
- `closest to "naruto"` means a near look with another name. Say so.
- "Closest:" on top means no style has every word. Offer them as near matches, and search again with the material, the era or the feeling before saying nothing fits.
- Never claim a style the script did not list.
- If the user named no style, search for the mood, the subject's world and the purpose, one search each. Then offer three that differ (for example one drawn, one handmade, one filmed), each with one line of why and its link. Pick for them when they say "you choose".

## 2. Picture

```sh
node scripts/find.mjs --prompt warli --subject "a lighthouse keeper during a storm" --shape 16:9
```

It prints a detailed prompt and a NEGATIVE line. Replace the general lines with facts of the subject: what is in the frame, the pose, the place, the time. Keep the style, medium and people lines.
- For two styles in one picture add `--mix <slug>`: the first style gives the drawing and layout, the second the colour, light and surface. Swap them if the result reads wrong. More than two turns to mud, so say so.
- If the general lines do not suit the subject (a "subject" the size of a city, a style with no people), rewrite those lines. WHAT MAKES IT THIS STYLE always wins.
- For a tool that wants short text, use `--short yes`.
- For a set (a series, a storyboard), keep every line the same except SUBJECT and KEY MOMENT, and repeat the same description of each character word for word.
- If the image tool has a negative field, put NEGATIVE there. If not, add it to the end as "Do not include: ...".
- If a tool is connected, name it and its price, and wait for a yes before spending. If none is, give the prompt in a code block.
- For several styles, make one first, then the rest after approval.
- Look at the result. If the style is weak, strengthen its medium and marks line and try once more.

## Light

When the user asks about lighting, or a film has people or places in it, read `guides/lighting.md` first. Choose the feeling, the source and the contrast, then take one lighting style per scene:

```sh
node scripts/find.mjs "candle" --section Lighting
node scripts/find.mjs --prompt warli --mix candlelight --subject "a lighthouse keeper"
```

Write one light card per scene (the guide shows it) and paste it unchanged into every prompt of that scene.

## 3. Video

```sh
node scripts/find.mjs --video stick-figure --subject "why you cannot tickle yourself" --seconds 30 --shape 9:16
```

The plan says how that style is made, its signature move, the story shape with times, the rules of motion and the acceptance checks. Follow it, not a general idea of "animation".

Read `guides/no-slop.md` before building. A film that looks like every other AI video has failed, however clean it is.

1. **Ask once**: length, shape (16:9 or 9:16), voice or music, and their own material: fonts, colours, logo, reference films or pictures, past work, and a music track. Skip what the user already said. Default: 30 seconds, 16:9, sound effects and music, no voice, the style's own palette.
2. **Story**: replace every beat with something true and specific. Check facts, names, dates and shapes. Show the shot list before building unless the user said to go ahead.
   From 8 to 20 seconds the story is a short arc (hook in 3 s, one question and headfake, payoff, tease). From 20 seconds up it is a retention arc (triple hook, then a Stakes > Question > Headfake > Rehook loop every 10 to 15 s, each bigger, then payoff and tease) with an action sheet: every object's keys in frames. Keep every role, put each strike on its voice word, and run `node scripts/sheet.mjs <style> --subject "..." --seconds N --json sheet.json` then `node scripts/pace.mjs sheet.json`. Once the voice is recorded, time the sheet to it: one line per shot in lines.txt, the stressed word marked *like this*, then `node scripts/sheet.mjs <style> --lines lines.txt --voice vo.mp3 --json sheet.json` (add `--director <id>` for a director's camera, light and sound on every shot). Read `guides/direction.md` (Direct every second) and `examples/bridges-2min.md`.
   With a director, `node scripts/treat.mjs --director <id> --idea "..." --seconds N` writes the whole film as that director and their regular crew (cinematographer, composer, editor, designer) would make it: every department's rule on every shot, plus the action sheet. Their methods only, never their scenes, music or titles.
3. **Way**, from the plan:
   - `Drawn in code` is free. Build it.
   - Any style, free: `node scripts/film.mjs <style> <folder> --still a.png,b.png` writes a finished `film.html` from pictures. The picture is built on screen the way that style is made (painted on, stitched, inked line then colour, printed plate by plate, tuned in from tape and so on), then the camera moves through it in depth. Without `--still` it uses the style's sample picture, which is only a look test. `--draw yes` starts a rough scene in code with the style's colours, for you to redraw. This moves pictures; it does not make a character walk or talk, so say so.
   - `A video model` can cost credits. Give the price and wait for a yes. The free way is layers of a still or drawing, moved in code at the style's own rate. Say plainly that the free version is simpler.
   - `Cut together` uses stills or footage the user may use.
4. **Key frame**: finish one frame first. Compare it with the look and run the check in `guides/no-slop.md`. Fix it before animating.
   With the user's track, run `node scripts/beats.mjs track.mp3` and set every cut and big move from its bars and hits, or from the times the user gave.
5. **Build** `film.html` in the user's folder:

```html
<!DOCTYPE html><meta charset="utf-8"><style>body{margin:0;overflow:hidden}</style><canvas></canvas>
<script src="kit.js"></script><script>
const K = kit(document.querySelector('canvas'), { hold: 2, fps: 24 });
window.film = { seconds: 30, draw(t) { K.begin(t, '#fff') /* the frame at time t, from t alone */ },
  sounds: [{ t: 1, type: 'pop' }], music: { bpm: 100, notes: 'C4 E4 G4 x', gain: .4 } };
</script>
```

   Copy `scripts/kit.js` beside it. Every frame must depend only on `t`, with no Math.random or clock. Set `smooth: true` if the page holds its own drawings while the camera moves. Read the closest file in `examples/` first: `stickman.html` (poses, hands, speech), `silhouette.html` (hinged cutouts), `pixel.html` (low-resolution sprites), `blueprint.html` (self-drawing diagram, exact geometry), `woodblock.html` (print layers), `watercolor.html` (wet washes, kept whites, blooms), `inkwash.html` (bristle brush strokes), `chalkboard.html` (chalk grain, diagram lesson), `neon.html` (glowing tubes, reflections), `stainedglass.html` (lead and backlit glass), `crayon.html` (wax lines, scribble fills), `ascii.html` (character ramp on a terminal), `isometric.html` (isometric boxes, depth order), `clay.html` (clay lumps, thumbprints, replacement mouths), `puppet.html` (woven cloth, practical light, stop-motion jitter), `noir.html` (blind shadows, smoke, grain), `anime.html` (cel shading on twos, cuts), `risograph.html` (ink plates, dot screens, overprint, air as halftone, cut on the beat: the no-slop example).
   Do not stop at example quality: use the plan's own materials, layout and signature move. Never reuse an example's character or story.
6. **Look before rendering**: `node scripts/render.mjs film.html sheet.jpg --still 1,4,8,12,18,25`. Open the sheet. Fix overlapping words, cut-off limbs, floating feet, empty frames, wrong facts and anything from the default look in `guides/no-slop.md`.
7. **Render, sound, finish, review** with the plan's numbers:

```sh
node scripts/render.mjs film.html picture.mp4 --fps 24 --hold 2 --shape 9:16
node scripts/sound.mjs film.html sound.wav
node scripts/finish.mjs picture.mp4 film.mp4 --style stick-figure --audio sound.wav
node scripts/review.mjs film.mp4
node scripts/pace.mjs film.mp4
```

   For a voice, use the voice tool the user has (quote it if paid), put each line at its shot time, and mix it over `sound.wav` with ffmpeg. Use `--keepmotion yes` only when the page already sets its own frame rate.
8. **Accept it** only if every line under "Accept it only if" in the plan is true. Then give the user the film, what it cost, and anything that is weaker than the style deserves.

### What a stick figure request gives
"Make a stick figure video about why you cannot tickle yourself" gives: the plan (24 fps, each drawing held two frames), a checked shot list, `film.html`, a picture sheet, `film.mp4` at 1080p with sound, and a review. No credits are used. `examples/stickman.html` is that film.

## Names
Use invented people and characters, even in a style named after a creator, studio or film. Do not copy their characters, logos or scenes.
