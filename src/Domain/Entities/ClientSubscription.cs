using System.Text.Json;

namespace RestRunPlatform.Domain.Entities;

public class ClientSubscription : BaseAuditableEntity
{
    public string TenantKey { get; set; } = string.Empty;
    public string RestaurantName { get; set; } = string.Empty;
    public string OwnerName { get; set; } = string.Empty;
    public string OwnerEmail { get; set; } = string.Empty;
    public string OwnerPhone { get; set; } = string.Empty;
    public string Domain { get; set; } = string.Empty;
    public string Country { get; set; } = "South Africa";

    public int PlanId { get; set; }
    public SubscriptionPlan Plan { get; set; } = null!;

    public BillingCycle BillingCycle { get; set; } = BillingCycle.Monthly;
    public DateTime StartDateUtc { get; set; }
    public DateTime EndDateUtc { get; set; }
    public int GracePeriodDays { get; set; } = 5;
    public int WarningDays { get; set; } = 7;

    public decimal AgreedAmount { get; set; }
    public string Currency { get; set; } = "ZAR";
    public int MaxBranches { get; set; } = 1;

    /// <summary>JSON array of add-on feature keys enabled on top of the base plan.</summary>
    public string ActiveAddonKeysJson { get; set; } = "[]";

    public SubscriptionStatus Status { get; set; } = SubscriptionStatus.PendingPayment;
    public string? ManualSuspendReason { get; set; }

    public string? LogoPath { get; set; }
    public string? FaviconPath { get; set; }
    public string? PrimaryColor { get; set; }
    public string? AccentColor { get; set; }
    public string? Notes { get; set; }

    public IList<SubscriptionPayment> Payments { get; private set; } = new List<SubscriptionPayment>();

    public IReadOnlyList<string> GetActiveAddonKeys()
    {
        try
        {
            return JsonSerializer.Deserialize<List<string>>(ActiveAddonKeysJson) ?? [];
        }
        catch
        {
            return [];
        }
    }

    public void SetActiveAddonKeys(IEnumerable<string> keys)
    {
        ActiveAddonKeysJson = JsonSerializer.Serialize(
            keys.Distinct(StringComparer.OrdinalIgnoreCase).OrderBy(k => k, StringComparer.OrdinalIgnoreCase).ToList());
    }

    public IReadOnlyList<string> GetEffectiveFeatures()
    {
        var baseFeatures = Plan?.GetIncludedFeatures() ?? [];
        return baseFeatures
            .Concat(GetActiveAddonKeys())
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .OrderBy(f => f, StringComparer.OrdinalIgnoreCase)
            .ToList();
    }
}
