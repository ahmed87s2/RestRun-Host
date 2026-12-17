using RestRunPlatform.Domain.Entities;
using RestRunPlatform.Domain.Enums;

namespace RestRunPlatform.Application.Common.Models;

/// <summary>
/// Signed license payload polled by RestRun POS instances at
/// GET /api/licenses/{tenantKey}/status.
/// </summary>
public sealed class SignedLicensePayload
{
    public string TenantKey { get; set; } = string.Empty;
    public string? Domain { get; set; }
    public string Status { get; set; } = "Active";
    public string Plan { get; set; } = "Starter";
    public string BillingCycle { get; set; } = "Monthly";
    public DateTime? StartDateUtc { get; set; }
    public DateTime? EndDateUtc { get; set; }
    public int GracePeriodDays { get; set; } = 5;
    public int WarningDays { get; set; } = 7;
    public decimal? Amount { get; set; }
    public string Currency { get; set; } = "ZAR";
    public List<string> Features { get; set; } = [];
    public Dictionary<string, int> Limits { get; set; } = new(StringComparer.OrdinalIgnoreCase);
    public string? RenewalUrl { get; set; }
    public string? ManageAddonsUrl { get; set; }
    public DateTime IssuedAtUtc { get; set; }
}

public sealed record LicenseStatusResponse(string Token, SignedLicensePayload Payload);

public sealed class LicenseSigningOptions
{
    public const string SectionName = "LicenseSigning";

    /// <summary>RSA private key in PEM format used to sign license tokens.</summary>
    public string? PrivateKeyPem { get; set; }

    /// <summary>Public URL of this RestRun-Web platform (used for RenewalUrl &amp; ManageAddonsUrl).</summary>
    public string PublicBaseUrl { get; set; } = "https://restrun.com";
}

public sealed class PlatformBillingOptions
{
    public const string SectionName = "PlatformBilling";

    public string PublicBaseUrl { get; set; } = "http://localhost:4200";
    public bool AllowDemoCheckout { get; set; } = true;

    public string? YocoSecretKey { get; set; }
    public string YocoApiBaseUrl { get; set; } = "https://payments.yoco.com";

    public string? PayFastMerchantId { get; set; }
    public string? PayFastMerchantKey { get; set; }
    public string? PayFastPassphrase { get; set; }
    public bool PayFastSandbox { get; set; } = true;
}

public sealed record SubscriptionQuoteResult(
    decimal PlanAmount,
    decimal AddonsAmount,
    decimal ExtraBranchesAmount,
    decimal RecurringTotal,
    decimal OneTimeSetupTotal,
    decimal DueTodayTotal,
    string Currency,
    int TotalBranches,
    IReadOnlyList<string> IncludedFeatures);

public static class SubscriptionPricingCalculator
{
    public static SubscriptionQuoteResult Calculate(
        SubscriptionPlan plan,
        IReadOnlyCollection<SubscriptionAddon> selectedAddons,
        BillingCycle cycle,
        int extraBranches)
    {
        var safeExtraBranches = Math.Max(0, extraBranches);
        var planIncluded = new HashSet<string>(plan.GetIncludedFeatures(), StringComparer.OrdinalIgnoreCase);
        var billableAddons = selectedAddons
            .Where(a => a.IsActive && !planIncluded.Contains(a.FeatureKey))
            .ToList();

        var isAnnual = cycle == BillingCycle.Annual;
        var planAmount = isAnnual ? plan.AnnualPrice : plan.MonthlyPrice;
        var addonsAmount = billableAddons.Sum(a => isAnnual ? a.AnnualPrice : a.MonthlyPrice);
        var extraBranchUnit = isAnnual ? plan.ExtraBranchMonthlyPrice * 10m : plan.ExtraBranchMonthlyPrice;
        var extraBranchesAmount = safeExtraBranches * extraBranchUnit;
        var recurringTotal = planAmount + addonsAmount + extraBranchesAmount;
        var setupTotal = billableAddons.Sum(a => a.OneTimeSetupFee);

        var allFeatures = planIncluded
            .Concat(billableAddons.Select(a => a.FeatureKey))
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .OrderBy(f => f, StringComparer.OrdinalIgnoreCase)
            .ToList();

        return new SubscriptionQuoteResult(
            PlanAmount: planAmount,
            AddonsAmount: addonsAmount,
            ExtraBranchesAmount: extraBranchesAmount,
            RecurringTotal: recurringTotal,
            OneTimeSetupTotal: setupTotal,
            DueTodayTotal: recurringTotal + setupTotal,
            Currency: plan.Currency,
            TotalBranches: plan.DefaultMaxBranches + safeExtraBranches,
            IncludedFeatures: allFeatures);
    }
}
