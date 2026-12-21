using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using NUnit.Framework;
using RestRunPlatform.Application.Common.Interfaces;
using RestRunPlatform.Application.DemoBookings.Common;
using RestRunPlatform.Domain.Entities;
using Shouldly;

namespace RestRunPlatform.Application.UnitTests.DemoBookings;

public class DemoBookingNotifierTests
{
    private static readonly DemoStaffProfile Host = new() { DisplayName = "Alice", Email = "alice@restrun.test" };

    private static DemoBooking Booking(string? externalEventId) => new()
    {
        Reference = "RR-TEST01",
        StartUtc = new DateTime(2027, 1, 4, 7, 0, 0, DateTimeKind.Utc),
        EndUtc = new DateTime(2027, 1, 4, 7, 30, 0, DateTimeKind.Utc),
        VisitorName = "Visitor",
        VisitorEmail = "visitor@example.com",
        ExternalEventId = externalEventId
    };

    private static (DemoBookingNotifier Notifier, List<IReadOnlyList<EmailAttachment>?> Sent) Create()
    {
        var sent = new List<IReadOnlyList<EmailAttachment>?>();
        var sender = new Mock<IEmailSender>();
        sender
            .Setup(s => s.SendAsync(It.IsAny<string>(), It.IsAny<string>(), It.IsAny<string>(), It.IsAny<IReadOnlyList<EmailAttachment>?>(), It.IsAny<CancellationToken>()))
            .Callback<string, string, string, IReadOnlyList<EmailAttachment>?, CancellationToken>((_, _, _, attachments, _) => sent.Add(attachments))
            .Returns(Task.CompletedTask);
        return (new DemoBookingNotifier(sender.Object, NullLogger<DemoBookingNotifier>.Instance), sent);
    }

    [Test]
    public async Task AttachesIcsWhenNoGoogleEvent()
    {
        var (notifier, sent) = Create();

        await notifier.BookingConfirmedAsync(Booking(null), Host, DemoTimeZones.Resolve(null), CancellationToken.None);

        sent.Count.ShouldBe(2);
        sent.ShouldAllBe(a => a != null && a.Count == 1);
    }

    [Test]
    public async Task SkipsIcsWhenGoogleSentTheInvite()
    {
        var (notifier, sent) = Create();

        await notifier.BookingConfirmedAsync(Booking("google-event-id"), Host, DemoTimeZones.Resolve(null), CancellationToken.None);

        sent.Count.ShouldBe(2);
        sent.ShouldAllBe(a => a == null || a.Count == 0);
    }
}
