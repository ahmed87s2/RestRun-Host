using RestRunPlatform.Application.Common.Interfaces;
using RestRunPlatform.Application.Common.Security;
using RestRunPlatform.Application.DemoBookings.Common;
using RestRunPlatform.Domain.Constants;
using RestRunPlatform.Domain.Enums;

namespace RestRunPlatform.Application.DemoBookings.Queries.GetDemoTeam;

[Authorize(Policy = Permissions.DemoBookingsView + "|" + Permissions.DemoBookingsManage)]
public record GetDemoTeamQuery : IRequest<IReadOnlyList<DemoStaffDto>>;

public class GetDemoTeamQueryHandler : IRequestHandler<GetDemoTeamQuery, IReadOnlyList<DemoStaffDto>>
{
    private readonly IApplicationDbContext _context;
    private readonly TimeProvider _timeProvider;

    public GetDemoTeamQueryHandler(IApplicationDbContext context, TimeProvider timeProvider)
    {
        _context = context;
        _timeProvider = timeProvider;
    }

    public async Task<IReadOnlyList<DemoStaffDto>> Handle(GetDemoTeamQuery request, CancellationToken cancellationToken)
    {
        var now = _timeProvider.GetUtcNow().UtcDateTime;

        var profiles = await _context.DemoStaffProfiles
            .AsNoTracking()
            .Include(p => p.AvailabilityRules)
            .OrderBy(p => p.DisplayName)
            .ToListAsync(cancellationToken);

        var upcoming = await _context.DemoBookings
            .AsNoTracking()
            .Where(b => b.Status == DemoBookingStatus.Scheduled && b.StartUtc >= now)
            .GroupBy(b => b.StaffProfileId)
            .Select(g => new { g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.Key, x => x.Count, cancellationToken);

        return profiles
            .Select(p => new DemoStaffDto(
                p.Id,
                p.UserId,
                p.DisplayName,
                p.Email,
                p.IsActive,
                p.DefaultMeetingLink,
                p.AvailabilityRules.OrderBy(r => r.DayOfWeek).ThenBy(r => r.StartTime).Select(DemoWeeklyRangeDto.From).ToList(),
                upcoming.GetValueOrDefault(p.Id)))
            .ToList();
    }
}
