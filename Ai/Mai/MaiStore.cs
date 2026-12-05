using System;
using System.Collections.Generic;
using System.IO;
using System.Text.Json;
using Microsoft.Data.Sqlite;

namespace MiraverseOSx.Ai.Mai
{
    public sealed record MaiConversationRecord(
        string Id,
        string CitizenKey,
        string Title,
        string Status,
        string ContextJson,
        string CreatedAt,
        string UpdatedAt,
        int MessageCount,
        string LastMessagePreview
    );

    public sealed record MaiMessageRecord(
        string Id,
        string ConversationId,
        string CitizenKey,
        string Role,
        string Content,
        string Provider,
        string Model,
        string SourcesJson,
        string ActionsJson,
        string CreatedAt
    );

    public sealed record MaiPersonalMemoryRecord(
        string Id,
        string CitizenKey,
        string Category,
        string Content,
        string Source,
        double Confidence,
        string CreatedAt,
        string UpdatedAt
    );

    public sealed record MaiPreferencesRecord(
        string CitizenKey,
        string AutonomyLevel,
        string ManifestationMode,
        bool ProactiveBriefings,
        bool MemoryEnabled,
        bool ReducedMotion,
        string UpdatedAt
    );

    public sealed record MaiActionLogRecord(
        string Id,
        string CitizenKey,
        string ConversationId,
        string ActionId,
        string Label,
        string ParamsJson,
        string Status,
        string ResultMessage,
        string CreatedAt
    );

    /// <summary>
    /// Citizen-isolated persistent storage for MAI conversations, messages, personal memories,
    /// preferences, and action history. Stored via safe additive migrations in existing ai-memory.db.
    /// </summary>
    public sealed class MaiStore
    {
        public static readonly HashSet<string> ValidMemoryCategories = new(StringComparer.OrdinalIgnoreCase)
        {
            "preference", "goal", "instruction", "relationship", "routine", "experience", "event", "commitment"
        };

        public static readonly HashSet<string> ValidAutonomyLevels = new(StringComparer.OrdinalIgnoreCase)
        {
            "manual", "assisted", "proactive", "delegated"
        };

        public static readonly HashSet<string> ValidManifestationModes = new(StringComparer.OrdinalIgnoreCase)
        {
            "icon", "panel", "full"
        };

        private readonly string _connectionString;

        public MaiStore(string dataDirectory)
        {
            Directory.CreateDirectory(dataDirectory);
            string dbPath = Path.Combine(dataDirectory, "ai-memory.db");
            _connectionString = new SqliteConnectionStringBuilder
            {
                DataSource = dbPath,
                DefaultTimeout = 5
            }.ToString();
            InitializeSchema();
        }

        public static string NormalizeCitizenKey(string? raw)
        {
            if (string.IsNullOrWhiteSpace(raw)) return "citizen:default";
            return raw.Trim().ToLowerInvariant();
        }

        private SqliteConnection Open()
        {
            var conn = new SqliteConnection(_connectionString);
            conn.Open();
            using var pragma = conn.CreateCommand();
            pragma.CommandText = "PRAGMA foreign_keys = ON;";
            pragma.ExecuteNonQuery();
            return conn;
        }

