using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Net;
using System.Text;
using System.Text.Json;
using System.Threading.Tasks;
using Microsoft.Data.Sqlite;

namespace MiraverseOSx.LivingWorld.Dga.Scenario;

/// <summary>
/// Server-authoritative scenario lifecycle, dispatch, evidence/assertion evaluation,
/// and player-safe projection engine backed by additive tables in world-saves.db.
/// </summary>
public sealed class DgaScenarioEngine
{
    private readonly string _connectionString;
    private readonly NativeLivingWorldService? _livingWorld;
    private readonly object _commandLock = new();
    private readonly List<ScenarioPackage> _catalog;

    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        PropertyNameCaseInsensitive = true
    };

    public DgaScenarioEngine(string dataDirectory) : this(dataDirectory, null, null) { }

    internal DgaScenarioEngine(string dataDirectory, NativeLivingWorldService? livingWorld, IEnumerable<ScenarioPackage>? customCatalog = null)
    {
        Directory.CreateDirectory(dataDirectory);
        _livingWorld = livingWorld;
        _connectionString = new SqliteConnectionStringBuilder
        {
            DataSource = Path.Combine(dataDirectory, "world-saves.db"),
            DefaultTimeout = 5
        }.ToString();

        _catalog = customCatalog?.ToList() ?? LoadValidatedCatalogFromDisk();
        EnsureSchema();
    }

    private SqliteConnection Open()
    {
        var conn = new SqliteConnection(_connectionString);
        conn.Open();
        return conn;
    }

    private void EnsureSchema()
    {
        using var db = Open();
        using var cmd = db.CreateCommand();
        cmd.CommandText = """
            PRAGMA journal_mode=WAL;
            CREATE TABLE IF NOT EXISTS DgaScenarioInstances (
                InstanceId TEXT PRIMARY KEY,
                PackageId TEXT NOT NULL,
                PackageVersion INTEGER NOT NULL,
                Revision INTEGER NOT NULL DEFAULT 1,
                Seed INTEGER NOT NULL,
                MinClearance INTEGER NOT NULL DEFAULT 1,
                LifecycleStage TEXT NOT NULL,
                CallStatus TEXT NOT NULL,
                IncidentLogged INTEGER NOT NULL DEFAULT 0,
                LinkedCaseId TEXT,
                TraceRequested INTEGER NOT NULL DEFAULT 0,
                TraceCompleted INTEGER NOT NULL DEFAULT 0,
                SubmittedOutcomeCode TEXT,
                SubmittedReportSummary TEXT,
                ReviewStatus TEXT NOT NULL DEFAULT 'open',
                UnitsJson TEXT NOT NULL,
                DiscoveredRecordsJson TEXT NOT NULL,
                DisclosedFactIdsJson TEXT NOT NULL,
                CreatedAt TEXT NOT NULL,
                UpdatedAt TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS DgaScenarioCommands (
                CommandId TEXT PRIMARY KEY,
                InstanceId TEXT NOT NULL,
                CommandType TEXT NOT NULL,
                ResponseJson TEXT NOT NULL,
                CreatedAt TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS DgaScenarioAssertions (
                AssertionId TEXT PRIMARY KEY,
                InstanceId TEXT NOT NULL,
                PropositionId TEXT NOT NULL,
                Subject TEXT NOT NULL,
                Relation TEXT NOT NULL,
                Obj TEXT NOT NULL,
                Polarity TEXT NOT NULL,
                Statement TEXT NOT NULL,
                ProvenanceRecordId TEXT NOT NULL,
                ActorId TEXT NOT NULL,
                SourceKind TEXT NOT NULL,
                RecordedAt TEXT NOT NULL,
                SupersededBy TEXT
            );
            CREATE TABLE IF NOT EXISTS DgaScenarioTurns (
                TurnId TEXT PRIMARY KEY,
                InstanceId TEXT NOT NULL,
                Channel TEXT NOT NULL,
                ActorId TEXT NOT NULL,
                ActorName TEXT NOT NULL,
                Question TEXT NOT NULL,
                Reply TEXT NOT NULL,
                DisclosedFactIdsJson TEXT NOT NULL,
                SourceTier TEXT NOT NULL,
                RecordedAt TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS DgaScenarioEvents (
                EventId TEXT PRIMARY KEY,
                InstanceId TEXT NOT NULL,
                EventType TEXT NOT NULL,
                Actor TEXT NOT NULL,
                Detail TEXT NOT NULL,
                WorldClockLabel TEXT NOT NULL,
                Timestamp TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS DgaShiftSummaries (
                ShiftId TEXT PRIMARY KEY,
                InstanceId TEXT NOT NULL,
                OperatorKey TEXT NOT NULL,
                OutcomeCode TEXT NOT NULL,
                DispositionStatus TEXT NOT NULL,
                EvidenceAttachedCount INTEGER NOT NULL,
                ConflictsDocumented INTEGER NOT NULL,
                MeritAwarded INTEGER NOT NULL,
                Feedback TEXT NOT NULL,
                RecordedAt TEXT NOT NULL
            );
            """;
        cmd.ExecuteNonQuery();
    }

    private static string? ResolveCatalogPath()
    {
        var candidates = new[]
        {
            Path.Combine(AppContext.BaseDirectory, "data", "dga-scenarios.json"),
            Path.Combine(Directory.GetCurrentDirectory(), "data", "dga-scenarios.json"),
            @"D:\MiraverseOSx\data\dga-scenarios.json"
        };
        return candidates.FirstOrDefault(File.Exists);
    }

    private static List<ScenarioPackage> LoadValidatedCatalogFromDisk()
    {
        var path = ResolveCatalogPath();
        if (string.IsNullOrEmpty(path)) return new List<ScenarioPackage>();
        var root = JsonSerializer.Deserialize<ScenarioCatalogRoot>(File.ReadAllText(path), JsonOptions);
        var valid = new List<ScenarioPackage>();
        foreach (var pkg in root?.Packages ?? new List<ScenarioPackage>())
        {
            if (DgaScenarioValidator.ValidatePackage(pkg).Count == 0)
            {
                valid.Add(pkg);
            }
        }
        return valid;
    }

    public IReadOnlyList<object> GetCatalogSummaries(int clearanceLevel, bool isAdmin)
    {
        return _catalog
            .Where(p => isAdmin || clearanceLevel >= p.MinClearance)
            .Select(p => new
            {
                p.PackageId,
                p.Version,
                p.Title,
                p.Category,
                p.Tags,
                p.OriginatingDivision,
                p.OriginatingSubunit,
                p.SupportingSubunit,
                p.MinClearance,
                p.Classification,
                p.Location,
                p.Realm,
                p.IncidentClockLabel,
                summary = p.InitialReport.Summary,
                reportingParty = p.InitialReport.ReportingParty,
                priority = p.InitialReport.Priority
            })
            .Cast<object>()
            .ToList();
    }

    public List<ScenarioPlayerProjection> ListInstances(int clearanceLevel, bool isAdmin)
    {
        using var db = Open();
        using var cmd = db.CreateCommand();
        cmd.CommandText = "SELECT InstanceId, MinClearance FROM DgaScenarioInstances ORDER BY UpdatedAt DESC LIMIT 40";
        var ids = new List<string>();
        using (var r = cmd.ExecuteReader())
        {
            while (r.Read())
            {
                if (isAdmin || clearanceLevel >= r.GetInt32(1))
                    ids.Add(r.GetString(0));
            }
        }
        return ids.Select(id => LoadProjection(db, id, clearanceLevel, isAdmin)).Where(p => p is not null).Cast<ScenarioPlayerProjection>().ToList();
    }

    public ScenarioPlayerProjection? GetProjection(string instanceId, int clearanceLevel, bool isAdmin)
    {
        using var db = Open();
        return LoadProjection(db, instanceId, clearanceLevel, isAdmin);
    }

    public List<ShiftEvaluationSummary> GetShiftSummaries()
    {
        using var db = Open();
        using var cmd = db.CreateCommand();
        cmd.CommandText = "SELECT * FROM DgaShiftSummaries ORDER BY RecordedAt DESC LIMIT 30";
        var list = new List<ShiftEvaluationSummary>();
        using var r = cmd.ExecuteReader();
        while (r.Read())
        {
            list.Add(new ShiftEvaluationSummary
            {
                ShiftId = r.GetString(0),
                InstanceId = r.GetString(1),
                OperatorKey = r.GetString(2),
                OutcomeCode = r.GetString(3),
                DispositionStatus = r.GetString(4),
                EvidenceAttachedCount = r.GetInt32(5),
                ConflictsDocumented = r.GetInt32(6),
                MeritAwarded = r.GetInt32(7),
                Feedback = r.GetString(8),
                RecordedAt = r.GetString(9)
            });
        }
        return list;
    }

    public ScenarioCommandResult ExecuteCommand(ScenarioCommandRequest req)
    {
        lock (_commandLock)
        {
            if (string.IsNullOrWhiteSpace(req.CommandType))
                return Fail("CommandType is required.");

            using var db = Open();

            // 1. Retry idempotency by CommandId
            if (!string.IsNullOrWhiteSpace(req.CommandId))
            {
                using var checkCmd = db.CreateCommand();
                checkCmd.CommandText = "SELECT ResponseJson FROM DgaScenarioCommands WHERE CommandId = $cid LIMIT 1";
                checkCmd.Parameters.AddWithValue("$cid", req.CommandId.Trim());
                var existingJson = checkCmd.ExecuteScalar() as string;
                if (!string.IsNullOrWhiteSpace(existingJson))
                {
                    var replay = JsonSerializer.Deserialize<ScenarioCommandResult>(existingJson, JsonOptions);
                    if (replay is not null)
                    {
                        replay.IdempotentReplay = true;
                        return replay;
                    }
                }
            }

            string cmdType = req.CommandType.Trim().ToLowerInvariant();
            string now = DateTimeOffset.UtcNow.ToString("O");

            // 2. Start scenario creates a pinned instance
            if (cmdType == "start_scenario")
            {
                var pkgId = string.IsNullOrWhiteSpace(req.PackageId) ? "pkg-municipal-archive-v1" : req.PackageId.Trim();
                var pkg = _catalog.FirstOrDefault(p => string.Equals(p.PackageId, pkgId, StringComparison.OrdinalIgnoreCase));
                if (pkg is null) return Fail($"Scenario package '{pkgId}' not found or failed validation.");

                var validationErrors = DgaScenarioValidator.ValidatePackage(pkg);
                if (validationErrors.Count > 0)
                    return Fail("Scenario package failed validation: " + string.Join("; ", validationErrors));

                if (!req.IsAdmin && req.ClearanceLevel < pkg.MinClearance)
                    return Fail($"Clearance Level {pkg.MinClearance} required to open '{pkg.Title}'.");

                string instanceId = string.IsNullOrWhiteSpace(req.InstanceId) ? $"scn-{Guid.NewGuid():N}"[..16] : req.InstanceId.Trim();
                var initialUnits = new List<DispatchUnitState>
                {
                    new() { UnitId = "unit-rrb-14", Callsign = "RRB-14", Agency = "Tactical", Division = "Shield/RRB", OnDuty = true, Available = true, Status = "available" },
                    new() { UnitId = "unit-pol-22", Callsign = "PATROL-22", Agency = "Police", Division = "Shield/PSD", OnDuty = true, Available = true, Status = "available" },
                    new() { UnitId = "unit-med-07", Callsign = "MED-07", Agency = "Medical", Division = "Medical Support", OnDuty = true, Available = true, Status = "available" },
                    new() { UnitId = "unit-ciis-03", Callsign = "CIIS-03", Agency = "Police", Division = "Eyes/CIIS", OnDuty = true, Available = true, Status = "available" },
                    new() { UnitId = "unit-offduty-09", Callsign = "RESERVE-09", Agency = "Fire", Division = "Shield/ETG", OnDuty = false, Available = false, Status = "off_duty" }
                };

                using var tx = db.BeginTransaction();
                using (var ins = db.CreateCommand())
                {
                    ins.Transaction = tx;
                    ins.CommandText = """
                        INSERT INTO DgaScenarioInstances (
                            InstanceId, PackageId, PackageVersion, Revision, Seed, MinClearance, LifecycleStage,
                            CallStatus, IncidentLogged, LinkedCaseId, TraceRequested, TraceCompleted,
                            ReviewStatus, UnitsJson, DiscoveredRecordsJson, DisclosedFactIdsJson, CreatedAt, UpdatedAt
                        ) VALUES (
                            $id, $pkg, $ver, 1, 42, $minCl, 'queued_incident',
                            'incoming', 0, NULL, 0, 0,
                            'open', $units, '[]', '[]', $now, $now
                        );
                        """;
                    ins.Parameters.AddWithValue("$id", instanceId);
                    ins.Parameters.AddWithValue("$pkg", pkg.PackageId);
                    ins.Parameters.AddWithValue("$ver", pkg.Version);
                    ins.Parameters.AddWithValue("$minCl", pkg.MinClearance);
                    ins.Parameters.AddWithValue("$units", JsonSerializer.Serialize(initialUnits, JsonOptions));
                    ins.Parameters.AddWithValue("$now", now);
                    ins.ExecuteNonQuery();
                }

                InsertEvent(db, tx, instanceId, "incident_queued", pkg.InitialReport.ReportingParty,
                    $"{pkg.Title} — {pkg.InitialReport.Summary}", pkg.IncidentClockLabel, now);

                var proj = LoadProjection(db, instanceId, req.ClearanceLevel, req.IsAdmin, tx)!;
                var res = new ScenarioCommandResult { Ok = true, Projection = proj };
                RecordCommand(db, tx, req.CommandId, instanceId, cmdType, res, now);
                tx.Commit();
                return res;
            }

            // 3. Existing instance commands
            if (string.IsNullOrWhiteSpace(req.InstanceId))
                return Fail("InstanceId is required.");

            var inst = LoadRawInstance(db, req.InstanceId.Trim());
            if (inst is null) return Fail($"Scenario instance '{req.InstanceId}' not found.");

            if (!req.IsAdmin && req.ClearanceLevel < inst.MinClearance)
                return Fail("Insufficient clearance for this scenario instance.");

            if (req.ExpectedRevision.HasValue && req.ExpectedRevision.Value != inst.Revision)
                return Fail($"Stale revision ({req.ExpectedRevision.Value} != current {inst.Revision}). Refresh before retrying.");

            var package = _catalog.FirstOrDefault(p => p.PackageId == inst.PackageId && p.Version == inst.PackageVersion)
                ?? _catalog.FirstOrDefault(p => p.PackageId == inst.PackageId);
            if (package is null) return Fail($"Pinned scenario package '{inst.PackageId}' unavailable.");

            using var writeTx = db.BeginTransaction();
            bool mutated = false;

            switch (cmdType)
            {
                case "answer_call":
                {
                    if (inst.CallStatus == "connected")
                        return Fail("Emergency call is already connected.");
                    inst.CallStatus = "connected";
                    if (inst.LifecycleStage == "queued_incident")
                        inst.LifecycleStage = "call_connected";
                    InsertEvent(db, writeTx, inst.InstanceId, "call_answered", req.ActorKey,
                        $"Answered emergency call from {package.InitialReport.ReportingParty} ({package.InitialReport.CallerNumber}).",
                        package.IncidentClockLabel, now);
                    mutated = true;
                    break;
                }

                case "call_dialogue":
                case "interview_actor":
                {
                    string actorId = string.IsNullOrWhiteSpace(req.TargetActorId)
                        ? package.Actors.FirstOrDefault()?.ActorId ?? ""
                        : req.TargetActorId.Trim();
                    var actorDef = package.Actors.FirstOrDefault(a => string.Equals(a.ActorId, actorId, StringComparison.OrdinalIgnoreCase));
                    if (actorDef is null)
                        return Fail("Unauthorized or unknown scenario character requested.");

                    if (cmdType == "call_dialogue" && inst.CallStatus != "connected")
                        return Fail("Connect the emergency call before questioning the caller.");

                    string question = (req.Question ?? "").Trim();
                    if (string.IsNullOrWhiteSpace(question))
                        return Fail("Question text cannot be empty.");

                    bool anyUnitOnScene = inst.Units.Any(u => u.Status == "on_scene" || u.Status == "cleared");
                    if (cmdType == "interview_actor" && actorDef.ActorId != package.Actors[0].ActorId && !anyUnitOnScene)
                        return Fail($"{actorDef.Name} cannot be interviewed until a dispatched unit arrives on scene.");

                    // Evaluate which actor facts are currently unlocked
                    var unlockedFacts = actorDef.KnownFacts
                        .Where(f => EvaluateCondition(f.UnlockCondition, anyUnitOnScene, inst.TraceCompleted, inst.DiscoveredRecords))
                        .ToList();

                    // Also treat presented discovered records as context triggers
                    var presentedValid = (req.PresentedRecordIds ?? new List<string>())
                        .Where(rid => inst.DiscoveredRecords.Contains(rid))
                        .ToList();

                    var matchedFacts = SelectGroundedFacts(unlockedFacts, question, inst.InstanceId, actorDef.ActorId, db, writeTx);
                    string sourceTier = matchedFacts.SourceTier;
                    string reply;
                    var newlyDisclosedIds = new List<string>();

                    if (matchedFacts.Facts.Count == 0)
                    {
                        reply = $"[{actorDef.Name}]: I cannot confirm anything beyond what I have already reported — that detail is outside what I directly observed.";
                        sourceTier = "fallback";
                    }
                    else
                    {
                        reply = string.Join(" ", matchedFacts.Facts.Select(f => f.Text));
                        foreach (var f in matchedFacts.Facts)
                        {
                            newlyDisclosedIds.Add(f.Id);
                            if (!inst.DisclosedFactIds.Contains(f.Id))
                                inst.DisclosedFactIds.Add(f.Id);

                            // Record provenance-tracked witness assertion if this fact carries a proposition polarity
                            if (!string.IsNullOrWhiteSpace(f.AssertsPropositionId) && !string.IsNullOrWhiteSpace(f.AssertsPolarity))
                            {
                                var propDef = package.Propositions.FirstOrDefault(p => p.PropositionId == f.AssertsPropositionId);
                                if (propDef is not null)
                                {
                                    InsertAssertionIfAbsent(db, writeTx, new ScenarioAssertionRecord
                                    {
                                        AssertionId = $"asrt-{inst.InstanceId}-{f.Id}",
                                        InstanceId = inst.InstanceId,
                                        PropositionId = propDef.PropositionId,
                                        Subject = propDef.Subject,
                                        Relation = propDef.Relation,
                                        Obj = propDef.Obj,
                                        Polarity = f.AssertsPolarity,
                                        Statement = f.Text,
                                        ProvenanceRecordId = presentedValid.FirstOrDefault() ?? f.Id,
                                        ActorId = actorDef.ActorId,
                                        SourceKind = "witness",
                                        RecordedAt = now
                                    });
                                }
                            }
                        }
                    }

                    InsertTurn(db, writeTx, new ScenarioTurnRecord
                    {
                        TurnId = $"trn-{Guid.NewGuid():N}"[..16],
                        InstanceId = inst.InstanceId,
                        Channel = cmdType == "call_dialogue" ? "call" : "interview",
                        ActorId = actorDef.ActorId,
                        ActorName = actorDef.Name,
                        Question = question,
                        Reply = reply,
                        DisclosedFactIds = newlyDisclosedIds,
                        SourceTier = sourceTier,
                        RecordedAt = now
                    });

                    InsertEvent(db, writeTx, inst.InstanceId, cmdType, req.ActorKey,
                        $"Questioned {actorDef.Name} ({sourceTier}); {newlyDisclosedIds.Count} grounded statement(s).",
                        package.IncidentClockLabel, now);
                    mutated = true;
                    break;
                }

                case "log_incident":
                {
                    if (inst.IncidentLogged)
                        return Fail("Incident is already logged for this scenario.");
                    inst.IncidentLogged = true;
                    inst.LifecycleStage = "incident_logged";
                    InsertEvent(db, writeTx, inst.InstanceId, "incident_logged", req.ActorKey,
                        $"Logged formal DGA incident at {package.Location} (Priority: {package.InitialReport.Priority}).",
                        package.IncidentClockLabel, now);
                    mutated = true;
                    break;
                }

                case "dispatch_unit":
                {
                    if (!inst.IncidentLogged)
                        return Fail("Log the incident before dispatching response units.");
                    var unitId = (req.UnitId ?? "").Trim();
                    var unit = inst.Units.FirstOrDefault(u => string.Equals(u.UnitId, unitId, StringComparison.OrdinalIgnoreCase));
                    if (unit is null) return Fail($"Unknown response unit '{unitId}'.");
                    if (!unit.OnDuty) return Fail($"Unit {unit.Callsign} is currently off duty and cannot accept assignments.");
                    if (!unit.Available) return Fail($"Unit {unit.Callsign} is already busy on another assignment ({unit.Status}).");

                    unit.Available = false;
                    unit.Status = "assigned";
                    unit.AssignedIncidentId = inst.InstanceId;
                    inst.LifecycleStage = "response_assigned";
                    InsertEvent(db, writeTx, inst.InstanceId, "unit_dispatched", req.ActorKey,
                        $"Dispatched {unit.Callsign} ({unit.Division}) to {package.Location}.",
                        package.IncidentClockLabel, now);
                    mutated = true;
                    break;
                }

                case "advance_unit":
                {
                    var unitId = (req.UnitId ?? "").Trim();
                    var unit = inst.Units.FirstOrDefault(u => string.Equals(u.UnitId, unitId, StringComparison.OrdinalIgnoreCase));
                    if (unit is null) return Fail($"Unknown response unit '{unitId}'.");
                    if (unit.AssignedIncidentId != inst.InstanceId)
                        return Fail($"Unit {unit.Callsign} is not assigned to this incident.");

                    string next = (req.NextUnitStatus ?? "").Trim().ToLowerInvariant();
                    if (string.IsNullOrWhiteSpace(next))
                    {
                        next = unit.Status switch
                        {
                            "assigned" => "en_route",
                            "en_route" => "on_scene",
                            "on_scene" => "cleared",
                            _ => "cleared"
                        };
                    }

                    if (next == "on_scene")
                    {
                        unit.Status = "on_scene";
                        unit.SceneReport = $"{unit.Callsign} on scene at {package.Location}: {string.Join(" ", package.InitialReport.InitialObservations)} Perimeter secure; environmental and badge logs ready for authorized retrieval.";
                        inst.LifecycleStage = "on_scene";
                    }
                    else if (next == "en_route")
                    {
                        unit.Status = "en_route";
                        unit.SceneReport = $"{unit.Callsign} en route to {package.Location}.";
                    }
                    else if (next == "cleared")
                    {
                        unit.Status = "cleared";
                        unit.Available = true;
                        unit.SceneReport = $"{unit.Callsign} cleared scene and returned to available status.";
                    }
                    else
                    {
                        return Fail($"Unsupported unit transition '{next}'.");
                    }

                    InsertEvent(db, writeTx, inst.InstanceId, $"unit_{next}", unit.Callsign,
                        unit.SceneReport, package.IncidentClockLabel, now);
                    mutated = true;
                    break;
                }

                case "link_case":
                {
                    if (!inst.IncidentLogged)
                        return Fail("Log an incident before opening a formal investigation case.");
                    if (!string.IsNullOrWhiteSpace(inst.LinkedCaseId))
                        return Fail($"Case '{inst.LinkedCaseId}' is already linked.");

                    inst.LinkedCaseId = string.IsNullOrWhiteSpace(req.TargetCaseId)
                        ? $"CASE-{package.PackageId.ToUpperInvariant().Replace("PKG-", "").Replace("-V1", "")}-{inst.Seed}"
                        : req.TargetCaseId.Trim();
                    inst.LifecycleStage = "investigation_open";
                    InsertEvent(db, writeTx, inst.InstanceId, "case_linked", req.ActorKey,
                        $"Opened investigation case {inst.LinkedCaseId} linked to {package.Title}.",
                        package.IncidentClockLabel, now);
                    mutated = true;
                    break;
                }

                case "collect_record":
                {
                    var recId = (req.RecordId ?? "").Trim();
                    var recDef = package.Records.FirstOrDefault(r => string.Equals(r.RecordId, recId, StringComparison.OrdinalIgnoreCase));
                    if (recDef is null)
                        return Fail($"Record '{recId}' does not belong to this case package (wrong-case or unknown exhibit rejected).");

                    bool anyUnitOnScene = inst.Units.Any(u => u.Status == "on_scene" || u.Status == "cleared");
                    if (!EvaluateCondition(recDef.UnlockCondition, anyUnitOnScene, inst.TraceCompleted, inst.DiscoveredRecords))
                        return Fail($"Record '{recDef.Title}' cannot be collected yet (requires '{recDef.UnlockCondition}').");

                    if (inst.DiscoveredRecords.Contains(recDef.RecordId))
                        return Fail($"Record '{recDef.Title}' is already logged in chain of custody.");

                    inst.DiscoveredRecords.Add(recDef.RecordId);
                    if (inst.LifecycleStage is "investigation_open" or "on_scene")
                        inst.LifecycleStage = "evidence_gathered";

                    if (!string.IsNullOrWhiteSpace(recDef.AssertsPropositionId) && !string.IsNullOrWhiteSpace(recDef.AssertsPolarity))
                    {
                        var propDef = package.Propositions.FirstOrDefault(p => p.PropositionId == recDef.AssertsPropositionId);
                        if (propDef is not null)
                        {
                            InsertAssertionIfAbsent(db, writeTx, new ScenarioAssertionRecord
                            {
                                AssertionId = $"asrt-{inst.InstanceId}-{recDef.RecordId}",
                                InstanceId = inst.InstanceId,
                                PropositionId = propDef.PropositionId,
                                Subject = propDef.Subject,
                                Relation = propDef.Relation,
                                Obj = propDef.Obj,
                                Polarity = recDef.AssertsPolarity,
                                Statement = recDef.Summary,
                                ProvenanceRecordId = recDef.RecordId,
                                ActorId = req.ActorKey,
                                SourceKind = "record",
                                RecordedAt = now
                            });
                        }
                    }

                    InsertEvent(db, writeTx, inst.InstanceId, "record_collected", req.ActorKey,
                        $"Collected '{recDef.Title}' ({recDef.Provenance}).", package.IncidentClockLabel, now);
                    mutated = true;
                    break;
                }

                case "request_trace":
                {
                    if (string.IsNullOrWhiteSpace(inst.LinkedCaseId))
                        return Fail("Link an investigation case before requesting a TRACE forensic examination.");

                    // Strictly idempotent: repeat TRACE requests do not duplicate forensic exhibits
                    if (inst.TraceCompleted)
                    {
                        var replayProj = LoadProjection(db, inst.InstanceId, req.ClearanceLevel, req.IsAdmin, writeTx)!;
                        var replayRes = new ScenarioCommandResult { Ok = true, IdempotentReplay = true, Projection = replayProj };
                        RecordCommand(db, writeTx, req.CommandId, inst.InstanceId, cmdType, replayRes, now);
                        writeTx.Commit();
                        return replayRes;
                    }

                    inst.TraceRequested = true;
                    inst.TraceCompleted = true;
                    foreach (var traceRec in package.Records.Where(r => r.UnlockCondition == "trace_completed"))
                    {
                        if (!inst.DiscoveredRecords.Contains(traceRec.RecordId))
                            inst.DiscoveredRecords.Add(traceRec.RecordId);

                        if (!string.IsNullOrWhiteSpace(traceRec.AssertsPropositionId) && !string.IsNullOrWhiteSpace(traceRec.AssertsPolarity))
                        {
                            var propDef = package.Propositions.FirstOrDefault(p => p.PropositionId == traceRec.AssertsPropositionId);
                            if (propDef is not null)
                            {
                                InsertAssertionIfAbsent(db, writeTx, new ScenarioAssertionRecord
                                {
                                    AssertionId = $"asrt-{inst.InstanceId}-{traceRec.RecordId}",
                                    InstanceId = inst.InstanceId,
                                    PropositionId = propDef.PropositionId,
                                    Subject = propDef.Subject,
                                    Relation = propDef.Relation,
                                    Obj = propDef.Obj,
                                    Polarity = traceRec.AssertsPolarity,
                                    Statement = traceRec.Summary,
                                    ProvenanceRecordId = traceRec.RecordId,
                                    ActorId = "TRACE-LAB",
                                    SourceKind = "record",
                                    RecordedAt = now
                                });
                            }
                        }
                    }

                    InsertEvent(db, writeTx, inst.InstanceId, "trace_completed", "TRACE Central Forensic Lab",
                        $"TRACE completed examination for {inst.LinkedCaseId} and transmitted certified badge/seal receipt.",
                        package.IncidentClockLabel, now);
                    mutated = true;
                    break;
                }

                case "record_assertion":
                {
                    var propId = (req.PropositionId ?? "").Trim();
                    var propDef = package.Propositions.FirstOrDefault(p => p.PropositionId == propId);
                    if (propDef is null) return Fail($"Unknown proposition '{propId}'.");
                    var recId = (req.RecordId ?? "").Trim();
                    if (!inst.DiscoveredRecords.Contains(recId))
                        return Fail("Cannot file an assertion without referencing a discovered record in this case.");

                    string pol = string.Equals(req.Polarity, "deny", StringComparison.OrdinalIgnoreCase) ? "deny" : "affirm";
                    string newId = $"asrt-{Guid.NewGuid():N}"[..16];

                    if (!string.IsNullOrWhiteSpace(req.SupersedeAssertionId))
                    {
                        using var sup = db.CreateCommand();
                        sup.Transaction = writeTx;
                        sup.CommandText = "UPDATE DgaScenarioAssertions SET SupersededBy = $new WHERE AssertionId = $old AND InstanceId = $inst;";
                        sup.Parameters.AddWithValue("$new", newId);
                        sup.Parameters.AddWithValue("$old", req.SupersedeAssertionId.Trim());
                        sup.Parameters.AddWithValue("$inst", inst.InstanceId);
                        sup.ExecuteNonQuery();
                    }

                    InsertAssertionIfAbsent(db, writeTx, new ScenarioAssertionRecord
                    {
                        AssertionId = newId,
                        InstanceId = inst.InstanceId,
                        PropositionId = propDef.PropositionId,
                        Subject = propDef.Subject,
                        Relation = propDef.Relation,
                        Obj = propDef.Obj,
                        Polarity = pol,
                        Statement = string.IsNullOrWhiteSpace(req.AssertionStatement) ? propDef.Label : req.AssertionStatement.Trim(),
                        ProvenanceRecordId = recId,
                        ActorId = req.ActorKey,
                        SourceKind = "investigator",
                        RecordedAt = now
                    });

                    InsertEvent(db, writeTx, inst.InstanceId, "assertion_recorded", req.ActorKey,
                        $"Filed {pol} assertion on '{propDef.PropositionId}' citing {recId}.", package.IncidentClockLabel, now);
                    mutated = true;
                    break;
                }

                case "submit_report":
                {
                    var attached = (req.SupportingRecordIds ?? new List<string>()).Distinct().ToList();
                    if (attached.Count == 0)
                        return Fail("Report rejected: attach at least one discovered supporting record before submitting.");

                    var missingOrForeign = attached.Where(rid => !inst.DiscoveredRecords.Contains(rid)).ToList();
                    if (missingOrForeign.Count > 0)
                        return Fail("Report rejected: referenced record(s) are either undiscovered or belong to another case (" + string.Join(", ", missingOrForeign) + ").");

                    var uncollectedRequired = package.OutcomeCriteria.RequiredDiscoveredRecords
                        .Where(r => !attached.Contains(r))
                        .ToList();
                    if (uncollectedRequired.Count > 0)
                        return Fail("Report returned for further work: missing required substantiating evidence (" + string.Join(", ", uncollectedRequired) + ").");

                    string outcome = (req.OutcomeCode ?? "").Trim();
                    bool validOutcome = package.OutcomeCriteria.AcceptedOutcomeCodes.Contains(outcome, StringComparer.OrdinalIgnoreCase);
                    if (!validOutcome)
                        return Fail($"Report returned: submitted conclusion '{outcome}' is not substantiated by discovered case evidence.");

                    inst.SubmittedOutcomeCode = outcome;
                    inst.SubmittedReportSummary = string.IsNullOrWhiteSpace(req.ReportSummary)
                        ? package.OutcomeCriteria.SummaryGuidance
                        : req.ReportSummary.Trim();
                    inst.ReviewStatus = "accepted";
                    inst.LifecycleStage = "resolved";

                    // Clear units back to available
                    foreach (var u in inst.Units.Where(u => u.AssignedIncidentId == inst.InstanceId))
                    {
                        u.Status = "cleared";
                        u.Available = true;
                    }

                    var props = EvaluateInstancePropositions(db, inst.InstanceId, package, writeTx);
                    int conflictCount = props.Count(p => p.State == "conflicted");
                    int merit = 35 + (attached.Count * 5) + (inst.TraceCompleted ? 10 : 0);

                    using (var scmd = db.CreateCommand())
                    {
                        scmd.Transaction = writeTx;
                        scmd.CommandText = """
                            INSERT INTO DgaShiftSummaries (
                                ShiftId, InstanceId, OperatorKey, OutcomeCode, DispositionStatus,
                                EvidenceAttachedCount, ConflictsDocumented, MeritAwarded, Feedback, RecordedAt
                            ) VALUES (
                                $sid, $iid, $op, $out, 'accepted', $ev, $conf, $merit, $fb, $now
                            );
                            """;
                        scmd.Parameters.AddWithValue("$sid", $"shift-{Guid.NewGuid():N}"[..16]);
                        scmd.Parameters.AddWithValue("$iid", inst.InstanceId);
                        scmd.Parameters.AddWithValue("$op", req.ActorKey);
                        scmd.Parameters.AddWithValue("$out", outcome);
                        scmd.Parameters.AddWithValue("$ev", attached.Count);
                        scmd.Parameters.AddWithValue("$conf", conflictCount);
                        scmd.Parameters.AddWithValue("$merit", merit);
                        scmd.Parameters.AddWithValue("$fb", $"Substantiated conclusion accepted with {attached.Count} exhibit(s) and {conflictCount} preserved witness conflict(s).");
                        scmd.Parameters.AddWithValue("$now", now);
                        scmd.ExecuteNonQuery();
                    }

                    InsertEvent(db, writeTx, inst.InstanceId, "report_accepted", "DGA Review Board",
                        $"Case disposition '{outcome}' accepted (+{merit} institutional merit).", package.IncidentClockLabel, now);

                    _livingWorld?.RecordInstitutionalEvent(
                        $"DGA Investigation Resolved: {package.Title}",
                        "institutional",
                        $"Disposition '{outcome}' accepted with {attached.Count} verified exhibits.");

                    mutated = true;
                    break;
                }

                case "npc_autonomous_step":
                {
                    // Allows unattended/off-shift incidents to progress and resolve via NPC responders
                    if (inst.ReviewStatus is "accepted" or "npc_resolved")
                        break;

                    var onDutyUnit = inst.Units.FirstOrDefault(u => u.OnDuty && (u.Available || u.AssignedIncidentId == inst.InstanceId));
                    if (onDutyUnit is not null)
                    {
                        onDutyUnit.AssignedIncidentId = inst.InstanceId;
                        onDutyUnit.Status = "cleared";
                        onDutyUnit.Available = true;
                        onDutyUnit.SceneReport = $"[NPC Shift Coverage] {onDutyUnit.Callsign} attended {package.Location}, verified logs, and filed autonomous clearance.";
                    }
                    inst.CallStatus = "connected";
                    inst.IncidentLogged = true;
                    inst.ReviewStatus = "npc_resolved";
                    inst.LifecycleStage = "resolved";
                    inst.SubmittedOutcomeCode = package.OutcomeCriteria.AcceptedOutcomeCodes.FirstOrDefault() ?? "npc_cleared";
                    inst.SubmittedReportSummary = $"Resolved autonomously by on-duty NPC unit coverage while operator was off shift.";

                    InsertEvent(db, writeTx, inst.InstanceId, "npc_resolved", "NPC Duty Roster",
                        $"Off-shift NPC unit completed response for '{package.Title}' without player intervention.",
                        package.IncidentClockLabel, now);

                    _livingWorld?.RecordInstitutionalEvent(
                        $"DGA NPC Shift Resolution: {package.Title}",
                        "institutional",
                        $"On-duty NPC unit autonomously resolved '{package.Title}' at {package.Location}.");

                    mutated = true;
                    break;
                }

                default:
                    return Fail($"Unsupported scenario command '{cmdType}'.");
            }

            if (mutated)
            {
                inst.Revision += 1;
                using var upd = db.CreateCommand();
                upd.Transaction = writeTx;
                upd.CommandText = """
                    UPDATE DgaScenarioInstances
                    SET Revision = $rev,
                        LifecycleStage = $stage,
                        CallStatus = $call,
                        IncidentLogged = $inc,
                        LinkedCaseId = $caseId,
                        TraceRequested = $trReq,
                        TraceCompleted = $trComp,
                        SubmittedOutcomeCode = $outCode,
                        SubmittedReportSummary = $repSum,
                        ReviewStatus = $revSt,
                        UnitsJson = $units,
                        DiscoveredRecordsJson = $recs,
                        DisclosedFactIdsJson = $facts,
                        UpdatedAt = $now
                    WHERE InstanceId = $id;
                    """;
                upd.Parameters.AddWithValue("$rev", inst.Revision);
                upd.Parameters.AddWithValue("$stage", inst.LifecycleStage);
                upd.Parameters.AddWithValue("$call", inst.CallStatus);
                upd.Parameters.AddWithValue("$inc", inst.IncidentLogged ? 1 : 0);
                upd.Parameters.AddWithValue("$caseId", (object?)inst.LinkedCaseId ?? DBNull.Value);
                upd.Parameters.AddWithValue("$trReq", inst.TraceRequested ? 1 : 0);
                upd.Parameters.AddWithValue("$trComp", inst.TraceCompleted ? 1 : 0);
                upd.Parameters.AddWithValue("$outCode", (object?)inst.SubmittedOutcomeCode ?? DBNull.Value);
                upd.Parameters.AddWithValue("$repSum", (object?)inst.SubmittedReportSummary ?? DBNull.Value);
                upd.Parameters.AddWithValue("$revSt", inst.ReviewStatus);
                upd.Parameters.AddWithValue("$units", JsonSerializer.Serialize(inst.Units, JsonOptions));
                upd.Parameters.AddWithValue("$recs", JsonSerializer.Serialize(inst.DiscoveredRecords, JsonOptions));
                upd.Parameters.AddWithValue("$facts", JsonSerializer.Serialize(inst.DisclosedFactIds, JsonOptions));
                upd.Parameters.AddWithValue("$now", now);
                upd.Parameters.AddWithValue("$id", inst.InstanceId);
                upd.ExecuteNonQuery();
            }

            var updatedProj = LoadProjection(db, inst.InstanceId, req.ClearanceLevel, req.IsAdmin, writeTx)!;
            var result = new ScenarioCommandResult { Ok = true, Projection = updatedProj };
            RecordCommand(db, writeTx, req.CommandId, inst.InstanceId, cmdType, result, now);
            writeTx.Commit();
            return result;
        }
    }

    // -------------------------------------------------------------------------
    // HTTP Handler (/api/dga/scenarios/*)
    // -------------------------------------------------------------------------

    public async Task<bool> Handle(HttpListenerContext context, string relPath)
    {
        if (!relPath.Equals("api/dga/scenarios", StringComparison.OrdinalIgnoreCase) &&
            !relPath.StartsWith("api/dga/scenarios/", StringComparison.OrdinalIgnoreCase))
        {
            return false;
        }

        context.Response.Headers["X-Content-Type-Options"] = "nosniff";
        if (!context.Request.IsLocal)
        {
            await Reply(context.Response, 403, new { error = "Local origin required." });
            return true;
        }

        if (context.Request.HttpMethod == "OPTIONS")
        {
            ApplyCors(context);
            context.Response.StatusCode = 204;
            context.Response.Close();
            return true;
        }
        ApplyCors(context);

        var sub = relPath.Length > "api/dga/scenarios".Length
            ? relPath["api/dga/scenarios".Length..].TrimStart('/').ToLowerInvariant()
            : "catalog";

        var q = context.Request.QueryString;
        int clearance = int.TryParse(q["clearance"], out var pcl) ? Math.Clamp(pcl, 1, 5) : 2;
        bool isAdmin = string.Equals(q["isAdmin"], "true", StringComparison.OrdinalIgnoreCase) || q["isAdmin"] == "1";

        try
        {
            switch (sub)
            {
                case "catalog":
                    await Reply(context.Response, 200, new { packages = GetCatalogSummaries(clearance, isAdmin) });
                    return true;

                case "instances":
                    await Reply(context.Response, 200, new { instances = ListInstances(clearance, isAdmin) });
                    return true;

                case "instance":
                {
                    var id = q["id"] ?? "";
                    var proj = GetProjection(id, clearance, isAdmin);
                    if (proj is null) { await Reply(context.Response, 404, new { error = "Scenario instance not found or restricted." }); return true; }
                    await Reply(context.Response, 200, new { instance = proj });
                    return true;
                }

                case "shifts":
                    await Reply(context.Response, 200, new { shifts = GetShiftSummaries() });
                    return true;

                case "command":
                {
                    if (!string.Equals(context.Request.HttpMethod, "POST", StringComparison.OrdinalIgnoreCase))
                    {
                        await Reply(context.Response, 405, new { error = "POST required." });
                        return true;
                    }
                    using var reader = new StreamReader(context.Request.InputStream, context.Request.ContentEncoding ?? Encoding.UTF8);
                    var raw = await reader.ReadToEndAsync();
                    var req = JsonSerializer.Deserialize<ScenarioCommandRequest>(raw, JsonOptions);
                    if (req is null) { await Reply(context.Response, 400, new { error = "Invalid command payload." }); return true; }
                    var result = ExecuteCommand(req);
                    await Reply(context.Response, result.Ok ? 200 : 400, result);
                    return true;
                }

                default:
                    await Reply(context.Response, 404, new { error = $"Unknown scenario route '{sub}'." });
                    return true;
            }
        }
        catch (Exception ex)
        {
            await Reply(context.Response, 500, new { error = ex.Message });
            return true;
        }
    }

    // -------------------------------------------------------------------------
    // Internal Projection, Dialogue, Assertion & Persistence Helpers
    // -------------------------------------------------------------------------

    private sealed class RawInstance
    {
        public string InstanceId { get; set; } = string.Empty;
        public string PackageId { get; set; } = string.Empty;
        public int PackageVersion { get; set; }
        public int Revision { get; set; }
        public int Seed { get; set; }
        public int MinClearance { get; set; }
        public string LifecycleStage { get; set; } = string.Empty;
        public string CallStatus { get; set; } = string.Empty;
        public bool IncidentLogged { get; set; }
        public string? LinkedCaseId { get; set; }
        public bool TraceRequested { get; set; }
        public bool TraceCompleted { get; set; }
        public string? SubmittedOutcomeCode { get; set; }
        public string? SubmittedReportSummary { get; set; }
        public string ReviewStatus { get; set; } = string.Empty;
        public List<DispatchUnitState> Units { get; set; } = new();
        public List<string> DiscoveredRecords { get; set; } = new();
        public List<string> DisclosedFactIds { get; set; } = new();
    }

    private static RawInstance? LoadRawInstance(SqliteConnection db, string instanceId, SqliteTransaction? tx = null)
    {
        using var cmd = db.CreateCommand();
        cmd.Transaction = tx;
        cmd.CommandText = "SELECT * FROM DgaScenarioInstances WHERE InstanceId = $id LIMIT 1";
        cmd.Parameters.AddWithValue("$id", instanceId);
        using var r = cmd.ExecuteReader();
        if (!r.Read()) return null;

        return new RawInstance
        {
            InstanceId = r.GetString(r.GetOrdinal("InstanceId")),
            PackageId = r.GetString(r.GetOrdinal("PackageId")),
            PackageVersion = r.GetInt32(r.GetOrdinal("PackageVersion")),
            Revision = r.GetInt32(r.GetOrdinal("Revision")),
            Seed = r.GetInt32(r.GetOrdinal("Seed")),
            MinClearance = r.GetInt32(r.GetOrdinal("MinClearance")),
            LifecycleStage = r.GetString(r.GetOrdinal("LifecycleStage")),
            CallStatus = r.GetString(r.GetOrdinal("CallStatus")),
            IncidentLogged = r.GetInt32(r.GetOrdinal("IncidentLogged")) != 0,
            LinkedCaseId = r.IsDBNull(r.GetOrdinal("LinkedCaseId")) ? null : r.GetString(r.GetOrdinal("LinkedCaseId")),
            TraceRequested = r.GetInt32(r.GetOrdinal("TraceRequested")) != 0,
            TraceCompleted = r.GetInt32(r.GetOrdinal("TraceCompleted")) != 0,
            SubmittedOutcomeCode = r.IsDBNull(r.GetOrdinal("SubmittedOutcomeCode")) ? null : r.GetString(r.GetOrdinal("SubmittedOutcomeCode")),
            SubmittedReportSummary = r.IsDBNull(r.GetOrdinal("SubmittedReportSummary")) ? null : r.GetString(r.GetOrdinal("SubmittedReportSummary")),
            ReviewStatus = r.GetString(r.GetOrdinal("ReviewStatus")),
            Units = JsonSerializer.Deserialize<List<DispatchUnitState>>(r.GetString(r.GetOrdinal("UnitsJson")), JsonOptions) ?? new(),
            DiscoveredRecords = JsonSerializer.Deserialize<List<string>>(r.GetString(r.GetOrdinal("DiscoveredRecordsJson")), JsonOptions) ?? new(),
            DisclosedFactIds = JsonSerializer.Deserialize<List<string>>(r.GetString(r.GetOrdinal("DisclosedFactIdsJson")), JsonOptions) ?? new()
        };
    }

    private ScenarioPlayerProjection? LoadProjection(SqliteConnection db, string instanceId, int clearanceLevel, bool isAdmin, SqliteTransaction? tx = null)
    {
        var inst = LoadRawInstance(db, instanceId, tx);
        if (inst is null) return null;
        if (!isAdmin && clearanceLevel < inst.MinClearance) return null;

        var pkg = _catalog.FirstOrDefault(p => p.PackageId == inst.PackageId && p.Version == inst.PackageVersion)
            ?? _catalog.FirstOrDefault(p => p.PackageId == inst.PackageId);
        if (pkg is null) return null;

        bool anyUnitOnScene = inst.Units.Any(u => u.Status == "on_scene" || u.Status == "cleared");

        // ONLY project discovered records; never leak undiscovered record contents!
        var discoveredDtos = pkg.Records
            .Where(r => inst.DiscoveredRecords.Contains(r.RecordId))
            .Select(r => new ScenarioPlayerRecordDto
            {
                RecordId = r.RecordId,
                Title = r.Title,
                Kind = r.Kind,
                Provenance = r.Provenance,
                Summary = r.Summary,
                MediaType = r.MediaType,
                SimulatedContent = r.SimulatedContent,
                CollectedAt = pkg.IncidentClockLabel
            })
            .ToList();

        var availableToCollect = pkg.Records
            .Where(r => !inst.DiscoveredRecords.Contains(r.RecordId)
                && EvaluateCondition(r.UnlockCondition, anyUnitOnScene, inst.TraceCompleted, inst.DiscoveredRecords))
            .Select(r => $"{r.RecordId}|{r.Title}")
            .ToList();

        // ONLY project disclosed statements for actors; never expose unrevealed actor facts!
        var actorDtos = pkg.Actors.Select(a => new ScenarioPlayerActorDto
        {
            ActorId = a.ActorId,
            Name = a.Name,
            Role = a.Role,
            Demeanor = a.InitialDemeanor,
            DisclosedStatements = a.KnownFacts
                .Where(f => inst.DisclosedFactIds.Contains(f.Id))
                .Select(f => f.Text)
                .ToList()
        }).ToList();

        var propositions = EvaluateInstancePropositions(db, inst.InstanceId, pkg, tx);

        var turns = new List<ScenarioTurnRecord>();
        using (var tcmd = db.CreateCommand())
        {
            tcmd.Transaction = tx;
            tcmd.CommandText = "SELECT * FROM DgaScenarioTurns WHERE InstanceId = $id ORDER BY RecordedAt ASC";
            tcmd.Parameters.AddWithValue("$id", inst.InstanceId);
            using var tr = tcmd.ExecuteReader();
            while (tr.Read())
            {
                turns.Add(new ScenarioTurnRecord
                {
                    TurnId = tr.GetString(tr.GetOrdinal("TurnId")),
                    InstanceId = tr.GetString(tr.GetOrdinal("InstanceId")),
                    Channel = tr.GetString(tr.GetOrdinal("Channel")),
                    ActorId = tr.GetString(tr.GetOrdinal("ActorId")),
                    ActorName = tr.GetString(tr.GetOrdinal("ActorName")),
                    Question = tr.GetString(tr.GetOrdinal("Question")),
                    Reply = tr.GetString(tr.GetOrdinal("Reply")),
                    DisclosedFactIds = JsonSerializer.Deserialize<List<string>>(tr.GetString(tr.GetOrdinal("DisclosedFactIdsJson")), JsonOptions) ?? new(),
                    SourceTier = tr.GetString(tr.GetOrdinal("SourceTier")),
                    RecordedAt = tr.GetString(tr.GetOrdinal("RecordedAt"))
                });
            }
        }

        var events = new List<ScenarioEventRecord>();
        using (var ecmd = db.CreateCommand())
        {
            ecmd.Transaction = tx;
            ecmd.CommandText = "SELECT * FROM DgaScenarioEvents WHERE InstanceId = $id ORDER BY Timestamp ASC";
            ecmd.Parameters.AddWithValue("$id", inst.InstanceId);
            using var er = ecmd.ExecuteReader();
            while (er.Read())
            {
                events.Add(new ScenarioEventRecord
                {
                    EventId = er.GetString(er.GetOrdinal("EventId")),
                    InstanceId = er.GetString(er.GetOrdinal("InstanceId")),
                    EventType = er.GetString(er.GetOrdinal("EventType")),
                    Actor = er.GetString(er.GetOrdinal("Actor")),
                    Detail = er.GetString(er.GetOrdinal("Detail")),
                    WorldClockLabel = er.GetString(er.GetOrdinal("WorldClockLabel")),
                    Timestamp = er.GetString(er.GetOrdinal("Timestamp"))
                });
            }
        }

        ShiftEvaluationSummary? shiftSummary = null;
        using (var scmd = db.CreateCommand())
        {
            scmd.Transaction = tx;
            scmd.CommandText = "SELECT * FROM DgaShiftSummaries WHERE InstanceId = $id ORDER BY RecordedAt DESC LIMIT 1";
            scmd.Parameters.AddWithValue("$id", inst.InstanceId);
            using var sr = scmd.ExecuteReader();
            if (sr.Read())
            {
                shiftSummary = new ShiftEvaluationSummary
                {
                    ShiftId = sr.GetString(0),
                    InstanceId = sr.GetString(1),
                    OperatorKey = sr.GetString(2),
                    OutcomeCode = sr.GetString(3),
                    DispositionStatus = sr.GetString(4),
                    EvidenceAttachedCount = sr.GetInt32(5),
                    ConflictsDocumented = sr.GetInt32(6),
                    MeritAwarded = sr.GetInt32(7),
                    Feedback = sr.GetString(8),
                    RecordedAt = sr.GetString(9)
                };
            }
        }

        return new ScenarioPlayerProjection
        {
            InstanceId = inst.InstanceId,
            PackageId = inst.PackageId,
            PackageVersion = inst.PackageVersion,
            Revision = inst.Revision,
            Seed = inst.Seed,
            Title = pkg.Title,
            Category = pkg.Category,
            Division = pkg.OriginatingDivision,
            Subunit = pkg.OriginatingSubunit,
            Classification = pkg.Classification,
            MinClearance = inst.MinClearance,
            Location = pkg.Location,
            Realm = pkg.Realm,
            IncidentClockLabel = pkg.IncidentClockLabel,
            LifecycleStage = inst.LifecycleStage,
            LinkedCaseId = inst.LinkedCaseId,
            CallStatus = inst.CallStatus,
            IncidentLogged = inst.IncidentLogged,
            TraceRequested = inst.TraceRequested,
            TraceCompleted = inst.TraceCompleted,
            SubmittedOutcomeCode = inst.SubmittedOutcomeCode,
            SubmittedReportSummary = inst.SubmittedReportSummary,
            ReviewStatus = inst.ReviewStatus,
            InitialReport = pkg.InitialReport,
            Units = inst.Units,
            Actors = actorDtos,
            DiscoveredRecords = discoveredDtos,
            AvailableRecordIdsToCollect = availableToCollect,
            Propositions = propositions,
            ConversationTurns = turns,
            TimelineEvents = events,
            LatestShiftSummary = shiftSummary
        };
    }

    private static List<PropositionEvaluationDto> EvaluateInstancePropositions(
        SqliteConnection db, string instanceId, ScenarioPackage pkg, SqliteTransaction? tx)
    {
        var assertions = new List<ScenarioAssertionRecord>();
        using (var cmd = db.CreateCommand())
        {
            cmd.Transaction = tx;
            cmd.CommandText = "SELECT * FROM DgaScenarioAssertions WHERE InstanceId = $id ORDER BY RecordedAt ASC";
            cmd.Parameters.AddWithValue("$id", instanceId);
            using var r = cmd.ExecuteReader();
            while (r.Read())
            {
                assertions.Add(new ScenarioAssertionRecord
                {
                    AssertionId = r.GetString(r.GetOrdinal("AssertionId")),
                    InstanceId = r.GetString(r.GetOrdinal("InstanceId")),
                    PropositionId = r.GetString(r.GetOrdinal("PropositionId")),
                    Subject = r.GetString(r.GetOrdinal("Subject")),
                    Relation = r.GetString(r.GetOrdinal("Relation")),
                    Obj = r.GetString(r.GetOrdinal("Obj")),
                    Polarity = r.GetString(r.GetOrdinal("Polarity")),
                    Statement = r.GetString(r.GetOrdinal("Statement")),
                    ProvenanceRecordId = r.GetString(r.GetOrdinal("ProvenanceRecordId")),
                    ActorId = r.GetString(r.GetOrdinal("ActorId")),
                    SourceKind = r.GetString(r.GetOrdinal("SourceKind")),
                    RecordedAt = r.GetString(r.GetOrdinal("RecordedAt")),
                    SupersededBy = r.IsDBNull(r.GetOrdinal("SupersededBy")) ? null : r.GetString(r.GetOrdinal("SupersededBy"))
                });
            }
        }

        return pkg.Propositions.Select(p =>
        {
            var matching = assertions.Where(a => a.PropositionId == p.PropositionId).ToList();
            var active = matching.Where(a => string.IsNullOrEmpty(a.SupersededBy)).ToList();
            int affirms = active.Count(a => string.Equals(a.Polarity, "affirm", StringComparison.OrdinalIgnoreCase));
            int denies = active.Count(a => string.Equals(a.Polarity, "deny", StringComparison.OrdinalIgnoreCase));
            string state = (affirms, denies) switch
            {
                (0, 0) => "unknown",
                (> 0, 0) => "affirmed",
                (0, > 0) => "denied",
                (> 0, > 0) => "conflicted",
                _ => "unknown"
            };
            return new PropositionEvaluationDto
            {
                PropositionId = p.PropositionId,
                Label = p.Label,
                Subject = p.Subject,
                Relation = p.Relation,
                Obj = p.Obj,
                State = state,
                AffirmCount = affirms,
                DenyCount = denies,
                Assertions = matching
            };
        }).ToList();
    }

    private static (List<ScenarioFactDef> Facts, string SourceTier) SelectGroundedFacts(
        List<ScenarioFactDef> unlockedFacts,
        string question,
        string instanceId,
        string actorId,
        SqliteConnection db,
        SqliteTransaction tx)
    {
        if (unlockedFacts.Count == 0)
            return (new List<ScenarioFactDef>(), "fallback");

        // Repeat consistency check: if caller/investigator repeats or asks for clarification, return previously disclosed fact IDs for this actor
        if (System.Text.RegularExpressions.Regex.IsMatch(question, @"\b(again|repeat|earlier|say that)\b", System.Text.RegularExpressions.RegexOptions.IgnoreCase))
        {
            using var prevCmd = db.CreateCommand();
            prevCmd.Transaction = tx;
            prevCmd.CommandText = "SELECT DisclosedFactIdsJson FROM DgaScenarioTurns WHERE InstanceId = $iid AND ActorId = $aid ORDER BY RecordedAt DESC LIMIT 1";
            prevCmd.Parameters.AddWithValue("$iid", instanceId);
            prevCmd.Parameters.AddWithValue("$aid", actorId);
            if (prevCmd.ExecuteScalar() is string prevJson)
            {
                var prevIds = JsonSerializer.Deserialize<List<string>>(prevJson, JsonOptions) ?? new List<string>();
                var repeated = unlockedFacts.Where(f => prevIds.Contains(f.Id)).ToList();
                if (repeated.Count > 0) return (repeated, "scripted");
            }
        }

        // Scripted keyword/intent matching (bounded to unlocked facts only)
        var tokens = System.Text.RegularExpressions.Regex.Matches(question.ToLowerInvariant(), @"[a-z0-9]+")
            .Select(m => m.Value)
            .ToHashSet();

        var scored = unlockedFacts
            .Select(f => new
            {
                Fact = f,
                Score = f.IntentKeywords.Count(k => tokens.Contains(k.ToLowerInvariant()) || k.Contains(' ') && question.Contains(k, StringComparison.OrdinalIgnoreCase))
            })
            .Where(x => x.Score > 0)
            .OrderByDescending(x => x.Score)
            .Take(2)
            .Select(x => x.Fact)
            .ToList();

        return scored.Count > 0 ? (scored, "scripted") : (new List<ScenarioFactDef>(), "fallback");
    }

    private static bool EvaluateCondition(string cond, bool unitOnScene, bool traceCompleted, List<string> discoveredRecords)
    {
        if (string.IsNullOrWhiteSpace(cond) || cond == "always") return true;
        if (cond == "unit_on_scene") return unitOnScene;
        if (cond == "trace_completed") return traceCompleted;
        if (cond.StartsWith("record:", StringComparison.OrdinalIgnoreCase))
            return discoveredRecords.Contains(cond["record:".Length..].Trim());
        return false;
    }

    private static void InsertAssertionIfAbsent(SqliteConnection db, SqliteTransaction tx, ScenarioAssertionRecord a)
    {
        using var cmd = db.CreateCommand();
        cmd.Transaction = tx;
        cmd.CommandText = """
            INSERT OR IGNORE INTO DgaScenarioAssertions (
                AssertionId, InstanceId, PropositionId, Subject, Relation, Obj, Polarity,
                Statement, ProvenanceRecordId, ActorId, SourceKind, RecordedAt, SupersededBy
            ) VALUES (
                $aid, $iid, $pid, $sub, $rel, $obj, $pol, $stmt, $rec, $act, $kind, $at, NULL
            );
            """;
        cmd.Parameters.AddWithValue("$aid", a.AssertionId);
        cmd.Parameters.AddWithValue("$iid", a.InstanceId);
        cmd.Parameters.AddWithValue("$pid", a.PropositionId);
        cmd.Parameters.AddWithValue("$sub", a.Subject);
        cmd.Parameters.AddWithValue("$rel", a.Relation);
        cmd.Parameters.AddWithValue("$obj", a.Obj);
        cmd.Parameters.AddWithValue("$pol", a.Polarity);
        cmd.Parameters.AddWithValue("$stmt", a.Statement);
        cmd.Parameters.AddWithValue("$rec", a.ProvenanceRecordId);
        cmd.Parameters.AddWithValue("$act", a.ActorId);
        cmd.Parameters.AddWithValue("$kind", a.SourceKind);
        cmd.Parameters.AddWithValue("$at", a.RecordedAt);
        cmd.ExecuteNonQuery();
    }

    private static void InsertTurn(SqliteConnection db, SqliteTransaction tx, ScenarioTurnRecord t)
    {
        using var cmd = db.CreateCommand();
        cmd.Transaction = tx;
        cmd.CommandText = """
            INSERT INTO DgaScenarioTurns (
                TurnId, InstanceId, Channel, ActorId, ActorName, Question, Reply, DisclosedFactIdsJson, SourceTier, RecordedAt
            ) VALUES (
                $tid, $iid, $ch, $aid, $aname, $q, $rep, $facts, $tier, $at
            );
            """;
        cmd.Parameters.AddWithValue("$tid", t.TurnId);
        cmd.Parameters.AddWithValue("$iid", t.InstanceId);
        cmd.Parameters.AddWithValue("$ch", t.Channel);
        cmd.Parameters.AddWithValue("$aid", t.ActorId);
        cmd.Parameters.AddWithValue("$aname", t.ActorName);
        cmd.Parameters.AddWithValue("$q", t.Question);
        cmd.Parameters.AddWithValue("$rep", t.Reply);
        cmd.Parameters.AddWithValue("$facts", JsonSerializer.Serialize(t.DisclosedFactIds, JsonOptions));
        cmd.Parameters.AddWithValue("$tier", t.SourceTier);
        cmd.Parameters.AddWithValue("$at", t.RecordedAt);
        cmd.ExecuteNonQuery();
    }

    private static void InsertEvent(SqliteConnection db, SqliteTransaction tx, string instanceId, string eventType, string actor, string detail, string clockLabel, string timestamp)
    {
        using var cmd = db.CreateCommand();
        cmd.Transaction = tx;
        cmd.CommandText = """
            INSERT INTO DgaScenarioEvents (
                EventId, InstanceId, EventType, Actor, Detail, WorldClockLabel, Timestamp
            ) VALUES ($eid, $iid, $et, $act, $det, $clk, $ts);
            """;
        cmd.Parameters.AddWithValue("$eid", $"evt-{Guid.NewGuid():N}"[..16]);
        cmd.Parameters.AddWithValue("$iid", instanceId);
        cmd.Parameters.AddWithValue("$et", eventType);
        cmd.Parameters.AddWithValue("$act", actor);
        cmd.Parameters.AddWithValue("$det", detail);
        cmd.Parameters.AddWithValue("$clk", clockLabel);
        cmd.Parameters.AddWithValue("$ts", timestamp);
        cmd.ExecuteNonQuery();
    }

    private static void RecordCommand(SqliteConnection db, SqliteTransaction tx, string commandId, string instanceId, string cmdType, ScenarioCommandResult result, string now)
    {
        if (string.IsNullOrWhiteSpace(commandId)) return;
        using var cmd = db.CreateCommand();
        cmd.Transaction = tx;
        cmd.CommandText = """
            INSERT OR IGNORE INTO DgaScenarioCommands (CommandId, InstanceId, CommandType, ResponseJson, CreatedAt)
            VALUES ($cid, $iid, $type, $json, $now);
            """;
        cmd.Parameters.AddWithValue("$cid", commandId.Trim());
        cmd.Parameters.AddWithValue("$iid", instanceId);
        cmd.Parameters.AddWithValue("$type", cmdType);
        cmd.Parameters.AddWithValue("$json", JsonSerializer.Serialize(result, JsonOptions));
        cmd.Parameters.AddWithValue("$now", now);
        cmd.ExecuteNonQuery();
    }

    private static ScenarioCommandResult Fail(string message) => new() { Ok = false, Error = message };

    private static void ApplyCors(HttpListenerContext context)
    {
        var origin = context.Request.Headers["Origin"];
        if (!string.IsNullOrEmpty(origin))
        {
            context.Response.Headers["Access-Control-Allow-Origin"] = origin;
            context.Response.Headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS";
            context.Response.Headers["Access-Control-Allow-Headers"] = "Content-Type";
        }
    }

    private static async Task Reply(HttpListenerResponse response, int statusCode, object payload)
    {
        var bytes = JsonSerializer.SerializeToUtf8Bytes(payload, JsonOptions);
        response.StatusCode = statusCode;
        response.ContentType = "application/json";
        response.ContentLength64 = bytes.Length;
        await response.OutputStream.WriteAsync(bytes, 0, bytes.Length);
        response.OutputStream.Close();
    }
}
