import type { AstroSnapshot } from '../lib/astro';
import { SBC_CELLS, SBC_NAKSHATRAS, nakshatra28, type SbcMode, type SbcVedha } from '../lib/sbc';

const SYMBOLS = ['☉','☽','♂','☿','♃','♀','♄','☊','☋'];
const RASHIS = ['मेष','वृषभ','मिथुन','कर्क','सिंह','कन्या','तुला','वृश्चिक','धनु','मकर','कुंभ','मीन'];
const WEEKDAYS = ['रविवार','सोमवार','मंगलवार','बुधवार','गुरुवार','शुक्रवार','शनिवार'];
const INNER = [
  ['ई','','','','','','','','अ'], ['', 'ऋ','ग','स','द','च','ल','उ',''],
  ['', 'ख','ऐ','कुंभ','मीन','मेष','ऌ','अ',''], ['', 'ज','मकर','अः','शुक्रवार','ओ','वृषभ','व',''],
  ['', 'भ','धनु','गुरुवार','शनिवार','रवि / मंगल','मिथुन','क',''], ['', 'य','वृश्चिक','अं','सोम / बुध','औ','कर्क','ह',''],
  ['', 'न','ए','तुला','कन्या','सिंह','ॡ','ड',''], ['', 'ॠ','त','र','प','ट','म','ऊ',''],
  ['इ','','','','','','','','आ'],
];

function signDegree(longitude: number) { const value = ((longitude % 30) + 30) % 30; const deg = Math.floor(value); const minutes = Math.floor((value - deg) * 60); return `${String(deg).padStart(2, '0')}°${String(minutes).padStart(2, '0')}′`; }
function cellFor(name: string) { return SBC_CELLS.find(cell => cell.name === name); }
function filterText(values: string[], fallback: string) { return values.length ? values.join(' · ') : fallback; }
function colorForVedhas(vedhas: SbcVedha[]) { return vedhas.some(v => v.kind === 'malefic') ? 'red' : vedhas.some(v => v.kind === 'benefic') ? 'green' : vedhas.length ? 'gold' : ''; }

