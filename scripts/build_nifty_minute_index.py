"""Lossless float64 extract of every source row for browser historical matching.
Only the user's workbook is used. No interpolation or synthetic candles.
"""
from __future__ import annotations
import gzip
import json
import math
import re
import struct
import zipfile
from collections import Counter
from datetime import datetime
from pathlib import Path
from lxml import etree

SOURCE = Path('/home/ubuntu/upload/NIFTY_50_1MIN_2015_2026_panchang_updated.xlsx')
ROOT = Path('/home/ubuntu/astrominute/public/research-source/nifty-minute')
NS = '{http://schemas.openxmlformats.org/spreadsheetml/2006/main}'
COLUMNS = ['timestampMs', 'open', 'high', 'low', 'close', 'Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn', 'Rahu', 'Ketu']
REFS = ['B', 'C', 'D', 'E', 'F', 'G', 'H', 'X', 'AD', 'AJ', 'AP', 'AV', 'BB', 'BH', 'BN', 'BT']
# Regex is used only on bounded, complete row fragments from the XLSX XML.
CELL = re.compile(rb'<c\b[^>]*\br="(' + b'|'.join(x.encode() for x in REFS) + rb')\d+"([^>]*)>(.*?)</c>', re.S)
VAL = re.compile(rb'<v>(.*?)</v>', re.S)
ROWNUM = re.compile(rb'<row\b[^>]*\br="(\d+)"')
HEADER = re.compile(rb'<c\b[^>]*\br="([A-Z]+)1"([^>]*)>(.*?)</c>', re.S)
PACK = struct.Struct('<14d')


def strings_from(z):
    strings = []
    with z.open('xl/sharedStrings.xml') as stream:
        for _, node in etree.iterparse(stream, events=('end',), tag=NS+'si'):
            strings.append(''.join(t.text or '' for t in node.iter(NS+'t')))
            node.clear()
            while node.getprevious() is not None:
                del node.getparent()[0]
    return strings


def fragments(stream):
    buf = b''
    while True:
        block = stream.read(4*1024*1024)
        if not block: break
        buf += block
        parts = buf.split(b'</row>')
        buf = parts.pop()
        for part in parts:
            start = part.find(b'<row ')
            if start >= 0: yield part[start:]
    if b'<row ' in buf: raise ValueError('Truncated source worksheet XML')


def decode(attrs, body, strings):
    v = VAL.search(body)
    if not v: return ''
    raw = v.group(1).decode()
    return strings[int(raw)] if b't="s"' in attrs else raw


