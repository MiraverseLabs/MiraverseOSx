using System;
using System.Collections.Generic;
using System.IO;
using System.Text.Json;
using Microsoft.Data.Sqlite;

namespace MiraverseOSx.LivingWorld;

public sealed class RunConflictException : InvalidOperationException
{
    public RunConflictException(string message) : base(message) { }
}

public sealed record LivingWorldRunSummary(
    string RunId,
    string Name,
    string CreatedAt,
    string UpdatedAt,
    long Revision,
    string Status);

public sealed record LivingWorldRunRecord(
    string RunId,
    string Name,
    string CreatedAt,
    string UpdatedAt,
    long Revision,
    string Status,
    string CalendarJson,
    string StateJson);

public sealed record LivingWorldTransactionRecord(
    string TransactionId,
    string RunId,
    string CharacterId,
    long StepIndex,
    string WorldDate,
    string Kind,
    double Amount,
    double BalanceAfter,
    double SavingsAfter,
    string Description,
    string? RequestId);

/// <summary>
/// Native C# SQLite store compatible with simulation/living_world.py LivingWorldStore.
/// Uses optimistic revision locking and idempotent RequestId transaction deduplication.
/// </summary>
public sealed class LivingWorldStore
{
    public const int MigrationVersion = 1;
    private readonly string _databasePath;

    public LivingWorldStore(string databasePath)
    {
        if (string.IsNullOrWhiteSpace(databasePath))
            throw new ArgumentException("Database path is required.", nameof(databasePath));
        _databasePath = Path.GetFullPath(databasePath);
        EnsureMigrated();
    }

    private SqliteConnection OpenConnection()
    {
        var connection = new SqliteConnection($"Data Source={_databasePath};Default Timeout=30");
        connection.Open();
        using var pragma = connection.CreateCommand();
        pragma.CommandText = """
            PRAGMA foreign_keys = ON;
            PRAGMA synchronous = NORMAL;
            PRAGMA temp_store = MEMORY;
            """;
        pragma.ExecuteNonQuery();
        return connection;
    }

    private void EnsureMigrated()
    {
        using var conn = OpenConnection();
        using var tx = conn.BeginTransaction();

        using (var cmd = conn.CreateCommand())
        {
            cmd.Transaction = tx;
            cmd.CommandText = """
                CREATE TABLE IF NOT EXISTS LivingWorldSchemaMigrations (
                    Version INTEGER PRIMARY KEY,
                    Description TEXT NOT NULL,
                    AppliedAt TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS LivingWorldRuns (
                    RunId TEXT PRIMARY KEY,
                    Name TEXT NOT NULL,
                    CreatedAt TEXT NOT NULL,
                    UpdatedAt TEXT NOT NULL,
                    Revision INTEGER NOT NULL DEFAULT 0,
                    Status TEXT NOT NULL DEFAULT 'paused',
                    CalendarJson TEXT NOT NULL CHECK(json_valid(CalendarJson)),
                    StateJson TEXT NOT NULL CHECK(json_valid(StateJson))
                );
                CREATE TABLE IF NOT EXISTS LivingWorldTransactions (
                    TransactionId TEXT PRIMARY KEY,
                    RunId TEXT NOT NULL REFERENCES LivingWorldRuns(RunId) ON DELETE CASCADE,
                    CharacterId TEXT NOT NULL,
                    StepIndex INTEGER NOT NULL,
                    WorldDate TEXT NOT NULL,
                    Kind TEXT NOT NULL,
                    Amount REAL NOT NULL,
                    BalanceAfter REAL NOT NULL,
                    SavingsAfter REAL NOT NULL,
                    Description TEXT NOT NULL,
                    RequestId TEXT
                );
                CREATE INDEX IF NOT EXISTS idx_living_world_transactions_run
                    ON LivingWorldTransactions(RunId, StepIndex DESC);
                CREATE UNIQUE INDEX IF NOT EXISTS idx_living_world_transactions_run_request
                    ON LivingWorldTransactions(RunId, RequestId)
                    WHERE RequestId IS NOT NULL AND RequestId != '';
                CREATE TABLE IF NOT EXISTS LivingWorldRealtime (
                    Id INTEGER PRIMARY KEY CHECK(Id=1),
                    RunId TEXT NOT NULL
                );
                """;
            cmd.ExecuteNonQuery();
        }

        using (var check = conn.CreateCommand())
        {
            check.Transaction = tx;
            check.CommandText = "SELECT MAX(Version) FROM LivingWorldSchemaMigrations";
            var maxObj = check.ExecuteScalar();
            if (maxObj is long maxVer && maxVer > MigrationVersion)
                throw new InvalidOperationException("The living-world database schema is newer than this application.");
        }

        using (var ins = conn.CreateCommand())
        {
            ins.Transaction = tx;
            ins.CommandText = """
                INSERT OR IGNORE INTO LivingWorldSchemaMigrations (Version, Description, AppliedAt)
                VALUES ($ver, $desc, $at)
                """;
            ins.Parameters.AddWithValue("$ver", MigrationVersion);
            ins.Parameters.AddWithValue("$desc", "Add isolated living-world simulation runs and transaction ledger");
            ins.Parameters.AddWithValue("$at", DateTimeOffset.UtcNow.ToString("yyyy-MM-ddTHH:mm:sszzz"));
            ins.ExecuteNonQuery();
        }

        tx.Commit();
    }

