using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.Json;
using Microsoft.Data.Sqlite;

namespace MiraverseOSx.LivingWorld.Dga;

public sealed record AgencySourceRecord(string Id, string Kind, string Title, string Content, string Source, int MinClearance);
public sealed record AgencyWorkLink(string AssignmentId, string SourceId, string SourceKind, string CaseId, string CitizenKey, bool Autonomous, long DueMinute);
public sealed record AgencyPersonnelCandidate(string CitizenKey,string Name,string HomeRealm,string Division,string Subunit,string Title,string Specialty,string Source);

public sealed partial class DgaInstitutionalService
{
    private void EnsureWorkSchema()
    {
        using var db=Open(); using var cmd=db.CreateCommand();
        cmd.CommandText="""
            CREATE TABLE IF NOT EXISTS DgaWorkLinks (
                AssignmentId TEXT PRIMARY KEY, SourceId TEXT NOT NULL, SourceKind TEXT NOT NULL,
                CaseId TEXT NOT NULL, CitizenKey TEXT NOT NULL, Autonomous INTEGER NOT NULL, DueMinute INTEGER NOT NULL,
                UNIQUE(SourceId,SourceKind,CitizenKey));
            """;
        cmd.ExecuteNonQuery();
    }

    public List<AgencySourceRecord> ReadAgencyLibrary(int clearance)
    {
        var result=new List<AgencySourceRecord>();
        var path=_livingWorld?.DatabasePath ?? Path.Combine(Path.GetDirectoryName(new SqliteConnectionStringBuilder(_connectionString).DataSource)!,"miraverse.db");
        if(!File.Exists(path))return result;
        using var db=new SqliteConnection(new SqliteConnectionStringBuilder {DataSource=path,Mode=SqliteOpenMode.ReadOnly}.ToString()); db.Open();
        bool Exists(string table) {using var q=db.CreateCommand();q.CommandText="SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name=$t";q.Parameters.AddWithValue("$t",table);return Convert.ToInt32(q.ExecuteScalar())>0;}
        if(Exists("Documents"))
        {
            using var cmd=db.CreateCommand(); cmd.CommandText="""
                SELECT id,COALESCE(title,name),COALESCE(content,''),COALESCE(author,''),COALESCE(is_encrypted,0),COALESCE(is_prism_flagged,0),COALESCE(folder,'')
                FROM Documents WHERE lower(COALESCE(title,'')||' '||COALESCE(content,'')||' '||COALESCE(faction_origin,'')) LIKE '%dga%'
                ORDER BY id
                """;
            using var r=cmd.ExecuteReader(); while(r.Read())
            {
                // Development archives and encrypted/PRISM documents stay restricted.
                var required=r.GetInt64(4)!=0||r.GetInt64(5)!=0||r.GetString(6).Contains("Development",StringComparison.OrdinalIgnoreCase)?5:2;
                if(clearance>=required)result.Add(new(r.GetString(0),"document",r.GetString(1),r.GetString(2),r.GetString(3),required));
            }
        }
        if(Exists("Missions"))
        {
            using var cmd=db.CreateCommand(); cmd.CommandText="""
                SELECT id,title,COALESCE(description,''),COALESCE(objectives,''),COALESCE(faction_id,'') FROM Missions
                WHERE lower(title||' '||COALESCE(description,'')||' '||COALESCE(faction_id,'')) LIKE '%dga%' ORDER BY id
                """;
            using var r=cmd.ExecuteReader(); while(r.Read())
            {
                var text=r.GetString(1)+" "+r.GetString(2);
                var required=text.Contains("Blackout",StringComparison.OrdinalIgnoreCase)?5:2;
                if(clearance>=required)result.Add(new(r.GetString(0),"mission",r.GetString(1),r.GetString(2)+"\nObjectives: "+r.GetString(3),"Missions / "+r.GetString(4),required));
            }
        }
        return result;
    }

