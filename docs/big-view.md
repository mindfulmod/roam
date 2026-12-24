# The big view

`#/now`, opened with "Big view" on Next up (Today). Next up on the whole screen, to read at arm's
length while out: the phone standing in for the glasses that would one day show it. Code:
`src/bigview.js`, `src/bigview.css`. Tests: `tests/bigview.test.mjs`.

## One source

It draws what `nuPick` (`src/nextup.js`) picks and what `brMissing` and `brList` (`src/bring.js`) hold.
"Done", "Skip it", "Missed it?" and tickets are the same buttons as on Today. A test compares its title
with Next up's for every hour of a trip. New guidance belongs in Next up, never here.

One thing it knows better: where you stand. With location on, a leave-by counted from there
that is more than 5 minutes earlier than the plan's replaces it, with "From where you are now". It
never moves a leave-by later.

## What shows when

| Moment                                       | On the screen                                               |
| -------------------------------------------- | ----------------------------------------------------------- |
| More than 90 minutes before leaving          | "Leave by" and the time                                     |
| Under 90 minutes                             | "Leave in 25 min", orange from 15                           |
| Past it                                      | "Go now", and when you would be there if that is late       |
| Within 60 m (plus the phone's doubt, max 40) | "You’re here"                                               |
| There, begun, or 20 minutes before           | The ticket itself, on white, one tap from full size         |
| Something marked missing                     | An orange bar, "Sort it"                                    |
| The last hour before leaving                 | What Bring still asks, "Got them" or "Not all" (Today list) |
| Evening                                      | Tomorrow's leave-by and when to be up                       |

## Which way

- Off until "Show me which way" is tapped. Position is read only while this screen is open and lit,
  held in memory, and dropped on leaving, locking or switching app. `tr-bigview-loc` remembers only
  that it was switched on, and does not travel with a copy of the trip. Next time it starts by itself
  only where the browser says it is already allowed.
- Distance and arrow are a straight line and say so. The route is Google Maps' job ("Directions").
- The arrow needs a compass, a position within 120 m and a place within 2.5 km. Without them it is words:
  "South of you".
- While you walk the arrow gives way to "Eyes up while you walk". Walking is the phone's own speed,
  or a step larger than the position's doubt; it ends 5 seconds after the last one.
- An iPhone gives the compass only after a tap of its own, so a reload may show "Turn on the arrow".
- The compass points to magnetic north, a few degrees off in most places: fine for an arrow, not for a
  bearing.

## Sun, night and battery

Black on white by day, light on black between sunset and sunrise in the city you are in, whatever the
app's theme; one tap changes it for the visit. The screen is not kept awake (a ticket opened
full size is), so a pocketed phone stops the location as well.

## What only a real phone can show

How steady the arrow is outdoors, how it reads in full sun, and the iPhone's compass question.
