using System.Text.Json;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using RestRunPlatform.Application.Common.Interfaces;
using RestRunPlatform.Application.Common.Models;
using RestRunPlatform.Domain.Entities;
using RestRunPlatform.Domain.Enums;

namespace RestRunPlatform.Web.Endpoints;

public sealed record TenantPortalSummaryDto(
    string TenantKey,
    string RestaurantName,
    string Domain,
    string PlanName,
    string PlanSlug,
    string BillingCycle,
    string Status,
    DateTime StartDateUtc,
    DateTime EndDateUtc,
    int GracePeriodDays,
    decimal AgreedAmount,
    string Currency,
    int MaxBranches,
    decimal ExtraBranchMonthlyPrice,
    IReadOnlyList<string> EffectiveFeatures,
    IReadOnlyList<string> ActiveAddonKeys);

public sealed record RenewTenantRequest(string BillingCycle, string PaymentProvider);

public sealed record UpgradeAddonsRequest(
    IReadOnlyList<string> NewAddonKeys,
    int AdditionalBranches,
    string PaymentProvider);

public sealed record TenantCheckoutResponse(
    int PaymentId,
    decimal AmountDue,
    string Currency,
    HostedCheckoutResult Checkout);

public class Licenses : IEndpointGroup
{
    public static string RoutePrefix => "/api/licenses";

    public static void Map(RouteGroupBuilder groupBuilder)
    {
        // Signed license status endpoint polled by RestRun POS instances
        groupBuilder.MapGet("/{tenantKey}/status", GetSignedLicenseStatus).AllowAnonymous();
        groupBuilder.MapGet("/public-key", GetPublicKey).AllowAnonymous();

        // Self-serve renewal & add-on upgrade portal endpoints
        groupBuilder.MapGet("/tenants/{tenantKey}/summary", GetTenantSummary).AllowAnonymous();
        groupBuilder.MapPost("/tenants/{tenantKey}/renew", CreateRenewalCheckout).AllowAnonymous();
        groupBuilder.MapPost("/tenants/{tenantKey}/addons", CreateAddonUpgradeCheckout).AllowAnonymous();
    }

    public static async Task<Results<Ok<LicenseStatusResponse>, NotFound<string>>> GetSignedLicenseStatus(
        IApplicationDbContext context,
        ILicenseSigningService signingService,
        ISubscriptionActivationService activationService,
        TimeProvider timeProvider,
        string tenantKey,
        CancellationToken cancellationToken)
    {
        var subscription = await context.ClientSubscriptions
            .AsNoTracking()
            .Include(c => c.Plan)
            .FirstOrDefaultAsync(c => c.TenantKey == tenantKey, cancellationToken);

        if (subscription is null)
        {
            return TypedResults.NotFound($"Unknown tenant '{tenantKey}'.");
        }

        var payload = activationService.BuildLicensePayload(subscription, timeProvider.GetUtcNow().UtcDateTime);
        var token = signingService.SignPayload(payload);
        return TypedResults.Ok(new LicenseStatusResponse(token, payload));
    }

    public static Ok<object> GetPublicKey(ILicenseSigningService signingService) =>
        TypedResults.Ok<object>(new { publicKeyPem = signingService.GetPublicKeyPem() });

    public static async Task<Results<Ok<TenantPortalSummaryDto>, NotFound<string>>> GetTenantSummary(
        IApplicationDbContext context,
        string tenantKey,
        CancellationToken cancellationToken)
    {
        var sub = await context.ClientSubscriptions
            .AsNoTracking()
            .Include(c => c.Plan)
            .FirstOrDefaultAsync(c => c.TenantKey == tenantKey, cancellationToken);

        if (sub is null)
        {
            return TypedResults.NotFound($"Subscription '{tenantKey}' not found.");
        }

        return TypedResults.Ok(new TenantPortalSummaryDto(
            sub.TenantKey,
            sub.RestaurantName,
            sub.Domain,
            sub.Plan.Name,
            sub.Plan.Slug,
            sub.BillingCycle.ToString(),
            sub.Status.ToString(),
            sub.StartDateUtc,
            sub.EndDateUtc,
            sub.GracePeriodDays,
            sub.AgreedAmount,
            sub.Currency,
            sub.MaxBranches,
            sub.Plan.ExtraBranchMonthlyPrice,
            sub.GetEffectiveFeatures(),
            sub.GetActiveAddonKeys()));
    }

