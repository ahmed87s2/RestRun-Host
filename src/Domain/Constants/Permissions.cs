namespace RestRunPlatform.Domain.Constants;

/// <summary>
/// All permission strings used in RestRun-Host.
/// Permissions are stored as role claims (type "permission") and
/// checked via authorization policies registered at startup.
/// </summary>
public static class Permissions
{
    // Subscriptions & Licenses
    public const string SubscriptionsView = "Subscriptions.View";
    public const string SubscriptionsCreate = "Subscriptions.Create";
    public const string SubscriptionsEdit = "Subscriptions.Edit";
    public const string SubscriptionsSuspend = "Subscriptions.Suspend";

    // Settings & Payment Gateways
    public const string SettingsView = "Settings.View";
    public const string SettingsEdit = "Settings.Edit";
    public const string SettingsPaymentGateways = "Settings.PaymentGateways";

    // Users
    public const string UsersView = "Users.View";
    public const string UsersCreate = "Users.Create";
    public const string UsersEdit = "Users.Edit";
    public const string UsersDelete = "Users.Delete";

    // Roles & Permissions
    public const string RolesView = "Roles.View";
    public const string RolesCreate = "Roles.Create";
    public const string RolesEdit = "Roles.Edit";
    public const string RolesDelete = "Roles.Delete";

    public static readonly string[] AllPermissions =
    [
        SubscriptionsView,
        SubscriptionsCreate,
        SubscriptionsEdit,
        SubscriptionsSuspend,
        SettingsView,
        SettingsEdit,
        SettingsPaymentGateways,
        UsersView,
        UsersCreate,
        UsersEdit,
        UsersDelete,
        RolesView,
        RolesCreate,
        RolesEdit,
        RolesDelete
    ];

    public static readonly string[] BillingManagerDefaults =
    [
        SubscriptionsView,
        SubscriptionsCreate,
        SubscriptionsEdit,
        SubscriptionsSuspend,
        SettingsView,
        SettingsPaymentGateways
    ];

    public static readonly string[] SupportDefaults =
    [
        SubscriptionsView,
        SettingsView
    ];
}
