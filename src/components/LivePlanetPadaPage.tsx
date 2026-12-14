import { useEffect, useState } from 'react';
import type { AstroSnapshot, Planet } from '../lib/astro';
import { calculateAstro, NAKSHATRAS, RASHIS } from '../lib/astro';
import type { Location } from './LocationFields';

type Props = { snapshot: AstroSnapshot | null; location: Location };
type Transition = { label: string; exact: boolean; targetNakshatra?: string; targetPada?: number };

const PLANET_COLORS: Record<string, string> = {
  सूर्य: '#b45309', चंद्रमा: '#2563eb', मंगल: '#b91c1c', बुध: '#047857',
  गुरु: '#a16207', शुक्र: '#7e22ce', शनि: '#334155', राहु: '#475569', केतु: '#92400e',
};

function degText(value: number) {
  const d = ((value % 30) + 30) % 30;
  const degrees = Math.floor(d);
  const minutes = Math.floor((d - degrees) * 60);
  const seconds = Math.round((((d - degrees) * 60) - minutes) * 60);
  return `${String(degrees).padStart(2, '0')}° ${String(minutes).padStart(2, '0')}′ ${String(seconds).padStart(2, '0')}″`;
}

function motion(p: Planet) {
  if (p.retrograde) return 'वक्री';
  if (p.speed > 0) return 'मार्गी';
  return 'गति उपलब्ध नहीं';
}

function navamsa(p: Planet) {
  const signStart = p.sign * 30;
  const within = ((p.longitude - signStart) + 360) % 30;
  const pada = Math.min(8, Math.floor(within / (30 / 9)));
  // Standard Parashari navamsa starts: movable = same sign, fixed = 9th,
  // dual = 5th. This is independent of the nakshatra pada label.
  const first = [0, 3, 6, 9].includes(p.sign) ? p.sign : [2, 5, 8, 11].includes(p.sign) ? (p.sign + 4) % 12 : (p.sign + 8) % 12;
  const navSign = (first + pada) % 12;
  return { number: Math.floor(p.longitude / (360 / 108)) + 1, sign: RASHIS[navSign] };
}

async function exactNextPadaTransition(snapshot: AstroSnapshot, planet: Planet, location: Location): Promise<Transition> {
  if (Math.abs(planet.speed) < 0.00001) return { label: 'गति बहुत कम — उपलब्ध नहीं', exact: false };
  const start = new Date(snapshot.iso);
  const width = 360 / 108;
  const withinPada = ((planet.longitude % width) + width) % width;
  const roughHours = (planet.speed > 0 ? width - withinPada : withinPada) / Math.abs(planet.speed) * 24;
  let end = new Date(start.getTime() + Math.max(roughHours * 1.35, 0.25) * 3600000);
  let endSnapshot = await calculateAstro(end, location.lat, location.lon, location.zone);
  let attempts = 0;
  while (endSnapshot.planets.find(p => p.name === planet.name)?.pada === planet.pada && attempts < 8) {
    end = new Date(end.getTime() + Math.max(roughHours * 1.5, 1) * 3600000);
    endSnapshot = await calculateAstro(end, location.lat, location.lon, location.zone);
    attempts += 1;
  }
  if (endSnapshot.planets.find(p => p.name === planet.name)?.pada === planet.pada) return { label: 'अगला पाद उपलब्ध नहीं', exact: false };
  let lo = start.getTime();
  let hi = end.getTime();
  for (let i = 0; i < 20; i += 1) {
    const mid = new Date((lo + hi) / 2);
    const midSnapshot = await calculateAstro(mid, location.lat, location.lon, location.zone);
    const midPlanet = midSnapshot.planets.find(p => p.name === planet.name);
    if (midPlanet?.pada === planet.pada) lo = mid.getTime(); else hi = mid.getTime();
  }
  const exactDate = new Date(hi);
  const after = await calculateAstro(exactDate, location.lat, location.lon, location.zone);
  const target = after.planets.find(p => p.name === planet.name);
  return { label: `${exactDate.toLocaleString('hi-IN', { dateStyle: 'medium', timeStyle: 'medium', timeZone: location.zone })} (exact search)`, exact: true, targetNakshatra: target ? NAKSHATRAS[target.nakshatra] : undefined, targetPada: target?.pada };
}

