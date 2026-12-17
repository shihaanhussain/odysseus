# short: YouTube Short
## Maker
ody make me a YouTube Short about why cats purr
## Ody
Everything you need is ready on this computer.
This is your first one, so nothing is waiting for you.
Your first one is free and quick: about 30 seconds, vertical, a flat cartoon look, for anyone curious about cats, for YouTube, with no ask at the end (all defaults, change any later). It takes about two minutes and I only need one answer: which voice do you want?
1. The computer's own voice (instant, nothing to install)
2. A more natural free voice (one-time download of about 90 MB)
3. A voice tool you already have (for example ElevenLabs or Fish Audio)
4. You decide
(Note: wake also printed a list of 4 programs-left-running and about 12 chrome processes; the maker line says to leave that unsaid, so it was not shown. Skill text says to name them as a statement; ambiguous.)
## Maker
the free computer voice
## Ody
Making it now with the computer voice. The script is checked against its sources and written: "Your cat is not only purring because it is happy." ... (7 lines). Building the video; this takes a few minutes.
wrote D:\Temp\claude\s\575895202632\scratchpad\f7wording\short\film.html | the style sample | build: line
next: render.mjs film.html picture.mp4 --fps 24 --hold 1, then sound.mjs, then finish.mjs --style cartoon --keepmotion yes
(Those two script lines are what the script printed; by the skill's rules the maker would not see a file name or command, so Ody would only say "still building".)
## Run log
| t (s) | command | exit | note |
|---|---|---|---|
| 0 | mkdir brain, work folder; date | 0 | |
| 56 | wake.mjs <folder> --first-time --brain ... | 0 | took ~56 s (includes skills scan, update check) |
| 105 | wake.mjs (rerun to read tail, output was cut by head) | 0 | ~50 s again, no cache |
| 111 | find.mjs "cats purring warm explainer" | 0 | no style had all words; closest matches were memes/grwm, not a fit |
| 117 | find.mjs "cat cartoon explainer" | 0 | no exact match again; chose slug cartoon by hand |
| 117 | light.mjs --help | 0 | |
| ~200 | write script.txt and facts.md; light.mjs <folder> --style cartoon --voice computer --title ... (background) | n/a | still running at 499 s, no EXIT line |
| 379 | check log | - | log has 2 lines, picture.mp4 and vo.wav exist, no video.mp4 |
| 499 | check log | - | budget (480 s) passed, still running |
## Result
file: none (render still running)
first_result_seconds: none
## Tester notes
- wake.mjs --first-time prints "Brain: D:\Temp\ody-first-PYsJZp" and ignores the --brain I passed (the passed brain folder stayed empty). Repeat: run wake.mjs with --first-time --brain X and read the first line.
- wake.mjs takes about 50 s each run and prints a very long list (38 tools, 12 chrome processes); the "For the maker" block is at the very end, easy to miss when piping through head.
- find.mjs "cats purring warm explainer" answered "No style has all of those words. Closest:" with memes and a GRWM look; the skill says use two to four words, but even a plain "cat cartoon explainer" had no full match. The maker gets no good style pick; I picked "cartoon" by hand.
- light.mjs printed "next: render.mjs film.html picture.mp4 ..., then sound.mjs, then finish.mjs" although the skill says it voices, builds, burns captions and writes video.mp4 in one go. The output reads as if I must run three more commands, but it kept running in the background (picture.mp4 and vo.wav appear). No progress line for the maker; nothing says how long it takes. After 8 min no video.mp4 and no EXIT line.
- SKILL.md says the first reply must be 250 words, say the style by name, and ask only the voice; it also says first-time makers get a demo offer at the end of the video, not in the voice message. That worked as written. Mild conflict: "name any program left running as a statement" vs "say only the three lines of wake"; I took the three lines.
