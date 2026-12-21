using RestRunPlatform.Application.Common.Interfaces;
using RestRunPlatform.Application.DemoBookings.Common;
using RestRunPlatform.Domain.Enums;

namespace RestRunPlatform.Application.DemoBookings.Queries.GetDemoBookingIcs;

public record GetDemoBookingIcsQuery(string Reference, string Token) : IRequest<byte[]>;

public class GetDemoBookingIcsQueryHandler : IRequestHandler<GetDemoBookingIcsQuery, byte[]>
{
    private readonly IApplicationDbContext _context;

    public GetDemoBookingIcsQueryHandler(IApplicationDbContext context)
    {
        _context = context;
    }

    public async Task<byte[]> Handle(GetDemoBookingIcsQuery request, CancellationToken cancellationToken)
    {
        var booking = await DemoBookingLookup.GetByReferenceAsync(_context, request.Reference, request.Token, cancellationToken);
        return DemoIcsBuilder.Build(
            booking,
            booking.StaffProfile.DisplayName,
            booking.StaffProfile.Email,
            cancelled: booking.Status == DemoBookingStatus.Cancelled);
    }
}
