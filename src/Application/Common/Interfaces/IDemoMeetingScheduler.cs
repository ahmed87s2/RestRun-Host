using RestRunPlatform.Domain.Entities;

namespace RestRunPlatform.Application.Common.Interfaces;

public sealed record DemoMeetingResult(string EventId, string? MeetLink);

/// <summary>
/// Creates/cancels the calendar event (with video meeting link) for a demo booking in the demo team's calendar.
/// Implementations must not throw: failures are logged and reported by returning null / completing silently.
/// </summary>
public interface IDemoMeetingScheduler
{
    Task<DemoMeetingResult?> CreateMeetingAsync(DemoBooking booking, DemoStaffProfile host, CancellationToken cancellationToken);

    Task CancelMeetingAsync(DemoBooking booking, CancellationToken cancellationToken);
}
