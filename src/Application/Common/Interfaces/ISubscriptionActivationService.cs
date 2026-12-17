using RestRunPlatform.Application.Common.Models;
using RestRunPlatform.Domain.Entities;

namespace RestRunPlatform.Application.Common.Interfaces;

public interface ISubscriptionActivationService
{
    SignedLicensePayload BuildLicensePayload(ClientSubscription subscription, DateTime nowUtc);
    Task<ClientSubscription?> MarkPaymentPaidAsync(int paymentId, string? externalReference, CancellationToken cancellationToken);
}
