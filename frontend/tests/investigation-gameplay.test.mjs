import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluatePropositions,
  buildInvestigationReview,
} from '../src/dgaos/lib/investigation-review.ts';
import {
  selectGroundedDialogueFacts,
  clearDialogueSelectionCache,
} from '../src/dgaos/lib/dialogue-selection.ts';

test('evaluatePropositions handles 4 states and keeps unknown distinct from denied', () => {
  const res = evaluatePropositions([
    {
      assertionId: 'a1',
      propositionId: 'prop-door',
      label: 'Inner vault door ajar',
      polarity: 'affirm',
      statement: 'Lena saw it ajar',
      provenanceRecordId: 'f1',
      actorId: 'lena',
      recordedAt: '2026-12-05T10:00:00Z',
    },
    {
      assertionId: 'a2',
      propositionId: 'prop-door',
      label: 'Inner vault door ajar',
      polarity: 'deny',
      statement: 'Mika says latch clicked shut',
      provenanceRecordId: 'f2',
      actorId: 'mika',
      recordedAt: '2026-12-05T10:05:00Z',
    },
    {
      assertionId: 'a3',
      propositionId: 'prop-superseded',
      polarity: 'affirm',
      statement: 'Superseded rumor',
      provenanceRecordId: 'r0',
      actorId: 'x',
      recordedAt: '2026-12-05T10:00:00Z',
      supersededBy: 'a4',
    },
  ]);

  const door = res.find((p) => p.propositionId === 'prop-door');
  const sup = res.find((p) => p.propositionId === 'prop-superseded');
  assert.equal(door?.state, 'conflicted');
  assert.equal(door?.assertions.length, 2);
  assert.equal(sup?.state, 'unknown');
});

test('buildInvestigationReview separates linked, unlinked, and valid external refs', () => {
  const review = buildInvestigationReview({
    exhibits: [
      { id: 'rec-1', title: 'Telemetry Log', kind: 'terminal' },
      { id: 'rec-2', title: 'Work Order', kind: 'document' },
    ],
    findings: [
      {
        id: 'f1',
        text: 'Authorized work order.',
        supportingRecordIds: ['rec-1', 'EXT-TRACE-77', 'MISSING-99'],
      },
    ],
    assertions: [],
    externalAuthorizedIds: ['EXT-TRACE-77'],
  });

  assert.deepEqual(review.linkedRecordIds, ['rec-1']);
  assert.deepEqual(review.unlinkedRecordIds, ['rec-2']);
  assert.deepEqual(review.unresolvedExternalRefs, ['MISSING-99']);
});

test('selectGroundedDialogueFacts uses scripted intent, isolated cache, AI validation, and safe fallback', async () => {
  clearDialogueSelectionCache();
  const facts = [
    { id: 'f-loc', text: 'Vault Wing B in Orynvell Archive.', intentKeywords: ['location', 'vault'] },
    { id: 'f-door', text: 'Door was ajar at 22:15.', intentKeywords: ['door', 'ajar'] },
  ];

  // Tier 1 scripted match (>= 2 keyword hits)
  const t1 = await selectGroundedDialogueFacts({
    worldScope: 'worldA',
    targetId: 'scn-1',
    characterId: 'lena',
    characterName: 'Lena',
    question: 'What is the vault location?',
    facts,
    memory: [],
    knowledgeSignature: 'sig1',
    connected: false,
  });
  assert.equal(t1.tier, 'scripted');
  assert.deepEqual(t1.factIds, ['f-loc']);

  // Tier 2 cache hit on same world + character + knowledgeSignature
  const t2 = await selectGroundedDialogueFacts({
    worldScope: 'worldA',
    targetId: 'scn-1',
    characterId: 'lena',
    characterName: 'Lena',
    question: 'What is the vault location?',
    facts,
    memory: [],
    knowledgeSignature: 'sig1',
    connected: false,
  });
  assert.equal(t2.tier, 'cached');

  // Cache MUST isolate across different worlds
  const otherWorld = await selectGroundedDialogueFacts({
    worldScope: 'worldB',
    targetId: 'scn-1',
    characterId: 'lena',
    characterName: 'Lena',
    question: 'What is the vault location?',
    facts,
    memory: [],
    knowledgeSignature: 'sig1',
    connected: false,
  });
  assert.equal(otherWorld.tier, 'scripted');

  // Tier 3 AI rejects hallucinated fact ID and falls back safely
  const invalidAi = await selectGroundedDialogueFacts({
    worldScope: 'worldA',
    targetId: 'scn-1',
    characterId: 'lena',
    characterName: 'Lena',
    question: 'Explain the door status please',
    facts,
    memory: [],
    knowledgeSignature: 'sig1',
    connected: true,
    fetchImpl: async () =>
      new Response(JSON.stringify({ provider: 'openai', text: '{"factIds":["invented-id"]}' }), { status: 200 }),
  });
  assert.equal(invalidAi.tier, 'fallback');
  assert.deepEqual(invalidAi.factIds, ['f-door']);
});