        private void InitializeSchema()
        {
            using var conn = Open();
            using var cmd = conn.CreateCommand();
            cmd.CommandText = """
                PRAGMA journal_mode=WAL;
                CREATE TABLE IF NOT EXISTS MaiConversations (
                    Id TEXT PRIMARY KEY,
                    CitizenKey TEXT NOT NULL,
                    Title TEXT NOT NULL,
                    Status TEXT NOT NULL DEFAULT 'active',
                    ContextJson TEXT NOT NULL DEFAULT '{}',
                    CreatedAt TEXT NOT NULL,
                    UpdatedAt TEXT NOT NULL
                );
                CREATE INDEX IF NOT EXISTS idx_mai_conv_citizen ON MaiConversations (CitizenKey, Status, UpdatedAt DESC);

                CREATE TABLE IF NOT EXISTS MaiMessages (
                    Id TEXT PRIMARY KEY,
                    ConversationId TEXT NOT NULL,
                    CitizenKey TEXT NOT NULL,
                    Role TEXT NOT NULL,
                    Content TEXT NOT NULL,
                    Provider TEXT NOT NULL DEFAULT '',
                    Model TEXT NOT NULL DEFAULT '',
                    SourcesJson TEXT NOT NULL DEFAULT '[]',
                    ActionsJson TEXT NOT NULL DEFAULT '[]',
                    CreatedAt TEXT NOT NULL,
                    FOREIGN KEY (ConversationId) REFERENCES MaiConversations(Id) ON DELETE CASCADE
                );
                CREATE INDEX IF NOT EXISTS idx_mai_msg_conv ON MaiMessages (ConversationId, CreatedAt ASC);
                CREATE INDEX IF NOT EXISTS idx_mai_msg_citizen ON MaiMessages (CitizenKey, CreatedAt DESC);

                CREATE TABLE IF NOT EXISTS MaiPersonalMemories (
                    Id TEXT PRIMARY KEY,
                    CitizenKey TEXT NOT NULL,
                    Category TEXT NOT NULL,
                    Content TEXT NOT NULL,
                    NormalizedHash TEXT NOT NULL,
                    Source TEXT NOT NULL DEFAULT 'user',
                    Confidence REAL NOT NULL DEFAULT 1.0,
                    CreatedAt TEXT NOT NULL,
                    UpdatedAt TEXT NOT NULL
                );
                CREATE UNIQUE INDEX IF NOT EXISTS idx_mai_mem_dedup ON MaiPersonalMemories (CitizenKey, Category, NormalizedHash);

                CREATE TABLE IF NOT EXISTS MaiPreferences (
                    CitizenKey TEXT PRIMARY KEY,
                    AutonomyLevel TEXT NOT NULL DEFAULT 'assisted',
                    ManifestationMode TEXT NOT NULL DEFAULT 'panel',
                    ProactiveBriefings INTEGER NOT NULL DEFAULT 1,
                    MemoryEnabled INTEGER NOT NULL DEFAULT 1,
                    ReducedMotion INTEGER NOT NULL DEFAULT 0,
                    UpdatedAt TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS MaiActionLog (
                    Id TEXT PRIMARY KEY,
                    CitizenKey TEXT NOT NULL,
                    ConversationId TEXT NOT NULL DEFAULT '',
                    ActionId TEXT NOT NULL,
                    Label TEXT NOT NULL,
                    ParamsJson TEXT NOT NULL DEFAULT '{}',
                    Status TEXT NOT NULL,
                    ResultMessage TEXT NOT NULL DEFAULT '',
                    CreatedAt TEXT NOT NULL
                );
                CREATE INDEX IF NOT EXISTS idx_mai_action_citizen ON MaiActionLog (CitizenKey, CreatedAt DESC);
            """;
            cmd.ExecuteNonQuery();
        }

        public MaiConversationRecord CreateConversation(string citizenKey, string? title, string? contextJson = null)
        {
            string key = NormalizeCitizenKey(citizenKey);
            string id = "conv-" + Guid.NewGuid().ToString("N")[..12];
            string now = DateTime.UtcNow.ToString("O");
            string safeTitle = string.IsNullOrWhiteSpace(title) ? "New Conversation" : title.Trim();
            if (safeTitle.Length > 80) safeTitle = safeTitle[..80];
            string safeCtx = string.IsNullOrWhiteSpace(contextJson) ? "{}" : contextJson;

            using var conn = Open();
            using var cmd = conn.CreateCommand();
            cmd.CommandText = """
                INSERT INTO MaiConversations (Id, CitizenKey, Title, Status, ContextJson, CreatedAt, UpdatedAt)
                VALUES ($id, $key, $title, 'active', $ctx, $now, $now);
            """;
            cmd.Parameters.AddWithValue("$id", id);
            cmd.Parameters.AddWithValue("$key", key);
            cmd.Parameters.AddWithValue("$title", safeTitle);
            cmd.Parameters.AddWithValue("$ctx", safeCtx);
            cmd.Parameters.AddWithValue("$now", now);
            cmd.ExecuteNonQuery();

            return new MaiConversationRecord(id, key, safeTitle, "active", safeCtx, now, now, 0, "");
        }

