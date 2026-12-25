# Tandem Roads

A travel guide and multi-city trip planner: 439 cities and 4456 places with prices, tips, best times and
sources, popularity rankings, food and dietary filters, a Leaflet map, and a trip planner that splits
places into days, estimates budgets and exports to JSON or CSV. Plain HTML, CSS and JavaScript, with
no framework and no backend. Your saved places and trips stay in the browser (`localStorage` key
`roam-atlas-v1`, kept from the app's earlier name, Roam Atlas, so existing trips carry over).

## Project layout

| Path                                                                    | What it holds                                                                                                                                                                                                                                                                                                                                                    |
| ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/index.html`                                                        | Page shell (header, nav, `#app` mount point)                                                                                                                                                                                                                                                                                                                     |
| `src/styles.css`                                                        | App styles                                                                                                                                                                                                                                                                                                                                                       |
| `src/app/`                                                              | The app itself, in numbered parts by area (see "Where the app code lives")                                                                                                                                                                                                                                                                                       |
| `data/cities/<id>.json`                                                 | One file per city, including its places (`items`)                                                                                                                                                                                                                                                                                                                |
| `data/meta.json`                                                        | Data version, retrieval date and city order                                                                                                                                                                                                                                                                                                                      |
| `data/photos.json`, `data/art.json`                                     | Image metadata and credits; `data` points to a file in `images/`                                                                                                                                                                                                                                                                                                 |
| `data/gallery.json`                                                     | Extra Wikimedia Commons photos per city/place (hotlinked thumbnails, author and licence); rebuilt by `node scripts/refresh-gallery.mjs`                                                                                                                                                                                                                          |
| `data/photo-tones.json`                                                 | One soft colour per local photo, shown while the photo loads; add tones for new photos with `node scripts/photo-tones.mjs`                                                                                                                                                                                                                                       |
| `data/popularity.json`                                                  | Sources behind the popularity ranking                                                                                                                                                                                                                                                                                                                            |
| `data/stories.json`, `src/story.js`, `src/story.css`, `src/road.css`                  | Trip stories (`#/story/<id>`): a logged trip as a route map and timeline, one stop at a time on a phone, each day a road with its stops as milestones and its photos whole, ending with the whole route drawn again and a way on: your next trip, or a plan like a friend's. Two made-up samples show the format                                                                                                                    |
| `src/faces.js`, `src/faces.css` | Our own avatars: a milestone on a two-lane road holding a person you make, an animal, or your initial. One short code per person (`profiles.face`), drawn as SVG; `fcAvatar()` draws every avatar in the app, and `faces.css` sets every size |
| `data/social.json`, `src/social.js`, `src/social.css`, `src/feed.css`   | Feed (`#/feed`), profiles (`#/me`, `#/people/<id>`) and account settings (`#/account`). While accounts are off they run on made-up people and keep changes in `localStorage` key `tandem-social-v1`                                                                                                                                                              |
| `data/backend.json`, `src/backend.js`, `src/account.js`                 | Real accounts on Supabase: sign in with an emailed code (`#/signin`), join with an invite link (`#/join/<code>`), friends, blocking, reports, leaving and your data. `data/backend.json` stays `{}` until the owner's setup in `docs/accounts-setup.md` is done. The database and its rules are in `supabase/` (see `docs/data-model.md`)                        |
| `src/log.js`, `src/log.css`                                             | Logging a trip (`#/story/<id>/log`): a click-through mock of "I'm here", catching up a day from photos, and editing and finishing the story. Nothing is saved                                                                                                                                                                                                    |
| `src/triplog.js`, `src/tlphotos.js`, `src/tlcatch.js`, `src/tlstory.js` | Logging your own trip for real (`#/log`): "I'm here", "Search the whole map" (OpenStreetMap's Nominatim, one search per tap, matched back to guide places by Wikidata id or name), highlight photos shrunk on the phone (IndexedDB), catching up from photos, and each trip as a story that only you can see (`#/story/my-trip-<date>`), kept in `roam-trip-log` |
| `src/tlsync.js`, `src/tlgroup.js`                                       | Logging a trip together once accounts are on (`#/log?trip=<id>`, its story at `#/story/t-<id>`): the phone's copy of the shared log and its send queue, which works with no signal, who is on the trip, suggestions, "I wasn't there" and photos hidden from viewers. Kept per account (`tandem-trips-v1:<id>`); design in `docs/trip-sync.md`                   |
| `src/viewers.js`                                                        | Friends who did not travel: the share sheet (each traveller's choice, friends suggested and whose yes they wait for), "Let Maya see the trip?" in Needs you, stories shared with you in the Feed, and loves, comments and "want to go" on a shared story. Design in `docs/viewers.md`                                                                            |
| `src/saveup.js`, `src/saveup.css` | Saving up for the trip, on the plan's Cost tab: how much at a time until it starts (flights first), what is paid when, ways to make it cheaper, and with no dates yet, when you could go. Private to the device, from the same estimates as the receipt |
| `src/taste.js`, `src/taste.css` | While you wait, on the plan before a trip: one thing at a time from where you are going to read, watch, cook, hear or learn at home, spread over the months left. Data `data/taste.json`, rules in `docs/taste.md`, facts checked by `scripts/check-taste.mjs` |
| `src/roads.js`, `data/roads.json` | Long roads: how far a town is from its airport, drives with sights of their own (the Icefields Parkway), and what national parks charge. See `docs/next-up.md` and `docs/prices.md` |
| `src/words.js` | A few words, the last part of While you wait: hello, thank you and the like, one at a time in the last two weeks, said aloud where the phone has the voice. Words `data/phrases.json`, rules in `docs/words.md`, checked by `scripts/check-phrases.mjs` |
| `src/plan.js`, `src/plan.css`                                           | Planning a trip together (`#/plan/<id>`, and the "Together" tab of the plan page): the group's route, polls (open or secret), ideas with who would go, bookings with costs, to-dos, packing and notes. Travellers only, through the same send queue as the log. Design in `docs/trip-plan.md`                                                                    |
| `src/passport.js`, `src/passport.css` | The passport (`#/passport`, and `#/passport/<id>` for the sample's people): a book with a page for each country, printed with its pattern and stamped once per city per trip. Worked out from your trips each time; only which stamps you have seen is kept (`tr-stamps-seen`). `pspTile()` is the shut book shown on a profile and among your trips |
| `src/calendar.js`, `src/calendar.css`                                   | The calendar (`#/calendar`): your trips, coming and past, as roads across the days, by month or by year. Two taps on free days start a trip, or put on one you took before (`S.past`). Friends’ trips show only when switched on, and only those shared with you                                                                                                 |
| `src/pasttrips.js`, `src/pasttrips.css`                                 | Trips you took before the app. A line of plain words ("Rome and Florence, summer 2019") or a pasted list puts them on; `#/calendar/all` is every trip on a map that fills in year by year; each opens to photos picked by hand, places you loved and a word. Kept in `S.past`, with `rough` when only the year, season or month is known                         |
| `src/bigview.js`, `src/bigview.css` | The big view (`#/now`): Next up on the whole screen on a trip day, with which way and how far when you allow your location (docs/big-view.md) |
| `src/hear.js` | "Hear it" on Next up and the big view: what is next, when to leave and what to bring, said by the phone's own voice (docs/hear.md) |
| `src/spots.js`, `src/spots.css`, `data/spots.json`                      | Small things to spot in a city, each with its own drawing: city page, place sheet, Today, your own story (docs/spots.md) |
| `src/aside.js`                                                          | More than one trip planned at once. The app works on one plan (`S.trip` and what goes with it, `PLAN_FIELDS`); a new one sets it aside whole in `S.aside`, where it waits in Your trips and on the calendar and comes to the front on its first day. Start a plan with `asStart`, never by overwriting `S.trip` |
| `src/budget.js`, `data/costs.json` | What a trip costs: flights with the last stretch, driving from home by the car, hotels, days (docs/prices.md) |
| `src/weekend.js`, `src/weekend.css`                                     | A weekend away (`#/weekend`): two to four days close to home. The next free weekends with the home city's own long weekends, and the places in reach with the train, ferry, road or flight time. Data: `data/weekend.json` (drives from `scripts/fetch-drives.mjs` in the "Fetch driving times" Action, long weekends from `scripts/long-weekends.py`, run once a year) and `data/weekend-rides.json` (train and ferry times by hand, each with its source) |
| `src/whereto.js`, `src/whereto.css` | Pick together (`#/whereto`): two to six friends pass one phone round, each picks alone, and the group sees places that suit everyone and starts a trip from one. No accounts. Each person's picks are dropped as soon as they are added up, and nothing on the page says who, or how many, picked what |
| `src/keepsake.js`, `src/keepsake.css`                                   | A finished trip to keep or give: one picture (photos, stamps, and a road through each city's skyline) and a small book as a PDF, to read or to print and fold. Drawn on the phone, never sent anywhere. The hosted build serves it as its own file, fetched when first used                                                                                      |
| `src/postcard.js`, `src/postcard.css`                                   | A postcard from today: one of your own photos with the city's stamp, skyline and a few words, sent with the phone's share menu. Drawn on the phone, never uploaded, works with no signal. Served in the keepsake's file                                                                                                                                          |
| `src/trips.js`, `src/trips.css`                                         | Your trips, in the Trip tab, each from plan to log to story. The phone's log splits into trips (a week with nothing logged ends one) and the plan joins the trip it is for, a trip with friends too. A bar on each trip's plan, log and story moves between them, under a row of your trips                                                                      |
| `src/motion.js`, `src/motion.css`, `src/moves.js`, `src/moves.css`      | How the app moves, out of tickets, stamps and roads: `motion` is needed at once (stamps landing, sheets, messages, the road between tabs), `moves` comes with the late files (a stub torn off on a save, a postmark on a tick, folds). No code elsewhere needs a hook: they watch taps                                                                           |
| `src/sw.js`                                                             | Offline helper (service worker, hosted build only): keeps the app shell, city details and photos so the app opens with no signal                                                                                                                                                                                                                                 |
| `data/world.geojson`                                                    | Country outlines (Natural Earth 1:110m)                                                                                                                                                                                                                                                                                                                          |
| `images/`                                                               | Photos (Pexels) and illustrations, as WebP                                                                                                                                                                                                                                                                                                                       |
| `images/brand/`, `scripts/brand/`                                       | The logo (Ampersand Way) and app icons. `python3 scripts/brand/ampersand.py` redraws the SVGs from exact geometry; `node scripts/brand/make-icons.mjs` renders the PNGs                                                                                                                                                                                          |
| `fonts/`, `src/cover.css`                                               | The heading font (Familjen Grotesk, SIL Open Font License, self-hosted) and the ticket-shaped covers that city, trip and story pages open on                                                                                                                                                                                                                     |
| `scripts/edges.mjs`, `src/edges.css`, `src/craft.css` | The app's own outlines, rules and controls. `edges.mjs` draws them (cards whose corner opens into two lanes, road-sign buttons, landing-card text boxes, photo corners, map frames) and writes `edges.css`; an element takes one with `border-image: var(--edge-...)`. `craft.css` draws tick boxes, switches, sliders, tags, tabs and rings. `tests/craft.test.mjs` refuses a plain grey box, and a two-lane corner behind a photo or avatar (that card takes `--edge-ticket`). `scripts/marks-font.py` draws the arrows set among words |
| `scripts/patterns/`, `src/land.css` | A fine-line background pattern of its own for every country, pale on the paper of city, trip, story and country covers and the postcard. Drawn by code at build time into `dist/patterns/`; how to draw one, and what not to draw, is in `scripts/patterns/README.md`. A new country needs one: `tests/land.test.mjs` fails without it |
| `vendor/leaflet/`                                                       | Leaflet 1.9.4                                                                                                                                                                                                                                                                                                                                                    |

## Build

Requires Node 18+.

```sh
npm install
npm run build          # dist/ for hosting: a small HTML shell, app.*.js, data.*.js, one city/*.json per city, images
npm run build:single   # dist/tandem-roads.html, one self-contained file with all data and every image inlined
npm run dev            # build and serve dist/ locally
```

### Adding cities

New cities come in through short seed files rather than hand-written city files: see
[`seeds/README.md`](seeds/README.md). `node scripts/add-city.mjs` expands seeds into full city files,
the **Enrich new cities** workflow adds pins, photos and readership from Wikipedia and OpenStreetMap,
and `node scripts/check-data.mjs` (run on every pull request) checks the result. The list of cities
still to add is in [`seeds/backlog.md`](seeds/backlog.md).

The build inlines the CSS, Leaflet, the assembled `DATA` object and the app code into one HTML file. To add
or change a city, edit its JSON file in `data/cities/` (add new cities to `cityOrder` in
`data/meta.json` too) and rebuild.

In the hosted build, each city's long text (practical notes, why-go reasons, visit steps, source
links and the extra Commons photos) is split into its own `city/<id>.<hash>.json`. `data.*.js` keeps
the cities, `places.*.js` every city's places and their photos: together, everything that lists, search,
the map, rankings and budgets need. A phone with anything kept on it, and most pages, get both before
the app starts. On a first visit to home, a city or a shared trip the app starts without the places
(`placesFirst` in `src/first-look.js`): each city's file carries its own, and all of them follow
(`loadPlaces`). Code on those pages must not read another city's `items` while `placesDone` is false.
The app fetches a city's file the first time that city, one of its places or a trip with it opens
(`withCities` in `src/app/01-core.js`). The field lists are `CITY_DETAIL` and `ITEM_DETAIL` in
`scripts/build.mjs`: a new field that only the city page or place sheet reads can go there; anything
read on the home page, search, map or budget must stay out.

## Deploy

Every push to `main` builds the hosted version and publishes it to GitHub Pages
(`.github/workflows/pages.yml`). One-time setup: in the repo's **Settings → Pages**, set **Source** to
**GitHub Actions**. The site is then at `https://tandemroads.com/` (the custom domain is set in the repository's Pages settings; the old `https://mindfulmod.github.io/roam/` address redirects there).

## Popularity rankings

A place's rank is computed in `src/app/11-ranking.js` (see `SIGNALS` and `poolStats`). Each source becomes a
percentile among the same kind of place in the same city, and the rank is the weighted average of
those percentiles. Cards show the one-line reason, and the place popup shows each source with its number,
position and link.

| Source                            | Where it lives             | How it is refreshed                                                                                               |
| --------------------------------- | -------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Tripadvisor link                  | `review.url` on each place | By hand. A plain link only: ratings and review counts are not stored, because Tripadvisor's terms do not allow it |
| Wikipedia readers, last 12 months | `signals.wikipedia`        | `node scripts/refresh-signals.mjs`                                                                                |
| Google Maps reviews               | `signals.google`           | Same script, when `GOOGLE_MAPS_API_KEY` is set                                                                    |

`.github/workflows/refresh-signals.yml` runs the script every Monday, commits any changes to `main` and
redeploys. To include Google, add a `GOOGLE_MAPS_API_KEY` repository secret (Places API (New) enabled).

### MICHELIN Guide

Restaurants in the MICHELIN Guide carry a `michelin` object (`distinction`, `stars`, `label`, `url`,
`checked`). It is a quality award from inspectors, not a popularity count, so it is shown next to the
rank (card pill, a row in "Why it ranks here", a MICHELIN Guide food filter) and never mixed into the
percentiles. Unranked MICHELIN places sort after ranked places and before other editorial picks. Prices
for these restaurants are per-person planning estimates from the guide's price band, and each city lists
its MICHELIN selection page under Sources. Distinctions change every year, so re-check them against the
guide when the new selections come out.

## Place identity

Each guide city and place can carry `wikidata` (the Wikidata item behind its English Wikipedia
article, such as `Q34600` for Kyoto) and `local` (its name in its own language, such as
`{ "name": "京都市", "lang": "ja" }`). The Wikidata id is the place's lasting identity: our own ids can
change, and OpenStreetMap tags the same id on its map objects, so a place someone finds on the map
can be matched back to the guide place. The local name shows under the English one and is
searchable. Both come from `node scripts/refresh-identity.mjs` (the **Refresh place identities**
workflow, also run by **Enrich new cities**). An article lends its id only when it is about the
place itself: within 3 km of the pin, sharing a word with the place's name, and not the town's own
article. The language per country, and the cities that differ, are `LANG` and `CITY_LANG` in the script.

## Origin

This was first built as a single HTML file in ChatGPT. The original file was split into this
layout without changing behaviour; both builds render the same as the original.

## Where the app code lives

`src/app/` holds the app in numbered parts. The build joins them in name order into one script, so they share one scope and can call each other freely. The numbers only fix the order.

| File                    | What is in it                                                                             |
| ----------------------- | ----------------------------------------------------------------------------------------- |
| `01-core.js`            | Guide data lookups, small helpers, saved state, money and photo tags                      |
| `02-photos.js`          | Photo galleries, the mosaic and carousel, the full-screen photo viewer                    |
| `03-saving.js`          | Save and add-to-trip buttons, outside map links, the message bar, mini cart and counts    |
| `04-starter-trips.js`   | Ready-made starter trips                                                                  |
| `05-sheets.js`          | Sheets and pop-ups: open, close, back button, swipe down                                  |
| `06-trip.js`            | Saving, the trip, route and day planning, the Trip page                                   |
| `07-saved-and-about.js` | The Saved page and the About and sources page                                             |
| `08-map.js`             | The Map page                                                                              |
| `00-keep.js`            | Two tabs at once, saves that fail, places a version does not know (docs/keeping-trips.md) |
| `09-backup.js`          | Downloads: pins for Google My Maps, and the file picker for a copy                        |
| `10-router.js`          | Which screen a link opens                                                                 |
| `11-ranking.js`         | Why a place ranks where it does: sources, popularity, dietary notes, stays                |
| `12-city.js`            | City cards and the City page, with filters and shopping                                   |
| `13-place.js`           | The Place page and "Why it ranks here"                                                    |
| `14-explore.js`         | The home page: vibes, surprise me, browsing and months                                    |
| `15-stay.js`            | Adding where you are staying                                                              |
| `16-events.js`          | Taps, typing and keys, and starting the app                                               |

A new screen gets its own file. Put it before `16-events.js`, add its link to `10-router.js`, and add it to the `SCREENS` list in `tests/app.test.mjs`.

## Checks

`npm test` lints the app, builds it and runs the checks in `tests/`. The same checks run on every pull request (`.github/workflows/check.yml`). `npm run test:slow` runs them with the browser at a third of its speed, the way a busy CI runner or an old phone sees the app: a test that passes on a fast laptop but sometimes fails in CI usually fails there every time.

In GitHub Actions the tests are shared out over four machines, on a pull request and again before a deploy, and the check called `test` is green only when all four are. `scripts/test.mjs` does the sharing; `node scripts/test.mjs --list=4` shows who runs what. A new `tests/*.test.mjs` file needs nothing: it is always in one share, and `tests/times.json` (seconds per file) only makes the shares even. A file that grows past about a minute goes in `SPLIT` in that script, so its tests run in parts. A failed test is written on the pull request itself.

Jobs that fetch photos, weather and the like start when a push to a `claude/` branch changes their request file. They first look whether the push itself changed it (`.github/workflows/asked.yml`), so merging main into a branch starts nothing.

- `scripts/lint.mjs` (`npm run lint`): ESLint over the app's files joined in build order (the list is `scripts/app-files.mjs`, which the build uses too), so a misspelt or undefined name, or code nothing uses any more, fails the check. Problems are reported against the original file and line.
- The hosted page carries a Content Security Policy (added in `scripts/build.mjs`): scripts only from the site itself and the page's two inline scripts by hash, so no inline `onerror="…"`-style handlers. Images say how to fail with `data-drop` instead. Anything the policy refuses counts as an error in the tests.
- The hosted site sends the feature code in three scripts (`scripts/app-files.mjs`): shared, cities and trips, and your own pages. A page is drawn once its own are here, so `npm run lint` also refuses code a page would use too soon (`scripts/code-groups.mjs` follows the names) and says how it got there.
- `tests/data.test.mjs`: the guide data is sound (ids unique and link-safe, coordinates near their city, links are http(s) only).
- `tests/app.test.mjs`: every screen opens on a phone and a desktop with no errors and no sideways scrolling; saving a place and adding a city to the trip works and survives a reload; text that was typed, or that arrives in a link or a backup file, is shown as text and never runs as code.

New screens go in the `SCREENS` list. Anything that shows text written by a person gets a case in the hostile-text tests before it merges.
