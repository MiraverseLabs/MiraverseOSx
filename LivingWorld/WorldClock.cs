using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace MiraverseOSx.LivingWorld;

public sealed class WorldClockState
{
    [JsonPropertyName("elapsed_minutes")]
    public long ElapsedMinutes { get; set; }

    [JsonPropertyName("step_minutes")]
    public int StepMinutes { get; set; } = 30;

    [JsonPropertyName("tick_count")]
    public long TickCount { get; set; }
}

/// <summary>
/// Single authoritative in-game clock for a Living World run.
/// Mirrors simulation/living_world.py WorldClock semantics.
/// </summary>
public sealed class WorldClock
{
    public const int MinutesPerDay = 1440;

    public int StepMinutes { get; private set; }
    public long ElapsedMinutes { get; private set; }
    public long TickCount { get; private set; }

    public WorldClock(int stepMinutes = 30, long elapsedMinutes = 0, long tickCount = 0)
    {
        SetStepMinutes(stepMinutes);
        if (elapsedMinutes < 0 || tickCount < 0)
            throw new ArgumentOutOfRangeException(nameof(elapsedMinutes), "World clock elapsed time and tick count cannot be negative.");
        ElapsedMinutes = elapsedMinutes;
        TickCount = tickCount;
    }

    public void SetStepMinutes(int minutes)
    {
        if (minutes < 1 || minutes > MinutesPerDay)
            throw new ArgumentOutOfRangeException(nameof(minutes), "Simulation interval must be an integer from 1 to 1440 minutes.");
        StepMinutes = minutes;
    }

    public long DayIndex => ElapsedMinutes / MinutesPerDay;
    public int MinuteOfDay => (int)(ElapsedMinutes % MinutesPerDay);
    public int Hour => MinuteOfDay / 60;
    public int Minute => MinuteOfDay % 60;

    public void Advance()
    {
        ElapsedMinutes += StepMinutes;
        TickCount += 1;
    }

    public void AdvanceBy(int minutes)
    {
        if (minutes < 1 || minutes > MinutesPerDay)
            throw new ArgumentOutOfRangeException(nameof(minutes), "Advance interval must be from 1 to 1440 minutes.");
        ElapsedMinutes += minutes;
        TickCount += 1;
    }

    public WorldClockState ToState() => new()
    {
        ElapsedMinutes = ElapsedMinutes,
        StepMinutes = StepMinutes,
        TickCount = TickCount
    };

    public static WorldClock FromState(WorldClockState state)
    {
        ArgumentNullException.ThrowIfNull(state);
        return new WorldClock(state.StepMinutes, state.ElapsedMinutes, state.TickCount);
    }
}

public sealed record RealtimeAnchor(long AnchorUnixMs, long AnchorMinutes)
{
    public const long MinuteMs = 60_000;
    public const long DefaultInitialMinutes = 480; // 08:00, Day 1
    public const int DefaultCatchupBatchMinutes = 180; // 3 in-world hours per saved batch

    public long TargetMinutes(long nowUnixMs)
    {
        var deltaMs = Math.Max(0, nowUnixMs - AnchorUnixMs);
        return AnchorMinutes + (deltaMs / MinuteMs);
    }

    public long RemainingMinutes(long currentElapsedMinutes, long nowUnixMs)
    {
        return Math.Max(0, TargetMinutes(nowUnixMs) - currentElapsedMinutes);
    }
}

public sealed class CalendarMonth
{
    [JsonPropertyName("name")] public string Name { get; set; } = "";
    [JsonPropertyName("days")] public int Days { get; set; }
    [JsonPropertyName("leap_day")] public bool LeapDay { get; set; }
}

public sealed class LeapYearRule
{
    [JsonPropertyName("divisible_by")] public int DivisibleBy { get; set; } = 4;
    [JsonPropertyName("century_exception")] public bool CenturyException { get; set; } = true;
    [JsonPropertyName("century_cycle")] public int CenturyCycle { get; set; } = 100;
    [JsonPropertyName("century_divisible_by")] public int CenturyDivisibleBy { get; set; } = 400;
}

public sealed class CalendarSeason
{
    [JsonPropertyName("name")] public string Name { get; set; } = "";
    [JsonPropertyName("months")] public List<string> Months { get; set; } = new();
}

public sealed class CalendarHoliday
{
    [JsonPropertyName("name")] public string Name { get; set; } = "";
    [JsonPropertyName("month")] public string? Month { get; set; }
    [JsonPropertyName("day")] public int Day { get; set; }
    [JsonPropertyName("weekday")] public string? Weekday { get; set; }
    [JsonPropertyName("recurrence")] public string Recurrence { get; set; } = "yearly";
    [JsonPropertyName("every_years")] public int EveryYears { get; set; } = 1;
    [JsonPropertyName("start_year")] public int StartYear { get; set; }
    [JsonPropertyName("year")] public int Year { get; set; }
    [JsonPropertyName("kind")] public string Kind { get; set; } = "event";
    [JsonPropertyName("realm")] public string? Realm { get; set; }
    [JsonPropertyName("affiliation")] public string? Affiliation { get; set; }
}

