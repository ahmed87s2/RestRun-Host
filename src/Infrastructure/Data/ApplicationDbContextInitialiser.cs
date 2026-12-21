using System.Security.Claims;
using RestRunPlatform.Domain.Constants;
using RestRunPlatform.Domain.Entities;
using RestRunPlatform.Domain.ValueObjects;
using RestRunPlatform.Infrastructure.Identity;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace RestRunPlatform.Infrastructure.Data;

public static class InitialiserExtensions
{
    public static async Task InitialiseDatabaseAsync(this WebApplication app)
    {
        using var scope = app.Services.CreateScope();

        var initialiser = scope.ServiceProvider.GetRequiredService<ApplicationDbContextInitialiser>();

        await initialiser.InitialiseAsync();
        await initialiser.SeedAsync();
    }
}

public class ApplicationDbContextInitialiser
{
    private readonly ILogger<ApplicationDbContextInitialiser> _logger;
    private readonly ApplicationDbContext _context;
    private readonly UserManager<ApplicationUser> _userManager;
    private readonly RoleManager<IdentityRole> _roleManager;

    public ApplicationDbContextInitialiser(ILogger<ApplicationDbContextInitialiser> logger, ApplicationDbContext context, UserManager<ApplicationUser> userManager, RoleManager<IdentityRole> roleManager)
    {
        _logger = logger;
        _context = context;
        _userManager = userManager;
        _roleManager = roleManager;
    }

