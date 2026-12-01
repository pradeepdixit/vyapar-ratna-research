export const SESSION_START = 9 * 60 + 15;
export const SESSION_COUNT = 361;
export const PLANET_WEIGHTS = [1.5, 1.5, 1, 1, 1, 0.75, 0.75, 0.75, 0.75] as const;
export const WEIGHT_TOTAL = PLANET_WEIGHTS.reduce((sum, weight) => sum + weight, 0);
export const MATCH_PLANETS = [
  ['सूर्य', 'Sun'], ['चंद्रमा', 'Moon'], ['बुध', 'Mercury'], ['गुरु', 'Jupiter'],
  ['मंगल', 'Mars'], ['शुक्र', 'Venus'], ['शनि', 'Saturn'], ['राहु', 'Rahu'], ['केतु', 'Ketu'],
] as const;
export type SessionMinute = { time: string; degrees: number[]; close: number | null; open?: number | null; high?: number | null; low?: number | null };
export type PlanetNearest = { time: string; degrees: number[]; difference: number };
export type ForwardReturn = { horizon: number; value: number | null; fromClose: number | null; toClose: number | null; targetDate: string | null };
export type SessionMatch = { date: string; meanDifference: number; weightedDifference: number; similarity: number; moonDifference: number; planetDifferences: number[]; planetNearest: PlanetNearest[]; minutes: SessionMinute[]; historicalMinutes: SessionMinute[]; bestTargetIndex: number; minuteDifferences: number[]; forwardReturns?: ForwardReturn[] };
export type SessionResults = { matches: SessionMatch[]; eligibleDays: number; incompleteDays: number; excludedDays: number; moonRejectedDays: number; scannedRows: number };
export type HistoricalChunk = { columns: string[]; rows: unknown[][] };
export type OnlineManifest = { totalRows: number; years: { path: string; rows: number; first: string; last: string }[] };
export function numberValue(v: unknown): number | null {
  if (v === null || v === undefined || String(v).trim() === '') return null;
  const n = Number(v); return Number.isFinite(n) ? n : null;
}
export function circularDifference(a: number, b: number): number {
  const d = Math.abs(a - b) % 360; return Math.min(d, 360 - d);
}
export function nakshatraPada(longitude: number): number {
  return Math.floor((longitude % 360) / (360 / 108));
}
function filterKey(target: number[], row: number[]): number[] {
  // Moon longitude is compared separately and first. Then each remaining
  // planet is checked in sequence: sign, nakshatra, pada.
  return [0, 2, 3, 4, 5, 6, 7, 8].flatMap(p => [
    Math.floor(target[p] / 30) === Math.floor(row[p] / 30) ? 1 : 0,
    Math.floor(target[p] / (360 / 27)) === Math.floor(row[p] / (360 / 27)) ? 1 : 0,
    nakshatraPada(target[p]) === nakshatraPada(row[p]) ? 1 : 0,
  ]);
}
function compareFilterKey(a: number[], b: number[]): number {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
}
export function minuteClock(index: number): string {
  const m = SESSION_START + index;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}
