using System;
using System.IO;
using System.Linq;
using MiraverseOSx.LivingWorld;

namespace LivingWorldEngineTests;

internal static class Program
{
    private static int _passed;

    private static void Assert(bool condition, string message)
    {
        if (!condition) throw new Exception($"ASSERTION FAILED: {message}");
    }

    private static void RunTest(string name, Action test)
    {
        test();
        _passed++;
        Console.WriteLine($"  [PASS] {name}");
    }

    public static int Main()
    {
        Console.WriteLine("=== Living World Engine Stage 2 Foundation Tests ===");

        RunTest("Calendar & leap-year parity (Era of Maeryn, Founding Day, century rules)", () =>
        {
            var cal = CalendarConfig.CreateDefault();
            Assert(CalendarCalculator.IsLeapYear(0, cal.LeapYear), "Year 0 should be leap year");
            Assert(CalendarCalculator.IsLeapYear(4, cal.LeapYear), "Year 4 should be leap year");
            Assert(!CalendarCalculator.IsLeapYear(100, cal.LeapYear), "Year 100 should not be leap year");
            Assert(CalendarCalculator.IsLeapYear(400, cal.LeapYear), "Year 400 should be leap year");

            // Year 0: Jan (31) + Feb (29, leap year) + 5 days = dayIndex 65 -> March 6 (Founding Day)
            var foundingDay = CalendarCalculator.ComputeWorldDate(65, 480, cal, realm: "Orynvell");
            Assert(foundingDay.Year == 0, $"Expected Year 0, got {foundingDay.Year}");
            Assert(foundingDay.Month == "March", $"Expected March, got {foundingDay.Month}");
            Assert(foundingDay.Day == 6, $"Expected Day 6, got {foundingDay.Day}");
            Assert(foundingDay.Time == "08:00", $"Expected 08:00, got {foundingDay.Time}");
            Assert(foundingDay.Season == "Spring", $"Expected Spring, got {foundingDay.Season}");
            Assert(foundingDay.RealmClimate == "Perennial Equinox", $"Unexpected climate {foundingDay.RealmClimate}");
            Assert(foundingDay.Events.Any(e => e.Name == "Founding Day"), "Expected Founding Day holiday event");
        });

        RunTest("WorldClock advancement and day rollover math", () =>
        {
            var clock = new WorldClock(stepMinutes: 30, elapsedMinutes: 1410, tickCount: 0);
            Assert(clock.DayIndex == 0 && clock.Hour == 23 && clock.Minute == 30, "Initial clock state mismatch");
            clock.Advance();
            Assert(clock.DayIndex == 1 && clock.Hour == 0 && clock.Minute == 0 && clock.TickCount == 1, "Day rollover mismatch");
        });

        RunTest("WorldScheduler chronological order, priority, recurrence, and idempotency", () =>
        {
            var scheduler = new WorldScheduler();
            Assert(scheduler.Schedule(new ScheduledWorldEvent("ev-late", 120, "npc.routine", Priority: 10)), "Should schedule ev-late");
            Assert(scheduler.Schedule(new ScheduledWorldEvent("ev-early-low", 60, "npc.routine", Priority: 20, IdempotencyKey: "k1")), "Should schedule ev-early-low");
            Assert(!scheduler.Schedule(new ScheduledWorldEvent("ev-dup", 60, "npc.routine", Priority: 1, IdempotencyKey: "k1")), "Duplicate idempotency key must be ignored");
            Assert(scheduler.Schedule(new ScheduledWorldEvent("ev-early-high", 60, "payroll.daily", Priority: 5, RecurrenceMinutes: 60)), "Should schedule recurring event");

            var due = scheduler.DequeueDue(60);
            Assert(due.Count == 2, $"Expected 2 due events, got {due.Count}");
            Assert(due[0].EventId == "ev-early-high", "Higher priority event must dequeue first");
            Assert(due[1].EventId == "ev-early-low", "Second event order mismatch");

            var nextDue = scheduler.DequeueDue(120);
            Assert(nextDue.Count == 2, $"Expected recurring + ev-late at 120, got {nextDue.Count}");
            Assert(nextDue[0].EventId == "ev-early-high" && nextDue[0].DueMinute == 120, "Recurring event should fire at 120");
        });

        RunTest("SQLite persistence, optimistic revision lock, and idempotent transactions", () =>
        {
            var tempDb = Path.Combine(Path.GetTempPath(), $"miraverse_stage2_{Guid.NewGuid():N}.db");
            try
            {
                var store = new LivingWorldStore(tempDb);
                var coord = SimulationCoordinator.CreateNew(store, "Stage 2 Experiment", stepMinutes: 30, initialMinutes: 480);
                Assert(coord.Revision == 0, "Initial revision should be 0");

                var loaded = store.LoadRun(coord.RunId);
                Assert(loaded is not null && loaded.Name == "Stage 2 Experiment", "Run should load from SQLite");

                var stepRes = coord.AdvanceSteps(2);
                Assert(stepRes.NewRevision == 1 && stepRes.Clock.ElapsedMinutes == 540, "AdvanceSteps should persist revision 1");

                // Stale expectedRevision must throw RunConflictException
                bool conflictThrown = false;
                try { coord.AdvanceSteps(1, expectedRevision: 0); }
                catch (RunConflictException) { conflictThrown = true; }
                Assert(conflictThrown, "Stale writer must be rejected with RunConflictException");

                // Idempotent transaction by RequestId
                var tx1 = coord.RecordTransaction(new TransactionProposal("CHAR-1", "income", 50.0, 300.0, 0.0, "Wage payout", "req-001"));
                var tx2 = coord.RecordTransaction(new TransactionProposal("CHAR-1", "income", 50.0, 300.0, 0.0, "Wage payout duplicate", "req-001"));
                Assert(tx1.WasInserted, "First transaction must insert");
                Assert(!tx2.WasInserted, "Duplicate RequestId must be ignored idempotently");
                Assert(store.RecentTransactions(coord.RunId, 10).Count == 1, "Only 1 transaction row should exist");
            }
            finally
            {
                Microsoft.Data.Sqlite.SqliteConnection.ClearAllPools();
                if (File.Exists(tempDb)) File.Delete(tempDb);
            }
        });

        RunTest("Realtime guard, bounded offline catch-up, and hybrid player protection", () =>
        {
            var tempDb = Path.Combine(Path.GetTempPath(), $"miraverse_stage2_rt_{Guid.NewGuid():N}.db");
            try
            {
                var store = new LivingWorldStore(tempDb);
                long anchorMs = 1_700_000_000_000L;
                var anchor = new RealtimeAnchor(anchorMs, RealtimeAnchor.DefaultInitialMinutes);
                var coord = SimulationCoordinator.CreateNew(store, "Live Meridion", stepMinutes: 30, initialMinutes: 480, realtimeAnchor: anchor);
                store.SetRealtimeRunId(coord.RunId);
                Assert(store.GetRealtimeRunId() == coord.RunId, "Realtime runId must persist");

                // Manual stepping on realtime world must be rejected
                bool blockedManual = false;
                try { coord.AdvanceSteps(1, isCatchup: false); }
                catch (InvalidOperationException) { blockedManual = true; }
                Assert(blockedManual, "Manual stepping on realtime world must be blocked");

                // Schedule 1 independent event, 1 player invitation, and 1 protected decision within 120 minutes
                coord.Scheduler.Schedule(new ScheduledWorldEvent("npc-birth", 510, "society.birth", EventProtectionClass.IndependentWorldEvent));
                coord.Scheduler.Schedule(new ScheduledWorldEvent("job-offer", 540, "career.invitation", EventProtectionClass.PlayerInvitation));
                coord.Scheduler.Schedule(new ScheduledWorldEvent("auto-marriage", 570, "player.marriage", EventProtectionClass.ProtectedPlayerDecision));

                // Simulate 5 hours (300 minutes) offline; catch-up batch cap is 180 minutes
                long fiveHoursLaterMs = anchorMs + (300L * RealtimeAnchor.MinuteMs);
                var batch1 = coord.AdvanceOfflineCatchupBatch(fiveHoursLaterMs, maxBatchMinutes: 180);
                Assert(batch1 is not null && batch1.Clock.ElapsedMinutes == 660, "Batch 1 should advance exactly 180m (480 -> 660)");
                Assert(batch1!.ProcessedEvents.Any(e => e.EventId == "npc-birth"), "Independent event must run offline");
                Assert(batch1.QueuedPlayerInvitations.Any(e => e.EventId == "job-offer"), "Player invitation must queue offline");
                Assert(batch1.DeferredProtectedEvents.Any(e => e.EventId == "auto-marriage"), "Protected player decision must NOT auto-execute offline");
                Assert(!batch1.ProcessedEvents.Any(e => e.EventId == "auto-marriage"), "Protected player decision must not be in processed list");

                // Second batch completes the remaining 120 minutes (660 -> 780)
                var batch2 = coord.AdvanceOfflineCatchupBatch(fiveHoursLaterMs, maxBatchMinutes: 180);
                Assert(batch2 is not null && batch2.Clock.ElapsedMinutes == 780, "Batch 2 should finish remaining 120m (660 -> 780)");
                Assert(coord.AdvanceOfflineCatchupBatch(fiveHoursLaterMs, maxBatchMinutes: 180) is null, "Third batch should be a no-op once caught up");
            }
            finally
            {
                Microsoft.Data.Sqlite.SqliteConnection.ClearAllPools();
                if (File.Exists(tempDb)) File.Delete(tempDb);
            }
        });

        RunTest("Stage 3 Parity: CitizenSchedules levels 0-3 and activity resolution", () =>
        {
            var l0 = CitizenSchedules.BuildSchedule("C1", "Test", 480, level: 0);
            Assert(l0.Blocks.Count == 0, "Level 0 must have no routine blocks");

            var l1 = CitizenSchedules.BuildSchedule("C1", "Test", 540, level: 1);
            Assert(l1.Blocks.Count == 10, $"Level 1 should have 10 blocks, got {l1.Blocks.Count}");
            Assert(CitizenSchedules.ResolveActivityAt(l1.Blocks, 540) == "Working", "09:00 should resolve to Working");
            Assert(CitizenSchedules.ResolveActivityAt(l1.Blocks, 480) == "Breakfast", "08:00 should resolve to Breakfast");

            var nocturnal = CitizenSchedules.BuildSchedule("C2", "Owl", 60, level: 2, preference: "nocturnal");
            Assert(CitizenSchedules.ResolveActivityAt(nocturnal.Blocks, 60) == "Working", "Nocturnal 01:00 should be Working");

            var l3 = CitizenSchedules.BuildSchedule("C3", "Lead", 660, level: 3, preference: "creative");
            Assert(l3.Blocks.Any(b => b.Activity == "Personal goal review"), "Level 3 must include Personal goal review");
            Assert(l3.Blocks.Any(b => b.Activity == "Creative activities"), "Creative preference must override afternoon work block");
        });

        RunTest("Stage 3 Parity: Isolated copy of miraverse.db loads full population, steps 24h, and runs payroll/world services", () =>
        {
            var repoRoot = Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "..", "..", "..", "..", ".."));
            var sourceDb = Path.Combine(repoRoot, "miraverse.db");
            Assert(File.Exists(sourceDb), $"Expected canonical database at {sourceDb}");

            var isolatedDb = Path.Combine(Path.GetTempPath(), $"miraverse_stage3_parity_{Guid.NewGuid():N}.db");
            File.Copy(sourceDb, isolatedDb, overwrite: true);
            try
            {
                var engine = new PopulationEngine(isolatedDb, seed: 42, runName: "Stage 3 Isolated Parity", stepMinutes: 30, initialMinutes: 480);
                // Canonical non-retired persons (61) + active GeneratedCitizens (141) = 202
                Assert(engine.Citizens.Count >= 200, $"Expected >=200 loaded citizens from miraverse.db copy, got {engine.Citizens.Count}");

                var worker = engine.LivingCitizens[0];
                var peer = engine.LivingCitizens[1];
                double startBal = worker.Balance;

                // World services: career, relationship, event, overdraft guard, idempotent transaction
                engine.AssignCareer(worker.CharacterId, "Systems Archivist", "Cyberium Academy", salary: 120.0, schedule: "fixed");
                Assert(worker.Employment is not null && worker.Employment.Salary == 120.0, "Career assignment should persist on citizen");

                bool overdraftBlocked = false;
                try { engine.Transact(worker.CharacterId, "purchase", -(startBal + 9999), "Overdraft test"); }
                catch (InvalidOperationException) { overdraftBlocked = true; }
                Assert(overdraftBlocked, "Overdraft must be rejected");

                var bonus1 = engine.Transact(worker.CharacterId, "bonus", 30.0, "Research grant", "stage3-grant-1");
                var bonus2 = engine.Transact(worker.CharacterId, "bonus", 30.0, "Research grant", "stage3-grant-1");
                Assert(bonus1.Applied && !bonus2.Applied, "Duplicate RequestId must not double-credit");
                Assert(Math.Abs(worker.Balance - (startBal + 30.0)) < 0.001, "Balance must reflect single credit");

                engine.AddRelationship(worker.CharacterId, peer.CharacterId, "colleague", trust: 75, affection: 60);
                engine.AddRelationship(worker.CharacterId, peer.CharacterId, "colleague", trust: 85, affection: 70);
                Assert(engine.Relationships.Count == 1 && engine.Relationships[0].Trust == 85, "Duplicate relationship edge should upsert cleanly");

                var ev = engine.AddEvent("Academic Convocation", "civic", "Opening term at Cyberium Academy");
                Assert(ev.Title == "Academic Convocation" && engine.Events.Count == 1, "World event should be recorded");

                // Advance 48 steps (24 full in-game hours -> crosses midnight, triggering daily payroll)
                var res = engine.Step(48);
                Assert(res.Clock.ElapsedMinutes == 480 + 1440, $"Expected 1920 elapsed minutes, got {res.Clock.ElapsedMinutes}");
                Assert(engine.MetricsHistory.Count == 48, $"Expected 48 metrics snapshots, got {engine.MetricsHistory.Count}");
                Assert(Math.Abs(worker.Balance - (startBal + 30.0 + 120.0)) < 0.001, $"Expected daily payroll +120 to apply once (got {worker.Balance})");

                // All living citizens must keep bounded needs after 24h simulation
                foreach (var c in engine.LivingCitizens)
                {
                    Assert(c.Energy is >= 0 and <= 100, $"Energy out of bounds for {c.CharacterId}: {c.Energy}");
                    Assert(c.Hunger is >= 0 and <= 100, $"Hunger out of bounds for {c.CharacterId}: {c.Hunger}");
                    Assert(c.SocialNeed is >= 0 and <= 100, $"SocialNeed out of bounds for {c.CharacterId}: {c.SocialNeed}");
                }
            }
            finally
            {
                Microsoft.Data.Sqlite.SqliteConnection.ClearAllPools();
                if (File.Exists(isolatedDb)) File.Delete(isolatedDb);
            }
        });

        RunTest("Stage 4 Intelligence: DecisionEngine utility scoring, AI validation, and provider outage fallback", () =>
        {
            var rng = new Random(7);
            var c = new Citizen("NPC-1", "Aelita", rng, homeRealm: "Orynvell", primaryOccupation: "Researcher", simulationDepth: "Expanded");
            var clock = new WorldClock(30, 540, 1); // 09:00
            var date = CalendarCalculator.ComputeWorldDate(clock.DayIndex, clock.MinuteOfDay, CalendarConfig.CreateDefault(), "Orynvell");

            // Outage advisor throws -> must gracefully fall back without crashing
            var outageAdvisor = new FailingAiAdvisor();
            var fallback = DecisionEngine.Decide(c, "Working", clock, date, new Random(7), outageAdvisor, allowSelectiveAi: true);
            Assert(!fallback.UsedAiSuggestion && !string.IsNullOrEmpty(fallback.ChosenActivity), "Provider outage must fall back to deterministic decision");

            // Rogue AI advisor suggests illegal/ineligible action -> must be rejected
            var rogueAdvisor = new StubAiAdvisor("DeleteWorldCanon");
            var rejected = DecisionEngine.Decide(c, "Working", clock, date, new Random(7), rogueAdvisor, allowSelectiveAi: true);
            Assert(!rejected.UsedAiSuggestion && rejected.ChosenActivity != "DeleteWorldCanon", "Ineligible AI suggestion must be rejected");

            // Valid AI advisor picks an eligible candidate -> accepted cleanly
            var validAdvisor = new StubAiAdvisor("Socializing");
            var accepted = DecisionEngine.Decide(c, "Working", clock, date, new Random(7), validAdvisor, allowSelectiveAi: true);
            Assert(accepted.UsedAiSuggestion && accepted.ChosenActivity == "Socializing", "Valid eligible AI suggestion should be accepted");

            // Personality evolution stays strictly bounded in [0, 1]
            for (int i = 0; i < 500; i++) c.Personality.Evolve("Socializing", 80, 20, 1.0);
            Assert(c.Personality.Extraversion is >= 0.0 and <= 1.0, "Extraversion must remain bounded [0,1]");
            Assert(c.Personality.Agreeableness is >= 0.0 and <= 1.0, "Agreeableness must remain bounded [0,1]");
        });

        RunTest("Stage 4 Intelligence: LocationEngine presence, travel, and co-location", () =>
        {
            var loc = new LocationEngine();
            var dawnCourt = new WorldLocation("dawn:court", "Orynvell", "Dawnson", "Historic Core", "Dawn Court");
            var bellmont = new WorldLocation("dawn:bellmont", "Orynvell", "Dawnson", "Medical District", "Bellmont Hospital");

            loc.SetLocation("A", dawnCourt);
            loc.SetLocation("B", dawnCourt);
            Assert(loc.AreCoLocated("A", "B"), "A and B at Dawn Court should be co-located");

            loc.BeginTravel("A", bellmont, travelMinutes: 45, transportMode: "tram");
            Assert(loc.GetPresence("A")!.IsInTransit, "A should be in transit");
            Assert(!loc.AreCoLocated("A", "B"), "In-transit citizen must not be co-located");

            var arrived1 = loc.AdvanceAllTravel(30);
            Assert(arrived1.Count == 0 && loc.GetPresence("A")!.TravelMinutesRemaining == 15, "A should still have 15m remaining");

            var arrived2 = loc.AdvanceAllTravel(30);
            Assert(arrived2.Contains("A") && !loc.GetPresence("A")!.IsInTransit, "A should arrive at Bellmont");
            Assert(loc.CitizensAtLocation("dawn:bellmont").Contains("A"), "A should now be present at Bellmont");
        });

        RunTest("Stage 4 Intelligence: MemoryEngine epistemic boundaries & SocialNetworkEngine asymmetry", () =>
        {
            var mem = new MemoryEngine();
            mem.SetObjectiveFact("dean.election", "Dr. Ren Alden won");
            // Speaker holds a mistaken belief (misinformation)
            mem.SetBelief("NPC-A", "dean.election", "Prof. Safiya Lorne won", 0.70, "rumor", 100);
            Assert(mem.GetObjectiveFact("dean.election") != mem.GetBelief("NPC-A", "dean.election")!.BelievedValue,
                "Objective world truth must remain separate from NPC subjective belief");

            // Propagate via plausible social channel with confidence attenuation
            Assert(mem.ShareBelief("NPC-A", "NPC-B", "dean.election", 130, trustFactor: 0.8), "ShareBelief should succeed");
            var bBelief = mem.GetBelief("NPC-B", "dean.election");
            Assert(bBelief is not null && bBelief.BelievedValue == "Prof. Safiya Lorne won" && bBelief.Confidence < 0.70,
                "Listener should inherit speaker's belief with attenuated confidence");
            Assert(mem.GetMemories("NPC-B", MemoryScope.SocialKnowledge).Count == 1, "SocialKnowledge memory should be recorded");

            // Directed asymmetric social graph
            var net = new SocialNetworkEngine();
            net.UpsertEdge("A", "B", "friend", trust: 80, affection: 75);
            net.UpsertEdge("B", "A", "acquaintance", trust: 35, affection: 30);
            net.UpsertEdge("A", "C", "colleague", trust: 60, affection: 50);
            net.UpsertEdge("B", "C", "colleague", trust: 65, affection: 55);
            Assert(net.GetEdge("A", "B")!.Trust == 80 && net.GetEdge("B", "A")!.Trust == 35, "Graph must preserve directed asymmetry");
            Assert(net.MutualConnections("A", "B").SequenceEqual(new[] { "C" }), "Mutual connections should return C");
        });

        RunTest("Stage 5 Interconnection: Emergent Dawn hiring, music release royalties, graduation, wealth-aware job loss, & MAI offline briefing", () =>
        {
            var tempDb = Path.Combine(Path.GetTempPath(), $"miraverse_stage5_{Guid.NewGuid():N}.db");
            try
            {
                long anchorMs = 1_700_000_000_000L;
                var anchor = new RealtimeAnchor(anchorMs, RealtimeAnchor.DefaultInitialMinutes);
                var engine = new PopulationEngine(tempDb, seed: 99, runName: "Stage 5 Interconnected", stepMinutes: 30, initialMinutes: 480, realtimeAnchor: anchor);

                var researcher = new Citizen("CIT-RES", "Dr. Safiya", new Random(1), homeRealm: "Orynvell", initialBalance: 400.0);
                var wealthy = new Citizen("CIT-RICH", "Lady Aurelia", new Random(2), homeRealm: "Orynvell", initialBalance: 5000.0);
                var artist = new Citizen("CIT-ART", "Lyra Sol", new Random(3), homeRealm: "Lumia", initialBalance: 300.0);
                engine.RegisterCitizen(researcher);
                engine.RegisterCitizen(wealthy);
                engine.RegisterCitizen(artist);
                engine.AddRelationship("CIT-RES", "CIT-RICH", "friend", 70, 65);

                // 1. Canonical geography preserved: Dawn is dry land in Dawnson, Regent Hall is at Angel Bay
                Assert(engine.Institutions.Get("dawn")!.CampusLocation.Settlement == "Dawnson", "Dawn must be in Dawnson");
                Assert(engine.Institutions.Get("dawn")!.CampusLocation.District.Contains("Dry Land"), "Dawn must remain dry land");
                Assert(engine.Institutions.Get("regent")!.CampusLocation.Settlement == "Angel Bay", "Regent Hall must be at Angel Bay");

                // 2. Graduation grants qualification and boosts social relationships
                var gradConseq = engine.Narrative.ProcessGraduation(engine, "CIT-RES", "dawn", "Doctorate in Aether Ecology");
                Assert(engine.Institutions.HasQualification("CIT-RES", "Doctorate in Aether Ecology"), "Graduation must grant credential");
                Assert(gradConseq.Count == 2, "Graduation should record education + social celebration consequences");

                // 3. Emergent hiring at Dawn University relocates researcher, launches project, schedules PlayerInvitation
                var proj = engine.Institutions.HireAndLaunchProject(
                    engine, "dawn", "CIT-RES", "Lead Researcher", 140.0, "Aether Ecology Field Study", invitePlayerAsAssistant: true);
                Assert(engine.Locations.GetPresence("CIT-RES")!.CurrentLocation.LocationId == "campus:dawn", "Researcher must relocate to Dawn campus");

                // 4. Music release credits royalties idempotently and logs entertainment event
                var rel = engine.Institutions.PublishMusicRelease(engine, "CIT-ART", "Starlight Echo", initialRoyaltyCredits: 225.0);
                Assert(Math.Abs(artist.Balance - 525.0) < 0.001, $"Artist balance should include 225 royalty (got {artist.Balance})");

                // 5. Wealth-aware job loss: wealthy citizen experiences NO financial hardship; modest citizen DOES
                engine.AssignCareer("CIT-RICH", "Board Envoy", "Royal Council", 200.0);
                var richLoss = engine.Narrative.ProcessJobLoss(engine, "CIT-RICH", "sabbatical");
                Assert(!richLoss[0].IsFinancialHardship, "Wealthy citizen must not suffer financial hardship on job loss");
                var modestLoss = engine.Narrative.ProcessJobLoss(engine, "CIT-ART", "tour concluded");
                Assert(modestLoss[0].IsFinancialHardship, "Modest-balance citizen should enter job search under financial pressure");

                // 6. Magical disturbance propagates public reporting to realm citizens
                var dist = engine.Narrative.ProcessMagicalDisturbance(engine, "Orynvell", "Aureline", "Minor Veil resonance spike");
                Assert(dist.Count == 2 && engine.Memory.GetMemories("CIT-RES", MemoryScope.PublicInformation).Count == 1,
                    "Magical disturbance must notify citizens in affected realm");

                // 7. Offline catch-up processes queued PlayerInvitation and blocks ProtectedPlayerDecision + synthesizes MAI briefing
                engine.Coordinator.Scheduler.Schedule(new ScheduledWorldEvent("prot-enroll", 510, "player.university_enrollment", EventProtectionClass.ProtectedPlayerDecision));
                var batch = engine.Coordinator.AdvanceOfflineCatchupBatch(anchorMs + (90L * RealtimeAnchor.MinuteMs));
                Assert(batch is not null, "Offline catch-up should run");
                var briefing = NarrativeEngine.BuildOfflineBriefing(480, batch!);
                Assert(briefing.PlayerInvitationsCount == 1, "Dawn assistant invitation should appear in MAI briefing");
                Assert(briefing.DeferredProtectedDecisionsCount == 1, "Protected enrollment decision must be held for player approval");
            }
            finally
            {
                Microsoft.Data.Sqlite.SqliteConnection.ClearAllPools();
                if (File.Exists(tempDb)) File.Delete(tempDb);
            }
        });

        RunTest("Unified DB Integration: idempotent initialization, run preservation, profiles, unresolved species & no invented housing", () =>
        {
            var repoRoot = Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "..", "..", "..", "..", ".."));
            var sourceDb = Path.Combine(repoRoot, "miraverse.db");
            Assert(File.Exists(sourceDb), $"Expected canonical database at {sourceDb}");

            var isolatedDb = Path.Combine(Path.GetTempPath(), $"miraverse_unified_init_{Guid.NewGuid():N}.db");
            File.Copy(sourceDb, isolatedDb, overwrite: true);
            try
            {
                using var svc = new NativeLivingWorldService(isolatedDb, startRealtimeWorker: false);
                var rep1 = svc.LastInitializationReport;
                Assert(rep1 is not null && rep1.IntegrityOk && rep1.ForeignKeyViolations == 0, "Integrity and FK checks must pass.");
                Assert(rep1!.ActiveRunId == "8d8f19e4-2dde-48ee-aa80-677138e4d9c3", $"Expected existing live run preserved, got {rep1.ActiveRunId}");
                Assert(rep1.CharactersCount == 203 && rep1.GeneratedCitizensCount == 141 && rep1.CombinedIdentitiesCount == 344,
                    $"Unexpected identity counts: chars={rep1.CharactersCount}, gen={rep1.GeneratedCitizensCount}");
                Assert(rep1.LivingCitizensLoaded == 343, $"Expected 343 living citizens (202 person + 141 generated), got {rep1.LivingCitizensLoaded}");

                // Repeat initialization must be strictly idempotent (zero duplicate citizens/events/migrations)
                var rep2 = UnifiedWorldInitializer.Initialize(isolatedDb, svc);
                Assert(rep2.ReconciledProfileCategories == 0 && rep2.ReconciledEntertainmentOrgs == 0, "Repeated reconciliation must be a no-op.");
                Assert(rep2.LivingCitizensLoaded == 343, $"Repeated init must not duplicate citizens (got {rep2.LivingCitizensLoaded}).");

                var engine = svc.GetOrLoadEngine(rep1.ActiveRunId!);
                Assert(engine.Citizens.Select(c => c.CharacterId).Distinct().Count() == engine.Citizens.Count,
                    "Every eligible character must participate exactly once.");

                // Entertainment citizen loaded with age, unresolved species preserved, and NO invented residential address
                var aissatou = engine.RequireCitizen("char-ent-a-ssatou-sarr");
                Assert(aissatou.Age == 33, $"Expected Aïssatou Sarr age 33, got {aissatou.Age}");
                Assert(aissatou.SpeciesUnresolved, "New entertainment citizen without resolved species must remain SpeciesUnresolved=true.");
                Assert(aissatou.ProvisionalRealmPlacement && !aissatou.HasEstablishedHousing,
                    "Canonical citizen missing HomeRealm/housing must use provisional placement and NOT receive an invented residential address.");
                var loc = engine.Locations.GetPresence(aissatou.CharacterId);
                Assert(loc is not null && loc.CurrentLocation.District != "Residential",
                    "Citizen without established housing must not be assigned a Residential location.");

                // Anonymous artist privacy boundary preserved
                var novaya = engine.Citizens.FirstOrDefault(c => c.StageName == "NØVAYA");
                Assert(novaya is not null && novaya.PrivacyBoundary == "anonymous" && novaya.PublicDisplayName == "NØVAYA",
                    "Anonymous artist privacy boundary must be preserved.");

                // Institutional entities resolve properly
                Assert(engine.Institutions.Get("dawn")!.CampusLocation.District.Contains("Dry Land"), "Dawn must stay dry land.");
                Assert(engine.Institutions.Get("regent")!.CampusLocation.Settlement == "Angel Bay", "Regent Hall must stay at Angel Bay.");
                Assert(engine.Institutions.Get("cyberium")!.Name == "Cyberium Academy", "Cyberium Academy canonical name must resolve.");
                Assert(engine.Institutions.Get("dgaos") is not null && engine.Institutions.Get("armed-forces") is not null
                    && engine.Institutions.Get("royal-guards") is not null && engine.Institutions.Get("joint-defense") is not null,
                    "DGAOS, Armed Forces Command, Royal Guards, and Joint Defense Command must all resolve as distinct entities.");
            }
            finally
            {
                Microsoft.Data.Sqlite.SqliteConnection.ClearAllPools();
                if (File.Exists(isolatedDb)) File.Delete(isolatedDb);
            }
        });

        Console.WriteLine($"All {_passed} Stage 2, 3, 4 & 5 tests passed!");
        return 0;
    }

    private sealed class FailingAiAdvisor : ISelectiveAiAdvisor
    {
        public string? SuggestActivity(Citizen citizen, IReadOnlyList<DecisionOption> eligibleOptions, WorldDateInfo date)
            => throw new TimeoutException("Simulated AI provider outage");
    }

    private sealed class StubAiAdvisor : ISelectiveAiAdvisor
    {
        private readonly string _suggestion;
        public StubAiAdvisor(string suggestion) => _suggestion = suggestion;
        public string? SuggestActivity(Citizen citizen, IReadOnlyList<DecisionOption> eligibleOptions, WorldDateInfo date)
            => _suggestion;
    }
}
