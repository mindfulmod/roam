# Hajj, Umrah and the Camino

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

## The Camino

`#/journey/camino` (`src/camino.js`, `data/camino.json`, kept in Santiago's city file). It borrows its
rows, sheets and styles from `src/journey.js`, whose hooks hand over to `cmnNext`, `cmnSchedule` and
`cmnReadyRow` when no Hajj or Umrah is on the trip.

- Santiago's first days on the trip are the stages; its sights share the days after.
- Stages follow Spain's pilgrim site. `check-data` makes sure they join up and pass 100 km.
- The two stamps a day are a reminder, not proof: the paper credencial is what counts.
- Look again each year: the Holy Year (next after 2027 is 2032), the Pilgrim's Office hours and rules,
  the Correos bag season and prices, the botafumeiro, and where the Pilgrim's Mass is held.
