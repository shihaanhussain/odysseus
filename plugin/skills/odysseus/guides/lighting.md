# Lighting guide

How to light a picture or a film, from the first decision to the last check. Names in `code` are styles in this library. Print one with `node scripts/find.mjs --prompt <slug>`, or put its light on another style with `--mix`.

<!-- contents -->
**Contents:** The eight decisions · Seven rules · Direction and what it says · Contrast table · Colour of real light · Hard, soft and the tool that does it · Pick by feeling · Pick by job · Product lighting, measured (Blender area lights) · Light across a whole film · Keeping shots consistent · Writing light for an AI model · Light for signature shots · Light numbers for 3D shots · Free ways to make light · Check before you accept · Common faults
<!-- /contents -->

## The eight decisions

Decide these in order. Write the answers down once and repeat them word for word in every shot of the scene.

1. **Feeling.** One word for what the viewer must feel. If the light does not serve the word, change the light.
2. **Source.** What in this world makes the light: sun, window, lamp, screen, fire? Name a real thing. "Moody" is not a source.
3. **Direction.** Where it comes from, as seen from the camera: front, three-quarter, side, back, above, below.
4. **Quality.** Hard or soft. A source that is small or far away is hard. A source that is large or close is soft.
5. **Contrast.** How much darker the shadow side is (see the ratio table).
6. **Colour.** The colour of the key, and the colour of the shadows.
7. **Where it falls.** What is lit, what is dark, and what the brightest spot is. The eye goes there first.
8. **Change.** What the light does during the shot or over the film. Often nothing. If it changes, it changes on a story beat.

## Seven rules

- **Light from a reason.** If a lamp is in the picture, the light must look as if it comes from that lamp.
- **One key.** Two equal keys give two nose shadows and no shape.
- **Light the far side of the face.** When the key comes from the side away from the camera, the shadow faces us and the face looks round. See `upstage-key` and `short-lighting`.
- **Separate by tone.** Light against dark, dark against light. See `checkerboard-lighting`.
- **Take light away.** Dark is made, not left over. See `negative-fill` and `flagged-light`.
- **Eyes last.** Check for one small reflection in each eye, unless you hide the eyes on purpose. See `catchlight-eye-light`.
- **Skin is the anchor.** Keep skin believable for that person, dark or light, then push the colour of the place.

## Direction and what it says

| From | Looks like | Says | Try |
|---|---|---|---|
| Front | Few shadows, flat | Open, young, comic, plain | `flat-front-light` |
| Three-quarter front | Round, clear | Normal, trustworthy | `loop-lighting` |
| Side | Half and half | Conflict, secrets, strength | `split-lighting` |
| Three-quarter back | Shadow toward us, bright edge | Cinema, depth, thought | `three-quarter-back-key` |
| Back | Edges and shapes | Mystery, romance, arrival | `double-rim-light` |
| Above | Hidden eyes | Power, pressure, tiredness | `top-light` |
| Below | Upside-down face | Fear, fire, screens | `underlight` |

## Contrast table

Ratio here means the lit side compared with the shadow side of a face. One stop is double.

| Ratio | Stops | Use for | Style |
|---|---|---|---|
| 1 to 1 | 0 | Sitcom, catalogue, beauty | `flat-sitcom-lighting` |
| 2 to 1 | 1 | News, comedy, corporate | `ratio-2-to-1` |
| 4 to 1 | 2 | Drama, interviews | `ratio-4-to-1` |
| 8 to 1 | 3 | Thriller, crime | `ratio-8-to-1` |
| 16 to 1 | 4 | Horror, graphic looks | `ratio-16-to-1` |

Small phone screens lose dark detail. For vertical video, stay at 4 to 1 or lower on the face in the first two seconds, unless the dark itself is the hook.

## Colour of real light

| Source | About | Looks |
|---|---|---|
| Candle, match | 1,900 K | Deep orange |
| Sodium street lamp | 2,000 K | Orange, other colours vanish |
| House bulb | 2,700 K | Warm amber |
| Film tungsten | 3,200 K | Warm white |
| Office tube | 4,000 K | Plain white, can go green |
| Noon sun | 5,600 K | White |
| Overcast sky | 6,500 to 7,500 K | Cool white |
| Open shade, blue sky | 8,000 to 10,000 K | Blue |

Moonlight is sunlight reflected by the moon. Films paint it blue because the eye reads dim light as cool.

Two colours work when one is the key and one is the shadow: `teal-and-orange`, `mixed-colour-temperature`, `candle-warm-against-moon-cold`. Three or more need a reason you can see, such as signs or stage lamps.

## Hard, soft and the tool that does it

