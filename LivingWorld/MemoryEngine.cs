using System;
using System.Collections.Generic;
using System.Linq;

namespace MiraverseOSx.LivingWorld;

public enum MemoryScope
{
    PersonalExperience,
    SocialKnowledge,
    ProfessionalExpertise,
    PublicInformation,
    PrivateInformation,
    RelationshipMemory,
    HistoricalKnowledge
}

public sealed record CitizenMemoryEntry(
    string MemoryId,
    MemoryScope Scope,
    string Topic,
    string Summary,
    long RecordedAtMinute,
    double Salience,
    string SourceChannel);

public sealed record SubjectiveBelief(
    string FactKey,
    string BelievedValue,
    double Confidence,
    string SourceChannel,
    long LearnedAtMinute);

/// <summary>
/// Scoped NPC memory & epistemic boundary engine (Section 05):
/// Separates objective world facts from NPC subjective beliefs (allowing uncertainty or misinformation)
/// and propagates information only through plausible channels (direct witness, co-located conversation, public broadcast).
/// </summary>
public sealed class MemoryEngine
{
    private readonly Dictionary<string, string> _objectiveFacts = new(StringComparer.Ordinal);
    private readonly Dictionary<string, List<CitizenMemoryEntry>> _memories = new(StringComparer.Ordinal);
    private readonly Dictionary<string, Dictionary<string, SubjectiveBelief>> _beliefs = new(StringComparer.Ordinal);

    public void SetObjectiveFact(string factKey, string truthValue)
    {
        if (string.IsNullOrWhiteSpace(factKey)) throw new ArgumentException("factKey is required.");
        _objectiveFacts[factKey] = truthValue;
    }

    public string? GetObjectiveFact(string factKey)
        => _objectiveFacts.TryGetValue(factKey, out var v) ? v : null;

    public CitizenMemoryEntry RecordMemory(
        string characterId,
        MemoryScope scope,
        string topic,
        string summary,
        long elapsedMinute,
        double salience = 0.5,
        string sourceChannel = "direct_experience")
    {
        var entry = new CitizenMemoryEntry(
            Guid.NewGuid().ToString(),
            scope,
            topic,
            summary,
            elapsedMinute,
            Math.Clamp(salience, 0.0, 1.0),
            sourceChannel);

        if (!_memories.TryGetValue(characterId, out var list))
        {
            list = new List<CitizenMemoryEntry>();
            _memories[characterId] = list;
        }
        list.Add(entry);
        return entry;
    }

    public IReadOnlyList<CitizenMemoryEntry> GetMemories(string characterId, MemoryScope? scope = null)
    {
        if (!_memories.TryGetValue(characterId, out var list)) return Array.Empty<CitizenMemoryEntry>();
        return scope.HasValue ? list.Where(m => m.Scope == scope.Value).ToList() : list.ToList();
    }

    public void SetBelief(
        string characterId,
        string factKey,
        string believedValue,
        double confidence,
        string sourceChannel,
        long elapsedMinute)
    {
        if (!_beliefs.TryGetValue(characterId, out var map))
        {
            map = new Dictionary<string, SubjectiveBelief>(StringComparer.Ordinal);
            _beliefs[characterId] = map;
        }
        map[factKey] = new SubjectiveBelief(
            factKey,
            believedValue,
            Math.Clamp(confidence, 0.0, 1.0),
            sourceChannel,
            elapsedMinute);
    }

    public SubjectiveBelief? GetBelief(string characterId, string factKey)
    {
        if (_beliefs.TryGetValue(characterId, out var map) && map.TryGetValue(factKey, out var b))
            return b;
        return null;
    }

    /// <summary>
    /// Propagates a belief from speaker to listener with confidence attenuation (plausible social channel).
    /// Listener never gains direct access to objective truth unless the speaker actually knows it.
    /// </summary>
    public bool ShareBelief(
        string speakerId,
        string listenerId,
        string factKey,
        long elapsedMinute,
        double trustFactor = 0.8)
    {
        var speakerBelief = GetBelief(speakerId, factKey);
        if (speakerBelief is null) return false;

        double listenerConfidence = Math.Clamp(speakerBelief.Confidence * Math.Clamp(trustFactor, 0.1, 1.0), 0.05, 1.0);
        SetBelief(listenerId, factKey, speakerBelief.BelievedValue, listenerConfidence, $"told_by:{speakerId}", elapsedMinute);
        RecordMemory(listenerId, MemoryScope.SocialKnowledge, factKey, $"Heard from {speakerId}: {speakerBelief.BelievedValue}", elapsedMinute, listenerConfidence, $"told_by:{speakerId}");
        return true;
    }
}
