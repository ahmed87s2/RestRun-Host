using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using RestRunPlatform.Application.Common.Interfaces;
using RestRunPlatform.Application.Common.Models;
using RestRunPlatform.Domain.Constants;
using RestRunPlatform.Domain.Entities;
using RestRunPlatform.Domain.Enums;

namespace RestRunPlatform.Infrastructure.Services;

public sealed class SubscriptionActivationService(
    IApplicationDbContext context,
    IOptions<LicenseSigningOptions> signingOptions,
    TimeProvider timeProvider) : ISubscriptionActivationService
{
    public SignedLicensePayload BuildLicensePayload(ClientSubscription subscription, DateTime nowUtc)
    {
        var baseUrl = signingOptions.Value.PublicBaseUrl.TrimEnd('/');
        var statusString = ComputeEffectiveStatus(subscription, nowUtc);

        return new SignedLicensePayload
        {
            TenantKey = subscription.TenantKey,
            Domain = subscription.Domain,
            Status = statusString,
            Plan = subscription.Plan?.Name ?? "Starter",
            BillingCycle = subscription.BillingCycle.ToString(),
            StartDateUtc = subscription.StartDateUtc,
            EndDateUtc = subscription.EndDateUtc,
            GracePeriodDays = subscription.GracePeriodDays,
            WarningDays = subscription.WarningDays,
            Amount = subscription.AgreedAmount,
            Currency = subscription.Currency,
            Features = subscription.GetEffectiveFeatures().ToList(),
            Limits = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase)
            {
                [SubscriptionFeatures.LimitMaxBranches] = Math.Max(1, subscription.MaxBranches)
            },
            RenewalUrl = $"{baseUrl}/renew/{Uri.EscapeDataString(subscription.TenantKey)}",
            ManageAddonsUrl = $"{baseUrl}/manage/{Uri.EscapeDataString(subscription.TenantKey)}",
            IssuedAtUtc = nowUtc
        };
    }

    public async Task<ClientSubscription?> MarkPaymentPaidAsync(
        int paymentId,
        string? externalReference,
        CancellationToken cancellationToken)
    {
        var payment = await context.SubscriptionPayments
            .Include(p => p.ClientSubscription)
            .ThenInclude(c => c.Plan)
            .FirstOrDefaultAsync(p => p.Id == paymentId, cancellationToken);

        if (payment is null)
        {
            return null;
        }

        // Idempotent: if already marked Paid, return the current subscription without extending twice.
        if (payment.Status == PaymentStatus.Paid)
        {
            return payment.ClientSubscription;
        }

        var nowUtc = timeProvider.GetUtcNow().UtcDateTime;
        payment.Status = PaymentStatus.Paid;
        payment.PaidAtUtc = nowUtc;
        if (!string.IsNullOrWhiteSpace(externalReference))
        {
            payment.ExternalPaymentReference = externalReference;
        }

        var sub = payment.ClientSubscription;
        var cycle = payment.RequestedBillingCycle ?? sub.BillingCycle;

        switch (payment.Type)
        {
            case PaymentType.Initial:
                sub.BillingCycle = cycle;
                sub.StartDateUtc = nowUtc;
                sub.EndDateUtc = AddCycleDuration(nowUtc, cycle);
                sub.Status = SubscriptionStatus.Active;
                sub.ManualSuspendReason = null;
                break;

            case PaymentType.Renewal:
                sub.BillingCycle = cycle;
                var anchor = sub.EndDateUtc > nowUtc ? sub.EndDateUtc : nowUtc;
                sub.EndDateUtc = AddCycleDuration(anchor, cycle);
                sub.Status = SubscriptionStatus.Active;
                sub.ManualSuspendReason = null;
                break;

            case PaymentType.AddonUpgrade:
                var mergedAddons = sub.GetActiveAddonKeys()
                    .Concat(payment.GetRequestedAddonKeys())
                    .Distinct(StringComparer.OrdinalIgnoreCase)
                    .ToList();
                sub.SetActiveAddonKeys(mergedAddons);
                if (payment.RequestedExtraBranches is > 0)
                {
                    sub.MaxBranches += payment.RequestedExtraBranches.Value;
                }
                if (sub.Status == SubscriptionStatus.PendingPayment)
                {
                    sub.Status = SubscriptionStatus.Active;
                }
                break;
        }

        await context.SaveChangesAsync(cancellationToken);
        return sub;
    }

    private static DateTime AddCycleDuration(DateTime fromUtc, BillingCycle cycle) =>
        cycle == BillingCycle.Annual ? fromUtc.AddYears(1) : fromUtc.AddMonths(1);

    private static string ComputeEffectiveStatus(ClientSubscription sub, DateTime nowUtc)
    {
        if (sub.Status is SubscriptionStatus.Suspended or SubscriptionStatus.Cancelled or SubscriptionStatus.PendingPayment)
        {
            return "Suspended";
        }

        if (nowUtc <= sub.EndDateUtc)
        {
            return "Active";
        }

        var graceEnds = sub.EndDateUtc.AddDays(Math.Max(0, sub.GracePeriodDays));
        return nowUtc <= graceEnds ? "GracePeriod" : "Expired";
    }
}
