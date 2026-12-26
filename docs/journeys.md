# Hajj, Umrah and the pilgrim walks

`#/journey/hajj` and `#/journey/umrah` (`src/journey.js`, `src/journey.css`, `data/journeys.json`).

People rely on this for an act of worship. Three rules:

1. **Every rite, date and rule has a source beside it**: Saudi Arabia's Hajj pages, the Government
   of Canada, and recognised religious authorities. Nothing from memory.
2. **Where the schools differ, all of them are shown by name.** No school is picked quietly. With a
   school chosen, its view leads and the others stay one tap away.
3. **Dates are the official calendar's, and say so.** The moon decides; one tap moves the days.

## How it fits the trip

- "Put it on my trip" makes an ordinary trip of Mecca and Medina, so tickets, offline copies, packing
  and the log work as always. It asks before it replaces a plan, and can be undone.
- While it is on the trip, `jnNext` gives Next up the rite you are at (`src/nextup.js`), `jnNeeds`
  its things to bring (`src/bring.js`), `jnSchedule` the days (`citySchedule`), `jnReadyRow` a Ready
  to go row, and `jnEntry` swaps the tourist visa for a Hajj visa.
- A ticket or train within three hours still leads over a rite.
- Choices, ticks and counts stay on the phone (`tr-journey`). They are never sent anywhere.
- Which plan a journey is for is in the plan itself (`S.walks`, `wkOn`), so another trip to the same city is
  not that journey. Putting one on in place of a trip sets that trip aside whole (`jnMakeRoom`).

## The data

- `years`: 8 Dhu al-Hijjah, Ramadan, and the weeks Mecca is closed to visitors, from the Umm al-Qura
  calendar. `official: true` once Saudi Arabia has published that year's dates. Without it the last
  day to enter and leave is an estimate, and the app says "expected".
- `steps[].from/to`: `[day, part]`. Day 0 is 8 Dhu al-Hijjah (or the day of the Umrah), `'a'` the
  day you reach Mecca, `'z'` the day you leave. Part is an hour, or `dawn`, `sunrise`, `noon`,
  `sunset`, worked out for Mecca.
- `diffs`: one view per school, or `sunni` for a Ja'fari view beside a shared one.
- `scripts/check-data.mjs` checks all of it.

## Look again each year

- Nusuk Hajj's dates for Canada (registration, wallets, booking), usually from November.
- The Ministry of Health's list of vaccines and conditions, usually early in the year.
- The fines notice, the last day to enter on an Umrah visa, and the Rawdah's hours.
- The moon: about ten days before Hajj the first day of Dhu al-Hijjah is announced.

## The walks: the Camino, the Kumano Kodo and Shikoku

`#/journey/camino`, `/kumano` and `/shikoku` are one page (`src/walks.js`, pages in `src/walkspage.js`) over three files of facts
(`data/camino.json`, `kumano.json`, `shikoku.json`), each kept in its city's own file (Santiago,
`kumano`, `tokushima`). They borrow their rows, sheets and styles from `src/journey.js`, whose hooks hand
over to `cmnNext` and `cmnSchedule` when no Hajj or Umrah is on the trip.

- The city's first days on the trip are the stages; its sights share the days after. `skip` lists the
  sights that are part of the walk itself.
- A walk in a country the trip already visits joins it, after the last of its `after` cities. Anywhere
  else it takes the place of the trip, after asking.
- `warn` says plainly when a season is wrong for walking. It uses the trip's month before a day is picked.
- Stamps are a reminder, not proof: two a day (`stamps`), or one at each temple (`tem`).
- `check-data` makes sure stages join up, end where they should and are at least `minKm` long.
- To add a walk: its JSON file, its city in `CMN_CITIES`, its id in `scripts/build.mjs` and
  `scripts/check-data.mjs`, and a door in `JN_DOORS`.

### Hut to hut: the Tour du Mont Blanc and Alta Via 1

`#/journey/tmb` is the same page over `data/tmb.json`, kept in Chamonix's file (state `tr-tmb`). `huts`
in the file turns on what a hut walk needs:

