using System.Security.Cryptography;
using RestRunPlatform.Application.Common.Exceptions;
using RestRunPlatform.Application.Common.Interfaces;
using RestRunPlatform.Application.DemoBookings.Common;
using RestRunPlatform.Domain.Entities;
using RestRunPlatform.Domain.Enums;
using RestRunPlatform.Domain.Events;

namespace RestRunPlatform.Application.DemoBookings.Commands.BookDemo;

public record BookDemoCommand : IRequest<DemoBookingConfirmationDto>
{
    public DateTime StartUtc { get; init; }
    public string VisitorName { get; init; } = string.Empty;
    public string VisitorEmail { get; init; } = string.Empty;
    public string? VisitorPhone { get; init; }
    public string? BusinessName { get; init; }
    public string? BusinessType { get; init; }
    public int? Branches { get; init; }
    public string? Notes { get; init; }

    /// <summary>Honeypot field: hidden in the UI, must stay empty.</summary>
    public string? Website { get; init; }
}

public sealed record DemoBookingConfirmationDto(
    string Reference,
    string CancelToken,
    DateTime StartUtc,
    DateTime EndUtc,
    string HostName,
    string? MeetingLink,
    string TimeZoneId);

public class BookDemoCommandHandler : IRequestHandler<BookDemoCommand, DemoBookingConfirmationDto>
{
    private const int MaxAttempts = 3;
    private const string SlotTakenMessage = "Sorry, that time is no longer available. Please choose another slot.";
    private const string ReferenceAlphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

    private readonly IApplicationDbContext _context;
    private readonly IDemoBookingNotifier _notifier;
    private readonly IDemoMeetingScheduler _meetingScheduler;
    private readonly TimeProvider _timeProvider;

    public BookDemoCommandHandler(
        IApplicationDbContext context,
        IDemoBookingNotifier notifier,
        IDemoMeetingScheduler meetingScheduler,
        TimeProvider timeProvider)
    {
        _context = context;
        _notifier = notifier;
        _meetingScheduler = meetingScheduler;
        _timeProvider = timeProvider;
    }

    public async Task<DemoBookingConfirmationDto> Handle(BookDemoCommand request, CancellationToken cancellationToken)
    {
        var settings = await DemoScheduleLoader.GetSettingsAsync(_context, cancellationToken);
        if (!settings.IsEnabled)
        {
            throw new ConflictException("Demo booking is currently unavailable.");
        }

        var rules = DemoSlotRules.From(settings);
        var start = DemoUtc.Of(request.StartUtc);
        var end = start.AddMinutes(settings.SlotMinutes);
        var excluded = new HashSet<int>();

        for (var attempt = 0; attempt < MaxAttempts; attempt++)
        {
            var now = _timeProvider.GetUtcNow().UtcDateTime;
            var schedules = await DemoScheduleLoader.LoadActiveSchedulesAsync(_context, start, end, cancellationToken);
            var slot = DemoAvailabilityCalculator.Calculate(rules, schedules, start, end, now)
                .FirstOrDefault(s => s.StartUtc == start);

            var free = slot?.FreeStaffIds.Where(id => !excluded.Contains(id)).ToList() ?? [];
            if (free.Count == 0)
            {
                throw new ConflictException(SlotTakenMessage);
            }

            var staffId = await PickStaffAsync(free, start, rules.TimeZone, cancellationToken);
            var host = await _context.DemoStaffProfiles.FirstAsync(p => p.Id == staffId, cancellationToken);

            var booking = new DemoBooking
            {
                Reference = NewReference(),
                CancelToken = Convert.ToHexString(RandomNumberGenerator.GetBytes(16)),
                StaffProfileId = host.Id,
                StartUtc = start,
                EndUtc = end,
                Status = DemoBookingStatus.Scheduled,
                VisitorName = request.VisitorName.Trim(),
                VisitorEmail = request.VisitorEmail.Trim(),
                VisitorPhone = request.VisitorPhone?.Trim(),
                BusinessName = request.BusinessName?.Trim(),
                BusinessType = request.BusinessType?.Trim(),
                Branches = request.Branches,
                Notes = request.Notes?.Trim(),
                MeetingLink = host.DefaultMeetingLink
            };
            booking.AddDomainEvent(new DemoBookingCreatedEvent(booking));
            _context.DemoBookings.Add(booking);

            try
            {
                await _context.SaveChangesAsync(cancellationToken);
            }
            catch (DbUpdateException)
            {
                // Another visitor took this host's slot concurrently (filtered unique index); try the next free host.
                _context.DemoBookings.Entry(booking).State = EntityState.Detached;
                excluded.Add(staffId);
                continue;
            }

            var meeting = await _meetingScheduler.CreateMeetingAsync(booking, host, cancellationToken);
            if (meeting is not null)
            {
                booking.ExternalEventId = meeting.EventId;
                booking.MeetingLink = meeting.MeetLink ?? booking.MeetingLink;
            }

            host.LastAssignedUtc = now;
            await _context.SaveChangesAsync(cancellationToken);

            await _notifier.BookingConfirmedAsync(booking, host, rules.TimeZone, cancellationToken);

            return new DemoBookingConfirmationDto(
                booking.Reference, booking.CancelToken, start, end, host.DisplayName, booking.MeetingLink, settings.TimeZoneId);
        }

        throw new ConflictException(SlotTakenMessage);
    }

    private async Task<int> PickStaffAsync(List<int> free, DateTime start, TimeZoneInfo timeZone, CancellationToken cancellationToken)
    {
        var localDay = TimeZoneInfo.ConvertTimeFromUtc(start, timeZone).Date;
        var dayStartUtc = TimeZoneInfo.ConvertTimeToUtc(localDay, timeZone);
        var dayEndUtc = TimeZoneInfo.ConvertTimeToUtc(localDay.AddDays(1), timeZone);

        var bookingsOnDay = await _context.DemoBookings
            .AsNoTracking()
            .Where(b => free.Contains(b.StaffProfileId)
                        && b.Status == DemoBookingStatus.Scheduled
                        && b.StartUtc >= dayStartUtc && b.StartUtc < dayEndUtc)
            .GroupBy(b => b.StaffProfileId)
            .Select(g => new { StaffId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.StaffId, x => x.Count, cancellationToken);

        var lastAssigned = await _context.DemoStaffProfiles
            .AsNoTracking()
            .Where(p => free.Contains(p.Id))
            .ToDictionaryAsync(p => p.Id, p => p.LastAssignedUtc, cancellationToken);

        return DemoAvailabilityCalculator.PickStaff(free, bookingsOnDay, lastAssigned)
            ?? throw new ConflictException(SlotTakenMessage);
    }

    private static string NewReference() => "RR-" + RandomNumberGenerator.GetString(ReferenceAlphabet, 6);
}
