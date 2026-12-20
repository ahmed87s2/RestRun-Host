using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using RestRunPlatform.Domain.Constants;
using RestRunPlatform.Infrastructure.Identity;

namespace RestRunPlatform.Web.Endpoints;

public class UserManagement : IEndpointGroup
{
    public static string RoutePrefix => "/api/user-management";

    public static void Map(RouteGroupBuilder groupBuilder)
    {
        groupBuilder.RequireAuthorization(Permissions.UsersView);

        groupBuilder.MapGet("/", GetAllUsers).RequireAuthorization(Permissions.UsersView);
        groupBuilder.MapPost("/", CreateUser).RequireAuthorization(Permissions.UsersCreate);
        groupBuilder.MapPut("/{id}", UpdateUser).RequireAuthorization(Permissions.UsersEdit);
        groupBuilder.MapDelete("/{id}", DeleteUser).RequireAuthorization(Permissions.UsersDelete);
        groupBuilder.MapPost("/{id}/reset-password", ResetPassword).RequireAuthorization(Permissions.UsersEdit);
        groupBuilder.MapPut("/{id}/toggle-active", ToggleActive).RequireAuthorization(Permissions.UsersEdit);
    }

    [EndpointSummary("Get all users")]
    public static async Task<Ok<List<UserManagementDto>>> GetAllUsers(
        UserManager<ApplicationUser> userManager)
    {
        var users = await userManager.Users
            .OrderBy(u => u.FullName ?? u.Email ?? u.UserName)
            .ToListAsync();

        var result = new List<UserManagementDto>(users.Count);
        foreach (var user in users)
        {
            var roles = (await userManager.GetRolesAsync(user)).ToList();
            var isActive = !(user.LockoutEnd.HasValue && user.LockoutEnd.Value > DateTimeOffset.UtcNow);
            result.Add(new UserManagementDto
            {
                Id = user.Id,
                UserName = user.UserName ?? string.Empty,
                Email = user.Email ?? string.Empty,
                FullName = user.FullName ?? string.Empty,
                EmailConfirmed = user.EmailConfirmed,
                IsActive = isActive,
                Roles = roles
            });
        }

        return TypedResults.Ok(result);
    }

    [EndpointSummary("Create a new user")]
    public static async Task<Results<Ok<UserManagementDto>, BadRequest<List<string>>>> CreateUser(
        UserManager<ApplicationUser> userManager,
        RoleManager<IdentityRole> roleManager,
        [FromBody] CreateUserCommand command)
    {
        var email = command.Email?.Trim();
        var userName = string.IsNullOrWhiteSpace(command.UserName) ? email : command.UserName.Trim();

        if (string.IsNullOrWhiteSpace(userName))
        {
            return TypedResults.BadRequest(new List<string> { "Email or username is required." });
        }

        if (string.IsNullOrWhiteSpace(command.Password))
        {
            return TypedResults.BadRequest(new List<string> { "Password is required." });
        }

        if (string.IsNullOrWhiteSpace(command.Role))
        {
            return TypedResults.BadRequest(new List<string> { "Role is required." });
        }

        var role = await roleManager.FindByNameAsync(command.Role.Trim());
        if (role is null)
        {
            return TypedResults.BadRequest(new List<string> { $"Role '{command.Role}' does not exist." });
        }

        var user = new ApplicationUser
        {
            UserName = userName,
            Email = string.IsNullOrWhiteSpace(email) ? userName : email,
            FullName = command.FullName?.Trim(),
            EmailConfirmed = true
        };

        var createResult = await userManager.CreateAsync(user, command.Password);
        if (!createResult.Succeeded)
        {
            return TypedResults.BadRequest(createResult.Errors.Select(e => e.Description).ToList());
        }

        await userManager.AddToRoleAsync(user, role.Name!);

        return TypedResults.Ok(new UserManagementDto
        {
            Id = user.Id,
            UserName = user.UserName ?? string.Empty,
            Email = user.Email ?? string.Empty,
            FullName = user.FullName ?? string.Empty,
            EmailConfirmed = user.EmailConfirmed,
            IsActive = true,
            Roles = [role.Name!]
        });
    }

