export const PLANET_COLUMNS = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn', 'Rahu', 'Ketu'] as const;
export const PLANET_NAMES_HI = ['सूर्य', 'चंद्रमा', 'मंगल', 'बुध', 'गुरु', 'शुक्र', 'शनि', 'राहु', 'केतु'] as const;
export const ROW_WIDTH = 14;
export const IST_ZONE = 'Asia/Kolkata';
export const ANGLE_CROSSINGS = [0, 40, 60, 80, 90, 120, 160, 180] as const;

export type PlanetColumn = typeof PLANET_COLUMNS[number];
export type OhlcRow = {
  timestampMs: number;
  open: number;
  high: number;
  low: number;
  close: number;
  degrees: number[];
  chunk?: string;
  rowIndex?: number;
};

export type ManifestChunk = {
  file: string;
  rows: number;
  bytes: number;
  first: number | string;
  last: number | string;
};
export type ManifestDay = { date: string; chunk: string; startRow: number; count: number };
export type NiftyMinuteManifest = {
  version: 1;
  source: string;
  totalRows: number;
  validRows: number;
  excludedRows: number;
  columns: string[];
  rowWidth: 14;
  encoding: 'float64-le-gzip' | string;
  chunks: ManifestChunk[];
  days: ManifestDay[];
  audit?: Record<string, unknown>;
};

export type MatchCandidate = {
  date: string;
  timestampMs: number;
  timeIst: string;
  chunk: string;
  rowIndex: number;
  open: number;
  high: number;
  low: number;
  close: number;
  degrees: number[];
  deltas: number[];
  moonDelta: number;
  avgDelta: number;
  maxDelta: number;
  mismatches: number;
  similarity: number;
};
export type MoonDiagnostic = {
  date: string;
  timestampMs: number;
  timeIst: string;
  chunk: string;
  moonDelta: number;
  reason: 'moon gate' | 'same pada';
  mismatches: number;
};
export type MatchResult = {
  matches: MatchCandidate[];
  diagnostics: MoonDiagnostic[];
  scannedRows: number;
  scannedChunks: number;
  matchingRows: number;
};

export type RowAnalysis = OhlcRow & {
  date: string;
  timeIst: string;
  direction: 'up' | 'down' | 'zero' | 'gap';
  changes: string[];
};
export type SwingLeg = {
  direction: 'UP' | 'DOWN';
  confirmed: boolean;
  startIndex: number;
  endIndex: number;
  pivotIndex: number;
  confirmationIndex: number | null;
  startTime: number;
  endTime: number;
  pivotTime: number;
  confirmationTime: number | null;
  magnitudePct: number;
  minPrice: number;
  maxPrice: number;
  startOhlc: [number, number, number, number];
  endOhlc: [number, number, number, number];
};

export function normalizeDegree(value: number): number {
  const n = value % 360;
  return n < 0 ? n + 360 : n;
}

/** The shortest unsigned circular distance in degrees, retaining full source precision. */
export function circularDelta(a: number, b: number): number {
  const d = Math.abs(normalizeDegree(a) - normalizeDegree(b));
  return Math.min(d, 360 - d);
}

export function signedCircularDelta(from: number, to: number): number {
  const d = normalizeDegree(to - from);
  return d > 180 ? d - 360 : d;
}

export function padaIndex(longitude: number): number {
  return Math.floor(normalizeDegree(longitude) / (360 / 108));
}
export function padaNumber(longitude: number): number {
  return (padaIndex(longitude) % 4) + 1;
}
export function nakshatraIndex(longitude: number): number {
  return Math.min(26, Math.floor(normalizeDegree(longitude) / (360 / 27)));
}
export function rashiIndex(longitude: number): number {
  return Math.min(11, Math.floor(normalizeDegree(longitude) / 30));
}
export function historicalIstDate(timestampMs: number): string {
  return Number.isFinite(timestampMs) ? new Date(timestampMs + 19_800_000).toISOString().slice(0, 10) : '';
}
export function historicalIstTime(timestampMs: number): string {
  return Number.isFinite(timestampMs) ? new Date(timestampMs + 19_800_000).toISOString().slice(11, 16) : '';
}

