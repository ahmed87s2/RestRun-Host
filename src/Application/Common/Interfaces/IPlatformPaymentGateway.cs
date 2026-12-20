using RestRunPlatform.Application.Common.Models;
using RestRunPlatform.Domain.Entities;

namespace RestRunPlatform.Application.Common.Interfaces;

public sealed record HostedCheckoutResult(
    string Mode,
    string? RedirectUrl,
    string? ExternalCheckoutId,
    string? PayFastActionUrl,
    Dictionary<string, string>? PayFastFields);

public interface IPaymentGatewayModeStore
{
    string GetYocoMode();
    string GetPayFastMode();
    void SetModes(string? yocoMode, string? payFastMode);
}

public interface IPlatformPaymentGateway
{
    bool IsYocoConfigured { get; }
    bool IsPayFastConfigured { get; }
    bool AllowDemoCheckout { get; }
    string ActiveYocoMode { get; }
    string ActivePayFastMode { get; }
    string? ActiveYocoPublicKey { get; }

    PaymentGatewaysStatusDto GetGatewaysStatus();

    Task<HostedCheckoutResult> CreateYocoCheckoutAsync(
        SubscriptionPayment payment,
        string successUrl,
        string cancelUrl,
        CancellationToken cancellationToken);

    Task<bool> VerifyYocoCheckoutPaidAsync(string checkoutId, CancellationToken cancellationToken);

    HostedCheckoutResult BuildPayFastCheckout(
        SubscriptionPayment payment,
        ClientSubscription subscription,
        string returnUrl,
        string cancelUrl,
        string notifyUrl);

    bool VerifyPayFastItnSignature(IReadOnlyDictionary<string, string> formFields);
}
