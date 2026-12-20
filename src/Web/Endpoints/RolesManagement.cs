using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using RestRunPlatform.Domain.Constants;
using RestRunPlatform.Infrastructure.Data;

namespace RestRunPlatform.Web.Endpoints;

public class RolesManagement : IEndpointGroup
{
    public static string RoutePrefix => "/api/roles";

    public static void Map(RouteGroupBuilder groupBuilder)
    {
        groupBuilder.RequireAuthorization(Permissions.RolesView);

        groupBuilder.MapGet("/", GetAllRoles).RequireAuthorization(Permissions.RolesView);
        groupBuilder.MapPost("/", CreateRole).RequireAuthorization(Permissions.RolesCreate);
        groupBuilder.MapPut("/{id}", UpdateRole).RequireAuthorization(Permissions.RolesEdit);
        groupBuilder.MapDelete("/{id}", DeleteRole).RequireAuthorization(Permissions.RolesDelete);

        groupBuilder.MapGet("/{id}/permissions", GetRolePermissions).RequireAuthorization(Permissions.RolesView);
        groupBuilder.MapPut("/{id}/permissions", UpdateRolePermissions).RequireAuthorization(Permissions.RolesEdit);

        groupBuilder.MapGet("/permissions", GetPermissionCatalog).RequireAuthorization(Permissions.RolesView);
    }

    [EndpointSummary("Get all roles")]
    public static async Task<Ok<List<RoleDto>>> GetAllRoles(ApplicationDbContext db)
    {
        var roles = await db.Roles
            .OrderBy(r => r.Name)
            .Select(r => new RoleDto(r.Id, r.Name!, r.NormalizedName!))
            .ToListAsync();

        var allClaims = await db.RoleClaims
            .Where(rc => rc.ClaimType == "permission" && rc.ClaimValue != null)
            .ToListAsync();

        foreach (var dto in roles)
        {
            var roleClaims = allClaims.Where(c => c.RoleId == dto.Id).ToList();
            dto.PermissionCount = roleClaims.Count;
            dto.Permissions = roleClaims.Select(c => c.ClaimValue!).ToList();
        }

        return TypedResults.Ok(roles);
    }

    [EndpointSummary("Create a new role")]
    public static async Task<Results<Ok<RoleDto>, BadRequest<string>>> CreateRole(
        RoleManager<IdentityRole> roleManager,
        [FromBody] CreateRoleCommand command)
    {
        if (string.IsNullOrWhiteSpace(command.Name))
        {
            return TypedResults.BadRequest("Role name is required.");
        }

        var trimmedName = command.Name.Trim();
        var existing = await roleManager.FindByNameAsync(trimmedName);
        if (existing is not null)
        {
            return TypedResults.BadRequest($"Role '{trimmedName}' already exists.");
        }

        var role = new IdentityRole(trimmedName);
        var result = await roleManager.CreateAsync(role);
        if (!result.Succeeded)
        {
            return TypedResults.BadRequest(string.Join("; ", result.Errors.Select(e => e.Description)));
        }

        var validPermissions = Permissions.AllPermissions.ToHashSet(StringComparer.Ordinal);
        if (command.Permissions is { Count: > 0 })
        {
            foreach (var permission in command.Permissions.Distinct(StringComparer.Ordinal))
            {
                if (validPermissions.Contains(permission))
                {
                    await roleManager.AddClaimAsync(role, new Claim("permission", permission));
                }
            }
        }

        var claims = await roleManager.GetClaimsAsync(role);
        var permList = claims.Where(c => c.Type == "permission").Select(c => c.Value).ToList();
        var dto = new RoleDto(role.Id, role.Name!, role.NormalizedName!)
        {
            PermissionCount = permList.Count,
            Permissions = permList
        };

        return TypedResults.Ok(dto);
    }

    [EndpointSummary("Update a role")]
    public static async Task<Results<Ok, BadRequest<string>, NotFound>> UpdateRole(
        RoleManager<IdentityRole> roleManager,
        string id,
        [FromBody] UpdateRoleCommand command)
    {
        var role = await roleManager.FindByIdAsync(id);
        if (role is null)
        {
            return TypedResults.NotFound();
        }

        if (string.IsNullOrWhiteSpace(command.Name))
        {
            return TypedResults.BadRequest("Role name is required.");
        }

        var trimmedName = command.Name.Trim();
        if (Roles.IsBuiltIn(role.Name) && !string.Equals(role.Name, trimmedName, StringComparison.Ordinal))
        {
            return TypedResults.BadRequest($"Cannot rename built-in role '{role.Name}'.");
        }

        role.Name = trimmedName;
        var result = await roleManager.UpdateAsync(role);
        if (!result.Succeeded)
        {
            return TypedResults.BadRequest(string.Join("; ", result.Errors.Select(e => e.Description)));
        }

        return TypedResults.Ok();
    }

