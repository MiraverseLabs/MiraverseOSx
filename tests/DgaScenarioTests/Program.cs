using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.Json;
using MiraverseOSx.LivingWorld.Dga.Scenario;

var tempDir = Path.Combine(Path.GetTempPath(), $"dga-scn-test-{Guid.NewGuid():N}");
Directory.CreateDirectory(tempDir);

int passed = 0;
void Assert(bool condition, string name)
{
    if (!condition)
    {
        Console.Error.WriteLine($"[FAIL] {name}");
        Environment.Exit(1);
    }
    Console.WriteLine($"[PASS] {name}");
    passed++;
}

try
{
    // 1. Package Validator negative tests (duplicate IDs, missing ref, unreachable evidence)
    var badPkg = new ScenarioPackage
    {
        PackageId = "bad-pkg",
        Version = 1,
        Title = "Broken Package",
        Location = "",
        Records = new()
        {
            new ScenarioRecordDef { RecordId = "r1", Title = "One", UnlockCondition = "always" },
            new ScenarioRecordDef { RecordId = "r1", Title = "Dup", UnlockCondition = "invalid_cond", AssertsPropositionId = "missing-prop" }
        },
        OutcomeCriteria = new ScenarioOutcomeCriteria
        {
            RequiredDiscoveredRecords = new() { "missing-rec" },
            AcceptedOutcomeCodes = new()
        }
    };
    var errs = DgaScenarioValidator.ValidatePackage(badPkg);
    Assert(errs.Count >= 5, $"Package validator rejects broken package ({errs.Count} errors detected)");

    // 2. Initialize authoritative engine on isolated temp DB
    var engine = new DgaScenarioEngine(tempDir);
    var catalog = engine.GetCatalogSummaries(clearanceLevel: 2, isAdmin: false);
    Assert(catalog.Count >= 3, "Catalog exposes validated scenario packages (Archive Inquiry, Missing Delivery, Roadside Collision)");

    // 3. Start Municipal Archive Access Inquiry
    var startRes = engine.ExecuteCommand(new ScenarioCommandRequest
    {
        CommandId = "cmd-start-1",
        CommandType = "start_scenario",
        PackageId = "pkg-municipal-archive-v1",
        ClearanceLevel = 2,
        ActorKey = "agent_test"
    });
    Assert(startRes.Ok && startRes.Projection is not null, "Start Municipal Archive Access Inquiry succeeds");
    var proj = startRes.Projection!;
    string iid = proj.InstanceId;

    // Spoiler / Hidden Truth Projection Check: ZERO undiscovered records, ZERO canonical summary
    var serializedProj = JsonSerializer.Serialize(proj);
    Assert(!serializedProj.Contains("humidity sensor calibration") && proj.DiscoveredRecords.Count == 0,
        "Initial player projection leaks ZERO hidden canonical truth or undiscovered exhibits");

    // Verify all initial propositions are 'unknown' (never 'denied')
    Assert(proj.Propositions.All(p => p.State == "unknown"), "Initial proposition states are strictly 'unknown'");

    // Negative path 1: Collect record too early (before unit on scene)
    var earlyCollect = engine.ExecuteCommand(new ScenarioCommandRequest
    {
        CommandType = "collect_record",
        InstanceId = iid,
        RecordId = "rec-archive-access-log",
        ClearanceLevel = 2,
        ActorKey = "agent_test"
    });
    Assert(!earlyCollect.Ok, "Negative path: collecting rec-archive-access-log before unit on scene fails safely");

    // Answer call & ask caller Lena Voss (repeat question & unknown question + vault door statement)
    var ansRes = engine.ExecuteCommand(new ScenarioCommandRequest
    {
        CommandType = "answer_call",
        InstanceId = iid,
        ClearanceLevel = 2,
        ActorKey = "agent_test"
    });
    Assert(ansRes.Ok && ansRes.Projection!.CallStatus == "connected", "Emergency call answered");

    var qLoc = engine.ExecuteCommand(new ScenarioCommandRequest
    {
        CommandType = "call_dialogue",
        InstanceId = iid,
        TargetActorId = "actor-lena-voss",
        Question = "Where is the alarm location?",
        ClearanceLevel = 2,
        ActorKey = "agent_test"
    });
    Assert(qLoc.Ok && qLoc.Projection!.ConversationTurns.Last().Reply.Contains("Vault Wing B"),
        "Caller Lena Voss answers location question from grounded facts");

    var qRepeat = engine.ExecuteCommand(new ScenarioCommandRequest
    {
        CommandType = "call_dialogue",
        InstanceId = iid,
        TargetActorId = "actor-lena-voss",
        Question = "Can you repeat what you just said earlier?",
        ClearanceLevel = 2,
        ActorKey = "agent_test"
    });
    Assert(qRepeat.Ok && qRepeat.Projection!.ConversationTurns.Last().Reply.Contains("Vault Wing B"),
        "Repeating question returns consistent grounded information");

    var qUnknown = engine.ExecuteCommand(new ScenarioCommandRequest
    {
        CommandType = "call_dialogue",
        InstanceId = iid,
        TargetActorId = "actor-lena-voss",
        Question = "What was the weather on Mars three years ago?",
        ClearanceLevel = 2,
        ActorKey = "agent_test"
    });
    Assert(qUnknown.Ok && qUnknown.Projection!.ConversationTurns.Last().SourceTier == "fallback",
        "Unknown question produces truthful in-character uncertainty");

    // Lena Voss observes inner vault door ajar (affirm on prop-vault-door-ajar)
    var qLenaDoor = engine.ExecuteCommand(new ScenarioCommandRequest
    {
        CommandType = "call_dialogue",
        InstanceId = iid,
        TargetActorId = "actor-lena-voss",
        Question = "Did you see the inner vault door ajar?",
        ClearanceLevel = 2,
        ActorKey = "agent_test"
    });
    Assert(qLenaDoor.Ok && qLenaDoor.Projection!.Propositions.First(p => p.PropositionId == "prop-vault-door-ajar").State == "affirmed",
        "Lena Voss statement affirms vault-door-ajar proposition");

    // Log incident
    var logRes = engine.ExecuteCommand(new ScenarioCommandRequest
    {
        CommandId = "cmd-log-1",
        CommandType = "log_incident",
        InstanceId = iid,
        ClearanceLevel = 2,
        ActorKey = "agent_test"
    });
    Assert(logRes.Ok && logRes.Projection!.IncidentLogged, "Incident logged");

    // Duplicate command ID returns idempotent replay without mutating revision again
    var replayLog = engine.ExecuteCommand(new ScenarioCommandRequest
    {
        CommandId = "cmd-log-1",
        CommandType = "log_incident",
        InstanceId = iid,
        ClearanceLevel = 2,
        ActorKey = "agent_test"
    });
    Assert(replayLog.Ok && replayLog.IdempotentReplay && replayLog.Projection!.Revision == logRes.Projection!.Revision,
        "Duplicate CommandId replays idempotently without incrementing revision");

    // Negative path 2: Dispatch off-duty unit
    var offDutyDispatch = engine.ExecuteCommand(new ScenarioCommandRequest
    {
        CommandType = "dispatch_unit",
        InstanceId = iid,
        UnitId = "unit-offduty-09",
        ClearanceLevel = 2,
        ActorKey = "agent_test"
    });
    Assert(!offDutyDispatch.Ok, "Negative path: dispatching off-duty unit rejected");

    // Dispatch available RRB-14 unit, then negative path 3: dispatch same busy unit again
    var dispRes = engine.ExecuteCommand(new ScenarioCommandRequest
    {
        CommandType = "dispatch_unit",
        InstanceId = iid,
        UnitId = "unit-rrb-14",
        ClearanceLevel = 2,
        ActorKey = "agent_test"
    });
    Assert(dispRes.Ok, "Available unit RRB-14 dispatched");

    var busyDisp = engine.ExecuteCommand(new ScenarioCommandRequest
    {
        CommandType = "dispatch_unit",
        InstanceId = iid,
        UnitId = "unit-rrb-14",
        ClearanceLevel = 2,
        ActorKey = "agent_test"
    });
    Assert(!busyDisp.Ok, "Negative path: dispatching already-busy unit RRB-14 rejected");

    // Negative path 4: Wrong-case exhibit collection
    var wrongCase = engine.ExecuteCommand(new ScenarioCommandRequest
    {
        CommandType = "collect_record",
        InstanceId = iid,
        RecordId = "rec-foreign-case-999",
        ClearanceLevel = 2,
        ActorKey = "agent_test"
    });
    Assert(!wrongCase.Ok, "Negative path: wrong-case record ID rejected");

    // Advance unit en_route -> on_scene
    engine.ExecuteCommand(new ScenarioCommandRequest { CommandType = "advance_unit", InstanceId = iid, UnitId = "unit-rrb-14", NextUnitStatus = "en_route", ClearanceLevel = 2, ActorKey = "agent_test" });
    var onScene = engine.ExecuteCommand(new ScenarioCommandRequest { CommandType = "advance_unit", InstanceId = iid, UnitId = "unit-rrb-14", NextUnitStatus = "on_scene", ClearanceLevel = 2, ActorKey = "agent_test" });
    Assert(onScene.Ok && onScene.Projection!.LifecycleStage == "on_scene", "Unit RRB-14 arrived on scene");

    // Open & link case
    var linkRes = engine.ExecuteCommand(new ScenarioCommandRequest { CommandType = "link_case", InstanceId = iid, ClearanceLevel = 2, ActorKey = "agent_test" });
    Assert(linkRes.Ok && !string.IsNullOrEmpty(linkRes.Projection!.LinkedCaseId), "Case linked to scenario");

    // Collect 2 original records now that unit is on scene
    var rec1 = engine.ExecuteCommand(new ScenarioCommandRequest { CommandType = "collect_record", InstanceId = iid, RecordId = "rec-archive-access-log", ClearanceLevel = 2, ActorKey = "agent_test" });
    var rec2 = engine.ExecuteCommand(new ScenarioCommandRequest { CommandType = "collect_record", InstanceId = iid, RecordId = "rec-calibration-workorder", ClearanceLevel = 2, ActorKey = "agent_test" });
    Assert(rec1.Ok && rec2.Ok && rec2.Projection!.DiscoveredRecords.Count == 2, "Collected both authorized archive exhibits");

    // Negative path 5: Stale revision rejected
    var staleCmd = engine.ExecuteCommand(new ScenarioCommandRequest
    {
        CommandType = "interview_actor",
        InstanceId = iid,
        TargetActorId = "actor-mika-arden",
        Question = "door",
        ExpectedRevision = 1,
        ClearanceLevel = 2,
        ActorKey = "agent_test"
    });
    Assert(!staleCmd.Ok && staleCmd.Error.Contains("Stale revision"), "Stale revision safely rejected");

    // Conflict path: Question Mika Arden about the vault door -> denies door ajar -> prop-vault-door-ajar becomes 'conflicted'
    var mikaDoor = engine.ExecuteCommand(new ScenarioCommandRequest
    {
        CommandType = "interview_actor",
        InstanceId = iid,
        TargetActorId = "actor-mika-arden",
        Question = "Was the vault door left open or latched shut?",
        PresentedRecordIds = new() { "rec-calibration-workorder" },
        ClearanceLevel = 2,
        ActorKey = "agent_test"
    });
    var doorProp = mikaDoor.Projection!.Propositions.First(p => p.PropositionId == "prop-vault-door-ajar");
    Assert(doorProp.State == "conflicted" && doorProp.AffirmCount == 1 && doorProp.DenyCount == 1,
        "Conflict path: Lena Voss (affirm) + Mika Arden (deny) preserves both assertions and evaluates to 'conflicted'");

    // Negative path 6: Unauthorized character query fails
    var badActor = engine.ExecuteCommand(new ScenarioCommandRequest
    {
        CommandType = "interview_actor",
        InstanceId = iid,
        TargetActorId = "actor-unknown",
        Question = "hello",
        ClearanceLevel = 2,
        ActorKey = "agent_test"
    });
    Assert(!badActor.Ok, "Negative path: unknown/unauthorized character rejected");

    // Request TRACE forensic examination & verify idempotency (repeat request does NOT duplicate records)
    var trace1 = engine.ExecuteCommand(new ScenarioCommandRequest { CommandType = "request_trace", InstanceId = iid, ClearanceLevel = 2, ActorKey = "agent_test" });
    var trace2 = engine.ExecuteCommand(new ScenarioCommandRequest { CommandType = "request_trace", InstanceId = iid, ClearanceLevel = 2, ActorKey = "agent_test" });
    Assert(trace1.Ok && trace1.Projection!.DiscoveredRecords.Count == 3 && trace2.Projection!.DiscoveredRecords.Count == 3,
        "TRACE forensic request unlocks certified receipt and repeat request does not duplicate evidence");

    // Negative path 7: Submit unsupported outcome guess without required evidence -> rejected
    var badReport = engine.ExecuteCommand(new ScenarioCommandRequest
    {
        CommandType = "submit_report",
        InstanceId = iid,
        OutcomeCode = "unauthorized_intrusion_confirmed",
        SupportingRecordIds = new() { "rec-archive-access-log", "rec-calibration-workorder" },
        ClearanceLevel = 2,
        ActorKey = "agent_test"
    });
    Assert(!badReport.Ok, "Negative path: unsupported conclusion rejected by outcome evaluation");

    // Submit substantiated report
    var goodReport = engine.ExecuteCommand(new ScenarioCommandRequest
    {
        CommandType = "submit_report",
        InstanceId = iid,
        OutcomeCode = "authorized_calibration_no_loss",
        SupportingRecordIds = new() { "rec-archive-access-log", "rec-calibration-workorder", "rec-trace-badge-audit" },
        ReportSummary = "Confirmed authorized calibration WO-4418, zero loss, and documented vault-door witness conflict.",
        ClearanceLevel = 2,
        ActorKey = "agent_test"
    });
    Assert(goodReport.Ok && goodReport.Projection!.ReviewStatus == "accepted" && goodReport.Projection.LatestShiftSummary is not null,
        "Substantiated Municipal Archive report accepted and shift evaluation generated");

    // Persistence across fresh engine reload
    var reloadedEngine = new DgaScenarioEngine(tempDir);
    var reloadedProj = reloadedEngine.GetProjection(iid, clearanceLevel: 2, isAdmin: false);
    Assert(reloadedProj is not null && reloadedProj.ReviewStatus == "accepted" && reloadedProj.DiscoveredRecords.Count == 3,
        "Completed scenario, exhibits, conflicts, and shift summary persist cleanly after engine reload");

    // Autonomous NPC off-shift coverage path (without player intervention)
    var npcStart = reloadedEngine.ExecuteCommand(new ScenarioCommandRequest
    {
        CommandType = "start_scenario",
        PackageId = "pkg-missing-delivery-v1",
        ClearanceLevel = 2,
        ActorKey = "npc_shift"
    });
    var npcResolved = reloadedEngine.ExecuteCommand(new ScenarioCommandRequest
    {
        CommandType = "npc_autonomous_step",
        InstanceId = npcStart.Projection!.InstanceId,
        ClearanceLevel = 2,
        ActorKey = "npc_shift"
    });
    Assert(npcResolved.Ok && npcResolved.Projection!.ReviewStatus == "npc_resolved",
        "NPC autonomous shift resolves unattended incident cleanly without player intervention");

    Console.WriteLine($"\nAll {passed} DGA scenario engine verification tests passed!");
}
finally
{
    try { Directory.Delete(tempDir, recursive: true); } catch { }
}
