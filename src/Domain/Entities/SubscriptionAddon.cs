namespace RestRunPlatform.Domain.Entities;

public class SubscriptionAddon : BaseAuditableEntity
{
    public string FeatureKey { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string Category { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public decimal MonthlyPrice { get; set; }
    public decimal AnnualPrice { get; set; }
    public decimal OneTimeSetupFee { get; set; }
    public string Currency { get; set; } = "ZAR";
    public bool IsActive { get; set; } = true;
    public int DisplayOrder { get; set; }
}
