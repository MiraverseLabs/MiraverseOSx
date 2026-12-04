using System;
using System.Collections.Generic;
using System.Linq;

namespace MiraverseOSx.LivingWorld;

public sealed class SocialEdge
{
    public string FromCharacterId { get; }
    public string ToCharacterId { get; }
    public string Kind { get; set; }
    public double Trust { get; set; }
    public double Affection { get; set; }
    public int InteractionCount { get; set; }
    public long LastInteractionDay { get; set; }

    public SocialEdge(string fromId, string toId, string kind, double trust, double affection, long dayIndex = 0)
    {
        FromCharacterId = fromId;
        ToCharacterId = toId;
        Kind = kind;
        Trust = Math.Clamp(trust, 0.0, 100.0);
        Affection = Math.Clamp(affection, 0.0, 100.0);
        LastInteractionDay = dayIndex;
    }
}

/// <summary>
/// Directed weighted social graph replacing NetworkX SocialNetworkManager for native C# simulation.
/// Supports asymmetric relationships (A->B trust can differ from B->A), bounded [0,100] scores,
/// interaction reinforcement, and mutual connection queries.
/// </summary>
public sealed class SocialNetworkEngine
{
    private readonly Dictionary<(string From, string To), SocialEdge> _edges = new();

    public int EdgeCount => _edges.Count;

    public SocialEdge UpsertEdge(string fromId, string toId, string kind, double trust, double affection, long dayIndex = 0)
    {
        if (fromId == toId) throw new ArgumentException("A social edge must connect two different citizens.");
        var key = (fromId, toId);
        if (_edges.TryGetValue(key, out var existing))
        {
            existing.Kind = string.IsNullOrWhiteSpace(kind) ? existing.Kind : kind;
            existing.Trust = Math.Clamp(trust, 0.0, 100.0);
            existing.Affection = Math.Clamp(affection, 0.0, 100.0);
            existing.LastInteractionDay = dayIndex;
            return existing;
        }

        var edge = new SocialEdge(fromId, toId, string.IsNullOrWhiteSpace(kind) ? "acquaintance" : kind, trust, affection, dayIndex);
        _edges[key] = edge;
        return edge;
    }

    public SocialEdge RecordInteraction(
        string fromId,
        string toId,
        string kind = "acquaintance",
        double trustDelta = 2.0,
        double affectionDelta = 1.5,
        long dayIndex = 0)
    {
        if (fromId == toId) throw new ArgumentException("Cannot record self-interaction edge.");
        var key = (fromId, toId);
        if (!_edges.TryGetValue(key, out var edge))
        {
            edge = new SocialEdge(fromId, toId, kind, 25.0, 20.0, dayIndex);
            _edges[key] = edge;
        }
        edge.Trust = Math.Clamp(edge.Trust + trustDelta, 0.0, 100.0);
        edge.Affection = Math.Clamp(edge.Affection + affectionDelta, 0.0, 100.0);
        edge.InteractionCount++;
        edge.LastInteractionDay = dayIndex;
        return edge;
    }

    public SocialEdge? GetEdge(string fromId, string toId)
        => _edges.TryGetValue((fromId, toId), out var edge) ? edge : null;

    public IReadOnlyList<SocialEdge> OutgoingEdges(string characterId)
        => _edges.Values.Where(e => e.FromCharacterId == characterId).ToList();

    public IReadOnlyList<string> MutualConnections(string charA, string charB)
    {
        var aNeighbors = _edges.Values.Where(e => e.FromCharacterId == charA).Select(e => e.ToCharacterId).ToHashSet(StringComparer.Ordinal);
        var bNeighbors = _edges.Values.Where(e => e.FromCharacterId == charB).Select(e => e.ToCharacterId).ToHashSet(StringComparer.Ordinal);
        aNeighbors.IntersectWith(bNeighbors);
        aNeighbors.Remove(charA);
        aNeighbors.Remove(charB);
        return aNeighbors.OrderBy(x => x, StringComparer.Ordinal).ToList();
    }
}
