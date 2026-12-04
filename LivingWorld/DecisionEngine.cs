using System;
using System.Collections.Generic;
using System.Linq;

namespace MiraverseOSx.LivingWorld;

public sealed class PersonalityVector
{
    public double Openness { get; set; } = 0.5;
    public double Conscientiousness { get; set; } = 0.5;
    public double Extraversion { get; set; } = 0.5;
    public double Agreeableness { get; set; } = 0.5;
    public double Resilience { get; set; } = 0.5;

    public static PersonalityVector FromRandom(Random rng) => new()
    {
        Openness = Math.Round(0.2 + rng.NextDouble() * 0.6, 3),
        Conscientiousness = Math.Round(0.2 + rng.NextDouble() * 0.6, 3),
        Extraversion = Math.Round(0.2 + rng.NextDouble() * 0.6, 3),
        Agreeableness = Math.Round(0.2 + rng.NextDouble() * 0.6, 3),
        Resilience = Math.Round(0.2 + rng.NextDouble() * 0.6, 3),
    };

    public void Evolve(string activity, double energy, double socialNeed, double stepScale)
    {
        double delta = 0.004 * Math.Max(0.25, stepScale);
        switch (activity)
        {
            case "Socializing":
                Extraversion = Clamp(Extraversion + delta);
                Agreeableness = Clamp(Agreeableness + delta * 0.5);
                break;
            case "Working":
            case "Civic & professional duties":
                Conscientiousness = Clamp(Conscientiousness + delta);
                break;
            case "Creative & studio work":
            case "Entertainment":
                Openness = Clamp(Openness + delta);
                break;
            case "Sleeping":
            case "Resting":
                if (energy > 60) Resilience = Clamp(Resilience + delta * 0.5);
                break;
        }
        if (energy < 20 || socialNeed > 85)
            Resilience = Clamp(Resilience - delta * 0.5);
    }

    private static double Clamp(double v) => Math.Clamp(Math.Round(v, 4), 0.0, 1.0);
}

public sealed record DecisionOption(string Activity, double UtilityScore, string Reason);

public sealed record DecisionOutcome(
    string ChosenActivity,
    string Reason,
    bool UsedAiSuggestion,
    IReadOnlyList<DecisionOption> RankedOptions);

/// <summary>
/// Optional selective generative-AI advisor interface.
/// AI may only propose from eligible rule-validated candidates and can never directly overwrite state or canon.
/// </summary>
public interface ISelectiveAiAdvisor
{
    string? SuggestActivity(Citizen citizen, IReadOnlyList<DecisionOption> eligibleOptions, WorldDateInfo date);
}

/// <summary>
/// Utility-based decision engine matching Section 05 of the Living World Engine Spec:
/// Observe -> Evaluate needs & commitments -> Identify eligible actions -> Score -> Choose (with safe AI fallback).
/// </summary>
public static class DecisionEngine
{
    public static DecisionOutcome Decide(
        Citizen citizen,
        string? scheduledActivity,
        WorldClock clock,
        WorldDateInfo date,
        Random rng,
        ISelectiveAiAdvisor? aiAdvisor = null,
        bool allowSelectiveAi = false)
    {
        ArgumentNullException.ThrowIfNull(citizen);

        // 1. Emergency physiological overrides (hard constraints)
        if (citizen.Energy <= 18.0)
        {
            var opt = new DecisionOption("Sleeping", 100.0, "Critical energy recovery");
            return new DecisionOutcome(opt.Activity, opt.Reason, false, new[] { opt });
        }
        if (citizen.Hunger >= 80.0)
        {
            var opt = new DecisionOption("Eating", 95.0, "High hunger");
            return new DecisionOutcome(opt.Activity, opt.Reason, false, new[] { opt });
        }
        if (citizen.HygieneNeed >= 85.0)
        {
            var opt = new DecisionOption("Personal hygiene", 90.0, "High hygiene need");
            return new DecisionOutcome(opt.Activity, opt.Reason, false, new[] { opt });
        }

        // 2. Build eligible candidate actions scored by needs, traits, schedule commitments, and time of day
        var p = citizen.Personality;
        var candidates = new List<DecisionOption>();

        if (!string.IsNullOrEmpty(scheduledActivity))
        {
            var norm = scheduledActivity switch
            {
                "Relaxation" => "Relaxing",
                "Creative activities" => "Creative & studio work",
                _ => scheduledActivity
            };
            double commitScore = 55.0 + (p.Conscientiousness * 25.0);
            candidates.Add(new DecisionOption(norm, commitScore, "Scheduled commitment"));
        }

        // Need-driven & trait-weighted alternatives
        double sleepScore = (100.0 - citizen.Energy) * 0.65 + (clock.Hour >= 22 || clock.Hour < 6 ? 25.0 : 0.0);
        candidates.Add(new DecisionOption("Sleeping", sleepScore, "Rest & energy recovery"));

        double eatScore = citizen.Hunger * 0.75 + (clock.Hour is 7 or 8 or 12 or 13 or 18 or 19 ? 12.0 : 0.0);
        candidates.Add(new DecisionOption("Eating", eatScore, "Meal need"));

        double socialScore = citizen.SocialNeed * 0.70 + (p.Extraversion * 22.0) + (citizen.Sociability * 10.0);
        candidates.Add(new DecisionOption("Socializing", socialScore, "Social fulfillment"));

        double leisureScore = citizen.LeisureNeed * 0.65 + (p.Openness * 18.0) + (citizen.MusicInterest * 12.0);
        candidates.Add(new DecisionOption("Entertainment", leisureScore, "Leisure & cultural interest"));

        double relaxScore = (100.0 - citizen.Energy) * 0.35 + citizen.LeisureNeed * 0.35 + 10.0;
        candidates.Add(new DecisionOption("Relaxing", relaxScore, "Decompression"));

        if (clock.Hour >= 8 && clock.Hour < 18 && !string.IsNullOrWhiteSpace(citizen.PrimaryOccupation))
        {
            double workScore = 40.0 + (p.Conscientiousness * 22.0) + (citizen.Balance < 100 ? 15.0 : 0.0);
            candidates.Add(new DecisionOption("Working", workScore, "Professional obligation"));
        }

        // Deduplicate by activity keeping highest utility score, add tiny deterministic jitter for tie-breaking
        var ranked = candidates
            .GroupBy(c => c.Activity, StringComparer.Ordinal)
            .Select(g =>
            {
                var best = g.OrderByDescending(x => x.UtilityScore).First();
                return best with { UtilityScore = Math.Round(best.UtilityScore + rng.NextDouble() * 1.5, 3) };
            })
            .OrderByDescending(c => c.UtilityScore)
            .ToList();

        // 3. Optional selective AI suggestion (strictly validated against eligible candidates, safe under provider outage)
        if (allowSelectiveAi && aiAdvisor is not null)
        {
            try
            {
                var suggested = aiAdvisor.SuggestActivity(citizen, ranked, date);
                if (!string.IsNullOrWhiteSpace(suggested))
                {
                    var match = ranked.FirstOrDefault(r => r.Activity.Equals(suggested.Trim(), StringComparison.OrdinalIgnoreCase));
                    if (match is not null)
                    {
                        return new DecisionOutcome(match.Activity, $"{match.Reason} (AI-selected)", true, ranked);
                    }
                }
            }
            catch
            {
                // Provider outage or timeout: fall back seamlessly to deterministic utility ranking
            }
        }

        var chosen = ranked[0];
        return new DecisionOutcome(chosen.Activity, chosen.Reason, false, ranked);
    }
}
