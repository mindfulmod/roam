"""Public holidays, big holiday weeks and the weekly rhythm for every guide country.

Writes data/holidays.json for the "Holidays and days off" card (src/holidays.js). Holiday dates
come from python-holidays (https://github.com/vacanza/holidays, MIT), national days plus the
region's own for the cities listed in SUBDIV. The weekly rhythm (Sunday shops, museum days,
Friday weekends, Shabbat) and the big weeks (Golden Week, Obon, Lunar New Year, Ramadan, Holy
Week...) are written here by hand.

    pip install holidays
    python3 scripts/holiday-dates.py

Run it again each year so the dates keep two years ahead.
"""

import datetime as dt
import json
import re
from pathlib import Path

import holidays
from holidays.registry import COUNTRIES as LIB_COUNTRIES
from dateutil.easter import easter

ROOT = Path(__file__).resolve().parent.parent
FIRST = dt.date(2026, 12, 1)
YEARS = [2026, 2027, 2028]
LAST = dt.date(2028, 12, 31)

# Countries the lib knows under another name.
CODE = {
    'Hong Kong SAR': 'HK',
    'Israel and Palestine': 'IL',
    'Macau (China)': 'MO',
    'Türkiye': 'TR',
}

# A city's region, where it adds its own days off (a patron saint, a state holiday).
SUBDIV = {
    # Germany
    'berlin': 'BE', 'cologne': 'NW', 'dresden': 'SN', 'frankfurt': 'HE', 'hamburg': 'HH',
    'heidelberg': 'BW', 'munich': 'BY', 'nuremberg': 'BY', 'rothenburg': 'BY', 'fussen': 'BY',
    # Spain
    'barcelona': 'CT', 'cordoba': 'AN', 'granada': 'AN', 'ibiza': 'IB', 'madrid': 'MD',
    'malaga': 'AN', 'palma': 'IB', 'ronda': 'AN', 'san-sebastian': 'PV',
    'santiago-de-compostela': 'GA', 'seville': 'AN', 'tenerife': 'CN', 'valencia': 'VC',
    # Switzerland
    'geneva': 'GE', 'interlaken': 'BE', 'lucerne': 'LU', 'zermatt': 'VS', 'zurich': 'ZH',
    # Italy: each city's patron saint
    'rome': 'RM', 'milan': 'MI', 'florence': 'FI', 'venice': 'VE', 'naples': 'NA', 'turin': 'TO',
    'bologna': 'BO', 'palermo': 'PA', 'catania': 'CT', 'verona': 'VR', 'pisa': 'PI', 'siena': 'SI',
    'lecce': 'LE', 'matera': 'MT', 'assisi': 'PG', 'taormina': 'ME', 'sorrento': 'NA',
    'amalfi': 'SA', 'cinque-terre': 'SP', 'lake-como': 'CO',
    # France: Alsace keeps two more
    'strasbourg': '6AE', 'colmar': '6AE',
    # Australia
    'adelaide': 'SA', 'airlie-beach': 'QLD', 'apollo-bay': 'VIC', 'brisbane': 'QLD',
    'broome': 'WA', 'byron-bay': 'NSW', 'cairns': 'QLD', 'darwin': 'NT', 'gold-coast': 'QLD',
    'hobart': 'TAS', 'kangaroo-island': 'SA', 'melbourne': 'VIC', 'perth': 'WA', 'sydney': 'NSW',
    'uluru': 'NT',
    # Canada
    'banff': 'AB', 'halifax': 'NS', 'jasper': 'AB', 'lunenburg': 'NS', 'montreal': 'QC',
    'niagara-falls': 'ON', 'ottawa': 'ON', 'quebec-city': 'QC', 'tofino': 'BC', 'toronto': 'ON',
    'vancouver': 'BC', 'victoria': 'BC', 'whistler': 'BC', 'niagara-on-the-lake': 'ON',
    'stratford-ontario': 'ON', 'prince-edward-county': 'ON', 'kingston-ontario': 'ON',
    'tobermory': 'ON', 'huntsville-algonquin': 'ON', 'mont-tremblant': 'QC', 'charlottetown': 'PE',
    'wolfville': 'NS', 'drumheller': 'AB', 'gimli': 'MB',
    # United Kingdom
    'belfast': 'NIR', 'edinburgh': 'SCT', 'glasgow': 'SCT', 'inverness': 'SCT',
    'isle-of-skye': 'SCT', 'cardiff': 'WLS', 'bath': 'ENG', 'cambridge': 'ENG',
    'cotswolds': 'ENG', 'lake-district': 'ENG', 'liverpool': 'ENG', 'london': 'ENG',
    'manchester': 'ENG', 'oxford': 'ENG', 'york': 'ENG',
    # Brazil
    'rio-de-janeiro': 'RJ', 'paraty': 'RJ', 'sao-paulo': 'SP', 'salvador': 'BA',
    'brasilia': 'DF', 'manaus': 'AM', 'florianopolis': 'SC', 'ouro-preto': 'MG', 'bonito': 'MS',
    'fernando-de-noronha': 'PE', 'jericoacoara': 'CE',
    # India
    'delhi': 'DL', 'mumbai': 'MH', 'bengaluru': 'KA', 'hampi': 'KA', 'chennai': 'TN',
    'kolkata': 'WB', 'darjeeling': 'WB', 'goa': 'GA', 'jaipur': 'RJ', 'jodhpur': 'RJ',
    'udaipur': 'RJ', 'ajmer': 'RJ', 'agra': 'UP', 'varanasi': 'UP', 'amritsar': 'PB',
    'kochi': 'KL', 'munnar': 'KL', 'rishikesh': 'UK', 'leh': 'LA', 'bodh-gaya': 'BR',
    # Malaysia
    'kuala-lumpur': '14', 'penang': '07', 'malacca': '04', 'langkawi': '02', 'ipoh': '08',
    'johor-bahru': '01', 'kota-kinabalu': '12',
    # Austria
    'vienna': '9', 'salzburg': '5', 'innsbruck': '7', 'hallstatt': '4',
}