const ASPECT_HOUSES: Record<string, number[]> = {
  सूर्य: [7], चंद्रमा: [7], मंगल: [4, 7, 8], बुध: [7], गुरु: [5, 7, 9], शुक्र: [7], शनि: [3, 7, 10],
};

function aspectRows(planets: Planet[]) {
  return planets.flatMap(source => {
    const houses = ASPECT_HOUSES[source.name];
    if (!houses) return [];
    return houses.flatMap(house => planets.filter(target => target.name !== source.name && ((target.sign - source.sign + 12) % 12) + 1 === house).map(target => {
      const diff = ((target.longitude - source.longitude) + 360) % 360;
      return { source: source.name, target: target.name, house, diff };
    }));
  });
}

function PlanetRow({ p, transition }: { p: Planet; transition: Transition | undefined }) {
  const n = navamsa(p);
  return (
    <tr>
      <td><span className="live-pada-planet" style={{ borderColor: PLANET_COLORS[p.name] ?? '#64748b' }}>{p.name}</span></td>
      <td className="mono">{p.longitude.toFixed(6)}°</td>
      <td><strong>{RASHIS[p.sign]}</strong><br /><small>{degText(p.longitude)}</small></td>
      <td><strong>{NAKSHATRAS[p.nakshatra]}</strong></td>
      <td><span className="live-pada-badge">पाद {p.pada}</span></td>
      <td>{n.number} · {n.sign}</td>
      <td className={p.retrograde ? 'retro-text' : 'direct-text'}>{motion(p)}<br /><small>{p.speed.toFixed(6)}°/day</small></td>
      <td><small>{transition?.label ?? 'खोज हो रही है…'}</small></td>
    </tr>
  );
}

function PlanetCard({ p, transition }: { p: Planet; transition: Transition | undefined }) {
  const n = navamsa(p);
  return (
    <article className="live-pada-card">
      <div className="live-pada-card-title">
        <span className="live-pada-planet" style={{ borderColor: PLANET_COLORS[p.name] ?? '#64748b' }}>{p.name}</span>
        <span className="live-pada-badge">पाद {p.pada}</span>
      </div>
      <div className="live-pada-card-grid">
        <span><b>निरयन longitude</b>{p.longitude.toFixed(6)}°</span>
        <span><b>राशि</b>{RASHIS[p.sign]} · {degText(p.longitude)}</span>
        <span><b>नक्षत्र</b>{NAKSHATRAS[p.nakshatra]}</span>
        <span><b>नवांश</b>{n.number} · {n.sign}</span>
        <span><b>गति</b>{motion(p)}</span>
        <span><b>Swiss speed</b>{p.speed.toFixed(6)}°/day</span>
        <span><b>अगला पाद Gochar</b>{transition?.label ?? 'खोज हो रही है…'}{transition?.targetNakshatra && <small>→ {transition.targetNakshatra} पाद {transition.targetPada}</small>}</span>
      </div>
    </article>
  );
}

