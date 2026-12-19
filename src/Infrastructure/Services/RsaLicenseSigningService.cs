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
/// <c>base64url(payload).base64url(signature)</c> format verified by RestRun POS
/// (signing the ASCII bytes of the base64url payload segment).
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
        else if (!TryLoadOrCreatePersistedKey(_rsa, logger))
        {
            _rsa.KeySize = 2048;
            logger.LogWarning(
                "LicenseSigning:PrivateKeyPem is not configured and persistent key storage was unavailable. Using an ephemeral RSA-2048 keypair.");
        }

        _publicKeyPem = _rsa.ExportSubjectPublicKeyInfoPem();
    }

    public string GetPublicKeyPem() => _publicKeyPem;

    public string SignPayload(SignedLicensePayload payload)
    {
        var jsonBytes = JsonSerializer.SerializeToUtf8Bytes(payload, JsonOptions);
        var encodedPayload = Base64UrlEncode(jsonBytes);
        var dataToSign = Encoding.ASCII.GetBytes(encodedPayload);
        var signature = _rsa.SignData(dataToSign, HashAlgorithmName.SHA256, RSASignaturePadding.Pkcs1);
        return $"{encodedPayload}.{Base64UrlEncode(signature)}";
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
            var dataToVerify = Encoding.ASCII.GetBytes(parts[0]);
            if (!_rsa.VerifyData(dataToVerify, signatureBytes, HashAlgorithmName.SHA256, RSASignaturePadding.Pkcs1))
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

    private static bool TryLoadOrCreatePersistedKey(RSA rsa, ILogger logger)
    {
        try
        {
            var keyDir = Path.Combine(AppContext.BaseDirectory, "App_Data");
            var keyPath = Path.Combine(keyDir, "license-signing-key.pem");

            if (File.Exists(keyPath))
            {
                var existingPem = File.ReadAllText(keyPath);
                if (!string.IsNullOrWhiteSpace(existingPem))
                {
                    rsa.ImportFromPem(existingPem);
                    return true;
                }
            }

            Directory.CreateDirectory(keyDir);
            rsa.KeySize = 2048;
            var generatedPem = rsa.ExportPkcs8PrivateKeyPem();
            File.WriteAllText(keyPath, generatedPem);
            logger.LogInformation(
                "LicenseSigning:PrivateKeyPem was empty. Generated and persisted a stable RSA-2048 signing key at {KeyPath}.",
                keyPath);
            return true;
        }
        catch (Exception ex)
        {
            logger.LogWarning(ex, "Could not load or persist fallback RSA signing key in App_Data.");
            return false;
        }
    }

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