| You want | Tool in real life | Style |
|---|---|---|
| Sharp shadow | Bare bulb, sun, small spot | `hard-light` |
| Melting shadow | Big softbox, window, bounce | `soft-light` |
| Softest wrap | Light bounced, then through cloth | `book-light`, `cove-light` |
| Soft face, dark room | Softbox with grid | `grid-honeycomb-light` |
| A long edge | Strip box | `strip-box-light` |
| Glow with bite | Beauty dish | `beauty-dish-light` |
| Pattern | A cut-out in front of a small hard lamp | `venetian-blind-shadows`, `leaf-shadows` |
| Visible beams | Back light plus thin haze | `haze-beams` |

## Pick by feeling

| Feeling | First choice | Also |
|---|---|---|
| Hope | `light-as-hope` | `dawn-light`, `stepping-into-light` |
| Love | `golden-hour-backlight` | `romance-glow`, `china-ball-light` |
| Lonely | `pool-of-light` | `vending-machine-light`, `blue-hour` |
| Fear | `horror-low-key` | `light-under-the-door`, `flickering-fluorescent` |
| Threat | `approaching-shadow` | `top-light`, `car-headlights` |
| Secret | `split-lighting` | `slit-of-light`, `eye-band-light` |
| Memory | `low-contrast-veil` | `amber-and-green-nostalgia`, `curtain-glow` |
| Grief | `cool-daylight-interior` | `dead-lamp`, `sunlight-on-one-hand` |
| Power | `face-hidden-until-the-line` | `light-changes-sides` |
| Wonder | `fantasy-ray-light` | `aurora-light`, `forest-shafts` |
| Truth | `truth-under-white-light` | `white-light-intrusion` |
| Comedy | `rom-com-bright` | `fridge-light` |
| Energy | `music-video-light` | `strobe-light`, `concert-back-light` |
| Trust | `three-point-lighting` | `background-halo`, `ratio-2-to-1` |

## Pick by job

| Job | Light |
|---|---|
| Talking head, phone | `vlog-window-light`, then a lamp far behind |
| Podcast | `podcast-studio-light` |
| Serious interview | `far-side-window-key` or `true-crime-interview-light` |
| Beauty, skincare | `clamshell-lighting`, `commercial-beauty-light` |
| Food | `food-side-window`, `steam-glow` |
| Glass and drinks | `dark-field-glass-light`, `backlit-bottle` |
| Watch, car, metal | `metal-strip-reflections`, `car-rim-light` |
| Product reveal | `product-silhouette-to-light` |
| Explainer with a host | `four-point-lighting`, `green-screen-lighting` |
| Map or history scenes | `table-lamp-light`, `oil-lantern-light`, `candlelight` |
| Anime | `cel-two-tone-light`, `anime-night-light` |
| 3D and games | `hdri-sky-light`, `emissive-world-light` |

## Product lighting, measured (Blender area lights)

Product numbers checked against the kevinbadi/blender-skills repo (no licence stated, so numbers and facts only, in our own words).

Four area lights. Key at (2, −2, 3), size 3 m. Fill at (−2.5, −1, 2), size 4 m. Rim behind at (0, 2, 2.5), size 2 m. Bounce from below at (0, 0, −1), size 5 m, pointing up. World a dark neutral (0.15, 0.15, 0.18) at strength 0.3, so it adds reflections, not light.

| Look | Key | Fill | Rim | Bounce |
|---|---|---|---|---|
| Studio | 350 W | 250 W | 250 W | 100 W |
| Dramatic | 500 W | 80 W | 400 W | 50 W |
| Soft | 200 W | 200 W | 150 W | 150 W |

These watts suit a product about half a metre tall; scale power with the square of the distance. Tint the key slightly warm (1.0, 0.95, 0.9) and the fill slightly cool (0.9, 0.95, 1.0) for depth. For a warm "golden" product look, put the colour on the lights, never on the world or the materials: key 2,000 W at 3 m size, colour (1.0, 0.78, 0.45); fill 1,000 W at 5 m; overhead wash 800 W at 8 m; rim 800 W behind; a low side glow 600 W. Not for DIY reels, which use plain light only.

### Pick the sky by contact sheet

Before lighting a product shot, render the same frame under four to six Poly Haven skies (CC0) at 1k, Cycles 64 samples, and pick one by eye. A good material holds up under all of them.

- Studio: `studio_small_09` (clean white), `studio_small_08` (warm), `studio_small_03` (soft), `photo_studio_loft_hall`.
- Outdoor: `kloppenheim_06_puresky` (overcast), `meadow_2`, `snowy_park_01` (cool daylight), `venice_sunset`.
- Drama: `industrial_sunset_02_puresky` (golden hour), `royal_esplanade` (grand interior), `abandoned_tiled_room`, `moonless_golf`.

Use strength 0.3 to 1.5. Turn the sky with a Mapping node's Z rotation until its brightest part sits where the key should be.

## Light across a whole film

Give the light a small arc, like a character.

- **Start:** one normal light for the ordinary world.
- **Trouble:** raise contrast or lose a source.
- **Lowest point:** the least light, the coldest colour or the smallest pool.
- **Turn:** a new source arrives. Show it arriving.
- **End:** return to the first light with one difference.

