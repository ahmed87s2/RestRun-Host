using System.Text.Json;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using RestRunPlatform.Application.Common.Interfaces;
using RestRunPlatform.Application.Common.Models;

namespace RestRunPlatform.Infrastructure.Services;

/// <summary>
/// Thread-safe runtime store for active Test/Live modes per payment gateway,
/// persisted to App_Data/payment-gateway-modes.json so admin toggles survive IIS recycles.
/// </summary>
public sealed class PaymentGatewayModeStore : IPaymentGatewayModeStore
{
    private sealed record PersistedModes(string YocoMode, string PayFastMode);

    private readonly object _sync = new();
    private readonly string _stateFilePath;
    private readonly ILogger<PaymentGatewayModeStore> _logger;
    private string _yocoMode;
    private string _payFastMode;

    public PaymentGatewayModeStore(
        IOptions<PlatformBillingOptions> options,
        ILogger<PaymentGatewayModeStore> logger,
        string? customStateFilePath = null)
    {
        _logger = logger;
        var opts = options.Value;

        _yocoMode = PaymentGatewayModes.Normalize(opts.Yoco?.Mode);
        _payFastMode = !string.IsNullOrWhiteSpace(opts.PayFast?.Mode)
            ? PaymentGatewayModes.Normalize(opts.PayFast.Mode)
            : opts.PayFastSandbox == false ? PaymentGatewayModes.Live : PaymentGatewayModes.Test;

        _stateFilePath = customStateFilePath
            ?? Path.Combine(AppContext.BaseDirectory, "App_Data", "payment-gateway-modes.json");

        LoadPersistedOverrides();
    }

    public string GetYocoMode()
    {
        lock (_sync)
        {
            return _yocoMode;
        }
    }

    public string GetPayFastMode()
    {
        lock (_sync)
        {
            return _payFastMode;
        }
    }

    public void SetModes(string? yocoMode, string? payFastMode)
    {
        lock (_sync)
        {
            if (!string.IsNullOrWhiteSpace(yocoMode))
            {
                _yocoMode = PaymentGatewayModes.Normalize(yocoMode);
            }

            if (!string.IsNullOrWhiteSpace(payFastMode))
            {
                _payFastMode = PaymentGatewayModes.Normalize(payFastMode);
            }

            PersistLocked();
        }
    }

    private void LoadPersistedOverrides()
    {
        try
        {
            if (!File.Exists(_stateFilePath))
            {
                return;
            }

            var json = File.ReadAllText(_stateFilePath);
            var persisted = JsonSerializer.Deserialize<PersistedModes>(json);
            if (persisted is null)
            {
                return;
            }

            if (PaymentGatewayModes.IsValid(persisted.YocoMode))
            {
                _yocoMode = PaymentGatewayModes.Normalize(persisted.YocoMode);
            }

            if (PaymentGatewayModes.IsValid(persisted.PayFastMode))
            {
                _payFastMode = PaymentGatewayModes.Normalize(persisted.PayFastMode);
            }
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Could not load persisted payment gateway modes from {Path}; using configured defaults.", _stateFilePath);
        }
    }

    private void PersistLocked()
    {
        try
        {
            var dir = Path.GetDirectoryName(_stateFilePath);
            if (!string.IsNullOrWhiteSpace(dir))
            {
                Directory.CreateDirectory(dir);
            }

            var json = JsonSerializer.Serialize(
                new PersistedModes(_yocoMode, _payFastMode),
                new JsonSerializerOptions { WriteIndented = true });
            File.WriteAllText(_stateFilePath, json);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Could not persist payment gateway modes to {Path}; active in memory only.", _stateFilePath);
        }
    }
}
