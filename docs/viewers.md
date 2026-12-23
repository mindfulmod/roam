# Friends who did not travel

A trip's story can be shown to friends who were not on it. They are the **viewers**. This page
says who decides, what a viewer can do, and why. The rules are in the database
(`supabase/migrations/20261128000300_viewers.sql`, on top of `private.is_viewer` from the first
migration) and tested in `supabase/tests/20_trip_sharing.sql` and `97_viewers.sql`. The screens are
in `src/viewers.js`.

## Who decides

| Rule | How it works |
| --- | --- |
| **Accounts only, no links.** | A viewer is a named friend with an account. Nothing about a trip has an address that works for anyone else |
| **Each traveller picks their own setting.** | *Just us*, *Friends we choose, after the trip* or *Friends we choose, while we travel too*. The trip uses the most private one, so opening it up needs everyone and closing it needs one person |
| **Every traveller says yes to each viewer.** | Any traveller can suggest a friend of theirs. The others see "Let Maya see the trip?" in Needs you. Saying no removes the suggestion, and Maya is never told |
| **Any traveller can close it again at once.** | Take back your yes for one viewer, remove a viewer, or set your own choice back to *Just us*. Each works the moment it is made |
| **A new traveller pauses viewers.** | They join on *Just us* and have said yes to nobody, so the trip closes until they have had their say |
| **Any traveller can hide a photo.** | Viewers never get a hidden photo or its file. Only the one who hid it can show it again |
| **The travellers see every choice.** | The share sheet says who still has the trip on *Just us* and whose yes each viewer is waiting for, so nobody wonders why it stays closed. Viewers see none of this, nor who else has been suggested |

A viewer only learns a story is shared with them once they can open it. Until then a no, a wait
or a closed setting all look the same to them: nothing.

## What a viewer can do

- **Read the story**: the route, the days, the time at each place, the notes and the photos
  nobody hid. Never suggestions, "I wasn't there" or the album link.
- **Love a stop.** Loves show as the faces of who loved it, never as a number, and are never added
  up on a profile.
- **Comment on a stop.** Everyone who can see the trip reads the comments. You remove your own;
  any traveller can remove any comment on their trip. A comment cannot be rewritten: remove it
  and write it again.
- **Want to go.** Puts a guide place on the viewer's own list (kept on their phone, like every
  saved place). The travellers see that their story sent Maya there; other viewers never do.
- **Plan something like this.** The story's cities become a plan of the viewer's own.
- **Step away.** "Stop seeing this story" removes them as a viewer.

## When people go

- A viewer removed, stepping away, or blocked by a traveller takes their loves, comments and
  saves on that trip with them. A viewer who later joins the trip as a traveller keeps theirs.
- A traveller leaving takes their loves and comments, as with their photos and notes.
- Someone leaving Tandem Roads disappears from every story at once (their rows are deleted with
  the account after 30 days).
- Blocks never show. You never see what someone you blocked wrote or loved. Blocking a viewer of
  your trip takes them off it, which to them looks like any traveller closing the trip.

## Decisions made while AM was away

Taken as recommended, and easy to change:

1. Comments are seen by everyone who can see the trip, not only by the travellers, so a story
   reads as one conversation.
2. Loves show as faces rather than a count, following the balance rule (numbers describe
   travels, never popularity).
3. "Want to go" is seen by the travellers only.
4. A traveller can remove any comment on their trip. There is no editing of comments.
5. One traveller's "No" to a suggested viewer removes the suggestion outright.

## What the app asks for

- `shared_with_me()`: stories you can open now, with their travellers and a cover photo nobody
  hid. The Feed lists them.
- `trip_sharing(trip)`: for travellers only. Everyone's setting, whether viewers are let in right
  now, and each viewer with the travellers who said yes.
- `trip_talk(trip)`: loves, comments and saves, with names, for whoever can see the trip.
- Tables written directly: `trip_viewers` (suggest, remove, step away), `trip_viewer_approvals`
  (your yes), `trip_traveller_settings.audience_choice` (your setting), `trip_loves`,
  `trip_comments` (with an id made on the phone, so sending twice adds nothing) and `trip_saves`.

## Not built yet

Notifications beyond Needs you (a weekly summary of new comments), mentions, and photo-level
loves. Live updates: the story asks for news when opened and after each change.
