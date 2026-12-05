using System;
using System.Collections.Generic;
using System.Linq;
using Microsoft.Data.Sqlite;
using MiraverseOSx.LivingWorld;
using MiraverseOSx.LivingWorld.Dga;

namespace MiraverseOSx.Ai.Mai
{
    public sealed record MaiAccessContext(
        string CitizenKey,
        string DisplayName,
        string Maid,
        string HomeRealm,
        int ClearanceLevel,
        bool IsAdmin
    );

    public sealed record MaiDatabaseRecordHit(
        string EntityType,
        string Id,
        string Name,
        string Summary,
        string AccessTier,
        string SourceTable
    );

    public sealed record MaiLivingWorldSnapshot(
        bool Connected,
        string EngineMode,
        string LiveRunId,
        int LivingCitizenCount,
        string WorldDateSummary,
        string OfflineBriefingHeadline,
        List<string> OfflineHighlights,
        List<string> RecentEvents
    );

    public sealed record MaiBriefingData(
        MaiLivingWorldSnapshot LivingWorld,
        List<MaiDatabaseRecordHit> UpcomingConcerts,
        List<MaiDatabaseRecordHit> OpenAuditions,
        int CanonicalCitizenCount,
        int ActiveGeneratedCitizenCount,
        int SpeciesCount
    );

    /// <summary>
    /// Permission-controlled, strictly parameterized read-only gateway over miraverse.db
    /// and the native C#/.NET Living World Engine. Never accepts raw SQL.
    /// </summary>
    public sealed class MaiDataGateway
    {
        private readonly string _sourceDbPath;
        private readonly NativeLivingWorldService? _livingWorld;
        private readonly DgaInstitutionalService? _dgaService;

        public MaiDataGateway(string sourceDbPath) : this(sourceDbPath, null, null) { }

        internal MaiDataGateway(string sourceDbPath, NativeLivingWorldService? livingWorld, DgaInstitutionalService? dgaService = null)
        {
            _sourceDbPath = sourceDbPath;
            _livingWorld = livingWorld;
            _dgaService = dgaService;
        }

        private SqliteConnection OpenReadOnly()
        {
            var conn = new SqliteConnection($"Data Source={_sourceDbPath};Mode=ReadOnly");
            conn.Open();
            return conn;
        }

