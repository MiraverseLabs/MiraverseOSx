using System;
using System.Collections.Generic;

namespace MiraverseOSx.LivingWorld.Dga;

public sealed class KnightAffiliationRecord
{
    public string OrderId { get; set; } = string.Empty;
    public string OrderName { get; set; } = string.Empty;
    public string KnightlyRank { get; set; } = "Knight-Errant";
    public bool IsActive { get; set; } = true;
    public string VowsNote { get; set; } = string.Empty;
    public string ConferredAt { get; set; } = string.Empty;
}

public sealed class ServiceHistoryEntry
{
    public string Timestamp { get; set; } = string.Empty;
    public string EventType { get; set; } = string.Empty;
    public string Summary { get; set; } = string.Empty;
}

public sealed class CitizenServiceRecord
{
    public string Id { get; set; } = string.Empty;
    public string CitizenKey { get; set; } = string.Empty;
    public string DisplayName { get; set; } = string.Empty;
    public string HomeRealm { get; set; } = "Orynvell";
    public string EmployerOrgId { get; set; } = "org_dga";
    public string Division { get; set; } = "ArmedForces";
    public string Subunit { get; set; } = "Land";
    public string OccupationalField { get; set; } = "General Operations";
    public string Rank { get; set; } = "Recruit";
    public int ClearanceLevel { get; set; } = 1;
    public string ArcaneIntegration { get; set; } = "None";
    public List<string> Qualifications { get; set; } = new();
    public KnightAffiliationRecord? KnightAffiliation { get; set; }
    public List<string> EducationCredentials { get; set; } = new();
    public string Status { get; set; } = "active";
    public int MeritPoints { get; set; } = 0;
    public List<ServiceHistoryEntry> ServiceHistory { get; set; } = new();
    public string UpdatedAt { get; set; } = string.Empty;
}

public sealed class DutyAssignmentRecord
{
    public string Id { get; set; } = string.Empty;
    public string CitizenKey { get; set; } = string.Empty;
    public string AssigneeName { get; set; } = string.Empty;
    public string Division { get; set; } = "ArmedForces";
    public string Subunit { get; set; } = "Land";
    public string Title { get; set; } = string.Empty;
    public string Category { get; set; } = "routine";
    public string Briefing { get; set; } = string.Empty;
    public string Status { get; set; } = "briefed";
    public int MinClearance { get; set; } = 1;
    public string ReportText { get; set; } = string.Empty;
    public string SupervisorNotes { get; set; } = string.Empty;
    public int MeritAwarded { get; set; } = 0;
    public string CreatedAt { get; set; } = string.Empty;
    public string UpdatedAt { get; set; } = string.Empty;
}

public sealed class GovernmentDirectiveRecord
{
    public string Id { get; set; } = string.Empty;
    public string Code { get; set; } = string.Empty;
    public string Title { get; set; } = string.Empty;
    public string Ministry { get; set; } = "Department of Global Affairs";
    public string Category { get; set; } = "Policy";
    public string ImpactSummary { get; set; } = string.Empty;
    public long BudgetCost { get; set; } = 0;
    public string Status { get; set; } = "proposed";
    public string RatifiedBy { get; set; } = string.Empty;
    public string Notes { get; set; } = string.Empty;
    public string CreatedAt { get; set; } = string.Empty;
    public string UpdatedAt { get; set; } = string.Empty;
}

public sealed record SubunitCatalogEntry(
    string Code,
    string Name,
    string ParentDivision,
    string Mandate,
    int MinClearance,
    bool IsWorkingName = false,
    bool IsRestricted = false
);

public sealed record ArmedForcesBranchEntry(
    string Code,
    string Name,
    string Domain,
    string Description,
    string[] CoreOccupations,
    string[] OptionalArcaneRoles,
    bool IsProposed = false
);

public sealed record RealmGuardDirectoryEntry(
    string RealmCode,
    string RealmName,
    string GuardName,
    string LiaisonPosture,
    string[] RealmRetainedDuties,
    string[] SharedCoordinationStandards
);

public sealed record KnightOrderDirectoryEntry(
    string OrderId,
    string Name,
    string Tradition,
    string PublicMandate,
    string RegentHallPathway,
    bool IsWorkingName = false
);

