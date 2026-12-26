// What a shared link shows in a chat. The app's pages live after the # of an address, which the
// app that draws a link's picture never sees, so a link that is made to be sent goes by a small
// page of its own (/trip/japan/#/t/..., /join/#/join/..., /choose/#/choose?pick=...). It holds the
// title and the picture, and passes whoever opens it straight on to the app. The pictures are
// drawn by scripts/pictures/draw.mjs; src/share.js makes the addresses.
import { createHash } from 'node:crypto';
import { PATTERNS, slugOf } from '../patterns/index.mjs';

export const SITE = 'https://tandemroads.com/';
const LINE = 'Plan trips with friends and tell the story together.';
// "the" where a country's name takes it.
const THE =
  /^(United|Netherlands|Philippines|Maldives|Bahamas|Czech Republic|Dominican Republic|Seychelles|Gambia|Democratic|Republic|Cayman|Faroe|Cook)/;
export const HOME = { pic: 'home', title: 'Tandem Roads', line: LINE };
export const LINKS = [
  { at: 'join', pic: 'join', title: 'Come along', line: 'You are invited to Tandem Roads.' },
  {
    at: 'choose',
    pic: 'choose',
    title: 'Where should we go?',
    line: 'Three places. Have a look, then say which.',
  },
  // A surprise: neither says what it is (src/hushpage.js).
  {
    at: 'note',
    pic: 'note',
    title: 'Keep these days free',
    line: 'What to pack and what to bring. The rest is a surprise.',
  },
  { at: 'open', pic: 'open', title: 'For you to open', line: 'Take a moment for it.' },
  { at: 'trip', pic: 'trip', title: 'Here is the plan', line: 'The route, the days, the places.' },
  ...Object.keys(PATTERNS).map((name) => ({
    at: 'trip/' + slugOf(name),
    pic: 'trip/' + slugOf(name),
    title: `A trip to ${THE.test(name) ? 'the ' : ''}${name}`,
    line: 'The route, the days, the places.',
    country: name,
  })),
];
export const picFile = (pic) => `images/links/${pic}.png`;
const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
export const previewTags = ({ pic, title, line }, at = '') =>
  [
    ['property', 'og:type', 'website'],
    ['property', 'og:site_name', 'Tandem Roads'],
    // A link page names no address of its own: an app that opens that one would lose what follows
    // the #, which is the trip or the invite itself.
    ...(at ? [] : [['property', 'og:url', SITE]]),
    ['property', 'og:title', title],
    ['property', 'og:description', line],
    ['property', 'og:image', SITE + picFile(pic)],
    ['property', 'og:image:width', '1200'],
    ['property', 'og:image:height', '630'],
    ['property', 'og:image:alt', `Drawn like a postage stamp: ${title}`],
    ['name', 'twitter:card', 'summary_large_image'],
  ]
    .map(([k, n, v]) => `<meta ${k}="${n}" content="${esc(v)}" />`)
    .join('');
// The app is as many folders up as the page is deep, wherever the site is served from.
export function linkPage(link) {
  const up = '../'.repeat(link.at.split('/').length),
    go = `location.replace('${up}'+location.search+location.hash)`,
    csp = `default-src 'none'; style-src 'unsafe-inline'; script-src 'sha256-${createHash('sha256').update(go).digest('base64')}'; base-uri 'none'`;
  return `<!doctype html><html lang="en"><head><meta charset="UTF-8" /><meta http-equiv="Content-Security-Policy" content="${csp}" /><meta name="viewport" content="width=device-width,initial-scale=1" /><meta name="robots" content="noindex" /><title>${esc(link.title)} · Tandem Roads</title><meta name="description" content="${esc(link.line)}" />${previewTags(link, link.at)}<script>${go}</script><style>:root{color-scheme:light dark}body{background:#f7f4ee}@media(prefers-color-scheme:dark){body{background:#121211}}</style></head><body><noscript><a href="${up}">Open Tandem Roads</a></noscript></body></html>`;
}
