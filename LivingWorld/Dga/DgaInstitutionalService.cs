using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Net;
using System.Text;
using System.Text.Json;
using System.Threading.Tasks;
using Microsoft.Data.Sqlite;

namespace MiraverseOSx.LivingWorld.Dga;

/// <summary>
/// Native C# / .NET institutional, military, and government service backed by additive
/// tables in world-saves.db (preserving canonical miraverse.db strictly read-only).
/// </summary>
public sealed partial class DgaInstitutionalService
{
    private readonly string _connectionString;
    private readonly NativeLivingWorldService? _livingWorld;

    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        PropertyNameCaseInsensitive = true
    };

    // Server-side acting identity for the local solo session; clearance/isAdmin are always
    // derived from this citizen's stored service record, never from request parameters.
    public const string DefaultActingCitizenKey = "citizen_dga_liaison";

    public DgaInstitutionalService(string dataDirectory) : this(dataDirectory, null) { }

    internal DgaInstitutionalService(string dataDirectory, NativeLivingWorldService? livingWorld)
    {
        Directory.CreateDirectory(dataDirectory);
        _livingWorld = livingWorld;
        _connectionString = new SqliteConnectionStringBuilder
        {
            DataSource = Path.Combine(dataDirectory, "world-saves.db"),
            DefaultTimeout = 5
        }.ToString();

        EnsureSchema();
        SeedDefaultsIfEmpty();
        EnsureWorkSchema();
        if (_livingWorld is not null) _livingWorld.InstitutionalTick += ProcessInstitutionalWork;
    }

    private SqliteConnection Open()
    {
        var conn = new SqliteConnection(_connectionString);
        conn.Open();
        return conn;
    }

    private void EnsureSchema()
    {
        using var db = Open();
        using var cmd = db.CreateCommand();
        cmd.CommandText = """
            PRAGMA journal_mode=WAL;
            CREATE TABLE IF NOT EXISTS DgaServiceRecords (
                Id TEXT PRIMARY KEY,
                CitizenKey TEXT NOT NULL,
                DisplayName TEXT NOT NULL,
                HomeRealm TEXT NOT NULL,
                EmployerOrgId TEXT NOT NULL,
                Division TEXT NOT NULL,
                Subunit TEXT NOT NULL,
                OccupationalField TEXT NOT NULL,
                Rank TEXT NOT NULL,
                ClearanceLevel INTEGER NOT NULL,
                ArcaneIntegration TEXT NOT NULL,
                QualificationsJson TEXT NOT NULL,
                KnightAffiliationJson TEXT,
                EducationCredentialsJson TEXT NOT NULL,
                Status TEXT NOT NULL,
                MeritPoints INTEGER NOT NULL DEFAULT 0,
                ServiceHistoryJson TEXT NOT NULL,
                UpdatedAt TEXT NOT NULL
            );
            CREATE INDEX IF NOT EXISTS IX_DgaServiceRecords_Citizen ON DgaServiceRecords(CitizenKey);

            CREATE TABLE IF NOT EXISTS DgaDutyAssignments (
                Id TEXT PRIMARY KEY,
                CitizenKey TEXT NOT NULL,
                AssigneeName TEXT NOT NULL,
                Division TEXT NOT NULL,
                Subunit TEXT NOT NULL,
                Title TEXT NOT NULL,
                Category TEXT NOT NULL,
                Briefing TEXT NOT NULL,
                Status TEXT NOT NULL,
                MinClearance INTEGER NOT NULL DEFAULT 1,
                ReportText TEXT NOT NULL DEFAULT '',
                SupervisorNotes TEXT NOT NULL DEFAULT '',
                MeritAwarded INTEGER NOT NULL DEFAULT 0,
                CreatedAt TEXT NOT NULL,
                UpdatedAt TEXT NOT NULL
            );
            CREATE INDEX IF NOT EXISTS IX_DgaDutyAssignments_Citizen ON DgaDutyAssignments(CitizenKey);

            CREATE TABLE IF NOT EXISTS DgaGovernmentDirectives (
                Id TEXT PRIMARY KEY,
                Code TEXT NOT NULL,
                Title TEXT NOT NULL,
                Ministry TEXT NOT NULL,
                Category TEXT NOT NULL,
                ImpactSummary TEXT NOT NULL,
                BudgetCost INTEGER NOT NULL DEFAULT 0,
                Status TEXT NOT NULL,
                RatifiedBy TEXT NOT NULL DEFAULT '',
                Notes TEXT NOT NULL DEFAULT '',
                CreatedAt TEXT NOT NULL,
                UpdatedAt TEXT NOT NULL
            );
            """;
        cmd.ExecuteNonQuery();
    }

    private void SeedDefaultsIfEmpty()
    {
        using var db = Open();
        var now = DateTimeOffset.UtcNow.ToString("O");

        using (var countCmd = db.CreateCommand())
        {
            countCmd.CommandText = "SELECT COUNT(*) FROM DgaServiceRecords";
            if (Convert.ToInt64(countCmd.ExecuteScalar() ?? 0L) == 0)
            {
                var seedRecords = new[]
                {
                    new CitizenServiceRecord
                    {
                        Id = "svc-jdc-001",
                        CitizenKey = "citizen_dga_liaison",
                        DisplayName = "Cmdr. Mireille Vance",
                        HomeRealm = "Orynvell",
                        EmployerOrgId = "org_dga",
                        Division = "ArmedForces",
                        Subunit = "Support",
                        OccupationalField = "Joint Readiness & Command",
                        Rank = "Colonel",
                        ClearanceLevel = 4,
                        ArcaneIntegration = "None",
                        Qualifications = new List<string> { "Joint Staff Operations", "Crisis Logistics Certification" },
                        KnightAffiliation = new KnightAffiliationRecord
                        {
                            OrderId = "order_silver_vow",
                            OrderName = "Order of the Silver Vow",
                            KnightlyRank = "Knight-Commander",
                            IsActive = true,
                            VowsNote = "Independent chivalric standing; separate from DGA military commission.",
                            ConferredAt = now
                        },
                        EducationCredentials = new List<string> { "Regent Hall: Valiant College of Chivalry — Chivalric Service" },
                        Status = "active",
                        MeritPoints = 180,
                        ServiceHistory = new List<ServiceHistoryEntry>
                        {
                            new() { Timestamp = now, EventType = "commission", Summary = "Assigned to Joint Defense Command liaison staff (nonmagical senior command)." }
                        },
                        UpdatedAt = now
                    },
                    new CitizenServiceRecord
                    {
                        Id = "svc-shield-002",
                        CitizenKey = "citizen_shield_psd",
                        DisplayName = "Agent Tomas Lind",
                        HomeRealm = "Maris",
                        EmployerOrgId = "org_dga",
                        Division = "Shield",
                        Subunit = "PSD",
                        OccupationalField = "Diplomatic Protection & Royal Guard Liaison",
                        Rank = "Senior Protective Agent",
                        ClearanceLevel = 3,
                        ArcaneIntegration = "Support",
                        Qualifications = new List<string> { "Protective Detail Lead", "Federated Summit Comms" },
                        EducationCredentials = new List<string> { "Regent Hall: Valiant College of Chivalry — Royal Protection" },
                        Status = "active",
                        MeritPoints = 120,
                        ServiceHistory = new List<ServiceHistoryEntry>
                        {
                            new() { Timestamp = now, EventType = "posting", Summary = "Posted to Shield PSD inter-realm summit liaison desk." }
                        },
                        UpdatedAt = now
                    },
                    new CitizenServiceRecord
                    {
                        Id = "svc-blackout-005",
                        CitizenKey = "citizen_blackout_lead",
                        DisplayName = "Operative Zero-One (Redacted)",
                        HomeRealm = "Orynvell",
                        EmployerOrgId = "org_dga",
                        Division = "Blackout",
                        Subunit = "Blackout",
                        OccupationalField = "Joint Shield + Eyes Special Operations",
                        Rank = "Task Lead",
                        ClearanceLevel = 5,
                        ArcaneIntegration = "Specialist",
                        Qualifications = new List<string> { "Compartmentalized Joint Ops", "Counter-Infiltration" },
                        Status = "active",
                        MeritPoints = 250,
                        ServiceHistory = new List<ServiceHistoryEntry>
                        {
                            new() { Timestamp = now, EventType = "restricted", Summary = "Assigned to five-agent Blackout Team." }
                        },
                        UpdatedAt = now
                    }
                };

                foreach (var rec in seedRecords)
                {
                    InsertOrReplaceRecord(db, rec);
                }
            }
        }

        using (var assignCmd = db.CreateCommand())
        {
            assignCmd.CommandText = "SELECT COUNT(*) FROM DgaDutyAssignments";
            if (Convert.ToInt64(assignCmd.ExecuteScalar() ?? 0L) == 0)
            {
                var seedAssignments = new[]
                {
                    new DutyAssignmentRecord
                    {
                        Id = "duty-jdc-101",
                        CitizenKey = "citizen_dga_liaison",
                        AssigneeName = "Cmdr. Mireille Vance",
                        Division = "ArmedForces",
                        Subunit = "Support",
                        Title = "Quarterly Joint Readiness & Supply Audit",
                        Category = "inspection",
                        Briefing = "Verify medical, transport, and communications reserve readiness across Land and Air wings for the upcoming Orynvell transit summit.",
                        Status = "briefed",
                        MinClearance = 2,
                        CreatedAt = now,
                        UpdatedAt = now
                    },
                    new DutyAssignmentRecord
                    {
                        Id = "duty-psd-102",
                        CitizenKey = "citizen_shield_psd",
                        AssigneeName = "Agent Tomas Lind",
                        Division = "Shield",
                        Subunit = "PSD",
                        Title = "Federated Royal Guard Summit Comms Sync",
                        Category = "liaison",
                        Briefing = "Coordinate shared emergency radio channels with Orynvell Sovereign Guard and Maris Tideguard delegates while respecting realm-retained palace protocols.",
                        Status = "in_progress",
                        MinClearance = 2,
                        CreatedAt = now,
                        UpdatedAt = now
                    },
                    new DutyAssignmentRecord
                    {
                        Id = "duty-blackout-501",
                        CitizenKey = "citizen_blackout_lead",
                        AssigneeName = "Operative Zero-One (Redacted)",
                        Division = "Blackout",
                        Subunit = "Blackout",
                        Title = "Compartmentalized Counter-PRISM Telemetry Sweep",
                        Category = "joint_emergency",
                        Briefing = "Restricted five-agent Shield/Eyes joint verification of unauthorized aetheric relay nodes.",
                        Status = "briefed",
                        MinClearance = 5,
                        CreatedAt = now,
                        UpdatedAt = now
                    }
                };

                foreach (var a in seedAssignments)
                {
                    InsertOrReplaceAssignment(db, a);
                }
            }
        }

        using (var dirCmd = db.CreateCommand())
        {
            dirCmd.CommandText = "SELECT COUNT(*) FROM DgaGovernmentDirectives";
            if (Convert.ToInt64(dirCmd.ExecuteScalar() ?? 0L) == 0)
            {
                var seedDirectives = new[]
                {
                    new GovernmentDirectiveRecord
                    {
                        Id = "dir-jdc-01",
                        Code = "DGA-DIR-2026-01",
                        Title = "Joint Defense Interoperability & Logistics Standard",
                        Ministry = "Joint Defense Command",
                        Category = "Defense Readiness",
                        ImpactSummary = "Standardizes radio encryption and emergency medical airlift protocols between Shield ETG and Armed Forces Support Corps.",
                        BudgetCost = 420000,
                        Status = "proposed",
                        CreatedAt = now,
                        UpdatedAt = now
                    },
                    new GovernmentDirectiveRecord
                    {
                        Id = "dir-rgc-02",
                        Code = "DGA-DIR-2026-02",
                        Title = "Eight-Realm Diplomatic Escort Reciprocity Accord",
                        Ministry = "Ministry of External Liaison",
                        Category = "Federated Liaison",
                        ImpactSummary = "Formalizes voluntary comms interoperability between Shield PSD and the eight independent Realm Royal Guards without altering realm sovereignty.",
                        BudgetCost = 185000,
                        Status = "ratified",
                        RatifiedBy = "Executive Directorate",
                        Notes = "Ratified with unanimous Realm Guard Council endorsement.",
                        CreatedAt = now,
                        UpdatedAt = now
                    }
                };

                foreach (var d in seedDirectives)
                {
                    InsertOrReplaceDirective(db, d);
                }
            }
        }
    }

    // -------------------------------------------------------------------------
    // Public C# API (used by HTTP routes, MAI Data Gateway, and automated tests)
    // -------------------------------------------------------------------------

    /// <summary>
    /// Resolves the acting citizen's authorization strictly from their stored service record.
    /// Client-supplied clearance/administrator values are never trusted. An unknown identity
    /// receives least-privilege (L1, non-admin) and never inherits another citizen's clearance.
    /// </summary>
    public ActingAuthorization ResolveActingAuthorization(string? requestedCitizenKey)
    {
        if (string.IsNullOrWhiteSpace(requestedCitizenKey))
        {
            var defaultRecord = GetPersonnel(5, true, DefaultActingCitizenKey).FirstOrDefault();
            return defaultRecord is null
                ? new ActingAuthorization(DefaultActingCitizenKey, 1, false)
                : BuildAuthorization(defaultRecord);
        }

        var candidate = requestedCitizenKey.Trim();
        var record = GetPersonnel(5, true, candidate).FirstOrDefault();
        return record is null
            ? new ActingAuthorization(candidate, 1, false)
            : BuildAuthorization(record);
    }

    private static ActingAuthorization BuildAuthorization(CitizenServiceRecord record)
    {
        var isAdmin = string.Equals(record.Status, "active", StringComparison.OrdinalIgnoreCase)
            && record.ClearanceLevel >= 5;
        return new ActingAuthorization(record.CitizenKey, Math.Clamp(record.ClearanceLevel, 1, 5), isAdmin);
    }

    public List<CitizenServiceRecord> GetPersonnel(int clearanceLevel, bool isAdmin, string? citizenKey = null, string? division = null)
    {
        using var db = Open();
        using var cmd = db.CreateCommand();
        var clauses = new List<string>();
        if (!string.IsNullOrWhiteSpace(citizenKey))
        {
            clauses.Add("CitizenKey = $ck");
            cmd.Parameters.AddWithValue("$ck", citizenKey.Trim());
        }
        if (!string.IsNullOrWhiteSpace(division))
        {
            clauses.Add("Division = $div");
            cmd.Parameters.AddWithValue("$div", division.Trim());
        }
        if (!isAdmin && clearanceLevel < 5)
        {
            clauses.Add("Division != 'Blackout'");
            clauses.Add("ClearanceLevel <= $cl");
            cmd.Parameters.AddWithValue("$cl", Math.Max(1, clearanceLevel));
        }

        cmd.CommandText = "SELECT * FROM DgaServiceRecords"
            + (clauses.Count > 0 ? " WHERE " + string.Join(" AND ", clauses) : "")
            + " ORDER BY UpdatedAt DESC";

        var list = new List<CitizenServiceRecord>();
        using var reader = cmd.ExecuteReader();
        while (reader.Read())
        {
            list.Add(ReadServiceRecord(reader));
        }
        return list;
    }

    public CitizenServiceRecord UpsertPersonnel(CitizenServiceRecord input)
    {
        if (string.IsNullOrWhiteSpace(input.CitizenKey))
            throw new ArgumentException("CitizenKey is required.");

        var now = DateTimeOffset.UtcNow.ToString("O");
        using var db = Open();

        var existing = LoadRecordByIdOrCitizen(db, input.Id, input.CitizenKey);
        var record = existing ?? new CitizenServiceRecord
        {
            Id = string.IsNullOrWhiteSpace(input.Id) ? $"svc-{Guid.NewGuid():N}"[..16] : input.Id.Trim(),
            CitizenKey = input.CitizenKey.Trim()
        };

        record.DisplayName = string.IsNullOrWhiteSpace(input.DisplayName) ? (existing?.DisplayName ?? input.CitizenKey) : input.DisplayName.Trim();
        record.HomeRealm = string.IsNullOrWhiteSpace(input.HomeRealm) ? record.HomeRealm : input.HomeRealm.Trim();
        record.EmployerOrgId = string.IsNullOrWhiteSpace(input.EmployerOrgId) ? record.EmployerOrgId : input.EmployerOrgId.Trim();
        record.Division = string.IsNullOrWhiteSpace(input.Division) ? record.Division : input.Division.Trim();
        record.Subunit = string.IsNullOrWhiteSpace(input.Subunit) ? record.Subunit : input.Subunit.Trim();
        record.OccupationalField = string.IsNullOrWhiteSpace(input.OccupationalField) ? record.OccupationalField : input.OccupationalField.Trim();
        record.Rank = string.IsNullOrWhiteSpace(input.Rank) ? record.Rank : input.Rank.Trim();
        record.ClearanceLevel = Math.Clamp(input.ClearanceLevel <= 0 ? record.ClearanceLevel : input.ClearanceLevel, 1, 5);
        record.ArcaneIntegration = string.IsNullOrWhiteSpace(input.ArcaneIntegration) ? record.ArcaneIntegration : input.ArcaneIntegration.Trim();
        record.Status = string.IsNullOrWhiteSpace(input.Status) ? record.Status : input.Status.Trim();

        if (input.Qualifications is { Count: > 0 })
        {
            foreach (var q in input.Qualifications.Where(x => !string.IsNullOrWhiteSpace(x)))
            {
                if (!record.Qualifications.Contains(q.Trim(), StringComparer.OrdinalIgnoreCase))
                    record.Qualifications.Add(q.Trim());
            }
        }
        if (input.EducationCredentials is { Count: > 0 })
        {
            foreach (var ed in input.EducationCredentials.Where(x => !string.IsNullOrWhiteSpace(x)))
            {
                if (!record.EducationCredentials.Contains(ed.Trim(), StringComparer.OrdinalIgnoreCase))
                    record.EducationCredentials.Add(ed.Trim());
            }
        }
        if (input.KnightAffiliation is not null && !string.IsNullOrWhiteSpace(input.KnightAffiliation.OrderName))
        {
            record.KnightAffiliation = input.KnightAffiliation;
        }

        record.ServiceHistory.Add(new ServiceHistoryEntry
        {
            Timestamp = now,
            EventType = existing is null ? "enlistment" : "update",
            Summary = existing is null
                ? $"Enrolled in {record.Division} / {record.Subunit} as {record.Rank} ({record.OccupationalField})."
                : $"Updated service record ({record.Division} / {record.Subunit}, {record.Rank})."
        });
        record.UpdatedAt = now;

        InsertOrReplaceRecord(db, record);
        _livingWorld?.RecordInstitutionalEvent(
            $"DGA Personnel: {record.DisplayName}",
            "institutional",
            $"{record.DisplayName} registered in {record.Division} ({record.Subunit}) as {record.Rank}.");
        return record;
    }

    /// <summary>
    /// Applies targeted lifecycle actions while strictly preserving independent affiliations:
    /// transferring branches, promoting, or retiring NEVER erases KnightAffiliation or EducationCredentials.
    /// </summary>
    public CitizenServiceRecord PatchPersonnel(string idOrCitizenKey, string action, JsonElement payload, ActingAuthorization? actor = null)
    {
        using var db = Open();
        var record = LoadRecordByIdOrCitizen(db, idOrCitizenKey, idOrCitizenKey)
            ?? throw new KeyNotFoundException($"Service record '{idOrCitizenKey}' not found.");

        if(actor is not null&&!actor.IsAdmin)
        {
            if(record.ClearanceLevel>actor.ClearanceLevel)throw new UnauthorizedAccessException("Insufficient service clearance.");
            if(action=="promote"&&(actor.ClearanceLevel<4||record.CitizenKey==actor.CitizenKey))throw new UnauthorizedAccessException("Promotion requires an independent command officer.");
            if(record.CitizenKey!=actor.CitizenKey&&actor.ClearanceLevel<4)throw new UnauthorizedAccessException("You may update only your own service record.");
            if(payload.TryGetProperty("clearanceLevel",out var level)&&level.GetInt32()>actor.ClearanceLevel)throw new UnauthorizedAccessException("Cannot grant clearance above your own authority.");
        }
        var now = DateTimeOffset.UtcNow.ToString("O");
        switch (action.ToLowerInvariant())
        {
            case "grant_qualification":
            {
                var qual = GetStr(payload, "qualification");
                if (string.IsNullOrWhiteSpace(qual)) throw new ArgumentException("qualification is required.");
                if (record.Qualifications.Contains(qual, StringComparer.OrdinalIgnoreCase)) return record;
                record.Qualifications.Add(qual);
                record.MeritPoints += 15;
                record.ServiceHistory.Add(new ServiceHistoryEntry { Timestamp = now, EventType = "qualification", Summary = $"Earned qualification: {qual}." });
                break;
            }
            case "transfer":
            {
                var newDivision = GetStr(payload, "division");
                var newSubunit = GetStr(payload, "subunit");
                var newOccupation = GetStr(payload, "occupationalField");
                var newEmployer = GetStr(payload, "employerOrgId");
                if (!string.IsNullOrWhiteSpace(newDivision)) record.Division = newDivision;
                if (!string.IsNullOrWhiteSpace(newSubunit)) record.Subunit = newSubunit;
                if (!string.IsNullOrWhiteSpace(newOccupation)) record.OccupationalField = newOccupation;
                if (!string.IsNullOrWhiteSpace(newEmployer)) record.EmployerOrgId = newEmployer;
                // NOTE: KnightAffiliation and EducationCredentials remain strictly untouched!
                record.ServiceHistory.Add(new ServiceHistoryEntry
                {
                    Timestamp = now,
                    EventType = "transfer",
                    Summary = $"Transferred to {record.Division} / {record.Subunit} ({record.OccupationalField}). Independent affiliations preserved."
                });
                break;
            }
            case "promote":
            {
                var nextRank = GetStr(payload, "rank");
                if (string.IsNullOrWhiteSpace(nextRank))
                {
                    nextRank = ResolveNextRank(record.Rank);
                }
                record.Rank = nextRank;
                if (payload.TryGetProperty("clearanceLevel", out var clProp) && clProp.ValueKind == JsonValueKind.Number)
                {
                    record.ClearanceLevel = Math.Clamp(clProp.GetInt32(), 1, 5);
                }
                record.ServiceHistory.Add(new ServiceHistoryEntry { Timestamp = now, EventType = "promotion", Summary = $"Promoted to {record.Rank}." });
                break;
            }
            case "retire":
            {
                record.Status = "retired";
                // NOTE: KnightAffiliation and EducationCredentials remain strictly preserved after retirement!
                record.ServiceHistory.Add(new ServiceHistoryEntry
                {
                    Timestamp = now,
                    EventType = "retirement",
                    Summary = $"Honorably retired from {record.Division} ({record.Subunit}) at rank {record.Rank}. Knightly standing and credentials retained."
                });
                break;
            }
            case "set_knight_affiliation":
            {
                var orderId = GetStr(payload, "orderId");
                var orderName = GetStr(payload, "orderName");
                var knightRank = GetStr(payload, "knightlyRank");
                if (string.IsNullOrWhiteSpace(orderName)) throw new ArgumentException("orderName is required.");
                record.KnightAffiliation = new KnightAffiliationRecord
                {
                    OrderId = string.IsNullOrWhiteSpace(orderId) ? "order_custom" : orderId,
                    OrderName = orderName,
                    KnightlyRank = string.IsNullOrWhiteSpace(knightRank) ? "Knight-Errant" : knightRank,
                    IsActive = true,
                    VowsNote = GetStr(payload, "vowsNote"),
                    ConferredAt = now
                };
                record.ServiceHistory.Add(new ServiceHistoryEntry
                {
                    Timestamp = now,
                    EventType = "chivalric",
                    Summary = $"Recorded independent knightly affiliation: {record.KnightAffiliation.OrderName} ({record.KnightAffiliation.KnightlyRank})."
                });
                break;
            }
            case "add_education":
            {
                var cred = GetStr(payload, "credential");
                if (string.IsNullOrWhiteSpace(cred)) throw new ArgumentException("credential is required.");
                if (!record.EducationCredentials.Contains(cred, StringComparer.OrdinalIgnoreCase))
                    record.EducationCredentials.Add(cred);
                record.ServiceHistory.Add(new ServiceHistoryEntry { Timestamp = now, EventType = "education", Summary = $"Recorded credential: {cred}." });
                break;
            }
            default:
                throw new ArgumentException($"Unsupported personnel action '{action}'.");
        }

        record.UpdatedAt = now;
        InsertOrReplaceRecord(db, record);
        return record;
    }

    public List<DutyAssignmentRecord> GetAssignments(int clearanceLevel, bool isAdmin, string? citizenKey = null, string? division = null)
    {
        using var db = Open();
        using var cmd = db.CreateCommand();
        var clauses = new List<string>();
        if (!string.IsNullOrWhiteSpace(citizenKey))
        {
            clauses.Add("CitizenKey = $ck");
            cmd.Parameters.AddWithValue("$ck", citizenKey.Trim());
        }
        if (!string.IsNullOrWhiteSpace(division))
        {
            clauses.Add("Division = $div");
            cmd.Parameters.AddWithValue("$div", division.Trim());
        }
        if (!isAdmin && clearanceLevel < 5)
        {
            clauses.Add("Division != 'Blackout'");
            clauses.Add("MinClearance <= $cl");
            cmd.Parameters.AddWithValue("$cl", Math.Max(1, clearanceLevel));
        }

        cmd.CommandText = "SELECT * FROM DgaDutyAssignments"
            + (clauses.Count > 0 ? " WHERE " + string.Join(" AND ", clauses) : "")
            + " ORDER BY UpdatedAt DESC";

        var list = new List<DutyAssignmentRecord>();
        using var reader = cmd.ExecuteReader();
        while (reader.Read())
        {
            list.Add(ReadAssignment(reader));
        }
        return list;
    }

    public DutyAssignmentRecord CreateAssignment(DutyAssignmentRecord input)
    {
        if (string.IsNullOrWhiteSpace(input.Title))
            throw new ArgumentException("Assignment title is required.");

        var now = DateTimeOffset.UtcNow.ToString("O");
        var assignment = new DutyAssignmentRecord
        {
            Id = string.IsNullOrWhiteSpace(input.Id) ? $"duty-{Guid.NewGuid():N}"[..16] : input.Id.Trim(),
            CitizenKey = string.IsNullOrWhiteSpace(input.CitizenKey) ? "citizen_active" : input.CitizenKey.Trim(),
            AssigneeName = string.IsNullOrWhiteSpace(input.AssigneeName) ? "Assigned Personnel" : input.AssigneeName.Trim(),
            Division = string.IsNullOrWhiteSpace(input.Division) ? "ArmedForces" : input.Division.Trim(),
            Subunit = string.IsNullOrWhiteSpace(input.Subunit) ? "Land" : input.Subunit.Trim(),
            Title = input.Title.Trim(),
            Category = string.IsNullOrWhiteSpace(input.Category) ? "routine" : input.Category.Trim(),
            Briefing = input.Briefing?.Trim() ?? string.Empty,
            Status = "briefed",
            MinClearance = Math.Clamp(input.MinClearance <= 0 ? 1 : input.MinClearance, 1, 5),
            CreatedAt = now,
            UpdatedAt = now
        };

        using var db = Open();
        if (LoadAssignmentById(db, assignment.Id) is not null) throw new ArgumentException("This duty order already exists.");
        InsertOrReplaceAssignment(db, assignment);
        return assignment;
    }

    public DutyAssignmentRecord AdvanceAssignment(string assignmentId, string action, string? reportText = null, string? supervisorNotes = null, int meritAwarded = 25, ActingAuthorization? actor = null)
    {
        using var db = Open();
        // A write reservation serializes retries across service instances, not just UI clicks.
        using var begin = db.CreateCommand();
        begin.CommandText = "BEGIN IMMEDIATE";
        begin.ExecuteNonQuery();
        DutyAssignmentRecord item;
        bool approved = false;
        try
        {
            item = LoadAssignmentById(db, assignmentId)
                ?? throw new KeyNotFoundException($"Duty assignment '{assignmentId}' not found.");
            action = action.ToLowerInvariant();
            if (actor is not null)
            {
                if (actor.ClearanceLevel < item.MinClearance) throw new UnauthorizedAccessException("Insufficient clearance for this duty order.");
                var review = action is "approve" or "request_revision";
                if (review && (!actor.IsAdmin && actor.ClearanceLevel < 4 || actor.CitizenKey == item.CitizenKey))
                    throw new UnauthorizedAccessException("An independent supervisor with clearance 4 or higher must review this report.");
                if (!review && actor.CitizenKey != item.CitizenKey && !actor.IsAdmin)
                    throw new UnauthorizedAccessException("Only the assigned citizen or command may perform this duty.");
            }
            // An approval retry returns its original receipt without issuing more merit/events.
            if (action == "approve" && item.Status == "approved")
            {
                using var done = db.CreateCommand(); done.CommandText = "COMMIT"; done.ExecuteNonQuery();
                return item;
            }
            var allowed = action switch
            {
                "start" => item.Status is "briefed" or "revision_requested",
                "submit" => item.Status == "in_progress",
                "approve" or "request_revision" => item.Status == "submitted",
                _ => false
            };
            if (!allowed) throw new ArgumentException($"Cannot {action} a duty order in {item.Status} status.");
            if(action=="start")
            {
                using var occupied=db.CreateCommand();occupied.CommandText="SELECT COUNT(*) FROM DgaDutyAssignments WHERE CitizenKey=$ck AND Status='in_progress' AND Id!=$id";
                occupied.Parameters.AddWithValue("$ck",item.CitizenKey);occupied.Parameters.AddWithValue("$id",item.Id);
                if(Convert.ToInt32(occupied.ExecuteScalar())>0)throw new ArgumentException("This citizen already has an active duty order.");
            }
            if (action == "submit" && string.IsNullOrWhiteSpace(reportText)) throw new ArgumentException("A completed duty report is required.");
            if (action == "request_revision" && string.IsNullOrWhiteSpace(supervisorNotes)) throw new ArgumentException("Describe the required revision.");
            item.Status = action switch { "start" => "in_progress", "submit" => "submitted", "approve" => "approved", _ => "revision_requested" };
            if (action == "submit") item.ReportText = reportText!.Trim();
            if (!string.IsNullOrWhiteSpace(supervisorNotes)) item.SupervisorNotes = supervisorNotes.Trim();
            if (action == "approve")
            {
                item.MeritAwarded = Math.Clamp(meritAwarded, 0, 100);
                if (LoadRecordByIdOrCitizen(db, null, item.CitizenKey) is null) throw new ArgumentException("The assignee needs a service record before merit can be awarded.");
                AwardMeritToCitizen(db, item.CitizenKey, item.MeritAwarded, $"Approved duty order: {item.Title} [{item.Id}]");
                approved = true;
            }
            item.UpdatedAt = DateTimeOffset.UtcNow.ToString("O");
            InsertOrReplaceAssignment(db, item);
            using var commit = db.CreateCommand(); commit.CommandText = "COMMIT"; commit.ExecuteNonQuery();
        }
        catch
        {
            using var rollback = db.CreateCommand(); rollback.CommandText = "ROLLBACK"; rollback.ExecuteNonQuery();
            throw;
        }
        if (approved) _livingWorld?.RecordInstitutionalEvent(
            $"Duty Completed: {item.Title}", "institutional",
            $"{item.AssigneeName} ({item.Division}/{item.Subunit}) completed '{item.Title}' [{item.Id}] (+{item.MeritAwarded} merit).");
        return item;
    }

    public List<GovernmentDirectiveRecord> GetDirectives()
    {
        using var db = Open();
        using var cmd = db.CreateCommand();
        cmd.CommandText = "SELECT * FROM DgaGovernmentDirectives ORDER BY UpdatedAt DESC";
        var list = new List<GovernmentDirectiveRecord>();
        using var reader = cmd.ExecuteReader();
        while (reader.Read())
        {
            list.Add(ReadDirective(reader));
        }
        return list;
    }

    public GovernmentDirectiveRecord UpsertDirective(GovernmentDirectiveRecord input)
    {
        if (string.IsNullOrWhiteSpace(input.Title))
            throw new ArgumentException("Directive title is required.");

        var now = DateTimeOffset.UtcNow.ToString("O");
        using var db = Open();
        var existing = string.IsNullOrWhiteSpace(input.Id) ? null : LoadDirectiveById(db, input.Id);

        var changed=existing is null || existing.Status!=(string.IsNullOrWhiteSpace(input.Status)?"ratified":input.Status.Trim().ToLowerInvariant()) || existing.Title!=input.Title.Trim() || existing.ImpactSummary!=input.ImpactSummary;
        if(input.BudgetCost<0)throw new ArgumentException("Budget cost cannot be negative.");
        if(!string.IsNullOrWhiteSpace(input.Status)&&!new[]{"proposed","ratified","deferred","revoked"}.Contains(input.Status.Trim().ToLowerInvariant()))throw new ArgumentException("Unknown directive status.");
        var record = existing ?? new GovernmentDirectiveRecord
        {
            Id = string.IsNullOrWhiteSpace(input.Id) ? $"dir-{Guid.NewGuid():N}"[..16] : input.Id.Trim(),
            Code = string.IsNullOrWhiteSpace(input.Code) ? $"DGA-DIR-{DateTimeOffset.UtcNow:yyyyMMdd}" : input.Code.Trim(),
            CreatedAt = now
        };

        record.Title = input.Title.Trim();
        record.Ministry = string.IsNullOrWhiteSpace(input.Ministry) ? record.Ministry : input.Ministry.Trim();
        record.Category = string.IsNullOrWhiteSpace(input.Category) ? record.Category : input.Category.Trim();
        record.ImpactSummary = input.ImpactSummary?.Trim() ?? record.ImpactSummary;
        record.BudgetCost = input.BudgetCost;
        record.Status = string.IsNullOrWhiteSpace(input.Status) ? "ratified" : input.Status.Trim().ToLowerInvariant();
        record.RatifiedBy = string.IsNullOrWhiteSpace(input.RatifiedBy) ? record.RatifiedBy : input.RatifiedBy.Trim();
        record.Notes = input.Notes?.Trim() ?? record.Notes;
        record.UpdatedAt = now;

        InsertOrReplaceDirective(db, record);

        if (record.Status == "ratified" && changed)
        {
            _livingWorld?.RecordInstitutionalEvent(
                $"Directive Ratified: {record.Title}",
                "government",
                $"{record.Ministry} ratified '{record.Title}' ({record.Code}). {record.ImpactSummary}");
        }

        return record;
    }

    public (List<CitizenServiceRecord> Personnel, List<DutyAssignmentRecord> Assignments) GetAuthorizedSummaryForMai(
        string citizenKey, int clearanceLevel, bool isAdmin)
    {
        var personnel = GetPersonnel(clearanceLevel, isAdmin, citizenKey: null);
        var assignments = GetAssignments(clearanceLevel, isAdmin, citizenKey: null);
        // Prioritize citizen's own records if present, otherwise return authorized institutional summary
        var ownPersonnel = personnel.Where(p => string.Equals(p.CitizenKey, citizenKey, StringComparison.OrdinalIgnoreCase)).ToList();
        var ownAssignments = assignments.Where(a => string.Equals(a.CitizenKey, citizenKey, StringComparison.OrdinalIgnoreCase)).ToList();
        return (
            ownPersonnel.Count > 0 ? ownPersonnel : personnel.Take(5).ToList(),
            ownAssignments.Count > 0 ? ownAssignments : assignments.Take(5).ToList()
        );
    }

    // -------------------------------------------------------------------------
    // HTTP Route Handler (/api/dga/*)
    // -------------------------------------------------------------------------

    public async Task<bool> Handle(HttpListenerContext context, string relPath)
    {
        if (!relPath.Equals("api/dga", StringComparison.OrdinalIgnoreCase) &&
            !relPath.StartsWith("api/dga/", StringComparison.OrdinalIgnoreCase))
        {
            return false;
        }

        context.Response.Headers["X-Content-Type-Options"] = "nosniff";
        if (!IsAllowedLocalRequest(context.Request))
        {
            await Reply(context.Response, 403, new { error = "Local origin required for DGA institutional routes." });
            return true;
        }

        if (context.Request.HttpMethod == "OPTIONS")
        {
            ApplyLocalCors(context);
            context.Response.StatusCode = 204;
            context.Response.Close();
            return true;
        }

        ApplyLocalCors(context);

        var sub = relPath.Length > "api/dga".Length ? relPath["api/dga".Length..].TrimStart('/').ToLowerInvariant() : "overview";
        var method = context.Request.HttpMethod.ToUpperInvariant();
        var query = context.Request.QueryString;
        string? citizenKey = query["citizenKey"];
        string? division = query["division"];

        try
        {
            // Authorization is derived from the acting citizen's stored service record.
            // Query-supplied clearance/isAdmin values are ignored so the backend can
            // independently enforce restricted information and progression.
            var authorization = ResolveActingAuthorization(citizenKey);
            int clearance = authorization.ClearanceLevel;
            bool isAdmin = authorization.IsAdmin;

            switch (sub)
            {
                case "work":
                {
                    if (method == "GET") { await Reply(context.Response, 200, GetWorkSnapshot(authorization)); return true; }
                    if (method == "POST")
                    {
                        using var doc = await ReadJsonDocumentAsync(context.Request);
                        var root = doc.RootElement;
                        if(GetStr(root,"action")=="link-case")
                        {
                            LinkDutyCase(GetStr(root,"assignmentId"),GetStr(root,"caseId"),authorization);
                            await Reply(context.Response,200,new {saved=true});return true;
                        }
                        if(GetStr(root,"action")=="register-canonical")
                        {
                            var record=RegisterCanonicalPersonnel(GetStr(root,"canonicalCitizenKey"),authorization);
                            await Reply(context.Response,200,new {record});return true;
                        }
                        var result = IssueSourceWork(GetStr(root,"sourceId"), GetStr(root,"sourceKind"), GetStr(root,"assigneeKey"), GetStr(root,"caseId"),
                            root.TryGetProperty("autonomous",out var automatic) && automatic.ValueKind == JsonValueKind.True, authorization);
                        await Reply(context.Response, 200, result); return true;
                    }
                    await Reply(context.Response,405,new {error="Method not allowed."}); return true;
                }
                case "overview":
                {
                    var personnel = GetPersonnel(clearance, isAdmin, citizenKey, division);
                    var assignments = GetAssignments(clearance, isAdmin, citizenKey, division);
                    var directives = GetDirectives();
                    var visibleSubunits = DgaInstitutionalCatalog.DgaSubunits
                        .Where(s => isAdmin || clearance >= s.MinClearance)
                        .ToArray();

                    await Reply(context.Response, 200, new
                    {
                        workingNames = new
                        {
                            jointDefenseCommand = DgaInstitutionalCatalog.JointDefenseCommandLabel,
                            royalGuardCouncil = DgaInstitutionalCatalog.RoyalGuardCouncilLabel,
                            chivalricCouncil = DgaInstitutionalCatalog.ChivalricCouncilLabel
                        },
                        subunits = visibleSubunits,
                        armedForcesBranches = DgaInstitutionalCatalog.ArmedForcesBranches,
                        enlistedRanks = DgaInstitutionalCatalog.EnlistedRanks,
                        officerRanks = DgaInstitutionalCatalog.OfficerRanks,
                        counts = new
                        {
                            activePersonnel = personnel.Count(p => p.Status == "active"),
                            openAssignments = assignments.Count(a => a.Status is "briefed" or "in_progress" or "submitted" or "revision_requested"),
                            ratifiedDirectives = directives.Count(d => d.Status == "ratified"),
                            blackoutAccess = isAdmin || clearance >= 5
                        },
                        personnel,
                        assignments,
                        directives
                    });
                    return true;
                }

                case "personnel":
                {
                    if (method == "GET")
                    {
                        await Reply(context.Response, 200, new { personnel = GetPersonnel(clearance, isAdmin, citizenKey, division) });
                        return true;
                    }
                    if (method == "POST")
                    {
                        var body = await ReadJsonAsync<CitizenServiceRecord>(context.Request);
                        if (body is null) { await Reply(context.Response, 400, new { error = "Invalid personnel payload." }); return true; }
                        if (string.Equals(body.Division, "Blackout", StringComparison.OrdinalIgnoreCase) && !isAdmin && clearance < 5)
                        {
                            await Reply(context.Response, 403, new { error = "Clearance Level 5 or Admin authorization required for Blackout records." });
                            return true;
                        }
                        var prior=GetPersonnel(5,true,body.CitizenKey).FirstOrDefault();
                        if(!isAdmin&&(body.ClearanceLevel>clearance||body.CitizenKey!=authorization.CitizenKey&&clearance<4))
                        {await Reply(context.Response,403,new {error="Command authority is required to grant clearance or enroll other citizens."});return true;}
                        if(!isAdmin&&prior is not null&&(body.ClearanceLevel!=prior.ClearanceLevel||body.Rank!=prior.Rank))
                        {await Reply(context.Response,403,new {error="Use the independent promotion workflow to change rank or clearance."});return true;}
                        var saved = UpsertPersonnel(body);
                        await Reply(context.Response, 200, new { record = saved });
                        return true;
                    }
                    if (method == "PATCH")
                    {
                        using var doc = await ReadJsonDocumentAsync(context.Request);
                        var root = doc.RootElement;
                        var id = GetStr(root, "id");
                        if (string.IsNullOrWhiteSpace(id)) id = GetStr(root, "citizenKey");
                        var action = GetStr(root, "action");
                        if (string.IsNullOrWhiteSpace(id) || string.IsNullOrWhiteSpace(action))
                        {
                            await Reply(context.Response, 400, new { error = "id (or citizenKey) and action are required." });
                            return true;
                        }
                        var existingTarget = GetPersonnel(5, true).FirstOrDefault(p => p.Id == id || p.CitizenKey == id);
                        if (existingTarget is not null && !isAdmin && (string.Equals(existingTarget.Division, "Blackout", StringComparison.OrdinalIgnoreCase) || existingTarget.ClearanceLevel > clearance))
                        {
                            await Reply(context.Response, 403, new { error = "Insufficient clearance to modify this service record." });
                            return true;
                        }
                        if (!isAdmin && clearance < 5 && string.Equals(GetStr(root, "division"), "Blackout", StringComparison.OrdinalIgnoreCase))
                        {
                            await Reply(context.Response, 403, new { error = "Clearance Level 5 or Admin authorization required to transfer into Blackout." });
                            return true;
                        }
                        var updated = PatchPersonnel(id, action, root, authorization);
                        await Reply(context.Response, 200, new { record = updated });
                        return true;
                    }
                    await Reply(context.Response, 405, new { error = "Method not allowed." });
                    return true;
                }

                case "assignments":
                {
                    if (method == "GET")
                    {
                        await Reply(context.Response, 200, new { assignments = GetAssignments(clearance, isAdmin, citizenKey, division) });
                        return true;
                    }
                    if (method == "POST")
                    {
                        var body = await ReadJsonAsync<DutyAssignmentRecord>(context.Request);
                        if (body is null) { await Reply(context.Response, 400, new { error = "Invalid assignment payload." }); return true; }
                        if ((string.Equals(body.Division, "Blackout", StringComparison.OrdinalIgnoreCase) || body.MinClearance >= 5) && !isAdmin && clearance < 5)
                        {
                            await Reply(context.Response, 403, new { error = "Clearance Level 5 required to issue Blackout or Special Access orders." });
                            return true;
                        }
                        var created = CreateAssignment(body);
                        await Reply(context.Response, 200, new { assignment = created });
                        return true;
                    }
                    if (method == "PATCH")
                    {
                        using var doc = await ReadJsonDocumentAsync(context.Request);
                        var root = doc.RootElement;
                        var id = GetStr(root, "id");
                        var action = GetStr(root, "action");
                        if (string.IsNullOrWhiteSpace(id) || string.IsNullOrWhiteSpace(action))
                        {
                            await Reply(context.Response, 400, new { error = "id and action are required." });
                            return true;
                        }
                        var existingOrder = GetAssignments(5, true).FirstOrDefault(a => a.Id == id);
                        if (existingOrder is not null && !isAdmin && (string.Equals(existingOrder.Division, "Blackout", StringComparison.OrdinalIgnoreCase) || existingOrder.MinClearance > clearance))
                        {
                            await Reply(context.Response, 403, new { error = "Insufficient clearance to modify this duty assignment." });
                            return true;
                        }
                        int merit = root.TryGetProperty("meritAwarded", out var m) && m.ValueKind == JsonValueKind.Number ? m.GetInt32() : 25;
                        var updated = AdvanceAssignment(id, action, GetStr(root, "reportText"), GetStr(root, "supervisorNotes"), merit, authorization);
                        await Reply(context.Response, 200, new { assignment = updated });
                        return true;
                    }
                    await Reply(context.Response, 405, new { error = "Method not allowed." });
                    return true;
                }

                case "directives":
                {
                    if (method == "GET")
                    {
                        await Reply(context.Response, 200, new { directives = GetDirectives() });
                        return true;
                    }
                    if (method == "POST")
                    {
                        var body = await ReadJsonAsync<GovernmentDirectiveRecord>(context.Request);
                        if (body is null) { await Reply(context.Response, 400, new { error = "Invalid directive payload." }); return true; }
                        if(!isAdmin&&clearance<4){await Reply(context.Response,403,new {error="Executive clearance is required to issue directives."});return true;}
                        body.RatifiedBy=authorization.CitizenKey;
                        var saved = UpsertDirective(body);
                        await Reply(context.Response, 200, new { directive = saved });
                        return true;
                    }
                    await Reply(context.Response, 405, new { error = "Method not allowed." });
                    return true;
                }

                case "liaison/royal":
                {
                    var royalAndKnightPersonnel = GetPersonnel(clearance, isAdmin)
                        .Where(p => string.Equals(p.Division, "RoyalGuard", StringComparison.OrdinalIgnoreCase)
                                 || string.Equals(p.Subunit, "PSD", StringComparison.OrdinalIgnoreCase)
                                 || p.KnightAffiliation is not null)
                        .ToList();

                    await Reply(context.Response, 200, new
                    {
                        royalGuardCouncilLabel = DgaInstitutionalCatalog.RoyalGuardCouncilLabel,
                        chivalricCouncilLabel = DgaInstitutionalCatalog.ChivalricCouncilLabel,
                        federatedModelSummary = "Each of the eight realms maintains an independent sovereign Royal Guard. Shared standards are coordinated voluntarily through the Royal Guard Council and Shield PSD liaison without subordinating realm guards to DGA.",
                        regentHallCollege = new
                        {
                            collegeId = "rhu-valiant",
                            name = "Valiant College of Chivalry",
                            schools = new[]
                            {
                                new { pathId = "rhu-path-knight", school = "School of Knightly Orders", degrees = new[] { "Chivalric Service", "Knight Laureate" } },
                                new { pathId = "rhu-path-guard", school = "School of Royal Protection & Guard Service", degrees = new[] { "Royal Protection", "Crown Guardian Laureate" } }
                            }
                        },
                        realmGuards = DgaInstitutionalCatalog.FederatedRoyalGuards,
                        knightOrders = DgaInstitutionalCatalog.KnightOrders,
                        liaisonPersonnel = royalAndKnightPersonnel
                    });
                    return true;
                }

                default:
                    await Reply(context.Response, 404, new { error = $"Unknown DGA institutional route '{sub}'." });
                    return true;
            }
        }
        catch (KeyNotFoundException ex)
        {
            await Reply(context.Response, 404, new { error = ex.Message });
            return true;
        }
        catch (UnauthorizedAccessException ex)
        {
            await Reply(context.Response, 403, new { error = ex.Message });
            return true;
        }
        catch (ArgumentException ex)
        {
            await Reply(context.Response, 400, new { error = ex.Message });
            return true;
        }
        catch (Exception ex)
        {
            await Reply(context.Response, 500, new { error = ex.Message });
            return true;
        }
    }

    // -------------------------------------------------------------------------
    // SQLite Helpers
    // -------------------------------------------------------------------------

    private static void InsertOrReplaceRecord(SqliteConnection db, CitizenServiceRecord r)
    {
        using var cmd = db.CreateCommand();
        cmd.CommandText = """
            INSERT OR REPLACE INTO DgaServiceRecords
            (Id, CitizenKey, DisplayName, HomeRealm, EmployerOrgId, Division, Subunit, OccupationalField, Rank,
             ClearanceLevel, ArcaneIntegration, QualificationsJson, KnightAffiliationJson, EducationCredentialsJson,
             Status, MeritPoints, ServiceHistoryJson, UpdatedAt)
            VALUES
            ($id, $ck, $dn, $hr, $emp, $div, $sub, $occ, $rank,
             $cl, $arc, $quals, $knight, $edu, $st, $merit, $hist, $upd)
            """;
        cmd.Parameters.AddWithValue("$id", r.Id);
        cmd.Parameters.AddWithValue("$ck", r.CitizenKey);
        cmd.Parameters.AddWithValue("$dn", r.DisplayName);
        cmd.Parameters.AddWithValue("$hr", r.HomeRealm);
        cmd.Parameters.AddWithValue("$emp", r.EmployerOrgId);
        cmd.Parameters.AddWithValue("$div", r.Division);
        cmd.Parameters.AddWithValue("$sub", r.Subunit);
        cmd.Parameters.AddWithValue("$occ", r.OccupationalField);
        cmd.Parameters.AddWithValue("$rank", r.Rank);
        cmd.Parameters.AddWithValue("$cl", r.ClearanceLevel);
        cmd.Parameters.AddWithValue("$arc", r.ArcaneIntegration);
        cmd.Parameters.AddWithValue("$quals", JsonSerializer.Serialize(r.Qualifications, JsonOptions));
        cmd.Parameters.AddWithValue("$knight", r.KnightAffiliation is null ? DBNull.Value : JsonSerializer.Serialize(r.KnightAffiliation, JsonOptions));
        cmd.Parameters.AddWithValue("$edu", JsonSerializer.Serialize(r.EducationCredentials, JsonOptions));
        cmd.Parameters.AddWithValue("$st", r.Status);
        cmd.Parameters.AddWithValue("$merit", r.MeritPoints);
        cmd.Parameters.AddWithValue("$hist", JsonSerializer.Serialize(r.ServiceHistory, JsonOptions));
        cmd.Parameters.AddWithValue("$upd", r.UpdatedAt);
        cmd.ExecuteNonQuery();
    }

    private static CitizenServiceRecord? LoadRecordByIdOrCitizen(SqliteConnection db, string? id, string? citizenKey)
    {
        using var cmd = db.CreateCommand();
        cmd.CommandText = "SELECT * FROM DgaServiceRecords WHERE Id = $id OR CitizenKey = $ck LIMIT 1";
        cmd.Parameters.AddWithValue("$id", id ?? string.Empty);
        cmd.Parameters.AddWithValue("$ck", citizenKey ?? string.Empty);
        using var reader = cmd.ExecuteReader();
        return reader.Read() ? ReadServiceRecord(reader) : null;
    }

    private static CitizenServiceRecord ReadServiceRecord(SqliteDataReader r)
    {
        var knightJson = r.IsDBNull(r.GetOrdinal("KnightAffiliationJson")) ? null : r.GetString(r.GetOrdinal("KnightAffiliationJson"));
        return new CitizenServiceRecord
        {
            Id = r.GetString(r.GetOrdinal("Id")),
            CitizenKey = r.GetString(r.GetOrdinal("CitizenKey")),
            DisplayName = r.GetString(r.GetOrdinal("DisplayName")),
            HomeRealm = r.GetString(r.GetOrdinal("HomeRealm")),
            EmployerOrgId = r.GetString(r.GetOrdinal("EmployerOrgId")),
            Division = r.GetString(r.GetOrdinal("Division")),
            Subunit = r.GetString(r.GetOrdinal("Subunit")),
            OccupationalField = r.GetString(r.GetOrdinal("OccupationalField")),
            Rank = r.GetString(r.GetOrdinal("Rank")),
            ClearanceLevel = r.GetInt32(r.GetOrdinal("ClearanceLevel")),
            ArcaneIntegration = r.GetString(r.GetOrdinal("ArcaneIntegration")),
            Qualifications = DeserializeList<string>(r.GetString(r.GetOrdinal("QualificationsJson"))),
            KnightAffiliation = string.IsNullOrWhiteSpace(knightJson) ? null : JsonSerializer.Deserialize<KnightAffiliationRecord>(knightJson, JsonOptions),
            EducationCredentials = DeserializeList<string>(r.GetString(r.GetOrdinal("EducationCredentialsJson"))),
            Status = r.GetString(r.GetOrdinal("Status")),
            MeritPoints = r.GetInt32(r.GetOrdinal("MeritPoints")),
            ServiceHistory = DeserializeList<ServiceHistoryEntry>(r.GetString(r.GetOrdinal("ServiceHistoryJson"))),
            UpdatedAt = r.GetString(r.GetOrdinal("UpdatedAt"))
        };
    }

    private static void InsertOrReplaceAssignment(SqliteConnection db, DutyAssignmentRecord a)
    {
        using var cmd = db.CreateCommand();
        cmd.CommandText = """
            INSERT OR REPLACE INTO DgaDutyAssignments
            (Id, CitizenKey, AssigneeName, Division, Subunit, Title, Category, Briefing, Status,
             MinClearance, ReportText, SupervisorNotes, MeritAwarded, CreatedAt, UpdatedAt)
            VALUES
            ($id, $ck, $an, $div, $sub, $title, $cat, $brief, $st, $cl, $rep, $notes, $merit, $crt, $upd)
            """;
        cmd.Parameters.AddWithValue("$id", a.Id);
        cmd.Parameters.AddWithValue("$ck", a.CitizenKey);
        cmd.Parameters.AddWithValue("$an", a.AssigneeName);
        cmd.Parameters.AddWithValue("$div", a.Division);
        cmd.Parameters.AddWithValue("$sub", a.Subunit);
        cmd.Parameters.AddWithValue("$title", a.Title);
        cmd.Parameters.AddWithValue("$cat", a.Category);
        cmd.Parameters.AddWithValue("$brief", a.Briefing);
        cmd.Parameters.AddWithValue("$st", a.Status);
        cmd.Parameters.AddWithValue("$cl", a.MinClearance);
        cmd.Parameters.AddWithValue("$rep", a.ReportText);
        cmd.Parameters.AddWithValue("$notes", a.SupervisorNotes);
        cmd.Parameters.AddWithValue("$merit", a.MeritAwarded);
        cmd.Parameters.AddWithValue("$crt", a.CreatedAt);
        cmd.Parameters.AddWithValue("$upd", a.UpdatedAt);
        cmd.ExecuteNonQuery();
    }

    private static DutyAssignmentRecord? LoadAssignmentById(SqliteConnection db, string id)
    {
        using var cmd = db.CreateCommand();
        cmd.CommandText = "SELECT * FROM DgaDutyAssignments WHERE Id = $id LIMIT 1";
        cmd.Parameters.AddWithValue("$id", id);
        using var reader = cmd.ExecuteReader();
        return reader.Read() ? ReadAssignment(reader) : null;
    }

    private static DutyAssignmentRecord ReadAssignment(SqliteDataReader r) => new()
    {
        Id = r.GetString(r.GetOrdinal("Id")),
        CitizenKey = r.GetString(r.GetOrdinal("CitizenKey")),
        AssigneeName = r.GetString(r.GetOrdinal("AssigneeName")),
        Division = r.GetString(r.GetOrdinal("Division")),
        Subunit = r.GetString(r.GetOrdinal("Subunit")),
        Title = r.GetString(r.GetOrdinal("Title")),
        Category = r.GetString(r.GetOrdinal("Category")),
        Briefing = r.GetString(r.GetOrdinal("Briefing")),
        Status = r.GetString(r.GetOrdinal("Status")),
        MinClearance = r.GetInt32(r.GetOrdinal("MinClearance")),
        ReportText = r.GetString(r.GetOrdinal("ReportText")),
        SupervisorNotes = r.GetString(r.GetOrdinal("SupervisorNotes")),
        MeritAwarded = r.GetInt32(r.GetOrdinal("MeritAwarded")),
        CreatedAt = r.GetString(r.GetOrdinal("CreatedAt")),
        UpdatedAt = r.GetString(r.GetOrdinal("UpdatedAt"))
    };

    private static void AwardMeritToCitizen(SqliteConnection db, string citizenKey, int merit, string summary)
    {
        var rec = LoadRecordByIdOrCitizen(db, null, citizenKey);
        if (rec is null) return;
        rec.MeritPoints += merit;
        rec.ServiceHistory.Add(new ServiceHistoryEntry
        {
            Timestamp = DateTimeOffset.UtcNow.ToString("O"),
            EventType = "commendation",
            Summary = $"{summary} (+{merit} merit)"
        });
        rec.UpdatedAt = DateTimeOffset.UtcNow.ToString("O");
        InsertOrReplaceRecord(db, rec);
    }

    private static void InsertOrReplaceDirective(SqliteConnection db, GovernmentDirectiveRecord d)
    {
        using var cmd = db.CreateCommand();
        cmd.CommandText = """
            INSERT OR REPLACE INTO DgaGovernmentDirectives
            (Id, Code, Title, Ministry, Category, ImpactSummary, BudgetCost, Status, RatifiedBy, Notes, CreatedAt, UpdatedAt)
            VALUES
            ($id, $code, $title, $min, $cat, $imp, $cost, $st, $rat, $notes, $crt, $upd)
            """;
        cmd.Parameters.AddWithValue("$id", d.Id);
        cmd.Parameters.AddWithValue("$code", d.Code);
        cmd.Parameters.AddWithValue("$title", d.Title);
        cmd.Parameters.AddWithValue("$min", d.Ministry);
        cmd.Parameters.AddWithValue("$cat", d.Category);
        cmd.Parameters.AddWithValue("$imp", d.ImpactSummary);
        cmd.Parameters.AddWithValue("$cost", d.BudgetCost);
        cmd.Parameters.AddWithValue("$st", d.Status);
        cmd.Parameters.AddWithValue("$rat", d.RatifiedBy);
        cmd.Parameters.AddWithValue("$notes", d.Notes);
        cmd.Parameters.AddWithValue("$crt", d.CreatedAt);
        cmd.Parameters.AddWithValue("$upd", d.UpdatedAt);
        cmd.ExecuteNonQuery();
    }

    private static GovernmentDirectiveRecord? LoadDirectiveById(SqliteConnection db, string id)
    {
        using var cmd = db.CreateCommand();
        cmd.CommandText = "SELECT * FROM DgaGovernmentDirectives WHERE Id = $id LIMIT 1";
        cmd.Parameters.AddWithValue("$id", id);
        using var reader = cmd.ExecuteReader();
        return reader.Read() ? ReadDirective(reader) : null;
    }

    private static GovernmentDirectiveRecord ReadDirective(SqliteDataReader r) => new()
    {
        Id = r.GetString(r.GetOrdinal("Id")),
        Code = r.GetString(r.GetOrdinal("Code")),
        Title = r.GetString(r.GetOrdinal("Title")),
        Ministry = r.GetString(r.GetOrdinal("Ministry")),
        Category = r.GetString(r.GetOrdinal("Category")),
        ImpactSummary = r.GetString(r.GetOrdinal("ImpactSummary")),
        BudgetCost = r.GetInt64(r.GetOrdinal("BudgetCost")),
        Status = r.GetString(r.GetOrdinal("Status")),
        RatifiedBy = r.GetString(r.GetOrdinal("RatifiedBy")),
        Notes = r.GetString(r.GetOrdinal("Notes")),
        CreatedAt = r.GetString(r.GetOrdinal("CreatedAt")),
        UpdatedAt = r.GetString(r.GetOrdinal("UpdatedAt"))
    };

    private static List<T> DeserializeList<T>(string json)
    {
        try { return JsonSerializer.Deserialize<List<T>>(json, JsonOptions) ?? new List<T>(); }
        catch { return new List<T>(); }
    }

    private static string ResolveNextRank(string currentRank)
    {
        var enlistedIdx = Array.FindIndex(DgaInstitutionalCatalog.EnlistedRanks, r => r.Equals(currentRank, StringComparison.OrdinalIgnoreCase));
        if (enlistedIdx >= 0 && enlistedIdx + 1 < DgaInstitutionalCatalog.EnlistedRanks.Length)
            return DgaInstitutionalCatalog.EnlistedRanks[enlistedIdx + 1];

        var officerIdx = Array.FindIndex(DgaInstitutionalCatalog.OfficerRanks, r => r.Equals(currentRank, StringComparison.OrdinalIgnoreCase));
        if (officerIdx >= 0 && officerIdx + 1 < DgaInstitutionalCatalog.OfficerRanks.Length)
            return DgaInstitutionalCatalog.OfficerRanks[officerIdx + 1];

        return currentRank + " (Senior)";
    }

    private static string GetStr(JsonElement obj, string prop)
        => obj.TryGetProperty(prop, out var el) && el.ValueKind == JsonValueKind.String ? (el.GetString() ?? "").Trim() : "";

    private static async Task<T?> ReadJsonAsync<T>(HttpListenerRequest request)
    {
        using var reader = new StreamReader(request.InputStream, request.ContentEncoding ?? Encoding.UTF8);
        var text = await reader.ReadToEndAsync();
        return string.IsNullOrWhiteSpace(text) ? default : JsonSerializer.Deserialize<T>(text, JsonOptions);
    }

    private static async Task<JsonDocument> ReadJsonDocumentAsync(HttpListenerRequest request)
    {
        using var reader = new StreamReader(request.InputStream, request.ContentEncoding ?? Encoding.UTF8);
        var text = await reader.ReadToEndAsync();
        return JsonDocument.Parse(string.IsNullOrWhiteSpace(text) ? "{}" : text);
    }

    private static bool IsAllowedLocalRequest(HttpListenerRequest request)
    {
        if (!request.IsLocal) return false;
        var origin = request.Headers["Origin"];
        if (string.IsNullOrEmpty(origin)) return true;
        var port = request.Url?.Port ?? 5000;
        return Uri.TryCreate(origin, UriKind.Absolute, out var uri)
            && uri.Scheme == "http"
            && (uri.Host == "localhost" || uri.Host == "127.0.0.1" || uri.Host == "[::1]")
            && (uri.Port == port || uri.Port is >= 3000 and <= 3099 || uri.Port is >= 5173 and <= 5199);
    }

    private static void ApplyLocalCors(HttpListenerContext context)
    {
        var origin = context.Request.Headers["Origin"];
        if (!string.IsNullOrEmpty(origin))
        {
            context.Response.Headers["Access-Control-Allow-Origin"] = origin;
            context.Response.Headers["Access-Control-Allow-Methods"] = "GET, POST, PATCH, OPTIONS";
            context.Response.Headers["Access-Control-Allow-Headers"] = "Content-Type";
        }
    }

    private static async Task Reply(HttpListenerResponse response, int statusCode, object payload)
    {
        var bytes = JsonSerializer.SerializeToUtf8Bytes(payload, JsonOptions);
        response.StatusCode = statusCode;
        response.ContentType = "application/json";
        response.ContentLength64 = bytes.Length;
        await response.OutputStream.WriteAsync(bytes, 0, bytes.Length);
        response.OutputStream.Close();
    }
}
