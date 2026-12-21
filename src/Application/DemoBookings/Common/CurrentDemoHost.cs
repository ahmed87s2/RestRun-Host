using RestRunPlatform.Application.Common.Interfaces;
using RestRunPlatform.Domain.Entities;

namespace RestRunPlatform.Application.DemoBookings.Common;

public static class CurrentDemoHost
{
    /// <summary>Returns the tracked demo host profile of the signed-in user, or throws NotFound if they are not a demo host.</summary>
    public static async Task<DemoStaffProfile> GetAsync(
        IApplicationDbContext context,
        IUser user,
        CancellationToken cancellationToken,
        bool includeRules = false)
    {
        var userId = user.Id ?? throw new UnauthorizedAccessException();

        var query = context.DemoStaffProfiles.AsQueryable();
        if (includeRules)
        {
            query = query.Include(p => p.AvailabilityRules);
        }

        var profile = await query.FirstOrDefaultAsync(p => p.UserId == userId, cancellationToken);
        Guard.Against.NotFound(userId, profile, "Demo host profile");
        return profile;
    }
}
