using System;
using System.Collections.Generic;

namespace MiraverseOSx.LivingWorld.Dga.Scenario;

public sealed class ScenarioCatalogRoot
{
    public int SchemaVersion { get; set; } = 1;
    public List<ScenarioPackage> Packages { get; set; } = new();
}

public sealed class ScenarioPackage
{
    public string PackageId { get; set; } = string.Empty;
    public int Version { get; set; } = 1;
    public string Title { get; set; } = string.Empty;
    public string Category { get; set; } = string.Empty;
    public List<string> Tags { get; set; } = new();
    public string OriginatingDivision { get; set; } = "Shield";
    public string OriginatingSubunit { get; set; } = "RRB";
    public string SupportingSubunit { get; set; } = string.Empty;
    public int MinClearance { get; set; } = 2;
    public string Classification { get; set; } = "CONFIDENTIAL";
    public string Location { get; set; } = string.Empty;
    public string Realm { get; set; } = "Orynvell";
    public string IncidentClockLabel { get; set; } = string.Empty;
    public ScenarioInitialReport InitialReport { get; set; } = new();
    public ScenarioPrivateTruth PrivateTruth { get; set; } = new();
    public List<ScenarioPropositionDef> Propositions { get; set; } = new();
    public List<ScenarioActorDef> Actors { get; set; } = new();
    public List<ScenarioRecordDef> Records { get; set; } = new();
    public ScenarioOutcomeCriteria OutcomeCriteria { get; set; } = new();
}

public sealed class ScenarioInitialReport
{
    public string ReportingParty { get; set; } = string.Empty;
    public string CallerNumber { get; set; } = string.Empty;
    public string Priority { get; set; } = "Priority";
    public string Summary { get; set; } = string.Empty;
    public List<string> InitialObservations { get; set; } = new();
}

/// <summary>
/// Server-only canonical ground truth. Never serialized into player-safe projections.
/// </summary>
public sealed class ScenarioPrivateTruth
{
    public string CanonicalSummary { get; set; } = string.Empty;
    public List<string> CausalChronology { get; set; } = new();
    public string ExpectedOutcomeCode { get; set; } = string.Empty;
    public Dictionary<string, string> AnswerPropositions { get; set; } = new();
}

public sealed class ScenarioPropositionDef
{
    public string PropositionId { get; set; } = string.Empty;
    public string Subject { get; set; } = string.Empty;
    public string Relation { get; set; } = string.Empty;
    public string Obj { get; set; } = string.Empty;
    public string Label { get; set; } = string.Empty;
}

public sealed class ScenarioFactDef
{
    public string Id { get; set; } = string.Empty;
    public string Text { get; set; } = string.Empty;
    public List<string> IntentKeywords { get; set; } = new();
    public string UnlockCondition { get; set; } = "always";
    public string? AssertsPropositionId { get; set; }
    public string? AssertsPolarity { get; set; }
}

