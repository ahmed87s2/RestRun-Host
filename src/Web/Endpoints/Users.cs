using RestRunPlatform.Domain.Constants;
using RestRunPlatform.Infrastructure.Data;
using RestRunPlatform.Infrastructure.Identity;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace RestRunPlatform.Web.Endpoints;

public class Users : IEndpointGroup
{
    public static void Map(RouteGroupBuilder groupBuilder)
    {
        groupBuilder.MapIdentityApi<ApplicationUser>();

        groupBuilder.MapPost(Logout, "logout").RequireAuthorization();
        groupBuilder.MapGet(GetMe, "me").RequireAuthorization();
        groupBuilder.MapPost(ChangePassword, "change-password").RequireAuthorization();
    }

    [EndpointSummary("Log out")]
    [EndpointDescription("Logs out the current user by clearing the authentication cookie.")]
    public static async Task<Results<Ok, UnauthorizedHttpResult>> Logout(SignInManager<ApplicationUser> signInManager, [FromBody] object empty)
    {
        if (empty != null)
        {
            await signInManager.SignOutAsync();
            return TypedResults.Ok();
        }

        return TypedResults.Unauthorized();
    }

    [EndpointSummary("Get current user profile")]
    [EndpointDescription("Returns the authenticated user's profile, roles, and effective permissions.")]
    public static async Task<Results<Ok<UserProfileDto>, UnauthorizedHttpResult>> GetMe(
        UserManager<ApplicationUser> userManager,
        ApplicationDbContext db,
        HttpContext httpContext)
    {
        var user = await userManager.GetUserAsync(httpContext.User);
        if (user is null)
        {
            return TypedResults.Unauthorized();
        }

        var roles = (await userManager.GetRolesAsync(user)).ToList();

        List<string> permissions;
        if (roles.Contains(Roles.Administrator, StringComparer.OrdinalIgnoreCase))
        {
            permissions = Permissions.AllPermissions.ToList();
        }
        else
        {
            var roleIds = await db.UserRoles
                .Where(ur => ur.UserId == user.Id)
                .Select(ur => ur.RoleId)
                .ToListAsync();

            permissions = await db.RoleClaims
                .Where(rc => roleIds.Contains(rc.RoleId) && rc.ClaimType == "permission" && rc.ClaimValue != null)
                .Select(rc => rc.ClaimValue!)
                .Distinct()
                .ToListAsync();
        }

        return TypedResults.Ok(new UserProfileDto
        {
            Id = user.Id,
            UserName = user.UserName ?? string.Empty,
            Email = user.Email ?? string.Empty,
            FullName = user.FullName ?? string.Empty,
            Roles = roles,
            Permissions = permissions
        });
    }

    [EndpointSummary("Change own password")]
    [EndpointDescription("Changes the password for the currently signed-in user.")]
    public static async Task<Results<Ok, BadRequest<List<string>>, UnauthorizedHttpResult>> ChangePassword(
        UserManager<ApplicationUser> userManager,
        HttpContext httpContext,
        [FromBody] ChangePasswordRequest request)
    {
        var user = await userManager.GetUserAsync(httpContext.User);
        if (user is null)
        {
            return TypedResults.Unauthorized();
        }

        var result = await userManager.ChangePasswordAsync(user, request.CurrentPassword, request.NewPassword);
        if (!result.Succeeded)
        {
            return TypedResults.BadRequest(result.Errors.Select(e => e.Description).ToList());
        }

        return TypedResults.Ok();
    }
}

public sealed class UserProfileDto
{
    public string Id { get; set; } = string.Empty;
    public string UserName { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string FullName { get; set; } = string.Empty;
    public List<string> Roles { get; set; } = [];
    public List<string> Permissions { get; set; } = [];
}

public sealed class ChangePasswordRequest
{
    public string CurrentPassword { get; set; } = string.Empty;
    public string NewPassword { get; set; } = string.Empty;
}
