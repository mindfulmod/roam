// Lists the law and health lines of each country's Government of Canada travel advice page that
// a visitor could fall foul of (illegal, banned, required...), so the quick guide's rules and
// health notes can be checked against them. Runs in Actions by hand (guide-laws.yml).
import { readFile } from 'node:fs/promises';

const guide = JSON.parse(await readFile(new URL('../data/guide.json', import.meta.url), 'utf8'));
const only = process.argv.slice(2);
const text = (html) =>
  html
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, ' ')
    .replace(/<\/(p|li|h\d|dt|dd)>/g, '. ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#39;|&rsquo;/g, '’')
    .replace(/\s+/g, ' ');
// Lines every page carries, which say nothing country-specific.
const COMMON =
  /dual citizen|consular|Canadian passport|Canadian citizen|insurance|transfer to Canada|criminal record|child|marriage|work|imprisonment.*Canada|Canada.*imprisonment|International Transfer|identification|travel document|minors|adoption|custody|refugee/i;
const SIGNAL =
  /\b(illegal|prohibited|banned|forbidden|not allowed|must (carry|have|obtain|register|declare|wear|cover|pay)|required|mandatory|death penalty|confiscat|yellow fever|malaria|tap water|drinking water|altitude)\b/i;
for (const [name, g] of Object.entries(guide.countries)) {
  if (only.length && !only.includes(name)) continue;
  const src = (g.sources || []).find((s) => s.url.includes('travel.gc.ca'));
  if (!src) continue;
  try {
    const r = await fetch(src.url, { headers: { 'user-agent': 'Mozilla/5.0 (guide check)' } });
    const t = text(await r.text());
    const lines = [
      ...new Set(
        t
          .split(/(?<=[.!?])\s+/)
          .map((s) => s.trim())
          .filter((s) => s.length > 25 && s.length < 260 && SIGNAL.test(s) && !COMMON.test(s)),
      ),
    ].slice(0, 22);
    console.log(`### ${name}\n${lines.map((l) => '- ' + l).join('\n')}\n`);
  } catch (e) {
    console.log(`### ${name}\nERROR ${e.message}\n`);
  }
  await new Promise((r) => setTimeout(r, 400));
}
