using System;
using System.Collections.Generic;
using System.Linq;

namespace MiraverseOSx.LivingWorld;

public enum EventProtectionClass
{
    /// <summary>NPC routines, births, economy, weather, institutional decisions. Continues offline.</summary>
    IndependentWorldEvent,
    /// <summary>Offers, correspondence, invitations sent to the player. Queued without assuming participation.</summary>
    PlayerInvitation,
    /// <summary>Marriage, enrollment, job acceptance, contracts, major purchases, consequential magical choices. Never auto-applied offline.</summary>
    ProtectedPlayerDecision
}

public sealed record ScheduledWorldEvent(
    string EventId,
    long DueMinute,
    string Kind,
    EventProtectionClass ProtectionClass = EventProtectionClass.IndependentWorldEvent,
    int Priority = 100,
    int? RecurrenceMinutes = null,
    string? IdempotencyKey = null,
    IReadOnlyDictionary<string, object?>? Payload = null);

/// <summary>
/// Chronological due-event scheduler with idempotency deduplication and optional recurrence.
/// </summary>
public sealed class WorldScheduler
{
    private readonly List<(long Sequence, ScheduledWorldEvent Event)> _pending = new();
    private readonly HashSet<string> _seenIdempotencyKeys = new(StringComparer.Ordinal);
    private long _sequence;

    public int PendingCount => _pending.Count;

    public bool Schedule(ScheduledWorldEvent worldEvent)
    {
        ArgumentNullException.ThrowIfNull(worldEvent);
        if (string.IsNullOrWhiteSpace(worldEvent.EventId))
            throw new ArgumentException("EventId is required.", nameof(worldEvent));
        if (worldEvent.DueMinute < 0)
            throw new ArgumentOutOfRangeException(nameof(worldEvent), "DueMinute cannot be negative.");
        if (worldEvent.RecurrenceMinutes is <= 0)
            throw new ArgumentOutOfRangeException(nameof(worldEvent), "RecurrenceMinutes must be positive when specified.");

        if (!string.IsNullOrWhiteSpace(worldEvent.IdempotencyKey))
        {
            if (!_seenIdempotencyKeys.Add(worldEvent.IdempotencyKey))
                return false;
        }

        _pending.Add((++_sequence, worldEvent));
        return true;
    }

    public bool Cancel(string eventId)
    {
        var idx = _pending.FindIndex(x => x.Event.EventId == eventId);
        if (idx < 0) return false;
        _pending.RemoveAt(idx);
        return true;
    }

    public IReadOnlyList<ScheduledWorldEvent> PeekDue(long currentElapsedMinute)
    {
        return _pending
            .Where(x => x.Event.DueMinute <= currentElapsedMinute)
            .OrderBy(x => x.Event.DueMinute)
            .ThenBy(x => x.Event.Priority)
            .ThenBy(x => x.Sequence)
            .Select(x => x.Event)
            .ToList();
    }

    public IReadOnlyList<ScheduledWorldEvent> DequeueDue(long currentElapsedMinute)
    {
        var due = _pending
            .Where(x => x.Event.DueMinute <= currentElapsedMinute)
            .OrderBy(x => x.Event.DueMinute)
            .ThenBy(x => x.Event.Priority)
            .ThenBy(x => x.Sequence)
            .ToList();

        if (due.Count == 0) return Array.Empty<ScheduledWorldEvent>();

        var dueSet = due.Select(d => d.Sequence).ToHashSet();
        _pending.RemoveAll(x => dueSet.Contains(x.Sequence));

        var result = new List<ScheduledWorldEvent>(due.Count);
        foreach (var item in due)
        {
            var ev = item.Event;
            result.Add(ev);

            if (ev.RecurrenceMinutes is int interval && interval > 0)
            {
                var nextDue = ev.DueMinute + interval;
                var nextEvent = ev with
                {
                    DueMinute = nextDue,
                    IdempotencyKey = string.IsNullOrWhiteSpace(ev.IdempotencyKey)
                        ? null
                        : $"{ev.IdempotencyKey}@{nextDue}"
                };
                Schedule(nextEvent);
            }
        }

        return result;
    }
}
