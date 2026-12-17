namespace RestRunPlatform.Domain.Constants;

/// <summary>
/// Canonical entitlement keys shared with RestRun POS instances.
/// </summary>
public static class SubscriptionFeatures
{
    public const string CorePos = "core.pos";
    public const string CoreMenu = "core.menu";
    public const string CoreTables = "core.tables";
    public const string CoreReports = "core.reports";

    public const string ModuleKds = "module.kds";
    public const string ModuleQrOrdering = "module.qr_ordering";
    public const string ModuleInventory = "module.inventory";
    public const string ModuleAccounting = "module.accounting";
    public const string ModuleDriverDeliveries = "module.driver_deliveries";

    public const string PaymentYoco = "payment.yoco";
    public const string PaymentPayFast = "payment.payfast";

    public const string IntegrationUberEats = "integration.uber_eats";
    public const string IntegrationUberDirect = "integration.uber_direct";

    public const string MobileAndroid = "mobile.android";
    public const string MobileIos = "mobile.ios";

    public const string LimitMaxBranches = "maxBranches";

    public static readonly string[] CoreFeatures =
    [
        CorePos,
        CoreMenu,
        CoreTables,
        CoreReports
    ];
}
