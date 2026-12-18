// Prints the driving lines of each country's Government of Canada travel advice page (licence,
// international driving permit, road conditions) and Wikivoyage's "By car" lines, to fact-check
// data/drive.json. Runs in Actions (drive-check.yml): the cloud container can't reach either site.
import { readFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const guide = JSON.parse(await readFile(new URL('data/guide.json', root), 'utf8'));
let drive = { countries: {} };
try {
  drive = JSON.parse(await readFile(new URL('data/drive.json', root), 'utf8'));
} catch {}
const only = process.argv.slice(2);
const WV = {
  'Hong Kong SAR': 'Hong Kong',
  'Macau (China)': 'Macau',
  'Israel and Palestine': 'Israel',
  Türkiye: 'Turkey',
};
const LIC =
  /\b(driving permit|IDP|driver'?s licen[cs]e|driving licen[cs]e|licen[cs]e is (valid|accepted|not)|foreign licen[cs]e|Canadian licen[cs]e)\b/i;
const ROAD =
  /\b(toll|vignette|speed limit|km\/h|mph|blood alcohol|alcohol limit|zero tolerance|ZTL|limited traffic|right on red|roundabout|headlights|dashcam|warning triangle|V-?16|rental car|car rental|drive on the (left|right))\b/i;
const strip = (s) =>
  s
    .replace(/\{\{[^{}]*\}\}/g, ' ')
    .replace(/\[\[(?:[^|\]]*\|)?([^\]]*)\]\]/g, '$1')
    .replace(/\[https?:\S+ ([^\]]*)\]/g, '$1')
    .replace(/'''?|<[^>]+>/g, '')
    .replace(/\s+/g, ' ');
const html = (h) =>
  h
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, ' ')
    .replace(/<\/(p|li|h\d|dt|dd)>/g, '. ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#39;|&rsquo;/g, '’')
    .replace(/\s+/g, ' ');
const pick = (t, re, n) =>
  [
    ...new Set(
      t
        .split(/(?<=[.!?])\s+|\n+/)
        .map((s) => s.trim())
        .filter((s) => s.length > 20 && s.length < 400 && re.test(s)),
    ),
  ].slice(0, n);
const get = async (url) => {
  const r = await fetch(url, {
    headers: { 'user-agent': 'TandemRoadsDataCheck/1.0 (github actions)' },
  });
  return r.ok ? r.text() : '';
};
for (const name of Object.keys(guide.countries)) {
  if (only.length && !only.includes(name)) continue;
  console.log(`### ${name}  [ours: ${JSON.stringify(drive.countries[name] || {})}]`);
  const src = (guide.countries[name]?.sources || []).find((s) => s.url.includes('travel.gc.ca'));
  if (src)
    try {
      const t = html(await get(src.url));
      for (const l of pick(t, LIC, 6)) console.log('- GC licence: ' + l);
      for (const l of pick(t, ROAD, 4)) console.log('- GC road: ' + l);
    } catch (e) {
      console.log('- GC ERROR ' + e.message);
    }
  try {
    let t = strip(
      await get(
        `https://en.wikivoyage.org/w/index.php?title=${encodeURIComponent((WV[name] || name).replace(/ /g, '_'))}&action=raw&redirect=yes`,
      ),
    );
    const red = t.match(/^#REDIRECT\s*(.+)/i);
    if (red)
      t = strip(
        await get(
          `https://en.wikivoyage.org/w/index.php?title=${encodeURIComponent(red[1].trim().replace(/ /g, '_'))}&action=raw`,
        ),
      );
    for (const l of pick(t, LIC, 4)) console.log('- WV licence: ' + l);
    for (const l of pick(t, ROAD, 8)) console.log('- WV road: ' + l);
  } catch (e) {
    console.log('- WV ERROR ' + e.message);
  }
  console.log('');
  await new Promise((r) => setTimeout(r, 400));
}