def main():
    ROOT.mkdir(parents=True, exist_ok=True)
    total = valid = excluded = 0
    audit = {'ohlcInvalid':0,'longitudeInvalid':0,'timestampInvalid':0,'duplicateTimestamps':0,'nonIncreasingTimestamps':0,'withinDayGaps':0,'outside0915To1515':0,'missingSelectedFields':Counter()}
    days=[]; chunks=[]; headers=[]
    month=None; handle=None; month_rows=0; month_first=None; month_last=None
    current_day=None; day_start=0; day_count=0; previous=None
    issues_path=ROOT/'excluded-rows.csv'
    issues=issues_path.open('w');issues.write('source_row,reason\n')
    def finish_day():
        if current_day is not None:
            days.append({'date':current_day,'chunk':month+'.bin.gz','startRow':day_start,'count':day_count})
    def finish_chunk():
        if handle:
            handle.close()
            path=ROOT/(month+'.bin.gz')
            chunks.append({'file':path.name,'rows':month_rows,'bytes':path.stat().st_size,'first':month_first,'last':month_last})
    with zipfile.ZipFile(SOURCE) as z:
        strings=strings_from(z)
        print('Shared strings ready:',len(strings),flush=True)
        with z.open('xl/worksheets/sheet1.xml') as stream:
            for fragment in fragments(stream):
                m=ROWNUM.search(fragment)
                if not m: raise ValueError('Source row without row number')
                source_row=int(m.group(1))
                if source_row==1:
                    headers=[decode(a,b,strings) for _,a,b in HEADER.findall(fragment)]
                    continue
                total+=1
                row={ref.decode():decode(attrs,body,strings) for ref,attrs,body in CELL.findall(fragment)}
                for ref in REFS:
                    if not row.get(ref): audit['missingSelectedFields'][ref]+=1
                reason=None
                try:
                    timestamp=datetime.fromisoformat(row['F'])
                    if timestamp.utcoffset() is None: raise ValueError('timezone absent')
                    epoch=timestamp.timestamp()*1000
                    day=row['G']; clock=row['H']
                    if day!=timestamp.strftime('%Y-%m-%d') or clock!=timestamp.strftime('%H:%M:%S'): raise ValueError('timestamp/local date mismatch')
                    datetime.strptime(day,'%Y-%m-%d')
                except (KeyError,ValueError,OverflowError):
                    reason='invalid timestamp'; audit['timestampInvalid']+=1
                try:
                    prices=[float(row[x]) for x in ['B','C','D','E']]
                    if not all(math.isfinite(v) and v>0 for v in prices): raise ValueError()
                    o,h,l,c=prices
                    if h<max(o,c,l)-1e-7 or l>min(o,c,h)+1e-7: raise ValueError()
                except (KeyError,ValueError):
                    reason='invalid OHLC'; audit['ohlcInvalid']+=1
                try:
                    longitudes=[float(row[x]) for x in ['X','AD','AJ','AP','AV','BB','BH','BN','BT']]
                    if not all(math.isfinite(v) and 0<=v<360 for v in longitudes): raise ValueError()
                except (KeyError,ValueError):
                    reason='invalid longitude'; audit['longitudeInvalid']+=1
                if reason:
                    excluded+=1;issues.write(f'{source_row},{reason}\n');continue
                new_month=day[:7]
                if day!=current_day:
                    finish_day()
                    if new_month!=month:
                        finish_chunk()
                        month=new_month;month_rows=0;month_first=day
                        handle=gzip.open(ROOT/(month+'.bin.gz'),'wb',compresslevel=6)
                    current_day=day;day_start=month_rows;day_count=0
                if previous is not None:
                    previous_epoch,previous_day=previous
                    if epoch==previous_epoch: audit['duplicateTimestamps']+=1
                    if epoch<=previous_epoch: audit['nonIncreasingTimestamps']+=1
                    if day==previous_day and epoch-previous_epoch!=60000: audit['withinDayGaps']+=1
                previous=(epoch,day)
                if not ('09:15:00'<=clock<='15:15:00'): audit['outside0915To1515']+=1
                handle.write(PACK.pack(epoch,*prices,*longitudes))
                month_rows+=1;day_count+=1;valid+=1;month_last=day
                if total%25000==0: print(f'Processed {total:,} source rows; current {day}; valid {valid:,}',flush=True)
    finish_day();finish_chunk();issues.close()
    assert total==valid+excluded
    assert sum(x['rows'] for x in chunks)==valid
    assert sum(x['count'] for x in days)==valid
    assert total==1020592, f'Unexpected source row count: {total}'
    manifest={'version':1,'source':SOURCE.name,'sheet':'NIFTY Data','sourceHeaders':headers,'totalRows':total,'validRows':valid,'excludedRows':excluded,'columns':COLUMNS,'rowWidth':14,'encoding':'float64-le-gzip','chunks':chunks,'days':days,'audit':audit,'range':{'start':days[0]['date'],'end':days[-1]['date']},'notes':['User-provided single-source OHLC and sidereal longitudes; source values retained as float64 without rounding.','Every source row audited; excluded invalid rows listed separately; no interpolation.','Source covers 2015-01-09 through 2026-01-22, not all of 2026.','Observed minute event changes are not exact Swiss boundary timestamps.','No real-time market price feed.']}
    (ROOT/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,separators=(',',':')))
    print(json.dumps({'totalRows':total,'validRows':valid,'excludedRows':excluded,'days':len(days),'chunks':len(chunks),'compressedBytes':sum(x['bytes'] for x in chunks),'audit':audit}),flush=True)

if __name__=='__main__':main()
