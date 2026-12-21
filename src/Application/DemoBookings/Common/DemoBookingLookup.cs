using System.Security.Cryptography;
using System.Text;
using RestRunPlatform.Application.Common.Interfaces;
using RestRunPlatform.Domain.Entities;

namespace RestRunPlatform.Application.DemoBookings.Common;

public static class DemoBookingLookup
{
    /// <summary>Finds a booking by its public reference and verifies the visitor's secret token.</summary>
    public static async Task<DemoBooking> GetByReferenceAsync(
        IApplicationDbContext context,
        string reference,
        string? token,
        CancellationToken cancellationToken)
    {
        var booking = await context.DemoBookings
            .Include(b => b.StaffProfile)
            .FirstOrDefaultAsync(b => b.Reference == reference, cancellationToken);

        if (booking is null || !TokenMatches(booking.CancelToken, token))
        {
            throw new NotFoundException(reference, "Demo booking");
        }

        return booking;
    }

    private static bool TokenMatches(string expected, string? actual) =>
        !string.IsNullOrEmpty(actual) &&
        CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(expected), Encoding.UTF8.GetBytes(actual.ToUpperInvariant()));
}
