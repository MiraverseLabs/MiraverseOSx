using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json;
using Microsoft.Data.Sqlite;

namespace MiraverseOSx.LivingWorld.Entertainment
{
    /// <summary>
    /// Native .NET Entertainment Industry subsystem operating directly on miraverse.db's
    /// 23 Entertainment* tables under the Living World Engine's single authoritative WorldClock.
    /// Enforces capacity caps, booking conflict prevention, idempotent royalty settlements,
    /// and canonical 8-axis fame integrity.
    /// </summary>
    public sealed class EntertainmentEngine
    {
        private readonly string _dbPath;

        public EntertainmentEngine(string dbPath)
        {
            _dbPath = dbPath;
            EntertainmentFrameworkSeeder.EnsureSeeded(_dbPath);
        }

        private SqliteConnection Open()
        {
            var conn = new SqliteConnection($"Data Source={_dbPath};Default Timeout=5");
            conn.Open();
            return conn;
        }

        public object GetSnapshot(string runId)
        {
            using var db = Open();
            return new
            {
                runId,
                organizations = QueryRows(db, "SELECT OrganizationId, Name, ShortName, Sector, Kind, Domain, Handle, Realm, Seat, Tagline, CommissionRate, RoyaltySplitArtist, VenueCapacity, MinRecognitionRequired, RentalCostCredits FROM EntertainmentOrganizations ORDER BY Name", null),
                artists = QueryDeduplicated(db, """
                    SELECT RunId, ArtistId,
                           CASE WHEN PrivacyBoundary = 'anonymous' THEN 'CONFIDENTIAL' ELSE CharacterId END AS CharacterId,
                           StageName, Origin, CareerStatus, PrivacyBoundary, Tier, GuildMember,
                           ManagerOrgId, LabelOrgId, PublisherOrgId, PrOrgId, DistributorOrgId,
                           Recognition, Favorability, IndustryReputation, FanLoyalty, ArtisticCredibility,
                           CommercialInfluence, CulturalInfluence, MediaVisibility,
                           FanCount, MonthlyListeners, TotalRoyaltiesEarned, TotalBoxOfficeEarned, UnclaimedPlayerRoyalties,
                           DisciplinesJson, GenresJson, Bio, LastActiveDay, UpdatedAt
                    FROM EntertainmentArtists
                    WHERE RunId = $r OR RunId = 'seed'
                    ORDER BY CASE WHEN RunId = $r THEN 0 ELSE 1 END, Recognition DESC
                    """, "ArtistId", runId),
                staff = QueryDeduplicated(db, """
                    SELECT * FROM EntertainmentStaff
                    WHERE RunId = $r OR RunId = 'seed'
                    ORDER BY CASE WHEN RunId = $r THEN 0 ELSE 1 END, Name ASC
                    """, "StaffId", runId),
                groups = QueryRows(db, "SELECT * FROM EntertainmentGroups ORDER BY GroupKind, Name", null),
                calendarEvents = QueryRows(db, "SELECT * FROM EntertainmentCalendarEvents ORDER BY NextOccurrenceDay ASC, Name ASC", null),
                tracks = QueryDeduplicated(db, """
                    SELECT * FROM EntertainmentTracks
                    WHERE RunId = $r OR RunId = 'seed'
                    ORDER BY CASE WHEN RunId = $r THEN 0 ELSE 1 END, CreatedDay DESC
                    """, "TrackId", runId),
                releases = QueryDeduplicated(db, """
                    SELECT * FROM EntertainmentReleases
                    WHERE RunId = $r OR RunId = 'seed'
                    ORDER BY CASE WHEN RunId = $r THEN 0 ELSE 1 END, ScheduledDay DESC
                    """, "ReleaseId", runId),
                concerts = QueryDeduplicated(db, """
                    SELECT * FROM EntertainmentConcerts
                    WHERE RunId = $r OR RunId = 'seed'
                    ORDER BY CASE WHEN RunId = $r THEN 0 ELSE 1 END, ScheduledDay ASC
                    """, "ConcertId", runId),
                auditions = QueryDeduplicated(db, """
                    SELECT * FROM EntertainmentAuditions
                    WHERE RunId = $r OR RunId = 'seed'
                    ORDER BY CASE WHEN RunId = $r THEN 0 ELSE 1 END, DeadlineDay ASC
                    """, "AuditionId", runId),
                applications = QueryRows(db, "SELECT * FROM EntertainmentAuditionApplications WHERE RunId = $r ORDER BY SubmittedDay DESC LIMIT 500", runId),
                contracts = QueryDeduplicated(db, """
                    SELECT * FROM EntertainmentContracts
                    WHERE RunId = $r OR RunId = 'seed'
                    ORDER BY CASE WHEN RunId = $r THEN 0 ELSE 1 END, StartDay DESC
                    """, "ContractId", runId),
                productions = QueryDeduplicated(db, """
                    SELECT * FROM EntertainmentProductions
                    WHERE RunId = $r OR RunId = 'seed'
                    ORDER BY CASE WHEN RunId = $r THEN 0 ELSE 1 END, Progress DESC
                    """, "ProductionId", runId),
                fashionItems = QueryDeduplicated(db, """
                    SELECT * FROM EntertainmentFashionItems
                    WHERE RunId = $r OR RunId = 'seed'
                    ORDER BY CASE WHEN RunId = $r THEN 0 ELSE 1 END, Title ASC
                    """, "FashionItemId", runId),
                photoSessions = QueryDeduplicated(db, """
                    SELECT * FROM EntertainmentPhotoSessions
                    WHERE RunId = $r OR RunId = 'seed'
                    ORDER BY CASE WHEN RunId = $r THEN 0 ELSE 1 END, DayIndex DESC, Title ASC
                    """, "SessionId", runId),
                fanCommunities = QueryDeduplicated(db, """
                    SELECT * FROM EntertainmentFanCommunities
                    WHERE RunId = $r OR RunId = 'seed'
                    ORDER BY CASE WHEN RunId = $r THEN 0 ELSE 1 END, MemberCount DESC
                    """, "CommunityId", runId),
                mediaItems = QueryDeduplicated(db, """
                    SELECT * FROM EntertainmentMediaItems
                    WHERE RunId = $r OR RunId = 'seed'
                    ORDER BY CASE WHEN RunId = $r THEN 0 ELSE 1 END, DayIndex DESC
                    """, "MediaId", runId),
                tickets = QueryRows(db, "SELECT * FROM EntertainmentTickets WHERE RunId = $r ORDER BY PurchasedDay DESC LIMIT 500", runId),
                revenueLedger = QueryRows(db, "SELECT * FROM EntertainmentRevenueLedger WHERE RunId = $r ORDER BY CreatedAt DESC LIMIT 500", runId),
                awardCycles = QueryDeduplicated(db, """
                    SELECT * FROM EntertainmentAwardCycles
                    WHERE RunId = $r OR RunId = 'seed'
                    ORDER BY CASE WHEN RunId = $r THEN 0 ELSE 1 END, Year DESC
                    """, "AwardCycleId", runId),
                awardNominations = QueryRows(db, """
                    SELECT * FROM EntertainmentAwardNominations
                    WHERE RunId = $r OR RunId = 'seed'
                    ORDER BY CASE WHEN RunId = $r THEN 0 ELSE 1 END, Score DESC
                    """, runId),
                venues = QueryRows(db, "SELECT * FROM EntertainmentVenues ORDER BY Capacity ASC", null)
            };
        }

