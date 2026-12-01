import { useEffect, useMemo, useRef, useState } from 'react';
import { DateTime } from 'luxon';
import { Play, Copy, Download, Square } from 'lucide-react';
import { calculateAstro, type AstroSnapshot } from '../lib/astro';
import { MATCH_PLANETS, PLANET_WEIGHTS, SESSION_COUNT, minuteClock, clockLabel, circularDifference, type SessionMatch, type SessionResults } from '../lib/sessionMatching';
import './HistoricalPrediction.css';

type Props = { snapshot: AstroSnapshot | null; location: { lat: number; lon: number; zone: string } };

function ForwardReturnDistribution({ matches }: { matches: SessionMatch[] }) {
  const distribution = useMemo(() => [1, 3, 7].map((horizon) => {
    const values = matches.map((match) => match.forwardReturns?.find((item) => item.horizon === horizon)?.value ?? null).filter((value): value is number => value !== null).sort((a, b) => a - b);
    const percentile = (p: number) => values.length ? values[Math.min(values.length - 1, Math.floor((values.length - 1) * p))] : null;
    return { horizon, count: values.length, median: percentile(0.5), p25: percentile(0.25), p75: percentile(0.75) };
  }), [matches]);
  return <section className="panel forward-return-panel"><div className="section-title"><div><h2>Top-K forward return distribution</h2><p className="note">Historical analog date के बाद उपलब्ध वास्तविक daily close से; synthetic future price नहीं।</p></div><span className="tag">median · P25 · P75</span></div><div className="forward-return-grid">{distribution.map((item) => <article key={item.horizon}><strong>+{item.horizon} trading day</strong><span className={item.median !== null && item.median >= 0 ? 'return-up' : 'return-down'}>{item.median === null ? 'INSUFFICIENT DATA' : `${item.median >= 0 ? '+' : ''}${item.median.toFixed(3)}% median`}</span><small>P25: {item.p25 === null ? '—' : `${item.p25.toFixed(3)}%`} · P75: {item.p75 === null ? '—' : `${item.p75.toFixed(3)}%`} · n={item.count}</small></article>)}</div><p className="note">यह historical distribution है, target-date की guaranteed संभावना नहीं। market OHLC उपलब्ध न हो तो संबंधित horizon खाली रहता है।</p></section>;
}

