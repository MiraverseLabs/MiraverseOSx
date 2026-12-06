using System;
using System.Collections.Generic;
using System.Text.Json.Serialization;

namespace MiraverseOSx.LivingWorld;

public sealed class EmploymentRecord
{
    [JsonPropertyName("assignmentId")] public string AssignmentId { get; set; } = "";
    [JsonPropertyName("characterId")] public string CharacterId { get; set; } = "";
    [JsonPropertyName("title")] public string Title { get; set; } = "";
    [JsonPropertyName("employer")] public string Employer { get; set; } = "";
    [JsonPropertyName("salary")] public double Salary { get; set; }
    [JsonPropertyName("salaryPeriod")] public string SalaryPeriod { get; set; } = "daily";
    [JsonPropertyName("schedule")] public string Schedule { get; set; } = "flexible";
    [JsonPropertyName("assignedAt")] public string AssignedAt { get; set; } = "";
}

public sealed class CitizenRuntimeState
{
    [JsonPropertyName("realm")] public string Realm { get; set; } = "Orynvell";
    [JsonPropertyName("energy")] public double Energy { get; set; } = 80;
    [JsonPropertyName("hunger")] public double Hunger { get; set; } = 20;
    [JsonPropertyName("social_need")] public double SocialNeed { get; set; } = 25;
    [JsonPropertyName("hygiene_need")] public double HygieneNeed { get; set; } = 10;
    [JsonPropertyName("exercise_need")] public double ExerciseNeed { get; set; } = 10;
    [JsonPropertyName("leisure_need")] public double LeisureNeed { get; set; } = 10;
    [JsonPropertyName("music_interest")] public double MusicInterest { get; set; } = 0.5;
    [JsonPropertyName("sociability")] public double Sociability { get; set; } = 0.5;
    [JsonPropertyName("activity")] public string Activity { get; set; } = "Resting";
    [JsonPropertyName("balance")] public double Balance { get; set; } = 250.0;
    [JsonPropertyName("savings")] public double Savings { get; set; }
    [JsonPropertyName("employment")] public EmploymentRecord? Employment { get; set; }
    [JsonPropertyName("work_minutes_today")] public int WorkMinutesToday { get; set; }
    [JsonPropertyName("last_paid_day")] public long LastPaidDay { get; set; } = -1;
    [JsonPropertyName("last_rent_day")] public long LastRentDay { get; set; } = -1;
    [JsonPropertyName("meals_today")] public int MealsToday { get; set; }
    [JsonPropertyName("meal_day")] public long MealDay { get; set; } = -1;
    [JsonPropertyName("schedule_mode")] public string ScheduleMode { get; set; } = "flexible";
    [JsonPropertyName("simulation_depth")] public string SimulationDepth { get; set; } = "Standard";
    [JsonPropertyName("residency_type")] public string ResidencyType { get; set; } = "permanent";
    [JsonPropertyName("last_decision_reason")] public string LastDecisionReason { get; set; } = "";
    [JsonPropertyName("provisional_realm_placement")] public bool ProvisionalRealmPlacement { get; set; }
    [JsonPropertyName("has_established_housing")] public bool HasEstablishedHousing { get; set; }
    [JsonPropertyName("species_id")] public string? SpeciesId { get; set; }
    [JsonPropertyName("species_unresolved")] public bool SpeciesUnresolved { get; set; }
    [JsonPropertyName("privacy_boundary")] public string PrivacyBoundary { get; set; } = "standard";
}

/// <summary>
/// Native C# Citizen entity matching simulation/population.py Citizen state & stepping rules.
/// </summary>
public sealed class Citizen
{
    public string CharacterId { get; }
    public string CanonicalName { get; }
    public string Name { get; set; }
    public string HomeRealm { get; }
    public string Realm { get; set; }
    public string PrimaryOccupation { get; set; }
    public string Workplace { get; set; }
    public string Classification { get; set; }
    public bool EligibleForLivingSim { get; set; } = true;
    public string SimulationDepth { get; set; } = "Standard";
    public string ResidencyType { get; set; } = "permanent";
    public string BehaviorOverride { get; set; } = "";
    public string ScheduleMode { get; set; } = "flexible";

    // Canonical identity, biological, and lifestyle profile fields (populated from DB when available)
    public string? Maid { get; set; }
    public int? Age { get; set; }
    public string? Birthplace { get; set; }
    public string? SpeciesId { get; set; }
    public bool SpeciesUnresolved { get; set; }
    public string PrivacyBoundary { get; set; } = "standard";
    public string? StageName { get; set; }
    public string PublicDisplayName => string.Equals(PrivacyBoundary, "anonymous", StringComparison.OrdinalIgnoreCase) && !string.IsNullOrWhiteSpace(StageName)
        ? StageName!
        : Name;
    public string Interests { get; set; } = "";
    public string Lifestyle { get; set; } = "";
    public string PrimaryMotivation { get; set; } = "";
    public bool ProvisionalRealmPlacement { get; set; }
    public bool HasEstablishedHousing { get; set; }
    public string? EstablishedResidence { get; set; }
    public List<string> AffiliatedOrganizations { get; } = new();
    public List<string> SocialGroupMemberships { get; } = new();