# What a public holiday means for a visitor: most shops shut, some shut, or only banks and offices.
SHUT = {'Austria', 'Germany', 'Switzerland', 'Norway', 'Poland', 'Croatia', 'Czechia',
        'Slovakia', 'Slovenia', 'Hungary', 'Faroe Islands', 'Belgium', 'Liechtenstein'}
MIXED = {'France', 'Spain', 'Italy', 'Greece', 'Portugal', 'Sweden', 'Finland', 'Denmark',
         'Netherlands', 'Iceland', 'Estonia', 'Latvia', 'Lithuania', 'Malta', 'Cyprus',
         'Bulgaria', 'Romania', 'Serbia', 'Montenegro', 'Bosnia and Herzegovina',
         'North Macedonia', 'Albania'}

# The weekly rhythm, each a key the app words (HD_WEEK in src/holidays.js).
WEEK = {
    'sun': ['Germany', 'Austria', 'Switzerland', 'Norway', 'Poland'],
    'sunsoft': ['France', 'Spain', 'Greece', 'Croatia', 'Belgium', 'Malta'],
    'mon': ['Italy', 'Germany', 'Austria', 'Spain', 'Portugal', 'Czechia', 'Hungary', 'Poland',
            'Slovakia', 'Japan', 'China', 'Taiwan'],
    'montue': ['France', 'South Korea'],
    'fri': ['Egypt', 'Jordan', 'Saudi Arabia', 'Oman', 'Qatar', 'Iraq', 'Maldives', 'Iran'],
    'frinoon': ['United Arab Emirates', 'Morocco', 'Tunisia', 'Senegal'],
    'shabbat': ['Israel and Palestine'],
}

# Days when nearly everything stops, by holiday name (English names from the lib).
BIG = re.compile(
    r"^(Christmas( Day)?|New Year's Day|Thanksgiving( Day)?|Yom Kippur|Eid al-Fitr|"
    r"Chinese New Year|Lunar New Year|Korean New Year|Vietnamese New Year)",
    re.I,
)

