# The odysseus.click home page

Built with [Astro](https://astro.build). The gallery and guide pages are not here: `tools/build.mjs` writes those.

| To change | Edit |
|---|---|
| Any word, link, film or picture on the page | `src/content/home.ts` |
| Colours, fonts, sizes, corner radius | `src/styles/tokens.css` |
| One block's layout | its file in `src/components/` (Nav, Card, Pill, Marquee, Cta, Footer) |
| Order of the blocks | `src/pages/index.astro` |
| Scroll, marquee, film and footer motion | `src/scripts/page.js` |

The style count and style names come from `data/styles.json`, so they never go stale.

```sh
cd site
npm install        # once
npm run dev        # live preview at http://localhost:4321 (films and pictures served from ../docs)
npm run build      # builds and publishes docs/index.html; commit that file
```

The built page is one self-contained file with relative links, so it works at
`shihaanhussain.github.io/odysseus/` and at `odysseus.click/` alike. CI fails if
`docs/index.html` is not the latest build.
