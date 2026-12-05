using System;
using System.Collections.Generic;

namespace MiraverseOSx.LivingWorld.Entertainment
{
    public sealed record FameVector(
        double Recognition,
        double Favorability,
        double IndustryReputation,
        double FanLoyalty,
        double ArtisticCredibility,
        double CommercialInfluence,
        double CulturalInfluence,
        double MediaVisibility
    )
    {
        public double CompositeScore =>
            (Recognition * 0.18)
            + (Favorability * 0.10)
            + (IndustryReputation * 0.16)
            + (FanLoyalty * 0.14)
            + (ArtisticCredibility * 0.14)
            + (CommercialInfluence * 0.10)
            + (CulturalInfluence * 0.10)
            + (MediaVisibility * 0.08);

        public string ComputeTier()
        {
            double s = CompositeScore;
            if (s >= 82) return "Realm Icon";
            if (s >= 64) return "Headliner";
            if (s >= 45) return "Established";
            if (s >= 26) return "Rising";
            if (s >= 10) return "Local";
            return "Unlisted";
        }

        public CommunityReception ComputeCommunityReception() => new(
            GeneralPublic: Math.Round(Math.Clamp((Recognition * 0.55) + (MediaVisibility * 0.25) + (Favorability * 0.20), 0, 100), 1),
            CriticsAndPeers: Math.Round(Math.Clamp((ArtisticCredibility * 0.55) + (IndustryReputation * 0.45), 0, 100), 1),
            DedicatedFans: Math.Round(Math.Clamp((FanLoyalty * 0.65) + (CulturalInfluence * 0.35), 0, 100), 1),
            CommercialBrands: Math.Round(Math.Clamp((CommercialInfluence * 0.55) + (Recognition * 0.25) + (Favorability * 0.20), 0, 100), 1),
            LocalScene: Math.Round(Math.Clamp((ArtisticCredibility * 0.40) + (FanLoyalty * 0.35) + (IndustryReputation * 0.25), 0, 100), 1)
        );
    }

    public sealed record CommunityReception(
        double GeneralPublic,
        double CriticsAndPeers,
        double DedicatedFans,
        double CommercialBrands,
        double LocalScene
    );

    public sealed record AuditionCandidateInput(
        string ArtistId,
        string StageName,
        double TechnicalAbility,
        double RoleSuitability,
        double Preparation,
        double ProfessionalReputation,
        double InteractiveBonus = 0.0
    );

    public sealed record AuditionEvaluationResult(
        string ArtistId,
        string StageName,
        double EvaluationScore,
        double SelectionProbability,
        bool Selected,
        string ApplicationStatus
    );

    public sealed record TicketDemandResult(
        int ProjectedAttendance,
        int CappedAttendance,
        double GrossRevenue,
        double NetArtistPayout,
        double ReviewScore
    );

    public sealed record StreamForecastResult(
        int DailyStreams,
        int RadioSpins,
        double GrossRoyalties,
        double ArtistNetRoyalties
    );

    public sealed record ActivityValidationInput(
        string RunId,
        string ActivityId,
        string ParticipationMode,
        string ArtistId,
        string? TargetEntityId,
        double Score,
        double Synchronization,
        double StaminaRemaining,
        string Summary
    );
}