export function decodeFloat64LittleEndian(buffer: ArrayBuffer, rowWidth = ROW_WIDTH): number[][] {
  if (buffer.byteLength % (rowWidth * 8) !== 0) {
    throw new Error(`Binary chunk length ${buffer.byteLength} is not divisible by ${rowWidth * 8}.`);
  }
  const view = new DataView(buffer);
  const rows: number[][] = [];
  const count = buffer.byteLength / (rowWidth * 8);
  for (let row = 0; row < count; row += 1) {
    const values: number[] = [];
    for (let column = 0; column < rowWidth; column += 1) values.push(view.getFloat64((row * rowWidth + column) * 8, true));
    rows.push(values);
  }
  return rows;
}

export function rowFromValues(values: number[], chunk?: string, rowIndex?: number): OhlcRow {
  if (values.length < ROW_WIDTH) throw new Error(`Expected ${ROW_WIDTH} values, received ${values.length}.`);
  return { timestampMs: values[0], open: values[1], high: values[2], low: values[3], close: values[4], degrees: values.slice(5, 14), chunk, rowIndex };
}

function rankTuple(candidate: MatchCandidate): [number, number, number] {
  return [candidate.mismatches, candidate.avgDelta, candidate.moonDelta];
}
function compareRank(a: MatchCandidate, b: MatchCandidate): number {
  const ar = rankTuple(a); const br = rankTuple(b);
  for (let i = 0; i < ar.length; i += 1) if (ar[i] !== br[i]) return ar[i] - br[i];
  return a.timestampMs - b.timestampMs;
}
export const compareMatchCandidates = compareRank;

export function buildCandidate(row: OhlcRow, targetDegrees: number[], targetMs: number, targetIstDate: string, moonTolerance: number, samePada: boolean): MatchCandidate | null {
  if (!Number.isFinite(row.timestampMs) || row.timestampMs >= targetMs || historicalIstDate(row.timestampMs) >= targetIstDate) return null;
  if (row.degrees.length !== 9 || row.degrees.some(value => !Number.isFinite(value))) return null;
  const deltas = row.degrees.map((value, i) => circularDelta(value, targetDegrees[i]));
  const moonDelta = deltas[1];
  if (moonDelta > moonTolerance) return null;
  const mismatches = row.degrees.reduce((count, value, i) => count + (i !== 1 && padaIndex(value) !== padaIndex(targetDegrees[i]) ? 1 : 0), 0);
  if (samePada && mismatches > 0) return null;
  const avgDelta = deltas.reduce((sum, value) => sum + value, 0) / deltas.length;
  return {
    date: historicalIstDate(row.timestampMs), timestampMs: row.timestampMs, timeIst: historicalIstTime(row.timestampMs),
    chunk: row.chunk ?? '', rowIndex: row.rowIndex ?? -1, open: row.open, high: row.high, low: row.low, close: row.close,
    degrees: [...row.degrees], deltas, moonDelta, avgDelta, maxDelta: Math.max(...deltas), mismatches,
    similarity: 100 * (1 - avgDelta / 180),
  };
}

export function rankDistinctDayMatches(rows: OhlcRow[], targetDegrees: number[], targetMs: number, targetIstDate: string, moonTolerance: number, samePada = false, limit = 10): { matches: MatchCandidate[]; diagnostics: MoonDiagnostic[]; matchingRows: number } {
  if (!Number.isFinite(moonTolerance) || moonTolerance < 0) throw new Error('चंद्र tolerance शून्य या उससे बड़ा होना चाहिए।');
  const bestByDate = new Map<string, MatchCandidate>();
  const diagnostics: MoonDiagnostic[] = [];
  const keepDiagnostic = (item: MoonDiagnostic) => {
    diagnostics.push(item);
    diagnostics.sort((a, b) => a.moonDelta - b.moonDelta || a.timestampMs - b.timestampMs);
    if (diagnostics.length > 10) diagnostics.pop();
  };
  let matchingRows = 0;
  for (const row of rows) {
    if (!Number.isFinite(row.timestampMs) || row.timestampMs >= targetMs || historicalIstDate(row.timestampMs) >= targetIstDate) continue;
    if (row.degrees.length !== 9 || row.degrees.some(value => !Number.isFinite(value))) continue;
    const moonDelta = circularDelta(row.degrees[1], targetDegrees[1]);
    const date = historicalIstDate(row.timestampMs);
    const timeIst = historicalIstTime(row.timestampMs);
    if (moonDelta > moonTolerance) {
      keepDiagnostic({ date, timestampMs: row.timestampMs, timeIst, chunk: row.chunk ?? '', moonDelta, reason: 'moon gate', mismatches: 0 });
      continue;
    }
    const mismatches = row.degrees.reduce((count, value, i) => count + (i !== 1 && padaIndex(value) !== padaIndex(targetDegrees[i]) ? 1 : 0), 0);
    if (samePada && mismatches > 0) {
      keepDiagnostic({ date, timestampMs: row.timestampMs, timeIst, chunk: row.chunk ?? '', moonDelta, reason: 'same pada', mismatches });
      continue;
    }
    const candidate = buildCandidate(row, targetDegrees, targetMs, targetIstDate, moonTolerance, samePada);
    if (!candidate) continue;
    matchingRows += 1;
    const previous = bestByDate.get(date);
    if (!previous || compareRank(candidate, previous) < 0) bestByDate.set(date, candidate);
  }
  diagnostics.sort((a, b) => a.moonDelta - b.moonDelta || a.timestampMs - b.timestampMs);
  return { matches: [...bestByDate.values()].sort(compareRank).slice(0, limit), diagnostics: diagnostics.slice(0, 10), matchingRows };
}