        public List<MaiConversationRecord> ListConversations(string citizenKey, string? search = null, bool includeArchived = false)
        {
            string key = NormalizeCitizenKey(citizenKey);
            using var conn = Open();
            using var cmd = conn.CreateCommand();
            cmd.CommandText = """
                SELECT c.Id, c.CitizenKey, c.Title, c.Status, c.ContextJson, c.CreatedAt, c.UpdatedAt,
                       (SELECT COUNT(*) FROM MaiMessages m WHERE m.ConversationId = c.Id) AS MsgCount,
                       COALESCE((SELECT m.Content FROM MaiMessages m WHERE m.ConversationId = c.Id ORDER BY m.CreatedAt DESC LIMIT 1), '') AS LastPreview
                FROM MaiConversations c
                WHERE c.CitizenKey = $key
                  AND ($includeArchived = 1 OR c.Status = 'active')
                  AND ($q = '' OR LOWER(c.Title) LIKE '%' || $q || '%' OR EXISTS (
                      SELECT 1 FROM MaiMessages m2 WHERE m2.ConversationId = c.Id AND LOWER(m2.Content) LIKE '%' || $q || '%'
                  ))
                ORDER BY c.UpdatedAt DESC
                LIMIT 100;
            """;
            cmd.Parameters.AddWithValue("$key", key);
            cmd.Parameters.AddWithValue("$includeArchived", includeArchived ? 1 : 0);
            cmd.Parameters.AddWithValue("$q", (search ?? "").Trim().ToLowerInvariant());

            var list = new List<MaiConversationRecord>();
            using var reader = cmd.ExecuteReader();
            while (reader.Read())
            {
                string preview = reader.GetString(8);
                if (preview.Length > 110) preview = preview[..110] + "…";
                list.Add(new MaiConversationRecord(
                    reader.GetString(0),
                    reader.GetString(1),
                    reader.GetString(2),
                    reader.GetString(3),
                    reader.GetString(4),
                    reader.GetString(5),
                    reader.GetString(6),
                    reader.GetInt32(7),
                    preview
                ));
            }
            return list;
        }

        public bool UpdateConversation(string citizenKey, string conversationId, string? title, string? status)
        {
            string key = NormalizeCitizenKey(citizenKey);
            using var conn = Open();
            using var cmd = conn.CreateCommand();
            cmd.CommandText = """
                UPDATE MaiConversations
                SET Title = COALESCE($title, Title),
                    Status = COALESCE($status, Status),
                    UpdatedAt = $now
                WHERE Id = $id AND CitizenKey = $key;
            """;
            cmd.Parameters.AddWithValue("$id", conversationId);
            cmd.Parameters.AddWithValue("$key", key);
            cmd.Parameters.AddWithValue("$title", string.IsNullOrWhiteSpace(title) ? DBNull.Value : title.Trim()[..Math.Min(80, title.Trim().Length)]);
            cmd.Parameters.AddWithValue("$status", (status == "active" || status == "archived") ? status : DBNull.Value);
            cmd.Parameters.AddWithValue("$now", DateTime.UtcNow.ToString("O"));
            return cmd.ExecuteNonQuery() > 0;
        }

        public bool DeleteConversation(string citizenKey, string conversationId)
        {
            string key = NormalizeCitizenKey(citizenKey);
            using var conn = Open();
            using var cmd = conn.CreateCommand();
            cmd.CommandText = "DELETE FROM MaiConversations WHERE Id = $id AND CitizenKey = $key;";
            cmd.Parameters.AddWithValue("$id", conversationId);
            cmd.Parameters.AddWithValue("$key", key);
            return cmd.ExecuteNonQuery() > 0;
        }

        public bool ConversationBelongsTo(string citizenKey, string conversationId)
        {
            string key = NormalizeCitizenKey(citizenKey);
            using var conn = Open();
            using var cmd = conn.CreateCommand();
            cmd.CommandText = "SELECT 1 FROM MaiConversations WHERE Id = $id AND CitizenKey = $key LIMIT 1;";
            cmd.Parameters.AddWithValue("$id", conversationId);
            cmd.Parameters.AddWithValue("$key", key);
            return cmd.ExecuteScalar() is not null;
        }

