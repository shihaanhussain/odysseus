---
name: Odysseus
description: 5,017 styles, one skill. A printer's swatch fan deck held up in a black room; lime marks the one thing to do.
colors:
  night: "#000000"
  chip-stock: "#f4f1ea"
  chip-ink: "#161616"
  chip-muted: "#5c5850"
  stock-shade: "#d9d4c8"
  go-lime: "#e6ff00"
  go-lime-hover: "#f1ff66"
  lime-ink: "#111111"
  paper: "#ffffff"
  cover-black: "#151515"
  well: "#101010"
  seam: "#2a2a2a"
  hairline: "#1c1c1c"
  reading-text: "#d6d6d6"
  soft-text: "#cfcfcf"
  body-grey: "#bdbdbd"
  quiet-text: "#a6a6a6"
typography:
  display:
    fontFamily: "Familjen Grotesk, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "clamp(40px, 5vw, 80px)"
    fontWeight: 500
    lineHeight: 1.02
    letterSpacing: "-0.03em"
  headline:
    fontFamily: "Familjen Grotesk, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "clamp(32px, 3.6vw, 56px)"
    fontWeight: 500
    lineHeight: 1.05
    letterSpacing: "-0.025em"
  chip-display:
    fontFamily: "Familjen Grotesk, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "clamp(26px, 2.4vw, 36px)"
    fontWeight: 500
    lineHeight: 1.1
    letterSpacing: "-0.02em"
  title:
    fontFamily: "Familjen Grotesk, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "24px"
    fontWeight: 500
    lineHeight: 1.15
    letterSpacing: "-0.01em"
  lede:
    fontFamily: "Familjen Grotesk, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "clamp(17px, 1.3vw, 19px)"
    fontWeight: 400
    lineHeight: 1.55
  body:
    fontFamily: "Familjen Grotesk, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Familjen Grotesk, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.4
  chip-code:
    fontFamily: "Familjen Grotesk, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "13px"
    fontWeight: 600
    letterSpacing: "0.02em"
    fontFeature: "\"tnum\" 1"
  button:
    fontFamily: "Familjen Grotesk, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "16px"
    fontWeight: 600
  command:
    fontFamily: "ui-monospace, Cascadia Mono, Consolas, monospace"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.5
rounded:
  thumb: "8px"
  button: "10px"
  card: "14px"
  field: "16px"
  pill: "999px"
spacing:
  page-pad: "clamp(20px, 3.9vw, 56px)"
  reel-gap: "12px"
  stack: "22px"
  section-films: "clamp(64px, 8vw, 120px)"
  section-road: "clamp(80px, 10vw, 150px)"
  section-close: "clamp(100px, 12vw, 180px)"
  nav-height: "60px"
components:
  button-copy:
    backgroundColor: "{colors.go-lime}"
    textColor: "{colors.lime-ink}"
    typography: "{typography.button}"
    rounded: "{rounded.button}"
    padding: "0 20px"
    height: "48px"
  button-copy-hover:
    backgroundColor: "{colors.go-lime-hover}"
  nav-install:
    backgroundColor: "{colors.go-lime}"
    textColor: "{colors.lime-ink}"
    rounded: "{rounded.pill}"
    padding: "0 18px"
    height: "40px"
  install-field:
    backgroundColor: "{colors.well}"
    textColor: "#eaeaea"
    typography: "{typography.command}"
    rounded: "{rounded.field}"
    padding: "8px"
  chip:
    backgroundColor: "{colors.chip-stock}"
    textColor: "{colors.chip-ink}"
    rounded: "{rounded.card}"
  reel-chip:
    backgroundColor: "{colors.chip-stock}"
    textColor: "{colors.chip-ink}"
    rounded: "{rounded.button}"
  cover-chip:
    backgroundColor: "{colors.cover-black}"
    textColor: "{colors.paper}"
  button-play:
    backgroundColor: "transparent"
    textColor: "{colors.paper}"
    rounded: "{rounded.pill}"
    padding: "0 16px"
    height: "40px"
---

# Design System: Odysseus

Scope: this system is what the home page ships (`site/src/pages/index.astro`, its `Nav`, `Footer`, `Base` layout and `src/scripts/page.js`, built to `docs/index.html`). The gallery, list, style and guide pages are still built by `tools/build.mjs` from `tokens.css` and `tools/site.css` in the older look. They are a known boundary, not part of this world, until they are rebuilt.

## Overview

**Creative North Star: "The Fan Deck"**

The library is a printer's swatch fan deck held up in a black room. Every style is one identical chip of warm off-white stock: a real library picture on top, a printed label band underneath (ODY number, name, section). The chips pivot on one rivet at the lower left and open on springs. You drag to fan them and pick one to pull it out. Because every chip is the same size, the thickness of the deck is the count. The cover chip is black and carries the number.

Everything else is quiet. The page is pure black, type is Familjen Grotesk at medium weight, and greys carry the reading text. Colour comes from the pictures and films, never from the interface. The one exception is lime, which sits only on the install action. Films float in the black with no frame, so the letterbox melts into the page. The install command is the only monospace on the page.

