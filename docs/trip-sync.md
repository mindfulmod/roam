# Logging a trip together

How the phones of everyone on a trip keep one shared log: stops, times, notes and highlight
photos, with no signal for hours at a time. The database half is in
`supabase/migrations/20261128000200_trip_log_sync.sql` (rules and tests: [data-model.md](data-model.md));
the app half is `src/tlsync.js` (the phone's copy, the send queue, turning taps into rows) and
`src/tlgroup.js` (the screens: which log, who is on the trip, suggestions, hidden photos).

Accounts have to be switched on first ([accounts-setup.md](accounts-setup.md)). Until then, and
for anyone signed out, logging works exactly as before: on this phone only.

## The choices, and why

| Choice | Why |
| --- | --- |
| **Each stop belongs to whoever logged it.** Everyone else suggests a change, which that person accepts or turns down | AM's rule: anyone adds to the log, others propose corrections. It also means two phones never edit the same row, so there is nothing to merge field by field |
| **Anyone on the trip can say "we've left"** for a stop that is still open, and the first time sent stands | The person who tapped "I'm here" may have run for the train; the group should not wait on them. A later tap never moves a time someone already set |
| **One tap logs the group.** A stop counts everyone on the trip as there, unless they say "I wasn't there" or logged somewhere else at the same time | The tap that logs a teammate is the point of logging together. Saying "not me" is one tap, and only travellers ever see it |
| **Two taps at the same place are one visit.** Alex and Sam both tapping Fushimi Inari within the same hour shows one stop with both names | Nobody should have to tidy up after a friend. The database keeps both rows, each with its owner, so either can still change their own |
| **A stop ends when the next one begins.** "We've left" is optional: the leaving time is when someone who was there logs the next place. A stop still open on a later day gets an hour, marked as worked out | Nobody remembers to tap "we've left". The next tap is the best clock there is, and a guess is shown as a guess |
| **Your note on a friend's stop is yours.** It is kept as your own row at the same place and time, and shown under the stop with your name | A note is what you thought, not a fact to correct, so it needs nobody's yes, and nobody can overwrite it |
| **Inviting a friend counts as your yes.** Everyone else on the trip says yes before they can join | AM's rule: everyone on the trip agrees to a new traveller. The person inviting already does |
| **Starting a shared trip brings this phone's log along** (a tick box, on by default), photos included | Logging often starts before anyone thinks to share it |
| **Times are the clock at the place.** 09:30 in Kyoto is stored as 09:30 | The story is told in local time, and a friend reading it later from Toronto should see the same 09:30 |
| **Removing a stop keeps the photos on it.** They stay on the trip, with no stop | Tidying the log must never delete a friend's photos |
| **A stop whose logger left belongs to the group.** Anyone on the trip can then change it | Otherwise it could never be fixed |
| **Viewers see the story, not the workings.** Suggestions and "I wasn't there" are for travellers only | A viewer should see the trip as the group tells it |
| **The phone is the first copy.** Everything is saved on the phone at once and sent when there is signal, in order | Signal comes and goes on a trip. Nothing should wait on it, and nothing should be lost when it drops mid-send |
| **Photos are fetched with your own sign-in, never through a link.** No photo has an address that works for anyone else | A forwarded link is the leak the group ruled out. Each fetch is checked against the rules, so hiding a photo or removing a viewer works at once |

## What lives where

- **On the phone**, per account: the last copy of each shared trip's log, and a queue of changes
  not yet sent (`localStorage`); photo files, both yours waiting to go and others' already
  fetched (IndexedDB). Signing out keeps only what you have not sent yet, and says so first.
- **In the database**: `trip_stops`, `trip_stop_corrections`, `trip_stop_absences`, `photos`,
  `photo_hides`, and the files in the private `trip-photos` bucket.

## Sending changes

Every change is saved on the phone first and goes in a queue. The queue is sent in order, one
change at a time, whenever there is signal (and again when signal comes back).

- **Sending twice is harmless.** New rows carry an id the phone made, and the database ignores a
  row it already has. So when an answer is lost and the phone sends again, nothing doubles.
- **A photo goes file first, then its row.** If the row never arrives, the daily sweep removes
  the file. If the file is already there (sent before the answer was lost), that counts as sent.
- **A change the database turns down** (the trip was left, the stop was removed, someone already
  answered) is taken out of the queue and shown in plain words with "Try again" and "Remove",
  never dropped silently.
- **Two browser tabs** take turns, so the same change is never sent twice at once.

## Getting changes

`trip_log(trip, version)` returns the whole log in one answer, or a few bytes when the version
the phone already has is current. The phone asks when the log is opened, every half minute
while it is open and online, when signal comes back, and after sending. What it shows is the
last answer with the changes still in the queue laid on top, so your own taps never flicker.

## Photos

- Shrunk on the phone to about 1,600 pixels (well under the bucket's 1.5 MB limit), which also
  drops the location and camera details from the file. Up to five per stop, as before.
- Others' photos are fetched when a stop is shown, kept on the phone for the trip, and removed
  when you sign out.
- Any traveller can hide a photo from viewers; travellers still see it, marked as hidden. Only
  the person who hid it can show it again. Deleting a photo is for the person who added it.

## What is not built yet

- **Viewers.** The database already has them (who may see the story, and every traveller says yes
  to each one), but the app has no screen to add one yet, so a shared trip's story is for its
  travellers only. That is the next step, with the story review's decisions.
- **Live updates.** Phones ask for news every half minute while the log is open, rather than
  being told. Enough for four friends; worth revisiting if trips get bigger.

## Testing

- `supabase/tests/95_trip_log.sql`: the rules, on plain Postgres and on a real local Supabase.
- `tests/e2e/triplog.e2e.mjs`: two people logging through the same calls the phones make, on a
  real local Supabase, with photo files, a viewer, hiding, leaving and the sweep.
- `tests/together.test.mjs` (part of `npm test`): the screens, with two phones on the stand-in
  backend: starting a trip from the plan, joining, one visit from two taps, no signal, a lost
  answer sent again without doubling, suggestions, "I wasn't there", hiding a photo, catching up
  from photos, the shared story, a refused change, signing out with changes waiting, and leaving.
- `tests/e2e/together.e2e.mjs`: two phones in a browser on a real local Supabase, so the app's
  own requests meet the real rules: the trip from the plan, joining, photos both ways, hiding, a
  suggestion taken, and a stop logged with no signal.
