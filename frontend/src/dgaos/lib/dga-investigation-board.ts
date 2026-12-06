import type { DGACase } from './dga-types';

export type BoardNodeKind =
  | 'case'
  | 'person'
  | 'evidence'
  | 'document'
  | 'trace'
  | 'interview'
  | 'hypothesis_note';

export interface BoardNodeRecord {
  id: string;
  kind: BoardNodeKind;
  title: string;
  subtitle: string;
  badge: string;
  canonicalRefId?: string;
}

export interface DocumentedEdgeRecord {
  id: string;
  source: string;
  target: string;
  label: string;
  basis: string;
}

export interface HypothesisEdgeRecord {
  id: string;
  source: string;
  target: string;
  label: string;
  notes: string;
  createdAt: string;
}

export interface HypothesisNoteNode {
  id: string;
  title: string;
  body: string;
  createdAt: string;
}

export interface CaseBoardState {
  positions: Record<string, { x: number; y: number }>;
  hypotheses: HypothesisEdgeRecord[];
  notes: HypothesisNoteNode[];
}

export interface BoardStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const INVESTIGATION_BOARD_STORAGE_KEY = 'dgaos.investigation.boards.v1';

export interface CanonicalBoardGraph {
  nodes: BoardNodeRecord[];
  documentedEdges: DocumentedEdgeRecord[];
}

/**
 * Derives an immutable read-only graph of established case nodes and documented connections.
 * Never mutates the source docket or interviews.
 */
export function deriveCanonicalBoardGraph(
  docket: DGACase,
  interviews: Array<{
    id: string;
    caseId?: string;
    personId: string;
    supportingRecordIds: string[];
    recordedAt: string;
  }> = []
): CanonicalBoardGraph {
  const nodes: BoardNodeRecord[] = [];
  const documentedEdges: DocumentedEdgeRecord[] = [];
  const edgeIds = new Set<string>();

  const pushEdge = (edge: DocumentedEdgeRecord) => {
    if (edge.source === edge.target || edgeIds.has(edge.id)) return;
    edgeIds.add(edge.id);
    documentedEdges.push(edge);
  };

  const caseNodeId = `case:${docket.id}`;
  nodes.push({
    id: caseNodeId,
    kind: 'case',
    title: docket.title,
    subtitle: `${docket.id} · ${docket.status}`,
    badge: docket.priority,
    canonicalRefId: docket.id,
  });

  const personNodeByName = new Map<string, string>();
  const personNodeById = new Map<string, string>();

  for (const p of docket.people || []) {
    const nodeId = `person:${p.personId}`;
    personNodeByName.set(p.name.trim().toLowerCase(), nodeId);
    personNodeById.set(p.personId, nodeId);
    nodes.push({
      id: nodeId,
      kind: 'person',
      title: p.name,
      subtitle: p.affiliation || 'Case Subject',
      badge: p.role,
      canonicalRefId: p.personId,
    });
    pushEdge({
      id: `doc-edge:${nodeId}->${caseNodeId}`,
      source: nodeId,
      target: caseNodeId,
      label: p.role,
      basis: 'Case-local person registry',
    });
  }

  const recordNodeByCanonicalId = new Map<string, string>();

  for (const ev of docket.evidence || []) {
    const nodeId = `evidence:${ev.id}`;
    recordNodeByCanonicalId.set(ev.id, nodeId);
    nodes.push({
      id: nodeId,
      kind: 'evidence',
      title: ev.title,
      subtitle: `${ev.category} · ${ev.custodyStatus}`,
      badge: ev.id,
      canonicalRefId: ev.id,
    });
    if (ev.linkedSuspectName) {
      const targetPerson = personNodeByName.get(ev.linkedSuspectName.trim().toLowerCase());
      if (targetPerson) {
        pushEdge({
          id: `doc-edge:${nodeId}->${targetPerson}`,
          source: nodeId,
          target: targetPerson,
          label: 'Linked Exhibit',
          basis: `Custody attribution (${ev.id})`,
        });
      }
    }
  }

  for (const doc of docket.documents || []) {
    const nodeId = `doc:${doc.id}`;
    recordNodeByCanonicalId.set(doc.id, nodeId);
    nodes.push({
      id: nodeId,
      kind: 'document',
      title: doc.title,
      subtitle: `${doc.sourceSystem || doc.classification} · ${doc.author}`,
      badge: doc.id,
      canonicalRefId: doc.id,
    });
  }

  for (const req of docket.forensicRequests || []) {
    const nodeId = `trace:${req.id}`;
    nodes.push({
      id: nodeId,
      kind: 'trace',
      title: `TRACE · ${(req.targetModules || []).join(', ') || 'Forensics'}`,
      subtitle: `${req.id} · ${req.status}`,
      badge: req.linkedTraceCaseId || req.status,
      canonicalRefId: req.id,
    });
    for (const evId of req.evidenceIds || []) {
      const targetEv = recordNodeByCanonicalId.get(evId);
      if (targetEv) {
        pushEdge({
          id: `doc-edge:${nodeId}->${targetEv}`,
          source: nodeId,
          target: targetEv,
          label: 'TRACE Examination',
          basis: `Forensic request ${req.id}`,
        });
      }
    }
  }

  const caseInterviews = interviews.filter((i) => !i.caseId || i.caseId === docket.id);
  for (const iv of caseInterviews) {
    const nodeId = `interview:${iv.id}`;
    const subjectNode = personNodeById.get(iv.personId);
    nodes.push({
      id: nodeId,
      kind: 'interview',
      title: `Statement ${iv.id}`,
      subtitle: iv.recordedAt,
      badge: 'Interview',
      canonicalRefId: iv.id,
    });
    if (subjectNode) {
      pushEdge({
        id: `doc-edge:${nodeId}->${subjectNode}`,
        source: nodeId,
        target: subjectNode,
        label: 'Statement by Subject',
        basis: `Recorded interview ${iv.id}`,
      });
    }
    for (const refId of iv.supportingRecordIds || []) {
      const targetRec = recordNodeByCanonicalId.get(refId);
      if (targetRec) {
        pushEdge({
          id: `doc-edge:${nodeId}->${targetRec}`,
          source: nodeId,
          target: targetRec,
          label: 'Cited Source',
          basis: `Interview ${iv.id} citation`,
        });
      }
    }
  }

  return { nodes, documentedEdges };
}

