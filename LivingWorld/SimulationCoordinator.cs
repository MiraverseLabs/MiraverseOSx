using System;
using System.Collections.Generic;
using System.Text.Json;

namespace MiraverseOSx.LivingWorld;

public sealed record CoordinatorStepResult(
    long NewRevision,
    WorldClockState Clock,
    WorldDateInfo Date,
    int StepsExecuted,
    int DayRollovers,
    IReadOnlyList<ScheduledWorldEvent> ProcessedEvents,
    IReadOnlyList<ScheduledWorldEvent> DeferredProtectedEvents,
    IReadOnlyList<ScheduledWorldEvent> QueuedPlayerInvitations);

/// <summary>
/// Single authoritative simulation coordinator for native C# Living World runs.
/// Coordinates WorldClock, WorldScheduler, WorldRuleValidator, and transactional SQLite commits.
/// </summary>
public sealed class SimulationCoordinator
{
    private readonly LivingWorldStore _store;
    private readonly object _sync = new();

    public string RunId { get; }
    public long Revision { get; private set; }
    public WorldClock Clock { get; }
    public CalendarConfig Calendar { get; }
    public WorldScheduler Scheduler { get; } = new();
    public RealtimeAnchor? RealtimeAnchor { get; private set; }

    private readonly List<ScheduledWorldEvent> _pendingPlayerApprovals = new();
    private readonly List<ScheduledWorldEvent> _playerInvitations = new();
    private readonly List<LivingWorldTransactionRecord> _pendingTransactions = new();

    public IReadOnlyList<ScheduledWorldEvent> PendingPlayerApprovals => _pendingPlayerApprovals;
    public IReadOnlyList<ScheduledWorldEvent> PlayerInvitations => _playerInvitations;

    public event Action<ScheduledWorldEvent, WorldDateInfo>? OnEventProcessed;
    public event Action<WorldDateInfo>? OnNewDay;

    public SimulationCoordinator(
        LivingWorldStore store,
        string runId,
        WorldClock clock,
        CalendarConfig calendar,
        long revision = 0,
        RealtimeAnchor? realtimeAnchor = null)
    {
        _store = store ?? throw new ArgumentNullException(nameof(store));
        RunId = runId ?? throw new ArgumentNullException(nameof(runId));
        Clock = clock ?? throw new ArgumentNullException(nameof(clock));
        Calendar = calendar ?? throw new ArgumentNullException(nameof(calendar));
        CalendarCalculator.Validate(Calendar);
        Revision = revision;
        RealtimeAnchor = realtimeAnchor;
    }

    public static SimulationCoordinator CreateNew(
        LivingWorldStore store,
        string name,
        int stepMinutes = 30,
        long initialMinutes = 0,
        CalendarConfig? calendar = null,
        RealtimeAnchor? realtimeAnchor = null)
    {
        var cal = calendar ?? CalendarConfig.CreateDefault();
        CalendarCalculator.Validate(cal);
        var clock = new WorldClock(stepMinutes, initialMinutes, 0);
        var calJson = JsonSerializer.Serialize(cal);
        var stateJson = BuildStateJson(clock, cal, realtimeAnchor);
        var runId = store.CreateRun(name, calJson, stateJson);
        return new SimulationCoordinator(store, runId, clock, cal, revision: 0, realtimeAnchor: realtimeAnchor);
    }

    public WorldDateInfo CurrentDate(string realm = "", string affiliation = "")
        => CalendarCalculator.ComputeWorldDate(Clock.DayIndex, Clock.MinuteOfDay, Calendar, realm, affiliation);

    public CoordinatorStepResult AdvanceSteps(int steps, bool isCatchup = false, long? expectedRevision = null)
    {
        lock (_sync)
        {
            var check = WorldRuleValidator.ValidateManualStep(RealtimeAnchor is not null, isCatchup, steps);
            if (!check.IsValid) throw new InvalidOperationException(check.Error);

            var processed = new List<ScheduledWorldEvent>();
            var deferredProtected = new List<ScheduledWorldEvent>();
            var invitations = new List<ScheduledWorldEvent>();
            int dayRollovers = 0;

            for (int i = 0; i < steps; i++)
            {
                long prevDay = Clock.DayIndex;
                Clock.Advance();
                var nowDate = CurrentDate();

                var due = Scheduler.DequeueDue(Clock.ElapsedMinutes);
                foreach (var ev in due)
                {
                    var offlineCheck = WorldRuleValidator.ValidateOfflineEventExecution(ev, isCatchup);
                    if (!offlineCheck.IsValid)
                    {
                        _pendingPlayerApprovals.Add(ev);
                        deferredProtected.Add(ev);
                        continue;
                    }

                    if (ev.ProtectionClass == EventProtectionClass.PlayerInvitation)
                    {
                        _playerInvitations.Add(ev);
                        invitations.Add(ev);
                    }

                    processed.Add(ev);
                    OnEventProcessed?.Invoke(ev, nowDate);
                }

                if (Clock.DayIndex != prevDay)
                {
                    dayRollovers++;
                    OnNewDay?.Invoke(nowDate);
                }
            }

            CommitLocked(expectedRevision ?? Revision);
            return new CoordinatorStepResult(
                Revision,
                Clock.ToState(),
                CurrentDate(),
                steps,
                dayRollovers,
                processed,
                deferredProtected,
                invitations);
        }
    }

