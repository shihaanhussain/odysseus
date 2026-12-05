# Contributing

Missing a style, or found a wrong one? Open an issue. You do not need to write code.

## Suggest a style
Give its name, what it looks like in one line, and a link that shows it is a real, named style.

## Change the data
1. Edit `data/styles.json`. Keep one style per line.
2. Run `node tools/build.mjs`.
3. Open a pull request with the rebuilt files.

Corrections to existing styles are easiest to accept. New styles also need a picture in `docs/img/` and rebuilt sprites, so please suggest those in an issue.

## Improve a video plan
One line per style or recipe in `data/video/`: `explainers.txt` and `overrides.txt` for a style, `recipes.txt` and `images.txt` for a whole recipe. A plan is better when it names something only that style does. Run `node tools/build.mjs && node tools/check.mjs`.

## Ground rules
- Say what a style looks like. Do not ask for a copy of one artwork.
- Pictures show invented people and characters, with no logos.
- Treat traditional and Indigenous styles with respect, and name where they come from.
- Be kind to other people here.

## Versions
Most changes need no new version: new styles and pictures are plain commits. A new version is for a fix or the monthly refresh of `scripts/fresh.json` (patch), a new tool or guide (minor), or a change that breaks old projects (major). The rules are in `LIVING.md`.
