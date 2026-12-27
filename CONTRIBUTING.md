# Contributing

You can help without writing code. Open an issue if a style is missing or wrong, or pick one labelled [good first issue](https://github.com/shihaanhussain/odysseus/labels/good%20first%20issue). Comment on the issue before you start so two people don't do the same work.

## Suggest a style
Give its name, what it looks like in one line, and a link that shows it is a real, named style.

## Set up
You need Git and Node.js 22 or newer. There is nothing to `npm install` for the steps below.

The full repository is over 900 MB, nearly all of it pictures and films. This gets the parts you need, about 60 MB. Fork the repository first and put your GitHub name in the address:

```
git clone --depth 1 --filter=blob:none --sparse https://github.com/YOUR-NAME/odysseus.git
cd odysseus
git sparse-checkout set .claude-plugin .github data plugin site tools docs/styles docs/voyage
git switch -c my-change
node tools/build.mjs
```

On Windows, run `git config --global core.longpaths true` first if Git says a filename is too long.

The build should finish without an error, and `git status` should show no changes.

## Change a style
1. Edit `data/styles.json`. Keep one style per line.
2. Run `node tools/build.mjs`. It updates the website and the plugin from your edit.
3. Commit your edit together with the files the build changed, and open a pull request.

Corrections to existing styles are easiest to accept. New styles also need a picture in `docs/img/` and rebuilt sprites, so please suggest those in an issue.

## Improve a video plan
There is one line per style or recipe in `data/video/`. Use `explainers.txt` and `overrides.txt` for a style, `recipes.txt` and `images.txt` for a whole recipe. A plan is better when it names something only that style does. Run `node tools/build.mjs` afterwards.

## Change a script
The scripts are in `plugin/skills/odysseus/scripts/`. Many have their own test, which you run from `plugin/skills/odysseus`:

```
node scripts/translate.mjs test
```

Add a check to that test for what you fixed. Then run `node tools/build.mjs` from the top folder.

## Check your work
The build can change pages outside the small download, so stage everything with `git add --sparse -A`. A plain `git add` can leave some out.

`node tools/check.mjs` looks for mistakes in the styles and plans. In the small download it prints "no picture file" for every style, because the pictures aren't there. Ignore those lines and fix any others. The full checks run on your pull request.

## Ground rules
- Say what a style looks like. Do not ask for a copy of one artwork.
- Pictures show invented people and characters, with no logos.
- Treat traditional and Indigenous styles with respect, and name where they come from.
- If you used an AI tool, say so in the pull request, and check the result yourself first.
- Be kind to other people here.

## Licences
Code is under the MIT licence in `LICENSE`. Text, prompts, data and pictures are under CC BY 4.0, explained in `LICENSE-CONTENT.md`. Your contribution goes out under the same licences.

## Versions
Leave the version number alone in your pull request. The maintainer sets it when merging. Most changes need no new version: new styles and pictures are plain commits. A new version is for a fix or the monthly refresh of `scripts/fresh.json` (patch), a new tool or guide (minor), or a change that breaks old projects (major). The rules are in `LIVING.md`.
