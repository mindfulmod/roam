# Hear it

One tap on Next up (Today) or the big view and the phone says what is next, when to leave, how to get
there, what is missing and what to bring. Code: `src/hear.js`. Tests: `tests/hear.test.mjs`; with
`SHOW=1` it prints every sentence of a trip.

## What it says

- It draws on `nuPick`, `brMissing` and `brList`, like the screen. New guidance belongs there, never here.
- Order: the thing, its local name, its time, when to leave, how, missing, bring, what comes after.
- Short forms are written out (`hrPlain`): "1 h 20" is "1 hour 20 minutes", "am" is "AM".
- People nearby can hear it, so the stay is "your stay" whatever it is called, and booking numbers are
  never said.
- The local name (`local` on a place) follows the English one in a voice for that language, in the
  city's own variety where Say it has one (Hong Kong's names in Cantonese, never in Mandarin). It has no
  words leading up to it, so where the voice is missing or stays silent nothing sounds broken.

## Which voice

- Only voices the browser marks as the phone's own (`localService`). Desktop Chrome also lists voices
  that are read on Google's servers; those are never used. A phone with none has no button.
- The language is given, not the voice, so the phone uses the one its owner chose. The exception is a
  browser that also lists server voices, where one of the phone's own is named.
- Chrome on Android can list a language whose voice is not installed and read it with an English one.
  The app can't see that. The local name then sounds wrong or is silent; the rest is unharmed.

## What phones allow

| | |
| --- | --- |
| Starts by itself, or at the leave-by | No. It needs a tap, and the app open. |
| Locked, or in another app | No. Safari is reported to stop when locked or put away, so the app stops it itself, everywhere, rather than have it carry on out of date later. |
| No signal | Yes, with a voice that is on the phone. |
| Silent mode, volume at zero | The app can't tell. The first tap says "No sound? Check the volume and silent mode". |

For a locked phone the calendar alert is still the way: docs/locked-phone-alerts.md.

Read for this (December 2026): weboutloud.io on Safari's speech stopping when backgrounded or locked,
readium.org/speech on which voices each browser lists. Neither is Apple's or Google's own word.

## What only a real phone can show

How the voices sound, whether silent mode mutes them on an iPhone, and how Android reads a language
whose voice was never downloaded.