public static class DgaInstitutionalCatalog
{
    // Working names kept centralized so future canon naming changes require zero schema migrations.
    public const string JointDefenseCommandLabel = "Joint Defense Command";
    public const string RoyalGuardCouncilLabel = "Royal Guard Council";
    public const string ChivalricCouncilLabel = "Council of Chivalric Orders";

    public static readonly string[] EnlistedRanks =
    {
        "Recruit",
        "Specialist",
        "Corporal",
        "Sergeant",
        "Staff Sergeant",
        "Master Sergeant"
    };

    public static readonly string[] OfficerRanks =
    {
        "Officer Cadet",
        "Ensign / Second Lieutenant",
        "Lieutenant",
        "Captain",
        "Major",
        "Lieutenant Colonel",
        "Colonel",
        "Brigadier"
    };

    public static readonly SubunitCatalogEntry[] DgaSubunits =
    {
        new("SOC", "Special Operations & Crisis Containment", "Shield", "Tactical response, high-risk containment, and emergency deployments across realms.", 3),
        new("RRB", "Rapid Response Brigade", "Shield", "Immediate civic defense, disaster stabilization, and perimeter security.", 2),
        new("PSD", "Protective Services Division", "Shield", "Diplomatic protection, summit security, and cooperative liaison with Realm Royal Guards.", 2),
        new("ETG", "Emergency & Tactical Logistics Group", "Shield", "Transport, medical evacuation, field engineering, and surge supply chains.", 2),
        new("SIGINT", "Signals & Aetheric Telemetry Intelligence", "Eyes", "Communications intercept, cryptographic analysis, and network anomaly tracking.", 3),
        new("HUMINT", "Human & Civic Intelligence (HUMINT / CIVINT)", "Eyes", "Diplomatic field reporting, open-source civic synthesis, and counter-subversion.", 3),
        new("RGA", "Realm Geopolitical Analysis", "Eyes", "Cross-realm strategic forecasting, treaty compliance monitoring, and threat assessments.", 2),
        new("CIIS", "Counter-Intelligence & Internal Security", "Eyes", "Clearance vetting, anti-espionage, and institutional integrity audits.", 4),
        new("Blackout", "Blackout Team (Joint Shield + Eyes Special Unit)", "Blackout", "Five-agent joint special operations unit operating under strict compartmentalized authorization.", 5, IsWorkingName: false, IsRestricted: true)
    };

    public static readonly ArmedForcesBranchEntry[] ArmedForcesBranches =
    {
        new("Land", "Land Defense Corps", "Terrestrial & Urban", "Conventional ground forces, mechanized logistics, and regional stabilization units.",
            new[] { "Infantry & Field Tactics", "Armored & Transport Logistics", "Combat Engineering", "Field Medical Support" },
            new[] { "Barrier & Ward Engineer (Optional)", "Leyline Survey Specialist (Optional)" }),
        new("Naval", "Maritime & Littoral Fleet", "Sea & Coastal", "Blue-water patrol, port security, maritime rescue, and sea-lane protection.",
            new[] { "Surface Navigation", "Marine Engineering", "Maritime Search & Rescue", "Fleet Logistics" },
            new[] { "Storm-Calming Hydrologist (Optional)", "Aetheric Sonar Analyst (Optional)" }),
        new("Air", "Aerospace & Skyway Wing", "Airspace & Transit", "Airspace monitoring, rapid airlift, reconnaissance, and skyway traffic defense.",
            new[] { "Tactical Airlift Pilot", "Airspace Control & Radar", "Avionics Technician", "Aerial Reconnaissance" },
            new[] { "Wind-Current Navigator (Optional)", "Aether-Propulsion Specialist (Optional)" }),
        new("Cyber", "Cyber & Signals Defense Command", "Digital & Aether-Net", "Infrastructure resilience, network defense, electronic warfare, and secure telemetry.",
            new[] { "Network Defense Analyst", "Cryptographic Systems", "Incident Response", "Communications Engineering" },
            new[] { "Runic-Digital Bridge Architect (Optional)" }),
        new("Support", "Joint Logistics, Medical & Readiness Corps", "Cross-Service", "Quartermaster supply, military hospitals, training academies, and personnel administration.",
            new[] { "Quartermaster & Supply", "Military Clinician", "Drill & Readiness Instructor", "Military Legal & Admin" },
            new[] { "Restorative Resonance Medic (Optional)" }),
        new("RealmGuard", "Realm Guard Reserve Liaison", "Federated Reserve", "Inter-realm reserve coordination and joint disaster exercises without overriding realm sovereignty.",
            new[] { "Reserve Liaison Officer", "Civic Defense Coordinator", "Joint Exercise Planner" },
            new[] { "Regional Ward Liaison (Optional)" },
            IsProposed: true)
    };