    [EndpointSummary("Update a user")]
    public static async Task<Results<Ok, BadRequest<List<string>>, NotFound>> UpdateUser(
        UserManager<ApplicationUser> userManager,
        RoleManager<IdentityRole> roleManager,
        string id,
        [FromBody] UpdateUserCommand command)
    {
        var user = await userManager.FindByIdAsync(id);
        if (user is null)
        {
            return TypedResults.NotFound();
        }

        if (command.FullName is not null)
        {
            user.FullName = command.FullName.Trim();
        }

        if (!string.IsNullOrWhiteSpace(command.Email))
        {
            user.Email = command.Email.Trim();
        }

        if (!string.IsNullOrWhiteSpace(command.Role))
        {
            var role = await roleManager.FindByNameAsync(command.Role.Trim());
            if (role is null)
            {
                return TypedResults.BadRequest(new List<string> { $"Role '{command.Role}' does not exist." });
            }

            var currentRoles = await userManager.GetRolesAsync(user);
            if (currentRoles.Count > 0)
            {
                await userManager.RemoveFromRolesAsync(user, currentRoles);
            }

            await userManager.AddToRoleAsync(user, role.Name!);
        }

        var result = await userManager.UpdateAsync(user);
        if (!result.Succeeded)
        {
            return TypedResults.BadRequest(result.Errors.Select(e => e.Description).ToList());
        }

        return TypedResults.Ok();
    }

    [EndpointSummary("Delete a user")]
    public static async Task<Results<Ok, BadRequest<string>, NotFound>> DeleteUser(
        UserManager<ApplicationUser> userManager,
        HttpContext httpContext,
        string id)
    {
        var currentUserId = userManager.GetUserId(httpContext.User);
        if (string.Equals(currentUserId, id, StringComparison.Ordinal))
        {
            return TypedResults.BadRequest("You cannot delete your own account.");
        }

        var user = await userManager.FindByIdAsync(id);
        if (user is null)
        {
            return TypedResults.NotFound();
        }

        var result = await userManager.DeleteAsync(user);
        if (!result.Succeeded)
        {
            return TypedResults.BadRequest(string.Join("; ", result.Errors.Select(e => e.Description)));
        }

        return TypedResults.Ok();
    }

    [EndpointSummary("Reset user password")]
    public static async Task<Results<Ok, BadRequest<List<string>>, NotFound>> ResetPassword(
        UserManager<ApplicationUser> userManager,
        string id,
        [FromBody] ResetPasswordCommand command)
    {
        var user = await userManager.FindByIdAsync(id);
        if (user is null)
        {
            return TypedResults.NotFound();
        }

        if (string.IsNullOrWhiteSpace(command.NewPassword))
        {
            return TypedResults.BadRequest(new List<string> { "New password is required." });
        }

        var token = await userManager.GeneratePasswordResetTokenAsync(user);
        var result = await userManager.ResetPasswordAsync(user, token, command.NewPassword);
        if (!result.Succeeded)
        {
            return TypedResults.BadRequest(result.Errors.Select(e => e.Description).ToList());
        }

        return TypedResults.Ok();
    }

    [EndpointSummary("Toggle user active status")]
    public static async Task<Results<Ok, BadRequest<string>, NotFound>> ToggleActive(
        UserManager<ApplicationUser> userManager,
        HttpContext httpContext,
        string id)
    {
        var currentUserId = userManager.GetUserId(httpContext.User);
        if (string.Equals(currentUserId, id, StringComparison.Ordinal))
        {
            return TypedResults.BadRequest("You cannot deactivate your own account.");
        }

        var user = await userManager.FindByIdAsync(id);
        if (user is null)
        {
            return TypedResults.NotFound();
        }

        if (await userManager.IsLockedOutAsync(user))
        {
            await userManager.SetLockoutEndDateAsync(user, null);
        }
        else
        {
            await userManager.SetLockoutEnabledAsync(user, true);
            await userManager.SetLockoutEndDateAsync(user, DateTimeOffset.MaxValue);
        }

        return TypedResults.Ok();
    }
}

public sealed class UserManagementDto
{
    public string Id { get; set; } = string.Empty;
    public string UserName { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string FullName { get; set; } = string.Empty;
    public bool EmailConfirmed { get; set; }
    public bool IsActive { get; set; }
    public List<string> Roles { get; set; } = [];
}

public sealed class CreateUserCommand
{
    public string UserName { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string FullName { get; set; } = string.Empty;
    public string Password { get; set; } = string.Empty;
    public string Role { get; set; } = string.Empty;
}

public sealed class UpdateUserCommand
{
    public string? FullName { get; set; }
    public string? Email { get; set; }
    public string? Role { get; set; }
}

public sealed class ResetPasswordCommand
{
    public string NewPassword { get; set; } = string.Empty;
}
