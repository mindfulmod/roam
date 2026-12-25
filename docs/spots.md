# Small things to spot

A few optional details per city that are easy to walk past: what the fox holds in its mouth, the
floor that chirps, the hooks on the gables. Code in `src/spots.js`, data in `data/spots.json`,
checked by `scripts/check-data.mjs` and `tests/spots.test.mjs`.

## Rules

- Optional and quiet. No counts, points, streaks, reminders or comparing. On Today it is one line in
  the "More for today" fold.
- Every one has the page it was checked on (`url`), and the fact is on that page. Leave out what
  cannot be confirmed, or what may be gone.
- Nothing unsafe, nothing disrespectful at a holy place, nothing that sends people to someone's home.
- Few words: a name of 30 letters, a hint of 104.

## Adding some

Three to eight a city. `id` starts with the city's id, `kind` is `look`, `taste`, `sound`, `view` or
`try`, `place` is one of the city's places when it is there.

`art` is a drawing made for that one thing, 64 by 64: parts split by `|`, each a colour letter
(`SP_INK` in `src/spots.js`) and a path. A capital fills, a small letter draws a line. Look at it at
64 px and at 240 px before it goes in.

## What is kept

`S.spots` holds the id and the day it was found, on this phone and in its backups. In your own story
a find sits on its day. Marked up to two weeks after coming home, it goes on the city's last day.
Friends reading a story do not see it. The trip picture and the little book (`src/keepsake.js`) show
your finds as stickers; a tick box on their sheet leaves them out (`keep.spots`).