    public List<AgencyWorkLink> GetWorkLinks()
    {
        using var db=Open(); using var cmd=db.CreateCommand();cmd.CommandText="SELECT * FROM DgaWorkLinks ORDER BY AssignmentId";
        using var r=cmd.ExecuteReader(); var result=new List<AgencyWorkLink>();
        while(r.Read())result.Add(new(r.GetString(0),r.GetString(1),r.GetString(2),r.GetString(3),r.GetString(4),r.GetInt64(5)!=0,r.GetInt64(6)));
        return result;
    }

    public void LinkDutyCase(string assignmentId,string caseId,ActingAuthorization actor)
    {
        if(string.IsNullOrWhiteSpace(caseId)||caseId.Length>160)throw new ArgumentException("A valid case reference is required.");
        using var db=Open();
        var order=LoadAssignmentById(db,assignmentId)??throw new ArgumentException("Duty order not found.");
        if(order.MinClearance>actor.ClearanceLevel||order.CitizenKey!=actor.CitizenKey&&!actor.IsAdmin&&actor.ClearanceLevel<4)throw new UnauthorizedAccessException("This duty order cannot be linked at your authority.");
        using var cmd=db.CreateCommand();cmd.CommandText="""
            INSERT INTO DgaWorkLinks VALUES($a,$a,'duty',$case,$citizen,0,0)
            ON CONFLICT(AssignmentId) DO UPDATE SET CaseId=excluded.CaseId
            """;
        cmd.Parameters.AddWithValue("$a",assignmentId);cmd.Parameters.AddWithValue("$case",caseId.Trim());cmd.Parameters.AddWithValue("$citizen",order.CitizenKey);cmd.ExecuteNonQuery();
    }

    private PopulationEngine? LiveEngine() => _livingWorld is null ? null : _livingWorld.GetOrLoadEngine(_livingWorld.EnsureLiveWorld());

    private List<AgencySourceRecord> ProfessionalSources(int clearance)
    {
        var sources=ReadAgencyLibrary(clearance);
        var day=(LiveEngine()?.Coordinator.Clock.ElapsedMinutes??0)/1440;
        sources.AddRange(DgaInstitutionalCatalog.DgaSubunits.Where(s=>s.MinClearance<=clearance).Select(s=>
            new AgencySourceRecord($"{s.Code}/day-{day}","mandate",$"{s.Code} — {s.Name}",s.Mandate+" Record the operational plan, supporting sources, coordination needs and handover actions.",s.ParentDivision+" / established mandate",s.MinClearance)));
        sources.AddRange(DgaInstitutionalCatalog.ArmedForcesBranches.Where(b=>!b.IsProposed&&clearance>=2).Select(b=>
            new AgencySourceRecord($"{b.Code}/day-{day}","branch",b.Name+" — service readiness review",b.Description+"\nOccupational areas: "+string.Join("; ",b.CoreOccupations)+"\nReview qualifications, personnel welfare and coordination requirements. Arcane qualifications remain optional.","Armed Forces / "+b.Domain,2)));
        sources.AddRange(DgaInstitutionalCatalog.FederatedRoyalGuards.Select(g=>
            new AgencySourceRecord($"{g.RealmCode}/day-{day}","liaison",g.GuardName+" — liaison review",g.LiaisonPosture+"\nRealm-retained duties: "+string.Join("; ",g.RealmRetainedDuties)+"\nVoluntary coordination standards: "+string.Join("; ",g.SharedCoordinationStandards),g.RealmName+" / sovereign Royal Guard",2)).Where(s=>s.MinClearance<=clearance));
        sources.AddRange(GetDirectives().Where(d=>d.Status=="ratified"&&clearance>=3).Select(d=>
            new AgencySourceRecord(d.Id,"directive",d.Title,d.ImpactSummary+"\n"+d.Notes+"\nPrepare an implementation review; policy text alone does not certify a budget or readiness change.",d.Ministry,3)));
        return sources;
    }

