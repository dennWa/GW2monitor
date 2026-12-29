"""Sample public historical offers for the initial market view, in two-hour intervals."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import json
import subprocess
import time

FEATURED = [
    19721, 19976, 19699, 30703, 24295, 19722, 24358, 19726, 24351, 24283,
    19700, 19697, 19701, 19702, 19718, 19719, 19720, 19725, 24289, 24277,
    24272, 24290, 24344, 24337, 24330, 24323, 24316, 24309, 30704, 30702,
    46747, 46741, 46742, 46744, 46745, 46740, 46739, 19750, 19743, 19748,
    19729, 19730, 19731, 19732, 19741, 19728, 19723, 19727, 19724, 19738,
    19739, 19740, 19713, 19703, 19709, 19710, 19711, 19712, 19714, 19715
]

def history(item):
    time.sleep(0.65)
    url = f'https://www.gw2bltc.com/api/tp/chart/{item}?type=Price'
    try:
        data = json.loads(subprocess.check_output(['curl','-fsS','--max-time','25',url]))
        cutoff = time.time() - 8 * 86400
        periods = {t//7200: [t*1000, ask, demand] for t, ask, bid, supply, demand, *_ in data
                   if t >= cutoff and ask > 0}
        return list(periods.values())
    except (OSError, ValueError, subprocess.CalledProcessError) as err:
        print(item, err)
        return []

with ThreadPoolExecutor(3) as pool:
    records = dict(zip(FEATURED, pool.map(history, FEATURED)))
path = Path(__file__).resolve().parents[1] / 'data/history.js'
path.write_text('globalThis.initialHistory = ' + json.dumps(records, separators=(',', ':')) +
                ';\nglobalThis.featured = ' + json.dumps(FEATURED) + ';\n')
print(sum(bool(record) for record in records.values()), 'items with history')
