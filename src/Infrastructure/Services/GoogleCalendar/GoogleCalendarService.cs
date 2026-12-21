using System.Globalization;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using RestRunPlatform.Application.Common.Exceptions;
using RestRunPlatform.Application.Common.Interfaces;
using RestRunPlatform.Domain.Entities;
using RestRunPlatform.Infrastructure.Data;

namespace RestRunPlatform.Infrastructure.Services.GoogleCalendar;

/// <summary>Caches the short-lived Google access token for the connected account across requests.</summary>
public sealed class GoogleAccessTokenCache
{
    private readonly object _sync = new();
    private (int ConnectionId, DateTime ConnectedUtc, string Token, DateTime ExpiresUtc)? _entry;

    public string? Get(GoogleCalendarConnection connection, DateTime nowUtc)
    {
        lock (_sync)
        {
            return _entry is { } e && e.ConnectionId == connection.Id && e.ConnectedUtc == connection.ConnectedUtc && e.ExpiresUtc > nowUtc
                ? e.Token
                : null;
        }
    }

    public void Set(GoogleCalendarConnection connection, string token, DateTime expiresUtc)
    {
        lock (_sync)
        {
            _entry = (connection.Id, connection.ConnectedUtc, token, expiresUtc);
        }
    }

    public void Clear()
    {
        lock (_sync)
        {
            _entry = null;
        }
    }
}

/// <summary>
/// Google Calendar + Meet integration for a single connected (free Gmail or Workspace) account using OAuth 2.0 with an offline refresh token.
/// Talks to Google's REST endpoints directly.
/// </summary>
public sealed class GoogleCalendarService : IGoogleCalendarConnectionService, IDemoMeetingScheduler
{
    public const string HttpClientName = "GoogleCalendar";

    private const string AuthEndpoint = "https://accounts.google.com/o/oauth2/v2/auth";
    private const string TokenEndpoint = "https://oauth2.googleapis.com/token";
    private const string RevokeEndpoint = "https://oauth2.googleapis.com/revoke";
    private const string UserInfoEndpoint = "https://openidconnect.googleapis.com/v1/userinfo";
    private const string CalendarApiBase = "https://www.googleapis.com/calendar/v3";
    private const string CalendarEventsScope = "https://www.googleapis.com/auth/calendar.events";
    private const string Scopes = "openid email " + CalendarEventsScope;
    private static readonly TimeSpan StateLifetime = TimeSpan.FromMinutes(15);

    private readonly ApplicationDbContext _context;
    private readonly IHttpClientFactory _httpClientFactory;
    private readonly GoogleCalendarOptions _options;
    private readonly IDataProtector _tokenProtector;
    private readonly IDataProtector _stateProtector;
    private readonly GoogleAccessTokenCache _tokenCache;
    private readonly TimeProvider _timeProvider;
    private readonly ILogger<GoogleCalendarService> _logger;

    public GoogleCalendarService(
        ApplicationDbContext context,
        IHttpClientFactory httpClientFactory,
        IOptions<GoogleCalendarOptions> options,
        IDataProtectionProvider dataProtectionProvider,
        GoogleAccessTokenCache tokenCache,
        TimeProvider timeProvider,
        ILogger<GoogleCalendarService> logger)
    {
        _context = context;
        _httpClientFactory = httpClientFactory;
        _options = options.Value;
        _tokenProtector = dataProtectionProvider.CreateProtector("RestRun.GoogleCalendar.RefreshToken");
        _stateProtector = dataProtectionProvider.CreateProtector("RestRun.GoogleCalendar.OAuthState");
        _tokenCache = tokenCache;
        _timeProvider = timeProvider;
        _logger = logger;
    }

    private DateTime UtcNow => _timeProvider.GetUtcNow().UtcDateTime;

    // ── Connection management ──────────────────────────────────────────────

    public async Task<GoogleCalendarStatus> GetStatusAsync(CancellationToken cancellationToken)
    {
        var connection = await GetConnectionAsync(cancellationToken);
        return new GoogleCalendarStatus(
            _options.IsConfigured,
            connection is not null,
            connection?.AccountEmail,
            connection is null ? null : DateTime.SpecifyKind(connection.ConnectedUtc, DateTimeKind.Utc),
            connection?.LastError,
            _options.CalendarId);
    }

