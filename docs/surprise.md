# A surprise trip

One person plans a trip for another in secret. Trip, Change the trip, "Keep it a surprise".
Code: `src/app/09-hush.js` (staying out of sight), `src/hushsheet.js` (the planner's sheets),
`src/hushpage.js` (what the other person sees). Kept in `S.hush`. Tests: `tests/surprise.test.mjs`.

## Out of sight

- "Put away" is in the top bar of every page while the surprise is open. It moves the plan, and the
  places saved in its cities, to `S.aside`, and brings back the plan that was open before it.
- Starting another plan while it is open puts it away the same way (`asPut` in `src/aside.js`), saved places too.
- It puts itself away when the app opens and after two minutes away, until the first day of the trip.
- The way back is at the foot of the Trip page: type one of its cities. A country, a name or the
  first letters say nothing. "needs a look" is there when something has to be told soon.
- Any new list that names a trip, a saved place or a ticket has to leave out what `qtAway()` holds.
  Anything new that sends the plan out goes in `QT_SENDS` (`src/aside.js`).
- It hides from someone holding the phone. It does not hide from someone who searches the browser's
  storage or history, or reads booking emails. The settings sheet says so.

## What is never kept back

`qtNeeds()` works out what the other person must know, and the last good day to tell them: official
warnings, laws, visas, a travel clinic, medicines, high places. It goes in their note by itself and
can't be switched off. A visa or a clinic can't be done without knowing where, so the card on the Trip
page says "Tell Sam where by 13 January".

The note never says where, in its words or in its link: only codes, dates and rounded numbers. The
passport date is moved to the end of its month, so the rule behind it doesn't name the place. The note
always offers "Tell me where" and "Not those days", and asks for no reason.

## The reveal

An envelope that opens on one tap, on the planner's phone or by link. Until then the place is in
nothing on the page, for a screen reader too (it is in the link). After it the trip is an ordinary
shared one: the other person takes it or doesn't, and what they tell the group stays their choice.