    public async Task InitialiseAsync()
    {
        try
        {
            if (_context.Database.IsSqlServer() && await _context.Database.CanConnectAsync())
            {
                // Baseline databases previously created via EnsureCreatedAsync() before EF migrations existed
                await _context.Database.ExecuteSqlRawAsync("""
                    IF OBJECT_ID(N'[dbo].[AspNetRoles]', N'U') IS NOT NULL
                    BEGIN
                        IF OBJECT_ID(N'[dbo].[__EFMigrationsHistory]', N'U') IS NULL
                        BEGIN
                            CREATE TABLE [dbo].[__EFMigrationsHistory] (
                                [MigrationId] nvarchar(150) NOT NULL,
                                [ProductVersion] nvarchar(32) NOT NULL,
                                CONSTRAINT [PK___EFMigrationsHistory] PRIMARY KEY ([MigrationId])
                            );
                        END

                        IF NOT EXISTS (SELECT 1 FROM [dbo].[__EFMigrationsHistory] WHERE [MigrationId] = N'20261219112711_InitialCreate')
                        BEGIN
                            INSERT INTO [dbo].[__EFMigrationsHistory] ([MigrationId], [ProductVersion])
                            VALUES (N'20261219112711_InitialCreate', N'10.0.15');
                        END
                    END
                    """);
            }

            await _context.Database.MigrateAsync();
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "An error occurred while initialising the database.");
            throw;
        }
    }

    public async Task SeedAsync()
    {
        try
        {
            await TrySeedAsync();
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "An error occurred while seeding the database.");
            throw;
        }
    }

    public async Task TrySeedAsync()
    {
        // Default roles & permission claims
        var administratorRole = await EnsureRoleAsync(Roles.Administrator, Permissions.AllPermissions, syncAllMissing: true);
        await EnsureRoleAsync(Roles.BillingManager, Permissions.BillingManagerDefaults, syncAllMissing: false);
        await EnsureRoleAsync(Roles.Support, Permissions.SupportDefaults, syncAllMissing: false);
        await EnsureRoleAsync(Roles.DemoHost, Permissions.DemoHostDefaults, syncAllMissing: false);

        if (!_context.DemoBookingSettings.Any())
        {
            _context.DemoBookingSettings.Add(new DemoBookingSettings());
            await _context.SaveChangesAsync();
        }

        // Default users
        var administrator = new ApplicationUser
        {
            UserName = "administrator@localhost",
            Email = "administrator@localhost",
            FullName = "System Administrator",
            EmailConfirmed = true
        };

        if (_userManager.Users.All(u => u.UserName != administrator.UserName))
        {
            await _userManager.CreateAsync(administrator, "Administrator1!");
            if (!string.IsNullOrWhiteSpace(administratorRole.Name))
            {
                await _userManager.AddToRolesAsync(administrator, new[] { administratorRole.Name });
            }
        }

        // Seed subscription plans
        if (!_context.SubscriptionPlans.Any())
        {
            var starter = new SubscriptionPlan
            {
                Name = "Starter POS",
                Slug = "starter",
                Description = "Affordable entry point for single-branch restaurants. Add modules anytime as you grow.",
                MonthlyPrice = 399m,
                AnnualPrice = 3990m,
                DomainHostingSetupFee = 1500m,
                Currency = "ZAR",
                DefaultMaxBranches = 1,
                ExtraBranchMonthlyPrice = 199m,
                GracePeriodDays = 5,
                IsFeatured = false,
                IsActive = true,
                DisplayOrder = 1
            };
            starter.SetIncludedFeatures(SubscriptionFeatures.CoreFeatures);

            var growth = new SubscriptionPlan
            {
                Name = "Growth",
                Slug = "growth",
                Description = "Built for busy kitchens with live KDS screens, QR/online ordering, and up to 2 branches.",
                MonthlyPrice = 799m,
                AnnualPrice = 7990m,
                DomainHostingSetupFee = 1500m,
                Currency = "ZAR",
                DefaultMaxBranches = 2,
                ExtraBranchMonthlyPrice = 199m,
                GracePeriodDays = 5,
                IsFeatured = true,
                IsActive = true,
                DisplayOrder = 2
            };
            growth.SetIncludedFeatures(SubscriptionFeatures.CoreFeatures.Concat(
            [
                SubscriptionFeatures.ModuleKds,
                SubscriptionFeatures.ModuleQrOrdering
            ]));

            var enterprise = new SubscriptionPlan
            {
                Name = "Enterprise Suite",
                Slug = "enterprise",
                Description = "Full operations suite including Inventory, Accounting, Driver Deliveries, and 5 branches.",
                MonthlyPrice = 1499m,
                AnnualPrice = 14990m,
                DomainHostingSetupFee = 1500m,
                Currency = "ZAR",
                DefaultMaxBranches = 5,
                ExtraBranchMonthlyPrice = 149m,
                GracePeriodDays = 7,
                IsFeatured = false,
                IsActive = true,
                DisplayOrder = 3
            };
            enterprise.SetIncludedFeatures(SubscriptionFeatures.CoreFeatures.Concat(
            [
                SubscriptionFeatures.ModuleKds,
                SubscriptionFeatures.ModuleQrOrdering,
                SubscriptionFeatures.ModuleInventory,
                SubscriptionFeatures.ModuleAccounting,
                SubscriptionFeatures.ModuleDriverDeliveries
            ]));

            _context.SubscriptionPlans.AddRange(starter, growth, enterprise);
            await _context.SaveChangesAsync();
        }

        // Seed modular add-ons
        if (!_context.SubscriptionAddons.Any())
        {
            _context.SubscriptionAddons.AddRange(
                new SubscriptionAddon { FeatureKey = SubscriptionFeatures.ModuleKds, Name = "Kitchen Display (KDS) & Tables", Category = "Operations", Description = "Real-time Kanban kitchen display, prep timers, forecast screens, and dine-in table management.", MonthlyPrice = 149m, AnnualPrice = 1490m, Currency = "ZAR", DisplayOrder = 1 },
                new SubscriptionAddon { FeatureKey = SubscriptionFeatures.ModuleQrOrdering, Name = "QR & Online Ordering + Customers & Map", Category = "Operations", Description = "Table QR self-ordering, public customer portal, customers directory, feedback, customer locations map, and TV menu boards.", MonthlyPrice = 199m, AnnualPrice = 1990m, Currency = "ZAR", DisplayOrder = 2 },
                new SubscriptionAddon { FeatureKey = SubscriptionFeatures.ModuleInventory, Name = "Inventory, Stock Count & Suppliers", Category = "Operations", Description = "Ingredient tracking, purchase orders, supplier bills, and scheduled stock counts.", MonthlyPrice = 249m, AnnualPrice = 2490m, Currency = "ZAR", DisplayOrder = 3 },
                new SubscriptionAddon { FeatureKey = SubscriptionFeatures.ModuleAccounting, Name = "Accounting, Financial Reports & Day Closure", Category = "Operations", Description = "Chart of accounts, journals, bank reconciliation, trial balance, financial revenue reports, and day closure.", MonthlyPrice = 299m, AnnualPrice = 2990m, Currency = "ZAR", DisplayOrder = 4 },
                new SubscriptionAddon { FeatureKey = SubscriptionFeatures.ModuleDriverDeliveries, Name = "In-House Driver Deliveries", Category = "Operations", Description = "Assign orders to your own drivers with live status tracking and COD reconciliation.", MonthlyPrice = 149m, AnnualPrice = 1490m, Currency = "ZAR", DisplayOrder = 5 },
                new SubscriptionAddon { FeatureKey = SubscriptionFeatures.PaymentYoco, Name = "Yoco Online Payments", Category = "Payments", Description = "Accept Yoco hosted online checkout payments directly into your restaurant's Yoco account.", MonthlyPrice = 99m, AnnualPrice = 990m, Currency = "ZAR", DisplayOrder = 6 },
                new SubscriptionAddon { FeatureKey = SubscriptionFeatures.PaymentPayFast, Name = "PayFast Online & Saved Cards", Category = "Payments", Description = "Accept PayFast instant EFT, cards, and tokenized saved-card checkout.", MonthlyPrice = 99m, AnnualPrice = 990m, Currency = "ZAR", DisplayOrder = 7 },
                new SubscriptionAddon { FeatureKey = SubscriptionFeatures.IntegrationUberEats, Name = "Uber Eats Integration", Category = "Delivery Integrations", Description = "Auto-sync menus, modifiers, availability, and incoming Uber Eats orders into POS & KDS.", MonthlyPrice = 249m, AnnualPrice = 2490m, Currency = "ZAR", DisplayOrder = 8 },
                new SubscriptionAddon { FeatureKey = SubscriptionFeatures.IntegrationUberDirect, Name = "Uber Direct Courier Dispatch", Category = "Delivery Integrations", Description = "Dispatch on-demand Uber couriers for your own direct online & phone delivery orders.", MonthlyPrice = 199m, AnnualPrice = 1990m, Currency = "ZAR", DisplayOrder = 9 },
                new SubscriptionAddon { FeatureKey = SubscriptionFeatures.MobileAndroid, Name = "Branded Android App & Notifications", Category = "Mobile Apps", Description = "Your own business Android app on Google Play with customer push notifications and live tracking.", MonthlyPrice = 299m, AnnualPrice = 2990m, OneTimeSetupFee = 2500m, Currency = "ZAR", DisplayOrder = 10 },
                new SubscriptionAddon { FeatureKey = SubscriptionFeatures.MobileIos, Name = "Branded iOS App & Notifications", Category = "Mobile Apps", Description = "Your own business iOS app on the Apple App Store with customer push notifications and Apple Pay ready.", MonthlyPrice = 399m, AnnualPrice = 3990m, OneTimeSetupFee = 3500m, Currency = "ZAR", DisplayOrder = 11 }
            );
            await _context.SaveChangesAsync();
        }
        else
        {
            await SyncCatalogDefinitionsAsync();
        }

        // Seed sample client subscription for out-of-the-box demo & license endpoint testing
        if (!_context.ClientSubscriptions.Any())
        {
            var growthPlan = _context.SubscriptionPlans.First(p => p.Slug == "growth");
            var now = DateTime.UtcNow;
            var demoTenant = new ClientSubscription
            {
                TenantKey = "the-sear-house",
                RestaurantName = "The Sear House",
                OwnerName = "Ahmed",
                OwnerEmail = "owner@thesearhouse.com",
                OwnerPhone = "+27 11 000 0000",
                Domain = "thesearhouse.com",
                Country = "South Africa",
                PlanId = growthPlan.Id,
                BillingCycle = Domain.Enums.BillingCycle.Annual,
                StartDateUtc = now.AddDays(-15),
                EndDateUtc = now.AddYears(1).AddDays(-15),
                GracePeriodDays = 5,
                WarningDays = 7,
                AgreedAmount = 11470m,
                Currency = "ZAR",
                MaxBranches = 2,
                Status = Domain.Enums.SubscriptionStatus.Active,
                PrimaryColor = "#c83232",
                AccentColor = "#1f2937",
                Notes = "Initial flagship deployment."
            };
            demoTenant.SetActiveAddonKeys(
            [
                SubscriptionFeatures.PaymentYoco,
                SubscriptionFeatures.PaymentPayFast,
                SubscriptionFeatures.IntegrationUberEats
            ]);
            _context.ClientSubscriptions.Add(demoTenant);
            await _context.SaveChangesAsync();
        }
    }

    private async Task SyncCatalogDefinitionsAsync()
    {
        var changed = false;

        // Remove legacy core.tables from plans so Tables is bundled under the KDS add-on
        var plans = await _context.SubscriptionPlans.ToListAsync();
        foreach (var plan in plans)
        {
            var features = plan.GetIncludedFeatures();
            if (features.Any(f => string.Equals(f, SubscriptionFeatures.CoreTables, StringComparison.OrdinalIgnoreCase)))
            {
                plan.SetIncludedFeatures(features.Where(f => !string.Equals(f, SubscriptionFeatures.CoreTables, StringComparison.OrdinalIgnoreCase)));
                changed = true;
            }
        }

        // Upgrade legacy default add-on labels once without overwriting admin-edited labels
        var addons = await _context.SubscriptionAddons.ToListAsync();
        var updatedDescriptions = new Dictionary<string, (string LegacyName, string Name, string Description)>(StringComparer.OrdinalIgnoreCase)
        {
            [SubscriptionFeatures.ModuleKds] = ("Kitchen Display (KDS)", "Kitchen Display (KDS) & Tables", "Real-time Kanban kitchen display, prep timers, forecast screens, and dine-in table management."),
            [SubscriptionFeatures.ModuleQrOrdering] = ("QR & Online Ordering", "QR & Online Ordering + Customers & Map", "Table QR self-ordering, public customer portal, customers directory, feedback, customer locations map, and TV menu boards."),
            [SubscriptionFeatures.ModuleAccounting] = ("Accounting & General Ledger", "Accounting, Financial Reports & Day Closure", "Chart of accounts, journals, bank reconciliation, trial balance, financial revenue reports, and day closure."),
            [SubscriptionFeatures.MobileAndroid] = ("Branded Android App", "Branded Android App & Notifications", "Your own business Android app on Google Play with customer push notifications and live tracking."),
            [SubscriptionFeatures.MobileIos] = ("Branded iOS App", "Branded iOS App & Notifications", "Your own business iOS app on the Apple App Store with customer push notifications and Apple Pay ready.")
        };

        foreach (var addon in addons)
        {
            if (updatedDescriptions.TryGetValue(addon.FeatureKey, out var spec)
                && string.Equals(addon.Name, spec.LegacyName, StringComparison.OrdinalIgnoreCase))
            {
                addon.Name = spec.Name;
                addon.Description = spec.Description;
                changed = true;
            }
        }

        if (changed)
        {
            await _context.SaveChangesAsync();
        }
    }

    private async Task<IdentityRole> EnsureRoleAsync(string roleName, IEnumerable<string> defaultPermissions, bool syncAllMissing)
    {
        var role = await _roleManager.FindByNameAsync(roleName);
        var isNew = role is null;
        if (role is null)
        {
            role = new IdentityRole(roleName);
            await _roleManager.CreateAsync(role);
        }

        var existingClaims = (await _roleManager.GetClaimsAsync(role))
            .Where(c => c.Type == "permission")
            .Select(c => c.Value)
            .ToHashSet(StringComparer.Ordinal);

        if (isNew || syncAllMissing || existingClaims.Count == 0)
        {
            foreach (var permission in defaultPermissions)
            {
                if (!existingClaims.Contains(permission))
                {
                    await _roleManager.AddClaimAsync(role, new Claim("permission", permission));
                }
            }
        }

        return role;
    }
}