    public string BuildAuthorizationUrl(string redirectUri, string userId)
    {
        EnsureConfigured();

        var nonce = Convert.ToHexString(RandomNumberGenerator.GetBytes(16));
        var expires = UtcNow.Add(StateLifetime).Ticks.ToString(CultureInfo.InvariantCulture);
        var state = _stateProtector.Protect($"{userId}|{expires}|{nonce}|{redirectUri}");

        return QueryHelpers.AddQueryString(AuthEndpoint, new Dictionary<string, string?>
        {
            ["client_id"] = _options.ClientId,
            ["redirect_uri"] = redirectUri,
            ["response_type"] = "code",
            ["scope"] = Scopes,
            ["access_type"] = "offline",
            ["prompt"] = "consent",
            ["include_granted_scopes"] = "true",
            ["state"] = state
        });
    }

    public async Task<string> CompleteAuthorizationAsync(string code, string state, string userId, CancellationToken cancellationToken)
    {
        EnsureConfigured();
        var redirectUri = ValidateState(state, userId);

        var client = _httpClientFactory.CreateClient(HttpClientName);
        using var tokenResponse = await client.PostAsync(TokenEndpoint, new FormUrlEncodedContent(new Dictionary<string, string>
        {
            ["code"] = code,
            ["client_id"] = _options.ClientId!,
            ["client_secret"] = _options.ClientSecret!,
            ["redirect_uri"] = redirectUri,
            ["grant_type"] = "authorization_code"
        }), cancellationToken);

        using var tokenJson = await ReadJsonAsync(tokenResponse, "exchange the Google authorization code", cancellationToken);
        var root = tokenJson.RootElement;
        var accessToken = root.GetProperty("access_token").GetString()!;
        var refreshToken = root.TryGetProperty("refresh_token", out var rt) ? rt.GetString() : null;
        var grantedScopes = root.TryGetProperty("scope", out var sc) ? sc.GetString() ?? string.Empty : string.Empty;

        if (!grantedScopes.Split(' ').Contains(CalendarEventsScope))
        {
            throw new ConflictException("Google Calendar access was not granted. Connect again and tick the calendar permission checkbox.");
        }

        if (string.IsNullOrEmpty(refreshToken))
        {
            throw new ConflictException("Google did not return a refresh token. Remove RestRun under https://myaccount.google.com/permissions and connect again.");
        }

        var email = await GetAccountEmailAsync(client, accessToken, cancellationToken);

        var connection = await _context.GoogleCalendarConnections.OrderBy(c => c.Id).FirstOrDefaultAsync(cancellationToken);
        if (connection is null)
        {
            connection = new GoogleCalendarConnection();
            _context.GoogleCalendarConnections.Add(connection);
        }

        connection.AccountEmail = email;
        connection.ProtectedRefreshToken = _tokenProtector.Protect(refreshToken);
        connection.ConnectedUtc = UtcNow;
        connection.LastError = null;
        connection.LastErrorUtc = null;
        await _context.SaveChangesAsync(cancellationToken);

        _tokenCache.Set(connection, accessToken, UtcNow.AddSeconds(ExpiresIn(root) - 60));
        _logger.LogInformation("Google Calendar connected for demo bookings as {Email}", email);
        return email;
    }

    public async Task DisconnectAsync(CancellationToken cancellationToken)
    {
        var connection = await GetConnectionAsync(cancellationToken);
        if (connection is null)
        {
            return;
        }

        try
        {
            var refreshToken = _tokenProtector.Unprotect(connection.ProtectedRefreshToken);
            var client = _httpClientFactory.CreateClient(HttpClientName);
            using var _ = await client.PostAsync(RevokeEndpoint, new FormUrlEncodedContent(new Dictionary<string, string> { ["token"] = refreshToken }), cancellationToken);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Could not revoke the Google refresh token; removing the local connection anyway.");
        }

        await _context.GoogleCalendarConnections.Where(c => c.Id == connection.Id).ExecuteDeleteAsync(cancellationToken);
        _tokenCache.Clear();
    }

