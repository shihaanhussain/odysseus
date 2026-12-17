# long: 5 minute YouTube explainer
## Maker
ody I want a 5 minute YouTube video explaining how volcanoes work
## Ody
Everything you need is ready on this computer. This is your first one, so nothing is waiting for you.

First one goes in light mode: free, no questions except the voice. I took these defaults (you can change any later): for anyone curious, goes on YouTube, 16:9 about 5 minutes, you want viewers to learn and keep watching, style "Real Science" (clean science explainer look), facts checked against USGS.
One question: which voice? 1) the free computer voice (instant, nothing to install) 2) a more natural free voice (one-time download, about 90 MB) 3) a voice tool you already have. Or "you decide".

Also still running on your computer: Blender (1.5 GB), ffmpeg (1.1 GB) and several Chrome windows. Say if you want any closed.
## Maker
the free computer voice
## Ody
Writing the script (about 4.5 minutes spoken, 711 words) and making the video now. It is free and runs on this computer; nothing is posted. (Script lines printed:) "No script yet. Write it to script.txt (spoken words only, one sentence a line), then run this again."  [that line was shown due to a relative --script path; I fixed it and ran again, the maker would have seen it]
Then: "wrote ...\film.html | the style sample | build: rack
next: render.mjs film.html picture.mp4 --fps 24 --hold 1, then sound.mjs, then finish.mjs --style real-science --keepmotion yes"
Still working: the picture is rendering. It uses the style's sample picture, not volcano pictures.
## Run log
| t (s) | command | exit | note |
|---|---|---|---|
| 0 | mkdir brain+work folders | 0 | |
| 4 | wake.mjs --first-time --brain brain-long | 0 | printed Brain: D:\Temp\ody-first-EwS9SJ (not my --brain) |
| 87 | find.mjs "volcano explainer science" | 0 | no exact match, closest listed |
| 100 | write script.txt/facts.md | 0 | 711 words |
| 117 | light.mjs --script script.txt (relative) | 0 | "No script yet" because relative path |
| 160 | light.mjs (no --script, default folder script.txt) | bg | wrote film.html, then render.mjs picture.mp4 running |
| 511 | check | - | budget reached; picture.mp4 and vo.wav exist, no video.mp4 |
## Result
file: none (render still running)
first_result_seconds: none
## Tester notes
- wake.mjs --first-time printed "Brain: D:\Temp\ody-first-EwS9SJ" even with --brain given; arguably intended, but confusing.
- Wake output is huge (toolbox web-search suggestions, 38 awesome-claude-code entries, process list); SKILL says say only 3 lines, ok, but the script's noise for a first-time maker is large.
- light.mjs with `--script script.txt` (relative, run from the skill folder) says "No script yet. Write it to script.txt" though the file exists in the work folder: misleading. Repeat: run light.mjs with --script script.txt from the skill dir.
- light.mjs prints "next: render.mjs ..." as if the maker/agent must run it; it actually ran it itself (no clear status line). Light mode for a 5 minute 16:9 video did not finish in ~6 min (still rendering, rack build); SKILL says "about two minutes" which is wrong for long form; the first-time promise needs a length caveat.
- SKILL says defaults 9:16 about 30 s; no documented flag for length (follows voice), only --shape; maker's "5 minute YouTube" needed the agent to infer 16:9 and write 700 words.
- Voice question message must hold nothing else, but wake says to mention running programs as a statement; I added it to the voice message, slight conflict.
