using System;
using System.Collections.Generic;
using System.Linq;

namespace MiraverseOSx.LivingWorld;

public sealed record WorldLocation(
    string LocationId,
    string Realm,
    string Settlement,
    string District,
    string Name);

public sealed class CitizenPresence
{
    public string CharacterId { get; }
    public WorldLocation CurrentLocation { get; private set; }
    public WorldLocation? Destination { get; private set; }
    public int TravelMinutesRemaining { get; private set; }
    public string TransportMode { get; private set; } = "";
    public bool IsInTransit => Destination is not null && TravelMinutesRemaining > 0;

    public CitizenPresence(string characterId, WorldLocation initialLocation)
    {
        CharacterId = characterId;
        CurrentLocation = initialLocation;
    }

    public void StartTravel(WorldLocation destination, int travelMinutes, string transportMode = "walk")
    {
        ArgumentNullException.ThrowIfNull(destination);
        if (travelMinutes <= 0)
        {
            CurrentLocation = destination;
            Destination = null;
            TravelMinutesRemaining = 0;
            TransportMode = "";
            return;
        }
        Destination = destination;
        TravelMinutesRemaining = travelMinutes;
        TransportMode = string.IsNullOrWhiteSpace(transportMode) ? "walk" : transportMode;
    }

    public bool AdvanceTravel(int minutes)
    {
        if (!IsInTransit || Destination is null) return false;
        TravelMinutesRemaining = Math.Max(0, TravelMinutesRemaining - Math.Max(1, minutes));
        if (TravelMinutesRemaining == 0)
        {
            CurrentLocation = Destination;
            Destination = null;
            TransportMode = "";
            return true; // Arrived
        }
        return false;
    }
}

/// <summary>
/// Tracks physical presence, travel, and co-location across Meridion realms, settlements, and districts.
/// Guarantees no citizen occupies two incompatible locations simultaneously.
/// </summary>
public sealed class LocationEngine
{
    private readonly Dictionary<string, CitizenPresence> _presence = new(StringComparer.Ordinal);

    public CitizenPresence SetLocation(string characterId, WorldLocation location)
    {
        var p = new CitizenPresence(characterId, location);
        _presence[characterId] = p;
        return p;
    }

    public CitizenPresence? GetPresence(string characterId)
        => _presence.TryGetValue(characterId, out var p) ? p : null;

    public void BeginTravel(string characterId, WorldLocation destination, int travelMinutes, string transportMode = "transit")
    {
        if (!_presence.TryGetValue(characterId, out var p))
        {
            _presence[characterId] = new CitizenPresence(characterId, destination);
            return;
        }
        p.StartTravel(destination, travelMinutes, transportMode);
    }

    public IReadOnlyList<string> AdvanceAllTravel(int elapsedMinutes)
    {
        var arrived = new List<string>();
        foreach (var kv in _presence)
        {
            if (kv.Value.AdvanceTravel(elapsedMinutes))
                arrived.Add(kv.Key);
        }
        return arrived;
    }

    public IReadOnlyList<string> CitizensAtLocation(string locationId)
    {
        return _presence.Values
            .Where(p => !p.IsInTransit && p.CurrentLocation.LocationId.Equals(locationId, StringComparison.OrdinalIgnoreCase))
            .Select(p => p.CharacterId)
            .ToList();
    }

    public bool AreCoLocated(string charA, string charB)
    {
        if (!_presence.TryGetValue(charA, out var pa) || !_presence.TryGetValue(charB, out var pb))
            return false;
        if (pa.IsInTransit || pb.IsInTransit) return false;
        return pa.CurrentLocation.LocationId.Equals(pb.CurrentLocation.LocationId, StringComparison.OrdinalIgnoreCase);
    }
}
