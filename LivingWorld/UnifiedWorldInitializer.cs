using System;
using System.Collections.Generic;
using System.IO;
using Microsoft.Data.Sqlite;

namespace MiraverseOSx.LivingWorld;

public sealed record WorldInitializationReport(
    bool IntegrityOk,
    int ForeignKeyViolations,
    int ReconciledProfileCategories,
    int ReconciledEntertainmentOrgs,
    int CharactersCount,
    int GeneratedCitizensCount,
    int CombinedIdentitiesCount,
    int MaidRegistryCount,
    int SpeciesProfilesCount,
    int UnresolvedSpeciesCount,
    int CharacterProfilesCount,
    int EntertainmentArtistsCount,
    int EntertainmentStaffCount,
    int CareersCount,
    int MissionsCount,
    int PublicDocumentsCount,
    int ArchiveDocumentsCount,
    int LoreEntriesCount,
    int EventsCount,
    string? ActiveRunId,
    int LivingCitizensLoaded,
    int RecurringEventsRegistered,
    string InitializedAtUtc);

/// <summary>
/// Single authoritative native initialization and database reconciliation workflow for MiraverseOSx.
/// Validates schema and integrity, reconciles database-native provenance idempotently without
/// resetting existing world runs or clocks, connects recurring events, and prepares the Living World
/// before starting the real-time simulation worker.
/// </summary>
internal static class UnifiedWorldInitializer
{
    public static WorldInitializationReport Initialize(string databasePath, NativeLivingWorldService? service = null)
    {
        if (string.IsNullOrWhiteSpace(databasePath))
            throw new ArgumentException("Database path is required.", nameof(databasePath));
        var fullPath = Path.GetFullPath(databasePath);
        if (!File.Exists(fullPath))
            throw new FileNotFoundException("Canonical database file was not found.", fullPath);

        int reconciledCategories = 0;
        int reconciledOrgs = 0;

        using (var db = new SqliteConnection($"Data Source={fullPath};Default Timeout=30"))
        {
            db.Open();

            // 1. Integrity and foreign-key checks
            using (var chk = db.CreateCommand())
            {
                chk.CommandText = "PRAGMA integrity_check;";
                var integrity = chk.ExecuteScalar()?.ToString() ?? "";
                if (!string.Equals(integrity, "ok", StringComparison.OrdinalIgnoreCase))
                    throw new InvalidOperationException($"SQLite integrity_check failed: {integrity}");
            }

            int fkViolations = 0;
            using (var fk = db.CreateCommand())
            {
                fk.CommandText = "PRAGMA foreign_key_check;";
                using var r = fk.ExecuteReader();
                while (r.Read()) fkViolations++;
            }
            if (fkViolations > 0)
                throw new InvalidOperationException($"SQLite foreign_key_check found {fkViolations} violation(s).");

            // 2. Transactional idempotent reconciliation of database-native provenance & soft references
            using var tx = db.BeginTransaction();
            if (TableExists(db, tx, "ProfileCollectionCategories") && TableExists(db, tx, "ProfileTypes"))
            {
                using var cmd = db.CreateCommand();
                cmd.Transaction = tx;
                cmd.CommandText = """
                    INSERT OR IGNORE INTO ProfileCollectionCategories (Collection, ProfileTypeId)
                    SELECT 'ENTERTAINMENT_CITIZENS', 'background'
                    WHERE EXISTS (SELECT 1 FROM ProfileTypes WHERE ProfileTypeId = 'background');
                    """;
                reconciledCategories = cmd.ExecuteNonQuery();
            }

            if (TableExists(db, tx, "EntertainmentOrganizations") && TableExists(db, tx, "EntertainmentStaff"))
            {
                using var cmd = db.CreateCommand();
                cmd.Transaction = tx;
                cmd.CommandText = """
                    INSERT OR IGNORE INTO EntertainmentOrganizations (
                        OrganizationId, Name, ShortName, Sector, Kind, Domain, Handle, Realm, Seat, Tagline,
                        CommissionRate, RoyaltySplitArtist, VenueCapacity, MinRecognitionRequired, RentalCostCredits, DataJson, UpdatedAt
                    )
                    SELECT 'ORG_MERIDION_FASHION_WEEK', 'Meridion Fashion Week', 'Fashion Week',
                           'Fashion, Modeling & Visuals', 'Cultural Event Organization', 'fashionweek.mer', '@meridionfashionweek',
                           'Pan-Meridion', 'Aureline', 'Seasonal runway, haute couture, and designer showcase administration.',
                           0.0, 1.0, 0, 0.0, 0.0, '{}', $now
                    WHERE EXISTS (SELECT 1 FROM EntertainmentStaff WHERE OrganizationId = 'ORG_MERIDION_FASHION_WEEK');
                    """;
                cmd.Parameters.AddWithValue("$now", DateTime.UtcNow.ToString("O"));
                reconciledOrgs = cmd.ExecuteNonQuery();
            }

            if (TableExists(db, tx, "ContentMigrations"))
            {
                using var cmd = db.CreateCommand();
                cmd.Transaction = tx;
                cmd.CommandText = """
                    INSERT OR IGNORE INTO ContentMigrations (Version, Description)
                    VALUES (8, 'Unified native database reconciliation and world initialization: registered ENTERTAINMENT_CITIZENS profile collection and reconciled entertainment organization references');
                    """;
                cmd.ExecuteNonQuery();
            }

            tx.Commit();
        }

        // 3. Connect Living World runtime (preserving existing run/clock) and register recurring events idempotently
        string? activeRunId = null;
        int livingCount = 0;
        int recurringRegistered = 0;
        if (service is not null)
        {
            activeRunId = service.EnsureLiveWorld();
            var engine = service.GetOrLoadEngine(activeRunId);
            engine.RefreshCitizensFromDatabase();
            livingCount = engine.LivingCitizens.Count;
            recurringRegistered = RegisterRecurringEvents(fullPath, engine);
        }

        // 4. Read verified post-reconciliation counts
        using var ro = new SqliteConnection($"Data Source={fullPath};Mode=ReadOnly");
        ro.Open();

        int Count(string sql)
        {
            using var c = ro.CreateCommand();
            c.CommandText = sql;
            return Convert.ToInt32(c.ExecuteScalar() ?? 0);
        }

        bool HasTable(string t)
        {
            using var c = ro.CreateCommand();
            c.CommandText = "SELECT 1 FROM sqlite_master WHERE type='table' AND name=$n LIMIT 1;";
            c.Parameters.AddWithValue("$n", t);
            return c.ExecuteScalar() is not null;
        }

        int chars = HasTable("Characters") ? Count("SELECT COUNT(*) FROM Characters") : 0;
        int gen = HasTable("GeneratedCitizens") ? Count("SELECT COUNT(*) FROM GeneratedCitizens") : 0;
        int maids = HasTable("MaidRegistry") ? Count("SELECT COUNT(*) FROM MaidRegistry") : 0;
        int spProf = HasTable("CharacterSpeciesProfiles") ? Count("SELECT COUNT(*) FROM CharacterSpeciesProfiles") : 0;
        int spUnres = HasTable("CharacterSpeciesProfiles") ? Count("SELECT COUNT(*) FROM CharacterSpeciesProfiles WHERE COALESCE(classification_review_needed,0) != 0 OR species_id IS NULL OR TRIM(species_id) = ''") : 0;
        int charProf = HasTable("CharacterProfiles") ? Count("SELECT COUNT(*) FROM CharacterProfiles") : 0;
        int entArt = HasTable("EntertainmentArtists") ? Count("SELECT COUNT(*) FROM EntertainmentArtists") : 0;
        int entStf = HasTable("EntertainmentStaff") ? Count("SELECT COUNT(*) FROM EntertainmentStaff") : 0;
        int careers = HasTable("Careers") ? Count("SELECT COUNT(*) FROM Careers") : 0;
        int missions = HasTable("Missions") ? Count("SELECT COUNT(*) FROM Missions") : 0;
        int pubDocs = HasTable("Documents") ? Count("SELECT COUNT(*) FROM Documents WHERE COALESCE(folder,'') NOT LIKE '/Development Archives/%'") : 0;
        int archDocs = HasTable("Documents") ? Count("SELECT COUNT(*) FROM Documents WHERE COALESCE(folder,'') LIKE '/Development Archives/%'") : 0;
        int lore = HasTable("Lore_Entries") ? Count("SELECT COUNT(*) FROM Lore_Entries") : 0;
        int events = HasTable("Events") ? Count("SELECT COUNT(*) FROM Events") : 0;

        return new WorldInitializationReport(
            IntegrityOk: true,
            ForeignKeyViolations: 0,
            ReconciledProfileCategories: reconciledCategories,
            ReconciledEntertainmentOrgs: reconciledOrgs,
            CharactersCount: chars,
            GeneratedCitizensCount: gen,
            CombinedIdentitiesCount: chars + gen,
            MaidRegistryCount: maids,
            SpeciesProfilesCount: spProf,
            UnresolvedSpeciesCount: spUnres,
            CharacterProfilesCount: charProf,
            EntertainmentArtistsCount: entArt,
            EntertainmentStaffCount: entStf,
            CareersCount: careers,
            MissionsCount: missions,
            PublicDocumentsCount: pubDocs,
            ArchiveDocumentsCount: archDocs,
            LoreEntriesCount: lore,
            EventsCount: events,
            ActiveRunId: activeRunId,
            LivingCitizensLoaded: livingCount,
            RecurringEventsRegistered: recurringRegistered,
            InitializedAtUtc: DateTime.UtcNow.ToString("O"));
    }

