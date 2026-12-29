"""Rebuild the local snapshot using the public GW2 API (Python 3.10+)."""
import argparse
import concurrent.futures
import json
import random
import re
import threading
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

DATA = Path(__file__).resolve().parents[1] / 'data'
CACHE = DATA / '.cache'
ICONS = DATA / 'icons'
API = 'https://api.guildwars2.com/v2/'
RENDER = 'https://render.guildwars2.com/file/'
BATCH = 200
LOCK = threading.Lock()
last_request = 0


def fetch(url):
    global last_request
    for attempt in range(6):
        # Stay within ArenaNet's published API request limit, including retries.
        with LOCK:
            time.sleep(max(0, last_request + 0.21 - time.monotonic()))
            last_request = time.monotonic()
        try:
            with urllib.request.urlopen(url, timeout=40) as response:
                return response.read()
        except (OSError, urllib.error.URLError) as exc:
            if attempt == 5:
                raise
            print('Retrying', url[:65], exc, flush=True)
            time.sleep(2**attempt + random.random())


def cached_json(key, url, resume):
    path = CACHE / (key + '.json')
    if resume and path.exists():
        return json.loads(path.read_bytes())
    raw = fetch(url)
    rows = json.loads(raw)
    if not isinstance(rows, list):
        raise ValueError(f'Unexpected response for {key}')
    path.write_bytes(raw)
    return rows


def dataset(endpoint, resume, pool):
    base = API + endpoint
    key = endpoint.replace('/', '-')
    ids = sorted(cached_json(key, base, resume))

    def load(start):
        selection = ids[start:start + BATCH]
        url = base + '?ids=' + ','.join(map(str, selection))
        if endpoint == 'items':
            url += '&lang=de'
        chunk = cached_json(f'{key}-{start}', url, resume)
        if {row['id'] for row in chunk} != set(selection):
            chunk = cached_json(f'{key}-{start}', url, False)
            if {row['id'] for row in chunk} != set(selection):
                raise ValueError(f'Missing IDs in {key}-{start}')
        return chunk

    rows = []
    for chunk in pool.map(load, range(0, len(ids), BATCH)):
        rows.extend(chunk)
        if len(rows) % 4000 == 0 or len(rows) == len(ids):
            print(endpoint, len(rows), '/', len(ids), flush=True)
    return sorted(rows, key=lambda x: x['id'])


def js(obj):
    return json.dumps(obj, ensure_ascii=False, separators=(',', ':'))


def write_script(name, contents):
    temp = DATA / (name + '.tmp')
    temp.write_text(contents, encoding='utf-8')
    temp.replace(DATA / (name + '.js'))


def prices(rows, timestamp):
    data = [[r['id'], r['whitelisted'], r['buys']['quantity'], r['buys']['unit_price'],
             r['sells']['quantity'], r['sells']['unit_price']] for r in rows]
    write_script('prices', 'globalThis.snapshotTime = ' + js(timestamp) + ';\n' +
                 'globalThis.quotes = ' + js(data) + '''.map(
  ([id, whitelisted, bidCount, bid, askCount, ask]) => ({
    id, whitelisted,
    buys: {quantity: bidCount, unit_price: bid},
    sells: {quantity: askCount, unit_price: ask},
  })
);
''')


def recipes(rows):
    data = [[r['id'], r['output_item_id'], r['output_item_count'], r['disciplines'],
             r['min_rating'], [[i['item_id'], i['count']] for i in r['ingredients']],
             r['type'], r.get('guild_ingredients', [])] for r in rows]
    write_script('recipes', 'globalThis.crafts = ' + js(data) + '''.map(
  ([id, output_item_id, output_item_count, disciplines, min_rating, materials, type, guild_ingredients]) => ({
    id, output_item_id, output_item_count, disciplines, min_rating, type, guild_ingredients,
    ingredients: materials.map(([item_id, count]) => ({item_id, count})),
  })
);
''')


def save_icon(row):
    path = ICONS / f"{row['id']}.png"
    if path.exists():
        return row['id']
    url = row.get('icon', '')
    if not url.startswith(RENDER):
        return None
    raw = fetch(url)
    if not raw.startswith(b'\x89PNG\r\n\x1a\n'):
        raise ValueError('Unexpected icon format for ' + url)
    path.write_bytes(raw)
    return row['id']


