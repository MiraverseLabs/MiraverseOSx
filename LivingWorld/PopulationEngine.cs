using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json;
using Microsoft.Data.Sqlite;

namespace MiraverseOSx.LivingWorld;

public sealed record PopulationMetricsSnapshot(
    long TickCount,
    int LivingPopulation,
    double AverageEnergy,
    int EntertainmentCount,
    int SocializingCount);

public sealed record RelationshipRecord(
    string RelationshipId,
    string FromCharacterId,
    string ToCharacterId,
    string Kind,
    double Trust,
    double Affection,
    string UpdatedAt);

public sealed record WorldEventRecord(
    string EventId,
    string Kind,
    string Title,
    string Description,
    WorldDateInfo WorldDate,
    string At);

/// <summary>
/// Native C# Population & World Services engine matching simulation/population.py and world_services.py.
/// Loads canonical + generated citizens from SQLite, runs deterministic shuffled ticks,
/// collects time-series metrics, and exposes careers, finances, relationships, and events.
/// </summary>
public sealed class PopulationEngine
{
    private readonly string _databasePath;
    private readonly LivingWorldStore _store;
    private readonly Random _rng;
    private readonly Dictionary<string, Citizen> _citizensById = new(StringComparer.Ordinal);
    private readonly List<Citizen> _citizens = new();
    private readonly List<PopulationMetricsSnapshot> _metricsHistory = new();
    private readonly List<RelationshipRecord> _relationships = new();
    private readonly List<WorldEventRecord> _events = new();

    public SimulationCoordinator Coordinator { get; }
    public LocationEngine Locations { get; } = new();
    public MemoryEngine Memory { get; } = new();
    public SocialNetworkEngine SocialNetwork { get; } = new();
    public InstitutionEngine Institutions { get; } = new();
    public NarrativeEngine Narrative { get; } = new();
    public ISelectiveAiAdvisor? SelectiveAiAdvisor { get; set; }
    public bool AllowSelectiveAi { get; set; }
    public IReadOnlyList<Citizen> Citizens => _citizens;
    public IReadOnlyList<Citizen> LivingCitizens => _citizens.Where(c => c.EligibleForLivingSim).ToList();
    public IReadOnlyList<PopulationMetricsSnapshot> MetricsHistory => _metricsHistory;
    public IReadOnlyList<RelationshipRecord> Relationships => _relationships;
    public IReadOnlyList<WorldEventRecord> Events => _events;

    public PopulationEngine(
        string databasePath,
        int seed = 42,
        string runName = "Native Living World Parity Run",
        int stepMinutes = 30,
        long initialMinutes = 480,
        CalendarConfig? calendar = null,
        RealtimeAnchor? realtimeAnchor = null)
    {
        _databasePath = databasePath ?? throw new ArgumentNullException(nameof(databasePath));
        _store = new LivingWorldStore(databasePath);
        _rng = new Random(seed);
        Coordinator = SimulationCoordinator.CreateNew(_store, runName, stepMinutes, initialMinutes, calendar, realtimeAnchor);
        Coordinator.OnNewDay += HandleNewDay;

        LoadCitizensFromDatabase();
    }

    public PopulationEngine(
        string databasePath,
        LivingWorldStore store,
        SimulationCoordinator existingCoordinator,
        int seed = 42)
    {
        _databasePath = databasePath ?? throw new ArgumentNullException(nameof(databasePath));
        _store = store ?? throw new ArgumentNullException(nameof(store));
        _rng = new Random(seed);
        Coordinator = existingCoordinator ?? throw new ArgumentNullException(nameof(existingCoordinator));
        Coordinator.OnNewDay += HandleNewDay;

        LoadCitizensFromDatabase();
    }

    private static bool TableExists(SqliteConnection conn, string tableName)
    {
        using var chk = conn.CreateCommand();
        chk.CommandText = "SELECT 1 FROM sqlite_master WHERE type='table' AND name=$n LIMIT 1";
        chk.Parameters.AddWithValue("$n", tableName);
        return chk.ExecuteScalar() is not null;
    }

    private sealed class ProfileEnrichment
    {
        public int? Age { get; set; }
        public string? Birthplace { get; set; }
        public string? Occupation { get; set; }
        public string? Workplace { get; set; }
        public string? Residence { get; set; }
        public string Interests { get; set; } = "";
        public string Personality { get; set; } = "";
        public string Motivation { get; set; } = "";
    }

