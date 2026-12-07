import type { AstroSnapshot, Planet } from '../lib/astro';
import { SBC_NAKSHATRAS, nakshatra28, vedhas, type SbcVedha } from '../lib/sbc';
import { NAKSHATRA_VARNA_ENTRIES } from '../lib/sbcCrossSourceTables';

const RASHIS = ['मेष','वृषभ','मिथुन','कर्क','सिंह','कन्या','तुला','वृश्चिक','धनु','मकर','कुंभ','मीन'];
const NAV_LORDS = ['मंगल','शुक्र','बुध','चंद्र','सूर्य','बुध','शुक्र','मंगल','गुरु','शनि','शनि','गुरु'];
const STAR_ENGLISH = ['Aswini','Bharani','Krittika','Rohini','Mrigasira','Ardra','Punarvasu','Pushya','Aslesha','Magha','P. Phalguni','U. Phalguni','Hasta','Chitra','Swati','Visakha','Anuradha','Jyeshta','Moola','P. Ashada','U. Ashada','Abhijit','Sravana','Dhanishta','Satabhisha','P. Bhadrapada','U. Bhadrapada','Revati'];

function degree(longitude:number) {
  const x=((longitude%30)+30)%30; const d=Math.floor(x); const m=Math.floor((x-d)*60);
  return `${String(d).padStart(2,'0')}°${String(m).padStart(2,'0')}′`;
}
function navFor(p:Planet) {
  const absolute=((p.longitude%360)+360)%360;
  const navNumber=Math.min(108,Math.floor(absolute/(10/3))+1);
  const part=Math.min(8,Math.floor((((p.longitude%30)+30)%30)/(10/3)));
  const movable=[0,3,6,9].includes(p.sign); const dual=[2,5,8,11].includes(p.sign);
  const first=movable?p.sign:dual?(p.sign+4)%12:(p.sign+8)%12; const nav=(first+part)%12;
  return { navNumber, nav:RASHIS[nav], lord:NAV_LORDS[nav] };
}
function starEnglish(name:string) { return STAR_ENGLISH[SBC_NAKSHATRAS.indexOf(name)] ?? name; }
function varna(name:string, pada:number) {
  return NAKSHATRA_VARNA_ENTRIES.find(x=>x.nakshatra===starEnglish(name) && x.pada===pada)?.syllable ?? 'source entry नहीं';
}
function details(p:Planet) {
  const name=SBC_NAKSHATRAS[nakshatra28(p.longitude)]; const nav=navFor(p);
  return { name, rashi:RASHIS[p.sign], nav, degree:degree(p.longitude), kala:`${Math.floor((((p.longitude%30)+30)%30%1)*60)}′`, varna:varna(name,p.pada) };
}
function typeLabel(v:SbcVedha) { return v.kind==='benefic'?'शुभ वेध':v.kind==='malefic'?'क्रूर वेध':'मिश्र वेध'; }

export default function SbcDirectionalChart({ snapshot, locationName }: { snapshot: AstroSnapshot|null; locationName:string }) {
  const planets=snapshot?.planets.slice(0,9)??[];
  const allVedhas=snapshot?vedhas(snapshot,'all-three'):[];
  const planetByName=new Map(planets.map(p=>[p.name,p]));
  const rows=allVedhas.map((v,index)=>({ v, source:planetByName.get(v.planet), target: v.target ? SBC_NAKSHATRAS.indexOf(v.target) : -1, index })).filter(x=>x.source);
  return <div className="sbc-live-vedha-page">
    <div className="page-heading live-vedha-heading"><div><div className="eyebrow">LIVE SWISS EPHEMERIS · LAHIRI</div><h1>सर्वतोभद्रचक्र — live ग्रह वेध तालिका</h1><p>चयनित date/time पर ग्रह की वास्तविक स्थिति और उससे बनने वाले वेध।</p></div></div>
    <section className="live-vedha-panel"><div className="live-vedha-table-wrap"><table className="live-vedha-table"><thead><tr><th>ग्रह</th><th>नक्षत्र</th><th>राशि मंडल</th><th>नवांश संख्या</th><th>नवांश राशि</th><th>नवांशपति</th><th>स्पष्ट राशि अंश</th><th>कला</th><th>वर्ण</th><th>चरण संख्या</th><th>वेध target</th><th>target पाद</th><th>वेध</th><th>दिशा</th><th>वेध स्थिति</th></tr></thead><tbody>{rows.length?rows.map(({v,source,index})=>{const d=details(source!); return <tr key={`${v.planet}-${v.target}-${v.direction}-${index}`}><td className="planet-cell">{v.planet}{source!.retrograde?' ℞':''}</td><td>{d.name}</td><td>{d.rashi}</td><td>{String(d.nav.navNumber).padStart(3,'0')}</td><td>{d.nav.nav}</td><td>{d.nav.lord}</td><td>{d.degree}</td><td>{d.kala}</td><td>{d.varna}</td><td>पाद {source!.pada}</td><td>{v.target}</td><td>{v.targetPada?`पाद ${v.targetPada}`:'—'}</td><td className={v.kind==='malefic'?'vedha-malefic':v.kind==='benefic'?'vedha-benefic':'vedha-mixed'}>{typeLabel(v)}</td><td>{v.direction}</td><td>{v.navamsaVedha?'नवांश वेध':'नक्षत्र वेध'}</td></tr>}) : <tr><td colSpan={15} className="empty-vedha-row">इस selected date/time पर कोई वेध record उपलब्ध नहीं है।</td></tr>}</tbody></table></div></section>
    <div className="live-vedha-info"><div className="live-vedha-note"><strong>Live source:</strong> Swiss Ephemeris/Lahiri · प्रत्येक row में source ग्रह की वास्तविक स्थिति और वेध का target, पाद तथा दिशा दी गई है।</div><div className="live-vedha-meta"><span><strong>स्थान:</strong> {locationName}</span><span><strong>चयनित समय:</strong> {snapshot?new Date(snapshot.iso).toLocaleString('hi-IN'):'गणना लंबित'}</span><span><strong>कुल live ग्रह:</strong> {planets.length}</span><span><strong>वेध rows:</strong> {rows.length}</span><span>समय बदलने पर table फिर से calculate होगी।</span></div></div>
  </div>;
}
