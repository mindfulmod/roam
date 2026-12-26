# What people see outside the app

The look goes on past the app's own screens. All of it is made from the app's own drawings.

- **Shared links.** A chat asks for a link without what follows its `#`, so it cannot know which
  page of the app a link opens. Links made to be sent go by small pages of their own
  (`/trip/japan/#/t/...`, `/join/#/join/...`, `/choose/#/choose?pick=...`, `/note/` and `/open/` for a
  surprise), which hold a title and a
  picture and pass the reader straight on. The list is `scripts/pictures/links.mjs`; `linkTo` in
  `src/share.js` makes the addresses. Links sent before December 2026 still open. The address names
  a trip's country, never its cities, dates or title.
- **The pictures** are drawn by `scripts/pictures/draw.mjs` and kept in `images/links`,
  `images/mail` and `images/open`. After adding a country, a skyline or an iPhone size:
  `npm run build && node scripts/pictures/draw.mjs links` (or `open`, `mail`; a country's name in
  the address draws just that one). `tests/outside.test.mjs` fails if one is missing.
- **The sign-in email** is `supabase/templates/sign-in-code.html`. It must read well with pictures
  switched off, and hold no six digits but the code.
- **A wrong address** shows `404.html`, made at build time by `scripts/pictures/lost.mjs`.
- **Paper.** Print the plan is a sheet of its own (`src/paper.js`), not the screen without buttons.
- **Trip pictures, the little book and postcards**: `src/keepsake.js` and `src/postcard.js`.

To see a link's picture as a chat shows it, send yourself the link once the site is updated. Chats
remember a link's picture for days, so change the address a little (`?1` before the `#`) to see a
new one.