        public MaiMessageRecord AddMessage(
            string citizenKey,
            string conversationId,
            string role,
            string content,
            string provider = "",
            string model = "",
            string sourcesJson = "[]",
            string actionsJson = "[]")
        {
            string key = NormalizeCitizenKey(citizenKey);
            string id = "msg-" + Guid.NewGuid().ToString("N")[..12];
            string now = DateTime.UtcNow.ToString("O");

            using var conn = Open();
            using var tx = conn.BeginTransaction();
            using (var cmd = conn.CreateCommand())
            {
                cmd.Transaction = tx;
                cmd.CommandText = """
                    INSERT INTO MaiMessages (Id, ConversationId, CitizenKey, Role, Content, Provider, Model, SourcesJson, ActionsJson, CreatedAt)
                    VALUES ($id, $convId, $key, $role, $content, $provider, $model, $sources, $actions, $now);
                """;
                cmd.Parameters.AddWithValue("$id", id);
                cmd.Parameters.AddWithValue("$convId", conversationId);
                cmd.Parameters.AddWithValue("$key", key);
                cmd.Parameters.AddWithValue("$role", role);
                cmd.Parameters.AddWithValue("$content", content);
                cmd.Parameters.AddWithValue("$provider", provider);
                cmd.Parameters.AddWithValue("$model", model);
                cmd.Parameters.AddWithValue("$sources", sourcesJson);
                cmd.Parameters.AddWithValue("$actions", actionsJson);
                cmd.Parameters.AddWithValue("$now", now);
                cmd.ExecuteNonQuery();
            }
            using (var touch = conn.CreateCommand())
            {
                touch.Transaction = tx;
                touch.CommandText = "UPDATE MaiConversations SET UpdatedAt = $now WHERE Id = $convId AND CitizenKey = $key;";
                touch.Parameters.AddWithValue("$now", now);
                touch.Parameters.AddWithValue("$convId", conversationId);
                touch.Parameters.AddWithValue("$key", key);
                touch.ExecuteNonQuery();
            }
            tx.Commit();

            return new MaiMessageRecord(id, conversationId, key, role, content, provider, model, sourcesJson, actionsJson, now);
        }

        public List<MaiMessageRecord> GetMessages(string citizenKey, string conversationId, int limit = 80)
        {
            string key = NormalizeCitizenKey(citizenKey);
            using var conn = Open();
            using var cmd = conn.CreateCommand();
            cmd.CommandText = """
                SELECT Id, ConversationId, CitizenKey, Role, Content, Provider, Model, SourcesJson, ActionsJson, CreatedAt
                FROM MaiMessages
                WHERE ConversationId = $convId AND CitizenKey = $key
                ORDER BY CreatedAt ASC
                LIMIT $limit;
            """;
            cmd.Parameters.AddWithValue("$convId", conversationId);
            cmd.Parameters.AddWithValue("$key", key);
            cmd.Parameters.AddWithValue("$limit", Math.Clamp(limit, 1, 200));

            var list = new List<MaiMessageRecord>();
            using var reader = cmd.ExecuteReader();
            while (reader.Read())
            {
                list.Add(new MaiMessageRecord(
                    reader.GetString(0),
                    reader.GetString(1),
                    reader.GetString(2),
                    reader.GetString(3),
                    reader.GetString(4),
                    reader.GetString(5),
                    reader.GetString(6),
                    reader.GetString(7),
                    reader.GetString(8),
                    reader.GetString(9)
                ));
            }
            return list;
        }

        public List<MaiPersonalMemoryRecord> ListMemories(string citizenKey, string? category = null, int limit = 100)
        {
            string key = NormalizeCitizenKey(citizenKey);
            using var conn = Open();
            using var cmd = conn.CreateCommand();
            cmd.CommandText = """
                SELECT Id, CitizenKey, Category, Content, Source, Confidence, CreatedAt, UpdatedAt
                FROM MaiPersonalMemories
                WHERE CitizenKey = $key
                  AND ($cat = '' OR LOWER(Category) = $cat)
                ORDER BY UpdatedAt DESC
                LIMIT $limit;
            """;
            cmd.Parameters.AddWithValue("$key", key);
            cmd.Parameters.AddWithValue("$cat", (category ?? "").Trim().ToLowerInvariant());
            cmd.Parameters.AddWithValue("$limit", Math.Clamp(limit, 1, 200));

            var list = new List<MaiPersonalMemoryRecord>();
            using var reader = cmd.ExecuteReader();
            while (reader.Read())
            {
                list.Add(new MaiPersonalMemoryRecord(
                    reader.GetString(0),
                    reader.GetString(1),
                    reader.GetString(2),
                    reader.GetString(3),
                    reader.GetString(4),
                    reader.GetDouble(5),
                    reader.GetString(6),
                    reader.GetString(7)
                ));
            }
            return list;
        }

