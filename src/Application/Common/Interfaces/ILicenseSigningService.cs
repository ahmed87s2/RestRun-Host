using RestRunPlatform.Application.Common.Models;

namespace RestRunPlatform.Application.Common.Interfaces;

public interface ILicenseSigningService
{
    string SignPayload(SignedLicensePayload payload);
    string GetPublicKeyPem();
    bool VerifyToken(string token, out SignedLicensePayload? payload);
}
