using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Net;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;

namespace MiraverseOSx.LivingWorld;

/// <summary>
/// Native C# / .NET Living World runtime & HTTP route handler.
/// Replaces the Python living_world_api.py process for all core simulation, clock, run,
/// population, schedule, career, finance, relationship, event, and diagnostic routes.
/// </summary>
internal sealed class NativeLivingWorldService : IDisposable
{
    private readonly string _databasePath;
    private readonly LivingWorldStore _store;
    private readonly Entertainment.EntertainmentEngine _entertainment;
    private readonly IWorldRealtimeSink? _realtime;
    private int _lastEntertainmentTickDay = -1;
    private readonly ConcurrentDictionary<string, PopulationEngine> _engines = new(StringComparer.Ordinal);
    private readonly object _liveLock = new();
    private readonly CancellationTokenSource _cts = new();
    private Task? _realtimeWorker;
    private string? _liveRunId;
    private MaiOfflineBriefing? _lastBriefing;
    public WorldInitializationReport? LastInitializationReport { get; private set; }

    public NativeLivingWorldService(string databasePath, bool startRealtimeWorker = false, IWorldRealtimeSink? realtimeServer = null)
    {
        _databasePath = Path.GetFullPath(databasePath);
        _store = new LivingWorldStore(_databasePath);
        _entertainment = new Entertainment.EntertainmentEngine(_databasePath);
        _realtime = realtimeServer;
        if (_realtime is not null)
        {
            _realtime.ActivityReported += HandleActivityReported;
        }

        // Authoritative unified initialization must succeed before starting the real-time worker.
        LastInitializationReport = UnifiedWorldInitializer.Initialize(_databasePath, this);

        if (startRealtimeWorker)
        {
            StartRealtimeWorker();
        }
    }

    private void HandleActivityReported(ActivityResultNotification payload)
    {
        try
        {
            var runId = EnsureLiveWorld();
            var engine = GetOrLoadEngine(runId);
            engine.AddEvent(
                $"Activity: {payload.ActivityId}",
                "activity",
                string.IsNullOrWhiteSpace(payload.Summary)
                    ? $"Completed interactive activity '{payload.ActivityId}' (score {payload.Score:0.#})."
                    : payload.Summary);
        }
        catch { /* Keep hub listener resilient */ }
    }

    internal void RecordInstitutionalEvent(string title, string category, string summary)
    {
        try
        {
            var runId = EnsureLiveWorld();
            var engine = GetOrLoadEngine(runId);
            engine.AddEvent(title, category, summary);
        }
        catch { /* Keep institutional logging resilient */ }
    }

    public string DatabasePath => _databasePath;
    public MaiOfflineBriefing? LastBriefing => _lastBriefing;

    public void StartRealtimeWorker()
    {
        if (_realtimeWorker is not null) return;
        EnsureLiveWorld();
        _realtimeWorker = Task.Run(async () =>
        {
            while (!_cts.Token.IsCancellationRequested)
            {
                try
                {
                    await Task.Delay(TimeSpan.FromSeconds(15), _cts.Token);
                    var runId = EnsureLiveWorld();
                    var engine = GetOrLoadEngine(runId);
                    var beforeMin = engine.Coordinator.Clock.ElapsedMinutes;
                    var batch = engine.Coordinator.AdvanceOfflineCatchupBatch(DateTimeOffset.UtcNow.ToUnixTimeMilliseconds());
                    if (batch is not null)
                    {
                        _lastBriefing = NarrativeEngine.BuildOfflineBriefing(beforeMin, batch);
                        int currentDay = (int)(engine.Coordinator.Clock.ElapsedMinutes / 1440);
                        if (currentDay != _lastEntertainmentTickDay)
                        {
                            _lastEntertainmentTickDay = currentDay;
                            try { _entertainment.AdvanceDailyTick(runId, currentDay); } catch { }
                        }
                        if (_realtime is not null)
                        {
                            await _realtime.BroadcastWorldTickAsync(new WorldTickNotification(
                                runId,
                                engine.Coordinator.Clock.ToState(),
                                engine.Coordinator.CurrentDate(),
                                engine.LivingCitizens.Count,
                                _lastBriefing,
                                DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()), _cts.Token);
                        }
                    }
                }
                catch (OperationCanceledException) { break; }
                catch { /* Keep background worker resilient */ }
            }
        }, _cts.Token);
    }

