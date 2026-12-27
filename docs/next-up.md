# Next up, tickets and what to bring

Three pieces of Today (the Route tab during a trip), all kept on the person's own phone and all
working with no signal.

- **Next up** (`src/nextup.js`): one line at the top of Today. The next thing with a time leads
  from three hours before (a ticket, the travel day's train, the flight home, a meeting point);
  until then it is the next stop not yet behind you; in the evening, tomorrow's first stop.
  On a day the group agreed on, their order stands: breakfast before the 1 pm ticket while there
  is time for it. A stop 90 minutes past its time is behind you, logged or not. On the day you
  land, and after the day's train, the stay comes first ("Drop your bags"). The group's train and
  flight bookings give the travel day and the last day their times.
  "Leave by" is the walk or ride plus ten minutes, or the travel day's own sum for a train. "Done"
  moves on (`tr-nextup:<day>`), as do "I'm here" in the log and a place ticked as visited.
  Through the day, from waking up to bed, it also says:
  - _the first stop_: about when to be there (before the crowds, else its best hour), when to leave
    the stay, and the evening before, when to be up. It is a guess, so it always says "about";
  - _a first stop hours past its time with nothing ticked_: "Been here yet?", so a morning place
    does not stand there all day unnoticed;
  - _between two cities_: "On the way to Kyoto", when it gets in, then the stay;
  - _no time for the train or the flight home_: it asks for it, first thing that day. "Skip" ends it;
  - _after the evening's last timed thing_: "Back to" the stay with the last ride, for four hours.
    Within 15 minutes of a leave-by, every screen but Today carries it in the header bar
    (`nuGoing`, drawn by `brFlag`); a missing thing keeps the bar and takes the leave-by into its
    second line.
    Trips that move differently:
  - _by car_: `tvBy` reads what a move goes by; a drive has no train to ask for, says when to
    leave and any clock change, and starts its road when "Done" is tapped. In a town where a car
    is the way, or on a road trip, legs are by car and "Go" opens driving directions;
  - _far out of town_ (over 75 minutes each way): "A day trip · leave by 8 am", then the way back;
  - _`reach` on a place_ (`by`, `min`, `way`, and for a base beside it `far`, `near`, `nearWay`):
    how you really get there where no estimate fits, such as Machu Picchu or Zion's shuttle.
    `before` and `sleep` say "Sleep in Aguas Calientes" for a slot too early to reach that morning,
    until a stay ticket for the night before is added. That ticket is then where the day starts;
  - _`data/reach.json`_ (43 places): the published time from town to a place out of town, with the
    page it comes from. It shows without "about" ("45 min by JR rapid train from Kyoto Station"),
    and on the place's own page with a link. The leave-by takes the longest published time, plus a
    rough ride to that station and `on`, our own minutes for the last walk. It counts only when the
    other end is in that town; every other leg keeps "About". To add one: minutes the page says,
    never a guess, then `node scripts/check-data.mjs`;
  - _a flight in the middle of the trip_ gets a leave-by like the one home.
    When the day goes wrong:
  - _late_: "go now, there about 9:10 am" once the leave-by can no longer be kept;
  - _a ticket already begun_: "Now", for up to four hours, unless the next timed thing is near;
  - _a stop left behind_: "Been here yet?" with "Skip it", counted from the last tick;
  - _a missed train or flight_: "Missed it?" gives the steps and takes the next one's time
    (`nuRebook`), and the day follows it;
  - _the last morning_: a stop that leaves no time for the flight is not offered.
    A place with a ticket goes on the ticket's day (`tkDays`).
- **Tickets** (`src/tickets.js`): pictures and booking numbers, big on a lit screen in one tap.
  The list is `tr-tickets` in localStorage, the pictures are in IndexedDB `tandem-tickets`.
  Nothing is uploaded; "Send" uses the phone's share sheet. A train or flight ticket sets the
  day's train or flight. One for a place the guide does not know can be given an address ("Where is
  it?", Photon, one search a tap), kept as `spot`, so it gets a "Go" and a leave-by too.
- **What a ticket settles** (`tkTrip`, `tkFlights`, `tkBed`, `tkRides`, `tkToBook` in `src/tickets.js`): a
  booking kept here ticks off its row in the Book step and Ready to go, takes its sight out of "must
  book", and shows its time on the day plan. Only this trip's tickets count, so an older trip's do not.
  A trip with no dates, or moved away from its bookings, is offered the first night booked (else the
  first flight) as its first day; it is never set without a tap.
- **Paste a booking** (`src/booking.js`): copy a flight, train, hotel, table or entry confirmation,
  paste it, check it, keep it. `cfRead` works it out on the phone by rules: no server, no AI, and
  the text is never stored. "Find on the map" is its own tap and sends only the address or name.
  What it can't settle it asks, with the choices as buttons, and keeps nothing until answered: 05/06
  with no other clue, a "7:30" with no am or pm, a weekday that doesn't match, several times with no
  labels. A blank name or time stays blank. There-and-back is two tickets; the same booking pasted
  again updates its ticket. A hotel found on the map becomes the stay if its city has none.
  The shapes it reads are in `tests/booking.test.mjs`, all invented: add one there first when a real
  one is misread, with its names and codes changed.
- **Bring** (`src/bring.js`): at most five things the next outing asks for, plus your own, each
  "Have" or "Don't". A "Don't" puts a bar in the header of every screen until it is "Got it",
  "Go without", or the outing is over. A ticket for later today is asked for before you leave the
  stay. Marks are per day in `tr-bring`, and past days are dropped.
  "Have it all" ticks the rest in one tap, and under "Been here yet?" the list waits folded.

- **Big view** (`src/bigview.js`): Next up on the whole screen, to read at arm's length: docs/big-view.md.
- **Hear it** (`src/hear.js`): the same, said out loud on one tap: docs/hear.md.

The icon on the home screen opens on Today during a trip: docs/home-screen.md.

What an outing asks for comes from data the app already has: booking rules, manners, swimwear and
trail shoes, rough rides, and the usual weather that month. Nothing here sends a notification; the
times can go into the phone's own calendar instead (`src/calalert.js`, docs/locked-phone-alerts.md).

## The first and the last day of the plan

`src/edges.js` fits both to the flights, before the trip and during it:

- the last day ends at the leave-by (`lvPlan`), less half an hour for the bags; the first starts
  after the border, the ride in and the bag drop;
- the landing time is typed on the day's card or in Body clock. With one flight ticket around the
  first day it is a guess from the take-off, the hours in the air and the clocks, and says "about".
  Two flights mean a change on the way, so there is no guess;
- a flight that lands the day after the trip's first day leaves that first day "in the air";
- a trip dated from the take-off whose flights all land the day after offers to start on the landing
  day (`feMoveOn`): one city day fewer, the set days shifted, the group told, one Undo;
- what does not fit moves to a full day where that loses least, else it is under "did not fit";
- days set by hand or shared are never changed. They say "This day holds more than fits";
- once the trip has begun, the other days are not reshuffled.

On a shared trip the first and last day are your own (`rdDates().last`, against `all` for the
group's): see "Coming and going" in [group-ease.md](group-ease.md).

## What friends booked

A booking in the group's plan that is ticked as booked counts on every phone it is for (`tkGroup`,
`tkGroupDay` in `src/tickets.js`): the Book step, Ready to go, the folded day and Today's stops all
read it. A place booked for 1 pm shows its hour on Today and stands where 1 pm falls (`dyToday`).
When the route moves before the trip begins, the shared trip's own dates follow (`plMoveTrip`).

## Festivals

A festival in a city's `events` may carry (`hdFest*` in `src/holidays.js`):

- `on: [{ from, to, what, sub, start?, end? }]`, the days it is on: month-day when they are the same
  every year (`07-17`), a full date when they were announced for one year (`2027-04-13`). They show on
  that day's card, in Ready to go, on Today, and from 3 pm the day before. A stretch longer than five
  days is named once, on your first day in it.
- `usual: [first, last]`, the month-days a moving festival can fall on. In a year with no dates in `on`,
  Ready to go and the city page say "2028 dates not out yet". No day is ever marked on a guess.
  Festivals that follow Easter are filled in ahead, since Easter's date is known.
- `indoors: true` on a day when nobody may go out (Nyepi in Bali).
- Stretches two weeks or more apart (the Full Moon Party, Heidelberg's castle nights) are read as separate
  nights: the city page lists up to three, or just the next one.
- `usual` is not used beside a month-day stretch, so keep a fixed day (New Year on the beach) as its own
  festival.

A festival with `start` and `end` clashes with a day whose stops are over 25 km away, or fill the day,
in those hours. The card says so and offers to swap with the nearest day that fits: no booking or
flight on either day, no door shut, no new clash. Undo puts both back, for the friends too.

Each autumn: `node scripts/check-data.mjs` lists the festivals whose last known dates have passed. Look
the new ones up on the organiser's or the tourist board's page, and add them; leave the year out until
then.

## Long roads

`src/roads.js`, from `data/roads.json`:

- **The way to the airport** when a town has none (`airports`: 46 towns, minutes by road). The last
  day counts it in, so a 5 pm flight from Calgary says when to leave Jasper. A rental car goes back to
  the airport it came from; a town visited on its own uses its nearest.
- **A drive with sights of its own** (`drives`: Banff to Jasper, both ways). The travel day opens with
  the stops, where there are toilets and food, where fuel is, and where the signal ends. Next up asks
  for an early start and then names the next stop by the clock, so it works with no signal. The sights
  on the way are left out of both cities' days.
- **Roads closed to cars**: a place with `reach.park` in its city file (Moraine Lake) is left for by
  way of that car park, and Go drives there.

To add a drive: two city ids, minutes, the stops in order with minutes from the start, and a source.

## Nights on the way, and islands

Night trains and buses are in `data/moves.json` under `nights`: for each pair, the usual evening departure
and minutes from each end (`go`), the fare where one is published, and the page it comes from.

- **By day or by night** is a choice under that hop on the Trip tab, kept in `S.nights` as `"from>to"`. An
  evening ticket for that date turns the night on by itself. A connection of ours that already goes
  overnight counts as one too.
- The travel day is then a full day where you are, without the bags (`night` in `rdDayList()`, not `to`).
  The next day starts on board: "On the way", then "Drop your bags". The list of days keeps its length;
  one hotel night goes.
- **Not every night**: `days` lists the evenings it goes from each end (0 is Sunday) and `off` the
  stretches with no train (track work). On such a date the choice is greyed out and says why, and the
  move counts as one by day (`nightOff()`), unless you hold an evening ticket for it.
- `rough: true` marks times we pieced together or took from an older page; the app says so.
- **Look again every December and June**, when Europe's timetables change. Left out in December 2026:
  Vienna to Rome (sources disagree on its 2027 dates), and India's Rajdhani trains that leave before 5 pm.
- Before a time is typed in, the usual one is shown as usual, never as yours.
- **Islands**: `isle` in `data/costs.json` says a city is reached by `boat`, by `air`, or by `both`, so no
  train or drive is offered. A place on an islet of its own has `reach.by: "ship"` in its city file and is
  never a walk. Those minutes, and the ferry to the airport for Koh Tao and Koh Phangan, are our own
  estimates.
- **Alone**: "Let someone know" says the ride and when it gets in, on the evening and until you are there.

## Dark, cold trips

`src/winter.js`, loaded late. Guard: `tests/winter.test.mjs`.

- **Short days**: under nine hours of light (`WN_SHORT`), an outdoor stop starts once it is light, a
  sunset stop follows the real sunset, and a day trip leaves at most 90 minutes before sunrise. The plan
  says the hours of light under the city's name.
- **After dark**: `night` in `data/winter.json` marks places that only happen in the dark (the northern
  lights). They sit in the evening beside a day's stops, on the first full evening, so a called-off night
  has others after it. `hours` holds winter opening hours, with their source.
- **Tonight's sky** is cloud over the city's dark hours, from Open-Meteo. It says how clear, never that the
  lights will show: nobody can promise them, and the app must not.
- **Roads** (`src/winroads.js`, `data/winter-roads.json`, guard `tests/winroads.test.mjs`): Canada by
  province, Finland, Sweden, Norway and Iceland. The official road map and alerts come first on a winter
  day out of town and on a drive to the next city, with "If one closes" and one tap to swap days. Tire rules
  sit in the Practical tab and, when the trip has a car, in Ready to go. Every rule names the official page
  it came from; read them again each autumn. The app never says a road is safe or open.
- **Aurora forecast**: `wx.sky` in `data/wx.json`.
- **Your own car**: `S.wheels` lists cities where you rent one for the days out. It changes the times, the
  cost and the way to the airport.
- **A tour that moved**: "Called off, or moved?" on a ticket for a guide place puts it on another day.

## Gentle days, and a day the group splits

For trips with older parents, or anyone who tires early (`src/gentle.js`, `S.gentle`). Picking "parents" in
Help me choose, or asking for it in plain words ("my elderly parents"), turns it on, with one Undo.

- **Fewer hills**: a day has at most one real climb (`legs[0] === 2` in the city file). With easy ways up on,
  anything over four minutes on foot to a real climb is a ride (`EZ_UP_MAX`).
- **Rest**: `gnRestAt` puts it after lunch, or at the end when going back to the stay would cost too much
  riding. Next up shows it (`gnRestNext`). The first stop is not before 9 and a day trip leaves at 8.
- **Some go on** (`gnPartSheet`): while some rest, the others pick a short stop near the stay that no other
  day has, and a time to meet. It is kept for that day in `tr-apart:<day>`; the plan itself does not change.
  "Tell them" only opens the phone's share menu.
- **Help at stations and over-65 prices** (`src/senior.js`, `data/senior.json`): only what the operator's own
  page says, with who does not qualify. The trip's cost never changes. Check prices, phones and notice times
  once a year.
- **Medicine** (`mdDue` in `src/meds.js`): asked for in Bring when the time set falls while you are out. It
  repeats what the traveller typed. It gives no advice on doses or times.

## With a baby

`S.kids` is `'baby'` (under 2), `'small'` (2 to 5) or `'big'` (6 to 12). `kdNaps()` is the first two.

- A baby is not one of `S.people`: no seat, no bed. `kdLap()` adds a tenth of a fare on flights abroad.
- The evening is bedtime: `timeRank()` moves a place that is open by day to after the nap
  (`kdAfterNap`), and the plan never offers one that only lives at night (`kdBedtime`) or a long lunch
  booked ahead. Saved places stay.
- `data/baby.json`: strollers on board, child seats in taxis, where to feed and change, what one place
  asks of a baby. Only from an official or operator's page, with that page. A country that is not in it
  says "not checked yet" in the sheet (`src/baby.js`).
- "With a 10 month old" in the search is `lmKids()` in `src/soon.js`, read before lengths and dates.
- Nothing here gives medical advice: the vaccine row repeats travel.gc.ca and sends you to a doctor.

## With teenagers

`S.kids` is `'teen'` (13 to 17). Teenagers count in `S.people`: a full seat and an adult's cost.

- **Days**: one quiet sight a day (`tnQuiet`: museums, churches), also for 6 to 12. What teenagers like comes
  first: `teens` in `data/kids.json`, else the build's own guess (`teenSights()` in `scripts/build.mjs`).
- **Mornings**: the first stop is at ten or later, a day trip leaves at nine, and "go early to beat the
  crowds" is not said.
- **Split up for a bit** (`tnPartSheet` in `src/apartsheet.js`): where and when to meet, on one phone, from
  11 am to 6 pm. A shared trip opens the group's own way instead (`src/split.js`).
- **Child prices** (`data/teen.json`): the age limit and both prices, only from the operator's own page. Only
  London and trains in the UK so far. Ages are never asked for, and nothing comes off the trip's cost. Read
  them again every year.
- `treat: 1` on a place: good, but dear or far out. It is offered and never put in a plan by itself.

## A trip with a wheelchair

For a traveller who uses a wheelchair (`src/chair.js`, `S.chair`). Asking in plain words ("Paris with a
wheelchair"), Trip settings or the Easy on the legs card turns it on. It is separate from Gentle days: it
changes which ways in and rides are used, not how full a day is.

- **Ways in** (`whLevel`): 2 no steps, 1 partly, 0 steps only, `null` not known. The sight's own page
  (`data/chair.json`) wins over mappers (`data/access.json`). Days leave out level 0 and name what was left
  out; a place you saved stays, marked. `null` is always said as "Way in not known", never guessed.
- **Help asked in time**: airline and airport 48 hours, trains a day ahead. Ready to go has it early, Today
  repeats it the day before a train and in the last three days.
- **Rides**: buses with ramps where the metro has stairs (`by` in the city's entry).
- **Adding facts**: only from the operator's or sight's own page, with its address. Leave out what you could
  not read. Check them once a year; `recheck` on an entry makes `node scripts/check-data.mjs` warn after its date.
- **Wrong mapper records**: a name can match the station next door. `scripts/fetch-access.mjs` drops those
  (`wrongThing`), and `"recheck": true` in `seeds/access/request.json` reads every kept record again.
  Anything left goes in `fix` as `null`.

## A wedding

A trip around one fixed day (`S.wed`, `src/bigday.js`; the group's, as `ways.wed`). Search "siena wedding
june 19 for 4" or "wedding in Tuscany", or add it in Trip settings.

- **Its date never moves with the trip.** What no longer fits is said over the days (`wgWarn`), at most
  two at a time, with one tap to put it right: outside the trip, on a travel day, more than 70 km from
  where you sleep, landing the day before, a friend who lands too late.
- **The days follow** (`wgFit`, in `feHours`): a calm morning until it is time to get ready, a free
  evening before when there is a dinner, and a start at 11 the day after, or later after a brunch.
- **Next up** says when to leave (there 30 minutes early), then "Until 1 am, then your driver", then the
  way back, also after midnight when the date has changed (`wgNow`). No start time known: 4 pm is
  assumed, and the card says "we think".
- **The ride back** is the one thing that keeps asking: in the day, Ready to go, and the evening before.
- Customs are written for Italy only, each with its page. Elsewhere the sheet says to ask the couple.
- It never enters a shared link.

## A cruise

The ship is the hotel, and every port is a few hours that end at a set time (`src/cruise.js`,
`src/cruisecard.js`, `src/cruisesheet.js`, `data/ports.json`; tests in `tests/cruise.test.mjs`). `S.cruise`
holds the ship, its day, its hours and one entry per day at a port or at sea. It goes with a shared trip's
route (`ways.cruise`) without the fare, and never in a shared link.

- **Where it sits**: inside the stay it sails from and comes back to, with a night there first. It has its own
  date, so moving the trip never moves it; what no longer fits is said above the days, with one tap to fix it.
- **A port day** ends at the hour to turn back: on board an hour before the ship leaves (or the time typed),
  less the longest ride published, less half an hour to spare, an hour by train or after a long ride, and half
  an hour more where small boats go ashore. Places fill only the hours that leaves; saved ones lead.
- **Not confirmed** is said wherever `min` is missing: the plan then allows an hour. Never guess a ride there.
- **Next up**: board, turn back, back on board, then what tomorrow is. An hour before turning back it leads
  over the next sight. Late, or the ship gone: who to ring, in order, and where to meet it.
- **At sea** nothing nearby, no emergency numbers of a city, no hotel lines.
- **Costs**: no hotel on board, the line's nightly charge (MSC, Mediterranean), half a day's spending in each
  port (our guess), and the fare once typed.
- **A new port**: add it to `data/ports.json`. `go` is the way to a city of ours. A port with no city takes
  `like`, a city whose country help is right, or `advice`, Canada's page, where we don't have the country;
  `town` is then the way into the town by the dock and `see` what is there. `how: 'either'` where lines list
  the port as dock or small boat. Any other port can be typed by name.
- **`min`** only if it holds at every dock of that port: Skagway and Ketchikan have a far one, so they say
  "not confirmed".
- **Glacier days** (`views`) are days at sea with a name, kept as `{ sea: true, p }`.
- **`weeks`** are real sailings from Barcelona, Vancouver, Seattle, Miami and Whittier, offered as "Try a real
  week", or "Try one to Seward".
- **Papers**: Canadians need a passport for a cruise from the US; from Vancouver the US border is in the
  terminal. A country only called at by ship says "ask your cruise line" for its arrival form.
- **Ending in another port** (`end`): its city comes next in the trip, and the ship is the move between the
  two (`czHop`): no train to book, no ride to price. The day off the ship is the travel day. `czFit` adds the
  city with one day, or makes it the last night when the trip began there. `on` and `off` in a port's `go` are
  the coach that day, its minutes and its price; the price is in the cruise's own costs.
- **Look again every spring**: port shuttles, minutes, Greece's landing fee, nightly charges, coaches, piers on
  the lines' own islands, the example weeks.

Rules learnt the hard way (`tests/newkinds.test.mjs`):

- The ports' cities are kept for no signal with the trip's own (`portCities`). One that never loaded is
  left out (`portsSkip`) and never keeps the trip page shut.
- What is changed in the sheet is kept first, and the ports' details are fetched after.
- `gap` follows the dates (`czSync`), so a trip on hold still sails on the same day of the stay.
- When the trip isn't in the city it sails from, `czAway` names it and one tap adds it.
- An event of the ship says what it does (`verb`): "Gets in", "Be on board", never "Leaves".
- A trip sent as a link takes the ship, the van, night trains and ski days along (`shareWays`), never the
  fare or a wedding.

## A camper van

The van is the hotel, so the plan is about roads and where it may stand at night (`src/van.js`,
`src/vancard.js`, `src/vansheet.js`, `data/van.json`; tests in `tests/vantrip.test.mjs`). `S.van` says
whether the first and the last night are in a bed; it goes with the group's route (`ways.van`), never in a
shared link. Only New Zealand has been checked. Search "camper van", or tap "Going by camper van?" over
the days.

- **Roads** (`COSTS.van.legs`): the build finds the quickest way between every two cities over the roads in
  `data/van.json`, each with its source. Never the Crown Range: rental firms forbid it. A day of more than
  eight hours' driving is said, with where to sleep halfway. Without a van the same roads replace "Train
  or bus" where nothing better is stored.
- **The ferry** is a leg in `data/moves.json` like any boat, with `cars`: on the Wellington side each boat's
  minutes hold the drive after it, on the other side `ride` is the drive before it. A leg with `van` is
  only taken in a van.
- **Nights**: each city's council rule with its page. `unsure` = we could not read it (Christchurch, Franz Josef, Bay of
  Islands), and the app says so. A campsite is always the sure choice.
- **Warnings** (`vnWarn`): where vans start and end, Britz and maui's shortest hire, 25 December, a flight
  home before the depot can take the van back. At most one tap each to fix.
- **Recheck each spring**: ferry times (`sail` ends 30 April 2027), council rules, one-way fees, the green
  warrant.

## A ski week

For friends of different levels in a town with lifts (`src/ski.js`, `src/skisheet.js`, `data/ski.json`;
tests in `tests/skitrip.test.mjs`). `S.ski` holds how many ski for the first time, how many don't ski, and
the ski days once changed by hand. It goes with a shared trip's route (`ways.ski`), never who is who.

- **The days**: skiing on every day but the first and the last, an easy day together after three, a new
  evening each time. A day set by hand stays; only skiing may stand on several days of one city.
- **Who is where**: a black diamond for those who ski, a green circle for the lesson, a cup for whoever
  stays off the snow (somewhere new each day, never where it is shut), a flag for where and when to meet.
- **Only published hours**: lift and lesson times by date from the resort's page. A town without them says
  "Hours not checked". A price nobody published isn't guessed: the sheet names what is not in the total.
- **Seasons**: `months` also keeps summer lakes and huts out of a winter plan and skiing out of July, for any
  trip. `asked` skiing (Banff, Zermatt, Chamonix) comes into a plan only on a ski trip.
- **Search**: "ski whistler feb 6 week for 4 with two beginners and one non skier" opens the plan;
  "tokyo and hakuba feb 3 11 days for 4 with two beginners" a few days in the city, one between and the rest
  on the mountain. "Ski japan" gives a week in each of its towns; "aspen" says it isn't here yet.
- **After dark**: `night` holds the nights the lifts are lit and until when. It never moves the time to meet.
- **`open`** marks passes that don't sell out: there Ready to go asks for the lessons first.
- **Look again every autumn**: season dates, lift and lesson hours, lit nights, prices, rescue fees, the
  Niseko ski bus and the day of the Hakuba fire festival.

## Safari parks and small planes

Parks where a guide drives you (`src/safari.js`, `data/safari.json`; `c.safari` in the built city).

- **The day**: out at dawn, back for lunch, out again before dusk. No walks between places, no car app, no
  restaurants, no "What now?" stops nearby. After dark Today says to wait for a guide.
- **In season only**: `months` lists what happens in some months (the river crossings, July to October). The
  day plan leaves it out in the others, unless it was saved by hand. `treats` (balloons) are never put in a
  plan unasked.
- **Small planes** (a leg in `data/moves.json` with `mode: "flight"`): `ride` is minutes to where it leaves,
  `gate` how early to be there (both can differ by end), `kg` the bag limit with the hand bag counted, `rough`
  marks times that change by the day. A flight ticket for that day sets its hours. Bring then asks for a soft
  bag, and a passport when the leg crosses a border.
- **Insurance a country sells** (`cover` in `data/entry.json`): Tanzania sells it on two sites, by where you
  land first. It is always a thing to do, never a tip.
- **Look again every year**: park fees, bag limits, the insurance price and both sites.

## Today stays short

- A sight's name comes up once among the morning's lines. The switch "Go easy on my legs" waits in
  More for today, and "before 8 am" goes once it is 8.
- What to bring folds an hour after a stop has most likely begun, and when Today asks "Been here yet?".
- The body clock leads for two days, then waits in More for today.
- While the Trip page draws, `rdDayList()` and `cityAuto()` are worked out once (`dayMemo`), and the
  sun on a day is kept per place and date (`wnSun`). Anything new that changes while it draws and
  moves the days must join their keys.

## A trip decided days before

`src/soon.js`. Advice counted from months ahead only says "you are late", so rows ask how near the trip is.

- **Close** (`lmClose()`, first day within two weeks): the Book step gives the order, not dates. Permits say
  "Apply today" and how long they can take (`wait` in `data/entry.json`, whole days; `waitIs: "min"` when a
  permit must be asked for that long before). Saving up a little a week is gone.
- **Late** (`lmLate()`, the dates were picked 10 days or less before the first day, and it is within a week):
  flights, a bed and tickets lead Ready to go instead of sitting in "Already done?", and what a short trip
  can do without folds away. Laws, papers and medicines are never in that fold. When the dates were picked is
  kept on this phone only (`tr-dated`); a trip from before that was kept counts as planned long ago.
- **Night flights**: "Night flight? You land Sat 17 Apr" moves the first day to the landing (`feMoveOn`). The
  flight then leaves the evening before the trip begins, and that evening has its own card (`lmFly`), a line on
  home and an alert in the phone's calendar.
- **From home**: the first flight's alert and airport time go by the clock at home, not by the city it flies to.
- **The search** reads "lisbon friday 5 days" (`lmAsk`): one city with a day, a length or both.
- **Look again every year**: `wait`, Canada's urgent passport service, and how long a mail hold takes to start.

## Here for work

`src/busy.js` (what it does to the trip) and `src/workdays.js` (the sheet that sets it). Guard:
`tests/worktrip.test.mjs`.

- `S.work` is `{ on, days: { date: [from, to] }, pays }`, kept on this phone; friends on the trip get the hours only
  if you tell them ("Good to know" in [group-ease.md](group-ease.md)). A work trip with no
  hours on its dates is taken to be weekdays nine to five, without the day you land, the day you leave
  and public holidays there; moving the trip to other dates falls back to that guess.
- `bzOn(date)` is the hours taken, or null. Anything new that names an hour of the day should ask it.
- The days are dealt again (`bzPlan`): evenings first, from places good in the evening and within 12 km;
  then each free day on the side of town that holds the most. Days set by hand stay and say when they
  hold more than fits. Home by nine when there is work the next day.
- Next up says "Work, until 5 pm". Work is never in the calendar file: it is in your own already.
- What meetings need at the border is `work` in `data/entry.json` (`free` or `visa`), from
  travel.gc.ca, read for 12 countries in December 2026. Elsewhere the row links to the page.

## Boats between islands

`src/boats.js`, `data/moves.json`. The Greek islands first; any leg with `sail` gets the same.

- **The day's boats** come from published timetables: `sail: {fromId: [[time, minutes, company, first day,
last day, weekdays?]]}`. Boats that land in the small hours are left out. A tapped boat is kept as "My
  boat" and the road counts with its own hours. Outside those dates the app says so; it never makes up a time.
- **`season`** is the only stretch of the year a line runs (Mykonos to Naxos, Paros and Santorini).
- **Wind**: Open-Meteo's daily highest wind at three points on the way over, from the day before. Force 7 says
  fast boats may not sail, force 8 any boat. That line is our estimate: Greek sailing bans came with forecasts
  of force 8 to 9 and no rule by ship is published, so the words stay "may".
- **Back where you began** (`S.back`, `tripBack()`, `tripEnd()`): the last island has a move back to the first
  city and a last day there (`back: true` in `rdDayList()`), two days in `transferDays()`. Anything that asks
  "where does the trip end" uses `tripEnd()`, not `S.trip.at(-1)`. Asked once under the last island, not on
  trips with friends.
- **Every winter**: read next year's timetables on gtp.gr (`url` of each leg), Seajets and Blue Star, and
  replace the `sail` rows. The 2027 ones end 31 October 2027. Fares are "from" prices of December 2026.

## A day at a theme park

`src/parks.js`, `src/parksheet.js`, facts in `data/parks.json` (nine parks). A park is a whole day.

- **Onto a day.** A park takes one day; the other days fill themselves again (`fwPut`). Saving a park
  does not start "your own list" for the city. Without a day it gets the best one (`fwBest`): not the
  first or last, Tuesday to Thursday if there is one. Parks with `auto: false` (Japan) never come into a
  plan by themselves.
- **The hours** (`fwSteps`): gates before they open, one big ride, an early lunch, indoors through the
  heat, a meeting, rides again, lights, home. Next up walks them (`fwNext`); Done ticks a step, not the
  park. The town's crowds, kitchens and last trains are quiet that day.
- **Tickets.** `BW_OPEN` has the day they open (`mo`: months ahead). Their price is in the trip's total.
- **Said to be missing.** After `until` in the data, prices and hours "may not be out yet". `via` links the
  page a figure was read on when the park's own would not open.
- The scenes are ours. No park's castle, characters or signs.

Recheck each spring: prices, line-skipping rules, last trains, rides that are shut.