        public object? GetResourceProjection(string runId, string resource)
        {
            using var db = Open();
            switch (resource.ToLowerInvariant())
            {
                case "organizations":
                    return new
                    {
                        organizations = QueryRows(db, """
                            SELECT OrganizationId, Name, ShortName, Sector, Kind, Domain, Handle, Realm, Seat, Tagline,
                                   CommissionRate, RoyaltySplitArtist, VenueCapacity, MinRecognitionRequired, RentalCostCredits
                            FROM EntertainmentOrganizations
                            ORDER BY Name
                            """, null)
                    };
                case "projects":
                {
                    var rows = QueryDeduplicated(db, """
                        SELECT ProductionId, Title, Kind, StudioOrgId, DirectorOrLeadId, Stage, Progress, BudgetCredits, Quality, Status
                        FROM EntertainmentProductions
                        WHERE RunId = $r OR RunId = 'seed'
                        ORDER BY CASE WHEN RunId = $r THEN 0 ELSE 1 END, Progress DESC
                        """, "ProductionId", runId);
                    var projects = rows.Select(r => new
                    {
                        projectId = r["ProductionId"]?.ToString() ?? "",
                        title = r["Title"]?.ToString() ?? "",
                        kind = r["Kind"]?.ToString() ?? "",
                        studioOrgId = r["StudioOrgId"]?.ToString() ?? "",
                        leadId = r["DirectorOrLeadId"]?.ToString() ?? "",
                        stage = r["Stage"]?.ToString() ?? "",
                        progress = Convert.ToDouble(r["Progress"] ?? 0.0),
                        budget = Convert.ToDouble(r["BudgetCredits"] ?? 0.0),
                        quality = Convert.ToDouble(r["Quality"] ?? 0.0),
                        status = r["Status"]?.ToString() ?? "active",
                        milestones = Array.Empty<object>()
                    }).ToList();
                    return new { projects };
                }
                case "charts":
                {
                    var rows = QueryDeduplicated(db, """
                        SELECT TrackId, Title, ArtistId, Streams, RadioSpins
                        FROM EntertainmentTracks
                        WHERE RunId = $r OR RunId = 'seed'
                        ORDER BY CASE WHEN RunId = $r THEN 0 ELSE 1 END, Streams DESC, RadioSpins DESC
                        """, "TrackId", runId);
                    var charts = rows.Select(r => new
                    {
                        trackId = r["TrackId"]?.ToString() ?? "",
                        title = r["Title"]?.ToString() ?? "",
                        artistId = r["ArtistId"]?.ToString() ?? "",
                        streams = Convert.ToInt64(r["Streams"] ?? 0),
                        radioSpins = Convert.ToInt64(r["RadioSpins"] ?? 0)
                    }).OrderByDescending(c => c.streams).ThenByDescending(c => c.radioSpins).Take(50).ToList();
                    return new { charts };
                }
                case "royalties":
                {
                    var ledger = QueryRows(db, "SELECT Kind, NetAmount FROM EntertainmentRevenueLedger WHERE RunId = $r", runId);
                    var totalsByKind = new Dictionary<string, double>(StringComparer.OrdinalIgnoreCase);
                    foreach (var entry in ledger)
                    {
                        var kind = entry["Kind"]?.ToString() ?? "royalty";
                        var net = Convert.ToDouble(entry["NetAmount"] ?? 0.0);
                        totalsByKind[kind] = Math.Round((totalsByKind.TryGetValue(kind, out var cur) ? cur : 0.0) + net, 2);
                    }
                    var artists = QueryDeduplicated(db, """
                        SELECT ArtistId, StageName, TotalRoyaltiesEarned, TotalBoxOfficeEarned, UnclaimedPlayerRoyalties
                        FROM EntertainmentArtists
                        WHERE RunId = $r OR RunId = 'seed'
                        ORDER BY CASE WHEN RunId = $r THEN 0 ELSE 1 END, TotalRoyaltiesEarned DESC
                        """, "ArtistId", runId);
                    return new { totalsByKind, artists };
                }
                case "rights":
                    return new
                    {
                        rights = QueryDeduplicated(db, """
                            SELECT * FROM EntertainmentRights
                            WHERE RunId = $r OR RunId = 'seed'
                            ORDER BY CASE WHEN RunId = $r THEN 0 ELSE 1 END, UpdatedAt DESC
                            """, "RightId", runId)
                    };
                case "licensing":
                    return new
                    {
                        licenses = QueryDeduplicated(db, """
                            SELECT ContractId, ArtistId, OrganizationId, ContractType, CommissionRate, RoyaltySplitArtist, StartDay, ExpiresDay, Status
                            FROM EntertainmentContracts
                            WHERE RunId = $r OR RunId = 'seed'
                            ORDER BY CASE WHEN RunId = $r THEN 0 ELSE 1 END, StartDay DESC
                            """, "ContractId", runId)
                    };
                case "media":
                    return new
                    {
                        media = QueryDeduplicated(db, """
                            SELECT * FROM EntertainmentMediaItems
                            WHERE RunId = $r OR RunId = 'seed'
                            ORDER BY CASE WHEN RunId = $r THEN 0 ELSE 1 END, DayIndex DESC
                            """, "MediaId", runId)
                    };
                case "memberships":
                    return new
                    {
                        fanCommunities = QueryDeduplicated(db, """
                            SELECT * FROM EntertainmentFanCommunities
                            WHERE RunId = $r OR RunId = 'seed'
                            ORDER BY CASE WHEN RunId = $r THEN 0 ELSE 1 END, MemberCount DESC
                            """, "CommunityId", runId),
                        staff = QueryDeduplicated(db, """
                            SELECT * FROM EntertainmentStaff
                            WHERE RunId = $r OR RunId = 'seed'
                            ORDER BY CASE WHEN RunId = $r THEN 0 ELSE 1 END, Name ASC
                            """, "StaffId", runId)
                    };
                case "bookings":
                    return new
                    {
                        bookings = QueryDeduplicated(db, """
                            SELECT * FROM EntertainmentConcerts
                            WHERE RunId = $r OR RunId = 'seed'
                            ORDER BY CASE WHEN RunId = $r THEN 0 ELSE 1 END, ScheduledDay ASC
                            """, "ConcertId", runId)
                    };
                case "tours":
                    return new
                    {
                        tours = QueryDeduplicated(db, """
                            SELECT ConcertId, ArtistId, StageName, Title, VenueName, PromoterOrgId, ScheduledDay, Capacity, TicketsSold, Status
                            FROM EntertainmentConcerts
                            WHERE RunId = $r OR RunId = 'seed'
                            ORDER BY CASE WHEN RunId = $r THEN 0 ELSE 1 END, ScheduledDay ASC
                            """, "ConcertId", runId)
                    };
                case "broadcasting":
                    return new
                    {
                        broadcasting = QueryDeduplicated(db, """
                            SELECT ReleaseId, TrackId, ArtistId, Title, Format, PlatformOrgId, ScheduledDay, ReleasedDay, Status
                            FROM EntertainmentReleases
                            WHERE RunId = $r OR RunId = 'seed'
                            ORDER BY CASE WHEN RunId = $r THEN 0 ELSE 1 END, ScheduledDay DESC
                            """, "ReleaseId", runId)
                    };
                case "campaigns":
                    return new
                    {
                        campaigns = QueryDeduplicated(db, """
                            SELECT * FROM EntertainmentCampaigns
                            WHERE RunId = $r OR RunId = 'seed'
                            ORDER BY CASE WHEN RunId = $r THEN 0 ELSE 1 END, StartDay DESC
                            """, "CampaignId", runId)
                    };
                case "awards":
                    return new
                    {
                        awards = QueryDeduplicated(db, """
                            SELECT * FROM EntertainmentAwardCycles
                            WHERE RunId = $r OR RunId = 'seed'
                            ORDER BY CASE WHEN RunId = $r THEN 0 ELSE 1 END, Year DESC
                            """, "AwardCycleId", runId),
                        nominations = QueryRows(db, """
                            SELECT * FROM EntertainmentAwardNominations
                            WHERE RunId = $r OR RunId = 'seed'
                            ORDER BY CASE WHEN RunId = $r THEN 0 ELSE 1 END, Score DESC
                            """, runId)
                    };
                default:
                    return null;
            }
        }

