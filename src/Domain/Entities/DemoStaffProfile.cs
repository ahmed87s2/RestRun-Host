namespace RestRunPlatform.Domain.Entities;

public class DemoStaffProfile : BaseAuditableEntity
{
    /// <summary>Identity user id of the staff member hosting demos.</summary>
    public string UserId { get; set; } = string.Empty;
    public string DisplayName { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public bool IsActive { get; set; } = true;
    public string? DefaultMeetingLink { get; set; }
    public DateTime? LastAssignedUtc { get; set; }

    public IList<DemoAvailabilityRule> AvailabilityRules { get; private set; } = new List<DemoAvailabilityRule>();
    public IList<DemoTimeOff> TimeOff { get; private set; } = new List<DemoTimeOff>();

    public void ReplaceAvailability(IEnumerable<(DayOfWeek Day, TimeOnly Start, TimeOnly End)> ranges)
    {
        AvailabilityRules.Clear();
        foreach (var (day, start, end) in ranges)
        {
            if (end <= start)
            {
                throw new ArgumentException($"Availability range on {day} must end after it starts.");
            }

            AvailabilityRules.Add(new DemoAvailabilityRule { DayOfWeek = day, StartTime = start, EndTime = end });
        }
    }

    public static IEnumerable<(DayOfWeek Day, TimeOnly Start, TimeOnly End)> DefaultWorkingWeek() =>
        new[] { DayOfWeek.Monday, DayOfWeek.Tuesday, DayOfWeek.Wednesday, DayOfWeek.Thursday, DayOfWeek.Friday }
            .Select(d => (d, new TimeOnly(9, 0), new TimeOnly(17, 0)));
}
