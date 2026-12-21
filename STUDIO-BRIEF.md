# Odysseus Studio: build brief (do not commit this file)
The owner is a non-coder film maker. He wants to SEE what he is getting, at every stage, before money or hours are spent, so the result is not slop. Plain words on the page, no jargon. Nothing below is "later": build all of it.

Build `plugin/skills/odysseus/scripts/studio.mjs`: one local page on 127.0.0.1 only, for one project folder. Read first: scripts/pick.mjs (serving rules, safeName, refusing other websites, self-test style), scripts/agents.mjs (`progressPage`, `gate`, `brief`, `go`, `show`, stage state), scripts/board.mjs, notes.mjs, refs.mjs, project.mjs, framestudy.mjs, guides/watchdog.md, and how other scripts are registered, tested and listed. Reuse and grow pick.mjs and progressPage(); do not fork their code.

## Views
1. Flow chart: every stage on this project's road, its agent and its state, live.
2. Board, a pan-and-zoom canvas BESIDE a chat column:
   - every still and try is a card in a branching tree with arrows (which try came from which);
   - sticky notes the maker pins to a card or a spot on a picture, movable, editable;
   - the agent answers ON the board with cards headed "My read" and "Questions";
   - a rejected try gets a red X across it and the word Rejected, stays on the board, can be restored; never deleted;
   - a "Done:" card after each round: what went in, what was dropped and why;
   - a references row: each with source link text and licence, "licence unknown" shown plainly;
   - an all-stills grid with filter (picked, rejected, open);
   - the chat column and the board are one conversation: a message can point at cards.
3. Timeline: shots in time with their still or clip; lanes for voice, music, SFX, ambience and captions that appear only once those files exist; a playhead that plays; notes pinned to a time.
4. Timing editor, a full part, for ONE animation (a clip, an image sequence, or an HTML animation that exposes draw(t)): named phases (e.g. anticipation, move, overshoot, settle) shown as draggable blocks with easing; speed buttons (0.1x, 0.25x, 0.5x, 1x, 2x); frame-by-frame scrubbing with arrow keys and the frame number shown; loop a phase; compare before and after; save the result as a timing file the agent reads and as a board card. It never alters the source file.

## Better than the reference we are modelled on
Undo for every board action; state survives reload and restart; a "waiting for you" count always visible; compare any two tries side by side or with a slider; keyboard and phone-width use; a plain-text export of the round. Do not copy any other product's name, text, layout art or code.

## Loop
`studio.mjs open <project>`, `wait <project>` (blocks until the maker sends something, with a timeout, prints it once), `say <project> --kind read|question|done|note "..."`, through `studio/inbox.json` in the project folder. Atomic writes; two writers must not lose a message. An answer to a maker stop sent from the page runs the real `agents.mjs gate` route with the maker's own words. The page NEVER approves by itself: no default, timeout, reload, pick or agent message counts as a yes, and `say` can never create a maker answer.

## Asking other users
Off by default. At the start of a project Odysseus asks, once, inside the intake questions (never a separate pop-up): "Want to switch on Odysseus Studio? It is a page on your own computer where you see every picture, try and timing as it is made." Yes turns it on and opens it; no is remembered and not asked again; it can be changed any time by asking. `"studio": true|false` goes in the repo's EXISTING per-user config place; do not invent a second one. Never put the owner's own setting in the repo. Light mode promises no questions: there, offer it as one line after the film is shown.

## Safety
127.0.0.1 only; check Host and Origin, and a per-run random token on every POST; serve only files inside the project that the page lists, resolved through symlinks; escape every project text; notes and file names are data, never commands; child processes with argument arrays, no shell; body size limit; an HTML animation runs in a sandboxed iframe without access to the token. No outside scripts, fonts or links; works offline. No new npm dependency. Own code only, no GPL code.

## Quality
Windows, macOS, Linux, Node 18+. Empty project, missing files, 300 stills, names with spaces and non-Latin letters must work. No colour-only states.
Tests: `node scripts/studio.mjs test`, no network: path escape refused, foreign Origin and bad token refused, no approval without a real maker answer, inbox survives two writers, timeline lanes hidden when files are missing, rejected cards kept, timing file round trip, the intake question asked once. Wire it into the repo's test list. Docs: guides/studio.md, one line in the SKILL.md map, CHANGELOG. Follow the repo's generated-file and count checks; run the full test command at the end.

Rules: work only in this folder. No git commit, push, branch or PR. No installs, web calls or paid calls. Start no other chats. Leave no server running. Finish with STUDIO-REPORT.md: what works, what does not, test output, files changed. Say plainly what was not tested.
