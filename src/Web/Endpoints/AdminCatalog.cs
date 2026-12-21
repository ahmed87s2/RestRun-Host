using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using RestRunPlatform.Application.Common.Interfaces;
using RestRunPlatform.Domain.Constants;
using RestRunPlatform.Domain.Entities;

namespace RestRunPlatform.Web.Endpoints;

public sealed record AdminFeatureDescriptorDto(
    string Key,
    string Name,
    string Category,
    string Description);

public sealed record AdminPlanDto(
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
    bool IsFeatured,
    bool IsActive,
    int DisplayOrder,
    int SubscriptionCount);

public sealed record AdminAddonDto(
    int Id,
    string FeatureKey,
    string Name,
    string Category,
    string Description,
    decimal MonthlyPrice,
    decimal AnnualPrice,
    decimal OneTimeSetupFee,
    string Currency,
    bool IsActive,
    int DisplayOrder);

public sealed record AdminCatalogResponse(
    IReadOnlyList<AdminPlanDto> Plans,
    IReadOnlyList<AdminAddonDto> Addons,
    IReadOnlyList<AdminFeatureDescriptorDto> Features);

public sealed record AdminUpsertPlanRequest(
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
    bool IsFeatured,
    bool IsActive,
    int DisplayOrder);

public sealed record AdminUpsertAddonRequest(
    string FeatureKey,
    string Name,
    string Category,
    string Description,
    decimal MonthlyPrice,
    decimal AnnualPrice,
    decimal OneTimeSetupFee,
    string Currency,
    bool IsActive,
    int DisplayOrder);

public class AdminCatalog : IEndpointGroup
{
    public static string RoutePrefix => "/api/admin/catalog";

    private static readonly IReadOnlyList<AdminFeatureDescriptorDto> KnownFeatures =
    [
        new(SubscriptionFeatures.CorePos, "POS Terminal & Checkout", "Core", "Counter ordering, split payments, receipts & day sessions"),
        new(SubscriptionFeatures.CoreMenu, "Menu & Modifiers", "Core", "Categories, items, variants, combos & scheduled availability"),
        new(SubscriptionFeatures.CoreReports, "Sales Reports", "Core", "Executive dashboard, daily sales & item velocity"),
        new(SubscriptionFeatures.ModuleKds, "Kitchen Display (KDS) & Tables", "Operations", "Live Kanban kitchen tickets, prep timers, forecast & dine-in tables"),
        new(SubscriptionFeatures.ModuleQrOrdering, "Online Ordering, Customers & Map", "Operations", "QR & web ordering, customers directory, feedback, heatmap & TV boards"),
        new(SubscriptionFeatures.ModuleInventory, "Inventory & Purchasing", "Operations", "Stock tracking, stock counts, suppliers & purchase orders"),
        new(SubscriptionFeatures.ModuleAccounting, "Accounting, Financial Reports & Day Closure", "Operations", "Chart of accounts, journals, bank reconciliation, revenue P&L & day closure"),
        new(SubscriptionFeatures.ModuleDriverDeliveries, "In-House Driver Deliveries", "Operations", "Assign own drivers and track delivery fulfillment"),
        new(SubscriptionFeatures.PaymentYoco, "Yoco Online Payments", "Payments", "Accept online card payments into your business Yoco account"),
        new(SubscriptionFeatures.PaymentPayFast, "PayFast + Saved Cards", "Payments", "Instant EFT, cards & tokenized returning-customer checkout"),
        new(SubscriptionFeatures.IntegrationUberEats, "Uber Eats Integration", "Integrations", "Auto menu/stock sync & live orders straight to POS/KDS"),
        new(SubscriptionFeatures.IntegrationUberDirect, "Uber Direct Couriers", "Integrations", "On-demand courier dispatch for direct online orders"),
        new(SubscriptionFeatures.MobileAndroid, "Branded Android App & Notifications", "Mobile Apps", "Google Play ordering app + customer push notifications"),
        new(SubscriptionFeatures.MobileIos, "Branded iOS App & Notifications", "Mobile Apps", "Apple App Store ordering app + customer push notifications")
    ];