    /// <summary>
    /// Idempotently loads canonical and generated citizens from SQLite (reconciling Characters,
    /// MaidRegistry, CharacterProfiles, CharacterSpeciesProfiles, EntertainmentNpcProfiles,
    /// EntertainmentArtists, EntertainmentStaff, EntertainmentGroupMembers, and GeneratedCitizens)
    /// without duplicating already-registered citizens.
    /// </summary>
    public int RefreshCitizensFromDatabase()
    {
        if (!System.IO.File.Exists(_databasePath)) return 0;

        using var conn = new SqliteConnection($"Data Source={_databasePath};Mode=ReadOnly");
        conn.Open();

        var retired = new HashSet<string>(StringComparer.Ordinal);
        if (TableExists(conn, "RetiredCharacters"))
        {
            using var rcmd = conn.CreateCommand();
            rcmd.CommandText = "SELECT CharacterId FROM RetiredCharacters";
            using var rr = rcmd.ExecuteReader();
            while (rr.Read()) retired.Add(rr.GetString(0));
        }

        // MAID registry lookup (prefer active)
        var maidByChar = new Dictionary<string, string>(StringComparer.Ordinal);
        if (TableExists(conn, "MaidRegistry"))
        {
            using var cmd = conn.CreateCommand();
            cmd.CommandText = """
                SELECT CharacterId, Maid
                FROM MaidRegistry
                WHERE CharacterId IS NOT NULL AND TRIM(CharacterId) != ''
                ORDER BY CASE WHEN Status = 'active' THEN 0 ELSE 1 END
                """;
            using var r = cmd.ExecuteReader();
            while (r.Read())
            {
                var cid = r.GetString(0);
                if (!maidByChar.ContainsKey(cid)) maidByChar[cid] = r.GetString(1);
            }
        }

        // Species profile lookup
        var speciesByChar = new Dictionary<string, (string? SpeciesId, bool Unresolved, string? Birthplace)>(StringComparer.Ordinal);
        if (TableExists(conn, "CharacterSpeciesProfiles"))
        {
            using var cmd = conn.CreateCommand();
            cmd.CommandText = """
                SELECT character_id, species_id, COALESCE(classification_review_needed, 0), birthplace
                FROM CharacterSpeciesProfiles
                """;
            using var r = cmd.ExecuteReader();
            while (r.Read())
            {
                var cid = r.GetString(0);
                var spId = r.IsDBNull(1) ? null : r.GetString(1);
                bool unresolved = r.GetInt32(2) != 0 || string.IsNullOrWhiteSpace(spId);
                var bp = r.IsDBNull(3) ? null : r.GetString(3);
                speciesByChar[cid] = (spId, unresolved, bp);
            }
        }

        // Personal profiles lookup (CharacterProfiles)
        var profileByChar = new Dictionary<string, ProfileEnrichment>(StringComparer.Ordinal);
        if (TableExists(conn, "CharacterProfiles"))
        {
            using var cmd = conn.CreateCommand();
            cmd.CommandText = """
                SELECT CharacterId, Collection, DataJson
                FROM CharacterProfiles
                WHERE DataJson IS NOT NULL AND TRIM(DataJson) != ''
                ORDER BY CASE Collection
                    WHEN 'ENTERTAINMENT_CITIZENS' THEN 0
                    WHEN 'defaultInputs' THEN 1
                    WHEN 'NPCS' THEN 2
                    WHEN 'PEOPLE' THEN 3
                    WHEN 'INSTITUTIONAL_REGISTRY' THEN 4
                    ELSE 5 END, CollectionOrder
                """;
            using var r = cmd.ExecuteReader();
            while (r.Read())
            {
                var cid = r.GetString(0);
                if (!profileByChar.TryGetValue(cid, out var info))
                {
                    info = new ProfileEnrichment();
                    profileByChar[cid] = info;
                }
                try
                {
                    using var doc = JsonDocument.Parse(r.GetString(2));
                    if (doc.RootElement.ValueKind != JsonValueKind.Object) continue;
                    var root = doc.RootElement;
                    if (info.Age is null && root.TryGetProperty("age", out var ageEl) && ageEl.TryGetInt32(out var ageVal) && ageVal > 0)
                        info.Age = ageVal;
                    if (string.IsNullOrWhiteSpace(info.Birthplace) && root.TryGetProperty("birthplace", out var bpEl) && bpEl.ValueKind == JsonValueKind.String)
                        info.Birthplace = bpEl.GetString();
                    if (string.IsNullOrWhiteSpace(info.Occupation))
                    {
                        foreach (var key in new[] { "occupation", "role", "title" })
                        {
                            if (root.TryGetProperty(key, out var oEl) && oEl.ValueKind == JsonValueKind.String && !string.IsNullOrWhiteSpace(oEl.GetString()))
                            {
                                info.Occupation = oEl.GetString();
                                break;
                            }
                        }
                    }
                    if (string.IsNullOrWhiteSpace(info.Workplace))
                    {
                        foreach (var key in new[] { "organizationName", "organization", "employer", "institution", "affiliation", "department" })
                        {
                            if (root.TryGetProperty(key, out var wEl) && wEl.ValueKind == JsonValueKind.String && !string.IsNullOrWhiteSpace(wEl.GetString()))
                            {
                                info.Workplace = wEl.GetString();
                                break;
                            }
                        }
                    }
                    if (string.IsNullOrWhiteSpace(info.Residence))
                    {
                        foreach (var key in new[] { "residence", "address", "residentialAddress" })
                        {
                            if (root.TryGetProperty(key, out var rEl) && rEl.ValueKind == JsonValueKind.String && !string.IsNullOrWhiteSpace(rEl.GetString()))
                            {
                                info.Residence = rEl.GetString();
                                break;
                            }
                        }
                    }
                    if (string.IsNullOrWhiteSpace(info.Interests) && root.TryGetProperty("interests", out var intEl))
                        info.Interests = intEl.ValueKind == JsonValueKind.String ? (intEl.GetString() ?? "") : intEl.GetRawText();
                    if (string.IsNullOrWhiteSpace(info.Personality) && root.TryGetProperty("personality", out var perEl))
                        info.Personality = perEl.ValueKind == JsonValueKind.String ? (perEl.GetString() ?? "") : perEl.GetRawText();
                    if (string.IsNullOrWhiteSpace(info.Motivation) && root.TryGetProperty("primaryMotivation", out var motEl) && motEl.ValueKind == JsonValueKind.String)
                        info.Motivation = motEl.GetString() ?? "";
                }
                catch { /* Skip malformed JSON fragment cleanly */ }
            }
        }

        // Entertainment Organizations lookup
        var orgNames = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        if (TableExists(conn, "EntertainmentOrganizations"))
        {
            using var cmd = conn.CreateCommand();
            cmd.CommandText = "SELECT OrganizationId, Name FROM EntertainmentOrganizations";
            using var r = cmd.ExecuteReader();
            while (r.Read()) orgNames[r.GetString(0)] = r.GetString(1);
        }

        // Entertainment NPC lifestyle & motivation profiles (keyed by CharacterName)
        var entNpcByName = new Dictionary<string, (string RoleKind, string Interests, string Lifestyle, string Motivation)>(StringComparer.OrdinalIgnoreCase);
        if (TableExists(conn, "EntertainmentNpcProfiles"))
        {
            using var cmd = conn.CreateCommand();
            cmd.CommandText = "SELECT CharacterName, RoleKind, Interests, Lifestyle, PrimaryMotivation FROM EntertainmentNpcProfiles";
            using var r = cmd.ExecuteReader();
            while (r.Read())
            {
                entNpcByName[r.GetString(0)] = (
                    r.IsDBNull(1) ? "" : r.GetString(1),
                    r.IsDBNull(2) ? "" : r.GetString(2),
                    r.IsDBNull(3) ? "" : r.GetString(3),
                    r.IsDBNull(4) ? "" : r.GetString(4));
            }
        }

        // Entertainment Artists (keyed by CharacterId, preferring run-specific over seed)
        var artistByChar = new Dictionary<string, (string StageName, string Privacy, string? LabelOrg, string? ManagerOrg)>(StringComparer.Ordinal);
        if (TableExists(conn, "EntertainmentArtists"))
        {
            using var cmd = conn.CreateCommand();
            cmd.CommandText = """
                SELECT CharacterId, StageName, PrivacyBoundary, LabelOrgId, ManagerOrgId
                FROM EntertainmentArtists
                WHERE CharacterId IS NOT NULL AND TRIM(CharacterId) != ''
                ORDER BY CASE WHEN RunId = $r THEN 0 WHEN RunId = 'seed' THEN 1 ELSE 2 END
                """;
            cmd.Parameters.AddWithValue("$r", Coordinator.RunId);
            using var r = cmd.ExecuteReader();
            while (r.Read())
            {
                var cid = r.GetString(0);
                if (!artistByChar.ContainsKey(cid))
                {
                    artistByChar[cid] = (
                        r.IsDBNull(1) ? "" : r.GetString(1),
                        r.IsDBNull(2) ? "standard" : r.GetString(2),
                        r.IsDBNull(3) ? null : r.GetString(3),
                        r.IsDBNull(4) ? null : r.GetString(4));
                }
            }
        }

        // Entertainment Staff (keyed by CharacterId)
        var staffByChar = new Dictionary<string, (string OrgId, string RoleTitle, string CareerFamily, string DataJson)>(StringComparer.Ordinal);
        if (TableExists(conn, "EntertainmentStaff"))
        {
            using var cmd = conn.CreateCommand();
            cmd.CommandText = """
                SELECT CharacterId, OrganizationId, RoleTitle, CareerFamily, DataJson
                FROM EntertainmentStaff
                WHERE CharacterId IS NOT NULL AND TRIM(CharacterId) != ''
                ORDER BY CASE WHEN RunId = $r THEN 0 WHEN RunId = 'seed' THEN 1 ELSE 2 END
                """;
            cmd.Parameters.AddWithValue("$r", Coordinator.RunId);
            using var r = cmd.ExecuteReader();
            while (r.Read())
            {
                var cid = r.GetString(0);
                if (!staffByChar.ContainsKey(cid))
                {
                    staffByChar[cid] = (
                        r.IsDBNull(1) ? "" : r.GetString(1),
                        r.IsDBNull(2) ? "" : r.GetString(2),
                        r.IsDBNull(3) ? "" : r.GetString(3),
                        r.IsDBNull(4) ? "{}" : r.GetString(4));
                }
            }
        }

        // Social group memberships (preserved as affiliations ONLY, never auto-converted to friendships/romance)
        var groupsByMember = new Dictionary<string, List<string>>(StringComparer.OrdinalIgnoreCase);
        if (TableExists(conn, "EntertainmentGroupMembers") && TableExists(conn, "EntertainmentGroups"))
        {
            using var cmd = conn.CreateCommand();
            cmd.CommandText = """
                SELECT m.MemberName, g.Name
                FROM EntertainmentGroupMembers m
                JOIN EntertainmentGroups g ON g.GroupId = m.GroupId
                """;
            using var r = cmd.ExecuteReader();
            while (r.Read())
            {
                var member = r.GetString(0);
                var gname = r.GetString(1);
                if (!groupsByMember.TryGetValue(member, out var list))
                {
                    list = new List<string>();
                    groupsByMember[member] = list;
                }
                if (!list.Contains(gname, StringComparer.OrdinalIgnoreCase)) list.Add(gname);
            }
        }

        int added = 0;

        void ApplyEnrichment(Citizen citizen, string? explicitResidence)
        {
            if (maidByChar.TryGetValue(citizen.CharacterId, out var maidVal) && string.IsNullOrWhiteSpace(citizen.Maid))
                citizen.Maid = maidVal;

            if (speciesByChar.TryGetValue(citizen.CharacterId, out var sp))
            {
                if (string.IsNullOrWhiteSpace(citizen.SpeciesId)) citizen.SpeciesId = sp.SpeciesId;
                citizen.SpeciesUnresolved = sp.Unresolved;
                if (string.IsNullOrWhiteSpace(citizen.Birthplace) && !string.IsNullOrWhiteSpace(sp.Birthplace))
                    citizen.Birthplace = sp.Birthplace;
            }

            if (profileByChar.TryGetValue(citizen.CharacterId, out var prof))
            {
                if (citizen.Age is null && prof.Age.HasValue) citizen.Age = prof.Age;
                if (string.IsNullOrWhiteSpace(citizen.Birthplace) && !string.IsNullOrWhiteSpace(prof.Birthplace))
                    citizen.Birthplace = prof.Birthplace;
                if (string.IsNullOrWhiteSpace(citizen.PrimaryOccupation) && !string.IsNullOrWhiteSpace(prof.Occupation))
                    citizen.PrimaryOccupation = prof.Occupation;
                if (string.IsNullOrWhiteSpace(citizen.Workplace) && !string.IsNullOrWhiteSpace(prof.Workplace))
                    citizen.Workplace = prof.Workplace;
                if (string.IsNullOrWhiteSpace(citizen.Interests) && !string.IsNullOrWhiteSpace(prof.Interests))
                    citizen.Interests = prof.Interests;
                if (string.IsNullOrWhiteSpace(citizen.PrimaryMotivation) && !string.IsNullOrWhiteSpace(prof.Motivation))
                    citizen.PrimaryMotivation = prof.Motivation;
                if (string.IsNullOrWhiteSpace(explicitResidence) && !string.IsNullOrWhiteSpace(prof.Residence))
                    explicitResidence = prof.Residence;
            }

            if (entNpcByName.TryGetValue(citizen.CanonicalName, out var npcProf))
            {
                if (string.IsNullOrWhiteSpace(citizen.Interests)) citizen.Interests = npcProf.Interests;
                citizen.Lifestyle = npcProf.Lifestyle;
                if (string.IsNullOrWhiteSpace(citizen.PrimaryMotivation)) citizen.PrimaryMotivation = npcProf.Motivation;
            }

            if (artistByChar.TryGetValue(citizen.CharacterId, out var art))
            {
                citizen.StageName = art.StageName;
                citizen.PrivacyBoundary = string.IsNullOrWhiteSpace(art.Privacy) ? "standard" : art.Privacy;
                if (!string.IsNullOrWhiteSpace(art.LabelOrg) && orgNames.TryGetValue(art.LabelOrg, out var ln))
                    citizen.AffiliatedOrganizations.Add(ln);
                if (!string.IsNullOrWhiteSpace(art.ManagerOrg) && orgNames.TryGetValue(art.ManagerOrg, out var mn))
                    citizen.AffiliatedOrganizations.Add(mn);
                if (string.IsNullOrWhiteSpace(citizen.PrimaryOccupation))
                    citizen.PrimaryOccupation = "Performing Artist";
                citizen.MusicInterest = Math.Clamp(Math.Max(citizen.MusicInterest, 0.75), 0.0, 1.0);
            }

            if (staffByChar.TryGetValue(citizen.CharacterId, out var stf))
            {
                if (string.IsNullOrWhiteSpace(citizen.PrimaryOccupation) && !string.IsNullOrWhiteSpace(stf.RoleTitle))
                    citizen.PrimaryOccupation = stf.RoleTitle;
                if (orgNames.TryGetValue(stf.OrgId, out var orgName))
                {
                    if (!citizen.AffiliatedOrganizations.Contains(orgName, StringComparer.OrdinalIgnoreCase))
                        citizen.AffiliatedOrganizations.Add(orgName);
                    if (string.IsNullOrWhiteSpace(citizen.Workplace))
                        citizen.Workplace = orgName;
                }
                if (citizen.Age is null && !string.IsNullOrWhiteSpace(stf.DataJson))
                {
                    try
                    {
                        using var doc = JsonDocument.Parse(stf.DataJson);
                        if (doc.RootElement.TryGetProperty("age", out var aEl) && aEl.TryGetInt32(out var av) && av > 0)
                            citizen.Age = av;
                    }
                    catch { }
                }
            }

            if (groupsByMember.TryGetValue(citizen.CanonicalName, out var grpList) ||
                (!string.IsNullOrWhiteSpace(citizen.StageName) && groupsByMember.TryGetValue(citizen.StageName!, out grpList)))
            {
                foreach (var g in grpList)
                {
                    if (!citizen.SocialGroupMemberships.Contains(g, StringComparer.OrdinalIgnoreCase))
                        citizen.SocialGroupMemberships.Add(g);
                }
            }

            if (!string.IsNullOrWhiteSpace(explicitResidence))
            {
                citizen.HasEstablishedHousing = true;
                citizen.EstablishedResidence = explicitResidence;
            }

            if (!string.IsNullOrWhiteSpace(citizen.Interests))
            {
                var lowerInt = citizen.Interests.ToLowerInvariant();
                if (lowerInt.Contains("music") || lowerInt.Contains("sing") || lowerInt.Contains("concert"))
                    citizen.MusicInterest = Math.Clamp(Math.Max(citizen.MusicInterest, 0.7), 0.0, 1.0);
                if (lowerInt.Contains("social") || lowerInt.Contains("community") || lowerInt.Contains("event"))
                    citizen.Sociability = Math.Clamp(Math.Max(citizen.Sociability, 0.65), 0.0, 1.0);
            }
        }

        // 1. Canonical Characters (Kind='person' AND Status IN ('existing','document-only'), excluding RetiredCharacters)
        if (TableExists(conn, "Characters"))
        {
            using var cmd = conn.CreateCommand();
            cmd.CommandText = """
                SELECT CharacterId, Name, HomeRealm, Occupation, Maid
                FROM Characters
                WHERE Kind = 'person' AND Status IN ('existing', 'document-only')
                ORDER BY CharacterId
                """;
            using var reader = cmd.ExecuteReader();
            while (reader.Read())
            {
                var cid = reader.IsDBNull(0) ? "" : reader.GetString(0);
                if (string.IsNullOrWhiteSpace(cid) || retired.Contains(cid) || _citizensById.ContainsKey(cid))
                    continue;

                var name = reader.IsDBNull(1) ? cid : reader.GetString(1);
                var realm = reader.IsDBNull(2) ? "" : reader.GetString(2);
                var occ = reader.IsDBNull(3) ? "" : reader.GetString(3);
                var charMaid = reader.IsDBNull(4) ? null : reader.GetString(4);

                var citizen = new Citizen(
                    cid,
                    name,
                    _rng,
                    homeRealm: realm,
                    primaryOccupation: occ,
                    classification: "Canonical citizen",
                    eligibleForLivingSim: true,
                    simulationDepth: "Standard")
                {
                    Maid = charMaid
                };
                ApplyEnrichment(citizen, null);
                RegisterCitizen(citizen);
                added++;
            }
        }

        // 2. GeneratedCitizens (dynamic population)
        if (TableExists(conn, "GeneratedCitizens"))
        {
            bool hasExpandedCols = false;
            using (var colChk = conn.CreateCommand())
            {
                colChk.CommandText = "PRAGMA table_info(GeneratedCitizens)";
                using var cr = colChk.ExecuteReader();
                while (cr.Read())
                {
                    if (string.Equals(cr.GetString(1), "Residence", StringComparison.OrdinalIgnoreCase))
                    {
                        hasExpandedCols = true;
                        break;
                    }
                }
            }

            using var cmd = conn.CreateCommand();
            cmd.CommandText = hasExpandedCols
                ? """
                    SELECT CharacterId, Name, HomeRealm, Occupation, Employer, ResidencyType, SimulationDepth, InitialBalance,
                           Maid, Age, Residence, SpeciesId
                    FROM GeneratedCitizens
                    WHERE Status = 'active'
                    ORDER BY CharacterId
                    """
                : """
                    SELECT CharacterId, Name, HomeRealm, Occupation, Employer, ResidencyType, SimulationDepth, InitialBalance
                    FROM GeneratedCitizens
                    WHERE Status = 'active'
                    ORDER BY CharacterId
                    """;
            using var reader = cmd.ExecuteReader();
            while (reader.Read())
            {
                var cid = reader.IsDBNull(0) ? "" : reader.GetString(0);
                if (string.IsNullOrWhiteSpace(cid) || _citizensById.ContainsKey(cid))
                    continue;

                var name = reader.IsDBNull(1) ? cid : reader.GetString(1);
                var realm = reader.IsDBNull(2) ? "" : reader.GetString(2);
                var occ = reader.IsDBNull(3) ? "" : reader.GetString(3);
                var emp = reader.IsDBNull(4) ? "" : reader.GetString(4);
                var resType = reader.IsDBNull(5) ? "permanent" : reader.GetString(5);
                var depth = reader.IsDBNull(6) ? "Standard" : reader.GetString(6);
                double? bal = reader.IsDBNull(7) ? null : reader.GetDouble(7);

                string? genMaid = hasExpandedCols && !reader.IsDBNull(8) ? reader.GetString(8) : null;
                int? genAge = hasExpandedCols && !reader.IsDBNull(9) ? reader.GetInt32(9) : null;
                string? genResidence = hasExpandedCols && !reader.IsDBNull(10) ? reader.GetString(10) : null;
                string? genSpecies = hasExpandedCols && !reader.IsDBNull(11) ? reader.GetString(11) : null;

                var citizen = new Citizen(
                    cid,
                    name,
                    _rng,
                    homeRealm: realm,
                    primaryOccupation: occ,
                    workplace: emp,
                    classification: "Generated citizen",
                    eligibleForLivingSim: true,
                    simulationDepth: depth,
                    residencyType: resType,
                    initialBalance: bal)
                {
                    Maid = genMaid,
                    Age = genAge,
                    SpeciesId = genSpecies
                };
                ApplyEnrichment(citizen, genResidence);
                RegisterCitizen(citizen);
                added++;
            }
        }

        return added;
    }

