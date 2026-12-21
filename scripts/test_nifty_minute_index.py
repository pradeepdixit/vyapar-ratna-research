"""Audit browser index coverage and all monthly compressed chunks."""
import gzip
import json
from pathlib import Path
import numpy as np

ROOT=Path('/home/ubuntu/astrominute/public/research-source/nifty-minute')
m=json.loads((ROOT/'manifest.json').read_text())
assert m['totalRows']==1020592
assert m['validRows']+m['excludedRows']==m['totalRows']
assert m['rowWidth']==14
assert len(m['sourceHeaders'])==105
assert sum(x['rows'] for x in m['chunks'])==m['validRows']
assert sum(x['count'] for x in m['days'])==m['validRows']
count=0
for chunk in m['chunks']:
    raw=gzip.decompress((ROOT/chunk['file']).read_bytes())
    assert len(raw)==chunk['rows']*14*8,chunk['file']
    rows=np.frombuffer(raw,dtype='<f8').reshape(-1,14)
    assert np.isfinite(rows).all()
    assert ((rows[:,5:]>=0)&(rows[:,5:]<360)).all()
    assert (rows[:,1:5]>0).all()
    assert (rows[:,2]>=rows[:,3]).all()
    count+=len(rows)
    for day in [d for d in m['days'] if d['chunk']==chunk['file']]:
        sub=rows[day['startRow']:day['startRow']+day['count']]
        assert len(sub)==day['count']
        # All epoch timestamps belong to the advertised IST calendar date.
        import datetime
        zone=datetime.timezone(datetime.timedelta(hours=5,minutes=30))
        for timestamp in sub[:,0]:
            assert datetime.datetime.fromtimestamp(timestamp/1000,zone).date().isoformat()==day['date']
first=m['chunks'][0]
row=np.frombuffer(gzip.decompress((ROOT/first['file']).read_bytes()),dtype='<f8').reshape(-1,14)[0]
assert list(row[1:5])==[8285.45,8295.9,8285.45,8292.1]
assert count==m['validRows']
print('PASS: All source rows accounted for; all monthly gzip/float64 payloads verified; day offsets/IST dates correct; first source OHLC unchanged.')
print(json.dumps({'rows':count,'days':len(m['days']),'chunks':len(m['chunks']),'audit':m['audit']}))