    [EndpointSummary("Delete a role")]
    public static async Task<Results<Ok, BadRequest<string>, NotFound>> DeleteRole(
        RoleManager<IdentityRole> roleManager,
        string id)
    {
        var role = await roleManager.FindByIdAsync(id);
        if (role is null)
        {
            return TypedResults.NotFound();
        }

        if (Roles.IsBuiltIn(role.Name))
        {
            return TypedResults.BadRequest($"Cannot delete built-in role '{role.Name}'.");
        }

        var result = await roleManager.DeleteAsync(role);
        if (!result.Succeeded)
        {
            return TypedResults.BadRequest(string.Join("; ", result.Errors.Select(e => e.Description)));
        }

        return TypedResults.Ok();
    }

    [EndpointSummary("Get role permissions")]
    public static async Task<Results<Ok<List<string>>, NotFound>> GetRolePermissions(
        ApplicationDbContext db,
        string id)
    {
        var exists = await db.Roles.AnyAsync(r => r.Id == id);
        if (!exists)
        {
            return TypedResults.NotFound();
        }

        var permissions = await db.RoleClaims
            .Where(rc => rc.RoleId == id && rc.ClaimType == "permission" && rc.ClaimValue != null)
            .Select(rc => rc.ClaimValue!)
            .ToListAsync();

        return TypedResults.Ok(permissions);
    }

    [EndpointSummary("Update role permissions")]
    public static async Task<Results<Ok, BadRequest<string>, NotFound>> UpdateRolePermissions(
        ApplicationDbContext db,
        string id,
        [FromBody] UpdatePermissionsCommand command)
    {
        var role = await db.Roles.FirstOrDefaultAsync(r => r.Id == id);
        if (role is null)
        {
            return TypedResults.NotFound();
        }

        var existingClaims = await db.RoleClaims
            .Where(rc => rc.RoleId == id && rc.ClaimType == "permission")
            .ToListAsync();
        db.RoleClaims.RemoveRange(existingClaims);

        var validPermissions = Permissions.AllPermissions.ToHashSet(StringComparer.Ordinal);
        if (command.Permissions is not null)
        {
            foreach (var permission in command.Permissions.Distinct(StringComparer.Ordinal))
            {
                if (validPermissions.Contains(permission))
                {
                    db.RoleClaims.Add(new IdentityRoleClaim<string>
                    {
                        RoleId = id,
                        ClaimType = "permission",
                        ClaimValue = permission
                    });
                }
            }
        }

        await db.SaveChangesAsync();
        return TypedResults.Ok();
    }

    [EndpointSummary("Get permission catalog")]
    public static Ok<List<PermissionModuleDto>> GetPermissionCatalog()
    {
        var modules = PermissionModules.All.Select(m => new PermissionModuleDto
        {
            Key = m.Key,
            Name = m.Name,
            Description = m.Description,
            Permissions = m.Permissions.Select(p => new PermissionDefDto
            {
                Value = p.Value,
                Label = p.Label,
                Description = p.Description
            }).ToList()
        }).ToList();

        return TypedResults.Ok(modules);
    }
}

public sealed class RoleDto
{
    public string Id { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string NormalizedName { get; set; } = string.Empty;
    public int PermissionCount { get; set; }
    public List<string> Permissions { get; set; } = [];
    public bool IsBuiltIn { get; set; }

    public RoleDto(string id, string name, string normalizedName)
    {
        Id = id;
        Name = name;
        NormalizedName = normalizedName;
        IsBuiltIn = Roles.IsBuiltIn(name);
    }
}

public sealed class CreateRoleCommand
{
    public string Name { get; set; } = string.Empty;
    public List<string>? Permissions { get; set; }
}

public sealed class UpdateRoleCommand
{
    public string Name { get; set; } = string.Empty;
}

public sealed class UpdatePermissionsCommand
{
    public List<string>? Permissions { get; set; }
}

public sealed class PermissionModuleDto
{
    public string Key { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public List<PermissionDefDto> Permissions { get; set; } = [];
}

public sealed class PermissionDefDto
{
    public string Value { get; set; } = string.Empty;
    public string Label { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
}
