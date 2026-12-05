import { getDGAState, runOperationsCommand } from "./dga-store";
import type { DGAAuthorityContext } from "./dga-permissions";
import { hasRequiredClearance } from "./dga-permissions";
import { selectGroundedDialogueFacts } from "./dialogue-selection";
import {
  dialogueContext,
  localFactSelection,
  type KnowledgeFact,
} from "./response-operations";

/** Cloud AI chooses known facts; canonical text is rendered locally so it cannot invent evidence. */
export async function selectKnownFacts(
  scope: string,
  name: string,
  facts: KnowledgeFact[],
  question: string,
  memory: unknown,
  connected = true,
): Promise<{ factIds: string[]; source: string }> {
  const parts = scope.split(':');
  const result = await selectGroundedDialogueFacts({
    worldScope: 'dga-operations',
    targetId: parts[0] || scope,
    characterId: parts[1] || name,
    characterName: name,
    question,
    facts,
    memory: Array.isArray(memory) ? memory : [],
    knowledgeSignature: facts.map((f) => f.id).sort().join('|'),
    connected,
  });
  if (result.factIds.length > 0) {
    return { factIds: result.factIds, source: result.source };
  }
  return {
    factIds: localFactMatchFallback(facts, question),
    source: result.source || "Local record engine",
  };
}

function localFactMatchFallback(facts: KnowledgeFact[], question: string): string[] {
  return localFactSelection(facts, question);
}
export async function askCaseCharacter(
  caseId: string,
  personId: string,
  question: string,
  presentedRecordIds: string[],
  authority: DGAAuthorityContext,
  connected = true,
): Promise<string> {
  if (!authority.allowedWorkspaces.includes("operations"))
    throw new Error("Agency credentials are required.");
  const docket = getDGAState().cases.find((c) => c.id === caseId);
  if (
    !docket ||
    !hasRequiredClearance(
      { clearanceLevel: authority.clearanceLevel },
      docket.classification,
    )
  )
    throw new Error(
      "Your clearance does not permit access to this conversation.",
    );
  const context = dialogueContext(
    getDGAState(),
    caseId,
    personId,
    presentedRecordIds,
  );
  const result = await selectKnownFacts(
    `${caseId}:${personId}`,
    context.name,
    context.facts,
    question,
    context.memory,
    connected,
  );
  return runOperationsCommand(
    {
      type: "character-turn",
      caseId,
      personId,
      question,
      presentedRecordIds,
      factIds: result.factIds,
      source: result.source,
      contextSignature: context.signature,
    },
    authority,
  );
}
export async function askEmergencyCaller(
  callId: string,
  question: string,
  authority: DGAAuthorityContext,
  connected = true,
): Promise<string> {
  if (!authority.allowedWorkspaces.includes("operations"))
    throw new Error("Agency credentials are required.");
  const call = getDGAState().operations?.calls.find((c) => c.id === callId);
  if (!call || call.status !== "connected")
    throw new Error("Connect the call first.");
  const incident = getDGAState().operations?.incidents.find(
    (i) => i.id === call.incidentId,
  );
  const docket = getDGAState().cases.find((c) => c.id === incident?.caseId);
  if (
    docket &&
    !hasRequiredClearance(
      { clearanceLevel: authority.clearanceLevel },
      docket.classification,
    )
  )
    throw new Error("Your clearance does not permit access to this call.");
  const facts = callerFacts(call);
  const result = await selectKnownFacts(
    `call:${callId}`,
    call.caller,
    facts,
    question,
    call.transcript.slice(-12),
    connected,
  );
  return runOperationsCommand(
    {
      type: "call-message",
      id: callId,
      text: question,
      selectedFacts: result.factIds,
      contextSignature: JSON.stringify(call),
      source: result.source,
    },
    authority,
  );
}
export function callerFacts(call: {
  caller: string;
  number: string;
  description: string;
  location: string;
  priority: string;
}): KnowledgeFact[] {
  return [
    { id: "location", text: `The location is ${call.location}.` },
    { id: "name", text: `You can call me ${call.caller}.` },
    {
      id: "number",
      text: call.number
        ? `My callback number is ${call.number}.`
        : "I cannot provide a callback number.",
    },
    { id: "description", text: call.description },
    { id: "priority", text: `The reported priority is ${call.priority}.` },
  ];
}