    public string CreateRun(string name, string calendarJson, string stateJson, string status = "paused")
    {
        using var _ = JsonDocument.Parse(calendarJson);
        using var __ = JsonDocument.Parse(stateJson);
        var runId = Guid.NewGuid().ToString();
        var now = DateTimeOffset.UtcNow.ToString("yyyy-MM-ddTHH:mm:sszzz");

        using var conn = OpenConnection();
        using var tx = conn.BeginTransaction();
        using var cmd = conn.CreateCommand();
        cmd.Transaction = tx;
        cmd.CommandText = """
            INSERT INTO LivingWorldRuns (RunId, Name, CreatedAt, UpdatedAt, Revision, Status, CalendarJson, StateJson)
            VALUES ($id, $name, $created, $updated, 0, $status, $cal, $state)
            """;
        cmd.Parameters.AddWithValue("$id", runId);
        cmd.Parameters.AddWithValue("$name", string.IsNullOrWhiteSpace(name) ? "Living World Run" : name);
        cmd.Parameters.AddWithValue("$created", now);
        cmd.Parameters.AddWithValue("$updated", now);
        cmd.Parameters.AddWithValue("$status", status);
        cmd.Parameters.AddWithValue("$cal", calendarJson);
        cmd.Parameters.AddWithValue("$state", stateJson);
        cmd.ExecuteNonQuery();
        tx.Commit();
        return runId;
    }

    public LivingWorldRunRecord? LoadRun(string runId)
    {
        using var conn = OpenConnection();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = """
            SELECT RunId, Name, CreatedAt, UpdatedAt, Revision, Status, CalendarJson, StateJson
            FROM LivingWorldRuns
            WHERE RunId = $id
            """;
        cmd.Parameters.AddWithValue("$id", runId);
        using var reader = cmd.ExecuteReader();
        if (!reader.Read()) return null;
        return new LivingWorldRunRecord(
            reader.GetString(0),
            reader.GetString(1),
            reader.GetString(2),
            reader.GetString(3),
            reader.GetInt64(4),
            reader.GetString(5),
            reader.GetString(6),
            reader.GetString(7));
    }

    public IReadOnlyList<LivingWorldRunSummary> ListRuns()
    {
        var list = new List<LivingWorldRunSummary>();
        using var conn = OpenConnection();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = """
            SELECT RunId, Name, CreatedAt, UpdatedAt, Revision, Status
            FROM LivingWorldRuns
            ORDER BY UpdatedAt DESC, CreatedAt DESC
            """;
        using var reader = cmd.ExecuteReader();
        while (reader.Read())
        {
            list.Add(new LivingWorldRunSummary(
                reader.GetString(0),
                reader.GetString(1),
                reader.GetString(2),
                reader.GetString(3),
                reader.GetInt64(4),
                reader.GetString(5)));
        }
        return list;
    }

