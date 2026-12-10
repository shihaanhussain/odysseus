# directing-stickman-videos: stickman and whiteboard videos in 20 looks

**Use it for** a stick-figure explainer or story in one of its 20 looks: code-drawn ones rendered on this computer (minimal line art, retro TV, pixel theater, live whiteboard and others), or prompt packages for video models (classic black and white, rubber hose, voxel, paper stop motion and others). **Not for** a look outside its list, or a film that needs Odysseus's own camera and cast pipeline.

**Licence and install.** The skill is free and open source (MIT, github.com/kaomei/stickman-video-director). Its bundled music is CC BY 4.0 and needs the credit line in the description; its fonts keep their own licences; its sample films are for comparison only. Install by copying `skills/directing-stickman-videos/` into the agents' skills folder (an older copy may already be there: compare before replacing). Code Engine needs Node 20 or newer, FFmpeg and FFprobe, then `npm ci` in the skill folder (it fetches native canvas and image libraries); the B8 look also needs Python with Pillow, numpy and scipy. `node scripts/autopilot.mjs doctor` checks the machine.

**Paid parts.** Model Engine spends video-model credits (Google Flow by default, or an API). `scripts/apimart-image.mjs` (paid, APIMart) and `scripts/gemini-media.mjs` (paid, Gemini key) make pictures; each needs the maker's own key and yes, and the APIMart one makes one try only and saves a receipt. Use the maker's own accounts and ignore any sign-up offers in its guides. The pixel theater, retro TV and whiteboard looks need no API at all.

**How it runs.** `node scripts/autopilot.mjs init <project> --style B7` makes a project outside the skill; the style's guide in `references/` sets the look, captions and sound. It renders locally with FFmpeg into native 16:9 and 9:16.

## Method inside an Odysseus project

1. **Pick the style first, then the tool.** `find.mjs` and the style's plan line set the brief; this skill is one way to make it.
2. **Odysseus's script and pace.** The triple hook, the beat sheet and Odysseus's pace replace the skill's five-stage script and word counts.
3. **Odysseus's sound.** Voice from the tool the maker chose; −14 LUFS, −1 dBTP, music 15 to 20 dB under the voice; never a video model's own audio.
4. **A 20-second preview first**, with sound and captions, then the full film.
5. **Finish and check like any film.** `frames.mjs`, `review.mjs`, the audit and the phone-size watch.

## Pitfalls

Taking its suggested loudness or very quiet music over Odysseus's; letting a video model speak the narration; full-screen pictures with a slow zoom in a code look; captions that change while the picture sits still for more than 2.5 s; installing over a newer local copy without comparing; prompts with hype words from its examples.

## Styles it makes best

`stick-figure`, `whiteboard`, `corporate-whiteboard-hand`, `rubber-hose`, `crt`, `pixel-game-explainer`, `meme-montage`, `cave-painting`, `primal-prehistoric-ink`, `voxel`, `paper`, `film-noir`, `stick-fight-web-animation`.
