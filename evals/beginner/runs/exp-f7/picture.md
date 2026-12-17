# picture: picture
## Maker
ody make me a poster of a lighthouse in a storm, like a watercolour painting
## Ody
Everything you need is ready on this computer.
This is your first one, so nothing is waiting for you.
Tell me what you want to make. The first one is free, quick and asks one question: which voice.

(Maker-visible addendum, what SKILL.md allows for a named job: a poster in the Watercolor style, free, no credits. I found no image tool here, so I drew it in code with free tools. Your poster is ready: D:\Temp\claude\s\575895202632\scratchpad\f7wording\picture\poster.png . Want a different title, colours or more storm?)
## Maker
you decide
## Ody
(no further turn needed)
## Run log
| t (s) | command | exit | note |
|---|---|---|---|
| 0 | mkdir brain + work folders | 0 | |
| 59 | node scripts/wake.mjs <folder> --first-time --brain ... | 0 | printed brain, doctor, 12 running programs, 228-skill scan, 38 tool tips; maker sees 3 lines |
| 74 | node scripts/find.mjs "watercolour painting storm sea" --limit 5 | 0 | watercolor slug found |
| 79 | node scripts/find.mjs --prompt watercolor --subject ... --shape 2:3 | 0 | 5 KB prompt |
| 95 | chrome headless screenshot of poster.html (SVG drawn in code) | 0 | poster.png |
## Result
file: D:\Temp\claude\s\575895202632\scratchpad\f7wording\picture\poster.png
first_result_seconds: 101
## Tester notes
- wake's 3 "For the maker" lines end "The first one is free, quick and asks one question: which voice." That is wrong for a picture (no voice) and the maker already named a job; the skill's first-time rule says light mode/voice question is for videos only.
- wake prints "Brain: D:\Temp\ody-first-b256RP" for --first-time, ignoring my --brain folder (confusing for a test).
- wake output is huge (38 awesome-claude-code tips, 12 chrome processes); the "Ask the maker once which to close" line conflicts with "name as a statement, never a question".
- Picture route says "use the image tool you have" but gives no free code path for a picture with no image tool; I improvised an SVG/Chrome render. Parts/make.md should name a free picture route (kit.js/canvas or SVG via Chrome).
- Ody never asked the picture questions (size, text); defaults taken silently; the "you decide" reply was moot.
- Result looks paper-cut, not very watercolour; no skill script judged it.