    public static readonly RealmGuardDirectoryEntry[] FederatedRoyalGuards =
    {
        new("OR", "Orynvell", "Orynvell Sovereign Guard", "Host-Realm Liaison with Shield PSD",
            new[] { "Palace & Crown Protection", "Sovereign Ceremonial Protocol", "Realm Court Security" },
            new[] { "Shared Diplomatic Escort Comms", "Joint Summit Perimeter Protocols", "Mutual Emergency Evac Channels" }),
        new("FR", "Fross", "Fross Hearthguard", "Northern Accord Liaison",
            new[] { "Northwake Citadel & Glacial Keep Watch", "Winter Convoy Protection", "Southwake Assembly Security" },
            new[] { "Shared Diplomatic Escort Comms", "Cold-Weather Joint Rescue Standards", "Cross-Realm Threat Advisories" }),
        new("LU", "Lumia", "Lumia Radiant Guard", "Arcane & Civic Protocol Liaison",
            new[] { "Rhyna Sanctuary & Crown Detail", "Ceremonial Radiance Processions", "Realm Archive Protection" },
            new[] { "Shared Diplomatic Escort Comms", "Joint Summit Perimeter Protocols", "Aetheric Safety Interoperability" }),
        new("MA", "Marlowe", "Marlowe Tideguard", "Maritime Crown Liaison",
            new[] { "Marlowe Island City Harbor Defense", "Royal Vessel Escort", "Coastal Charter Enforcement" },
            new[] { "Shared Diplomatic Escort Comms", "Maritime Emergency Coordination", "Cross-Realm Threat Advisories" }),
        new("BR", "Brisland", "Brisland Wardens of the Crown", "Autumnal & Trade-Wind Sovereign Liaison",
            new[] { "Elodia Court Security", "Border Sanctuary Watch", "Sovereign Envoy Escort" },
            new[] { "Shared Diplomatic Escort Comms", "Joint Summit Perimeter Protocols", "Environmental Disaster Relay" }),
        new("KA", "Kaji", "Kaji Ironcrown Guard", "Volcanic & Forge Sovereign Liaison",
            new[] { "Balisya Keep Garrison", "Royal Forge & Vault Security", "Realm Envoy Detail" },
            new[] { "Shared Diplomatic Escort Comms", "Joint Summit Perimeter Protocols", "Mutual Emergency Evac Channels" }),
        new("NE", "Nephele", "Nephele Aegis Detail", "Nether Sovereign Liaison",
            new[] { "Serafin Citadel Protection", "Executive Transit Security", "High-Security Perimeter Screening" },
            new[] { "Shared Diplomatic Escort Comms", "Cyber-Physical Venue Standards", "Cross-Realm Threat Advisories" }),
        new("VR", "Ve’Raylia", "Ve’Raylia Grove Guard", "Sylvan & Highland Sovereign Liaison",
            new[] { "Elmore Sanctuary & Court Detail", "Diplomatic Gala Protection", "Heritage Relic Security" },
            new[] { "Shared Diplomatic Escort Comms", "Joint Summit Perimeter Protocols", "Mutual Emergency Evac Channels" })
    };

    public static readonly KnightOrderDirectoryEntry[] KnightOrders =
    {
        new("order_silver_vow", "Order of the Silver Vow", "Civic & Diplomatic Chivalry", "Independent chivalric brotherhood dedicated to civic oaths, mediation, and lawful conduct.", "Regent Hall — Valiant College of Chivalry (Chivalric Service / Knight Laureate)", IsWorkingName: true),
        new("order_dawn_vigil", "Order of the Dawn Vigil", "Humanitarian & Relief Chivalry", "Independent knightly order focused on disaster relief, medical escort, and cross-realm sanctuary.", "Regent Hall — Valiant College of Chivalry (Chivalric Service / Knight Laureate)", IsWorkingName: true),
        new("order_crown_aegis", "Companionate of the Eight Crowns", "Ceremonial & Sovereign Honor", "Recognized chivalric honor society spanning the eight realms; confers knightly standing independent of military rank.", "Regent Hall — Valiant College of Chivalry (Royal Protection / Crown Guardian Laureate)", IsWorkingName: true)
    };
}