    private static int RegisterRecurringEvents(string dbPath, PopulationEngine engine)
    {
        int count = 0;
        using var ro = new SqliteConnection($"Data Source={dbPath};Mode=ReadOnly");
        ro.Open();

        long baseMinute = engine.Coordinator.Clock.ElapsedMinutes;
        long currentDay = engine.Coordinator.Clock.DayIndex;

        using (var chk = ro.CreateCommand())
        {
            chk.CommandText = "SELECT 1 FROM sqlite_master WHERE type='table' AND name='EntertainmentCalendarEvents' LIMIT 1;";
            if (chk.ExecuteScalar() is not null)
            {
                using var cmd = ro.CreateCommand();
                cmd.CommandText = "SELECT EventId, Name, IntervalDays, NextOccurrenceDay FROM EntertainmentCalendarEvents WHERE IntervalDays > 0 ORDER BY EventId;";
                using var r = cmd.ExecuteReader();
                while (r.Read())
                {
                    var eid = r.GetString(0);
                    var name = r.GetString(1);
                    int intervalDays = Math.Max(1, r.GetInt32(2));
                    long nextDay = Math.Max(currentDay + 1, r.GetInt32(3));
                    long dueMinute = Math.Max(baseMinute + 30, nextDay * 1440L);
                    if (engine.Coordinator.Scheduler.Schedule(new ScheduledWorldEvent(
                        EventId: $"cal:{eid}",
                        DueMinute: dueMinute,
                        Kind: "entertainment.calendar_event",
                        ProtectionClass: EventProtectionClass.IndependentWorldEvent,
                        Priority: 15,
                        RecurrenceMinutes: intervalDays * 1440,
                        IdempotencyKey: $"init:ent-cal:{eid}",
                        Payload: new Dictionary<string, object?> { ["eventId"] = eid, ["name"] = name })))
                    {
                        count++;
                    }
                }
            }
        }

        using (var chk = ro.CreateCommand())
        {
            chk.CommandText = "SELECT 1 FROM sqlite_master WHERE type='table' AND name='Events' LIMIT 1;";
            if (chk.ExecuteScalar() is not null)
            {
                using var cmd = ro.CreateCommand();
                cmd.CommandText = "SELECT id, name, COALESCE(type,'Cultural'), COALESCE(duration_ticks, 10) FROM Events ORDER BY id;";
                using var r = cmd.ExecuteReader();
                while (r.Read())
                {
                    var eid = r.GetString(0);
                    var name = r.GetString(1);
                    var kind = r.GetString(2);
                    int dur = Math.Max(1, r.GetInt32(3));
                    if (engine.Coordinator.Scheduler.Schedule(new ScheduledWorldEvent(
                        EventId: $"world-evt:{eid}",
                        DueMinute: baseMinute + 1440L,
                        Kind: $"world.{kind.ToLowerInvariant()}",
                        ProtectionClass: EventProtectionClass.IndependentWorldEvent,
                        Priority: 20,
                        RecurrenceMinutes: 365 * 1440,
                        IdempotencyKey: $"init:world-evt:{eid}",
                        Payload: new Dictionary<string, object?> { ["eventId"] = eid, ["name"] = name, ["durationTicks"] = dur })))
                    {
                        count++;
                    }
                }
            }
        }

        return count;
    }

    private static bool TableExists(SqliteConnection db, SqliteTransaction tx, string tableName)
    {
        using var cmd = db.CreateCommand();
        cmd.Transaction = tx;
        cmd.CommandText = "SELECT 1 FROM sqlite_master WHERE type='table' AND name=$n LIMIT 1;";
        cmd.Parameters.AddWithValue("$n", tableName);
        return cmd.ExecuteScalar() is not null;
    }
}