public sealed class RealmClimate
{
    [JsonPropertyName("season")] public string Season { get; set; } = "";
}

public sealed class CalendarConfig
{
    [JsonPropertyName("version")] public int Version { get; set; } = 1;
    [JsonPropertyName("era_name")] public string EraName { get; set; } = "Era of Maeryn";
    [JsonPropertyName("epoch_year")] public int EpochYear { get; set; }
    [JsonPropertyName("weekdays")] public List<string> Weekdays { get; set; } = new();
    [JsonPropertyName("weekday_offset")] public int WeekdayOffset { get; set; }
    [JsonPropertyName("months")] public List<CalendarMonth> Months { get; set; } = new();
    [JsonPropertyName("leap_year")] public LeapYearRule LeapYear { get; set; } = new();
    [JsonPropertyName("workdays")] public List<string> Workdays { get; set; } = new();
    [JsonPropertyName("seasons")] public List<CalendarSeason> Seasons { get; set; } = new();
    [JsonPropertyName("holidays")] public List<CalendarHoliday> Holidays { get; set; } = new();
    [JsonPropertyName("realm_climates")] public Dictionary<string, RealmClimate> RealmClimates { get; set; } = new();

    public static CalendarConfig CreateDefault() => new()
    {
        Version = 1,
        EraName = "Era of Maeryn",
        EpochYear = 0,
        Weekdays = new List<string> { "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday" },
        WeekdayOffset = 0,
        Months = new List<CalendarMonth>
        {
            new() { Name = "January", Days = 31 },
            new() { Name = "February", Days = 28, LeapDay = true },
            new() { Name = "March", Days = 31 },
            new() { Name = "April", Days = 30 },
            new() { Name = "May", Days = 31 },
            new() { Name = "June", Days = 30 },
            new() { Name = "July", Days = 31 },
            new() { Name = "August", Days = 31 },
            new() { Name = "September", Days = 30 },
            new() { Name = "October", Days = 31 },
            new() { Name = "November", Days = 30 },
            new() { Name = "December", Days = 31 }
        },
        LeapYear = new LeapYearRule { DivisibleBy = 4, CenturyException = true, CenturyCycle = 100, CenturyDivisibleBy = 400 },
        Workdays = new List<string> { "Monday", "Tuesday", "Wednesday", "Thursday", "Friday" },
        Seasons = new List<CalendarSeason>
        {
            new() { Name = "Spring", Months = new List<string> { "March", "April", "May" } },
            new() { Name = "Summer", Months = new List<string> { "June", "July", "August" } },
            new() { Name = "Autumn", Months = new List<string> { "September", "October", "November" } },
            new() { Name = "Winter", Months = new List<string> { "December", "January", "February" } }
        },
        Holidays = new List<CalendarHoliday>
        {
            new() { Name = "Founding Day", Month = "March", Day = 6, Recurrence = "yearly", Kind = "civic" }
        },
        RealmClimates = new Dictionary<string, RealmClimate>(StringComparer.OrdinalIgnoreCase)
        {
            ["Orynvell"] = new() { Season = "Perennial Equinox" },
            ["Fross"] = new() { Season = "Deep Winter & Seasonal Thaw" },
            ["Kaji"] = new() { Season = "Thermal Cycle" },
            ["Lumia"] = new() { Season = "High Summer" },
            ["Nephele"] = new() { Season = "Twilight Cycle" },
            ["Marlowe"] = new() { Season = "Vernal Rebirth" },
            ["Brisland"] = new() { Season = "Golden Autumn" },
            ["Ve’Raylia"] = new() { Season = "Verdant Cycle" }
        }
    };
}

public sealed record WorldDateEvent(string Name, string Kind, string Realm, string Affiliation);

public sealed record WorldDateInfo(
    int Year,
    string EraName,
    string Month,
    int MonthNumber,
    int Day,
    long DayOfYear,
    string Weekday,
    string Season,
    int Hour,
    int Minute,
    string Time,
    string Realm,
    string RealmClimate,
    IReadOnlyList<WorldDateEvent> Events);

public static class CalendarCalculator
{
    public static bool IsLeapYear(int year, LeapYearRule? rule)
    {
        rule ??= new LeapYearRule();
        if (rule.DivisibleBy < 1) throw new ArgumentException("leap_year.divisible_by must be positive.");
        if (year % rule.DivisibleBy != 0) return false;
        if (!rule.CenturyException) return true;
        if (rule.CenturyDivisibleBy < 1 || rule.CenturyCycle < 1)
            throw new ArgumentException("Century leap-year divisors must be positive.");
        if (year % rule.CenturyCycle != 0) return true;
        return year % rule.CenturyDivisibleBy == 0;
    }