    private void LoadCitizensFromDatabase() => RefreshCitizensFromDatabase();

    public void RegisterCitizen(Citizen citizen)
    {
        ArgumentNullException.ThrowIfNull(citizen);
        if (_citizensById.ContainsKey(citizen.CharacterId)) return;
        _citizensById[citizen.CharacterId] = citizen;
        _citizens.Add(citizen);

        string displayRealm = string.IsNullOrWhiteSpace(citizen.HomeRealm) ? citizen.Realm : citizen.HomeRealm;
        string realmSlug = string.IsNullOrWhiteSpace(displayRealm) ? "provisional" : displayRealm.ToLowerInvariant();
        if (citizen.HasEstablishedHousing)
        {
            Locations.SetLocation(
                citizen.CharacterId,
                new WorldLocation(
                    $"realm:{realmSlug}:home",
                    displayRealm,
                    displayRealm,
                    "Residential",
                    !string.IsNullOrWhiteSpace(citizen.EstablishedResidence)
                        ? citizen.EstablishedResidence!
                        : $"{citizen.PublicDisplayName}'s Residence"));
        }
        else
        {
            Locations.SetLocation(
                citizen.CharacterId,
                new WorldLocation(
                    $"realm:{realmSlug}:commons",
                    displayRealm,
                    displayRealm,
                    citizen.ProvisionalRealmPlacement ? "Provisional Regional Placement" : "Regional Public Commons",
                    $"{displayRealm} Public Commons (No Assigned Residence)"));
        }
    }

