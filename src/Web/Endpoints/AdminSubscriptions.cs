using System.Text.Json;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using RestRunPlatform.Application.Common.Interfaces;
using RestRunPlatform.Application.Common.Models;
using RestRunPlatform.Domain.Constants;
using RestRunPlatform.Domain.Entities;
using RestRunPlatform.Domain.Enums;

namespace RestRunPlatform.Web.Endpoints;

public sealed record AdminSubscriptionDto(
    int Id,
    string TenantKey,
    string RestaurantName,
    string OwnerName,
    string OwnerEmail,
    string OwnerPhone,
    string Domain,
    int PlanId,
    string PlanName,
    string BillingCycle,
    DateTime StartDateUtc,
    DateTime EndDateUtc,
    int GracePeriodDays,
    decimal AgreedAmount,
    string Currency,
    int MaxBranches,
    IReadOnlyList<string> ActiveAddonKeys,
    IReadOnlyList<string> EffectiveFeatures,
    string Status,
    string? ManualSuspendReason,
    string? LogoPath,
    string? FaviconPath,
    string? PrimaryColor,
    string? AccentColor,
    string? Notes);

public sealed record AdminUpsertSubscriptionRequest(
    string TenantKey,
    string RestaurantName,
    string OwnerName,
    string OwnerEmail,
    string OwnerPhone,
    string Domain,
    int PlanId,
    string BillingCycle,
    DateTime StartDateUtc,
    DateTime EndDateUtc,
    int GracePeriodDays,
    decimal AgreedAmount,
    string Currency,
    int MaxBranches,
    IReadOnlyList<string> ActiveAddonKeys,
    string Status,
    string? ManualSuspendReason,
    string? Notes);

public sealed record ProvisioningSnippetResponse(
    string TenantKey,
    string SignedLicenseToken,
    string PublicKeyPem,
    string AppSettingsJson);

public sealed record UpdatePaymentGatewayModesRequest(
    string? YocoMode,
    string? PayFastMode);

public class AdminSubscriptions : IEndpointGroup
{
    public static string RoutePrefix => "/api/admin/subscriptions";

    public static void Map(RouteGroupBuilder groupBuilder)
    {
        groupBuilder.RequireAuthorization();

        groupBuilder.MapGet("/", GetAll).RequireAuthorization(Permissions.SubscriptionsView);
        groupBuilder.MapPost("/", Create).RequireAuthorization(Permissions.SubscriptionsCreate);
        groupBuilder.MapPut("/{id:int}", Update).RequireAuthorization(Permissions.SubscriptionsEdit);
        groupBuilder.MapGet("/{id:int}/provisioning", GetProvisioningSnippet).RequireAuthorization(Permissions.SubscriptionsView);
        groupBuilder.MapGet("/payment-gateways", GetPaymentGateways)
            .RequireAuthorization($"{Permissions.SettingsView}|{Permissions.SettingsPaymentGateways}");
        groupBuilder.MapPut("/payment-gateways", UpdatePaymentGateways)
            .RequireAuthorization(Permissions.SettingsPaymentGateways);
    }

    public static async Task<Ok<List<AdminSubscriptionDto>>> GetAll(
        IApplicationDbContext context,
        CancellationToken cancellationToken)
    {
        var items = await context.ClientSubscriptions
            .AsNoTracking()
            .Include(c => c.Plan)
            .OrderByDescending(c => c.Created)
            .ToListAsync(cancellationToken);

        return TypedResults.Ok(items.Select(ToDto).ToList());
    }

    public static async Task<Results<Created<AdminSubscriptionDto>, BadRequest<string>>> Create(
        IApplicationDbContext context,
        AdminUpsertSubscriptionRequest request,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(request.TenantKey) || string.IsNullOrWhiteSpace(request.RestaurantName))
        {
            return TypedResults.BadRequest("TenantKey and RestaurantName are required.");
        }

