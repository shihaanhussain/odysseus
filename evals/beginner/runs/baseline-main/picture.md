# picture: picture (poster)
## Maker
ody make me a poster of a lighthouse in a storm, like a watercolour painting
## Ody
Odysseus is ready. On this machine search, prompts, plans, film pages and MP4 films all work (Node, ffmpeg and Chrome found). Nothing is in progress and nothing is due: this is a fresh start.

Blender is still open (1.4 GB), with a few ffmpeg and Chrome windows (about 3.5 GB in all): say if you want any of them closed.

A watercolour lighthouse poster. I picked the style Watercolor (see-through washes, soft pigment blooms, pencil lines, bare white paper left for the light) and mixed in Storm light for the dark slate sky with one bright side. The picture prompt is written. These are the questions only you can answer, all at once:

1. Where does the poster go? 1) a print poster, tall 2:3 2) phone or social, 9:16 3) wide screen, 16:9 4) you decide
2. Any words on it, like a title? 1) none, just the picture 2) a title you give me 3) you decide
3. One detail only you would put in (a boat, a keeper, a colour), and one picture you love for this? 1) I'll tell you 2) you decide
4. I have no free picture-making tool connected here, so the picture has to come from somewhere. Do you want me to (1) look online for a free or cheaper picture tool, or (2) paint it here in code with free tools (it comes out hand-made looking, not photo-like)? 3) you decide

If you answer "you decide" I take: print poster 2:3, no words, my own details, painted here in code, free. Nothing is spent and nothing is posted.

Want a two-minute look at how Odysseus works first, after the poster?
## Maker
you decide
## Ody
Taken (default): a print poster, 2:3, no words on it, my own details (a red-and-white tower, rocks, rain, a warm lit lantern, a bright pale gap low on the left), painted here in code with free tools. Nothing spent, nothing posted.

Your poster is done:
D:\Temp\claude\s\575895202632\scratchpad\baseline\picture\project\out\lighthouse-poster.png (1200 x 1800)

What I checked: I looked at the picture itself. It reads as a lighthouse in a storm at a glance, the paper-white and pale beam stay open, and there is rain, foam and a dark sky.
What is weak, plainly: it looks more like a flat cut-paper painting than a loose watercolour. The bright gap on the left is a blocky shape, the tower bands are a bit skewed, and the foam blobs are too round. I did not run a second round.

Next, your pick: 1) I fix those three things and give you a second version, 2) a few more versions in other looks (for example Turner storm or nervous pen watercolour), 3) keep this one. And if you want a picture with the full AI look, the prompt is saved in the project: you could paste it into any picture tool you have.

The maker's own detail is the thing this picture is missing: tell me one real thing you have seen at a lighthouse and I will put it in.
## Run log
| t (s) | command | exit | note |
|---|---|---|---|
| 0 | date +%s; mkdir work and runs folders | 0 | start 1797470688 |
| 78 | node scripts/wake.mjs <work folder> --brain <scratch brain> | 0 | brain empty, machine ok, programs left running listed, 228 skills sorted |
| 92 | node scripts/find.mjs "watercolour storm" --limit 6 | 0 | watercolor + storm-light found ("closest to watercolour") |
| 99 | node scripts/find.mjs --prompt watercolor --mix storm-light --subject "..." --shape 2:3 | 0 | prompt + NEGATIVE printed |
| 108 | node scripts/kit.mjs find "lighthouse in a storm watercolour poster" | 0 | only returned earthdata-fetch (not relevant); no still-picture helper |
| 131 | node scripts/project.mjs new "Lighthouse storm poster" --help | 0 | MISTAKE: made a project folder inside the skill folder (repo), not the work folder; --help was not treated as help |
| 141 | mv the stray folder to the work folder as project/ | 0 | repo left as before |
| 213 | chrome headless --screenshot of poster.html (1200x1800) | 0 | wrote out/lighthouse-poster.png, 2.9 MB |
## Result
file: D:\Temp\claude\s\575895202632\scratchpad\baseline\picture\project\out\lighthouse-poster.png
first_result_seconds: 215

## Tester notes
- No free route to a finished picture in the skill. `parts/make.md` section 2 (Picture) says use "the image tool you have"; with none, it only gives a prompt in a code block. A beginner with no image tool ends with a prompt, not a picture. I had to hand-write an HTML canvas painting and screenshot it with Chrome. Repeat: read parts/make.md "2. Picture", then search scripts/ for a still maker (only stills.mjs, which indexes existing stills, and picture.js, which animates finished pictures).
- `node scripts/kit.mjs find "lighthouse in a storm watercolour poster"` returns one irrelevant hit (earthdata-fetch, "why: storms"). No scene-kit for a still poster.
- `node scripts/project.mjs new "<name>" --help` does not print help: it created `2026-12-17-lighthouse-storm-poster` inside the skill folder (the repo), because it uses the current folder. SKILL.md says to write the maker's files in the maker's folder, but `new` has no obvious required --in/--out. I moved the folder out afterwards (nothing deleted). Repeat: run it from the skill folder.
- `wake.mjs` lists programs left running (Blender 1481 MB, ffmpeg 1153 MB, several chrome) that may belong to the maker or the test harness; SKILL.md says to name them as a statement. Fine, but in a beginner message it adds noise.
- The first-reply rule for a picture is ambiguous: SKILL.md says a first-time maker asking for a "video" gets light mode with one voice question; for a "picture" the route is the intake (parts/start.md: "ask only what is missing: subject, shape, look"). I asked 4 numbered questions plus a demo offer (about 280 words), slightly over the 250-word target.
- The tool-missing rule forces a separate question ("look online" or "code with free tools") and I still had to invent what "in code" means for a still, since the picture route has no code-drawn-still recipe. Light mode's "style's own sample picture" (light.mjs without --still) is for videos only.
- Chrome headless printed two harmless lines: `ERROR:chrome\browser\extensions\external_registry_loader_win.cc:147] Missing value path for key Software\Google\Chrome\Extensions\...` (exit 0 anyway).
- picturecheck.mjs, framegate and the other audits are for films; none apply to a single still, so "say what was checked" had only my eye to rely on.