    public static void Map(RouteGroupBuilder groupBuilder)
    {
        groupBuilder.RequireAuthorization();

        groupBuilder.MapGet("/", GetCatalog)
            .RequireAuthorization($"{Permissions.SettingsView}|{Permissions.SettingsEdit}|{Permissions.SubscriptionsView}");

        groupBuilder.MapPost("/plans", CreatePlan).RequireAuthorization(Permissions.SettingsEdit);
        groupBuilder.MapPut("/plans/{id:int}", UpdatePlan).RequireAuthorization(Permissions.SettingsEdit);
        groupBuilder.MapDelete("/plans/{id:int}", DeletePlan).RequireAuthorization(Permissions.SettingsEdit);

        groupBuilder.MapPost("/addons", CreateAddon).RequireAuthorization(Permissions.SettingsEdit);
        groupBuilder.MapPut("/addons/{id:int}", UpdateAddon).RequireAuthorization(Permissions.SettingsEdit);
        groupBuilder.MapDelete("/addons/{id:int}", DeleteAddon).RequireAuthorization(Permissions.SettingsEdit);
    }

    public static async Task<Ok<AdminCatalogResponse>> GetCatalog(
        IApplicationDbContext context,
        CancellationToken cancellationToken)
    {
        var plans = await context.SubscriptionPlans
            .AsNoTracking()
            .OrderBy(p => p.DisplayOrder)
            .ThenBy(p => p.Id)
            .ToListAsync(cancellationToken);

        var subCounts = await context.ClientSubscriptions
            .AsNoTracking()
            .GroupBy(s => s.PlanId)
            .Select(g => new { PlanId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.PlanId, x => x.Count, cancellationToken);

        var addons = await context.SubscriptionAddons
            .AsNoTracking()
            .OrderBy(a => a.DisplayOrder)
            .ThenBy(a => a.Id)
            .ToListAsync(cancellationToken);

        return TypedResults.Ok(new AdminCatalogResponse(
            Plans: plans.Select(p => ToPlanDto(p, subCounts.GetValueOrDefault(p.Id))).ToList(),
            Addons: addons.Select(ToAddonDto).ToList(),
            Features: KnownFeatures));
    }

    public static async Task<Results<Created<AdminPlanDto>, BadRequest<string>>> CreatePlan(
        IApplicationDbContext context,
        AdminUpsertPlanRequest request,
        CancellationToken cancellationToken)
    {
        var validationError = ValidatePlan(request);
        if (validationError is not null)
        {
            return TypedResults.BadRequest(validationError);
        }

        var slug = NormalizeSlug(request.Slug);
        var exists = await context.SubscriptionPlans
            .AnyAsync(p => p.Slug.ToLower() == slug, cancellationToken);
        if (exists)
        {
            return TypedResults.BadRequest($"A plan with slug '{slug}' already exists.");
        }

        var plan = new SubscriptionPlan
        {
            Name = request.Name.Trim(),
            Slug = slug,
            Description = request.Description?.Trim() ?? string.Empty,
            MonthlyPrice = request.MonthlyPrice,
            AnnualPrice = request.AnnualPrice,
            DomainHostingSetupFee = request.DomainHostingSetupFee,
            Currency = string.IsNullOrWhiteSpace(request.Currency) ? "ZAR" : request.Currency.Trim().ToUpperInvariant(),
            DefaultMaxBranches = Math.Max(1, request.DefaultMaxBranches),
            ExtraBranchMonthlyPrice = request.ExtraBranchMonthlyPrice,
            GracePeriodDays = Math.Max(0, request.GracePeriodDays),
            IsFeatured = request.IsFeatured,
            IsActive = request.IsActive,
            DisplayOrder = request.DisplayOrder
        };
        plan.SetIncludedFeatures(NormalizeKeys(request.IncludedFeatures));

        context.SubscriptionPlans.Add(plan);
        await context.SaveChangesAsync(cancellationToken);

        return TypedResults.Created($"/api/admin/catalog/plans/{plan.Id}", ToPlanDto(plan, 0));
    }

    public static async Task<Results<Ok<AdminPlanDto>, NotFound, BadRequest<string>>> UpdatePlan(
        int id,
        IApplicationDbContext context,
        AdminUpsertPlanRequest request,
        CancellationToken cancellationToken)
    {
        var plan = await context.SubscriptionPlans.FirstOrDefaultAsync(p => p.Id == id, cancellationToken);
        if (plan is null)
        {
            return TypedResults.NotFound();
        }

        var validationError = ValidatePlan(request);
        if (validationError is not null)
        {
            return TypedResults.BadRequest(validationError);
        }

        var slug = NormalizeSlug(request.Slug);
        var duplicateSlug = await context.SubscriptionPlans
            .AnyAsync(p => p.Id != id && p.Slug.ToLower() == slug, cancellationToken);
        if (duplicateSlug)
        {
            return TypedResults.BadRequest($"Another plan already uses slug '{slug}'.");
        }

        plan.Name = request.Name.Trim();
        plan.Slug = slug;
        plan.Description = request.Description?.Trim() ?? string.Empty;
        plan.MonthlyPrice = request.MonthlyPrice;
        plan.AnnualPrice = request.AnnualPrice;
        plan.DomainHostingSetupFee = request.DomainHostingSetupFee;
        plan.Currency = string.IsNullOrWhiteSpace(request.Currency) ? "ZAR" : request.Currency.Trim().ToUpperInvariant();
        plan.DefaultMaxBranches = Math.Max(1, request.DefaultMaxBranches);
        plan.ExtraBranchMonthlyPrice = request.ExtraBranchMonthlyPrice;
        plan.GracePeriodDays = Math.Max(0, request.GracePeriodDays);
        plan.IsFeatured = request.IsFeatured;
        plan.IsActive = request.IsActive;
        plan.DisplayOrder = request.DisplayOrder;
        plan.SetIncludedFeatures(NormalizeKeys(request.IncludedFeatures));

        await context.SaveChangesAsync(cancellationToken);

        var count = await context.ClientSubscriptions.CountAsync(s => s.PlanId == plan.Id, cancellationToken);
        return TypedResults.Ok(ToPlanDto(plan, count));
    }

    public static async Task<Results<NoContent, NotFound, BadRequest<string>>> DeletePlan(
        int id,
        IApplicationDbContext context,
        CancellationToken cancellationToken)
    {
        var plan = await context.SubscriptionPlans.FirstOrDefaultAsync(p => p.Id == id, cancellationToken);
        if (plan is null)
        {
            return TypedResults.NotFound();
        }

        var inUse = await context.ClientSubscriptions.AnyAsync(s => s.PlanId == id, cancellationToken);
        if (inUse)
        {
            return TypedResults.BadRequest("This plan is assigned to existing subscriptions. Deactivate it instead of deleting.");
        }

        context.SubscriptionPlans.Remove(plan);
        await context.SaveChangesAsync(cancellationToken);
        return TypedResults.NoContent();
    }

    public static async Task<Results<Created<AdminAddonDto>, BadRequest<string>>> CreateAddon(
        IApplicationDbContext context,
        AdminUpsertAddonRequest request,
        CancellationToken cancellationToken)
    {
        var validationError = ValidateAddon(request);
        if (validationError is not null)
        {
            return TypedResults.BadRequest(validationError);
        }

        var featureKey = request.FeatureKey.Trim().ToLowerInvariant();
        var exists = await context.SubscriptionAddons
            .AnyAsync(a => a.FeatureKey.ToLower() == featureKey, cancellationToken);
        if (exists)
        {
            return TypedResults.BadRequest($"An add-on with feature key '{featureKey}' already exists.");
        }

        var addon = new SubscriptionAddon
        {
            FeatureKey = featureKey,
            Name = request.Name.Trim(),
            Category = string.IsNullOrWhiteSpace(request.Category) ? "Operations" : request.Category.Trim(),
            Description = request.Description?.Trim() ?? string.Empty,
            MonthlyPrice = request.MonthlyPrice,
            AnnualPrice = request.AnnualPrice,
            OneTimeSetupFee = request.OneTimeSetupFee,
            Currency = string.IsNullOrWhiteSpace(request.Currency) ? "ZAR" : request.Currency.Trim().ToUpperInvariant(),
            IsActive = request.IsActive,
            DisplayOrder = request.DisplayOrder
        };

        context.SubscriptionAddons.Add(addon);
        await context.SaveChangesAsync(cancellationToken);

        return TypedResults.Created($"/api/admin/catalog/addons/{addon.Id}", ToAddonDto(addon));
    }

    public static async Task<Results<Ok<AdminAddonDto>, NotFound, BadRequest<string>>> UpdateAddon(
        int id,
        IApplicationDbContext context,
        AdminUpsertAddonRequest request,
        CancellationToken cancellationToken)
    {
        var addon = await context.SubscriptionAddons.FirstOrDefaultAsync(a => a.Id == id, cancellationToken);
        if (addon is null)
        {
            return TypedResults.NotFound();
        }

        var validationError = ValidateAddon(request);
        if (validationError is not null)
        {
            return TypedResults.BadRequest(validationError);
        }

        var featureKey = request.FeatureKey.Trim().ToLowerInvariant();
        var duplicateKey = await context.SubscriptionAddons
            .AnyAsync(a => a.Id != id && a.FeatureKey.ToLower() == featureKey, cancellationToken);
        if (duplicateKey)
        {
            return TypedResults.BadRequest($"Another add-on already uses feature key '{featureKey}'.");
        }

        addon.FeatureKey = featureKey;
        addon.Name = request.Name.Trim();
        addon.Category = string.IsNullOrWhiteSpace(request.Category) ? "Operations" : request.Category.Trim();
        addon.Description = request.Description?.Trim() ?? string.Empty;
        addon.MonthlyPrice = request.MonthlyPrice;
        addon.AnnualPrice = request.AnnualPrice;
        addon.OneTimeSetupFee = request.OneTimeSetupFee;
        addon.Currency = string.IsNullOrWhiteSpace(request.Currency) ? "ZAR" : request.Currency.Trim().ToUpperInvariant();
        addon.IsActive = request.IsActive;
        addon.DisplayOrder = request.DisplayOrder;

        await context.SaveChangesAsync(cancellationToken);
        return TypedResults.Ok(ToAddonDto(addon));
    }

    public static async Task<Results<NoContent, NotFound>> DeleteAddon(
        int id,
        IApplicationDbContext context,
        CancellationToken cancellationToken)
    {
        var addon = await context.SubscriptionAddons.FirstOrDefaultAsync(a => a.Id == id, cancellationToken);
        if (addon is null)
        {
            return TypedResults.NotFound();
        }

        context.SubscriptionAddons.Remove(addon);
        await context.SaveChangesAsync(cancellationToken);
        return TypedResults.NoContent();
    }

    private static string? ValidatePlan(AdminUpsertPlanRequest r)
    {
        if (string.IsNullOrWhiteSpace(r.Name)) return "Plan name is required.";
        if (string.IsNullOrWhiteSpace(r.Slug)) return "Plan slug is required.";
        if (r.MonthlyPrice < 0 || r.AnnualPrice < 0 || r.DomainHostingSetupFee < 0 || r.ExtraBranchMonthlyPrice < 0)
            return "Prices and setup fees cannot be negative.";
        if (r.DefaultMaxBranches < 1) return "Included branches must be at least 1.";
        if (r.GracePeriodDays < 0) return "Grace period days cannot be negative.";
        return null;
    }

    private static string? ValidateAddon(AdminUpsertAddonRequest r)
    {
        if (string.IsNullOrWhiteSpace(r.Name)) return "Add-on name is required.";
        if (string.IsNullOrWhiteSpace(r.FeatureKey)) return "Feature key is required.";
        if (r.MonthlyPrice < 0 || r.AnnualPrice < 0 || r.OneTimeSetupFee < 0)
            return "Prices and setup fees cannot be negative.";
        return null;
    }

    private static string NormalizeSlug(string slug) =>
        slug.Trim().ToLowerInvariant().Replace(' ', '-');

    private static IEnumerable<string> NormalizeKeys(IReadOnlyList<string>? keys) =>
        (keys ?? [])
            .Where(k => !string.IsNullOrWhiteSpace(k))
            .Select(k => k.Trim().ToLowerInvariant());

    private static AdminPlanDto ToPlanDto(SubscriptionPlan p, int subscriptionCount) => new(
        p.Id,
        p.Name,
        p.Slug,
        p.Description,
        p.MonthlyPrice,
        p.AnnualPrice,
        p.DomainHostingSetupFee,
        p.Currency,
        p.GetIncludedFeatures(),
        p.DefaultMaxBranches,
        p.ExtraBranchMonthlyPrice,
        p.GracePeriodDays,
        p.IsFeatured,
        p.IsActive,
        p.DisplayOrder,
        subscriptionCount);

    private static AdminAddonDto ToAddonDto(SubscriptionAddon a) => new(
        a.Id,
        a.FeatureKey,
        a.Name,
        a.Category,
        a.Description,
        a.MonthlyPrice,
        a.AnnualPrice,
        a.OneTimeSetupFee,
        a.Currency,
        a.IsActive,
        a.DisplayOrder);
}