    public List<AgencyPersonnelCandidate> ReadPersonnelCandidates()
    {
        var path=_livingWorld?.DatabasePath ?? Path.Combine(Path.GetDirectoryName(new SqliteConnectionStringBuilder(_connectionString).DataSource)!,"miraverse.db");
        var result=new List<AgencyPersonnelCandidate>();if(!File.Exists(path))return result;
        using var db=new SqliteConnection(new SqliteConnectionStringBuilder{DataSource=path,Mode=SqliteOpenMode.ReadOnly}.ToString());db.Open();
        using var exists=db.CreateCommand();exists.CommandText="SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name IN ('Characters','CharacterProfiles')";
        if(Convert.ToInt32(exists.ExecuteScalar())!=2)return result;
        var retired=new HashSet<string>();
        using(var check=db.CreateCommand())
        {
            check.CommandText="SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='RetiredCharacters'";
            if(Convert.ToInt32(check.ExecuteScalar())>0){using var q=db.CreateCommand();q.CommandText="SELECT CharacterId FROM RetiredCharacters";using var rows=q.ExecuteReader();while(rows.Read())retired.Add(rows.GetString(0));}
        }
        using var cmd=db.CreateCommand();cmd.CommandText="""
            SELECT c.CharacterId,c.Name,COALESCE(c.HomeRealm,'Orynvell'),p.DataJson,p.RecordKey FROM Characters c
            JOIN CharacterProfiles p ON p.CharacterId=c.CharacterId
            WHERE p.Collection='INSTITUTIONAL_REGISTRY' AND (lower(p.DataJson) LIKE '%dga%' OR lower(COALESCE(c.NotesJson,'')) LIKE '%dga%')
            AND lower(COALESCE(c.Status,'')) NOT IN ('retired','archived','deceased') ORDER BY c.CharacterId
            """;
        using var r=cmd.ExecuteReader();while(r.Read())
        {
            if(retired.Contains(r.GetString(0)))continue;
            using var doc=JsonDocument.Parse(r.GetString(3));var root=doc.RootElement;
            var division=GetStr(root,"division");var specialty=GetStr(root,"specialty");
            if(!division.Contains("Eyes",StringComparison.OrdinalIgnoreCase)&&!division.Contains("Shield",StringComparison.OrdinalIgnoreCase))continue;
            var sub=DgaInstitutionalCatalog.DgaSubunits.FirstOrDefault(s=>specialty.Contains(s.Code,StringComparison.OrdinalIgnoreCase));
            if(sub is null||sub.IsRestricted)continue;
            result.Add(new(r.GetString(0),r.GetString(1),r.GetString(2),sub.ParentDivision,sub.Code,GetStr(root,"title"),specialty,"INSTITUTIONAL_REGISTRY / "+r.GetString(4)));
        }
        return result;
    }

    public CitizenServiceRecord RegisterCanonicalPersonnel(string citizenKey,ActingAuthorization actor)
    {
        if(!actor.IsAdmin&&actor.ClearanceLevel<4)throw new UnauthorizedAccessException("Command clearance is required to register personnel.");
        var candidate=ReadPersonnelCandidates().FirstOrDefault(c=>c.CitizenKey==citizenKey)??throw new ArgumentException("No current canonical agency profile exists for this citizen.");
        var existing=GetPersonnel(5,true,citizenKey).FirstOrDefault();if(existing is not null)return existing;
        var sub=DgaInstitutionalCatalog.DgaSubunits.Single(s=>s.Code==candidate.Subunit);
        return UpsertPersonnel(new CitizenServiceRecord{CitizenKey=candidate.CitizenKey,DisplayName=candidate.Name,HomeRealm=candidate.HomeRealm,Division=candidate.Division,Subunit=candidate.Subunit,Rank=candidate.Title,OccupationalField=candidate.Specialty,ClearanceLevel=sub.MinClearance,
            Qualifications=new(){"Canonical service source: "+candidate.Source}});
    }

