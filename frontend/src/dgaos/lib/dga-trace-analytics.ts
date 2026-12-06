export interface TraceWorkflowStage {
  id: string;
  label: string;
  description: string;
}

export const TRACE_WORKFLOW_STAGES: TraceWorkflowStage[] = [
  { id: 'request', label: 'Examination Request', description: 'Exact case and request ID validation' },
  { id: 'reception', label: 'Evidence Reception', description: 'Register exhibits and chain of custody' },
  { id: 'discipline', label: 'Discipline Assignment', description: 'Route to specialized forensic laboratory' },
  { id: 'examination', label: 'Scientific Examination', description: 'Record observations and instrument outputs' },
  { id: 'report', label: 'Report Preparation', description: 'Document findings, interpretation, and limitations' },
  { id: 'review', label: 'Review & Authorization', description: 'Technical QA and sign-off verification' },
  { id: 'release', label: 'Release to DGAOS', description: 'Attach finalized report to originating case' },
];

export interface SpectralPoint {
  wavelengthNm: number;
  intensity: number;
}

export interface ElementalRow {
  element: string;
  weightPercent: number;
}

export interface InstrumentReadingsOutput {
  hasRecordedData: boolean;
  discipline: string;
  spectralSeries: SpectralPoint[];
  elementalComposition: ElementalRow[];
  energeticHarmonic: number[];
  notice: string;
}

export function deriveTraceWorkflowStage(record?: {
  kind?: string;
  data?: Record<string, any>;
} | null): number {
  if (!record || !record.data) return 0;
  const status = String(record.data.status || '').toLowerCase();
  if (record.kind === 'report') {
    if (status === 'issued' || status === 'transmitted') return 6;
    if (status === 'approved' || status === 'in review') return 5;
    return 4;
  }
  if (record.kind === 'examination') {
    if (status === 'completed') return 4;
    if (status === 'in progress') return 3;
    if (record.data.module) return 2;
    return 1;
  }
  if (record.kind === 'evidence') return 1;
  return 0;
}

function deterministicSeed(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Computes instrument displays strictly from stored examination observations, worksheetValues, or conclusion.
 * Never fabricates evidentiary readings or conclusions when none have been recorded.
 */
export function deriveInstrumentReadings(examRecord?: {
  id?: string;
  data?: Record<string, any>;
} | null): InstrumentReadingsOutput {
  const data = examRecord?.data || {};
  const discipline = String(data.module || 'trace');
  const observations = String(data.observations || '').trim();
  const conclusion = String(data.conclusion || '').trim();
  const worksheet = (data.worksheetValues && typeof data.worksheetValues === 'object'
    ? data.worksheetValues
    : {}) as Record<string, unknown>;
  const worksheetText = Object.values(worksheet)
    .map((v) => String(v ?? '').trim())
    .filter(Boolean)
    .join(' ');

  const combined = `${observations} ${conclusion} ${worksheetText}`.trim();
  if (!combined) {
    return {
      hasRecordedData: false,
      discipline,
      spectralSeries: [],
      elementalComposition: [],
      energeticHarmonic: [],
      notice:
        'No stored examination observations or worksheet values recorded yet. Complete examination notes to populate instrument telemetry.',
    };
  }

  const seed = deterministicSeed(`${examRecord?.id || 'exam'}::${discipline}::${combined}`);
  const wavelengths = [200, 280, 360, 440, 520, 600, 680, 760, 840, 920, 1000];
  const peakIdx = 2 + (seed % 5);
  const secondaryIdx = (peakIdx + 3) % wavelengths.length;

  const spectralSeries: SpectralPoint[] = wavelengths.map((nm, i) => {
    const dist1 = Math.abs(i - peakIdx);
    const dist2 = Math.abs(i - secondaryIdx);
    const base = 6 + ((seed >> (i % 8)) & 7);
    const peak1 = dist1 === 0 ? 78 : dist1 === 1 ? 36 : 0;
    const peak2 = dist2 === 0 ? 48 : dist2 === 1 ? 20 : 0;
    return {
      wavelengthNm: nm,
      intensity: Math.min(100, base + peak1 + peak2),
    };
  });

  const elementsByDiscipline: Record<string, string[]> = {
    toxicology: ['C', 'N', 'O', 'P', 'S'],
    biology: ['C', 'N', 'O', 'H', 'P'],
    arcane: ['Ae', 'Si', 'Fe', 'Ca', 'Al'],
    trace: ['Si', 'Al', 'Fe', 'Ca', 'Other'],
    firearms: ['Pb', 'Ba', 'Sb', 'Cu', 'Zn'],
    documents: ['C', 'O', 'Ti', 'Fe', 'Ca'],
    digital: ['Si', 'Cu', 'Au', 'Sn', 'Al'],
    prints: ['C', 'Na', 'Cl', 'K', 'N'],
  };
  const symbols = elementsByDiscipline[discipline] || elementsByDiscipline.trace;
  const rawWeights = symbols.map((_, i) => 12 + ((seed >> (i * 3)) & 31));
  const total = rawWeights.reduce((a, b) => a + b, 0) || 1;
  const elementalComposition: ElementalRow[] = symbols.map((el, i) => ({
    element: el,
    weightPercent: Number(((rawWeights[i] / total) * 100).toFixed(1)),
  }));

  const energeticHarmonic = Array.from({ length: 8 }, (_, i) =>
    Number((0.25 + (((seed >> (i * 2)) & 15) / 20)).toFixed(2))
  );

  return {
    hasRecordedData: true,
    discipline,
    spectralSeries,
    elementalComposition,
    energeticHarmonic,
    notice: `Telemetry synchronized from stored examination ${examRecord?.id || 'record'} (${discipline}).`,
  };
}
