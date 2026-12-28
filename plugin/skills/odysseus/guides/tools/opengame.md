# OpenGame: small open games to learn from, and a studio that makes more

**Use it for** a playable ad, a small web game beside a film, or a working example of a game type before designing your own. **Not for** the heart of a big game: the ones played here are short and simple.

**Licence and install.** Apache-2.0: https://github.com/nexu-io/opengame. Its page shows 25 games; the folder holds 475. Stay with the 25: some of the rest carry the names of well-known games. Check each template's own art before using it. The big pictures are in Git LFS: clone without them, then fetch only the ones wanted. The full studio needs its own install and a coding agent; the templates do not.

**How it is driven.** Each game is a folder in `templates/games/` with one `index.html`. Serve the folder and open it. The rules sit in `logic.js`, apart from the drawing, so they can be tested with no browser.

## Method

1. **Play three of the same type** and write down what makes each fun and what is thin.
2. **Take the structure, not the look:** rules in one file, drawing in another, the feel numbers (speed, jump, shake, freeze) in one settings block.
3. **Check it is fair** with three pretend players: `guides/game.md`, "Three players, one fair game".
4. **Give hits three sizes.** Small, medium and heavy, each with its own shake, freeze, particles and sound, so a tap never feels like a crash. Freeze only the two who touched, and keep the buttons pressed during the freeze.
5. **Look at the busiest moment on a phone** (390 x 844), never only the opening screen.
6. **Draw it again in the maker's own look** before anyone sees it.

**Tried 2026-12-23:** four games played with the internet blocked, no errors, about 56 frames a second. Of ten looked through, one uses three.js and nine draw flat pictures. "A 3D game from one prompt" was not tested.
