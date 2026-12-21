using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using RestRunPlatform.Application.Common.Interfaces;
using RestRunPlatform.Application.Common.Models;
using RestRunPlatform.Domain.Enums;

namespace RestRunPlatform.Web.Endpoints;

public sealed record PublicPlanDto(
    int Id,
    string Name,
    string Slug,
    string Description,
    decimal MonthlyPrice,
    decimal AnnualPrice,
    decimal DomainHostingSetupFee,
    string Currency,
    IReadOnlyList<string> IncludedFeatures,
    int DefaultMaxBranches,
    decimal ExtraBranchMonthlyPrice,
    int GracePeriodDays,
    bool IsFeatured);

public sealed record PublicAddonDto(
    int Id,
    string FeatureKey,
    string Name,
    string Category,
    string Description,
    decimal MonthlyPrice,
    decimal AnnualPrice,
    decimal OneTimeSetupFee,
    string Currency);

public sealed record PublicCatalogResponse(
    IReadOnlyList<PublicPlanDto> Plans,
    IReadOnlyList<PublicAddonDto> Addons,
    bool YocoEnabled,
    bool PayFastEnabled,
    bool DemoCheckoutEnabled);

public sealed record QuoteRequest(
    string PlanSlug,
    string BillingCycle,
    IReadOnlyList<string> AddonKeys,
    int ExtraBranches);

public class PublicCatalog : IEndpointGroup
{
    public static string RoutePrefix => "/api/public";

    public static void Map(RouteGroupBuilder groupBuilder)
    {
        groupBuilder.MapGet("/catalog", GetCatalog).AllowAnonymous();
        groupBuilder.MapPost("/quote", CalculateQuote).AllowAnonymous();
    }

    public static async Task<Ok<PublicCatalogResponse>> GetCatalog(
        IApplicationDbContext context,
        IPlatformPaymentGateway paymentGateway,
        CancellationToken cancellationToken)
    {
        var plans = await context.SubscriptionPlans
            .AsNoTracking()
            .Where(p => p.IsActive)
            .OrderBy(p => p.DisplayOrder)
            .ToListAsync(cancellationToken);

        var addons = await context.SubscriptionAddons
            .AsNoTracking()
            .Where(a => a.IsActive)
            .OrderBy(a => a.DisplayOrder)
            .ToListAsync(cancellationToken);

        return TypedResults.Ok(new PublicCatalogResponse(
            Plans: plans.Select(p => new PublicPlanDto(
                p.Id, p.Name, p.Slug, p.Description, p.MonthlyPrice, p.AnnualPrice, p.DomainHostingSetupFee, p.Currency,
                p.GetIncludedFeatures(), p.DefaultMaxBranches, p.ExtraBranchMonthlyPrice,
                p.GracePeriodDays, p.IsFeatured)).ToList(),
            Addons: addons.Select(a => new PublicAddonDto(
                a.Id, a.FeatureKey, a.Name, a.Category, a.Description,
                a.MonthlyPrice, a.AnnualPrice, a.OneTimeSetupFee, a.Currency)).ToList(),
            YocoEnabled: paymentGateway.IsYocoConfigured || paymentGateway.AllowDemoCheckout,
            PayFastEnabled: paymentGateway.IsPayFastConfigured || paymentGateway.AllowDemoCheckout,
            DemoCheckoutEnabled: paymentGateway.AllowDemoCheckout));
    }

    public static async Task<Results<Ok<SubscriptionQuoteResult>, BadRequest<string>>> CalculateQuote(
        IApplicationDbContext context,
        QuoteRequest request,
        CancellationToken cancellationToken)
    {
        var plan = await context.SubscriptionPlans
            .AsNoTracking()
            .FirstOrDefaultAsync(p => p.Slug == request.PlanSlug && p.IsActive, cancellationToken);

        if (plan is null)
        {
            return TypedResults.BadRequest("Selected plan was not found.");
        }

        var cycle = Enum.TryParse<BillingCycle>(request.BillingCycle, true, out var parsed)
            ? parsed
            : BillingCycle.Monthly;

        var keys = request.AddonKeys ?? [];
        var addons = keys.Count == 0
            ? []
            : await context.SubscriptionAddons
                .AsNoTracking()
                .Where(a => a.IsActive && keys.Contains(a.FeatureKey))
                .ToListAsync(cancellationToken);

        var quote = SubscriptionPricingCalculator.Calculate(plan, addons, cycle, request.ExtraBranches);
        return TypedResults.Ok(quote);
    }
}