# Where Christmas is a day off but most shops and sights stay open.
NOXMAS = {'India', 'Indonesia', 'Malaysia', 'Singapore', 'Sri Lanka', 'Egypt', 'Jordan',
          'Hong Kong SAR', 'Macau (China)', 'South Korea', 'Taiwan', 'Nepal', 'Bhutan',
          'Iraq', 'Kazakhstan', 'Uzbekistan', 'Laos', 'Cambodia', 'Türkiye'}

RAMADAN = ['Egypt', 'Jordan', 'Morocco', 'Tunisia', 'Oman', 'Qatar', 'Saudi Arabia',
           'United Arab Emirates', 'Iran', 'Iraq', 'Maldives']
RAMADAN_SOFT = ['Türkiye', 'Indonesia', 'Malaysia', 'Senegal', 'Uzbekistan', 'Azerbaijan',
                'Albania', 'Kazakhstan', 'Bosnia and Herzegovina']
HOLY_WEEK = ['Spain', 'Mexico', 'Guatemala', 'Colombia', 'Peru', 'Ecuador', 'Bolivia',
             'Paraguay', 'Nicaragua', 'Honduras', 'Costa Rica', 'Panama', 'Dominican Republic',
             'Philippines', 'Uruguay', 'Argentina', 'Chile', 'Belize', 'Cuba']
LNY = {'China': 3, 'Taiwan': 3, 'Hong Kong SAR': 2, 'Macau (China)': 2, 'Singapore': 1,
       'Malaysia': 1, 'Vietnam': 5, 'South Korea': 2}


def lib(country, subdiv=None, years=YEARS):
    cc = CODE.get(country)
    if not cc:
        for _, (cls, *codes) in LIB_COUNTRIES.items():
            if cls.lower() == country.lower().replace(' ', ''):
                cc = codes[0]
                break
    if not cc:
        raise SystemExit(f'no holiday list for {country}')
    kw = {'years': years}
    if subdiv:
        kw['subdiv'] = subdiv
    for lang in ('en_US', 'en_GB', 'en'):
        try:
            return holidays.country_holidays(cc, language=lang, **kw)
        except Exception:
            continue
    return holidays.country_holidays(cc, **kw)


def clean(name):
    name = name.replace('Substitute Holiday', 'Day off in lieu')
    name = re.sub(r'\s*\((observed|in lieu)(, estimated)?\)', ' (moved)', name, flags=re.I)
    name = re.sub(r'\s*\(substituted from [^)]*\)', ' (swapped)', name, flags=re.I)
    return name.strip()


def days(h, country=''):
    out = []
    first_eid = set()
    for d, raw in sorted(h.items()):
        if not FIRST <= d <= LAST:
            continue
        names = [clean(n) for n in raw.split('; ')]
        est = any('estimated' in n.lower() or 'moved' in n.lower() and 'estimated' in raw.lower() for n in names)
        names = [re.sub(r'\s*\(estimated\)', '', n, flags=re.I) for n in names]
        names = list(dict.fromkeys(names))
        name = '; '.join(names)
        # Long or many names: the shortest one says it ("National Day" over a royal birthday).
        if len(name) > 44:
            name = min(names, key=len)
        if len(name) > 44:
            name = name.split(', ')[0]
        flag = ''
        big = BIG.match(name)
        if big and country in NOXMAS and name.lower().startswith('christmas'):
            big = None
        if big and name.lower().startswith('eid al-fitr'):
            # Only Eid's first day stops nearly everything.
            if d.year in first_eid:
                big = None
            first_eid.add(d.year)
        if big and not re.search(r'eve|moved|lieu|second|third|day off', name, re.I):
            flag += 'b'
        if est:
            flag += 'e'
        out.append([d.isoformat(), name, flag] if flag else [d.isoformat(), name])
    return out


def iso(d):
    return d.isoformat()


