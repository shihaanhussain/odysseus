# ad: ad (first-time maker, light mode)
## Maker
ody make an ad for my coffee shop Bean There, we just launched a pumpkin spice latte
## Ody
Everything you need is ready on this computer. This is your first one, so nothing is waiting for you.

I set up a folder for the Bean There ad. The first one runs in light mode: free, about two minutes of work, and I only ask one question, the voice.

What I took for you (default): a vertical 30-second ad for Instagram and TikTok, for people near your shop, asking them to come in and try the pumpkin spice latte, in the "Vanilla girl" style (soft cream, cozy autumn café feel). Change any of these later.

Which voice should read it?
1. The free computer voice (built in, instant)
2. A more natural free voice (one-time download of about 90 MB)
3. A voice from a tool you already use
4. You decide
## Maker
the free computer voice
## Ody
Making it now with the computer voice. I wrote a five-line script from what you told me: new pumpkin spice latte, espresso, steamed milk and warm spice, come in and try one. I did not add prices, reviews or "best in town", since I have no proof for those.
Output the maker would see from the script: "wrote ...\film.html | the style sample | build: rack" then "next: render.mjs film.html picture.mp4 --fps 24 --hold 1, then sound.mjs, then finish.mjs --style vanilla-girl --keepmotion yes". Still building at the time limit (the picture is made, the sound and captions are not).
## Run log
| t (s) | command | exit | note |
|---|---|---|---|
| 0 | node scripts/wake.mjs <folder> --first-time --brain brain-ad | 0 | ~56 s; brain line showed D:\Temp\ody-first-SXgRK2, not my --brain folder |
| 113 | node scripts/loop.mjs channel .../ad/bean-there --kind ad --brain ... | 0 | made folder |
| 113 | node scripts/find.mjs "coffee shop autumn warm cozy" | 0 | no style has all words; closest list, picked vanilla-girl |
| 124 | node scripts/light.mjs bean-there --style vanilla-girl --voice computer --title "..." (background) | - | printed "wrote film.html... next: render.mjs ..." after ~75 s, then kept running |
| 483 | (stop at budget) | - | picture.mp4, vo.wav, words.srt exist; no video.mp4 |
## Result
file: none (render still running)
first_result_seconds: none
## Tester notes
- wake --first-time ignored --brain: it printed "Brain: D:\Temp\ody-first-SXgRK2". Repeat: run wake with both flags.
- wake output is huge (toolbox tips for ~20 third-party skills, running-programs list). The "three lines only" rule covers it, but the "name running programs as a statement" rule conflicts; I omitted Blender/ffmpeg lines from the reply. Clarify which wins.
- Ad route says to run loop.mjs channel --kind ad in the first reply, but light mode says first-time makers get no intake; I did both. The ad route's "offer, buyer, one action" questions were taken as defaults, fine, but SKILL.md does not say if an ad with no stated budget counts as light.
- light.mjs printed a "next: render.mjs ..., then sound.mjs, then finish.mjs" line that reads like a task for the maker; unclear whether light.mjs continues alone (it did seem to: picture.mp4 appeared later). Wording hazard: the maker would see a command line. Slow: over 6 min with no finished file, and no progress message to relay.
- find.mjs with 4 words returned "No style has all of those words" before the closest list; fine but a bit alarming.
