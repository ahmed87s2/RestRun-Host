import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { PaymentGatewaysStatus, PlatformApiService } from '../../platform-api.service';
import { AuthService } from '../../../api-authorization/auth.service';

type SettingsSection = 'payments' | 'security';

@Component({
  standalone: true,
  imports: [CommonModule, RouterModule],
  selector: 'app-admin-settings',
  template: `
    <div class="st-wrap">
      <header class="st-page-head">
        <div>
          <h1>Platform Settings</h1>
          <p class="muted">Configure isolated Yoco &amp; PayFast billing gateways and control-plane preferences.</p>
        </div>
      </header>

      <div class="st-layout">
        <!-- Sidebar -->
        <aside class="st-sidebar">
          <div class="st-sidebar-brand">
            <div class="st-sidebar-icon" aria-hidden="true">⚙</div>
            <div>
              <div class="st-sidebar-title">Control Plane</div>
              <div class="st-sidebar-sub">RestRun-Host settings</div>
            </div>
          </div>

          <nav class="st-nav" aria-label="Settings sections">
            <span class="st-nav-group-label">Billing &amp; Payments</span>
            <button
              type="button"
              class="st-nav-item surface-btn"
              [class.active]="activeSection() === 'payments'"
              (click)="activeSection.set('payments')"
            >
              <span>Payment Gateways</span>
              <span class="st-arrow">›</span>
            </button>

            <span class="st-nav-group-label">Platform &amp; Access</span>
            <button
              type="button"
              class="st-nav-item surface-btn"
              [class.active]="activeSection() === 'security'"
              (click)="activeSection.set('security')"
            >
              <span>Security &amp; Licensing</span>
              <span class="st-arrow">›</span>
            </button>

            @if (auth.hasAnyPermission('Users.View', 'Roles.View')) {
              <a routerLink="/admin/users" class="st-nav-link">
                <span>Users, Roles &amp; Permissions</span>
                <span class="st-arrow">↗</span>
              </a>
            }
          </nav>
        </aside>

        <!-- Content -->
        <section class="st-content">
          @if (activeSection() === 'payments') {
            <article class="st-panel">
              <header class="st-panel-head">
                <div>
                  <h2>Payment Gateways</h2>
                  <p class="muted">
                    Yoco and PayFast configurations are completely isolated. Toggle each gateway independently between Test and Live keys without restarting the server.
                  </p>
                </div>
              </header>

              @if (loading()) {
                <p aria-busy="true">Loading payment gateway configuration...</p>
              } @else if (error()) {
                <p class="st-error">{{ error() }}</p>
              } @else if (gateways(); as gw) {
                @if (gatewayMessage()) {
                  <div class="st-toast">{{ gatewayMessage() }}</div>
                }

                <div class="gw-grid">
                  <!-- YOCO -->
                  <div class="gw-card">
                    <div class="gw-card-head">
                      <div>
                        <span class="gw-kicker">Isolated Gateway · Yoco</span>
                        <h3>Yoco Checkout</h3>
                      </div>
                      <span class="mode-badge" [class.live]="gw.yoco.activeMode === 'Live'" [class.test]="gw.yoco.activeMode === 'Test'">
                        {{ gw.yoco.activeMode === 'Live' ? 'LIVE KEYS' : 'TEST KEYS' }}
                      </span>
                    </div>

                    <div class="mode-toggle" role="group" aria-label="Yoco mode toggle">
                      <button
                        type="button"
                        class="surface-btn toggle-opt"
                        [class.active]="gw.yoco.activeMode === 'Test'"
                        [disabled]="savingGateway() || !canEditGateways"
                        (click)="setYocoMode('Test')"
                      >
                        Test Keys
                      </button>
                      <button
                        type="button"
                        class="surface-btn toggle-opt"
                        [class.active]="gw.yoco.activeMode === 'Live'"
                        [disabled]="savingGateway() || !canEditGateways"
                        (click)="setYocoMode('Live')"
                      >
                        Live Keys
                      </button>
                    </div>

                    <div class="key-rows">
                      <div class="key-row">
                        <span>Test Public Key</span>
                        <span class="key-state" [class.ok]="!!gw.yoco.testPublicKeyPreview">
                          {{ gw.yoco.testPublicKeyPreview || 'Not set' }}
                        </span>
                      </div>
                      <div class="key-row">
                        <span>Test Secret Key</span>
                        <span class="key-state" [class.ok]="gw.yoco.testConfigured">
                          {{ gw.yoco.testConfigured ? (gw.yoco.testSecretKeyPreview || 'Configured') : 'Not configured' }}
                        </span>
                      </div>
                      <div class="key-row">
                        <span>Live Public Key</span>
                        <span class="key-state" [class.ok]="!!gw.yoco.livePublicKeyPreview">
                          {{ gw.yoco.livePublicKeyPreview || 'Not set' }}
                        </span>
                      </div>
                      <div class="key-row">
                        <span>Live Secret Key</span>
                        <span class="key-state" [class.ok]="gw.yoco.liveConfigured">
                          {{ gw.yoco.liveConfigured ? (gw.yoco.liveSecretKeyPreview || 'Configured') : 'Not configured' }}
                        </span>
                      </div>
                    </div>

                    @if (!gw.yoco.activeModeConfigured) {
                      <p class="gw-warn">
                        Yoco {{ gw.yoco.activeMode }} secret key is not configured yet{{ gw.allowDemoCheckout ? ' (falling back to Demo checkout)' : '' }}.
                      </p>
                    }
                  </div>

                  <!-- PAYFAST -->
                  <div class="gw-card">
                    <div class="gw-card-head">
                      <div>
                        <span class="gw-kicker">Isolated Gateway · PayFast</span>
                        <h3>PayFast Checkout</h3>
                      </div>
                      <span class="mode-badge" [class.live]="gw.payFast.activeMode === 'Live'" [class.test]="gw.payFast.activeMode === 'Test'">
                        {{ gw.payFast.activeMode === 'Live' ? 'LIVE' : 'TEST / SANDBOX' }}
                      </span>
                    </div>

                    <div class="mode-toggle" role="group" aria-label="PayFast mode toggle">
                      <button
                        type="button"
                        class="surface-btn toggle-opt"
                        [class.active]="gw.payFast.activeMode === 'Test'"
                        [disabled]="savingGateway() || !canEditGateways"
                        (click)="setPayFastMode('Test')"
                      >
                        Test / Sandbox
                      </button>
                      <button
                        type="button"
                        class="surface-btn toggle-opt"
                        [class.active]="gw.payFast.activeMode === 'Live'"
                        [disabled]="savingGateway() || !canEditGateways"
                        (click)="setPayFastMode('Live')"
                      >
                        Live
                      </button>
                    </div>

                    <div class="key-rows">
                      <div class="key-row">
                        <span>Test / Sandbox Merchant</span>
                        <span class="key-state" [class.ok]="gw.payFast.testConfigured">
                          {{ gw.payFast.testConfigured ? (gw.payFast.testMerchantIdPreview || 'Configured') : 'Not configured' }}
                        </span>
                      </div>
                      <div class="key-row">
                        <span>Test Endpoint</span>
                        <span class="key-state">sandbox.payfast.co.za</span>
                      </div>
                      <div class="key-row">
                        <span>Live Merchant</span>
                        <span class="key-state" [class.ok]="gw.payFast.liveConfigured">
                          {{ gw.payFast.liveConfigured ? (gw.payFast.liveMerchantIdPreview || 'Configured') : 'Not configured' }}
                        </span>
                      </div>
                      <div class="key-row">
                        <span>Live Endpoint</span>
                        <span class="key-state">www.payfast.co.za</span>
                      </div>
                    </div>

                    @if (!gw.payFast.activeModeConfigured) {
                      <p class="gw-warn">
                        PayFast {{ gw.payFast.activeMode }} credentials are not configured yet{{ gw.allowDemoCheckout ? ' (falling back to Demo checkout)' : '' }}.
                      </p>
                    }
                  </div>
                </div>

                @if (!canEditGateways) {
                  <p class="muted small-note">You have view-only access. Grant the <code>Settings.PaymentGateways</code> permission to switch modes.</p>
                }

                <details class="config-ref">
                  <summary>Server Configuration Reference (Environment Variables / appsettings.Production.json)</summary>
                  <p class="muted small-note">
                    Secret keys are stored strictly on the server (never exposed to browsers). Set them in IIS / hosting environment variables or <code>appsettings.Production.json</code>:
                  </p>
                  <pre><code>PlatformBilling__Yoco__TestPublicKey=pk_test_...
PlatformBilling__Yoco__TestSecretKey=sk_test_...
PlatformBilling__Yoco__LivePublicKey=pk_live_...
PlatformBilling__Yoco__LiveSecretKey=sk_live_...

PlatformBilling__PayFast__TestMerchantId=...
PlatformBilling__PayFast__TestMerchantKey=...
PlatformBilling__PayFast__TestPassphrase=...
PlatformBilling__PayFast__LiveMerchantId=...
PlatformBilling__PayFast__LiveMerchantKey=...
PlatformBilling__PayFast__LivePassphrase=...
PlatformBilling__AllowDemoCheckout=false</code></pre>
                </details>
              }
            </article>
          }

          @if (activeSection() === 'security') {
            <article class="st-panel">
              <header class="st-panel-head">
                <div>
                  <h2>Security &amp; Licensing</h2>
                  <p class="muted">Overview of control-plane checkout fallback, RSA license signing, and role-based access control.</p>
                </div>
              </header>

              <div class="info-grid">
                <div class="info-card">
                  <h4>Demo Checkout Fallback</h4>
                  <p class="muted">
                    Status:
                    <strong>{{ gateways()?.allowDemoCheckout ? 'Enabled (local/dev fallback)' : 'Disabled (production strict)' }}</strong>
                  </p>
                  <small class="muted">Controlled via <code>PlatformBilling:AllowDemoCheckout</code> on the server.</small>
                </div>

                <div class="info-card">
                  <h4>RSA-SHA256 License Signing</h4>
                  <p class="muted">
                    Every POS license payload is signed server-side and verified offline by client deployments using the persisted key in <code>App_Data/license-signing-key.pem</code> (or <code>LicenseSigning:PrivateKeyPem</code>).
                  </p>
                </div>

                <div class="info-card">
                  <h4>Mode Persistence</h4>
                  <p class="muted">
                    Yoco and PayFast Test/Live selections are persisted to <code>App_Data/payment-gateway-modes.json</code> so toggles survive IIS app-pool recycles.
                  </p>
                </div>

                <div class="info-card">
                  <h4>Access Control (RBAC)</h4>
                  <p class="muted">
                    Manage administrator, billing manager, support, and custom role permissions from the Users &amp; Roles console.
                  </p>
                  @if (auth.hasAnyPermission('Users.View', 'Roles.View')) {
                    <a routerLink="/admin/users" role="button" class="outline small-btn">Open Users &amp; Roles →</a>
                  }
                </div>
              </div>
            </article>
          }
        </section>
      </div>
    </div>
  `,
  styles: [`
    .st-wrap { max-width: 1180px; margin: 2rem auto; padding: 0 1rem 4rem; }
    .st-page-head { margin-bottom: 1.5rem; }
    .st-page-head h1 { margin: 0 0 0.25rem; }
    .muted { color: var(--pico-muted-color); }

    .st-layout { display: grid; grid-template-columns: 260px minmax(0, 1fr); gap: 1.5rem; align-items: start; }
    @media (max-width: 860px) { .st-layout { grid-template-columns: 1fr; } }

    .st-sidebar {
      border: 1px solid var(--restrun-border);
      background: var(--restrun-surface);
      border-radius: 16px;
      padding: 1.1rem;
    }
    .st-sidebar-brand {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      padding-bottom: 0.9rem;
      margin-bottom: 0.9rem;
      border-bottom: 1px solid var(--restrun-border);
    }
    .st-sidebar-icon {
      width: 38px;
      height: 38px;
      border-radius: 10px;
      background: rgba(234, 88, 12, 0.14);
      color: var(--pico-primary);
      display: grid;
      place-items: center;
      font-size: 1.15rem;
      font-weight: 700;
    }
    .st-sidebar-title { font-weight: 700; font-size: 0.95rem; }
    .st-sidebar-sub { font-size: 0.78rem; color: var(--pico-muted-color); }

    .st-nav { display: flex; flex-direction: column; gap: 0.35rem; }
    .st-nav-group-label {
      font-size: 0.7rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: var(--pico-muted-color);
      margin: 0.6rem 0 0.2rem 0.25rem;
    }
    .st-nav-group-label:first-child { margin-top: 0; }
    .st-nav-item, .st-nav-link {
      display: flex;
      align-items: center;
      justify-content: space-between;
      width: 100%;
      padding: 0.58rem 0.8rem;
      border-radius: 10px;
      font-size: 0.88rem;
      font-weight: 600;
      margin: 0;
      text-decoration: none;
      text-align: left;
    }
    .st-nav-link {
      color: var(--restrun-text);
      border: 1px solid transparent;
    }
    .st-nav-link:hover {
      background: var(--restrun-surface-hover);
      border-color: var(--restrun-border);
    }
    .st-arrow { opacity: 0.6; }

    .st-panel {
      margin: 0;
      padding: 1.5rem;
      border-radius: 16px;
      border: 1px solid var(--restrun-border);
      background: var(--restrun-surface);
    }
    .st-panel-head { margin-bottom: 1.25rem; }
    .st-panel-head h2 { margin: 0 0 0.3rem; font-size: 1.3rem; }
    .st-panel-head p { margin: 0; font-size: 0.9rem; }

    .st-toast {
      margin-bottom: 1rem;
      padding: 0.6rem 0.9rem;
      border-radius: 10px;
      background: rgba(22, 163, 74, 0.12);
      border: 1px solid rgba(22, 163, 74, 0.35);
      color: #15803d;
      font-size: 0.88rem;
      font-weight: 600;
    }
    .st-error { color: #dc2626; font-weight: 600; }

    .gw-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1rem; }
    @media (max-width: 720px) { .gw-grid { grid-template-columns: 1fr; } }

    .gw-card {
      padding: 1.2rem;
      border-radius: 14px;
      border: 1px solid var(--restrun-border);
      background: var(--pico-background-color);
      display: flex;
      flex-direction: column;
      gap: 0.85rem;
    }
    .gw-card-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 0.75rem; }
    .gw-card-head h3 { margin: 0.15rem 0 0; font-size: 1.05rem; }
    .gw-kicker { font-size: 0.72rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: var(--pico-muted-color); }

    .mode-badge {
      font-size: 0.7rem;
      font-weight: 800;
      padding: 0.24rem 0.6rem;
      border-radius: 999px;
      letter-spacing: 0.04em;
      white-space: nowrap;
    }
    .mode-badge.test { background: rgba(217, 119, 6, 0.14); color: #b45309; border: 1px solid rgba(217, 119, 6, 0.35); }
    .mode-badge.live { background: rgba(22, 163, 74, 0.14); color: #15803d; border: 1px solid rgba(22, 163, 74, 0.35); }

    .mode-toggle { display: grid; grid-template-columns: 1fr 1fr; gap: 0.5rem; }
    .toggle-opt { margin: 0; padding: 0.48rem 0.75rem; font-size: 0.85rem; font-weight: 600; border-radius: 9px; }

    .key-rows { display: flex; flex-direction: column; gap: 0.25rem; font-size: 0.83rem; }
    .key-row { display: flex; justify-content: space-between; gap: 0.75rem; padding: 0.32rem 0; border-bottom: 1px solid var(--restrun-border); }
    .key-row:last-child { border-bottom: none; }
    .key-state { font-family: "JetBrains Mono", monospace; font-size: 0.77rem; color: var(--pico-muted-color); }
    .key-state.ok { color: #15803d; font-weight: 600; }

    .gw-warn { margin: 0; font-size: 0.8rem; color: #b45309; background: rgba(217, 119, 6, 0.1); padding: 0.48rem 0.7rem; border-radius: 8px; }
    .small-note { font-size: 0.84rem; margin: 0.85rem 0 0.5rem; }

    .config-ref {
      margin-top: 1.25rem;
      padding: 0.9rem 1rem;
      border-radius: 12px;
      border: 1px solid var(--restrun-border);
      background: var(--pico-background-color);
    }
    .config-ref summary { font-weight: 600; font-size: 0.88rem; cursor: pointer; }
    .config-ref pre { margin: 0.75rem 0 0; font-size: 0.78rem; overflow-x: auto; }

    .info-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1rem; }
    @media (max-width: 720px) { .info-grid { grid-template-columns: 1fr; } }
    .info-card {
      padding: 1.1rem;
      border-radius: 12px;
      border: 1px solid var(--restrun-border);
      background: var(--pico-background-color);
    }
    .info-card h4 { margin: 0 0 0.4rem; font-size: 0.98rem; }
    .info-card p { margin: 0 0 0.5rem; font-size: 0.86rem; }
    .small-btn { padding: 0.35rem 0.75rem; font-size: 0.83rem; margin: 0.25rem 0 0; }
  `]
})
export class AdminSettingsComponent implements OnInit {
  readonly activeSection = signal<SettingsSection>('payments');
  readonly loading = signal(true);
  readonly gateways = signal<PaymentGatewaysStatus | null>(null);
  readonly savingGateway = signal(false);
  readonly gatewayMessage = signal<string | null>(null);
  readonly error = signal<string | null>(null);