public sealed class ScenarioActorDef
{
    public string ActorId { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string Role { get; set; } = string.Empty;
    public string InitialDemeanor { get; set; } = string.Empty;
    public List<ScenarioFactDef> KnownFacts { get; set; } = new();
}

public sealed class ScenarioRecordDef
{
    public string RecordId { get; set; } = string.Empty;
    public string Title { get; set; } = string.Empty;
    public string Kind { get; set; } = "document";
    public string Provenance { get; set; } = string.Empty;
    public string UnlockCondition { get; set; } = "always";
    public string Summary { get; set; } = string.Empty;
    public string MediaType { get; set; } = "document";
    public string SimulatedContent { get; set; } = string.Empty;
    public string? AssertsPropositionId { get; set; }
    public string? AssertsPolarity { get; set; }
}

public sealed class ScenarioOutcomeCriteria
{
    public List<string> RequiredDiscoveredRecords { get; set; } = new();
    public List<string> AcceptedOutcomeCodes { get; set; } = new();
    public string SummaryGuidance { get; set; } = string.Empty;
}

// =========================================================================
// Runtime Persistent State Models & Player-Safe Projections
// =========================================================================

public sealed class DispatchUnitState
{
    public string UnitId { get; set; } = string.Empty;
    public string Callsign { get; set; } = string.Empty;
    public string Agency { get; set; } = "Police";
    public string Division { get; set; } = "Shield/RRB";
    public bool OnDuty { get; set; } = true;
    public bool Available { get; set; } = true;
    public string Status { get; set; } = "available"; // available | assigned | en_route | on_scene | cleared | off_duty
    public string? AssignedIncidentId { get; set; }
    public string SceneReport { get; set; } = string.Empty;
}

public sealed class ScenarioAssertionRecord
{
    public string AssertionId { get; set; } = string.Empty;
    public string InstanceId { get; set; } = string.Empty;
    public string PropositionId { get; set; } = string.Empty;
    public string Subject { get; set; } = string.Empty;
    public string Relation { get; set; } = string.Empty;
    public string Obj { get; set; } = string.Empty;
    public string Polarity { get; set; } = "affirm"; // affirm | deny
    public string Statement { get; set; } = string.Empty;
    public string ProvenanceRecordId { get; set; } = string.Empty;
    public string ActorId { get; set; } = string.Empty;
    public string SourceKind { get; set; } = "record"; // witness | record | investigator
    public string RecordedAt { get; set; } = string.Empty;
    public string? SupersededBy { get; set; }
}

public sealed class PropositionEvaluationDto
{
    public string PropositionId { get; set; } = string.Empty;
    public string Label { get; set; } = string.Empty;
    public string Subject { get; set; } = string.Empty;
    public string Relation { get; set; } = string.Empty;
    public string Obj { get; set; } = string.Empty;
    public string State { get; set; } = "unknown"; // unknown | affirmed | denied | conflicted
    public int AffirmCount { get; set; }
    public int DenyCount { get; set; }
    public List<ScenarioAssertionRecord> Assertions { get; set; } = new();
}

public sealed class ScenarioTurnRecord
{
    public string TurnId { get; set; } = string.Empty;
    public string InstanceId { get; set; } = string.Empty;
    public string Channel { get; set; } = "call"; // call | interview
    public string ActorId { get; set; } = string.Empty;
    public string ActorName { get; set; } = string.Empty;
    public string Question { get; set; } = string.Empty;
    public string Reply { get; set; } = string.Empty;
    public List<string> DisclosedFactIds { get; set; } = new();
    public string SourceTier { get; set; } = "scripted"; // scripted | cached | ai | fallback
    public string RecordedAt { get; set; } = string.Empty;
}

public sealed class ScenarioEventRecord
{
    public string EventId { get; set; } = string.Empty;
    public string InstanceId { get; set; } = string.Empty;
    public string EventType { get; set; } = string.Empty;
    public string Actor { get; set; } = string.Empty;
    public string Detail { get; set; } = string.Empty;
    public string WorldClockLabel { get; set; } = string.Empty;
    public string Timestamp { get; set; } = string.Empty;
}

public sealed class ShiftEvaluationSummary
{
    public string ShiftId { get; set; } = string.Empty;
    public string InstanceId { get; set; } = string.Empty;
    public string OperatorKey { get; set; } = string.Empty;
    public string OutcomeCode { get; set; } = string.Empty;
    public string DispositionStatus { get; set; } = string.Empty;
    public int EvidenceAttachedCount { get; set; }
    public int ConflictsDocumented { get; set; }
    public int MeritAwarded { get; set; }
    public string Feedback { get; set; } = string.Empty;
    public string RecordedAt { get; set; } = string.Empty;
}

public sealed class ScenarioPlayerRecordDto
{
    public string RecordId { get; set; } = string.Empty;
    public string Title { get; set; } = string.Empty;
    public string Kind { get; set; } = string.Empty;
    public string Provenance { get; set; } = string.Empty;
    public string Summary { get; set; } = string.Empty;
    public string MediaType { get; set; } = string.Empty;
    public string SimulatedContent { get; set; } = string.Empty;
    public string CollectedAt { get; set; } = string.Empty;
}

public sealed class ScenarioPlayerActorDto
{
    public string ActorId { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string Role { get; set; } = string.Empty;
    public string Demeanor { get; set; } = string.Empty;
    public List<string> DisclosedStatements { get; set; } = new();
}

/// <summary>
/// Strictly redacted player-facing projection. Contains ZERO PrivateTruth,
/// ZERO undiscovered records, and ZERO unrevealed actor facts.
/// </summary>
public sealed class ScenarioPlayerProjection
{
    public string InstanceId { get; set; } = string.Empty;
    public string PackageId { get; set; } = string.Empty;
    public int PackageVersion { get; set; }
    public int Revision { get; set; }
    public int Seed { get; set; }
    public string Title { get; set; } = string.Empty;
    public string Category { get; set; } = string.Empty;
    public string Division { get; set; } = string.Empty;
    public string Subunit { get; set; } = string.Empty;
    public string Classification { get; set; } = string.Empty;
    public int MinClearance { get; set; }
    public string Location { get; set; } = string.Empty;
    public string Realm { get; set; } = string.Empty;
    public string IncidentClockLabel { get; set; } = string.Empty;
    public string LifecycleStage { get; set; } = "queued_incident";
    public string? LinkedCaseId { get; set; }
    public string CallStatus { get; set; } = "incoming";
    public bool IncidentLogged { get; set; }
    public bool TraceRequested { get; set; }
    public bool TraceCompleted { get; set; }
    public string? SubmittedOutcomeCode { get; set; }
    public string? SubmittedReportSummary { get; set; }
    public string ReviewStatus { get; set; } = "open"; // open | accepted | returned_for_revision | npc_resolved
    public ScenarioInitialReport InitialReport { get; set; } = new();
    public List<DispatchUnitState> Units { get; set; } = new();
    public List<ScenarioPlayerActorDto> Actors { get; set; } = new();
    public List<ScenarioPlayerRecordDto> DiscoveredRecords { get; set; } = new();
    public List<string> AvailableRecordIdsToCollect { get; set; } = new();
    public List<PropositionEvaluationDto> Propositions { get; set; } = new();
    public List<ScenarioTurnRecord> ConversationTurns { get; set; } = new();
    public List<ScenarioEventRecord> TimelineEvents { get; set; } = new();
    public ShiftEvaluationSummary? LatestShiftSummary { get; set; }
}

public sealed class ScenarioCommandRequest
{
    public string CommandId { get; set; } = string.Empty;
    public string CommandType { get; set; } = string.Empty;
    public string? InstanceId { get; set; }
    public string? PackageId { get; set; }
    public int? ExpectedRevision { get; set; }
    public int ClearanceLevel { get; set; } = 2;
    public bool IsAdmin { get; set; }
    public string ActorKey { get; set; } = "citizen_active";
    public string? Question { get; set; }
    public string? TargetActorId { get; set; }
    public string? UnitId { get; set; }
    public string? NextUnitStatus { get; set; }
    public string? RecordId { get; set; }
    public string? TargetCaseId { get; set; }
    public List<string>? PresentedRecordIds { get; set; }
    public List<string>? SupportingRecordIds { get; set; }
    public string? OutcomeCode { get; set; }
    public string? ReportSummary { get; set; }
    public string? PropositionId { get; set; }
    public string? Polarity { get; set; }
    public string? AssertionStatement { get; set; }
    public string? SupersedeAssertionId { get; set; }
}

public sealed class ScenarioCommandResult
{
    public bool Ok { get; set; }
    public bool IdempotentReplay { get; set; }
    public string Error { get; set; } = string.Empty;
    public ScenarioPlayerProjection? Projection { get; set; }
}