    /// <summary>
    /// Bounded, crash-safe offline catch-up matching realtime_world.py batching semantics.
    /// Commits atomically after one batch so closing mid-catch-up resumes cleanly with zero duplicates.
    /// </summary>
    public CoordinatorStepResult? AdvanceOfflineCatchupBatch(
        long nowUnixMs,
        int maxBatchMinutes = RealtimeAnchor.DefaultCatchupBatchMinutes)
    {
        lock (_sync)
        {
            if (RealtimeAnchor is null) return null;
            long remaining = RealtimeAnchor.RemainingMinutes(Clock.ElapsedMinutes, nowUnixMs);
            if (remaining <= 0) return null;

            long batchMinutes = maxBatchMinutes > 0 ? Math.Min(remaining, maxBatchMinutes) : remaining;
            int baseInterval = Clock.StepMinutes;
            long targetMinute = Clock.ElapsedMinutes + batchMinutes;

            var processed = new List<ScheduledWorldEvent>();
            var deferredProtected = new List<ScheduledWorldEvent>();
            var invitations = new List<ScheduledWorldEvent>();
            int stepsExecuted = 0;
            int dayRollovers = 0;

            try
            {
                while (Clock.ElapsedMinutes < targetMinute)
                {
                    int delta = (int)Math.Min(baseInterval, targetMinute - Clock.ElapsedMinutes);
                    long prevDay = Clock.DayIndex;
                    Clock.AdvanceBy(delta);
                    stepsExecuted++;
                    var nowDate = CurrentDate();

                    foreach (var ev in Scheduler.DequeueDue(Clock.ElapsedMinutes))
                    {
                        var offlineCheck = WorldRuleValidator.ValidateOfflineEventExecution(ev, isOfflineCatchup: true);
                        if (!offlineCheck.IsValid)
                        {
                            _pendingPlayerApprovals.Add(ev);
                            deferredProtected.Add(ev);
                            continue;
                        }

                        if (ev.ProtectionClass == EventProtectionClass.PlayerInvitation)
                        {
                            _playerInvitations.Add(ev);
                            invitations.Add(ev);
                        }

                        processed.Add(ev);
                        OnEventProcessed?.Invoke(ev, nowDate);
                    }

                    if (Clock.DayIndex != prevDay)
                    {
                        dayRollovers++;
                        OnNewDay?.Invoke(nowDate);
                    }
                }
            }
            finally
            {
                Clock.SetStepMinutes(baseInterval);
            }

            CommitLocked(Revision);
            return new CoordinatorStepResult(
                Revision,
                Clock.ToState(),
                CurrentDate(),
                stepsExecuted,
                dayRollovers,
                processed,
                deferredProtected,
                invitations);
        }
    }

    public (long NewRevision, bool WasInserted) RecordTransaction(TransactionProposal proposal, long? expectedRevision = null)
    {
        lock (_sync)
        {
            var check = WorldRuleValidator.ValidateTransaction(proposal);
            if (!check.IsValid) throw new ArgumentException(check.Error);

            var date = CurrentDate();
            var tx = new LivingWorldTransactionRecord(
                Guid.NewGuid().ToString(),
                RunId,
                proposal.CharacterId,
                Clock.TickCount,
                $"Year {date.Year} {date.Month} {date.Day} {date.Time}",
                proposal.Kind,
                proposal.Amount,
                proposal.BalanceAfter,
                proposal.SavingsAfter,
                proposal.Description,
                proposal.RequestId);

            _pendingTransactions.Add(tx);
            int inserted = CommitLocked(expectedRevision ?? Revision);
            return (Revision, inserted > 0);
        }
    }

    private int CommitLocked(long expectedRevision)
    {
        var calJson = JsonSerializer.Serialize(Calendar);
        var stateJson = BuildStateJson(Clock, Calendar, RealtimeAnchor);
        var batch = _pendingTransactions.ToArray();
        var (newRev, inserted) = _store.SaveRun(RunId, calJson, stateJson, batch, expectedRevision);
        Revision = newRev;
        _pendingTransactions.Clear();
        return inserted;
    }

    private static string BuildStateJson(WorldClock clock, CalendarConfig calendar, RealtimeAnchor? anchor)
    {
        var payload = new Dictionary<string, object?>
        {
            ["format_version"] = 1,
            ["clock"] = clock.ToState(),
            ["calendar"] = calendar,
            ["playing"] = false
        };
        if (anchor is not null)
        {
            payload["realtime"] = new Dictionary<string, long>
            {
                ["anchorUnixMs"] = anchor.AnchorUnixMs,
                ["anchorMinutes"] = anchor.AnchorMinutes
            };
        }
        return JsonSerializer.Serialize(payload);
    }
}
