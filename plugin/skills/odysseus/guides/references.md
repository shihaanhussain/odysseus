# References guide

A described look comes out generic; a shown look comes out right. When a maker says "I want this exact look" and gives a picture, a prompt written from every detail of that picture (medium, marks, the real colours, the light, what it leaves out) gets far closer than any style name. The same holds for every department: a voice they love, a track, a thumbnail they would click, a video whose pace they want. So every stage asks for references, and every agent works from them.

## When to ask

- **At the intake,** in the same message as the other questions: "Send as many references as you like, for any part: pictures or videos of the look, thumbnails you would click, a story or video you love, voices, music, sound effects." More is better: three pictures of one look pin it down far better than one.
- **At each stage,** the agent asks only for what that stage needs and only if none were given, inside the stage's one message of questions (never an extra pop-up). The maker can always say "none, you decide": then the stage goes on from the library and the brain.
- **Whenever a result misses,** ask for a reference before trying again: "Show me one picture that is closer." One reference beats three rewrites.

## What to ask for, stage by stage

| Stage | Ask for |
|---|---|
| purpose, idea | videos they wish they had made; channels they watch; ideas they keep coming back to |
| research | sources they trust; a video that explains this well |
| script | a script, a video or a speaker whose telling they love; their own notes or voice memo (raw.md) |
| board, camera | frames, shots or camera moves they love; a film or video to borrow framing from |
| look, make | pictures or stills of the exact look; as many as they have; one picture they do not want |
| light | stills with the light they want (time of day, mood) |
| crew, locations | people, faces or places like the ones they picture |
| edit | a video with the pace and cuts they want |
| sound | a voice they love, a track or a playlist for the mood, sound effects or a video whose sound they like |
| finish | a grade, a caption style, an end card they like |
| package | thumbnails and titles they would click, from their niche |
| publish, promote | posts, descriptions or channels whose way of posting they like |
| measure, money | channels whose numbers or income model they want |

## Keep them

```sh
node scripts/refs.mjs add <project> ref.jpg --for look --note "the grain and the green shadows"
node scripts/refs.mjs add <project> https://youtu.be/... --for edit --note "cuts on every beat"
node scripts/refs.mjs list <project> --for look
```

Files are copied into `refs/<stage>/`, links are listed; the note says what the maker loves about it, which matters more than the file. Each agent's brief lists the references for its stage.

## Match a picture

```sh
node scripts/refs.mjs match ref.jpg
```

It reads the real colours (biggest areas first, as hex), the key, contrast, saturation and warmth, then prints the sheet to fill from the picture: medium, marks and edges, palette, light, camera, composition, shapes and people, surface, and what is not there. Fill every line in exact words before writing the prompt; each thing the picture avoids becomes a NEGATIVE. Then:

1. Write the prompt from the sheet (`find.mjs --prompt` for the closest library style is a good frame; replace its lines with what the reference shows).
2. If the image tool takes reference pictures, give it the reference too, as a style reference only.
3. Make one and put it beside the reference, seen from the same angle. Score ten parts **Match**, **Close** or **Miss**: framing and angle, shapes and proportions, medium and marks, surface detail, palette, values (how dark the darks are), light direction, atmosphere, finish (grain, grade), and what the picture leaves out. It passes at 8 of 10 Match or Close. Give each Miss one fix and change only those. After three rounds, stop and show the maker the sheet with the gaps that remain, named honestly, rather than going round again.
4. Save the prompt that matched with the project (and `brain.mjs note loved`), so the next video starts there.

Several references of one look: fill the sheet for each and keep what they share; that is the look. Mixed references: ask which one wins.

## Match a sound

- **A voice:** describe it (age, pitch, pace, warmth, accent, energy, how close to the mic) and pick the nearest voice from the voice tool. Never clone a real person's voice without their written consent.
- **Music:** write down tempo (`beats.mjs` on the track), instruments, mood and where it builds, and brief a track from that. A reference track is a brief, not a track to use: use it only with a licence.
- **Sound effects:** list what each sound is made of (dry or roomy, close or far, real or cartoon) and find or make sounds to that list.

## Rules

- Borrow the look, the pace or the feel; never the characters, logos, exact scenes, footage or music (`guides/rights.md`).
- The maker's note on a reference outranks the agent's reading of it.
- A reference that clashes with the style or the brief is asked about, not quietly dropped.