        /// <summary>
        /// Searches authorized canonical entities matching the citizen's query while enforcing
        /// public vs. institutional vs. administrator access boundaries.
        /// </summary>
        public List<MaiDatabaseRecordHit> SearchAuthorizedRecords(string query, MaiAccessContext access, int maxPerCategory = 3)
        {
            var hits = new List<MaiDatabaseRecordHit>();
            if (string.IsNullOrWhiteSpace(query) || !System.IO.File.Exists(_sourceDbPath)) return hits;

            var keywords = ExtractSearchKeywords(query);
            if (keywords.Count == 0) return hits;
            string primary = keywords[0];
            string like = $"%{primary}%";

            try
            {
                using var db = OpenReadOnly();

                // 1. Canonical Characters (public fields only — NotesJson withheld unless admin)
                using (var cmd = db.CreateCommand())
                {
                    cmd.CommandText = """
                        SELECT CharacterId, Name, COALESCE(Title,''), COALESCE(Occupation,''), COALESCE(HomeRealm,''), COALESCE(Maid,'')
                        FROM BrowseCharacters
                        WHERE LOWER(Name) LIKE $like OR LOWER(COALESCE(Aliases,'')) LIKE $like OR LOWER(COALESCE(Occupation,'')) LIKE $like
                        LIMIT $lim;
                    """;
                    cmd.Parameters.AddWithValue("$like", like);
                    cmd.Parameters.AddWithValue("$lim", maxPerCategory);
                    using var r = cmd.ExecuteReader();
                    while (r.Read())
                    {
                        string title = r.GetString(2);
                        string occ = r.GetString(3);
                        string realm = r.GetString(4);
                        string maid = r.GetString(5);
                        string summary = string.Join(" · ", new[] { title, occ, string.IsNullOrEmpty(realm) ? "" : $"Realm: {realm}", access.IsAdmin && !string.IsNullOrEmpty(maid) ? maid : "" }.Where(s => !string.IsNullOrWhiteSpace(s)));
                        hits.Add(new MaiDatabaseRecordHit("character", r.GetString(0), r.GetString(1), summary, "public", "BrowseCharacters"));
                    }
                }

                // 2. Species Registry
                using (var cmd = db.CreateCommand())
                {
                    cmd.CommandText = """
                        SELECT id, name, COALESCE(realm,''), COALESCE(category,''), COALESCE(affinity,''), COALESCE(description,'')
                        FROM Species
                        WHERE LOWER(name) LIKE $like OR LOWER(COALESCE(category,'')) LIKE $like OR LOWER(COALESCE(affinity,'')) LIKE $like
                        LIMIT $lim;
                    """;
                    cmd.Parameters.AddWithValue("$like", like);
                    cmd.Parameters.AddWithValue("$lim", maxPerCategory);
                    using var r = cmd.ExecuteReader();
                    while (r.Read())
                    {
                        string desc = r.GetString(5);
                        if (desc.Length > 180) desc = desc[..180] + "…";
                        string summary = string.Join(" · ", new[] { r.GetString(3), r.GetString(2), r.GetString(4), desc }.Where(s => !string.IsNullOrWhiteSpace(s)));
                        hits.Add(new MaiDatabaseRecordHit("species", r.GetString(0), r.GetString(1), summary, "public", "Species"));
                    }
                }

                // 3. Organizations
                using (var cmd = db.CreateCommand())
                {
                    cmd.CommandText = """
                        SELECT RecordKey, Name, COALESCE(Domain,''), COALESCE(Description,'')
                        FROM OrganizationsCatalog
                        WHERE LOWER(Name) LIKE $like OR LOWER(COALESCE(Description,'')) LIKE $like OR LOWER(COALESCE(Domain,'')) LIKE $like
                        LIMIT $lim;
                    """;
                    cmd.Parameters.AddWithValue("$like", like);
                    cmd.Parameters.AddWithValue("$lim", maxPerCategory);
                    using var r = cmd.ExecuteReader();
                    while (r.Read())
                    {
                        string desc = r.GetString(3);
                        if (desc.Length > 180) desc = desc[..180] + "…";
                        string summary = string.Join(" — ", new[] { r.GetString(2), desc }.Where(s => !string.IsNullOrWhiteSpace(s)));
                        hits.Add(new MaiDatabaseRecordHit("organization", r.GetString(0), r.GetString(1), summary, "public", "OrganizationsCatalog"));
                    }
                }

                // 4. Places
                using (var cmd = db.CreateCommand())
                {
                    cmd.CommandText = """
                        SELECT RecordKey, Name, COALESCE(Domain,''), COALESCE(Description,'')
                        FROM PlacesCatalog
                        WHERE LOWER(Name) LIKE $like OR LOWER(COALESCE(Description,'')) LIKE $like
                        LIMIT $lim;
                    """;
                    cmd.Parameters.AddWithValue("$like", like);
                    cmd.Parameters.AddWithValue("$lim", maxPerCategory);
                    using var r = cmd.ExecuteReader();
                    while (r.Read())
                    {
                        string desc = r.GetString(3);
                        if (desc.Length > 180) desc = desc[..180] + "…";
                        hits.Add(new MaiDatabaseRecordHit("place", r.GetString(0), r.GetString(1), desc, "public", "PlacesCatalog"));
                    }
                }

                // 5. Careers
                using (var cmd = db.CreateCommand())
                {
                    cmd.CommandText = """
                        SELECT RecordKey, Name, COALESCE(Description,'')
                        FROM CareersCatalog
                        WHERE LOWER(Name) LIKE $like OR LOWER(COALESCE(Description,'')) LIKE $like
                        LIMIT $lim;
                    """;
                    cmd.Parameters.AddWithValue("$like", like);
                    cmd.Parameters.AddWithValue("$lim", maxPerCategory);
                    using var r = cmd.ExecuteReader();
                    while (r.Read())
                    {
                        string desc = r.GetString(2);
                        if (desc.Length > 180) desc = desc[..180] + "…";
                        hits.Add(new MaiDatabaseRecordHit("career", r.GetString(0), r.GetString(1), desc, "public", "CareersCatalog"));
                    }
                }

                // 6. Entertainment Contracts & Auditions (authorized artist/public records)
                using (var cmd = db.CreateCommand())
                {
                    cmd.CommandText = """
                        SELECT AuditionId, Title, COALESCE(Discipline,''), COALESCE(StipendCredits,0), COALESCE(DeadlineDay,0)
                        FROM EntertainmentAuditions
                        WHERE LOWER(Title) LIKE $like OR LOWER(COALESCE(Discipline,'')) LIKE $like
                        LIMIT $lim;
                    """;
                    cmd.Parameters.AddWithValue("$like", like);
                    cmd.Parameters.AddWithValue("$lim", maxPerCategory);
                    using var r = cmd.ExecuteReader();
                    while (r.Read())
                    {
                        hits.Add(new MaiDatabaseRecordHit(
                            "audition",
                            r.GetString(0),
                            r.GetString(1),
                            $"{r.GetString(2)} · {r.GetInt32(3)} ₡ stipend · Deadline Day {r.GetInt32(4)}",
                            "public",
                            "EntertainmentAuditions"));
                    }
                }

                // 6b. Entertainment Roster, Organizations, Groups & Calendar Events (enforces PrivacyBoundary == 'anonymous')
                using (var cmd = db.CreateCommand())
                {
                    cmd.CommandText = """
                        SELECT ArtistId, StageName, Tier, PrivacyBoundary, COALESCE(Bio,'')
                        FROM EntertainmentArtists
                        WHERE LOWER(StageName) LIKE $like OR LOWER(COALESCE(Bio,'')) LIKE $like
                        LIMIT $lim;
                    """;
                    cmd.Parameters.AddWithValue("$like", like);
                    cmd.Parameters.AddWithValue("$lim", maxPerCategory);
                    using var r = cmd.ExecuteReader();
                    while (r.Read())
                    {
                        bool anon = string.Equals(r.GetString(3), "anonymous", StringComparison.OrdinalIgnoreCase);
                        string bio = anon ? "Anonymous artist — legal identity restricted." : r.GetString(4);
                        if (bio.Length > 150) bio = bio[..150] + "…";
                        hits.Add(new MaiDatabaseRecordHit("artist", r.GetString(0), r.GetString(1), $"{r.GetString(2)} · {bio}", anon ? "anonymous" : "public", "EntertainmentArtists"));
                    }
                }

                using (var cmd = db.CreateCommand())
                {
                    cmd.CommandText = """
                        SELECT OrganizationId, Name, Sector, Kind, Realm
                        FROM EntertainmentOrganizations
                        WHERE LOWER(Name) LIKE $like OR LOWER(Kind) LIKE $like OR LOWER(Sector) LIKE $like
                        LIMIT $lim;
                    """;
                    cmd.Parameters.AddWithValue("$like", like);
                    cmd.Parameters.AddWithValue("$lim", maxPerCategory);
                    using var r = cmd.ExecuteReader();
                    while (r.Read())
                    {
                        hits.Add(new MaiDatabaseRecordHit("entertainment_org", r.GetString(0), r.GetString(1), $"{r.GetString(3)} ({r.GetString(2)}) · Realm: {r.GetString(4)}", "public", "EntertainmentOrganizations"));
                    }
                }

                using (var cmd = db.CreateCommand())
                {
                    cmd.CommandText = """
                        SELECT StaffId, Name, RoleTitle, CareerFamily
                        FROM EntertainmentStaff
                        WHERE LOWER(Name) LIKE $like OR LOWER(RoleTitle) LIKE $like
                        LIMIT $lim;
                    """;
                    cmd.Parameters.AddWithValue("$like", like);
                    cmd.Parameters.AddWithValue("$lim", maxPerCategory);
                    using var r = cmd.ExecuteReader();
                    while (r.Read())
                    {
                        hits.Add(new MaiDatabaseRecordHit("entertainment_pro", r.GetString(0), r.GetString(1), $"{r.GetString(2)} ({r.GetString(3)})", "public", "EntertainmentStaff"));
                    }
                }

                try
                {
                    using var cmd = db.CreateCommand();
                    cmd.CommandText = """
                        SELECT EventId, Name, COALESCE(CommercialBrand,''), Frequency, FunctionSummary
                        FROM EntertainmentCalendarEvents
                        WHERE LOWER(Name) LIKE $like OR LOWER(CommercialBrand) LIKE $like OR LOWER(FunctionSummary) LIKE $like
                        LIMIT $lim;
                    """;
                    cmd.Parameters.AddWithValue("$like", like);
                    cmd.Parameters.AddWithValue("$lim", maxPerCategory);
                    using var r = cmd.ExecuteReader();
                    while (r.Read())
                    {
                        var brand = string.IsNullOrWhiteSpace(r.GetString(2)) ? "" : $" ({r.GetString(2)})";
                        hits.Add(new MaiDatabaseRecordHit("entertainment_event", r.GetString(0), r.GetString(1) + brand, $"{r.GetString(3)} — {r.GetString(4)}", "public", "EntertainmentCalendarEvents"));
                    }
                }
                catch { /* Additive table may not exist in older minimal DB fixtures */ }

                // 7. Documents (strictly respects encryption/clearance boundary)
                using (var cmd = db.CreateCommand())
                {
                    cmd.CommandText = """
                        SELECT id, title, COALESCE(folder,''), COALESCE(author,''), COALESCE(is_encrypted, 0)
                        FROM Documents
                        WHERE (LOWER(title) LIKE $like OR LOWER(COALESCE(content,'')) LIKE $like)
                          AND (COALESCE(is_encrypted, 0) = 0 OR $canReadRestricted = 1)
                        LIMIT $lim;
                    """;
                    cmd.Parameters.AddWithValue("$like", like);
                    cmd.Parameters.AddWithValue("$canReadRestricted", (access.IsAdmin || access.ClearanceLevel >= 3) ? 1 : 0);
                    cmd.Parameters.AddWithValue("$lim", maxPerCategory);
                    using var r = cmd.ExecuteReader();
                    while (r.Read())
                    {
                        bool enc = r.GetInt32(4) != 0;
                        string summary = $"Folder: {r.GetString(2)} · Author: {r.GetString(3)}" + (enc ? " [Restricted Clearance]" : "");
                        hits.Add(new MaiDatabaseRecordHit("document", r.GetString(0), r.GetString(1), summary, enc ? "restricted" : "public", "Documents"));
                    }
                }
                // 8. Authorized DGA Institutional Service Records & Duty Assignments (strictly respects clearance & Blackout gates)
                if (_dgaService is not null)
                {
                    var lowerQuery = query.ToLowerInvariant();
                    bool mentionsDga = lowerQuery.Contains("dga") || lowerQuery.Contains("duty") || lowerQuery.Contains("assignment")
                        || lowerQuery.Contains("military") || lowerQuery.Contains("armed forces") || lowerQuery.Contains("shield")
                        || lowerQuery.Contains("eyes") || lowerQuery.Contains("blackout") || lowerQuery.Contains("directive")
                        || lowerQuery.Contains("royal guard") || lowerQuery.Contains("knight") || lowerQuery.Contains("service record");

                    if (mentionsDga)
                    {
                        var (personnel, assignments) = _dgaService.GetAuthorizedSummaryForMai(access.CitizenKey, access.ClearanceLevel, access.IsAdmin);
                        foreach (var a in assignments.Take(maxPerCategory))
                        {
                            hits.Add(new MaiDatabaseRecordHit(
                                "dga_duty",
                                a.Id,
                                a.Title,
                                $"{a.Division}/{a.Subunit} · Status: {a.Status} · Assignee: {a.AssigneeName}",
                                a.MinClearance >= 4 ? "restricted" : "institutional",
                                "DgaDutyAssignments"));
                        }
                        foreach (var p in personnel.Take(2))
                        {
                            string knightNote = p.KnightAffiliation is not null
                                ? $" · Knightly Order: {p.KnightAffiliation.OrderName} ({p.KnightAffiliation.KnightlyRank})"
                                : "";
                            hits.Add(new MaiDatabaseRecordHit(
                                "dga_service",
                                p.Id,
                                p.DisplayName,
                                $"{p.Division}/{p.Subunit} · {p.Rank} ({p.OccupationalField}) · Status: {p.Status}{knightNote}",
                                p.ClearanceLevel >= 4 ? "restricted" : "institutional",
                                "DgaServiceRecords"));
                        }
                    }
                }
            }
            catch
            {
                // Non-fatal: return whatever authorized records were retrieved
            }

            return hits.Take(10).ToList();
        }