**Key Characteristics:**
- Pure black ground (#000) from nav to footer, with hairline seams instead of panels.
- Warm chip stock (#f4f1ea) with near-black ink (#161616) is the only light surface, and it always holds real work: a library picture, a film poster, or the one sentence a maker says.
- Lime (#e6ff00) appears only on Install and Copy.
- One typeface at weight 500 for every heading; tabular figures on every ODY number.
- Spring physics with weight and settle on the deck; everything else barely moves.

## Colors

A black room with one warm paper stock, a ladder of greys for text, and a single lime signal.

### Primary
- **Go Lime** (#e6ff00): fills the Copy button in both install fields and the Install pill in the nav. It is also the focus ring on chips and nav links. Lime Ink (#111111) is the text on it, and Go Lime Hover (#f1ff66) is its hover.

### Neutral
- **Night** (#000000): the page, the nav bar and the film stage. The video element's own background is Night too, so letterbox bars vanish.
- **Chip Stock** (#f4f1ea): every chip surface (deck chips, reel chips, the road's sentence card and its mini chip) and the rivet's face.
- **Chip Ink** (#161616): text printed on chip stock.
- **Chip Muted** (#5c5850): the section line on a chip's band and the "· pulled" suffix.
- **Stock Shade** (#d9d4c8): the second line of the H1, a dimmed echo of chip stock on black.
- **Paper** (#ffffff): headings, links and the play pill on black.
- **Cover Black** (#151515): the cover chip and the rivet's ring.
- **Well** (#101010): the install command field.
- **Seam** (#2a2a2a): the install field border and the cover chip border. **Hairline** (#1c1c1c): the nav and footer rules. The readout's top rule (#222) sits between the two.
- **Reading Text** (#d6d6d6): the lede and the closing line. **Soft Text** (#cfcfcf): nav links, the pulled chip's look line and the now-playing line. **Body Grey** (#bdbdbd): section notes. **Quiet Text** (#a6a6a6): helper lines, step labels, footer headings and the credit line.

### Named Rules
**The One Signal Rule.** Lime means "install this". It is used only on the Install pill, the Copy buttons and focus rings. It never fills a surface, a heading or a chip.

**The Stock Is for Work Rule.** Chip Stock appears only on a surface that carries the work: a style picture, a film poster, or the maker's own sentence. It is never used as a generic card or panel.

## Typography

**Display Font:** Familjen Grotesk (with system-ui, -apple-system, Segoe UI, sans-serif)
**Body Font:** Familjen Grotesk
**Mono Font:** ui-monospace, Cascadia Mono, Consolas, monospace (install command only)

**Character:** One grotesk with tight negative tracking at medium weight. It reads like the label on a swatch rather than a headline on a landing page.

### Hierarchy
- **Display** (500, clamp(40px, 5vw, 80px), 1.02, -0.03em): the hero H1 only, in two stacked lines with the second in Stock Shade.
- **Headline** (500, clamp(32px, 3.6vw, 56px), 1.05, -0.025em): section headings (films, road, close).
- **Chip Display** (500, clamp(26px, 2.4vw, 36px), 1.1): the sentence printed on a chip in the road section.
- **Title** (500, 22–24px, 1.15, -0.01em): the pulled chip's name and the now-playing film title.
- **Lede** (400, clamp(17px, 1.3vw, 19px), 1.55, max 52ch): the hero subcopy.
- **Body** (400, 15–16px, 1.5): section notes, readout links, the road note (max 70ch).
- **Label** (400, 13–14px): helper lines, step labels, footer headings, the credit line.
- **Chip Code** (600, tabular figures, 0.02em): the ODY number on every chip band. It scales with chip width and is never smaller than 9px.
- **Command** (400, 14px/1.5, monospace): the install command, with `user-select: all`.

### Named Rules
**The Medium Voice Rule.** Every heading is weight 500. Weight 600 is kept for ODY codes and lime buttons only.

**The Tabular Number Rule.** Any ODY number or count uses tabular figures, so codes line up down the deck and the reel.

**The One Mono Rule.** Monospace is the install command and nothing else.

## Layout

- **Page frame:** sections are capped at 1600px (footer 1480px) and centred, with side padding of clamp(20px, 3.9vw, 56px). The closing install section narrows to 900px and is centred.
- **Hero:** a two-column grid (1.25fr / 1fr) that fills the first viewport (100svh minus the 60px nav). The deck is on the left and the H1, lede, install field and pulled-chip readout are on the right. The deck is a container-query box: chip length is `min(64svh, 580px, 76cqi)` and chip width is 16% of its length.
- **Films:** the player sits in a two-column stage (fluid / 280px now-playing column) at `min(76svh, 760px)` tall. Below it the reel is an auto-fill grid of chips (min 150px, 12px gap).
- **Road:** three steps in a row (sentence card, arrow, picked look, arrow, tall film), each 9:13 or 9:16 and at most 300px wide.
- **Rhythm:** sections open with generous top space that grows down the page (films 64–120px, road 80–150px, close 100–180px). Inside a block the stack gap is 16–22px.
- **Breakpoints:** at 980px the hero and stage go to one column. At 760px the road stacks vertically with its arrows rotated, the install field stacks with a full-width Copy, the reel becomes one horizontal scroll-snap strip (each chip 44% wide), and the nav links drop to a second scrolling row. The footer map drops to two columns at 900px.

## Elevation & Depth

The room is flat black, and depth belongs to the chips alone. A resting chip carries only a 1px printed-edge shadow so overlapping chips read as stacked stock. The pulled chip lifts with one deep, soft drop shadow. Nothing else on the page has a shadow. Fields and the stage are separated by a darker fill or a seam.

### Shadow Vocabulary
- **Stock edge** (`box-shadow: 0 1px 0 rgba(0,0,0,0.25), -1px 0 0 rgba(0,0,0,0.18)`): every resting deck chip.
- **Pulled lift** (`box-shadow: 0 30px 60px rgba(0,0,0,0.55)`): the selected chip only.
- **Rivet ring** (`box-shadow: 0 0 0 1px #3a3a3a`): the outer edge of the rivet.

### Named Rules
**The Only Chips Lift Rule.** Shadows exist only on deck chips. Fields, the stage, nav and footer stay flat.

## Shapes

Corners are soft and proportional. A deck chip's radius is 14% of its width, so it scales with the deck. Fixed chips use 14px (road cards) or 10px (reel chips and buttons). The install field is 16px, readout thumbnails 8px, and the nav Install and play buttons are full pills (999px). The rivet is a circle. A resting deck chip is clipped just below its rivet, so only the fanned blade shows. Hairline seams, not boxes, divide the page.

## Components

### Buttons
- **Copy (primary):** Go Lime fill, Lime Ink text, 600 16px, 10px corners, at least 48px tall and 92px wide. It sits inside the install field. Hover goes to Go Lime Hover. Focus is a 2px white outline offset 3px. On click the label swaps to "Copied" for 1.8s.
- **Install (nav):** a Go Lime pill, 40px tall, 600 15px. It is the nav's only colour.
- **Play its film (ghost):** a transparent pill with a 1px #444 border and white 500 15px text with a small inline play triangle. Hover turns the border white.

### Install Field
- **Style:** a Well fill with a 1px Seam border, 16px corners and 8px inner padding. The monospace command wraps anywhere and is fully selectable. The Copy button sits on the right, and below 760px it stacks full-width underneath.

### Chips
- **Deck chip:** Chip Stock, a picture over the top 56%, then the label band (Chip Code, name 500, section in Chip Muted). The left edge carries a vertical label strip (rgba(8,8,8,0.62) behind white tabular text, running outward from the rivet) so the number and name read while fanned. The pulled chip adds "· pulled" to its code and takes the Pulled lift.
- **Cover chip:** Cover Black with a Seam border. It shows the count large ("5,017"), "styles" under it, and the range running vertically. It links to the gallery and always sits on top.
- **Reel chip:** Chip Stock, a 16:9 poster, then the band (code 11px, title 14px, style name 12px). Hover lifts it 4px over 0.35s on the ease-out curve. The playing chip gets a 2px white outline. Focus is a 3px lime outline.
- **Road chips:** the sentence card (Chip Stock, Chip Display type, centred) and the mini chip (picture over 72%, band below). Both are 9:13 and 14px rounded.

### Navigation
- **Style:** sticky, 60px, Night background, Hairline bottom rule. The left side has the mark and "Odysseus" (500 18px), centred links in Soft Text 15px (hover white), and the lime Install pill on the right. Focus is a 2px lime outline. On mobile the links move to a second, horizontally scrolling 44px row.

### Fan Deck (signature)
Up to about 44 chips, plus the cover, pivot from one rivet at the lower left through about 80 degrees. On load each chip springs open from -3 degrees with a 14ms stagger (angle spring stiffness 170, damping 15). Picking a chip slides it out along its own length by 16% (pull spring stiffness 320, damping 26), and hovering with a mouse nudges a chip out by 5%. Dragging sideways or upward scales the fan from 0.3 to 1.1 of its full spread, and it stays where you leave it. Arrow keys, Home and End pull chips as a listbox. The readout beside the deck follows the pulled chip (picture, name, code, section, look, links). With reduced motion the deck snaps to its end state.

### Film Stage (signature)
The player floats in the black with no frame: the video is `object-fit: contain` on Night, so letterboxing disappears. The now-playing column names the film, its style and a link to that style. Picking a reel chip loads and plays it with sound.

## Do's and Don'ts

### Do:
- **Do** put a real library picture or film poster on every chip. The chips are the product.
- **Do** keep every chip in the deck the same size so the deck's thickness reads as the count.
- **Do** label every chip with its ODY number in tabular figures, its name and its section.
- **Do** keep lime to Install, Copy and focus rings.
- **Do** let films sit directly on Night with no border or panel.
- **Do** honour reduced motion by snapping springs to their end state and scrolling without smoothing.

### Don't:
- **Don't** put Chip Stock on a surface that holds no work.
- **Don't** set headings bolder than 500.
- **Don't** use monospace for anything but the install command.
- **Don't** add shadows to anything but deck chips.
- **Don't** place a small label or kicker above a heading. The headings on this page stand alone.
