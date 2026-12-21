using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.Extensions.Options;
using RestRunPlatform.Application.Common.Exceptions;
using RestRunPlatform.Application.Common.Interfaces;
using RestRunPlatform.Application.DemoBookings.GoogleCalendar;
using RestRunPlatform.Infrastructure.Services.GoogleCalendar;
using RestRunPlatform.Application.DemoBookings.Commands.RegisterDemoStaff;
using RestRunPlatform.Application.DemoBookings.Commands.SetDemoStaffActive;
using RestRunPlatform.Application.DemoBookings.Common;
using RestRunPlatform.Application.DemoBookings.Queries.GetDemoBookings;
using RestRunPlatform.Application.DemoBookings.Queries.GetDemoTeam;
using RestRunPlatform.Application.DemoBookings.Settings;
using RestRunPlatform.Domain.Constants;
using RestRunPlatform.Domain.Enums;

namespace RestRunPlatform.Web.Endpoints;

public sealed record SetDemoStaffActiveRequest(bool IsActive);

public sealed record GoogleConnectRequest(string? Origin);

public sealed record GoogleConnectResponse(string AuthorizationUrl, string RedirectUri);

public class AdminDemoBookings : IEndpointGroup
{
    private const string ViewPolicy = Permissions.DemoBookingsView + "|" + Permissions.DemoBookingsManage;

    public static string RoutePrefix => "/api/admin/demo";

    public static void Map(RouteGroupBuilder groupBuilder)
    {
        groupBuilder.RequireAuthorization(ViewPolicy);

        groupBuilder.MapGet(GetDemoTeam, "team");
        groupBuilder.MapPost(RegisterDemoStaff, "team").RequireAuthorization(Permissions.DemoBookingsManage);
        groupBuilder.MapPost(LinkExistingUserAsDemoStaff, "team/link").RequireAuthorization(Permissions.DemoBookingsManage);
        groupBuilder.MapPut(SetDemoStaffActive, "team/{id:int}/active").RequireAuthorization(Permissions.DemoBookingsManage);
        groupBuilder.MapGet(GetDemoBookings, "bookings");
        groupBuilder.MapGet(GetDemoBookingSettings, "settings");
        groupBuilder.MapPut(UpdateDemoBookingSettings, "settings").RequireAuthorization(Permissions.DemoBookingsManage);

        groupBuilder.MapGet(GetGoogleCalendarStatus, "google/status");
        groupBuilder.MapPost(StartGoogleCalendarConnection, "google/connect").RequireAuthorization(Permissions.DemoBookingsManage);
        groupBuilder.MapGet(GoogleCalendarCallback, "google/callback").RequireAuthorization(Permissions.DemoBookingsManage);
        groupBuilder.MapPost(DisconnectGoogleCalendar, "google/disconnect").RequireAuthorization(Permissions.DemoBookingsManage);
    }

    [EndpointSummary("Get the Google Calendar / Meet connection status")]
    public static async Task<Ok<GoogleCalendarStatus>> GetGoogleCalendarStatus(ISender sender)
    {
        return TypedResults.Ok(await sender.Send(new GetGoogleCalendarStatusQuery()));
    }

    [EndpointSummary("Start connecting the demo team's Google account")]
    [EndpointDescription("Returns the Google consent URL. The browser should navigate to it; Google redirects back to google/callback.")]
    public static async Task<Results<Ok<GoogleConnectResponse>, BadRequest<string>>> StartGoogleCalendarConnection(
        ISender sender,
        HttpContext httpContext,
        IOptions<GoogleCalendarOptions> options,
        GoogleConnectRequest request)
    {
        var redirectUri = options.Value.RedirectUri;
        if (string.IsNullOrWhiteSpace(redirectUri))
        {
            var origin = request.Origin;
            if (string.IsNullOrWhiteSpace(origin))
            {
                origin = $"{httpContext.Request.Scheme}://{httpContext.Request.Host}{httpContext.Request.PathBase}";
            }
            else if (!Uri.TryCreate(origin, UriKind.Absolute, out var originUri) || originUri.Scheme is not ("https" or "http"))
            {
                return TypedResults.BadRequest("Invalid origin.");
            }

            redirectUri = $"{origin.TrimEnd('/')}{RoutePrefix}/google/callback";
        }

        var url = await sender.Send(new GetGoogleCalendarAuthUrlQuery(redirectUri));
        return TypedResults.Ok(new GoogleConnectResponse(url, redirectUri));
    }