export default function HistoricalPrediction({ snapshot, location }: Props) {
  const initialDate = snapshot ? DateTime.fromISO(snapshot.iso).setZone('Asia/Kolkata').toISODate()! : DateTime.now().setZone('Asia/Kolkata').toISODate()!;
  const [date, setDate] = useState(initialDate);
  const [target, setTarget] = useState<number[][]>([]);
  const [result, setResult] = useState<SessionResults | null>(null);
  const [calculatedDate, setCalculatedDate] = useState('');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [error, setError] = useState('');
  const [selected, setSelected] = useState(0);
  const [minute, setMinute] = useState(0);
  const [copyStatus, setCopyStatus] = useState('');
  const workerRef = useRef<Worker | null>(null);
  const runRef = useRef(0);
  useEffect(() => () => { runRef.current++; workerRef.current?.terminate(); }, []);
  function cancel() { runRef.current++; workerRef.current?.terminate(); workerRef.current = null; setBusy(false); setProgress('गणना रोकी गई।'); }
  async function calculate() {
    const start = DateTime.fromISO(`${date}T09:15`, { zone: 'Asia/Kolkata' });
    if (!start.isValid || start.year < 1800 || start.year > 2399) { setError('1800–2399 की सही तारीख भरें।'); return; }
    cancel(); const run = ++runRef.current;
    setBusy(true); setProgress('361 मिनटों की ग्रह गणना शुरू…'); setError(''); setResult(null); setSelected(0); setMinute(0); setCopyStatus('');
    try {
      const degrees: number[][] = [];
      for (let i = 0; i < SESSION_COUNT; i++) {
        if (run !== runRef.current) return;
        const s = await calculateAstro(start.plus({ minutes: i }).toJSDate(), location.lat, location.lon, 'Asia/Kolkata');
        degrees.push(MATCH_PLANETS.map(([name]) => {
          const p = s.planets.find(p => p.name === name);
          if (!p) throw new Error(`${name} की गणना उपलब्ध नहीं।`);
          return p.longitude;
        }));
        if (i % 12 === 0) { setProgress(`${date} · ${clockLabel(minuteClock(i))} · ${i + 1}/361 मिनट के ग्रह calculate`); await new Promise(resolve => setTimeout(resolve, 0)); }
      }
      if (run !== runRef.current) return;
      setTarget(degrees); setCalculatedDate(date);
      const worker = new Worker(new URL('../lib/sessionMatch.worker.ts', import.meta.url), { type: 'module' });
      workerRef.current = worker;
      worker.onmessage = ({ data }) => {
        if (run !== runRef.current) return;
        if (data.type === 'progress') setProgress(data.text);
        else { if (data.type === 'complete') { setResult(data.result); setMinute(data.result.matches[0]?.bestTargetIndex ?? 0); setProgress('Minute-wise मिलान पूरा।'); } else { setError(data.text); setProgress(''); } worker.terminate(); workerRef.current = null; setBusy(false); }
      };
      worker.onerror = () => { if (run === runRef.current) { setError('Historical worker नहीं चल पाया। कृपया फिर प्रयास करें।'); setProgress(''); setBusy(false); worker.terminate(); workerRef.current = null; } };
      const base = new URL(import.meta.env.BASE_URL, window.location.href).href;
      worker.postMessage({ base, date, target: degrees });
    } catch (e) { if (run === runRef.current) { setError(e instanceof Error ? e.message : String(e)); setBusy(false); setProgress(''); } }
  }
  const active = result?.matches[selected];
  const rowsText = () => ['Rank\tDate\tTarget time IST\tHistorical time IST\tWeighted difference\tEqual-weight mean difference\tSimilarity (%)\tForward 1D (%)\tForward 3D (%)\tForward 7D (%)', ...(result?.matches ?? []).map((m, i) => `${i + 1}\t${m.date}\t${minuteClock(m.bestTargetIndex)}\t${m.minutes[m.bestTargetIndex].time}\t${m.weightedDifference.toFixed(6)}\t${m.meanDifference.toFixed(6)}\t${m.similarity.toFixed(4)}\t${m.forwardReturns?.find(x => x.horizon === 1)?.value?.toFixed(4) ?? ''}\t${m.forwardReturns?.find(x => x.horizon === 3)?.value?.toFixed(4) ?? ''}\t${m.forwardReturns?.find(x => x.horizon === 7)?.value?.toFixed(4) ?? ''}`)].join('\n');
  async function copy() { try { await navigator.clipboard.writeText(rowsText()); setCopyStatus('Copy हो गया'); } catch { setCopyStatus('Copy अनुमति नहीं मिली; CSV download करें।'); } }
  function download() { const blob = new Blob(['\ufeff' + rowsText().replaceAll('\t', ',')], { type: 'text/csv;charset=utf-8' }); const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = `nearest-10-dates-${calculatedDate}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
  return <div className="prediction-page nearest-session-page">
    <div className="page-heading"><div><div className="eyebrow">MINUTE-WISE · WEIGHTED 9-PLANET · WALK-FORWARD FILE HISTORY</div><h1>Nearest 10 Historical Dates</h1><p>सभी 9 ग्रहों की weighted circular distance से top-K historical analogs, चुनी तारीख से पहले का history और उपलब्ध वास्तविक daily close से forward-return distribution देखें।</p><a className="button secondary" href={import.meta.env.BASE_URL + 'research-source/pasted_content_9.txt'} download>इस सुधार का source text देखें</a></div></div>
    <section className="panel nearest-session-controls"><label>शोध की तारीख (IST)<input type="date" value={date} onChange={e => { setDate(e.target.value); setResult(null); setTarget([]); setCalculatedDate(''); setProgress(''); setCopyStatus(''); setError(''); }} disabled={busy}/></label><div><strong>09:15 AM → 03:15 PM</strong><p>दोनों समय शामिल · 361 मिनट · 9 ग्रह · 3,249 लक्ष्य ग्रह-अंश</p></div><button className="button primary" onClick={() => void calculate()} disabled={busy}><Play size={18}/>ग्रहों का मिलान करें</button>{busy && <button className="button" onClick={cancel}><Square size={18}/>रोकें</button>}</section>
    <section className="panel"><h2>File 9 के अनुसार लागू research contract</h2><p>चुनी तारीख के 09:15 AM–03:15 PM के हर मिनट पर सभी 9 ग्रह calculate होते हैं। प्रत्येक historical row के लिए circular distance सभी ग्रहों पर एक साथ निकाली जाती है—सूर्य/चन्द्रमा weight <strong>{PLANET_WEIGHTS[0]}×</strong>, बुध/शुक्र/मंगल <strong>1×</strong> और गुरु/शनि/राहु/केतु <strong>0.75×</strong>। Weighted mean primary score है; राशि-नक्षत्र-पाद केवल transparent tie-breaker हैं।</p><p><strong>Strict 1° Moon rejection हटाया गया है।</strong> हर candidate date weighted multi-planet score से rank होती है; इसलिए 1° से अधिक चन्द्र अंतर होने पर भी candidate छिपाया नहीं जाता। Interpolation को actual market return पर लागू नहीं किया गया है, क्योंकि interpolated row की वास्तविक OHLC candle नहीं होती—website file में उपलब्ध वास्तविक row और वास्तविक close ही इस्तेमाल करती है।</p><p><strong>Walk-forward:</strong> चुनी target date से पहले की historical rows ही input हैं। Target date या उसके बाद की कोई row analog search में नहीं जाती। Top-K = 10 analogs चुने जाते हैं। प्रत्येक historical match के बाद उपलब्ध अगली trading dates के वास्तविक close से 1-day, 3-day और 7-day forward returns निकाले जाते हैं।</p><p>Similarity = 100 × (1 − weighted mean distance/180) है—यह geometric similarity है, अपने-आप तेजी/मंदी probability नहीं। Vedh/विश्वा इस page पर fabricated score के रूप में नहीं जोड़े जाते; उनके लिए अलग verified input चाहिए। Overfitting control के लिए यह page केवल सीमित 3 horizons दिखाता है; p-value/Bonferroni और out-of-sample yearly report अभी अलग validation task हैं, इसलिए उन्हें CHECKED नहीं दिखाया जाता।</p></section>
    {progress && <p className="prediction-progress" role="status">{progress}</p>}{error && <div className="notice error" role="alert">{error}</div>}
    {result && <><section className="prediction-summary-grid"><div><span>शोध की तारीख</span><strong>{calculatedDate}</strong></div><div><span>Top-K weighted analogs</span><strong>{result.matches.length}</strong></div><div><span>Moon-only rejection</span><strong>हटाया गया</strong></div><div><span>Rows जाँची</span><strong>{result.scannedRows.toLocaleString('en-IN')}</strong></div></section>
      <ForwardReturnDistribution matches={result.matches} />
      <section className="panel"><div className="section-title"><h2>सबसे नजदीकी {result.matches.length} weighted analogs</h2><div className="nearest-session-actions"><button className="button" disabled={!active} onClick={() => void copy()}><Copy size={18}/>Copy list</button><button className="button" disabled={!active} onClick={download}><Download size={18}/>CSV</button></div></div>{copyStatus && <p role="status">{copyStatus}</p>}<div className="nearest-date-list">{result.matches.map((m, i) => <button key={m.date} className={`nearest-date-card ${selected === i ? 'selected' : ''}`} onClick={() => { setSelected(i); setMinute(m.bestTargetIndex); }}><strong>#{i + 1} · {m.date}</strong><span>Weighted अंतर {m.weightedDifference.toFixed(5)}°</span><span>चंद्रमा अंतर {m.moonDifference.toFixed(5)}° · समान-भार औसत {m.meanDifference.toFixed(4)}°</span><span>Similarity {m.similarity.toFixed(3)}%</span><span>शोध: {clockLabel(minuteClock(m.bestTargetIndex))} IST</span><span>मिला समय: {clockLabel(m.minutes[m.bestTargetIndex].time)} IST</span><small>361 शोध मिनट · {m.historicalMinutes.length} historical rows · 9 ग्रह · walk-forward</small></button>)}</div></section>
      {active && <><section className="panel"><h2>प्राथमिक ग्रहों की nearest जाँच</h2><p><strong>Target समय: {clockLabel(minuteClock(active.bestTargetIndex))} IST</strong> — सूर्य → चंद्रमा → बुध → गुरु को पहले पढ़ें। प्रत्येक ग्रह का सबसे नजदीकी historical row और वास्तविक समय अलग दिखाया गया है। यह diagnostic है; तारीख की rank सभी 9 ग्रहों वाली एक ही row से तय है।</p><div className="nearest-planet-summary">{MATCH_PLANETS.map(([name], p) => <div key={name}><strong>{name}</strong><span>{active.planetNearest[p].difference.toFixed(5)}° · {clockLabel(active.planetNearest[p].time)} IST</span></div>)}</div></section>
      <section className="panel"><div className="section-title"><h2>हर शोध मिनट का nearest historical समय</h2><label>समय<select value={minute} onChange={e => setMinute(Number(e.target.value))}>{Array.from({ length: SESSION_COUNT }, (_, i) => <option key={i} value={i}>{clockLabel(minuteClock(i))}</option>)}</select></label></div><p><strong>{calculatedDate}</strong> बनाम <strong>{active.date}</strong> · शोध समय {clockLabel(minuteClock(minute))} IST → मिला समय {clockLabel(active.minutes[minute].time)} IST</p><div className="nearest-minute-grid">{MATCH_PLANETS.map(([name], p) => <article key={name}><h3>{name}</h3><p>शोध अंश: <b>{target[minute][p].toFixed(6)}°</b></p><p>Historical अंश: <b>{active.minutes[minute].degrees[p].toFixed(6)}°</b></p><p>अंतर: <b>{circularDifference(target[minute][p], active.minutes[minute].degrees[p]).toFixed(6)}°</b></p></article>)}</div><div className="nearest-session-actions"><button className="button" disabled={minute === 0} onClick={() => setMinute(minute - 1)}>पिछला मिनट</button><button className="button" disabled={minute === 360} onClick={() => setMinute(minute + 1)}>अगला मिनट</button></div></section></>}
    </>}
  </div>;
}
