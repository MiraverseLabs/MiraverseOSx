using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.Json;
using Microsoft.Data.Sqlite;

namespace MiraverseOSx.LivingWorld.Entertainment;

/// <summary>
/// Idempotently seeds the Meridion Entertainment Framework dataset into SQLite:
/// - Mendari nonmagical humanoid species (MR-387)
/// - 46 new organizations (labels, studios, fashion houses, performing arts, film, sports, clubs)
/// - 61 new celebrities (preserving Nyla Baptiste untouched)
/// - 80 named industry professionals
/// - 23 groups (10 social circles, 6 bands/ensembles, 7 creative collectives)
/// - 10 recurring calendar events (including Game of the 8 / 8GAME)
/// - 32 individualized lifestyle and motivation profiles
/// </summary>
public static class EntertainmentFrameworkSeeder
{
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNameCaseInsensitive = true
    };

    private static string? ResolveSeedPath()
    {
        var candidates = new[]
        {
            Path.Combine(AppContext.BaseDirectory, "data", "entertainment-framework-seed.json"),
            Path.Combine(Directory.GetCurrentDirectory(), "data", "entertainment-framework-seed.json"),
            @"D:\MiraverseOSx\data\entertainment-framework-seed.json"
        };
        return candidates.FirstOrDefault(File.Exists);
    }

    private static bool TableExists(SqliteConnection db, string tableName)
    {
        using var cmd = db.CreateCommand();
        cmd.CommandText = "SELECT 1 FROM sqlite_master WHERE type='table' AND name=$n LIMIT 1;";
        cmd.Parameters.AddWithValue("$n", tableName);
        return cmd.ExecuteScalar() is not null;
    }

    public static void EnsureSeeded(string dbPath)
    {
        var seedPath = ResolveSeedPath();
        if (string.IsNullOrEmpty(seedPath)) return;

        using var doc = JsonDocument.Parse(File.ReadAllText(seedPath));
        var root = doc.RootElement;

        using var db = new SqliteConnection($"Data Source={dbPath};Default Timeout=5");
        db.Open();
        using var tx = db.BeginTransaction();

        string now = DateTime.UtcNow.ToString("O");

        // 1. Ensure additive framework tables always exist
        using (var ddl = db.CreateCommand())
        {
            ddl.Transaction = tx;
            ddl.CommandText = """
                CREATE TABLE IF NOT EXISTS EntertainmentGroups (
                    GroupId TEXT PRIMARY KEY,
                    Name TEXT NOT NULL,
                    GroupKind TEXT NOT NULL,
                    Affiliation TEXT NOT NULL DEFAULT '',
                    Description TEXT NOT NULL DEFAULT '',
                    UpdatedAt TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS EntertainmentGroupMembers (
                    GroupId TEXT NOT NULL,
                    MemberName TEXT NOT NULL,
                    RoleNote TEXT NOT NULL DEFAULT 'Member',
                    PRIMARY KEY (GroupId, MemberName)
                );
                CREATE TABLE IF NOT EXISTS EntertainmentCalendarEvents (
                    EventId TEXT PRIMARY KEY,
                    Name TEXT NOT NULL,
                    CommercialBrand TEXT NOT NULL DEFAULT '',
                    Frequency TEXT NOT NULL,
                    FunctionSummary TEXT NOT NULL DEFAULT '',
                    IntervalDays INTEGER NOT NULL DEFAULT 30,
                    NextOccurrenceDay INTEGER NOT NULL DEFAULT 30,
                    IsNewProposal INTEGER NOT NULL DEFAULT 1,
                    UpdatedAt TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS EntertainmentNpcProfiles (
                    CharacterName TEXT PRIMARY KEY,
                    RoleKind TEXT NOT NULL,
                    Interests TEXT NOT NULL DEFAULT '',
                    Lifestyle TEXT NOT NULL DEFAULT '',
                    PrimaryMotivation TEXT NOT NULL DEFAULT '',
                    UpdatedAt TEXT NOT NULL
                );
                """;
            ddl.ExecuteNonQuery();
        }

        // 2. Ensure 'Mendari' nonmagical humanoid species exists if Species table is present
        if (TableExists(db, "SpeciesFamilies") && TableExists(db, "Species"))
        {
            using (var fam = db.CreateCommand())
            {
                fam.Transaction = tx;
                fam.CommandText = """
                    INSERT OR IGNORE INTO SpeciesFamilies (family_id, name, category, classification_type, description, record_count)
                    VALUES ('fam-mendari', 'Mendari', 'Sapient & supernatural', 'biological_species', 'Mendari — Nonmagical humanoids who have no innate magical or elemental ability.', 1);
                    """;
                fam.ExecuteNonQuery();
            }
            using (var sp = db.CreateCommand())
            {
                sp.Transaction = tx;
                sp.CommandText = """
                    INSERT OR IGNORE INTO Species (
                        id, name, slug, realm, category, family_id, family_name, classification_type,
                        is_biological_species, is_sapient, is_fauna, is_playable_lineage,
                        affinity, description, canon_status, is_provisional, lifespan, profile_status,
                        abilities_summary, limitations, ability_constraints, power_review, raw_json, source_sha256, updated_at
                    ) VALUES (
                        'MR-387', 'Mendari', 'mendari', 'All Realms', 'Sapient & supernatural',
                        'fam-mendari', 'Mendari', 'biological_species',
                        1, 1, 0, 1,
                        'None',
                        'Nonmagical humanoids distributed across all eight realms. Have no innate magical or elemental abilities; may use external enchanted objects and magical technology.',
                        'Established', 0, 'Up to ~200 years', 'Approved Canon',
                        'No innate magical or elemental ability.', 'No innate magic.',
                        'Nonmagical biological lineage.', 'Approved user-selected term for nonmagical humanoids.',
                        '{"id":"MR-387","name":"Mendari","innateMagic":false}', '', $now
                    );
                    """;
                sp.Parameters.AddWithValue("$now", now);
                sp.ExecuteNonQuery();
            }
        }

        // 3. Ensure 'seed' run anchor exists if LivingWorldRuns is present so FK constraints are satisfied cleanly
        if (TableExists(db, "LivingWorldRuns"))
        {
            using var runCmd = db.CreateCommand();
            runCmd.Transaction = tx;
            runCmd.CommandText = """
                INSERT OR IGNORE INTO LivingWorldRuns (RunId, Name, CreatedAt, UpdatedAt, Revision, Status, CalendarJson, StateJson)
                VALUES ('seed', 'Canonical Entertainment Seed Roster', '1970-01-01T00:00:00Z', '1970-01-01T00:00:00Z', 0, 'seed', '{}', '{}');
                """;
            runCmd.ExecuteNonQuery();
        }

        // 4. Seed 46 new organizations (+ ORG_SOCIAL_REGISTER if absent) without touching existing 25 orgs
        if (TableExists(db, "EntertainmentOrganizations"))
        {
            InsertOrgIfMissing(db, tx, "ORG_SOCIAL_REGISTER", "The Social Register", "Social Register", "Media & Recognition", "Society & Patronage Publication", "socialregister.mer", "@socialregister", "Orynvell", "Aureline", "High society, fashion, heritage, residences, arts and patronage.", 0.0, 1.0, "{}", now);

            if (root.TryGetProperty("organizations", out var orgs))
            {
                foreach (var o in orgs.EnumerateArray())
                {
                    string oid = o.GetProperty("organizationId").GetString() ?? "";
                    if (string.IsNullOrWhiteSpace(oid)) continue;
                    InsertOrgIfMissing(
                        db, tx,
                        oid,
                        o.GetProperty("name").GetString() ?? oid,
                        o.GetProperty("shortName").GetString() ?? oid,
                        o.GetProperty("sector").GetString() ?? "Entertainment",
                        o.GetProperty("kind").GetString() ?? "Organization",
                        o.GetProperty("domain").GetString() ?? "meridion.mer",
                        o.GetProperty("handle").GetString() ?? "@org",
                        o.GetProperty("realm").GetString() ?? "Pan-Meridion",
                        o.GetProperty("seat").GetString() ?? "Pan-Meridion",
                        o.GetProperty("tagline").GetString() ?? "",
                        o.TryGetProperty("commissionRate", out var cr) ? cr.GetDouble() : 0.15,
                        o.TryGetProperty("royaltySplitArtist", out var rs) ? rs.GetDouble() : 0.80,
                        o.TryGetProperty("extra", out var ex) ? ex.GetRawText() : "{}",
                        now
                    );
                }
            }
        }

        // 5. Seed 61 new celebrities (leaving preserveExisting = true records like Nyla Baptiste untouched)
        if (TableExists(db, "EntertainmentArtists") && root.TryGetProperty("celebrities", out var celebs))
        {
            foreach (var c in celebs.EnumerateArray())
            {
                if (c.TryGetProperty("preserveExisting", out var pres) && pres.ValueKind == JsonValueKind.True)
                    continue;

                string artistId = c.GetProperty("artistId").GetString() ?? "";
                if (string.IsNullOrWhiteSpace(artistId)) continue;

                string stageName = c.GetProperty("stageName").GetString() ?? "";
                string charId = c.GetProperty("characterId").GetString() ?? "";
                string privacy = c.GetProperty("privacyBoundary").GetString() ?? "guarded";
                string tier = c.GetProperty("fameLevel").GetString() ?? "Established";
                double recScore = c.TryGetProperty("recognitionScore", out var rsc) ? rsc.GetDouble() : 50.0;
                string discs = c.TryGetProperty("disciplines", out var d) ? d.GetRawText() : "[]";
                string genres = JsonSerializer.Serialize(new[]
                {
                    c.TryGetProperty("sector", out var sec) ? (sec.GetString() ?? "Entertainment") : "Entertainment",
                    c.TryGetProperty("speciesLabel", out var spl) ? (spl.GetString() ?? "") : ""
                }.Where(s => !string.IsNullOrEmpty(s)));

                string bio = c.GetProperty("bio").GetString() ?? "";
                if (string.Equals(privacy, "anonymous", StringComparison.OrdinalIgnoreCase))
                {
                    bio = $"{bio} [Confidential identity protected — public artist profile only.]";
                }

                using var ins = db.CreateCommand();
                ins.Transaction = tx;
                ins.CommandText = """
                    INSERT OR IGNORE INTO EntertainmentArtists (
                        RunId, ArtistId, CharacterId, StageName, Origin, CareerStatus, PrivacyBoundary, Tier,
                        GuildMember, ManagerOrgId, LabelOrgId, PublisherOrgId, PrOrgId, DistributorOrgId,
                        Recognition, Favorability, IndustryReputation, FanLoyalty, ArtisticCredibility,
                        CommercialInfluence, CulturalInfluence, MediaVisibility,
                        FanCount, MonthlyListeners, TotalRoyaltiesEarned, TotalBoxOfficeEarned, UnclaimedPlayerRoyalties,
                        DisciplinesJson, GenresJson, Bio, LastActiveDay, UpdatedAt
                    ) VALUES (
                        'seed', $aid, $cid, $name, 'hybrid', 'active', $priv, $tier,
                        0, '', '', '', '', '',
                        $rec, 58, $rep, $loyalty, $cred, $comm, $cult, $vis,
                        $fans, $listeners, 0, 0, 0,
                        $discs, $genres, $bio, 0, $now
                    );
                    """;
                ins.Parameters.AddWithValue("$aid", artistId);
                ins.Parameters.AddWithValue("$cid", charId);
                ins.Parameters.AddWithValue("$name", stageName);
                ins.Parameters.AddWithValue("$priv", privacy);
                ins.Parameters.AddWithValue("$tier", tier);
                ins.Parameters.AddWithValue("$rec", recScore);
                ins.Parameters.AddWithValue("$rep", Math.Clamp(recScore * 0.9, 15, 95));
                ins.Parameters.AddWithValue("$loyalty", Math.Clamp(recScore * 0.85, 15, 95));
                ins.Parameters.AddWithValue("$cred", Math.Clamp(recScore * 0.92, 20, 96));
                ins.Parameters.AddWithValue("$comm", Math.Clamp(recScore * 0.80, 10, 95));
                ins.Parameters.AddWithValue("$cult", Math.Clamp(recScore * 0.82, 15, 95));
                ins.Parameters.AddWithValue("$vis", string.Equals(privacy, "anonymous", StringComparison.OrdinalIgnoreCase) ? 38.0 : Math.Clamp(recScore * 0.85, 15, 95));
                ins.Parameters.AddWithValue("$fans", (int)(recScore * 250));
                ins.Parameters.AddWithValue("$listeners", (int)(recScore * 600));
                ins.Parameters.AddWithValue("$discs", discs);
                ins.Parameters.AddWithValue("$genres", genres);
                ins.Parameters.AddWithValue("$bio", bio);
                ins.Parameters.AddWithValue("$now", now);
                ins.ExecuteNonQuery();
            }
        }

        // 6. Seed 80 industry professionals
        if (TableExists(db, "EntertainmentStaff") && root.TryGetProperty("professionals", out var pros))
        {
            foreach (var p in pros.EnumerateArray())
            {
                string sid = p.GetProperty("staffId").GetString() ?? "";
                if (string.IsNullOrWhiteSpace(sid)) continue;
                var meta = JsonSerializer.Serialize(new
                {
                    age = p.TryGetProperty("age", out var age) ? age.GetInt32() : 35,
                    speciesId = p.TryGetProperty("speciesId", out var spid) ? spid.GetString() : "PENDING_HUMANOID",
                    speciesLabel = p.TryGetProperty("speciesLabel", out var spl) ? spl.GetString() : "Humanoid (pending)",
                    originRealm = p.TryGetProperty("originRealm", out var orgR) ? orgR.GetString() : "",
                    organizationName = p.TryGetProperty("organizationName", out var orgN) ? orgN.GetString() : "",
                    personality = p.TryGetProperty("personality", out var pers) ? pers.GetString() : ""
                });

                using var ins = db.CreateCommand();
                ins.Transaction = tx;
                ins.CommandText = """
                    INSERT OR IGNORE INTO EntertainmentStaff (
                        RunId, StaffId, CharacterId, Name, OrganizationId, CareerFamily,
                        RoleTitle, EmploymentKind, SkillLevel, Status, DataJson, UpdatedAt
                    ) VALUES (
                        'seed', $sid, $cid, $name, $oid, $fam,
                        $role, 'staff', 68, 'active', $data, $now
                    );
                    """;
                ins.Parameters.AddWithValue("$sid", sid);
                ins.Parameters.AddWithValue("$cid", p.GetProperty("characterId").GetString() ?? "");
                ins.Parameters.AddWithValue("$name", p.GetProperty("name").GetString() ?? "");
                ins.Parameters.AddWithValue("$oid", p.GetProperty("organizationId").GetString() ?? "");
                ins.Parameters.AddWithValue("$fam", p.GetProperty("careerFamily").GetString() ?? "production");
                ins.Parameters.AddWithValue("$role", p.GetProperty("roleTitle").GetString() ?? "Specialist");
                ins.Parameters.AddWithValue("$data", meta);
                ins.Parameters.AddWithValue("$now", now);
                ins.ExecuteNonQuery();
            }
        }

        // 7. Seed 23 Groups (10 social circles, 6 bands, 7 collectives)
        if (root.TryGetProperty("groups", out var groups))
        {
            foreach (var g in groups.EnumerateArray())
            {
                string gid = g.GetProperty("groupId").GetString() ?? "";
                if (string.IsNullOrWhiteSpace(gid)) continue;
                using (var gc = db.CreateCommand())
                {
                    gc.Transaction = tx;
                    gc.CommandText = """
                        INSERT OR IGNORE INTO EntertainmentGroups (GroupId, Name, GroupKind, Affiliation, Description, UpdatedAt)
                        VALUES ($gid, $name, $kind, $aff, $desc, $now);
                        """;
                    gc.Parameters.AddWithValue("$gid", gid);
                    gc.Parameters.AddWithValue("$name", g.GetProperty("name").GetString() ?? "");
                    gc.Parameters.AddWithValue("$kind", g.GetProperty("groupKind").GetString() ?? "social_circle");
                    gc.Parameters.AddWithValue("$aff", g.GetProperty("affiliation").GetString() ?? "");
                    gc.Parameters.AddWithValue("$desc", g.GetProperty("description").GetString() ?? "");
                    gc.Parameters.AddWithValue("$now", now);
                    gc.ExecuteNonQuery();
                }
                if (g.TryGetProperty("members", out var members))
                {
                    foreach (var m in members.EnumerateArray())
                    {
                        string memberName = m.GetString() ?? "";
                        if (string.IsNullOrWhiteSpace(memberName)) continue;
                        using var mc = db.CreateCommand();
                        mc.Transaction = tx;
                        mc.CommandText = """
                            INSERT OR IGNORE INTO EntertainmentGroupMembers (GroupId, MemberName, RoleNote)
                            VALUES ($gid, $mname, 'Member');
                            """;
                        mc.Parameters.AddWithValue("$gid", gid);
                        mc.Parameters.AddWithValue("$mname", memberName);
                        mc.ExecuteNonQuery();
                    }
                }
            }
        }

        // 8. Seed 10 Recurring Calendar Events (including Game of the 8 / 8GAME)
        if (root.TryGetProperty("calendarEvents", out var evts))
        {
            foreach (var ev in evts.EnumerateArray())
            {
                string eid = ev.GetProperty("eventId").GetString() ?? "";
                if (string.IsNullOrWhiteSpace(eid)) continue;
                string freq = ev.GetProperty("frequency").GetString() ?? "Annual";
                int interval = freq.Contains("Monthly", StringComparison.OrdinalIgnoreCase) ? 30
                    : freq.Contains("Twice", StringComparison.OrdinalIgnoreCase) ? 180
                    : freq.Contains("Seasonal", StringComparison.OrdinalIgnoreCase) ? 90
                    : freq.Contains("Multiple", StringComparison.OrdinalIgnoreCase) ? 75
                    : freq.Contains("four years", StringComparison.OrdinalIgnoreCase) ? 1460
                    : 365;

                using var ec = db.CreateCommand();
                ec.Transaction = tx;
                ec.CommandText = """
                    INSERT OR IGNORE INTO EntertainmentCalendarEvents (
                        EventId, Name, CommercialBrand, Frequency, FunctionSummary, IntervalDays, NextOccurrenceDay, IsNewProposal, UpdatedAt
                    ) VALUES (
                        $eid, $name, $brand, $freq, $fn, $intv, $next, $isNew, $now
                    );
                    """;
                ec.Parameters.AddWithValue("$eid", eid);
                ec.Parameters.AddWithValue("$name", ev.GetProperty("name").GetString() ?? "");
                ec.Parameters.AddWithValue("$brand", ev.GetProperty("commercialBrand").GetString() ?? "");
                ec.Parameters.AddWithValue("$freq", freq);
                ec.Parameters.AddWithValue("$fn", ev.GetProperty("functionSummary").GetString() ?? "");
                ec.Parameters.AddWithValue("$intv", interval);
                ec.Parameters.AddWithValue("$next", interval);
                ec.Parameters.AddWithValue("$isNew", ev.TryGetProperty("isNewProposal", out var np) && np.ValueKind == JsonValueKind.True ? 1 : 0);
                ec.Parameters.AddWithValue("$now", now);
                ec.ExecuteNonQuery();
            }
        }

        // 9. Seed 32 Individualized Lifestyle Profiles
        if (root.TryGetProperty("lifestyles", out var lifestyles))
        {
            foreach (var ls in lifestyles.EnumerateArray())
            {
                string cname = ls.GetProperty("characterName").GetString() ?? "";
                if (string.IsNullOrWhiteSpace(cname)) continue;
                using var lc = db.CreateCommand();
                lc.Transaction = tx;
                lc.CommandText = """
                    INSERT OR IGNORE INTO EntertainmentNpcProfiles (
                        CharacterName, RoleKind, Interests, Lifestyle, PrimaryMotivation, UpdatedAt
                    ) VALUES ($cname, $rkind, $int, $life, $mot, $now);
                    """;
                lc.Parameters.AddWithValue("$cname", cname);
                lc.Parameters.AddWithValue("$rkind", ls.GetProperty("roleKind").GetString() ?? "celebrity");
                lc.Parameters.AddWithValue("$int", ls.GetProperty("interests").GetString() ?? "");
                lc.Parameters.AddWithValue("$life", ls.GetProperty("lifestyle").GetString() ?? "");
                lc.Parameters.AddWithValue("$mot", ls.GetProperty("primaryMotivation").GetString() ?? "");
                lc.Parameters.AddWithValue("$now", now);
                lc.ExecuteNonQuery();
            }
        }

        tx.Commit();
    }

    private static void InsertOrgIfMissing(
        SqliteConnection db,
        SqliteTransaction tx,
        string id,
        string name,
        string shortName,
        string sector,
        string kind,
        string domain,
        string handle,
        string realm,
        string seat,
        string tagline,
        double commissionRate,
        double royaltySplitArtist,
        string dataJson,
        string now)
    {
        using var cmd = db.CreateCommand();
        cmd.Transaction = tx;
        cmd.CommandText = """
            INSERT OR IGNORE INTO EntertainmentOrganizations (
                OrganizationId, Name, ShortName, Sector, Kind, Domain, Handle, Realm, Seat, Tagline,
                CommissionRate, RoyaltySplitArtist, VenueCapacity, MinRecognitionRequired, RentalCostCredits, DataJson, UpdatedAt
            ) VALUES (
                $id, $name, $short, $sec, $kind, $dom, $hand, $realm, $seat, $tag,
                $comm, $roy, 0, 0, 0, $data, $now
            );
            """;
        cmd.Parameters.AddWithValue("$id", id);
        cmd.Parameters.AddWithValue("$name", name);
        cmd.Parameters.AddWithValue("$short", shortName);
        cmd.Parameters.AddWithValue("$sec", sector);
        cmd.Parameters.AddWithValue("$kind", kind);
        cmd.Parameters.AddWithValue("$dom", domain);
        cmd.Parameters.AddWithValue("$hand", handle);
        cmd.Parameters.AddWithValue("$realm", realm);
        cmd.Parameters.AddWithValue("$seat", seat);
        cmd.Parameters.AddWithValue("$tag", tagline);
        cmd.Parameters.AddWithValue("$comm", commissionRate);
        cmd.Parameters.AddWithValue("$roy", royaltySplitArtist);
        cmd.Parameters.AddWithValue("$data", string.IsNullOrWhiteSpace(dataJson) ? "{}" : dataJson);
        cmd.Parameters.AddWithValue("$now", now);
        cmd.ExecuteNonQuery();
    }
}
