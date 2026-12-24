# On an iPhone

Everyone's iPhone browser is Safari's engine (WebKit), and it does some things its own way. Checked
from end to end in December 2026.

## How it is checked

- `ENGINE=webkit node --test tests/<name>.test.mjs` runs any test in Safari's engine, on a page that
  says it is an iPhone. It needs `npx playwright install webkit`.
- Every pull request runs the flows an iPhone does its own way like that (the `iphone` job in
  `.github/workflows/check.yml`): keepsake, postcard, copies, home screen, calendar, no signal, photos,
  tickets, pasted bookings, the big view, the trip's end, the map. One file at a time, or the runner's browser falls
  over.
- `tests/iphone.test.mjs` holds the rules below, and runs in both engines.
- Pictures of every screen: `ENGINE=webkit node tests/shots-qa.mjs <folder> --sizes=p --jpg`.

Not every other test passes there. What is left is about the engine or the test, not the app: dates
come out as "Mon, 12 Jul", the text size setting does not exist on a computer, and Playwright's
offline switch also stops the offline helper (use `setOffline` in `tests/helpers.mjs`).

## What an iPhone does differently

- **Fields under 16px zoom the page in** when tapped, and it stays zoomed. `styles.css` holds every
  field at 16px on touch screens. A field that should be bigger sets `--field`.
- **A download asks first** and reads the file only after the answer, so `download()` keeps it for a
  minute. (WebKit bug 211234.)
- **A download lands in Files, never in Photos.** Pictures go through the share sheet, which has Save
  Image and Print.
- **A private tab will not keep a picture file** in IndexedDB. `picPut` (`tlphotos.js`) keeps its
  bytes instead; read with `tlpGet`, `tkGet` or `tsFileGet`, never straight from the store.
- **An image that failed is not asked for again** when the same `src` is set: take `src` off first.
- **No search patterns that look behind** (`(?<=`, `(?<!`): iOS 16.0 to 16.3 can't read the whole file
  they are in. `npm run lint` refuses them.

## What only a real iPhone can show

1. Leave times: Add all, open the file, Add All in Calendar, then lock the phone and wait for one.
2. Add to Home Screen: the icon and name, Copy my trip in Safari, Paste my trip in the app, and
   opening it in flight mode and with one bar of signal. (On a crowded test runner the browser
   sometimes went past the kept copy; WebKitGTK never did in 51 tries.)
3. Keepsake: Save, then Save Image in the share sheet; the book, then Print.
4. Save a copy to Files, then Open a copy.
5. Photos straight from the camera roll, a few at a time, on an older phone.
6. Typing: the keyboard never covers the field or its button.
7. Big view: Show me which way, then allow the compass; the arrow should follow you as you turn.
