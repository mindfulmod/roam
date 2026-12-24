# While you wait

One thing at a time from where you are going, to enjoy at home before the trip (`src/taste.js`,
`data/taste.json`). A pleasure, never a task.

## What goes on the list

- Four to six per country, from different kinds: `read`, `watch`, `cook`, `listen`, `learn`. Few and
  good beats many. The order in the file is the order they come: a book first, small things last.
- Made there, or loved there, and easy to find in English. Not only the famous export.
- `at`: only when the trip has one of these cities. `grown`: left out when kids are along.
- `line` is ours, one or two short sentences. Never a quote, a lyric or a recipe's own words. No film
  posters, book or album covers: the picture is always the room with the city at the window.
- `src` is a page about it, opened from "About it". No shops and no streaming links.

## Facts

`scripts/check-taste.mjs` compares each title, maker and year with Wikipedia and Wikidata, and prints
the start of each page to read beside our line. It runs in Actions (`taste.yml`) when the list
changes. Without a Wikipedia page of its own, link the publisher or a review, and read it by hand.

## When each one comes

`twNow` spreads the list over the last 25 weeks before the first day, closer together near the trip.
It uses only the dates, so friends with the same trip see the same one. Nothing is late: the whole
list is open from the start, and there are no reminders, streaks or counts.

The last two weeks belong to a few words of the language: docs/words.md.