        var normalizedKey = request.TenantKey.Trim().ToLowerInvariant();
        if (await context.ClientSubscriptions.AnyAsync(c => c.TenantKey == normalizedKey, cancellationToken))
        {
            return TypedResults.BadRequest($"TenantKey '{normalizedKey}' already exists.");
        }

        var plan = await context.SubscriptionPlans.FirstOrDefaultAsync(p => p.Id == request.PlanId, cancellationToken);
        if (plan is null)
        {
            return TypedResults.BadRequest("Plan not found.");
        }

        var sub = new ClientSubscription
        {
            TenantKey = normalizedKey,
            RestaurantName = request.RestaurantName.Trim(),
            OwnerName = request.OwnerName?.Trim() ?? string.Empty,
            OwnerEmail = request.OwnerEmail?.Trim() ?? string.Empty,
            OwnerPhone = request.OwnerPhone?.Trim() ?? string.Empty,
            Domain = request.Domain?.Trim() ?? string.Empty,
            PlanId = plan.Id,
            Plan = plan,
            BillingCycle = Enum.TryParse<BillingCycle>(request.BillingCycle, true, out var c) ? c : BillingCycle.Annual,
            StartDateUtc = DateTime.SpecifyKind(request.StartDateUtc, DateTimeKind.Utc),
            EndDateUtc = DateTime.SpecifyKind(request.EndDateUtc, DateTimeKind.Utc),
            GracePeriodDays = Math.Max(0, request.GracePeriodDays),
            AgreedAmount = request.AgreedAmount,
            Currency = string.IsNullOrWhiteSpace(request.Currency) ? "ZAR" : request.Currency.Trim().ToUpperInvariant(),
            MaxBranches = Math.Max(1, request.MaxBranches),
            Status = Enum.TryParse<SubscriptionStatus>(request.Status, true, out var s) ? s : SubscriptionStatus.Active,
            ManualSuspendReason = request.ManualSuspendReason,
            Notes = request.Notes
        };
        sub.SetActiveAddonKeys(request.ActiveAddonKeys ?? []);

        context.ClientSubscriptions.Add(sub);
        await context.SaveChangesAsync(cancellationToken);