        /// <summary>
        /// Returns the consolidated Meridion Entertainment Framework directory while enforcing
        /// public anonymity guarantees (e.g., NØVAYA's legal identity is never exposed publicly).
        /// </summary>
        public object GetFrameworkDirectory(string runId)
        {
            using var db = Open();
            var celebrities = QueryDeduplicated(db, """
                SELECT ArtistId, CASE WHEN PrivacyBoundary = 'anonymous' THEN 'CONFIDENTIAL' ELSE CharacterId END AS CharacterId,
                       StageName, Origin, CareerStatus, PrivacyBoundary, Tier, Recognition, Favorability,
                       FanCount, MonthlyListeners, DisciplinesJson, GenresJson, Bio
                FROM EntertainmentArtists
                WHERE RunId = $r OR RunId = 'seed'
                ORDER BY CASE WHEN RunId = $r THEN 0 ELSE 1 END, Recognition DESC, StageName ASC
                """, "ArtistId", runId);

            var professionals = QueryDeduplicated(db, """
                SELECT StaffId, CharacterId, Name, OrganizationId, CareerFamily, RoleTitle, EmploymentKind, SkillLevel, Status, DataJson
                FROM EntertainmentStaff
                WHERE RunId = $r OR RunId = 'seed'
                ORDER BY CASE WHEN RunId = $r THEN 0 ELSE 1 END, CareerFamily, Name ASC
                """, "StaffId", runId);

            var groups = QueryRows(db, "SELECT GroupId, Name, GroupKind, Affiliation, Description FROM EntertainmentGroups ORDER BY GroupKind, Name", null);
            var groupMembers = QueryRows(db, "SELECT GroupId, MemberName, RoleNote FROM EntertainmentGroupMembers ORDER BY GroupId, MemberName", null);
            var membersByGroup = groupMembers
                .GroupBy(m => m["GroupId"]?.ToString() ?? "")
                .ToDictionary(g => g.Key, g => g.Select(x => x["MemberName"]?.ToString() ?? "").ToList());

            foreach (var g in groups)
            {
                var gid = g["GroupId"]?.ToString() ?? "";
                g["members"] = membersByGroup.TryGetValue(gid, out var list) ? list : new List<string>();
            }

            return new
            {
                runId,
                organizations = QueryRows(db, "SELECT OrganizationId, Name, ShortName, Sector, Kind, Domain, Handle, Realm, Seat, Tagline, DataJson FROM EntertainmentOrganizations ORDER BY Sector, Name", null),
                celebrities,
                professionals,
                groups,
                calendarEvents = QueryRows(db, "SELECT EventId, Name, CommercialBrand, Frequency, FunctionSummary, IntervalDays, NextOccurrenceDay, IsNewProposal FROM EntertainmentCalendarEvents ORDER BY IsNewProposal ASC, Name ASC", null),
                lifestyles = QueryRows(db, "SELECT CharacterName, RoleKind, Interests, Lifestyle, PrimaryMotivation FROM EntertainmentNpcProfiles ORDER BY RoleKind, CharacterName", null)
            };
        }

        public object GetFameProfile(string runId, string? artistOrCharId)
        {
            using var db = Open();
            using var cmd = db.CreateCommand();
            cmd.CommandText = """
                SELECT ArtistId, CharacterId, StageName, Tier,
                       Recognition, Favorability, IndustryReputation, FanLoyalty,
                       ArtisticCredibility, CommercialInfluence, CulturalInfluence, MediaVisibility,
                       FanCount, MonthlyListeners, TotalRoyaltiesEarned, TotalBoxOfficeEarned, UnclaimedPlayerRoyalties
                FROM EntertainmentArtists
                WHERE (RunId = $r OR RunId = 'seed')
                  AND ($id = '' OR ArtistId = $id OR CharacterId = $id)
                ORDER BY CASE WHEN RunId = $r THEN 0 ELSE 1 END, Recognition DESC
                LIMIT 1;
            """;
            cmd.Parameters.AddWithValue("$r", runId);
            cmd.Parameters.AddWithValue("$id", artistOrCharId ?? "");
            using var r = cmd.ExecuteReader();
            if (!r.Read()) return new { found = false };

            var vec = new FameVector(
                r.GetDouble(4), r.GetDouble(5), r.GetDouble(6), r.GetDouble(7),
                r.GetDouble(8), r.GetDouble(9), r.GetDouble(10), r.GetDouble(11)
            );
            return new
            {
                found = true,
                artistId = r.GetString(0),
                characterId = r.GetString(1),
                stageName = r.GetString(2),
                tier = vec.ComputeTier(),
                compositeScore = Math.Round(vec.CompositeScore, 1),
                axes = vec,
                communityReception = vec.ComputeCommunityReception(),
                fanCount = r.GetInt32(12),
                monthlyListeners = r.GetInt32(13),
                totalRoyaltiesEarned = r.GetDouble(14),
                totalBoxOfficeEarned = r.GetDouble(15),
                unclaimedPlayerRoyalties = r.GetDouble(16)
            };
        }

        public object UpsertArtist(string runId, JsonElement body, int currentDay)
        {
            string characterId = GetStr(body, "characterId", "player");
            string artistId = GetStr(body, "artistId", $"art-{characterId}");
            string stageName = GetStr(body, "stageName", "Independent Artist");
            string bio = GetStr(body, "bio", "");
            string origin = GetStr(body, "origin", "player");
            string status = GetStr(body, "careerStatus", "active");
            string privacy = GetStr(body, "privacyBoundary", "guarded");
            string discsJson = body.TryGetProperty("disciplines", out var d) ? d.GetRawText() : "[\"music\"]";
            string genresJson = body.TryGetProperty("genres", out var g) ? g.GetRawText() : "[\"Indie\"]";
            string now = DateTime.UtcNow.ToString("O");

