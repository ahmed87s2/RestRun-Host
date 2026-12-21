using RestRunPlatform.Application.Common.Interfaces;
using RestRunPlatform.Application.Common.Security;
using RestRunPlatform.Application.DemoBookings.Common;
using RestRunPlatform.Domain.Constants;

namespace RestRunPlatform.Application.DemoBookings.Queries.GetMyDemoCalendar;

[Authorize(Policy = Permissions.DemoCalendarManageOwn)]
public record GetMyDemoCalendarQuery(DateTime? FromUtc = null, DateTime? ToUtc = null) : IRequest<MyDemoCalendarVm>;

public sealed record MyDemoCalendarVm(
    int ProfileId,
    string DisplayName,
    string Email,
    bool IsActive,
    string? DefaultMeetingLink,
    string TimeZoneId,
    int SlotMinutes,
    IReadOnlyList<DemoWeeklyRangeDto> WeeklyAvailability,
    IReadOnlyList<DemoTimeOffDto> TimeOff,
    IReadOnlyList<DemoBookingDto> Bookings);

public class GetMyDemoCalendarQueryHandler : IRequestHandler<GetMyDemoCalendarQuery, MyDemoCalendarVm>
{
    private readonly IApplicationDbContext _context;
    private readonly IUser _user;
    private readonly TimeProvider _timeProvider;

    public GetMyDemoCalendarQueryHandler(IApplicationDbContext context, IUser user, TimeProvider timeProvider)
    {
        _context = context;
        _user = user;
        _timeProvider = timeProvider;
    }

    public async Task<MyDemoCalendarVm> Handle(GetMyDemoCalendarQuery request, CancellationToken cancellationToken)
    {
        var profile = await CurrentDemoHost.GetAsync(_context, _user, cancellationToken, includeRules: true);
        var settings = await DemoScheduleLoader.GetSettingsAsync(_context, cancellationToken);

        var now = _timeProvider.GetUtcNow().UtcDateTime;
        var from = request.FromUtc.HasValue ? DemoUtc.Of(request.FromUtc.Value) : now.AddDays(-7);
        var to = request.ToUtc.HasValue ? DemoUtc.Of(request.ToUtc.Value) : now.AddDays(60);

        var timeOff = await _context.DemoTimeOffs
            .AsNoTracking()
            .Where(t => t.StaffProfileId == profile.Id && t.EndUtc >= now)
            .OrderBy(t => t.StartUtc)
            .ToListAsync(cancellationToken);

        var bookings = await _context.DemoBookings
            .AsNoTracking()
            .Where(b => b.StaffProfileId == profile.Id && b.StartUtc >= from && b.StartUtc < to)
            .OrderBy(b => b.StartUtc)
            .ToListAsync(cancellationToken);

        return new MyDemoCalendarVm(
            profile.Id,
            profile.DisplayName,
            profile.Email,
            profile.IsActive,
            profile.DefaultMeetingLink,
            settings.TimeZoneId,
            settings.SlotMinutes,
            profile.AvailabilityRules.OrderBy(r => r.DayOfWeek).ThenBy(r => r.StartTime).Select(DemoWeeklyRangeDto.From).ToList(),
            timeOff.Select(DemoTimeOffDto.From).ToList(),
            bookings.Select(b => DemoBookingDto.From(b, profile.DisplayName)).ToList());
    }
}
