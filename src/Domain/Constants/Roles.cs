namespace RestRunPlatform.Domain.Constants;

public abstract class Roles
{
    public const string Administrator = nameof(Administrator);
    public const string BillingManager = nameof(BillingManager);
    public const string Support = nameof(Support);

    public static readonly string[] BuiltInRoles =
    [
        Administrator,
        BillingManager,
        Support
    ];

    public static bool IsBuiltIn(string? roleName) =>
        !string.IsNullOrWhiteSpace(roleName) &&
        BuiltInRoles.Any(r => string.Equals(r, roleName.Trim(), StringComparison.OrdinalIgnoreCase));
}
