using System;
using System.IO;
using System.Linq;
using System.Net.Http;
using System.Threading.Tasks;
using MiraverseOSx.Ai;
using MiraverseOSx.Ai.Mai;

static void Assert(bool condition, string message)
{
    if (!condition) throw new Exception($"ASSERTION FAILED: {message}");
}

string repoRoot = Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "..", "..", "..", "..", ".."));
string dbPath = Path.Combine(repoRoot, "miraverse.db");
string tempDataDir = Path.Combine(Path.GetTempPath(), "mai-backend-tests-" + Guid.NewGuid().ToString("N")[..8]);
Directory.CreateDirectory(tempDataDir);

try
{
    // 1. World Bible Index retrieval & source attribution
    var wb = new WorldBibleIndex(repoRoot);
    var status = wb.GetStatus();
    Assert(status.Available, "World Bible HTML must be found and indexed.");
    Assert(status.ChapterCount >= 20, $"Expected >=20 chapters, got {status.ChapterCount}");
    Assert(status.ChunkCount >= 40, $"Expected >=40 chunks, got {status.ChunkCount}");

    var loreHits = wb.Search("AETHERCORE MAI PRISM Veil", 4);
    Assert(loreHits.Count > 0, "World Bible search must return hits for AETHERCORE/MAI/PRISM.");
    Assert(loreHits[0].SourceRef.Contains("meridion-world-bible.html#"), $"Expected HTML anchor ref, got {loreHits[0].SourceRef}");
    Console.WriteLine($"[PASS] WorldBibleIndex ({status.ChapterCount} chapters, {status.ChunkCount} chunks, top hit: {loreHits[0].SectionId})");

    // 2. MaiStore: citizen isolation, conversation CRUD, memory deduplication, preferences, reset policy
    var store = new MaiStore(tempDataDir);
    var convA = store.CreateConversation("MAID-OR-10000001", "Aureline Research");
    store.AddMessage("MAID-OR-10000001", convA.Id, "user", "What is the House Tribunal?");
    var convB = store.CreateConversation("MAID-OR-20000002", "Private Thread");
    store.AddMessage("MAID-OR-20000002", convB.Id, "user", "Secret note for Citizen B");

    Assert(store.ListConversations("MAID-OR-10000001").Count == 1, "Citizen A must only see Citizen A conversations.");
    Assert(store.GetMessages("MAID-OR-10000001", convB.Id).Count == 0, "Citizen A must not read Citizen B messages.");

    Assert(store.UpdateConversation("MAID-OR-10000001", convA.Id, "Tribunal Notes", "archived"), "Rename + archive must succeed.");
    Assert(store.ListConversations("MAID-OR-10000001", null, includeArchived: false).Count == 0, "Archived thread hidden when includeArchived=false.");
    Assert(store.ListConversations("MAID-OR-10000001", "Tribunal", includeArchived: true).Count == 1, "Search must find renamed archived thread.");

    var mem1 = store.UpsertMemory("MAID-OR-10000001", "preference", "Prefer concise briefings");
    var mem2 = store.UpsertMemory("MAID-OR-10000001", "preference", "prefer concise briefings");
    Assert(mem1.Id == mem2.Id, "Duplicate memory content in same category must deduplicate.");
    Assert(store.ListMemories("MAID-OR-20000002").Count == 0, "Memories must remain isolated per citizen.");

    var prefs = store.SavePreferences("MAID-OR-10000001", "proactive", "full", true, true, true);
    Assert(prefs.AutonomyLevel == "proactive" && prefs.ManifestationMode == "full" && prefs.ReducedMotion, "Preferences must persist.");

    store.ResetWorldScopedData("MAID-OR-10000001", preservePreferencesAndMemories: true);
    Assert(store.ListConversations("MAID-OR-10000001", null, true).Count == 0, "World reset clears conversations.");
    Assert(store.ListMemories("MAID-OR-10000001").Count == 1, "World reset preserves personal memories when requested.");
    Console.WriteLine("[PASS] MaiStore citizen isolation, deduplication, archive/search, and reset policy");

    // 3. MaiDataGateway: authorized DB retrieval & permission boundary
    Assert(File.Exists(dbPath), "miraverse.db must exist.");
    var gateway = new MaiDataGateway(dbPath);
    var citizenCtx = new MaiAccessContext("maid-or-1", "Mira", "MAID-OR-1", "Orynvell", 1, false);
    var dbHits = gateway.SearchAuthorizedRecords("Jeremie", citizenCtx, 3);
    Assert(dbHits.Count > 0, "Gateway must retrieve authorized canonical records for Jeremie.");
    Assert(dbHits.All(h => h.AccessTier == "public"), "Level 1 citizen must not receive restricted records.");

    var briefing = gateway.BuildBriefing(citizenCtx);
    Assert(briefing.CanonicalCitizenCount > 0 && briefing.SpeciesCount > 0, "Briefing must read real DB counts.");

    // Expanded DB integration: careers, lore, events, drafts vs released, unresolved species, and archive privacy
    var careerHits = gateway.SearchAuthorizedRecords("Army Service", citizenCtx, 3);
    Assert(careerHits.Any(h => h.EntityType == "career" || h.EntityType == "mission"), "MAI must retrieve expanded career/mission records.");
    var loreHitsDb = gateway.SearchAuthorizedRecords("Nephilim", citizenCtx, 3);
    Assert(loreHitsDb.Any(h => h.EntityType == "lore"), "MAI must retrieve Lore_Entries records.");
    var draftHits = gateway.SearchAuthorizedRecords("Where the Roots Remember", citizenCtx, 3);
    Assert(draftHits.Any(h => h.EntityType == "entertainment_track" && h.Summary.Contains("Draft / Unreleased")),
        "MAI must distinguish unreleased draft entertainment works from released works.");
    var devArchiveHitsForCitizen = gateway.SearchAuthorizedRecords("Dawn University Institutional", citizenCtx, 5);
    Assert(!devArchiveHitsForCitizen.Any(h => h.SourceTable == "Documents" && h.AccessTier == "restricted"),
        "Non-admin citizens must not receive /Development Archives/ documents.");
    var adminCtx = new MaiAccessContext("admin", "Admin", "MAID-OR-00000001", "Orynvell", 5, true);
    var devArchiveHitsForAdmin = gateway.SearchAuthorizedRecords("Dawn University Institutional", adminCtx, 5);
    Assert(devArchiveHitsForAdmin.Any(h => h.SourceTable == "Documents" && h.Summary.Contains("Development Archive")),
        "Admin queries may view development archives explicitly tagged as Development Archive / Proposed.");
    Console.WriteLine($"[PASS] MaiDataGateway ({briefing.CanonicalCitizenCount} canonical chars, {briefing.SpeciesCount} species, {dbHits.Count} hits for 'Jeremie')");

    // 4. End-to-end MaiHttpHandler.HandleChatAsync (grounded offline reply + explicit memory capture)
    var memRepo = new NpcMemoryRepository(tempDataDir);
    var cost = new AiCostController(memRepo);
    using var http = new HttpClient();
    var router = new AiRouterService(memRepo, cost, new GeminiProvider(http), new OpenAiProvider(http), new OpenAiProvider(http, isGroq: true));
    var handler = new MaiHttpHandler(router, wb, gateway, store);

    var chatRes = await handler.HandleChatAsync(new MaiChatTurnRequest(
        CitizenKey: "MAID-OR-10000001",
        DisplayName: "Mira",
        Maid: "MAID-OR-10000001",
        HomeRealm: "Orynvell",
        ClearanceLevel: 1,
        IsAdmin: false,
        ConversationId: null,
        Prompt: "What is AETHERCORE?",
        ActiveApp: "desktop",
        ClientContextSummary: "Cycle 28",
        PreferredProvider: null
    ));
    Assert(chatRes is not null, "HandleChatAsync must return a grounded response.");

    await handler.HandleChatAsync(new MaiChatTurnRequest(
        CitizenKey: "MAID-OR-10000001",
        DisplayName: "Mira",
        Maid: "MAID-OR-10000001",
        HomeRealm: "Orynvell",
        ClearanceLevel: 1,
        IsAdmin: false,
        ConversationId: null,
        Prompt: "Remember that I prefer studying at Cyberium Academy",
        ActiveApp: "desktop",
        ClientContextSummary: "Cycle 28",
        PreferredProvider: null
    ));
    Assert(store.ListMemories("MAID-OR-10000001", "instruction").Any(m => m.Content.Contains("Cyberium Academy")),
        "Explicit 'Remember that...' prompt must capture citizen-scoped instruction memory.");
    Console.WriteLine("[PASS] MaiHttpHandler end-to-end grounded chat & memory capture");
    Console.WriteLine("ALL MAI BACKEND TESTS PASSED.");
}
finally
{
    try { Directory.Delete(tempDataDir, recursive: true); } catch { }
}
