# A trip of months

`src/longtrip.js` (styles in `src/tripcalm.css`), with the story's part in `src/story.js`. Guard:
`tests/longtrip.test.mjs`.

- **Folds.** More than eight cities in three countries or more: the route and the cost fold by
  country (`ltRouteHtml`, `ltReceipt`), the days by city (`ltCityTop`). Every fold has a `data-keep`,
  so it stays open when the page is drawn again. To show something inside, use `ltOpenUp(el)`.
- **Its name.** More than six cities are named by their countries, or the continent from four
  countries on (`ltName` in `src/kit.js`).
- **What is behind you.** `ltStuck()` counts the stops reached so far. They can't be moved or taken
  out, on trips of any length; the city you are in can't be made shorter than the days spent there.
- **A new city** goes where it adds least to the way, from five cities on (`ltSpot`), with "Put last".
- **Left open.** `S.firm` is the last fixed city, `''` when all of it is. It counts from 28 days and
  with a first day. Beds, seats, check-in and wash days are asked for up to there; must-book sights
  still for the whole trip, since some sell out months ahead. Near its end, Today asks what is next.
- **Seasons.** `ltBest`, `ltMonthInfo` and `ltTurnHtml` look at each city in the month you would be
  there. "Better the other way round" shows when it wins at least a week of good days.
- **Entry facts** in `data/entry.json`: `ext` (more days), `onward` (a ticket out may be asked),
  `stamp` (ask for it at a land border), `land` (`{from, title, text}`), `yfFrom` (yellow fever proof
  only when coming from these countries). Read from travel.gc.ca, December 2026.
- **The story.** More than 21 logged days: a chapter for each city (`stChapters`).

Paracas to Arequipa and Cuenca to Lima ride times are estimates.
