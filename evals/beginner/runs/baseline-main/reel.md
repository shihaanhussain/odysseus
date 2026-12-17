# reel: Instagram reel, 5 sleep tips
## Maker
ody can you make an Instagram reel with 5 quick tips for sleeping better
## Ody
First one in light mode: free, about two minutes, no questions but the voice; full mode after if you want more.

I'll make a 9:16 Reel of about 30 seconds in the Iyashikei (Healing) Anime style (calm, slow, gentle, fits sleep), for people who can't sleep well, posted on Instagram, and the ask at the end is "save this and try one tonight". I'm taking those as defaults. The five tips and their numbers (65 F room, caffeine 6 hours before bed) go in facts.md with their sources before the voice is made.

One question: which voice do you want?
1. The computer's own voice (built in, instant, nothing to install, sounds a bit robotic)
2. Kokoro (free, more natural, a one-time install of about 90 MB)
3. A voice tool you already have (ElevenLabs or Fish Audio)
## Maker
the free computer voice
## Ody
Done. Your reel is ready: D:\Temp\claude\s\575895202632\scratchpad\baseline\reel\video.mp4
34.71 s, 9:16, style Iyashikei (Healing) Anime (Calm anime), voice: the computer voice, captions: bold. Free: nothing was paid for or uploaded.

The tips: wake at the same time every day, keep the room around 65 F, no caffeine in the last 6 hours before bed, phone away an hour before sleep, morning daylight.

Checked before showing you: Frame audit: 833 frames, 0 cuts, 0 unplanned flags, 0 planned (pictures under 10 frames).; frames.mjs: 833 frames, 3 cuts, 14 flags; Sound cues: 39 hits, 0 cuts, 0 cuts with a sound within 4 frames.; Flashing: passes (worst second: 0 flashes).

The picture is the style's own sample, not your script's subject. For pictures of the subject, make one per shot with the style's prompt (free in ChatGPT or Gemini) and run again with --still a.png,b.png.
Package: title.txt ("Five quick tips to sleep better tonight"), description.txt (its last line is the "Made with Odysseus" credit: keep it or delete it, your call; --credit no leaves it out), thumbnail: D:\Temp\claude\s\575895202632\scratchpad\baseline\reel\thumbnail\vertical.jpg. Check the title says what the video shows before posting.
Want it better? Full mode: real pictures per shot, a paid voice, sound design and the gates. Say "full mode". Or I can show you a two-minute demo of how Odysseus works. Nothing was posted; you post it.
## Run log
| t (s) | command | exit | note |
|---|---|---|---|
| 0 | date +%s; mkdir work folder and runs folder | 0 | start t0=1797470689 |
| 20 | node scripts/wake.mjs <folder> (real brain) | 0 | read the maker's real ~/.odysseus brain: 15+ unrelated lessons, 25 items "YOUR OK NEEDED"; discarded as not a first-time maker |
| 89 | node scripts/wake.mjs <folder> --brain <empty folder> | 0 | simulates first-time maker; took ~69 s; output clean |
| 119 | node scripts/wake.mjs ... \| tail | 0 | tail printed nothing, nothing about "first-time maker" anywhere in wake output |
| 126 | node scripts/find.mjs "sleep calm night tips" | 0 | "No style has all of those words. Closest:" first hits are horror (sleep-paralysis-room) |
| 135 | node scripts/light.mjs --help | 1 | prints usage only; no --voice documented |
| ~150 | node scripts/light.mjs <folder> --style iyashikei-healing-anime-calm-anime --voice computer | 0 | moved to background after 180 s; render of 34.71 s picture took several minutes; finished by t<=747 |
| 747 | final listing | 0 | video.mp4, title.txt, description.txt, thumbnail/vertical.jpg exist |
## Result
file: D:\Temp\claude\s\575895202632\scratchpad\baseline\reel\video.mp4
first_result_seconds: <=747 (finished between 435 and 747; not timed exactly because it ran in the background)

## Tester notes
- wake.mjs never says whether the maker is first-time; SKILL.md says "(wake says so)". With an empty brain the output only says "0 memories, 0 studies". Repeat: `node scripts/wake.mjs <folder> --brain <empty folder>`.
- Without --brain, wake.mjs reads the real user brain (~/.odysseus) and prints 25 pending "YOUR OK NEEDED" lessons that have nothing to do with the new maker; a beginner would be buried in it.
- wake.mjs takes about 70 s and prints a list of running programs (blender, ffmpeg, chrome) with "Ask the maker once... which to close"; SKILL.md says state it as a statement, not a question, so these conflict. Also it asks for web searches ("Look for new free and open-source tools") that are marked later-only.
- light.mjs --help: output is "node light.mjs <folder> --style <slug> [--script script.txt] [--shape 9:16]" with exit 1 and does not list --voice, --still, --vo, --title, --credit, --brain, which routes.md says exist. Repeat: `node scripts/light.mjs --help`.
- find.mjs for "sleep calm night tips" printed "No style has all of those words. Closest:" and the top hits were horror styles; a beginner topic needs a second search to land on a calm style. I picked iyashikei by hand.
- light mode picture is the style's own sample, not sleep tips; the video shows the same generic anime sample for 35 s (script is about sleep). Ody says so in its closing text but the result is weak for a reel.
- Watchdog line says "Frame audit: ... 0 cuts, 0 unplanned flags" and then "frames.mjs: 833 frames, 3 cuts, 14 flags" in the same line; the two disagree and light mode does not explain the 14 flags. Not investigated.
- light.mjs ran over 3 minutes in the foreground (the harness moved it to the background at 180 s); render of picture.mp4 printed only "0 of 34.71 s" progress every 5 s; no time estimate given beforehand. Beginner may think it hung.
- light.mjs printed "next: render.mjs film.html picture.mp4 ..., then sound.mjs, then finish.mjs ..." mid-run, which reads like a manual step but it kept going and finished by itself (exit 0).
- Script/facts were written by me per SKILL.md, no `facts.mjs` or `humanize.mjs check` was run in light mode (not required by the light route); sources in facts.md were not opened with sources.mjs.
