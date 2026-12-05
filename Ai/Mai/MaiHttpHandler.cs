using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Net;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using System.Threading.Tasks;

namespace MiraverseOSx.Ai.Mai
{
    public sealed record MaiSourceReference(
        string Kind,
        string Title,
        string Location,
        string Excerpt
    );

    public sealed record MaiChatTurnRequest(
        string CitizenKey,
        string? DisplayName,
        string? Maid,
        string? HomeRealm,
        int ClearanceLevel,
        bool IsAdmin,
        string? ConversationId,
        string Prompt,
        string? ActiveApp,
        string? ClientContextSummary,
        string? PreferredProvider
    );

    /// <summary>
    /// Native .NET HTTP handler and Core Orchestrator for /api/mai/* endpoints.
    /// Integrates WorldBibleIndex, MaiDataGateway, MaiStore, NativeLivingWorldService, and AiRouterService.
    /// </summary>
    public sealed class MaiHttpHandler
    {
        private const int MaxRequestBytes = 2 * 1024 * 1024;
        private static readonly JsonSerializerOptions JsonOptions = new()
        {
            PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
            PropertyNameCaseInsensitive = true
        };

        private static readonly Regex ExplicitRememberRegex = new(
            @"^(?:please\s+)?remember(?:\s+that)?\s+(.+)$",
            RegexOptions.IgnoreCase | RegexOptions.Compiled);

        private readonly AiRouterService _router;
        private readonly WorldBibleIndex _worldBible;
        private readonly MaiDataGateway _gateway;
        private readonly MaiStore _store;

        public MaiHttpHandler(
            AiRouterService router,
            WorldBibleIndex worldBible,
            MaiDataGateway gateway,
            MaiStore store)
        {
            _router = router;
            _worldBible = worldBible;
            _gateway = gateway;
            _store = store;
        }

        private static bool AllowedOrigin(string? origin, int port)
        {
            if (string.IsNullOrEmpty(origin)) return true;
            return Uri.TryCreate(origin, UriKind.Absolute, out var uri)
                && uri.Scheme == "http"
                && (uri.Host == "localhost" || uri.Host == "127.0.0.1" || uri.Host == "[::1]")
                && (uri.Port == port || uri.Port is >= 3000 and <= 3099);
        }

        private static async Task<string> ReadBodyAsync(HttpListenerRequest request)
        {
            if (request.ContentLength64 > MaxRequestBytes)
                throw new ArgumentException("Request body exceeds 2 MB limit.");
            using var ms = new MemoryStream();
            var buf = new byte[16384];
            int total = 0, read;
            while ((read = await request.InputStream.ReadAsync(buf, 0, buf.Length)) > 0)
            {
                total += read;
                if (total > MaxRequestBytes) throw new ArgumentException("Request body exceeds 2 MB limit.");
                ms.Write(buf, 0, read);
            }
            return (request.ContentEncoding ?? Encoding.UTF8).GetString(ms.ToArray());
        }

