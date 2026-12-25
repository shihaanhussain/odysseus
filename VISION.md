# What Odysseus Studio is for

Odysseus Studio is an agentic operating system for making things: a planner that takes an idea from the first spark to release, reads how it did, and decides what comes next. It is not only for videos. Ads, campaigns, films, series, a brand, anything under the sun goes through the same road.

## The maker's own words

These are the notes the maker wrote while building it (lightly tidied, never reworded in meaning). Every release is checked against them.

**The problem it solves (2026-12-05).**
"I'm new to AI and video creation. When I'm making something or thinking of something I search about it; other stuff I don't know. I didn't even know about Vox explainers until last week. That's the problem. I open TikTok or Instagram and AI influencers and creators say: use this skill, use this to get it this way, this is how a video looks with direction and without, this is how a thumbnail needs to look, this is how a story should be told, this is how many words should be spoken. They point to thousands of repos and skills we keep installing, not knowing how many there are or how to use them, and we end up with something mediocre."

**The loop (2026-12-05).**
"By building I mean from the very inception of the idea till the end of hitting publish and seeing results, then taking those results and improving: the never-ending loop of content that is fixed by the Odysseus. We start, and it loops its creations with results, keeps improving and makes suggestions until a winning formula is in place."

**When it loads (2026-12-05).**
"When we load the skill it just loads. It doesn't work, try to study, ask questions, suggest, or run the agents and the loop and get better. It just sits there." It must wake up, look around and lead.

**An agentic OS (2026-12-06).**
"Odysseus is just another term for an agentic OS: a planner to create anything from the idea and see it till release. Check the box office results and plan sequels, or build a universe, or reboot, remake, or scrap it and start a new idea. When a person loads and uses it, it should do it all with time: review, suggest what's next, whether it needs a retelling, another style, or if it's dead and has to start over."
"This is not only for videos: advertisements, campaigns, movies, anything under the sun."

**Approvals (2026-12-06).**
Every approval is plain English, not code; ask as few times as possible, all at once. "Other users might find it a pain; we need to make this more streamlined."

**Every stage, even untested (2026-12-06).**
"Write every stage, even the ones not tested, because it will take time to get there, but people will."

## Where each wish stands

| Wish | Built | Where |
|---|---|---|
| Wakes up on load, looks around, leads with next moves | yes | SKILL.md "The moment this skill opens" |
| Asks for owed results first, before new work | yes | loop.mjs due, SKILL.md step 3 |
| Idea to release, one agent per stage; the maker is asked twice plus posting, and can send any part back | yes | agents.mjs (21 stages, 2 stops) |
| Approvals in plain English: the maker only says yes, or no and why | yes | agents.mjs, brain.mjs, guides/permissions.md |
| Remembers every OK, redo, love and rejection | yes | brain.mjs, agents.mjs gate |
| Results at 2, 7 and 28 days, scored against the usual | yes | loop.mjs result |
| Box-office call: sequel / universe, keep, repackage, retell, reboot, scrap | yes, untested on a real channel | loop.mjs fate (printed with every result) |
| The call starts the follow-up project, carrying the idea, promise, look and characters | yes, dry-run tested | loop.mjs next --from |
| Learns which picks win and proposes lessons | yes, untested on a real channel | brain-store.js learnResult |
| Winning formula locks in | yes, untested on a real channel | loop.mjs formula |
| Anything, not only videos (ads, campaigns, films, series) | yes, untested on a real project: each kind has its own numbers, tests and stage notes | guides/kits.md, loop.mjs channel --kind |
| Build a universe when an idea keeps winning | yes, dry-run tested | loop.mjs universe |
| Money: what each project cost and earned; a project that pays is never scrapped | yes, dry-run tested | loop.mjs money, result --spent --earned |
| One page that shows everything | yes, dry-run tested | loop.mjs board (board.html) |
| Results arrive by themselves | yes, untested: the agent fetches owed numbers through vidIQ or NexLev when connected | SKILL.md "Results that arrive by themselves" |
| Scouts what is rising and suggests it | yes, untested | SKILL.md "Trend scout", loop.mjs trend / next --trend |
| Replies to comments, drafted for the maker to post | yes, untested on a real channel | comments.mjs |
| Other languages | yes, untested on a real video | translate.mjs |
| A beginner sees what it does in two minutes | yes | demo.mjs |
| Credits never go over the maker's cap | yes | spend.mjs |
| A crash or restart loses nothing (renders resume, brain backed up daily, full drive refused) | yes | render.mjs --parts, brain-store.js, watch.mjs |
| Two chats never work the same stage | yes, Claude Code only | agents.mjs |
| Suggests the tools a pipeline is missing, before they are missed | yes, list kept by hand | advise.mjs |
| Safe for every viewer: flashing, captions, colour blindness | yes | qc.mjs |
| Names said right; notes closed; deals written down | yes | say.mjs, notes.mjs, money.mjs --deal |
| Finish by hand in an editor app; dub into other languages | yes, EDL cuts only | handoff.mjs, translate.mjs --dub |
| Projects backed up off the drive; the skill updates itself cleanly | yes | archive.mjs --backup, update.mjs |
| The first reply needs one "allow", and every kind of job has its own short route | yes | wake.mjs, --brain, SKILL.md "Routes by job" |
| Every stage checked against a studio, every release | yes | evals/studio-checklist.md |
| Errors in plain English | yes | oops.js |
| Every release graded; any version can come back | yes | tools/evals.mjs, evals/, fallback/, git tags |
| Proven end to end | dry run only (idea, both stops, post, 28-day numbers, SEQUEL, follow-up made); real work not yet | first real channel |
