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

    // 0. Canon lock: established DGA subunit names, mandates, and clearances
    var subunits = DgaInstitutionalCatalog.DgaSubunits;
    Assert(subunits.Length == 9, "Catalog exposes 8 subunits plus Blackout");
    Assert(subunits.Single(s => s.Code == "SOC").Name == "Strategic Operations Command", "SOC canon name");
    Assert(subunits.Single(s => s.Code == "SOC").Mandate == "Mission planning and cross-realm defense coordination.", "SOC canon mandate");
    Assert(subunits.Single(s => s.Code == "RRB").Name == "Rapid Response Bureau", "RRB canon name");
    Assert(subunits.Single(s => s.Code == "RRB").Mandate == "Mobile strike units for containment breaches and active hazards.", "RRB canon mandate");
    Assert(subunits.Single(s => s.Code == "PSD").Name == "Protective Security Detail", "PSD canon name");
    Assert(subunits.Single(s => s.Code == "PSD").Mandate == "VIP escort, convoy security, and institutional asset defense.", "PSD canon mandate");
    Assert(subunits.Single(s => s.Code == "ETG").Name == "Experimental Tactics Group", "ETG canon name");
    Assert(subunits.Single(s => s.Code == "ETG").Mandate == "Prototype tech integration and non-standard combat protocols.", "ETG canon mandate");
    Assert(subunits.Single(s => s.Code == "SIGINT").Name == "Signals Intelligence", "SIGINT canon name");
    Assert(subunits.Single(s => s.Code == "SIGINT").Mandate == "Terminal traffic decryption and anomaly monitoring.", "SIGINT canon mandate");
    Assert(subunits.Single(s => s.Code == "HUMINT").Name == "Human Intelligence / Cultural Intelligence (HUMINT / CIVINT)", "HUMINT canon name");
    Assert(subunits.Single(s => s.Code == "HUMINT").Mandate == "Deep-cover operatives and cultural sentiment surveillance.", "HUMINT canon mandate");
    Assert(subunits.Single(s => s.Code == "RGA").Name == "Research & Analysis", "RGA canon name");
    Assert(subunits.Single(s => s.Code == "RGA").Mandate == "Strategic threat modeling and cross-realm predictive analysis.", "RGA canon mandate");
    Assert(subunits.Single(s => s.Code == "CIIS").Name == "Counter Intelligence & Internal Security", "CIIS canon name");
    Assert(subunits.Single(s => s.Code == "CIIS").Mandate == "Treason suppression and institutional integrity enforcement.", "CIIS canon mandate");
    Assert(subunits.Single(s => s.Code == "SOC").ParentDivision == "Shield"
        && subunits.Single(s => s.Code == "RRB").ParentDivision == "Shield"
        && subunits.Single(s => s.Code == "PSD").ParentDivision == "Shield"
        && subunits.Single(s => s.Code == "ETG").ParentDivision == "Shield"
        && subunits.Single(s => s.Code == "SIGINT").ParentDivision == "Eyes"
        && subunits.Single(s => s.Code == "HUMINT").ParentDivision == "Eyes"
        && subunits.Single(s => s.Code == "RGA").ParentDivision == "Eyes"
        && subunits.Single(s => s.Code == "CIIS").ParentDivision == "Eyes",
        "Shield/Eyes parent divisions preserved");
    Assert(subunits.Single(s => s.Code == "SOC").MinClearance == 3
        && subunits.Single(s => s.Code == "RRB").MinClearance == 2
        && subunits.Single(s => s.Code == "PSD").MinClearance == 2
        && subunits.Single(s => s.Code == "ETG").MinClearance == 2
        && subunits.Single(s => s.Code == "SIGINT").MinClearance == 3
        && subunits.Single(s => s.Code == "HUMINT").MinClearance == 3
        && subunits.Single(s => s.Code == "RGA").MinClearance == 2
        && subunits.Single(s => s.Code == "CIIS").MinClearance == 4,
        "Subunit minimum clearances preserved");
    var blackout = subunits.Single(s => s.Code == "Blackout");
    Assert(blackout.IsRestricted && !blackout.IsWorkingName, "Blackout remains restricted and non-working-name");

    // 0b. Authorization is derived from the stored service record, not request parameters
    var defaultAuth = service.ResolveActingAuthorization(null);
    Assert(defaultAuth.CitizenKey == DgaInstitutionalService.DefaultActingCitizenKey,
        "Default acting citizen is the server-side liaison record");
    Assert(defaultAuth.ClearanceLevel == 4 && !defaultAuth.IsAdmin,
        "Default liaison authorization comes from its record (L4, non-admin)");
    var blackoutAuth = service.ResolveActingAuthorization("citizen_blackout_lead");
    Assert(blackoutAuth.ClearanceLevel == 5 && blackoutAuth.IsAdmin,
        "Active L5 citizen resolves to admin from record");
    var psdAuth = service.ResolveActingAuthorization("citizen_shield_psd");
    Assert(psdAuth.ClearanceLevel == 3 && !psdAuth.IsAdmin,
        "Shield PSD citizen resolves to its own L3 record");
    var unknownAuth = service.ResolveActingAuthorization("citizen_does_not_exist");
    Assert(unknownAuth.CitizenKey == "citizen_does_not_exist" && unknownAuth.ClearanceLevel == 1 && !unknownAuth.IsAdmin,
        "Unknown citizen gets least-privilege L1 and never inherits another record");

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