            using var db = Open();
            using var cmd = db.CreateCommand();
            cmd.CommandText = """
                INSERT INTO EntertainmentArtists (
                    RunId, ArtistId, CharacterId, StageName, Origin, CareerStatus, PrivacyBoundary, Tier,
                    GuildMember, ManagerOrgId, LabelOrgId, PublisherOrgId, PrOrgId, DistributorOrgId,
                    Recognition, Favorability, IndustryReputation, FanLoyalty, ArtisticCredibility,
                    CommercialInfluence, CulturalInfluence, MediaVisibility,
                    FanCount, MonthlyListeners, TotalRoyaltiesEarned, TotalBoxOfficeEarned, UnclaimedPlayerRoyalties,
                    DisciplinesJson, GenresJson, Bio, LastActiveDay, UpdatedAt
                ) VALUES (
                    $r, $aid, $cid, $name, $origin, $status, $priv, 'Local',
                    0, '', '', '', '', 'ORG_LUNERUM_DIST',
                    12, 55, 10, 12, 18, 8, 10, 8,
                    45, 120, 0, 0, 0,
                    $discs, $genres, $bio, $day, $now
                )
                ON CONFLICT(RunId, ArtistId) DO UPDATE SET
                    StageName = excluded.StageName,
                    CareerStatus = excluded.CareerStatus,
                    PrivacyBoundary = excluded.PrivacyBoundary,
                    DisciplinesJson = excluded.DisciplinesJson,
                    GenresJson = excluded.GenresJson,
                    Bio = excluded.Bio,
                    LastActiveDay = excluded.LastActiveDay,
                    UpdatedAt = excluded.UpdatedAt;
            """;
            cmd.Parameters.AddWithValue("$r", runId);
            cmd.Parameters.AddWithValue("$aid", artistId);
            cmd.Parameters.AddWithValue("$cid", characterId);
            cmd.Parameters.AddWithValue("$name", stageName);
            cmd.Parameters.AddWithValue("$origin", origin);
            cmd.Parameters.AddWithValue("$status", status);
            cmd.Parameters.AddWithValue("$priv", privacy);
            cmd.Parameters.AddWithValue("$discs", discsJson);
            cmd.Parameters.AddWithValue("$genres", genresJson);
            cmd.Parameters.AddWithValue("$bio", bio);
            cmd.Parameters.AddWithValue("$day", currentDay);
            cmd.Parameters.AddWithValue("$now", now);
            cmd.ExecuteNonQuery();

            return new { ok = true, artistId, stageName, characterId };
        }

        public object AddTrack(string runId, JsonElement body, int currentDay)
        {
            string trackId = GetStr(body, "trackId", "trk-" + Guid.NewGuid().ToString("N")[..10]);
            string artistId = GetStr(body, "artistId", "art-player");
            string stageName = GetStr(body, "stageName", "Independent Artist");
            string title = GetStr(body, "title", "Untitled Track");
            string kind = GetStr(body, "kind", "Single");
            string genre = GetStr(body, "genre", "Dream Pop");
            int duration = GetInt(body, "durationSeconds", 180);
            string audioUrl = GetStr(body, "audioUrl", "");
            string coverUrl = GetStr(body, "coverArtUrl", "");
            string producerOrg = GetStr(body, "producerOrgId", "");
            string publisherOrg = GetStr(body, "publisherOrgId", "ORG_KAJI_PUBLISHING");
            bool masterOwned = !body.TryGetProperty("masterOwnedByArtist", out var mo) || mo.GetBoolean();
            double quality = Math.Clamp(GetDouble(body, "quality", 72.0), 10, 100);

            using var db = Open();
            using var cmd = db.CreateCommand();
            cmd.CommandText = """
                INSERT OR REPLACE INTO EntertainmentTracks (
                    RunId, TrackId, ArtistId, StageName, Title, Kind, Genre, DurationSeconds,
                    AudioUrl, CoverArtUrl, ProducerOrgId, PublisherOrgId, MmrsRegistered,
                    MasterOwnedByArtist, Quality, Streams, RadioSpins, CreatedDay, DataJson
                ) VALUES (
                    $r, $tid, $aid, $stage, $title, $kind, $genre, $dur,
                    $audio, $cover, $prod, $pub, 1,
                    $master, $qual, 0, 0, $day, $data
                );
            """;
            cmd.Parameters.AddWithValue("$r", runId);
            cmd.Parameters.AddWithValue("$tid", trackId);
            cmd.Parameters.AddWithValue("$aid", artistId);
            cmd.Parameters.AddWithValue("$stage", stageName);
            cmd.Parameters.AddWithValue("$title", title);
            cmd.Parameters.AddWithValue("$kind", kind);
            cmd.Parameters.AddWithValue("$genre", genre);
            cmd.Parameters.AddWithValue("$dur", duration);
            cmd.Parameters.AddWithValue("$audio", audioUrl);
            cmd.Parameters.AddWithValue("$cover", coverUrl);
            cmd.Parameters.AddWithValue("$prod", producerOrg);
            cmd.Parameters.AddWithValue("$pub", publisherOrg);
            cmd.Parameters.AddWithValue("$master", masterOwned ? 1 : 0);
            cmd.Parameters.AddWithValue("$qual", quality);
            cmd.Parameters.AddWithValue("$day", currentDay);
            cmd.Parameters.AddWithValue("$data", body.GetRawText());
            cmd.ExecuteNonQuery();

            return new { ok = true, trackId, title, audioUrl, mmrsRegistered = true };
        }

        public object ScheduleRelease(string runId, JsonElement body, int currentDay)
        {
            string releaseId = GetStr(body, "releaseId", "rel-" + Guid.NewGuid().ToString("N")[..10]);
            string trackId = GetStr(body, "trackId", "");
            string artistId = GetStr(body, "artistId", "art-player");
            string title = GetStr(body, "title", "Untitled Release");
            string format = GetStr(body, "format", "Single");
            string distributor = GetStr(body, "distributorOrgId", "ORG_LUNERUM_DIST");
            string label = GetStr(body, "labelOrgId", "ORG_MARLIE_RECORDS");
            int scheduledDay = GetInt(body, "scheduledDay", currentDay);
            string status = scheduledDay <= currentDay ? "released" : "scheduled";

            using var db = Open();
            using var cmd = db.CreateCommand();
            cmd.CommandText = """
                INSERT OR REPLACE INTO EntertainmentReleases (
                    RunId, ReleaseId, TrackId, ArtistId, Title, Format,
                    DistributorOrgId, LabelOrgId, PlatformOrgId,
                    ScheduledDay, ReleasedDay, RoyaltyRate, Status, DataJson
                ) VALUES (
                    $r, $rid, $tid, $aid, $title, $fmt,
                    $dist, $label, 'ORG_SONGBIRD',
                    $sday, $rday, 0.78, $status, $data
                );
            """;
            cmd.Parameters.AddWithValue("$r", runId);
            cmd.Parameters.AddWithValue("$rid", releaseId);
            cmd.Parameters.AddWithValue("$tid", trackId);
            cmd.Parameters.AddWithValue("$aid", artistId);
            cmd.Parameters.AddWithValue("$title", title);
            cmd.Parameters.AddWithValue("$fmt", format);
            cmd.Parameters.AddWithValue("$dist", distributor);
            cmd.Parameters.AddWithValue("$label", label);
            cmd.Parameters.AddWithValue("$sday", scheduledDay);
            cmd.Parameters.AddWithValue("$rday", status == "released" ? currentDay : 0);
            cmd.Parameters.AddWithValue("$status", status);
            cmd.Parameters.AddWithValue("$data", body.GetRawText());
            cmd.ExecuteNonQuery();

