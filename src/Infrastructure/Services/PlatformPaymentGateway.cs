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
/// Platform-level billing gateway for RestRun subscription revenue via Yoco &amp; PayFast (ZAR).
/// </summary>
public sealed class PlatformPaymentGateway(
    IHttpClientFactory httpClientFactory,
    IOptions<PlatformBillingOptions> options,
    ILogger<PlatformPaymentGateway> logger) : IPlatformPaymentGateway
{
    public const string HttpClientName = "PlatformBilling";

    private PlatformBillingOptions Opts => options.Value;

    public bool IsYocoConfigured => !string.IsNullOrWhiteSpace(Opts.YocoSecretKey);

    public bool IsPayFastConfigured =>
        !string.IsNullOrWhiteSpace(Opts.PayFastMerchantId)
        && !string.IsNullOrWhiteSpace(Opts.PayFastMerchantKey);

    public bool AllowDemoCheckout => Opts.AllowDemoCheckout;

    public async Task<HostedCheckoutResult> CreateYocoCheckoutAsync(
        SubscriptionPayment payment,
        string successUrl,
        string cancelUrl,
        CancellationToken cancellationToken)
    {
        if (!IsYocoConfigured)
        {
            if (AllowDemoCheckout)
            {
                return new HostedCheckoutResult("demo", null, $"demo-{payment.IdempotencyKey}", null, null);
            }

            throw new InvalidOperationException("Yoco checkout is not configured on this server.");
        }

        var client = httpClientFactory.CreateClient(HttpClientName);
        using var request = new HttpRequestMessage(
            HttpMethod.Post,
            $"{Opts.YocoApiBaseUrl.TrimEnd('/')}/api/checkouts");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", Opts.YocoSecretKey);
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
                description = payment.Description
            }
        });

        using var response = await client.SendAsync(request, cancellationToken);
        var body = await response.Content.ReadAsStringAsync(cancellationToken);
        if (!response.IsSuccessStatusCode)
        {
            logger.LogWarning("Yoco checkout creation failed ({Status}): {Body}", (int)response.StatusCode, body);
            throw new InvalidOperationException("Unable to initiate Yoco checkout. Please try again.");
        }

        using var doc = JsonDocument.Parse(body);
        var checkoutId = doc.RootElement.TryGetProperty("id", out var idEl) ? idEl.GetString() : null;
        var redirectUrl = doc.RootElement.TryGetProperty("redirectUrl", out var urlEl) ? urlEl.GetString() : null;

        return new HostedCheckoutResult("yoco", redirectUrl, checkoutId, null, null);
    }

    public async Task<bool> VerifyYocoCheckoutPaidAsync(string checkoutId, CancellationToken cancellationToken)
    {
        if (!IsYocoConfigured || string.IsNullOrWhiteSpace(checkoutId))
        {
            return false;
        }

        var client = httpClientFactory.CreateClient(HttpClientName);
        using var request = new HttpRequestMessage(
            HttpMethod.Get,
            $"{Opts.YocoApiBaseUrl.TrimEnd('/')}/api/checkouts/{Uri.EscapeDataString(checkoutId)}");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", Opts.YocoSecretKey);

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
        if (!IsPayFastConfigured)
        {
            if (AllowDemoCheckout)
            {
                return new HostedCheckoutResult("demo", null, $"demo-{payment.IdempotencyKey}", null, null);
            }

            throw new InvalidOperationException("PayFast checkout is not configured on this server.");
        }

        var fields = new Dictionary<string, string>
        {
            ["merchant_id"] = Opts.PayFastMerchantId!,
            ["merchant_key"] = Opts.PayFastMerchantKey!,
            ["return_url"] = returnUrl,
            ["cancel_url"] = cancelUrl,
            ["notify_url"] = notifyUrl,
            ["name_first"] = subscription.OwnerName,
            ["email_address"] = subscription.OwnerEmail,
            ["m_payment_id"] = payment.Id.ToString(CultureInfo.InvariantCulture),
            ["amount"] = payment.Amount.ToString("0.00", CultureInfo.InvariantCulture),
            ["item_name"] = payment.Description
        };

        fields["signature"] = ComputePayFastSignature(fields, Opts.PayFastPassphrase);

        var actionUrl = Opts.PayFastSandbox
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

        var expected = ComputePayFastSignature(formFields, Opts.PayFastPassphrase);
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

    private static string UrlEncodePayFast(string value)
    {
        var encoded = Uri.EscapeDataString(value).Replace("%20", "+");
        // PayFast expects uppercase hex in percent-encoded sequences (Uri.EscapeDataString already produces uppercase).
        return encoded;
    }
}
