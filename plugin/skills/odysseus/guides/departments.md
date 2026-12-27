# The departments: everyone behind the 29 agents, in both modes

A film's credits run to thousands of names because every one of them stops a fault the others would not see: the boom operator hears the fridge, the script supervisor sees the hammer that changed hands, the focus puller sees the soft eye. Odysseus has 29 agents, but each agent is a department head, and the department is the whole team. `scripts/departments.json` lists every role under every agent, what it does and which sin it exists to catch. The agent carries all of them.

<!-- contents -->
**Contents:** How an agent carries its department · Three levels, and nothing moves until the tree is closed · Every award has a head · Every credit on a crew list · Two modes, one crew · Evidence on every Done line · The 28th agent: the early-screening critic · The producers and the ghost director · Load balancing · Why the sheet, and not a longer checklist · Adding a role
<!-- /contents -->

## How an agent carries its department

1. The brief (`agents.mjs brief <stage>`) lists every role of the department with its duty.
2. The agent makes the department sheet: `node scripts/agents.mjs department <stage> <folder>` writes `departments/<stage>.md`, one block per role with a `Done:` line.
3. Before handing in, it fills every `Done:` line with what was done (a file, a number, a timecode) or `not needed: <why>` (one line; a real reason, not "small video").
4. The watchdog's review reads the sheet. A missing sheet or a blank `Done:` is a refusal: the hand-in goes back.

Some roles name the greats of their craft: the sheet and the brief add "Borrow a method: crew.mjs --<kind> list" under them (editor, cinematographer, writer, production designer, set decorator, costume designer, hair and make-up, sound designer, re-recording mixer, composer, colourist, stunt and physics, VFX and special effects supervisors, second unit director, casting director, producer). `node scripts/crew.mjs list` shows every kind. A card is a method to borrow (Murch's rule of six for a cut, Rydstrom's drop to near-silence), never a shot, design or line to copy.

Nobody is skipped in silence. A role on a job it is not needed for is marked so, by name, and the watchdog can see the reason.

## Three levels, and nothing moves until the tree is closed

Every award exists because its craft decides whether a film works, so every craft has a head. A head is an agent. Under the head are its roles (sub-agents), and under every role are its tasks (sub-sub-agents). Each level reports up in a loop:

1. **Tasks** do the work in order: gather, do, measure, audit. Each closes with evidence (a file, a number, a timecode) or "not needed: why".
2. **Review** is each role's last task. It is the report to the head, and it is refused if any task under it is still open.
3. **The head** closes when every role's review has closed.
4. **The stage** passes only when its own head and every craft it hosts have closed. `agents.mjs tree <stage> <folder>` exits 2 until then, and the watchdog refuses the stage on it.

Some roles carry their own tasks. Sound is split into design, Foley, mixing and mastering: gather sounds, spot, insert, layer and shape, check, then review; balance, carve the voice's pocket, pan, check; master to the platform, measure, listen three ways. Every other role gets the standard five.

```
node scripts/agents.mjs department <stage or craft> <folder>   the sheet: every role, every task, a Done line on each
node scripts/agents.mjs tree <stage or craft> <folder>         what is still open, and anything reported out of order
```

## Every award has a head

The 29 agents, plus craft agents that work inside a host stage. A craft agent is listed only when the film needs it, judged from the script, the cast and the pins (a song only when there is one). A craft that does not apply closes its tasks with "not needed: why".

