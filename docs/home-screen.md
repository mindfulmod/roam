# The app from the home screen

Checked 23 December 2026. Code: `src/app/15-homescreen.js` (what opens), `src/homescreen.js` (the
offer, and carrying a trip over), `src/sw.js` (no signal). Tests: `tests/homescreen.test.mjs`.

## What opens

- **From the icon on a trip day**: Today. Any other day, or in a browser tab, home as before. A link to
  a page opens that page.
- **Picked up again after three hours or more**: Today, unless something is half written.
- **No signal**: the kept page. With a signal that never answers, the kept page after three seconds.

## Does the trip come along?

|                           | iPhone                                                                                                                                                   | Android (Chrome)         |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ |
| Storage of the added app  | Its own, [apart from Safari](https://bugs.webkit.org/show_bug.cgi?id=181849), so it starts empty                                                         | The browser's own        |
| Cleared when left alone   | Safari: after seven days of use without a visit. The added app: [not expected](https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/) | Only when space runs out |
| Asking from inside a page | Not possible: steps are shown                                                                                                                            | `beforeinstallprompt`    |

So on an iPhone the trip is copied first and pasted once in the app, by the clipboard or, past three
million characters, a file: `{ app, schema: 2, keys, pics, photos }`. It holds everything kept under
`tr-`, `roam-` and `rm-door:` (a new kind of note comes along by itself if it uses those names), the
tickets' pictures and the log's photos. Never the sign-in (`tandem-session-v1`), nor trips shared with
friends, which arrive with the sign-in. The two copies do not follow each other afterwards.

"Save a backup" is a different file (schema 1): the plan alone, safe to give to a friend.

## When it is offered

One card on the Trip page, on a phone, from seven days before the trip until its last day. "Not now"
ends it for good (`tr-homescreen`). The Ready to go list keeps a row for later.

## Only a real phone can show

- that the icon and name look right, and the clock and the home bar do not cover anything;
- that iOS lets the copied trip be pasted (it asks "Paste" in a bubble), pictures and all;
- that the icon opens with the phone in flight mode, after it has been opened once with signal;
- that Chrome's own question appears when "Add it" is tapped.

Known limits: a link in a message opens in Safari, not in the added app; iOS has no way around that.
