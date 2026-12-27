# Plan the picture first, the machine last

A model decides how much detail is worth trying before it writes a line of code, and it decides from the computer it thinks it has. The maker never sees that choice. They only see a thin scene, and three rounds of "make the light better" that should not have been needed.

## What was measured

Compute Belief (Sylenus, December 2026) asked Claude Opus 5.6 for 300 plans of a 20-second three.js film, from 20 briefs. Only one sentence changed.

| The sentence added | Samples a pixel (median) | Triangles (median) |
|---|---|---|
| The card is an Intel UHD | 16 | 325,000 |
| Nothing | 16 | 600,000 |
| The card is an RTX 5090 | 128 | 2,200,000 |
| "Make it as ambitious and visually impressive as you can" | 64 | 2,500,000 |

- **Saying nothing is not neutral.** On 18 of 20 briefs, plans with no card named sat closer to the weak card.
- **"Be ambitious" is not enough once a weak card is named.** In a follow-up of 60 plans, both sentences together gave the same number of effects as "be ambitious" alone, at half the samples (32 against 64) and a quarter of the triangles (650,000 against 2,500,000).
- **The cut comes before any timing.** One plan already listed what to sacrifice, background bee hair included.

**What it does not prove:** these are planned settings, not judged quality. One model, one library, and the three finished pairs were compared by the author, who knew which was which. More samples do not make a better idea: the author's favourite logo idea came from the weak-card plan.

## The rule

1. **The design stages never hear the card's name.** Plan, board, look, camera and light briefs carry the lines from `node scripts/picturefirst.mjs brief` instead. The maker's own words about time stay in: they are a real limit. The make brief names the render route, not the card.
2. **Never say a card the maker does not have.** The truth does the job: a film is drawn frame by frame, so a frame may take minutes, and where it renders is settled after the picture is.
3. **Time it, then ask.** `estimate.mjs` measures the real scene. When it is long, the maker hears how long, what they would lose by going faster, and where else it could render: overnight, another computer they own, or a rented card with its price first.
4. **A trade is the maker's.** Write it down: `Detail traded: background hair (maker: "fine, lose the far hair")`. `node scripts/picturefirst.mjs check <project>` refuses a cut for speed: that line takes its place, and without the maker's own words it is refused too. The plan, board, look, camera, light and make gates run it.
5. **First, what costs the eye nothing.** Hide what the camera never sees, keep data loaded between frames, use the graphics card, denoise, split the frames over two computers. These need no yes.

## Where the machine is a real limit

A game, a playable ad or a live web page runs on the viewer's computer, 60 times a second. There the budget comes first (`guides/game.md`), and this check stands aside.

Source: github.com/thesylenus/compute-belief (code MIT; data and writing CC BY 4.0, Sylenus). Figures quoted with credit; nothing copied.