export function clockLabel(clock: string): string {
  const [h, m] = clock.split(':').map(Number);
  return `${String(h % 12 || 12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}
/** Exhaustive nine-planet nearest minute for EACH target minute; no same-clock restriction. */
export function scoreDay(date: string, historicalMinutes: SessionMinute[], target: number[][]): SessionMatch {
  if (!historicalMinutes.length || target.length !== SESSION_COUNT) throw new Error('Target 361 मिनट और historical rows अनिवार्य हैं।');
  if (historicalMinutes.some(m => m.degrees.length !== 9 || m.degrees.some(v => !Number.isFinite(v)))) throw new Error('हर historical row में नौ ग्रह अनिवार्य हैं।');
  const minutes: SessionMinute[] = [];
  const minuteDifferences: number[] = [];
  const moonDifferences: number[] = [];
  const weightedDifferences: number[] = [];
  const filterKeysByMinute: number[][] = [];
  let bestTargetIndex = 0;
  for (let i = 0; i < SESSION_COUNT; i++) {
    if (target[i].length !== 9 || target[i].some(v => !Number.isFinite(v))) throw new Error('Target नौ ग्रह invalid');
    let bestSum = Infinity, bestWeighted = Infinity, bestMoonDifference = Infinity, bestFilterKey: number[] = [], bestRow = historicalMinutes[0];
    for (const row of historicalMinutes) {
      const moonDifference = circularDifference(target[i][1], row.degrees[1]);
      let sum = 0;
      let weighted = 0;
      for (let p = 0; p < 9; p++) { const distance = circularDifference(target[i][p], row.degrees[p]); sum += distance; weighted += PLANET_WEIGHTS[p] * distance; }
      const candidateKey = filterKey(target[i], row.degrees);
      // Weighted all-planet distance is the primary score. The source-file
      // sign/nakshatra/pada key is only a transparent tie-breaker.
      if (weighted < bestWeighted || (weighted === bestWeighted && (compareFilterKey(candidateKey, bestFilterKey) > 0 || (compareFilterKey(candidateKey, bestFilterKey) === 0 && sum < bestSum)))) {
        bestMoonDifference = moonDifference; bestFilterKey = candidateKey; bestSum = sum; bestWeighted = weighted; bestRow = row;
      }
    }
    minutes.push(bestRow); minuteDifferences.push(bestSum / 9); weightedDifferences.push(bestWeighted / WEIGHT_TOTAL);
    moonDifferences.push(bestMoonDifference); filterKeysByMinute.push(bestFilterKey);
    if (weightedDifferences[i] < weightedDifferences[bestTargetIndex] || (weightedDifferences[i] === weightedDifferences[bestTargetIndex] && (compareFilterKey(filterKeysByMinute[i], filterKeysByMinute[bestTargetIndex]) > 0 || (compareFilterKey(filterKeysByMinute[i], filterKeysByMinute[bestTargetIndex]) === 0 && minuteDifferences[i] < minuteDifferences[bestTargetIndex])))) bestTargetIndex = i;
  }
  const meanDifference = minuteDifferences[bestTargetIndex];
  const weightedDifference = weightedDifferences[bestTargetIndex];
  const moonDifference = moonDifferences[bestTargetIndex];
  const planetDifferences = target[bestTargetIndex].map((v,p) => circularDifference(v,minutes[bestTargetIndex].degrees[p]));
  // Transparent planet-wise diagnostics. Date ranking above still uses one
  // same-row match containing all nine planets; rows are never combined.
  const planetNearest = target[bestTargetIndex].map((value, p) => {
    let nearest = historicalMinutes[0];
    let difference = circularDifference(value, nearest.degrees[p]);
    for (const row of historicalMinutes.slice(1)) {
      const candidate = circularDifference(value, row.degrees[p]);
      if (candidate < difference || (candidate === difference && row.time < nearest.time)) { nearest = row; difference = candidate; }
    }
    return { time: nearest.time, degrees: nearest.degrees, difference };
  });
  return { date, meanDifference, weightedDifference, similarity: 100 * (1 - weightedDifference / 180), moonDifference, planetDifferences, planetNearest, minutes, historicalMinutes, bestTargetIndex, minuteDifferences };
}

export class SessionMatcher {
  private date = '';
  private minutes: SessionMinute[] = [];
  private dailyCloses = new Map<string, number>();
  readonly result: SessionResults = { matches: [], eligibleDays: 0, incompleteDays: 0, excludedDays: 0, moonRejectedDays: 0, scannedRows: 0 };
  constructor(private targetDate: string, private target: number[][]) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(targetDate) || target.length !== SESSION_COUNT || target.some(r => r.length !== 9 || r.some(v => !Number.isFinite(v)))) throw new Error('Target date/361-minute degrees invalid');
  }
  addChunk(chunk: HistoricalChunk) {
    const positions = MATCH_PLANETS.map(([, name]) => chunk.columns.indexOf(`${name}_longitude_sidereal_deg`));
    const dayPos = chunk.columns.indexOf('local_date'), timePos = chunk.columns.indexOf('local_time');
    const ohlc = ['open','high','low','close'].map(c => chunk.columns.indexOf(c));
    if (positions.some(p => p < 0) || dayPos < 0 || timePos < 0) throw new Error('File में date/time या नौ ग्रहों के आवश्यक columns नहीं हैं।');
    for (const row of chunk.rows) {
      this.result.scannedRows++;
      const date = String(row[dayPos] ?? '').slice(0,10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Historical date format invalid');
      if (date !== this.date) {
        if (this.date && date < this.date) throw new Error('Historical chunks chronological क्रम में नहीं हैं।');
        this.flush(); this.date = date; this.minutes = [];
      }
      if (date >= this.targetDate) continue;
      const clock = String(row[timePos] ?? '');
      const match = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(clock);
      if (!match || (match[3] && match[3] !== '00') || Number(match[1]) > 23 || Number(match[2]) > 59) continue;
      const time = clock.slice(0,5);
      const degrees = positions.map(p => numberValue(row[p]));
      if (degrees.some(v => v === null || v < 0 || v >= 360)) continue;
      const close = numberValue(row[ohlc[3]]);
      if (close !== null) this.dailyCloses.set(date, close);
      this.minutes.push({ time, degrees: degrees as number[], open:numberValue(row[ohlc[0]]), high:numberValue(row[ohlc[1]]), low:numberValue(row[ohlc[2]]), close });
    }
  }
  private flush() {
    if (!this.date) return;
    if (this.date >= this.targetDate) { this.result.excludedDays++; return; }
    if (!this.minutes.length) { this.result.incompleteDays++; return; }
    this.result.eligibleDays++;
    this.minutes.sort((a,b)=>a.time.localeCompare(b.time));
    const score = scoreDay(this.date, this.minutes, this.target);
    const best = this.result.matches;
    if (best.length === 10 && (score.weightedDifference > best[9].weightedDifference || (score.weightedDifference === best[9].weightedDifference && score.date > best[9].date))) return;
    best.push(score);
    best.sort((a,b)=>a.weightedDifference-b.weightedDifference || a.date.localeCompare(b.date));
    if (best.length>10) best.pop();
  }
  finish() {
    this.flush(); this.date='';
    const dates = [...this.dailyCloses.keys()].sort();
    for (const match of this.result.matches) {
      const index = dates.indexOf(match.date);
      match.forwardReturns = [1, 3, 7].map((horizon) => {
        const fromClose = this.dailyCloses.get(match.date) ?? null;
        const targetDate = index >= 0 ? dates[index + horizon] ?? null : null;
        const toClose = targetDate ? this.dailyCloses.get(targetDate) ?? null : null;
        return { horizon, fromClose, toClose, targetDate, value: fromClose !== null && toClose !== null && fromClose !== 0 ? ((toClose - fromClose) / fromClose) * 100 : null };
      });
    }
    return this.result;
  }
}
