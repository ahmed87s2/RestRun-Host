namespace RestRunPlatform.Domain.Entities;

public class DemoBooking : BaseAuditableEntity
{
    public string Reference { get; set; } = string.Empty;
    public string CancelToken { get; set; } = string.Empty;

    public int StaffProfileId { get; set; }
    public DemoStaffProfile StaffProfile { get; set; } = null!;

    public DateTime StartUtc { get; set; }
    public DateTime EndUtc { get; set; }
    public DemoBookingStatus Status { get; set; } = DemoBookingStatus.Scheduled;

    public string VisitorName { get; set; } = string.Empty;
    public string VisitorEmail { get; set; } = string.Empty;
    public string? VisitorPhone { get; set; }
    public string? BusinessName { get; set; }
    public string? BusinessType { get; set; }
    public int? Branches { get; set; }
    public string? Notes { get; set; }
    public string? MeetingLink { get; set; }
    public string? CancellationReason { get; set; }

    /// <summary>Id of the linked external calendar event (Google Calendar), when one was created.</summary>
    public string? ExternalEventId { get; set; }

    public void Cancel(string? reason)
    {
        if (Status != DemoBookingStatus.Scheduled)
        {
            throw new InvalidOperationException("Only scheduled demos can be cancelled.");
        }

        Status = DemoBookingStatus.Cancelled;
        CancellationReason = reason;
    }
}
