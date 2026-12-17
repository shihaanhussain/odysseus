# reel: Instagram reel, 5 sleep tips
## Maker
ody can you make an Instagram reel with 5 quick tips for sleeping better
## Ody
Everything you need is ready on this computer.
This is your first one, so nothing is waiting for you.
Tell me what you want to make. The first one is free, quick and asks one question: which voice.

(Constructed light-mode reply per SKILL.md:) First one in light mode: free, about two minutes, no questions but the voice. I'm taking these defaults: a vertical 9:16 reel of about 30 seconds (default), for anyone who wants better sleep (default), for Instagram (default), viewers just watch and maybe save it (default), in a calm healing-anime look (Iyashikei, a soft calm style) (default). One question: which voice do you want? 1) the free computer voice (built in, instant) 2) Kokoro (free, more natural, about 90 MB one-time download) 3) a voice tool you already have (ElevenLabs, Fish Audio) 4) you decide
## Maker
the free computer voice
## Ody
Good, the computer voice. Writing the script now and building the reel.
(wake also printed: a long list of "programs left running" (Blender, ffmpeg, 10 Chrome processes, 4 GB), a 38-item list of GitHub tools, and a list of 8 web searches. The skill says to show none of it; the maker saw only the three lines above.)
(script.mjs-style output the maker would see from light.mjs, verbatim:)
wrote D:\Temp\claude\s\575895202632\scratchpad\f7wording\reel\film.html | the style sample | build: line
next: render.mjs film.html picture.mp4 --fps 24 --hold 1, then sound.mjs, then finish.mjs --style iyashikei-healing-anime-calm-anime --keepmotion yes
(then nothing more; at the 8-minute budget no video.mp4 existed. Maker is told: "Your reel is still being built; I'll show it as soon as it is done.")
## Run log
| t (s) | command | exit | note |
|---|---|---|---|
| 0 | read SKILL.md | 0 | |
| 51 | node scripts/wake.mjs <folder> --first-time --brain <brain> (head -60) | 0 | 60 lines only |
| 91 | same, tail from line 62 | 0 | |
| 97 | grep light parts/routes.md | 0 | found light-mode route |
| 103 | node scripts/find.mjs "sleep tips calm night" | 0 | no exact match; "Closest" list incl. horror styles; picked iyashikei-healing-anime-calm-anime |
| 111 | wrote script.txt, facts.md; light.mjs --help | 0 | help is one line, no flag list |
| 219 | node scripts/light.mjs <folder> --style iyashikei-healing-anime-calm-anime --voice computer --title "..." (background) | not finished | printed "next: render.mjs ..." |
| 251-451 | polling folder | | vo.wav, words.srt, picture.mp4 (10.3 MB) present; no video.mp4, title.txt, thumbnail |
## Result
file: none (render still running)
first_result_seconds: none
## Tester notes
- wake.mjs ignored --brain: it printed "Brain: D:\Temp\ody-first-yagxtN" (a temp first-time brain) rather than my brain folder. Probably by design for --first-time, but my --brain was silently overridden. Repeat: wake.mjs <folder> --first-time --brain <folder>.
- wake output is ~150 lines (12 process rows, 38 GitHub tools, 8 search prompts); a maker never needs it, and the SKILL "say three lines" rule is the only guard. Consider printing the three "For the maker" lines first.
- light.mjs ended its visible output with "next: render.mjs film.html picture.mp4 ..., then sound.mjs, then finish.mjs", i.e. it asks the agent to run three more commands, which contradicts SKILL.md/routes.md ("light.mjs ... builds ... and writes video.mp4"). It also ran 2+ minutes with no output (or the process exited after writing film.html; picture.mp4 exists but no video.mp4). Could not tell if it was stalled or finished; unclear what the maker should be told. light.mjs --help gives one line and no flags (--voice, --title are only in routes.md).
- Dead end at the 8-minute budget: no finished file. The light mode "about two minutes" promise was not met (7+ min).
- find.mjs "sleep tips calm night" returned "No style has all of those words" and mostly horror styles; a topic like sleep tips needs a 2-4 word query, and the fallback list is poor for a calm health reel.
- No "Is this your first time here?" question was needed since --first-time was given.
