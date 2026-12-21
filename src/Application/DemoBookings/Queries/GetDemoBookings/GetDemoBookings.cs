using RestRunPlatform.Application.Common.Interfaces;
using RestRunPlatform.Application.Common.Security;
using RestRunPlatform.Application.DemoBookings.Common;
using RestRunPlatform.Domain.Constants;
using RestRunPlatform.Domain.Enums;

namespace RestRunPlatform.Application.DemoBookings.Queries.GetDemoBookings;

[Authorize(Policy = Permissions.DemoBookingsView + "|" + Permissions.DemoBookingsManage)]
public record GetDemoBookingsQuery(
    DateTime? FromUtc = null,
    DateTime? ToUtc = null,
    int? StaffProfileId = null,
    DemoBookingStatus? Status = null) : IRequest<IReadOnlyList<DemoBookingDto>>;

public class GetDemoBookingsQueryHandler : IRequestHandler<GetDemoBookingsQuery, IReadOnlyList<DemoBookingDto>>
{
    private const int MaxResults = 500;

    private readonly IApplicationDbContext _context;
    private readonly TimeProvider _timeProvider;

    public GetDemoBookingsQueryHandler(IApplicationDbContext context, TimeProvider timeProvider)
    {
        _context = context;
        _timeProvider = timeProvider;
    }

    public async Task<IReadOnlyList<DemoBookingDto>> Handle(GetDemoBookingsQuery request, CancellationToken cancellationToken)
    {
        var now = _timeProvider.GetUtcNow().UtcDateTime;
        var from = request.FromUtc.HasValue ? DemoUtc.Of(request.FromUtc.Value) : now.AddDays(-30);
        var to = request.ToUtc.HasValue ? DemoUtc.Of(request.ToUtc.Value) : now.AddDays(90);

        var query = _context.DemoBookings
            .AsNoTracking()
            .Include(b => b.StaffProfile)
            .Where(b => b.StartUtc >= from && b.StartUtc < to);

        if (request.StaffProfileId.HasValue)
        {
            query = query.Where(b => b.StaffProfileId == request.StaffProfileId.Value);
        }

        if (request.Status.HasValue)
        {
            query = query.Where(b => b.Status == request.Status.Value);
        }

        var bookings = await query
            .OrderBy(b => b.StartUtc)
            .Take(MaxResults)
            .ToListAsync(cancellationToken);

        return bookings.Select(b => DemoBookingDto.From(b, b.StaffProfile.DisplayName)).ToList();
    }
}
