using Microsoft.AspNetCore.Authorization;
using Microsoft.Extensions.Options;
using RestRunPlatform.Domain.Constants;

namespace RestRunPlatform.Infrastructure.Identity;

/// <summary>
/// Supports OR-based permission policies when policy names contain "|".
/// For example, "Users.View|Roles.View" passes if the user holds either permission.
/// </summary>
public class AnyOfPermissionPolicyProvider : IAuthorizationPolicyProvider
{
    private readonly DefaultAuthorizationPolicyProvider _fallback;

    public AnyOfPermissionPolicyProvider(IOptions<AuthorizationOptions> options)
    {
        _fallback = new DefaultAuthorizationPolicyProvider(options);
    }

    public Task<AuthorizationPolicy?> GetPolicyAsync(string policyName)
    {
        if (string.IsNullOrEmpty(policyName) || !policyName.Contains('|'))
        {
            return _fallback.GetPolicyAsync(policyName);
        }

        var permissions = policyName.Split('|', StringSplitOptions.RemoveEmptyEntries);

        var policy = new AuthorizationPolicyBuilder();
        policy.RequireAuthenticatedUser();
        policy.RequireAssertion(context =>
        {
            if (context.User.IsInRole(Roles.Administrator))
            {
                return true;
            }

            var userPermissions = context.User.FindAll("permission").Select(c => c.Value).ToHashSet();
            return permissions.Any(p => userPermissions.Contains(p));
        });

        return Task.FromResult<AuthorizationPolicy?>(policy.Build());
    }

    public Task<AuthorizationPolicy> GetDefaultPolicyAsync() => _fallback.GetDefaultPolicyAsync();

    public Task<AuthorizationPolicy?> GetFallbackPolicyAsync() => _fallback.GetFallbackPolicyAsync();
}
