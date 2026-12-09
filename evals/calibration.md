# Calibration: the numbers guide against the maker's own approved films

`guides/numbers.md` collects lines other makers measured. This file checks them against films this maker approved, so a line that would refuse their own approved work is corrected rather than trusted. Measured 2026-12-09 with ffmpeg (EBU R128 loudness and true peak, silence over 0.6 s at -40 dB, scene changes over 0.32) on 11 finished films: Odyssey (final and v5c), Troy 3D v3, the Ed Gein Short (the Remotion template and the 1-minute portrait), Ted Bundy, Japan death row, the log tree reel, a Herk Short, a Herk 30 s promo and the Odysseus Reddit demo. The measuring script is a scratch file; the rows below are what it found.

| Line in numbers.md | What the approved films show | Verdict |
|---|---|---|
| -14 LUFS integrated | The narrated Shorts sit between -13.2 and -15.8 LUFS; two music-only clips sit near -21 | Holds for voiced films |
| True peak at or under -1.5 dBTP | Only 4 of 10 with sound are under -1.5; the delivered files run from -1.7 to -0.2 after AAC encoding. `mix.mjs` itself enforces -1.0 on the mix | **Corrected to -1.0 dBTP**, the line `mix.mjs` already enforces; -1.5 is spare headroom for a file that will be re-encoded again, not a refusal line |
| No silence over 0.6 s | Each film has at most one silence over 0.6 s, the longest 1.14 s (Troy) | Holds as "at most one, under about 1.2 s, and only where the story pauses" |
| 63 to 93 cuts a minute (fast story reel) | The maker's approved Shorts run 4 to 27 picture changes a minute (Odyssey 17 to 27, Ed Gein 14, the Wojak crime Shorts 4 to 16) | Holds only for the dark-story reel format it came from; it is **not** a line for this maker's Shorts. `pace.mjs` measures against the maker's own films |
| No picture under 0.4 s | Scene detection finds 13 to 17 changes under 0.4 s in Odyssey; these are the cel effect cards and glows, not cuts | Not measurable by scene detection on effects-heavy films; `framegate.mjs edl` on the edit list stays the check |
| Last shot no more than 25% of the film | Multi-shot approved films: 1% to 17% | Holds |
| Phone copy under 29 MB | The masters are 5 to 680 MB; the phone copies are not kept | Untested here: the line applies to the phone copy, which none of these folders keep |

## Talking footage: `tighten.mjs` on edited finals

Run on three professionally edited talking-head finals from the Herk kit (a 40 s intro, a 2 min lesson, a vertical Short), where a correct check should find almost nothing. At the borrowed 0.6 s line, the lesson got 7 gap cuts, all natural pauses at the end of a sentence (0.61 to 0.94 s), and the Short got one (0.62 s). **The gap line is now 0.7 s on a vertical film and 1.0 s on a wide one**; with it the lesson keeps only one real restart ("trust trust") and the intro and Short come out clean. Retakes and fillers needed no change: none were invented. Three films is a thin base: re-check after the maker's own first talking-head edit.

What this does not cover: the edit lines (trims), caption timing, safe zones and the loop seam need the project folders, not only the finished file, and are left to the scripts the 3.50 release adds. Two of the eleven films (the 30 s promo and a Herk Short) are single continuous shots, so their cut figures say nothing.

Re-run this after every ten approved films, and when a line here and a line in numbers.md disagree, this file wins for this maker.
