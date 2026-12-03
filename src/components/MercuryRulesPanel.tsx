import { useMemo, useState } from 'react';
import type { AstroSnapshot } from '../lib/astro';
import {
  MERCURY_RULES,
  MERCURY_SECTIONS,
  mercuryRuleActive,
  type MercuryRule,
  type MercurySection,
} from '../lib/mercuryRules';

const NAKSHATRA_27 = [
  'अश्विनी', 'भरणी', 'कृत्तिका', 'रोहिणी', 'मृगशीर्ष', 'आर्द्रा', 'पुनर्वसु', 'पुष्य', 'आश्लेषा', 'मघा',
  'पूर्वाफाल्गुनी', 'उत्तराफाल्गुनी', 'हस्त', 'चित्रा', 'स्वाती', 'विशाखा', 'अनुराधा', 'ज्येष्ठा', 'मूल',
  'पूर्वाषाढ़ा', 'उत्तराषाढ़ा', 'श्रवण', 'धनिष्ठा', 'शतभिषा', 'पूर्वाभाद्रपद', 'उत्तराभाद्रपद', 'रेवती',
];

const signalClass = (signal: string) =>
  signal === 'तेजी' ? 'mer-signal-up' : signal === 'मंदी' ? 'mer-signal-down' : signal === 'सन्दर्भ' ? 'mer-signal-ref' : 'mer-signal-mix';

export default function MercuryRulesPanel({ snapshot }: { snapshot: AstroSnapshot | null }) {
  const [section, setSection] = useState<MercurySection | 'सभी'>('सभी');
  const [onlyActive, setOnlyActive] = useState(true);
  const [query, setQuery] = useState('');

  const mercury = snapshot?.planets.find(p => p.name === 'बुध') ?? snapshot?.planets.find(p => p.name === 'Mercury');

  const activeIds = useMemo(() => {
    if (!mercury) return new Set<string>();
    const context = {
      sign: mercury.sign,
      nakshatra: NAKSHATRA_27[mercury.nakshatra] ?? '',
      retrograde: mercury.retrograde,
    };
    return new Set(MERCURY_RULES.filter(rule => mercuryRuleActive(rule, context)).map(rule => rule.id));
  }, [mercury?.sign, mercury?.nakshatra, mercury?.retrograde]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return MERCURY_RULES.filter(rule => {
      if (section !== 'सभी' && rule.section !== section) return false;
      if (onlyActive && !activeIds.has(rule.id)) return false;
      if (!q) return true;
      return `${rule.label} ${rule.text} ${rule.tags.join(' ')}`.toLowerCase().includes(q);
    });
  }, [section, onlyActive, query, activeIds]);

  const activeRules = MERCURY_RULES.filter(rule => activeIds.has(rule.id));
  const grouped = useMemo(() => {
    const map = new Map<string, MercuryRule[]>();
    for (const rule of visible) {
      const list = map.get(rule.section) ?? [];
      list.push(rule);
      map.set(rule.section, list);
    }
    return [...map.entries()];
  }, [visible]);

  return (
    <section className="panel sbc-mercury-panel">
      <div className="section-title">
        <div>
          <div className="eyebrow">MERCURY RULE BANK · LIVE</div>
          <h2>बुध के सभी पुस्तक-नियम — इस समय कौन सक्रिय है</h2>
          <div className="angle-calculation-time">
            {mercury
              ? <>बुध: <strong>{mercury.longitude.toFixed(4)}°</strong> · राशि {['मेष', 'वृषभ', 'मिथुन', 'कर्क', 'सिंह', 'कन्या', 'तुला', 'वृश्चिक', 'धनु', 'मकर', 'कुंभ', 'मीन'][mercury.sign]} · {NAKSHATRA_27[mercury.nakshatra]} पाद {mercury.pada} · {mercury.retrograde ? 'वक्री' : 'मार्गी'} · गति {mercury.speed.toFixed(4)}°/दिन</>
              : 'गणना लंबित — पहले तारीख/समय लागू करें'}
          </div>
        </div>
        <span className="tag">{activeRules.length} सक्रिय · {MERCURY_RULES.length} कुल</span>
      </div>

      <p className="note">
        नीचे बुध से जुड़े सभी नियम पुस्तक के शब्दों के अनुसार रखे गए हैं — द्रव्य, 12 राशि, 27 नक्षत्र, उदय-अस्त, वक्री-मार्गी, बुधवार-तिथि और वेध-गति। “सक्रिय” का अर्थ केवल यह है कि इस गणना-समय पर उस नियम की मूल शर्त (बुध की राशि/नक्षत्र/गति) पूरी हो रही है; यह लाभ-हानि की गारंटी नहीं है।
      </p>

      {mercury && (
        <div className="mer-active-strip">
          {activeRules.length === 0 && <span className="mer-empty">इस समय कोई राशि/नक्षत्र/गति-शर्त वाला नियम सक्रिय नहीं। नीचे सन्दर्भ नियम देखें।</span>}
          {activeRules.map(rule => (
            <span className={`mer-active-chip ${signalClass(rule.signal)}`} key={`chip-${rule.id}`}>
              <b>{rule.label}</b> {rule.signal}
            </span>
          ))}
        </div>
      )}

      <div className="mer-controls">
        <label>खंड
          <select value={section} onChange={event => setSection(event.target.value as MercurySection | 'सभी')}>
            <option value="सभी">सभी खंड</option>
            {MERCURY_SECTIONS.map(item => <option key={item} value={item}>{item}</option>)}
          </select>
        </label>
        <label className="mer-toggle">
          <input type="checkbox" checked={onlyActive} onChange={event => setOnlyActive(event.target.checked)} />
          केवल सक्रिय नियम
        </label>
        <label className="mer-search">नियम / पदार्थ खोजें
          <input value={query} onChange={event => setQuery(event.target.value)} placeholder="रुई, चांदी, वक्री, मघा…" />
        </label>
        <span className="mer-count">{visible.length} दिख रहे</span>
      </div>

      {grouped.map(([name, rules]) => (
        <div className="mer-group" key={name}>
          <h3>{name} <small>{rules.length}</small></h3>
          <div className="mer-grid">
            {rules.map(rule => {
              const active = activeIds.has(rule.id);
              return (
                <article className={`mer-card ${active ? 'active' : ''} ${signalClass(rule.signal)}`} key={rule.id}>
                  <header>
                    <strong>{rule.label}</strong>
                    <span className="mer-signal">{rule.signal}</span>
                  </header>
                  <p>{rule.text}</p>
                  <footer>
                    <span className="mer-page">पृ. {rule.page}</span>
                    {rule.tags.slice(0, 4).map(tag => <span className="mer-tag" key={`${rule.id}-${tag}`}>{tag}</span>)}
                    {active && <span className="mer-live">● इस समय सक्रिय</span>}
                  </footer>
                </article>
              );
            })}
          </div>
        </div>
      ))}
      {!visible.length && <div className="empty compact"><p>इस खंड/खोज में कोई नियम नहीं मिला। “केवल सक्रिय” हटाकर सभी नियम देखें।</p></div>}
    </section>
  );
}
