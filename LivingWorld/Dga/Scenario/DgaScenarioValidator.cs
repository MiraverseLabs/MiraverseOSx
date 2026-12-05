using System;
using System.Collections.Generic;
using System.Linq;

namespace MiraverseOSx.LivingWorld.Dga.Scenario;

public static class DgaScenarioValidator
{
    public static List<string> ValidatePackage(ScenarioPackage pkg)
    {
        var errors = new List<string>();
        if (string.IsNullOrWhiteSpace(pkg.PackageId)) errors.Add("PackageId is required.");
        if (pkg.Version <= 0) errors.Add($"Package '{pkg.PackageId}' version must be >= 1.");
        if (string.IsNullOrWhiteSpace(pkg.Title)) errors.Add($"Package '{pkg.PackageId}' requires Title.");
        if (string.IsNullOrWhiteSpace(pkg.Location)) errors.Add($"Package '{pkg.PackageId}' requires a world Location.");

        // Check duplicate proposition IDs
        var propIds = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var p in pkg.Propositions)
        {
            if (string.IsNullOrWhiteSpace(p.PropositionId))
                errors.Add($"Package '{pkg.PackageId}' has a proposition with empty PropositionId.");
            else if (!propIds.Add(p.PropositionId))
                errors.Add($"Package '{pkg.PackageId}' contains duplicate PropositionId '{p.PropositionId}'.");
        }

        // Check duplicate actor IDs and invalid fact references
        var actorIds = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var factIds = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var recordIds = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

        foreach (var rec in pkg.Records)
        {
            if (string.IsNullOrWhiteSpace(rec.RecordId))
                errors.Add($"Package '{pkg.PackageId}' has a record with empty RecordId.");
            else if (!recordIds.Add(rec.RecordId))
                errors.Add($"Package '{pkg.PackageId}' contains duplicate RecordId '{rec.RecordId}'.");

            if (!string.IsNullOrWhiteSpace(rec.AssertsPropositionId) && !propIds.Contains(rec.AssertsPropositionId))
                errors.Add($"Record '{rec.RecordId}' references unknown PropositionId '{rec.AssertsPropositionId}'.");
        }

        foreach (var actor in pkg.Actors)
        {
            if (string.IsNullOrWhiteSpace(actor.ActorId))
                errors.Add($"Package '{pkg.PackageId}' has an actor with empty ActorId.");
            else if (!actorIds.Add(actor.ActorId))
                errors.Add($"Package '{pkg.PackageId}' contains duplicate ActorId '{actor.ActorId}'.");

            foreach (var f in actor.KnownFacts)
            {
                if (string.IsNullOrWhiteSpace(f.Id))
                    errors.Add($"Actor '{actor.ActorId}' has a fact with empty Id.");
                else if (!factIds.Add(f.Id))
                    errors.Add($"Package '{pkg.PackageId}' contains duplicate FactId '{f.Id}'.");

                if (!string.IsNullOrWhiteSpace(f.AssertsPropositionId) && !propIds.Contains(f.AssertsPropositionId))
                    errors.Add($"Fact '{f.Id}' references unknown PropositionId '{f.AssertsPropositionId}'.");

                if (!IsValidCondition(f.UnlockCondition, recordIds))
                    errors.Add($"Fact '{f.Id}' has invalid UnlockCondition '{f.UnlockCondition}'.");
            }
        }

        foreach (var rec in pkg.Records)
        {
            if (!IsValidCondition(rec.UnlockCondition, recordIds))
                errors.Add($"Record '{rec.RecordId}' has invalid UnlockCondition '{rec.UnlockCondition}'.");
        }

        foreach (var reqRec in pkg.OutcomeCriteria.RequiredDiscoveredRecords)
        {
            if (!recordIds.Contains(reqRec))
                errors.Add($"OutcomeCriteria references missing RequiredDiscoveredRecord '{reqRec}'.");
        }

        if (pkg.OutcomeCriteria.AcceptedOutcomeCodes.Count == 0)
            errors.Add($"Package '{pkg.PackageId}' must define at least one AcceptedOutcomeCode.");

        return errors;
    }

    private static bool IsValidCondition(string cond, HashSet<string> recordIds)
    {
        if (string.IsNullOrWhiteSpace(cond) || cond is "always" or "unit_on_scene" or "trace_completed")
            return true;
        if (cond.StartsWith("record:", StringComparison.OrdinalIgnoreCase))
            return recordIds.Contains(cond["record:".Length..].Trim());
        return false;
    }
}
