using RestRunPlatform.Application.Common.Interfaces;
using RestRunPlatform.Application.Common.Security;
using RestRunPlatform.Domain.Constants;

namespace RestRunPlatform.Application.DemoBookings.Commands.SetDemoStaffActive;

[Authorize(Policy = Permissions.DemoBookingsManage)]
public record SetDemoStaffActiveCommand(int Id, bool IsActive) : IRequest;

public class SetDemoStaffActiveCommandHandler : IRequestHandler<SetDemoStaffActiveCommand>
{
    private readonly IApplicationDbContext _context;

    public SetDemoStaffActiveCommandHandler(IApplicationDbContext context)
    {
        _context = context;
    }

    public async Task Handle(SetDemoStaffActiveCommand request, CancellationToken cancellationToken)
    {
        var profile = await _context.DemoStaffProfiles.FirstOrDefaultAsync(p => p.Id == request.Id, cancellationToken);
        Guard.Against.NotFound(request.Id, profile);

        profile.IsActive = request.IsActive;
        await _context.SaveChangesAsync(cancellationToken);
    }
}
