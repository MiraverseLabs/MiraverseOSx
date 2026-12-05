using System;
using System.IO;
using System.Linq;
using System.Text.Json;
using MiraverseOSx.LivingWorld.Dga;

var tempDir = Path.Combine(Path.GetTempPath(), $"dga-inst-test-{Guid.NewGuid():N}");
Directory.CreateDirectory(tempDir);

int passed = 0;
void Assert(bool condition, string name)
{
    if (!condition)
    {
        Console.Error.WriteLine($"[FAIL] {name}");
        Environment.Exit(1);
    }
    Console.WriteLine($"[PASS] {name}");
    passed++;
}

try
{
    var service = new DgaInstitutionalService(tempDir);

    // 1. Clearance gate: Level 3 must NOT see Blackout personnel or Blackout assignments
    var l3Personnel = service.GetPersonnel(clearanceLevel: 3, isAdmin: false);
    var l3Assignments = service.GetAssignments(clearanceLevel: 3, isAdmin: false);
    Assert(l3Personnel.All(p => !string.Equals(p.Division, "Blackout", StringComparison.OrdinalIgnoreCase)),
        "Clearance L3 cannot read Blackout personnel records");
    Assert(l3Assignments.All(a => !string.Equals(a.Division, "Blackout", StringComparison.OrdinalIgnoreCase) && a.MinClearance <= 3),
        "Clearance L3 cannot read Blackout or L5 duty assignments");

    // 2. Clearance L5 / Admin CAN see Blackout records
    var l5Personnel = service.GetPersonnel(clearanceLevel: 5, isAdmin: false);
    Assert(l5Personnel.Any(p => string.Equals(p.Division, "Blackout", StringComparison.OrdinalIgnoreCase)),
        "Clearance L5 can view authorized Blackout personnel");

    // 3. Multi-affiliation independence: enlist -> add knightly order + education -> transfer -> retire
    var enrolled = service.UpsertPersonnel(new CitizenServiceRecord
    {
        CitizenKey = "citizen_test_multi",
        DisplayName = "Capt. Elena Solis",
        HomeRealm = "Lumina",
        Division = "ArmedForces",
        Subunit = "Land",
        OccupationalField = "Infantry & Field Tactics",
        Rank = "Lieutenant",
        ClearanceLevel = 3,
        ArcaneIntegration = "None",
        EducationCredentials = new() { "Regent Hall: Valiant College of Chivalry — Chivalric Service" },
        KnightAffiliation = new KnightAffiliationRecord
        {
            OrderId = "order_silver_vow",
            OrderName = "Order of the Silver Vow",
            KnightlyRank = "Knight-Errant",
            IsActive = true
        }
    });
    Assert(enrolled.ArcaneIntegration == "None", "Nonmagical citizen can enlist/commission without arcane requirement");

    var transferred = service.PatchPersonnel(
        enrolled.Id,
        "transfer",
        JsonDocument.Parse("""{"division":"ArmedForces","subunit":"Cyber","occupationalField":"Network Defense Analyst"}""").RootElement);
    Assert(transferred.Subunit == "Cyber", "Transfer updates military branch/subunit");
    Assert(transferred.KnightAffiliation?.OrderName == "Order of the Silver Vow",
        "Transfer preserves independent knightly affiliation");
    Assert(transferred.EducationCredentials.Contains("Regent Hall: Valiant College of Chivalry — Chivalric Service"),
        "Transfer preserves Regent Hall education credentials");

    var retired = service.PatchPersonnel(enrolled.Id, "retire", JsonDocument.Parse("{}").RootElement);
    Assert(retired.Status == "retired", "Retirement updates military service status");
    Assert(retired.KnightAffiliation?.OrderName == "Order of the Silver Vow" && retired.KnightAffiliation.IsActive,
        "Retirement strictly preserves independent knightly standing");
    Assert(retired.EducationCredentials.Count == 1,
        "Retirement strictly preserves academic credentials");

    // 4. Duty assignment lifecycle (briefed -> in_progress -> submitted -> approved + merit)
    var order = service.CreateAssignment(new DutyAssignmentRecord
    {
        CitizenKey = "citizen_test_multi",
        AssigneeName = "Capt. Elena Solis",
        Division = "ArmedForces",
        Subunit = "Cyber",
        Title = "Signal Relay Integrity Inspection",
        Category = "inspection",
        Briefing = "Verify encrypted relay handoffs.",
        MinClearance = 2
    });
    Assert(order.Status == "briefed", "New duty assignment starts in briefed state");

    order = service.AdvanceAssignment(order.Id, "start");
    Assert(order.Status == "in_progress", "Duty assignment transitions to in_progress");

    order = service.AdvanceAssignment(order.Id, "submit", reportText: "All relays verified nominal.");
    Assert(order.Status == "submitted" && order.ReportText.Contains("nominal"), "Duty assignment submits report");

    order = service.AdvanceAssignment(order.Id, "approve", supervisorNotes: "Approved.", meritAwarded: 30);
    Assert(order.Status == "approved" && order.MeritAwarded == 30, "Duty assignment approves and awards merit");

    var refreshedCitizen = service.GetPersonnel(5, true, "citizen_test_multi").Single();
    Assert(refreshedCitizen.MeritPoints >= 30, "Approved duty assignment credits merit to citizen service record");

    // 5. Persisted government directives survive fresh service instance
    var dir = service.UpsertDirective(new GovernmentDirectiveRecord
    {
        Id = "dir-test-persist",
        Code = "DGA-TEST-01",
        Title = "Cross-Realm Medical Airlift Accord",
        Ministry = "Joint Defense Command",
        Category = "Defense Readiness",
        ImpactSummary = "Establishes rapid emergency evacuation corridors.",
        Status = "ratified",
        RatifiedBy = "Command Director"
    });
    Assert(dir.Status == "ratified", "Government directive ratified");

    var reloadedService = new DgaInstitutionalService(tempDir);
    var persisted = reloadedService.GetDirectives().FirstOrDefault(d => d.Id == "dir-test-persist");
    Assert(persisted is not null && persisted.Status == "ratified" && persisted.Title == "Cross-Realm Medical Airlift Accord",
        "Government directive persists across service reloads in SQLite");

    // 6. MAI authorized summary respects Blackout clearance boundary
    var (_, maiL2Assignments) = reloadedService.GetAuthorizedSummaryForMai("citizen_test_multi", clearanceLevel: 2, isAdmin: false);
    Assert(maiL2Assignments.All(a => a.Division != "Blackout"),
        "MAI summary strictly filters out Blackout assignments for L2 citizens");

    Console.WriteLine($"\nAll {passed} DGA institutional backend tests passed!");
}
finally
{
    try { Directory.Delete(tempDir, recursive: true); } catch { }
}
