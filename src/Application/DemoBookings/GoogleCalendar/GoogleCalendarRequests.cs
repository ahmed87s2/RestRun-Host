using RestRunPlatform.Application.Common.Interfaces;
using RestRunPlatform.Application.Common.Security;
using RestRunPlatform.Domain.Constants;

namespace RestRunPlatform.Application.DemoBookings.GoogleCalendar;

[Authorize(Policy = Permissions.DemoBookingsView + "|" + Permissions.DemoBookingsManage)]
public record GetGoogleCalendarStatusQuery : IRequest<GoogleCalendarStatus>;

[Authorize(Policy = Permissions.DemoBookingsManage)]
public record GetGoogleCalendarAuthUrlQuery(string RedirectUri) : IRequest<string>;

[Authorize(Policy = Permissions.DemoBookingsManage)]
public record CompleteGoogleCalendarConnectionCommand(string Code, string State) : IRequest<string>;

[Authorize(Policy = Permissions.DemoBookingsManage)]
public record DisconnectGoogleCalendarCommand : IRequest;

public class GoogleCalendarRequestHandlers :
    IRequestHandler<GetGoogleCalendarStatusQuery, GoogleCalendarStatus>,
    IRequestHandler<GetGoogleCalendarAuthUrlQuery, string>,
    IRequestHandler<CompleteGoogleCalendarConnectionCommand, string>,
    IRequestHandler<DisconnectGoogleCalendarCommand>
{
    private readonly IGoogleCalendarConnectionService _connection;
    private readonly IUser _user;

    public GoogleCalendarRequestHandlers(IGoogleCalendarConnectionService connection, IUser user)
    {
        _connection = connection;
        _user = user;
    }

    public Task<GoogleCalendarStatus> Handle(GetGoogleCalendarStatusQuery request, CancellationToken cancellationToken) =>
        _connection.GetStatusAsync(cancellationToken);

    public Task<string> Handle(GetGoogleCalendarAuthUrlQuery request, CancellationToken cancellationToken) =>
        Task.FromResult(_connection.BuildAuthorizationUrl(request.RedirectUri, CurrentUserId()));

    public Task<string> Handle(CompleteGoogleCalendarConnectionCommand request, CancellationToken cancellationToken) =>
        _connection.CompleteAuthorizationAsync(request.Code, request.State, CurrentUserId(), cancellationToken);

    public Task Handle(DisconnectGoogleCalendarCommand request, CancellationToken cancellationToken) =>
        _connection.DisconnectAsync(cancellationToken);

    private string CurrentUserId() => _user.Id ?? throw new UnauthorizedAccessException();
}
