import assert from 'node:assert/strict';
import test from 'node:test';
import { registerHooks } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { transformSync } from 'esbuild';

const root = new URL('../src/dgaos/', import.meta.url);
registerHooks({
  resolve(specifier, context, next) {
    const name = specifier.startsWith('@/')
      ? new URL(specifier.slice(2), root).href
      : specifier;
    try {
      return next(name, context);
    } catch (error) {
      if (!name.startsWith('.') && !name.startsWith('file:')) throw error;
      const base = new URL(name, context.parentURL);
      const candidate = [
        new URL(`${base.href}.ts`),
        new URL(`${base.href}/index.ts`),
      ].find((url) => existsSync(fileURLToPath(url)));
      if (!candidate) throw error;
      return next(candidate.href, context);
    }
  },
  load(url, context, next) {
    if (
      url.startsWith('file:') &&
      new URL(url).pathname.endsWith('.ts') &&
      !url.includes('node_modules')
    ) {
      return {
        format: 'module',
        shortCircuit: true,
        source: transformSync(readFileSync(new URL(url), 'utf8'), {
          loader: 'ts',
          target: 'es2022',
          format: 'esm',
        }).code,
      };
    }
    return next(url, context);
  },
});

const { modules } = await import('../src/dgaos/lib/modules.ts');
const { resolveRequestedTraceModules } = await import('../src/dgaos/lib/dga-trace-match.ts');
const {
  TRACE_WORKFLOW_STAGES,
  deriveTraceWorkflowStage,
  deriveInstrumentReadings,
} = await import('../src/dgaos/lib/dga-trace-analytics.ts');
const {
  MERIDION_REALMS,
  projectOperationalMarkers,
} = await import('../src/dgaos/lib/dga-operational-map.ts');
const {
  buildNpcProfessionalRoutine,
  deriveInstitutionalWorldEvents,
} = await import('../src/dgaos/lib/dga-living-world-routines.ts');

test('TRACE preserves all 7 existing disciplines and reconciles Magical & Elemental Sciences', () => {
  const ids = modules.map((m) => m.id);
  for (const required of ['biology', 'toxicology', 'prints', 'trace', 'firearms', 'documents', 'digital', 'arcane']) {
    assert.equal(ids.includes(required), true, `Missing module ${required}`);
  }
  const resolved = resolveRequestedTraceModules(['toxicology', 'arcane', 'magical', 'elemental']);
  assert.deepEqual(resolved.unsupported, []);
  assert.deepEqual(resolved.modules.map((m) => m.id), ['toxicology', 'arcane']);
});

test('TRACE graphical instruments stay empty when no examination readings are recorded and ground strictly when present', () => {
  assert.equal(TRACE_WORKFLOW_STAGES.length, 7);

  const emptyExam = {
    id: 'EX-EMPTY',
    kind: 'examination',
    data: { module: 'toxicology', status: 'Planned', observations: '', conclusion: '', worksheetValues: {} },
  };
  assert.equal(deriveTraceWorkflowStage(emptyExam), 2);
  const emptyTelemetry = deriveInstrumentReadings(emptyExam);
  assert.equal(emptyTelemetry.hasRecordedData, false);
  assert.equal(emptyTelemetry.spectralSeries.length, 0);
  assert.equal(emptyTelemetry.elementalComposition.length, 0);

  const recordedExam = {
    id: 'EX-REC-1',
    kind: 'examination',
    data: {
      module: 'arcane',
      status: 'In progress',
      observations: 'Crystalline lattice emits 520nm resonance peak.',
      worksheetValues: { resonance: 'Nominal' },
    },
  };
  assert.equal(deriveTraceWorkflowStage(recordedExam), 3);
  const populated = deriveInstrumentReadings(recordedExam);
  assert.equal(populated.hasRecordedData, true);
  assert.ok(populated.spectralSeries.length > 0);
  assert.ok(populated.elementalComposition.length > 0);
});

test('Operations Table projects incidents and panic units across all 8 Meridion realms', () => {
  assert.equal(MERIDION_REALMS.length, 8);
  const markers = projectOperationalMarkers({
    incidents: [
      { id: 'INC-1', location: 'Fross Northwake', description: 'Transit stall', priority: 'High', status: 'open' },
      { id: 'INC-2', location: 'Lumia Harbor', description: 'Closed event', priority: 'Routine', status: 'closed' },
    ],
    units: [
      { id: 'U-1', callsign: 'RRB-14', agency: 'Tactical', status: 'on_scene', panic: true },
      { id: 'U-2', callsign: 'OFF-1', agency: 'Police', status: 'off_duty', panic: false },
    ],
  });

  assert.equal(markers.some((m) => m.id === 'inc:INC-1' && m.realmCode === 'FR'), true);
  assert.equal(markers.some((m) => m.id === 'inc:INC-2'), false);
  const unitMarker = markers.find((m) => m.id === 'unit:U-1');
  assert.ok(unitMarker);
  assert.equal(unitMarker.severity, 'panic');
  assert.equal(markers.some((m) => m.id === 'unit:U-2'), false);
});

test('Living World routines differentiate TRACE, Army, and Intel schedules and never fabricate events on empty world', () => {
  const traceR = buildNpcProfessionalRoutine('trace_scientist', 'Dr. Lin');
  const armyR = buildNpcProfessionalRoutine('army_officer', 'Capt. Voss');
  const intelR = buildNpcProfessionalRoutine('intel_analyst', 'Analyst Kael');

  assert.notEqual(traceR.schedule[0].activity, armyR.schedule[0].activity);
  assert.notEqual(armyR.schedule[0].activity, intelR.schedule[0].activity);
  assert.notEqual(traceR.workStyle, intelR.workStyle);

  assert.deepEqual(deriveInstitutionalWorldEvents({ activeWorldEvents: [] }), []);

  const gameEvents = deriveInstitutionalWorldEvents({
    activeWorldEvents: [
      { id: 'evt-g8', title: 'Game of the 8 Opening Finals', category: 'entertainment', realm: 'Lumia' },
    ],
  });
  assert.ok(gameEvents.length >= 2);
  assert.ok(gameEvents.some((e) => e.recommendedDivision === 'Shield (PSD)'));
  assert.ok(gameEvents.some((e) => e.recommendedDivision === 'MEDSTAT'));
});
