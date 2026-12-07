using System.Net;
using System.Text;
using System.Text.Json;
using Microsoft.Data.Sqlite;

namespace MiraverseOSx;

// One local world is committed atomically, including cross-app receipts and files.
internal sealed class WorldSaveApi
{
    private const int MaxBytes = 16 * 1024 * 1024;
    private readonly string connectionString;
    private readonly string serverId;
    private static readonly HashSet<string> Keys = new(StringComparer.Ordinal)
    {
        "miraverse-os-progress", "miraverse-comms", "miraverse-phone-preferences",
        "miraverse-canonical-identities-v1", "miraverse-identity-registry-v3", "miraverse-maid-counter-OR",
        "DGAOS_WORKSTATION_STATE_V3", "dgaos.workstation.session.v1", "dgaos.investigation.boards.v1",
        "trace_active_case_data_v2", "trace_case_library_v1",
        "trace_records_v2", "trace_templates_v2", "trace_drafts_v2", "trace_session_v2", "trace_transmissions_v2",
        "trace_open_lab_notes", "trace_open_lab_logs", "miraverse-creator-studio-state-v1",
        "miraverse-issued-document-snapshots-v1", "miraverse-issued-documents",
        "miraverse-external-services-v1", "miraverse-active-citizen-context-v1",
        "miraverse-medical-v1", "miraverse-postal-v1",
        "miraverse-home-ambiance", "miraverse-home-memos", "miraverse-home-personalization-v1"
    };
    private static readonly HashSet<string> ArrayKeys = new(StringComparer.Ordinal)
    {
        "miraverse-canonical-identities-v1", "miraverse-identity-registry-v3", "trace_records_v2",
        "trace_templates_v2", "trace_open_lab_logs", "miraverse-issued-document-snapshots-v1",
        "miraverse-issued-documents", "miraverse-external-services-v1", "miraverse-home-memos"
    };
    private static bool IsMaidCounterKey(string key) =>
        System.Text.RegularExpressions.Regex.IsMatch(key, @"^miraverse-maid-counter-(?:OR|FR|LU|MA|BR|KA|NE|VR)$", System.Text.RegularExpressions.RegexOptions.ECMAScript);
    private const int CurrentSaveSchemaVersion = 2;
    private static bool IsWorldKey(string key) => Keys.Contains(key) ||
        System.Text.RegularExpressions.Regex.IsMatch(key, @"^(?:trace_exam_draft_|DGAOS_SUGGESTION_STATE_)[\w-]{1,200}$", System.Text.RegularExpressions.RegexOptions.ECMAScript) ||
        System.Text.RegularExpressions.Regex.IsMatch(key, @"^miraverse-maid-counter-(?:OR|FR|LU|MA|BR|KA|NE|VR)$", System.Text.RegularExpressions.RegexOptions.ECMAScript);
    private static readonly JsonSerializerOptions JsonOptions = new() { PropertyNamingPolicy = JsonNamingPolicy.CamelCase };
    public WorldSaveApi(string directory)
    {
        Directory.CreateDirectory(directory);
        connectionString = new SqliteConnectionStringBuilder { DataSource = Path.Combine(directory, "world-saves.db"), DefaultTimeout = 5 }.ToString();
        using var db = Open();
        using var command = db.CreateCommand();
        command.CommandText = """
            PRAGMA journal_mode=WAL;
            CREATE TABLE IF NOT EXISTS SaveMetadata (Id INTEGER PRIMARY KEY CHECK(Id=1), ServerId TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS WorldSaves (Id INTEGER PRIMARY KEY CHECK(Id=1), Revision INTEGER NOT NULL, UpdatedAt TEXT NOT NULL, Entries TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS WorldSaveHistory (Revision INTEGER PRIMARY KEY, UpdatedAt TEXT NOT NULL, Entries TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS WorldSaveMigrationBackups (
                Id INTEGER PRIMARY KEY AUTOINCREMENT,
                FromVersion INTEGER NOT NULL,
                ToVersion INTEGER NOT NULL,
                OriginalRevision INTEGER NOT NULL,
                BackedUpAt TEXT NOT NULL,
                Entries TEXT NOT NULL
            );
            INSERT OR IGNORE INTO SaveMetadata(Id, ServerId) VALUES (1, $server);
            """;
        command.Parameters.AddWithValue("$server", Guid.NewGuid().ToString());
        command.ExecuteNonQuery();
        EnsureSaveSchemaVersion(db);
        command.CommandText = "SELECT ServerId FROM SaveMetadata WHERE Id=1";
        serverId = (string)command.ExecuteScalar()!;
    }
    private static void EnsureSaveSchemaVersion(SqliteConnection db)
    {
        var hasVersionCol = false;
        using (var info = db.CreateCommand())
        {
            info.CommandText = "PRAGMA table_info(SaveMetadata)";
            using var r = info.ExecuteReader();
            while (r.Read())
            {
                if (string.Equals(r.GetString(1), "SchemaVersion", StringComparison.OrdinalIgnoreCase))
                {
                    hasVersionCol = true;
                    break;
                }
            }
        }
        if (!hasVersionCol)
        {
            using var alter = db.CreateCommand();
            alter.CommandText = "ALTER TABLE SaveMetadata ADD COLUMN SchemaVersion INTEGER NOT NULL DEFAULT 1";
            alter.ExecuteNonQuery();
        }
        using var tx = db.BeginTransaction();
        long currentVersion = 1;
        using (var vcmd = db.CreateCommand())
        {
            vcmd.Transaction = tx;
            vcmd.CommandText = "SELECT SchemaVersion FROM SaveMetadata WHERE Id=1";
            currentVersion = Convert.ToInt64(vcmd.ExecuteScalar() ?? 1L);
        }
        if (currentVersion < CurrentSaveSchemaVersion)
        {
            // Preserve a recoverable pre-migration snapshot of the existing WorldSaves row before bumping schema version
            using (var snap = db.CreateCommand())
            {
                snap.Transaction = tx;
                snap.CommandText = "SELECT Revision, Entries FROM WorldSaves WHERE Id=1";
                using var r = snap.ExecuteReader();
                if (r.Read())
                {
                    using var bak = db.CreateCommand();
                    bak.Transaction = tx;
                    bak.CommandText = """
                        INSERT INTO WorldSaveMigrationBackups (FromVersion, ToVersion, OriginalRevision, BackedUpAt, Entries)
                        VALUES ($from, $to, $rev, $at, $entries)
                        """;
                    bak.Parameters.AddWithValue("$from", currentVersion);
                    bak.Parameters.AddWithValue("$to", CurrentSaveSchemaVersion);
                    bak.Parameters.AddWithValue("$rev", r.GetInt64(0));
                    bak.Parameters.AddWithValue("$at", DateTimeOffset.UtcNow.ToString("O"));
                    bak.Parameters.AddWithValue("$entries", r.GetString(1));
                    bak.ExecuteNonQuery();
                }
            }
            using var upd = db.CreateCommand();
            upd.Transaction = tx;
            upd.CommandText = "UPDATE SaveMetadata SET SchemaVersion = $v WHERE Id=1";
            upd.Parameters.AddWithValue("$v", CurrentSaveSchemaVersion);
            upd.ExecuteNonQuery();
        }
        tx.Commit();
    }
    private SqliteConnection Open() { var db = new SqliteConnection(connectionString); db.Open(); return db; }
    private WorldSnapshot Read(SqliteConnection db, SqliteTransaction? transaction = null)
    {
        using var command = db.CreateCommand(); command.Transaction = transaction;
        command.CommandText = "SELECT Revision, UpdatedAt, Entries FROM WorldSaves WHERE Id=1";
        using var reader = command.ExecuteReader();
        return reader.Read() ? new(serverId, reader.GetInt64(0), reader.GetString(1), JsonSerializer.Deserialize<Dictionary<string, string>>(reader.GetString(2))!) : new(serverId, 0, null, new());
    }
    public async Task<bool> Handle(HttpListenerContext context, string path)
    {
        if (path != "api/world" && path != "api/health") return false;
        var request = context.Request; var response = context.Response;
        response.Headers["Cache-Control"] = "no-store";
        response.Headers["X-Content-Type-Options"] = "nosniff";
        if (!request.IsLocal || !AllowedOrigin(request.Headers["Origin"], request.Url?.Port ?? 5000))
        { await Reply(response, 403, new { error = "This API is available only to the local Miraverse app." }); return true; }
        if (request.HttpMethod == "OPTIONS") { response.StatusCode = 204; response.Close(); return true; }
        if (path == "api/health") { await Reply(response, request.HttpMethod == "GET" ? 200 : 405, new { service = "miraverse-world", schemaVersion = 1 }); return true; }
        try
        {
            if (request.HttpMethod == "GET") { using var db = Open(); await Reply(response, 200, Read(db)); return true; }
            if (request.HttpMethod != "PUT") { await Reply(response, 405, new { error = "Use GET or PUT." }); return true; }
            if (request.ContentType?.Split(';')[0].Trim() != "application/json") { await Reply(response, 415, new { error = "A JSON world save is required." }); return true; }
            if (request.ContentLength64 > MaxBytes) { await Reply(response, 413, new { error = "The world save is too large." }); return true; }
            using var buffer = new MemoryStream(); var chunk = new byte[8192]; int count;
            while ((count = await request.InputStream.ReadAsync(chunk)) > 0)
            { if (buffer.Length + count > MaxBytes) { await Reply(response, 413, new { error = "The world save is too large." }); return true; } await buffer.WriteAsync(chunk.AsMemory(0, count)); }
            using var json = JsonDocument.Parse(buffer.ToArray(), new JsonDocumentOptions { MaxDepth = 128 });
            var root = json.RootElement;
            if (root.ValueKind != JsonValueKind.Object || !root.TryGetProperty("expectedRevision", out var revision) || revision.ValueKind != JsonValueKind.Number || !revision.TryGetInt64(out var expected) || expected < 0 || !root.TryGetProperty("serverId", out var requestedServer) || requestedServer.ValueKind != JsonValueKind.String || requestedServer.GetString() != serverId || !root.TryGetProperty("entries", out var input) || input.ValueKind != JsonValueKind.Object)
            { await Reply(response, 400, new { error = "Invalid world save envelope." }); return true; }
            var entries = new Dictionary<string, string>();
            foreach (var item in input.EnumerateObject())
            {
                if (!IsWorldKey(item.Name) || item.Value.ValueKind != JsonValueKind.String) throw new JsonException("Unknown world record.");
                var raw = item.Value.GetString()!;
                if (item.Name != "trace_open_lab_notes")
                {
                    using var parsed = JsonDocument.Parse(raw, new JsonDocumentOptions { MaxDepth = 128 });
                    var kind = parsed.RootElement.ValueKind;
                    if (IsMaidCounterKey(item.Name)
                        ? kind != JsonValueKind.Number || !parsed.RootElement.TryGetInt64(out var sequence) || sequence < 0 || sequence > 9007199254740991L
                        : item.Name == "miraverse-home-ambiance"
                            ? kind != JsonValueKind.String
                            : ArrayKeys.Contains(item.Name) ? kind != JsonValueKind.Array : kind != JsonValueKind.Object)
                        throw new JsonException("Invalid world record shape.");
                }
                if (!entries.TryAdd(item.Name, raw)) throw new JsonException("Duplicate world record.");
            }
            using var connection = Open();
            using var transaction = connection.BeginTransaction();
            var current = Read(connection, transaction);
            if (current.Revision != expected) { transaction.Rollback(); await Reply(response, 409, current); return true; }
            var updated = DateTimeOffset.UtcNow.ToString("O"); var serialized = JsonSerializer.Serialize(entries);
            using var write = connection.CreateCommand(); write.Transaction = transaction;
            write.CommandText = """
                INSERT INTO WorldSaves(Id, Revision, UpdatedAt, Entries) VALUES(1, $revision, $updated, $entries)
                ON CONFLICT(Id) DO UPDATE SET Revision=$revision, UpdatedAt=$updated, Entries=$entries;
                INSERT INTO WorldSaveHistory(Revision, UpdatedAt, Entries) VALUES($revision, $updated, $entries);
                DELETE FROM WorldSaveHistory WHERE Revision <= $revision - 20;
                """;
            write.Parameters.AddWithValue("$revision", expected + 1); write.Parameters.AddWithValue("$updated", updated); write.Parameters.AddWithValue("$entries", serialized);
            write.ExecuteNonQuery(); transaction.Commit();
            await Reply(response, 200, new WorldSnapshot(serverId, expected + 1, updated, entries));
        }
        catch (JsonException) { await Reply(response, 400, new { error = "Invalid world save data." }); }
        catch (SqliteException exception) when (exception.SqliteErrorCode == 5 || exception.SqliteErrorCode == 6) { await Reply(response, 503, new { error = "The world database is busy. Retry the save." }); }
        return true;
    }
    private static bool AllowedOrigin(string? origin, int port)
    {
        if (string.IsNullOrEmpty(origin)) return true;
        return Uri.TryCreate(origin, UriKind.Absolute, out var uri) && uri.Scheme == "http" && (uri.Host == "localhost" || uri.Host == "127.0.0.1" || uri.Host == "[::1]") && (uri.Port == port || uri.Port is >= 3000 and <= 3099);
    }
    internal static async Task Reply(HttpListenerResponse response, int status, object body)
    {
        var bytes = JsonSerializer.SerializeToUtf8Bytes(body, JsonOptions); response.StatusCode = status; response.ContentType = "application/json; charset=utf-8"; response.ContentLength64 = bytes.Length;
        await response.OutputStream.WriteAsync(bytes); response.Close();
    }
    private sealed record WorldSnapshot(string ServerId, long Revision, string? UpdatedAt, Dictionary<string, string> Entries);
}
