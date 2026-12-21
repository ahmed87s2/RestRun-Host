namespace RestRunPlatform.Domain.Constants;

public abstract class Roles
{
    public const string Administrator = nameof(Administrator);
    public const string BillingManager = nameof(BillingManager);
    public const string Support = nameof(Support);
    public const string DemoHost = nameof(DemoHost);

    public static readonly string[] BuiltInRoles =
    [
        Administrator,
        BillingManager,
        Support,
        DemoHost
    ];

    public static bool IsBuiltIn(string? roleName) =>
        !string.IsNullOrWhiteSpace(roleName) &&
        BuiltInRoles.Any(r => string.Equals(r, roleName.Trim(), StringComparison.OrdinalIgnoreCase));
}
