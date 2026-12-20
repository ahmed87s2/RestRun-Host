import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import {
  AdminSubscription,
  PaymentGatewaysStatus,
  PlatformApiService,
  ProvisioningSnippet
} from '../../platform-api.service';

@Component({
  standalone: true,
  imports: [CommonModule, RouterModule],
  selector: 'app-admin-subscriptions',
  template: `
    <div class="admin-wrap">
      <header class="head">
        <div>
          <h1>Client Subscriptions &amp; License Control Plane</h1>
          <p class="muted">Manage client deals, toggle payment gateway modes, and copy signed POS config.</p>
        </div>
        <a routerLink="/subscribe" role="button">+ New Client Subscription</a>
      </header>

      <!-- PAYMENT GATEWAY MODE CONTROLS (ISOLATED YOCO & PAYFAST) -->
      @if (gateways(); as gw) {
        <section class="gw-section" aria-label="Payment gateway mode controls">
          <div class="gw-grid">
            <!-- YOCO CARD -->
            <article class="gw-card">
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
                  [disabled]="savingGateway()"
                  (click)="setYocoMode('Test')"
                >
                  Test Keys
                </button>
                <button
                  type="button"
                  class="surface-btn toggle-opt"
                  [class.active]="gw.yoco.activeMode === 'Live'"
                  [disabled]="savingGateway()"
                  (click)="setYocoMode('Live')"
                >
                  Live Keys
                </button>
              </div>

              <div class="key-rows">
                <div class="key-row">
                  <span>Test Keys</span>
                  <span class="key-state" [class.ok]="gw.yoco.testConfigured">
                    {{ gw.yoco.testConfigured ? (gw.yoco.testSecretKeyPreview || 'Configured') : 'Not configured' }}
                  </span>
                </div>
                <div class="key-row">
                  <span>Live Keys</span>
                  <span class="key-state" [class.ok]="gw.yoco.liveConfigured">
                    {{ gw.yoco.liveConfigured ? (gw.yoco.liveSecretKeyPreview || 'Configured') : 'Not configured' }}
                  </span>
                </div>
              </div>

              @if (!gw.yoco.activeModeConfigured) {
                <p class="gw-warn">
                  Yoco {{ gw.yoco.activeMode }} secret key is not set in server config yet{{ gw.allowDemoCheckout ? ' (falling back to Demo checkout)' : '' }}.
                </p>
              }
            </article>

            <!-- PAYFAST CARD -->
            <article class="gw-card">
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
                  [disabled]="savingGateway()"
                  (click)="setPayFastMode('Test')"
                >
                  Test / Sandbox
                </button>
                <button
                  type="button"
                  class="surface-btn toggle-opt"
                  [class.active]="gw.payFast.activeMode === 'Live'"
                  [disabled]="savingGateway()"
                  (click)="setPayFastMode('Live')"
                >
                  Live
                </button>
              </div>

              <div class="key-rows">
                <div class="key-row">
                  <span>Test / Sandbox</span>
                  <span class="key-state" [class.ok]="gw.payFast.testConfigured">
                    {{ gw.payFast.testConfigured ? (gw.payFast.testMerchantIdPreview || 'Configured') : 'Not configured' }}
                  </span>
                </div>
                <div class="key-row">
                  <span>Live Merchant</span>
                  <span class="key-state" [class.ok]="gw.payFast.liveConfigured">
                    {{ gw.payFast.liveConfigured ? (gw.payFast.liveMerchantIdPreview || 'Configured') : 'Not configured' }}
                  </span>
                </div>
              </div>

              @if (!gw.payFast.activeModeConfigured) {
                <p class="gw-warn">
                  PayFast {{ gw.payFast.activeMode }} credentials are not set in server config yet{{ gw.allowDemoCheckout ? ' (falling back to Demo checkout)' : '' }}.
                </p>
              }
            </article>
          </div>
          @if (gatewayMessage()) {
            <p class="gw-saved">{{ gatewayMessage() }}</p>
          }
        </section>
      }

      @if (loading()) {
        <p aria-busy="true">Loading client subscriptions...</p>
      } @else if (error()) {
        <article><p class="error">{{ error() }}</p></article>
      } @else {
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Business</th>
                <th>Plan &amp; Cycle</th>
                <th>Expiry</th>
                <th>Amount</th>
                <th>Add-ons</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              @for (s of subscriptions(); track s.id) {
                <tr>
                  <td>
                    <strong>{{ s.restaurantName }}</strong><br />
                    <small class="muted"><code>{{ s.tenantKey }}</code> · {{ s.domain || 'No domain' }}</small>
                  </td>
                  <td>{{ s.planName }}<br /><small class="muted">{{ s.billingCycle }} · {{ s.maxBranches }} br</small></td>
                  <td>{{ s.endDateUtc | date:'mediumDate' }}</td>
                  <td>{{ s.currency }} {{ s.agreedAmount | number:'1.2-2' }}</td>
                  <td><small>{{ s.activeAddonKeys.length }} add-on(s)</small></td>
                  <td><span class="status" [class.active]="s.status === 'Active'">{{ s.status }}</span></td>
                  <td class="actions">
                    <button type="button" class="outline" (click)="openProvisioning(s.id)">POS Config</button>
                    <a [routerLink]="['/renew', s.tenantKey]" role="button" class="secondary outline">Renew</a>
                    <a [routerLink]="['/manage', s.tenantKey]" role="button" class="secondary outline">Add-ons</a>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }

      @if (snippet()) {
        <article class="snippet-box">
          <header class="head">
            <h3>POS Provisioning Config — <code>{{ snippet()!.tenantKey }}</code></h3>
            <div class="actions">
              <button type="button" (click)="copySnippet()">{{ copied() ? 'Copied!' : 'Copy JSON' }}</button>
              <button type="button" class="secondary outline" (click)="snippet.set(null)">Close</button>
            </div>
          </header>
          <p class="muted">Paste this into the client's <code>appsettings.Production.json</code> on their RestRun POS deployment:</p>
          <pre><code>{{ snippet()!.appSettingsJson }}</code></pre>
        </article>
      }
    </div>
  `,
  styles: [`
    .admin-wrap { max-width: 1180px; margin: 2rem auto; padding: 0 1rem 4rem; }
    .head { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 1rem; margin-bottom: 1.5rem; }
    .muted { color: var(--pico-muted-color); }

    .gw-section { margin-bottom: 2rem; }
    .gw-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1rem; }
    @media (max-width: 760px) { .gw-grid { grid-template-columns: 1fr; } }
    .gw-card {
      margin: 0;
      padding: 1.25rem;
      border-radius: 14px;
      border: 1px solid var(--restrun-border);
      background: var(--restrun-surface);
      display: flex;
      flex-direction: column;
      gap: 0.9rem;
    }
    .gw-card-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 0.75rem; }
    .gw-card-head h3 { margin: 0.15rem 0 0; font-size: 1.1rem; }
    .gw-kicker { font-size: 0.74rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: var(--pico-muted-color); }
    .mode-badge {
      font-size: 0.72rem;
      font-weight: 800;
      padding: 0.25rem 0.65rem;
      border-radius: 999px;
      letter-spacing: 0.04em;
      white-space: nowrap;
    }
    .mode-badge.test { background: rgba(217, 119, 6, 0.14); color: #b45309; border: 1px solid rgba(217, 119, 6, 0.35); }
    .mode-badge.live { background: rgba(22, 163, 74, 0.14); color: #15803d; border: 1px solid rgba(22, 163, 74, 0.35); }
    .mode-toggle { display: grid; grid-template-columns: 1fr 1fr; gap: 0.5rem; }
    .toggle-opt { margin: 0; padding: 0.48rem 0.75rem; font-size: 0.86rem; font-weight: 600; border-radius: 9px; }
    .key-rows { display: flex; flex-direction: column; gap: 0.35rem; font-size: 0.84rem; }
    .key-row { display: flex; justify-content: space-between; gap: 0.75rem; padding: 0.3rem 0; border-bottom: 1px solid var(--restrun-border); }
    .key-row:last-child { border-bottom: none; }
    .key-state { font-family: "JetBrains Mono", monospace; font-size: 0.78rem; color: var(--pico-muted-color); }
    .key-state.ok { color: #15803d; font-weight: 600; }
    .gw-warn { margin: 0; font-size: 0.8rem; color: #b45309; background: rgba(217, 119, 6, 0.1); padding: 0.45rem 0.65rem; border-radius: 8px; }
    .gw-saved { margin: 0.65rem 0 0; font-size: 0.85rem; font-weight: 600; color: #15803d; }

    .table-wrap { overflow-x: auto; }
    .actions { display: flex; gap: 0.4rem; flex-wrap: wrap; }
    .actions button, .actions a { padding: 0.3rem 0.65rem; font-size: 0.85rem; margin: 0; }
    .status { font-weight: 700; font-size: 0.85rem; }
    .status.active { color: #16a34a; }
    .snippet-box pre { max-height: 360px; overflow: auto; font-size: 0.82rem; }
    .error { color: #dc2626; font-weight: 600; }
  `]
})
export class AdminSubscriptionsComponent implements OnInit {
  readonly loading = signal(true);
  readonly subscriptions = signal<AdminSubscription[]>([]);
  readonly gateways = signal<PaymentGatewaysStatus | null>(null);
  readonly savingGateway = signal(false);
  readonly gatewayMessage = signal<string | null>(null);
  readonly snippet = signal<ProvisioningSnippet | null>(null);
  readonly copied = signal(false);
  readonly error = signal<string | null>(null);

  constructor(private api: PlatformApiService) {}

  ngOnInit(): void {
    this.api.getAdminSubscriptions().subscribe({
      next: list => {
        this.subscriptions.set(list);
        this.loading.set(false);
      },
      error: () => {
        this.error.set('Administrator access required. Please log in with an Administrator account.');
        this.loading.set(false);
      }
    });

    this.api.getPaymentGateways().subscribe({
      next: gw => this.gateways.set(gw)
    });
  }

  setYocoMode(mode: 'Test' | 'Live'): void {
    if (this.gateways()?.yoco.activeMode === mode) return;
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
      }
    });
  }

  setPayFastMode(mode: 'Test' | 'Live'): void {
    if (this.gateways()?.payFast.activeMode === mode) return;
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
      }
    });
  }

  openProvisioning(id: number): void {
    this.copied.set(false);
    this.api.getProvisioningSnippet(id).subscribe({
      next: s => this.snippet.set(s)
    });
  }

  copySnippet(): void {
    const json = this.snippet()?.appSettingsJson;
    if (!json) return;
    navigator.clipboard?.writeText(json);
    this.copied.set(true);
  }
}
