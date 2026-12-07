using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Net;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.Data.Sqlite;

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
    private readonly ConcurrentDictionary<string, List<SocialPostRecord>> _socialPostsByRun = new(StringComparer.Ordinal);
    private readonly object _socialLock = new();
    private readonly ConcurrentDictionary<string, List<WorkflowRecord>> _workflowsByRun = new(StringComparer.Ordinal);
    private readonly object _workflowLock = new();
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
    internal event Action<PopulationEngine>? InstitutionalTick;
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
                    InstitutionalTick?.Invoke(engine);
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
                string? requestedRunId = query["runId"];
                long requestedInitial = RealtimeAnchor.DefaultInitialMinutes;
                if (method == "POST")
                {
                    var body = await ReadJsonBodyAsync(req);
                    if (body is { ValueKind: JsonValueKind.Object } cb)
                    {
                        if (cb.TryGetProperty("runId", out var rProp) && rProp.ValueKind == JsonValueKind.String && !string.IsNullOrWhiteSpace(rProp.GetString()))
                            requestedRunId = rProp.GetString();
                        if (cb.TryGetProperty("initialMinutes", out var imProp) && imProp.TryGetInt64(out var parsedMin))
                            requestedInitial = Math.Max(0, parsedMin);
                    }
                }

                var runId = !string.IsNullOrWhiteSpace(requestedRunId) && _store.LoadRun(requestedRunId) is not null
                    ? requestedRunId
                    : EnsureLiveWorld(requestedInitial);
                var engine = GetOrLoadEngine(runId);
                var nowMs = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
                var anchor = engine.Coordinator.RealtimeAnchor;
                long elapsedMinutes = engine.Coordinator.Clock.ElapsedMinutes;
                long anchorUnixMs = anchor?.AnchorUnixMs ?? ((nowMs / RealtimeAnchor.MinuteMs) * RealtimeAnchor.MinuteMs);
                long anchorMinutes = Math.Min(elapsedMinutes, anchor?.AnchorMinutes ?? elapsedMinutes);
                await Reply(res, 200, new
                {
                    runId,
                    anchorUnixMs,
                    anchorMinutes,
                    elapsedMinutes,
                    stepMinutes = engine.Coordinator.Clock.StepMinutes,
                    clock = engine.Coordinator.Clock.ToState(),
                    date = engine.Coordinator.CurrentDate(),
                    realtime = anchor is not null,
                    remainingMinutes = anchor?.RemainingMinutes(elapsedMinutes, nowMs) ?? 0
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
                    var rec = _store.LoadRun(runId);
                    await Reply(res, 200, new
                    {
                        run = BuildRunEnvelope(rec, engine),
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

            // Social feed, recommendations, schedule optimization & institutional workflows
            if (clean == "social/feed" && method == "GET")
            {
                var runId = string.IsNullOrWhiteSpace(query["runId"]) ? EnsureLiveWorld() : query["runId"]!;
                var realm = query["realm"];
                var engine = GetOrLoadEngine(runId);
                var date = engine.Coordinator.CurrentDate();
                var posts = SyncAndFilterSocialPosts(runId, engine, realm);
                var pulse = engine.LivingCitizens
                    .Where(c => string.IsNullOrWhiteSpace(realm) || string.Equals(c.Realm, realm, StringComparison.OrdinalIgnoreCase))
                    .Take(16)
                    .Select(c => new
                    {
                        characterId = c.CharacterId,
                        name = c.PublicDisplayName,
                        realm = c.Realm,
                        occupation = c.PrimaryOccupation,
                        activity = c.Activity
                    })
                    .ToList();
                await Reply(res, 200, new
                {
                    runId,
                    elapsedMinutes = engine.Coordinator.Clock.ElapsedMinutes,
                    worldDate = $"{date.Month} {date.Day}, Year {date.Year}",
                    posts,
                    pulse
                });
                return true;
            }
            if (clean == "social/like" && method == "POST")
            {
                var body = await ReadJsonBodyAsync(req);
                if (body is not { ValueKind: JsonValueKind.Object } lb)
                {
                    await Reply(res, 400, new { error = "JSON body required." });
                    return true;
                }
                var runId = lb.TryGetProperty("runId", out var rp) && rp.ValueKind == JsonValueKind.String && !string.IsNullOrWhiteSpace(rp.GetString())
                    ? rp.GetString()!
                    : EnsureLiveWorld();
                var postId = lb.TryGetProperty("postId", out var pp) ? pp.GetString() ?? "" : "";
                var engine = GetOrLoadEngine(runId);
                var updated = ToggleSocialPostLike(runId, engine, postId);
                if (updated is null)
                {
                    await Reply(res, 404, new { error = "Social post not found." });
                    return true;
                }
                await Reply(res, 200, new { post = updated });
                return true;
            }
            if (clean == "social/comment" && method == "POST")
            {
                var body = await ReadJsonBodyAsync(req);
                if (body is not { ValueKind: JsonValueKind.Object } cb)
                {
                    await Reply(res, 400, new { error = "JSON body required." });
                    return true;
                }
                var runId = cb.TryGetProperty("runId", out var rp) && rp.ValueKind == JsonValueKind.String && !string.IsNullOrWhiteSpace(rp.GetString())
                    ? rp.GetString()!
                    : EnsureLiveWorld();
                var postId = cb.TryGetProperty("postId", out var pp) ? pp.GetString() ?? "" : "";
                var text = cb.TryGetProperty("text", out var tp) ? (tp.GetString() ?? "").Trim() : "";
                var authorName = cb.TryGetProperty("authorName", out var ap) && !string.IsNullOrWhiteSpace(ap.GetString())
                    ? ap.GetString()!.Trim()
                    : "Citizen";
                if (string.IsNullOrWhiteSpace(text))
                {
                    await Reply(res, 400, new { error = "Comment text is required." });
                    return true;
                }
                var engine = GetOrLoadEngine(runId);
                var updated = AddSocialPostComment(runId, engine, postId, text, authorName);
                if (updated is null)
                {
                    await Reply(res, 404, new { error = "Social post not found." });
                    return true;
                }
                await Reply(res, 200, new { post = updated });
                return true;
            }
            if (clean == "recommendations" && method == "GET")
            {
                var runId = string.IsNullOrWhiteSpace(query["runId"]) ? EnsureLiveWorld() : query["runId"]!;
                var characterId = query["characterId"] ?? "";
                var engine = GetOrLoadEngine(runId);
                await Reply(res, 200, new
                {
                    runId,
                    recommendations = BuildRecommendations(engine, characterId)
                });
                return true;
            }
            if (clean == "schedule/optimize" && method == "POST")
            {
                var body = await ReadJsonBodyAsync(req);
                if (body is not { ValueKind: JsonValueKind.Object } sb)
                {
                    await Reply(res, 400, new { error = "JSON body required." });
                    return true;
                }
                var runId = sb.TryGetProperty("runId", out var rp) && rp.ValueKind == JsonValueKind.String && !string.IsNullOrWhiteSpace(rp.GetString())
                    ? rp.GetString()!
                    : EnsureLiveWorld();
                var engine = GetOrLoadEngine(runId);
                var result = OptimizeInstitutionalSchedule(sb);
                await Reply(res, 200, new { result, revision = engine.Coordinator.Revision });
                return true;
            }
            if (clean == "workflows")
            {
                if (method == "GET")
                {
                    var runId = string.IsNullOrWhiteSpace(query["runId"]) ? EnsureLiveWorld() : query["runId"]!;
                    GetOrLoadEngine(runId);
                    List<WorkflowRecord> list;
                    lock (_workflowLock)
                    {
                        list = _workflowsByRun.TryGetValue(runId, out var existing) ? existing.ToList() : new List<WorkflowRecord>();
                    }
                    await Reply(res, 200, new { runId, workflows = list });
                    return true;
                }
                if (method == "POST")
                {
                    var body = await ReadJsonBodyAsync(req);
                    if (body is not { ValueKind: JsonValueKind.Object } wb)
                    {
                        await Reply(res, 400, new { error = "JSON body required." });
                        return true;
                    }
                    var runId = wb.TryGetProperty("runId", out var rp) && rp.ValueKind == JsonValueKind.String && !string.IsNullOrWhiteSpace(rp.GetString())
                        ? rp.GetString()!
                        : EnsureLiveWorld();
                    var engine = GetOrLoadEngine(runId);
                    var wf = TransitionWorkflow(runId, engine, wb);
                    await Reply(res, 200, new { result = wf, revision = engine.Coordinator.Revision });
                    return true;
                }
            }

            // Entertainment Industry routes (matching livingWorldLink.ts & entertainmentApi.ts contracts)
            if (method == "GET" && clean is "organizations" or "projects" or "charts" or "royalties" or "rights" or "licensing" or "media" or "memberships" or "bookings" or "tours" or "broadcasting" or "campaigns" or "awards")
            {
                string runId = req.QueryString["runId"] ?? EnsureLiveWorld();
                var projection = _entertainment.GetResourceProjection(runId, clean);
                if (projection is not null)
                {
                    await Reply(res, 200, projection);
                    return true;
                }
            }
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
            if (method == "POST" && clean is "artists" or "music" or "releases" or "concerts" or "auditions" or "contracts" or "productions" or "projects" or "tickets" or "publicity" or "entertainment/activity-result")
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
                    "productions" or "projects" => _entertainment.ManageProduction(runId, pb, currentDay),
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
                    "publicity" => RecordPublicityEvent(engine, pb),
                    _ => new { ok = true }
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

    private static object BuildRunEnvelope(LivingWorldRunRecord? rec, PopulationEngine engine)
    {
        var citizens = engine.Citizens.ToDictionary(
            c => c.CharacterId,
            c => (object)new
            {
                id = c.CharacterId,
                characterId = c.CharacterId,
                name = c.PublicDisplayName,
                realm = c.Realm,
                occupation = c.PrimaryOccupation,
                activity = c.Activity,
                balance = c.Balance,
                savings = c.Savings
            });

        object calendarObj = engine.Coordinator.Calendar;
        if (rec is not null && !string.IsNullOrWhiteSpace(rec.CalendarJson))
        {
            try { calendarObj = JsonSerializer.Deserialize<JsonElement>(rec.CalendarJson); } catch { }
        }

        var stateMap = new Dictionary<string, object?> { ["citizens"] = citizens };
        if (rec is not null && !string.IsNullOrWhiteSpace(rec.StateJson))
        {
            try
            {
                using var doc = JsonDocument.Parse(rec.StateJson);
                if (doc.RootElement.ValueKind == JsonValueKind.Object)
                {
                    foreach (var prop in doc.RootElement.EnumerateObject())
                    {
                        if (!string.Equals(prop.Name, "citizens", StringComparison.OrdinalIgnoreCase))
                        {
                            stateMap[prop.Name] = prop.Value.Clone();
                        }
                    }
                }
            }
            catch { }
        }

        return new
        {
            run_id = rec?.RunId ?? engine.Coordinator.RunId,
            RunId = rec?.RunId ?? engine.Coordinator.RunId,
            name = rec?.Name ?? "Living World",
            Name = rec?.Name ?? "Living World",
            revision = rec?.Revision ?? engine.Coordinator.Revision,
            Revision = rec?.Revision ?? engine.Coordinator.Revision,
            status = rec?.Status ?? "active",
            Status = rec?.Status ?? "active",
            updatedAt = rec?.UpdatedAt ?? DateTimeOffset.UtcNow.ToString("O"),
            UpdatedAt = rec?.UpdatedAt ?? DateTimeOffset.UtcNow.ToString("O"),
            calendar = calendarObj,
            state = stateMap
        };
    }

    private sealed class SocialCommentRecord
    {
        public string id { get; set; } = "";
        public string authorName { get; set; } = "";
        public string text { get; set; } = "";
        public string worldTime { get; set; } = "";
    }

    private sealed class SocialPostRecord
    {
        public string id { get; set; } = "";
        public string authorId { get; set; } = "";
        public string authorName { get; set; } = "";
        public string handle { get; set; } = "";
        public string realm { get; set; } = "";
        public string occupation { get; set; } = "";
        public string employer { get; set; } = "";
        public string activity { get; set; } = "";
        public string body { get; set; } = "";
        public List<string> tags { get; set; } = new();
        public long elapsedMinutes { get; set; }
        public long day { get; set; }
        public string worldTime { get; set; } = "";
        public string worldDate { get; set; } = "";
        public int likes { get; set; }
        public bool likedByPlayer { get; set; }
        public List<SocialCommentRecord> comments { get; set; } = new();
        public string source { get; set; } = "living-world";
    }

    private List<SocialPostRecord> SyncAndFilterSocialPosts(string runId, PopulationEngine engine, string? realm)
    {
        var date = engine.Coordinator.CurrentDate();
        long day = engine.Coordinator.Clock.DayIndex;
        long elapsed = engine.Coordinator.Clock.ElapsedMinutes;
        string worldTime = $"{engine.Coordinator.Clock.Hour:00}:{engine.Coordinator.Clock.Minute:00}";
        string worldDate = $"{date.Month} {date.Day}, Year {date.Year}";

        lock (_socialLock)
        {
            var list = _socialPostsByRun.GetOrAdd(runId, _ => new List<SocialPostRecord>());
            var existingIds = new HashSet<string>(list.Select(p => p.id), StringComparer.Ordinal);
            var candidates = engine.LivingCitizens
                .OrderByDescending(c => Math.Abs(HashCode.Combine(c.CharacterId, day)))
                .Take(24)
                .ToList();

            foreach (var c in candidates)
            {
                string postId = $"lw-{runId[..Math.Min(8, runId.Length)]}-{c.CharacterId}-d{day}";
                if (existingIds.Contains(postId)) continue;

                string displayName = c.PublicDisplayName;
                string slug = new string(displayName.ToLowerInvariant().Where(char.IsLetterOrDigit).ToArray());
                if (string.IsNullOrEmpty(slug)) slug = c.CharacterId.ToLowerInvariant();
                string occ = string.IsNullOrWhiteSpace(c.PrimaryOccupation) ? "Resident" : c.PrimaryOccupation;
                string emp = string.IsNullOrWhiteSpace(c.Workplace) ? c.Realm : c.Workplace;
                string act = string.IsNullOrWhiteSpace(c.Activity) ? "Out in the district" : c.Activity;
                string body = !string.IsNullOrWhiteSpace(c.LastDecisionReason)
                    ? $"{act} in {c.Realm}. {c.LastDecisionReason}"
                    : $"{act} around {c.Realm} ({occ} · {emp}).";

                list.Add(new SocialPostRecord
                {
                    id = postId,
                    authorId = c.CharacterId,
                    authorName = displayName,
                    handle = $"@{slug}",
                    realm = c.Realm,
                    occupation = occ,
                    employer = emp,
                    activity = act,
                    body = body,
                    tags = new List<string> { c.Realm.ToLowerInvariant(), act.ToLowerInvariant().Replace(' ', '-') },
                    elapsedMinutes = elapsed,
                    day = day,
                    worldTime = worldTime,
                    worldDate = worldDate,
                    likes = Math.Abs(HashCode.Combine(postId)) % 14 + 1,
                    likedByPlayer = false,
                    comments = new List<SocialCommentRecord>(),
                    source = "living-world"
                });
                existingIds.Add(postId);
            }

            if (list.Count > 120)
            {
                list.RemoveRange(0, list.Count - 120);
            }

            return list
                .Where(p => string.IsNullOrWhiteSpace(realm) || string.Equals(p.realm, realm, StringComparison.OrdinalIgnoreCase))
                .OrderByDescending(p => p.elapsedMinutes)
                .ThenBy(p => p.authorName, StringComparer.OrdinalIgnoreCase)
                .Take(24)
                .ToList();
        }
    }

    private SocialPostRecord? ToggleSocialPostLike(string runId, PopulationEngine engine, string postId)
    {
        SyncAndFilterSocialPosts(runId, engine, null);
        lock (_socialLock)
        {
            if (!_socialPostsByRun.TryGetValue(runId, out var list)) return null;
            var post = list.FirstOrDefault(p => p.id == postId);
            if (post is null) return null;
            post.likedByPlayer = !post.likedByPlayer;
            post.likes = Math.Max(0, post.likes + (post.likedByPlayer ? 1 : -1));
            return post;
        }
    }

    private SocialPostRecord? AddSocialPostComment(string runId, PopulationEngine engine, string postId, string text, string authorName)
    {
        SyncAndFilterSocialPosts(runId, engine, null);
        string worldTime = $"{engine.Coordinator.Clock.Hour:00}:{engine.Coordinator.Clock.Minute:00}";
        lock (_socialLock)
        {
            if (!_socialPostsByRun.TryGetValue(runId, out var list)) return null;
            var post = list.FirstOrDefault(p => p.id == postId);
            if (post is null) return null;
            post.comments.Add(new SocialCommentRecord
            {
                id = $"cmt-{Guid.NewGuid().ToString("N")[..8]}",
                authorName = authorName,
                text = text,
                worldTime = worldTime
            });
            return post;
        }
    }

    private object BuildRecommendations(PopulationEngine engine, string characterId)
    {
        var target = !string.IsNullOrWhiteSpace(characterId)
            ? engine.Citizens.FirstOrDefault(c => string.Equals(c.CharacterId, characterId, StringComparison.OrdinalIgnoreCase))
            : engine.LivingCitizens.FirstOrDefault();

        var careerRecs = new List<object>();
        if (File.Exists(_databasePath))
        {
            try
            {
                using var conn = new SqliteConnection($"Data Source={_databasePath};Mode=ReadOnly");
                conn.Open();
                using var cmd = conn.CreateCommand();
                cmd.CommandText = "SELECT id, name, archetype, description, primary_stat FROM Careers ORDER BY name LIMIT 12";
                using var r = cmd.ExecuteReader();
                int idx = 0;
                while (r.Read())
                {
                    string id = r.GetString(0);
                    string name = r.GetString(1);
                    string arch = r.IsDBNull(2) ? "General" : r.GetString(2);
                    double baseScore = 0.88 - (idx * 0.04);
                    if (target is not null && !string.IsNullOrWhiteSpace(target.PrimaryOccupation)
                        && name.Contains(target.PrimaryOccupation, StringComparison.OrdinalIgnoreCase))
                    {
                        baseScore = 0.96;
                    }
                    careerRecs.Add(new
                    {
                        canonicalId = id,
                        name,
                        archetype = arch,
                        matchScore = Math.Round(Math.Clamp(baseScore, 0.45, 0.99), 2)
                    });
                    idx++;
                }
            }
            catch { }
        }

        var socialRecs = engine.LivingCitizens
            .Where(c => target is null || !string.Equals(c.CharacterId, target.CharacterId, StringComparison.Ordinal))
            .Select(c =>
            {
                double sim = 0.52;
                if (target is not null)
                {
                    if (string.Equals(c.Realm, target.Realm, StringComparison.OrdinalIgnoreCase)) sim += 0.24;
                    if (!string.IsNullOrWhiteSpace(target.PrimaryOccupation) && string.Equals(c.PrimaryOccupation, target.PrimaryOccupation, StringComparison.OrdinalIgnoreCase)) sim += 0.16;
                }
                return new
                {
                    characterId = c.CharacterId,
                    name = c.PublicDisplayName,
                    realm = c.Realm,
                    similarity = Math.Round(Math.Clamp(sim, 0.3, 0.98), 2)
                };
            })
            .OrderByDescending(x => x.similarity)
            .Take(8)
            .ToList();

        return new
        {
            characterId = target?.CharacterId ?? characterId,
            name = target?.PublicDisplayName ?? "Citizen",
            careerRecommendations = careerRecs.Take(6).ToList(),
            socialRecommendations = socialRecs
        };
    }

    private static object OptimizeInstitutionalSchedule(JsonElement body)
    {
        string institution = body.TryGetProperty("institution", out var instEl) ? (instEl.GetString() ?? "Institution") : "Institution";
        int maxSlots = body.TryGetProperty("maxSlotsPerStaff", out var maxEl) && maxEl.TryGetInt32(out var ms) ? Math.Max(1, ms) : 4;

        var staffIds = new List<string>();
        if (body.TryGetProperty("staffIds", out var sArr) && sArr.ValueKind == JsonValueKind.Array)
        {
            foreach (var item in sArr.EnumerateArray())
            {
                var id = item.GetString();
                if (!string.IsNullOrWhiteSpace(id)) staffIds.Add(id);
            }
        }
        if (staffIds.Count == 0) staffIds.Add("PLAYER");

        var unavailable = new Dictionary<string, HashSet<string>>(StringComparer.OrdinalIgnoreCase);
        if (body.TryGetProperty("unavailable", out var unEl) && unEl.ValueKind == JsonValueKind.Object)
        {
            foreach (var prop in unEl.EnumerateObject())
            {
                var set = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
                if (prop.Value.ValueKind == JsonValueKind.Array)
                {
                    foreach (var v in prop.Value.EnumerateArray())
                    {
                        var sv = v.GetString();
                        if (!string.IsNullOrWhiteSpace(sv)) set.Add(sv);
                    }
                }
                unavailable[prop.Name] = set;
            }
        }

        var workload = staffIds.ToDictionary(id => id, _ => 0, StringComparer.Ordinal);
        var assignments = new List<object>();

        if (body.TryGetProperty("slots", out var slotsArr) && slotsArr.ValueKind == JsonValueKind.Array)
        {
            foreach (var slot in slotsArr.EnumerateArray())
            {
                string slotId = slot.TryGetProperty("slotId", out var sid) ? (sid.GetString() ?? Guid.NewGuid().ToString("N")[..6]) : "slot";
                string label = slot.TryGetProperty("label", out var lbl) ? (lbl.GetString() ?? slotId) : slotId;
                string period = slot.TryGetProperty("period", out var per) ? (per.GetString() ?? "shift") : "shift";
                int reqCount = slot.TryGetProperty("requiredStaff", out var reqEl) && reqEl.TryGetInt32(out var rc) ? Math.Max(1, rc) : 1;

                var chosen = staffIds
                    .Where(s => workload[s] < maxSlots && (!unavailable.TryGetValue(s, out var blocked) || !blocked.Contains(slotId)))
                    .OrderBy(s => workload[s])
                    .ThenBy(s => s, StringComparer.Ordinal)
                    .Take(reqCount)
                    .ToList();

                foreach (var c in chosen) workload[c]++;

                assignments.Add(new
                {
                    slotId,
                    label,
                    period,
                    assignedStaff = chosen
                });
            }
        }

        int minLoad = workload.Values.Count > 0 ? workload.Values.Min() : 0;
        int maxLoad = workload.Values.Count > 0 ? workload.Values.Max() : 0;

        return new
        {
            status = "optimal",
            institution,
            assignments,
            workloadByStaff = workload,
            workloadSpread = maxLoad - minLoad
        };
    }

    private sealed class WorkflowRecord
    {
        public string workflowId { get; set; } = "";
        public string domain { get; set; } = "application";
        public string subjectId { get; set; } = "";
        public string institution { get; set; } = "";
        public string title { get; set; } = "";
        public string state { get; set; } = "draft";
        public string updatedAt { get; set; } = "";
    }

    private WorkflowRecord TransitionWorkflow(string runId, PopulationEngine engine, JsonElement body)
    {
        string? wfId = body.TryGetProperty("workflowId", out var wEl) ? wEl.GetString() : null;
        string domain = body.TryGetProperty("domain", out var dEl) ? (dEl.GetString() ?? "application") : "application";
        string trigger = body.TryGetProperty("trigger", out var tEl) ? (tEl.GetString() ?? "submit").ToLowerInvariant() : "submit";
        string subjectId = body.TryGetProperty("subjectId", out var sEl) ? (sEl.GetString() ?? "PLAYER") : "PLAYER";
        string institution = body.TryGetProperty("institution", out var iEl) ? (iEl.GetString() ?? "") : "";
        string title = body.TryGetProperty("title", out var tiEl) ? (tiEl.GetString() ?? $"{domain} Workflow") : $"{domain} Workflow";

        WorkflowRecord? record;
        lock (_workflowLock)
        {
            var list = _workflowsByRun.GetOrAdd(runId, _ => new List<WorkflowRecord>());
            record = (!string.IsNullOrWhiteSpace(wfId) ? list.FirstOrDefault(w => w.workflowId == wfId) : null)
                ?? list.FirstOrDefault(w => w.domain == domain && w.subjectId == subjectId && w.institution == institution && w.state != "approved" && w.state != "rejected");

            if (record is null)
            {
                record = new WorkflowRecord
                {
                    workflowId = string.IsNullOrWhiteSpace(wfId) ? Guid.NewGuid().ToString() : wfId!,
                    domain = domain,
                    subjectId = subjectId,
                    institution = institution,
                    title = title,
                    state = "draft"
                };
                list.Add(record);
            }

            record.state = trigger switch
            {
                "submit" => "submitted",
                "review" or "start_review" => "under_review",
                "approve" or "complete" => "approved",
                "reject" or "decline" => "rejected",
                _ => record.state == "draft" ? "submitted" : "under_review"
            };
            record.updatedAt = DateTimeOffset.UtcNow.ToString("O");
        }

        engine.AddEvent($"Workflow: {record.title}", "institutional", $"{record.institution} {record.domain} workflow moved to '{record.state}'.");
        return record;
    }

    private static object RecordPublicityEvent(PopulationEngine engine, JsonElement body)
    {
        string title = body.TryGetProperty("title", out var t) ? (t.GetString() ?? "Publicity Campaign") : "Publicity Campaign";
        string desc = body.TryGetProperty("summary", out var s) ? (s.GetString() ?? "Entertainment publicity release recorded.") : "Entertainment publicity release recorded.";
        engine.AddEvent($"Publicity: {title}", "entertainment", desc);
        return new { ok = true, publicityRecorded = true, title };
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
