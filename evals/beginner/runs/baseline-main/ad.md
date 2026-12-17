# ad: ad (video ad, light mode)
## Maker
ody make an ad for my coffee shop Bean There, we just launched a pumpkin spice latte
## Ody
Everything works on this machine: the Odysseus tools, ffmpeg and a browser. Nothing is in progress and nothing is due, because this is your first one.

First one in light mode: free, about two minutes of your time, no questions but the voice; full mode after if you want more.

Here is what I took for the rest (you can change any of it later):
- Who it is for: people near your shop who like coffee (default)
- Where it goes: a vertical 9:16 video for Instagram, TikTok or Shorts, about 30 seconds (default)
- What they do after: come in and try the pumpkin spice latte (default)
- Style: Beer and food tabletop commercial (slug beer-and-food-tabletop-commercial): warm backlit pours and steam, made from a drink-ad look (default)

The script uses only what you told me: Bean There is your coffee shop and the pumpkin spice latte just launched. I will not claim a price, "best" or "natural" in it, because I have no proof from you for those. An ad is judged on clicks and sales, so later I will ask what it cost and what it earned.

One question, which voice?
1. The computer voice (built in, free, instant, a bit robotic)
2. Kokoro (free, more natural, a one-time download of about 90 MB)
3. A voice tool you already have (ElevenLabs or Fish Audio)
4. No voice, captions only

Also, Blender (1485 MB), ffmpeg and a few Chrome windows are still running on your computer. Say if you want any closed.
## Maker
the free computer voice
## Ody
Good, the computer voice. Making it now: voice, picture, captions and a check of every frame. Free, nothing is posted.
## Ody
Done: D:\Temp\claude\s\575895202632\scratchpad\baseline\ad\film\video.mp4
34.71 s, 9:16, style Beer and food tabletop commercial, voice: the computer voice, captions: bold. Free: nothing was paid for or uploaded.
Frame check (the watchdog, light pass): Frame audit: 1041 frames, 0 cuts, 0 unplanned flags, 0 planned (pictures under 12 frames); frames.mjs: 1041 frames, 3 cuts, 4 flags; Sound cues: 39 hits, 0 cuts, 0 cuts with a sound within 4 frames; Flashing: passes (worst second: 0 flashes).
The picture is the style's own sample, not the script's subject. For pictures of the subject, make one per shot with the style's prompt (free in ChatGPT or Gemini) and run again with --still a.png,b.png.
Package: title.txt ("Bean There: Pumpkin Spice Latte"), description.txt (its last line is the "Made with Odysseus" credit: keep it or delete it, your call; --credit no leaves it out), thumbnail: D:\Temp\claude\s\575895202632\scratchpad\baseline\ad\film\thumbnail\vertical.jpg. Check the title says what the video shows before posting.
Want it better? Full mode: real pictures per shot, a paid voice, sound design and the gates. Say "full mode". Or a two-minute look at how it works (the demo).
## Run log
| t (s) | command | exit | note |
|---|---|---|---|
| 0 | date +%s; mkdir work folder | 0 | start 1797470689 |
| 5 | read routes.md | 0 | |
| 24 | node scripts/wake.mjs <folder> (no --brain) | 0 | used the REAL brain: printed 25 unrelated lessons and "YOUR OK NEEDED" items; discarded, rerun with --brain |
| 96 | node scripts/wake.mjs <folder> --brain <fresh> | 0 | took 72 s; lists running programs |
| 105 | node scripts/loop.mjs channel .../bean-there --kind ad --name "Bean There" --brain ... | 0 | made channel folder |
| 109 | node scripts/find.mjs "coffee shop autumn pumpkin warm ad" | 0 | no style has all words; picked beer-and-food-tabletop-commercial |
| 118 | node scripts/light.mjs --help | 1 | usage line only |
| 125 | wrote script.txt, facts.md | 0 | by hand |
| 132 | light.mjs film --style ... --script script.txt | 1 | "No script yet. Write it to script.txt..." (relative --script not found; flag not needed) |
| 139 | light.mjs film --style ... | 2 | asks "Which voice?" (the one maker question) |
| 139-767 | light.mjs film --style ... --voice computer --title ... | 0 | ~10 min render, auto-moved to background after 180 s; finished video.mp4 |
## Result
file: D:\Temp\claude\s\575895202632\scratchpad\baseline\ad\film\video.mp4
first_result_seconds: 767
## Tester notes
- Wake without `--brain` reads the maker's real brain (~/.odysseus) and prints 25 "YOUR OK NEEDED" lessons and long memory dump: a first-time maker would not see that, but any real user with an old brain does. Repeat: `node scripts/wake.mjs <folder>` with no --brain. I reran with a fresh brain.
- wake.mjs took 72 s (doctor, update check, skills scan); `head -80` hid nothing but the call is slow before the first reply.
- wake output never says "first-time maker" explicitly; I inferred it from 0 memories. SKILL.md step 3 relies on wake saying so.
- Light mode vs ad route conflict: SKILL.md says an ad with a budget skips light mode, routes.md says ad runs `loop.mjs channel --kind ad` first. I did both (channel folder is made but light.mjs wrote into a separate `film/` folder, so the channel folder stayed empty and the ad is not tied to it for results tracking).
- SKILL.md light-mode text says ask only the voice question and also "four purpose answers (guess)" in Few questions: contradictory; I took defaults and named them.
- `light.mjs --script script.txt` (relative) failed with "No script yet. Write it to script.txt (spoken words only, one sentence a line), then run this again." although script.txt existed in the film folder; passing no --script works. Repeat: `node scripts/light.mjs <folder> --style <slug> --script script.txt`.
- `light.mjs --help` exits 1 and prints a single usage line; flags (--voice, --title, --still, --credit) are not listed.
- find.mjs for "coffee shop autumn pumpkin warm ad" returned "No style has all of those words" and a loose list; no style is a good fit for a drink ad with real product pictures. Light mode picture is the style's own sample, not the coffee latte, so the ad does not show the product (Ody states this honestly, but a beginner maker gets an ad that shows no latte).
- Render took ~10 min total (picture.mp4 render 137 MB, captions, audit); the tool call auto-backgrounded at 180 s. SKILL.md promises "about two minutes".
- Frame check line "frames.mjs: 1041 frames, 3 cuts, 4 flags" is printed without saying whether those 4 flags are fine; the audit line says 0 unplanned. Confusing for a maker.
- No dead end: the maker never had to run a command.
