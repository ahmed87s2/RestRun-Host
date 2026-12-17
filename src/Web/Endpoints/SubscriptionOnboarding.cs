using System.Globalization;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using RestRunPlatform.Application.Common.Interfaces;
using RestRunPlatform.Application.Common.Models;
using RestRunPlatform.Domain.Entities;
using RestRunPlatform.Domain.Enums;

namespace RestRunPlatform.Web.Endpoints;

public sealed record ApplySubscriptionRequest(
    string RestaurantName,
    string OwnerName,
    string OwnerEmail,
    string OwnerPhone,
    string Domain,
    string Country,
    string PlanSlug,
    string BillingCycle,
    IReadOnlyList<string> AddonKeys,
    int ExtraBranches,
    string PaymentProvider,
    string? PrimaryColor,
    string? AccentColor,
    string? Notes);

public sealed record ApplySubscriptionResponse(
    int SubscriptionId,
    string TenantKey,
    int PaymentId,
    decimal AmountDue,
    string Currency,
    HostedCheckoutResult Checkout);

public sealed record UploadAssetsResponse(string? LogoUrl, string? FaviconUrl);

public sealed record PaymentConfirmationResponse(
    string TenantKey,
    string Status,
    DateTime EndDateUtc,
    string PlanName);

public partial class SubscriptionOnboarding : IEndpointGroup
{
    public static string RoutePrefix => "/api/public";

    private const long MaxAssetBytes = 2 * 1024 * 1024; // 2 MB
    private static readonly HashSet<string> AllowedExtensions = new(StringComparer.OrdinalIgnoreCase)
    {
        ".png", ".jpg", ".jpeg", ".webp", ".ico"
    };

    public static void Map(RouteGroupBuilder groupBuilder)
    {
        groupBuilder.MapPost("/subscriptions/apply", Apply).AllowAnonymous();
        groupBuilder.MapPost("/subscriptions/{tenantKey}/assets", UploadAssets).AllowAnonymous().DisableAntiforgery();
        groupBuilder.MapPost("/payments/{paymentId:int}/confirm-yoco", ConfirmYocoPayment).AllowAnonymous();
        groupBuilder.MapPost("/payments/payfast-itn", HandlePayFastItn).AllowAnonymous().DisableAntiforgery();
        groupBuilder.MapPost("/payments/{paymentId:int}/complete-demo", CompleteDemoPayment).AllowAnonymous();
    }

    public static async Task<Results<Ok<ApplySubscriptionResponse>, BadRequest<string>>> Apply(
        IApplicationDbContext context,
        IPlatformPaymentGateway gateway,
        IOptions<PlatformBillingOptions> billingOptions,
        TimeProvider timeProvider,
        ApplySubscriptionRequest request,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(request.RestaurantName) ||
            string.IsNullOrWhiteSpace(request.OwnerName) ||
            string.IsNullOrWhiteSpace(request.OwnerEmail))
        {
            return TypedResults.BadRequest("Restaurant name, owner name, and owner email are required.");
        }

        var plan = await context.SubscriptionPlans
            .FirstOrDefaultAsync(p => p.Slug == request.PlanSlug && p.IsActive, cancellationToken);
        if (plan is null)
        {
            return TypedResults.BadRequest("Selected subscription plan was not found.");
        }

        var cycle = Enum.TryParse<BillingCycle>(request.BillingCycle, true, out var parsedCycle)
            ? parsedCycle
            : BillingCycle.Monthly;

        var provider = Enum.TryParse<PaymentProvider>(request.PaymentProvider, true, out var parsedProvider)
            ? parsedProvider
            : PaymentProvider.Yoco;

        var addonKeys = request.AddonKeys ?? [];
        var selectedAddons = addonKeys.Count == 0
            ? []
            : await context.SubscriptionAddons
                .Where(a => a.IsActive && addonKeys.Contains(a.FeatureKey))
                .ToListAsync(cancellationToken);

        var quote = SubscriptionPricingCalculator.Calculate(plan, selectedAddons, cycle, request.ExtraBranches);
        var tenantKey = await GenerateUniqueTenantKeyAsync(context, request.RestaurantName, cancellationToken);
        var nowUtc = timeProvider.GetUtcNow().UtcDateTime;

