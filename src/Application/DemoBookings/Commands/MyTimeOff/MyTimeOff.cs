using RestRunPlatform.Application.Common.Interfaces;
using RestRunPlatform.Application.Common.Security;
using RestRunPlatform.Application.DemoBookings.Common;
using RestRunPlatform.Domain.Constants;
using RestRunPlatform.Domain.Entities;

namespace RestRunPlatform.Application.DemoBookings.Commands.MyTimeOff;

[Authorize(Policy = Permissions.DemoCalendarManageOwn)]
public record AddMyTimeOffCommand(DateTime StartUtc, DateTime EndUtc, string? Reason) : IRequest<int>;

[Authorize(Policy = Permissions.DemoCalendarManageOwn)]
public record RemoveMyTimeOffCommand(int Id) : IRequest;

public class AddMyTimeOffCommandHandler : IRequestHandler<AddMyTimeOffCommand, int>
{
    private readonly IApplicationDbContext _context;
    private readonly IUser _user;

    public AddMyTimeOffCommandHandler(IApplicationDbContext context, IUser user)
    {
        _context = context;
        _user = user;
    }

    public async Task<int> Handle(AddMyTimeOffCommand request, CancellationToken cancellationToken)
    {
        var profile = await CurrentDemoHost.GetAsync(_context, _user, cancellationToken);

        var entity = new DemoTimeOff
        {
            StaffProfileId = profile.Id,
            StartUtc = DemoUtc.Of(request.StartUtc),
            EndUtc = DemoUtc.Of(request.EndUtc),
            Reason = string.IsNullOrWhiteSpace(request.Reason) ? null : request.Reason.Trim()
        };

        _context.DemoTimeOffs.Add(entity);
        await _context.SaveChangesAsync(cancellationToken);
        return entity.Id;
    }
}

public class RemoveMyTimeOffCommandHandler : IRequestHandler<RemoveMyTimeOffCommand>
{
    private readonly IApplicationDbContext _context;
    private readonly IUser _user;

    public RemoveMyTimeOffCommandHandler(IApplicationDbContext context, IUser user)
    {
        _context = context;
        _user = user;
    }

    public async Task Handle(RemoveMyTimeOffCommand request, CancellationToken cancellationToken)
    {
        var profile = await CurrentDemoHost.GetAsync(_context, _user, cancellationToken);
        var entity = await _context.DemoTimeOffs
            .FirstOrDefaultAsync(t => t.Id == request.Id && t.StaffProfileId == profile.Id, cancellationToken);

        Guard.Against.NotFound(request.Id, entity);

        _context.DemoTimeOffs.Remove(entity);
        await _context.SaveChangesAsync(cancellationToken);
    }
}

public class AddMyTimeOffCommandValidator : AbstractValidator<AddMyTimeOffCommand>
{
    public AddMyTimeOffCommandValidator()
    {
        RuleFor(v => v.StartUtc).NotEmpty();
        RuleFor(v => v.EndUtc).NotEmpty().GreaterThan(v => v.StartUtc).WithMessage("Time off must end after it starts.");
        RuleFor(v => v)
            .Must(v => v.EndUtc - v.StartUtc <= TimeSpan.FromDays(366))
            .WithName("EndUtc")
            .WithMessage("Time off cannot exceed one year.");
        RuleFor(v => v.Reason).MaximumLength(300);
    }
}
