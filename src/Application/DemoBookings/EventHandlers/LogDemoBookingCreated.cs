using Microsoft.Extensions.Logging;
using RestRunPlatform.Domain.Events;

namespace RestRunPlatform.Application.DemoBookings.EventHandlers;

public class LogDemoBookingCreated : INotificationHandler<DemoBookingCreatedEvent>
{
    private readonly ILogger<LogDemoBookingCreated> _logger;

    public LogDemoBookingCreated(ILogger<LogDemoBookingCreated> logger)
    {
        _logger = logger;
    }

    public Task Handle(DemoBookingCreatedEvent notification, CancellationToken cancellationToken)
    {
        _logger.LogInformation(
            "RestRunPlatform Domain Event: {DomainEvent} {Reference} at {StartUtc} for host {StaffProfileId}",
            notification.GetType().Name,
            notification.Booking.Reference,
            notification.Booking.StartUtc,
            notification.Booking.StaffProfileId);

        return Task.CompletedTask;
    }
}