        public async Task<bool> Handle(HttpListenerContext context, string relPath)
        {
            if (!relPath.StartsWith("api/mai/", StringComparison.OrdinalIgnoreCase)) return false;

            var req = context.Request;
            var res = context.Response;
            res.Headers["X-Content-Type-Options"] = "nosniff";
            res.Headers["Cache-Control"] = "no-store";

            var origin = req.Headers["Origin"];
            int port = req.Url?.Port ?? 5000;
            if (!req.IsLocal || !AllowedOrigin(origin, port))
            {
                await SendJson(res, 403, new { error = "MAI API is restricted to the local Miraverse host." });
                return true;
            }

            if (!string.IsNullOrEmpty(origin))
            {
                res.Headers["Access-Control-Allow-Origin"] = origin;
                res.Headers["Vary"] = "Origin";
            }
            res.Headers["Access-Control-Allow-Methods"] = "GET, POST, PATCH, PUT, DELETE, OPTIONS";
            res.Headers["Access-Control-Allow-Headers"] = "Content-Type";

            if (req.HttpMethod == "OPTIONS")
            {
                res.StatusCode = 204;
                res.Close();
                return true;
            }

            string route = relPath["api/mai/".Length..].Trim('/');
            try
            {
                // 1. Core Chat Orchestration
                if (route.Equals("chat", StringComparison.OrdinalIgnoreCase) && req.HttpMethod == "POST")
                {
                    var body = await ReadBodyAsync(req);
                    var chatReq = JsonSerializer.Deserialize<MaiChatTurnRequest>(body, JsonOptions)
                        ?? throw new ArgumentException("Invalid MAI chat payload.");
                    var result = await HandleChatAsync(chatReq);
                    await SendJson(res, 200, result);
                    return true;
                }

                // 2. Conversations CRUD
                if (route.Equals("conversations", StringComparison.OrdinalIgnoreCase))
                {
                    if (req.HttpMethod == "GET")
                    {
                        string key = req.QueryString["citizenKey"] ?? "citizen:default";
                        string? search = req.QueryString["search"];
                        bool includeArchived = req.QueryString["includeArchived"] == "true";
                        await SendJson(res, 200, new { conversations = _store.ListConversations(key, search, includeArchived) });
                        return true;
                    }
                    if (req.HttpMethod == "POST")
                    {
                        var doc = JsonDocument.Parse(await ReadBodyAsync(req)).RootElement;
                        string key = doc.TryGetProperty("citizenKey", out var ck) ? (ck.GetString() ?? "citizen:default") : "citizen:default";
                        string? title = doc.TryGetProperty("title", out var t) ? t.GetString() : null;
                        var conv = _store.CreateConversation(key, title);
                        await SendJson(res, 201, new { conversation = conv });
                        return true;
                    }
                }

                if (route.StartsWith("conversations/", StringComparison.OrdinalIgnoreCase))
                {
                    var parts = route.Split('/', StringSplitOptions.RemoveEmptyEntries);
                    if (parts.Length == 3 && parts[2].Equals("messages", StringComparison.OrdinalIgnoreCase) && req.HttpMethod == "GET")
                    {
                        string key = req.QueryString["citizenKey"] ?? "citizen:default";
                        await SendJson(res, 200, new { messages = _store.GetMessages(key, parts[1]) });
                        return true;
                    }
                    if (parts.Length == 2 && req.HttpMethod == "PATCH")
                    {
                        var doc = JsonDocument.Parse(await ReadBodyAsync(req)).RootElement;
                        string key = doc.TryGetProperty("citizenKey", out var ck) ? (ck.GetString() ?? "citizen:default") : "citizen:default";
                        string? title = doc.TryGetProperty("title", out var t) ? t.GetString() : null;
                        string? status = doc.TryGetProperty("status", out var s) ? s.GetString() : null;
                        bool ok = _store.UpdateConversation(key, parts[1], title, status);
                        await SendJson(res, ok ? 200 : 404, new { ok });
                        return true;
                    }
                    if (parts.Length == 2 && req.HttpMethod == "DELETE")
                    {
                        string key = req.QueryString["citizenKey"] ?? "citizen:default";
                        bool ok = _store.DeleteConversation(key, parts[1]);
                        await SendJson(res, ok ? 200 : 404, new { ok });
                        return true;
                    }
                }

                // 3. Personal Memories CRUD
                if (route.Equals("memories", StringComparison.OrdinalIgnoreCase))
                {
                    if (req.HttpMethod == "GET")
                    {
                        string key = req.QueryString["citizenKey"] ?? "citizen:default";
                        string? cat = req.QueryString["category"];
                        await SendJson(res, 200, new { memories = _store.ListMemories(key, cat) });
                        return true;
                    }
                    if (req.HttpMethod == "POST")
                    {
                        var doc = JsonDocument.Parse(await ReadBodyAsync(req)).RootElement;
                        string key = doc.TryGetProperty("citizenKey", out var ck) ? (ck.GetString() ?? "citizen:default") : "citizen:default";
                        string category = doc.TryGetProperty("category", out var c) ? (c.GetString() ?? "preference") : "preference";
                        string content = doc.TryGetProperty("content", out var ct) ? (ct.GetString() ?? "") : "";
                        string source = doc.TryGetProperty("source", out var s) ? (s.GetString() ?? "user") : "user";
                        var mem = _store.UpsertMemory(key, category, content, source);
                        await SendJson(res, 201, new { memory = mem });
                        return true;
                    }
                }

                if (route.StartsWith("memories/", StringComparison.OrdinalIgnoreCase))
                {
                    var parts = route.Split('/', StringSplitOptions.RemoveEmptyEntries);
                    if (parts.Length == 2 && req.HttpMethod == "PATCH")
                    {
                        var doc = JsonDocument.Parse(await ReadBodyAsync(req)).RootElement;
                        string key = doc.TryGetProperty("citizenKey", out var ck) ? (ck.GetString() ?? "citizen:default") : "citizen:default";
                        string? content = doc.TryGetProperty("content", out var ct) ? ct.GetString() : null;
                        string? category = doc.TryGetProperty("category", out var c) ? c.GetString() : null;
                        bool ok = _store.UpdateMemory(key, parts[1], content, category);
                        await SendJson(res, ok ? 200 : 404, new { ok });
                        return true;
                    }
                    if (parts.Length == 2 && req.HttpMethod == "DELETE")
                    {
                        string key = req.QueryString["citizenKey"] ?? "citizen:default";
                        bool ok = _store.DeleteMemory(key, parts[1]);
                        await SendJson(res, ok ? 200 : 404, new { ok });
                        return true;
                    }
                }

                // 4. Preferences
                if (route.Equals("preferences", StringComparison.OrdinalIgnoreCase))
                {
                    if (req.HttpMethod == "GET")
                    {
                        string key = req.QueryString["citizenKey"] ?? "citizen:default";
                        await SendJson(res, 200, new { preferences = _store.GetPreferences(key) });
                        return true;
                    }
                    if (req.HttpMethod == "PUT")
                    {
                        var doc = JsonDocument.Parse(await ReadBodyAsync(req)).RootElement;
                        string key = doc.TryGetProperty("citizenKey", out var ck) ? (ck.GetString() ?? "citizen:default") : "citizen:default";
                        var saved = _store.SavePreferences(
                            key,
                            doc.TryGetProperty("autonomyLevel", out var a) ? a.GetString() : null,
                            doc.TryGetProperty("manifestationMode", out var m) ? m.GetString() : null,
                            doc.TryGetProperty("proactiveBriefings", out var p) && p.ValueKind is JsonValueKind.True or JsonValueKind.False ? p.GetBoolean() : null,
                            doc.TryGetProperty("memoryEnabled", out var me) && me.ValueKind is JsonValueKind.True or JsonValueKind.False ? me.GetBoolean() : null,
                            doc.TryGetProperty("reducedMotion", out var rm) && rm.ValueKind is JsonValueKind.True or JsonValueKind.False ? rm.GetBoolean() : null
                        );
                        await SendJson(res, 200, new { preferences = saved });
                        return true;
                    }
                }

                // 5. World Bible Knowledge Search & Reindex
                if (route.Equals("knowledge", StringComparison.OrdinalIgnoreCase) && req.HttpMethod == "GET")
                {
                    string q = req.QueryString["q"] ?? "";
                    int limit = int.TryParse(req.QueryString["limit"], out var l) ? l : 5;
                    var hits = string.IsNullOrWhiteSpace(q) ? new List<WorldBibleHit>() : _worldBible.Search(q, limit);
                    await SendJson(res, 200, new { status = _worldBible.GetStatus(), hits });
                    return true;
                }
                if (route.Equals("knowledge/reindex", StringComparison.OrdinalIgnoreCase) && req.HttpMethod == "POST")
                {
                    await SendJson(res, 200, new { status = _worldBible.Reindex() });
                    return true;
                }

                // 6. Daily Briefing (Live World + Authorized DB)
                if (route.Equals("briefing", StringComparison.OrdinalIgnoreCase) && req.HttpMethod == "GET")
                {
                    var access = new MaiAccessContext(
                        CitizenKey: req.QueryString["citizenKey"] ?? "citizen:default",
                        DisplayName: req.QueryString["name"] ?? "Citizen",
                        Maid: req.QueryString["maid"] ?? "",
                        HomeRealm: req.QueryString["realm"] ?? "Orynvell",
                        ClearanceLevel: int.TryParse(req.QueryString["clearance"], out var cl) ? cl : 1,
                        IsAdmin: req.QueryString["isAdmin"] == "true"
                    );
                    var briefing = _gateway.BuildBriefing(access);
                    await SendJson(res, 200, new { briefing, knowledgeStatus = _worldBible.GetStatus() });
                    return true;
                }

                // 7. Action Audit Log
                if (route.Equals("actions", StringComparison.OrdinalIgnoreCase) && req.HttpMethod == "GET")
                {
                    string key = req.QueryString["citizenKey"] ?? "citizen:default";
                    await SendJson(res, 200, new { actions = _store.ListActionLogs(key) });
                    return true;
                }
                if (route.Equals("actions/log", StringComparison.OrdinalIgnoreCase) && req.HttpMethod == "POST")
                {
                    var doc = JsonDocument.Parse(await ReadBodyAsync(req)).RootElement;
                    var rec = _store.LogAction(
                        doc.TryGetProperty("citizenKey", out var ck) ? (ck.GetString() ?? "citizen:default") : "citizen:default",
                        doc.TryGetProperty("conversationId", out var cid) ? (cid.GetString() ?? "") : "",
                        doc.TryGetProperty("actionId", out var aid) ? (aid.GetString() ?? "") : "",
                        doc.TryGetProperty("label", out var lbl) ? (lbl.GetString() ?? "") : "",
                        doc.TryGetProperty("paramsJson", out var pj) ? (pj.GetString() ?? "{}") : "{}",
                        doc.TryGetProperty("status", out var st) ? (st.GetString() ?? "executed") : "executed",
                        doc.TryGetProperty("resultMessage", out var rm) ? (rm.GetString() ?? "") : ""
                    );
                    await SendJson(res, 201, new { action = rec });
                    return true;
                }

                // 8. World Reset Hook
                if (route.Equals("reset", StringComparison.OrdinalIgnoreCase) && req.HttpMethod == "POST")
                {
                    var doc = JsonDocument.Parse(await ReadBodyAsync(req)).RootElement;
                    string key = doc.TryGetProperty("citizenKey", out var ck) ? (ck.GetString() ?? "citizen:default") : "citizen:default";
                    bool preserveMem = !doc.TryGetProperty("clearPersonalMemories", out var cm) || !cm.GetBoolean();
                    _store.ResetWorldScopedData(key, preserveMem);
                    await SendJson(res, 200, new { ok = true, preservedPersonalMemories = preserveMem });
                    return true;
                }

                await SendJson(res, 404, new { error = "Unknown MAI route." });
                return true;
            }
            catch (ArgumentException ex)
            {
                await SendJson(res, 400, new { error = ex.Message });
                return true;
            }
            catch (Exception ex)
            {
                await SendJson(res, 500, new { error = ex.Message });
                return true;
            }
        }

