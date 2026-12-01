import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DateTime } from 'luxon';
import { makeTimes } from '../src/lib/range';
import { searchRules, matchesRule, conditionMatches, type BookData, type BookRule } from '../src/lib/rules';
import type { AstroSnapshot } from '../src/lib/astro';
import { exportRows, snapshotRow } from '../src/lib/export';
const d:BookData=JSON.parse(readFileSync('public/book-data.json','utf8'));
const blocks=new Map(d.blocks.map(b=>[b.id,b]));
const base={from:'2026-11-15T09:15',to:'2026-11-15T15:15',startTime:'09:15',endTime:'15:15',mode:'daily' as const,interval:1,zone:'Asia/Kolkata'};
const one=makeTimes(base);assert.equal(one.length,361);assert.equal(one[0].toISOString(),'2026-11-15T03:45:00.000Z');assert.equal(one.at(-1)?.toISOString(),'2026-11-15T09:45:00.000Z');
assert.equal(makeTimes({...base,to:'2026-11-16T15:15'}).length,722);
assert.equal(makeTimes({...base,interval:5}).length,73);
assert.equal(makeTimes({...base,mode:'continuous'}).length,361);
assert.throws(()=>makeTimes({...base,to:'2026-11-14T15:15'}));assert.throws(()=>makeTimes({...base,zone:'Invalid/Zone'}));assert.throws(()=>makeTimes({...base,to:'2027-11-15T15:15'}));
assert.equal(d.blocks.length,3632);assert.equal(d.stats.tables,53);assert.equal(d.stats.reviewedSections,14);
assert.equal(new Set(d.blocks.map(b=>b.id)).size,d.blocks.length);
for(const r of d.rules){assert.ok(r.source_ids.length);assert.ok(r.source_ids.every(id=>blocks.has(id)));if(r.status==='computable')assert.ok(r.conditions.length);}
for(const q of ['सूर्य','चंद्रमा','सोना','चाँदी','रुई','gold','silver','cotton'])assert.ok(searchRules(d.rules,q,blocks).length>0,`Search works: ${q}`);
const p={name:'सूर्य',id:0,longitude:5,tropical:29,speed:1,sign:0,nakshatra:0,pada:2,retrograde:false,latitude:0};
const s:AstroSnapshot={iso:'2026-11-15T03:45:00.000Z',jd:0,ayanamsa:24,planets:[p,{...p,name:'चंद्रमा',id:1,longitude:20,tropical:44}],ascendant:50,ascSign:1,tithi:2,paksha:'शुक्ल',yoga:'',karana:'',weekday:0,sunrise:'06:00',sunset:'18:00',hora:null,engine:'test'};
assert.ok(conditionMatches({type:'sign',planet:'सूर्य',values:[0]},s));assert.ok(conditionMatches({type:'same_sign',planet:'सूर्य',other:'चंद्रमा'},s));assert.ok(!conditionMatches({type:'angle',planet:'सूर्य',other:'चंद्रमा',value:0,orb:0.5},s));assert.ok(!conditionMatches({type:'unknown'},s));assert.ok(!conditionMatches({type:'sign',planet:'Missing',values:[0]},s));
const rule:BookRule={id:'test',title:'',summary:'',source_ids:[],planets:[],commodities:[],timeframe:'',signal:'',status:'reference',reason:'',conditions:[{type:'sign',planet:'सूर्य',values:[0]}],section:'01'};
assert.ok(!matchesRule(rule,s));assert.ok(matchesRule({...rule,status:'computable'},s));assert.ok(!matchesRule({...rule,status:'computable',conditions:[]},s));
const row=snapshotRow(s,[]);assert.equal(row['चंद्रमा_निरयन'],20);assert.equal(row['सूर्योदय'],'06:00');

const css=readFileSync('src/styles.css','utf8');assert.ok(css.length>140000&&css.split('\n').length>1500,'src/styles.css must retain the full original stylesheet');assert.ok(!/--side:\s*#/.test(css),'--side must stay a length, not a colour');
const idxCss=readFileSync('src/components/MainSubjectIndex.css','utf8');assert.ok(!/^\.book-rule-search/m.test(idxCss),'index CSS must not restyle shared book-rule search');
const appSrc=readFileSync('src/App.tsx','utf8');const navIds=[...appSrc.split('\n').find(l=>l.includes('const nav='))!.matchAll(/id:'([^']*)',name:/g)].map(m=>m[1]).filter(id=>id!=='subject-index');const idxSrc=readFileSync('src/components/MainSubjectIndex.tsx','utf8');const pageNames=idxSrc.split('\n').find(l=>l.includes('const PAGE_NAMES'))!;for(const id of navIds)assert.ok(id===''?pageNames.includes("'': "):pageNames.includes(id.includes('-')?`'${id}':`:`${id}:`),`Main index links to ${id||'dashboard'}`);
console.log('PASS: ranges, 361/722 inclusive timestamps, IST conversion, limits, source integrity, all commodity/planet aliases, strict supported predicates, false reference/empty conditions and export rows.');

import { NAKSHATRA_VARNA_ENTRIES, SWARA_TITHI_MAP, VISHWA_TABLE_XVI_RAW } from '../src/lib/sbcCrossSourceTables';
import { getVedhSignal } from '../src/lib/vedhSignal';
import { NIFTY200_RESEARCH } from '../src/lib/nifty200';

if (NAKSHATRA_VARNA_ENTRIES.length !== 112) throw new Error(`Expected 112 cross-source cells, got ${NAKSHATRA_VARNA_ENTRIES.length}`);
if (!SWARA_TITHI_MAP['Ch'] || SWARA_TITHI_MAP['Ch'].tithi !== 'Nanda') throw new Error('Cross-source Swara–Tithi mapping missing');
if (VISHWA_TABLE_XVI_RAW.full[4] !== 'MISSING') throw new Error('Raw Vishwa missing marker was changed');
const report = getVedhSignal(null, NIFTY200_RESEARCH[0]);
if (report.prediction !== 'MISSING' || report.confidence !== 'MISSING') throw new Error('Vedh must remain missing without complete source inputs');
if (report.mappingStatus !== 'EXPLICIT_METADATA') throw new Error('Explicit stock material metadata was not retained');
import { USER_SUPPLIED_PAGE47_VISHWA, CROSS_SOURCE_TABLE_STATUS, lookupUserSuppliedPage47Vishwa } from '../src/lib/sbcCrossSourceTables';
assert.equal(USER_SUPPLIED_PAGE47_VISHWA.length, 40);
assert.equal(lookupUserSuppliedPage47Vishwa('क्रूर','पूर्ण',1).raw, '0 48');
assert.equal(lookupUserSuppliedPage47Vishwa('सौम्य','पीन',5).raw, '3 45');
assert.equal(CROSS_SOURCE_TABLE_STATUS.vishwaPada, 'AVAILABLE_USER_SUPPLIED_PAGE_47');
console.log('PASS: supplied Page 47 exact 40-cell Vishwa table and lookup.');