export default function NativeSbcPlate({ snapshot, current, selectedPlanets = [], targetFilters = [], marketFilters = [], mode = 'all-three', focus = 'चंद्रमा', onCellSelect }: {
  snapshot: AstroSnapshot | null; current: SbcVedha[]; selectedPlanets?: string[]; targetFilters?: string[]; marketFilters?: string[]; mode?: SbcMode; focus?: string; onCellSelect?: (name: string) => void;
}) {
  const planets = snapshot?.planets.slice(0, 9) ?? [];
  const occupied = new Map<string, any[]>();
  for (const planet of planets) { const name = SBC_NAKSHATRAS[nakshatra28(planet.longitude)]; const values = occupied.get(name) ?? []; values.push(planet); occupied.set(name, values); }
  const focusPlanet = planets.find(planet => planet.name === focus) ?? planets.find(planet => planet.name === 'चंद्रमा');
  const perNakshatra = (name: string) => current.filter(vedha => vedha.target === name || vedha.source === name);
  const planetAt = (name: string) => occupied.get(name) ?? [];
  const liveTargets = new Set(current.map(vedha => vedha.target)); const sourceNames = new Set(current.map(vedha => vedha.source));
  const day = snapshot ? WEEKDAYS[snapshot.weekday] ?? '—' : '—'; const panchangTithi = snapshot ? `${snapshot.paksha} · तिथि ${snapshot.tithi}` : '—';
  const marketText = filterText(marketFilters, 'सभी बाजार'); const planetText = filterText(selectedPlanets, 'सभी ग्रह'); const targetText = filterText(targetFilters, 'सभी नक्षत्र');
  const tableRows: Array<[string, (name: string) => string]> = [
    ['ग्रह मण्डल', name => planetAt(name).map(p => p.name).join(' · ') || '—'],
    ['नक्षत्र', name => name], ['पाद', name => planetAt(name).map(p => `पाद ${p.pada}`).join(' · ') || '1 · 2 · 3 · 4'],
    ['राशि', name => planetAt(name).map(p => RASHIS[p.sign] ?? '—').join(' · ') || '—'],
    ['अंश', name => planetAt(name).map(p => signDegree(p.longitude)).join(' · ') || '—'],
    ['गति', name => planetAt(name).map(p => `${p.speed.toFixed(3)}°/दिन${p.retrograde ? ' ℞' : ''}`).join(' · ') || '—'],
    ['नक्षत्र-वेध', name => { const v = perNakshatra(name); return v.length ? `${v.length} · ${v.map(x => x.direction).join('/')}` : '—'; }],
    ['शुभ / क्रूर', name => { const v = perNakshatra(name); return v.length ? `${v.filter(x => x.kind === 'benefic').length} / ${v.filter(x => x.kind === 'malefic').length}` : '—'; }],
  ];
  const leftRows = [['स्वर / वर्ण', 'source table उपलब्ध होने पर'], ['तिथि', panchangTithi], ['वार', day], ['राशि', focusPlanet ? RASHIS[focusPlanet.sign] : '—'], ['नक्षत्र', focusPlanet ? SBC_NAKSHATRAS[nakshatra28(focusPlanet.longitude)] : '—'], ['पाद', focusPlanet ? `पाद ${focusPlanet.pada}` : '—'], ['ग्रहबल', 'source numeric table नहीं'], ['वेधफल', `${current.filter(v => v.kind === 'benefic').length} शुभ · ${current.filter(v => v.kind === 'malefic').length} क्रूर`]];
  const rightRows = [['दिशा', `${current.filter(v => v.direction === 'वाम').length} वाम · ${current.filter(v => v.direction === 'सम्मुख').length} सम्मुख · ${current.filter(v => v.direction === 'दक्षिण').length} दक्षिण`], ['देश-काल', snapshot ? 'स्थान से live गणना' : '—'], ['पण्य', marketText], ['शुभ / क्रूर', `${current.filter(v => v.kind === 'benefic').length} / ${current.filter(v => v.kind === 'malefic').length}`], ['स्रोत पाद', current.slice(0, 3).map(v => `${v.planet} · ${v.sourcePada ?? '—'}`).join(' · ') || '—'], ['target पाद', current.slice(0, 3).map(v => `${v.target} · ${v.targetPada ?? '—'}`).join(' · ') || '—'], ['नवांश वेध', `${current.filter(v => v.navamsaVedha).length} live`], ['सारणी फल', current.length ? 'वेधफल ऊपर live' : 'कोई live वेध नहीं']];

  return <section className="native-sbc-plate" aria-label="Native Sarvatobhadra Chakra live plate">
    <header className="native-plate-heading"><strong>सर्वतोभद्रचक्र</strong><span>पूर्व दिशा · LIVE वेध / पाद / बाजार filter</span><em>{snapshot ? `LIVE · ${planets.length} ग्रह · ${current.length} वेध` : 'गणना लंबित'}</em></header>
    <div className="native-filter-strip"><span><b>बाजार</b>{marketText}</span><span><b>ग्रह</b>{planetText}</span><span><b>वेधित नक्षत्र</b>{targetText}</span><span><b>वेध पद्धति</b>{mode === 'all-three' ? 'तीनों ज्यामितीय वेध' : mode}</span></div>
    <div className="native-plate-table native-top-table"><div className="native-label">सारणी field</div>{SBC_NAKSHATRAS.map(name => <div key={`head-${name}`} className="native-value">{name}</div>)}{tableRows.map(([row, value]) => <div className="native-table-row" key={row}><b>{row}</b>{SBC_NAKSHATRAS.map(name => <span key={`${row}-${name}`}>{value(name)}</span>)}</div>)}</div>
    <div className="native-plate-main">
      <div className="native-side-table">{leftRows.map(([label, value]) => <div key={label}><b>{label}</b><span>{value}</span></div>)}</div>
      <div className="native-center-wrap"><div className="native-center-grid">
        {Array.from({ length: 81 }, (_, index) => { const row = Math.floor(index / 9); const col = index % 9; const cell = SBC_CELLS.find(item => item.row === row && item.col === col); const name = cell?.name ?? ''; const cellPlanets = planetAt(name); const cellVedhas = perNakshatra(name); const target = Boolean(name && liveTargets.has(name)); const source = Boolean(name && sourceNames.has(name)); return <button type="button" key={`native-cell-${index}`} className={`native-cell ${cell ? 'outer-cell' : 'inner-cell'} ${target ? 'target-cell' : ''} ${source ? 'source-cell' : ''} ${colorForVedhas(cellVedhas)}`} onClick={() => name && onCellSelect?.(name)} title={name || 'अंतर cell'}><span className="native-cell-base">{name || INNER[row][col]}</span>{cellPlanets.map((planet, planetIndex) => <strong key={`${planet.name}-${planetIndex}`} className="native-planet-label">{SYMBOLS[planets.indexOf(planet)]} {planet.name}<small>पाद {planet.pada}{planet.retrograde ? ' · ℞' : ''}</small></strong>)}</button>; })}
        <svg className="native-vedha-arrows" viewBox="0 0 900 900" preserveAspectRatio="none" aria-label="Live planetary vedh arrows"><defs><marker id="native-arrow-green" markerWidth="10" markerHeight="10" refX="8" refY="4" orient="auto"><path d="M0,0 L0,8 L8,4 z" fill="#166534"/></marker><marker id="native-arrow-red" markerWidth="10" markerHeight="10" refX="8" refY="4" orient="auto"><path d="M0,0 L0,8 L8,4 z" fill="#991b1b"/></marker><marker id="native-arrow-gold" markerWidth="10" markerHeight="10" refX="8" refY="4" orient="auto"><path d="M0,0 L0,8 L8,4 z" fill="#946b08"/></marker></defs>{current.map(vedha => { const sourceCell = cellFor(vedha.source); const targetCell = cellFor(vedha.target); if (!sourceCell || !targetCell) return null; const marker = vedha.kind === 'benefic' ? 'green' : vedha.kind === 'malefic' ? 'red' : 'gold'; const color = vedha.kind === 'benefic' ? '#166534' : vedha.kind === 'malefic' ? '#991b1b' : '#946b08'; return <line key={`${vedha.planet}-${vedha.target}-${vedha.direction}`} x1={sourceCell.col * 100 + 50} y1={sourceCell.row * 100 + 50} x2={targetCell.col * 100 + 50} y2={targetCell.row * 100 + 50} stroke={color} strokeWidth="3" strokeDasharray="12 7" strokeLinecap="round" markerEnd={`url(#native-arrow-${marker})`}><title>{vedha.planet} · {vedha.source} → {vedha.target} · {vedha.direction} · {vedha.kind}</title></line>; })}</svg>
      </div><div className="native-center-caption"><strong>जीवित ग्रह-स्थिति और वेध</strong><span>{snapshot ? `${new Date(snapshot.iso).toLocaleString('hi-IN')} · source/target arrows live` : 'पहले तारीख और समय लागू करें'}</span></div></div>
      <div className="native-side-table">{rightRows.map(([label, value]) => <div key={label}><b>{label}</b><span>{value}</span></div>)}</div>
    </div>
    <div className="native-plate-table native-bottom-table"><div className="native-label">रंग संकेत</div>{SBC_NAKSHATRAS.map(name => { const colour = colorForVedhas(perNakshatra(name)); return <div className={`native-value ${colour}`} key={`bottom-${name}`}>{colour === 'red' ? 'क्रूर' : colour === 'green' ? 'शुभ' : perNakshatra(name).length ? 'मिश्र' : '—'}</div>; })}</div>
    <footer className="native-plate-footer"><span>Source: live Swiss Ephemeris / Lahiri snapshot · copy / CSV नीचे उपलब्ध</span><span>native HTML/SVG · source data बदलने पर boxes भी बदलते हैं</span></footer>
  </section>;
}
