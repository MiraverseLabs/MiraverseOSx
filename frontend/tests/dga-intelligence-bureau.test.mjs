import assert from 'node:assert/strict';
import test from 'node:test';
import { registerHooks } from 'node:module';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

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
});

const { resolveDGAAuthority, filterAuthorizedDgaCases } = await import(
  '../src/dgaos/lib/dga-permissions.ts'
);
const {
  deriveCanonicalBoardGraph,
  createEmptyBoardState,
  addHypothesisEdge,
  removeHypothesisEdge,
  addHypothesisNote,
  removeHypothesisNote,
  sanitizeBoardState,
  loadCaseBoardState,
  saveCaseBoardState,
} = await import('../src/dgaos/lib/dga-investigation-board.ts');

function sampleDocket() {
  return {
    id: 'DGA-26-999',
    title: 'Conservatory Ledger Inquiry',
    classification: 'SECRET // NOFORN',
    status: 'Active',
    priority: 'High',
    leadSystem: 'Eyes',
    supportingSystems: ['TRACE'],
    assignedAgents: ['Agent Test'],
    summary: 'Review ledger discrepancies.',
    objectives: [],
    tasks: [],
    evidence: [
      {
        id: 'EV-1',
        title: 'Sealed Brass Vial',
        category: 'Chemical Residue',
        description: 'Recovered near conservatory bench',
        locationFound: 'Conservatory',
        dateRecovered: '2026-12-01',
        custodyStatus: 'In DGA Custody',
        linkedSuspectName: 'Mika Arden',
      },
    ],
    people: [
      {
        personId: 'CIT-10',
        name: 'Mika Arden',
        role: 'Suspect',
        affiliation: 'Meridian Logistics',
        threatLevel: 'Moderate',
        status: 'Active',
      },
      {
        personId: 'CIT-11',
        name: 'Lena Voss',
        role: 'Witness',
        affiliation: 'Archive Staff',
        threatLevel: 'None',
        status: 'Active',
      },
    ],
    organizations: [],
    locations: [],
    communications: [],
    documents: [
      {
        id: 'DOC-1',
        title: 'Gate Entry Manifest',
        sourceSystem: 'ORACLE',
        author: 'RGA',
        date: '2026-12-01',
        content: 'Entry at 21:14.',
        classification: 'CONFIDENTIAL',
      },
    ],
    forensicRequests: [
      {
        id: 'REQ-1',
        caseId: 'DGA-26-999',
        dateRequested: '2026-12-01',
        requestedBy: 'Agent Test',
        evidenceIds: ['EV-1'],
        targetModules: ['toxicology'],
        notes: 'Analyze residue',
        status: 'IN PROGRESS',
      },
    ],
    timeline: [],
    notes: [],
  };
}

test('deriveCanonicalBoardGraph builds documented nodes and edges without mutating source docket', () => {
  const docket = sampleDocket();
  const snapshot = JSON.stringify(docket);
  const interviews = [
    {
      id: 'IV-1',
      caseId: 'DGA-26-999',
      personId: 'CIT-11',
      supportingRecordIds: ['DOC-1'],
      recordedAt: '2026-12-02T10:00:00Z',
    },
  ];

  const graph = deriveCanonicalBoardGraph(docket, interviews);
  assert.equal(JSON.stringify(docket), snapshot);

  const nodeIds = new Set(graph.nodes.map((n) => n.id));
  assert.equal(nodeIds.has('case:DGA-26-999'), true);
  assert.equal(nodeIds.has('person:CIT-10'), true);
  assert.equal(nodeIds.has('person:CIT-11'), true);
  assert.equal(nodeIds.has('evidence:EV-1'), true);
  assert.equal(nodeIds.has('doc:DOC-1'), true);
  assert.equal(nodeIds.has('trace:REQ-1'), true);
  assert.equal(nodeIds.has('interview:IV-1'), true);

  assert.ok(graph.documentedEdges.some((e) => e.source === 'person:CIT-10' && e.target === 'case:DGA-26-999'));
  assert.ok(graph.documentedEdges.some((e) => e.source === 'evidence:EV-1' && e.target === 'person:CIT-10'));
  assert.ok(graph.documentedEdges.some((e) => e.source === 'trace:REQ-1' && e.target === 'evidence:EV-1'));
  assert.ok(graph.documentedEdges.some((e) => e.source === 'interview:IV-1' && e.target === 'doc:DOC-1'));
});