    // ── Demo meetings ──────────────────────────────────────────────────────

    public async Task<DemoMeetingResult?> CreateMeetingAsync(DemoBooking booking, DemoStaffProfile host, CancellationToken cancellationToken)
    {
        if (!_options.IsConfigured)
        {
            return null;
        }

        var connection = await GetConnectionAsync(cancellationToken);
        if (connection is null)
        {
            return null;
        }

        try
        {
            var accessToken = await GetAccessTokenAsync(connection, cancellationToken);
            if (accessToken is null)
            {
                return null;
            }

            var attendees = new List<object> { new { email = booking.VisitorEmail, displayName = booking.VisitorName } };
            if (!string.Equals(host.Email, connection.AccountEmail, StringComparison.OrdinalIgnoreCase))
            {
                attendees.Add(new { email = host.Email, displayName = host.DisplayName });
            }

            var body = new
            {
                summary = "RestRun Demo" + (string.IsNullOrWhiteSpace(booking.BusinessName) ? string.Empty : $" - {booking.BusinessName}"),
                description = BuildDescription(booking, host),
                start = new { dateTime = ToRfc3339(booking.StartUtc), timeZone = "UTC" },
                end = new { dateTime = ToRfc3339(booking.EndUtc), timeZone = "UTC" },
                attendees,
                guestsCanModify = false,
                reminders = new { useDefault = true },
                conferenceData = new
                {
                    createRequest = new
                    {
                        requestId = booking.Reference,
                        conferenceSolutionKey = new { type = "hangoutsMeet" }
                    }
                }
            };

            var client = _httpClientFactory.CreateClient(HttpClientName);
            using var request = new HttpRequestMessage(HttpMethod.Post, $"{EventsUrl()}?conferenceDataVersion=1&sendUpdates=all")
            {
                Content = JsonContent.Create(body)
            };
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", accessToken);

            using var response = await client.SendAsync(request, cancellationToken);
            using var json = await ReadJsonAsync(response, "create the Google Calendar event", cancellationToken);

            var eventId = json.RootElement.GetProperty("id").GetString()!;
            var meetLink = await WaitForMeetLinkAsync(client, accessToken, eventId, json.RootElement, cancellationToken);

            await ClearErrorAsync(connection, cancellationToken);
            _logger.LogInformation("Created Google Calendar event {EventId} for demo {Reference}", eventId, booking.Reference);
            return new DemoMeetingResult(eventId, meetLink);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            _logger.LogError(ex, "Failed to create Google Calendar event for demo {Reference}", booking.Reference);
            await RecordErrorAsync(connection, $"Could not create calendar event: {ex.Message}", cancellationToken);
            return null;
        }
    }

    public async Task CancelMeetingAsync(DemoBooking booking, CancellationToken cancellationToken)
    {
        if (string.IsNullOrEmpty(booking.ExternalEventId) || !_options.IsConfigured)
        {
            return;
        }

        var connection = await GetConnectionAsync(cancellationToken);
        if (connection is null)
        {
            return;
        }

        try
        {
            var accessToken = await GetAccessTokenAsync(connection, cancellationToken);
            if (accessToken is null)
            {
                return;
            }

            var client = _httpClientFactory.CreateClient(HttpClientName);
            using var request = new HttpRequestMessage(
                HttpMethod.Delete,
                $"{EventsUrl()}/{Uri.EscapeDataString(booking.ExternalEventId)}?sendUpdates=all");
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", accessToken);

            using var response = await client.SendAsync(request, cancellationToken);
            if (!response.IsSuccessStatusCode && response.StatusCode is not (HttpStatusCode.NotFound or HttpStatusCode.Gone))
            {
                var error = await response.Content.ReadAsStringAsync(cancellationToken);
                throw new HttpRequestException($"Google returned {(int)response.StatusCode}: {Truncate(error)}");
            }

            _logger.LogInformation("Cancelled Google Calendar event {EventId} for demo {Reference}", booking.ExternalEventId, booking.Reference);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            _logger.LogError(ex, "Failed to cancel Google Calendar event {EventId} for demo {Reference}", booking.ExternalEventId, booking.Reference);
            await RecordErrorAsync(connection, $"Could not cancel calendar event: {ex.Message}", cancellationToken);
        }
    }

