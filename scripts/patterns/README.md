# Country patterns

One repeating tile of fine lines per country, in the spirit of the printing behind a passport page.
`index.mjs` draws them all during the build; `landHtml` (`src/app/12-city.js`) lays them on a cover.

- Each is drawn from one true thing: a landscape, a weave, a building craft. Its few words (the third
  field) show on the country's own page, so name the place or the craft.
- No flags, no religious symbols as decoration, no postcard clichés, and nothing that belongs to a
  people rather than a place (tattoo, sand drawing, ancestral painting).
- Two inks from `INKS` in `kit.mjs`, mid-tones that show on both cream and charcoal. Lines only.
- The tile must repeat without a seam: `Sheet` wraps whatever crosses an edge, and `hills()` gives a
  random surface that repeats.
- Keep a tile under 12 kB gzipped (the test checks).
- Look before you ship: `node scripts/patterns/sheet.mjs <folder> [Country...]` makes contact sheets;
  `STRONG=1` prints them darker to check the drawing.
