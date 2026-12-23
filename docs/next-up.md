# Next up, tickets and what to bring

Three pieces of Today (the Route tab during a trip), all kept on the person's own phone and all
working with no signal.

- **Next up** (`src/nextup.js`): one line at the top of Today. The next thing with a time leads
  from three hours before (a ticket, the travel day's train, the flight home, a meeting point);
  until then it is the next stop not yet behind you; in the evening, tomorrow's first timed thing.
  "Leave by" is the walk or ride plus ten minutes, or the travel day's own sum for a train. "Done"
  moves on (`tr-nextup:<day>`), as do "I'm here" in the log and a place ticked as visited.
- **Tickets** (`src/tickets.js`): pictures and booking numbers, big on a lit screen in one tap.
  The list is `tr-tickets` in localStorage, the pictures are in IndexedDB `tandem-tickets`.
  Nothing is uploaded; "Send" uses the phone's share sheet.
- **Bring** (`src/bring.js`): at most five things the next outing asks for, plus your own, each
  "Have" or "Don't". A "Don't" puts a bar in the header of every screen until it is "Got it",
  "Go without", or the outing is over. Marks are per day in `tr-bring`, and past days are dropped.

What an outing asks for comes from data the app already has: booking rules, manners, swimwear and
trail shoes, rough rides, and the usual weather that month. Nothing here sends a notification.
