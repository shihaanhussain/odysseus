# OpenScreen: screen recordings that look like polished demos

**Use it for** product demos, tutorials, app walkthroughs and "how I made this" clips recorded from a real screen: auto zoom that follows the cursor, smooth cursor, click effects, a webcam bubble, a wallpaper behind the window, captions made on the computer. **Not for** fictional apps drawn in code (`fictional-app-demo` is drawn, not recorded).

**Licence and install.** Free and open source (MIT) for personal and commercial use, no watermark: https://github.com/getopenscreen/openscreen. Windows, macOS and Linux. It is young and changing; its project format and command line may change between versions.

**How Claude drives it.** A command line runs it without windows: `openscreen record --duration 20 --project demo.openscreen --json`, then edit the project file (zooms, trims, notes on screen) and `openscreen export demo.openscreen -o demo.mp4 --json`. It also has a demo skill (`npx skills add getopenscreen/openscreen --skill openscreen-demo`) and a chat editor inside the app. Recording the maker's screen records whatever is on it: say so, and ask before the first recording.

## Method

1. **Clean the screen first:** close other windows, hide notifications, use made-up data. Nothing private in frame.
2. **Plan the clicks** against the script: one action per line of the voice.
3. **Record, then zoom with intent:** keep zooms on the one thing the voice names; delete the automatic ones that wander.
4. **Export at the film's shape** (9:16 for Shorts) and lay it into the edit, or post it as it is.

## Pitfalls

Zooms on every click (seasick); a cursor racing across the screen (slow down and use its smoothing); passwords, email addresses or other people's names in the recording; a busy desktop behind the window.

## Styles it makes best

`screencast`, `screen-zoom-edit`, `saas-product-demo`, `tutorial-or-worked-example`, `desktop-documentary`.
