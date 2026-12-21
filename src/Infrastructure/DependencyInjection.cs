using RestRunPlatform.Application.Common.Interfaces;
using RestRunPlatform.Application.Common.Models;
using RestRunPlatform.Domain.Constants;
using RestRunPlatform.Infrastructure.Data;
using RestRunPlatform.Infrastructure.Data.Interceptors;
using RestRunPlatform.Infrastructure.Identity;
using RestRunPlatform.Infrastructure.Services;
using RestRunPlatform.Infrastructure.Services.GoogleCalendar;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;

namespace Microsoft.Extensions.DependencyInjection;

public static class DependencyInjection
{
    public static void AddInfrastructureServices(this IHostApplicationBuilder builder)
    {
        var connectionString = builder.Configuration.GetConnectionString(Services.Database);
        Guard.Against.Null(connectionString, message: $"Connection string '{Services.Database}' not found.");

        builder.Services.AddScoped<ISaveChangesInterceptor, AuditableEntityInterceptor>();
        builder.Services.AddScoped<ISaveChangesInterceptor, DispatchDomainEventsInterceptor>();

        builder.Services.AddDbContext<ApplicationDbContext>((sp, options) =>
        {
            options.AddInterceptors(sp.GetServices<ISaveChangesInterceptor>());
            options.UseSqlServer(connectionString);
            options.ConfigureWarnings(warnings => warnings.Ignore(RelationalEventId.PendingModelChangesWarning));
        });

        builder.EnrichSqlServerDbContext<ApplicationDbContext>();

        builder.Services.AddScoped<IApplicationDbContext>(provider => provider.GetRequiredService<ApplicationDbContext>());

        builder.Services.AddScoped<ApplicationDbContextInitialiser>();

        builder.Services.AddAuthentication(options =>
            {
                options.DefaultScheme = IdentityConstants.ApplicationScheme;
                options.DefaultSignInScheme = IdentityConstants.ExternalScheme;
            })
            .AddIdentityCookies();

        var authBuilder = builder.Services.AddAuthorizationBuilder();
        foreach (var permission in Permissions.AllPermissions)
        {
            authBuilder.AddPolicy(permission, policy => policy
                .RequireAuthenticatedUser()
                .RequireAssertion(context =>
                    context.User.IsInRole(Roles.Administrator) ||
                    context.User.HasClaim("permission", permission)));
        }

        builder.Services.AddSingleton<IAuthorizationPolicyProvider, AnyOfPermissionPolicyProvider>();

        builder.Services
            .AddIdentityCore<ApplicationUser>()
            .AddRoles<IdentityRole>()
            .AddEntityFrameworkStores<ApplicationDbContext>()
            .AddSignInManager()
            .AddDefaultTokenProviders()
            .AddApiEndpoints();

        builder.Services.AddSingleton(TimeProvider.System);
        builder.Services.AddTransient<IIdentityService, IdentityService>();

        builder.Services.Configure<LicenseSigningOptions>(
            builder.Configuration.GetSection(LicenseSigningOptions.SectionName));
        builder.Services.Configure<PlatformBillingOptions>(
            builder.Configuration.GetSection(PlatformBillingOptions.SectionName));

        builder.Services.AddHttpClient(PlatformPaymentGateway.HttpClientName, client =>
        {
            client.Timeout = TimeSpan.FromSeconds(20);
        });

        builder.Services.AddSingleton<ILicenseSigningService, RsaLicenseSigningService>();
        builder.Services.AddSingleton<IPaymentGatewayModeStore, PaymentGatewayModeStore>();
        builder.Services.AddScoped<IPlatformPaymentGateway, PlatformPaymentGateway>();
        builder.Services.AddScoped<ISubscriptionActivationService, SubscriptionActivationService>();

        builder.Services.Configure<EmailOptions>(
            builder.Configuration.GetSection(EmailOptions.SectionName));
        builder.Services.AddTransient<IEmailSender, SmtpEmailSender>();

        var dataProtection = builder.Services.AddDataProtection()
            .SetApplicationName("RestRunPlatform")
            .PersistKeysToFileSystem(new DirectoryInfo(
                builder.Configuration["DataProtection:KeysPath"]
                ?? Path.Combine(AppContext.BaseDirectory, "App_Data", "keys")));
        if (OperatingSystem.IsWindows())
        {
            dataProtection.ProtectKeysWithDpapi(protectToLocalMachine: true);
        }

        builder.Services.Configure<GoogleCalendarOptions>(
            builder.Configuration.GetSection(GoogleCalendarOptions.SectionName));
        builder.Services.AddHttpClient(GoogleCalendarService.HttpClientName, client =>
        {
            client.Timeout = TimeSpan.FromSeconds(20);
        });
        builder.Services.AddSingleton<GoogleAccessTokenCache>();
        builder.Services.AddScoped<GoogleCalendarService>();
        builder.Services.AddScoped<IGoogleCalendarConnectionService>(sp => sp.GetRequiredService<GoogleCalendarService>());
        builder.Services.AddScoped<IDemoMeetingScheduler>(sp => sp.GetRequiredService<GoogleCalendarService>());
    }
}