    public double Energy { get; set; }
    public double Hunger { get; set; }
    public double SocialNeed { get; set; }
    public double HygieneNeed { get; set; }
    public double ExerciseNeed { get; set; }
    public double LeisureNeed { get; set; }
    public double MusicInterest { get; set; }
    public double Sociability { get; set; }
    public PersonalityVector Personality { get; set; }

    public string Activity { get; set; } = "Resting";
    public string LastDecisionReason { get; set; } = "";
    public double Balance { get; set; } = 250.0;
    public double Savings { get; set; }
    public EmploymentRecord? Employment { get; set; }
    public int WorkMinutesToday { get; set; }
    public long LastPaidDay { get; set; } = -1;
    public long LastRentDay { get; set; } = -1;
    public int MealsToday { get; set; }
    public long MealDay { get; set; } = -1;
    public List<ScheduleBlock> DailySchedule { get; set; } = new();

    public Citizen(
        string characterId,
        string name,
        Random rng,
        string homeRealm = "Orynvell",
        string primaryOccupation = "",
        string workplace = "",
        string classification = "Citizen",
        bool eligibleForLivingSim = true,
        string simulationDepth = "Standard",
        string residencyType = "permanent",
        double? initialBalance = null)
    {
        CharacterId = characterId;
        CanonicalName = name;
        Name = name;
        if (string.IsNullOrWhiteSpace(homeRealm))
        {
            HomeRealm = "";
            Realm = "Provisional";
            ProvisionalRealmPlacement = true;
        }
        else
        {
            HomeRealm = homeRealm.Trim();
            Realm = HomeRealm;
            ProvisionalRealmPlacement = false;
        }
        PrimaryOccupation = primaryOccupation;
        Workplace = workplace;
        Classification = classification;
        EligibleForLivingSim = eligibleForLivingSim;
        SimulationDepth = simulationDepth;
        ResidencyType = residencyType;

        Energy = rng.Next(60, 101);
        Hunger = rng.Next(0, 41);
        SocialNeed = rng.Next(0, 51);
        HygieneNeed = rng.Next(0, 21);
        ExerciseNeed = rng.Next(0, 21);
        LeisureNeed = rng.Next(0, 21);
        MusicInterest = rng.NextDouble();
        Sociability = rng.NextDouble();
        Personality = PersonalityVector.FromRandom(rng);
        Balance = initialBalance ?? 250.0;

        DailySchedule = new List<ScheduleBlock>(
            CitizenSchedules.BuildSchedule(characterId, name, 0, level: eligibleForLivingSim ? 1 : 0).Blocks);

        if (!EligibleForLivingSim || SimulationDepth == "Inactive")
            Activity = InactiveStatusLabel();
    }

    public string InactiveStatusLabel() => Classification switch
    {
        "Player character" => "Player Controlled",
        "Historical character" => "Historical Record",
        "Investigation subject" => "Inactive (Case / Medical Record)",
        _ => "Inactive Record"
    };

    public void Step(
        WorldClock clock,
        Random rng,
        WorldDateInfo? date = null,
        ISelectiveAiAdvisor? aiAdvisor = null,
        bool allowSelectiveAi = false)
    {
        if (!EligibleForLivingSim || SimulationDepth == "Inactive" || BehaviorOverride == "Pinned: Stationary / Record Only")
        {
            Activity = BehaviorOverride == "Pinned: Stationary / Record Only"
                ? "Stationary (Pinned)"
                : InactiveStatusLabel();
            return;
        }

        int resolutionMinutes = SimulationDepth switch
        {
            "Minimal" => 240,
            "Standard" => 60,
            "Expanded" => clock.StepMinutes,
            _ => clock.StepMinutes
        };
        int effectiveResolution = Math.Max(resolutionMinutes, clock.StepMinutes);
        if (clock.TickCount > 0
            && effectiveResolution > clock.StepMinutes
            && (clock.ElapsedMinutes / effectiveResolution) == ((clock.ElapsedMinutes - clock.StepMinutes) / effectiveResolution))
        {
            return;
        }

        double updateScale = clock.TickCount == 0
            ? clock.StepMinutes / 30.0
            : effectiveResolution / 30.0;

        Hunger = Math.Min(100.0, Hunger + 3.0 * updateScale);
        Energy = Math.Max(0.0, Energy - 2.0 * updateScale);
        SocialNeed = Math.Min(100.0, SocialNeed + 1.0 * updateScale);
        HygieneNeed = Math.Min(100.0, HygieneNeed + 1.0 * updateScale);
        ExerciseNeed = Math.Min(100.0, ExerciseNeed + 1.0 * updateScale);
        LeisureNeed = Math.Min(100.0, LeisureNeed + 1.0 * updateScale);

        var scheduled = CitizenSchedules.ResolveActivityAt(DailySchedule, clock.MinuteOfDay);
        var effectiveDate = date ?? CalendarCalculator.ComputeWorldDate(clock.DayIndex, clock.MinuteOfDay, CalendarConfig.CreateDefault(), Realm);
        var decision = DecisionEngine.Decide(
            this,
            scheduled,
            clock,
            effectiveDate,
            rng,
            aiAdvisor,
            allowSelectiveAi && SimulationDepth == "Expanded");

        Activity = decision.ChosenActivity;
        LastDecisionReason = decision.Reason;

        ApplyActivityEffects(clock, effectiveResolution);
        Personality.Evolve(Activity, Energy, SocialNeed, updateScale);
    }

