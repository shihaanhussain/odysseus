# Kits: ads, campaigns, films and series

Every project goes the same road (guides/lifecycle.md) and the same loop (guides/loop.md). A kit changes what some stages mean, which numbers score it, and what the box-office call means. Start the folder with its kind:

```sh
node scripts/loop.mjs channel <dir> --name "Acme spring" --for reels --kind ad
```

Kinds: `video` (the default), `ad`, `campaign`, `film`, `series`. The kind sets the numbers it is scored on and the parts it tests.

| Kind | Scored on | Tests | A hit means |
|---|---|---|---|
| video | how long people stayed (Shorts) or click rate and watch time (long) | hook, length, look, thumbnail, title | sequel, then a universe |
| ad | click rate and sales (`--conv`, percent who buy or sign up) | hook, offer, look, length, cover | scale it: more budget, variants of the winning hook and offer |
| campaign | click rate and sales across every piece | hook, offer, look, headline | the next wave, in new places |
| film | views and watch hours (`--watch`) | hook, look, length, poster, title | a sequel, a series or a universe |
| series | how long people stayed, and views per episode | hook, look, length, cover, title | renew it; spin off the favourite characters |

Log money with any result: `--spent` and `--earned` are totals so far. Something that earns more than it costs is never scrapped; it is rebooted instead. `loop.mjs money <folder>` shows profit per project.

## Ad

- **Stage 0 (what is it for):** one product, one buyer, one action (buy, sign up, book). Write the offer in one line and the single thing the buyer must believe.
- **Stage 1 (idea):** three angles: the problem, the result, the proof. Pick one per ad; test the others later.
- **An ad that does not read as an ad: the size gap.** Make the product the giant thing in a tiny world that reacts to it (a bottle towering over a little beach town, people walking round it, a lifeguard waving up at it). The gap hooks before a word is read, and the product is on screen the whole time. Style: `giant-set-tiny-figures`, or `handcrafted-miniature-world-tilt-shift-diorama` for a softer look.
- **Stage 3c (rights and safety):** every claim must be true and provable; no fake reviews, no before/after the product cannot deliver, no real people or brands without permission. Check the platform's ad rules for the category (health, money, alcohol and dating are restricted).
- **Stage 4 (script):** hook in the first second, the offer by the middle, one call to action at the end, said and shown. 15 to 30 seconds.
- **Stage 13 (package):** the cover, the headline, the button text, and every size the platform needs (9:16, 1:1, 16:9).
- **Stage 14 (publish):** the maker launches it in their ad account; nothing is posted or paid for by the agent. Log `--spent` and `--earned` at each check-in.

## UGC ad (an AI creator holding the product)

A UGC ad looks like a person filmed on a phone talking about a product. Style: `ugc-ad`. With an AI presenter:

1. **Start from a format that already works.** Search the niche (skincare, a fitness app, a study app) in a library of viral UGC clips or the platform itself, sort by views, and pick one that hooks in the first two seconds; `ideas.mjs --formats` checks that the account behind it is steady. Write down four things: where they are (bed, car, kitchen, mirror), how the phone is held (selfie at arm's length, or propped up), what they hold and on which line they show it, and how the first line is built. Rebuild that structure with your presenter, product and words; never copy the video, its script or the person.
2. **The presenter's bible, once**: face lock, full body, sheet (`guides/characters.md`). Six panels serve well: full body front, side and back, and the face front and at three-quarter left and right, all in the same soft daylight on plain grey, with real skin (pores, freckles, flyaway hair, little make-up) and a phone-photo look, not studio light. Reuse it in every ad for that brand: the hundredth video costs the same effort as the first.
3. **The product picture**, clean and sharp, saved under the exact name the script uses, so every tool and every line points at the same thing.
4. **The start frame.** The sheet as the only identity reference, rebuilding the first frame of the chosen format: vertical 9:16, a phone selfie from just below eye level at arm's length, in a real lived-in room (three-quarter angle, window light, no sunbeams, nothing stray in frame), the product near the face with the label to the camera, mouth a little open as if mid-sentence.
5. **The script, as people talk:** a hook of at most eight words in the first two seconds, said and on screen; then the problem; then what the product did. Short sentences and spoken words ("okay so", "wait"), never ad copy; every claim true and provable.
6. **The clip**, in a video model that can speak, quoting the credits first: 8 to 15 seconds, the start frame as the only identity reference, the product photo as a second reference if the model takes one. Ask for talk straight to the camera with natural pauses and small head and brow moves, the hand-held phone moving a little all the time with the background moving with it, the product brought to the lens on the second line, and only her voice with a little room echo, no music. One clip, one idea: a longer ad is two or three clips from new start frames, cut together. Or film a real person.
7. **Spend little while choosing:** five-second tests at low resolution, three hooks tried on the same start frame and the most natural kept, one change at a time when a clip fails; full quality only for the clip that goes out.
8. **The realism check, on every clip, before the maker sees it:**
   - The camera is somewhere: held (the frame and background move together) or clearly propped. A floating, perfectly still camera gives it away.
   - Skin and hair are imperfect: pores, flyaways, uneven light; no beauty-filter smoothness.
   - It sounds spoken, not written.
   - The hook lands in the first two seconds, heard and read.
   - The product is the same in every clip: label, colour, size, held in hands with the right number of fingers.
   - The face, glasses and outfit match the sheet.
   Then label it as AI where the platform asks. Never present an AI presenter as a real customer's review.

## Campaign

A campaign is a set of pieces on one idea, run over weeks.

- **Stage 3 (plan):** the idea in one line, the waves (teaser, launch, proof, last call), the dates, the budget per wave and the places (each platform, email, site).
- **One project per piece**, all in one campaign folder made with `--kind campaign`, so every piece is scored against the others.
- **After each wave:** `loop.mjs board` shows which pieces earn; move the money to them, and make the next wave from the best one with `loop.mjs next <folder> --from <piece>`.

## Film

- **Stage 1 (idea):** a logline (who wants what, what stops them, what is at stake) and a one-page treatment.
- **Stage 3 (plan):** a scene list with page counts (one page is about one minute), the cast, places and the budget per scene.
- **Stage 4 (script):** screenplay layout: scene headings, action, dialogue. Read it aloud for timing.
- **Stage 5 (storyboard):** key scenes only; a shot list for the rest.
- **Stage 12b (test screening):** a small audience before release; fix where they got lost or bored.
- **Stage 14 (publish):** festivals, a platform, or a premiere; record where and when with `loop.mjs publish --approve --url`.
- **The call:** a hit gets a sequel or a series; two hits on one idea make a universe (`loop.mjs universe`).

## Series

- **Before episode 1:** the series bible: the premise, the characters (characters.md), the world and its rules (world.md), the fixed format (length, opening, how an episode ends) and the arc of the season.
- **One project per episode**, made with `loop.mjs next <series> --from <last episode> --as keep`, so characters and world carry over.
- **Watch the drop between episodes:** if views fall by more than half from one episode to the next, the opening of the series is the problem, not the episode.
- **The call:** renew for a new season, spin off a favourite character into its own series, or end it well.

## Universe bible

When two projects on one idea are hits, `loop.mjs universe <folder>` writes universe.md: every idea family (the original and all its sequels, retellings and reboots), its hits, and the newest characters and world. Every new story in that universe obeys it: the same faces, the same rules of the world, a fixed format. Spin-offs start with `loop.mjs next <folder> --from <project> --as sequel` and a new title.
