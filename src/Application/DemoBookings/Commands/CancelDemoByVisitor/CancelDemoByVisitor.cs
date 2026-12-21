using RestRunPlatform.Application.Common.Exceptions;
using RestRunPlatform.Application.Common.Interfaces;
using RestRunPlatform.Application.DemoBookings.Common;
using RestRunPlatform.Domain.Enums;

namespace RestRunPlatform.Application.DemoBookings.Commands.CancelDemoByVisitor;

public record CancelDemoByVisitorCommand(string Reference, string Token, string? Reason = null) : IRequest;

public class CancelDemoByVisitorCommandHandler : IRequestHandler<CancelDemoByVisitorCommand>
{
    private readonly IApplicationDbContext _context;
    private readonly IDemoBookingNotifier _notifier;
    private readonly IDemoMeetingScheduler _meetingScheduler;

    public CancelDemoByVisitorCommandHandler(IApplicationDbContext context, IDemoBookingNotifier notifier, IDemoMeetingScheduler meetingScheduler)
    {
        _context = context;
        _notifier = notifier;
        _meetingScheduler = meetingScheduler;
    }

    public async Task Handle(CancelDemoByVisitorCommand request, CancellationToken cancellationToken)
    {
        var booking = await DemoBookingLookup.GetByReferenceAsync(_context, request.Reference, request.Token, cancellationToken);
        if (booking.Status != DemoBookingStatus.Scheduled)
        {
            throw new ConflictException("This demo is no longer scheduled.");
        }

        booking.Cancel(string.IsNullOrWhiteSpace(request.Reason) ? "Cancelled by visitor" : request.Reason.Trim());
        await _context.SaveChangesAsync(cancellationToken);
        await _meetingScheduler.CancelMeetingAsync(booking, cancellationToken);

        var settings = await DemoScheduleLoader.GetSettingsAsync(_context, cancellationToken);
        await _notifier.BookingCancelledAsync(booking, booking.StaffProfile, DemoTimeZones.Resolve(settings.TimeZoneId), cancelledByVisitor: true, cancellationToken);
    }
}

public class CancelDemoByVisitorCommandValidator : AbstractValidator<CancelDemoByVisitorCommand>
{
    public CancelDemoByVisitorCommandValidator()
    {
        RuleFor(v => v.Reference).NotEmpty().MaximumLength(20);
        RuleFor(v => v.Token).NotEmpty().MaximumLength(64);
        RuleFor(v => v.Reason).MaximumLength(500);
    }
}
