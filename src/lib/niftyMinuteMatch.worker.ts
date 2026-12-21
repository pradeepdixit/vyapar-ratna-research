import {
  compareMatchCandidates,
  decodeFloat64LittleEndian,
  historicalIstDate,
  isStrictHistoricalRow,
  rankDistinctDayMatches,
  rowFromValues,
  type MatchCandidate,
  type MoonDiagnostic,
  type NiftyMinuteManifest,
  type OhlcRow,
} from './niftyMinuteResearch';

const ctx = self as unknown as { onmessage: ((event: MessageEvent) => void) | null; postMessage: (value: unknown) => void };

type WorkerRequest = {
  baseDir: string;
  targetMs: number;
  targetIstDate: string;
  targetDegrees: number[];
  moonTolerance: number;
  samePada: boolean;
};

type WorkerResult = {
  matches: MatchCandidate[];
  diagnostics: MoonDiagnostic[];
  scannedRows: number;
  scannedChunks: number;
  matchingRows: number;
};

async function bytesFor(response: Response): Promise<ArrayBuffer> {
  if (!response.ok) throw new Error(`Historical chunk HTTP ${response.status}`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) {
    if (typeof DecompressionStream === 'undefined') throw new Error('इस browser में gzip DecompressionStream उपलब्ध नहीं है; historical binary नहीं खुल सकता।');
    return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  }
  return bytes.buffer;
}
function timestampOf(value: number | string): number {
  if (typeof value === 'number') return value;
  const numeric = Number(value);
  if (Number.isFinite(numeric)) return numeric;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : Number.POSITIVE_INFINITY;
}
function keepDiagnostic(list: MoonDiagnostic[], items: MoonDiagnostic[]) {
  list.push(...items);
  list.sort((a, b) => a.moonDelta - b.moonDelta || a.timestampMs - b.timestampMs);
  list.splice(10);
}

ctx.onmessage = async ({ data }: MessageEvent<WorkerRequest>) => {
  try {
    if (!Number.isFinite(data.targetMs) || data.targetDegrees.length !== 9) throw new Error('Target Swiss snapshot अधूरा है।');
    const manifestResponse = await fetch(new URL('manifest.json', data.baseDir).href);
    if (!manifestResponse.ok) throw new Error(`NIFTY minute manifest HTTP ${manifestResponse.status}`);
    const manifest = await manifestResponse.json() as NiftyMinuteManifest;
    if (manifest.version !== 1 || manifest.rowWidth !== 14) throw new Error('NIFTY minute manifest version/rowWidth समझ में नहीं आया।');
    const bestByDate = new Map<string, MatchCandidate>();
    const diagnostics: MoonDiagnostic[] = [];
    let scannedRows = 0; let scannedChunks = 0; let matchingRows = 0;
    for (const chunk of manifest.chunks) {
      if (timestampOf(chunk.first) >= data.targetMs) break;
      ctx.postMessage({ type: 'progress', text: `${scannedChunks}/${manifest.chunks.length} chunks · ${chunk.file} पढ़ा जा रहा है` });
      const buffer = await bytesFor(await fetch(new URL(chunk.file, data.baseDir).href));
      const values = decodeFloat64LittleEndian(buffer, manifest.rowWidth);
      const rows: OhlcRow[] = [];
      values.forEach((row, rowIndex) => {
        const parsed = rowFromValues(row, chunk.file, rowIndex);
        if (isStrictHistoricalRow(parsed.timestampMs, data.targetMs, data.targetIstDate)) rows.push(parsed);
      });
      scannedRows += values.length; scannedChunks += 1;
      const ranked = rankDistinctDayMatches(rows, data.targetDegrees, data.targetMs, data.targetIstDate, data.moonTolerance, data.samePada, Number.MAX_SAFE_INTEGER);
      matchingRows += ranked.matchingRows;
      keepDiagnostic(diagnostics, ranked.diagnostics);
      for (const candidate of ranked.matches) {
        const previous = bestByDate.get(candidate.date);
        if (!previous || compareMatchCandidates(candidate, previous) < 0) bestByDate.set(candidate.date, candidate);
      }
      const top = [...bestByDate.values()].sort(compareMatchCandidates).slice(0, 10);
      ctx.postMessage({ type: 'progress', text: `${scannedChunks}/${manifest.chunks.length} chunks · ${scannedRows.toLocaleString('en-IN')} rows scanned · ${top.length} matching days` });
    }
    const result: WorkerResult = { matches: [...bestByDate.values()].sort(compareMatchCandidates).slice(0, 10), diagnostics, scannedRows, scannedChunks, matchingRows };
    ctx.postMessage({ type: 'complete', result });
  } catch (error) {
    ctx.postMessage({ type: 'error', text: error instanceof Error ? error.message : String(error) });
  }
};
