# Planning a trip together

Before the trip, everyone on it plans it in one place: the route, ideas for places, polls,
bookings with what they cost, to-dos, a packing list, notes and questions. This page says who
can do what, and why. The rules are in the database
(`supabase/migrations/20261128000400_trip_plan.sql`) and tested in
`supabase/tests/98_trip_plan.sql` and `tests/e2e/plan.e2e.mjs`. The screens are in `src/plan.js`.

Accounts have to be switched on first ([accounts-setup.md](accounts-setup.md)). Signed out, the
plan on the phone works exactly as before, for one person.

## The choices, and why

| Choice                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Why                                                                                                                                                                             |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Travellers only.** Nobody else sees any of the plan, not even a friend the group shares the story with                                                                                                                                                                                                                                                                                                                                                                                                                               | The plan is the workings: budgets, booking references, who has not answered. Viewers see the trip as the group tells it afterwards. This is the most private choice, so it wins |
| **The route is the group's.** Anyone on the trip changes the cities, days or start date. The last change stands, and everyone sees who made it and when                                                                                                                                                                                                                                                                                                                                                                                | Four friends planning one route should not need a turn-taking system. Showing who changed it last makes a surprise easy to talk about, and Undo puts it back                    |
| **Shared work is anyone's to change:** bookings, to-dos and the packing list. Anyone takes one on, ticks it off or fixes its cost                                                                                                                                                                                                                                                                                                                                                                                                      | Whoever books the ryokan should be able to mark it booked, whoever added it                                                                                                     |
| **What someone said is theirs:** ideas, notes, polls and questions are changed only by whoever added them. Anyone can mark a question answered                                                                                                                                                                                                                                                                                                                                                                                         | The same rule as notes on the trip log. Nobody puts words in a friend's mouth                                                                                                   |
| **Removing is for whoever added it**, or anyone once they have left the trip                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Tidying never deletes a friend's work, and nothing is stuck once its author is gone                                                                                             |
| **Ideas are guide places, with faces.** "I'd go" shows who, never a bare count                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Places can be ranked, people never are. Faces make it a conversation, not a score                                                                                               |
| **Polls show names and close on time.** Three days by default. After the closing time no answer is taken or changed. The asker can close early, and settles a tie                                                                                                                                                                                                                                                                                                                                                                      | From the social design AM accepted: a deadline, names visible, and a pinned "Decided"                                                                                           |
| **Secret polls show only the lowest answer.** Each answer is seen by the person who gave it. The group sees who has answered and, once everyone has (or the poll closed with three answers or more; with two of a bigger group each would learn the other's), only the lowest option picked. Once anyone has answered, no option can be taken away, and one that has closed stays closed, or the asker could work out whose answer was whose. A secret poll can never be opened up, and one answered in the open cannot be made secret | The budget poll from the social design: nobody has to say out loud that they can spend less. The most private choice wins, so secrecy only ever tightens                        |
| **Packing ticks are your own.** On something each of you brings, nobody else sees whether you have packed it. Something one of you brings for everyone is taken on by name                                                                                                                                                                                                                                                                                                                                                             | Nobody needs to watch a friend's packing                                                                                                                                        |
| **Costs are for planning, not for settling up.** A booking has a cost for each person or for the group, and the plan adds them up per person                                                                                                                                                                                                                                                                                                                                                                                           | Expense splitting was left out of the plan with AM. No "who owes whom", and no "who did most"                                                                                   |
| **Needs you** shows polls you have not answered and things you took on that are due within a week                                                                                                                                                                                                                                                                                                                                                                                                                                      | The plan should come to you when it needs you, and stay quiet otherwise                                                                                                         |
| **Your part goes with you.** Leaving the trip takes your votes, ticks, replies, notes and ideas. Bookings, to-dos, packing, polls and questions you added stay with the group, with no name on them, and anything you took on goes back to nobody                                                                                                                                                                                                                                                                                      | Same principle as the log: what you said leaves with you, the group's shared work does not vanish with one person                                                               |
| **The phone is the first copy.** Changes are saved on the phone and sent in order when there is signal, with ids made on the phone so sending twice changes nothing                                                                                                                                                                                                                                                                                                                                                                    | Plans get made on trains and planes too. The same send queue as the trip log ([trip-sync.md](trip-sync.md))                                                                     |

Nobody is ranked: the plan never counts who did what, who voted most, or who answered last.

## What lives where

- `trip_routes`: one row a trip, the cities in order with days in each, the start date, and who
  changed it last. Changed only through `set_trip_route()`, which checks its shape. `ways` is how the
  route is travelled: a last night back in the first city, moves by night, cars rented, how far
  a long trip is fixed, who skis on a ski week (`ways.ski`), the wedding it is around (`ways.wed`), and whether it is on hold or called off (docs/changing-a-trip.md; `plWaysOfPhone` in `src/plan.js`). Null until a phone has said, and then
  each phone keeps its own.
- `trip_plan_items`: everything else, each with a `kind`: `idea`, `poll`, `booking`, `todo`,
  `pack`, `note`, `question`. Each kind uses only its own fields (a check says which).
- `trip_plan_options`: a poll's options, in order. For a secret poll, lowest first.
- `trip_plan_votes`: "I'd go" on an idea, or one answer to a poll.
- `trip_plan_ticks`: "packed", on something each of you brings. Seen by you alone.
- `trip_plan_replies`: replies under any item. Removed by their author, never rewritten.
- `trip_parties`: the days you come and go, at what time and which airport if you say so, and how many
  come with you (see "Coming and going" and "Landing and leaving" in [group-ease.md](group-ease.md)). A shared booking's cost is divided by these heads.
- `trip_tells`: what one of you chose to tell the others about food, work hours or a gentler pace
  (see "Good to know" in [group-ease.md](group-ease.md)).
- `trips.plan_version`: counts up with every change, so a phone fetches the plan only when
  something changed.

## What the app asks for

- `trip_plan(trip, version)`: the whole plan in one answer for a traveller, or
  `{version, same: true}` when nothing changed, or null for anyone else.
- `plan_secret_results(trip)`: who has answered each secret poll and, when allowed, the lowest
  answer. Already inside `trip_plan`.
- `set_trip_route(trip, cities, starts_on, ways)`: returns the route's new revision. Without `ways`,
  as an older app calls it, they stay as they are.
- `trip_needs()` now also returns `polls` (open, not answered by you) and `due` (taken on by you,
  not done, due within seven days or overdue).
- Tables written directly, with ids made on the phone through `?on_conflict=id` and
  `Prefer: resolution=ignore-duplicates`: items, options, votes (`on_conflict=item_id,account_id`),
  ticks and replies.

## Limits

1,000 items on a trip, 12 options on a poll, a poll closes within 60 days, 40 cities in a route
and 1 to 60 days in each, 500 replies from one person on a trip and 30 in ten minutes. Titles are
up to 200 characters, notes up to 2,000, replies up to 1,000, all plain text.

## Decisions made while AM was away

Taken as recommended, and easy to change:

1. The route is the group's, last change stands, rather than one person owning it.
2. Plans are travellers only, with no setting to show them to viewers.
3. Bookings, to-dos and packing are anyone's to change; ideas, notes, polls and questions are
   their author's.
4. Secret polls show only the lowest answer, once everyone answered or the poll closed with two
   answers or more.
5. Leaving takes your votes, ticks, replies, notes and ideas; shared work stays without your name.

## Not built yet

Reminders by email, attaching files to bookings, and splitting costs (left out on purpose).

## One shared day

The route says which city; a day says what you do there. `src/dayplan.js` keeps the days the same
on every phone:

- Days are filled by the app from each phone's saved places until one is set by hand in "Stops and
  times", or the group taps "Share our days". Set days are in `S.agreed`, counted from the city's
  own first day, so a new start date moves nothing inside them.
- Shared, a day is one row of `trip_days` and changes through `set_trip_day()`. The last change to
  a day stands, and the others are told who made it. New days on a longer trip are filled once, by
  the phone that changed the route.
- Where you stay is shared a city at a time, only by its own tap, in `trip_stays`. A friend's own
  stay is never replaced by it. "Stop sharing" takes it back for everyone who has not kept it.
- A booking has a time and who is coming. Nobody named means everyone. Next up shows it only to
  the people coming.

- An idea goes onto a day from the Together tab ("Pick a day"). A stop just given a time moves after
  the stops that belong earlier in the day.
- A friend who joins with nothing planned on their phone gets the trip's plan on it, so Today and
  Next up work there. A phone that plans something else is asked first.

On trip days the Trip tab always opens Today, at the top of the page. `tests/fourfriends.test.mjs`
lives through the Japan trip as friends, from the invite to the story.

Travellers only: viewers never see where or when the group will be somewhere.
