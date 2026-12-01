import type { AstroSnapshot } from './astro';
import { vedhas, type SbcVedha } from './sbc';
import type { Nifty200Stock } from './nifty200';

export type VedhSignalStatus = 'MISSING' | 'GEOMETRY_ONLY';
export type VedhBreakdown = {
  planet: string;
  source: string;
  target: string;
  sourcePada: number | null;
  targetPada: number | null;
  kind: SbcVedha['kind'];
  component: 'SBC_GEOMETRY';
  vishwa: 'MISSING';
  page: 46;
};
export type VedhSignalReport = {
  prediction: 'MISSING';
  beneficVishwa: 'MISSING';
  maleficVishwa: 'MISSING';
  netVishwa: 'MISSING';
  confidence: 'MISSING';
  status: VedhSignalStatus;
  sourceStatus: 'INCOMPLETE_SOURCE_TABLES';
  stockSymbol: string;
  mappedMaterial: string[];
  mappingStatus: 'EXPLICIT_METADATA' | 'MISSING MATERIAL MAPPING';
  breakdown: VedhBreakdown[];
  missingInputs: string[];
  pagesCited: number[];
};

const PAGES_CITED = [31, 32, 34, 36, 37, 39, 42, 43, 44, 46, 47];

/**
 * Strict browser-side adapter. Existing Swiss positions and SBC geometry are
 * useful evidence, but they do not create a Page-47 Vishwa score. Until the
 * supplied book contains the complete Vishwa/pada table and an explicit stock
 * Panchak mapping, every numeric prediction remains MISSING.
 */
export function getVedhSignal(snapshot: AstroSnapshot | null, stock: Nifty200Stock): VedhSignalReport {
  const geometry = snapshot ? vedhas(snapshot, 'all-three') : [];
  const materials = stock.tags.filter(tag => tag !== 'शेयर');
  const mappedMaterial = materials.length ? materials : ['MISSING MATERIAL MAPPING'];
  return {
    prediction: 'MISSING',
    beneficVishwa: 'MISSING',
    maleficVishwa: 'MISSING',
    netVishwa: 'MISSING',
    confidence: 'MISSING',
    status: geometry.length ? 'GEOMETRY_ONLY' : 'MISSING',
    sourceStatus: 'INCOMPLETE_SOURCE_TABLES',
    stockSymbol: stock.symbol,
    mappedMaterial,
    mappingStatus: materials.length ? 'EXPLICIT_METADATA' : 'MISSING MATERIAL MAPPING',
    breakdown: geometry.map(v => ({
      planet: v.planet,
      source: v.source,
      target: v.target,
      sourcePada: v.sourcePada ?? null,
      targetPada: v.targetPada ?? null,
      kind: v.kind,
      component: 'SBC_GEOMETRY' as const,
      vishwa: 'MISSING' as const,
      page: 46 as const,
    })),
    missingInputs: [
      'stock_panchak_mapping',
      'complete_page_34_35_swara_tithi_grid_in_supplied_docx',
      'complete_page_36_37_original_varna_rashi_grid_in_supplied_docx',
      'page_47_vishwa_pada_table',
      'confidence_formula_not_in_source',
    ],
    pagesCited: PAGES_CITED,
  };
}
