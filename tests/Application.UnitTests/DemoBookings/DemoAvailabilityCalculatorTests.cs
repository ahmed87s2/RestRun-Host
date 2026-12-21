using NUnit.Framework;
using RestRunPlatform.Application.DemoBookings.Common;
using RestRunPlatform.Domain.Entities;
using Shouldly;

namespace RestRunPlatform.Application.UnitTests.DemoBookings;

public class DemoAvailabilityCalculatorTests
{
    // Monday 2027-01-04 00:00 UTC (02:00 SAST)
    private static readonly DateTime Monday = new(2027, 1, 4, 0, 0, 0, DateTimeKind.Utc);

    private static readonly DemoSlotRules Rules = DemoSlotRules.From(new DemoBookingSettings
    {
        SlotMinutes = 30,
        BufferMinutes = 0,
        MinNoticeHours = 0,
        BookingWindowDays = 30,
        TimeZoneId = DemoBookingSettings.DefaultTimeZoneId
    });

    private static DemoStaffSchedule Staff(int id, IEnumerable<DemoWeeklyRange> ranges, IEnumerable<DemoInterval>? timeOff = null, IEnumerable<DemoInterval>? bookings = null) =>
        new(id, ranges.ToList(), (timeOff ?? []).ToList(), (bookings ?? []).ToList());

    private static DemoWeeklyRange Range(DayOfWeek day, int startHour, int endHour) =>
        new(day, new TimeOnly(startHour, 0), new TimeOnly(endHour, 0));

    [Test]
    public void ExpandsWeeklyRangesFromSastToUtc()
    {
        var staff = Staff(1, [Range(DayOfWeek.Monday, 9, 11)]);

        var slots = DemoAvailabilityCalculator.Calculate(Rules, [staff], Monday, Monday.AddDays(1), Monday);

        // 09:00-11:00 SAST == 07:00-09:00 UTC => four 30-minute slots
        slots.Select(s => s.StartUtc).ShouldBe(
        [
            Monday.AddHours(7),
            Monday.AddHours(7.5),
            Monday.AddHours(8),
            Monday.AddHours(8.5)
        ]);
        slots.ShouldAllBe(s => s.EndUtc - s.StartUtc == TimeSpan.FromMinutes(30));
        slots.ShouldAllBe(s => s.StartUtc.Kind == DateTimeKind.Utc);
    }

    [Test]
    public void RemovesTimeOffAndBookingsIncludingBuffer()
    {
        var rules = Rules with { BufferMinutes = 15 };
        var staff = Staff(
            1,
            [Range(DayOfWeek.Monday, 9, 12)],
            timeOff: [new DemoInterval(Monday.AddHours(7), Monday.AddHours(8))],
            bookings: [new DemoInterval(Monday.AddHours(9), Monday.AddHours(9.5))]);

        var slots = DemoAvailabilityCalculator.Calculate(rules, [staff], Monday, Monday.AddDays(1), Monday);

        // Range 07:00-10:00 UTC. Time off removes 07:00-08:00. Booking 09:00-09:30 (+15m buffer) blocks 08:30, 09:00 and 09:30.
        slots.Select(s => s.StartUtc).ShouldBe([Monday.AddHours(8)]);
    }

    [Test]
    public void AppliesMinimumNoticeAndBookingWindow()
    {
        var rules = Rules with { MinNoticeHours = 1, BookingWindowDays = 1 };
        var staff = Staff(1, [Range(DayOfWeek.Monday, 9, 11), Range(DayOfWeek.Tuesday, 9, 11)]);
        var now = Monday.AddHours(7); // 09:00 SAST Monday

        var slots = DemoAvailabilityCalculator.Calculate(rules, [staff], Monday, Monday.AddDays(7), now);

        // Earliest is 08:00 UTC Monday; window ends 07:00 UTC Tuesday, so Tuesday 07:00 slot doesn't fit.
        slots.Select(s => s.StartUtc).ShouldBe([Monday.AddHours(8), Monday.AddHours(8.5)]);
    }

    [Test]
    public void CombinesHostsIntoSingleSlotList()
    {
        var alice = Staff(1, [Range(DayOfWeek.Monday, 9, 10)]);
        var bob = Staff(2, [Range(DayOfWeek.Monday, 9, 10)], bookings: [new DemoInterval(Monday.AddHours(7), Monday.AddHours(7.5))]);

        var slots = DemoAvailabilityCalculator.Calculate(Rules, [alice, bob], Monday, Monday.AddDays(1), Monday);

        slots.Count.ShouldBe(2);
        slots[0].FreeStaffIds.ShouldBe([1]);
        slots[1].FreeStaffIds.ShouldBe([1, 2], ignoreOrder: true);
    }

    [Test]
    public void ReturnsNothingWhenNoHosts()
    {
        DemoAvailabilityCalculator.Calculate(Rules, [], Monday, Monday.AddDays(1), Monday).ShouldBeEmpty();
    }

    [Test]
    public void PickStaffPrefersFewestBookingsThenLongestSinceLastAssigned()
    {
        var bookings = new Dictionary<int, int> { [1] = 2, [2] = 1, [3] = 1 };
        var lastAssigned = new Dictionary<int, DateTime?> { [1] = null, [2] = Monday, [3] = Monday.AddHours(-5) };

        DemoAvailabilityCalculator.PickStaff([1, 2, 3], bookings, lastAssigned).ShouldBe(3);
        DemoAvailabilityCalculator.PickStaff([1], bookings, lastAssigned).ShouldBe(1);
        DemoAvailabilityCalculator.PickStaff([], bookings, lastAssigned).ShouldBeNull();
    }
}
