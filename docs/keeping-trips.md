# Keeping a trip from getting lost

Checked 23 December 2026. Code: `src/app/00-keep.js` (two tabs, failed saves, unknown places),
`src/keep.js` (copies). Tests: `tests/keep.test.mjs`. Pictures: `node tests/shots-keep.mjs <folder>`.

Until there are accounts, everything planned here lives only in the browser it was planned in:

| What                                               | Where                                   |
| -------------------------------------------------- | --------------------------------------- |
| Plan, saved places, notes, stays                   | localStorage `roam-atlas-v1`            |
| Trip log                                           | localStorage `roam-trip-log`            |
| Tickets, spending, door notes, passport date, more | localStorage `tr-…`, `rm-door:…`        |
| Ticket pictures                                    | IndexedDB `tandem-tickets`              |
| Log photos                                         | IndexedDB `roam-trip-photos`            |
| Earlier copies                                     | IndexedDB `tandem-copies`               |
| Trips with friends, unsent changes                 | `tandem-trips-v1:…`, `tandem-trip-files` |

## Every way it can be lost, and what happens now

| How                                    | Before                                | Now                                                                                       |
| -------------------------------------- | ------------------------------------- | ----------------------------------------------------------------------------------------- |
| Safari, seven days of use, no visit    | All gone, no word                     | Can't be stopped in a tab. The reminder says so; the icon or a copy is the way            |
| Phone out of space, browser clears     | Asked to be kept only from the icon   | Every browser with something to keep is asked for lasting storage                          |
| Lost or new phone, other browser       | A backup of the plan alone            | A copy with tickets, pictures, log and photos                                              |
| Private tab, data cleared by hand      | All gone                              | Same. Only a copy helps                                                                    |
| Two tabs open                          | The last one to save wiped the other  | Both are merged, change by change; notes of both are kept                                  |
| Storage full or refused                | A short message, or none at all       | Forecasts make room; else a bar on every screen until it is saved, and a warning on leaving |
| Plan text that can't be read           | An empty plan, written over the old   | Set aside (`tr-bad:…`), and "Get it back" from an earlier copy                             |
| Ticket list that can't be read         | Its pictures were deleted as leftover | Nothing is tidied away while a list can't be read                                          |
| Tidying while another tab adds         | The other tab's new picture deleted   | Pictures younger than a day, or in an earlier copy, stay                                   |
| Update, or a tab left on an old one    | Places it didn't know were dropped    | Kept in `S.old`, back when a version knows them. The same for new settings                 |
| Opening a backup                       | Its notes and days replaced yours     | "Add what's missing" changes nothing here; "Use the copy" keeps an earlier copy first      |
| Taking a friend's trip over yours      | No way back                           | Undo                                                                                       |

## The copy

One JSON file, `{ app, schema: 2, lines: 1, at, changed, keys, pics, photos }`, one picture to a line so
that it can be made and read a picture at a time. It is the file the iPhone icon uses too
(docs/home-screen.md). It is not locked, and the sheet says what someone who opens it can read. Not a
password, because a forgotten one loses the trip too. Never in it: the sign-in, trips with friends, and
marks that only matter to one browser (`KP_STAYS`). A picture that can't be read is said on the sheet.
A file cut short is refused. Older backups (schema 1, the plan alone) and "Download everything" open too.

**Adding** (`kpFillKeys`): what is here stays; lists are joined by id; notes of both are kept; another
trip's cities go after yours, without its dates. Things taken out since the copy was made come back.
**Swapping**: what was here becomes an earlier copy first. With no room for that, nothing changes.

**Earlier copies**: made when the app opens (at most every six hours) and before a copy comes in. The
newest three, then one a day, ten at most, about a month. They hold things deleted since, which the
sheet says, with a way to delete them. They go with the browser's data, so they are no backup.

**The reminder** (`kpOfferHtml`): on the Trip page once a trip holds real work, never on its own days or
beside the offer of the icon. "Not now" waits two weeks, then four; the third time is for good. After a
copy it returns only when a lot was added and two weeks have passed.

## With accounts

The route and group plan of a trip with friends, and its log, are in the account. Tickets, door notes and the rest stay on the
phone by design, so a copy is still their only backup. `S.with` travels in the copy: signed in on the new
phone, the plan finds its trip again. Changes made with no signal and never sent are not in the copy.

## Only a real phone can show

- that Safari and Chrome say yes to lasting storage, and that it outlasts the seven days. WebKit names the
  [home screen icon](https://webkit.org/blog/14403/updates-to-storage-policy/) as a reason to say yes and
  promises nothing for a tab, so the app never claims it;
- that the share sheet offers Files or Drive for the file, and that Files hands it back;
- a copy with hundreds of photos on an older iPhone.

A new kind of note comes along by itself if its key starts with `tr-` and it is written with `lvSet` or
`keepWrite`, which also report a save that failed.