    public (long NewRevision, int InsertedTransactions) SaveRun(
        string runId,
        string calendarJson,
        string stateJson,
        IReadOnlyList<LivingWorldTransactionRecord>? transactions = null,
        long? expectedRevision = null,
        string? status = null)
    {
        using var _ = JsonDocument.Parse(calendarJson);
        using var __ = JsonDocument.Parse(stateJson);
        var now = DateTimeOffset.UtcNow.ToString("yyyy-MM-ddTHH:mm:sszzz");

        using var conn = OpenConnection();
        using var tx = conn.BeginTransaction();

        long currentRev;
        string currentStatus;
        using (var check = conn.CreateCommand())
        {
            check.Transaction = tx;
            check.CommandText = "SELECT Revision, Status FROM LivingWorldRuns WHERE RunId = $id";
            check.Parameters.AddWithValue("$id", runId);
            using var reader = check.ExecuteReader();
            if (!reader.Read())
                throw new RunConflictException($"Living world run '{runId}' does not exist.");
            currentRev = reader.GetInt64(0);
            currentStatus = reader.GetString(1);
        }

        if (expectedRevision.HasValue && currentRev != expectedRevision.Value)
            throw new RunConflictException($"Run '{runId}' revision mismatch: expected {expectedRevision.Value}, found {currentRev}.");

        long nextRev = currentRev + 1;
        using (var upd = conn.CreateCommand())
        {
            upd.Transaction = tx;
            upd.CommandText = """
                UPDATE LivingWorldRuns
                SET UpdatedAt = $updated,
                    Revision = $rev,
                    Status = $status,
                    CalendarJson = $cal,
                    StateJson = $state
                WHERE RunId = $id AND Revision = $prevRev
                """;
            upd.Parameters.AddWithValue("$updated", now);
            upd.Parameters.AddWithValue("$rev", nextRev);
            upd.Parameters.AddWithValue("$status", status ?? currentStatus);
            upd.Parameters.AddWithValue("$cal", calendarJson);
            upd.Parameters.AddWithValue("$state", stateJson);
            upd.Parameters.AddWithValue("$id", runId);
            upd.Parameters.AddWithValue("$prevRev", currentRev);
            if (upd.ExecuteNonQuery() != 1)
                throw new RunConflictException($"Run '{runId}' was modified concurrently.");
        }

        int insertedCount = 0;
        if (transactions is { Count: > 0 })
        {
            foreach (var item in transactions)
            {
                using var ins = conn.CreateCommand();
                ins.Transaction = tx;
                ins.CommandText = """
                    INSERT OR IGNORE INTO LivingWorldTransactions
                        (TransactionId, RunId, CharacterId, StepIndex, WorldDate, Kind, Amount, BalanceAfter, SavingsAfter, Description, RequestId)
                    VALUES ($txId, $runId, $charId, $step, $wdate, $kind, $amount, $bal, $sav, $desc, $reqId)
                    """;
                ins.Parameters.AddWithValue("$txId", string.IsNullOrWhiteSpace(item.TransactionId) ? Guid.NewGuid().ToString() : item.TransactionId);
                ins.Parameters.AddWithValue("$runId", runId);
                ins.Parameters.AddWithValue("$charId", item.CharacterId);
                ins.Parameters.AddWithValue("$step", item.StepIndex);
                ins.Parameters.AddWithValue("$wdate", item.WorldDate);
                ins.Parameters.AddWithValue("$kind", item.Kind);
                ins.Parameters.AddWithValue("$amount", item.Amount);
                ins.Parameters.AddWithValue("$bal", item.BalanceAfter);
                ins.Parameters.AddWithValue("$sav", item.SavingsAfter);
                ins.Parameters.AddWithValue("$desc", item.Description);
                ins.Parameters.AddWithValue("$reqId", (object?)item.RequestId ?? DBNull.Value);
                insertedCount += ins.ExecuteNonQuery();
            }
        }

        tx.Commit();
        return (nextRev, insertedCount);
    }

    public IReadOnlyList<LivingWorldTransactionRecord> RecentTransactions(string runId, int limit = 20)
    {
        var results = new List<LivingWorldTransactionRecord>();
        using var conn = OpenConnection();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = """
            SELECT TransactionId, RunId, CharacterId, StepIndex, WorldDate, Kind, Amount, BalanceAfter, SavingsAfter, Description, RequestId
            FROM LivingWorldTransactions
            WHERE RunId = $id
            ORDER BY StepIndex DESC, rowid DESC
            LIMIT $lim
            """;
        cmd.Parameters.AddWithValue("$id", runId);
        cmd.Parameters.AddWithValue("$lim", Math.Max(1, limit));
        using var reader = cmd.ExecuteReader();
        while (reader.Read())
        {
            results.Add(new LivingWorldTransactionRecord(
                reader.GetString(0),
                reader.GetString(1),
                reader.GetString(2),
                reader.GetInt64(3),
                reader.GetString(4),
                reader.GetString(5),
                reader.GetDouble(6),
                reader.GetDouble(7),
                reader.GetDouble(8),
                reader.GetString(9),
                reader.IsDBNull(10) ? null : reader.GetString(10)));
        }
        return results;
    }

    public string? GetRealtimeRunId()
    {
        using var conn = OpenConnection();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = "SELECT RunId FROM LivingWorldRealtime WHERE Id = 1";
        var obj = cmd.ExecuteScalar();
        return obj is string s && !string.IsNullOrWhiteSpace(s) ? s : null;
    }

    public void SetRealtimeRunId(string runId)
    {
        using var conn = OpenConnection();
        using var tx = conn.BeginTransaction();
        using var cmd = conn.CreateCommand();
        cmd.Transaction = tx;
        cmd.CommandText = "INSERT OR REPLACE INTO LivingWorldRealtime (Id, RunId) VALUES (1, $id)";
        cmd.Parameters.AddWithValue("$id", runId);
        cmd.ExecuteNonQuery();
        tx.Commit();
    }
}
