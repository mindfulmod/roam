// The words we teach (src/words.js) beside two sources written by other people: Wikivoyage's
// phrasebook for the language, and Wiktionary's translations of the English. Prints both next to
// ours, so spelling, tone and the easy way to say it can be read together, and marks LOOK where
// neither source has our word. Runs in Actions (phrases.yml): the build container can't reach them.
import { readFile } from 'node:fs/promises';

const { langs } = JSON.parse(await readFile(new URL('../data/phrases.json', import.meta.url)));
const UA = { 'User-Agent': 'TandemRoads-check/1.0 (https://tandemroads.com)' };
const BOOK = {
  zh: 'Chinese',
  'zh-TW': 'Chinese',
  bs: 'Bosnian',
  sr: 'Serbian',
  'pt-BR': 'Brazilian Portuguese',
  rar: 'Cook Islands Maori',
};
// Wiktionary's own code, where it is not ours; its entry for each word we teach.
const WIKT = { 'zh-TW': 'cmn', zh: 'cmn', no: 'nb', 'pt-BR': 'pt', bs: 'sh', sr: 'sh', hr: 'sh' };
const PAGES = {
  hello: ['hello/translations', 'hello', 'good day', 'good morning'],
  thanks: ['thank you', 'thanks', 'thank you very much'],
  sorry: ['excuse me', 'sorry'],
  no: ['no thank you', 'no thanks', 'no', 'no/translations'],
};
const ASK = {
  hello: /^;?\W*(hello|hi\b|good (morning|day|afternoon))/i,
  thanks: /^;?\W*thank/i,
  sorry: /^;?\W*(excuse me|i'm sorry|sorry|pardon)/i,
  no: /^;?\W*(no\b|i don't want)/i,
};
const wiki = async (site, title) => {
  const url = `https://en.${site}.org/w/api.php?action=query&format=json&formatversion=2&redirects=1&prop=revisions&rvprop=content&rvslots=main&titles=${encodeURIComponent(title)}`;
  for (let i = 0; ; i++) {
    const r = await fetch(url, { headers: UA }).catch(() => null);
    if (r?.ok) return (await r.json()).query.pages[0].revisions?.[0].slots.main.content || '';
    if (i === 4) throw new Error(`${r?.status} ${url}`);
    await new Promise((ok) => setTimeout(ok, 3000 * (i + 1)));
  }
};
const plain = (s) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f\u064b-\u065f]/g, '')
    .replace(/[\s'’ʻ.,،、!?！？-]/g, '')
    .toLowerCase();
const tidy = (s) =>
  s.replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1').replace(/'{2,}|<[^>]*>/g, '');

const wikt = {};
for (const [k, pages] of Object.entries(PAGES)) {
  wikt[k] = [];
  for (const p of pages) wikt[k].push(...(await wiki('wiktionary', p)).split('\n'));
}
let look = 0;
for (const [code, l] of Object.entries(langs)) {
  const name = BOOK[code] || l.name,
    book = (await wiki('wikivoyage', `${name} phrasebook`)).split('\n').map(tidy),
    wc = WIKT[code] || code;
  console.log(`\n## ${code} ${l.name}${book.length > 1 ? '' : ' (no phrasebook)'}`);
  for (const k of Object.keys(PAGES)) {
    if (!l.p[k]) continue;
    const [local, sound] = l.p[k],
      // Each half of "a / b", and of "No, thanks" the second part too.
      ours = local.split(/\s*\/\s*/).map(plain),
      said = [];
    book.forEach((line, i) => {
      if (ASK[k].test(line))
        said.push(line + (/^;[^:]*$/.test(line) ? ' ' + (book[i + 1] || '') : ''));
    });
    const tr = wikt[k]
        .filter((x) => new RegExp(`\\{\\{t[a-z+-]*\\|${wc}\\|`).test(x))
        .flatMap((x) => [...x.matchAll(new RegExp(`\\{\\{t[a-z+-]*\\|${wc}\\|([^}]*)\\}\\}`, 'g'))])
        .map((m) => tidy(m[1]).replace(/\|/g, ' ')),
      hit = (list) => ours.some((o) => list.some((x) => plain(x).includes(o))),
      a = hit(book),
      b = hit(tr);
    if (!a && !b) look++;
    console.log(
      `${a || b ? 'ok  ' : 'LOOK'} ${k}: ${local} [${sound}] ${a ? 'V' : '-'}${b ? 'W' : '-'}\n     voyage: ${said.slice(0, 6).join(' ~ ').slice(0, 600)}\n     wikt: ${[...new Set(tr)].slice(0, 14).join('; ').slice(0, 450)}`,
    );
  }
}
console.log(`\n${look} to look at`);
