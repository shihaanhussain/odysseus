# Rig and path checks

Measured checks for a coded or rigged shot, run before the full render. `pathcheck.mjs` and `motioncheck.mjs` still judge the finished picture. These judge the contacts, the camera path, the head, a character swap, the hardest-shot brief, and an optional comedy shape.

```sh
node scripts/rigcheck.mjs feet contacts.json
node scripts/rigcheck.mjs camera path.json
node scripts/rigcheck.mjs head heads.json
node scripts/rigcheck.mjs swap a.json b.json
node scripts/rigcheck.mjs brief brief.json
node scripts/rigcheck.mjs story story.md
node scripts/rigcheck.mjs test
```

When a fault shows up that no check covers, first build the measurement, then fix, then measure again.

## Feet

A planted foot stays on its spot. Slip is under 2 px on screen, even while the camera moves. Measure from the rig contacts (heel and toe), not from a glance at the sheet. A sliding knee that looks planted is this fault.

`contacts.json` is a list of `{ frame, actor, side, plant, heel: [x, y], toe: [x, y], planted }`. Consecutive frames of the same plant must stay within 2 px of the first contact.

## Camera path

Refuse an isolated jerk or rotation spike on the camera path **before** rendering. Isolated jerk under 5 % of the shot's peak jerk; isolated rotation under 0.1 degree. A smooth ease is fine. A one-frame hitch is not.

`path.json` holds `{ fps, frames: [{ eye: [x,y,z], look: [x,y,z] }] }` (or `shots` with the same frames). Sample every frame of the planned move.

## Head

Measure head **width against height**, never two widths. A stretched face can grow both widths and still pass a two-width test. Give `{ name, width, height, band: [lo, hi] }`. A check that only compares two widths is refused.

## Character swap

Same scene, same rig, same camera, same light, new character. The feet must land on the same spots: the same contact keys, under 2 px apart. Check the feet first, then the head ratio.

## Camera brief for the hardest shot

Before building the rest, write the hardest shot (fast, long, or many cues):

1. Where the camera **starts**.
2. What it **follows**.
3. Where it is on each **key word**, with the word time.
4. The **end** frame.
5. One **visible test** for success.

`brief.json` needs `start`, `follow`, `keys` (`word`, `t`, `where`), `end` and `test`. Then one draft of that shot only.

## Eight-beat comedy (optional)

An optional script shape, not a replacement for the other story methods:

1. A crazy action that is secretly smart.
2. "You see," and the stakes.
3. A doubter with a joke line.
4. A rival who looks smarter.
5. Escalation.
6. The disaster, on screen.
7. "Wait, what?" and the real mechanism, with an everyday object.
8. A last line that calls back.

`rigcheck.mjs story` looks for those beats. Use it only when this shape was chosen.

## What we did not take

No rim-light brightness rule (our inked faces stay unlit; a pale rim is forbidden). No bean cast. No second skill beside Odysseus. No voice-key step. Comparing a render from another engine waits for the maker's yes.
