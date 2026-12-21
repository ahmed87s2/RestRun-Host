namespace RestRunPlatform.Infrastructure.Services.GoogleCalendar;

/// <summary>
/// Single-row store of the demo team's connected Google account. The refresh token is encrypted with ASP.NET Core Data Protection.
/// </summary>
public class GoogleCalendarConnection
{
    public int Id { get; set; }
    public string AccountEmail { get; set; } = string.Empty;
    public string ProtectedRefreshToken { get; set; } = string.Empty;
    public DateTime ConnectedUtc { get; set; }
    public string? LastError { get; set; }
    public DateTime? LastErrorUtc { get; set; }
}

public sealed class GoogleCalendarOptions
{
    public const string SectionName = "GoogleCalendar";

    public string? ClientId { get; set; }
    public string? ClientSecret { get; set; }

    /// <summary>Calendar that receives demo events; "primary" is the connected account's main calendar.</summary>
    public string CalendarId { get; set; } = "primary";

    /// <summary>OAuth redirect URI registered in Google Cloud. Defaults to {current host}/api/admin/demo/google/callback.</summary>
    public string? RedirectUri { get; set; }

    public bool IsConfigured => !string.IsNullOrWhiteSpace(ClientId) && !string.IsNullOrWhiteSpace(ClientSecret);
}
