using System.Globalization;
using System.Net;
using Microsoft.Extensions.Logging;
using RestRunPlatform.Application.Common.Interfaces;
using RestRunPlatform.Domain.Entities;

namespace RestRunPlatform.Application.DemoBookings.Common;

public interface IDemoBookingNotifier
{
    Task BookingConfirmedAsync(DemoBooking booking, DemoStaffProfile host, TimeZoneInfo timeZone, CancellationToken cancellationToken);

    Task BookingCancelledAsync(DemoBooking booking, DemoStaffProfile host, TimeZoneInfo timeZone, bool cancelledByVisitor, CancellationToken cancellationToken);
}

/// <summary>
/// Sends demo confirmation/cancellation emails. Failures are logged and never fail the booking itself.
/// </summary>
public sealed class DemoBookingNotifier : IDemoBookingNotifier
{
    private readonly IEmailSender _emailSender;
    private readonly ILogger<DemoBookingNotifier> _logger;

    public DemoBookingNotifier(IEmailSender emailSender, ILogger<DemoBookingNotifier> logger)
    {
        _emailSender = emailSender;
        _logger = logger;
    }

    public async Task BookingConfirmedAsync(DemoBooking booking, DemoStaffProfile host, TimeZoneInfo timeZone, CancellationToken cancellationToken)
    {
        var when = FormatWhen(booking, timeZone);
        var attachments = CalendarAttachments(booking, "restrun-demo.ics", DemoIcsBuilder.Build(booking, host.DisplayName, host.Email));
        var meeting = MeetingLine(booking);
        var inviteNote = attachments.Count > 0
            ? "A calendar invite is attached."
            : "A Google Calendar invite with the Google Meet link has been sent to this address.";

        await TrySendAsync(
            booking.VisitorEmail,
            $"Your RestRun demo is confirmed - {when}",
            $"""
            <p>Hi {Encode(booking.VisitorName)},</p>
            <p>Thanks for booking a RestRun demo. Your session is confirmed for <strong>{Encode(when)}</strong> with {Encode(host.DisplayName)}.</p>
            {meeting}
            <p>Booking reference: <strong>{Encode(booking.Reference)}</strong></p>
            <p>{inviteNote} If you need to cancel, reply to this email or use the link on your confirmation page.</p>
            <p>The RestRun Team</p>
            """,
            attachments,
            cancellationToken);

        await TrySendAsync(
            host.Email,
            $"New demo booked: {booking.BusinessName ?? booking.VisitorName} - {when}",
            $"""
            <p>Hi {Encode(host.DisplayName)},</p>
            <p>A new demo has been assigned to you for <strong>{Encode(when)}</strong>.</p>
            <ul>
              <li>Name: {Encode(booking.VisitorName)}</li>
              <li>Email: {Encode(booking.VisitorEmail)}</li>
              <li>Phone: {Encode(booking.VisitorPhone)}</li>
              <li>Business: {Encode(booking.BusinessName)} ({Encode(booking.BusinessType)})</li>
              <li>Branches: {booking.Branches?.ToString(CultureInfo.InvariantCulture) ?? "-"}</li>
              <li>Notes: {Encode(booking.Notes)}</li>
            </ul>
            {meeting}
            <p>Reference: <strong>{Encode(booking.Reference)}</strong></p>
            """,
            attachments,
            cancellationToken);
    }

    public async Task BookingCancelledAsync(DemoBooking booking, DemoStaffProfile host, TimeZoneInfo timeZone, bool cancelledByVisitor, CancellationToken cancellationToken)
    {
        var when = FormatWhen(booking, timeZone);
        var attachments = CalendarAttachments(booking, "restrun-demo-cancelled.ics", DemoIcsBuilder.Build(booking, host.DisplayName, host.Email, cancelled: true));
        var reason = string.IsNullOrWhiteSpace(booking.CancellationReason) ? string.Empty : $"<p>Reason: {Encode(booking.CancellationReason)}</p>";

        await TrySendAsync(
            booking.VisitorEmail,
            $"Your RestRun demo on {when} was cancelled",
            $"""
            <p>Hi {Encode(booking.VisitorName)},</p>
            <p>Your RestRun demo scheduled for <strong>{Encode(when)}</strong> has been cancelled{(cancelledByVisitor ? " as requested" : string.Empty)}.</p>
            {reason}
            <p>You can book a new time on our website at any time.</p>
            <p>The RestRun Team</p>
            """,
            attachments,
            cancellationToken);

        if (cancelledByVisitor)
        {
            await TrySendAsync(
                host.Email,
                $"Demo cancelled: {booking.BusinessName ?? booking.VisitorName} - {when}",
                $"<p>The demo with {Encode(booking.VisitorName)} ({Encode(booking.VisitorEmail)}) on <strong>{Encode(when)}</strong> was cancelled by the visitor.</p>",
                attachments,
                cancellationToken);
        }
    }

    /// <summary>When Google Calendar already sent the invite/cancellation, skip our .ics so attendees don't get duplicates.</summary>
    private static IReadOnlyList<EmailAttachment> CalendarAttachments(DemoBooking booking, string fileName, byte[] ics) =>
        string.IsNullOrEmpty(booking.ExternalEventId)
            ? [new EmailAttachment(fileName, DemoIcsBuilder.ContentType, ics)]
            : [];

    private async Task TrySendAsync(string to, string subject, string html, IReadOnlyList<EmailAttachment> attachments, CancellationToken cancellationToken)
    {
        try
        {
            await _emailSender.SendAsync(to, subject, html, attachments, cancellationToken);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Failed to send demo booking email '{Subject}' to {Recipient}", subject, to);
        }
    }

    private static string FormatWhen(DemoBooking booking, TimeZoneInfo timeZone)
    {
        var local = TimeZoneInfo.ConvertTimeFromUtc(DateTime.SpecifyKind(booking.StartUtc, DateTimeKind.Utc), timeZone);
        var localEnd = TimeZoneInfo.ConvertTimeFromUtc(DateTime.SpecifyKind(booking.EndUtc, DateTimeKind.Utc), timeZone);
        return string.Create(CultureInfo.InvariantCulture, $"{local:dddd, d MMMM yyyy HH:mm}-{localEnd:HH:mm} ({timeZone.Id})");
    }

    private static string MeetingLine(DemoBooking booking) =>
        string.IsNullOrWhiteSpace(booking.MeetingLink)
            ? "<p>We will send you the meeting link before the session.</p>"
            : $"<p>Join link: <a href=\"{Encode(booking.MeetingLink)}\">{Encode(booking.MeetingLink)}</a></p>";

    private static string Encode(string? value) => string.IsNullOrWhiteSpace(value) ? "-" : WebUtility.HtmlEncode(value);
}
