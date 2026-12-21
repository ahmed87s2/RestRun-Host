using RestRunPlatform.Application.Common.Interfaces;
using RestRunPlatform.Domain.Entities;
using RestRunPlatform.Domain.Enums;

namespace RestRunPlatform.Application.DemoBookings.Common;

public static class DemoScheduleLoader
{
    public static async Task<DemoBookingSettings> GetSettingsAsync(IApplicationDbContext context, CancellationToken cancellationToken) =>
        await context.DemoBookingSettings.AsNoTracking().OrderBy(s => s.Id).FirstOrDefaultAsync(cancellationToken)
        ?? new DemoBookingSettings();

    /// <summary>Loads the schedules of all active demo hosts that overlap the given UTC window.</summary>
    public static async Task<List<DemoStaffSchedule>> LoadActiveSchedulesAsync(
        IApplicationDbContext context,
        DateTime fromUtc,
        DateTime toUtc,
        CancellationToken cancellationToken)
    {
        var staff = await context.DemoStaffProfiles
            .AsNoTracking()
            .Where(s => s.IsActive)
            .Select(s => new
            {
                s.Id,
                Rules = s.AvailabilityRules.Select(r => new DemoWeeklyRange(r.DayOfWeek, r.StartTime, r.EndTime)).ToList(),
                TimeOff = s.TimeOff
                    .Where(t => t.EndUtc > fromUtc && t.StartUtc < toUtc)
                    .Select(t => new DemoInterval(t.StartUtc, t.EndUtc))
                    .ToList()
            })
            .ToListAsync(cancellationToken);

        var bookingWindowStart = fromUtc.AddDays(-1);
        var bookingWindowEnd = toUtc.AddDays(1);
        var bookings = await context.DemoBookings
            .AsNoTracking()
            .Where(b => b.Status == DemoBookingStatus.Scheduled && b.EndUtc > bookingWindowStart && b.StartUtc < bookingWindowEnd)
            .Select(b => new { b.StaffProfileId, b.StartUtc, b.EndUtc })
            .ToListAsync(cancellationToken);

        var bookingsByStaff = bookings.ToLookup(b => b.StaffProfileId, b => new DemoInterval(b.StartUtc, b.EndUtc));

        return staff
            .Select(s => new DemoStaffSchedule(s.Id, s.Rules, s.TimeOff, bookingsByStaff[s.Id].ToList()))
            .ToList();
    }
}
