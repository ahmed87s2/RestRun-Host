namespace RestRunPlatform.Domain.Events;

public class DemoBookingCreatedEvent : BaseEvent
{
    public DemoBookingCreatedEvent(DemoBooking booking)
    {
        Booking = booking;
    }

    public DemoBooking Booking { get; }
}