    public object GetWorkSnapshot(ActingAuthorization actor)
    {
        var engine=LiveEngine();
        var orders=GetAssignments(actor.ClearanceLevel,actor.IsAdmin);
        var ids=orders.Select(a=>a.Id).ToHashSet();
        var people=GetPersonnel(actor.ClearanceLevel,actor.IsAdmin);
        var library=ProfessionalSources(actor.ClearanceLevel);
        var events=(engine?.Events.ToArray() ?? Array.Empty<WorldEventRecord>())
            .Where(e=>e.Kind is "weather" or "elemental" or "emergency" or "hazard" or "security")
            .TakeLast(30).Select(e=>new AgencySourceRecord(e.EventId,"world-event",e.Title,e.Description,"Living World / "+e.Kind,2)).ToArray();
        return new { authorization=actor, library, events, assignments=orders, links=GetWorkLinks().Where(l=>ids.Contains(l.AssignmentId)),
            candidates=actor.ClearanceLevel>=4?ReadPersonnelCandidates().Where(c=>!people.Any(p=>p.CitizenKey==c.CitizenKey)):Enumerable.Empty<AgencyPersonnelCandidate>(),
            personnel=people.Select(p=> {
                var citizen=engine?.LivingCitizens.FirstOrDefault(c=>c.CharacterId==p.CitizenKey||c.Maid==p.CitizenKey);
                return new {record=p,activity=citizen?.Activity,energy=citizen?.Energy,realm=citizen?.Realm??p.HomeRealm,
                    isLivingCitizen=citizen is not null, available=p.Status=="active"&&!orders.Any(a=>a.CitizenKey==p.CitizenKey&&a.Status=="in_progress")};
            }), worldMinute=engine?.Coordinator.Clock.ElapsedMinutes, runId=engine?.Coordinator.RunId,
            supervisor=actor.IsAdmin||actor.ClearanceLevel>=4 };
    }