function ohlc(row: OhlcRow): [number, number, number, number] { return [row.open, row.high, row.low, row.close]; }
function movePct(from: number, to: number): number { return from === 0 ? 0 : ((to - from) / Math.abs(from)) * 100; }
function validRow(row: OhlcRow): boolean { return [row.timestampMs, row.open, row.high, row.low, row.close].every(Number.isFinite); }
function contiguous(a: OhlcRow, b: OhlcRow): boolean { return b.timestampMs - a.timestampMs === 60_000; }

function makeLeg(rows: OhlcRow[], direction: 'UP' | 'DOWN', startIndex: number, endIndex: number, pivotIndex: number, confirmationIndex: number | null, confirmed: boolean): SwingLeg {
  const start = rows[startIndex]; const end = rows[endIndex]; const pivot = rows[pivotIndex];
  const from = start.close; const to = pivot.close;
  return { direction, confirmed, startIndex, endIndex, pivotIndex, confirmationIndex, startTime: start.timestampMs, endTime: end.timestampMs, pivotTime: pivot.timestampMs, confirmationTime: confirmationIndex === null ? null : rows[confirmationIndex].timestampMs, magnitudePct: Math.abs(movePct(from, to)), minPrice: Math.min(...rows.slice(startIndex, pivotIndex + 1).map(row => row.low)), maxPrice: Math.max(...rows.slice(startIndex, pivotIndex + 1).map(row => row.high)), startOhlc: ohlc(start), endOhlc: ohlc(pivot) };
}

/**
 * Confirmed zigzag legs. A missing minute ends the current chain; no leg crosses it.
 * Zero-price denominators never produce NaN: zero-to-zero is 0%, otherwise Infinity.
 */
export function detectSwingLegs(rows: OhlcRow[], thresholdPct: number, includeZeroMoves = false): SwingLeg[] {
  if (!Number.isFinite(thresholdPct) || thresholdPct < 0) throw new Error('Swing threshold सही नहीं है।');
  if (!rows.length) return [];
  const legs: SwingLeg[] = [];
  let chainStart = 0;
  let trend: 'UP' | 'DOWN' | null = null;
  let extreme = 0;
  let i = 1;
  const finishTerminal = (last: number) => {
    if (trend && last > chainStart) legs.push(makeLeg(rows, trend, chainStart, last, extreme, null, false));
  };
  while (i < rows.length) {
    if (!validRow(rows[i - 1]) || !validRow(rows[i]) || !contiguous(rows[i - 1], rows[i])) {
      finishTerminal(i - 1);
      chainStart = i; trend = null; extreme = i; i += 1; continue;
    }
    const current = rows[i];
    if (trend === null) {
      const signed = movePct(rows[chainStart].close, current.close);
      if (signed !== 0 && Math.abs(signed) >= thresholdPct) { trend = signed > 0 ? 'UP' : 'DOWN'; extreme = i; }
      i += 1; continue;
    }
    if (trend === 'UP') {
      if (current.close >= rows[extreme].close) { extreme = i; i += 1; continue; }
      const reversal = movePct(rows[extreme].close, current.close);
      if (reversal <= -thresholdPct || (includeZeroMoves && reversal === 0 && thresholdPct === 0)) {
        legs.push(makeLeg(rows, 'UP', chainStart, i, extreme, i, true));
        chainStart = extreme; trend = 'DOWN'; extreme = i;
      }
    } else {
      if (current.close <= rows[extreme].close) { extreme = i; i += 1; continue; }
      const reversal = movePct(rows[extreme].close, current.close);
      if (reversal >= thresholdPct || (includeZeroMoves && reversal === 0 && thresholdPct === 0)) {
        legs.push(makeLeg(rows, 'DOWN', chainStart, i, extreme, i, true));
        chainStart = extreme; trend = 'UP'; extreme = i;
      }
    }
    i += 1;
  }
  finishTerminal(rows.length - 1);
  return legs;
}

