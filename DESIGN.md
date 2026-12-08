---
name: Odysseus
description: 5,001 styles, one skill. A black studio where the pictures and films are lit up and lime marks the next move.
colors:
  night: "#000000"
  paper: "#ffffff"
  go-lime: "#e6ff00"
  go-lime-hover: "#f1ff66"
  lime-ink: "#111111"
  signal-blue: "#1f5cff"
  shelf: "#0e0e0e"
  shelf-raised: "#161616"
  seam: "#262626"
  seam-strong: "#333333"
  quiet-text: "#a6a6a6"
  reading-text: "#dcdcdc"
  marquee-grey: "#c9c9c9"
typography:
  display:
    fontFamily: "Familjen Grotesk, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "clamp(40px, 4.4vw, 64px)"
    fontWeight: 500
    lineHeight: 1.04
    letterSpacing: "-0.02em"
  headline:
    fontFamily: "Familjen Grotesk, system-ui, sans-serif"
    fontSize: "clamp(26px, 2.4vw, 34px)"
    fontWeight: 500
    lineHeight: 1.1
    letterSpacing: "-0.02em"
  marquee:
    fontFamily: "Familjen Grotesk, system-ui, sans-serif"
    fontSize: "clamp(72px, 9vw, 132px)"
    fontWeight: 500
    lineHeight: 1
    letterSpacing: "-0.03em"
  title:
    fontFamily: "Familjen Grotesk, system-ui, sans-serif"
    fontSize: "20px"
    fontWeight: 500
    lineHeight: 1.2
    letterSpacing: "-0.01em"
  body:
    fontFamily: "Familjen Grotesk, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.55
  reading:
    fontFamily: "Familjen Grotesk, system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 400
    lineHeight: 1.65
  label:
    fontFamily: "Familjen Grotesk, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 500
    lineHeight: 1.3
rounded:
  field: "12px"
  card: "16px"
  panel: "20px"
  pill: "999px"
  nav: "14px"
spacing:
  edge: "10px"
  pad: "clamp(20px, 3.9vw, 56px)"
  gap-sm: "8px"
  gap-md: "16px"
  section: "56px"
components:
  button-primary:
    backgroundColor: "{colors.go-lime}"
    textColor: "{colors.lime-ink}"
    rounded: "{rounded.pill}"
    padding: "0 18px"
    height: "44px"
  button-primary-hover:
    backgroundColor: "{colors.go-lime-hover}"
    textColor: "{colors.lime-ink}"
  button-secondary:
    backgroundColor: "{colors.shelf}"
    textColor: "{colors.paper}"
    rounded: "{rounded.pill}"
    padding: "0 18px"
    height: "44px"
  button-quiet:
    textColor: "{colors.quiet-text}"
    rounded: "{rounded.pill}"
    padding: "0 18px"
    height: "44px"
  chip:
    textColor: "{colors.paper}"
    rounded: "{rounded.pill}"
    padding: "0 14px"
    height: "38px"
    typography: "{typography.label}"
  chip-selected:
    backgroundColor: "{colors.go-lime}"
    textColor: "{colors.lime-ink}"
  input:
    backgroundColor: "{colors.shelf}"
    textColor: "{colors.paper}"
    rounded: "{rounded.field}"
    padding: "0 14px"
    height: "46px"
  style-card:
    backgroundColor: "{colors.shelf}"
    textColor: "{colors.paper}"
    rounded: "{rounded.card}"
  head-card:
    rounded: "{rounded.panel}"
    padding: "{spacing.pad}"
  nav:
    rounded: "{rounded.nav}"
    height: "44px"
    textColor: "{colors.paper}"
---

# Design System: Odysseus

## Overview

**Creative North Star: "The Night Studio"**

Odysseus is a black room where the work is lit up. Pictures and films glow on pure black, and the interface around them stays dark, quiet and rounded so they carry the colour. One signal, Go Lime, marks the next thing to do: install, copy the prompt, open the guide. Everything else is white type, grey seams and soft dark shelves.

The voice is big and plain. Headings are large, medium-weight Familjen Grotesk with tight tracking; body text is short and direct. The home page is the loudest room (sky, steel and deep-blue gradient cards, huge sliding words, shapes that fall and can be dragged). The working pages (gallery, lists, guides, 5,001 style pages) borrow its frame and colours but keep the reading calm. Motion is one moment per page: a heading that sharpens in from a blur, a hover lift, an arrow nudge. Nothing decorates for its own sake.

The same frame is on every page: the floating glass pill nav at the top and the site-map footer, ending in the name cut off by the bottom of the page. A visitor should never be able to tell which pages were built in Astro and which were generated.

**Key Characteristics:**
- Pure black ground; the pictures and films are the colour.
- One action colour, Go Lime, and nothing else competes with it.
- Fully rounded pills and big rounded cards; no sharp corners anywhere.
- Huge medium-weight grotesk headings with tight tracking.
- Gradient head cards (sky, steel, deep blue, lime glow) as the only large colour fields.
- One authored motion per page, always off for reduced motion.

