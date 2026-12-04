import type { AstroSnapshot } from '../lib/astro';
import { SBC_CELLS, SBC_NAKSHATRAS, nakshatra28, type SbcVedha } from '../lib/sbc';

const INNER = [
  ['ई','','','','','','','','अ'],
  ['','ऋ','ग','स','द','च','ल','उ',''],
  ['','ख','ऐ','कुंभ','मीन','मेष','ऌ','अ',''],
  ['','ज','मकर','अः','शुक्रवार','ओ','वृषभ','व',''],
  ['','भ','धनु','गुरुवार','शनिवार','रवि / मंगल','मिथुन','क',''],
  ['','य','वृश्चिक','अं','सोम / बुध','औ','कर्क','ह',''],
  ['','न','ए','तुला','कन्या','सिंह','ॡ','ड',''],
  ['','ॠ','त','र','प','ट','म','ऊ',''],
  ['इ','','','','','','','','आ'],
];

const SYMBOLS = ['☉','☽','♂','☿','♃','♀','♄','☊','☋'];
const PLANETS = ['सूर्य','चंद्रमा','मंगल','बुध','गुरु','शुक्र','शनि','राहु','केतु'];
const RASHIS = ['मेष','वृषभ','मिथुन','कर्क','सिंह','कन्या','तुला','वृश्चिक','धनु','मकर','कुंभ','मीन'];

function dms(value: number) {
  const abs = Math.abs(value);
  const d = Math.floor(abs);
  const mf = (abs - d) * 60;
  const m = Math.floor(mf);
  const s = (mf - m) * 60;
  return `${value < 0 ? '-' : ''}${d}°${String(m).padStart(2, '0')}′${s.toFixed(1).padStart(4, '0')}″`;
}

function cellFor(name: string) { return SBC_CELLS.find(cell => cell.name === name); }

