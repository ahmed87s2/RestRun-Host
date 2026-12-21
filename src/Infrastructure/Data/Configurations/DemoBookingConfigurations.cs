using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Microsoft.EntityFrameworkCore.Storage.ValueConversion;
using RestRunPlatform.Domain.Entities;
using RestRunPlatform.Domain.Enums;
using RestRunPlatform.Infrastructure.Services.GoogleCalendar;

namespace RestRunPlatform.Infrastructure.Data.Configurations;

internal static class UtcDateTime
{
    /// <summary>Stores DateTime as-is and marks values read back from the database as UTC.</summary>
    public static readonly ValueConverter<DateTime, DateTime> Converter =
        new(v => v, v => DateTime.SpecifyKind(v, DateTimeKind.Utc));

    public static readonly ValueConverter<DateTime?, DateTime?> NullableConverter =
        new(v => v, v => v.HasValue ? DateTime.SpecifyKind(v.Value, DateTimeKind.Utc) : v);
}

public class DemoStaffProfileConfiguration : IEntityTypeConfiguration<DemoStaffProfile>
{
    public void Configure(EntityTypeBuilder<DemoStaffProfile> builder)
    {
        builder.Property(p => p.UserId).HasMaxLength(450).IsRequired();
        builder.HasIndex(p => p.UserId).IsUnique();
        builder.Property(p => p.DisplayName).HasMaxLength(150).IsRequired();
        builder.Property(p => p.Email).HasMaxLength(200).IsRequired();
        builder.Property(p => p.DefaultMeetingLink).HasMaxLength(500);
        builder.Property(p => p.LastAssignedUtc).HasConversion(UtcDateTime.NullableConverter);

        builder.HasMany(p => p.AvailabilityRules)
            .WithOne(r => r.StaffProfile)
            .HasForeignKey(r => r.StaffProfileId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasMany(p => p.TimeOff)
            .WithOne(t => t.StaffProfile)
            .HasForeignKey(t => t.StaffProfileId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}

public class DemoAvailabilityRuleConfiguration : IEntityTypeConfiguration<DemoAvailabilityRule>
{
    public void Configure(EntityTypeBuilder<DemoAvailabilityRule> builder)
    {
        builder.HasIndex(r => new { r.StaffProfileId, r.DayOfWeek });
    }
}

public class DemoTimeOffConfiguration : IEntityTypeConfiguration<DemoTimeOff>
{
    public void Configure(EntityTypeBuilder<DemoTimeOff> builder)
    {
        builder.Property(t => t.Reason).HasMaxLength(300);
        builder.Property(t => t.StartUtc).HasConversion(UtcDateTime.Converter);
        builder.Property(t => t.EndUtc).HasConversion(UtcDateTime.Converter);
        builder.HasIndex(t => new { t.StaffProfileId, t.StartUtc });
    }
}

public class DemoBookingConfiguration : IEntityTypeConfiguration<DemoBooking>
{
    public void Configure(EntityTypeBuilder<DemoBooking> builder)
    {
        builder.Property(b => b.Reference).HasMaxLength(20).IsRequired();
        builder.HasIndex(b => b.Reference).IsUnique();
        builder.Property(b => b.CancelToken).HasMaxLength(64).IsRequired();
        builder.Property(b => b.StartUtc).HasConversion(UtcDateTime.Converter);
        builder.Property(b => b.EndUtc).HasConversion(UtcDateTime.Converter);
        builder.Property(b => b.VisitorName).HasMaxLength(150).IsRequired();
        builder.Property(b => b.VisitorEmail).HasMaxLength(200).IsRequired();
        builder.Property(b => b.VisitorPhone).HasMaxLength(50);
        builder.Property(b => b.BusinessName).HasMaxLength(200);
        builder.Property(b => b.BusinessType).HasMaxLength(100);
        builder.Property(b => b.Notes).HasMaxLength(1000);
        builder.Property(b => b.MeetingLink).HasMaxLength(500);
        builder.Property(b => b.CancellationReason).HasMaxLength(500);
        builder.Property(b => b.ExternalEventId).HasMaxLength(1024);

        // A host can only hold one scheduled demo per start time; the DB rejects concurrent double-booking.
        builder.HasIndex(b => new { b.StaffProfileId, b.StartUtc })
            .IsUnique()
            .HasFilter($"[Status] = {(int)DemoBookingStatus.Scheduled}");

        builder.HasIndex(b => new { b.Status, b.StartUtc });

        builder.HasOne(b => b.StaffProfile)
            .WithMany()
            .HasForeignKey(b => b.StaffProfileId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}

public class GoogleCalendarConnectionConfiguration : IEntityTypeConfiguration<GoogleCalendarConnection>
{
    public void Configure(EntityTypeBuilder<GoogleCalendarConnection> builder)
    {
        builder.Property(c => c.AccountEmail).HasMaxLength(320).IsRequired();
        builder.Property(c => c.ProtectedRefreshToken).HasMaxLength(4000).IsRequired();
        builder.Property(c => c.LastError).HasMaxLength(500);
        builder.Property(c => c.ConnectedUtc).HasConversion(UtcDateTime.Converter);
        builder.Property(c => c.LastErrorUtc).HasConversion(UtcDateTime.NullableConverter);
    }
}

public class DemoBookingSettingsConfiguration : IEntityTypeConfiguration<DemoBookingSettings>
{
    public void Configure(EntityTypeBuilder<DemoBookingSettings> builder)
    {
        builder.Property(s => s.TimeZoneId).HasMaxLength(100).IsRequired();
    }
}
