import type { AstroSnapshot, Planet } from '../lib/astro';
import { SBC_CELLS, SBC_NAKSHATRAS, nakshatra28, vedhas, type SbcVedha } from '../lib/sbc';
import { NAKSHATRA_VARNA_ENTRIES } from '../lib/sbcCrossSourceTables';

const RASHIS = ['मेष','वृषभ','मिथुन','कर्क','सिंह','कन्या','तुला','वृश्चिक','धनु','मकर','कुंभ','मीन'];
const NAV_LORDS = ['मंगल','शुक्र','बुध','चंद्र','सूर्य','बुध','शुक्र','मंगल','गुरु','शनि','शनि','गुरु'];
const SYMBOLS = ['☉','☽','♂','☿','♃','♀','♄','☊','☋'];
const INNER = [['ई','','','','','','','','अ'],['','ऋ','ग','स','द','च','ल','उ',''],['','ख','ऐ','कुंभ','मीन','मेष','ऌ','अ',''],['','ज','मकर','अः','शुक्रवार','ओ','वृषभ','व',''],['','भ','धनु','गुरुवार','शनिवार','रवि / मंगल','मिथुन','क',''],['','य','वृश्चिक','अं','सोम / बुध','औ','कर्क','ह',''],['','न','ए','तुला','कन्या','सिंह','ॡ','ड',''],['','ॠ','त','र','प','ट','म','ऊ',''],['इ','','','','','','','','आ']];

function degree(longitude:number) { const x=((longitude%30)+30)%30; const d=Math.floor(x); const m=Math.floor((x-d)*60); return `${String(d).padStart(2,'0')}°${String(m).padStart(2,'0')}′`; }
function navFor(p: Planet) { const part=Math.min(8,Math.floor((((p.longitude%30)+30)%30)/3.333333333)); const movable=[0,3,6,9].includes(p.sign); const dual=[2,5,8,11].includes(p.sign); const start=movable?p.sign:dual?(p.sign+4)%12:(p.sign+8)%12; const rashi=(start+part)%12; return { number:p.sign*9+part+1, rashi:RASHIS[rashi], lord:NAV_LORDS[rashi] }; }
function cell(name:string) { return SBC_CELLS.find(x=>x.name===name); }
function kindClass(v:SbcVedha[]) { return v.some(x=>x.kind==='malefic')?'bad':v.some(x=>x.kind==='benefic')?'good':v.length?'mixed':''; }

const STAR_ENGLISH = ['Aswini','Bharani','Krittika','Rohini','Mrigasira','Ardra','Punarvasu','Pushya','Aslesha','Magha','P. Phalguni','U. Phalguni','Hasta','Chitra','Swati','Visakha','Anuradha','Jyeshta','Moola','P. Ashada','U. Ashada','Abhijit','Sravana','Dhanishta','Satabhisha','P. Bhadrapada','U. Bhadrapada','Revati'];
const PADA_SPAN = 10 / 3;
function structural(name:string) {
  const index=SBC_NAKSHATRAS.indexOf(name); const english=STAR_ENGLISH[index] ?? name;
  const entries=NAKSHATRA_VARNA_ENTRIES.filter(x=>x.nakshatra===english);
  return [1,2,3,4].map(pada=>{
    if(index===21) return { pada, rashi:'मकर', navNumber:'विशेष', nav:'विशेष', lord:'शनि', degree:'विशेष नक्षत्र', kala:'विशेष', varna:entries[pada-1]?.syllable ?? 'अभिजित्' };
    const standardIndex=index>21?index-1:index; const start=standardIndex*40/3+(pada-1)*PADA_SPAN; const end=start+PADA_SPAN;
    const sign=Math.min(11,Math.floor(start/30)); const part=Math.floor((start%30)/PADA_SPAN);
    const movable=[0,3,6,9].includes(sign); const dual=[2,5,8,11].includes(sign); const first=movable?sign:dual?(sign+4)%12:(sign+8)%12; const nav=(first+part)%12;
    return { pada, rashi:RASHIS[sign], navNumber:String(standardIndex*4+pada).padStart(3,'0'), nav:RASHIS[nav], lord:NAV_LORDS[nav], degree:`${degree(start)}–${degree(end)}`, kala:`${Math.round((start%1)*60)}′–${Math.round((end%1)*60)}′`, varna:entries[pada-1]?.syllable ?? '—' };
  });
}