        var subscription = new ClientSubscription
        {
            TenantKey = tenantKey,
            RestaurantName = request.RestaurantName.Trim(),
            OwnerName = request.OwnerName.Trim(),
            OwnerEmail = request.OwnerEmail.Trim(),
            OwnerPhone = request.OwnerPhone?.Trim() ?? string.Empty,
            Domain = request.Domain?.Trim() ?? string.Empty,
            Country = string.IsNullOrWhiteSpace(request.Country) ? "South Africa" : request.Country.Trim(),
            PlanId = plan.Id,
            BillingCycle = cycle,
            StartDateUtc = nowUtc,
            EndDateUtc = nowUtc,
            GracePeriodDays = plan.GracePeriodDays,
            WarningDays = 7,
            AgreedAmount = quote.RecurringTotal,
            Currency = quote.Currency,
            MaxBranches = quote.TotalBranches,
            Status = SubscriptionStatus.PendingPayment,
            PrimaryColor = request.PrimaryColor?.Trim(),
            AccentColor = request.AccentColor?.Trim(),
            Notes = request.Notes?.Trim()
        };
        subscription.SetActiveAddonKeys(selectedAddons.Select(a => a.FeatureKey));

        context.ClientSubscriptions.Add(subscription);
        await context.SaveChangesAsync(cancellationToken);

        var payment = new SubscriptionPayment
        {
            ClientSubscriptionId = subscription.Id,
            Provider = provider,
            Type = PaymentType.Initial,
            Amount = quote.DueTodayTotal,
            Currency = quote.Currency,
            Status = PaymentStatus.Pending,
            IdempotencyKey = $"init-{tenantKey}-{Guid.NewGuid():N}",
            Description = $"RestRun {plan.Name} ({cycle}) - {subscription.RestaurantName}",
            RequestedBillingCycle = cycle,
            RequestedAddonKeysJson = JsonSerializer.Serialize(selectedAddons.Select(a => a.FeatureKey).ToList())
        };

        context.SubscriptionPayments.Add(payment);
        await context.SaveChangesAsync(cancellationToken);

        var publicBase = billingOptions.Value.PublicBaseUrl.TrimEnd('/');
        var returnUrl = $"{publicBase}/subscribe?paymentId={payment.Id}&tenant={Uri.EscapeDataString(tenantKey)}&status=success";
        var cancelUrl = $"{publicBase}/subscribe?paymentId={payment.Id}&tenant={Uri.EscapeDataString(tenantKey)}&status=cancelled";
        var notifyUrl = $"{publicBase}/api/public/payments/payfast-itn";

        HostedCheckoutResult checkout = provider == PaymentProvider.PayFast
            ? gateway.BuildPayFastCheckout(payment, subscription, returnUrl, cancelUrl, notifyUrl)
            : await gateway.CreateYocoCheckoutAsync(payment, returnUrl, cancelUrl, cancellationToken);

        payment.ExternalCheckoutId = checkout.ExternalCheckoutId;
        await context.SaveChangesAsync(cancellationToken);

