# A few words

Hello, thank you, excuse me and no thanks, one at a time in the last two weeks before a trip, in the
row called While you wait (`src/words.js`, styles in `src/taste.css`, words in `data/phrases.json`).

## How it behaves

- One word on the plan, a new one every few days, by the calendar alone, so friends see the same one.
  No streaks, scores, ticks or reminders, and every word is open from the start.
- Countries with no list in `data/taste.json` get the words by themselves, in the last four weeks.
- Each language of the trip once. Up to two languages: four words of each. More: two of each, four
  languages at most. Left out: your own country's, and any language the phone is set to.
- "Hear it" shows only where the phone has a voice for the language; the next tap says it slower.
  Where men and women say it differently (Thai, Portuguese), both are heard, the man's first.
- `n` in `data/phrases.json` is a line worth knowing about one word, at most 60 letters. Without one,
  the line says when to use it. Where our "excuse me" really means sorry, `n` gives the other word.

## Checking the words

`scripts/check-phrases.mjs` prints each word beside Wikivoyage's phrasebook and Wiktionary's
translations. It runs in Actions (`phrases.yml`) when the words change. LOOK means neither has it
whole, so read the two under it.

Read in full in December 2026: every hello, thank you and excuse me is in at least one of the two,
apart from Dzongkha (there with another spelling) and Cook Islands Māori (hello and thank you checked
at discovercookislands.com). "No, thanks" is rarely listed whole: usually its two halves are there and
the pair is ours. The notes come from the same pages. Nobody who speaks these languages has read them
yet, and the other words in Say it (help, toilet, price and so on) were not part of this check.
