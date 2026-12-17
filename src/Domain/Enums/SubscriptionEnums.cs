namespace RestRunPlatform.Domain.Enums;

public enum BillingCycle
{
    Monthly = 0,
    Annual = 1,
    Custom = 2
}

public enum SubscriptionStatus
{
    PendingPayment = 0,
    Active = 1,
    GracePeriod = 2,
    Expired = 3,
    Suspended = 4,
    Cancelled = 5
}

public enum PaymentStatus
{
    Pending = 0,
    Paid = 1,
    Failed = 2,
    Refunded = 3
}

public enum PaymentType
{
    Initial = 0,
    Renewal = 1,
    AddonUpgrade = 2
}

public enum PaymentProvider
{
    Yoco = 0,
    PayFast = 1,
    Manual = 2
}
