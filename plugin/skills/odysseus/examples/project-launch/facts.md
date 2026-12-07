# Fact sheet: Odysseus launch

The question the video answers: what does Odysseus do that a list of prompts doesn't?
The one surprising fact (the hook): the pictures are the boring part; one sentence makes the whole film.

| Claim | Source 1 | Source 2 | Kind | Note |
|---|---|---|---|---|
| The library has 4,835 styles; the voice says "4,800" | https://github.com/shihaanhussain/odysseus/blob/main/plugin/skills/odysseus/styles.json | https://shihaanhussain.github.io/odysseus/ | primary | counted by tools/build.mjs on 2026-12-04; rounded down in speech, the screen shows 4,835 |
| 21 agents, one per stage | https://github.com/shihaanhussain/odysseus/tree/main/plugin/agents | https://shihaanhussain.github.io/odysseus/lifecycle-guide/ | primary | 21 agent files, one per stage from purpose to archive (3.24.0); the first cut of the film (2.38.0) said 17, true then |
| one of a kind | the maker's own claim | - | opinion | a tagline, said as the maker's view; no source checks every other tool |
| Free and open source | https://github.com/shihaanhussain/odysseus/blob/main/LICENSE | https://github.com/shihaanhussain/odysseus/blob/main/LICENSE-CONTENT.md | primary | code MIT, styles, prompts and pictures CC BY 4.0 |
| Odysseus is the name of the skill and the site | https://github.com/shihaanhussain/odysseus | https://shihaanhussain.github.io/odysseus/ | primary | our own name; searched before use |
| Claude runs the skill (Give Claude one sentence) | https://docs.claude.com/en/docs/claude-code/skills | https://www.anthropic.com/claude | primary | named to say what it runs in; no logo shown |
| One sentence makes a whole film | https://github.com/shihaanhussain/odysseus/blob/main/plugin/skills/odysseus/scripts/film.mjs | https://shihaanhussain.github.io/odysseus/ | primary | the stick figure, watercolor, anime and blueprint clips in the film were made this way |

Kind: primary (the record, study, document, data or witness itself), secondary (someone reporting it), or estimate.

## Disputed or uncertain

| Claim | Version A and source | Version B and source | What the video will say |
|---|---|---|---|
| How many styles | 4,835 on 2026-12-04 (build output) | the count grows with every release | "4,800 art styles", the counter shows 4,835 |

## People to quote

| Who | What they said, word for word | Where and when | Permission or licence |
|---|---|---|---|

## Pictures, footage and maps

| What | Source | Licence | Credit line |
|---|---|---|---|
| Library pictures and sprites | docs/img, docs/sprites in the repo | CC BY 4.0 (our own) | Odysseus |
| Stick figure, watercolor, anime, blueprint films | made with film.mjs | MIT / CC BY 4.0 (our own) | Odysseus |
