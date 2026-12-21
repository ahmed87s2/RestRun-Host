using System.Text.Json;

namespace RestRunPlatform.Domain.Entities;

public class SubscriptionPlan : BaseAuditableEntity
{
    public string Name { get; set; } = string.Empty;
    public string Slug { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public decimal MonthlyPrice { get; set; }
    public decimal AnnualPrice { get; set; }
    public decimal DomainHostingSetupFee { get; set; }
    public string Currency { get; set; } = "ZAR";
    public string IncludedFeaturesJson { get; set; } = "[]";
    public int DefaultMaxBranches { get; set; } = 1;
    public decimal ExtraBranchMonthlyPrice { get; set; } = 199m;
    public int GracePeriodDays { get; set; } = 5;
    public bool IsFeatured { get; set; }
    public bool IsActive { get; set; } = true;
    public int DisplayOrder { get; set; }

    public IReadOnlyList<string> GetIncludedFeatures()
    {
        try
        {
            return JsonSerializer.Deserialize<List<string>>(IncludedFeaturesJson) ?? [];
        }
        catch
        {
            return [];
        }
    }

    public void SetIncludedFeatures(IEnumerable<string> features)
    {
        IncludedFeaturesJson = JsonSerializer.Serialize(
            features.Distinct(StringComparer.OrdinalIgnoreCase).OrderBy(f => f, StringComparer.OrdinalIgnoreCase).ToList());
    }
}
