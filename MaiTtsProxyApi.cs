using System;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Net.Http;
using System.Text;
using System.Threading;
using System.Threading.Tasks;

namespace MiraverseOSx;

/// <summary>
/// Localhost-only reverse proxy for the MAI Local TTS Python service (127.0.0.1:5015).
/// Keeps speech synthesis completely decoupled from the Mesa simulation tick.
/// </summary>
internal sealed class MaiTtsProxyApi : IDisposable
{
    private const int DefaultPort = 5015;
    private static readonly HttpClient ProxyClient = new() { Timeout = TimeSpan.FromMinutes(3) };
    private readonly string _repoRoot;
    private readonly int _port;
    private readonly object _launchLock = new();
    private Process? _serviceProcess;

    public MaiTtsProxyApi(string repoRoot, int port = DefaultPort)
    {
        _repoRoot = repoRoot;
        _port = port;
    }

    private static bool AllowedOrigin(string? origin, int hostPort)
    {
        if (string.IsNullOrEmpty(origin)) return true;
        return Uri.TryCreate(origin, UriKind.Absolute, out var uri)
            && uri.Scheme == "http"
            && (uri.Host == "localhost" || uri.Host == "127.0.0.1" || uri.Host == "[::1]")
            && (uri.Port == hostPort || uri.Port is >= 3000 and <= 3099);
    }

    public void EnsureStartedInBackground()
    {
        lock (_launchLock)
        {
            if (_serviceProcess != null && !_serviceProcess.HasExited) return;
            string scriptPath = Path.Combine(_repoRoot, "mai_tts", "server.py");
            if (!File.Exists(scriptPath)) return;

            string speechPython = Path.Combine(_repoRoot, ".venv-tts", "Scripts", "python.exe");
            string venvPython = Path.Combine(_repoRoot, ".venv", "Scripts", "python.exe");
            string? configuredPython = Environment.GetEnvironmentVariable("MIRAVERSE_MAI_TTS_PYTHON");
            string pythonExe = !string.IsNullOrWhiteSpace(configuredPython) ? configuredPython
                : File.Exists(speechPython) ? speechPython
                : File.Exists(venvPython) ? venvPython : "python";

            try
            {
                var psi = new ProcessStartInfo
                {
                    FileName = pythonExe,
                    Arguments = $"\"{scriptPath}\" --host 127.0.0.1 --port {_port}",
                    WorkingDirectory = _repoRoot,
                    UseShellExecute = false,
                    CreateNoWindow = true,
                    RedirectStandardOutput = false,
                    RedirectStandardError = false,
                };
                _serviceProcess = Process.Start(psi);
                Console.WriteLine($"[MAI-TTS] Launched local speech service on port {_port}.");
            }
            catch (Exception ex)
            {
                Console.WriteLine($"[MAI-TTS] Could not auto-start local speech service: {ex.Message}");
            }
        }
    }

    public async Task<bool> Handle(HttpListenerContext context, string relPath)
    {
        if (!relPath.Equals("api/mai-tts", StringComparison.OrdinalIgnoreCase) &&
            !relPath.StartsWith("api/mai-tts/", StringComparison.OrdinalIgnoreCase))
        {
            return false;
        }

        var request = context.Request;
        var response = context.Response;
        response.Headers["X-Content-Type-Options"] = "nosniff";

        var origin = request.Headers["Origin"];
        var hostPort = request.Url?.Port ?? 5000;
        if (!request.IsLocal || !AllowedOrigin(origin, hostPort))
        {
            await WorldSaveApi.Reply(response, 403, new { ok = false, error = "MAI TTS API is restricted to the local Miraverse host." });
            return true;
        }

        if (!string.IsNullOrEmpty(origin))
        {
            response.Headers["Access-Control-Allow-Origin"] = origin;
            response.Headers["Vary"] = "Origin";
        }
        response.Headers["Access-Control-Allow-Methods"] = "GET, POST, DELETE, OPTIONS";
        response.Headers["Access-Control-Allow-Headers"] = "Content-Type";

        if (request.HttpMethod == "OPTIONS")
        {
            response.StatusCode = 204;
            response.Close();
            return true;
        }

        var targetUrl = $"http://127.0.0.1:{_port}/{relPath}{request.Url?.Query ?? ""}";
        try
        {
            using var forward = new HttpRequestMessage(new HttpMethod(request.HttpMethod), targetUrl);
            if (request.HasEntityBody)
            {
                using var ms = new MemoryStream();
                await request.InputStream.CopyToAsync(ms);
                forward.Content = new ByteArrayContent(ms.ToArray());
                forward.Content.Headers.TryAddWithoutValidation("Content-Type", request.ContentType ?? "application/json");
            }

            using var upstream = await ProxyClient.SendAsync(forward);
            var bytes = await upstream.Content.ReadAsByteArrayAsync();
            response.StatusCode = (int)upstream.StatusCode;
            response.ContentType = upstream.Content.Headers.ContentType?.ToString() ?? "application/json";
            response.ContentLength64 = bytes.Length;
            await response.OutputStream.WriteAsync(bytes, 0, bytes.Length);
            response.OutputStream.Close();
            return true;
        }
        catch (HttpRequestException)
        {
            // Try starting the service in the background and return graceful unavailable status
            EnsureStartedInBackground();
            await WorldSaveApi.Reply(response, 503, new
            {
                ok = false,
                error = "MAI local speech service is starting or offline. Text responses remain active.",
                offline = true
            });
            return true;
        }
        catch (Exception ex)
        {
            await WorldSaveApi.Reply(response, 500, new { ok = false, error = ex.Message });
            return true;
        }
    }

    public void Dispose()
    {
        lock (_launchLock)
        {
            try
            {
                if (_serviceProcess != null && !_serviceProcess.HasExited)
                {
                    _serviceProcess.Kill(entireProcessTree: true);
                    _serviceProcess.WaitForExit(5000);
                }
            }
            finally
            {
                _serviceProcess?.Dispose();
                _serviceProcess = null;
            }
        }
    }
}
