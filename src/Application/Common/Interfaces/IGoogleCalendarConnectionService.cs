namespace RestRunPlatform.Application.Common.Interfaces;

public sealed record GoogleCalendarStatus(
    bool IsConfigured,
    bool IsConnected,
    string? AccountEmail,
    DateTime? ConnectedUtc,
    string? LastError,
    string CalendarId);

/// <summary>Manages the one-time OAuth connection of the demo team's Google account.</summary>
public interface IGoogleCalendarConnectionService
{
    Task<GoogleCalendarStatus> GetStatusAsync(CancellationToken cancellationToken);

    string BuildAuthorizationUrl(string redirectUri, string userId);

    /// <summary>
    /// Validates the state (which carries the redirect URI used to start the flow), exchanges the OAuth code for tokens,
    /// and stores the refresh token. Returns the connected account email.
    /// </summary>
    Task<string> CompleteAuthorizationAsync(string code, string state, string userId, CancellationToken cancellationToken);

    Task DisconnectAsync(CancellationToken cancellationToken);
}