            return new { ok = true, releaseId, status, scheduledDay };
        }

        public object ScheduleConcert(string runId, JsonElement body, int currentDay)
        {
            string venueOrgId = GetStr(body, "venueOrgId", "ORG_LOOKING_GLASS");
            string venueName = GetStr(body, "venueName", "The Looking Glass");
            string slot = GetStr(body, "slot", "evening");
            int scheduledDay = GetInt(body, "scheduledDay", currentDay + 1);
            double ticketPrice = Math.Max(1, GetDouble(body, "ticketPrice", 20));
            string artistId = GetStr(body, "artistId", "art-player");
            string stageName = GetStr(body, "stageName", "Independent Artist");
            string title = GetStr(body, "title", $"{stageName} Live");
            string promoter = GetStr(body, "promoterOrgId", "ORG_VELVET_CURTAIN");

            using var db = Open();
            // Safeguard: Prevent overlapping venue bookings on the same day + slot
            using (var check = db.CreateCommand())
            {
                check.CommandText = """
                    SELECT ConcertId, Title FROM EntertainmentConcerts
                    WHERE RunId = $r AND VenueOrgId = $v AND ScheduledDay = $d AND LOWER(Slot) = LOWER($s)
                      AND Status NOT IN ('cancelled', 'completed')
                    LIMIT 1;
                """;
                check.Parameters.AddWithValue("$r", runId);
                check.Parameters.AddWithValue("$v", venueOrgId);
                check.Parameters.AddWithValue("$d", scheduledDay);
                check.Parameters.AddWithValue("$s", slot);
                using var r = check.ExecuteReader();
                if (r.Read())
                {
                    return new
                    {
                        ok = false,
                        conflict = true,
                        message = $"Venue booking conflict: {venueName} is already booked on Day {scheduledDay} ({slot}) for '{r.GetString(1)}'."
                    };
                }
            }

            // Safeguard: Look up authoritative venue capacity and rental cost
            int capacity = 180;
            double rental = 65;
            using (var vcmd = db.CreateCommand())
            {
                vcmd.CommandText = "SELECT COALESCE(VenueCapacity, 180), COALESCE(RentalCostCredits, 65), Name FROM EntertainmentOrganizations WHERE OrganizationId = $v LIMIT 1;";
                vcmd.Parameters.AddWithValue("$v", venueOrgId);
                using var vr = vcmd.ExecuteReader();
                if (vr.Read())
                {
                    capacity = Math.Max(20, vr.GetInt32(0));
                    rental = Math.Max(0, vr.GetDouble(1));
                    venueName = vr.GetString(2);
                }
            }

            string concertId = GetStr(body, "concertId", "con-" + Guid.NewGuid().ToString("N")[..10]);
            using (var ins = db.CreateCommand())
            {
                ins.CommandText = """
                    INSERT INTO EntertainmentConcerts (
                        RunId, ConcertId, ArtistId, StageName, Title, VenueName, VenueOrgId,
                        PromoterOrgId, ScheduledDay, Slot, TicketPrice, Capacity, RentalCost,
                        TicketsSold, GrossRevenue, NetArtistPayout, ReviewScore, Status, DataJson
                    ) VALUES (
                        $r, $cid, $aid, $stage, $title, $vname, $vorg,
                        $prom, $day, $slot, $price, $cap, $rent,
                        0, 0, 0, 0, 'scheduled', $data
                    );
                """;
                ins.Parameters.AddWithValue("$r", runId);
                ins.Parameters.AddWithValue("$cid", concertId);
                ins.Parameters.AddWithValue("$aid", artistId);
                ins.Parameters.AddWithValue("$stage", stageName);
                ins.Parameters.AddWithValue("$title", title);
                ins.Parameters.AddWithValue("$vname", venueName);
                ins.Parameters.AddWithValue("$vorg", venueOrgId);
                ins.Parameters.AddWithValue("$prom", promoter);
                ins.Parameters.AddWithValue("$day", scheduledDay);
                ins.Parameters.AddWithValue("$slot", slot);
                ins.Parameters.AddWithValue("$price", ticketPrice);
                ins.Parameters.AddWithValue("$cap", capacity);
                ins.Parameters.AddWithValue("$rent", rental);
                ins.Parameters.AddWithValue("$data", body.GetRawText());
                ins.ExecuteNonQuery();
            }

            return new { ok = true, concertId, venueName, capacity, rentalCost = rental, scheduledDay, slot };
        }

        public object SubmitAudition(string runId, JsonElement body, int currentDay)
        {
            string auditionId = GetStr(body, "auditionId", "");
            string artistId = GetStr(body, "artistId", "art-player");
            string stageName = GetStr(body, "stageName", "Applicant");
            double tech = GetDouble(body, "technicalAbility", 68);
            double suit = GetDouble(body, "roleSuitability", 72);
            double prep = GetDouble(body, "preparation", 65);
            double rep = GetDouble(body, "professionalReputation", 35);
            double interactiveBonus = GetDouble(body, "interactiveBonus", 0);
            int availableRoles = Math.Max(1, GetInt(body, "availableRoles", 2));
            double competition = GetDouble(body, "competition", 55);

            // Collective evaluation against simulated NPC peers so casting is realistic
            var pool = new List<AuditionCandidateInput>
            {
                new(artistId, stageName, tech, suit, prep, rep, interactiveBonus),
                new("npc-aud-1", "Regional Contender A", 64, 68, 66, 42, 0),
                new("npc-aud-2", "Regional Contender B", 71, 62, 60, 48, 0),
                new("npc-aud-3", "Emerging Contender C", 58, 74, 70, 28, 0),
            };
            int seed = HashCode.Combine(runId, auditionId, artistId, currentDay);
            var outcomes = EntertainmentNumerics.EvaluateAuditionPool(pool, availableRoles, competition, seed);
            var mine = outcomes.First(o => o.ArtistId == artistId);

            using var db = Open();
            using var cmd = db.CreateCommand();
            cmd.CommandText = """
                INSERT OR REPLACE INTO EntertainmentAuditionApplications (
                    RunId, AuditionId, ArtistId, StageName, Score, SubmittedDay, Booked
                ) VALUES ($r, $aud, $aid, $stage, $score, $day, $booked);
            """;
            cmd.Parameters.AddWithValue("$r", runId);
            cmd.Parameters.AddWithValue("$aud", auditionId);
            cmd.Parameters.AddWithValue("$aid", artistId);
            cmd.Parameters.AddWithValue("$stage", stageName);
            cmd.Parameters.AddWithValue("$score", mine.EvaluationScore);
            cmd.Parameters.AddWithValue("$day", currentDay);
            cmd.Parameters.AddWithValue("$booked", mine.Selected ? 1 : 0);
            cmd.ExecuteNonQuery();