    public static async Task<Results<Ok<TenantCheckoutResponse>, NotFound<string>>> CreateRenewalCheckout(
        IApplicationDbContext context,
        IPlatformPaymentGateway gateway,
        IOptions<PlatformBillingOptions> billingOptions,
        string tenantKey,
        RenewTenantRequest request,
        CancellationToken cancellationToken)
    {
        var sub = await context.ClientSubscriptions
            .Include(c => c.Plan)
            .FirstOrDefaultAsync(c => c.TenantKey == tenantKey, cancellationToken);

        if (sub is null)
        {
            return TypedResults.NotFound($"Subscription '{tenantKey}' not found.");
        }

        var cycle = Enum.TryParse<BillingCycle>(request.BillingCycle, true, out var parsedCycle)
            ? parsedCycle
            : sub.BillingCycle;

        var provider = Enum.TryParse<PaymentProvider>(request.PaymentProvider, true, out var parsedProvider)
            ? parsedProvider
            : PaymentProvider.Yoco;

        var activeKeys = sub.GetActiveAddonKeys();
        var activeAddons = activeKeys.Count == 0
            ? []
            : await context.SubscriptionAddons
                .Where(a => activeKeys.Contains(a.FeatureKey))
                .ToListAsync(cancellationToken);

        var extraBranches = Math.Max(0, sub.MaxBranches - sub.Plan.DefaultMaxBranches);
        var quote = SubscriptionPricingCalculator.Calculate(sub.Plan, activeAddons, cycle, extraBranches);
        var amountDue = cycle == sub.BillingCycle && sub.AgreedAmount > 0 ? sub.AgreedAmount : quote.RecurringTotal;

        var payment = new SubscriptionPayment
        {
            ClientSubscriptionId = sub.Id,
            Provider = provider,
            Type = PaymentType.Renewal,
            Amount = amountDue,
            Currency = sub.Currency,
            Status = PaymentStatus.Pending,
            IdempotencyKey = $"renew-{tenantKey}-{Guid.NewGuid():N}",
            Description = $"RestRun Renewal ({cycle}) - {sub.RestaurantName}",
            RequestedBillingCycle = cycle
        };

        context.SubscriptionPayments.Add(payment);
        await context.SaveChangesAsync(cancellationToken);

        var publicBase = billingOptions.Value.PublicBaseUrl.TrimEnd('/');
        var returnUrl = $"{publicBase}/renew/{Uri.EscapeDataString(tenantKey)}?paymentId={payment.Id}&status=success";
        var cancelUrl = $"{publicBase}/renew/{Uri.EscapeDataString(tenantKey)}?paymentId={payment.Id}&status=cancelled";
        var notifyUrl = $"{publicBase}/api/public/payments/payfast-itn";

        var checkout = provider == PaymentProvider.PayFast
            ? gateway.BuildPayFastCheckout(payment, sub, returnUrl, cancelUrl, notifyUrl)
            : await gateway.CreateYocoCheckoutAsync(payment, returnUrl, cancelUrl, cancellationToken);

        payment.ExternalCheckoutId = checkout.ExternalCheckoutId;
        await context.SaveChangesAsync(cancellationToken);

        return TypedResults.Ok(new TenantCheckoutResponse(payment.Id, amountDue, sub.Currency, checkout));
    }

    public static async Task<Results<Ok<TenantCheckoutResponse>, BadRequest<string>, NotFound<string>>> CreateAddonUpgradeCheckout(
        IApplicationDbContext context,
        IPlatformPaymentGateway gateway,
        IOptions<PlatformBillingOptions> billingOptions,
        string tenantKey,
        UpgradeAddonsRequest request,
        CancellationToken cancellationToken)
    {
        var sub = await context.ClientSubscriptions
            .Include(c => c.Plan)
            .FirstOrDefaultAsync(c => c.TenantKey == tenantKey, cancellationToken);

        if (sub is null)
        {
            return TypedResults.NotFound($"Subscription '{tenantKey}' not found.");
        }

        var existingFeatures = new HashSet<string>(sub.GetEffectiveFeatures(), StringComparer.OrdinalIgnoreCase);
        var requestedKeys = (request.NewAddonKeys ?? [])
            .Where(k => !existingFeatures.Contains(k))
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList();

        var extraBranches = Math.Max(0, request.AdditionalBranches);
        if (requestedKeys.Count == 0 && extraBranches == 0)
        {
            return TypedResults.BadRequest("Select at least one new add-on or additional branch.");
        }

        var newAddons = requestedKeys.Count == 0
            ? []
            : await context.SubscriptionAddons
                .Where(a => a.IsActive && requestedKeys.Contains(a.FeatureKey))
                .ToListAsync(cancellationToken);

        var isAnnual = sub.BillingCycle == BillingCycle.Annual;
        var addonsTotal = newAddons.Sum(a => (isAnnual ? a.AnnualPrice : a.MonthlyPrice) + a.OneTimeSetupFee);
        var branchesTotal = extraBranches * (isAnnual ? sub.Plan.ExtraBranchMonthlyPrice * 10m : sub.Plan.ExtraBranchMonthlyPrice);
        var amountDue = addonsTotal + branchesTotal;

        var provider = Enum.TryParse<PaymentProvider>(request.PaymentProvider, true, out var parsedProvider)
            ? parsedProvider
            : PaymentProvider.Yoco;

        var payment = new SubscriptionPayment
        {
            ClientSubscriptionId = sub.Id,
            Provider = provider,
            Type = PaymentType.AddonUpgrade,
            Amount = amountDue,
            Currency = sub.Currency,
            Status = PaymentStatus.Pending,
            IdempotencyKey = $"addon-{tenantKey}-{Guid.NewGuid():N}",
            Description = $"RestRun Add-on Upgrade - {sub.RestaurantName}",
            RequestedAddonKeysJson = JsonSerializer.Serialize(newAddons.Select(a => a.FeatureKey).ToList()),
            RequestedExtraBranches = extraBranches
        };

        context.SubscriptionPayments.Add(payment);
        await context.SaveChangesAsync(cancellationToken);

        var publicBase = billingOptions.Value.PublicBaseUrl.TrimEnd('/');
        var returnUrl = $"{publicBase}/manage/{Uri.EscapeDataString(tenantKey)}?paymentId={payment.Id}&status=success";
        var cancelUrl = $"{publicBase}/manage/{Uri.EscapeDataString(tenantKey)}?paymentId={payment.Id}&status=cancelled";
        var notifyUrl = $"{publicBase}/api/public/payments/payfast-itn";

        var checkout = provider == PaymentProvider.PayFast
            ? gateway.BuildPayFastCheckout(payment, sub, returnUrl, cancelUrl, notifyUrl)
            : await gateway.CreateYocoCheckoutAsync(payment, returnUrl, cancelUrl, cancellationToken);

        payment.ExternalCheckoutId = checkout.ExternalCheckoutId;
        await context.SaveChangesAsync(cancellationToken);

        return TypedResults.Ok(new TenantCheckoutResponse(payment.Id, amountDue, sub.Currency, checkout));
    }
}
