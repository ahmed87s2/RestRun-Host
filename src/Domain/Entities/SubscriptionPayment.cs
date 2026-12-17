using System.Text.Json;

namespace RestRunPlatform.Domain.Entities;

public class SubscriptionPayment : BaseAuditableEntity
{
    public int ClientSubscriptionId { get; set; }
    public ClientSubscription ClientSubscription { get; set; } = null!;

    public PaymentProvider Provider { get; set; }
    public PaymentType Type { get; set; }
    public decimal Amount { get; set; }
    public string Currency { get; set; } = "ZAR";
    public PaymentStatus Status { get; set; } = PaymentStatus.Pending;

    public string IdempotencyKey { get; set; } = string.Empty;
    public string? ExternalCheckoutId { get; set; }
    public string? ExternalPaymentReference { get; set; }
    public string Description { get; set; } = string.Empty;

    public string? RequestedAddonKeysJson { get; set; }
    public BillingCycle? RequestedBillingCycle { get; set; }
    public int? RequestedExtraBranches { get; set; }

    public DateTime? PaidAtUtc { get; set; }

    public IReadOnlyList<string> GetRequestedAddonKeys()
    {
        if (string.IsNullOrWhiteSpace(RequestedAddonKeysJson))
        {
            return [];
        }

        try
        {
            return JsonSerializer.Deserialize<List<string>>(RequestedAddonKeysJson) ?? [];
        }
        catch
        {
            return [];
        }
    }
}
