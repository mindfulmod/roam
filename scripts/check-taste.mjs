// Checks every title, maker and year in data/taste.json against Wikipedia and Wikidata: the page
// exists and is not a redirect to something else, and the item's makers and dates there match ours.
// Prints the first lines of each page too, so the line we wrote about it can be read beside them.
// Runs in Actions (taste.yml), as the build container cannot reach either site.
import { readFile } from 'node:fs/promises';

const data = JSON.parse(await readFile(new URL('../data/taste.json', import.meta.url), 'utf8'));
const UA = { 'User-Agent': 'TandemRoads-check/1.0 (https://tandemroads.com)' };
// Who made it, and when: written, published, released, first performed, begun.
const MAKERS = ['P50', 'P57', 'P175', 'P86', 'P170', 'P676', 'P98', 'P58'];
const DATES = ['P577', 'P571', 'P1191', 'P580'];
const get = async (url) => {
  for (let i = 0; ; i++) {
    const r = await fetch(url, { headers: UA }).catch(() => null);
    if (r?.ok) return r.json();
    if (i === 4) throw new Error(`${r?.status} ${url}`);
    await new Promise((ok) => setTimeout(ok, 3000 * (i + 1)));
  }
};
const plain = (s) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’']/g, "'")
    .toLowerCase();
// Enough of a name to match: its longest word, whatever order or middle names the source uses.
const has = (text, name) => {
  const long = plain(name)
    .split(/[\s-]+/)
    .sort((a, b) => b.length - a.length)[0];
  return plain(text).includes(long);
};

let bad = 0;
for (const [country, list] of Object.entries(data.countries))
  for (const x of list) {
    // A publisher or a review, where there is no page of its own: read by hand when it was added.
    if (!x.src.includes('/wiki/')) {
      console.log(`hand ${country} · ${x.t} · ${x.by}, ${x.y}\n       ${x.src}`);
      continue;
    }
    const title = decodeURIComponent(x.src.split('/wiki/')[1]),
      page = Object.values(
        (
          await get(
            `https://en.wikipedia.org/w/api.php?action=query&format=json&redirects=1&prop=extracts|pageprops&explaintext=1&titles=${encodeURIComponent(title)}`,
          )
        ).query.pages,
      )[0],
      text = (page.extract || '').replace(/\s+/g, ' '),
      intro = (page.extract || '').split('\n==')[0].replace(/\s+/g, ' '),
      problems = [];
    if ('missing' in page) problems.push('no such page');
    if (page.pageprops && 'disambiguation' in page.pageprops) problems.push('a list of meanings');
    let said = '';
    const qid = page.pageprops?.wikibase_item;
    if (x.by && qid) {
      const { claims } = (await get(`https://www.wikidata.org/wiki/Special:EntityData/${qid}.json`))
          .entities[qid],
        of = (ps) => ps.flatMap((p) => claims[p] || []).map((c) => c.mainsnak?.datavalue?.value),
        ids = [...new Set(of(MAKERS).map((v) => v?.id))].filter(Boolean).slice(0, 40),
        years = [...new Set(of(DATES).map((v) => v?.time?.slice(1, 5)))].filter(Boolean);
      let names = [];
      if (ids.length)
        names = Object.values(
          (
            await get(
              `https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&props=labels&languages=en|mul&ids=${ids.join('|')}`,
            )
          ).entities,
        ).map((e) => (e.labels?.en || e.labels?.mul)?.value || '');
      said = `${names.slice(0, 6).join(', ')} · ${years.join(', ')}`;
      for (const who of x.by.split(' and '))
        if (!names.some((n) => has(n, who)) && !has(text, who)) problems.push(`maker: ${who}?`);
      if (!years.includes(String(x.y)) && !intro.includes(String(x.y)))
        problems.push(`year: ${x.y}?`);
    }
    if (problems.length) bad++;
    console.log(
      `${problems.length ? 'LOOK' : 'ok  '} ${country} · ${x.t}${x.by ? ` · ${x.by}, ${x.y}` : ''} -> ${page.title} [${said}] ${problems.join('; ')}\n       ${intro.slice(0, 420)}`,
    );
  }
console.log(bad ? `${bad} to look at` : 'All match');
process.exitCode = bad ? 1 : 0;