    public Citizen RequireCitizen(string characterId)
    {
        if (!_citizensById.TryGetValue(characterId, out var c))
            throw new ArgumentException($"characterId '{characterId}' must identify a citizen in this run.");
        return c;
    }

    public CoordinatorStepResult Step(int steps = 1)
    {
        CoordinatorStepResult? last = null;
        for (int i = 0; i < steps; i++)
        {
            Locations.AdvanceAllTravel(Coordinator.Clock.StepMinutes);
            var nowDate = Coordinator.CurrentDate();

            // Shuffled deterministic agent stepping matching engine.World.step_agents_shuffled()
            var order = new List<Citizen>(_citizens);
            for (int j = order.Count - 1; j > 0; j--)
            {
                int k = _rng.Next(j + 1);
                (order[j], order[k]) = (order[k], order[j]);
            }
            foreach (var c in order)
            {
                c.Step(Coordinator.Clock, _rng, nowDate, SelectiveAiAdvisor, AllowSelectiveAi);
                if (c.Activity == "Socializing")
                {
                    var edges = SocialNetwork.OutgoingEdges(c.CharacterId);
                    if (edges.Count > 0)
                    {
                        var targetEdge = edges[(int)(Coordinator.Clock.TickCount % edges.Count)];
                        SocialNetwork.RecordInteraction(c.CharacterId, targetEdge.ToCharacterId, targetEdge.Kind, dayIndex: Coordinator.Clock.DayIndex);
                    }
                }
            }

            CollectMetrics();
            last = Coordinator.AdvanceSteps(1);
        }
        return last!;
    }

