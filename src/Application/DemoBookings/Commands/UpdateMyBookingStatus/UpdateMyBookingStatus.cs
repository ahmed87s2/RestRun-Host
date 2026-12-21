using RestRunPlatform.Application.Common.Exceptions;
using RestRunPlatform.Application.Common.Interfaces;
using RestRunPlatform.Application.Common.Security;
using RestRunPlatform.Application.DemoBookings.Common;
using RestRunPlatform.Domain.Constants;
using RestRunPlatform.Domain.Enums;

namespace RestRunPlatform.Application.DemoBookings.Commands.UpdateMyBookingStatus;

[Authorize(Policy = Permissions.DemoCalendarManageOwn)]
public record UpdateMyBookingStatusCommand(int Id, DemoBookingStatus Status, string? Reason = null) : IRequest;

public class UpdateMyBookingStatusCommandHandler : IRequestHandler<UpdateMyBookingStatusCommand>
{
    private readonly IApplicationDbContext _context;
    private readonly IUser _user;
    private readonly IDemoBookingNotifier _notifier;
    private readonly IDemoMeetingScheduler _meetingScheduler;

    public UpdateMyBookingStatusCommandHandler(IApplicationDbContext context, IUser user, IDemoBookingNotifier notifier, IDemoMeetingScheduler meetingScheduler)
    {
        _context = context;
        _user = user;
        _notifier = notifier;
        _meetingScheduler = meetingScheduler;
    }

    public async Task Handle(UpdateMyBookingStatusCommand request, CancellationToken cancellationToken)
    {
        var profile = await CurrentDemoHost.GetAsync(_context, _user, cancellationToken);
        var booking = await _context.DemoBookings
            .FirstOrDefaultAsync(b => b.Id == request.Id && b.StaffProfileId == profile.Id, cancellationToken);

        Guard.Against.NotFound(request.Id, booking);

        if (booking.Status != DemoBookingStatus.Scheduled)
        {
            throw new ConflictException("Only scheduled demos can be updated.");
        }

        if (request.Status == DemoBookingStatus.Cancelled)
        {
            booking.Cancel(string.IsNullOrWhiteSpace(request.Reason) ? null : request.Reason.Trim());
        }
        else
        {
            booking.Status = request.Status;
        }

        await _context.SaveChangesAsync(cancellationToken);

        if (request.Status == DemoBookingStatus.Cancelled)
        {
            await _meetingScheduler.CancelMeetingAsync(booking, cancellationToken);
            var settings = await DemoScheduleLoader.GetSettingsAsync(_context, cancellationToken);
            await _notifier.BookingCancelledAsync(booking, profile, DemoTimeZones.Resolve(settings.TimeZoneId), cancelledByVisitor: false, cancellationToken);
        }
    }
}

public class UpdateMyBookingStatusCommandValidator : AbstractValidator<UpdateMyBookingStatusCommand>
{
    public UpdateMyBookingStatusCommandValidator()
    {
        RuleFor(v => v.Status)
            .IsInEnum()
            .NotEqual(DemoBookingStatus.Scheduled)
            .WithMessage("Status must be Completed, NoShow, or Cancelled.");
        RuleFor(v => v.Reason).MaximumLength(500);
    }
}