        public MaiLivingWorldSnapshot GetLivingWorldSnapshot()
        {
            if (_livingWorld is null)
            {
                return new MaiLivingWorldSnapshot(
                    Connected: false,
                    EngineMode: "unavailable",
                    LiveRunId: "",
                    LivingCitizenCount: 0,
                    WorldDateSummary: "",
                    OfflineBriefingHeadline: "",
                    OfflineHighlights: new List<string>(),
                    RecentEvents: new List<string>()
                );
            }

            try
            {
                string runId = _livingWorld.EnsureLiveWorld();
                var briefing = _livingWorld.LastBriefing;
                var highlights = new List<string>();
                string headline = "";
                if (briefing is not null)
                {
                    long deltaMin = Math.Max(0, briefing.ToMinute - briefing.FromMinute);
                    headline = $"Offline catch-up ({deltaMin}m elapsed): {briefing.IndependentEventsCount} world event(s), {briefing.PlayerInvitationsCount} invitation(s), {briefing.DeferredProtectedDecisionsCount} protected decision(s) held.";
                    if (briefing.Highlights is not null)
                    {
                        highlights.AddRange(briefing.Highlights.Take(5));
                    }
                }

                // Read live run summary from miraverse.db without mutating simulation state
                int citizenCount = 0;
                var recentEvents = new List<string>();
                string worldDate = "";

                using var db = OpenReadOnly();
                using (var c = db.CreateCommand())
                {
                    c.CommandText = "SELECT COUNT(*) FROM GeneratedCitizens WHERE Status = 'active';";
                    citizenCount = Convert.ToInt32(c.ExecuteScalar() ?? 0);
                }
                using (var ev = db.CreateCommand())
                {
                    ev.CommandText = "SELECT title, COALESCE(description,'') FROM Events ORDER BY rowid DESC LIMIT 5;";
                    using var r = ev.ExecuteReader();
                    while (r.Read())
                    {
                        string t = r.IsDBNull(0) ? "" : r.GetString(0);
                        string d = r.IsDBNull(1) ? "" : r.GetString(1);
                        if (!string.IsNullOrWhiteSpace(t))
                        {
                            recentEvents.Add(string.IsNullOrWhiteSpace(d) ? t : $"{t}: {(d.Length > 120 ? d[..120] + "…" : d)}");
                        }
                    }
                }

                return new MaiLivingWorldSnapshot(
                    Connected: true,
                    EngineMode: "dotnet-native",
                    LiveRunId: runId,
                    LivingCitizenCount: citizenCount,
                    WorldDateSummary: worldDate,
                    OfflineBriefingHeadline: headline,
                    OfflineHighlights: highlights,
                    RecentEvents: recentEvents
                );
            }
            catch
            {
                return new MaiLivingWorldSnapshot(false, "error", "", 0, "", "", new List<string>(), new List<string>());
            }
        }