def seasons(country):
    out = []
    for y in YEARS:
        e = easter(y)
        if country == 'Japan':
            out.append([iso(dt.date(y, 4, 29)), iso(dt.date(y, 5, 5)), 'jp-gw'])
            out.append([iso(dt.date(y, 8, 13)), iso(dt.date(y, 8, 16)), 'jp-obon'])
            out.append([iso(dt.date(y, 12, 29)), iso(dt.date(y + 1, 1, 3)), 'jp-ny'])
        if country == 'China':
            out.append([iso(dt.date(y, 10, 1)), iso(dt.date(y, 10, 7)), 'cn-gw'])
            out.append([iso(dt.date(y, 5, 1)), iso(dt.date(y, 5, 5)), 'cn-may'])
        if country in LNY:
            cn = lib('China', years=[y])
            ny = min((d for d, n in cn.items() if 'Spring Festival' in n or "New Year's Eve" in n and d.month < 3), default=None)
            first = min((d for d, n in cn.items() if 'Spring Festival' in n and 'Eve' not in n), default=None)
            if first:
                out.append([iso(first - dt.timedelta(days=1)), iso(first + dt.timedelta(days=LNY[country])), 'lny'])
        if country == 'South Korea':
            kr = lib('South Korea', years=[y])
            ch = sorted(d for d, n in kr.items() if 'Chuseok' in n)
            if ch:
                out.append([iso(ch[0]), iso(ch[-1]), 'chuseok'])
        if country in RAMADAN or country in RAMADAN_SOFT:
            sa = lib('Saudi Arabia', years=[y])
            fitr = min((d for d, n in sa.items() if 'Fitr' in n), default=None)
            if fitr:
                out.append([iso(fitr - dt.timedelta(days=30)), iso(fitr - dt.timedelta(days=1)),
                            'ramadan' if country in RAMADAN else 'ramadan2'])
        if country in HOLY_WEEK:
            out.append([iso(e - dt.timedelta(days=7)), iso(e), 'holy'])
        if country == 'Italy':
            out.append([iso(dt.date(y, 8, 8)), iso(dt.date(y, 8, 24)), 'ferragosto'])
        if country == 'France':
            out.append([iso(dt.date(y, 8, 1)), iso(dt.date(y, 8, 25)), 'aout'])
        if country == 'United States':
            th = max(d for d, n in lib('United States', years=[y]).items() if 'Thanksgiving' in n)
            out.append([iso(th - dt.timedelta(days=1)), iso(th + dt.timedelta(days=3)), 'thanks'])
    return [s for s in out if s[1] >= iso(FIRST) and s[0] <= iso(LAST)]


def main():
    guide = json.loads((ROOT / 'data/guide.json').read_text())['countries']
    countries = {}
    for name in guide:
        h = lib(name)
        on = 'shut' if name in SHUT else 'mixed' if name in MIXED else 'open'
        entry = {'on': on, 'd': days(h, name)}
        w = [k for k, names in WEEK.items() if name in names]
        if w:
            entry['w'] = w
        s = seasons(name)
        if s:
            entry['s'] = s
        countries[name] = entry
    cities = {}
    for f in sorted((ROOT / 'data/cities').glob('*.json')):
        c = json.loads(f.read_text())
        if not isinstance(c, dict) or c.get('id') not in SUBDIV:
            continue
        base = {x[0] for x in countries[c['country']]['d']}
        own = [x for x in days(lib(c['country'], SUBDIV[c['id']]), c['country']) if x[0] not in base]
        if own:
            cities[c['id']] = own
    out = {
        'about': 'Public holidays (python-holidays), big holiday weeks and the weekly rhythm. '
                 'Written by scripts/holiday-dates.py; run it again each year.',
        'checked': dt.date.today().isoformat(),
        'src': {'name': 'python-holidays', 'url': 'https://github.com/vacanza/holidays'},
        'countries': countries,
        'cities': cities,
    }
    (ROOT / 'data/holidays.json').write_text(
        json.dumps(out, ensure_ascii=False, separators=(',', ':')) + '\n')
    print(len(countries), 'countries,', len(cities), 'cities,',
          sum(len(c['d']) for c in countries.values()), 'days')


main()
