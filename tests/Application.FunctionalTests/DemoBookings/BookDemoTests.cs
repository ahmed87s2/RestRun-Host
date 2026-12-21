using RestRunPlatform.Application.Common.Exceptions;
using RestRunPlatform.Application.DemoBookings.Commands.BookDemo;
using RestRunPlatform.Application.DemoBookings.Commands.CancelDemoByVisitor;
using RestRunPlatform.Application.DemoBookings.Commands.SetMyWeeklyAvailability;
using RestRunPlatform.Application.DemoBookings.Common;
using RestRunPlatform.Application.DemoBookings.Queries.GetDemoAvailability;
using RestRunPlatform.Domain.Entities;
using RestRunPlatform.Domain.Enums;
using RestRunPlatform.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace RestRunPlatform.Application.FunctionalTests.DemoBookings;

public class BookDemoTests : TestBase
{
    private static async Task<int> AddHostAsync(string name)
    {
        var profile = new DemoStaffProfile
        {
            UserId = Guid.NewGuid().ToString(),
            DisplayName = name,
            Email = $"{name.ToLowerInvariant()}@restrun.test",
            IsActive = true
        };
        profile.ReplaceAvailability(Enum.GetValues<DayOfWeek>().Select(d => (d, new TimeOnly(0, 0), new TimeOnly(23, 30))));
        await TestApp.AddAsync(profile);
        return profile.Id;
    }

    private static BookDemoCommand Booking(DateTime startUtc, string name = "Visitor") => new()
    {
        StartUtc = startUtc,
        VisitorName = name,
        VisitorEmail = "visitor@example.com",
        BusinessName = "Cafe"
    };

    private static async Task<DateTime> FirstSlotAsync()
    {
        var availability = await TestApp.SendAsync(new GetDemoAvailabilityQuery());
        availability.Slots.ShouldNotBeEmpty();
        return availability.Slots[0];
    }

    [Test]
    public async Task ShouldRequireVisitorDetails()
    {
        await Should.ThrowAsync<ValidationException>(() => TestApp.SendAsync(new BookDemoCommand()));
    }

    [Test]
    public async Task ShouldBookAndAssignHost()
    {
        var hostId = await AddHostAsync("Alice");
        var slot = await FirstSlotAsync();

        var confirmation = await TestApp.SendAsync(Booking(slot));

        confirmation.Reference.ShouldStartWith("RR-");
        confirmation.HostName.ShouldBe("Alice");
        using var scope = FunctionalTestSetup.ScopeFactory.CreateScope();
        var context = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var booking = await context.DemoBookings.SingleAsync(b => b.Reference == confirmation.Reference);
        booking.StaffProfileId.ShouldBe(hostId);
        booking.Status.ShouldBe(DemoBookingStatus.Scheduled);
    }

    [Test]
    public async Task ShouldSpreadConcurrentSlotAcrossHostsThenConflict()
    {
        await AddHostAsync("Alice");
        await AddHostAsync("Bob");
        var slot = await FirstSlotAsync();

        var first = await TestApp.SendAsync(Booking(slot, "One"));
        var second = await TestApp.SendAsync(Booking(slot, "Two"));

        first.HostName.ShouldNotBe(second.HostName);
        await Should.ThrowAsync<ConflictException>(() => TestApp.SendAsync(Booking(slot, "Three")));

        var availability = await TestApp.SendAsync(new GetDemoAvailabilityQuery());
        availability.Slots.ShouldNotContain(slot);
    }

    [Test]
    public async Task VisitorCancelShouldFreeSlot()
    {
        await AddHostAsync("Alice");
        var slot = await FirstSlotAsync();
        var confirmation = await TestApp.SendAsync(Booking(slot));

        await TestApp.SendAsync(new CancelDemoByVisitorCommand(confirmation.Reference, confirmation.CancelToken));

        var availability = await TestApp.SendAsync(new GetDemoAvailabilityQuery());
        availability.Slots.ShouldContain(slot);
    }

    [Test]
    public async Task VisitorCancelShouldRejectWrongToken()
    {
        await AddHostAsync("Alice");
        var confirmation = await TestApp.SendAsync(Booking(await FirstSlotAsync()));

        await Should.ThrowAsync<NotFoundException>(() =>
            TestApp.SendAsync(new CancelDemoByVisitorCommand(confirmation.Reference, "WRONG")));
    }

    [Test]
    public async Task SetWeeklyAvailabilityShouldRejectOverlappingRanges()
    {
        await TestApp.RunAsAdministratorAsync();

        var command = new SetMyWeeklyAvailabilityCommand(
        [
            new DemoWeeklyRangeDto(DayOfWeek.Monday, "09:00", "12:00"),
            new DemoWeeklyRangeDto(DayOfWeek.Monday, "11:00", "13:00")
        ]);

        await Should.ThrowAsync<ValidationException>(() => TestApp.SendAsync(command));
    }
}
