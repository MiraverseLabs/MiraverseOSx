export type AssertionState = 'unknown' | 'affirmed' | 'denied' | 'conflicted';

export interface StructuredAssertionInput {
  assertionId: string;
  propositionId: string;
  label?: string;
  polarity: 'affirm' | 'deny' | string;
  statement: string;
  provenanceRecordId: string;
  actorId: string;
  recordedAt: string;
  supersededBy?: string | null;
}

export interface EvaluatedProposition {
  propositionId: string;
  label: string;
  state: AssertionState;
  affirmCount: number;
  denyCount: number;
  assertions: StructuredAssertionInput[];
}

export interface InvestigationReviewFinding {
  id: string;
  text: string;
  supportingRecordIds: string[];
  createdAt?: string;
}

export interface InvestigationReviewSummary {
  linkedRecordIds: string[];
  unlinkedRecordIds: string[];
  unresolvedExternalRefs: string[];
  unreferencedExhibits: Array<{ id: string; title: string; kind: string }>;
  propositions: EvaluatedProposition[];
  conflictCount: number;
  unknownCount: number;
  chronologicalActivity: Array<{ id: string; timestamp: string; label: string; detail: string }>;
}

/**
 * Pure four-state assertion evaluator.
 * Unknown NEVER equals Denied, and active opposing assertions evaluate to Conflicted
 * while preserving every contradictory record in history.
 */
export function evaluatePropositions(assertions: StructuredAssertionInput[]): EvaluatedProposition[] {
  const byProp = new Map<string, StructuredAssertionInput[]>();
  for (const a of assertions) {
    const list = byProp.get(a.propositionId) ?? [];
    list.push(a);
    byProp.set(a.propositionId, list);
  }

  const results: EvaluatedProposition[] = [];
  for (const [propositionId, list] of byProp.entries()) {
    const active = list.filter((a) => !a.supersededBy);
    const affirmCount = active.filter((a) => a.polarity.toLowerCase() === 'affirm').length;
    const denyCount = active.filter((a) => a.polarity.toLowerCase() === 'deny').length;
    let state: AssertionState = 'unknown';
    if (affirmCount > 0 && denyCount === 0) state = 'affirmed';
    else if (denyCount > 0 && affirmCount === 0) state = 'denied';
    else if (affirmCount > 0 && denyCount > 0) state = 'conflicted';

    results.push({
      propositionId,
      label: list.find((a) => a.label)?.label || propositionId,
      state,
      affirmCount,
      denyCount,
      assertions: [...list].sort((a, b) => a.recordedAt.localeCompare(b.recordedAt)),
    });
  }
  return results;
}

/**
 * Computes evidence-and-findings review metrics for a case docket without claiming
 * external authorized references are fabricated simply because they live outside the local docket.
 */
export function buildInvestigationReview(opts: {
  exhibits: Array<{ id: string; title: string; kind: string }>;
  findings: InvestigationReviewFinding[];
  assertions: StructuredAssertionInput[];
  timeline?: Array<{ id: string; timestamp: string; label: string; detail: string }>;
  externalAuthorizedIds?: string[];
}): InvestigationReviewSummary {
  const localIds = new Set(opts.exhibits.map((e) => e.id));
  const externalSet = new Set(opts.externalAuthorizedIds ?? []);
  const linkedSet = new Set<string>();
  const unresolvedSet = new Set<string>();

  for (const f of opts.findings) {
    for (const rid of f.supportingRecordIds) {
      if (localIds.has(rid)) {
        linkedSet.add(rid);
      } else if (!externalSet.has(rid)) {
        unresolvedSet.add(rid);
      }
    }
  }

  const linkedRecordIds = [...linkedSet];
  const unlinkedRecordIds = opts.exhibits.filter((e) => !linkedSet.has(e.id)).map((e) => e.id);
  const unreferencedExhibits = opts.exhibits.filter((e) => !linkedSet.has(e.id));
  const propositions = evaluatePropositions(opts.assertions);

  return {
    linkedRecordIds,
    unlinkedRecordIds,
    unresolvedExternalRefs: [...unresolvedSet],
    unreferencedExhibits,
    propositions,
    conflictCount: propositions.filter((p) => p.state === 'conflicted').length,
    unknownCount: propositions.filter((p) => p.state === 'unknown').length,
    chronologicalActivity: [...(opts.timeline ?? [])].sort((a, b) =>
      a.timestamp.localeCompare(b.timestamp)
    ),
  };
}