    public string EnsureLiveWorld(long initialMinutes = RealtimeAnchor.DefaultInitialMinutes)
    {
        lock (_liveLock)
        {
            if (!string.IsNullOrEmpty(_liveRunId) && _store.LoadRun(_liveRunId) is not null)
                return _liveRunId;

            var existing = _store.GetRealtimeRunId();
            if (!string.IsNullOrEmpty(existing) && _store.LoadRun(existing) is not null)
            {
                _liveRunId = existing;
                return existing;
            }

            long nowMs = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
            long alignedMs = (nowMs / RealtimeAnchor.MinuteMs) * RealtimeAnchor.MinuteMs;
            var anchor = new RealtimeAnchor(alignedMs, initialMinutes);
            var engine = new PopulationEngine(
                _databasePath,
                seed: 42,
                runName: "Living World · Native .NET Real time",
                stepMinutes: 30,
                initialMinutes: initialMinutes,
                realtimeAnchor: anchor);
            _engines[engine.Coordinator.RunId] = engine;
            _store.SetRealtimeRunId(engine.Coordinator.RunId);
            _liveRunId = engine.Coordinator.RunId;
            return _liveRunId;
        }
    }

    public PopulationEngine GetOrLoadEngine(string runId)
    {
        return _engines.GetOrAdd(runId, id =>
        {
            var rec = _store.LoadRun(id) ?? throw new KeyNotFoundException($"Run '{id}' not found.");
            CalendarConfig cal;
            try { cal = JsonSerializer.Deserialize<CalendarConfig>(rec.CalendarJson) ?? CalendarConfig.CreateDefault(); }
            catch { cal = CalendarConfig.CreateDefault(); }

            long elapsed = 480;
            int stepMin = 30;
            long tickCount = 0;
            RealtimeAnchor? anchor = null;

            try
            {
                using var doc = JsonDocument.Parse(rec.StateJson);
                if (doc.RootElement.TryGetProperty("clock", out var clk))
                {
                    if (clk.TryGetProperty("elapsed_minutes", out var em)) elapsed = em.GetInt64();
                    if (clk.TryGetProperty("step_minutes", out var sm)) stepMin = Math.Clamp(sm.GetInt32(), 1, 1440);
                    if (clk.TryGetProperty("tick_count", out var tc)) tickCount = tc.GetInt64();
                }
                if (doc.RootElement.TryGetProperty("realtime", out var rt) && rt.ValueKind == JsonValueKind.Object)
                {
                    if (rt.TryGetProperty("anchorUnixMs", out var ams) && rt.TryGetProperty("anchorMinutes", out var amin))
                        anchor = new RealtimeAnchor(ams.GetInt64(), amin.GetInt64());
                }
            }
            catch { /* Use safe defaults if legacy state shape varies */ }

            var clock = new WorldClock(stepMin, elapsed, tickCount);
            var existingCoord = new SimulationCoordinator(_store, id, clock, cal, rec.Revision, anchor);
            return new PopulationEngine(_databasePath, _store, existingCoord, seed: 42);
        });
    }

