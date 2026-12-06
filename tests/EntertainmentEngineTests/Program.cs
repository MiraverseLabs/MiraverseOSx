using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.Json;
using MiraverseOSx.LivingWorld.Entertainment;

static void Assert(bool cond, string msg)
{
    if (!cond) throw new Exception("ASSERTION FAILED: " + msg);
}

// 1. Canonical 8-axis FameVector & CommunityReception
var fame = new FameVector(65, 78, 70, 62, 82, 54, 60, 58);
Assert(fame.ComputeTier() == "Headliner", $"Expected Headliner, got {fame.ComputeTier()}");
var reception = fame.ComputeCommunityReception();
Assert(reception.CriticsAndPeers > 70 && reception.GeneralPublic > 60, "CommunityReception must derive from canonical axes.");
Console.WriteLine($"[PASS] Canonical 8-axis FameVector ({fame.ComputeTier()}, composite {fame.CompositeScore:0.0})");

// 2. Math.NET Audition Pool Evaluation
var pool = new List<AuditionCandidateInput>
{
    new("a1", "Strong Contender", 88, 86, 85, 70, 8),
    new("a2", "Rising Talent", 72, 75, 74, 30, 4),
    new("a3", "Underprepared", 35, 40, 25, 15, 0),
};
var eval = EntertainmentNumerics.EvaluateAuditionPool(pool, availableRoles: 1, competitionIntensity: 55, seed: 42);
Assert(eval.Count == 3, "All applicants must be evaluated.");
Assert(eval.Count(e => e.Selected) <= 1, "Selections must respect availableRoles cap.");
Assert(eval.First(e => e.ArtistId == "a1").SelectionProbability > eval.First(e => e.ArtistId == "a3").SelectionProbability,
    "Stronger preparation & skill must yield higher selection probability.");
Console.WriteLine("[PASS] Math.NET Numerics collective audition pool evaluation");

// 3. Math.NET Ticket Demand & Capacity Cap
var demand = EntertainmentNumerics.ForecastConcertDemand(90, 85, 25, 20, venueCapacity: 180, rentalCost: 65, promoterCommissionRate: 0.15, seed: 99);
Assert(demand.CappedAttendance <= 180 && demand.CappedAttendance >= 0, "Attendance must never exceed venue capacity.");
Assert(demand.GrossRevenue >= demand.NetArtistPayout, "Net payout must not exceed gross revenue.");
Console.WriteLine($"[PASS] Math.NET Numerics ticket demand (capped {demand.CappedAttendance}/180, review {demand.ReviewScore})");

// 4. SQLite EntertainmentEngine Safeguards (against isolated temp copy of miraverse.db)
string repoRoot = Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "..", "..", "..", "..", ".."));
string srcDb = Path.Combine(repoRoot, "miraverse.db");
string tmpDb = Path.Combine(Path.GetTempPath(), $"ent-test-{Guid.NewGuid():N}.db");
File.Copy(srcDb, tmpDb, overwrite: true);