    private void CollectMetrics()
    {
        var living = LivingCitizens;
        int pop = living.Count;
        double avgEnergy = pop > 0 ? living.Average(c => c.Energy) : 0.0;
        int ent = living.Count(c => c.Activity is "Entertainment" or "Creative & studio work");
        int soc = living.Count(c => c.Activity == "Socializing");
        _metricsHistory.Add(new PopulationMetricsSnapshot(Coordinator.Clock.TickCount, pop, avgEnergy, ent, soc));
    }

    private void HandleNewDay(WorldDateInfo newDate)
    {
        long currentDay = Coordinator.Clock.DayIndex;
        foreach (var c in LivingCitizens)
        {
            if (c.Employment is { Salary: > 0 } emp && c.LastPaidDay != currentDay)
            {
                c.LastPaidDay = currentDay;
                var reqId = $"payroll:{c.CharacterId}:day-{currentDay}";
                Transact(c.CharacterId, "payroll", emp.Salary, $"Daily salary ({emp.Title})", reqId);
            }
            c.WorkMinutesToday = 0;
        }
    }

    // ── World Services (parity with simulation/world_services.py) ─────────────

    public EmploymentRecord AssignCareer(
        string characterId,
        string title,
        string employer = "",
        double salary = 0.0,
        string schedule = "flexible")
    {
        var worker = RequireCitizen(characterId);
        if (!worker.EligibleForLivingSim)
            throw new InvalidOperationException("Employment requires a participating living citizen.");
        if (string.IsNullOrWhiteSpace(title))
            throw new ArgumentException("title is required.");
        var normSchedule = schedule.Trim().ToLowerInvariant();
        if (normSchedule is not ("fixed" or "flexible" or "dynamic"))
            throw new ArgumentException("schedule must be fixed, flexible, or dynamic.");
        if (double.IsNaN(salary) || double.IsInfinity(salary) || salary < 0 || salary > 1e12)
            throw new ArgumentOutOfRangeException(nameof(salary), "salary is outside its allowed range.");

        var record = new EmploymentRecord
        {
            AssignmentId = Guid.NewGuid().ToString(),
            CharacterId = worker.CharacterId,
            Title = title.Trim(),
            Employer = employer.Trim(),
            Salary = salary,
            SalaryPeriod = "daily",
            Schedule = normSchedule,
            AssignedAt = DateTimeOffset.UtcNow.ToString("O")
        };
        worker.Employment = record;
        worker.PrimaryOccupation = record.Title;
        worker.Workplace = record.Employer;
        worker.ScheduleMode = normSchedule;
        return record;
    }

