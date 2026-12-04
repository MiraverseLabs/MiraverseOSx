using System;
using System.Collections.Generic;
using System.Linq;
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

    private void LoadCitizensFromDatabase()
    {
        using var conn = new SqliteConnection($"Data Source={_databasePath};Mode=ReadOnly");
        conn.Open();

        var retired = new HashSet<string>(StringComparer.Ordinal);
        using (var chk = conn.CreateCommand())
        {
            chk.CommandText = "SELECT 1 FROM sqlite_master WHERE type='table' AND name='RetiredCharacters'";
            if (chk.ExecuteScalar() is not null)
            {
                using var rcmd = conn.CreateCommand();
                rcmd.CommandText = "SELECT CharacterId FROM RetiredCharacters";
                using var rr = rcmd.ExecuteReader();
                while (rr.Read()) retired.Add(rr.GetString(0));
            }
        }

        // 1. Canonical Characters (Kind='person' AND Status IN ('existing','document-only'), excluding RetiredCharacters)
        using (var chk = conn.CreateCommand())
        {
            chk.CommandText = "SELECT 1 FROM sqlite_master WHERE type='table' AND name='Characters'";
            if (chk.ExecuteScalar() is not null)
            {
                using var cmd = conn.CreateCommand();
                cmd.CommandText = """
                    SELECT CharacterId, Name, HomeRealm, Occupation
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
                    var realm = reader.IsDBNull(2) ? "Orynvell" : reader.GetString(2);
                    var occ = reader.IsDBNull(3) ? "" : reader.GetString(3);

                    var citizen = new Citizen(
                        cid,
                        name,
                        _rng,
                        homeRealm: realm,
                        primaryOccupation: occ,
                        classification: "Canonical citizen",
                        eligibleForLivingSim: true,
                        simulationDepth: "Standard");
                    RegisterCitizen(citizen);
                }
            }
        }

        // 2. GeneratedCitizens (dynamic population)
        using (var chk = conn.CreateCommand())
        {
            chk.CommandText = "SELECT 1 FROM sqlite_master WHERE type='table' AND name='GeneratedCitizens'";
            if (chk.ExecuteScalar() is not null)
            {
                using var cmd = conn.CreateCommand();
                cmd.CommandText = """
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
                    var realm = reader.IsDBNull(2) ? "Orynvell" : reader.GetString(2);
                    var occ = reader.IsDBNull(3) ? "" : reader.GetString(3);
                    var emp = reader.IsDBNull(4) ? "" : reader.GetString(4);
                    var resType = reader.IsDBNull(5) ? "permanent" : reader.GetString(5);
                    var depth = reader.IsDBNull(6) ? "Standard" : reader.GetString(6);
                    double? bal = reader.IsDBNull(7) ? null : reader.GetDouble(7);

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
                        initialBalance: bal);
                    RegisterCitizen(citizen);
                }
            }
        }
    }

    public void RegisterCitizen(Citizen citizen)
    {
        ArgumentNullException.ThrowIfNull(citizen);
        if (_citizensById.ContainsKey(citizen.CharacterId)) return;
        _citizensById[citizen.CharacterId] = citizen;
        _citizens.Add(citizen);
        Locations.SetLocation(
            citizen.CharacterId,
            new WorldLocation(
                $"realm:{citizen.HomeRealm.ToLowerInvariant()}:home",
                citizen.HomeRealm,
                citizen.HomeRealm,
                "Residential",
                $"{citizen.Name}'s Residence"));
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