        return TypedResults.Ok(new ApplySubscriptionResponse(
            subscription.Id, tenantKey, payment.Id, quote.DueTodayTotal, quote.Currency, checkout));
    }

    public static async Task<Results<Ok<UploadAssetsResponse>, BadRequest<string>, NotFound<string>>> UploadAssets(
        IApplicationDbContext context,
        IWebHostEnvironment env,
        HttpRequest request,
        string tenantKey,
        CancellationToken cancellationToken)
    {
        var subscription = await context.ClientSubscriptions
            .FirstOrDefaultAsync(c => c.TenantKey == tenantKey, cancellationToken);
        if (subscription is null)
        {
            return TypedResults.NotFound("Subscription not found.");
        }

        if (!request.HasFormContentType)
        {
            return TypedResults.BadRequest("Expected multipart/form-data.");
        }

        var form = await request.ReadFormAsync(cancellationToken);
        var logoFile = form.Files.GetFile("logo");
        var faviconFile = form.Files.GetFile("favicon");

        if (logoFile is null && faviconFile is null)
        {
            return TypedResults.BadRequest("Upload at least a logo or favicon file.");
        }

        var safeTenant = SlugRegex().Replace(tenantKey.ToLowerInvariant(), "-");
        var webRoot = string.IsNullOrWhiteSpace(env.WebRootPath)
            ? Path.Combine(env.ContentRootPath, "wwwroot")
            : env.WebRootPath;
        var uploadDir = Path.Combine(webRoot, "uploads", "subscriptions", safeTenant);
        Directory.CreateDirectory(uploadDir);

        if (logoFile is not null)
        {
            var saved = await SaveValidatedAssetAsync(logoFile, uploadDir, "logo", safeTenant, cancellationToken);
            if (saved.Error is not null) return TypedResults.BadRequest(saved.Error);
            subscription.LogoPath = saved.RelativeUrl;
        }

        if (faviconFile is not null)
        {
            var saved = await SaveValidatedAssetAsync(faviconFile, uploadDir, "favicon", safeTenant, cancellationToken);
            if (saved.Error is not null) return TypedResults.BadRequest(saved.Error);
            subscription.FaviconPath = saved.RelativeUrl;
        }

        await context.SaveChangesAsync(cancellationToken);
        return TypedResults.Ok(new UploadAssetsResponse(subscription.LogoPath, subscription.FaviconPath));
    }

    public static async Task<Results<Ok<PaymentConfirmationResponse>, BadRequest<string>, NotFound<string>>> ConfirmYocoPayment(
        IApplicationDbContext context,
        IPlatformPaymentGateway gateway,
        ISubscriptionActivationService activationService,
        int paymentId,
        CancellationToken cancellationToken)
    {
        var payment = await context.SubscriptionPayments
            .AsNoTracking()
            .FirstOrDefaultAsync(p => p.Id == paymentId, cancellationToken);

        if (payment is null)
        {
            return TypedResults.NotFound("Payment not found.");
        }

        if (payment.Status != PaymentStatus.Paid)
        {
            var paid = await gateway.VerifyYocoCheckoutPaidAsync(payment.ExternalCheckoutId ?? string.Empty, cancellationToken);
            if (!paid)
            {
                return TypedResults.BadRequest("Yoco payment has not completed yet.");
            }
        }

        var sub = await activationService.MarkPaymentPaidAsync(paymentId, payment.ExternalCheckoutId, cancellationToken);
        if (sub is null)
        {
            return TypedResults.NotFound("Subscription not found.");
        }

        return TypedResults.Ok(new PaymentConfirmationResponse(
            sub.TenantKey, sub.Status.ToString(), sub.EndDateUtc, sub.Plan?.Name ?? "Starter"));
    }

    public static async Task<Results<Ok, BadRequest<string>>> HandlePayFastItn(
        HttpRequest request,
        IPlatformPaymentGateway gateway,
        ISubscriptionActivationService activationService,
        CancellationToken cancellationToken)
    {
        if (!request.HasFormContentType)
        {
            return TypedResults.BadRequest("Invalid ITN content type.");
        }

        var form = await request.ReadFormAsync(cancellationToken);
        var fields = form.ToDictionary(kv => kv.Key, kv => kv.Value.ToString(), StringComparer.OrdinalIgnoreCase);

        if (!gateway.VerifyPayFastItnSignature(fields))
        {
            return TypedResults.BadRequest("Invalid PayFast ITN signature.");
        }

        if (!fields.TryGetValue("payment_status", out var status) ||
            !string.Equals(status, "COMPLETE", StringComparison.OrdinalIgnoreCase))
        {
            return TypedResults.Ok();
        }

        if (fields.TryGetValue("m_payment_id", out var rawId) &&
            int.TryParse(rawId, NumberStyles.Integer, CultureInfo.InvariantCulture, out var paymentId))
        {
            fields.TryGetValue("pf_payment_id", out var pfRef);
            await activationService.MarkPaymentPaidAsync(paymentId, pfRef, cancellationToken);
        }

        return TypedResults.Ok();
    }

    public static async Task<Results<Ok<PaymentConfirmationResponse>, BadRequest<string>, NotFound<string>>> CompleteDemoPayment(
        IPlatformPaymentGateway gateway,
        ISubscriptionActivationService activationService,
        int paymentId,
        CancellationToken cancellationToken)
    {
        if (!gateway.AllowDemoCheckout)
        {
            return TypedResults.BadRequest("Demo checkout is disabled in this environment.");
        }

        var sub = await activationService.MarkPaymentPaidAsync(paymentId, $"demo-paid-{paymentId}", cancellationToken);
        if (sub is null)
        {
            return TypedResults.NotFound("Payment not found.");
        }

        return TypedResults.Ok(new PaymentConfirmationResponse(
            sub.TenantKey, sub.Status.ToString(), sub.EndDateUtc, sub.Plan?.Name ?? "Starter"));
    }

    private static async Task<(string? RelativeUrl, string? Error)> SaveValidatedAssetAsync(
        IFormFile file,
        string uploadDir,
        string prefix,
        string safeTenant,
        CancellationToken cancellationToken)
    {
        if (file.Length == 0 || file.Length > MaxAssetBytes)
        {
            return (null, $"{prefix} file must be between 1 byte and 2 MB.");
        }

        var ext = Path.GetExtension(file.FileName);
        if (string.IsNullOrWhiteSpace(ext) || !AllowedExtensions.Contains(ext))
        {
            return (null, $"{prefix} must be PNG, JPG, WebP, or ICO.");
        }

        var header = new byte[12];
        await using (var readStream = file.OpenReadStream())
        {
            var bytesRead = await readStream.ReadAsync(header.AsMemory(0, header.Length), cancellationToken);
            if (!HasValidImageMagicBytes(header, bytesRead, ext))
            {
                return (null, $"{prefix} file content does not match an allowed image format.");
            }
        }

        var fileName = $"{prefix}{ext.ToLowerInvariant()}";
        var fullPath = Path.Combine(uploadDir, fileName);
        await using var outStream = File.Create(fullPath);
        await file.CopyToAsync(outStream, cancellationToken);

        return ($"/uploads/subscriptions/{safeTenant}/{fileName}", null);
    }

    private static bool HasValidImageMagicBytes(byte[] h, int len, string ext)
    {
        if (len < 4) return false;
        // PNG: 89 50 4E 47
        if (h[0] == 0x89 && h[1] == 0x50 && h[2] == 0x4E && h[3] == 0x47) return true;
        // JPEG: FF D8 FF
        if (h[0] == 0xFF && h[1] == 0xD8 && h[2] == 0xFF) return true;
        // ICO: 00 00 01 00
        if (h[0] == 0x00 && h[1] == 0x00 && h[2] == 0x01 && h[3] == 0x00) return true;
        // WebP: RIFF....WEBP
        if (len >= 12 && h[0] == 'R' && h[1] == 'I' && h[2] == 'F' && h[3] == 'F' &&
            h[8] == 'W' && h[9] == 'E' && h[10] == 'B' && h[11] == 'P') return true;
        return false;
    }

    private static async Task<string> GenerateUniqueTenantKeyAsync(
        IApplicationDbContext context,
        string restaurantName,
        CancellationToken cancellationToken)
    {
        var baseSlug = SlugRegex().Replace(restaurantName.Trim().ToLowerInvariant(), "-").Trim('-');
        if (string.IsNullOrWhiteSpace(baseSlug))
        {
            baseSlug = "restaurant";
        }
        if (baseSlug.Length > 48)
        {
            baseSlug = baseSlug[..48].TrimEnd('-');
        }

        var candidate = baseSlug;
        var suffix = 2;
        while (await context.ClientSubscriptions.AnyAsync(c => c.TenantKey == candidate, cancellationToken))
        {
            candidate = $"{baseSlug}-{suffix++}";
        }

        return candidate;
    }

    [GeneratedRegex("[^a-z0-9]+")]
    private static partial Regex SlugRegex();
}
