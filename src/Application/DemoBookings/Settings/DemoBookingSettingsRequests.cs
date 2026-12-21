using RestRunPlatform.Application.Common.Interfaces;
using RestRunPlatform.Application.Common.Security;
using RestRunPlatform.Application.DemoBookings.Common;
using RestRunPlatform.Domain.Constants;
using RestRunPlatform.Domain.Entities;

namespace RestRunPlatform.Application.DemoBookings.Settings;

[Authorize(Policy = Permissions.DemoBookingsView + "|" + Permissions.DemoBookingsManage)]
public record GetDemoBookingSettingsQuery : IRequest<DemoBookingSettingsDto>;

[Authorize(Policy = Permissions.DemoBookingsManage)]
public record UpdateDemoBookingSettingsCommand(
    bool IsEnabled,
    int SlotMinutes,
    int BufferMinutes,
    int MinNoticeHours,
    int BookingWindowDays,
    string TimeZoneId) : IRequest<DemoBookingSettingsDto>;

public class DemoBookingSettingsHandlers :
    IRequestHandler<GetDemoBookingSettingsQuery, DemoBookingSettingsDto>,
    IRequestHandler<UpdateDemoBookingSettingsCommand, DemoBookingSettingsDto>
{
    private readonly IApplicationDbContext _context;

    public DemoBookingSettingsHandlers(IApplicationDbContext context)
    {
        _context = context;
    }

    public async Task<DemoBookingSettingsDto> Handle(GetDemoBookingSettingsQuery request, CancellationToken cancellationToken) =>
        DemoBookingSettingsDto.From(await DemoScheduleLoader.GetSettingsAsync(_context, cancellationToken));

    public async Task<DemoBookingSettingsDto> Handle(UpdateDemoBookingSettingsCommand request, CancellationToken cancellationToken)
    {
        var settings = await _context.DemoBookingSettings.OrderBy(s => s.Id).FirstOrDefaultAsync(cancellationToken);
        if (settings is null)
        {
            settings = new DemoBookingSettings();
            _context.DemoBookingSettings.Add(settings);
        }

        settings.IsEnabled = request.IsEnabled;
        settings.SlotMinutes = request.SlotMinutes;
        settings.BufferMinutes = request.BufferMinutes;
        settings.MinNoticeHours = request.MinNoticeHours;
        settings.BookingWindowDays = request.BookingWindowDays;
        settings.TimeZoneId = request.TimeZoneId.Trim();

        await _context.SaveChangesAsync(cancellationToken);
        return DemoBookingSettingsDto.From(settings);
    }
}

public class UpdateDemoBookingSettingsCommandValidator : AbstractValidator<UpdateDemoBookingSettingsCommand>
{
    public UpdateDemoBookingSettingsCommandValidator()
    {
        RuleFor(v => v.SlotMinutes).InclusiveBetween(15, 240);
        RuleFor(v => v.BufferMinutes).InclusiveBetween(0, 120);
        RuleFor(v => v.MinNoticeHours).InclusiveBetween(0, 168);
        RuleFor(v => v.BookingWindowDays).InclusiveBetween(1, 180);
        RuleFor(v => v.TimeZoneId)
            .NotEmpty()
            .MaximumLength(100)
            .Must(id => TimeZoneInfo.TryFindSystemTimeZoneById(id?.Trim() ?? string.Empty, out _))
            .WithMessage("Unknown time zone id.");
    }
}
