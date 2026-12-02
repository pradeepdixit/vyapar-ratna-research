import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { NIFTY200_RESEARCH, NIFTY200_SOURCE, NIFTY200_SOURCE_DATE } from '../src/lib/nifty200';
import { STOCK_PANCHAK_DATA_COLLECTION_CONTRACT } from '../src/lib/sbcCrossSourceTables';

type Evidence = { status: 'AVAILABLE' | 'MISSING'; value: string | null; source: string | null; sourceDate: string | null; note: string };
type StockPanchakRecord = {
  symbol: string;
  company: Evidence;
  material: Evidence;
  varna: Evidence;
  nakshatra: Evidence;
  rashi: Evidence;
  swara: Evidence;
  tithi: Evidence;
  evidence: Evidence;
  reviewStatus: 'AUTO_METADATA_ONLY' | 'UNREVIEWED';
};

const source = NIFTY200_SOURCE;
const sourceDate = NIFTY200_SOURCE_DATE;
const missing = (note: string): Evidence => ({ status: 'MISSING', value: null, source: null, sourceDate: null, note });
const available = (value: string, note: string): Evidence => ({ status: 'AVAILABLE', value, source, sourceDate, note });

export function collectStockPanchakRecords(): StockPanchakRecord[] {
  return NIFTY200_RESEARCH.map(stock => ({
    symbol: stock.symbol,
    company: available(`${stock.name} · ${stock.industry}`, 'Auto-filled from the NIFTY 200 constituent snapshot; verify against the supplied source before review.'),
    material: available(stock.tags.filter(tag => tag !== 'शेयर').join(' · '), 'Auto-filled from explicit research metadata tags; this is not a ticker inference.'),
    varna: missing(STOCK_PANCHAK_DATA_COLLECTION_CONTRACT.varna),
    nakshatra: missing(STOCK_PANCHAK_DATA_COLLECTION_CONTRACT.nakshatra),
    rashi: missing(STOCK_PANCHAK_DATA_COLLECTION_CONTRACT.rashi),
    swara: missing(STOCK_PANCHAK_DATA_COLLECTION_CONTRACT.swara),
    tithi: missing(STOCK_PANCHAK_DATA_COLLECTION_CONTRACT.tithi),
    evidence: missing(STOCK_PANCHAK_DATA_COLLECTION_CONTRACT.evidence),
    reviewStatus: 'AUTO_METADATA_ONLY',
  }));
}

async function main() {
  const arg = process.argv.find(value => value.startsWith('--out='));
  const out = resolve(arg ? arg.slice('--out='.length) : 'research/stock-panchak-collection.json');
  const payload = {
    generatedAt: new Date().toISOString(),
    source: { url: source, date: sourceDate },
    status: 'AUTO_METADATA_ONLY_FIELDS_REMAIN_UNREVIEWED',
    contract: STOCK_PANCHAK_DATA_COLLECTION_CONTRACT,
    records: collectStockPanchakRecords(),
  };
  await mkdir(dirname(out), { recursive: true });
  await writeFile(out, JSON.stringify(payload, null, 2) + '\n', 'utf8');
  const records = payload.records;
  const availableFields = records.reduce((count, record) => count + [record.company, record.material].filter(field => field.status === 'AVAILABLE').length, 0);
  const missingFields = records.reduce((count, record) => count + [record.varna, record.nakshatra, record.rashi, record.swara, record.tithi, record.evidence].filter(field => field.status === 'MISSING').length, 0);
  console.log(JSON.stringify({ out, stocks: records.length, autoFilledFieldValues: availableFields, missingSourceFields: missingFields }, null, 2));
}

if (import.meta.url === `file://${process.argv[1]}`) void main();
