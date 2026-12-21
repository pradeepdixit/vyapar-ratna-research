from __future__ import annotations
import json, re, zipfile
from collections import defaultdict
from pathlib import Path
from lxml import etree

SRC = Path('/home/ubuntu/upload/NIFTY_50_1MIN_2015_2026_panchang_updated.xlsx')
OUT = Path('/home/ubuntu/astrominute/public/research-source/nifty-swing-research.json')
NS = '{http://schemas.openxmlformats.org/spreadsheetml/2006/main}'


def col_index(ref: str) -> int:
    letters = re.match(r'[A-Z]+', ref).group(0)
    n = 0
    for ch in letters: n = n * 26 + ord(ch) - 64
    return n - 1


def shared_strings(z: zipfile.ZipFile):
    vals = []
    with z.open('xl/sharedStrings.xml') as f:
        for _, elem in etree.iterparse(f, events=('end',), tag=NS + 'si'):
            vals.append(''.join(elem.itertext()))
            elem.clear()
    return vals


def cell_value(cell, strings):
    v = cell.find(NS + 'v')
    if v is None: return ''
    value = v.text or ''
    if cell.get('t') == 's':
        try: return strings[int(value)]
        except (ValueError, IndexError): return ''
    return value


def as_float(v):
    try: return float(v)
    except (TypeError, ValueError): return None


def push_feature(stats, dim, value, ret):
    if not value or ret is None: return
    s = stats[dim][str(value)]
    s['n'] += 1
    s['sum'] += ret
    if ret > 0.0005: s['up'] += 1
    elif ret < -0.0005: s['down'] += 1
    else: s['flat'] += 1


def finalize_day(rows, daily, swings, feature_stats, stats):
    if not rows: return
    valid = [r for r in rows if r['close'] is not None and r['open'] is not None]
    if not valid: return
    first, last = valid[0], valid[-1]
    opening = first['open']; closing = last['close']
    high = max((r['high'] for r in valid if r['high'] is not None), default=closing)
    low = min((r['low'] for r in valid if r['low'] is not None), default=closing)
    final_pct = (closing - opening) / opening if opening else 0
    daily.append({'date': first['date'], 'year': int(first['year']) if first['year'] else None, 'rows': len(rows), 'start': first['time'], 'end': last['time'], 'open': opening, 'close': closing, 'high': high, 'low': low, 'returnPct': round(final_pct * 100, 5), 'rangePct': round((high-low)/opening*100, 5) if opening else 0, 'direction': 'UP' if final_pct > 0.0005 else 'DOWN' if final_pct < -0.0005 else 'SIDEWAYS'})
    # Evidence-based minute forward returns. Future candles are outcomes only, never inputs.
    for i, r in enumerate(rows):
        for horizon, key in ((15, 'forward15'), (60, 'forward60')):
            if i + horizon < len(rows) and r['close'] and rows[i+horizon]['close']:
                future_ret = (rows[i+horizon]['close'] - r['close']) / r['close']
                for dim, value in r['features'].items(): push_feature(feature_stats[key], dim, value, future_ret)
    # A transparent zig-zag swing detector: 0.25% reversal from current pivot, not a fabricated forecast.
    threshold = 0.0025
    closes = [r['close'] for r in valid]
    if len(closes) < 2 or not opening: return
    pivot_i, pivot = 0, closes[0]; trend = None; leg_start = 0
    for i in range(1, len(closes)):
        move = (closes[i] - pivot) / pivot if pivot else 0
        if trend is None:
            if abs(move) >= threshold:
                trend = 'UP' if move > 0 else 'DOWN'; leg_start = pivot_i; pivot_i = i; pivot = closes[i]
        elif trend == 'UP':
            if closes[i] >= pivot: pivot_i, pivot = i, closes[i]
            elif (pivot - closes[i]) / pivot >= threshold:
                swings.append({'date': first['date'], 'direction': 'UP', 'start': rows[leg_start]['time'], 'end': rows[pivot_i]['time'], 'pct': round((pivot-closes[leg_start])/closes[leg_start]*100, 5), 'from': closes[leg_start], 'to': pivot})
                trend, leg_start, pivot_i, pivot = 'DOWN', pivot_i, i, closes[i]
        else:
            if closes[i] <= pivot: pivot_i, pivot = i, closes[i]
            elif (closes[i] - pivot) / pivot >= threshold:
                swings.append({'date': first['date'], 'direction': 'DOWN', 'start': rows[leg_start]['time'], 'end': rows[pivot_i]['time'], 'pct': round((closes[leg_start]-pivot)/closes[leg_start]*100, 5), 'from': closes[leg_start], 'to': pivot})
                trend, leg_start, pivot_i, pivot = 'UP', pivot_i, i, closes[i]
    stats['rows'] += len(rows)
    stats['days'] += 1