    public static void Validate(CalendarConfig config)
    {
        ArgumentNullException.ThrowIfNull(config);
        if (config.Months.Count == 0) throw new ArgumentException("Calendar configuration must define at least one month.");
        var monthSet = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var m in config.Months)
        {
            if (string.IsNullOrWhiteSpace(m.Name) || !monthSet.Add(m.Name.Trim()))
                throw new ArgumentException("Calendar month names must be non-empty and unique.");
            if (m.Days < 1) throw new ArgumentException($"Month '{m.Name}' must have a positive integer day count.");
        }
        if (config.Weekdays.Count == 0 || config.Weekdays.Any(string.IsNullOrWhiteSpace))
            throw new ArgumentException("Calendar configuration must define weekday names.");
        if (config.Weekdays.Select(w => w.Trim()).Distinct(StringComparer.OrdinalIgnoreCase).Count() != config.Weekdays.Count)
            throw new ArgumentException("Calendar weekday names must be unique.");
    }

    public static WorldDateInfo ComputeWorldDate(
        long dayIndex,
        int minuteOfDay,
        CalendarConfig config,
        string realm = "",
        string affiliation = "")
    {
        Validate(config);
        if (dayIndex < 0 || minuteOfDay < 0 || minuteOfDay >= WorldClock.MinutesPerDay)
            throw new ArgumentOutOfRangeException(nameof(dayIndex), "World date offset or minute-of-day is out of range.");

        int year = config.EpochYear;
        long remaining = dayIndex;
        while (true)
        {
            bool leap = IsLeapYear(year, config.LeapYear);
            long yearLength = config.Months.Sum(m => m.Days + (m.LeapDay && leap ? 1 : 0));
            if (remaining < yearLength) break;
            remaining -= yearLength;
            year++;
        }

        long dayOfYear = remaining;
        bool currentLeap = IsLeapYear(year, config.LeapYear);
        int monthIndex = 0;
        for (; monthIndex < config.Months.Count; monthIndex++)
        {
            var m = config.Months[monthIndex];
            int length = m.Days + (m.LeapDay && currentLeap ? 1 : 0);
            if (remaining < length) break;
            remaining -= length;
        }

        var monthName = config.Months[monthIndex].Name;
        int dayOfMonth = (int)remaining + 1;
        int weekdayIdx = (int)(((dayIndex + config.WeekdayOffset) % config.Weekdays.Count + config.Weekdays.Count) % config.Weekdays.Count);
        var weekday = config.Weekdays[weekdayIdx];
        var season = config.Seasons.FirstOrDefault(s => s.Months.Contains(monthName, StringComparer.OrdinalIgnoreCase))?.Name ?? "Unseasonal";
        int hour = minuteOfDay / 60;
        int minute = minuteOfDay % 60;
        string climate = "";
        if (!string.IsNullOrEmpty(realm) && config.RealmClimates.TryGetValue(realm, out var rc))
            climate = rc.Season;

        var events = new List<WorldDateEvent>();
        foreach (var h in config.Holidays)
        {
            var scopeRealm = h.Realm ?? "";
            var scopeAff = h.Affiliation ?? "";
            if (!string.IsNullOrEmpty(scopeRealm) && !scopeRealm.Equals(realm, StringComparison.OrdinalIgnoreCase)) continue;
            if (!string.IsNullOrEmpty(scopeAff) && !scopeAff.Equals(affiliation, StringComparison.OrdinalIgnoreCase)) continue;

            bool matches = h.Recurrence switch
            {
                "yearly" => string.Equals(monthName, h.Month, StringComparison.OrdinalIgnoreCase)
                            && dayOfMonth == h.Day
                            && h.EveryYears > 0
                            && year >= h.StartYear
                            && (year - h.StartYear) % h.EveryYears == 0,
                "monthly" => dayOfMonth == h.Day,
                "weekly" => string.Equals(weekday, h.Weekday, StringComparison.OrdinalIgnoreCase),
                "once" => year == h.Year
                          && string.Equals(monthName, h.Month, StringComparison.OrdinalIgnoreCase)
                          && dayOfMonth == h.Day,
                _ => false
            };

            if (matches)
                events.Add(new WorldDateEvent(h.Name, string.IsNullOrEmpty(h.Kind) ? "event" : h.Kind, scopeRealm, scopeAff));
        }

        return new WorldDateInfo(
            year,
            config.EraName,
            monthName,
            monthIndex + 1,
            dayOfMonth,
            dayOfYear,
            weekday,
            season,
            hour,
            minute,
            $"{hour:D2}:{minute:D2}",
            realm,
            climate,
            events);
    }
}
