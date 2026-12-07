import type { DGAState, Classification } from "./dga-types";
import {
  hasRequiredClearance,
  type DGAAuthorityContext,
} from "./dga-permissions";
import { normalizeCaseStatus } from "../data/seed/cases";

export interface AgencyRecord {
  id: string;
  caseId?: string;
  kind: string;
  title: string;
  content: string;
  classification: Classification;
  source: string;
  date?: string;
}
export interface AgencyWorkSnapshot {
  candidates?: Array<{
    citizenKey: string;
    name: string;
    homeRealm: string;
    division: string;
    subunit: string;
    title: string;
    specialty: string;
    source: string;
  }>;
  authorization: {
    citizenKey: string;
    clearanceLevel: number;
    isAdmin: boolean;
  };
  library: Array<{
    id: string;
    kind: string;
    title: string;
    content: string;
    source: string;
    minClearance: number;
  }>;
  events: AgencyWorkSnapshot["library"];
  assignments: import("./dga-institutional-client").DutyAssignmentRecord[];
  links: Array<{
    assignmentId: string;
    sourceId: string;
    sourceKind: string;
    caseId: string;
    citizenKey: string;
    autonomous: boolean;
    dueMinute: number;
  }>;
  personnel: Array<{
    record: import("./dga-institutional-client").CitizenServiceRecord;
    activity?: string;
    energy?: number;
    realm: string;
    isLivingCitizen: boolean;
    available: boolean;
  }>;
  worldMinute?: number;
  runId?: string;
  supervisor: boolean;
}
export interface ProfessionalWork {
  native?: AgencyWorkSnapshot;
  retrievals: Array<{
    id: string;
    recordId: string;
    title: string;
    caseId?: string;
    actor: string;
    timestamp: string;
  }>;
  handovers: Array<{
    id: string;
    notes: string;
    actor: string;
    timestamp: string;
    caseIds: string[];
    pendingRequests: number;
    classification?: Classification;
    session?: DGAState["session"];
  }>;
}
export function professionalWorkOf(state: DGAState): ProfessionalWork {
  return state.professionalWork || { retrievals: [], handovers: [] };
}
export function classificationFor(level: number): Classification {
  return level >= 5
    ? "TOP SECRET // SPECIAL ACCESS REQUIRED"
    : level >= 4
      ? "TOP SECRET // NOFORN"
      : level >= 3
        ? "SECRET // NOFORN"
        : level >= 2
          ? "CONFIDENTIAL"
          : "UNCLASSIFIED // FOUO";
}
export function authorizedAgencyState(
  state: DGAState,
  authority: DGAAuthorityContext,
): DGAState {
  const permitted = (c: Classification) =>
    authority.isAuthorizedAgent && hasRequiredClearance(authority, c);
  const cases = state.cases.filter((c) => permitted(c.classification));
  const ids = new Set(cases.map((c) => c.id));
  const work = professionalWorkOf(state);
  const native = work.native;
  const assignments = native?.assignments.filter((a) =>
    permitted(classificationFor(a.minClearance)),
  );
  return {
    ...state,
    cases,
    communications: state.communications.filter(
      (m) =>
        (!m.caseId || ids.has(m.caseId)) &&
        permitted(m.classification as Classification),
    ),
    professionalWork: {
      ...work,
      retrievals: work.retrievals.filter((r) => !r.caseId || ids.has(r.caseId)),
      handovers: work.handovers.filter((h) =>
        permitted(h.classification || "TOP SECRET // SPECIAL ACCESS REQUIRED"),
      ),
      native: native
        ? {
            ...native,
            library: native.library.filter((r) =>
              permitted(classificationFor(r.minClearance)),
            ),
            events: native.events.filter((r) =>
              permitted(classificationFor(r.minClearance)),
            ),
            personnel: native.personnel.filter((p) =>
              permitted(classificationFor(p.record.clearanceLevel)),
            ),
            assignments: assignments || [],
            candidates: authority.canManageAgencyWorld ? native.candidates : [],
            links: native.links.filter((l) =>
              assignments?.some((a) => a.id === l.assignmentId),
            ),
          }
        : undefined,
    },
  };
}
export function agencyRecords(
  state: DGAState,
  authority: DGAAuthorityContext,
): AgencyRecord[] {
  if (!authority.isAuthorizedAgent) return [];
  const output: AgencyRecord[] = [];
  for (const c of state.cases) {
    if (!hasRequiredClearance(authority, c.classification)) continue;
    output.push({
      id: `case:${c.id}`,
      caseId: c.id,
      kind: "case",
      title: c.title,
      content: c.summary,
      classification: c.classification,
      source: c.leadSystem,
      date: c.updatedAt,
    });
    for (const d of c.documents || [])
      if (hasRequiredClearance(authority, d.classification))
        output.push({
          id: `document:${c.id}:${d.id}`,
          caseId: c.id,
          kind: "document",
          title: d.title,
          content: d.content,
          classification: d.classification,
          source: `${d.sourceSystem || c.leadSystem} · ${d.id}`,
          date: d.date,
        });
    for (const e of c.evidence || [])
      output.push({
        id: `evidence:${c.id}:${e.id}`,
        caseId: c.id,
        kind: "evidence",
        title: e.title,
        content: e.description,
        classification: c.classification,
        source: e.id,
        date: e.dateRecovered,
      });
    for (const f of c.findings || [])
      output.push({
        id: `finding:${c.id}:${f.id}`,
        caseId: c.id,
        kind: "finding",
        title: f.kind,
        content: f.statement,
        classification: c.classification,
        source: f.id,
        date: f.recordedAt,
      });
    for (const t of c.tasks || [])
      output.push({
        id: `task:${c.id}:${t.id}`,
        caseId: c.id,
        kind: "task",
        title: t.title,
        content: t.description,
        classification: c.classification,
        source: t.id,
      });
    for (const i of state.operations?.interviews.filter(
      (i) => i.caseId === c.id,
    ) || [])
      output.push({
        id: `interview:${i.id}`,
        caseId: c.id,
        kind: "interview",
        title: `Interview ${i.personId}`,
        content: i.transcript,
        classification: c.classification,
        source: i.id,
        date: i.recordedAt,
      });
  }
  for (const m of state.communications) {
    const c = state.cases.find((c) => c.id === m.caseId);
    const classification = (m.classification ||
      c?.classification ||
      "UNCLASSIFIED // FOUO") as Classification;
    if (
      hasRequiredClearance(authority, classification) &&
      (!m.caseId || (c && hasRequiredClearance(authority, c.classification)))
    )
      output.push({
        id: `message:${m.id}`,
        caseId: m.caseId,
        kind: "message",
        title: m.subject,
        content: m.body,
        classification,
        source: m.sender,
        date: m.timestamp,
      });
  }
  for (const item of professionalWorkOf(state).native?.library || [])
    if (hasRequiredClearance(authority, classificationFor(item.minClearance)))
      output.push({
        id: `library:${item.kind}:${item.id}`,
        kind: item.kind,
        title: item.title,
        content: item.content,
        classification: classificationFor(item.minClearance),
        source: `${item.source} · ${item.id}`,
      });
  for (const p of professionalWorkOf(state).native?.personnel || []) {
    const classification = classificationFor(p.record.clearanceLevel);
    if (hasRequiredClearance(authority, classification))
      output.push({
        id: `personnel:${p.record.citizenKey}`,
        kind: "personnel",
        title: p.record.displayName,
        content: `${p.record.rank} · ${p.record.division}/${p.record.subunit}\n${p.record.occupationalField}\nService status: ${p.record.status}\n${p.activity ? "Living World activity: " + p.activity : "No live population identity linked."}`,
        classification,
        source: p.record.citizenKey,
        date: p.record.updatedAt,
      });
  }
  for (const order of professionalWorkOf(state).native?.assignments || [])
    if (
      hasRequiredClearance(authority, classificationFor(order.minClearance))
    ) {
      const link = professionalWorkOf(state).native?.links.find(
        (l) => l.assignmentId === order.id,
      );
      const c = state.cases.find((c) => c.id === link?.caseId);
      if (c && !hasRequiredClearance(authority, c.classification)) continue;
      output.push({
        id: `duty:${order.id}`,
        caseId: c?.id,
        kind: "duty",
        title: order.title,
        content: `${order.briefing}\n${order.status}\n${order.reportText}\n${order.supervisorNotes}`,
        classification: classificationFor(order.minClearance),
        source: order.id,
        date: order.updatedAt,
      });
    }
  return output;
}
export function caseStatusMatches(status: string, filter: string) {
  const value = normalizeCaseStatus(status);
  return (
    filter === "ALL" ||
    (filter === "ACTIVE" && value === "ACTIVE") ||
    (filter === "REVIEW" && (value === "AVAILABLE" || value === "REFERRED")) ||
    (filter === "CLOSED" && value === "CLOSED")
  );
}