  constructor(private api: PlatformApiService, public auth: AuthService) {}

  get canEditGateways(): boolean {
    return this.auth.hasPermission('Settings.PaymentGateways');
  }

  ngOnInit(): void {
    this.api.getPaymentGateways().subscribe({
      next: gw => {
        this.gateways.set(gw);
        this.loading.set(false);
      },
      error: () => {
        this.error.set('Unable to load payment gateway settings. Check your permissions.');
        this.loading.set(false);
      }
    });
  }

  setYocoMode(mode: 'Test' | 'Live'): void {
    if (!this.canEditGateways || this.gateways()?.yoco.activeMode === mode) return;
    this.savingGateway.set(true);
    this.gatewayMessage.set(null);
    this.api.updatePaymentGateways({ yocoMode: mode }).subscribe({
      next: gw => {
        this.gateways.set(gw);
        this.savingGateway.set(false);
        this.gatewayMessage.set(`Yoco switched to ${gw.yoco.activeMode} mode immediately.`);
      },
      error: () => {
        this.savingGateway.set(false);
        this.error.set('Failed to update Yoco mode.');
      }
    });
  }

  setPayFastMode(mode: 'Test' | 'Live'): void {
    if (!this.canEditGateways || this.gateways()?.payFast.activeMode === mode) return;
    this.savingGateway.set(true);
    this.gatewayMessage.set(null);
    this.api.updatePaymentGateways({ payFastMode: mode }).subscribe({
      next: gw => {
        this.gateways.set(gw);
        this.savingGateway.set(false);
        this.gatewayMessage.set(`PayFast switched to ${gw.payFast.activeMode} mode immediately.`);
      },
      error: () => {
        this.savingGateway.set(false);
        this.error.set('Failed to update PayFast mode.');
      }
    });
  }
}