        public MaiBriefingData BuildBriefing(MaiAccessContext access)
        {
            var lw = GetLivingWorldSnapshot();
            var concerts = new List<MaiDatabaseRecordHit>();
            var auditions = new List<MaiDatabaseRecordHit>();
            int canonicalCount = 0;
            int generatedCount = 0;
            int speciesCount = 0;

            if (System.IO.File.Exists(_sourceDbPath))
            {
                try
                {
                    using var db = OpenReadOnly();
                    using (var c1 = db.CreateCommand())
                    {
                        c1.CommandText = "SELECT COUNT(*) FROM BrowseCharacters;";
                        canonicalCount = Convert.ToInt32(c1.ExecuteScalar() ?? 0);
                    }
                    using (var c2 = db.CreateCommand())
                    {
                        c2.CommandText = "SELECT COUNT(*) FROM GeneratedCitizens WHERE Status = 'active';";
                        generatedCount = Convert.ToInt32(c2.ExecuteScalar() ?? 0);
                    }
                    using (var c3 = db.CreateCommand())
                    {
                        c3.CommandText = "SELECT COUNT(*) FROM Species;";
                        speciesCount = Convert.ToInt32(c3.ExecuteScalar() ?? 0);
                    }
                    using (var con = db.CreateCommand())
                    {
                        con.CommandText = """
                            SELECT ConcertId, Title, COALESCE(StageName,''), COALESCE(VenueName,''), COALESCE(ScheduledDay, 0), COALESCE(Status,'')
                            FROM EntertainmentConcerts
                            WHERE COALESCE(Status,'') IN ('scheduled', 'announced', 'upcoming', 'active')
                            ORDER BY ScheduledDay ASC LIMIT 4;
                        """;
                        using var r = con.ExecuteReader();
                        while (r.Read())
                        {
                            concerts.Add(new MaiDatabaseRecordHit(
                                "concert",
                                r.GetString(0),
                                r.GetString(1),
                                $"{r.GetString(2)} at {r.GetString(3)} (Day {r.GetInt32(4)})",
                                "public",
                                "EntertainmentConcerts"));
                        }
                    }
                    using (var aud = db.CreateCommand())
                    {
                        aud.CommandText = """
                            SELECT AuditionId, Title, COALESCE(Discipline,''), COALESCE(StipendCredits, 0), COALESCE(DeadlineDay, 0)
                            FROM EntertainmentAuditions
                            WHERE COALESCE(Status,'') IN ('open', 'active')
                            ORDER BY DeadlineDay ASC LIMIT 4;
                        """;
                        using var r = aud.ExecuteReader();
                        while (r.Read())
                        {
                            auditions.Add(new MaiDatabaseRecordHit(
                                "audition",
                                r.GetString(0),
                                r.GetString(1),
                                $"{r.GetString(2)} · {r.GetInt32(3)} ₡ stipend · Deadline Day {r.GetInt32(4)}",
                                "public",
                                "EntertainmentAuditions"));
                        }
                    }
                }
                catch { /* Keep briefing resilient */ }
            }

            return new MaiBriefingData(lw, concerts, auditions, canonicalCount, generatedCount, speciesCount);
        }

        private static List<string> ExtractSearchKeywords(string query)
        {
            var stop = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
            {
                "what","who","where","when","tell","about","show","open","find","check","give","please",
                "the","and","for","with","from","that","this","have","are","was","were","my","your","can","you",
                "does","did","into","info","information","lookup","search","explain","summarize","today","happening"
            };
            var tokens = System.Text.RegularExpressions.Regex.Matches(query.ToLowerInvariant(), @"[a-z0-9'\-]+")
                .Select(m => m.Value.Trim('\'', '-'))
                .Where(t => t.Length >= 3 && !stop.Contains(t))
                .Distinct()
                .OrderByDescending(t => t.Length)
                .ToList();
            return tokens;
        }
    }
}