            return new
            {
                ok = true,
                auditionId,
                artistId,
                score = mine.EvaluationScore,
                selectionProbability = mine.SelectionProbability,
                cast = mine.Selected,
                applicationStatus = mine.ApplicationStatus
            };
        }

        public object ManageContract(string runId, JsonElement body, int currentDay)
        {
            string action = GetStr(body, "action", "sign");
            string contractId = GetStr(body, "contractId", "ctr-" + Guid.NewGuid().ToString("N")[..10]);
            using var db = Open();

            if (action.Equals("terminate", StringComparison.OrdinalIgnoreCase))
            {
                using var del = db.CreateCommand();
                del.CommandText = "UPDATE EntertainmentContracts SET Status = 'terminated' WHERE RunId = $r AND ContractId = $id;";
                del.Parameters.AddWithValue("$r", runId);
                del.Parameters.AddWithValue("$id", contractId);
                del.ExecuteNonQuery();
                return new { ok = true, contractId, status = "terminated" };
            }

            string artistId = GetStr(body, "artistId", "art-player");
            string orgId = GetStr(body, "organizationId", GetStr(body, "orgId", "ORG_MARLIE_RECORDS"));
            string type = GetStr(body, "contractType", "recording");
            double commission = Math.Clamp(GetDouble(body, "commissionRate", 0.15), 0.0, 0.5);
            double split = Math.Clamp(GetDouble(body, "royaltySplitArtist", 0.75), 0.2, 0.95);
            double advance = Math.Max(0, GetDouble(body, "advanceCredits", 500));
            int durationDays = Math.Max(14, GetInt(body, "durationDays", 90));

            using var ins = db.CreateCommand();
            ins.CommandText = """
                INSERT OR REPLACE INTO EntertainmentContracts (
                    RunId, ContractId, ArtistId, OrganizationId, ContractType,
                    CommissionRate, RoyaltySplitArtist, AdvanceCredits,
                    ObligationCount, CompletedObligations, StartDay, ExpiresDay, Status, DataJson
                ) VALUES (
                    $r, $id, $aid, $org, $type,
                    $comm, $split, $adv,
                    3, 0, $start, $exp, 'active', $data
                );
            """;
            ins.Parameters.AddWithValue("$r", runId);
            ins.Parameters.AddWithValue("$id", contractId);
            ins.Parameters.AddWithValue("$aid", artistId);
            ins.Parameters.AddWithValue("$org", orgId);
            ins.Parameters.AddWithValue("$type", type);
            ins.Parameters.AddWithValue("$comm", commission);
            ins.Parameters.AddWithValue("$split", split);
            ins.Parameters.AddWithValue("$adv", advance);
            ins.Parameters.AddWithValue("$start", currentDay);
            ins.Parameters.AddWithValue("$exp", currentDay + durationDays);
            ins.Parameters.AddWithValue("$data", body.GetRawText());
            ins.ExecuteNonQuery();

            return new { ok = true, contractId, status = "active", royaltySplitArtist = split, expiresDay = currentDay + durationDays };
        }

        public object ManageProduction(string runId, JsonElement body, int currentDay)
        {
            string prodId = GetStr(body, "productionId", "prd-" + Guid.NewGuid().ToString("N")[..10]);
            string title = GetStr(body, "title", "Untitled Production");
            string kind = GetStr(body, "kind", "single");
            string studioOrg = GetStr(body, "studioOrgId", "ORG_MIRRORA_STUDIOS");
            string leadId = GetStr(body, "directorOrLeadId", "art-player");
            string stage = GetStr(body, "stage", "pre_production");
            double progress = Math.Clamp(GetDouble(body, "progress", 20), 0, 100);
            double budget = Math.Max(0, GetDouble(body, "budgetCredits", 400));
            double quality = Math.Clamp(GetDouble(body, "quality", 70), 0, 100);
            string status = progress >= 100 ? "completed" : "active";

            using var db = Open();
            using var cmd = db.CreateCommand();
            cmd.CommandText = """
                INSERT OR REPLACE INTO EntertainmentProductions (
                    RunId, ProductionId, Title, Kind, StudioOrgId, DirectorOrLeadId,
                    Stage, Progress, BudgetCredits, Quality, Status, DataJson
                ) VALUES ($r, $id, $title, $kind, $org, $lead, $stage, $prog, $bud, $qual, $status, $data);
            """;
            cmd.Parameters.AddWithValue("$r", runId);
            cmd.Parameters.AddWithValue("$id", prodId);
            cmd.Parameters.AddWithValue("$title", title);
            cmd.Parameters.AddWithValue("$kind", kind);
            cmd.Parameters.AddWithValue("$org", studioOrg);
            cmd.Parameters.AddWithValue("$lead", leadId);
            cmd.Parameters.AddWithValue("$stage", stage);
            cmd.Parameters.AddWithValue("$prog", progress);
            cmd.Parameters.AddWithValue("$bud", budget);
            cmd.Parameters.AddWithValue("$qual", quality);
            cmd.Parameters.AddWithValue("$status", status);
            cmd.Parameters.AddWithValue("$data", body.GetRawText());
            cmd.ExecuteNonQuery();

            return new { ok = true, productionId = prodId, status, progress, quality };
        }

        public object PurchaseTicket(string runId, JsonElement body, int currentDay)
        {
            string concertId = GetStr(body, "concertId", "");
            string buyerId = GetStr(body, "buyerCharacterId", "player");
            string buyerName = GetStr(body, "buyerName", "Citizen");
            int qty = Math.Clamp(GetInt(body, "quantity", 1), 1, 10);

            using var db = Open();
            using var tx = db.BeginTransaction();

            int capacity = 0, sold = 0;
            double price = 20;
            bool existsInRun = false;
            using (var check = db.CreateCommand())
            {
                check.Transaction = tx;
                check.CommandText = """
                    SELECT RunId, Capacity, TicketsSold, TicketPrice
                    FROM EntertainmentConcerts
                    WHERE (RunId = $r OR RunId = 'seed') AND ConcertId = $cid
                    ORDER BY CASE WHEN RunId = $r THEN 0 ELSE 1 END
                    LIMIT 1;
                    """;
                check.Parameters.AddWithValue("$r", runId);
                check.Parameters.AddWithValue("$cid", concertId);
                using var r = check.ExecuteReader();
                if (!r.Read()) return new { ok = false, message = "Concert not found." };
                existsInRun = string.Equals(r.GetString(0), runId, StringComparison.Ordinal);
                capacity = r.GetInt32(1);
                sold = r.GetInt32(2);
                price = r.GetDouble(3);
            }

            // Safeguard: Never exceed venue capacity
            if (sold + qty > capacity)
            {
                return new { ok = false, soldOut = true, message = $"Insufficient seats remaining ({Math.Max(0, capacity - sold)} left of {capacity})." };
            }

