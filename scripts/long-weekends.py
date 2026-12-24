"""Long weekends in each home city, for the weekend trips page (src/weekend.js).

Writes data/weekend.json "long": home city -> [[first day, last day, name], ...],
with a 1 at the end where the day waits for the moon. A long weekend is
Saturday and Sunday with the public holidays that touch them. Dates come from python-holidays
(https://github.com/vacanza/holidays, MIT) with each city's own province or state.

    pip install holidays
    python3 scripts/long-weekends.py

Run it again each year, with scripts/holiday-dates.py.
"""

import datetime as dt
import json
from pathlib import Path

import holidays

ROOT = Path(__file__).resolve().parent.parent
FIRST = dt.date(2026, 12, 24)
LAST = dt.date(2028, 12, 31)
CODE = {
    'Canada': 'CA', 'United States': 'US', 'Mexico': 'MX', 'Colombia': 'CO', 'Peru': 'PE',
    'Brazil': 'BR', 'United Kingdom': 'GB', 'Ireland': 'IE', 'France': 'FR', 'Netherlands': 'NL',
    'Germany': 'DE', 'Spain': 'ES', 'United Arab Emirates': 'AE', 'India': 'IN',
    'Singapore': 'SG', 'Hong Kong SAR': 'HK', 'South Korea': 'KR', 'Japan': 'JP',
    'Australia': 'AU', 'New Zealand': 'NZ', 'South Africa': 'ZA', 'Kenya': 'KE', 'Nigeria': 'NG',
}
# US cities keep to the federal days: the state lists hold days few people have off.
SUBDIV = {
    'toronto': 'ON', 'ottawa': 'ON', 'montreal': 'QC', 'halifax': 'NS', 'winnipeg': 'MB',
    'calgary': 'AB', 'edmonton': 'AB', 'vancouver': 'BC', 'sao-paulo': 'SP', 'london': 'ENG',
    'manchester': 'ENG', 'frankfurt': 'HE', 'madrid': 'MD', 'delhi': 'DL', 'mumbai': 'MH',
    'sydney': 'NSW', 'melbourne': 'VIC', 'auckland': 'AUK',
}
# Off work by custom, though the law does not say so: the August weekend in Ontario and Nova Scotia
# and its neighbours.
CUSTOM = {'toronto': ('Civic Holiday', 8), 'ottawa': ('Civic Holiday', 8), 'halifax': ('Natal Day', 8),
          'winnipeg': ('Terry Fox Day', 8), 'calgary': ('Heritage Day', 8), 'edmonton': ('Heritage Day', 8)}
# The names people use.
SAY = {
    'Martin Luther King Jr. Day': 'MLK Day',
    'Juneteenth National Independence Day': 'Juneteenth',
    "Washington's Birthday": 'Presidents’ Day',
    'Good Friday': 'Easter',
    'Easter Monday': 'Easter',
    'Maundy Thursday': 'Easter',
    'The second day of Korean New Year': 'Korean New Year',
    'The third day of Chinese New Year': 'Chinese New Year',
    'The first weekday after Christmas Day': 'Christmas',
    'Christmas Day': 'Christmas',
    'Boxing Day': 'Christmas',
    'Day of Goodwill': 'Christmas',
    "New Year's Day": 'New Year',
    'Universal Fraternization Day': 'New Year',
    'Thanksgiving Day': 'Thanksgiving',
    'Monday following Madrid Day': 'Madrid Day',
    'Friday before the AFL Grand Final': 'AFL Grand Final',
    'Late Summer Bank Holiday': 'August bank holiday',
    'Spring Bank Holiday': 'May bank holiday',
    'May Day': 'May Day',
    'Substitute Holiday': 'Spring Equinox',
    'Eid al-Adha Holiday': 'Eid al-Adha',
    'Vernal Equinox Day': 'Spring Equinox',
    'Autumnal Equinox Day': 'Autumn Equinox',
    'The day preceding Chuseok': 'Chuseok',
    'The day preceding Korean New Year': 'Korean New Year',
    'Eid al-Fitr Holiday': 'Eid al-Fitr',
    'Day of Our Lady of the Rosary of Chiquinquirá': 'Chiquinquirá Day',
    "Chhatrapati Shivaji Maharaj's Birthday": 'Shivaji Jayanti',
}
# Days set by the sighting of the moon: they may move by a day.
MOON = ('Eid', 'Day of Arafah', 'Prophet', 'Ramadan')


def tidy(name, code, first):
    name = name.split(' (')[0].split('; ')[0].strip().replace('Alternative holiday for ', '')
    if code == 'JP' and first.month in (4, 5):
        return 'Golden Week'
    if code in ('CA', 'AU', 'NZ', 'GB', 'IE', 'ZA'):
        name = name.replace('Labor', 'Labour')
    return SAY.get(name, name).replace("'", '’').replace('Bank Holiday', 'bank holiday')


out = {}
origins = json.loads((ROOT / 'data/costs.json').read_text())['origins']
for o in origins:
    code = CODE[o['country']]
    kw = {'years': range(2026, 2030)}
    if o['id'] in SUBDIV:
        kw['subdiv'] = SUBDIV[o['id']]
    try:
        days = dict(holidays.country_holidays(code, language='en_US', **kw))
    except Exception:
        days = dict(holidays.country_holidays(code, **kw))
    if o['id'] in CUSTOM:
        name, month = CUSTOM[o['id']]
        for y in range(2026, 2030):
            d = dt.date(y, month, 1)
            d += dt.timedelta((7 - d.weekday()) % 7)
            days.setdefault(d, name)
    if code == 'US':
        for y in range(2026, 2030):
            # The Friday after Thanksgiving, off for most.
            d = dt.date(y, 11, 1)
            d += dt.timedelta((3 - d.weekday()) % 7 + 22)
            days.setdefault(d, 'Thanksgiving Day')
            if o['id'] == 'boston':
                d = dt.date(y, 4, 1)
                days[d + dt.timedelta((7 - d.weekday()) % 7 + 14)] = "Patriots' Day"
    off = lambda d: d.weekday() >= 5 or d in days
    rows = []
    d = FIRST
    while d <= LAST:
        if d.weekday() == 5:
            a, b = d, d + dt.timedelta(1)
            while off(a - dt.timedelta(1)):
                a -= dt.timedelta(1)
            while off(b + dt.timedelta(1)):
                b += dt.timedelta(1)
            named = [
                days[a + dt.timedelta(i)]
                for i in range((b - a).days + 1)
                if a + dt.timedelta(i) in days and (a + dt.timedelta(i)).weekday() < 5
            ]
            if named and 3 <= (b - a).days + 1 <= 6 and a >= FIRST:
                name = tidy(named[0], code, a)
                rows.append(
                    [a.isoformat(), b.isoformat(), name] + ([1] if name.startswith(MOON) else [])
                )
        d += dt.timedelta(1)
    out[o['id']] = rows

path = ROOT / 'data/weekend.json'
data = json.loads(path.read_text()) if path.exists() else {}
data['long'] = out
path.write_text(json.dumps(data, indent=1, ensure_ascii=False) + '\n')