    private void ApplyActivityEffects(WorldClock clock, int effectiveResolution)
    {
        switch (Activity)
        {
            case "Sleeping":
            case "Resting":
                Energy = Math.Min(100.0, Energy + 14.0);
                break;
            case "Eating":
            case "Breakfast":
            case "Lunch":
            case "Dinner":
                Hunger = Math.Max(0.0, Hunger - 35.0);
                if (MealDay != clock.DayIndex)
                {
                    MealDay = clock.DayIndex;
                    MealsToday = 0;
                }
                MealsToday++;
                break;
            case "Personal hygiene":
                HygieneNeed = Math.Max(0.0, HygieneNeed - 45.0);
                break;
            case "Exercise":
                ExerciseNeed = Math.Max(0.0, ExerciseNeed - 30.0);
                Energy = Math.Max(0.0, Energy - 4.0);
                break;
            case "Working":
            case "Civic & professional duties":
            case "Creative & studio work":
                WorkMinutesToday += effectiveResolution;
                if (Activity == "Creative & studio work")
                    LeisureNeed = Math.Max(0.0, LeisureNeed - 20.0);
                break;
            case "Entertainment":
            case "Relaxing":
                LeisureNeed = Math.Max(0.0, LeisureNeed - 20.0);
                break;
            case "Socializing":
                SocialNeed = Math.Max(0.0, SocialNeed - 10.0);
                break;
        }
    }

    private static string NormalizeActivity(string scheduled) => scheduled switch
    {
        "Relaxation" => "Relaxing",
        "Creative activities" => "Creative & studio work",
        _ => scheduled
    };

    private string ChooseAutonomousActivity(int hour, Random rng)
    {
        if (hour >= 23 || hour < 6) return "Sleeping";
        double r = rng.NextDouble();
        if (r < 0.30) return "Socializing";
        if (r < 0.55) return "Entertainment";
        if (r < 0.80) return "Personal activities";
        return "Relaxing";
    }

    public CitizenRuntimeState ExportRuntimeState() => new()
    {
        Realm = Realm,
        Energy = Energy,
        Hunger = Hunger,
        SocialNeed = SocialNeed,
        HygieneNeed = HygieneNeed,
        ExerciseNeed = ExerciseNeed,
        LeisureNeed = LeisureNeed,
        MusicInterest = MusicInterest,
        Sociability = Sociability,
        Activity = Activity,
        Balance = Balance,
        Savings = Savings,
        Employment = Employment,
        WorkMinutesToday = WorkMinutesToday,
        LastPaidDay = LastPaidDay,
        LastRentDay = LastRentDay,
        MealsToday = MealsToday,
        MealDay = MealDay,
        ScheduleMode = ScheduleMode,
        SimulationDepth = SimulationDepth,
        ResidencyType = ResidencyType,
        LastDecisionReason = LastDecisionReason,
        ProvisionalRealmPlacement = ProvisionalRealmPlacement,
        HasEstablishedHousing = HasEstablishedHousing,
        SpeciesId = SpeciesId,
        SpeciesUnresolved = SpeciesUnresolved,
        PrivacyBoundary = PrivacyBoundary
    };

    public void RestoreRuntimeState(CitizenRuntimeState state)
    {
        ArgumentNullException.ThrowIfNull(state);
        Realm = state.Realm;
        Energy = state.Energy;
        Hunger = state.Hunger;
        SocialNeed = state.SocialNeed;
        HygieneNeed = state.HygieneNeed;
        ExerciseNeed = state.ExerciseNeed;
        LeisureNeed = state.LeisureNeed;
        MusicInterest = state.MusicInterest;
        Sociability = state.Sociability;
        Activity = state.Activity;
        Balance = state.Balance;
        Savings = state.Savings;
        Employment = state.Employment;
        WorkMinutesToday = state.WorkMinutesToday;
        LastPaidDay = state.LastPaidDay;
        LastRentDay = state.LastRentDay;
        MealsToday = state.MealsToday;
        MealDay = state.MealDay;
        ScheduleMode = state.ScheduleMode;
        SimulationDepth = state.SimulationDepth;
        ResidencyType = state.ResidencyType;
        LastDecisionReason = state.LastDecisionReason;
        ProvisionalRealmPlacement = state.ProvisionalRealmPlacement;
        HasEstablishedHousing = state.HasEstablishedHousing;
        SpeciesId = state.SpeciesId;
        SpeciesUnresolved = state.SpeciesUnresolved;
        PrivacyBoundary = string.IsNullOrWhiteSpace(state.PrivacyBoundary) ? "standard" : state.PrivacyBoundary;
    }
}
