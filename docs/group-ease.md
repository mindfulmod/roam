# Easing a trip with friends

On the trip itself, the travellers of a shared trip get five small helps inside the Today card
(and at the top of the group's plan). The rules are in the database
(`supabase/migrations/20261206000100_group_ease.sql`, tested in `supabase/tests/99_group_ease.sql`);
the screens are in `src/groupease.js`.

Why these four: surveys of friend-group trips put money first (Experian 2025: over half of
Gen Z and millennials have had a money disagreement with friends on a trip; YouTrip: 1 in 3
argued over expenses, late repayments and wrong sums the top triggers, the "accountant" chasing
for days; CardRates 2026: 66% travelled with someone on a smaller budget, 70% of them felt
tension). Next come different energy and pace, decision fatigue, and splitting up and finding
each other again.

| Help              | What it does                                                                                                                                                    | Privacy                                                                                                                                         |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| **Energy today**  | Each of you taps Gentle, Usual or Big day. Once everyone has, the group sees the lowest: "Gentle day for the group", with Rest spots                            | Like a secret poll: your answer is yours alone, the group sees who answered and only the lowest, never whose. Today, yesterday or tomorrow only |
| **Meet again**    | Split up for a few hours: pick the stay, one of today's stops or where you are, and a time. Everyone sees a ticket with the time, Go, "I'm here" and "Late +15" | Travellers only. Whoever set it removes it. No live location, ever                                                                              |
| **Split up**      | Name the ways to go beside the meeting point. Each of you taps one, On my own or Resting. Next up follows your half, then says when to leave to meet            | Travellers only. Only you say where you go; saying nothing is "Not said yet". No positions, no "seen"                                           |
| **Even up**       | Add what you paid and for whom. Each of you sees only your own lines ("You send Sam ¥3,200"). "Sent it" adds a paid-back row, so it evens itself                | Travellers only. Never who paid most, no totals per person. Rows are never rewritten, only removed (by who added or paid)                       |
| **Ask the group** | In What now?, a 30-minute poll of the top three places, shown in everyone's Today. Or Pick for us, at random                                                    | An ordinary poll of the plan                                                                                                                    |

Plus a small **New** on what friends added to the plan since you last looked (kept on the phone).

## Split up and regroup

`src/split.js`, `supabase/migrations/20261223000200_split_and_regroup.sql`, tested in
`supabase/tests/99_split.sql` and `tests/split.test.mjs`. A split hangs on its meeting point, so
there is always a where and a when. While it lasts, on your own phone:

- **Next up** shows your half's place, then the meeting once it is 45 minutes from time to leave,
  counted from your half's place. A split set the evening before starts in the morning. A ticket or train of your own still comes first when sooner.
- **Bring** adds a way into the stay and a charged phone.
- **Even up** starts a cost with the people in your half; one tap brings the others in.
- **The log**: a stop someone in another half logs is marked "I wasn't there" for you. "I was
  there" puts you back, and the phone does not ask again.
- **Back by** (`src/solo.js`) is offered from 5 pm to someone on their own.
- If someone is not there 30 minutes later, the card already says what to do: back to the stay, or
  stay put and call.

"We're back together", from anyone, ends it. So does an hour past the meeting time, or removing the
meeting point.

## Coming and going

`src/comego.js`, `supabase/migrations/20261225000100_come_and_go.sql`, tested in
`supabase/tests/99_come_and_go.sql` and `tests/reunion.test.mjs`. On a big trip people land and
leave on different days, and some come without a phone. Each of you says, once, on Together: the day
(and time) you get there and go home, and how many grown-ups and children come with you.

- **Only you say it, only travellers see it.** Children are a number, never a name or an age. It
  goes with you when you leave the trip, and it is in your copy of your data.
- **Your phone follows your own days.** Before you join, Home and Trip say when; the day itself
  opens with your arrival, with what the others are doing below it. Your last day is your own
  flight. After it, "You're home", while the others go on.
- **The others** see "Elena joins today, 3:20 pm" on the day, and nothing else.
- **Energy** is asked only of those there the whole day, so nobody waits for someone in the air.
- **The log** marks a stop on a day you were away as "I wasn't there".

- **One flight moves one person.** "Night flight?" on a shared trip asks "Only me" (your own first
  day) or "All of us" (the trip's). A flight out in the evening has its card and its alert for
  whoever joins later too (`lmFirst` in `src/soon.js`).
- **Home early**, you still can't move or take out a city the others have reached (`ltStuck`).

## Landing and leaving

`src/meetup.js` (what is known, and the line), `src/meetupsheet.js` (the drawing, opened by a tap),
`supabase/migrations/20261225000300_landing_and_leaving.sql`, tested in `supabase/tests/99_landing.sql`
and `tests/meetup.test.mjs`. Friends rarely sit on one plane, so the first and last day belong to each of
you and to the group.

- **Your flight shapes your days, on your phone** (`feDays` in `src/edges.js`). On a day the group shares it
  moves nothing: stops over before you are in town say "Before you're there", and Today leaves them out.
- **Nobody knows it until you say so.** "Tell the group" under the flight time is off by default, and asks
  which airport where a city has more than one. Told are the day, the time and the airport, never the airline
  or the flight number. Change the time and they have the new one; switch it off and it is gone.
- **Together from / until** (`muAt`): when the last of those who can still join the first day (in town by 6:30 pm)
  is in, without bags; on the last day, when the first of those leaving after noon has to go. A later landing
  or a dawn flight doesn't hold up the rest.
- **Ride together**: the same airport, out of it (or setting off) within 45 minutes (`muRides`).
- **The group's own first and last day** hold what fits those hours (`muHours`) when the days are shared and
  everyone has said. Told later, nothing moves by itself: the line says so, and "Fit it for everyone" does it,
  with Undo. What doesn't fit goes to a day with room, else to the list below the days.
- **Meet here at 6 pm** sets an ordinary meeting point at the stay, from two days before. Next up doesn't
  send someone there who is still in the air.
- A flight booked for the group counts as told, for whoever is coming on it.
- Times in town are estimates: an hour at the border (half an hour at home), the slow end of the easy way in, and
  half an hour for the bags.

**Heads, not phones.** `cgHeads` is you plus who you bring. A shared booking and a new row in Even up
are divided by heads, so a house for ten is a tenth each even with seven phones. "Split it another
way" gives anyone more or fewer shares (`trip_spends.shares`); you see your own part before adding.
Still never who paid most, and no totals per person.

**Many asking to join** are one card, "Yes to all 4", each named, with "One by one" under it. Every
traveller still says yes first.

Leaving the trip takes your energy answers, your days, marks and where you said you were going; meeting points and money rows stay with
the group without your name, so the sums still hold.

## Good to know

`src/tells.js`, `src/tellsheet.js`, `supabase/migrations/20261225000200_shared_ways_and_tells.sql`,
tested in `supabase/tests/99_tells.sql` and `tests/sharednew.test.mjs`. Three things about yourself
that make a shared day go wrong when nobody knows: food you can't have, the hours you work, and
step-free ways in or gentle days.

- **Nothing is told by itself.** Each has its own switch, off until you turn it on: on your food card,
  in Work hours, or under "Mine" on Together. Off again, it is gone from everyone's phone.
- **Travellers only, until the trip is over.** Viewers never get it. Then the database hands it out
  to nobody else, the daily tidy-up deletes it, and phones forget their copy (`gkForget`).
- **While it is on it follows your phone** (`gkKeep`). Another phone of yours without the food card
  never empties what you told.
- **What friends' phones do with it**: day plans, places, menus and What now? leave out or mark what
  clashes; Today says "Noor works until 1 pm"; the days look for step-free ways in or keep gentle.
  Their own rows (pens, the airline meal, the wheelchair's train) stay yours alone.
- **Sharing your days never tells your work hours**: a shared day is made as if there were none
  (`dyFreeze`), because one place an evening says a lot by itself.

A boat or train time picked on one phone stays there until "Tell the group" (`tvTellHtml`), which adds a
booking with the day and the time.

AM decided in November to leave expense splitting out. On 6 December, with research pointing at
money as the top friction, the light even-up was proposed and built as recommended while AM was
away. To switch it off, drop the "Even up" rows in `geBoxInner` and `geTogetherHtml`.