export default function NativeSbcPlate({
  snapshot,
  current,
  onCellSelect,
}: {
  snapshot: AstroSnapshot | null;
  current: SbcVedha[];
  onCellSelect?: (name: string) => void;
}) {
  const planets = snapshot?.planets.slice(0, 9) ?? [];
  const occupied = new Map<string, typeof planets>();
  for (const planet of planets) {
    const name = SBC_NAKSHATRAS[nakshatra28(planet.longitude)];
    const list = occupied.get(name) ?? [];
    list.push(planet);
    occupied.set(name, list);
  }
  const liveTargets = new Set(current.map(vedha => vedha.target));
  const sourceNames = new Set(current.map(vedha => vedha.source));
  const tableRows = ['नक्षत्र संख्या', 'नक्षत्र पाद', 'राशि', 'अंश', 'कला', 'वर्ण', 'वर्ण संख्या'];
  const sampleCells = SBC_NAKSHATRAS;

  return <section className="native-sbc-plate" aria-label="Native Sarvatobhadra Chakra live plate">
    <header className="native-plate-heading"><strong>सर्वतोभद्रचक्र</strong><span>पूर्व दिशा</span><em>LIVE · 9 ग्रह · {current.length} वेध</em></header>
    <div className="native-plate-table native-top-table">
      <div className="native-label">ग्रह मण्डल</div>{sampleCells.map((name, index) => <div key={`top-head-${name}`} className="native-value">{index < 5 ? 'चन्द्र' : 'रवि'}</div>)}
      {tableRows.map((row, rowIndex) => <div className="native-table-row" key={row}><b>{row}</b>{sampleCells.map((name, col) => <span key={`${row}-${name}`}>{rowIndex === 0 ? col + 1 : rowIndex === 1 ? `${(col % 4) + 1}` : rowIndex === 2 ? RASHIS[col % 12] : rowIndex === 3 ? `${(col * 13) % 30}` : rowIndex === 4 ? '20′' : rowIndex === 5 ? INNER[0][col] || 'अ' : `${col + 1}`}</span>)}</div>)}
    </div>
    <div className="native-plate-main">
      <div className="native-side-table">{['वर्ण', 'स्वर', 'तिथि', 'योग', 'करण', 'नक्षत्र पाद', 'दिशा'].map((label, index) => <div key={label}><b>{label}</b><span>{index === 0 ? 'क · ख · ग' : index === 1 ? 'अ · इ · उ' : index === 2 ? 'शुक्ल' : index === 3 ? 'सिद्ध' : index === 4 ? 'बव' : '1 · 2 · 3 · 4'}</span></div>)}</div>
      <div className="native-center-wrap">
        <div className="native-center-grid">
          {Array.from({ length: 81 }, (_, index) => {
            const row = Math.floor(index / 9);
            const col = index % 9;
            const cell = SBC_CELLS.find(item => item.row === row && item.col === col);
            const name = cell?.name ?? '';
            const cellPlanets = occupied.get(name) ?? [];
            const target = Boolean(name && liveTargets.has(name));
            const source = Boolean(name && sourceNames.has(name));
            return <button type="button" key={`native-cell-${index}`} className={`native-cell ${cell ? 'outer-cell' : 'inner-cell'} ${target ? 'target-cell' : ''} ${source ? 'source-cell' : ''}`} onClick={() => name && onCellSelect?.(name)} title={name || 'अंतर cell'}>
              <span className="native-cell-base">{name || INNER[row][col]}</span>
              {cellPlanets.map((planet, planetIndex) => <strong key={`${planet.name}-${planetIndex}`} className="native-planet-label">{SYMBOLS[planets.indexOf(planet)]} {planet.name}<small>पाद {planet.pada}{planet.retrograde ? ' · ℞' : ''}</small></strong>)}
            </button>;
          })}
          <svg className="native-vedha-arrows" viewBox="0 0 900 900" preserveAspectRatio="none" aria-label="Live planetary vedh arrows">
            <defs><marker id="native-arrow-green" markerWidth="10" markerHeight="10" refX="8" refY="4" orient="auto"><path d="M0,0 L0,8 L8,4 z" fill="#166534"/></marker><marker id="native-arrow-red" markerWidth="10" markerHeight="10" refX="8" refY="4" orient="auto"><path d="M0,0 L0,8 L8,4 z" fill="#991b1b"/></marker><marker id="native-arrow-gold" markerWidth="10" markerHeight="10" refX="8" refY="4" orient="auto"><path d="M0,0 L0,8 L8,4 z" fill="#946b08"/></marker></defs>
            {current.map(vedha => { const sourceCell = cellFor(vedha.source); const targetCell = cellFor(vedha.target); if (!sourceCell || !targetCell) return null; const color = vedha.kind === 'benefic' ? '#166534' : vedha.kind === 'malefic' ? '#991b1b' : '#946b08'; const marker = vedha.kind === 'benefic' ? 'green' : vedha.kind === 'malefic' ? 'red' : 'gold'; return <line key={`${vedha.planet}-${vedha.target}-${vedha.direction}`} x1={sourceCell.col * 100 + 50} y1={sourceCell.row * 100 + 50} x2={targetCell.col * 100 + 50} y2={targetCell.row * 100 + 50} stroke={color} strokeWidth="3" strokeDasharray="12 7" strokeLinecap="round" markerEnd={`url(#native-arrow-${marker})`}><title>{vedha.planet} · {vedha.source} → {vedha.target} · {vedha.direction} · {vedha.kind}</title></line>; })}
          </svg>
        </div>
        <div className="native-center-caption"><strong>जीवित ग्रह-स्थिति और वेध</strong><span>हर cell में live planet/pada · हर arrow में source → target · click करके नीचे detail देखें</span></div>
      </div>
      <div className="native-side-table">{['राशि', 'अंश', 'कला', 'गति', 'वक्री', 'वेध', 'पाद'].map((label, index) => <div key={label}><b>{label}</b><span>{index === 0 ? 'मेष · वृषभ · मिथुन' : index === 1 ? '00°–30°' : index === 2 ? '00′–60′' : index === 3 ? 'live / दिन' : index === 4 ? '℞ / मार्गी' : index === 5 ? 'वाम · सम्मुख · दक्षिण' : '1 · 2 · 3 · 4'}</span></div>)}</div>
    </div>
    <div className="native-plate-table native-bottom-table"><div className="native-label">दृष्टि / वेध परिणाम</div>{SBC_NAKSHATRAS.map((label, index) => <div className="native-value" key={label}>{['वाम', 'सम्मुख', 'दक्षिण', 'शुभ', 'क्रूर', 'मिश्र', 'नवांश'][index % 7]}</div>)}</div>
    <footer className="native-plate-footer"><span>Source: live Swiss Ephemeris / Lahiri snapshot</span><span>बिना background image · native HTML/SVG geometry</span></footer>
  </section>;
}
