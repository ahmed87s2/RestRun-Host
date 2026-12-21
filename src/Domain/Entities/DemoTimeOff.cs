namespace RestRunPlatform.Domain.Entities;

public class DemoTimeOff : BaseEntity
{
    public int StaffProfileId { get; set; }
    public DemoStaffProfile StaffProfile { get; set; } = null!;
    public DateTime StartUtc { get; set; }
    public DateTime EndUtc { get; set; }
    public string? Reason { get; set; }
}
