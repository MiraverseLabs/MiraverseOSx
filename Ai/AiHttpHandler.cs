using System;
using System.Net;
using System.Text;
using System.Text.Json;
using System.Threading.Tasks;

namespace MiraverseOSx.Ai
{
    public class AiHttpHandler
    {
        private const int MaxRequestBytes = 2 * 1024 * 1024;
        private readonly AiRouterService _router;
        private static readonly JsonSerializerOptions JsonOptions = new()
        {
            PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
            PropertyNameCaseInsensitive = true
        };

        public AiHttpHandler(AiRouterService router)
        {
            _router = router;
        }

        private static bool AllowedOrigin(string? origin, int port)
        {
            if (string.IsNullOrEmpty(origin)) return true;
            return Uri.TryCreate(origin, UriKind.Absolute, out var uri)
                && uri.Scheme == "http"
                && (uri.Host == "localhost" || uri.Host == "127.0.0.1" || uri.Host == "[::1]")
                && (uri.Port == port || uri.Port is >= 3000 and <= 3099);
        }

        private static async Task<string> ReadBodyWithLimitAsync(HttpListenerRequest request)
        {
            if (request.ContentLength64 > MaxRequestBytes)
            {
                throw new ArgumentException($"Request body exceeds {MaxRequestBytes / (1024 * 1024)} MB limit.");
            }
            using var ms = new System.IO.MemoryStream();
            var buffer = new byte[16384];
            int total = 0;
            int read;
            while ((read = await request.InputStream.ReadAsync(buffer, 0, buffer.Length)) > 0)
            {
                total += read;
                if (total > MaxRequestBytes)
                {
                    throw new ArgumentException($"Request body exceeds {MaxRequestBytes / (1024 * 1024)} MB limit.");
                }
                ms.Write(buffer, 0, read);
            }
            var encoding = request.ContentEncoding ?? Encoding.UTF8;
            return encoding.GetString(ms.ToArray());
        }

        public async Task<bool> Handle(HttpListenerContext context, string relPath)
        {
            if (!relPath.StartsWith("api/ai/", StringComparison.OrdinalIgnoreCase))
            {
                return false;
            }

            var request = context.Request;
            var response = context.Response;
            response.Headers["X-Content-Type-Options"] = "nosniff";

            var origin = request.Headers["Origin"];
            var port = request.Url?.Port ?? 5000;
            if (!request.IsLocal || !AllowedOrigin(origin, port))
            {
                await SendJsonResponse(response, 403, new { error = "AI API is restricted to the local Miraverse host." });
                return true;
            }

            if (!string.IsNullOrEmpty(origin))
            {
                response.Headers["Access-Control-Allow-Origin"] = origin;
                response.Headers["Vary"] = "Origin";
            }
            response.Headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS";
            response.Headers["Access-Control-Allow-Headers"] = "Content-Type, Authorization";

            if (request.HttpMethod == "OPTIONS")
            {
                response.StatusCode = 204;
                response.Close();
                return true;
            }

            try
            {
                if (relPath.Equals("api/ai/chat", StringComparison.OrdinalIgnoreCase) && request.HttpMethod == "POST")
                {
                    string rawJson = await ReadBodyWithLimitAsync(request);
                    var chatReq = JsonSerializer.Deserialize<AiChatRequest>(rawJson, JsonOptions) ?? new AiChatRequest();

                    var chatRes = await _router.ChatAsync(chatReq);
                    await SendJsonResponse(response, 200, chatRes);
                    return true;
                }

                if (relPath.Equals("api/ai/memories", StringComparison.OrdinalIgnoreCase) && request.HttpMethod == "GET")
                {
                    string npc = request.QueryString["npc"] ?? "Mai";
                    int limit = int.TryParse(request.QueryString["limit"], out var l) ? l : 5;
                    var memories = _router.MemoryRepo.GetTopMemories(npc, limit);
                    await SendJsonResponse(response, 200, new { npc, memories });
                    return true;
                }

                if (relPath.Equals("api/ai/memory", StringComparison.OrdinalIgnoreCase) && request.HttpMethod == "POST")
                {
                    string rawJson = await ReadBodyWithLimitAsync(request);
                    var memReq = JsonDocument.Parse(rawJson).RootElement;

                    string npc = memReq.GetProperty("npc").GetString() ?? "Mai";
                    string content = memReq.GetProperty("content").GetString() ?? "";
                    string type = memReq.TryGetProperty("type", out var t) ? (t.GetString() ?? "episodic") : "episodic";
                    double importance = memReq.TryGetProperty("importance", out var imp) ? imp.GetDouble() : 1.0;

                    _router.MemoryRepo.AddMemory(npc, content, type, importance);
                    await SendJsonResponse(response, 200, new { success = true, message = $"Memory added for {npc}." });
                    return true;
                }

                if (relPath.Equals("api/ai/telemetry", StringComparison.OrdinalIgnoreCase) && request.HttpMethod == "GET")
                {
                    var (spend, count) = _router.MemoryRepo.GetDailyMetrics(DateTime.UtcNow);
                    var telemetry = new AiTelemetryResponse
                    {
                        DailyBudgetUsd = _router.CostController.DailyBudgetUsd,
                        DailySpentUsd = spend,
                        TotalRequestsToday = count,
                        CacheHitsToday = _router.CostController.CacheHitsToday,
                        GeminiConfigured = _router.GeminiConfigured,
                        OpenAiConfigured = _router.OpenAiConfigured,
                        GroqConfigured = _router.GroqConfigured,
                        ActiveProvider = _router.ActiveProvider
                    };

                    await SendJsonResponse(response, 200, telemetry);
                    return true;
                }

                await SendJsonResponse(response, 404, new { error = "Unknown AI route." });
                return true;
            }
            catch (ArgumentException ex)
            {
                await SendJsonResponse(response, 400, new { error = ex.Message });
                return true;
            }
            catch (Exception ex)
            {
                await SendJsonResponse(response, 500, new { error = ex.Message });
                return true;
            }
        }

        private static async Task SendJsonResponse(HttpListenerResponse response, int statusCode, object data)
        {
            response.StatusCode = statusCode;
            response.ContentType = "application/json";
            byte[] bytes = JsonSerializer.SerializeToUtf8Bytes(data, JsonOptions);
            response.ContentLength64 = bytes.Length;
            await response.OutputStream.WriteAsync(bytes, 0, bytes.Length);
            response.OutputStream.Close();
        }
    }
}