export default function LivePlanetPadaPage({ snapshot, location }: Props) {
  const planets = snapshot?.planets ?? [];
  const aspects = snapshot ? aspectRows(planets) : [];
  const [transitions, setTransitions] = useState<Record<string, Transition>>({});
  const [transitionStatus, setTransitionStatus] = useState('');
  useEffect(() => {
    let cancelled = false;
    if (!snapshot) { setTransitions({}); setTransitionStatus(''); return () => { cancelled = true; }; }
    setTransitions({}); setTransitionStatus('Exact Swiss event-search चल रही है…');
    void Promise.all(planets.map(async planet => [planet.name, await exactNextPadaTransition(snapshot, planet, location)] as const)).then(entries => {
      if (!cancelled) { setTransitions(Object.fromEntries(entries)); setTransitionStatus('Exact boundary search complete'); }
    }).catch(() => { if (!cancelled) setTransitionStatus('कुछ ग्रहों के लिए exact boundary उपलब्ध नहीं'); });
    return () => { cancelled = true; };
  }, [snapshot, location, planets]);
  const timestamp = snapshot ? new Date(snapshot.iso).toLocaleString('hi-IN', { dateStyle: 'medium', timeStyle: 'medium' }) : 'गणना लंबित';
  return (
    <section className="live-pada-page">
      <header className="live-pada-hero">
        <div>
          <div className="eyebrow"><span className="short-line" /> LIVE SWISS EPHEMERIS · LAHIRI</div>
          <h1>नवग्रह की लाइव स्थिति और चरण</h1>
          <p>चुने हुए date-time पर सीधे Swiss Ephemeris/Lahiri से ग्रहों का निरयन longitude, राशि, नक्षत्र और वर्तमान पाद।</p>
        </div>
        <div className="live-pada-status"><span className={snapshot ? 'status-led' : 'status-led off'} />{snapshot ? 'LIVE SNAPSHOT' : 'WAITING'}<small>{location.name}</small></div>
      </header>

      {snapshot ? <>
        <section className="live-pada-meta panel">
          <div><span>गणना समय</span><strong>{timestamp}</strong></div>
          <div><span>अयनांश</span><strong>Lahiri · {snapshot.ayanamsa.toFixed(6)}°</strong></div>
          <div><span>ग्रह</span><strong>{planets.length} / 9</strong></div>
          <div><span>स्थिति</span><strong>{snapshot.engine}</strong></div>
        </section>
        <section className="live-pada-table-panel panel">
          <div className="section-title"><div><div className="eyebrow">EXACT CURRENT PADA</div><h2>सभी live ग्रह — एक row में पूरी स्थिति</h2></div><span className="tag">पाद बदलने पर snapshot फिर calculate करें</span></div>
          <div className="live-pada-table-scroll"><table className="live-pada-table"><thead><tr><th>ग्रह</th><th>निरयन longitude</th><th>राशि / स्पष्ट अंश</th><th>नक्षत्र</th><th>चरण</th><th>नवांश</th><th>गति</th><th>अगला पाद Gochar</th></tr></thead><tbody>{planets.map(p => <PlanetRow key={p.name} p={p} transition={transitions[p.name]} />)}</tbody></table></div>
          <p className="live-transition-status">{transitionStatus}</p>
        </section>
        <section className="live-pada-cards"><div className="section-title"><div><div className="eyebrow">PLANET DETAIL CARDS</div><h2>ग्रहों का स्पष्ट live विवरण</h2></div></div><div className="live-pada-card-grid-wrap">{planets.map(p => <PlanetCard key={p.name} p={p} transition={transitions[p.name]} />)}</div></section>
        <section className="panel live-aspect-panel"><div className="section-title"><div><div className="eyebrow">CLASSICAL PARASHARI DRISHTI</div><h2>वर्तमान ग्रह-दृष्टि / aspect details</h2></div><span className="tag">whole-sign houses · exact angular separation</span></div>{aspects.length ? <div className="live-pada-table-scroll"><table className="live-pada-table"><thead><tr><th>दृष्टि देने वाला ग्रह</th><th>लक्ष्य ग्रह</th><th>दृष्टि</th><th>exact separation</th><th>नियम</th></tr></thead><tbody>{aspects.map(a => <tr key={`${a.source}-${a.target}-${a.house}`}><td><strong>{a.source}</strong></td><td>{a.target}</td><td>{a.house}th aspect</td><td className="mono">{a.diff.toFixed(6)}°</td><td>पाराशरी whole-sign दृष्टि</td></tr>)}</tbody></table></div> : <p className="muted">इस समय ग्रहों की राशियों में कोई listed classical ग्रह-दृष्टि नहीं मिली।</p>}<p className="live-aspect-note">राहु/केतु की अतिरिक्त 5/7/9 दृष्टि परंपरा-निर्भर है, इसलिए उसे यहाँ बिना चुने हुए शास्त्रीय school के नहीं जोड़ा गया।</p></section>
      </> : <div className="empty live-pada-empty"><h2>ग्रह गणना की प्रतीक्षा</h2><p>ऊपर global date-time चुनकर “गणना करें” दबाएँ। फिर सभी ग्रहों का current पाद और Swiss longitude यहाँ दिखेगा।</p></div>}

      <div className="live-pada-note"><strong>Accuracy status:</strong> ग्रह longitude Swiss Ephemeris के `SEFLG_SIDEREAL | SEFLG_SPEED` और `SE_SIDM_LAHIRI` से है। नक्षत्र 27×13°20′ और पाद 108×3°20′ विभाजन से निकाला गया है। Gochar समय अब उसी Swiss engine से boundary bracket + binary-search द्वारा निकाला जाता है; fallback में समय छिपाया जाता है, अनुमान नहीं दिखाया जाता।</div>
    </section>
  );
}
