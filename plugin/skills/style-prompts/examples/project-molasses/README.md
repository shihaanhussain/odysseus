# Worked example: The Boston molasses flood

A 30-second Short (9:16), made with `scripts/project.mjs` and taken through the first eight stages, so you can see what each file looks like when it is filled in properly. Copy the shape, not the topic.

| File | Stage | What it shows |
|---|---|---|
| `project.json` | all | Title, platform, shape, length, post date, level, and which stages you marked done |
| `ideas.txt` | 1 Idea | Candidate ideas with your own click / make / edge scores, ready for `ideas.mjs --score` |
| `facts.md` | 2 Research | Seven claims, each with two independent sources, a primary source and a kind; a table of what is disputed |
| `brief.md` | 3 Plan | All twenty brief fields answered, no vague words |
| `budget.txt` | 3 Plan | A free, code-only budget in dollars |
| `script.txt` | 4 Script | Six shots in the board-script format, with `AT:` (place) and `WHO:` (person) |
| `board/` | 5 Storyboard | `shots.md`, `boards.html` and `animatic.html` from `board.mjs` |
| `assets/ make/ edit/ sound/ out/` | 8 onward | Empty, waiting for the make stage |

## Try it

```sh
node scripts/project.mjs status examples/project-molasses    # 8 of 21 stages done, next: Rights and safety
node scripts/project.mjs next examples/project-molasses      # what to do for the rights stage, with the commands
node scripts/facts.mjs --check examples/project-molasses/facts.md
node scripts/facts.mjs --script examples/project-molasses/script.txt --facts examples/project-molasses/facts.md
node scripts/brief.mjs --check examples/project-molasses/brief.md
node scripts/camera.mjs --check examples/project-molasses/script.txt
```

Every check passes. Change a number in `script.txt` (say "2.5 million gallons") and run the script check again to see it caught.

## Start your own

```sh
node scripts/project.mjs new "Your title" --for shorts --seconds 45 --post 2027-02-01 --level first
```

The facts were checked against Britannica, NPR, History.com, NBC News, ScienceDaily, the American Physical Society (the 2016 Harvard study) and the Boston Daily Globe of 16 January 1919.