export function rowDirection(previous: OhlcRow | undefined, current: OhlcRow, includeZeroMoves = false): RowAnalysis['direction'] {
  if (!previous || !contiguous(previous, current)) return 'gap';
  if (current.close > previous.close) return 'up';
  if (current.close < previous.close) return 'down';
  return includeZeroMoves ? 'zero' : 'zero';
}

export function planetaryChanges(previous: OhlcRow | undefined, current: OhlcRow): string[] {
  if (!previous || !contiguous(previous, current)) return [];
  const changes: string[] = [];
  current.degrees.forEach((longitude, index) => {
    if (padaIndex(longitude) !== padaIndex(previous.degrees[index])) changes.push(`${PLANET_NAMES_HI[index]} पाद ${padaNumber(previous.degrees[index])}→${padaNumber(longitude)}`);
    if (rashiIndex(longitude) !== rashiIndex(previous.degrees[index])) changes.push(`${PLANET_NAMES_HI[index]} राशि बदली`);
  });
  return changes;
}

function crosses(angleBefore: number, angleAfter: number, threshold: number, tolerance: number): boolean {
  const crossed = angleBefore !== angleAfter && threshold >= Math.min(angleBefore, angleAfter) && threshold <= Math.max(angleBefore, angleAfter);
  const enteredBand = Math.abs(angleBefore - threshold) > tolerance && Math.abs(angleAfter - threshold) <= tolerance;
  return crossed || enteredBand;
}
export function moonOtherCrossings(previous: OhlcRow | undefined, current: OhlcRow, tolerance = 0.25): string[] {
  if (!previous || !contiguous(previous, current)) return [];
  const events: string[] = [];
  for (let planet = 0; planet < current.degrees.length; planet += 1) {
    if (planet === 1) continue;
    const before = circularDelta(previous.degrees[1], previous.degrees[planet]);
    const after = circularDelta(current.degrees[1], current.degrees[planet]);
    ANGLE_CROSSINGS.forEach(angle => { if (crosses(before, after, angle, tolerance)) events.push(`${PLANET_NAMES_HI[planet]} ${angle}°`); });
  }
  return events;
}

export function analyzeRows(rows: OhlcRow[], includeZeroMoves = false, crossingTolerance = 0.25): RowAnalysis[] {
  return rows.map((row, index) => ({ ...row, date: historicalIstDate(row.timestampMs), timeIst: historicalIstTime(row.timestampMs), direction: rowDirection(rows[index - 1], row, includeZeroMoves), changes: [...planetaryChanges(rows[index - 1], row), ...moonOtherCrossings(rows[index - 1], row, crossingTolerance).map(event => `चंद्र-${event} crossing · observed minute`)] }));
}

export function csvEscape(value: string | number): string {
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}
export function rowsToCsv(rows: OhlcRow[]): string {
  const header = ['timestampMs', 'timestampIST', 'open', 'high', 'low', 'close', ...PLANET_COLUMNS];
  const body = rows.map(row => [row.timestampMs, `${historicalIstDate(row.timestampMs)} ${historicalIstTime(row.timestampMs)}`, row.open, row.high, row.low, row.close, ...row.degrees].map(csvEscape).join(','));
  return [header.join(','), ...body].join('\n');
}

export function isStrictHistoricalRow(timestampMs: number, targetMs: number, targetIstDate: string): boolean {
  return timestampMs < targetMs && historicalIstDate(timestampMs) < targetIstDate;
}