    [EndpointSummary("OAuth callback from Google (browser redirect)")]
    public static async Task<RedirectHttpResult> GoogleCalendarCallback(
        ISender sender,
        ILogger<AdminDemoBookings> logger,
        string? code,
        string? state,
        string? error)
    {
        const string returnPath = "/admin/demo?tab=settings";

        if (!string.IsNullOrEmpty(error) || string.IsNullOrEmpty(code) || string.IsNullOrEmpty(state))
        {
            return TypedResults.Redirect($"{returnPath}&google=error&message={Uri.EscapeDataString(error ?? "Google sign-in was cancelled.")}");
        }

        try
        {
            var email = await sender.Send(new CompleteGoogleCalendarConnectionCommand(code, state));
            return TypedResults.Redirect($"{returnPath}&google=connected&account={Uri.EscapeDataString(email)}");
        }
        catch (Exception ex) when (ex is ConflictException or HttpRequestException)
        {
            logger.LogWarning(ex, "Google Calendar connection failed");
            return TypedResults.Redirect($"{returnPath}&google=error&message={Uri.EscapeDataString(ex.Message)}");
        }
    }

    [EndpointSummary("Disconnect the demo team's Google account")]
    public static async Task<NoContent> DisconnectGoogleCalendar(ISender sender)
    {
        await sender.Send(new DisconnectGoogleCalendarCommand());
        return TypedResults.NoContent();
    }

    [EndpointSummary("Get the demo host team")]
    public static async Task<Ok<IReadOnlyList<DemoStaffDto>>> GetDemoTeam(ISender sender)
    {
        return TypedResults.Ok(await sender.Send(new GetDemoTeamQuery()));
    }

    [EndpointSummary("Register a new demo host (creates a login)")]
    public static async Task<Ok<int>> RegisterDemoStaff(ISender sender, RegisterDemoStaffCommand command)
    {
        return TypedResults.Ok(await sender.Send(command));
    }

    [EndpointSummary("Make an existing user a demo host")]
    public static async Task<Ok<int>> LinkExistingUserAsDemoStaff(ISender sender, LinkExistingUserAsDemoStaffCommand command)
    {
        return TypedResults.Ok(await sender.Send(command));
    }

    [EndpointSummary("Activate or deactivate a demo host")]
    public static async Task<NoContent> SetDemoStaffActive(ISender sender, int id, SetDemoStaffActiveRequest request)
    {
        await sender.Send(new SetDemoStaffActiveCommand(id, request.IsActive));
        return TypedResults.NoContent();
    }

    [EndpointSummary("Get demo bookings")]
    public static async Task<Ok<IReadOnlyList<DemoBookingDto>>> GetDemoBookings(
        ISender sender,
        DateTime? fromUtc,
        DateTime? toUtc,
        int? staffProfileId,
        DemoBookingStatus? status)
    {
        return TypedResults.Ok(await sender.Send(new GetDemoBookingsQuery(fromUtc, toUtc, staffProfileId, status)));
    }

    [EndpointSummary("Get demo booking settings")]
    public static async Task<Ok<DemoBookingSettingsDto>> GetDemoBookingSettings(ISender sender)
    {
        return TypedResults.Ok(await sender.Send(new GetDemoBookingSettingsQuery()));
    }

    [EndpointSummary("Update demo booking settings")]
    public static async Task<Ok<DemoBookingSettingsDto>> UpdateDemoBookingSettings(ISender sender, UpdateDemoBookingSettingsCommand command)
    {
        return TypedResults.Ok(await sender.Send(command));
    }
}