export function createEmptyBoardState(): CaseBoardState {
  return {
    positions: {},
    hypotheses: [],
    notes: [],
  };
}

export function sanitizeBoardState(
  raw: Partial<CaseBoardState> | null | undefined,
  validCanonicalNodeIds: Set<string> | string[]
): CaseBoardState {
  const canonicalSet =
    validCanonicalNodeIds instanceof Set
      ? validCanonicalNodeIds
      : new Set(validCanonicalNodeIds);

  const notes: HypothesisNoteNode[] = [];
  const seenNoteIds = new Set<string>();
  for (const n of raw?.notes || []) {
    if (!n || typeof n.id !== 'string' || !n.id.trim() || seenNoteIds.has(n.id)) continue;
    const title = typeof n.title === 'string' ? n.title.trim().slice(0, 80) : '';
    const body = typeof n.body === 'string' ? n.body.trim().slice(0, 280) : '';
    if (!title && !body) continue;
    seenNoteIds.add(n.id);
    notes.push({
      id: n.id,
      title: title || 'Working Hypothesis',
      body,
      createdAt: typeof n.createdAt === 'string' ? n.createdAt : new Date().toISOString(),
    });
  }

  const allValidIds = new Set<string>([...canonicalSet, ...seenNoteIds]);

  const hypotheses: HypothesisEdgeRecord[] = [];
  const seenEdgeKeys = new Set<string>();
  for (const h of raw?.hypotheses || []) {
    if (!h || typeof h.source !== 'string' || typeof h.target !== 'string') continue;
    if (h.source === h.target) continue;
    if (!allValidIds.has(h.source) || !allValidIds.has(h.target)) continue;
    const pairKey = `${h.source}->${h.target}`;
    if (seenEdgeKeys.has(pairKey)) continue;
    seenEdgeKeys.add(pairKey);
    hypotheses.push({
      id: typeof h.id === 'string' && h.id.trim() ? h.id : `hyp:${pairKey}`,
      source: h.source,
      target: h.target,
      label: (typeof h.label === 'string' ? h.label.trim() : '').slice(0, 80) || 'Unverified hypothesis',
      notes: (typeof h.notes === 'string' ? h.notes.trim() : '').slice(0, 240),
      createdAt: typeof h.createdAt === 'string' ? h.createdAt : new Date().toISOString(),
    });
  }

  const positions: Record<string, { x: number; y: number }> = {};
  if (raw?.positions && typeof raw.positions === 'object') {
    for (const [nodeId, pos] of Object.entries(raw.positions)) {
      if (!allValidIds.has(nodeId)) continue;
      if (pos && Number.isFinite(pos.x) && Number.isFinite(pos.y)) {
        positions[nodeId] = { x: Math.round(pos.x), y: Math.round(pos.y) };
      }
    }
  }

  return { positions, hypotheses, notes };
}

