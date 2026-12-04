using System;
using System.Collections.Generic;
using System.Linq;

namespace MiraverseOSx.LivingWorld;

public sealed record CanonicalInstitution(
    string InstitutionId,
    string Name,
    string Domain,
    WorldLocation CampusLocation,
    IReadOnlyList<string> Programs);

public sealed record InstitutionalProject(
    string ProjectId,
    string InstitutionId,
    string Title,
    string LeadCharacterId,
    long CreatedAtMinute,
    List<string> AssistantIds);

public sealed record MusicReleaseRecord(
    string ReleaseId,
    string ArtistCharacterId,
    string LabelInstitutionId,
    string Title,
    long ReleasedAtMinute,
    double InitialRoyaltyCredits,
    double PublicityBoost);

/// <summary>
/// Autonomous institutional operations for Meridion's universities, entertainment studios, and civic bodies
/// (Section 07). Preserves canonical geography (Dawn in dry-land Dawnson, Regent Hall at Angel Bay, Cyberium in Aureline).
/// </summary>
public sealed class InstitutionEngine
{
    private readonly Dictionary<string, CanonicalInstitution> _institutions = new(StringComparer.OrdinalIgnoreCase);
    private readonly Dictionary<string, HashSet<string>> _qualifications = new(StringComparer.Ordinal);
    private readonly List<InstitutionalProject> _projects = new();
    private readonly List<MusicReleaseRecord> _releases = new();

    public IReadOnlyCollection<CanonicalInstitution> Institutions => _institutions.Values;
    public IReadOnlyList<InstitutionalProject> Projects => _projects;
    public IReadOnlyList<MusicReleaseRecord> Releases => _releases;

    public InstitutionEngine()
    {
        RegisterDefaults();
    }

    private void RegisterDefaults()
    {
        Register(new CanonicalInstitution(
            "dawn",
            "Dawn University",
            "dawn.edu",
            new WorldLocation("campus:dawn", "Orynvell", "Dawnson", "Historic Core (Dry Land)", "Dawn Court"),
            new[] { "Sterling College of Law", "Bellmont College of Medicine & Health", "Kingswell College of Justice & Public Service", "Ashford College of Natural & Elemental Sciences" }));

        Register(new CanonicalInstitution(
            "regent",
            "Regent Hall University",
            "regenthall.edu",
            new WorldLocation("campus:regent", "Orynvell", "Angel Bay", "Coastal Cliffs", "Regent Hall"),
            new[] { "Crown Hall College of Sovereignty", "Regent College of Statecraft", "Valiant College of Chivalry", "Windsor Court College of Nobility" }));

        Register(new CanonicalInstitution(
            "cyberium",
            "Cyberium Academy",
            "cyberium.edu",
            new WorldLocation("campus:cyberium", "Orynvell", "Aureline", "Highland Plateau", "Astral Nexus Core"),
            new[] { "Astral Nexus Collegium", "Mechanis Arcana", "Cryptalis Athenaeum" }));

        Register(new CanonicalInstitution(
            "mirorra",
            "Mirorra Studios",
            "mirorra.ent",
            new WorldLocation("studio:mirorra", "Orynvell", "Aureline", "Entertainment District", "Mirorra Studios"),
            new[] { "Music Production", "Film & Casting", "Live Tours" }));
    }

    public void Register(CanonicalInstitution inst) => _institutions[inst.InstitutionId] = inst;

    public CanonicalInstitution? Get(string institutionId)
        => _institutions.TryGetValue(institutionId, out var inst) ? inst : null;

    public void GrantQualification(string characterId, string credential)
    {
        if (!_qualifications.TryGetValue(characterId, out var set))
        {
            set = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            _qualifications[characterId] = set;
        }
        set.Add(credential);
    }

    public bool HasQualification(string characterId, string credential)
        => _qualifications.TryGetValue(characterId, out var set) && set.Contains(credential);