        public async Task<object> HandleChatAsync(MaiChatTurnRequest req)
        {
            string prompt = (req.Prompt ?? "").Trim();
            if (string.IsNullOrWhiteSpace(prompt)) throw new ArgumentException("Prompt cannot be empty.");

            string citizenKey = MaiStore.NormalizeCitizenKey(req.CitizenKey);
            var access = new MaiAccessContext(
                CitizenKey: citizenKey,
                DisplayName: string.IsNullOrWhiteSpace(req.DisplayName) ? "Citizen" : req.DisplayName.Trim(),
                Maid: req.Maid ?? "",
                HomeRealm: string.IsNullOrWhiteSpace(req.HomeRealm) ? "Orynvell" : req.HomeRealm.Trim(),
                ClearanceLevel: Math.Max(1, req.ClearanceLevel),
                IsAdmin: req.IsAdmin
            );

            // Ensure conversation belongs to this citizen
            string convId = req.ConversationId ?? "";
            bool createdNew = false;
            if (string.IsNullOrWhiteSpace(convId) || !_store.ConversationBelongsTo(citizenKey, convId))
            {
                string autoTitle = prompt.Length > 48 ? prompt[..48].Trim() + "…" : prompt;
                var conv = _store.CreateConversation(citizenKey, autoTitle);
                convId = conv.Id;
                createdNew = true;
            }

            var userMsg = _store.AddMessage(citizenKey, convId, "user", prompt);
            var prefs = _store.GetPreferences(citizenKey);

            // Explicit user memory capture ("remember that...")
            MaiPersonalMemoryRecord? savedMemory = null;
            if (prefs.MemoryEnabled)
            {
                var remMatch = ExplicitRememberRegex.Match(prompt);
                if (remMatch.Success)
                {
                    string fact = remMatch.Groups[1].Value.Trim().TrimEnd('.');
                    if (fact.Length >= 4)
                    {
                        savedMemory = _store.UpsertMemory(citizenKey, "instruction", fact, "conversation", 1.0);
                    }
                }
            }

            // 1. Targeted Knowledge, Database, Living World, and Personal Memory retrieval
            var sources = new List<MaiSourceReference>();
            var wbHits = _worldBible.Search(prompt, 3);
            foreach (var h in wbHits)
            {
                sources.Add(new MaiSourceReference("world-bible", $"{h.ChapterTitle} — {h.Subheading}", h.SourceRef, h.Excerpt));
            }

            var dbHits = _gateway.SearchAuthorizedRecords(prompt, access, 2);
            foreach (var d in dbHits)
            {
                sources.Add(new MaiSourceReference("database", $"{d.Name} ({d.EntityType})", $"miraverse.db/{d.SourceTable}", d.Summary));
            }

            bool asksWorldState = Regex.IsMatch(prompt, @"\b(away|while i was|happening|today|briefing|events?|realm|live|world|workplace|schedule|commitments?|news|opportunities|concert|audition)\b", RegexOptions.IgnoreCase);
            MaiLivingWorldSnapshot? lw = asksWorldState ? _gateway.GetLivingWorldSnapshot() : null;
            if (lw is { Connected: true })
            {
                sources.Add(new MaiSourceReference("living-world", "Native Living World Engine", $"run:{lw.LiveRunId}",
                    $"{lw.LivingCitizenCount} active citizens" + (lw.RecentEvents.Count > 0 ? $" · {lw.RecentEvents[0]}" : "")));
            }

            var memories = prefs.MemoryEnabled ? _store.ListMemories(citizenKey, null, 8) : new List<MaiPersonalMemoryRecord>();
            if (memories.Count > 0)
            {
                sources.Add(new MaiSourceReference("mai-memory", "Personal MAI Memory", $"{memories.Count} remembered items", memories[0].Content));
            }

            var recentTurns = _store.GetMessages(citizenKey, convId, 8);
            var contextBuilder = new StringBuilder();
            contextBuilder.AppendLine($"Active Citizen: {access.DisplayName} (Realm: {access.HomeRealm}, Clearance: L{access.ClearanceLevel}{(access.IsAdmin ? ", Administrator" : "")}).");
            contextBuilder.AppendLine($"Autonomy Mode: {prefs.AutonomyLevel}.");
            if (!string.IsNullOrWhiteSpace(req.ClientContextSummary))
                contextBuilder.AppendLine($"Live OS State: {req.ClientContextSummary}");
            if (memories.Count > 0)
            {
                contextBuilder.AppendLine("Personal MAI Memories (citizen-scoped, not official DB records):");
                foreach (var m in memories.Take(5)) contextBuilder.AppendLine($"- [{m.Category}] {m.Content}");
            }
            if (wbHits.Count > 0)
            {
                contextBuilder.AppendLine("World Bible Canonical Excerpts:");
                foreach (var h in wbHits) contextBuilder.AppendLine($"- [{h.ChapterTitle} / {h.SourceRef}]: {h.Excerpt}");
            }
            if (dbHits.Count > 0)
            {
                contextBuilder.AppendLine("Authorized Miraverse Database Records:");
                foreach (var d in dbHits) contextBuilder.AppendLine($"- [{d.EntityType} | {d.SourceTable}] {d.Name}: {d.Summary}");
            }
            if (lw is { Connected: true })
            {
                contextBuilder.AppendLine($"Living World Engine: {lw.LivingCitizenCount} active simulated citizens (run {lw.LiveRunId}).");
                if (!string.IsNullOrWhiteSpace(lw.OfflineBriefingHeadline)) contextBuilder.AppendLine($"Offline Briefing: {lw.OfflineBriefingHeadline}");
                foreach (var ev in lw.RecentEvents.Take(3)) contextBuilder.AppendLine($"- World Event: {ev}");
            }
            if (recentTurns.Count > 1)
            {
                contextBuilder.AppendLine("Recent Conversation Turns:");
                foreach (var t in recentTurns.TakeLast(5).SkipLast(1))
                {
                    string snip = t.Content.Length > 140 ? t.Content[..140] + "…" : t.Content;
                    contextBuilder.AppendLine($"- {t.Role}: {snip}");
                }
            }

            // 2. Call AiRouterService if any cloud provider is configured; otherwise build grounded deterministic answer
            string replyText;
            string providerUsed;
            string modelUsed;

            bool hasCloudProvider = _router.GeminiConfigured || _router.OpenAiConfigured || _router.GroqConfigured;
            if (hasCloudProvider && !_router.CostController.IsBudgetExceeded())
            {
                var aiRes = await _router.ChatAsync(new AiChatRequest
                {
                    Npc = "Mai",
                    Prompt = prompt,
                    ActiveApp = req.ActiveApp ?? "desktop",
                    Context = contextBuilder.ToString(),
                    ContextScope = $"mai:{citizenKey}:{convId}",
                    PreferredProvider = req.PreferredProvider,
                    MaxTokens = 320
                });
                replyText = aiRes.Text;
                providerUsed = aiRes.Provider;
                modelUsed = aiRes.Model;
                if (providerUsed.StartsWith("native-persona", StringComparison.OrdinalIgnoreCase))
                {
                    replyText = SynthesizeGroundedOfflineReply(prompt, access, wbHits, dbHits, lw, savedMemory, req.ClientContextSummary);
                    providerUsed = "mai-grounded-local";
                    modelUsed = "world-bible+db+livingworld";
                }
            }
            else
            {
                replyText = SynthesizeGroundedOfflineReply(prompt, access, wbHits, dbHits, lw, savedMemory, req.ClientContextSummary);
                providerUsed = "mai-grounded-local";
                modelUsed = "world-bible+db+livingworld";
            }

            string sourcesJson = JsonSerializer.Serialize(sources, JsonOptions);
            var assistantMsg = _store.AddMessage(citizenKey, convId, "assistant", replyText, providerUsed, modelUsed, sourcesJson, "[]");

            return new
            {
                conversationId = convId,
                createdNewConversation = createdNew,
                userMessage = userMsg,
                assistantMessage = assistantMsg,
                sources,
                savedMemory,
                provider = providerUsed,
                model = modelUsed
            };
        }

