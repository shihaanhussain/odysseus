# Studio round 2 (do not commit this file). STUDIO-BRIEF.md still holds.
The functions work. The board fails as a design: it is a form with thumbnails. The owner must see his pictures first. Seen on a real 6-still project of 1080x1920 pictures at 1440x900:
1. Pictures are tiny, letterboxed in a black landscape box. Cards take the picture's own shape; portrait stills at least 260 px wide at 100 %. The picture is at least 75 % of the card.
2. Cards stack in one column with an empty canvas beside them. Lay the tree out left to right: tries of one shot along a row with visible arrows, shots as rows; unrelated stills in a row. First open fits everything in view. Real pan (drag, wheel, touch) and zoom to the pointer, "Fit all" and a small overview map; no inner scrollbar.
3. "My read", "Questions" and "Done" sit in a strip above the board. Put them ON the canvas beside the card they talk about, joined by a line, movable like the sticky notes. Sticky notes look like sticky notes.
4. Titles are file paths. Show a plain name ("Opening A, with text", "Shot 3, try 2"); path only in details. Allow rename in the page (a label, never the file).
5. Six buttons on every card. Show Pick and Reject on the card; the rest appear on hover, focus or tap.
6. References row: show it on the canvas, with an empty state that says how to add one.
7. Flow chart is one long list of 21 boxes. Make it a real chart that fits one screen: the four phases Develop, Plan, Make, Finish as lanes, finished, working, waiting for you and to do clearly different (icon plus word), what the current agent is doing, maker stops marked.
8. Timeline with no shots: let the maker drag stills in from the board to make a rough order (saved by Studio only; never changes the real edit), and size the preview to the picture.
9. Timing empty state: add a "Try it" sample animation made in code so the maker sees phases, speeds and frame stepping at once.
10. Look: dark neutral canvas so pictures glow, one accent, generous space, no green office-form feel. Design it, do not decorate it. Small, calm motion; respect reduced motion.
Make a realistic fixture (3 shots, 3 tries each, one rejected, one picked, notes, agent cards, 2 references, voice and music files), open it in Chrome at 1440x900 and 390x844, LOOK at the screenshots, fix, repeat until it is a board you would pay for. Save final screenshots in tmpfilm/studio-round2/.
Keep every safety rule and test; add tests for the new behaviour. ffmpeg may be missing from your PATH: those harness failures are known, do not chase them. Update STUDIO-REPORT.md. No commit, push, install or paid call. Leave no server running.
