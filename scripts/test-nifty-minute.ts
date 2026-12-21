import assert from 'node:assert/strict';
import { DateTime } from 'luxon';
import {
  circularDelta, detectSwingLegs, historicalIstDate, isStrictHistoricalRow, rankDistinctDayMatches, type OhlcRow,
} from '../src/lib/niftyMinuteResearch';

const ist = (value: string) => DateTime.fromISO(value, { zone: 'Asia/Kolkata' }).toMillis();
const targetMs = ist('2024-01-03T12:00');
const targetDate = '2024-01-03';
const target = [10, 0, 30, 60, 90, 120, 150, 180, 210];
const row = (time: string, degrees = target, close = 100): OhlcRow => ({ timestampMs: ist(time), open: close, high: close + 1, low: close - 1, close, degrees: [...degrees] });

assert.ok(Math.abs(circularDelta(359.99, 0.01) - 0.02) < 1e-12, 'circular wraparound uses the shortest arc');
assert.equal(circularDelta(0, 180), 180, 'opposite points remain 180 degrees apart');

const exactAtGate = [...target]; exactAtGate[1] = 0.009;
const justOutsideGate = [...target]; justOutsideGate[1] = 0.011;
const sameDayEarlier = row('2024-01-03T09:15', target, 101);
const olderAccepted = row('2024-01-02T10:00', exactAtGate, 102);
const olderRejected = row('2024-01-01T10:00', justOutsideGate, 103);
const afterTarget = row('2024-01-04T10:00', target, 104);
assert.equal(isStrictHistoricalRow(olderAccepted.timestampMs, targetMs, targetDate), true);
assert.equal(isStrictHistoricalRow(sameDayEarlier.timestampMs, targetMs, targetDate), false, 'same IST calendar day is excluded even when timestamp is earlier');
assert.equal(isStrictHistoricalRow(afterTarget.timestampMs, targetMs, targetDate), false, 'future timestamp is excluded');
assert.equal(historicalIstDate(sameDayEarlier.timestampMs), targetDate);
const gateResult = rankDistinctDayMatches([sameDayEarlier, olderAccepted, olderRejected, afterTarget], target, targetMs, targetDate, 0.01);
assert.equal(gateResult.matches.length, 1, 'Moon gate and strict day exclusions leave one match');
assert.equal(gateResult.matches[0].date, '2024-01-02');
assert.equal(gateResult.matches[0].moonDelta, 0.009);
assert.ok(gateResult.diagnostics.some(item => item.reason === 'moon gate' && item.date === '2024-01-01'), 'closest Moon rejection is diagnostic only');

const padaMismatch = [...target];
padaMismatch[0] = target[0] + 4; // crosses a 3.333...° pada boundary
const padaResult = rankDistinctDayMatches([row('2024-01-02T10:00', padaMismatch)], target, targetMs, targetDate, 0.01, true);
assert.equal(padaResult.matches.length, 0, 'same-pada filter applies to all other eight planets');
assert.equal(padaResult.diagnostics[0]?.reason, 'same pada');

const lowAverage = [...target]; lowAverage[0] += 0.1; lowAverage[2] += 0.1;
const highAverage = [...target]; highAverage[0] += 0.8; highAverage[2] += 0.8;
const oneDayBest = row('2024-01-01T10:00', highAverage, 99);
const oneDayBetter = row('2024-01-01T11:00', lowAverage, 100);
const anotherDay = row('2024-01-02T10:00', target, 101);
const ranking = rankDistinctDayMatches([oneDayBest, oneDayBetter, anotherDay], target, targetMs, targetDate, 0.01);
assert.deepEqual(ranking.matches.map(item => item.date), ['2024-01-02', '2024-01-01'], 'one best row is retained per distinct date and ranked globally');
assert.equal(ranking.matches[1]?.timestampMs, oneDayBetter.timestampMs, 'average circular delta chooses the better row within a date');

const minute = 60_000;
const swingRows: OhlcRow[] = [
  row('2024-01-02T09:15', target, 100), row('2024-01-02T09:16', target, 101), row('2024-01-02T09:17', target, 102), row('2024-01-02T09:18', target, 100),
  row('2024-01-02T09:20', target, 99), // 09:19 is missing: this must break the chain
];
const legs = detectSwingLegs(swingRows, 0.5);
assert.equal(legs.length, 2, 'one confirmed leg and one terminal leg are present');
assert.equal(legs[0].direction, 'UP');
assert.equal(legs[0].confirmed, true, 'reversal confirms the first leg');
assert.equal(legs[1].direction, 'DOWN');
assert.equal(legs[1].confirmed, false, 'the leg ending at the gap is explicitly unconfirmed');
assert.equal(legs[1].endTime, swingRows[3].timestampMs, 'gap is not bridged into a later candle');
assert.equal(swingRows[4].timestampMs - swingRows[3].timestampMs, minute * 2);

const terminal = detectSwingLegs([row('2024-01-02T10:00', target, 100), row('2024-01-02T10:01', target, 101), row('2024-01-02T10:02', target, 102)], 0.5);
assert.equal(terminal.length, 1);
assert.equal(terminal[0].confirmed, false, 'unfinished terminal leg is never presented as confirmed');
assert.equal(Number.isNaN(terminal[0].magnitudePct), false, 'terminal magnitude never becomes NaN');

console.log('nifty-minute synthetic tests: PASS');

// Regression: a gradual move must accumulate even if no individual candle is 0.25%.
const gradual = [100, 100.1, 100.2, 100.3, 100.4, 100.1].map((close, i) => row(`2024-01-02T11:${String(i).padStart(2, '0')}`, target, close));
const gradualLegs = detectSwingLegs(gradual, 0.25);
assert.equal(gradualLegs[0]?.direction, 'UP');
assert.equal(gradualLegs[0]?.confirmed, true);
assert.ok(gradualLegs[0]?.magnitudePct >= 0.39);
assert.equal(historicalIstDate(ist('2024-01-03T00:00')), '2024-01-03', 'midnight IST date conversion is preserved');
console.log('nifty-minute gradual swing regression: PASS');
