# Fact sheet: Style Bible launch

The question the video answers: what does Style Bible do that a list of prompts doesn't?
The one surprising fact (the hook): the pictures are the boring part; one sentence makes the whole film.

| Claim | Source 1 | Source 2 | Kind | Note |
|---|---|---|---|---|
| The library has 4,835 styles; the voice says "4,800" | https://github.com/shihaanhussain/style-bible/blob/main/plugin/skills/style-prompts/styles.json | https://shihaanhussain.github.io/style-bible/ | primary | counted by tools/build.mjs on 2026-12-04; rounded down in speech, the screen shows 4,835 |
| 17 agents, one per stage | https://github.com/shihaanhussain/style-bible/blob/main/plugin/skills/style-prompts/scripts/agents.mjs | https://shihaanhussain.github.io/style-bible/lifecycle-guide/ | primary | the guide page listed 17 agents from 2.36.0; true for 2.36.0 to 2.38.0, when the film was made; 3.0.0 has 21 |
| Free and open source | https://github.com/shihaanhussain/style-bible/blob/main/LICENSE | https://github.com/shihaanhussain/style-bible/blob/main/LICENSE-CONTENT.md | primary | code MIT, styles, prompts and pictures CC BY 4.0 |
| Style Bible is the name of the skill and the site | https://github.com/shihaanhussain/style-bible | https://shihaanhussain.github.io/style-bible/ | primary | our own name; searched before use |
| Claude runs the skill (Give Claude one sentence) | https://docs.claude.com/en/docs/claude-code/skills | https://www.anthropic.com/claude | primary | named to say what it runs in; no logo shown |
| One sentence makes a whole film | https://github.com/shihaanhussain/style-bible/blob/main/plugin/skills/style-prompts/scripts/film.mjs | https://shihaanhussain.github.io/style-bible/ | primary | the stick figure, watercolor, anime and blueprint clips in the film were made this way |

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
| Library pictures and sprites | docs/img, docs/sprites in the repo | CC BY 4.0 (our own) | Style Bible |
| Stick figure, watercolor, anime, blueprint films | made with film.mjs | MIT / CC BY 4.0 (our own) | Style Bible |