function DirectionBand({ title, vertical=false, planets, vedhas }: { title:string; vertical?:boolean; planets:Planet[]; vedhas:SbcVedha[] }) {
  const rows = ['राशि मंडल','नवांश राशि संख्या','नवांश राशि','नवांशपति','स्पष्ट राशि अंश','कला','वर्ण','चरण संख्या'];
  const liveByStar = (name:string) => planets.filter(p=>SBC_NAKSHATRAS[nakshatra28(p.longitude)]===name);
  const value = (row:string,name:string) => { const data=structural(name); if(row==='नक्षत्र') return name; if(row==='राशि मंडल') return data.map(x=>x.rashi).join(' / '); if(row==='नवांश राशि संख्या') return data.map(x=>x.navNumber).join(' / '); if(row==='नवांश राशि') return data.map(x=>x.nav).join(' / '); if(row==='नवांशपति') return data.map(x=>x.lord).join(' / '); if(row==='स्पष्ट राशि अंश') return data.map(x=>x.degree).join(' / '); if(row==='कला') return data.map(x=>x.kala).join(' / '); if(row==='वर्ण') return data.map(x=>x.varna).join(' / '); if(row==='चरण संख्या') return data.map(x=>`पाद ${x.pada}`).join(' / '); return name; };
  const header = <div className="direction-band-title"><strong>{title}</strong><span>{vertical?'उत्तर / दक्षिण / पश्चिम band':'पूर्व दिशा · राशि से चरण तक'}</span></div>;
  if(vertical) return <section className="direction-band vertical-band">{header}<div className="vertical-band-table">{SBC_NAKSHATRAS.map(name=><div key={name}><b>{name}</b><span><strong>राशि मंडल:</strong> {value('राशि मंडल',name)}</span><span><strong>नवांश संख्या:</strong> {value('नवांश राशि संख्या',name)}</span><span><strong>नवांश राशि:</strong> {value('नवांश राशि',name)}</span><span><strong>नवांशपति:</strong> {value('नवांशपति',name)}</span><span><strong>स्पष्ट अंश:</strong> {value('स्पष्ट राशि अंश',name)}</span><span><strong>कला:</strong> {value('कला',name)}</span><span><strong>वर्ण:</strong> {value('वर्ण',name)}</span><span><strong>चरण:</strong> {value('चरण संख्या',name)}</span><small>{liveByStar(name).map(p=>`${p.name} ${degree(p.longitude)} · पाद ${p.pada}`).join(' · ')||'live ग्रह नहीं'}</small></div>)}</div></section>;
  return <section className="direction-band horizontal-band">{header}<div className="direction-table"><div className="direction-row direction-head"><b>विवरण</b>{SBC_NAKSHATRAS.map(name=><span key={name}>{name}</span>)}</div>{rows.map(row=><div className="direction-row" key={row}><b>{row}</b>{SBC_NAKSHATRAS.map(name=><span className={kindClass(vedhas.filter(v=>v.source===name||v.target===name))} key={`${row}-${name}`}>{value(row,name)}</span>)}</div>)}</div></section>;
}