    public IReadOnlyCollection<string> GetQualifications(string characterId)
        => _qualifications.TryGetValue(characterId, out var set) ? set : Array.Empty<string>();

    /// <summary>
    /// Emergent hiring & relocation flow (Spec Section 07 example):
    /// An NPC is hired by an institution, relocates to its campus/district, launches a project,
    /// and optionally emits a non-mandatory PlayerInvitation for assistant recruitment.
    /// </summary>
    public InstitutionalProject HireAndLaunchProject(
        PopulationEngine world,
        string institutionId,
        string characterId,
        string roleTitle,
        double dailySalary,
        string projectTitle,
        bool invitePlayerAsAssistant = false)
    {
        var inst = Get(institutionId) ?? throw new ArgumentException($"Unknown institution '{institutionId}'.");
        var citizen = world.RequireCitizen(characterId);

        world.AssignCareer(citizen.CharacterId, roleTitle, inst.Name, dailySalary, "fixed");
        citizen.Realm = inst.CampusLocation.Realm;
        world.Locations.SetLocation(citizen.CharacterId, inst.CampusLocation);

        var project = new InstitutionalProject(
            Guid.NewGuid().ToString(),
            inst.InstitutionId,
            projectTitle,
            citizen.CharacterId,
            world.Coordinator.Clock.ElapsedMinutes,
            new List<string>());
        _projects.Add(project);

        world.Memory.SetObjectiveFact($"project:{project.ProjectId}", $"{citizen.Name} launched '{projectTitle}' at {inst.Name}");
        world.Memory.RecordMemory(
            citizen.CharacterId,
            MemoryScope.ProfessionalExpertise,
            $"project:{project.ProjectId}",
            $"Appointed {roleTitle} at {inst.Name} and launched {projectTitle}.",
            world.Coordinator.Clock.ElapsedMinutes,
            salience: 0.9);
        world.AddEvent($"{inst.Name} Appointment: {citizen.Name}", "institutional", $"{citizen.Name} joined {inst.Name} as {roleTitle} to lead '{projectTitle}'.");

        if (invitePlayerAsAssistant)
        {
            world.Coordinator.Scheduler.Schedule(new ScheduledWorldEvent(
                $"invite:project:{project.ProjectId}",
                world.Coordinator.Clock.ElapsedMinutes + 30,
                "institution.assistant_invitation",
                EventProtectionClass.PlayerInvitation,
                Payload: new Dictionary<string, object?>
                {
                    ["institutionId"] = inst.InstitutionId,
                    ["projectId"] = project.ProjectId,
                    ["leadCharacterId"] = citizen.CharacterId,
                    ["title"] = $"Research assistant opportunity: {projectTitle}"
                }));
        }

        return project;
    }

    public MusicReleaseRecord PublishMusicRelease(
        PopulationEngine world,
        string artistCharacterId,
        string title,
        double initialRoyaltyCredits = 150.0,
        string labelInstitutionId = "mirorra")
    {
        var artist = world.RequireCitizen(artistCharacterId);
        var release = new MusicReleaseRecord(
            Guid.NewGuid().ToString(),
            artist.CharacterId,
            labelInstitutionId,
            title,
            world.Coordinator.Clock.ElapsedMinutes,
            initialRoyaltyCredits,
            PublicityBoost: 15.0);
        _releases.Add(release);

        if (initialRoyaltyCredits > 0)
        {
            world.Transact(
                artist.CharacterId,
                "royalty",
                initialRoyaltyCredits,
                $"Initial royalties for '{title}'",
                requestId: $"release-royalty:{release.ReleaseId}");
        }

        world.Memory.SetObjectiveFact($"release:{release.ReleaseId}", $"{artist.Name} released '{title}'");
        world.AddEvent($"New Release: {title}", "entertainment", $"{artist.Name} published '{title}' with initial royalties of {initialRoyaltyCredits:0.##} credits.");
        return release;
    }
}
