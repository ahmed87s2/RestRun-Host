using RestRunPlatform.Application.Common.Interfaces;
using RestRunPlatform.Application.Common.Security;
using RestRunPlatform.Application.DemoBookings.Common;
using RestRunPlatform.Domain.Constants;

namespace RestRunPlatform.Application.DemoBookings.Commands.SetMyWeeklyAvailability;

[Authorize(Policy = Permissions.DemoCalendarManageOwn)]
public record SetMyWeeklyAvailabilityCommand(IReadOnlyList<DemoWeeklyRangeDto> Ranges) : IRequest;

public class SetMyWeeklyAvailabilityCommandHandler : IRequestHandler<SetMyWeeklyAvailabilityCommand>
{
    private readonly IApplicationDbContext _context;
    private readonly IUser _user;

    public SetMyWeeklyAvailabilityCommandHandler(IApplicationDbContext context, IUser user)
    {
        _context = context;
        _user = user;
    }

    public async Task Handle(SetMyWeeklyAvailabilityCommand request, CancellationToken cancellationToken)
    {
        var profile = await CurrentDemoHost.GetAsync(_context, _user, cancellationToken, includeRules: true);

        profile.ReplaceAvailability(request.Ranges.Select(r =>
        {
            DemoWeeklyRangeDto.TryParseTime(r.Start, out var start);
            DemoWeeklyRangeDto.TryParseTime(r.End, out var end);
            return (r.DayOfWeek, start, end);
        }));

        await _context.SaveChangesAsync(cancellationToken);
    }
}

public class SetMyWeeklyAvailabilityCommandValidator : AbstractValidator<SetMyWeeklyAvailabilityCommand>
{
    public SetMyWeeklyAvailabilityCommandValidator()
    {
        RuleFor(v => v.Ranges).NotNull();
        RuleForEach(v => v.Ranges).ChildRules(range =>
        {
            range.RuleFor(r => r.DayOfWeek).IsInEnum();
            range.RuleFor(r => r.Start).Must(s => DemoWeeklyRangeDto.TryParseTime(s, out _)).WithMessage("Start must be HH:mm.");
            range.RuleFor(r => r.End).Must(s => DemoWeeklyRangeDto.TryParseTime(s, out _)).WithMessage("End must be HH:mm.");
            range.RuleFor(r => r)
                .Must(r => !DemoWeeklyRangeDto.TryParseTime(r.Start, out var s) || !DemoWeeklyRangeDto.TryParseTime(r.End, out var e) || e > s)
                .WithName("Range")
                .WithMessage(r => $"{r.DayOfWeek}: end time must be after start time.");
        });
        RuleFor(v => v.Ranges)
            .Must(NotOverlap)
            .WithMessage("Availability ranges on the same day must not overlap.");
    }

    private static bool NotOverlap(IReadOnlyList<DemoWeeklyRangeDto>? ranges)
    {
        if (ranges is null)
        {
            return true;
        }

        foreach (var day in ranges.GroupBy(r => r.DayOfWeek))
        {
            var parsed = day
                .Select(r => (Ok: DemoWeeklyRangeDto.TryParseTime(r.Start, out var s) & DemoWeeklyRangeDto.TryParseTime(r.End, out var e), s, e))
                .Where(x => x.Ok)
                .OrderBy(x => x.s)
                .ToList();

            for (var i = 1; i < parsed.Count; i++)
            {
                if (parsed[i].s < parsed[i - 1].e)
                {
                    return false;
                }
            }
        }

        return true;
    }
}