export default function SbcDirectionalChart({ snapshot, locationName }: { snapshot: AstroSnapshot|null; locationName:string }) {
  const planets=snapshot?.planets.slice(0,9)??[]; const current=snapshot?vedhas(snapshot,'all-three'):[];
  const occupied=new Map<string,Planet[]>(); for(const p of planets){const n=SBC_NAKSHATRAS[nakshatra28(p.longitude)]; occupied.set(n,[...(occupied.get(n)??[]),p]);}
  return <div className="sbc-directional-page"><div className="page-heading"><div><div className="eyebrow">NATIVE SBC · चार दिशा research plate</div><h1>सर्वतोभद्रचक्र — चारों दिशाओं का live chart</h1><p>पूर्व, उत्तर, दक्षिण और पश्चिम की native tables; center में live SBC और उसी समय के 9 ग्रहों के वेध।</p></div><span className="tag">{locationName} · {snapshot?new Date(snapshot.iso).toLocaleString('hi-IN'):'गणना लंबित'}</span></div>
    <div className="directional-source-note"><strong>स्रोत अनुशासन:</strong> ग्रह, राशि, अंश, पाद और वेध Swiss Ephemeris/Lahiri से live हैं। चारों bands में नक्षत्र के चारों पाद का structural data हमेशा दिखता है; live ग्रह उसी पाद को highlight करता है। वर्ण cross-source नक्षत्र-पाद सूची से दिखाया गया है।</div>
    <DirectionBand title="पूर्व दिशा" planets={planets} vedhas={current}/>
    <div className="directional-middle"><DirectionBand title="उत्तर दिशा" vertical planets={planets} vedhas={current}/><section className="directional-center"><header><strong>सर्वतोभद्रचक्र</strong><span>LIVE · {planets.length} ग्रह · {current.length} वेध</span></header><div className="directional-board">{Array.from({length:81},(_,i)=>{const r=Math.floor(i/9),c=i%9;const item=SBC_CELLS.find(x=>x.row===r&&x.col===c);const name=item?.name??'';const ps=occupied.get(name)??[];const vs=current.filter(v=>v.source===name||v.target===name);return <div className={`directional-cell ${item?'outer':''} ${kindClass(vs)}`} key={i}><span>{name||INNER[r][c]}</span>{ps.map(p=><strong key={p.name}>{SYMBOLS[planets.indexOf(p)]} {p.name}<small>पाद {p.pada}{p.retrograde?' · ℞':''}</small></strong>)}</div>;})}{current.map(v=>{const a=cell(v.source),b=cell(v.target);if(!a||!b)return null;const stroke=v.kind==='benefic'?'#166534':v.kind==='malefic'?'#991b1b':'#946b08';return <svg className="directional-arrow" viewBox="0 0 900 900" key={`${v.planet}-${v.target}-${v.direction}`}><line x1={a.col*100+50} y1={a.row*100+50} x2={b.col*100+50} y2={b.row*100+50} stroke={stroke} strokeWidth="3" strokeDasharray="12 7"><title>{v.planet} · {v.source} → {v.target} · {v.direction}</title></line></svg>;})}</div><div className="directional-legend"><span className="good">हरा = शुभ</span><span className="bad">लाल = क्रूर</span><span className="mixed">पीला = मिश्र</span><span>arrow = source → target वेध</span></div><div className="planet-live-list">{planets.map((p,i)=><span key={p.name}><b>{SYMBOLS[i]} {p.name}</b> · {RASHIS[p.sign]} · {degree(p.longitude)} · पाद {p.pada}{p.retrograde?' · ℞':''}</span>)}</div></section><DirectionBand title="दक्षिण दिशा" vertical planets={planets} vedhas={current}/></div>
    <DirectionBand title="पश्चिम दिशा" planets={planets} vedhas={current}/><section className="directional-detail"><h2>वर्तमान वेध — source / target / दिशा</h2><div className="table-scroll"><table><thead><tr><th>ग्रह</th><th>स्रोत नक्षत्र</th><th>source पाद</th><th>target नक्षत्र</th><th>target पाद</th><th>दिशा</th><th>नवांश वेध</th></tr></thead><tbody>{current.map(v=><tr key={`${v.planet}-${v.target}-${v.direction}`}><td>{v.planet}</td><td>{v.source}</td><td>{v.sourcePada??'—'}</td><td>{v.target}</td><td>{v.targetPada??'—'}</td><td>{v.direction}</td><td>{v.navamsaVedha?'हाँ':'नहीं'}</td></tr>)}</tbody></table></div></section>
  </div>;
}