Keep one light motif if you can (a lantern, a window, a sign) and change it three times: `light-motif-object`.

## Keeping shots consistent

Write a light card for each scene and paste it into every prompt of that scene:

```
LIGHT: late sun through the left window, hard, 30 degrees above the horizon, warm amber.
SHADOW: cool blue-grey, two stops under the key, soft edge.
SECOND SOURCE: small desk lamp on the right, warm, only on the paper.
BRIGHTEST: her hands. DARKEST: the doorway behind her.
AIR: thin dust in the beam. NEVER: front light, blue moon, second nose shadow.
```

- Fix the side of the key to the room ("from the window wall"), not to the frame, so it stays true when the camera turns round.
- Make the widest shot first. Its light rules the close shots. Close shots may be softer, never from another side.
- Between night shots keep the same blue. Between day shots keep the same sun height.

## Writing light for an AI model

- Name the source, the direction and the quality in plain words. A visible lamp, window or fire is the clearest instruction, because the model draws the lamp and its light together.
- Say what is dark. Models fill shadows unless told not to.
- Put the light before the style words and keep it under about 40 words.
- Do not stack moods ("cinematic, dramatic, epic lighting"). They pull toward the same glossy average.
- For video, say what the light does: "the light does not change", or "at second 3 the lamp goes out".
- Use the first frame to lock the light. Video models follow a lit still better than a sentence.
- For change inside one shot, make the first and last frames and let the model move between them.

## Light for signature shots

When the camera plan names a signature shot (`sig:` in a SHOT line), the light agent's brief lists what that shot needs; the full recipe is `node scripts/camera.mjs --shot <name>`. The common ones:

- **Super-speed, slow motion, glambot, splash:** bright, even, flicker-free light. Slowed flicker shows as pulsing.
- **Orbits, bullet time, oners, fly-throughs:** the camera sees every side, so no stands in frame: light from above, from practicals, or built into the set.
- **Silhouette:** light only the background; nothing on the camera side of the subject. **Chiaroscuro:** one hard side light, little fill.
- **Dolly zoom:** light fixed to the set, never to the camera, so it does not change as the camera moves.
- **Practicals, light sweeps, god rays, lightning:** every one has a source you can point at. Lightning flashes at most 3 a second (qc.mjs refuses more).

## Light numbers for 3D shots

Starting values for Cycles at 30 fps; adjust on the test still. The full table is in `guides/blender.md`, Making it look filmed.
- **Three-point for a hero object:** a warm area key of about 800 W, a cool rim spot at twice the key, fill 10 percent of the key.
- **Glowing things:** a phone screen 1.5 to 2.5; a light table 1.5 to 3 (never more, or it blows out); an old TV screen 3 to 6, used as the key; inner parts in an x-ray 2 to 6; a drawn data line 5 to 10.
- **Haze:** 0.01 for a city, 0.012 for a product set, 0.015 for rails and stacks, 0.02 for a pool of light over a table, panels round a figure, torch beams or a puppet. Thicker greys the frame.
- **Pools, not floods:** a war-room table, a desk or a giant set has one warm pool and everything else falls off.
- **Raking light for texture:** cork, paper and foam dents read only with a low side light.
- **Sweeps:** a strip light moving across a bevel or rim over 40 to 60 frames.
- **Many small lights:** windows from an emissive texture with 30 to 60 percent on, never one lamp each and never all on.
- **Two sides, two temperatures:** in a versus shot, warm key on the left subject and cool on the right.
- **The same light at both scales:** for a scale reveal, a practical inside the model and one steady key outside.

## Free ways to make light

- **Real room:** turn off the ceiling lamp, sit beside a window, hang a black shirt on the far side, put a white sheet or page on the other.
- **Drawn in code:** paint the dark first. Add one multiply layer for shadow, one screen layer for the key, one thin edge, then specks in the beam.
- **Edit:** a soft mask that darkens all but the subject does most of what people call cinematic light. Keep its direction the same as the shot.

## Check before you accept

1. Can you point at the source?
2. Do all shadows agree with it?
3. Squint: is the brightest spot the subject?
4. Is the skin believable?
5. Is there one nose shadow?
6. Do the eyes have light, or are they dark on purpose?
7. Does it match the shot before and after?
8. Cover the words: does the light alone give the feeling you chose?

## Common faults

| Fault | Fix |
|---|---|
| Looks flat | Remove the fill, or move the key to the far side |
| Looks like a filter | Colour only one source, keep the shadow a different colour |
| Head melts into wall | Darken the wall, or add a small hair light |
| Muddy night | Keep one bright accent and a clear shape of sky or window |
| Plastic skin | Smaller source, less fill, texture from the side |
| Everything glows | Keep bloom for one thing |
| Two suns | One direction in the prompt, and write "single light source" |
