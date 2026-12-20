using System.Globalization;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using RestRunPlatform.Application.Common.Interfaces;
using RestRunPlatform.Application.Common.Models;
using RestRunPlatform.Domain.Entities;

namespace RestRunPlatform.Infrastructure.Services;

/// <summary>
/// Platform-level billing gateway for RestRun subscription revenue via isolated Yoco &amp; PayFast (ZAR) configs,
/// each supporting independent Test and Live credentials toggled by the admin at runtime.
/// </summary>
public sealed class PlatformPaymentGateway(
    IHttpClientFactory httpClientFactory,
    IOptions<PlatformBillingOptions> options,
    IPaymentGatewayModeStore modeStore,
    ILogger<PlatformPaymentGateway> logger) : IPlatformPaymentGateway
{
    public const string HttpClientName = "PlatformBilling";

    private PlatformBillingOptions Opts => options.Value;

    public string ActiveYocoMode => modeStore.GetYocoMode();
    public string ActivePayFastMode => modeStore.GetPayFastMode();

    public string? ActiveYocoPublicKey => ResolveYocoKeys(ActiveYocoMode).PublicKey;

    public bool IsYocoConfigured => !string.IsNullOrWhiteSpace(ResolveYocoKeys(ActiveYocoMode).SecretKey);

    public bool IsPayFastConfigured
    {
        get
        {
            var pf = ResolvePayFastKeys(ActivePayFastMode);
            return !string.IsNullOrWhiteSpace(pf.MerchantId) && !string.IsNullOrWhiteSpace(pf.MerchantKey);
        }
    }

    public bool AllowDemoCheckout => Opts.AllowDemoCheckout;

    public PaymentGatewaysStatusDto GetGatewaysStatus()
    {
        var yocoMode = ActiveYocoMode;
        var yocoTest = ResolveYocoKeys(PaymentGatewayModes.Test);
        var yocoLive = ResolveYocoKeys(PaymentGatewayModes.Live);

        var pfMode = ActivePayFastMode;
        var pfTest = ResolvePayFastKeys(PaymentGatewayModes.Test);
        var pfLive = ResolvePayFastKeys(PaymentGatewayModes.Live);

        var yocoTestConfigured = !string.IsNullOrWhiteSpace(yocoTest.SecretKey);
        var yocoLiveConfigured = !string.IsNullOrWhiteSpace(yocoLive.SecretKey);

        var pfTestConfigured = !string.IsNullOrWhiteSpace(pfTest.MerchantId) && !string.IsNullOrWhiteSpace(pfTest.MerchantKey);
        var pfLiveConfigured = !string.IsNullOrWhiteSpace(pfLive.MerchantId) && !string.IsNullOrWhiteSpace(pfLive.MerchantKey);

        return new PaymentGatewaysStatusDto(
            Yoco: new YocoGatewayStatusDto(
                ActiveMode: yocoMode,
                ActiveModeConfigured: yocoMode == PaymentGatewayModes.Live ? yocoLiveConfigured : yocoTestConfigured,
                TestConfigured: yocoTestConfigured,
                LiveConfigured: yocoLiveConfigured,
                TestPublicKeyPreview: MaskKey(yocoTest.PublicKey),
                TestSecretKeyPreview: MaskKey(yocoTest.SecretKey),
                LivePublicKeyPreview: MaskKey(yocoLive.PublicKey),
                LiveSecretKeyPreview: MaskKey(yocoLive.SecretKey)),
            PayFast: new PayFastGatewayStatusDto(
                ActiveMode: pfMode,
                ActiveModeConfigured: pfMode == PaymentGatewayModes.Live ? pfLiveConfigured : pfTestConfigured,
                TestConfigured: pfTestConfigured,
                LiveConfigured: pfLiveConfigured,
                TestMerchantIdPreview: MaskKey(pfTest.MerchantId),
                LiveMerchantIdPreview: MaskKey(pfLive.MerchantId)),
            AllowDemoCheckout: AllowDemoCheckout);
    }

    public async Task<HostedCheckoutResult> CreateYocoCheckoutAsync(
        SubscriptionPayment payment,
        string successUrl,
        string cancelUrl,
        CancellationToken cancellationToken)
    {
        var activeMode = ActiveYocoMode;
        var (_, secretKey, apiBaseUrl) = ResolveYocoKeys(activeMode);

        if (string.IsNullOrWhiteSpace(secretKey))
        {
            if (AllowDemoCheckout)
            {
                return new HostedCheckoutResult("demo", null, $"demo-{payment.IdempotencyKey}", null, null);
            }

            throw new InvalidOperationException($"Yoco {activeMode} secret key is not configured on this server.");
        }

        var client = httpClientFactory.CreateClient(HttpClientName);
        using var request = new HttpRequestMessage(
            HttpMethod.Post,
            $"{apiBaseUrl.TrimEnd('/')}/api/checkouts");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", secretKey);
        request.Headers.Add("Idempotency-Key", payment.IdempotencyKey);
        request.Content = JsonContent.Create(new
        {
            amount = (int)Math.Round(payment.Amount * 100m, MidpointRounding.AwayFromZero),
            currency = payment.Currency,
            successUrl,
            cancelUrl,
            failureUrl = cancelUrl,
            metadata = new
            {
                paymentId = payment.Id,
                subscriptionId = payment.ClientSubscriptionId,
                description = payment.Description,
                gatewayMode = activeMode
            }
        });

        using var response = await client.SendAsync(request, cancellationToken);
        var body = await response.Content.ReadAsStringAsync(cancellationToken);
        if (!response.IsSuccessStatusCode)
        {
            logger.LogWarning("Yoco ({Mode}) checkout creation failed ({Status}): {Body}", activeMode, (int)response.StatusCode, body);
            throw new InvalidOperationException("Unable to initiate Yoco checkout. Please try again.");
        }

        using var doc = JsonDocument.Parse(body);
        var checkoutId = doc.RootElement.TryGetProperty("id", out var idEl) ? idEl.GetString() : null;
        var redirectUrl = doc.RootElement.TryGetProperty("redirectUrl", out var urlEl) ? urlEl.GetString() : null;

        return new HostedCheckoutResult("yoco", redirectUrl, checkoutId, null, null);
    }

    public async Task<bool> VerifyYocoCheckoutPaidAsync(string checkoutId, CancellationToken cancellationToken)
    {
        var (_, secretKey, apiBaseUrl) = ResolveYocoKeys(ActiveYocoMode);
        if (string.IsNullOrWhiteSpace(secretKey) || string.IsNullOrWhiteSpace(checkoutId))
        {
            return false;
        }

        var client = httpClientFactory.CreateClient(HttpClientName);
        using var request = new HttpRequestMessage(
            HttpMethod.Get,
            $"{apiBaseUrl.TrimEnd('/')}/api/checkouts/{Uri.EscapeDataString(checkoutId)}");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", secretKey);

        using var response = await client.SendAsync(request, cancellationToken);
        if (!response.IsSuccessStatusCode)
        {
            return false;
        }

        using var doc = JsonDocument.Parse(await response.Content.ReadAsStringAsync(cancellationToken));
        var status = doc.RootElement.TryGetProperty("status", out var s) ? s.GetString() : null;
        return string.Equals(status, "completed", StringComparison.OrdinalIgnoreCase)
            || string.Equals(status, "succeeded", StringComparison.OrdinalIgnoreCase);
    }

    public HostedCheckoutResult BuildPayFastCheckout(
        SubscriptionPayment payment,
        ClientSubscription subscription,
        string returnUrl,
        string cancelUrl,
        string notifyUrl)
    {
        var activeMode = ActivePayFastMode;
        var (merchantId, merchantKey, passphrase, isSandbox) = ResolvePayFastKeys(activeMode);

        if (string.IsNullOrWhiteSpace(merchantId) || string.IsNullOrWhiteSpace(merchantKey))
        {
            if (AllowDemoCheckout)
            {
                return new HostedCheckoutResult("demo", null, $"demo-{payment.IdempotencyKey}", null, null);
            }

            throw new InvalidOperationException($"PayFast {activeMode} credentials are not configured on this server.");
        }

        var fields = new Dictionary<string, string>
        {
            ["merchant_id"] = merchantId,
            ["merchant_key"] = merchantKey,
            ["return_url"] = returnUrl,
            ["cancel_url"] = cancelUrl,
            ["notify_url"] = notifyUrl,
            ["name_first"] = subscription.OwnerName,
            ["email_address"] = subscription.OwnerEmail,
            ["m_payment_id"] = payment.Id.ToString(CultureInfo.InvariantCulture),
            ["amount"] = payment.Amount.ToString("0.00", CultureInfo.InvariantCulture),
            ["item_name"] = payment.Description
        };

        fields["signature"] = ComputePayFastSignature(fields, passphrase);

        var actionUrl = isSandbox
            ? "https://sandbox.payfast.co.za/eng/process"
            : "https://www.payfast.co.za/eng/process";

        return new HostedCheckoutResult("payfast", null, payment.IdempotencyKey, actionUrl, fields);
    }

    public bool VerifyPayFastItnSignature(IReadOnlyDictionary<string, string> formFields)
    {
        if (!formFields.TryGetValue("signature", out var received) || string.IsNullOrWhiteSpace(received))
        {
            return false;
        }

        var (_, _, passphrase, _) = ResolvePayFastKeys(ActivePayFastMode);
        var expected = ComputePayFastSignature(formFields, passphrase);
        return CryptographicOperations.FixedTimeEquals(
            Encoding.ASCII.GetBytes(expected.ToLowerInvariant()),
            Encoding.ASCII.GetBytes(received.Trim().ToLowerInvariant()));
    }

    public static string ComputePayFastSignature(IReadOnlyDictionary<string, string> fields, string? passphrase)
    {
        var sb = new StringBuilder();
        foreach (var kv in fields)
        {
            if (string.Equals(kv.Key, "signature", StringComparison.OrdinalIgnoreCase)
                || string.IsNullOrEmpty(kv.Value))
            {
                continue;
            }

            if (sb.Length > 0)
            {
                sb.Append('&');
            }

            sb.Append(kv.Key).Append('=').Append(UrlEncodePayFast(kv.Value));
        }

        if (!string.IsNullOrWhiteSpace(passphrase))
        {
            if (sb.Length > 0)
            {
                sb.Append('&');
            }

            sb.Append("passphrase=").Append(UrlEncodePayFast(passphrase));
        }

        var hash = MD5.HashData(Encoding.UTF8.GetBytes(sb.ToString()));
        return Convert.ToHexString(hash).ToLowerInvariant();
    }

    private (string? PublicKey, string? SecretKey, string ApiBaseUrl) ResolveYocoKeys(string mode)
    {
        var yoco = Opts.Yoco ?? new YocoBillingOptions();
        var apiBaseUrl = !string.IsNullOrWhiteSpace(yoco.ApiBaseUrl)
            ? yoco.ApiBaseUrl
            : (!string.IsNullOrWhiteSpace(Opts.YocoApiBaseUrl) ? Opts.YocoApiBaseUrl : "https://payments.yoco.com");

        if (string.Equals(mode, PaymentGatewayModes.Live, StringComparison.OrdinalIgnoreCase))
        {
            var pub = !string.IsNullOrWhiteSpace(yoco.LivePublicKey) ? yoco.LivePublicKey.Trim() : NullIfEmpty(Opts.YocoPublicKey);
            var sec = !string.IsNullOrWhiteSpace(yoco.LiveSecretKey) ? yoco.LiveSecretKey.Trim() : NullIfEmpty(Opts.YocoSecretKey);
            return (pub, sec, apiBaseUrl);
        }

        var testPub = !string.IsNullOrWhiteSpace(yoco.TestPublicKey) ? yoco.TestPublicKey.Trim() : NullIfEmpty(Opts.YocoPublicKey);
        var testSec = !string.IsNullOrWhiteSpace(yoco.TestSecretKey) ? yoco.TestSecretKey.Trim() : NullIfEmpty(Opts.YocoSecretKey);
        return (testPub, testSec, apiBaseUrl);
    }

    private (string? MerchantId, string? MerchantKey, string? Passphrase, bool IsSandbox) ResolvePayFastKeys(string mode)
    {
        var pf = Opts.PayFast ?? new PayFastBillingOptions();

        if (string.Equals(mode, PaymentGatewayModes.Live, StringComparison.OrdinalIgnoreCase))
        {
            var id = !string.IsNullOrWhiteSpace(pf.LiveMerchantId) ? pf.LiveMerchantId.Trim() : NullIfEmpty(Opts.PayFastMerchantId);
            var key = !string.IsNullOrWhiteSpace(pf.LiveMerchantKey) ? pf.LiveMerchantKey.Trim() : NullIfEmpty(Opts.PayFastMerchantKey);
            var pass = !string.IsNullOrWhiteSpace(pf.LivePassphrase) ? pf.LivePassphrase.Trim() : NullIfEmpty(Opts.PayFastPassphrase);
            return (id, key, pass, false);
        }

        var testId = !string.IsNullOrWhiteSpace(pf.TestMerchantId) ? pf.TestMerchantId.Trim() : NullIfEmpty(Opts.PayFastMerchantId);
        var testKey = !string.IsNullOrWhiteSpace(pf.TestMerchantKey) ? pf.TestMerchantKey.Trim() : NullIfEmpty(Opts.PayFastMerchantKey);
        var testPass = !string.IsNullOrWhiteSpace(pf.TestPassphrase) ? pf.TestPassphrase.Trim() : NullIfEmpty(Opts.PayFastPassphrase);
        return (testId, testKey, testPass, true);
    }

    private static string? NullIfEmpty(string? value) =>
        string.IsNullOrWhiteSpace(value) ? null : value.Trim();

    private static string? MaskKey(string? value)
    {
        if (string.IsNullOrWhiteSpace(value))
        {
            return null;
        }

        var trimmed = value.Trim();
        if (trimmed.Length <= 8)
        {
            return new string('*', trimmed.Length);
        }

        var prefixLen = Math.Min(8, trimmed.Length - 4);
        return $"{trimmed[..prefixLen]}…{trimmed[^4..]}";
    }

    private static string UrlEncodePayFast(string value) =>
        Uri.EscapeDataString(value).Replace("%20", "+");
}