- Ways share stages: `stages` has each once, and a way names them. Each has `up`, `down`, `high` (the
  highest point), `out` (how to leave the trail there) and `mute` (no phone signal).
- `beds` lists huts for each night. `own` books on its own site, `cash` takes no cards, `open` is the
  hut's published season; a night outside it says "Shut that night". Leave out what a hut has not said.
- The walk starts `gap` days into the stay, so nobody lands and sets off. `out` on a way means it ends
  far from town: the next day is the ride back (`back-<way>` in `arrive`).
- Hut nights cost `huts.bed` a person, dinner and breakfast in, not a hotel room (`cmnHutCost`).
- On a trail day Today shows tonight's bed, the way out, the cold at the top and the signal, and none of
  the town's lines (`cmnTodayHtml`). "Let someone know" says where the day ends.
- `check-data` adds up each climb against the heights of both ends.

`#/journey/av1` is the same again over `data/av1.json`, kept in the Dolomites' file (state `tr-av1`).

- `base` names the town slept in first, as the city there is a whole range. `patchy` says the signal comes
  and goes all the way, where no source names the quiet days (`mute`).
- No way on it needs climbing gear. It leaves Nuvolau by Cinque Torri and Croda da Lago (the official
  guide's variant II), not by the cables to Passo Giau, and never goes over Schiara.
- It ends at Forno di Zoldo, not Belluno: the road from Rifugio Bianchet, the only finish without gear, was
  closed to walkers on 20 November 2026. If it reopens, Pian de Fontana and La Pissa can come back.

Look again each year:

- Alta Via 1: the two rockfall closures (Val Travenanzes beside day 4, and the Bianchet road), the huts'
  seasons, prices and booking days, the summer rules for Lago di Braies (spring), buses 442, 52 and 25 and the Cortina to Venice bus,
  the Lagazuoi cable car and the Cinque Torri chairlift, and what a rescue costs in Veneto.
- Tour du Mont Blanc: the French rules (booking every night, no wild camping, bags carried between huts;
  in force from 1 June 2027 once local orders are signed), when huts open their bookings, their
  seasons and prices, the closed hut at Croix du Bonhomme (2027 and 2028), the moved path near Prayon,
  and the summer buses and lifts.
- Camino: the Holy Year (next after 2027 is 2032), the Pilgrim's Office hours and rules, the Correos bag
  season and prices, the botafumeiro, and where the Pilgrim's Mass is held.
- Kumano: the bus timetables (they change in April), the Dual Pilgrim rules and desk hours.
- Shikoku: stamp fees and hours.

## The Buddhist circuit

`#/journey/buddha` (`src/circuit.js`, its page in `src/circuitpage.js`, `data/buddha.json`, kept in Bodh Gaya's city file; state
`tr-buddha`). Each stage is a holy place in its own city, so the plan is a whole route.

- India comes before Nepal, because India's e-Visa lets you leave by land at Sunauli but not come in.
  The way in the order of the Buddha's life starts in Nepal, and says so in red.
- On the trip, each city's first day opens with its holy place (`crcSchedule`), and Next up leads with it.
- In India or Nepal already, the route joins the trip after the last city there.
- Events of faith are worded "Buddhists believe" or "is believed to". No tradition is put first.

Look again each year: the list of entry points for India's e-Visa, Nepal's visa fees, Lumbini's ticket
(it rose in May 2026), the phone rule at Bodh Gaya, and the date of Buddha Purnima (`fest`).

## When the official advice is not to go

`src/advice.js` shows Canada's advice (level 3 or 4) at the top of the city page and of the Hajj and
Umrah plans, and as the first row of Ready to go. The words come from `alert` beside `advisory` in
`data/guide.json`: `updated` (the date on Canada's page), `why`, `avoid`, `know`, `also` (a second
government). Read the official page again before changing them (`official-advice.yml` prints it), and
remove `alert` once the level drops below 3. Ticking the row holds until `updated` changes.