    public (double NewBalance, bool Applied) Transact(
        string characterId,
        string kind,
        double amount,
        string description = "",
        string? requestId = null)
    {
        var citizen = RequireCitizen(characterId);
        if (string.IsNullOrWhiteSpace(kind)) throw new ArgumentException("kind is required.");
        if (double.IsNaN(amount) || double.IsInfinity(amount) || amount == 0)
            throw new ArgumentException("amount must be a finite non-zero number.");
        if (amount < 0 && citizen.Balance + amount < 0)
            throw new InvalidOperationException("insufficient funds");

        double candidateBalance = citizen.Balance + amount;
        var proposal = new TransactionProposal(
            citizen.CharacterId,
            kind.Trim(),
            Math.Abs(amount),
            candidateBalance,
            citizen.Savings,
            description,
            requestId);

        var (_, inserted) = Coordinator.RecordTransaction(proposal);
        if (inserted)
        {
            citizen.Balance = candidateBalance;
        }
        return (citizen.Balance, inserted);
    }

    public RelationshipRecord AddRelationship(
        string fromCharacterId,
        string toCharacterId,
        string kind = "acquaintance",
        double trust = 0,
        double affection = 0)
    {
        var source = RequireCitizen(fromCharacterId);
        var target = RequireCitizen(toCharacterId);
        if (source.CharacterId == target.CharacterId)
            throw new ArgumentException("A relationship must reference two different citizens.");
        if (trust < 0 || trust > 100 || affection < 0 || affection > 100)
            throw new ArgumentOutOfRangeException(nameof(trust), "trust and affection must be between 0 and 100.");

        var normKind = string.IsNullOrWhiteSpace(kind) ? "acquaintance" : kind.Trim();
        _relationships.RemoveAll(r =>
            r.FromCharacterId == source.CharacterId
            && r.ToCharacterId == target.CharacterId
            && r.Kind == normKind);

        var record = new RelationshipRecord(
            Guid.NewGuid().ToString(),
            source.CharacterId,
            target.CharacterId,
            normKind,
            trust,
            affection,
            DateTimeOffset.UtcNow.ToString("O"));
        _relationships.Add(record);
        SocialNetwork.UpsertEdge(source.CharacterId, target.CharacterId, normKind, trust, affection, Coordinator.Clock.DayIndex);
        return record;
    }

    public WorldEventRecord AddEvent(string title, string kind = "personal", string description = "")
    {
        if (string.IsNullOrWhiteSpace(title))
            throw new ArgumentException("title is required.");
        var record = new WorldEventRecord(
            Guid.NewGuid().ToString(),
            string.IsNullOrWhiteSpace(kind) ? "personal" : kind.Trim(),
            title.Trim(),
            description,
            Coordinator.CurrentDate(),
            DateTimeOffset.UtcNow.ToString("O"));
        _events.Add(record);
        return record;
    }

    public IReadOnlyList<LivingWorldTransactionRecord> RecentTransactions(int limit = 50)
        => _store.RecentTransactions(Coordinator.RunId, limit);
}
