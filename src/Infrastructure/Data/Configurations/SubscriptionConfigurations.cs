using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using RestRunPlatform.Domain.Entities;

namespace RestRunPlatform.Infrastructure.Data.Configurations;

public class SubscriptionPlanConfiguration : IEntityTypeConfiguration<SubscriptionPlan>
{
    public void Configure(EntityTypeBuilder<SubscriptionPlan> builder)
    {
        builder.Property(p => p.Name).HasMaxLength(100).IsRequired();
        builder.Property(p => p.Slug).HasMaxLength(64).IsRequired();
        builder.HasIndex(p => p.Slug).IsUnique();
        builder.Property(p => p.Description).HasMaxLength(500);
        builder.Property(p => p.Currency).HasMaxLength(8).IsRequired();
        builder.Property(p => p.MonthlyPrice).HasPrecision(18, 2);
        builder.Property(p => p.AnnualPrice).HasPrecision(18, 2);
        builder.Property(p => p.DomainHostingSetupFee).HasPrecision(18, 2);
        builder.Property(p => p.ExtraBranchMonthlyPrice).HasPrecision(18, 2);
        builder.Property(p => p.IncludedFeaturesJson).HasMaxLength(2000).IsRequired();
    }
}

public class SubscriptionAddonConfiguration : IEntityTypeConfiguration<SubscriptionAddon>
{
    public void Configure(EntityTypeBuilder<SubscriptionAddon> builder)
    {
        builder.Property(a => a.FeatureKey).HasMaxLength(100).IsRequired();
        builder.HasIndex(a => a.FeatureKey).IsUnique();
        builder.Property(a => a.Name).HasMaxLength(150).IsRequired();
        builder.Property(a => a.Category).HasMaxLength(64).IsRequired();
        builder.Property(a => a.Description).HasMaxLength(500);
        builder.Property(a => a.Currency).HasMaxLength(8).IsRequired();
        builder.Property(a => a.MonthlyPrice).HasPrecision(18, 2);
        builder.Property(a => a.AnnualPrice).HasPrecision(18, 2);
        builder.Property(a => a.OneTimeSetupFee).HasPrecision(18, 2);
    }
}

public class ClientSubscriptionConfiguration : IEntityTypeConfiguration<ClientSubscription>
{
    public void Configure(EntityTypeBuilder<ClientSubscription> builder)
    {
        builder.Property(c => c.TenantKey).HasMaxLength(100).IsRequired();
        builder.HasIndex(c => c.TenantKey).IsUnique();
        builder.Property(c => c.RestaurantName).HasMaxLength(200).IsRequired();
        builder.Property(c => c.OwnerName).HasMaxLength(150).IsRequired();
        builder.Property(c => c.OwnerEmail).HasMaxLength(200).IsRequired();
        builder.Property(c => c.OwnerPhone).HasMaxLength(50);
        builder.Property(c => c.Domain).HasMaxLength(200);
        builder.Property(c => c.Country).HasMaxLength(100);
        builder.Property(c => c.Currency).HasMaxLength(8).IsRequired();
        builder.Property(c => c.AgreedAmount).HasPrecision(18, 2);
        builder.Property(c => c.ActiveAddonKeysJson).HasMaxLength(2000).IsRequired();
        builder.Property(c => c.LogoPath).HasMaxLength(500);
        builder.Property(c => c.FaviconPath).HasMaxLength(500);
        builder.Property(c => c.PrimaryColor).HasMaxLength(20);
        builder.Property(c => c.AccentColor).HasMaxLength(20);
        builder.Property(c => c.ManualSuspendReason).HasMaxLength(500);
        builder.Property(c => c.Notes).HasMaxLength(2000);

        builder.HasOne(c => c.Plan)
            .WithMany()
            .HasForeignKey(c => c.PlanId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}

public class SubscriptionPaymentConfiguration : IEntityTypeConfiguration<SubscriptionPayment>
{
    public void Configure(EntityTypeBuilder<SubscriptionPayment> builder)
    {
        builder.Property(p => p.Amount).HasPrecision(18, 2);
        builder.Property(p => p.Currency).HasMaxLength(8).IsRequired();
        builder.Property(p => p.IdempotencyKey).HasMaxLength(128).IsRequired();
        builder.HasIndex(p => p.IdempotencyKey).IsUnique();
        builder.Property(p => p.ExternalCheckoutId).HasMaxLength(200);
        builder.Property(p => p.ExternalPaymentReference).HasMaxLength(200);
        builder.Property(p => p.Description).HasMaxLength(500);
        builder.Property(p => p.RequestedAddonKeysJson).HasMaxLength(2000);

        builder.HasOne(p => p.ClientSubscription)
            .WithMany(c => c.Payments)
            .HasForeignKey(p => p.ClientSubscriptionId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}
