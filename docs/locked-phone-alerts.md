# "Time to go" on a locked phone

Checked 23 December 2026.

## What the platforms allow

| Way                                   | iPhone                                                                                                                     | Android                                                                                                                    | Needs                         |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| An alarm set by the web app itself    | No                                                                                                                         | No: Chrome [ended the work](https://developer.chrome.com/docs/web-platform/notification-triggers)                          | -                             |
| The phone's own calendar, from a file | Yes: open it, "Add All"                                                                                                    | Google Calendar [opens .ics files since October 2025](https://jetstream.blog/en/android-google-calendar-icalendar-import/) | Nothing                       |
| Web push                              | Only with the app [on the home screen](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados), after a tap | Yes, in the browser too                                                                                                    | A server that knows the times |

## Built: the calendar file

`src/calalert.js` makes one .ics with every time still ahead, each starting when to leave, with
alerts 10 minutes before and at the moment. What we could not confirm from any official page is
whether each calendar keeps the alerts in a file. So the app never says you will be alerted: it says
it depends on the calendar's settings, and "Try one first" adds a test 15 minutes ahead.

The file is a copy. `tr-leave-times` holds what was put in it, so Today says when the plan has moved on,
the next file has only the new times, and the sheet names the ones to delete. (iPhones were
[reported](https://developer.apple.com/forums/thread/772082) to ignore an update to an event they
already have, so a changed time is a new event.)

Chrome refuses to share .ics files, so it is a download, except in the iPhone home screen app, where
it is the share sheet.

## Not built: real push

It would fix the two weak spots: alerts would follow the plan as it changes, and need no adding.
It takes:

- **accounts switched on** (docs/accounts-setup.md), or at least an anonymous row per phone;
- **a table of phones and times** on the server: each phone's push address, and each leave-by with
  its title. Today those times never leave the phone, so this is a privacy choice for AM;
- **a job every minute** that sends what is due (Supabase cron and an edge function) and forgets
  what has passed;
- **a `push` handler** in `src/sw.js`, and asking permission on a tap;
- on iPhone, each person adding the app to the home screen first.

Apple asks for no paid developer membership, and the browsers' push services take no fee.
A push also needs signal, so underground or on a plane the calendar still wins.