            // Never mutate immutable 'seed' concert records during gameplay: materialize run-scoped copy first
            if (!existsInRun && !string.Equals(runId, "seed", StringComparison.Ordinal))
            {
                using var clone = db.CreateCommand();
                clone.Transaction = tx;
                clone.CommandText = """
                    INSERT OR IGNORE INTO EntertainmentConcerts (
                        RunId, ConcertId, ArtistId, StageName, Title, VenueName, VenueOrgId,
                        PromoterOrgId, ScheduledDay, Slot, TicketPrice, Capacity, RentalCost,
                        TicketsSold, GrossRevenue, NetArtistPayout, ReviewScore, Status, DataJson
                    )
                    SELECT $r, ConcertId, ArtistId, StageName, Title, VenueName, VenueOrgId,
                           PromoterOrgId, ScheduledDay, Slot, TicketPrice, Capacity, RentalCost,
                           TicketsSold, GrossRevenue, NetArtistPayout, ReviewScore, Status, DataJson
                    FROM EntertainmentConcerts
                    WHERE RunId = 'seed' AND ConcertId = $cid;
                    """;
                clone.Parameters.AddWithValue("$r", runId);
                clone.Parameters.AddWithValue("$cid", concertId);
                clone.ExecuteNonQuery();
            }

            string ticketId = "tkt-" + Guid.NewGuid().ToString("N")[..10];
            double totalPaid = Math.Round(price * qty, 2);

            using (var ins = db.CreateCommand())
            {
                ins.Transaction = tx;
                ins.CommandText = """
                    INSERT INTO EntertainmentTickets (RunId, TicketId, ConcertId, BuyerCharacterId, BuyerName, Quantity, PricePaid, PurchasedDay, Attended, DataJson)
                    VALUES ($r, $tid, $cid, $bid, $bname, $qty, $paid, $day, 0, $data);
                """;
                ins.Parameters.AddWithValue("$r", runId);
                ins.Parameters.AddWithValue("$tid", ticketId);
                ins.Parameters.AddWithValue("$cid", concertId);
                ins.Parameters.AddWithValue("$bid", buyerId);
                ins.Parameters.AddWithValue("$bname", buyerName);
                ins.Parameters.AddWithValue("$qty", qty);
                ins.Parameters.AddWithValue("$paid", totalPaid);
                ins.Parameters.AddWithValue("$day", currentDay);
                ins.Parameters.AddWithValue("$data", body.GetRawText());
                ins.ExecuteNonQuery();
            }
            using (var upd = db.CreateCommand())
            {
                upd.Transaction = tx;
                upd.CommandText = "UPDATE EntertainmentConcerts SET TicketsSold = TicketsSold + $qty, GrossRevenue = GrossRevenue + $paid WHERE RunId = $r AND ConcertId = $cid;";
                upd.Parameters.AddWithValue("$qty", qty);
                upd.Parameters.AddWithValue("$paid", totalPaid);
                upd.Parameters.AddWithValue("$r", runId);
                upd.Parameters.AddWithValue("$cid", concertId);
                upd.ExecuteNonQuery();
            }
            tx.Commit();

            return new { ok = true, ticketId, concertId, quantity = qty, pricePaid = totalPaid, remainingSeats = capacity - (sold + qty) };
        }

        public object RecordActivityOutcome(ActivityValidationInput input, int currentDay)
        {
            // Backend-authoritative bounded validation of Simulated / Guided / Hands-On activity scores
            double validatedScore = Math.Clamp(input.Score, 0, 100);
            double fameDelta = Math.Round((validatedScore - 40.0) * 0.08, 2);
            double credibilityDelta = Math.Round(Math.Max(0, validatedScore - 50.0) * 0.06, 2);

            using var db = Open();
            using (var upd = db.CreateCommand())
            {
                upd.CommandText = """
                    UPDATE EntertainmentArtists
                    SET ArtisticCredibility = MIN(100, MAX(0, ArtisticCredibility + $cred)),
                        Recognition = MIN(100, MAX(0, Recognition + $fame)),
                        LastActiveDay = $day,
                        UpdatedAt = $now
                    WHERE RunId = $r AND ArtistId = $aid;
                """;
                upd.Parameters.AddWithValue("$cred", credibilityDelta);
                upd.Parameters.AddWithValue("$fame", Math.Max(0, fameDelta));
                upd.Parameters.AddWithValue("$day", currentDay);
                upd.Parameters.AddWithValue("$now", DateTime.UtcNow.ToString("O"));
                upd.Parameters.AddWithValue("$r", input.RunId);
                upd.Parameters.AddWithValue("$aid", input.ArtistId);
                upd.ExecuteNonQuery();
            }

            return new
            {
                ok = true,
                validatedScore,
                participationMode = input.ParticipationMode,
                fameDelta = Math.Max(0, fameDelta),
                credibilityDelta,
                summary = input.Summary
            };
        }

        /// <summary>
        /// Advances daily entertainment simulation under the authoritative WorldClock.
        /// Processes only run-scoped, MMRS-registered, validly released tracks (never draft or seed catalog entries),
        /// validates rights ownership, settles royalties atomically and idempotently, and advances calendar occurrences.
        /// </summary>
        public object AdvanceDailyTick(string runId, int currentDay)
        {
            if (string.Equals(runId, "seed", StringComparison.OrdinalIgnoreCase))
            {
                return new { ok = true, currentDay, tracksUpdated = 0, royaltiesSettled = 0.0, note = "Seed catalog is immutable." };
            }

            using var db = Open();
            int tracksUpdated = 0;
            double royaltiesSettled = 0;

            using var tracksCmd = db.CreateCommand();
            tracksCmd.CommandText = """
                SELECT t.TrackId,
                       t.ArtistId,
                       t.Quality,
                       t.CreatedDay,
                       t.MasterOwnedByArtist,
                       COALESCE(NULLIF(r.RoyaltyRate, 0), 0.78) AS RoyaltyRate,
                       COALESCE(a.Recognition, 32.0) AS Recognition,
                       COALESCE(a.FanLoyalty, 28.0) AS FanLoyalty,
                       COALESCE((
                           SELECT SUM(er.OwnershipSharePct)
                           FROM EntertainmentRights er
                           WHERE er.RunId = $r AND er.WorkId = t.TrackId AND er.MmrsRegistered != 0
                       ), -1.0) AS VerifiedRightsSharePct
                FROM EntertainmentTracks t
                INNER JOIN EntertainmentReleases r
                    ON r.RunId = t.RunId AND r.TrackId = t.TrackId
                LEFT JOIN EntertainmentArtists a
                    ON a.RunId = t.RunId AND a.ArtistId = t.ArtistId
                WHERE t.RunId = $r
                  AND COALESCE(t.MmrsRegistered, 0) != 0
                  AND LOWER(COALESCE(r.Status, '')) = 'released'
                  AND COALESCE(r.ReleasedDay, r.ScheduledDay, 0) <= $day
                ORDER BY t.CreatedDay ASC, t.TrackId ASC;
                """;
            tracksCmd.Parameters.AddWithValue("$r", runId);
            tracksCmd.Parameters.AddWithValue("$day", currentDay);
            var trackRows = new List<(string TrackId, string ArtistId, double Quality, int CreatedDay, int MasterOwned, double RoyaltyRate, double Recognition, double FanLoyalty, double VerifiedRightsShare)>();
            using (var tr = tracksCmd.ExecuteReader())
            {
                while (tr.Read())
                {
                    trackRows.Add((
                        tr.GetString(0),
                        tr.GetString(1),
                        tr.GetDouble(2),
                        tr.GetInt32(3),
                        tr.GetInt32(4),
                        tr.GetDouble(5),
                        tr.GetDouble(6),
                        tr.GetDouble(7),
                        tr.GetDouble(8)));
                }
            }

