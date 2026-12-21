using Microsoft.AspNetCore.Http.HttpResults;
using RestRunPlatform.Application.DemoBookings.Commands.MyTimeOff;
using RestRunPlatform.Application.DemoBookings.Commands.SetMyWeeklyAvailability;
using RestRunPlatform.Application.DemoBookings.Commands.UpdateMyBookingStatus;
using RestRunPlatform.Application.DemoBookings.Commands.UpdateMyDemoProfile;
using RestRunPlatform.Application.DemoBookings.Queries.GetMyDemoCalendar;
using RestRunPlatform.Domain.Constants;
using RestRunPlatform.Domain.Enums;

namespace RestRunPlatform.Web.Endpoints;

public sealed record UpdateDemoBookingStatusRequest(DemoBookingStatus Status, string? Reason);

public class StaffCalendar : IEndpointGroup
{
    public static string RoutePrefix => "/api/staff/calendar";

    public static void Map(RouteGroupBuilder groupBuilder)
    {
        groupBuilder.RequireAuthorization(Permissions.DemoCalendarManageOwn);

        groupBuilder.MapGet(GetMyDemoCalendar);
        groupBuilder.MapPut(UpdateMyDemoProfile, "profile");
        groupBuilder.MapPut(SetMyWeeklyAvailability, "availability");
        groupBuilder.MapPost(AddMyTimeOff, "time-off");
        groupBuilder.MapDelete(RemoveMyTimeOff, "time-off/{id:int}");
        groupBuilder.MapPut(UpdateMyDemoBookingStatus, "bookings/{id:int}/status");
    }

    [EndpointSummary("Get my demo calendar")]
    public static async Task<Ok<MyDemoCalendarVm>> GetMyDemoCalendar(ISender sender, DateTime? fromUtc, DateTime? toUtc)
    {
        return TypedResults.Ok(await sender.Send(new GetMyDemoCalendarQuery(fromUtc, toUtc)));
    }

    [EndpointSummary("Update my demo host profile")]
    public static async Task<NoContent> UpdateMyDemoProfile(ISender sender, UpdateMyDemoProfileCommand command)
    {
        await sender.Send(command);
        return TypedResults.NoContent();
    }

    [EndpointSummary("Replace my weekly demo availability")]
    public static async Task<NoContent> SetMyWeeklyAvailability(ISender sender, SetMyWeeklyAvailabilityCommand command)
    {
        await sender.Send(command);
        return TypedResults.NoContent();
    }

    [EndpointSummary("Add time off to my demo calendar")]
    public static async Task<Ok<int>> AddMyTimeOff(ISender sender, AddMyTimeOffCommand command)
    {
        return TypedResults.Ok(await sender.Send(command));
    }

    [EndpointSummary("Remove time off from my demo calendar")]
    public static async Task<NoContent> RemoveMyTimeOff(ISender sender, int id)
    {
        await sender.Send(new RemoveMyTimeOffCommand(id));
        return TypedResults.NoContent();
    }

    [EndpointSummary("Mark one of my demos as completed, no-show, or cancelled")]
    public static async Task<NoContent> UpdateMyDemoBookingStatus(ISender sender, int id, UpdateDemoBookingStatusRequest request)
    {
        await sender.Send(new UpdateMyBookingStatusCommand(id, request.Status, request.Reason));
        return TypedResults.NoContent();
    }
}
