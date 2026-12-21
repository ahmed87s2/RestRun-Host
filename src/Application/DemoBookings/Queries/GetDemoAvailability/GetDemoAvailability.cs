using RestRunPlatform.Application.Common.Interfaces;
using RestRunPlatform.Application.DemoBookings.Common;

namespace RestRunPlatform.Application.DemoBookings.Queries.GetDemoAvailability;

public record GetDemoAvailabilityQuery(DateTime? FromUtc = null, DateTime? ToUtc = null) : IRequest<DemoAvailabilityVm>;

/// <summary>Public availability: slot start times only, never host identities.</summary>
public sealed record DemoAvailabilityVm(
    bool IsEnabled,
    int SlotMinutes,
    string TimeZoneId,
    int BookingWindowDays,
    IReadOnlyList<DateTime> Slots);

public class GetDemoAvailabilityQueryHandler : IRequestHandler<GetDemoAvailabilityQuery, DemoAvailabilityVm>
{
    private const int MaxRangeDays = 62;

    private readonly IApplicationDbContext _context;
    private readonly TimeProvider _timeProvider;

    public GetDemoAvailabilityQueryHandler(IApplicationDbContext context, TimeProvider timeProvider)
    {
        _context = context;
        _timeProvider = timeProvider;
    }

    public async Task<DemoAvailabilityVm> Handle(GetDemoAvailabilityQuery request, CancellationToken cancellationToken)
    {
        var settings = await DemoScheduleLoader.GetSettingsAsync(_context, cancellationToken);
        if (!settings.IsEnabled)
        {
            return new DemoAvailabilityVm(false, settings.SlotMinutes, settings.TimeZoneId, settings.BookingWindowDays, []);
        }

        var now = _timeProvider.GetUtcNow().UtcDateTime;
        var from = request.FromUtc.HasValue ? DemoUtc.Of(request.FromUtc.Value) : now;
        if (from < now)
        {
            from = now;
        }

        var to = request.ToUtc.HasValue ? DemoUtc.Of(request.ToUtc.Value) : now.AddDays(settings.BookingWindowDays);
        if (to > from.AddDays(MaxRangeDays))
        {
            to = from.AddDays(MaxRangeDays);
        }

        var schedules = await DemoScheduleLoader.LoadActiveSchedulesAsync(_context, from, to, cancellationToken);
        var slots = DemoAvailabilityCalculator.Calculate(DemoSlotRules.From(settings), schedules, from, to, now);

        return new DemoAvailabilityVm(
            true,
            settings.SlotMinutes,
            settings.TimeZoneId,
            settings.BookingWindowDays,
            slots.Select(s => s.StartUtc).ToList());
    }
}
