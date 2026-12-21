using Microsoft.AspNetCore.Http.HttpResults;
using RestRunPlatform.Application.DemoBookings.Commands.BookDemo;
using RestRunPlatform.Application.DemoBookings.Commands.CancelDemoByVisitor;
using RestRunPlatform.Application.DemoBookings.Queries.GetDemoAvailability;
using RestRunPlatform.Application.DemoBookings.Queries.GetDemoBookingIcs;

namespace RestRunPlatform.Web.Endpoints;

public sealed record CancelDemoRequest(string Token, string? Reason);

public class PublicDemoBookings : IEndpointGroup
{
    public const string BookingRateLimitPolicy = "demo-booking";

    public static string RoutePrefix => "/api/public/demo";

    public static void Map(RouteGroupBuilder groupBuilder)
    {
        groupBuilder.AllowAnonymous();

        groupBuilder.MapGet(GetDemoAvailability, "availability");
        groupBuilder.MapPost(BookDemo, "bookings").RequireRateLimiting(BookingRateLimitPolicy);
        groupBuilder.MapPost(CancelDemoBooking, "bookings/{reference}/cancel").RequireRateLimiting(BookingRateLimitPolicy);
        groupBuilder.MapGet(DownloadDemoBookingIcs, "bookings/{reference}/ics");
    }

    [EndpointSummary("Get public demo availability")]
    [EndpointDescription("Returns bookable demo slot start times (UTC) based on the combined availability of all active demo hosts.")]
    public static async Task<Ok<DemoAvailabilityVm>> GetDemoAvailability(ISender sender, DateTime? fromUtc, DateTime? toUtc)
    {
        return TypedResults.Ok(await sender.Send(new GetDemoAvailabilityQuery(fromUtc, toUtc)));
    }

    [EndpointSummary("Book a product demo")]
    public static async Task<Ok<DemoBookingConfirmationDto>> BookDemo(ISender sender, BookDemoCommand command)
    {
        return TypedResults.Ok(await sender.Send(command));
    }

    [EndpointSummary("Cancel a booked demo (visitor)")]
    public static async Task<NoContent> CancelDemoBooking(ISender sender, string reference, CancelDemoRequest request)
    {
        await sender.Send(new CancelDemoByVisitorCommand(reference, request.Token, request.Reason));
        return TypedResults.NoContent();
    }

    [EndpointSummary("Download the calendar invite for a booked demo")]
    public static async Task<FileContentHttpResult> DownloadDemoBookingIcs(ISender sender, string reference, string token)
    {
        var bytes = await sender.Send(new GetDemoBookingIcsQuery(reference, token));
        return TypedResults.File(bytes, "text/calendar", $"restrun-demo-{reference}.ics");
    }
}