            foreach (var t in trackRows)
            {
                // Rights & ownership validation: require either verified MMRS rights share > 0 or artist master ownership
                bool rightsAuthorized = t.VerifiedRightsShare > 0 || (t.VerifiedRightsShare < 0 && t.MasterOwned != 0);
                if (!rightsAuthorized) continue;

                // Idempotency safeguard: one settlement per (runId, trackId, day)
                string entryId = $"ROY:{runId}:{t.TrackId}:D{currentDay}";
                var forecast = EntertainmentNumerics.ForecastDailyStreams(
                    t.Quality,
                    t.Recognition,
                    t.FanLoyalty,
                    Math.Max(0, currentDay - t.CreatedDay),
                    Math.Clamp(t.RoyaltyRate, 0.05, 0.95),
                    HashCode.Combine(runId, t.TrackId, currentDay));

                using var tx = db.BeginTransaction();
                using (var led = db.CreateCommand())
                {
                    led.Transaction = tx;
                    led.CommandText = """
                        INSERT OR IGNORE INTO EntertainmentRevenueLedger (
                            RunId, EntryId, ArtistId, CharacterId, OrganizationId, SourceEntityId,
                            Kind, GrossAmount, NetAmount, DayIndex, Description, CreatedAt
                        ) VALUES ($r, $eid, $aid, '', 'ORG_MUSIC_RIGHTS_SOCIETY', $tid, 'royalty', $gross, $net, $day, $desc, $now);
                    """;
                    led.Parameters.AddWithValue("$r", runId);
                    led.Parameters.AddWithValue("$eid", entryId);
                    led.Parameters.AddWithValue("$aid", t.ArtistId);
                    led.Parameters.AddWithValue("$tid", t.TrackId);
                    led.Parameters.AddWithValue("$gross", forecast.GrossRoyalties);
                    led.Parameters.AddWithValue("$net", forecast.ArtistNetRoyalties);
                    led.Parameters.AddWithValue("$day", currentDay);
                    led.Parameters.AddWithValue("$desc", $"Daily MMRS/Songbird royalty settlement ({forecast.DailyStreams} streams, {forecast.RadioSpins} spins)");
                    led.Parameters.AddWithValue("$now", DateTime.UtcNow.ToString("O"));
                    int inserted = led.ExecuteNonQuery();
                    if (inserted == 0)
                    {
                        tx.Rollback();
                        continue;
                    }
                }
                using (var upd = db.CreateCommand())
                {
                    upd.Transaction = tx;
                    upd.CommandText = "UPDATE EntertainmentTracks SET Streams = Streams + $s, RadioSpins = RadioSpins + $sp WHERE RunId = $r AND TrackId = $tid;";
                    upd.Parameters.AddWithValue("$s", forecast.DailyStreams);
                    upd.Parameters.AddWithValue("$sp", forecast.RadioSpins);
                    upd.Parameters.AddWithValue("$r", runId);
                    upd.Parameters.AddWithValue("$tid", t.TrackId);
                    upd.ExecuteNonQuery();
                }
                using (var artUpd = db.CreateCommand())
                {
                    artUpd.Transaction = tx;
                    artUpd.CommandText = """
                        UPDATE EntertainmentArtists
                        SET TotalRoyaltiesEarned = TotalRoyaltiesEarned + $net,
                            UnclaimedPlayerRoyalties = UnclaimedPlayerRoyalties + CASE WHEN Origin = 'player' THEN $net ELSE 0 END,
                            MonthlyListeners = MAX(MonthlyListeners, $streams * 6)
                        WHERE RunId = $r AND ArtistId = $aid;
                    """;
                    artUpd.Parameters.AddWithValue("$net", forecast.ArtistNetRoyalties);
                    artUpd.Parameters.AddWithValue("$streams", forecast.DailyStreams);
                    artUpd.Parameters.AddWithValue("$r", runId);
                    artUpd.Parameters.AddWithValue("$aid", t.ArtistId);
                    artUpd.ExecuteNonQuery();
                }
                tx.Commit();
                tracksUpdated++;
                royaltiesSettled += forecast.ArtistNetRoyalties;
            }

            // Advance recurring Entertainment Calendar occurrences when currentDay reaches NextOccurrenceDay
            try
            {
                using var cal = db.CreateCommand();
                cal.CommandText = """
                    UPDATE EntertainmentCalendarEvents
                    SET NextOccurrenceDay = NextOccurrenceDay + IntervalDays,
                        UpdatedAt = $now
                    WHERE IntervalDays > 0 AND NextOccurrenceDay <= $day;
                    """;
                cal.Parameters.AddWithValue("$day", currentDay);
                cal.Parameters.AddWithValue("$now", DateTime.UtcNow.ToString("O"));
                cal.ExecuteNonQuery();
            }
            catch { /* Calendar progression remains resilient */ }

            return new { ok = true, currentDay, tracksUpdated, royaltiesSettled = Math.Round(royaltiesSettled, 2) };
        }

        private static List<Dictionary<string, object?>> QueryDeduplicated(SqliteConnection db, string sql, string keyColumn, string runId)
        {
            var rows = QueryRows(db, sql, runId);
            var seen = new HashSet<string>(StringComparer.Ordinal);
            var deduped = new List<Dictionary<string, object?>>(rows.Count);
            foreach (var row in rows)
            {
                var key = row.TryGetValue(keyColumn, out var val) ? val?.ToString() ?? "" : "";
                if (string.IsNullOrEmpty(key) || seen.Add(key))
                {
                    deduped.Add(row);
                }
            }
            return deduped;
        }

        private static List<Dictionary<string, object?>> QueryRows(SqliteConnection db, string sql, string? runId)
        {
            var rows = new List<Dictionary<string, object?>>();
            using var cmd = db.CreateCommand();
            cmd.CommandText = sql;
            if (runId is not null) cmd.Parameters.AddWithValue("$r", runId);
            using var reader = cmd.ExecuteReader();
            while (reader.Read())
            {
                var row = new Dictionary<string, object?>(StringComparer.OrdinalIgnoreCase);
                for (int i = 0; i < reader.FieldCount; i++)
                {
                    row[reader.GetName(i)] = reader.IsDBNull(i) ? null : reader.GetValue(i);
                }
                rows.Add(row);
            }
            return rows;
        }

        private static string GetStr(JsonElement e, string prop, string fallback) =>
            e.TryGetProperty(prop, out var v) && v.ValueKind == JsonValueKind.String ? (v.GetString() ?? fallback) : fallback;

        private static int GetInt(JsonElement e, string prop, int fallback) =>
            e.TryGetProperty(prop, out var v) && v.TryGetInt32(out var n) ? n : fallback;

        private static double GetDouble(JsonElement e, string prop, double fallback) =>
            e.TryGetProperty(prop, out var v) && v.TryGetDouble(out var d) ? d : fallback;
    }
}
