// Every country's own fine-line pattern, drawn when the app is built (see README.md in this folder).
import { INKS, Sheet, svgOf } from './kit.mjs';
import africa from './africa.mjs';
import americas from './americas.mjs';
import asia from './asia.mjs';
import europe from './europe.mjs';
import pacific from './pacific.mjs';

export const PATTERNS = { ...africa, ...americas, ...asia, ...europe, ...pacific };
// The file's name: the same words the app puts in a country's address (countrySlug, src/choose.js).
export const slugOf = (name) =>
  name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/ /g, '-');
// { country: { slug, from, inks, svg } }: always two inks, so the passport's stamps can take turns.
export function drawAll() {
  return Object.fromEntries(
    Object.entries(PATTERNS).map(([name, [[w, h], inks, from, draw]]) => {
      const sheet = new Sheet(name, w, h);
      draw(sheet);
      return [
        name,
        {
          slug: slugOf(name),
          from,
          inks: [...new Set([...inks, 'orange', 'blue'])].slice(0, 2).map((k) => INKS[k]),
          svg: svgOf(sheet, inks),
        },
      ];
    }),
  );
}
