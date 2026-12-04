using System;

namespace MiraverseOSx.LivingWorld;

public sealed record RuleValidationResult(bool IsValid, string? Error = null)
{
    public static RuleValidationResult Ok() => new(true, null);
    public static RuleValidationResult Fail(string error) => new(false, error);
}

public sealed record TransactionProposal(
    string CharacterId,
    string Kind,
    double Amount,
    double BalanceAfter,
    double SavingsAfter,
    string Description,
    string? RequestId = null);

/// <summary>
/// Central rule & permission validator for clock steps, offline protection, and financial transactions.
/// </summary>
public static class WorldRuleValidator
{
    public const int MaxManualStepsPerCall = 1000;

    public static RuleValidationResult ValidateManualStep(bool isRealtimeWorld, bool isCatchup, int steps)
    {
        if (steps < 1 || steps > MaxManualStepsPerCall)
            return RuleValidationResult.Fail($"Steps must be between 1 and {MaxManualStepsPerCall}.");

        if (isRealtimeWorld && !isCatchup)
            return RuleValidationResult.Fail("The live world follows real time; manual stepping is available in experiments.");

        return RuleValidationResult.Ok();
    }

    public static RuleValidationResult ValidateOfflineEventExecution(ScheduledWorldEvent worldEvent, bool isOfflineCatchup)
    {
        ArgumentNullException.ThrowIfNull(worldEvent);
        if (isOfflineCatchup && worldEvent.ProtectionClass == EventProtectionClass.ProtectedPlayerDecision)
            return RuleValidationResult.Fail($"Protected player decision '{worldEvent.Kind}' requires explicit player approval and cannot execute offline.");

        return RuleValidationResult.Ok();
    }

    public static RuleValidationResult ValidateTransaction(TransactionProposal proposal)
    {
        ArgumentNullException.ThrowIfNull(proposal);
        if (string.IsNullOrWhiteSpace(proposal.CharacterId))
            return RuleValidationResult.Fail("CharacterId is required.");
        if (string.IsNullOrWhiteSpace(proposal.Kind))
            return RuleValidationResult.Fail("Transaction kind is required.");
        if (double.IsNaN(proposal.Amount) || double.IsInfinity(proposal.Amount) || proposal.Amount < 0)
            return RuleValidationResult.Fail("Transaction amount must be a finite non-negative number.");
        if (double.IsNaN(proposal.BalanceAfter) || double.IsInfinity(proposal.BalanceAfter)
            || double.IsNaN(proposal.SavingsAfter) || double.IsInfinity(proposal.SavingsAfter))
            return RuleValidationResult.Fail("Resulting account balances must be finite numbers.");

        return RuleValidationResult.Ok();
    }
}
