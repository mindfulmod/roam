# When plans change

Code: `src/changed.js` (what no longer fits), `src/changecard.js` (the card on the Trip page),
`src/changesheet.js` (the "Change the trip" sheet, opened by a tap). Tests: `tests/changing.test.mjs`,
`supabase/tests/99_tells.sql`.

A trip can be moved, made shorter or longer, lose or swap a city, lose a friend, wait, or be called
off. The days, prices, weather and festivals follow the plan by themselves. Bookings can't: each one is
for a date, and only the traveller can change it.

## Bookings on old days

- Each ticket, stay, group booking, hand tick, own arrival day and set of work hours has a **part** in
  the trip, such as the flight out, the first night in Kyoto or day 3 in Tokyo (`chRole`).
- `persist()` calls `chMoved()`. When the shape of the plan changed and a booking's part is now on
  another day, or gone, it goes into `S.loose` as `{ key: [its day, its part, nights] }`.
- Until it is settled, nothing calls it booked (`chWord`) and nothing asks to book it again.
- The card offers **Changed**, **Cancelled**, or leaving it as it is, each with Undo. A changed ticket
  with a picture opens, so the old code can be swapped for the new one.
- Change the plan back, and what fits again leaves the list by itself.

Beds booked in huts on a walk are one row ("2 beds on the walk"). Each bed keeps the date it was booked
for (`day` in `tr-tmb`), so a walk that moves in any way never says "Booked" for a night that isn't.

When the first city starts a day sooner or later while its days keep their dates ("Come a day sooner",
"Start when you land"), `feSlide` renumbers what is kept by day number, and `chSlid` keeps the plan.

## Undo

The last five shapes of the plan are kept on the phone (`tr-undo`), for the open plan only: when another
plan comes to the front the list is emptied, or an Undo would put the old trip over the new one. The message after a change has
Undo, and so does the sheet, later. A friend's change is not in the list: it is theirs to take back.

## On hold and called off

`S.hold` is `hold:YYYY-MM-DD` or `off:YYYY-MM-DD`, with the first day the trip had. Meanwhile it has no
dates, so nothing counts down or reminds. "Pick it up again" gives it a date.

## With friends

The route belongs to the group, so a move or a hold reaches every phone, and each phone looks at its own
tickets. `hold` travels in `trip_routes.ways` (migration `20261226000100_trip_on_hold.sql`). Friends see
who changed what until they tap OK (`tr-news`). A group booking marked Changed is changed for everyone.

Nobody can take another traveller off a trip. "Without Sam" takes Sam off the bookings that are still to
come, so the costs are split again. When Sam leaves, on their own phone, they first see any money still
owed, and keep the plan as their own, called off. The others are told, and asked to check the numbers.

## Facts about cancelling

"Before you cancel" only says what an official page says, and links to it. The app never knows the rules
of someone's own booking, and says so. Read in December 2026:

- US flights, 24 hours: <https://www.transportation.gov/individuals/aviation-consumer-protection/refunds>
- No 14 days for travel in the EU: <https://europa.eu/youreurope/citizens/consumers/shopping/returns/index_en.htm>
- Smart EX trains in Japan: <https://smart-ex.jp/en/reservation/change/>
- Cancellation insurance, Canada: <https://travel.gc.ca/travelling/documents/travel-insurance>
