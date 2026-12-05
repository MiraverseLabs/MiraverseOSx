using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.SignalR;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using MiraverseOSx.LivingWorld;

namespace MiraverseOSx.Realtime;

public sealed record CorrespondencePayload(
    string Channel,
    string Sender,
    string Subject,
    string Preview,
    string? AppId,
    long TimestampUnixMs
);

public sealed record NotificationPayload(
    string Id,
    string Severity,
    string Title,
    string Message,
    string? AppId,
    long TimestampUnixMs
);

/// <summary>
/// Authoritative SignalR hub for real-time MiraverseOSx world events,
/// incoming correspondence, desktop notifications, and Phaser activity outcomes.
/// </summary>
public sealed class WorldHub : Hub
{
    public static event Action<ActivityResultNotification>? ActivityReported;

    public async Task SubscribeToRun(string runId)
    {
        if (string.IsNullOrWhiteSpace(runId)) return;
        await Groups.AddToGroupAsync(Context.ConnectionId, $"run:{runId}");
    }

    public async Task UnsubscribeFromRun(string runId)
    {
        if (string.IsNullOrWhiteSpace(runId)) return;
        await Groups.RemoveFromGroupAsync(Context.ConnectionId, $"run:{runId}");
    }

    public async Task<ActivityResultNotification> ReportActivityResult(
        string activityId,
        string? characterId,
        bool completed,
        double score,
        string summary,
        Dictionary<string, object?>? metrics)
    {
        var payload = new ActivityResultNotification(
            string.IsNullOrWhiteSpace(activityId) ? "unknown" : activityId.Trim(),
            characterId,
            completed,
            score,
            summary ?? string.Empty,
            metrics,
            DateTimeOffset.UtcNow.ToUnixTimeMilliseconds());

        ActivityReported?.Invoke(payload);
        await Clients.All.SendAsync("ActivityResult", payload);
        return payload;
    }

    public Task<object> Ping()
    {
        return Task.FromResult<object>(new
        {
            ok = true,
            service = "miraverse-signalr",
            serverTimeUnixMs = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()
        });
    }
}

/// <summary>
/// Lightweight embedded Kestrel SignalR server (/hubs/world) running alongside the
/// local MiraverseOSx host so WebSockets work cleanly without altering existing HttpListener routes.
/// </summary>
public sealed class WorldRealtimeServer : IWorldRealtimeSink, IDisposable
{
    private readonly WebApplication _app;
    private readonly IHubContext<WorldHub> _hubContext;
    private readonly int _port;
    private bool _started;

    public event Action<ActivityResultNotification>? ActivityReported
    {
        add => WorldHub.ActivityReported += value;
        remove => WorldHub.ActivityReported -= value;
    }

    public WorldRealtimeServer(int port = 5005)
    {
        _port = port;
        var builder = WebApplication.CreateBuilder(new WebApplicationOptions
        {
            Args = Array.Empty<string>()
        });

        builder.Logging.ClearProviders();
        builder.WebHost.UseUrls($"http://127.0.0.1:{_port}");

        builder.Services.AddSignalR();
        builder.Services.AddCors(options =>
        {
            options.AddPolicy("MiraverseLocal", policy =>
            {
                policy
                    .SetIsOriginAllowed(origin =>
                    {
                        if (string.IsNullOrEmpty(origin)) return true;
                        return Uri.TryCreate(origin, UriKind.Absolute, out var uri)
                            && uri.Scheme == "http"
                            && (uri.Host == "localhost" || uri.Host == "127.0.0.1" || uri.Host == "[::1]");
                    })
                    .AllowAnyHeader()
                    .AllowAnyMethod()
                    .AllowCredentials();
            });
        });

        _app = builder.Build();
        _app.UseCors("MiraverseLocal");
        _app.MapGet("/hubs/health", () => new
        {
            ok = true,
            service = "miraverse-signalr",
            hub = "/hubs/world",
            port = _port
        });
        _app.MapHub<WorldHub>("/hubs/world");

        _hubContext = _app.Services.GetRequiredService<IHubContext<WorldHub>>();
    }

    public int Port => _port;

    public void StartInBackground()
    {
        if (_started) return;
        _started = true;
        _ = Task.Run(async () =>
        {
            try
            {
                await _app.StartAsync();
                Console.WriteLine($"[SignalR] Real-time WorldHub listening on http://127.0.0.1:{_port}/hubs/world");
            }
            catch (Exception ex)
            {
                Console.WriteLine($"[SignalR Warning] Could not start WorldHub on port {_port}: {ex.Message}");
            }
        });
    }

    public Task BroadcastWorldTickAsync(WorldTickNotification payload, CancellationToken ct = default) =>
        SafeSendAsync("WorldTick", payload, ct);

    public Task BroadcastWorldEventAsync(WorldEventNotification payload, CancellationToken ct = default) =>
        SafeSendAsync("WorldEvent", payload, ct);

    public Task BroadcastCorrespondenceAsync(CorrespondencePayload payload, CancellationToken ct = default) =>
        SafeSendAsync("Correspondence", payload, ct);

    public Task BroadcastNotificationAsync(NotificationPayload payload, CancellationToken ct = default) =>
        SafeSendAsync("Notification", payload, ct);

    public Task BroadcastActivityResultAsync(ActivityResultNotification payload, CancellationToken ct = default) =>
        SafeSendAsync("ActivityResult", payload, ct);

    private async Task SafeSendAsync(string method, object payload, CancellationToken ct)
    {
        if (!_started) return;
        try
        {
            await _hubContext.Clients.All.SendAsync(method, payload, ct);
        }
        catch
        {
            // Never let a SignalR broadcast failure interrupt the authoritative simulation tick.
        }
    }

    public void Dispose()
    {
        try
        {
            using var cts = new CancellationTokenSource(TimeSpan.FromSeconds(2));
            _app.StopAsync(cts.Token).GetAwaiter().GetResult();
            _app.DisposeAsync().AsTask().GetAwaiter().GetResult();
        }
        catch { }
    }
}
