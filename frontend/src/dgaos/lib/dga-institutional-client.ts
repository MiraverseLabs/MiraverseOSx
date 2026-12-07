export interface KnightAffiliationRecord {
  orderId: string;
  orderName: string;
  knightlyRank: string;
  isActive: boolean;
  vowsNote: string;
  conferredAt: string;
}

export interface ServiceHistoryEntry {
  timestamp: string;
  eventType: string;
  summary: string;
}

export interface CitizenServiceRecord {
  id: string;
  citizenKey: string;
  displayName: string;
  homeRealm: string;
  employerOrgId: string;
  division: 'Shield' | 'Eyes' | 'ArmedForces' | 'Blackout' | 'Government' | 'RoyalGuard' | string;
  subunit: string;
  occupationalField: string;
  rank: string;
  clearanceLevel: number;
  arcaneIntegration: 'None' | 'Support' | 'Specialist' | string;
  qualifications: string[];
  knightAffiliation?: KnightAffiliationRecord | null;
  educationCredentials: string[];
  status: 'active' | 'training' | 'leave' | 'reserve' | 'retired' | string;
  meritPoints: number;
  serviceHistory: ServiceHistoryEntry[];
  updatedAt: string;
}

export interface DutyAssignmentRecord {
  id: string;
  citizenKey: string;
  assigneeName: string;
  division: string;
  subunit: string;
  title: string;
  category: 'routine' | 'training' | 'inspection' | 'briefing' | 'administrative' | 'joint_emergency' | 'liaison' | string;
  briefing: string;
  status: 'briefed' | 'in_progress' | 'submitted' | 'approved' | 'revision_requested' | string;
  minClearance: number;
  reportText: string;
  supervisorNotes: string;
  meritAwarded: number;
  createdAt: string;
  updatedAt: string;
}

export interface GovernmentDirectiveRecord {
  id: string;
  code: string;
  title: string;
  ministry: string;
  category: string;
  impactSummary: string;
  budgetCost: number;
  status: 'proposed' | 'ratified' | 'deferred' | 'revoked' | string;
  ratifiedBy: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface SubunitCatalogEntry {
  code: string;
  name: string;
  parentDivision: string;
  mandate: string;
  minClearance: number;
  isWorkingName?: boolean;
  isRestricted?: boolean;
}

export interface ArmedForcesBranchEntry {
  code: string;
  name: string;
  domain: string;
  description: string;
  coreOccupations: string[];
  optionalArcaneRoles: string[];
  isProposed?: boolean;
}

export interface RealmGuardDirectoryEntry {
  realmCode: string;
  realmName: string;
  guardName: string;
  liaisonPosture: string;
  realmRetainedDuties: string[];
  sharedCoordinationStandards: string[];
}

export interface KnightOrderDirectoryEntry {
  orderId: string;
  name: string;
  tradition: string;
  publicMandate: string;
  regentHallPathway: string;
  isWorkingName?: boolean;
}

export interface DgaOverviewResponse {
  workingNames: {
    jointDefenseCommand: string;
    royalGuardCouncil: string;
    chivalricCouncil: string;
  };
  subunits: SubunitCatalogEntry[];
  armedForcesBranches: ArmedForcesBranchEntry[];
  enlistedRanks: string[];
  officerRanks: string[];
  counts: {
    activePersonnel: number;
    openAssignments: number;
    ratifiedDirectives: number;
    blackoutAccess: boolean;
  };
  personnel: CitizenServiceRecord[];
  assignments: DutyAssignmentRecord[];
  directives: GovernmentDirectiveRecord[];
}

export interface RoyalLiaisonResponse {
  royalGuardCouncilLabel: string;
  chivalricCouncilLabel: string;
  federatedModelSummary: string;
  regentHallCollege: {
    collegeId: string;
    name: string;
    schools: Array<{ pathId: string; school: string; degrees: string[] }>;
  };
  realmGuards: RealmGuardDirectoryEntry[];
  knightOrders: KnightOrderDirectoryEntry[];
  liaisonPersonnel: CitizenServiceRecord[];
}

function buildQuery(params: Record<string, string | number | boolean | undefined>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') {
      sp.set(k, String(v));
    }
  }
  const str = sp.toString();
  return str ? `?${str}` : '';
}

export async function fetchDgaOverview(opts: {
  clearance: number;
  isAdmin: boolean;
  citizenKey?: string;
  division?: string;
}): Promise<DgaOverviewResponse> {
  const res = await fetch(`/api/dga/overview${buildQuery(opts)}`);
  if (!res.ok) throw new Error(`DGA overview request failed (${res.status})`);
  return res.json();
}

export async function enrollPersonnel(
  record: Partial<CitizenServiceRecord>,
  auth: { clearance: number; isAdmin: boolean; citizenKey?: string }
): Promise<CitizenServiceRecord> {
  const res = await fetch(`/api/dga/personnel${buildQuery(auth)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(record),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `Enlistment failed (${res.status})`);
  return data.record;
}

export async function patchPersonnel(
  payload: Record<string, unknown>,
  auth: { clearance: number; isAdmin: boolean; citizenKey?: string }
): Promise<CitizenServiceRecord> {
  const res = await fetch(`/api/dga/personnel${buildQuery(auth)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `Service record update failed (${res.status})`);
  return data.record;
}

export async function createDutyAssignment(
  assignment: Partial<DutyAssignmentRecord>,
  auth: { clearance: number; isAdmin: boolean; citizenKey?: string }
): Promise<DutyAssignmentRecord> {
  const res = await fetch(`/api/dga/assignments${buildQuery(auth)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(assignment),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `Failed to create duty order (${res.status})`);
  return data.assignment;
}

export async function advanceDutyAssignment(
  payload: {
    id: string;
    action: 'start' | 'submit' | 'approve' | 'request_revision';
    reportText?: string;
    supervisorNotes?: string;
    meritAwarded?: number;
  },
  auth: { clearance: number; isAdmin: boolean; citizenKey?: string }
): Promise<DutyAssignmentRecord> {
  const res = await fetch(`/api/dga/assignments${buildQuery(auth)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `Failed to advance duty order (${res.status})`);
  return data.assignment;
}

export async function fetchGovernmentDirectives(): Promise<GovernmentDirectiveRecord[]> {
  const res = await fetch('/api/dga/directives');
  if (!res.ok) throw new Error(`Failed to fetch directives (${res.status})`);
  const data = await res.json();
  return data.directives ?? [];
}

export async function saveGovernmentDirective(
  directive: Partial<GovernmentDirectiveRecord>,
  auth?: { citizenKey?: string }
): Promise<GovernmentDirectiveRecord> {
  const res = await fetch(`/api/dga/directives${buildQuery({ citizenKey: auth?.citizenKey })}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(directive),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `Failed to save directive (${res.status})`);
  return data.directive;
}

export async function fetchRoyalLiaison(opts: {
  clearance: number;
  isAdmin: boolean;
  citizenKey?: string;
}): Promise<RoyalLiaisonResponse> {
  const res = await fetch(`/api/dga/liaison/royal${buildQuery(opts)}`);
  if (!res.ok) throw new Error(`Royal liaison directory failed (${res.status})`);
  return res.json();
}
