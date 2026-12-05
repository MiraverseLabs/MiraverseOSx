using System;
using System.Collections.Generic;
using System.Linq;
using MathNet.Numerics.Distributions;

namespace MiraverseOSx.LivingWorld.Entertainment
{
    /// <summary>
    /// Statistical and probabilistic models powered by Math.NET Numerics for auditions,
    /// streaming consumption, venue ticket demand, royalty splits, and Radiance Awards.
    /// </summary>
    public static class EntertainmentNumerics
    {
        public static double Clamp100(double value) => Math.Round(Math.Clamp(value, 0.0, 100.0), 2);

        /// <summary>
        /// Evaluates a pool of audition applicants collectively using Math.NET Normal variance
        /// and logistic selection probabilities, respecting the exact number of available roles.
        /// Strong preparation improves odds without guaranteeing selection.
        /// </summary>
        public static List<AuditionEvaluationResult> EvaluateAuditionPool(
            IReadOnlyList<AuditionCandidateInput> candidates,
            int availableRoles,
            double competitionIntensity,
            int seed)
        {
            if (candidates.Count == 0) return new List<AuditionEvaluationResult>();
            var rng = new Random(seed);
            int roles = Math.Max(1, availableRoles);
            double comp = Math.Clamp(competitionIntensity, 0.0, 100.0);

            var scored = new List<(AuditionCandidateInput Candidate, double EvalScore, double Prob, double Sampled)>();
            foreach (var c in candidates)
            {
                // Weighted deterministic baseline + interactive rehearsal/audition bonus
                double baseScore =
                    (Math.Clamp(c.TechnicalAbility, 0, 100) * 0.34)
                    + (Math.Clamp(c.RoleSuitability, 0, 100) * 0.28)
                    + (Math.Clamp(c.Preparation, 0, 100) * 0.22)
                    + (Math.Clamp(c.ProfessionalReputation, 0, 100) * 0.16)
                    + Math.Clamp(c.InteractiveBonus, -10, 15);

                // Logistic probability against competition threshold
                double z = (baseScore - (42.0 + comp * 0.36)) / 11.5;
                double prob = 1.0 / (1.0 + Math.Exp(-z));

                // Bounded normal audition-day variance (sigma = 6.5) so lesser-known talent can break through
                double dayScore = Normal.Sample(rng, baseScore, 6.5);
                scored.Add((c, Math.Round(Math.Clamp(baseScore, 0, 100), 1), Math.Round(prob * 100.0, 1), dayScore));
            }

            var ranked = scored.OrderByDescending(x => x.Sampled).ToList();
            var results = new List<AuditionEvaluationResult>(ranked.Count);

            for (int i = 0; i < ranked.Count; i++)
            {
                var item = ranked[i];
                bool selected = i < roles && item.Sampled >= (45.0 + comp * 0.22);
                string status = selected
                    ? "offered"
                    : i < roles + 2 && item.EvalScore >= 52.0
                        ? "callback"
                        : item.EvalScore >= 42.0
                            ? "shortlisted"
                            : "rejected";

                results.Add(new AuditionEvaluationResult(
                    ArtistId: item.Candidate.ArtistId,
                    StageName: item.Candidate.StageName,
                    EvaluationScore: item.EvalScore,
                    SelectionProbability: item.Prob,
                    Selected: selected,
                    ApplicationStatus: status
                ));
            }

            return results;
        }

        /// <summary>
        /// Models concert ticket demand with price elasticity and Math.NET Poisson arrival variance,
        /// strictly enforcing venue capacity bounds.
        /// </summary>
        public static TicketDemandResult ForecastConcertDemand(
            double artistRecognition,
            double fanLoyalty,
            double ticketPrice,
            double suggestedPrice,
            int venueCapacity,
            double rentalCost,
            double promoterCommissionRate,
            int seed)
        {
            var rng = new Random(seed);
            int cap = Math.Max(1, venueCapacity);
            double priceRatio = Math.Max(0.25, ticketPrice / Math.Max(1.0, suggestedPrice));
            double elasticity = Math.Exp(-0.85 * Math.Max(0.0, priceRatio - 0.9));

            double baseDemand = (18.0 + (artistRecognition * 2.4) + (fanLoyalty * 3.1)) * elasticity;
            if (cap >= 1000) baseDemand *= Math.Min(18.0, Math.Sqrt(cap / 180.0));

            double lambda = Math.Clamp(baseDemand, 4.0, cap * 1.15);
            int projected = lambda > 1000
                ? (int)Math.Max(0, Math.Round(Normal.Sample(rng, lambda, Math.Sqrt(lambda))))
                : Poisson.Sample(rng, lambda);

            int capped = Math.Clamp(projected, 0, cap);
            double gross = Math.Round(capped * Math.Max(0, ticketPrice), 2);
            double net = Math.Round(Math.Max(0, gross * (1.0 - Math.Clamp(promoterCommissionRate, 0, 0.5)) - Math.Max(0, rentalCost)), 2);

            double fillRatio = (double)capped / cap;
            double review = Math.Round(Math.Clamp(Normal.Sample(rng, 68.0 + fillRatio * 18.0, 5.5), 35.0, 99.0), 1);

            return new TicketDemandResult(projected, capped, gross, net, review);
        }

        /// <summary>
        /// Models daily Songbird streaming & Pop Sticker radio spins using exponential release decay
        /// and Math.NET Poisson sampling.
        /// </summary>
        public static StreamForecastResult ForecastDailyStreams(
            double trackQuality,
            double artistRecognition,
            double fanLoyalty,
            int daysSinceRelease,
            double royaltySplitArtist,
            int seed)
        {
            var rng = new Random(seed);
            double decay = Math.Exp(-Math.Max(0, daysSinceRelease) / 28.0);
            double baseStreams = (25.0 + trackQuality * 1.8 + artistRecognition * 3.2 + fanLoyalty * 2.5) * (0.25 + 0.75 * decay);
            int streams = baseStreams > 800
                ? (int)Math.Max(1, Math.Round(Normal.Sample(rng, baseStreams, Math.Sqrt(baseStreams))))
                : Math.Max(1, Poisson.Sample(rng, Math.Max(1.0, baseStreams)));

            int spins = trackQuality >= 62.0 ? Poisson.Sample(rng, Math.Max(0.5, (trackQuality - 50.0) * 0.14 * decay)) : 0;
            double gross = Math.Round((streams * 0.018) + (spins * 1.45), 2);
            double net = Math.Round(gross * Math.Clamp(royaltySplitArtist, 0.15, 0.95), 2);

            return new StreamForecastResult(streams, spins, gross, net);
        }

        /// <summary>
        /// Scores a Radiance Awards nominee combining artistic credibility, work quality,
        /// cultural influence, and bounded judging variance.
        /// </summary>
        public static double ScoreAwardNomination(
            double workQuality,
            double artisticCredibility,
            double culturalInfluence,
            double industryReputation,
            int seed)
        {
            var rng = new Random(seed);
            double mean =
                (Math.Clamp(workQuality, 0, 100) * 0.42)
                + (Math.Clamp(artisticCredibility, 0, 100) * 0.26)
                + (Math.Clamp(culturalInfluence, 0, 100) * 0.18)
                + (Math.Clamp(industryReputation, 0, 100) * 0.14);
            return Math.Round(Math.Clamp(Normal.Sample(rng, mean, 4.0), 0.0, 100.0), 2);
        }
    }
}
