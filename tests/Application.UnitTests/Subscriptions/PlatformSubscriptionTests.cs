using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using NUnit.Framework;
using RestRunPlatform.Application.Common.Models;
using RestRunPlatform.Domain.Constants;
using RestRunPlatform.Domain.Entities;
using RestRunPlatform.Domain.Enums;
using RestRunPlatform.Infrastructure.Services;
using Shouldly;

namespace RestRunPlatform.Application.UnitTests.Subscriptions;

public class PlatformSubscriptionTests
{
    [Test]
    public void PricingCalculator_ComputesModularPlanAddonsAndSetupFees()
    {
        var starter = new SubscriptionPlan
        {
            Name = "Starter POS",
            Slug = "starter",
            MonthlyPrice = 399m,
            AnnualPrice = 3990m,
            DefaultMaxBranches = 1,
            ExtraBranchMonthlyPrice = 199m,
            Currency = "ZAR"
        };
        starter.SetIncludedFeatures(SubscriptionFeatures.CoreFeatures);

        var addons = new List<SubscriptionAddon>
        {
            new() { FeatureKey = SubscriptionFeatures.IntegrationUberEats, MonthlyPrice = 249m, AnnualPrice = 2490m, IsActive = true },
            new() { FeatureKey = SubscriptionFeatures.MobileAndroid, MonthlyPrice = 299m, AnnualPrice = 2990m, OneTimeSetupFee = 2500m, IsActive = true }
        };

        var monthly = SubscriptionPricingCalculator.Calculate(starter, addons, BillingCycle.Monthly, extraBranches: 1);
        monthly.PlanAmount.ShouldBe(399m);
        monthly.AddonsAmount.ShouldBe(548m);
        monthly.ExtraBranchesAmount.ShouldBe(199m);
        monthly.RecurringTotal.ShouldBe(1146m);
        monthly.OneTimeSetupTotal.ShouldBe(2500m);
        monthly.DueTodayTotal.ShouldBe(3646m);
        monthly.TotalBranches.ShouldBe(2);
        monthly.IncludedFeatures.ShouldContain(SubscriptionFeatures.IntegrationUberEats);
        monthly.IncludedFeatures.ShouldContain(SubscriptionFeatures.MobileAndroid);

        // Add-on already included in plan is not double-billed
        var growth = new SubscriptionPlan
        {
            Name = "Growth",
            Slug = "growth",
            MonthlyPrice = 799m,
            AnnualPrice = 7990m,
            DefaultMaxBranches = 2,
            ExtraBranchMonthlyPrice = 199m
        };
        growth.SetIncludedFeatures(SubscriptionFeatures.CoreFeatures.Concat([SubscriptionFeatures.ModuleKds]));

        var kdsAddon = new SubscriptionAddon { FeatureKey = SubscriptionFeatures.ModuleKds, MonthlyPrice = 149m, AnnualPrice = 1490m, IsActive = true };
        var growthQuote = SubscriptionPricingCalculator.Calculate(growth, [kdsAddon], BillingCycle.Monthly, extraBranches: 0);
        growthQuote.AddonsAmount.ShouldBe(0m);
        growthQuote.DueTodayTotal.ShouldBe(799m);
    }

    [Test]
    public void RsaLicenseSigningService_SignsVerifiesAndRejectsTampering()
    {
        using var signer = new RsaLicenseSigningService(
            Options.Create(new LicenseSigningOptions()),
            NullLogger<RsaLicenseSigningService>.Instance);

        var payload = new SignedLicensePayload
        {
            TenantKey = "the-sear-house",
            Domain = "thesearhouse.com",
            Status = "Active",
            Plan = "Growth",
            BillingCycle = "Annual",
            StartDateUtc = new DateTime(2026, 12, 1, 0, 0, 0, DateTimeKind.Utc),
            EndDateUtc = new DateTime(2027, 12, 1, 0, 0, 0, DateTimeKind.Utc),
            GracePeriodDays = 5,
            Amount = 7990m,
            Currency = "ZAR",
            Features = [SubscriptionFeatures.CorePos, SubscriptionFeatures.IntegrationUberEats],
            Limits = new Dictionary<string, int> { [SubscriptionFeatures.LimitMaxBranches] = 2 },
            IssuedAtUtc = new DateTime(2026, 12, 17, 12, 0, 0, DateTimeKind.Utc)
        };

        var token = signer.SignPayload(payload);
        signer.GetPublicKeyPem().ShouldContain("BEGIN PUBLIC KEY");

        signer.VerifyToken(token, out var decoded).ShouldBeTrue();
        decoded.ShouldNotBeNull();
        decoded.TenantKey.ShouldBe("the-sear-house");
        decoded.Features.ShouldContain(SubscriptionFeatures.IntegrationUberEats);

        // Tamper with payload segment
        var parts = token.Split('.');
        var tampered = $"{parts[0]}A.{parts[1]}";
        signer.VerifyToken(tampered, out _).ShouldBeFalse();
    }

    [Test]
    public void PayFastSignature_ComputesAndVerifiesDeterministically()
    {
        var fields = new Dictionary<string, string>
        {
            ["merchant_id"] = "10000100",
            ["merchant_key"] = "46f0cd694581a",
            ["m_payment_id"] = "42",
            ["amount"] = "799.00",
            ["item_name"] = "RestRun Growth"
        };

        var sig = PlatformPaymentGateway.ComputePayFastSignature(fields, "test-passphrase");
        sig.Length.ShouldBe(32);

        var withSig = new Dictionary<string, string>(fields) { ["signature"] = sig };
        var gateway = new PlatformPaymentGateway(
            null!,
            Options.Create(new PlatformBillingOptions { PayFastPassphrase = "test-passphrase" }),
            NullLogger<PlatformPaymentGateway>.Instance);

        gateway.VerifyPayFastItnSignature(withSig).ShouldBeTrue();
        withSig["amount"] = "1.00";
        gateway.VerifyPayFastItnSignature(withSig).ShouldBeFalse();
    }
}
