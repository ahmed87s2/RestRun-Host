using System.Globalization;
using System.Text;
using RestRunPlatform.Domain.Entities;

namespace RestRunPlatform.Application.DemoBookings.Common;

/// <summary>Builds a minimal RFC 5545 calendar invite for a demo booking.</summary>
public static class DemoIcsBuilder
{
    public const string ContentType = "text/calendar; charset=utf-8; method=REQUEST";

    public static byte[] Build(DemoBooking booking, string organizerName, string organizerEmail, bool cancelled = false)
    {
        var description = string.IsNullOrWhiteSpace(booking.MeetingLink)
            ? $"RestRun product demo. Reference: {booking.Reference}"
            : $"RestRun product demo. Join: {booking.MeetingLink} Reference: {booking.Reference}";

        var sb = new StringBuilder();
        sb.Append("BEGIN:VCALENDAR\r\n");
        sb.Append("VERSION:2.0\r\n");
        sb.Append("PRODID:-//RestRun//Demo Booking//EN\r\n");
        sb.Append(cancelled ? "METHOD:CANCEL\r\n" : "METHOD:REQUEST\r\n");
        sb.Append("BEGIN:VEVENT\r\n");
        sb.Append($"UID:{booking.Reference}@restrun\r\n");
        sb.Append($"DTSTAMP:{Format(DateTime.UtcNow)}\r\n");
        sb.Append($"DTSTART:{Format(booking.StartUtc)}\r\n");
        sb.Append($"DTEND:{Format(booking.EndUtc)}\r\n");
        sb.Append($"SUMMARY:{Escape("RestRun Demo" + (string.IsNullOrWhiteSpace(booking.BusinessName) ? string.Empty : $" - {booking.BusinessName}"))}\r\n");
        sb.Append($"DESCRIPTION:{Escape(description)}\r\n");
        if (!string.IsNullOrWhiteSpace(booking.MeetingLink))
        {
            sb.Append($"LOCATION:{Escape(booking.MeetingLink)}\r\n");
        }

        sb.Append($"ORGANIZER;CN={Escape(organizerName)}:mailto:{organizerEmail}\r\n");
        sb.Append($"ATTENDEE;CN={Escape(booking.VisitorName)};RSVP=TRUE:mailto:{booking.VisitorEmail}\r\n");
        sb.Append(cancelled ? "STATUS:CANCELLED\r\n" : "STATUS:CONFIRMED\r\n");
        sb.Append(cancelled ? "SEQUENCE:1\r\n" : "SEQUENCE:0\r\n");
        sb.Append("END:VEVENT\r\n");
        sb.Append("END:VCALENDAR\r\n");

        return Encoding.UTF8.GetBytes(sb.ToString());
    }

    private static string Format(DateTime value) =>
        DateTime.SpecifyKind(value, DateTimeKind.Utc).ToString("yyyyMMdd'T'HHmmss'Z'", CultureInfo.InvariantCulture);

    private static string Escape(string value) =>
        value.Replace("\\", "\\\\").Replace(";", "\\;").Replace(",", "\\,").Replace("\r", string.Empty).Replace("\n", "\\n");
}