| Award | Head | Where |
|---|---|---|
| Best Picture; category rules (animated, documentary, international, live action, short or feature) | producer (purpose), with a category-rules role | purpose |
| Best Director; the cinematic designer (the overall feel) | **director** (craft) | inside board |
| Outstanding Series | **showrunner** (craft), only on a series: the vision across every episode, the season plan | inside script |
| The safety of everyone on set, before any award | **safety** officer (craft), on every real shoot: safety coordinator, set medic, intimacy coordinator, children and animals | inside schedule |
| Best Actor, Actress, Supporting Actor, Supporting Actress; Best Ensemble (SAG) | **performance** director (craft), with lead, supporting, ensemble, voice and animation-acting roles | inside make |
| Best Original and Adapted Screenplay | writer (script), with an adaptation writer | script |
| Best Casting | casting director (crew) | crew |
| Best Stunt Design (from 2028) | **stunts** coordinator (craft) | inside board |
| Best Choreography | **choreography** (craft) | inside board |
| Best Cinematography | cinematographer (camera) and gaffer (light) | camera, light |
| Best Film Editing | editor | edit |
| Best Production Design | art director and production designer (look) | look |
| Best Costume Design | **costume** designer (craft) | inside look |
| Best Makeup and Hairstyling | **makeup** and hair designer (craft) | inside look |
| Best Sound | sound designer, with design, Foley, mixing and mastering | sound |
| Best Voice-Over and Motion Capture | **voice** director (craft): how every line is said, its sync, captured performances | inside sound |
| Best Original Score; Best Soundtrack and Music Supervision | **score**: composer, music editor, music supervisor (every track fits its scene and is licensed) | inside sound |
| Best Original Song | **song** writer (craft), only when there is a song | inside sound |
| Best Visual Effects | **vfx** supervisor (craft): plan, composite, simulation | inside make |
| Best Poster and Trailer | packager: the thumbnail is the poster, plus the trailer or teaser | package |
| Best Title Design | publisher: the release kit (title, description, tags, title and end cards) | publish |
| Scientific and Technical Awards | planner: the tools and the pipeline | plan |
| Jean Hersholt Humanitarian Award | rights clearer: consent, people first | rights |
| Irving G. Thalberg Award | archivist: a body of work, kept | archive |
| The Academy's yes | watchdog, and the critic's second opinion | every stage |

## Every credit on a crew list

Every job on a film's crew list is a role here, under its usual name or in the brackets beside it (`agents.mjs list` prints them all). The check `tools/evals.mjs` fails if one goes missing.

- **On set only.** The jobs of a real shoot (production sound mixer, boom operator, grips, electricians, clapper loader, DIT, drone operator, construction, transport, catering, assistants) sit in the film-set stages: finance, crew, locations, schedule, deliver. A drawn or AI film never opens those sheets.
- **Short sheets for support jobs.** A support role has two tasks, the work and its review, not five.
- **Two that became heads.** The showrunner, because on a series nobody else answers for more than one film. The safety officer, because safety cannot report to the people it may have to stop: a risk with no answer is a scene that is not filmed, whatever the day costs.

## Two modes, one crew

Odysseus has two modes (SKILL.md, "Routes by job"). The question is decided at the start, from the maker's words or asked once:

