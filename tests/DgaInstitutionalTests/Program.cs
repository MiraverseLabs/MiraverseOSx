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

    // Invalid transitions and retry safety must be enforced in the service, not only the UI.
    var meritBefore = service.GetPersonnel(5,true,"citizen_test_multi").Single().MeritPoints;
    service.AdvanceAssignment(order.Id,"approve",meritAwarded:100);
    Assert(service.GetPersonnel(5,true,"citizen_test_multi").Single().MeritPoints == meritBefore,"Repeated approval returns receipt without awarding merit twice");
    var transitionPerson=service.UpsertPersonnel(new CitizenServiceRecord{CitizenKey="citizen_transition_test",DisplayName="Transition Test Citizen",ClearanceLevel=3});
    var transitionAuth=service.ResolveActingAuthorization(transitionPerson.CitizenKey);
    var invalid = service.CreateAssignment(new DutyAssignmentRecord { CitizenKey=transitionPerson.CitizenKey, Title="Transition audit" });
    bool Rejected(Action action) { try {action();return false;} catch(ArgumentException){return true;} catch(UnauthorizedAccessException){return true;} }
    Assert(Rejected(()=>service.AdvanceAssignment(invalid.Id,"approve")),"Cannot approve an unsubmitted order");
    Assert(Rejected(()=>service.AdvanceAssignment(invalid.Id,"submit",reportText:"Premature")),"Cannot submit before starting");
    service.AdvanceAssignment(invalid.Id,"start");
    var queued=service.CreateAssignment(new DutyAssignmentRecord{CitizenKey=transitionPerson.CitizenKey,Title="Queued work"});
    Assert(Rejected(()=>service.AdvanceAssignment(queued.Id,"start")),"Assigned personnel cannot start overlapping duty orders");
    Assert(Rejected(()=>service.AdvanceAssignment(invalid.Id,"submit",reportText:" ")),"Empty reports are rejected");
    service.AdvanceAssignment(invalid.Id,"submit",reportText:"Sources reviewed; observation documented.");
    Assert(Rejected(()=>service.AdvanceAssignment(invalid.Id,"approve",actor:transitionAuth)),"Assignee cannot approve own report");
    Assert(Rejected(()=>service.AdvanceAssignment(invalid.Id,"request_revision")),"Revision requires supervisor notes");
    service.AdvanceAssignment(invalid.Id,"request_revision",supervisorNotes:"Include source references.");
    service.AdvanceAssignment(invalid.Id,"start");
    service.AdvanceAssignment(invalid.Id,"submit",reportText:"Source references included.");
    service.AdvanceAssignment(invalid.Id,"approve",supervisorNotes:"Verified.",actor:defaultAuth);
    Assert(service.GetAssignments(5,true).Single(a=>a.Id==invalid.Id).Status=="approved","Independent supervisor reviews revised report");
    Assert(Rejected(()=>service.CreateAssignment(new DutyAssignmentRecord {Id=invalid.Id,Title="Overwrite"})),"Existing duty IDs cannot overwrite issued orders");

    Assert(Rejected(()=>service.PatchPersonnel(transitionPerson.Id,"promote",JsonDocument.Parse("{}").RootElement,transitionAuth)),"Service members cannot promote themselves");
    service.PatchPersonnel(transitionPerson.Id,"grant_qualification",JsonDocument.Parse("{\"qualification\":\"Recorded test qualification\"}").RootElement);
    var qualificationMerit=service.GetPersonnel(5,true,transitionPerson.CitizenKey).Single().MeritPoints;
    service.PatchPersonnel(transitionPerson.Id,"grant_qualification",JsonDocument.Parse("{\"qualification\":\"Recorded test qualification\"}").RootElement);
    Assert(service.GetPersonnel(5,true,transitionPerson.CitizenKey).Single().MeritPoints==qualificationMerit,"Repeated qualification grants cannot duplicate merit");

    // A read-only canonical source library excludes unrelated and restricted documents.
    var catalogPath=Path.Combine(tempDir,"miraverse.db");
    using(var catalog=new Microsoft.Data.Sqlite.SqliteConnection($"Data Source={catalogPath}"))
    {
        catalog.Open();using var cmd=catalog.CreateCommand();cmd.CommandText="""
        CREATE TABLE Documents(id TEXT,name TEXT,title TEXT,content TEXT,author TEXT,is_encrypted INTEGER,is_prism_flagged INTEGER,folder TEXT,faction_origin TEXT);
        INSERT INTO Documents VALUES('doc-duty','Duty','DGA briefing','Recorded sources','Agency',0,0,'Records','DGA');
        INSERT INTO Documents VALUES('doc-secret','Secret','DGA sealed briefing','Sealed source','Agency',1,0,'Records','DGA');
        INSERT INTO Documents VALUES('doc-other','Other','Public recipe','Recipe','Citizen',0,0,'Home','');
        CREATE TABLE Missions(id TEXT,title TEXT,description TEXT,objectives TEXT,faction_id TEXT);
        INSERT INTO Missions VALUES('mission-duty','DGA relay review','Review recorded relay activity','Document source references','DGA');
        """;cmd.ExecuteNonQuery();
    }
    var library=service.ReadAgencyLibrary(3);
    Assert(library.Count==2 && library.All(d=>d.Id!="doc-secret"),"Library includes relevant missions and authorized documents only");
    Assert(service.ReadAgencyLibrary(5).Any(d=>d.Id=="doc-secret"),"Special access includes encrypted agency sources");
    var sourced=service.IssueSourceWork("mission-duty","mission",defaultAuth.CitizenKey,"CASE-SOURCE",false,defaultAuth);
    var retried=service.IssueSourceWork("mission-duty","mission",defaultAuth.CitizenKey,"CASE-SOURCE",false,defaultAuth);
    Assert(sourced.Id==retried.Id && service.GetWorkLinks().Count==1,"Source intake retries retain one duty and stable case link");
    Assert(Rejected(()=>service.IssueSourceWork("doc-secret","document",psdAuth.CitizenKey,"",false,defaultAuth)),"Restricted sources cannot be assigned below clearance");
    Assert(Rejected(()=>service.IssueSourceWork("mission-duty","mission",psdAuth.CitizenKey,"",true,psdAuth)),"Operator cannot assign themselves autonomous work");

    // Exercise the full native world -> coworker -> review -> merit loop on a database backup.
    var liveDir=Path.Combine(tempDir,"native-integration");Directory.CreateDirectory(liveDir);
    var copyPath=Path.Combine(liveDir,"miraverse.db");
    var canonicalPath=Path.Combine(Directory.GetCurrentDirectory(),"miraverse.db");
    using(var sourceDb=new Microsoft.Data.Sqlite.SqliteConnection($"Data Source={canonicalPath};Mode=ReadOnly"))
    using(var copyDb=new Microsoft.Data.Sqlite.SqliteConnection($"Data Source={copyPath}"))
    {sourceDb.Open();copyDb.Open();sourceDb.BackupDatabase(copyDb);}
    using(var native=new MiraverseOSx.LivingWorld.NativeLivingWorldService(copyPath))
    {
        var nativeService=new DgaInstitutionalService(liveDir,native);
        var engine=native.GetOrLoadEngine(native.EnsureLiveWorld());
        var candidate=nativeService.ReadPersonnelCandidates().FirstOrDefault(c=>engine.LivingCitizens.Any(p=>p.CharacterId==c.CitizenKey));
        Assert(candidate is not null,"Canonical agency candidate links to an existing living citizen");
        var actor=nativeService.ResolveActingAuthorization(null);
        var person=nativeService.RegisterCanonicalPersonnel(candidate!.CitizenKey,actor);
        Assert(nativeService.RegisterCanonicalPersonnel(candidate.CitizenKey,actor).Id==person.Id,"Canonical service registration is idempotent");
        var worldEvent=engine.AddEvent("Relay alert for integration verification","security","Review recorded relay source and coordination requirements.");
        var npcOrder=nativeService.IssueSourceWork(worldEvent.EventId,"world-event",person.CitizenKey,"CASE-NATIVE",true,actor);
        Assert(npcOrder.Status=="in_progress","World event assigns a source-linked coworker desk review");
        var snapshot=System.Text.Json.JsonSerializer.Serialize(nativeService.GetWorkSnapshot(actor));
        Assert(snapshot.Contains(worldEvent.EventId)&&snapshot.Contains(person.CitizenKey),"Agency snapshot exposes the linked native source and personnel");
        engine.Coordinator.AdvanceOfflineCatchupBatch(DateTimeOffset.UtcNow.AddHours(2).ToUnixTimeMilliseconds());
        nativeService.ProcessInstitutionalWork(engine);
        var submitted=nativeService.GetAssignments(5,true,person.CitizenKey).Single(a=>a.Id==npcOrder.Id);
        Assert(submitted.Status=="submitted"&&submitted.ReportText.Contains(worldEvent.EventId),"Coworker submits a source-grounded review on shared world time");
        Assert(submitted.MeritAwarded==0,"Automatic coworker review cannot award merit or certify results");
        var approved=nativeService.AdvanceAssignment(npcOrder.Id,"approve",supervisorNotes:"Source and handover verified.",actor:actor);
        var awarded=nativeService.GetPersonnel(5,true,person.CitizenKey).Single().MeritPoints;
        nativeService.AdvanceAssignment(npcOrder.Id,"approve",actor:actor);
        Assert(nativeService.GetPersonnel(5,true,person.CitizenKey).Single().MeritPoints==awarded,"Approval retries preserve the native merit receipt");
        Assert(engine.Events.Count(e=>e.Title=="Duty Completed: "+npcOrder.Title)==1,"Approved work produces one Living World completion event");
        Assert(new DgaInstitutionalService(liveDir).GetWorkLinks().Any(l=>l.AssignmentId==npcOrder.Id&&l.CaseId=="CASE-NATIVE"),"Native source/citizen/case links survive service restart");
    }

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
