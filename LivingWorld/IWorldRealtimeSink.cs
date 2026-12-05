using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;

namespace MiraverseOSx.LivingWorld;

public sealed record WorldTickNotification(
    string RunId,
    object Clock,
    object Date,
    int LivingCitizens,
    object? Briefing,
    long TimestampUnixMs
);

public sealed record WorldEventNotification(
    string RunId,
    string Kind,
    string Title,
    string Description,
    string? CharacterId,
    long TimestampUnixMs
);

public sealed record ActivityResultNotification(
    string ActivityId,
    string? CharacterId,
    bool Completed,
    double Score,
    string Summary,
    Dictionary<string, object?>? Metrics,
    long TimestampUnixMs
);

/// <summary>
/// Decoupled real-time event sink implemented by the SignalR WorldRealtimeServer.
/// Keeps the LivingWorld engine independent of ASP.NET Core for lightweight unit tests.
/// </summary>
public interface IWorldRealtimeSink
{
    event System.Action<ActivityResultNotification>? ActivityReported;
    Task BroadcastWorldTickAsync(WorldTickNotification payload, CancellationToken ct = default);
    Task BroadcastWorldEventAsync(WorldEventNotification payload, CancellationToken ct = default);
}