## Colors

A black and white system with one electric accent; colour comes from the work, the gradient head cards and the lime signal.

### Primary
- **Go Lime** (#e6ff00): the next move. Install buttons, Copy prompt, the main action on a screen, a selected filter chip, the footer's Install pill. It also marks an action's states: the focus ring, link underlines, the text selection and the cursor. Hover lightens to the softer lime (#f1ff66). Text on it is always near-black Lime Ink (#111111).

### Secondary
- **Signal Blue** (#1f5cff): the one other solid colour, used for small home-page accents such as the footer's "© 2026" pill. Never a button.

### Neutral
- **Night** (#000000): every page background, the nav's ground and the body of the footer.
- **Paper** (#ffffff): headings, body text on black, primary links.
- **Shelf** (#0e0e0e) and **Raised Shelf** (#161616): cards, code, fields, picture placeholders. The only lift from black.
- **Seam** (#262626) and **Strong Seam** (#333333): borders on cards, buttons, fields and section rules.
- **Quiet Text** (#a6a6a6): labels, counts, captions and footer headings (8:1 on black).
- **Reading Text** (#dcdcdc): long guide text, a step softer than Paper so pages of reading don't glare.
- **Marquee Grey** (#c9c9c9): the huge sliding words on the home page and the cut-off name in the footer.

### Gradient fields
Defined as tokens in `site/src/styles/tokens.css` and used only as whole head cards: **Sky** (light blue to white, dark text: guides, the home hero), **Steel** (light grey to near black: the home films card), **Deep** (royal blue to black, white text: style lists, the gallery), **Lime Glow** (lime rising from the bottom into pale grey, dark text: the skill page and the home install panel).

### Named Rules
**The One Signal Rule.** Go Lime means "do this". It never fills a background, a heading or a decoration; the Lime Glow card behind the install command is the only large lime area, and it exists to point at that command.

**The Work Is the Colour Rule.** The interface stays black, white and grey. Colour on a page comes from style pictures, films and the gradient head cards, never from tinted UI.

## Typography

**Display Font:** Familjen Grotesk (with system-ui, -apple-system, Segoe UI, sans-serif)
**Body Font:** Familjen Grotesk
**Label/Mono Font:** ui-monospace, Cascadia Code, Consolas for code and commands only

**Character:** one grotesk does everything. Weight 500 with tight negative tracking gives headings presence without shouting; the same family at 400 keeps body text friendly and plain.

### Hierarchy
- **Marquee** (500, clamp(72px, 9vw, 132px), 1.0, -0.03em): the sliding words on the home page and the cut-off footer name (up to 290px there, -0.045em). Decorative scale, never a heading.
- **Display** (500, clamp(40px, 4.4vw, 64px), 1.04, -0.02em): one per page, the page title in the head card. Sharpens in from a blur on load.
- **Headline** (500, clamp(26px, 2.4vw, 34px), 1.1): section headings in lists and guides.
- **Title** (500, 20px, 1.2): sub-sections in guides; card names are 17px 500.
- **Body** (400, 16px, 1.55): UI text, card descriptions, lists.
- **Reading** (400, 17px, 1.65, Reading Text colour, column up to 760px): guides and long copy.
- **Label** (500, 13 to 15px): field labels, chips, counts, nav links (14px), footer headings in Quiet Text.

### Named Rules
**The Medium Voice Rule.** Headings are weight 500, never bold 700 or heavier; size and tight tracking carry the emphasis.

**The No Eyebrow Rule.** No small label sits above a heading. The heading speaks for itself.

## Layout

Content sits in a wrap up to 1480px wide with fluid side padding (clamp(20px, 3.9vw, 56px)). Head cards and the home page's cards are inset 10px from the window edge (8px on phones) and stacked with the same 10px gap, so the black shows as a thin frame around every coloured field. The fixed nav takes the top 68px; pages start below it and the gallery's sticky filter bar docks just under it.

Reading pages narrow to a 760px column. The gallery is a responsive grid of 240px-minimum cards (two columns on phones). Style lists are newspaper columns (minimum 280px). Style pages put the picture and the title side by side (1.5 : 1) above 1000px and stack below it.

Breakpoints: 1000px (two-column footer, stacked style head, three-across picture strip) and 640px (phone: two nav links hidden, four-across picture wall, one-column footer, static filter bar). Sections are separated by 56px; groups inside them by 8 to 16px.

## Elevation & Depth

Flat by default. Depth comes from tone (Black, then Shelf, then Raised Shelf) and from thin Seam borders, not shadows. The two exceptions are both on the home page and both soft and offset: the fanned hero pictures and phone frames, which cast long, blurred shadows as if they were physical cards over the coloured field.

The nav is the one translucent surface: grey glass with an 18px backdrop blur, so the page reads through it as it scrolls.

### Shadow Vocabulary
- **Card in hand** (`box-shadow: 0 30px 60px rgba(20, 60, 110, 0.28)`): the fanned hero pictures on the sky card.
- **Phone on the table** (`box-shadow: 0 30px 80px rgba(0, 0, 60, 0.6)`): the vertical film frames.
- **Tile lift** (`box-shadow: 0 10px 40px rgba(0, 0, 0, 0.12)`): the tilted style tiles on the lime install panel.

### Named Rules
**The Flat Shelf Rule.** Working-page surfaces (cards, fields, code, dialogs) never cast shadows. Hover answers with a lighter border or a 3 to 4px lift, not a glow.

## Shapes

Everything is rounded and nothing is sharp. Buttons, chips, the install pill and the nav action are full pills (999px). Cards are 16px, head cards and dialogs 20px, fields 12px, pictures inside rows 10 to 12px, the nav 14px. Borders are always full 1px seams, never one-sided.

The home footer adds a small set of playful solid shapes (a plus, a quarter circle, a diamond, a lime circle, outlined tags) that fall in and settle on a line. They belong to the footer only.

## Components

### Buttons
Soft and confident: calm at rest, a small answer on hover.
- **Shape:** full pill (999px), 44px tall, 18px sides.
- **Primary:** Go Lime with Lime Ink text, weight 600. One per screen at most. Hover lightens to the softer lime; a trailing arrow nudges 3px right.
- **Secondary:** Shelf fill, Strong Seam border, Paper text, weight 500. Hover turns the border Paper.
- **Quiet:** no fill or border, Quiet Text; hover brings the text to Paper and a Strong Seam border.
- **Focus:** 2px Go Lime ring, 3px offset. **Disabled:** 40% opacity.

### Chips
- **Style:** 38px pills, Strong Seam border, no fill, 14px label with a Quiet Text count beside it. Used for jump rows (groups on a list, a guide's contents) and gallery section filters.
- **State:** selected filter chips fill with Go Lime and Lime Ink text.

### Cards / Containers
- **Style card (gallery):** Shelf fill, a near-black 1px border, 16px corners; the 16:9 picture runs flush to the top edge, then the name (17px 500), group (13px Quiet Text) and up to three lines of description. A pill "Copy prompt" button in lime text fills lime on hover. Hovering the picture plays the style's film.
- **Head card:** 20px corners, inset 10px from the window, a gradient field, the Display title and a lead line anchored to the bottom left. 300 to 480px tall.
- **Picture row:** 16:9 pictures with 12px corners and the name under them; the picture lifts 3px on hover.

### Inputs / Fields
- **Style:** 46px tall, Shelf fill, Strong Seam border, 12px corners, 16px text, label above in 13px Quiet Text. Selects use a drawn white chevron.
- **Focus:** the border gives way to a 2px Go Lime ring. Placeholder is grey (#8a8a8a).

### Navigation
- **Glass pill nav:** fixed and centred 12px from the top, up to 700px wide, 44px tall, 14px corners, grey glass with blur. The three-shape mark on the left, five plain links (Styles, Lists, Guides, Skill, GitHub) in 14px, and a lime Install button with an arrow on the right. The current section is underlined in lime. On phones only the first three links stay.
- **Site-map footer:** a big two-line "5,001 styles, one skill." with a lime Install pill, then three link columns (Odysseus, Style lists, Guides; the guides run in two columns), a small credit line, and the name in Marquee Grey cut off by the bottom of the page.

### Marquee (home page signature)
Huge Marquee Grey words sliding sideways at a measured speed, tucked under the next card so the card appears to slide over them. Paused off screen and still for reduced motion.

## Do's and Don'ts

### Do:
- **Do** keep every page on Night (#000000) with Paper text, and let pictures and films supply the colour.
- **Do** give each screen one Go Lime primary action, with Lime Ink (#111111) text on it.
- **Do** use full pills (999px) for buttons and chips, 16px for cards, 20px for head cards and dialogs.
- **Do** put the glass pill nav and the site-map footer on every page, built from `tools/seo.mjs`.
- **Do** change colours and sizes in `site/src/styles/tokens.css`; the home page and `docs/site.css` both read it.
- **Do** keep headings at weight 500 with -0.02em tracking.
- **Do** switch off every animation under reduced motion.

### Don't:
- **Don't** use Go Lime for backgrounds, headings or decoration (the install panel's glow is the one exception).
- **Don't** put a small label or eyebrow above a heading.
- **Don't** add shadows to working-page cards, fields or dialogs.
- **Don't** use gradient text, glows or glass anywhere except the nav.
- **Don't** add a one-sided border bar to a card; use a full 1px seam.
- **Don't** tint the interface in the style pictures' colours; the work is the colour.
- **Don't** add a light theme to one page; the whole site is the night studio.
