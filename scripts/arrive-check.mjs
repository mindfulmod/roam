// Prints what Wikivoyage says about getting in and getting around for the cities named in
// scripts/arrive-check.json, and the travel lines of any other pages listed there (airport, bus and
// rail pages), to write and fact-check data/arrival.json and data/around.json. Runs in Actions
// (arrive-check.yml): the cloud container can't reach these sites. Nothing here changes the data.
import { readFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const ask = JSON.parse(await readFile(new URL('scripts/arrive-check.json', root), 'utf8'));
const UA = { 'user-agent': 'TandemRoadsDataCheck/1.0 (github actions)' };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// A listing template ({{listing|name=..|price=..|content=..}}) keeps its telling fields.
const listing = (_, body) => {
  const f = Object.fromEntries(
    body
      .split('|')
      .slice(1)
      .map((x) => x.split('=').map((s) => s.trim()))
      .filter((x) => x.length > 1),
  );
  if (f.name || f.content || f.price)
    return ['name', 'hours', 'price', 'content', 'lastedit']
      .map((k) => f[k] && (k === 'lastedit' ? `(edited ${f[k]})` : f[k]))
      .filter(Boolean)
      .join('; ');
  return body
    .split('|')
    .slice(1)
    .filter((x) => !x.includes('='))
    .join(' ');
};
const plain = (s) => {
  s = s.replace(/<!--[\s\S]*?-->|<ref[\s\S]*?(<\/ref>|\/>)/g, '');
  s = s
    .replace(/\[\[(?:File|Image):[^\n]*\]\]/g, '')
    .replace(/\[\[(?:[^|\]]*\|)?([^\]]*)\]\]/g, '$1');
  for (let i = 0; i < 3; i++) s = s.replace(/\{\{([^{}]*)\}\}/g, listing);
  return s
    .replace(/\[(https?:\S+) ([^\]]*)\]/g, '$2 <$1>')
    .replace(/'''?|<\/?(?:br|small|nowiki|div|span|sup|sub)[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{2,}/g, '\n');
};
// The section under a level-two heading, sub-headings included.
const section = (text, name) => {
  const m = text.match(new RegExp(`^==\\s*${name}\\s*==\\s*$`, 'im'));
  if (!m) return '';
  const rest = text.slice(m.index + m[0].length);
  const end = rest.search(/^==[^=]/m);
  return end < 0 ? rest : rest.slice(0, end);
};
// Sentences that say how to ride, how long or how much; headings stay as signposts.
const TELL =
  /\b(airport|station|terminal|jetty|pier|port|harbou?r|taxis?|shuttles?|bus(es)?|trains?|metro|tram|ferr(y|ies)|minutes?|min|hours?|km|miles?|fare|tickets?|card|cash|app|Uber|Grab|Bolt|Didi|rickshaws?|tuk-?tuks?)\b/i;
const HOW =
  /\d|\b(taxis?|shuttles?|no (bus|public|train|airport)|Uber|Lyft|Grab|Bolt|walk|free|contactless|prepaid)\b/i;
const telling = (text, cap) => {
  let out = '';
  for (const s of text.split(/\n+|(?<=[.!?])\s+(?=[A-Z])/)) {
    const t = s.trim();
    if (!/^=/.test(t) && !(TELL.test(t) && HOW.test(t))) continue;
    if (out.length + t.length > cap) break;
    out += t.slice(0, 600) + (/^=/.test(t) ? '\n' : ' ');
  }
  return out;
};
const get = async (url, opt = {}) => {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(20000), ...opt });
      if (r.ok) return r;
      if (![429, 500, 502, 503].includes(r.status)) return { status: r.status };
    } catch (e) {
      if (i === 2) return { status: e.cause?.code || e.name };
    }
    await wait(3000 * (i + 1));
  }
  return { status: 'gave up' };
};

// Many pages a call: one at a time, the site soon asks us to slow down.
const asked = Object.entries(ask.cities || {}),
  SIZE = 25;
for (let i = 0; i < asked.length; i += SIZE) {
  const part = asked.slice(i, i + SIZE),
    pages = new Map(),
    name = new Map();
  let more = {};
  while (more) {
    const q = new URLSearchParams({
      action: 'query',
      prop: 'revisions',
      rvprop: 'content|timestamp',
      rvslots: 'main',
      redirects: '1',
      format: 'json',
      formatversion: '2',
      titles: part.map(([, t]) => t).join('|'),
      ...more,
    });
    const r = await get(`https://en.wikivoyage.org/w/api.php?${q}`);
    const j = r.json ? await r.json() : null;
    if (!j) console.log(`### pages ${i + 1} to ${i + part.length}: ${r.status}`);
    for (const x of [...(j?.query?.normalized || []), ...(j?.query?.redirects || [])])
      name.set(x.from, x.to);
    for (const p of j?.query?.pages || []) if (p.revisions) pages.set(p.title, p.revisions[0]);
    more = j?.continue;
  }
  for (const [id, title] of part) {
    let t = title;
    for (let n = 0; n < 3 && name.has(t); n++) t = name.get(t);
    const rev = pages.get(t);
    if (!rev) {
      console.log(`### ${id}: no page "${title}"`);
      continue;
    }
    const text = rev.slots.main.content;
    console.log(`### ${id}: ${t}, last edited ${rev.timestamp.slice(0, 10)}`);
    console.log(telling(plain(section(text, 'Get in')), ask.getIn || 3200));
    console.log(`--- around\n${telling(plain(section(text, 'Get around')), ask.around || 1100)}\n`);
  }
}

const html = (h) =>
  h
    .replace(/<(script|style|svg|noscript)[\s\S]*?<\/\1>/g, ' ')
    .replace(/<\/(p|li|h\d|dt|dd|tr|div|option)>|<br[^>]*>/g, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&pound;/g, '£')
    .replace(/&euro;/g, '€')
    .replace(/&#0?39;|&rsquo;|&#8217;/g, '’')
    .replace(/[ \t]+/g, ' ');
for (const [url, words] of Object.entries(ask.pages || {})) {
  const r = await get(url);
  if (!r.text) {
    console.log(`### ${url}: ${r.status}`);
    continue;
  }
  console.log(`### ${url} -> ${r.url}`);
  const lines = html(await r.text())
    .split(/\n+/)
    .map((s) => s.trim());
  const re = new RegExp(
    words || '\\b(taxi|shuttle|bus|train|fare|minutes?|min|202[67])\\b|[$€£]\\s?\\d',
    'i',
  );
  const keep = [...new Set(lines.filter((s) => s.length > 3 && re.test(s)))];
  console.log(
    keep
      .map((s) => s.slice(0, 500))
      .join('\n')
      .slice(0, ask.page || 2500) + '\n',
  );
}
