---
name: style-prompts
description: Finds a visual style by name or description in a library of over 2,500 (explainers, animation and anime studios, comics and manga, film, painting, crafts, print, data and maps, photography, games, 3D, effects, internet aesthetics, memes, horror) and writes the image prompt for the user's subject. Use when the user wants a picture, thumbnail, illustration or image prompt in a named art style, asks which styles fit an idea, or wants one subject tried in several styles. For still pictures, not finished videos.
---

# Style Prompts

## 1. Find the style
Run, from this skill's folder:

```sh
node scripts/find.mjs warli
node scripts/find.mjs "dark ink horror" --limit 8
```

It prints the slug, name, section and look of the best matches. If nothing fits, say so. Never claim the library has a style that the script did not list.

If the user named no style, offer three different ones that suit the idea, with one line each.

## 2. Write the prompt

```sh
node scripts/find.mjs --prompt warli --subject "a lighthouse keeper during a storm"
```

Use the printed prompt. Change the aspect ratio if the user asked for one. Keep the lines about invented people and no trademarked characters.

## 3. Make the picture
- If an image tool is connected, say which one you will use and what it costs if it uses paid credits, and wait for a yes before spending.
- If none is connected, give the prompt in a code block to paste into any image model.
- For the same subject in several styles, make one picture first, then the rest after the user approves.

Look at the result. If the style does not show clearly, strengthen its materials and marks in the prompt and say what you changed.
