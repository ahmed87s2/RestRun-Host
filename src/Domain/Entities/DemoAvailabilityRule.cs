namespace RestRunPlatform.Domain.Entities;

/// <summary>Weekly recurring working range for a demo host, in the booking time zone.</summary>
public class DemoAvailabilityRule : BaseEntity
{
    public int StaffProfileId { get; set; }
    public DemoStaffProfile StaffProfile { get; set; } = null!;
    public DayOfWeek DayOfWeek { get; set; }
    public TimeOnly StartTime { get; set; }
    public TimeOnly EndTime { get; set; }
}