    /// <summary>
    /// Attempts to handle a `/api/livingworld/{relative}` request natively in C#.
    /// Returns true if handled, or false to allow optional fallback handling.
    /// </summary>
    public async Task<bool> TryHandleAsync(HttpListenerContext context, string relativePath)
    {
        var req = context.Request;
        var res = context.Response;
        var method = req.HttpMethod.ToUpperInvariant();
        var clean = relativePath.Trim('/');
        var query = req.QueryString;

        try
        {
            if (method == "GET" && clean == "health")
            {
                await Reply(res, 200, new
                {
                    service = "miraverse-living-world",
                    engine = "dotnet-native",
                    schemaVersion = 1,
                    pythonRequired = false,
                    solaraRequired = false
                });
                return true;
            }

            if (clean == "clock")
            {
                var runId = EnsureLiveWorld();
                var engine = GetOrLoadEngine(runId);
                var nowMs = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
                var anchor = engine.Coordinator.RealtimeAnchor;
                await Reply(res, 200, new
                {
                    runId,
                    clock = engine.Coordinator.Clock.ToState(),
                    date = engine.Coordinator.CurrentDate(),
                    realtime = anchor is not null,
                    remainingMinutes = anchor?.RemainingMinutes(engine.Coordinator.Clock.ElapsedMinutes, nowMs) ?? 0
                });
                return true;
            }

            if (method == "POST" && clean == "clock/reset")
            {
                long initial = RealtimeAnchor.DefaultInitialMinutes;
                var body = await ReadJsonBodyAsync(req);
                if (body is { ValueKind: JsonValueKind.Object } b && b.TryGetProperty("initialMinutes", out var im) && im.TryGetInt64(out var parsed))
                    initial = Math.Max(0, parsed);

                lock (_liveLock)
                {
                    _liveRunId = null;
                    long nowMs = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
                    long alignedMs = (nowMs / RealtimeAnchor.MinuteMs) * RealtimeAnchor.MinuteMs;
                    var anchor = new RealtimeAnchor(alignedMs, initial);
                    var engine = new PopulationEngine(_databasePath, seed: 42, runName: "Living World · Native .NET Real time", stepMinutes: 30, initialMinutes: initial, realtimeAnchor: anchor);
                    _engines[engine.Coordinator.RunId] = engine;
                    _store.SetRealtimeRunId(engine.Coordinator.RunId);
                    _liveRunId = engine.Coordinator.RunId;
                }
                var activeId = EnsureLiveWorld();
                var activeEng = GetOrLoadEngine(activeId);
                await Reply(res, 200, new
                {
                    runId = activeId,
                    clock = activeEng.Coordinator.Clock.ToState(),
                    date = activeEng.Coordinator.CurrentDate(),
                    realtime = true
                });
                return true;
            }

            if (clean == "runs" && method == "GET")
            {
                await Reply(res, 200, new { runs = _store.ListRuns() });
                return true;
            }

            if (clean == "runs" && method == "POST")
            {
                var body = await ReadJsonBodyAsync(req);
                string name = "Native Living World Experiment";
                int seed = 42;
                int stepMinutes = 30;
                if (body is { ValueKind: JsonValueKind.Object } b)
                {
                    if (b.TryGetProperty("name", out var n) && n.ValueKind == JsonValueKind.String) name = n.GetString() ?? name;
                    if (b.TryGetProperty("seed", out var s) && s.TryGetInt32(out var sv)) seed = sv;
                    if (b.TryGetProperty("stepMinutes", out var sm) && sm.TryGetInt32(out var smv)) stepMinutes = smv;
                }
                var engine = new PopulationEngine(_databasePath, seed: seed, runName: name, stepMinutes: stepMinutes, initialMinutes: 480);
                _engines[engine.Coordinator.RunId] = engine;
                await Reply(res, 201, new { runId = engine.Coordinator.RunId, revision = engine.Coordinator.Revision });
                return true;
            }

            if (clean == "institutions" && method == "GET")
            {
                var runId = query["runId"] ?? EnsureLiveWorld();
                var engine = GetOrLoadEngine(runId);
                await Reply(res, 200, new
                {
                    runId,
                    institutions = engine.Institutions.Institutions,
                    projects = engine.Institutions.Projects,
                    releases = engine.Institutions.Releases
                });
                return true;
            }

            if (clean == "briefing" && method == "GET")
            {
                await Reply(res, 200, new { briefing = _lastBriefing });
                return true;
            }

            if (clean == "init-report" && method == "GET")
            {
                await Reply(res, 200, new { initialization = LastInitializationReport });
                return true;
            }

            if (clean == "enrollment" && method == "POST")
            {
                var body = await ReadJsonBodyAsync(req);
                if (body is not { ValueKind: JsonValueKind.Object } eb)
                {
                    await Reply(res, 400, new { error = "Enrollment payload object is required." });
                    return true;
                }
                bool playerApproved = eb.TryGetProperty("playerApproved", out var pa) && pa.ValueKind == JsonValueKind.True;
                if (!playerApproved)
                {
                    await Reply(res, 403, new { error = "University enrollment is a protected player decision and requires explicit player approval." });
                    return true;
                }
                var charId = eb.TryGetProperty("characterId", out var cEl) ? cEl.GetString() ?? "" : "";
                var instId = eb.TryGetProperty("institutionId", out var iEl) ? iEl.GetString() ?? "" : "";
                var studentId = eb.TryGetProperty("studentId", out var sEl) ? sEl.GetString() ?? "" : "";
                var schoolName = eb.TryGetProperty("schoolName", out var snEl) ? snEl.GetString() ?? "" : "";
                var role = eb.TryGetProperty("enrollmentRole", out var erEl) ? erEl.GetString() ?? "primary" : "primary";

                var runId = EnsureLiveWorld();
                var engine = GetOrLoadEngine(runId);
                var inst = engine.Institutions.Get(instId);
                var instName = inst?.Name ?? instId;
                if (!string.IsNullOrWhiteSpace(charId))
                {
                    engine.Institutions.GrantQualification(charId, $"Enrolled:{instId}:{studentId}");
                }
                engine.AddEvent(
                    $"Matriculation: {instName}",
                    "academic",
                    $"Citizen {charId} matriculated at {instName} ({role}) — {schoolName} (ID: {studentId}).");

                await Reply(res, 200, new
                {
                    ok = true,
                    runId,
                    characterId = charId,
                    institutionId = instId,
                    studentId,
                    enrollmentRole = role,
                    protectedDecisionVerified = true
                });
                return true;
            }

            if (clean == "onboarding" && method == "POST")
            {
                var body = await ReadJsonBodyAsync(req);
                if (body is not { ValueKind: JsonValueKind.Object } ob)
                {
                    await Reply(res, 400, new { error = "Onboarding payload object is required." });
                    return true;
                }
                var eventKind = ob.TryGetProperty("eventKind", out var ek) ? ek.GetString() ?? "onboarding" : "onboarding";
                var maid = ob.TryGetProperty("maid", out var mEl) ? mEl.GetString() ?? "" : "";
                var displayName = ob.TryGetProperty("displayName", out var dnEl) ? dnEl.GetString() ?? maid : maid;

                var runId = EnsureLiveWorld();
                var engine = GetOrLoadEngine(runId);
                engine.AddEvent(
                    $"Onboarding: {eventKind}",
                    "civic",
                    $"Citizen {displayName} ({maid}) completed onboarding milestone '{eventKind}'.");

                if (_realtime is not null)
                {
                    await _realtime.BroadcastWorldEventAsync(new WorldEventNotification(
                        runId,
                        "civic",
                        $"Onboarding: {eventKind}",
                        $"Citizen {displayName} ({maid}) completed onboarding milestone '{eventKind}'.",
                        maid,
                        DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()));
                }

                await Reply(res, 200, new { ok = true, runId, eventKind, maid });
                return true;
            }

            var parts = clean.Split('/', StringSplitOptions.RemoveEmptyEntries);
            if (parts.Length is 2 or 3 && parts[0] == "runs")
            {
                var runId = Uri.UnescapeDataString(parts[1]);
                var op = parts.Length == 3 ? parts[2] : "get";
                var engine = GetOrLoadEngine(runId);

                if (method == "GET" && op == "get")
                {
                    await Reply(res, 200, new
                    {
                        run = _store.LoadRun(runId),
                        clock = engine.Coordinator.Clock.ToState(),
                        date = engine.Coordinator.CurrentDate(),
                        transactions = engine.RecentTransactions(20)
                    });
                    return true;
                }

                if (method == "POST" && op == "advance")
                {
                    var body = await ReadJsonBodyAsync(req);
                    int steps = 1;
                    if (body is { ValueKind: JsonValueKind.Object } b && b.TryGetProperty("steps", out var st) && st.TryGetInt32(out var sv))
                        steps = sv;
                    var result = engine.Step(steps);
                    if (_realtime is not null)
                    {
                        await _realtime.BroadcastWorldTickAsync(new WorldTickNotification(
                            runId,
                            result.Clock,
                            result.Date,
                            engine.LivingCitizens.Count,
                            _lastBriefing,
                            DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()));
                    }
                    await Reply(res, 200, new
                    {
                        runId,
                        revision = result.NewRevision,
                        clock = result.Clock,
                        date = result.Date
                    });
                    return true;
                }
            }

            // Core read/write world service endpoints
            if (clean is "population/summary" or "diagnostics" or "schedules" or "network" or "careers" or "finances" or "relationships" or "events")
            {
                var body = method == "POST" ? await ReadJsonBodyAsync(req) : null;
                string? runId = method == "POST" && body is { ValueKind: JsonValueKind.Object } bo && bo.TryGetProperty("runId", out var rEl)
                    ? rEl.GetString()
                    : query["runId"];
                runId = string.IsNullOrWhiteSpace(runId) ? EnsureLiveWorld() : runId;
                var engine = GetOrLoadEngine(runId);

                if (method == "GET")
                {
                    object payload = clean switch
                    {
                        "population/summary" => new
                        {
                            runId,
                            totalCitizens = engine.Citizens.Count,
                            livingCitizens = engine.LivingCitizens.Count,
                            byRealm = engine.LivingCitizens.GroupBy(c => c.Realm).ToDictionary(g => g.Key, g => g.Count())
                        },
                        "diagnostics" => new
                        {
                            runId,
                            engine = "dotnet-native",
                            clock = engine.Coordinator.Clock.ToState(),
                            date = engine.Coordinator.CurrentDate(),
                            totalCitizens = engine.Citizens.Count,
                            livingCitizens = engine.LivingCitizens.Count,
                            metricsSamples = engine.MetricsHistory.Count,
                            latestMetrics = engine.MetricsHistory.LastOrDefault(),
                            socialEdges = engine.SocialNetwork.EdgeCount,
                            pendingScheduledEvents = engine.Coordinator.Scheduler.PendingCount,
                            pendingPlayerApprovals = engine.Coordinator.PendingPlayerApprovals.Count,
                            queuedInvitations = engine.Coordinator.PlayerInvitations.Count,
                            initialization = LastInitializationReport
                        },
                        "schedules" => new
                        {
                            runId,
                            schedules = engine.Citizens.Take(250).Select(c => new
                            {
                                characterId = c.CharacterId,
                                name = c.Name,
                                mode = c.ScheduleMode,
                                minuteOfDay = engine.Coordinator.Clock.MinuteOfDay,
                                activity = c.Activity,
                                blocks = c.EligibleForLivingSim ? c.DailySchedule : new List<ScheduleBlock>()
                            })
                        },
                        "network" => new
                        {
                            runId,
                            edgeCount = engine.SocialNetwork.EdgeCount,
                            relationships = engine.Relationships
                        },
                        "careers" => new
                        {
                            runId,
                            careers = engine.Citizens
                                .Where(c => c.Employment is not null || !string.IsNullOrWhiteSpace(c.PrimaryOccupation))
                                .Select(c => c.Employment is not null
                                    ? (object)c.Employment
                                    : new { characterId = c.CharacterId, title = c.PrimaryOccupation, employer = c.Workplace, schedule = c.ScheduleMode, source = "canonical profile" })
                        },
                        "finances" => new
                        {
                            runId,
                            accounts = engine.Citizens.ToDictionary(c => c.CharacterId, c => c.Balance),
                            savings = engine.Citizens.ToDictionary(c => c.CharacterId, c => c.Savings),
                            transactions = engine.RecentTransactions(50)
                        },
                        "relationships" => new { runId, relationships = engine.Relationships },
                        "events" => new { runId, events = engine.Events.TakeLast(100) },
                        _ => new { runId }
                    };
                    await Reply(res, 200, payload);
                    return true;
                }

                if (method == "POST" && body is { ValueKind: JsonValueKind.Object } pb)
                {
                    if (clean == "careers")
                    {
                        var rec = engine.AssignCareer(
                            pb.GetProperty("characterId").GetString() ?? "",
                            pb.GetProperty("title").GetString() ?? "",
                            pb.TryGetProperty("employer", out var emp) ? emp.GetString() ?? "" : "",
                            pb.TryGetProperty("salary", out var sal) && sal.TryGetDouble(out var sv) ? sv : 0.0,
                            pb.TryGetProperty("schedule", out var sch) ? sch.GetString() ?? "flexible" : "flexible");
                        await Reply(res, 200, new { career = rec, revision = engine.Coordinator.Revision });
                        return true;
                    }
                    if (clean == "finances")
                    {
                        var (bal, applied) = engine.Transact(
                            pb.GetProperty("characterId").GetString() ?? "",
                            pb.GetProperty("kind").GetString() ?? "",
                            pb.GetProperty("amount").GetDouble(),
                            pb.TryGetProperty("description", out var desc) ? desc.GetString() ?? "" : "",
                            pb.TryGetProperty("requestId", out var rid) ? rid.GetString() : null);
                        await Reply(res, 200, new { balance = bal, applied, revision = engine.Coordinator.Revision });
                        return true;
                    }
                    if (clean == "relationships")
                    {
                        var rec = engine.AddRelationship(
                            pb.GetProperty("fromCharacterId").GetString() ?? "",
                            pb.GetProperty("toCharacterId").GetString() ?? "",
                            pb.TryGetProperty("kind", out var k) ? k.GetString() ?? "acquaintance" : "acquaintance",
                            pb.TryGetProperty("trust", out var tr) && tr.TryGetDouble(out var tv) ? tv : 0,
                            pb.TryGetProperty("affection", out var af) && af.TryGetDouble(out var av) ? av : 0);
                        await Reply(res, 200, new { relationship = rec, revision = engine.Coordinator.Revision });
                        return true;
                    }
                    if (clean == "events")
                    {
                        var title = pb.GetProperty("title").GetString() ?? "";
                        var kind = pb.TryGetProperty("kind", out var k) ? k.GetString() ?? "personal" : "personal";
                        var desc = pb.TryGetProperty("description", out var d) ? d.GetString() ?? "" : "";
                        var rec = engine.AddEvent(title, kind, desc);
                        if (_realtime is not null)
                        {
                            await _realtime.BroadcastWorldEventAsync(new WorldEventNotification(
                                runId, kind, title, desc, null, DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()));
                        }
                        await Reply(res, 200, new { @event = rec, revision = engine.Coordinator.Revision });
                        return true;
                    }
                }
            }

            // Entertainment Industry routes (matching livingWorldLink.ts contracts)
            if (method == "GET" && clean == "entertainment")
            {
                string runId = req.QueryString["runId"] ?? EnsureLiveWorld();
                await Reply(res, 200, _entertainment.GetSnapshot(runId));
                return true;
            }
            if (method == "GET" && clean == "entertainment/framework")
            {
                string runId = req.QueryString["runId"] ?? EnsureLiveWorld();
                await Reply(res, 200, _entertainment.GetFrameworkDirectory(runId));
                return true;
            }
            if (method == "GET" && clean == "fame")
            {
                string runId = req.QueryString["runId"] ?? EnsureLiveWorld();
                string? artistId = req.QueryString["artistId"];
                await Reply(res, 200, _entertainment.GetFameProfile(runId, artistId));
                return true;
            }
            if (method == "POST" && clean is "artists" or "music" or "releases" or "concerts" or "auditions" or "contracts" or "productions" or "tickets" or "publicity" or "entertainment/activity-result")
            {
                var body = await ReadJsonBodyAsync(req);
                if (body is not JsonElement pb)
                {
                    await Reply(res, 400, new { error = "JSON body required." });
                    return true;
                }
                string runId = pb.TryGetProperty("runId", out var rProp) && rProp.ValueKind == JsonValueKind.String
                    ? (rProp.GetString() ?? EnsureLiveWorld())
                    : EnsureLiveWorld();
                var engine = GetOrLoadEngine(runId);
                int currentDay = (int)(engine.Coordinator.Clock.ElapsedMinutes / 1440);

                object result = clean switch
                {
                    "artists" => _entertainment.UpsertArtist(runId, pb, currentDay),
                    "music" => _entertainment.AddTrack(runId, pb, currentDay),
                    "releases" => _entertainment.ScheduleRelease(runId, pb, currentDay),
                    "concerts" => _entertainment.ScheduleConcert(runId, pb, currentDay),
                    "auditions" => _entertainment.SubmitAudition(runId, pb, currentDay),
                    "contracts" => _entertainment.ManageContract(runId, pb, currentDay),
                    "productions" => _entertainment.ManageProduction(runId, pb, currentDay),
                    "tickets" => _entertainment.PurchaseTicket(runId, pb, currentDay),
                    "entertainment/activity-result" => _entertainment.RecordActivityOutcome(new Entertainment.ActivityValidationInput(
                        RunId: runId,
                        ActivityId: pb.TryGetProperty("activityId", out var aid) ? (aid.GetString() ?? "activity") : "activity",
                        ParticipationMode: pb.TryGetProperty("participationMode", out var pm) ? (pm.GetString() ?? "hands_on") : "hands_on",
                        ArtistId: pb.TryGetProperty("artistId", out var art) ? (art.GetString() ?? "art-player") : "art-player",
                        TargetEntityId: pb.TryGetProperty("targetEntityId", out var tid) ? tid.GetString() : null,
                        Score: pb.TryGetProperty("score", out var sc) && sc.TryGetDouble(out var sv) ? sv : 70,
                        Synchronization: pb.TryGetProperty("synchronization", out var sy) && sy.TryGetDouble(out var syv) ? syv : 70,
                        StaminaRemaining: pb.TryGetProperty("staminaRemaining", out var st) && st.TryGetDouble(out var stv) ? stv : 80,
                        Summary: pb.TryGetProperty("summary", out var sm) ? (sm.GetString() ?? "") : ""
                    ), currentDay),
                    _ => new { ok = true, publicityRecorded = true }
                };

                await Reply(res, 200, new { result, revision = engine.Coordinator.Revision });
                return true;
            }

            return false;
        }
        catch (RunConflictException ex)
        {
            await Reply(res, 409, new { error = ex.Message });
            return true;
        }
        catch (KeyNotFoundException ex)
        {
            await Reply(res, 404, new { error = ex.Message });
            return true;
        }
        catch (Exception ex) when (ex is ArgumentException or InvalidOperationException)
        {
            await Reply(res, 400, new { error = ex.Message });
            return true;
        }
    }

    private static async Task Reply(HttpListenerResponse response, int statusCode, object payload)
    {
        var bytes = JsonSerializer.SerializeToUtf8Bytes(payload);
        response.StatusCode = statusCode;
        response.ContentType = "application/json; charset=utf-8";
        response.ContentLength64 = bytes.Length;
        await response.OutputStream.WriteAsync(bytes);
        response.Close();
    }

    private static async Task<JsonElement?> ReadJsonBodyAsync(HttpListenerRequest req)
    {
        if (!req.HasEntityBody) return null;
        using var reader = new StreamReader(req.InputStream, req.ContentEncoding);
        var text = await reader.ReadToEndAsync();
        if (string.IsNullOrWhiteSpace(text)) return null;
        using var doc = JsonDocument.Parse(text);
        return doc.RootElement.Clone();
    }

    public void Dispose()
    {
        if (_realtime is not null)
        {
            _realtime.ActivityReported -= HandleActivityReported;
        }
        try { _cts.Cancel(); } catch { }
        try { _realtimeWorker?.Wait(TimeSpan.FromSeconds(2)); } catch { }
        _cts.Dispose();
    }
}