    // ── Helpers ────────────────────────────────────────────────────────────

    private async Task<string?> GetAccessTokenAsync(GoogleCalendarConnection connection, CancellationToken cancellationToken)
    {
        var cached = _tokenCache.Get(connection, UtcNow);
        if (cached is not null)
        {
            return cached;
        }

        var client = _httpClientFactory.CreateClient(HttpClientName);
        using var response = await client.PostAsync(TokenEndpoint, new FormUrlEncodedContent(new Dictionary<string, string>
        {
            ["client_id"] = _options.ClientId!,
            ["client_secret"] = _options.ClientSecret!,
            ["refresh_token"] = _tokenProtector.Unprotect(connection.ProtectedRefreshToken),
            ["grant_type"] = "refresh_token"
        }), cancellationToken);

        if (response.StatusCode == HttpStatusCode.BadRequest)
        {
            var error = await response.Content.ReadAsStringAsync(cancellationToken);
            if (error.Contains("invalid_grant", StringComparison.Ordinal))
            {
                _logger.LogError("Google refresh token for {Email} was revoked or expired; reconnect Google Calendar.", connection.AccountEmail);
                await RecordErrorAsync(connection, "Google access was revoked or expired. Disconnect and connect Google Calendar again.", cancellationToken);
                return null;
            }
        }

        using var json = await ReadJsonAsync(response, "refresh the Google access token", cancellationToken);
        var token = json.RootElement.GetProperty("access_token").GetString()!;
        _tokenCache.Set(connection, token, UtcNow.AddSeconds(ExpiresIn(json.RootElement) - 60));
        return token;
    }

    /// <summary>Meet links are usually returned immediately; if the conference is still pending, poll the event briefly.</summary>
    private async Task<string?> WaitForMeetLinkAsync(HttpClient client, string accessToken, string eventId, JsonElement created, CancellationToken cancellationToken)
    {
        var link = MeetLinkOf(created);
        for (var attempt = 0; link is null && attempt < 3; attempt++)
        {
            await Task.Delay(TimeSpan.FromSeconds(1.5), cancellationToken);
            using var request = new HttpRequestMessage(HttpMethod.Get, $"{EventsUrl()}/{Uri.EscapeDataString(eventId)}");
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", accessToken);
            using var response = await client.SendAsync(request, cancellationToken);
            using var json = await ReadJsonAsync(response, "read the Google Calendar event", cancellationToken);
            link = MeetLinkOf(json.RootElement);
        }

        return link;
    }

    private static string? MeetLinkOf(JsonElement evt)
    {
        if (evt.TryGetProperty("hangoutLink", out var hangout) && hangout.GetString() is { Length: > 0 } link)
        {
            return link;
        }

        if (evt.TryGetProperty("conferenceData", out var conference) && conference.TryGetProperty("entryPoints", out var entryPoints))
        {
            foreach (var entry in entryPoints.EnumerateArray())
            {
                if (entry.TryGetProperty("entryPointType", out var type) && type.GetString() == "video" &&
                    entry.TryGetProperty("uri", out var uri))
                {
                    return uri.GetString();
                }
            }
        }

        return null;
    }

    private async Task<string> GetAccountEmailAsync(HttpClient client, string accessToken, CancellationToken cancellationToken)
    {
        using var request = new HttpRequestMessage(HttpMethod.Get, UserInfoEndpoint);
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", accessToken);
        using var response = await client.SendAsync(request, cancellationToken);
        using var json = await ReadJsonAsync(response, "read the Google account email", cancellationToken);
        return json.RootElement.GetProperty("email").GetString() ?? string.Empty;
    }