        private static string SynthesizeGroundedOfflineReply(
            string prompt,
            MaiAccessContext access,
            List<WorldBibleHit> wbHits,
            List<MaiDatabaseRecordHit> dbHits,
            MaiLivingWorldSnapshot? lw,
            MaiPersonalMemoryRecord? savedMemory,
            string? clientContextSummary)
        {
            var sb = new StringBuilder();

            if (savedMemory is not null)
            {
                sb.AppendLine($"I've recorded that in your personal MAI memory under **{savedMemory.Category}**: \"{savedMemory.Content}\". You can edit or remove it anytime from the Memory view.");
                return sb.ToString().Trim();
            }

            if (wbHits.Count > 0)
            {
                var top = wbHits[0];
                sb.AppendLine($"From the Meridion World Bible (**{top.ChapterTitle}** — *{top.Subheading}*):");
                sb.AppendLine(top.Excerpt);
            }

            if (dbHits.Count > 0)
            {
                if (sb.Length > 0) sb.AppendLine();
                sb.AppendLine("Authorized Miraverse database records:");
                foreach (var d in dbHits.Take(3))
                {
                    sb.AppendLine($"• **{d.Name}** ({d.EntityType}): {d.Summary}");
                }
            }

            if (lw is { Connected: true })
            {
                if (sb.Length > 0) sb.AppendLine();
                sb.AppendLine($"Live World Engine (`{lw.LiveRunId}`): {lw.LivingCitizenCount} active citizens in Meridion.");
                if (!string.IsNullOrWhiteSpace(lw.OfflineBriefingHeadline))
                    sb.AppendLine(lw.OfflineBriefingHeadline);
                foreach (var ev in lw.RecentEvents.Take(2))
                    sb.AppendLine($"• {ev}");
            }

            if (sb.Length == 0)
            {
                sb.Append($"I'm here, {access.DisplayName}. I didn't find a direct World Bible or database record matching \"{prompt}\". ");
                if (!string.IsNullOrWhiteSpace(clientContextSummary))
                {
                    sb.Append($"Current desktop state: {clientContextSummary}. ");
                }
                sb.Append("Try asking about a realm, species, organization, citizen, your daily briefing, or ask me to open any MiraverseOSx application.");
            }

            return sb.ToString().Trim();
        }

        private static async Task SendJson(HttpListenerResponse response, int statusCode, object data)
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
