using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using RestRunPlatform.Application.Common.Interfaces;
using RestRunPlatform.Application.Common.Models;

namespace RestRunPlatform.Infrastructure.Services;

/// <summary>
/// Signs and verifies license tokens using RSA-SHA256 in the exact
/// <c>base64url(payload).base64url(signature)</c> format verified by RestRun POS.
/// </summary>
public sealed class RsaLicenseSigningService : ILicenseSigningService, IDisposable
{
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        PropertyNameCaseInsensitive = true
    };

    private readonly RSA _rsa;
    private readonly string _publicKeyPem;

    public RsaLicenseSigningService(
        IOptions<LicenseSigningOptions> options,
        ILogger<RsaLicenseSigningService> logger)
    {
        _rsa = RSA.Create();
        var configuredPem = options.Value.PrivateKeyPem;

        if (!string.IsNullOrWhiteSpace(configuredPem))
        {
            _rsa.ImportFromPem(configuredPem);
        }
        else
        {
            _rsa.KeySize = 2048;
            logger.LogWarning(
                "LicenseSigning:PrivateKeyPem is not configured. Using an ephemeral RSA-2048 keypair for development.");
        }

        _publicKeyPem = _rsa.ExportSubjectPublicKeyInfoPem();
    }

    public string GetPublicKeyPem() => _publicKeyPem;

    public string SignPayload(SignedLicensePayload payload)
    {
        var json = JsonSerializer.Serialize(payload, JsonOptions);
        var payloadBytes = Encoding.UTF8.GetBytes(json);
        var signature = _rsa.SignData(payloadBytes, HashAlgorithmName.SHA256, RSASignaturePadding.Pkcs1);
        return $"{Base64UrlEncode(payloadBytes)}.{Base64UrlEncode(signature)}";
    }

    public bool VerifyToken(string token, out SignedLicensePayload? payload)
    {
        payload = null;
        if (string.IsNullOrWhiteSpace(token))
        {
            return false;
        }

        var parts = token.Trim().Split('.');
        if (parts.Length != 2)
        {
            return false;
        }

        try
        {
            var payloadBytes = Base64UrlDecode(parts[0]);
            var signatureBytes = Base64UrlDecode(parts[1]);
            if (!_rsa.VerifyData(payloadBytes, signatureBytes, HashAlgorithmName.SHA256, RSASignaturePadding.Pkcs1))
            {
                return false;
            }

            payload = JsonSerializer.Deserialize<SignedLicensePayload>(payloadBytes, JsonOptions);
            return payload is not null && !string.IsNullOrWhiteSpace(payload.TenantKey);
        }
        catch
        {
            return false;
        }
    }

    public void Dispose() => _rsa.Dispose();

    private static string Base64UrlEncode(byte[] bytes) =>
        Convert.ToBase64String(bytes).TrimEnd('=').Replace('+', '-').Replace('/', '_');

    private static byte[] Base64UrlDecode(string input)
    {
        var padded = input.Replace('-', '+').Replace('_', '/');
        switch (padded.Length % 4)
        {
            case 2: padded += "=="; break;
            case 3: padded += "="; break;
        }
        return Convert.FromBase64String(padded);
    }
}