export function addHypothesisEdge(
  state: CaseBoardState,
  input: { source: string; target: string; label: string; notes?: string },
  validCanonicalNodeIds: Set<string> | string[]
): CaseBoardState {
  const validIds = new Set<string>([
    ...(validCanonicalNodeIds instanceof Set ? validCanonicalNodeIds : validCanonicalNodeIds),
    ...state.notes.map((n) => n.id),
  ]);
  if (!input.source || !input.target || input.source === input.target) return state;
  if (!validIds.has(input.source) || !validIds.has(input.target)) return state;

  const pairId = `hyp:${input.source}->${input.target}`;
  const filtered = state.hypotheses.filter(
    (h) => !(h.source === input.source && h.target === input.target)
  );
  return {
    ...state,
    hypotheses: [
      ...filtered,
      {
        id: pairId,
        source: input.source,
        target: input.target,
        label: input.label.trim().slice(0, 80) || 'Unverified hypothesis',
        notes: (input.notes || '').trim().slice(0, 240),
        createdAt: new Date().toISOString(),
      },
    ],
  };
}

export function removeHypothesisEdge(state: CaseBoardState, edgeId: string): CaseBoardState {
  return {
    ...state,
    hypotheses: state.hypotheses.filter((h) => h.id !== edgeId),
  };
}

export function addHypothesisNote(
  state: CaseBoardState,
  input: { title: string; body: string }
): CaseBoardState {
  const title = input.title.trim().slice(0, 80);
  const body = input.body.trim().slice(0, 280);
  if (!title && !body) return state;
  const id = `note:${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const note: HypothesisNoteNode = {
    id,
    title: title || 'Working Theory',
    body,
    createdAt: new Date().toISOString(),
  };
  return {
    ...state,
    notes: [...state.notes, note],
  };
}

export function removeHypothesisNote(state: CaseBoardState, noteId: string): CaseBoardState {
  const nextPositions = { ...state.positions };
  delete nextPositions[noteId];
  return {
    positions: nextPositions,
    notes: state.notes.filter((n) => n.id !== noteId),
    hypotheses: state.hypotheses.filter((h) => h.source !== noteId && h.target !== noteId),
  };
}

export function updateNodePosition(
  state: CaseBoardState,
  nodeId: string,
  position: { x: number; y: number }
): CaseBoardState {
  if (!Number.isFinite(position.x) || !Number.isFinite(position.y)) return state;
  return {
    ...state,
    positions: {
      ...state.positions,
      [nodeId]: { x: Math.round(position.x), y: Math.round(position.y) },
    },
  };
}

function resolveStorage(storage?: BoardStorageLike): BoardStorageLike | undefined {
  if (storage) return storage;
  if (typeof window !== 'undefined' && window.localStorage) return window.localStorage;
  if (typeof globalThis !== 'undefined' && (globalThis as any).localStorage) {
    return (globalThis as any).localStorage;
  }
  return undefined;
}

export function loadCaseBoardState(
  caseId: string,
  validCanonicalNodeIds: Set<string> | string[],
  storage?: BoardStorageLike
): CaseBoardState {
  const store = resolveStorage(storage);
  if (!store || !caseId) return createEmptyBoardState();
  try {
    const raw = store.getItem(INVESTIGATION_BOARD_STORAGE_KEY);
    if (!raw) return createEmptyBoardState();
    const map = JSON.parse(raw) as Record<string, Partial<CaseBoardState>>;
    return sanitizeBoardState(map?.[caseId], validCanonicalNodeIds);
  } catch {
    return createEmptyBoardState();
  }
}

export function saveCaseBoardState(
  caseId: string,
  state: CaseBoardState,
  storage?: BoardStorageLike
): boolean {
  const store = resolveStorage(storage);
  if (!store || !caseId) return false;
  try {
    const raw = store.getItem(INVESTIGATION_BOARD_STORAGE_KEY);
    const existing = raw ? (JSON.parse(raw) as Record<string, CaseBoardState>) : {};
    existing[caseId] = state;
    store.setItem(INVESTIGATION_BOARD_STORAGE_KEY, JSON.stringify(existing));
    return true;
  } catch {
    return false;
  }
}
