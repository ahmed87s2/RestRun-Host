using RestRunPlatform.Domain.Entities;

namespace RestRunPlatform.Application.DemoBookings.Common;

public sealed record DemoWeeklyRange(DayOfWeek DayOfWeek, TimeOnly Start, TimeOnly End);

public sealed record DemoInterval(DateTime StartUtc, DateTime EndUtc);

public sealed record DemoStaffSchedule(
    int StaffId,
    IReadOnlyList<DemoWeeklyRange> WeeklyRanges,
    IReadOnlyList<DemoInterval> TimeOff,
    IReadOnlyList<DemoInterval> Bookings);

public sealed record DemoSlot(DateTime StartUtc, DateTime EndUtc, IReadOnlyList<int> FreeStaffIds);

public sealed record DemoSlotRules(int SlotMinutes, int BufferMinutes, int MinNoticeHours, int BookingWindowDays, TimeZoneInfo TimeZone)
{
    public static DemoSlotRules From(DemoBookingSettings settings) => new(
        settings.SlotMinutes,
        settings.BufferMinutes,
        settings.MinNoticeHours,
        settings.BookingWindowDays,
        DemoTimeZones.Resolve(settings.TimeZoneId));
}

public static class DemoTimeZones
{
    public static TimeZoneInfo Resolve(string? timeZoneId)
    {
        foreach (var id in new[] { timeZoneId, DemoBookingSettings.DefaultTimeZoneId, "South Africa Standard Time" })
        {
            if (!string.IsNullOrWhiteSpace(id) && TimeZoneInfo.TryFindSystemTimeZoneById(id, out var tz))
            {
                return tz;
            }
        }

        return TimeZoneInfo.CreateCustomTimeZone("SAST", TimeSpan.FromHours(2), "South Africa Standard Time", "SAST");
    }
}

/// <summary>
/// Pure slot calculation: expands each host's weekly ranges (in the booking time zone) into UTC slots,
/// removes time off and existing bookings (plus buffer), and applies notice/window limits.
/// </summary>
public static class DemoAvailabilityCalculator
{
    public static IReadOnlyList<DemoSlot> Calculate(
        DemoSlotRules rules,
        IEnumerable<DemoStaffSchedule> staff,
        DateTime fromUtc,
        DateTime toUtc,
        DateTime nowUtc)
    {
        var slotLength = TimeSpan.FromMinutes(rules.SlotMinutes);
        var buffer = TimeSpan.FromMinutes(rules.BufferMinutes);
        var earliest = Max(AsUtc(fromUtc), AsUtc(nowUtc).AddHours(rules.MinNoticeHours));
        var latest = Min(AsUtc(toUtc), AsUtc(nowUtc).AddDays(rules.BookingWindowDays));

        if (slotLength <= TimeSpan.Zero || latest <= earliest)
        {
            return [];
        }

        var firstLocalDate = DateOnly.FromDateTime(TimeZoneInfo.ConvertTimeFromUtc(earliest, rules.TimeZone)).AddDays(-1);
        var lastLocalDate = DateOnly.FromDateTime(TimeZoneInfo.ConvertTimeFromUtc(latest, rules.TimeZone)).AddDays(1);

        var slots = new SortedDictionary<DateTime, List<int>>();

        foreach (var schedule in staff)
        {
            for (var date = firstLocalDate; date <= lastLocalDate; date = date.AddDays(1))
            {
                foreach (var range in schedule.WeeklyRanges.Where(r => r.DayOfWeek == date.DayOfWeek && r.End > r.Start))
                {
                    var rangeStart = ToUtc(date, range.Start, rules.TimeZone);
                    var rangeEnd = ToUtc(date, range.End, rules.TimeZone);

                    for (var start = rangeStart; start + slotLength <= rangeEnd; start += slotLength)
                    {
                        var end = start + slotLength;
                        if (start < earliest || end > latest || IsBusy(schedule, start, end, buffer))
                        {
                            continue;
                        }

                        if (!slots.TryGetValue(start, out var free))
                        {
                            free = [];
                            slots[start] = free;
                        }

                        if (!free.Contains(schedule.StaffId))
                        {
                            free.Add(schedule.StaffId);
                        }
                    }
                }
            }
        }

        return slots
            .Select(kv => new DemoSlot(kv.Key, kv.Key + slotLength, kv.Value))
            .ToList();
    }

    /// <summary>
    /// Picks the host with the fewest scheduled demos that day; ties go to whoever was assigned longest ago.
    /// </summary>
    public static int? PickStaff(
        IReadOnlyList<int> freeStaffIds,
        IReadOnlyDictionary<int, int> bookingsOnDay,
        IReadOnlyDictionary<int, DateTime?> lastAssignedUtc)
    {
        return freeStaffIds
            .OrderBy(id => bookingsOnDay.GetValueOrDefault(id))
            .ThenBy(id => lastAssignedUtc.GetValueOrDefault(id) ?? DateTime.MinValue)
            .ThenBy(id => id)
            .Select(id => (int?)id)
            .FirstOrDefault();
    }

    private static bool IsBusy(DemoStaffSchedule schedule, DateTime start, DateTime end, TimeSpan buffer) =>
        schedule.TimeOff.Any(t => start < AsUtc(t.EndUtc) && end > AsUtc(t.StartUtc)) ||
        schedule.Bookings.Any(b => start < AsUtc(b.EndUtc) + buffer && end > AsUtc(b.StartUtc) - buffer);

    private static DateTime ToUtc(DateOnly date, TimeOnly time, TimeZoneInfo timeZone) =>
        TimeZoneInfo.ConvertTimeToUtc(date.ToDateTime(time, DateTimeKind.Unspecified), timeZone);

    private static DateTime AsUtc(DateTime value) =>
        value.Kind switch
        {
            DateTimeKind.Utc => value,
            DateTimeKind.Local => value.ToUniversalTime(),
            _ => DateTime.SpecifyKind(value, DateTimeKind.Utc)
        };

    private static DateTime Max(DateTime a, DateTime b) => a > b ? a : b;

    private static DateTime Min(DateTime a, DateTime b) => a < b ? a : b;
}