        public MaiPersonalMemoryRecord UpsertMemory(string citizenKey, string category, string content, string source = "user", double confidence = 1.0)
        {
            string key = NormalizeCitizenKey(citizenKey);
            string cat = ValidMemoryCategories.Contains(category) ? category.Trim().ToLowerInvariant() : "preference";
            string clean = (content ?? "").Trim();
            if (string.IsNullOrWhiteSpace(clean)) throw new ArgumentException("Memory content cannot be empty.");
            if (clean.Length > 500) clean = clean[..500];
            string hash = Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(clean.ToLowerInvariant())))[..16];
            string now = DateTime.UtcNow.ToString("O");

            using var conn = Open();
            using (var check = conn.CreateCommand())
            {
                check.CommandText = "SELECT Id, CreatedAt FROM MaiPersonalMemories WHERE CitizenKey = $key AND Category = $cat AND NormalizedHash = $hash LIMIT 1;";
                check.Parameters.AddWithValue("$key", key);
                check.Parameters.AddWithValue("$cat", cat);
                check.Parameters.AddWithValue("$hash", hash);
                using var reader = check.ExecuteReader();
                if (reader.Read())
                {
                    string existingId = reader.GetString(0);
                    string createdAt = reader.GetString(1);
                    reader.Close();
                    using var upd = conn.CreateCommand();
                    upd.CommandText = "UPDATE MaiPersonalMemories SET Content = $content, Confidence = $conf, UpdatedAt = $now WHERE Id = $id;";
                    upd.Parameters.AddWithValue("$content", clean);
                    upd.Parameters.AddWithValue("$conf", Math.Clamp(confidence, 0.1, 1.0));
                    upd.Parameters.AddWithValue("$now", now);
                    upd.Parameters.AddWithValue("$id", existingId);
                    upd.ExecuteNonQuery();
                    return new MaiPersonalMemoryRecord(existingId, key, cat, clean, source, Math.Clamp(confidence, 0.1, 1.0), createdAt, now);
                }
            }