    public DutyAssignmentRecord IssueSourceWork(string sourceId,string sourceKind,string assigneeKey,string caseId,bool autonomous,ActingAuthorization actor)
    {
        if(actor.ClearanceLevel<2)throw new UnauthorizedAccessException("Agency service clearance is required.");
        assigneeKey=string.IsNullOrWhiteSpace(assigneeKey)?actor.CitizenKey:assigneeKey;
        if(assigneeKey!=actor.CitizenKey&&!actor.IsAdmin&&actor.ClearanceLevel<4)throw new UnauthorizedAccessException("Only command may assign another citizen.");
        var person=GetPersonnel(actor.ClearanceLevel,actor.IsAdmin).FirstOrDefault(p=>p.CitizenKey==assigneeKey&&p.Status=="active")
            ??throw new ArgumentException("Choose active, authorized personnel with a service record.");
        var engine=LiveEngine();
        AgencySourceRecord? source;
        if(sourceKind=="world-event")
        {
            var e=engine?.Events.ToArray().FirstOrDefault(e=>e.EventId==sourceId&&e.Kind is "weather" or "elemental" or "emergency" or "hazard" or "security");
            source=e is null?null:new(sourceId,sourceKind,e.Title,e.Description,"Living World / "+e.Kind,2);
        }
        else source=ProfessionalSources(actor.ClearanceLevel).FirstOrDefault(r=>r.Id==sourceId&&r.Kind==sourceKind);
        if(source is null)throw new ArgumentException("The source is unavailable or restricted.");
        if(person.ClearanceLevel<source.MinClearance)throw new UnauthorizedAccessException("The assignee lacks source clearance.");
        if(autonomous&&(assigneeKey==actor.CitizenKey||engine?.LivingCitizens.Any(c=>c.CharacterId==assigneeKey||c.Maid==assigneeKey)!=true))
            throw new ArgumentException("Automatic work requires a linked Living World coworker, not the current operator.");
        using var db=Open();using var begin=db.CreateCommand();begin.CommandText="BEGIN IMMEDIATE";begin.ExecuteNonQuery();
        try
        {
            using var find=db.CreateCommand();find.CommandText="SELECT AssignmentId FROM DgaWorkLinks WHERE SourceId=$s AND SourceKind=$k AND CitizenKey=$c";
            find.Parameters.AddWithValue("$s",sourceId);find.Parameters.AddWithValue("$k",sourceKind);find.Parameters.AddWithValue("$c",assigneeKey);
            var prior=find.ExecuteScalar() as string;
            if(prior is not null){var existing=LoadAssignmentById(db,prior)!;using var end=db.CreateCommand();end.CommandText="COMMIT";end.ExecuteNonQuery();return existing;}
            if(autonomous&&GetAssignments(5,true).Any(a=>a.CitizenKey==assigneeKey&&a.Status=="in_progress"))throw new ArgumentException("This citizen already has an active duty order.");
            var now=DateTimeOffset.UtcNow.ToString("O");
            var order=new DutyAssignmentRecord {Id=$"duty-{Guid.NewGuid():N}",CitizenKey=assigneeKey,AssigneeName=person.DisplayName,Division=person.Division,Subunit=person.Subunit,
                Title=autonomous?$"Desk review: {source.Title}":source.Title,Category=sourceKind=="world-event"?"joint_emergency":sourceKind=="liaison"?"liaison":"inspection",Briefing=$"Source: {source.Kind}/{source.Id} ({source.Source})\n{source.Content}\nDocument observations and source references. Submit for independent review; do not infer unverified findings.",
                Status=autonomous?"in_progress":"briefed",MinClearance=source.MinClearance,CreatedAt=now,UpdatedAt=now};
            InsertOrReplaceAssignment(db,order);
            using var link=db.CreateCommand();link.CommandText="INSERT INTO DgaWorkLinks VALUES($a,$s,$k,$case,$c,$auto,$due)";
            link.Parameters.AddWithValue("$a",order.Id);link.Parameters.AddWithValue("$s",sourceId);link.Parameters.AddWithValue("$k",sourceKind);link.Parameters.AddWithValue("$case",caseId??"");link.Parameters.AddWithValue("$c",assigneeKey);link.Parameters.AddWithValue("$auto",autonomous?1:0);link.Parameters.AddWithValue("$due",(engine?.Coordinator.Clock.ElapsedMinutes??0)+60);link.ExecuteNonQuery();
            using var commit=db.CreateCommand();commit.CommandText="COMMIT";commit.ExecuteNonQuery();
            return order;
        }
        catch {using var rollback=db.CreateCommand();rollback.CommandText="ROLLBACK";rollback.ExecuteNonQuery();throw;}
    }

    internal void ProcessInstitutionalWork(PopulationEngine engine)
    {
        var links=GetWorkLinks().Where(l=>l.Autonomous&&l.DueMinute<=engine.Coordinator.Clock.ElapsedMinutes);
        foreach(var link in links)
        {
            var person=GetPersonnel(5,true,link.CitizenKey).FirstOrDefault();
            var citizen=engine.LivingCitizens.FirstOrDefault(c=>c.CharacterId==link.CitizenKey||c.Maid==link.CitizenKey);
            if(person?.Status!="active"||citizen is null||citizen.Energy<30)continue;
            var order=GetAssignments(5,true,link.CitizenKey).FirstOrDefault(a=>a.Id==link.AssignmentId);
            if(order?.Status!="in_progress")continue;
            try {
                AdvanceAssignment(order.Id,"submit",$"Source review completed by {person.DisplayName}. Reference: {link.SourceKind}/{link.SourceId}. Current realm: {citizen.Realm}. Submitted for supervisor verification; no forensic conclusion or field inspection is certified by this desk review.");
                engine.AddEvent($"DGA report awaiting review: {order.Title}","institutional",$"{person.DisplayName} submitted {order.Id}; source {link.SourceId}. Personnel are available for reassignment.");
            } catch(ArgumentException) { /* A simultaneous operator transition won. */ }
        }
    }
}
