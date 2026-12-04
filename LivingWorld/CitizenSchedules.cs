using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json.Serialization;

namespace MiraverseOSx.LivingWorld;

public sealed record ScheduleBlock(
    [property: JsonPropertyName("start")] int Start,
    [property: JsonPropertyName("duration")] int Duration,
    [property: JsonPropertyName("activity")] string Activity,
    [property: JsonPropertyName("category")] string Category);

public sealed record CitizenSchedulePlan(
    [property: JsonPropertyName("characterId")] string CharacterId,
    [property: JsonPropertyName("name")] string Name,
    [property: JsonPropertyName("level")] int Level,
    [property: JsonPropertyName("minuteOfDay")] int MinuteOfDay,
    [property: JsonPropertyName("blocks")] IReadOnlyList<ScheduleBlock> Blocks,
    [property: JsonPropertyName("needs")] IReadOnlyDictionary<string, double> Needs);

/// <summary>
/// Deterministic daily routine builder matching simulation/schedules.py.
/// </summary>
public static class CitizenSchedules
{
    public static readonly IReadOnlyList<ScheduleBlock> DefaultRoutine = new List<ScheduleBlock>
    {
        new(0, 480, "Sleeping", "rest"),
        new(480, 60, "Breakfast", "meal"),
        new(540, 120, "Working", "work"),
        new(660, 60, "Lunch", "meal"),
        new(720, 120, "Working", "work"),
        new(840, 60, "Exercise", "health"),
        new(900, 120, "Socializing", "social"),
        new(1020, 120, "Relaxation", "leisure"),
        new(1140, 60, "Dinner", "meal"),
        new(1200, 240, "Sleeping", "rest"),
    };

    public static readonly IReadOnlyDictionary<string, double> NeedWeights = new Dictionary<string, double>
    {
        ["rest"] = 0.30,
        ["meal"] = 0.20,
        ["work"] = 0.20,
        ["social"] = 0.15,
        ["leisure"] = 0.10,
        ["health"] = 0.05,
    };

    public static CitizenSchedulePlan BuildSchedule(
        string characterId,
        string name,
        long elapsedMinutes,
        int level = 1,
        string? preference = null)
    {
        int minuteOfDay = (int)(elapsedMinutes % WorldClock.MinutesPerDay);
        if (level <= 0)
            return new CitizenSchedulePlan(characterId, name, 0, minuteOfDay, Array.Empty<ScheduleBlock>(), NeedWeights);

        var blocks = DefaultRoutine.ToList();
        if (level >= 2 && !string.IsNullOrWhiteSpace(preference))
        {
            var pref = preference.Trim().ToLowerInvariant();
            if (pref is "night" or "nocturnal")
            {
                blocks = new List<ScheduleBlock>
                {
                    new(0, 240, "Working", "work"),
                    new(240, 120, "Relaxation", "leisure"),
                    new(360, 480, "Sleeping", "rest"),
                    new(840, 120, "Working", "work"),
                    new(960, 480, "Socializing", "social"),
                };
            }
            else if (pref is "creative" or "artist")
            {
                blocks[4] = new ScheduleBlock(720, 180, "Creative activities", "work");
            }
        }

        if (level >= 3)
        {
            blocks.Add(new ScheduleBlock(660, 30, "Personal goal review", "goal"));
        }

        return new CitizenSchedulePlan(characterId, name, level, minuteOfDay, blocks, NeedWeights);
    }

    public static string? ResolveActivityAt(IReadOnlyList<ScheduleBlock> blocks, int minuteOfDay)
    {
        foreach (var b in blocks)
        {
            if (minuteOfDay >= b.Start && minuteOfDay < b.Start + b.Duration)
                return b.Activity;
        }
        return null;
    }
}
