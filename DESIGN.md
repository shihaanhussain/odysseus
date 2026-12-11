---
name: Odysseus
description: 5,100 styles, one skill. A ship's log of a voyage through every art style: wine-dark sea, parchment, bronze and ink; one small ship repainted at every port.
colors:
  sea: "#120d12"
  sea-surface: "#1c1419"
  sea-raised: "#241a20"
  ink-light: "#f2e8d6"
  ink-light-soft: "#bdae98"
  reading-on-sea: "#e4d8c4"
  bronze: "#d98b3a"
  bronze-hover: "#e9a05a"
  bronze-ink: "#160f0a"
  bronze-deep: "#8a4f1c"
  sail-gold: "#f6d9a8"
  log-gold: "#e9b27a"
  parchment: "#ece0c8"
  parchment-shade: "#e2d3b4"
  parchment-ink: "#22180f"
  parchment-soft: "#5c4a37"
  hairline: "rgba(242,232,214,0.12)"
typography:
  display:
    fontFamily: "IM Fell English, Georgia, serif"
    fontSize: "clamp(44px, 6.4vw, 104px)"
    fontWeight: 400
    lineHeight: 0.98
    letterSpacing: "-0.01em"
  display-italic:
    fontFamily: "IM Fell English, Georgia, serif"
    fontStyle: "italic"
    fontSize: "clamp(44px, 6.4vw, 104px)"
    fontWeight: 400
    lineHeight: 0.98
  headline:
    fontFamily: "IM Fell English, Georgia, serif"
    fontSize: "clamp(30px, 2.8vw, 42px)"
    fontWeight: 400
    lineHeight: 1.1
  title:
    fontFamily: "IM Fell English, Georgia, serif"
    fontSize: "20px"
    fontWeight: 400
    lineHeight: 1.15
  lede:
    fontFamily: "Alegreya Sans, system-ui, sans-serif"
    fontSize: "clamp(16px, 1.25vw, 19px)"
    fontWeight: 400
    lineHeight: 1.55
  body:
    fontFamily: "Alegreya Sans, system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 400
    lineHeight: 1.6
  label:
    fontFamily: "Alegreya Sans, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 500
    letterSpacing: "0.04em"
  button:
    fontFamily: "Alegreya Sans, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 600
  command:
    fontFamily: "ui-monospace, Cascadia Mono, Consolas, monospace"
    fontSize: "13.5px"
    fontWeight: 400
    lineHeight: 1.5
rounded:
  button: "3px"
  card: "3px"
  picture: "2px"
spacing:
  edge: "10px"
  pad: "clamp(20px, 3.9vw, 56px)"
  margin-route: "clamp(0px, 7vw, 112px)"
  nav: "64px"
components:
  button-main: { background: bronze, color: bronze-ink, radius: 3px }
  button-plain: { background: transparent, border: hairline, radius: 3px }
  header-plate: { image: "one of 24 voyage paintings in docs/voyage/s/", scrim: "dark from the left and from the bottom" }
  log-page: { background: parchment, color: parchment-ink }
  card: { background: sea-surface, border: hairline, radius: 3px }
---

# Design System: Odysseus

## Overview

The site is a voyage. Odysseus's black-hulled ship under a terracotta sail crosses a storm sea, and every art style in the library is a port. The home page is the voyage itself (built with scroll-craft, words in `site/src/content/home.ts`); every other page, from the gallery to each of the 5,100 style pages, is a page of the ship's log: a painted header from the voyage, then the reading on parchment.

The look is inked and weathered: thick oil paint, hand-inked line, paper grain, bronze fittings, night sea. Nothing glossy, no neon, no glass.

## Colors

### Primary

- **Bronze** `#d98b3a` is the one accent and marks the one thing to do on a screen (Install, Take the skill, Copy prompt). Text on bronze is `#160f0a`.
- **Sail gold** `#f6d9a8` is for the italic second line of a display heading and for hover on the wordmark.

### Neutral

- **Sea** `#120d12` is the page. Raised surfaces are `#1c1419` and `#241a20`.
- **Light ink** `#f2e8d6` is text on the sea; soft text is `#bdae98`.
- **Parchment** `#ece0c8` is the log page (guides, the skill page, a style page's prompts), with dark ink `#22180f`, soft ink `#5c4a37` and code and fields on `#e2d3b4`. Links on parchment are deep bronze `#8a4f1c`.

### Named Rules

- One bronze action per screen.
- Text over a painting always has a scrim behind it, only where the text sits. No full-frame dark overlays.
- No gradient text, no glow, no neon.

## Typography

IM Fell English (an engraved, old-style face) for every heading, Alegreya Sans (a humanist sans) for reading, a system monospace for commands.

### Hierarchy

Display (home hero, landfall) 44 to 104 px, line height under 1. Page headings 44 to 80 px. Section headings 30 to 42 px. Card titles 20 px in IM Fell. Body 17 px Alegreya Sans at 1.6.

### Named Rules

- Headings are never bold; IM Fell carries weight on its own.
- Italic IM Fell is for one phrase at a time, never a paragraph.

## Layout

The home page is six acts: set sail (a layered painted hero), the flat sea (a hard cut to parchment), the repainting (one scene through 24 styles, the largest act), the crew (a sideways rail), the films, landfall. A dotted sea-chart route runs down the left margin with a ship marker; on other pages the nav is a plain top line with the Odysseus wordmark.

Every other page: a full-width painted header (min 54vh), words lower left; then the content. Reading content is a centred parchment column about 760 px wide.

## Elevation & Depth

Depth comes from painted layers and parallax on the home page, and from paper on the sea everywhere else.

### Shadow Vocabulary

- Parchment and cards: a long soft drop, `0 30px 60px -30px rgba(0,0,0,.7)`.
- Crew cards: a printed offset, `6px 8px 0 rgba(34,24,15,.08)`.
- Buttons: `0 6px 18px rgba(0,0,0,.3)`.

### Named Rules

- Shadows always have an offset and a blur; never a zero-offset coloured halo.

## Shapes

Nearly square: 3 px on buttons and cards, 2 px on pictures. No pills.

## Components

### Buttons

Main: bronze fill, dark ink, 3 px corners. Plain: transparent with a hairline that turns bronze on hover. On parchment, plain buttons use dark ink.

### Header Plate

One of the 24 voyage paintings in `docs/voyage/s/`, chosen from the page title so a page always gets the same one, under a scrim from the left and the bottom (`.head.plate-<name>` in `tools/site.css`).

### Log Page

Parchment panel with a faint light at the top right and a darker corner at the bottom left; all reading, prompts and fields on it switch to dark ink.

### Navigation

Home: the margin route with port names, the links and Take the skill at the top right. Other pages: a top line with the italic Odysseus wordmark, the links and a bronze Install.

### The Repainting (signature)

On the home page the same ship between two cliffs is repainted through 24 real styles from the library as you scroll; each new style wipes in behind a wavy brush edge and is named like a log entry linking to its prompt.

### Landfall (signature)

The last scene arrives dark; as you scroll the sun breaks through over the harbour, and the install command waits in the light. The footer of every other page is the same harbour painting.

## Do's and Don'ts

### Do:

- Use the voyage paintings, the parchment and real HTML text.
- Keep one bronze action per screen.
- Vary where text sits from section to section.

### Don't:

- Use blue gradients, neon yellow, glass pills or a grotesque sans.
- Put text inside a generated picture.
- Add scroll cues, section counters or an eyebrow over every heading.
- Use em dashes in visible copy.