def main():
    OUT.parent.mkdir(parents=True, exist_ok=True)
    daily, swings = [], []
    feature_stats = {'forward15': defaultdict(lambda: defaultdict(lambda: {'n':0,'up':0,'down':0,'flat':0,'sum':0.0})), 'forward60': defaultdict(lambda: defaultdict(lambda: {'n':0,'up':0,'down':0,'flat':0,'sum':0.0}))}
    stats = {'rows': 0, 'days': 0, 'missingOhlc': 0, 'invalidTimestamp': 0}
    with zipfile.ZipFile(SRC) as z:
        strings = shared_strings(z)
        day_rows, current_date = [], None
        with z.open('xl/worksheets/sheet1.xml') as f:
            for _, row_el in etree.iterparse(f, events=('end',), tag=NS + 'row'):
                cells = {}
                for cell in row_el.findall(NS + 'c'):
                    cells[col_index(cell.get('r'))] = cell_value(cell, strings)
                row_el.clear()
                if not cells: continue
                if not daily and cells.get(0) == 'date':
                    headers = {i: v for i, v in cells.items()}; continue
                if 'headers' not in locals(): continue
                rec = {headers.get(i, f'col{i}'): v for i, v in cells.items()}
                d = rec.get('local_date','')
                if d != current_date:
                    finalize_day(day_rows, daily, swings, feature_stats, stats)
                    day_rows, current_date = [], d
                opening, high, low, close = map(as_float, (rec.get('open'), rec.get('high'), rec.get('low'), rec.get('close')))
                if any(x is None for x in (opening, high, low, close)): stats['missingOhlc'] += 1
                dims = ['vara_hi','paksha','tithi','yoga','karana','moon_rashi_hi','moon_nakshatra_hi','moon_nakshatra_pada','Sun_rashi_hi','Sun_nakshatra_hi','Sun_nakshatra_pada','Mars_rashi_hi','Mars_nakshatra_hi','Mercury_rashi_hi','Mercury_nakshatra_hi','Jupiter_rashi_hi','Jupiter_nakshatra_hi','Venus_rashi_hi','Venus_nakshatra_hi','Saturn_rashi_hi','Saturn_nakshatra_hi','Rahu_rashi_hi','Rahu_nakshatra_hi','Ketu_rashi_hi','Ketu_nakshatra_hi','hora_graha_hi','moon_yuti_graha_hi','moon_yuti_status_hi']
                day_rows.append({'date': d, 'time': rec.get('local_time',''), 'year': rec.get('year',''), 'open': opening, 'high': high, 'low': low, 'close': close, 'features': {k:rec.get(k,'') for k in dims}})
        finalize_day(day_rows, daily, swings, feature_stats, stats)
    def serialise_features(bucket):
        out = {}
        for dim, categories in bucket.items():
            items=[]
            for value,s in categories.items():
                if s['n'] < 50: continue
                directional=s['up']+s['down']; up_rate=s['up']/directional if directional else 0.5
                items.append({'value':value,'n':s['n'],'up':s['up'],'down':s['down'],'flat':s['flat'],'upRate':round(up_rate,4),'avgForwardPct':round(s['sum']/s['n']*100,5),'bias':'UP' if up_rate>=0.55 else 'DOWN' if up_rate<=0.45 else 'MIXED'})
            out[dim]=sorted(items,key=lambda x:(abs(x['upRate']-.5),x['n']),reverse=True)[:40]
        return out
    result={'meta':{'source':SRC.name,'method':'Historical descriptive evidence; 0.25% intraday zig-zag reversal; forward outcomes are not used as inputs','forwardHorizonMinutes':[15,60],'swingThresholdPct':0.25},'stats':stats,'dateRange':{'start':daily[0]['date'] if daily else None,'end':daily[-1]['date'] if daily else None},'dailyProfiles':daily,'swings':sorted(swings,key=lambda x:abs(x['pct']),reverse=True)[:500],'featureEvidence':{'forward15':serialise_features(feature_stats['forward15']),'forward60':serialise_features(feature_stats['forward60'])}}
    OUT.write_text(json.dumps(result,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
    print(json.dumps({'rows':stats['rows'],'days':stats['days'],'swings':len(swings),'bytes':OUT.stat().st_size,'dateRange':result['dateRange']}))

if __name__ == '__main__': main()