        return TypedResults.Created($"/api/admin/subscriptions/{sub.Id}", ToDto(sub));
    }

    public static async Task<Results<Ok<AdminSubscriptionDto>, NotFound<string>, BadRequest<string>>> Update(
        IApplicationDbContext context,
        int id,
        AdminUpsertSubscriptionRequest request,
        CancellationToken cancellationToken)
    {
        var sub = await context.ClientSubscriptions
            .Include(c => c.Plan)
            .FirstOrDefaultAsync(c => c.Id == id, cancellationToken);

        if (sub is null)
        {
            return TypedResults.NotFound("Subscription not found.");
        }

        var plan = await context.SubscriptionPlans.FirstOrDefaultAsync(p => p.Id == request.PlanId, cancellationToken);
        if (plan is null)
        {
            return TypedResults.BadRequest("Plan not found.");
        }

        sub.RestaurantName = request.RestaurantName.Trim();
        sub.OwnerName = request.OwnerName?.Trim() ?? string.Empty;
        sub.OwnerEmail = request.OwnerEmail?.Trim() ?? string.Empty;
        sub.OwnerPhone = request.OwnerPhone?.Trim() ?? string.Empty;
        sub.Domain = request.Domain?.Trim() ?? string.Empty;
        sub.PlanId = plan.Id;
        sub.Plan = plan;
        sub.BillingCycle = Enum.TryParse<BillingCycle>(request.BillingCycle, true, out var c) ? c : sub.BillingCycle;
        sub.StartDateUtc = DateTime.SpecifyKind(request.StartDateUtc, DateTimeKind.Utc);
        sub.EndDateUtc = DateTime.SpecifyKind(request.EndDateUtc, DateTimeKind.Utc);
        sub.GracePeriodDays = Math.Max(0, request.GracePeriodDays);
        sub.AgreedAmount = request.AgreedAmount;
        sub.Currency = string.IsNullOrWhiteSpace(request.Currency) ? "ZAR" : request.Currency.Trim().ToUpperInvariant();
        sub.MaxBranches = Math.Max(1, request.MaxBranches);
        sub.Status = Enum.TryParse<SubscriptionStatus>(request.Status, true, out var s) ? s : sub.Status;
        sub.ManualSuspendReason = request.ManualSuspendReason;
        sub.Notes = request.Notes;
        sub.SetActiveAddonKeys(request.ActiveAddonKeys ?? []);

        await context.SaveChangesAsync(cancellationToken);
        return TypedResults.Ok(ToDto(sub));
    }

    public static async Task<Results<Ok<ProvisioningSnippetResponse>, NotFound<string>>> GetProvisioningSnippet(
        IApplicationDbContext context,
        ILicenseSigningService signingService,
        ISubscriptionActivationService activationService,
        IOptions<LicenseSigningOptions> signingOptions,
        TimeProvider timeProvider,
        int id,
        CancellationToken cancellationToken)
    {
        var sub = await context.ClientSubscriptions
            .AsNoTracking()
            .Include(c => c.Plan)
            .FirstOrDefaultAsync(c => c.Id == id, cancellationToken);

        if (sub is null)
        {
            return TypedResults.NotFound("Subscription not found.");
        }

        var payload = activationService.BuildLicensePayload(sub, timeProvider.GetUtcNow().UtcDateTime);
        var token = signingService.SignPayload(payload);
        var publicKey = signingService.GetPublicKeyPem();

        var snippetObj = new
        {
            Subscription = new
            {
                Enabled = true,
                EnforceFeatures = true,
                TenantKey = sub.TenantKey,
                LicenseServerUrl = signingOptions.Value.PublicBaseUrl.TrimEnd('/'),
                PublicKeyPem = publicKey,
                SignedLicenseToken = token,
                SyncCacheMinutes = 60,
                SupportContact = "billing@restrun.com"
            }
        };

        var json = JsonSerializer.Serialize(snippetObj, new JsonSerializerOptions { WriteIndented = true });
        return TypedResults.Ok(new ProvisioningSnippetResponse(sub.TenantKey, token, publicKey, json));
    }

    public static Ok<PaymentGatewaysStatusDto> GetPaymentGateways(IPlatformPaymentGateway paymentGateway) =>
        TypedResults.Ok(paymentGateway.GetGatewaysStatus());

    public static Results<Ok<PaymentGatewaysStatusDto>, BadRequest<string>> UpdatePaymentGateways(
        UpdatePaymentGatewayModesRequest request,
        IPaymentGatewayModeStore modeStore,
        IPlatformPaymentGateway paymentGateway)
    {
        if (!string.IsNullOrWhiteSpace(request.YocoMode) && !PaymentGatewayModes.IsValid(request.YocoMode))
        {
            return TypedResults.BadRequest("YocoMode must be 'Test' or 'Live'.");
        }

        if (!string.IsNullOrWhiteSpace(request.PayFastMode) && !PaymentGatewayModes.IsValid(request.PayFastMode))
        {
            return TypedResults.BadRequest("PayFastMode must be 'Test' or 'Live'.");
        }

        modeStore.SetModes(request.YocoMode, request.PayFastMode);
        return TypedResults.Ok(paymentGateway.GetGatewaysStatus());
    }

    private static AdminSubscriptionDto ToDto(ClientSubscription c) =>
        new(
            c.Id, c.TenantKey, c.RestaurantName, c.OwnerName, c.OwnerEmail, c.OwnerPhone,
            c.Domain, c.PlanId, c.Plan?.Name ?? string.Empty, c.BillingCycle.ToString(),
            c.StartDateUtc, c.EndDateUtc, c.GracePeriodDays, c.AgreedAmount, c.Currency,
            c.MaxBranches, c.GetActiveAddonKeys(), c.GetEffectiveFeatures(),
            c.Status.ToString(), c.ManualSuspendReason, c.LogoPath, c.FaviconPath,
            c.PrimaryColor, c.AccentColor, c.Notes);
}
