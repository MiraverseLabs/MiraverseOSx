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
        rc.CommandText = "SELECT RunId FROM LivingWorldRuns LIMIT 1;";
        runId = (rc.ExecuteScalar() as string) ?? "seed";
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

    // Add track + idempotent daily royalty settlement
    engine.AddTrack(runId, JsonDocument.Parse("{\"trackId\":\"trk-test-1\",\"artistId\":\"art-test\",\"stageName\":\"Nova Lyric\",\"title\":\"Midnight Over Glassline\",\"quality\":80}").RootElement, 10);
    var tick1 = JsonSerializer.Serialize(engine.AdvanceDailyTick(runId, 11));
    var tick2 = JsonSerializer.Serialize(engine.AdvanceDailyTick(runId, 11));
    Assert(tick1.Contains("\"tracksUpdated\":"), "First daily tick settles streams & royalties.");
    Assert(tick2.Contains("\"tracksUpdated\":0"), "Repeating daily tick for same day must be strictly idempotent (zero duplicate royalties).");

    Console.WriteLine("[PASS] EntertainmentEngine SQLite safeguards (venue conflict, idempotent MMRS royalties, 8-axis fame)");
    Console.WriteLine("ALL ENTERTAINMENT ENGINE TESTS PASSED.");
}
finally
{
    try { File.Delete(tmpDb); } catch { }
}
