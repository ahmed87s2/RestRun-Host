using RestRunPlatform.Application.Common.Models;

namespace RestRunPlatform.Application.Common.Interfaces;

public interface IIdentityService
{
    Task<string?> GetUserNameAsync(string userId);

    Task<bool> IsInRoleAsync(string userId, string role);

    Task<bool> AuthorizeAsync(string userId, string policyName);

    Task<(Result Result, string UserId)> CreateUserAsync(string userName, string password);

    Task<(Result Result, string UserId)> CreateUserAsync(string email, string fullName, string password, string role);

    Task<(string Email, string? FullName)?> GetUserContactAsync(string userId);

    Task<string?> FindUserIdByEmailAsync(string email);

    Task<Result> AddToRoleAsync(string userId, string role);

    Task<Result> DeleteUserAsync(string userId);
}