            string id = "mem-" + Guid.NewGuid().ToString("N")[..12];
            using (var ins = conn.CreateCommand())
            {
                ins.CommandText = """
                    INSERT INTO MaiPersonalMemories (Id, CitizenKey, Category, Content, NormalizedHash, Source, Confidence, CreatedAt, UpdatedAt)
                    VALUES ($id, $key, $cat, $content, $hash, $source, $conf, $now, $now);
                """;
                ins.Parameters.AddWithValue("$id", id);
                ins.Parameters.AddWithValue("$key", key);
                ins.Parameters.AddWithValue("$cat", cat);
                ins.Parameters.AddWithValue("$content", clean);
                ins.Parameters.AddWithValue("$hash", hash);
                ins.Parameters.AddWithValue("$source", string.IsNullOrWhiteSpace(source) ? "user" : source.Trim());
                ins.Parameters.AddWithValue("$conf", Math.Clamp(confidence, 0.1, 1.0));
                ins.Parameters.AddWithValue("$now", now);
                ins.ExecuteNonQuery();
            }
            return new MaiPersonalMemoryRecord(id, key, cat, clean, source, Math.Clamp(confidence, 0.1, 1.0), now, now);
        }

        public bool UpdateMemory(string citizenKey, string memoryId, string? content, string? category)
        {
            string key = NormalizeCitizenKey(citizenKey);
            string? clean = string.IsNullOrWhiteSpace(content) ? null : content.Trim();
            if (clean is not null && clean.Length > 500) clean = clean[..500];
            string? cat = (!string.IsNullOrWhiteSpace(category) && ValidMemoryCategories.Contains(category)) ? category.Trim().ToLowerInvariant() : null;
            string? hash = clean is not null
                ? Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(clean.ToLowerInvariant())))[..16]
                : null;

            using var conn = Open();
            using var cmd = conn.CreateCommand();
            cmd.CommandText = """
                UPDATE MaiPersonalMemories
                SET Content = COALESCE($content, Content),
                    Category = COALESCE($cat, Category),
                    NormalizedHash = COALESCE($hash, NormalizedHash),
                    UpdatedAt = $now
                WHERE Id = $id AND CitizenKey = $key;
            """;
            cmd.Parameters.AddWithValue("$id", memoryId);
            cmd.Parameters.AddWithValue("$key", key);
            cmd.Parameters.AddWithValue("$content", (object?)clean ?? DBNull.Value);
            cmd.Parameters.AddWithValue("$cat", (object?)cat ?? DBNull.Value);
            cmd.Parameters.AddWithValue("$hash", (object?)hash ?? DBNull.Value);
            cmd.Parameters.AddWithValue("$now", DateTime.UtcNow.ToString("O"));
            return cmd.ExecuteNonQuery() > 0;
        }

        public bool DeleteMemory(string citizenKey, string memoryId)
        {
            string key = NormalizeCitizenKey(citizenKey);
            using var conn = Open();
            using var cmd = conn.CreateCommand();
            cmd.CommandText = "DELETE FROM MaiPersonalMemories WHERE Id = $id AND CitizenKey = $key;";
            cmd.Parameters.AddWithValue("$id", memoryId);
            cmd.Parameters.AddWithValue("$key", key);
            return cmd.ExecuteNonQuery() > 0;
        }

        public MaiPreferencesRecord GetPreferences(string citizenKey)
        {
            string key = NormalizeCitizenKey(citizenKey);
            using var conn = Open();
            using var cmd = conn.CreateCommand();
            cmd.CommandText = """
                SELECT CitizenKey, AutonomyLevel, ManifestationMode, ProactiveBriefings, MemoryEnabled, ReducedMotion, UpdatedAt
                FROM MaiPreferences WHERE CitizenKey = $key LIMIT 1;
            """;
            cmd.Parameters.AddWithValue("$key", key);
            using var reader = cmd.ExecuteReader();
            if (reader.Read())
            {
                return new MaiPreferencesRecord(
                    reader.GetString(0),
                    reader.GetString(1),
                    reader.GetString(2),
                    reader.GetInt32(3) != 0,
                    reader.GetInt32(4) != 0,
                    reader.GetInt32(5) != 0,
                    reader.GetString(6)
                );
            }
            return new MaiPreferencesRecord(key, "assisted", "panel", true, true, false, "");
        }

        public MaiPreferencesRecord SavePreferences(
            string citizenKey,
            string? autonomyLevel,
            string? manifestationMode,
            bool? proactiveBriefings,
            bool? memoryEnabled,
            bool? reducedMotion)
        {
            var current = GetPreferences(citizenKey);
            string key = NormalizeCitizenKey(citizenKey);
            string autonomy = (!string.IsNullOrWhiteSpace(autonomyLevel) && ValidAutonomyLevels.Contains(autonomyLevel))
                ? autonomyLevel.Trim().ToLowerInvariant() : current.AutonomyLevel;
            string mode = (!string.IsNullOrWhiteSpace(manifestationMode) && ValidManifestationModes.Contains(manifestationMode))
                ? manifestationMode.Trim().ToLowerInvariant() : current.ManifestationMode;
            bool proactive = proactiveBriefings ?? current.ProactiveBriefings;
            bool memOn = memoryEnabled ?? current.MemoryEnabled;
            bool reduced = reducedMotion ?? current.ReducedMotion;
            string now = DateTime.UtcNow.ToString("O");

            using var conn = Open();
            using var cmd = conn.CreateCommand();
            cmd.CommandText = """
                INSERT INTO MaiPreferences (CitizenKey, AutonomyLevel, ManifestationMode, ProactiveBriefings, MemoryEnabled, ReducedMotion, UpdatedAt)
                VALUES ($key, $autonomy, $mode, $proactive, $memOn, $reduced, $now)
                ON CONFLICT(CitizenKey) DO UPDATE SET
                    AutonomyLevel = excluded.AutonomyLevel,
                    ManifestationMode = excluded.ManifestationMode,
                    ProactiveBriefings = excluded.ProactiveBriefings,
                    MemoryEnabled = excluded.MemoryEnabled,
                    ReducedMotion = excluded.ReducedMotion,
                    UpdatedAt = excluded.UpdatedAt;
            """;
            cmd.Parameters.AddWithValue("$key", key);
            cmd.Parameters.AddWithValue("$autonomy", autonomy);
            cmd.Parameters.AddWithValue("$mode", mode);
            cmd.Parameters.AddWithValue("$proactive", proactive ? 1 : 0);
            cmd.Parameters.AddWithValue("$memOn", memOn ? 1 : 0);
            cmd.Parameters.AddWithValue("$reduced", reduced ? 1 : 0);
            cmd.Parameters.AddWithValue("$now", now);
            cmd.ExecuteNonQuery();

            return new MaiPreferencesRecord(key, autonomy, mode, proactive, memOn, reduced, now);
        }

        public MaiActionLogRecord LogAction(string citizenKey, string conversationId, string actionId, string label, string paramsJson, string status, string resultMessage)
        {
            string key = NormalizeCitizenKey(citizenKey);
            string id = "act-" + Guid.NewGuid().ToString("N")[..12];
            string now = DateTime.UtcNow.ToString("O");
            using var conn = Open();
            using var cmd = conn.CreateCommand();
            cmd.CommandText = """
                INSERT INTO MaiActionLog (Id, CitizenKey, ConversationId, ActionId, Label, ParamsJson, Status, ResultMessage, CreatedAt)
                VALUES ($id, $key, $convId, $actionId, $label, $params, $status, $res, $now);
            """;
            cmd.Parameters.AddWithValue("$id", id);
            cmd.Parameters.AddWithValue("$key", key);
            cmd.Parameters.AddWithValue("$convId", conversationId ?? "");
            cmd.Parameters.AddWithValue("$actionId", actionId);
            cmd.Parameters.AddWithValue("$label", label);
            cmd.Parameters.AddWithValue("$params", string.IsNullOrWhiteSpace(paramsJson) ? "{}" : paramsJson);
            cmd.Parameters.AddWithValue("$status", status);
            cmd.Parameters.AddWithValue("$res", resultMessage ?? "");
            cmd.Parameters.AddWithValue("$now", now);
            cmd.ExecuteNonQuery();
            return new MaiActionLogRecord(id, key, conversationId ?? "", actionId, label, paramsJson ?? "{}", status, resultMessage ?? "", now);
        }

        public List<MaiActionLogRecord> ListActionLogs(string citizenKey, int limit = 30)
        {
            string key = NormalizeCitizenKey(citizenKey);
            using var conn = Open();
            using var cmd = conn.CreateCommand();
            cmd.CommandText = """
                SELECT Id, CitizenKey, ConversationId, ActionId, Label, ParamsJson, Status, ResultMessage, CreatedAt
                FROM MaiActionLog WHERE CitizenKey = $key ORDER BY CreatedAt DESC LIMIT $limit;
            """;
            cmd.Parameters.AddWithValue("$key", key);
            cmd.Parameters.AddWithValue("$limit", Math.Clamp(limit, 1, 100));

            var list = new List<MaiActionLogRecord>();
            using var reader = cmd.ExecuteReader();
            while (reader.Read())
            {
                list.Add(new MaiActionLogRecord(
                    reader.GetString(0),
                    reader.GetString(1),
                    reader.GetString(2),
                    reader.GetString(3),
                    reader.GetString(4),
                    reader.GetString(5),
                    reader.GetString(6),
                    reader.GetString(7),
                    reader.GetString(8)
                ));
            }
            return list;
        }

        public void ResetWorldScopedData(string citizenKey, bool preservePreferencesAndMemories = true)
        {
            string key = NormalizeCitizenKey(citizenKey);
            using var conn = Open();
            using var tx = conn.BeginTransaction();
            using (var c1 = conn.CreateCommand())
            {
                c1.Transaction = tx;
                c1.CommandText = "DELETE FROM MaiConversations WHERE CitizenKey = $key;";
                c1.Parameters.AddWithValue("$key", key);
                c1.ExecuteNonQuery();
            }
            using (var c2 = conn.CreateCommand())
            {
                c2.Transaction = tx;
                c2.CommandText = "DELETE FROM MaiActionLog WHERE CitizenKey = $key;";
                c2.Parameters.AddWithValue("$key", key);
                c2.ExecuteNonQuery();
            }
            if (!preservePreferencesAndMemories)
            {
                using var c3 = conn.CreateCommand();
                c3.Transaction = tx;
                c3.CommandText = "DELETE FROM MaiPersonalMemories WHERE CitizenKey = $key;";
                c3.Parameters.AddWithValue("$key", key);
                c3.ExecuteNonQuery();
            }
            tx.Commit();
        }
    }
}
