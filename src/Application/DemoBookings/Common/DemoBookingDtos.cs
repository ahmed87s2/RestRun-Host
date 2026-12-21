using System.Globalization;
using RestRunPlatform.Domain.Entities;

namespace RestRunPlatform.Application.DemoBookings.Common;

public sealed record DemoWeeklyRangeDto(DayOfWeek DayOfWeek, string Start, string End)
{
    public const string TimeFormat = "HH:mm";

    public static DemoWeeklyRangeDto From(DemoAvailabilityRule rule) => new(
        rule.DayOfWeek,
        rule.StartTime.ToString(TimeFormat, CultureInfo.InvariantCulture),
        rule.EndTime.ToString(TimeFormat, CultureInfo.InvariantCulture));

    public static bool TryParseTime(string? value, out TimeOnly time) =>
        TimeOnly.TryParseExact(value, TimeFormat, CultureInfo.InvariantCulture, DateTimeStyles.None, out time);
}

public sealed record DemoTimeOffDto(int Id, DateTime StartUtc, DateTime EndUtc, string? Reason)
{
    public static DemoTimeOffDto From(DemoTimeOff t) => new(t.Id, DemoUtc.Of(t.StartUtc), DemoUtc.Of(t.EndUtc), t.Reason);
}

public sealed record DemoStaffDto(
    int Id,
    string UserId,
    string DisplayName,
    string Email,
    bool IsActive,
    string? DefaultMeetingLink,
    IReadOnlyList<DemoWeeklyRangeDto> WeeklyAvailability,
    int UpcomingBookings);

public sealed record DemoBookingDto(
    int Id,
    string Reference,
    DateTime StartUtc,
    DateTime EndUtc,
    string Status,
    int StaffProfileId,
    string HostName,
    string VisitorName,
    string VisitorEmail,
    string? VisitorPhone,
    string? BusinessName,
    string? BusinessType,
    int? Branches,
    string? Notes,
    string? MeetingLink,
    string? CancellationReason)
{
    public static DemoBookingDto From(DemoBooking b, string hostName) => new(
        b.Id, b.Reference, DemoUtc.Of(b.StartUtc), DemoUtc.Of(b.EndUtc), b.Status.ToString(), b.StaffProfileId, hostName,
        b.VisitorName, b.VisitorEmail, b.VisitorPhone, b.BusinessName, b.BusinessType, b.Branches, b.Notes,
        b.MeetingLink, b.CancellationReason);
}

public sealed record DemoBookingSettingsDto(
    bool IsEnabled,
    int SlotMinutes,
    int BufferMinutes,
    int MinNoticeHours,
    int BookingWindowDays,
    string TimeZoneId)
{
    public static DemoBookingSettingsDto From(DemoBookingSettings s) =>
        new(s.IsEnabled, s.SlotMinutes, s.BufferMinutes, s.MinNoticeHours, s.BookingWindowDays, s.TimeZoneId);
}

public static class DemoUtc
{
    /// <summary>EF returns DateTime with Unspecified kind; mark as UTC so JSON serializes with a 'Z' suffix.</summary>
    public static DateTime Of(DateTime value) =>
        value.Kind == DateTimeKind.Utc ? value : DateTime.SpecifyKind(value, DateTimeKind.Utc);
}
