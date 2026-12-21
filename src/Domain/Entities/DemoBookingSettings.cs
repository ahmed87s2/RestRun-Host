namespace RestRunPlatform.Domain.Entities;

/// <summary>Single-row configuration for public demo booking.</summary>
public class DemoBookingSettings : BaseAuditableEntity
{
    public const string DefaultTimeZoneId = "Africa/Johannesburg";

    public bool IsEnabled { get; set; } = true;
    public int SlotMinutes { get; set; } = 30;
    public int BufferMinutes { get; set; } = 10;
    public int MinNoticeHours { get; set; } = 4;
    public int BookingWindowDays { get; set; } = 21;
    public string TimeZoneId { get; set; } = DefaultTimeZoneId;
}
