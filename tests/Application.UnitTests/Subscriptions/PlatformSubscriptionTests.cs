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
            DomainHostingSetupFee = 1500m,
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
        monthly.DomainHostingSetupFee.ShouldBe(1500m);
        monthly.AddonSetupTotal.ShouldBe(2500m);
        monthly.OneTimeSetupTotal.ShouldBe(4000m);
        monthly.DueTodayTotal.ShouldBe(5146m);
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
        var publicKeyPem = signer.GetPublicKeyPem();
        publicKeyPem.ShouldContain("BEGIN PUBLIC KEY");

        signer.VerifyToken(token, out var decoded).ShouldBeTrue();
        decoded.ShouldNotBeNull();
        decoded.TenantKey.ShouldBe("the-sear-house");
        decoded.Features.ShouldContain(SubscriptionFeatures.IntegrationUberEats);

        // Verify exact RestRun POS contract: RSA-SHA256 over ASCII bytes of base64url payload segment
        var parts = token.Split('.');
        parts.Length.ShouldBe(2);
        using (var verifier = System.Security.Cryptography.RSA.Create())
        {
            verifier.ImportFromPem(publicKeyPem);
            var sigPadded = parts[1].Replace('-', '+').Replace('_', '/');
            sigPadded = (sigPadded.Length % 4) switch
            {
                2 => sigPadded + "==",
                3 => sigPadded + "=",
                _ => sigPadded
            };
            var sigBytes = Convert.FromBase64String(sigPadded);
            verifier.VerifyData(
                System.Text.Encoding.ASCII.GetBytes(parts[0]),
                sigBytes,
                System.Security.Cryptography.HashAlgorithmName.SHA256,
                System.Security.Cryptography.RSASignaturePadding.Pkcs1).ShouldBeTrue();
        }

        // Tamper with payload segment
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
        var billingOpts = Options.Create(new PlatformBillingOptions
        {
            PayFast = new PayFastBillingOptions
            {
                Mode = PaymentGatewayModes.Test,
                TestMerchantId = "10000100",
                TestMerchantKey = "46f0cd694581a",
                TestPassphrase = "test-passphrase"
            }
        });
        var tempModeFile = Path.Combine(Path.GetTempPath(), $"pf-modes-{Guid.NewGuid():N}.json");
        try
        {
            var modeStore = new PaymentGatewayModeStore(billingOpts, NullLogger<PaymentGatewayModeStore>.Instance, tempModeFile);
            var gateway = new PlatformPaymentGateway(
                null!,
                billingOpts,
                modeStore,
                NullLogger<PlatformPaymentGateway>.Instance);

            gateway.VerifyPayFastItnSignature(withSig).ShouldBeTrue();
            withSig["amount"] = "1.00";
            gateway.VerifyPayFastItnSignature(withSig).ShouldBeFalse();
        }
        finally
        {
            if (File.Exists(tempModeFile)) File.Delete(tempModeFile);
        }
    }

    [Test]
    public void PaymentGatewayModeStore_SwitchesYocoAndPayFastBetweenTestAndLiveIndependently()
    {
        var billingOpts = Options.Create(new PlatformBillingOptions
        {
            Yoco = new YocoBillingOptions
            {
                Mode = PaymentGatewayModes.Test,
                TestPublicKey = "pk_test_1234567890abcd",
                TestSecretKey = "sk_test_1234567890abcd",
                LivePublicKey = "pk_live_9876543210wxyz",
                LiveSecretKey = "sk_live_9876543210wxyz"
            },
            PayFast = new PayFastBillingOptions
            {
                Mode = PaymentGatewayModes.Live,
                TestMerchantId = "10000100",
                TestMerchantKey = "46f0cd694581a",
                TestPassphrase = "test-pass",
                LiveMerchantId = "20000200",
                LiveMerchantKey = "live-merchant-key",
                LivePassphrase = "live-pass"
            }
        });

        var tempModeFile = Path.Combine(Path.GetTempPath(), $"gw-modes-{Guid.NewGuid():N}.json");
        try
        {
            var modeStore = new PaymentGatewayModeStore(billingOpts, NullLogger<PaymentGatewayModeStore>.Instance, tempModeFile);
            var gateway = new PlatformPaymentGateway(
                null!,
                billingOpts,
                modeStore,
                NullLogger<PlatformPaymentGateway>.Instance);

            // Initial state: Yoco=Test, PayFast=Live (isolated from each other)
            gateway.ActiveYocoMode.ShouldBe(PaymentGatewayModes.Test);
            gateway.ActiveYocoPublicKey.ShouldBe("pk_test_1234567890abcd");
            gateway.ActivePayFastMode.ShouldBe(PaymentGatewayModes.Live);

            var payment = new SubscriptionPayment { Id = 10, Amount = 799m, Currency = "ZAR", Description = "Growth", IdempotencyKey = "k1" };
            var sub = new ClientSubscription { OwnerName = "Ahmed", OwnerEmail = "a@b.com" };

            var livePf = gateway.BuildPayFastCheckout(payment, sub, "https://r/ok", "https://r/no", "https://r/itn");
            livePf.PayFastActionUrl.ShouldBe("https://www.payfast.co.za/eng/process");
            livePf.PayFastFields!["merchant_id"].ShouldBe("20000200");

            // Admin toggles Yoco to Live and PayFast to Test
            modeStore.SetModes(PaymentGatewayModes.Live, PaymentGatewayModes.Test);
            gateway.ActiveYocoMode.ShouldBe(PaymentGatewayModes.Live);
            gateway.ActiveYocoPublicKey.ShouldBe("pk_live_9876543210wxyz");
            gateway.ActivePayFastMode.ShouldBe(PaymentGatewayModes.Test);

            var testPf = gateway.BuildPayFastCheckout(payment, sub, "https://r/ok", "https://r/no", "https://r/itn");
            testPf.PayFastActionUrl.ShouldBe("https://sandbox.payfast.co.za/eng/process");
            testPf.PayFastFields!["merchant_id"].ShouldBe("10000100");

            // Reloading store from persisted file preserves admin toggle across restarts
            var reloaded = new PaymentGatewayModeStore(billingOpts, NullLogger<PaymentGatewayModeStore>.Instance, tempModeFile);
            reloaded.GetYocoMode().ShouldBe(PaymentGatewayModes.Live);
            reloaded.GetPayFastMode().ShouldBe(PaymentGatewayModes.Test);

            // Status masks secrets safely
            var status = gateway.GetGatewaysStatus();
            status.Yoco.TestSecretKeyPreview.ShouldNotBeNull();
            status.Yoco.TestSecretKeyPreview.ShouldNotContain("1234567890");
            status.Yoco.LiveConfigured.ShouldBeTrue();
            status.PayFast.TestConfigured.ShouldBeTrue();
        }
        finally
        {
            if (File.Exists(tempModeFile)) File.Delete(tempModeFile);
        }
    }
}
