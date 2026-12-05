export interface ScenarioCatalogSummary {
  packageId: string;
  version: number;
  title: string;
  category: string;
  tags: string[];
  originatingDivision: string;
  originatingSubunit: string;
  supportingSubunit: string;
  minClearance: number;
  classification: string;
  location: string;
  realm: string;
  incidentClockLabel: string;
  summary: string;
  reportingParty: string;
  priority: string;
}

export interface DispatchUnitState {
  unitId: string;
  callsign: string;
  agency: string;
  division: string;
  onDuty: boolean;
  available: boolean;
  status: string;
  assignedIncidentId?: string | null;
  sceneReport: string;
}

export interface ScenarioAssertionRecord {
  assertionId: string;
  instanceId: string;
  propositionId: string;
  subject: string;
  relation: string;
  obj: string;
  polarity: 'affirm' | 'deny' | string;
  statement: string;
  provenanceRecordId: string;
  actorId: string;
  sourceKind: string;
  recordedAt: string;
  supersededBy?: string | null;
}

export interface PropositionEvaluationDto {
  propositionId: string;
  label: string;
  subject: string;
  relation: string;
  obj: string;
  state: 'unknown' | 'affirmed' | 'denied' | 'conflicted';
  affirmCount: number;
  denyCount: number;
  assertions: ScenarioAssertionRecord[];
}

export interface ScenarioTurnRecord {
  turnId: string;
  channel: string;
  actorId: string;
  actorName: string;
  question: string;
  reply: string;
  disclosedFactIds: string[];
  sourceTier: string;
  recordedAt: string;
}

export interface ScenarioEventRecord {
  eventId: string;
  eventType: string;
  actor: string;
  detail: string;
  worldClockLabel: string;
  timestamp: string;
}

export interface ShiftEvaluationSummary {
  shiftId: string;
  instanceId: string;
  operatorKey: string;
  outcomeCode: string;
  dispositionStatus: string;
  evidenceAttachedCount: number;
  conflictsDocumented: number;
  meritAwarded: number;
  feedback: string;
  recordedAt: string;
}

export interface ScenarioPlayerProjection {
  instanceId: string;
  packageId: string;
  packageVersion: number;
  revision: number;
  seed: number;
  title: string;
  category: string;
  division: string;
  subunit: string;
  classification: string;
  minClearance: number;
  location: string;
  realm: string;
  incidentClockLabel: string;
  lifecycleStage: string;
  linkedCaseId?: string | null;
  callStatus: string;
  incidentLogged: boolean;
  traceRequested: boolean;
  traceCompleted: boolean;
  submittedOutcomeCode?: string | null;
  submittedReportSummary?: string | null;
  reviewStatus: string;
  initialReport: {
    reportingParty: string;
    callerNumber: string;
    priority: string;
    summary: string;
    initialObservations: string[];
  };
  units: DispatchUnitState[];
  actors: Array<{
    actorId: string;
    name: string;
    role: string;
    demeanor: string;
    disclosedStatements: string[];
  }>;
  discoveredRecords: Array<{
    recordId: string;
    title: string;
    kind: string;
    provenance: string;
    summary: string;
    mediaType: string;
    simulatedContent: string;
    collectedAt: string;
  }>;
  availableRecordIdsToCollect: string[];
  propositions: PropositionEvaluationDto[];
  conversationTurns: ScenarioTurnRecord[];
  timelineEvents: ScenarioEventRecord[];
  latestShiftSummary?: ShiftEvaluationSummary | null;
}

export interface ScenarioCommandPayload {
  commandId?: string;
  commandType: string;
  instanceId?: string;
  packageId?: string;
  expectedRevision?: number;
  clearanceLevel: number;
  isAdmin: boolean;
  actorKey: string;
  question?: string;
  targetActorId?: string;
  unitId?: string;
  nextUnitStatus?: string;
  recordId?: string;
  targetCaseId?: string;
  presentedRecordIds?: string[];
  supportingRecordIds?: string[];
  outcomeCode?: string;
  reportSummary?: string;
  propositionId?: string;
  polarity?: 'affirm' | 'deny';
  assertionStatement?: string;
  supersedeAssertionId?: string;
}

export interface ScenarioCommandResponse {
  ok: boolean;
  idempotentReplay?: boolean;
  error?: string;
  projection?: ScenarioPlayerProjection;
}

export const OUTCOME_OPTIONS_BY_PACKAGE: Record<string, Array<{ code: string; label: string }>> = {
  'pkg-municipal-archive-v1': [
    { code: 'authorized_calibration_no_loss', label: 'Authorized Environmental Calibration — Zero Archive Loss (Note Vault Door Conflict)' },
    { code: 'unauthorized_intrusion_confirmed', label: 'Unauthorized Intrusion & Record Theft' },
  ],
  'pkg-missing-delivery-v1': [
    { code: 'customs_hold_resolved', label: 'East Gate Customs Typo Resolved — Intact Delivery' },
    { code: 'cargo_hijack', label: 'Transit Cargo Hijack' },
  ],
  'pkg-roadside-collision-v1': [
    { code: 'scene_cleared_medical_ok', label: 'Coastal Mist Fender Collision Cleared — Medical Treated' },
    { code: 'sabotage_ramming', label: 'Deliberate Vehicular Sabotage' },
  ],
};

function qs(params: Record<string, string | number | boolean>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) sp.set(k, String(v));
  return `?${sp.toString()}`;
}

export async function fetchScenarioCatalog(clearance: number, isAdmin: boolean): Promise<ScenarioCatalogSummary[]> {
  const res = await fetch(`/api/dga/scenarios/catalog${qs({ clearance, isAdmin })}`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`Failed to fetch scenario catalog (${res.status})`);
  const data = await res.json();
  return data.packages ?? [];
}

export async function fetchScenarioInstances(clearance: number, isAdmin: boolean): Promise<ScenarioPlayerProjection[]> {
  const res = await fetch(`/api/dga/scenarios/instances${qs({ clearance, isAdmin })}`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`Failed to fetch scenario instances (${res.status})`);
  const data = await res.json();
  return data.instances ?? [];
}

export async function executeScenarioCommand(payload: ScenarioCommandPayload): Promise<ScenarioCommandResponse> {
  const commandId = payload.commandId || `cmd-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const res = await fetch('/api/dga/scenarios/command', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...payload, commandId }),
  });
  const data = (await res.json()) as ScenarioCommandResponse;
  if (!res.ok || !data.ok) {
    throw new Error(data.error || `Scenario command failed (${res.status})`);
  }
  return data;
}