**Light mode** ("quick", "free", "just make it", a first-time maker's first video). The whole crew is on sabbatical except the skeleton crew: the roles marked `light: true` in departments.json, which are the department heads themselves (one per stage) and, on the watchdog's side, the executive and the sin counter. There is no road and no stage sheet: `light.mjs` makes the film in one pass, and the sin counter still watches the delivered file every frame (`framegate.mjs audit`, `frames.mjs`, `cues.mjs`). A skip or a flash is refused even in light mode; everything else is reported for the maker to see, with the offer of full mode.

**Full mode** (every other job: a named audience, money, actors, a character, a series, a client, a long form, or the words "best quality", "no errors", "film"). Everyone is present and caffeinated: every role of every department on the road, the sheets filled, the watchdog's checks on every hand-in and its own look at Stop 1, the cut and the finish, the cinema on every cut and export, the second opinion on the cut, the finish and the package, the continuity ledger, the dailies, the cold read, the line direction, the render estimate, the build records.

Which mode, decided without a pop-up when the words say it:

| The maker says or the job is | Mode |
|---|---|
| "quick", "free", "rough", "draft", "just make it", "light mode", a first video from a first-time maker | light |
| a client, money in or out, real people filmed, a face or character that must stay the same, a series, a long form, "best", "no errors", "film quality", "full mode" | full |
| nothing that says either | ask once, as the first question of the intake: "Light (free, minutes, one pass, the sin counter on the final file) or full (every department, every check, the watchdog on every part)?" A maker who says nothing about speed gets full. |

The rules that never bend in either mode: the frame audit on the delivered file, the price before every spend, the maker posts, nothing fabricated.

## Evidence on every Done line

A Done line is a claim, and the watchdog refuses a claim with nothing behind it. "Done: checked" is blank with extra words. A Done line that passes names what shows the duty was done: the file (`board/continuity.md`), the number (`14 clips audited, 0 flagged`) or the timecode (`the held title at 0:00 is meant`), or it says "not needed: <why>" (the Foley role on a film with no sound effects). The rule is the same one the maker lives by: a result they can open, not a word they must trust.

## The 28th agent: the early-screening critic

After the studio executive and before the maker sits the critic. It has read nothing of the project but the brief the watchdog writes (`watchdog/<stage>-second.md`): the film, a frame sheet, and the questions a working critic answers for the viewer, with stars and timecodes. Its department is two roles, the critic and the audience stand-in, and it never fixes the work. `critic.mjs run` hands the brief to another model (Codex or Claude on this machine), so the second opinion is provably another pair of eyes; on a machine with neither it goes to a person. In light mode the critic is on sabbatical with the rest; in full mode no cut, finish or package reaches the maker without its signed verdict.

## The producers and the ghost director

Mentes sets the studio notes and budget limits within the owner's instructions. Agamemnon turns those limits into the daily schedule, spend by unit and token count for Odysseus, who directs. Departments report back up that chain. Megamind supplies approved lessons to every brief. Athena advises on the rendered film. Only the owner gives the owner's approval.

Three producers watch the job, not one stage of it. `node scripts/oversee.mjs <project>` prints a line from each, and every `agents.mjs go` runs it:

- **Mentes, executive producer** (purpose): the whole job. Which stages hold, which do not, which were forced through, and who has to step in.
- **Line producer** (plan on every project; finance on a shoot): the money and time. Spend against the cap, a missing cap, a cap nearly used.
- **Co-producer** (purpose): the hand-overs. Open notes and hand-ins still waiting for their review.

**Mentes also serves as ghost director** when a stage needs fresh eyes. Every time a stage is sent back, by the watchdog or the maker, it is written down with the reason. The second time on the same stage, the director has lost the thread or is not getting the best out of it, so the next try goes to fresh eyes first:

1. `agents.mjs go` says the ghost director steps in, and the stage cannot be handed in until it has. The maker can call it at any time: `oversee.mjs call <stage> <project> "why"`.
2. `agents.mjs brief ghost <stage> <project>` gives it the vision, every send-back note and the work. It fills `ghost/<stage>.md`: what drifted, what stays, at most five orders, and how to tell it is fixed. It never does the work and never starts the film again.
3. `oversee.mjs close <stage> <project>` refuses a blank line or a sixth order, then puts the orders in the stage's own brief. The stage's agent carries them out and the watchdog reviews the result as always.
4. Sent back twice more after that: the maker decides, in plain words, whether to change the plan, drop it or go on (`oversee.mjs decide`). Nothing goes round a fifth time unseen.

A check that fails on its own does not count as a send-back: the ghost is for work that passes its checks and still is not good enough.

The **second unit director** (camera) is a different job: it makes the scenes the director hands over by name (action, inserts, cutaways, places), matched to the main unit.

## Load balancing

Odysseus holds more than any one agent can read. `node scripts/load.mjs` shows what each agent carries, and `tools/evals.mjs` fails when one is over a line:

- **Reading.** A guide over 3,000 words is never read whole: `agents.mjs brief` gives a map of its sections with their line numbers, and the agent opens the ones this film needs, always including the checks. No section is over 3,000 words.
- **Filling in.** No department sheet is over 40 lines. A new role that would push one over goes to a craft of its own, or gets two tasks.
- **The core.** `SKILL.md` stays under 8,500 words, because every chat loads it. Detail goes in `parts/` and `guides/`.

## Why the sheet, and not a longer checklist

A checklist is read once and forgotten. A sheet with a blank the watchdog refuses is a gate: the role either did its job or wrote why it had none. The eight-hour render of a broken film happened because nobody was the render supervisor; now someone is, on every project, and the watchdog asks them by name.

## Adding a role

Use one rule card and coverage row for every new agent. In `scripts/crewcall.mjs`, add `key: row(name, call, inputs, output, handoff, rule, pass, fault)` (a role called only when a job needs it goes in `scripts/roles.mjs` with its check). Name the caller, formats and platforms, locked inputs, one locked output, sender and recipient, duty and forbidden action, observable result and planted fault. Give the row its executable test in `crewcall-test.mjs`. Run `agents.mjs write` against the plugin agent directory, then `agents.mjs coverage` and `crewcall-test.mjs`. The proof line in `studio/run.log` records time, name, stage, output, digest and result. Each stage and craft gets its work through a digest-checked receipt under `studio/handoffs/`, written by its own `agents.mjs brief`, and a stage's row names the files that stage really hands in (the same list `project.mjs` keeps; a brief refuses when the two differ). At the gate the files really handed in are recorded by name and hash under `studio/handins/`. The coverage command runs every agent's own brief in a real project and checks the receipt and the run-log line it left, then alters the receipt and expects the next brief to refuse. The full test also changes locked files, takes the hand-off call out of a copy of `agents.mjs` and expects coverage to fail, and runs one brief twice to a real delivery: `export.mjs`, `delivercheck.mjs`, `qc.mjs`, the finish stage's own check and the finish gate, the second run using a named lesson. Run `node scripts/agents.mjs tree finish <folder>` for the production history from `studio/production.jsonl` and the open tasks.

Mentes can narrow the owner's caps and add instructions in project.json under `"mentes":{"caps":{"credits":2},"notes":["Keep the wide shot"]}`. `spend.mjs --check` holds every paid call to the lower of the maker's cap and the limit Mentes set, and names which one stopped it. An increase or overrun stops work for owner resolution. Agamemnon groups remaining stages by day, counting back from the requested post date. Without a date the plan uses relative days.

Athena judges the delivered film, and her engine does the judging (`athena.mjs`, `real-review.mjs` and their own `guides/athena.md`): this skill calls it and keeps no copy. With the engine beside these scripts, or `ODYSSEUS_ATHENA` set to the absolute path of its `athena.mjs`, the finish gate and every later brief ask it `athena.mjs film <folder>`: has this exact export been watched and heard? `node scripts/agents.mjs review <folder>` asks the same question on its own. No engine, no review, an export changed after the review, or a missing or empty sound track each stop the gate. A kind of work with no film in it (a book, a picture, a podcast) is not asked about, and the gate says so; a film put in `out/` is judged all the same. A film that is silent on purpose (`"silent": true` in project.json) is not blocked and is not sent to the engine, which judges picture with sound only: the run log says so, and the maker judges the picture. Her result is advice only, written to `studio/taste.json`; it never approves a stage. The maker can switch her off for one project with `"athena": {"off": "why"}` in project.json (logged each time it is used) and back on by taking the line out.

**The crew called only when a job needs it** (`scripts/roles.mjs`): each has one lane, one locked file and the maker's own off switch (`"<name>": {"off": "why"}` in project.json). `agents.mjs gate` calls them before the stage is handed in, `agents.mjs brief make` calls Cerberus and Daedalus before anything is made, and `studio/run.log` says for each one what it checked, what it refused, or "not called" with the reason. At publish they all read again, then Themis; Athena's answer is the last row of `studio/release.json`, and a refusal by either takes that file back. A pass is never the maker's yes.

| Who | Called at | Needed when | Measured by | Locks | Refused |
|---|---|---|---|---|---|
| Solon, legal counsel | script, light, package, publish | a named person or company is accused, something is borrowed or AI-made, a deal is on file | `facts.md`, `rights.mjs --check`, `money.mjs --deal` | `studio/legal.json` | an accusation with no primary source, a licence nobody can prove, a deal with holes |
| Cerberus, licences and secrets | rights, make, sound, publish | a model, a borrowed file or a downloaded tool is in the project | the licence table in `guides/local-ai.md`, `vet.mjs`, `upkeep.mjs leaks` | `studio/safe.json` | a non-commercial model or sound, a risky tool, a key left in a file |
| Daedalus, engine keeper | make, publish | an AI model is named | `guides/models.md`, `guides/local-ai.md`, `engines.mjs`, `fresh.json` | `studio/engines.json` | a version older than the notes |
| Ariadne, cut-outs | make, publish | there is a PNG with a clear background | `picturecheck.mjs --fringe`, `cutout.mjs check` | `studio/cutouts.json` | a white rim, an edge that keeps its old background |
| Aristarchus, proofreader | script, finish, package, publish | there are words to read | the words of the guides, `facts.md`, `captions.mjs` | `studio/proof.json` | a misspelling, a doubled word, a caption unlike the script |
| Pheme, trends | idea, publish | the video is for a social platform | the Trend line in `brief.md` (`demand.mjs`, `scroll.mjs`) | `studio/trend.json` | a trend with no dates or no place; none named is marked as a guess |
| Eris, packaging tests | package, publish | two or more titles or thumbnails, or a winner is named | the maker's numbers in `packtest.md` | `studio/packtest.json` | a winner with no numbers, or whose lead can be luck |
| Eunomia, client and brand | look, finish, package, publish | there is a client or a brand sheet | `brand.mjs check`, two frames a second | `studio/brand.json` | a sheet nobody approved, a frame off the brand's colours, no client yes at publish |
| Themis, release | publish | always | `project.mjs status`, everybody above, the locks in `studio/` against the run record | `studio/release.json` | one failing row, a locked file changed by hand, Athena's no |

**Who is called when** is one table: `TABLE` in `scripts/roles.mjs`, a row for each format with everyone it must have. `agents.mjs` reads the format from `project.json` (`"format"`), else from the platform and the length, and casts from the row, the road and what the film shows. Who is in, who is out and why is kept in `studio/cast.json` and `studio/run.log`, one line of it is printed by every `agents.mjs go`, in the producer's first brief and to the maker at Stop 1. The seven who watch over every job (Mentes, Agamemnon, Megamind, Athena, the watchdog, the critic, Themis) are always cast.

```
node scripts/agents.mjs cast <folder>                    everyone, in or out, with the reason
node scripts/agents.mjs cast <folder> --format podcast   say what kind of work it is (--format alone lists them all)
node scripts/agents.mjs uncalled <folder>                checks nobody calls, and who was cast here and left no line
```

`wake.mjs` names the checks nobody calls once a week, and `agents.mjs go` names them when the last gate is approved.

A small job loads fewer agents once the producer takes the spare stages off: the producer's brief, and every `agents.mjs go` until the light gate is approved, names the stages this format can do without and prints the `project.mjs road ... --skip` command. Until then they stay on the road. Nothing comes off by itself, and a needed stage that was taken off is named on every run. A row that lost somebody its own contents ask for stops every command by name, and so does a role no gate calls; `tools/checkmap.mjs` holds each row to the media map.

The second half of the called crew works the same way as the first:

| Who | Called at | Needed when | Measured by | Locks | Refused |
|---|---|---|---|---|---|
| Prometheus, new formats | purpose, light, publish | the format in project.json has no row | the crew table | `studio/format.json` | a format nobody knows |
| Calliope, spoken stories | sound, publish | audiobook, spoken story, radio drama | the take beside `sound/reference.wav`: silence, pauses, range | `studio/telling.json` | a rushed or flat telling, no reference |
| Callimachus, books | finish, publish | book, magazine | the PDF itself: page size, fonts | `studio/book.json` | a font left out, two page sizes |
| Mnemosyne, restoration | make, publish | there is a clip in `restore/original/` | `frames.mjs` on both, frame for frame | `studio/restored.json` | a new freeze or flicker, lost pictures |
| Thespis, the stage | light, publish | a play | `runsheet.md` against the script | `studio/runsheet.json` | an empty cue, an actor nobody calls |
| Talthybius, live | finish, publish | a livestream, live TV | `runsheet.md` and every frame of `live/test.mp4` | `studio/live.json` | a dropped frame, no test |
| Agon, playtest | make, publish | a game | `play.mjs test` | `studio/play.json` | a promise the game breaks |
| Apollo, releases | finish, publish | a song or album | `mix.mjs --check`, the file format | `studio/track.json` | too loud, made from an MP3 |
| Zeuxis, thumbnail | package, publish | it goes on the internet | the words at phone size, from `thumb.json` (`thumb.mjs`), else `ocr.mjs` | `studio/thumbs.json` | none, too small, no contrast |
| Dike, platform | package, publish | it goes on the internet | `publish.mjs --check` | `studio/platform.json` | no title, one over the limit |
| Echo, dialogue | sound, publish | there is a voice take | `voicestuck.mjs`, `voicecheck.mjs` | `studio/dialogue.json` | a stuck or repeated syllable |
| Thamyris, music paper | sound, publish | there is a music file, or a sound that does not say what it is | its row in `rights.md` | `studio/music.json` | a song with no row or licence |
| Antigone, consent | light, package, publish | a real person is cast or listed | `crew.md` against the People table | `studio/consent.json` | no yes, or a no |
| Arges, continuity | board, make, publish | there is a continuity ledger | `continuity.mjs check` | `studio/continuity.json` | a coat that changes by itself |
| Lysias, languages | finish, publish | subtitles in another language | `translate.mjs --check` | `studio/languages.json` | a line nobody translated |
| Melampus, access | publish | somebody speaks in a film | captions in `out/`, `edit/`, `captions/` or the film | `studio/access.json` | speech with no captions |
| Rhadamanthus, quality control | publish | there is a film in `out/` | `qc.mjs` on every film | `studio/qc.json` | a second version nobody checked |

Playback is Theia's and the channel's numbers are Jaeger's: they have their own jobs and nothing here repeats them.

**Colour, mix and master are three agents, in that order, at the finish gate** (`agents.mjs gate finish`, before Athena): Chloris the colourist, Thelxiepeia the re-recording mixer and Molpe the mastering engineer. Each has one input, one locked output and a measurement that is not its own word; each lock carries the digest of the lock before it, so a skipped or changed step shows; none is skipped because a piece is short.

| Who | Reads | Measured by | Locks | Refused |
|---|---|---|---|---|
| Chloris | the shots in `make/` and the hero shot (`"hero": "make/<file>"` in project.json, or the one file with hero in its name) | `colourmatch.mjs`, limit 12 levels from the hero | `studio/grade.json` | a shot off the hero, until `grade.mjs <shot> make/<shot> --match make/<hero>` brings it back; several shots with no hero named (she asks, she never picks); in a scene the maker named as lit apart, a shot off that scene's own hero |
| Thelxiepeia | `sound/mix.wav` with its stems and receipt in `sound/stems/` (`mix.mjs ... --stems sound/stems`) | `voiceclear.mjs --lead 16` on the stems as mixed, `mix.mjs --check` on the mix | `studio/mix.json` | the music less than 16 LU under the voice, a range under 3 LU with no life in the stems (no pauses, no bed heard in them, or no effects standing out), a layer missing (voice, music, effects, room tone), no receipt, a mix or stem changed after the receipt, a film called silent that has sound |
| Molpe | every movie in `out/`, named for its platform (`export.mjs --for shorts` writes `shorts.mp4`) | `soundcheck.mjs --for <platform>`, and its sound beside the locked mix, step by step | `studio/master.json` | loudness more than 1 LU off the platform's target, a true peak over -1 dBTP, a sample at full scale, digital silence, under 4 sound hits per 10 s, a file whose platform nobody named, a master that carries another sound than the locked mix (over 10 % of it more than 3 dB away) |

What each could not measure is said at the gate and kept in its lock, never passed off as checked: with no separate shots in `make/` (one render straight to `out/`) Chloris reads the film's own cuts with `grade.mjs --check` and says that no match to a hero was measured; a mix under 10 s is too short for a loudness range, so the range is not judged; the bed under the voice is not measured on the master (Thelxiepeia measured it on the stems); a very quiet layer missing from the master would not show; whether the film was cut from the very shots in `make/` is not checked, only said when a shot is newer than the film. These numbers are levels and timing: nobody has listened until a person or Athena did. The maker's own words in project.json: `"chloris": {"scenes": {"night": ["5.mp4", "6.mp4"]}}` for a scene lit apart on purpose (its first shot is that scene's hero; matching a night shot to the daylight hero washes it out), `"silent": true` (no mix, no loudness, said by both), `"thelxiepeia": {"without": {"room": "why"}}` for a layer the film truly has none of (dialogue, music, effects, room), `"thelxiepeia": {"flat": "why"}` for a mix flat on purpose (every other check stays on), `"molpe": {"masters": {"film.mp4": "youtube"}}` for a master not named after its platform, and an off switch each, logged every time it is used: `"chloris": {"off": "why"}`, `"thelxiepeia": {"off": "why"}`, `"molpe": {"off": "why"}`; take the line out to switch back on. A lock written or changed by hand is refused.

**Ask, never guess** (`scripts/ask.mjs`, on every agent's rule card). Every brief (`agents.mjs brief`, craft briefs too) looks for what its stage needs and nobody gave, and prints it as one message for the maker: each thing by name, why it is needed, and how to give it (a screenshot, a file or a link, or a yes to look in the browser). It finds three kinds by itself: the dashboard numbers at the measure stage, a reference video the brief names that is not in the project ("like that ... video" with no link and nothing in `refs/`), and every `MISSING: <what>` an agent wrote in the brief or in the stage's own files, which is how an agent marks a value nobody gave. An agent adds anything else with `ask.mjs need <folder> <stage> --what "..." --why "..."`. The asks are locked in `studio/asks.json`, each change a line in `studio/run.log`. The gate (`agents.mjs gate`, the hand-in and `--approve`, `--force` included) waits while one is open, and refuses numbers nobody gave: results in project.json with no source on record, or a number that is not in the maker's own words. What arrives is recorded with `ask.mjs given <folder> <id> --file | --link | --said "their words"`; a `MISSING:` line must then be replaced by what was given. The browser is never opened to look for it without the maker's yes: `ask.mjs browser <folder> --yes "their words"`, and `given --browser` is refused before it. A stated default (`given --default`) is for taste only, in light mode too: never for a fact, a number, a reference, a file or a picture. The maker can switch the check off for one project with `"ask": {"off": "why"}` in project.json (logged each time it is used) and back on by taking the line out. Its test: `node scripts/ask.mjs test`.

A fault that reaches the maker and that no role catches is a missing role. Add it to departments.json under the stage that should have caught it, with the sin it catches (`guides/faults.md` lists the sins), and it is in every brief from then on.