    /// <summary>Validates the protected OAuth state and returns the redirect URI it was issued for.</summary>
    private string ValidateState(string state, string userId)
    {
        string[] parts;
        try
        {
            parts = _stateProtector.Unprotect(state).Split('|', 4);
        }
        catch (CryptographicException)
        {
            throw new ConflictException("The Google sign-in request is invalid. Please try connecting again.");
        }

        if (parts.Length != 4 ||
            !string.Equals(parts[0], userId, StringComparison.Ordinal) ||
            !long.TryParse(parts[1], NumberStyles.Integer, CultureInfo.InvariantCulture, out var ticks) ||
            new DateTime(ticks, DateTimeKind.Utc) < UtcNow)
        {
            throw new ConflictException("The Google sign-in request expired or belongs to another user. Please try connecting again.");
        }

        return parts[3];
    }

    private void EnsureConfigured()
    {
        if (!_options.IsConfigured)
        {
            throw new ConflictException("Google Calendar is not configured. Set GoogleCalendar:ClientId and GoogleCalendar:ClientSecret first.");
        }
    }

    private Task<GoogleCalendarConnection?> GetConnectionAsync(CancellationToken cancellationToken) =>
        _context.GoogleCalendarConnections.AsNoTracking().OrderBy(c => c.Id).FirstOrDefaultAsync(cancellationToken);

    private async Task RecordErrorAsync(GoogleCalendarConnection connection, string message, CancellationToken cancellationToken)
    {
        var now = UtcNow;
        var truncated = Truncate(message);
        await _context.GoogleCalendarConnections
            .Where(c => c.Id == connection.Id)
            .ExecuteUpdateAsync(s => s.SetProperty(c => c.LastError, truncated).SetProperty(c => c.LastErrorUtc, now), cancellationToken);
    }

    private async Task ClearErrorAsync(GoogleCalendarConnection connection, CancellationToken cancellationToken)
    {
        if (connection.LastError is null)
        {
            return;
        }

        await _context.GoogleCalendarConnections
            .Where(c => c.Id == connection.Id)
            .ExecuteUpdateAsync(s => s.SetProperty(c => c.LastError, (string?)null).SetProperty(c => c.LastErrorUtc, (DateTime?)null), cancellationToken);
    }

    private static async Task<JsonDocument> ReadJsonAsync(HttpResponseMessage response, string action, CancellationToken cancellationToken)
    {
        var content = await response.Content.ReadAsStringAsync(cancellationToken);
        if (!response.IsSuccessStatusCode)
        {
            throw new HttpRequestException($"Failed to {action}: Google returned {(int)response.StatusCode} {Truncate(content)}");
        }

        return JsonDocument.Parse(content);
    }

    private static string BuildDescription(DemoBooking booking, DemoStaffProfile host)
    {
        var sb = new StringBuilder();
        sb.AppendLine("RestRun product demo");
        sb.AppendLine($"Reference: {booking.Reference}");
        sb.AppendLine($"Host: {host.DisplayName}");
        sb.AppendLine();
        sb.AppendLine($"Visitor: {booking.VisitorName} ({booking.VisitorEmail})");
        if (!string.IsNullOrWhiteSpace(booking.VisitorPhone)) sb.AppendLine($"Phone: {booking.VisitorPhone}");
        if (!string.IsNullOrWhiteSpace(booking.BusinessName)) sb.AppendLine($"Business: {booking.BusinessName}{(string.IsNullOrWhiteSpace(booking.BusinessType) ? string.Empty : $" ({booking.BusinessType})")}");
        if (booking.Branches.HasValue) sb.AppendLine($"Branches: {booking.Branches}");
        if (!string.IsNullOrWhiteSpace(booking.Notes)) sb.AppendLine($"Notes: {booking.Notes}");
        return sb.ToString();
    }

    private string EventsUrl() => $"{CalendarApiBase}/calendars/{Uri.EscapeDataString(_options.CalendarId)}/events";

    private static int ExpiresIn(JsonElement tokenResponse) =>
        tokenResponse.TryGetProperty("expires_in", out var e) && e.TryGetInt32(out var seconds) ? seconds : 3600;

    private static string ToRfc3339(DateTime utc) =>
        DateTime.SpecifyKind(utc, DateTimeKind.Utc).ToString("yyyy-MM-dd'T'HH:mm:ss'Z'", CultureInfo.InvariantCulture);

    private static string Truncate(string value) => value.Length <= 450 ? value : value[..450];
}