def catalog(rows, local):
    icons = {}
    descriptions = {}
    stats = {}
    details = {}
    detail_keys = {
        'type', 'weight_class', 'defense', 'min_power', 'max_power', 'damage_type',
        'bonuses', 'description', 'duration_ms', 'unlock_type',
    }
    data = []
    for row in rows:
        icon = row.get('icon', '').removeprefix(RENDER)
        desc = re.sub('<[^>]*>', '', row.get('description', ''))
        # Many skins and levels share the same equipment or stat blocks.
        raw = row.get('details', {})
        detail = {k: v for k, v in raw.items() if k in detail_keys}
        if 'infix_upgrade' in raw:
            detail['infix_upgrade'] = stats.setdefault(js(raw['infix_upgrade']), len(stats))
        detail_id = details.setdefault(js(detail), len(details))
        data.append([row['id'], row['name'], icons.setdefault(icon, len(icons)), row['rarity'],
                     row['type'], row['level'], row['vendor_value'], row['flags'],
                     descriptions.setdefault(desc, len(descriptions)), detail_id])
    write_script('catalog', 'globalThis.localIcons = ' + js(local) + ';\n' +
                 'globalThis.catalog = (() => {\n  const icons = ' + js(list(icons)) +
                 '.map(file => file ? "' + RENDER + '" + file : "");\n  const descriptions = ' +
                 js(list(descriptions)) + ';\n  const stats = [' + ','.join(stats) +
                 '];\n  const details = [' + ','.join(details) + '''].map(info => {
    if (info.infix_upgrade !== undefined) info.infix_upgrade = stats[info.infix_upgrade];
    return info;
  });
  return ''' + js(data) + '''.map(
    ([id, name, image, rarity, type, level, vendor_value, flags, text, detail]) => ({
      id, name, icon: icons[image], rarity, type, level, vendor_value, flags,
      description: descriptions[text], details: details[detail],
    })
  );
})();
''')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--resume', action='store_true', help='Reuse partial downloads after an interruption.')
    args = parser.parse_args()
    CACHE.mkdir(exist_ok=True, parents=True)
    ICONS.mkdir(exist_ok=True)
    with concurrent.futures.ThreadPoolExecutor(16) as pool:
        quotes = dataset('commerce/prices', args.resume, pool)
        stamp = datetime.fromtimestamp((CACHE / 'commerce-prices.json').stat().st_mtime, timezone.utc)
        prices(quotes, stamp.isoformat(timespec='seconds'))
        recipes(dataset('recipes', args.resume, pool))
        items = dataset('items', args.resume, pool)
        wanted = {19697, 19721, 19976, 19725, 19722, 19701, 19700, 19699, 19702, 19718, 19719, 19720,
                  19726, 24295, 24289, 24283, 24277, 24272, 24290, 24358, 24351, 24344, 24337,
                  24330, 24323, 24316, 24309, 46747, 46741, 46742, 46744, 46745, 46740, 46739,
                  19750, 19743, 19748, 19729, 19730, 19731, 19732, 19741, 19728, 19723,
                  19727, 19724, 19738, 19739, 19740, 19713, 19703, 19709, 19710, 19711, 19712,
                  19714, 19715, 19716, 19717, 24273, 24278, 24284, 24296, 24300, 24357,
                  24356, 24355, 24354, 24353, 24352, 24350, 24349, 24348, 24347, 24346, 24345,
                  19669, 19670, 19671, 19672, 19673, 19674, 19675, 19676, 19677, 19679,
                  19680, 19681, 19682, 19683, 19684, 19685, *range(19900, 19926)}
        # Include representative high-value infusions and the initial recipe page.
        wanted.update({
            81807, 81679, 49442, 8996, 45943, 41461, 96758, 9091, 12667, 12710, 8984, 100453,
            100479, 9082, 9085, 13497, 66923, 12591, 9180, 46051, 8990, 14073, 13534,
            19742, 24292, 19688, 19794, 19919, 12852, 12892, 24325, 41560, 12840, 12888,
            24607, 12834, 12815, 97487, 19733, 19789, 19740, 19960,
        })
        active = [r for r in quotes if r['buys']['unit_price'] and r['sells']['unit_price']]
        for side in ['buys', 'sells']:
            wanted.update(r['id'] for r in sorted(active, key=lambda r: -r[side]['quantity'])[:25])
        wanted.update(r['id'] for r in items if r['rarity'] == 'Legendary' and r['id'] < 31000)
        local = [i for i in pool.map(save_icon, [r for r in items if r['id'] in wanted]) if i]
        catalog(items, local)
        print(len(local), 'offline icons')


if __name__ == '__main__':
    main()
