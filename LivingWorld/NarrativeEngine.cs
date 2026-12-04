using System;
using System.Collections.Generic;
using System.Linq;

namespace MiraverseOSx.LivingWorld;

public sealed record NarrativeConsequence(
    string Domain,
    string Summary,
    long OccurredAtMinute,
    bool IsFinancialHardship = false);

public sealed record MaiOfflineBriefing(
    long FromMinute,
    long ToMinute,
    int IndependentEventsCount,
    int PlayerInvitationsCount,
    int DeferredProtectedDecisionsCount,
    IReadOnlyList<string> Highlights);

/// <summary>
/// Cross-domain causal narrative engine (Section 06) and MAI return-briefing synthesizer (Section 04).
/// Consequences depend on real world state (e.g., wealthy citizens do not suffer hardship on job loss).
/// </summary>
public sealed class NarrativeEngine
{
    private readonly List<NarrativeConsequence> _consequences = new();
    public IReadOnlyList<NarrativeConsequence> Consequences => _consequences;

    public IReadOnlyList<NarrativeConsequence> ProcessGraduation(
        PopulationEngine world,
        string characterId,
        string institutionId,
        string credential)
    {
        var grad = world.RequireCitizen(characterId);
        var now = world.Coordinator.Clock.ElapsedMinutes;
        var results = new List<NarrativeConsequence>();

        world.Institutions.GrantQualification(grad.CharacterId, credential);
        world.Memory.RecordMemory(
            grad.CharacterId,
            MemoryScope.PersonalExperience,
            $"graduation:{credential}",
            $"Graduated with {credential} from {institutionId}.",
            now,
            salience: 0.95);
        world.AddEvent($"Graduation: {grad.Name}", "academic", $"{grad.Name} earned {credential}.");

        results.Add(Record("education", $"{grad.Name} earned credential '{credential}' and unlocked career eligibility.", now));

        // Social celebration boosts affection/trust on outgoing relationships
        foreach (var edge in world.SocialNetwork.OutgoingEdges(grad.CharacterId))
        {
            world.SocialNetwork.RecordInteraction(grad.CharacterId, edge.ToCharacterId, edge.Kind, trustDelta: 3.0, affectionDelta: 5.0, dayIndex: world.Coordinator.Clock.DayIndex);
        }
        if (world.SocialNetwork.OutgoingEdges(grad.CharacterId).Count > 0)
            results.Add(Record("social", $"{grad.Name}'s circle celebrated the graduation.", now));

        return results;
    }

    public IReadOnlyList<NarrativeConsequence> ProcessJobLoss(
        PopulationEngine world,
        string characterId,
        string reason = "restructuring",
        double wealthBufferThreshold = 1000.0)
    {
        var citizen = world.RequireCitizen(characterId);
        var now = world.Coordinator.Clock.ElapsedMinutes;
        var results = new List<NarrativeConsequence>();

        var oldTitle = citizen.Employment?.Title ?? citizen.PrimaryOccupation;
        citizen.Employment = null;
        citizen.PrimaryOccupation = "";
        citizen.Workplace = "";

        double totalLiquidWealth = citizen.Balance + citizen.Savings;
        bool financialHardship = totalLiquidWealth < wealthBufferThreshold;

        world.Memory.RecordMemory(
            citizen.CharacterId,
            MemoryScope.PersonalExperience,
            "career:job_loss",
            $"Left position '{oldTitle}' due to {reason}.",
            now,
            salience: financialHardship ? 0.9 : 0.55);

        results.Add(Record(
            "economy",
            financialHardship
                ? $"{citizen.Name} lost '{oldTitle}' and entered active job search under financial pressure."
                : $"{citizen.Name} left '{oldTitle}' with sufficient savings ({totalLiquidWealth:0.##} credits) and no financial hardship.",
            now,
            IsFinancialHardship: financialHardship));

        world.AddEvent($"Career Change: {citizen.Name}", "career", results[^1].Summary);
        return results;
    }

    public IReadOnlyList<NarrativeConsequence> ProcessMagicalDisturbance(
        PopulationEngine world,
        string realm,
        string district,
        string summary)
    {
        var now = world.Coordinator.Clock.ElapsedMinutes;
        var results = new List<NarrativeConsequence>();

        world.Memory.SetObjectiveFact($"disturbance:{realm}:{now}", summary);
        world.AddEvent($"Magical Disturbance in {district}, {realm}", "supernatural", summary);
        results.Add(Record("magic", $"Logged magical disturbance in {district}, {realm}: {summary}", now));

        // Notify citizens currently co-located in that realm as public information
        int witnesses = 0;
        foreach (var c in world.LivingCitizens)
        {
            if (string.Equals(c.Realm, realm, StringComparison.OrdinalIgnoreCase))
            {
                world.Memory.RecordMemory(c.CharacterId, MemoryScope.PublicInformation, "magical_disturbance", summary, now, 0.7, "public_report");
                witnesses++;
            }
        }
        if (witnesses > 0)
            results.Add(Record("public_reporting", $"{witnesses} citizens in {realm} received public reports of the disturbance.", now));

        return results;
    }

    public static MaiOfflineBriefing BuildOfflineBriefing(long fromMinute, CoordinatorStepResult stepResult)
    {
        var highlights = new List<string>();
        foreach (var ev in stepResult.ProcessedEvents.Take(5))
            highlights.Add($"World event: {ev.Kind} (minute {ev.DueMinute})");
        foreach (var inv in stepResult.QueuedPlayerInvitations.Take(5))
            highlights.Add($"Invitation awaiting response: {inv.Kind}");
        foreach (var def in stepResult.DeferredProtectedEvents.Take(5))
            highlights.Add($"Protected decision held for your approval: {def.Kind}");

        return new MaiOfflineBriefing(
            fromMinute,
            stepResult.Clock.ElapsedMinutes,
            stepResult.ProcessedEvents.Count,
            stepResult.QueuedPlayerInvitations.Count,
            stepResult.DeferredProtectedEvents.Count,
            highlights);
    }

    private NarrativeConsequence Record(string domain, string summary, long minute, bool IsFinancialHardship = false)
    {
        var c = new NarrativeConsequence(domain, summary, minute, IsFinancialHardship);
        _consequences.Add(c);
        return c;
    }
}