test('hypothesis edges and theory notes stay isolated from canonical docket and sanitize cleanly', () => {
  const docket = sampleDocket();
  const graph = deriveCanonicalBoardGraph(docket, []);
  const canonicalIds = new Set(graph.nodes.map((n) => n.id));

  let board = createEmptyBoardState();
  board = addHypothesisNote(board, { title: 'Side Entrance Theory', body: 'Unverified back-gate route' });
  assert.equal(board.notes.length, 1);
  const noteId = board.notes[0].id;

  // Add hypothesis connecting person to theory note
  board = addHypothesisEdge(
    board,
    { source: 'person:CIT-10', target: noteId, label: 'Possible courier handoff' },
    canonicalIds
  );
  assert.equal(board.hypotheses.length, 1);

  // Self-loop and nonexistent targets are rejected
  const before = board.hypotheses.length;
  board = addHypothesisEdge(board, { source: 'person:CIT-10', target: 'person:CIT-10', label: 'Invalid' }, canonicalIds);
  board = addHypothesisEdge(board, { source: 'person:CIT-10', target: 'evidence:MISSING', label: 'Invalid' }, canonicalIds);
  assert.equal(board.hypotheses.length, before);

  // Removing note removes incident hypothesis edges cleanly
  board = removeHypothesisNote(board, noteId);
  assert.equal(board.notes.length, 0);
  assert.equal(board.hypotheses.length, 0);

  // Sanitize drops edges pointing to unknown IDs and deduplicates pairs
  const sanitized = sanitizeBoardState(
    {
      hypotheses: [
        { id: 'h1', source: 'person:CIT-10', target: 'doc:DOC-1', label: 'A', notes: '', createdAt: '' },
        { id: 'h2', source: 'person:CIT-10', target: 'doc:DOC-1', label: 'Dup', notes: '', createdAt: '' },
        { id: 'h3', source: 'person:CIT-10', target: 'unknown:99', label: 'Orphan', notes: '', createdAt: '' },
      ],
    },
    canonicalIds
  );
  assert.equal(sanitized.hypotheses.length, 1);
  assert.equal(sanitized.hypotheses[0].label, 'A');

  const removed = removeHypothesisEdge(sanitized, 'h1');
  assert.equal(removed.hypotheses.length, 0);
});

test('board storage persists per case and recovers from corrupt JSON', () => {
  const map = new Map();
  const storage = {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, v),
  };
  const canonicalIds = new Set(['case:DGA-26-999', 'person:CIT-10', 'doc:DOC-1']);
  let board = createEmptyBoardState();
  board = addHypothesisEdge(board, { source: 'person:CIT-10', target: 'doc:DOC-1', label: 'Lead' }, canonicalIds);
  assert.equal(saveCaseBoardState('DGA-26-999', board, storage), true);

  const loaded = loadCaseBoardState('DGA-26-999', canonicalIds, storage);
  assert.equal(loaded.hypotheses.length, 1);
  assert.equal(loaded.hypotheses[0].label, 'Lead');

  storage.setItem('dgaos.investigation.boards.v1', 'not-valid-json');
  const recovered = loadCaseBoardState('DGA-26-999', canonicalIds, storage);
  assert.equal(recovered.hypotheses.length, 0);
});

test('classified archive filtering enforces clearance levels', () => {
  const cases = [
    { ...sampleDocket(), id: 'DGA-26-L3', classification: 'SECRET // NOFORN' },
    { ...sampleDocket(), id: 'DGA-26-L5', classification: 'TOP SECRET // SPECIAL ACCESS REQUIRED' },
  ];

  const l3Auth = resolveDGAAuthority({
    isLoggedIn: true,
    player: { dgaVerified: true, clearanceLevel: 3 },
    roleOverride: 'field_investigator',
  });
  const l5Auth = resolveDGAAuthority({
    isLoggedIn: true,
    player: { dgaVerified: true, clearanceLevel: 5, careers: { dga: { rankIndex: 5 } } },
  });

  const l3Cases = filterAuthorizedDgaCases(cases, l3Auth);
  const l5Cases = filterAuthorizedDgaCases(cases, l5Auth);
  assert.equal(l3Cases.some((c) => c.id === 'DGA-26-L5'), false);
  assert.equal(l5Cases.some((c) => c.id === 'DGA-26-L5'), true);
});
