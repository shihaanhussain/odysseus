# The departments: everyone behind the 27 agents, in both modes

A film's credits run to thousands of names because every one of them stops a fault the others would not see: the boom operator hears the fridge, the script supervisor sees the hammer that changed hands, the focus puller sees the soft eye. Odysseus has 27 agents, but each agent is a department head, and the department is the whole team. `scripts/departments.json` lists every role under every agent, what it does and which sin it exists to catch. The agent carries all of them.

## How an agent carries its department

1. The brief (`agents.mjs brief <stage>`) lists every role of the department with its duty.
2. The agent makes the department sheet: `node scripts/agents.mjs department <stage> <folder>` writes `departments/<stage>.md`, one block per role with a `Done:` line.
3. Before handing in, it fills every `Done:` line with what was done (a file, a number, a timecode) or `not needed: <why>` (one line; a real reason, not "small video").
4. The watchdog's review reads the sheet. A missing sheet or a blank `Done:` is a refusal: the hand-in goes back.

Nobody is skipped in silence. A role on a job it is not needed for is marked so, by name, and the watchdog can see the reason.

## Two modes, one crew

Odysseus has two modes (SKILL.md, "Routes by job"). The question is decided at the start, from the maker's words or asked once:

**Light mode** ("quick", "free", "just make it", a first-time maker's first video). The whole crew is on sabbatical except the skeleton crew: the roles marked `light: true` in departments.json, which are the department heads themselves (one per stage) and, on the watchdog's side, the executive and the sin counter. There is no road and no stage sheet: `light.mjs` makes the film in one pass, and the sin counter still watches the delivered file every frame (`framegate.mjs audit`, `frames.mjs`, `cues.mjs`). A skip or a flash is refused even in light mode; everything else is reported for the maker to see, with the offer of full mode.

**Full mode** (every other job: a named audience, money, actors, a character, a series, a client, a long form, or the words "best quality", "no errors", "film"). Everyone is present and caffeinated: every role of every department on the road, the sheets filled, the watchdog reviewing every hand-in with every check, the cinema on every cut and export, the second opinion on the cut, the finish and the package, the continuity ledger, the dailies, the cold read, the line direction, the render estimate, the build records.

Which mode, decided without a pop-up when the words say it:

| The maker says or the job is | Mode |
|---|---|
| "quick", "free", "rough", "draft", "just make it", "light mode", a first video from a first-time maker | light |
| a client, money in or out, real people filmed, a face or character that must stay the same, a series, a long form, "best", "no errors", "film quality", "full mode" | full |
| nothing that says either | ask once, as the first question of the intake: "Light (free, minutes, one pass, the sin counter on the final file) or full (every department, every check, the watchdog on every stage)?" A maker who says nothing about speed gets full. |

The rules that never bend in either mode: the frame audit on the delivered file, the price before every spend, the maker posts, nothing fabricated.

## Why the sheet, and not a longer checklist

A checklist is read once and forgotten. A sheet with a blank the watchdog refuses is a gate: the role either did its job or wrote why it had none. The eight-hour render of a broken film happened because nobody was the render supervisor; now someone is, on every project, and the watchdog asks them by name.

## Adding a role

A fault that reaches the maker and that no role catches is a missing role. Add it to departments.json under the stage that should have caught it, with the sin it catches (`guides/faults.md` lists the sins), and it is in every brief from then on.