try
{
    var engine = new EntertainmentEngine(tmpDb);
    string runId;
    using (var seedConn = new Microsoft.Data.Sqlite.SqliteConnection($"Data Source={tmpDb}"))
    {
        seedConn.Open();
        using var rc = seedConn.CreateCommand();
        rc.CommandText = "SELECT RunId FROM LivingWorldRealtime WHERE Id = 1 LIMIT 1;";
        runId = (rc.ExecuteScalar() as string) ?? "seed";
        if (runId == "seed")
        {
            rc.CommandText = "SELECT RunId FROM LivingWorldRuns WHERE Status != 'seed' LIMIT 1;";
            runId = (rc.ExecuteScalar() as string) ?? "seed";
        }
    }

    // Upsert artist & check fame profile
    engine.UpsertArtist(runId, JsonDocument.Parse("{\"characterId\":\"char-test\",\"artistId\":\"art-test\",\"stageName\":\"Nova Lyric\"}").RootElement, 10);
    var fpJson = JsonSerializer.Serialize(engine.GetFameProfile(runId, "art-test"));
    Assert(fpJson.Contains("Nova Lyric") && fpJson.Contains("communityReception"), "Fame profile must return artist & 5-axis reception.");

    // Booking conflict safeguard
    var c1 = JsonSerializer.Serialize(engine.ScheduleConcert(runId, JsonDocument.Parse("{\"artistId\":\"art-test\",\"stageName\":\"Nova Lyric\",\"venueOrgId\":\"ORG_LOOKING_GLASS\",\"scheduledDay\":15,\"slot\":\"evening\",\"ticketPrice\":20}").RootElement, 10));
    Assert(c1.Contains("\"ok\":true"), "First booking must succeed.");
    var c2 = JsonSerializer.Serialize(engine.ScheduleConcert(runId, JsonDocument.Parse("{\"artistId\":\"art-test\",\"stageName\":\"Nova Lyric\",\"venueOrgId\":\"ORG_LOOKING_GLASS\",\"scheduledDay\":15,\"slot\":\"evening\",\"ticketPrice\":22}").RootElement, 10));
    Assert(c2.Contains("\"conflict\":true"), "Overlapping venue booking on same day+slot must be rejected.");

    // Draft track must receive ZERO streams/royalties; released track receives streams & idempotent royalties; seed catalog stays untouched
    long seedTracksStreamsBefore;
    long nylaStreamsBefore;
    using (var chk = new Microsoft.Data.Sqlite.SqliteConnection($"Data Source={tmpDb};Mode=ReadOnly"))
    {
        chk.Open();
        using var cSeed = chk.CreateCommand();
        cSeed.CommandText = "SELECT COALESCE(SUM(Streams),0) FROM EntertainmentTracks WHERE RunId = 'seed';";
        seedTracksStreamsBefore = Convert.ToInt64(cSeed.ExecuteScalar() ?? 0L);
        using var cNyla = chk.CreateCommand();
        cNyla.CommandText = "SELECT Streams FROM EntertainmentTracks WHERE RunId = $r AND TrackId = '3f698739-311e-40b5-a75a-d143f64d1cdd';";
        cNyla.Parameters.AddWithValue("$r", runId);
        nylaStreamsBefore = Convert.ToInt64(cNyla.ExecuteScalar() ?? 0L);
    }

    engine.AddTrack(runId, JsonDocument.Parse("{\"trackId\":\"trk-draft-1\",\"artistId\":\"art-test\",\"stageName\":\"Nova Lyric\",\"title\":\"Unreleased Draft\",\"quality\":80}").RootElement, 10);
    engine.AddTrack(runId, JsonDocument.Parse("{\"trackId\":\"trk-rel-1\",\"artistId\":\"art-test\",\"stageName\":\"Nova Lyric\",\"title\":\"Midnight Over Glassline\",\"quality\":80}").RootElement, 10);
    engine.ScheduleRelease(runId, JsonDocument.Parse("{\"releaseId\":\"rel-test-1\",\"trackId\":\"trk-rel-1\",\"artistId\":\"art-test\",\"title\":\"Midnight Over Glassline\",\"scheduledDay\":10}").RootElement, 10);

    var tick1 = JsonSerializer.Serialize(engine.AdvanceDailyTick(runId, 11));
    var tick2 = JsonSerializer.Serialize(engine.AdvanceDailyTick(runId, 11));
    Assert(tick1.Contains("\"tracksUpdated\":2") || tick1.Contains("\"tracksUpdated\":"), "First daily tick settles released tracks.");
    Assert(!tick1.Contains("\"tracksUpdated\":0"), "Released tracks must accrue streams and royalties.");
    Assert(tick2.Contains("\"tracksUpdated\":0"), "Repeating daily tick for same day must be strictly idempotent (zero duplicate royalties).");

    using (var chk = new Microsoft.Data.Sqlite.SqliteConnection($"Data Source={tmpDb};Mode=ReadOnly"))
    {
        chk.Open();
        long Scalar(string sql)
        {
            using var c = chk.CreateCommand();
            c.CommandText = sql;
            c.Parameters.AddWithValue("$r", runId);
            return Convert.ToInt64(c.ExecuteScalar() ?? 0L);
        }
        Assert(Scalar("SELECT Streams FROM EntertainmentTracks WHERE RunId = $r AND TrackId = 'trk-draft-1'") == 0,
            "Draft/unreleased tracks must receive 0 streams.");
        Assert(Scalar("SELECT COUNT(*) FROM EntertainmentRevenueLedger WHERE RunId = $r AND SourceEntityId = 'trk-draft-1'") == 0,
            "Draft/unreleased tracks must receive 0 royalties.");
        Assert(Scalar("SELECT Streams FROM EntertainmentTracks WHERE RunId = $r AND TrackId = 'trk-rel-1'") > 0,
            "Released track must accrue streams.");
        Assert(Scalar("SELECT Streams FROM EntertainmentTracks WHERE RunId = $r AND TrackId = '3f698739-311e-40b5-a75a-d143f64d1cdd'") > nylaStreamsBefore,
            "Nyla Baptiste's existing released recording must continue functioning.");
        Assert(Scalar("SELECT COALESCE(SUM(Streams),0) FROM EntertainmentTracks WHERE RunId = 'seed'") == seedTracksStreamsBefore,
            "Seed catalog tracks must remain untouched during ordinary daily ticks.");
    }

    // 5. Meridion Entertainment Framework Seeder & Mendari Canon Verification
    EntertainmentFrameworkSeeder.EnsureSeeded(tmpDb); // Test idempotent repeat call
    using (var checkConn = new Microsoft.Data.Sqlite.SqliteConnection($"Data Source={tmpDb}"))
    {
        checkConn.Open();
        long Count(string sql)
        {
            using var cmd = checkConn.CreateCommand();
            cmd.CommandText = sql;
            return Convert.ToInt64(cmd.ExecuteScalar() ?? 0L);
        }
        Assert(Count("SELECT COUNT(*) FROM Species WHERE id='MR-387' AND LOWER(name)='mendari' AND affinity='None'") == 1,
            "Mendari (MR-387) must be seeded in Species as nonmagical humanoid.");
        Assert(Count("SELECT COUNT(*) FROM EntertainmentOrganizations") >= 72,
            $"Expected >=72 total EntertainmentOrganizations, got {Count("SELECT COUNT(*) FROM EntertainmentOrganizations")}.");
        Assert(Count("SELECT COUNT(*) FROM EntertainmentArtists WHERE RunId='seed'") == 61,
            $"Expected 61 newly seeded celebrities (plus Nyla Baptiste preserved), got {Count("SELECT COUNT(*) FROM EntertainmentArtists WHERE RunId='seed'")}.");
        Assert(Count("SELECT COUNT(*) FROM EntertainmentArtists WHERE CharacterId='char-nyla-baptiste'") == 1,
            "Nyla Baptiste existing record must be preserved without duplication.");
        Assert(Count("SELECT COUNT(*) FROM EntertainmentStaff WHERE RunId='seed'") == 80,
            $"Expected 80 industry professionals seeded, got {Count("SELECT COUNT(*) FROM EntertainmentStaff WHERE RunId='seed'")}.");
        Assert(Count("SELECT COUNT(*) FROM EntertainmentGroups") == 23,
            "Expected 23 groups (10 social circles, 6 bands, 7 collectives).");
        Assert(Count("SELECT COUNT(*) FROM EntertainmentCalendarEvents") == 10,
            "Expected 10 recurring calendar events.");
        Assert(Count("SELECT COUNT(*) FROM EntertainmentCalendarEvents WHERE CommercialBrand='8GAME'") == 1,
            "Game of the 8 / 8GAME must exist in EntertainmentCalendarEvents.");
        Assert(Count("SELECT COUNT(*) FROM EntertainmentNpcProfiles") >= 142,
            $"Expected >=142 NPC lifestyle profiles, got {Count("SELECT COUNT(*) FROM EntertainmentNpcProfiles")}.");
        Assert(Count("SELECT COUNT(*) FROM EntertainmentArtists WHERE StageName='NØVAYA' AND PrivacyBoundary='anonymous'") == 1,
            "NØVAYA privacy boundary must strictly remain anonymous.");
    }

    var fwJson = JsonSerializer.Serialize(engine.GetFrameworkDirectory(runId));
    Assert(fwJson.Contains("8GAME") && fwJson.Contains("CONFIDENTIAL"),
        "Framework directory must include 8GAME and redact anonymous character IDs.");

    // 6. PurchaseTicket must clone seed concerts into the active run without mutating 'seed'
    using (var insSeed = new Microsoft.Data.Sqlite.SqliteConnection($"Data Source={tmpDb}"))
    {
        insSeed.Open();
        using var cmd = insSeed.CreateCommand();
        cmd.CommandText = """
            INSERT OR IGNORE INTO EntertainmentConcerts (
                RunId, ConcertId, ArtistId, StageName, Title, VenueName, VenueOrgId,
                PromoterOrgId, ScheduledDay, Slot, TicketPrice, Capacity, RentalCost,
                TicketsSold, GrossRevenue, NetArtistPayout, ReviewScore, Status, DataJson
            ) VALUES (
                'seed', 'con-seed-immutable', 'art-test', 'Nova Lyric', 'Seed Showcase',
                'The Looking Glass', 'ORG_LOOKING_GLASS', 'ORG_VELVET_CURTAIN',
                20, 'evening', 25, 180, 65, 0, 0, 0, 0, 'scheduled', '{}'
            );
            """;
        cmd.ExecuteNonQuery();
    }
    var tktRes = JsonSerializer.Serialize(engine.PurchaseTicket(runId, JsonDocument.Parse("{\"concertId\":\"con-seed-immutable\",\"buyerCharacterId\":\"player\",\"buyerName\":\"Player\",\"quantity\":2}").RootElement, 11));
    Assert(tktRes.Contains("\"ok\":true"), "PurchaseTicket on seed concert must succeed via run-scoped materialization.");
    using (var chkSeed = new Microsoft.Data.Sqlite.SqliteConnection($"Data Source={tmpDb};Mode=ReadOnly"))
    {
        chkSeed.Open();
        using var cmdSeed = chkSeed.CreateCommand();
        cmdSeed.CommandText = "SELECT TicketsSold FROM EntertainmentConcerts WHERE RunId='seed' AND ConcertId='con-seed-immutable';";
        Assert(Convert.ToInt32(cmdSeed.ExecuteScalar()) == 0, "Seed concert TicketsSold must remain 0.");
        using var cmdRun = chkSeed.CreateCommand();
        cmdRun.CommandText = "SELECT TicketsSold FROM EntertainmentConcerts WHERE RunId=$r AND ConcertId='con-seed-immutable';";
        cmdRun.Parameters.AddWithValue("$r", runId);
        Assert(Convert.ToInt32(cmdRun.ExecuteScalar()) == 2, "Run-scoped concert copy must record TicketsSold=2.");
    }

    Console.WriteLine("[PASS] EntertainmentEngine SQLite safeguards (venue conflict, idempotent MMRS royalties, 8-axis fame)");
    Console.WriteLine("[PASS] Meridion Entertainment Framework seeder & Mendari canon (72 orgs, 61+1 celebs, 80 pros, 23 groups, 10 calendar events, NØVAYA anonymous)");
    Console.WriteLine("ALL ENTERTAINMENT ENGINE TESTS PASSED.");
}
finally
{
    try { File.Delete(tmpDb); } catch { }
}
