import { useMemo, useRef, useState } from 'react';
import { DateTime } from 'luxon';
import { Download, Play, Square } from 'lucide-react';
import { calculateAstro, NAKSHATRAS, RASHIS, type AstroSnapshot } from '../lib/astro';
import { angleDistance, matchingRules, type BookData } from '../lib/rules';
import { vedhas } from '../lib/sbc';
import { exportRows } from '../lib/export';
import type { Location } from './LocationFields';

type Props = { data: BookData; snapshot: AstroSnapshot | null; location: Location };
type Sample = { iso: string; snapshot: AstroSnapshot; events: EventRow[] };
type EventRow = { time: string; kind: string; title: string; detail: string; priority: number };
const PLANETS = ['सूर्य','चंद्रमा','मंगल','बुध','गुरु','शुक्र','शनि','राहु','केतु'];
const localInput = (iso: string, zone: string) => DateTime.fromISO(iso).setZone(zone).toFormat("yyyy-MM-dd'T'HH:mm");
const displayTime = (iso: string, zone: string) => DateTime.fromISO(iso).setZone(zone).toFormat('dd MMM yyyy · HH:mm');
const signedDelta = (a: number, b: number) => { const d = (a - b + 540) % 360 - 180; return d; };
function planetName(snapshot: AstroSnapshot, name: string) { return snapshot.planets.find(p => p.name === name); }
function eventsFor(previous: Sample | undefined, current: AstroSnapshot, zone: string, data: BookData): EventRow[] {
  if (!previous) return [{ time: displayTime(current.iso, zone), kind: 'SESSION START', title: 'पहला minute sample', detail: 'इस समय के 9 ग्रहों का पूरा snapshot तैयार है।', priority: 1 }];
  const out: EventRow[] = [];
  const time = displayTime(current.iso, zone);
  for (const name of PLANETS) {
    const now = planetName(current, name), before = planetName(previous.snapshot, name);
    if (!now || !before) continue;
    const changes: string[] = [];
    if (now.sign !== before.sign) changes.push(`राशि ${RASHIS[before.sign]} → ${RASHIS[now.sign]}`);
    if (now.nakshatra !== before.nakshatra) changes.push(`नक्षत्र ${NAKSHATRAS[before.nakshatra]} → ${NAKSHATRAS[now.nakshatra]}`);
    else if (now.pada !== before.pada) changes.push(`पाद ${before.pada} → ${now.pada}`);
    if (now.retrograde !== before.retrograde) changes.push(now.retrograde ? 'वक्री शुरू' : 'मार्गी शुरू');
    if (changes.length) out.push({ time, kind: 'PLANET CHANGE', title: `${name} में परिवर्तन`, detail: changes.join(' · '), priority: 5 });
    const delta = signedDelta(now.longitude, before.longitude);
    if (Math.abs(delta) >= 0.02) out.push({ time, kind: 'MOVE', title: `${name} का minute move`, detail: `${before.longitude.toFixed(6)}° → ${now.longitude.toFixed(6)}° · ${delta >= 0 ? '+' : ''}${delta.toFixed(6)}°`, priority: 2 });
  }
  for (let i = 0; i < PLANETS.length; i++) for (let j = i + 1; j < PLANETS.length; j++) {
    const a = planetName(current, PLANETS[i]), b = planetName(current, PLANETS[j]), pa = planetName(previous.snapshot, PLANETS[i]), pb = planetName(previous.snapshot, PLANETS[j]);
    if (!a || !b || !pa || !pb) continue;
    const nowAngle = angleDistance(a.longitude, b.longitude), oldAngle = angleDistance(pa.longitude, pb.longitude);
    if (nowAngle <= 3 && oldAngle > 3) out.push({ time, kind: 'CONJUNCTION', title: `${a.name} — ${b.name} युति बनी`, detail: `angular distance ${nowAngle.toFixed(6)}°`, priority: 10 });
    else if (nowAngle <= 1 && Math.abs(nowAngle - oldAngle) >= 0.001) out.push({ time, kind: 'CLOSE ANGLE', title: `${a.name} — ${b.name} निकट कोण`, detail: `${oldAngle.toFixed(6)}° → ${nowAngle.toFixed(6)}°`, priority: 4 });
  }
  const oldVedha = vedhas(previous.snapshot, 'all-three').length, newVedha = vedhas(current, 'all-three').length;
  if (oldVedha !== newVedha) out.push({ time, kind: 'SBC CHANGE', title: 'SBC वेध count बदला', detail: `${oldVedha} → ${newVedha} geometric vedha`, priority: 8 });
  const oldRules = matchingRules(data.rules, previous.snapshot).length, newRules = matchingRules(data.rules, current).length;
  if (oldRules !== newRules) out.push({ time, kind: 'BOOK RULE', title: 'Active book-rule count बदला', detail: `${oldRules} → ${newRules} computable rules`, priority: 7 });
  return out;
}
function planetLine(snapshot: AstroSnapshot, name: string) {
  const p = planetName(snapshot, name);
  return p ? `${p.longitude.toFixed(6)}° · ${RASHIS[p.sign]} · ${NAKSHATRAS[p.nakshatra]}-${p.pada}${p.retrograde ? ' · वक्री' : ' · मार्गी'}` : '—';
}
export default function MyStockSelection({ data, snapshot, location }: Props) {
  const defaultStart = snapshot ? localInput(snapshot.iso, location.zone) : DateTime.now().setZone(location.zone).startOf('day').set({ hour: 9, minute: 15 }).toFormat("yyyy-MM-dd'T'HH:mm");
  const defaultEnd = DateTime.fromISO(defaultStart, { zone: location.zone }).set({ hour: 15, minute: 15 }).toFormat("yyyy-MM-dd'T'HH:mm");
  const [date, setDate] = useState(defaultStart.slice(0, 10));
  const [startTime, setStartTime] = useState('09:15');
  const [endTime, setEndTime] = useState('15:15');
  const [samples, setSamples] = useState<Sample[]>([]);
  const [selected, setSelected] = useState(0);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [error, setError] = useState('');
  const run = useRef(0);
  const stop = useRef(false);
  const calculate = async () => {
    const start = DateTime.fromISO(`${date}T${startTime}`, { zone: location.zone });
    const end = DateTime.fromISO(`${date}T${endTime}`, { zone: location.zone });
    if (!start.isValid || !end.isValid || end.toMillis() < start.toMillis()) { setError('Date और start/end time सही भरें।'); return; }
    const count = Math.floor((end.toMillis() - start.toMillis()) / 60000) + 1;
    if (count > 1441) { setError('एक session में अधिकतम 1,441 minute रखें।'); return; }
    const id = ++run.current; stop.current = false; setBusy(true); setError(''); setSamples([]); setSelected(0); setProgress(`0 / ${count} minute`);
    const out: Sample[] = [];
    try {
      for (let i = 0; i < count; i++) {
        if (stop.current || id !== run.current) return;
        const t = start.plus({ minutes: i });
        const astro = await calculateAstro(t.toJSDate(), location.lat, location.lon, location.zone);
        const sample: Sample = { iso: astro.iso, snapshot: astro, events: [] };
        sample.events = eventsFor(out.at(-1), astro, location.zone, data);
        out.push(sample);
        if (i % 5 === 0) { setProgress(`${i + 1} / ${count} minute · ${t.toFormat('dd MMM HH:mm')}`); await new Promise(resolve => setTimeout(resolve, 0)); }
      }
      setSamples(out); setProgress(`गणना पूरी · ${count} minute samples`);
    } catch (e) { if (id === run.current) setError(e instanceof Error ? e.message : String(e)); }
    finally { if (id === run.current) setBusy(false); }
  };
  const allEvents = useMemo(() => samples.flatMap(sample => sample.events).sort((a, b) => b.priority - a.priority || a.time.localeCompare(b.time)), [samples]);
  const active = samples[selected];
  const download = () => exportRows(samples.flatMap(sample => PLANETS.map(name => { const p = planetName(sample.snapshot, name); return { समय: displayTime(sample.iso, location.zone), ग्रह: name, निरयन_डिग्री: p?.longitude.toFixed(8) ?? '', राशि: p ? RASHIS[p.sign] : '', नक्षत्र: p ? NAKSHATRAS[p.nakshatra] : '', पाद: p?.pada ?? '', गति: p?.retrograde ? 'वक्री' : 'मार्गी', परिवर्तन: sample.events.map(e => `${e.kind}: ${e.title}`).join(' · ') }; })), 'minute-planet-research', 'xlsx');
  return <><div className="page-heading"><div><div className="eyebrow">MINUTE-WISE PLANET RESEARCH · 09:15–15:15</div><h1>My Stock Selection List</h1><p>अब यह page stock ranking नहीं है। चुने हुए date और समय में हर minute के 9 ग्रह, उनका छोटा movement, युति, SBC बदलाव और book-rule change research करें।</p></div><button className="button secondary" onClick={download} disabled={!samples.length}><Download size={16}/> Excel डाउनलोड</button></div>
    <section className="panel minute-research-controls"><div className="section-title"><div><h2>1-minute ग्रह timeline</h2><p className="note">Default session 09:15 AM से 03:15 PM तक है। Date, start time और end time बदलकर फिर गणना करें। दोनों endpoints शामिल हैं।</p></div><span className="tag">हर 1 minute · {location.name}</span></div><div className="intraday-inputs"><label>तारीख<input type="date" value={date} onChange={e => setDate(e.target.value)}/></label><label>शुरुआती समय<input type="time" value={startTime} onChange={e => setStartTime(e.target.value)}/></label><label>अंतिम समय<input type="time" value={endTime} onChange={e => setEndTime(e.target.value)}/></label><button className="button primary" onClick={() => void calculate()} disabled={busy}><Play size={16}/>{busy ? 'गणना चल रही है…' : '1-minute गणना करें'}</button>{busy && <button className="button" onClick={() => { stop.current = true; run.current++; setBusy(false); setProgress('गणना रोक दी गई।'); }}><Square size={16}/>रोकें</button>}</div>{progress && <div className="progress-wrap"><div className="progress-label"><span>{progress}</span><span>{location.zone}</span></div><progress value={samples.length} max={Math.max(samples.length, 1)}/></div>}{error && <div className="notice error">{error}</div>}</section>
    {!samples.length && !busy && <div className="empty"><h3>Date और time range देकर गणना शुरू करें</h3><p>हर minute पर Swiss Ephemeris · Lahiri से 9 ग्रहों का snapshot बनेगा।</p></div>}
    {samples.length > 0 && <><section className="panel minute-event-panel"><div className="section-title"><div><div className="eyebrow">EVENTS FIRST</div><h2>सबसे महत्वपूर्ण बदलाव / युति सबसे ऊपर</h2></div><span className="tag">{allEvents.length} events · {samples.length} minutes</span></div>{allEvents.length ? <div className="minute-events">{allEvents.slice(0, 60).map((event, index) => <article className={`minute-event priority-${event.priority}`} key={`${event.time}-${event.kind}-${index}`}><strong>{event.kind}</strong><h3>{event.title}</h3><span>{event.time}</span><p>{event.detail}</p></article>)}</div> : <p className="note">इस range में कोई discrete ग्रह-परिवर्तन या नई युति detect नहीं हुई; नीचे हर minute का continuous movement उपलब्ध है।</p>}</section>
      <section className="panel"><div className="section-title"><h2>पूरी 1-minute list</h2><span className="tag">{samples.length} rows · selected {displayTime(active!.iso, location.zone)}</span></div><div className="minute-timeline"><input type="range" min="0" max={samples.length - 1} value={selected} onChange={e => setSelected(Number(e.target.value))}/><select value={selected} onChange={e => setSelected(Number(e.target.value))}>{samples.map((sample, index) => <option key={sample.iso} value={index}>{displayTime(sample.iso, location.zone)}{sample.events.length ? ` · ${sample.events.length} event` : ''}</option>)}</select></div><div className="table-scroll"><table className="minute-summary-table"><thead><tr><th>#</th><th>समय</th>{PLANETS.map(name => <th key={name}>{name}</th>)}<th>Event</th></tr></thead><tbody>{samples.map((sample, index) => <tr className={sample.events.length ? 'minute-event-row' : ''} key={sample.iso}><td>{index + 1}</td><td className="mono"><button className="text-button" onClick={() => setSelected(index)}>{displayTime(sample.iso, location.zone)}</button></td>{PLANETS.map(name => <td key={name}>{planetLine(sample.snapshot, name)}</td>)}<td>{sample.events.map(event => <div key={event.kind + event.title}><strong>{event.kind}</strong><br/><small>{event.title}</small></div>)}</td></tr>)}</tbody></table></div></section>
      <section className="panel"><div className="section-title"><h2>चुने हुए minute का पूरा ग्रह snapshot</h2><span className="tag">{displayTime(active!.iso, location.zone)}</span></div><div className="table-scroll"><table><thead><tr><th>ग्रह</th><th>निरयन degree</th><th>राशि</th><th>नक्षत्र</th><th>पाद</th><th>गति</th><th>speed</th></tr></thead><tbody>{active!.snapshot.planets.slice(0, 9).map(planet => <tr key={planet.name}><td><strong>{planet.name}</strong></td><td className="mono">{planet.longitude.toFixed(8)}°</td><td>{RASHIS[planet.sign]}</td><td>{NAKSHATRAS[planet.nakshatra]}</td><td>{planet.pada}</td><td>{planet.retrograde ? 'वक्री' : 'मार्गी'}</td><td className="mono">{planet.speed.toFixed(8)}°/day</td></tr>)}</tbody></table></div></section>
      <section className="panel"><div className="section-title"><h2>चुने minute के ग्रह-ग्रह कोण</h2><span className="tag">36 pairs</span></div><div className="angle-grid">{PLANETS.flatMap((a, i) => PLANETS.slice(i + 1).map(b => ({ a, b, angle: angleDistance(planetName(active!.snapshot, a)!.longitude, planetName(active!.snapshot, b)!.longitude) }))).sort((a, b) => a.angle - b.angle).map(pair => <div key={pair.a + pair.b}><strong>{pair.a} — {pair.b}</strong><span>{pair.angle.toFixed(6)}°</span></div>)}</div></section>
    </>}
  </>;
}
