import { Component, OnInit, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import {
  AdminAddon,
  AdminFeatureDescriptor,
  AdminPlan,
  AdminUpsertAddonPayload,
  AdminUpsertPlanPayload,
  PaymentGatewaysStatus,
  PlatformApiService
} from '../../platform-api.service';
import { AuthService } from '../../../api-authorization/auth.service';

type SettingsSection = 'plans' | 'addons' | 'payments' | 'security';

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  selector: 'app-admin-settings',
  template: `
    <div class="st-wrap">
      <header class="st-page-head">
        <div>
          <h1>Platform Settings</h1>
          <p class="muted">Manage subscription plans, pricing, setup fees, included basic features, modular add-ons, and payment gateways.</p>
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
            <span class="st-nav-group-label">Subscription Catalog</span>
            <button
              type="button"
              class="st-nav-item surface-btn"
              [class.active]="activeSection() === 'plans'"
              (click)="activeSection.set('plans')"
            >
              <span>Plans &amp; Pricing</span>
              <span class="st-arrow">›</span>
            </button>
            <button
              type="button"
              class="st-nav-item surface-btn"
              [class.active]="activeSection() === 'addons'"
              (click)="activeSection.set('addons')"
            >
              <span>Modular Add-ons</span>
              <span class="st-arrow">›</span>
            </button>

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
          @if (activeSection() === 'plans') {
            <article class="st-panel">
              <header class="st-panel-head st-panel-head-row">
                <div>
                  <h2>Subscription Plans &amp; Fees</h2>
                  <p class="muted">
                    Control monthly/annual prices, one-time domain &amp; hosting setup fees, included branches, and which basic features are bundled in each plan. Changes take effect immediately on the Pricing &amp; Subscribe pages.
                  </p>
                </div>
                @if (canEditCatalog) {
                  <button type="button" class="primary-btn" (click)="openNewPlan()">+ New Plan</button>
                }
              </header>

              @if (catalogMessage()) {
                <div class="st-toast">{{ catalogMessage() }}</div>
              }
              @if (catalogError()) {
                <p class="st-error">{{ catalogError() }}</p>
              }

              @if (loadingCatalog()) {
                <p aria-busy="true">Loading subscription plans...</p>
              } @else {
                <div class="cat-grid">
                  @for (p of plans(); track p.id) {
                    <div class="cat-card" [class.inactive]="!p.isActive">
                      <div class="cat-card-head">
                        <div>
                          <div class="cat-title-row">
                            <h3>{{ p.name }}</h3>
                            @if (p.isFeatured) { <span class="pill-featured">Featured</span> }
                            @if (!p.isActive) { <span class="pill-inactive">Hidden</span> }
                          </div>
                          <small class="muted"><code>{{ p.slug }}</code> · Order #{{ p.displayOrder }} · {{ p.subscriptionCount }} subscriber(s)</small>
                        </div>
                        @if (canEditCatalog) {
                          <div class="cat-actions">
                            <button type="button" class="surface-btn small-btn" (click)="openEditPlan(p)">Edit</button>
                            @if (p.subscriptionCount === 0) {
                              <button type="button" class="surface-btn small-btn danger-btn" (click)="deletePlan(p)">Delete</button>
                            }
                          </div>
                        }
                      </div>

                      <p class="cat-desc">{{ p.description }}</p>

                      <div class="price-strip">
                        <div>
                          <small>Monthly</small>
                          <strong>{{ p.currency }} {{ p.monthlyPrice | number:'1.2-2' }}</strong>
                        </div>
                        <div>
                          <small>Annual</small>
                          <strong>{{ p.currency }} {{ p.annualPrice | number:'1.2-2' }}</strong>
                        </div>
                        <div>
                          <small>Domain &amp; Hosting Setup</small>
                          <strong>{{ p.currency }} {{ p.domainHostingSetupFee | number:'1.2-2' }}</strong>
                        </div>
                        <div>
                          <small>Branches</small>
                          <strong>{{ p.defaultMaxBranches }} incl. (+{{ p.currency }} {{ p.extraBranchMonthlyPrice | number:'1.0-0' }}/mo)</strong>
                        </div>
                      </div>

                      <div class="feat-pills">
                        @for (fk of p.includedFeatures; track fk) {
                          <span class="feat-pill">{{ featureLabel(fk) }}</span>
                        }
                      </div>
                    </div>
                  }
                </div>
              }

              @if (editingPlan(); as ep) {
                <div class="editor-box">
                  <div class="editor-head">
                    <h3>{{ ep.id === 0 ? 'Create Subscription Plan' : 'Edit Plan: ' + ep.name }}</h3>
                    <button type="button" class="surface-btn small-btn" (click)="editingPlan.set(null)">Cancel</button>
                  </div>

                  <div class="form-grid-3">
                    <label>Plan Name
                      <input [(ngModel)]="ep.name" placeholder="Starter POS" />
                    </label>
                    <label>Slug
                      <input [(ngModel)]="ep.slug" placeholder="starter" />
                    </label>
                    <label>Currency
                      <input [(ngModel)]="ep.currency" placeholder="ZAR" />
                    </label>
                  </div>

                  <label>Description
                    <input [(ngModel)]="ep.description" placeholder="Short description shown on the pricing card" />
                  </label>

                  <div class="form-grid-3">
                    <label>Monthly Price
                      <input type="number" min="0" step="1" [(ngModel)]="ep.monthlyPrice" />
                    </label>
                    <label>Annual Price
                      <input type="number" min="0" step="1" [(ngModel)]="ep.annualPrice" />
                    </label>
                    <label>Domain &amp; Hosting Setup Fee (one-time)
                      <input type="number" min="0" step="1" [(ngModel)]="ep.domainHostingSetupFee" />
                    </label>
                  </div>

                  <div class="form-grid-4">
                    <label>Included Branches
                      <input type="number" min="1" step="1" [(ngModel)]="ep.defaultMaxBranches" />
                    </label>
                    <label>Extra Branch / Mo
                      <input type="number" min="0" step="1" [(ngModel)]="ep.extraBranchMonthlyPrice" />
                    </label>
                    <label>Grace Period (days)
                      <input type="number" min="0" step="1" [(ngModel)]="ep.gracePeriodDays" />
                    </label>
                    <label>Display Order
                      <input type="number" step="1" [(ngModel)]="ep.displayOrder" />
                    </label>
                  </div>

                  <div class="check-row">
                    <label class="inline-check">
                      <input type="checkbox" [(ngModel)]="ep.isActive" />
                      <span>Active (visible on Pricing &amp; Subscribe)</span>
                    </label>
                    <label class="inline-check">
                      <input type="checkbox" [(ngModel)]="ep.isFeatured" />
                      <span>Featured ("Most Popular")</span>
                    </label>
                  </div>

                  <div class="feature-matrix">
                    <h4>Included Basic Features &amp; Modules</h4>
                    <p class="muted small-note">Check every feature included in this plan at no extra add-on charge.</p>
                    @for (grp of featureGroups(); track grp.category) {
                      <div class="fm-group">
                        <div class="fm-cat">{{ grp.category }}</div>
                        <div class="fm-list">
                          @for (f of grp.items; track f.key) {
                            <label class="fm-item">
                              <input
                                type="checkbox"
                                [checked]="isPlanFeatureSelected(f.key)"
                                (change)="togglePlanFeature(f.key)"
                              />
                              <div>
                                <strong>{{ f.name }}</strong>
                                <small>{{ f.description }} (<code>{{ f.key }}</code>)</small>
                              </div>
                            </label>
                          }
                        </div>
                      </div>
                    }
                  </div>

                  <div class="editor-footer">
                    <button type="button" class="surface-btn" (click)="editingPlan.set(null)">Cancel</button>
                    <button type="button" class="primary-btn" [disabled]="savingCatalog()" (click)="savePlan()">
                      {{ savingCatalog() ? 'Saving...' : 'Save Plan' }}
                    </button>
                  </div>
                </div>
              }
            </article>
          }

          @if (activeSection() === 'addons') {
            <article class="st-panel">
              <header class="st-panel-head st-panel-head-row">
                <div>
                  <h2>Modular Add-ons &amp; Setup Fees</h2>
                  <p class="muted">
                    Adjust monthly/annual pricing, one-time setup fees, descriptions, and availability for every add-on module.
                  </p>
                </div>
                @if (canEditCatalog) {
                  <button type="button" class="primary-btn" (click)="openNewAddon()">+ New Add-on</button>
                }
              </header>

              @if (catalogMessage()) {
                <div class="st-toast">{{ catalogMessage() }}</div>
              }
              @if (catalogError()) {
                <p class="st-error">{{ catalogError() }}</p>
              }

              @if (loadingCatalog()) {
                <p aria-busy="true">Loading add-ons...</p>
              } @else {
                <div class="addon-table-wrap">
                  <table class="addon-table">
                    <thead>
                      <tr>
                        <th>Add-on</th>
                        <th>Category</th>
                        <th>Monthly</th>
                        <th>Annual</th>
                        <th>One-Time Setup</th>
                        <th>Status</th>
                        @if (canEditCatalog) { <th></th> }
                      </tr>
                    </thead>
                    <tbody>
                      @for (a of addons(); track a.id) {
                        <tr [class.row-inactive]="!a.isActive">
                          <td>
                            <strong>{{ a.name }}</strong>
                            <div class="muted small-cell"><code>{{ a.featureKey }}</code> · {{ a.description }}</div>
                          </td>
                          <td>{{ a.category }}</td>
                          <td>{{ a.currency }} {{ a.monthlyPrice | number:'1.2-2' }}</td>
                          <td>{{ a.currency }} {{ a.annualPrice | number:'1.2-2' }}</td>
                          <td>{{ a.oneTimeSetupFee > 0 ? (a.currency + ' ' + (a.oneTimeSetupFee | number:'1.2-2')) : '—' }}</td>
                          <td>
                            <span [class]="a.isActive ? 'mode-badge live' : 'pill-inactive'">
                              {{ a.isActive ? 'Active' : 'Hidden' }}
                            </span>
                          </td>
                          @if (canEditCatalog) {
                            <td class="cell-actions">
                              <button type="button" class="surface-btn small-btn" (click)="openEditAddon(a)">Edit</button>
                              <button type="button" class="surface-btn small-btn danger-btn" (click)="deleteAddon(a)">Delete</button>
                            </td>
                          }
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
              }

              @if (editingAddon(); as ea) {
                <div class="editor-box">
                  <div class="editor-head">
                    <h3>{{ ea.id === 0 ? 'Create Add-on' : 'Edit Add-on: ' + ea.name }}</h3>
                    <button type="button" class="surface-btn small-btn" (click)="editingAddon.set(null)">Cancel</button>
                  </div>

                  <div class="form-grid-3">
                    <label>Add-on Name
                      <input [(ngModel)]="ea.name" placeholder="Kitchen Display (KDS) & Tables" />
                    </label>
                    <label>Feature Key
                      <input [(ngModel)]="ea.featureKey" list="known-feature-keys" placeholder="module.kds" />
                      <datalist id="known-feature-keys">
                        @for (f of features(); track f.key) {
                          <option [value]="f.key">{{ f.name }}</option>
                        }
                      </datalist>
                    </label>
                    <label>Category
                      <select [(ngModel)]="ea.category">
                        <option value="Operations">Operations</option>
                        <option value="Payments">Payments</option>
                        <option value="Integrations">Integrations</option>
                        <option value="Mobile Apps">Mobile Apps</option>
                      </select>
                    </label>
                  </div>

                  <label>Description
                    <input [(ngModel)]="ea.description" placeholder="Shown on the Pricing & Subscribe pages" />
                  </label>

                  <div class="form-grid-4">
                    <label>Monthly Price
                      <input type="number" min="0" step="1" [(ngModel)]="ea.monthlyPrice" />
                    </label>
                    <label>Annual Price
                      <input type="number" min="0" step="1" [(ngModel)]="ea.annualPrice" />
                    </label>
                    <label>One-Time Setup Fee
                      <input type="number" min="0" step="1" [(ngModel)]="ea.oneTimeSetupFee" />
                    </label>
                    <label>Display Order
                      <input type="number" step="1" [(ngModel)]="ea.displayOrder" />
                    </label>
                  </div>

                  <div class="form-grid-3">
                    <label>Currency
                      <input [(ngModel)]="ea.currency" placeholder="ZAR" />
                    </label>
                    <label class="inline-check align-end">
                      <input type="checkbox" [(ngModel)]="ea.isActive" />
                      <span>Active (visible on Pricing &amp; Subscribe)</span>
                    </label>
                  </div>

                  <div class="editor-footer">
                    <button type="button" class="surface-btn" (click)="editingAddon.set(null)">Cancel</button>
                    <button type="button" class="primary-btn" [disabled]="savingCatalog()" (click)="saveAddon()">
                      {{ savingCatalog() ? 'Saving...' : 'Save Add-on' }}
                    </button>
                  </div>
                </div>
              }
            </article>
          }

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
    .st-panel-head-row { display: flex; justify-content: space-between; align-items: flex-start; gap: 1rem; flex-wrap: wrap; }
    .primary-btn {
      padding: 0.55rem 1.05rem;
      border-radius: 10px;
      border: none;
      background: linear-gradient(135deg, #f97316, #ea580c);
      color: #fff;
      font-weight: 700;
      font-size: 0.88rem;
      cursor: pointer;
      white-space: nowrap;
      margin: 0;
    }
    .danger-btn { color: #dc2626 !important; border-color: rgba(220, 38, 38, 0.3) !important; }
    .cat-grid { display: flex; flex-direction: column; gap: 1rem; }
    .cat-card {
      padding: 1.1rem;
      border-radius: 12px;
      border: 1px solid var(--restrun-border);
      background: var(--pico-background-color);
    }
    .cat-card.inactive { opacity: 0.65; }
    .cat-card-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 1rem; flex-wrap: wrap; }
    .cat-title-row { display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; }
    .cat-title-row h3 { margin: 0; font-size: 1.08rem; }
    .cat-actions { display: flex; gap: 0.4rem; }
    .cat-desc { margin: 0.5rem 0 0.75rem; font-size: 0.88rem; color: var(--pico-muted-color); }
    .pill-featured {
      font-size: 0.68rem; font-weight: 800; padding: 0.15rem 0.5rem; border-radius: 999px;
      background: rgba(249, 115, 22, 0.16); color: #ea580c;
    }
    .pill-inactive {
      font-size: 0.68rem; font-weight: 800; padding: 0.15rem 0.5rem; border-radius: 999px;
      background: rgba(100, 116, 139, 0.16); color: #64748b;
    }
    .price-strip {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 0.6rem;
      padding: 0.7rem;
      border-radius: 10px;
      background: var(--restrun-surface);
      border: 1px solid var(--restrun-border);
      margin-bottom: 0.75rem;
    }
    @media (max-width: 720px) { .price-strip { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
    .price-strip small { display: block; font-size: 0.74rem; color: var(--pico-muted-color); }
    .price-strip strong { font-size: 0.9rem; }
    .feat-pills { display: flex; flex-wrap: wrap; gap: 0.35rem; }
    .feat-pill {
      font-size: 0.74rem; padding: 0.18rem 0.55rem; border-radius: 999px;
      background: rgba(22, 163, 74, 0.1); color: #15803d; font-weight: 600;
    }
    .editor-box {
      margin-top: 1.25rem;
      padding: 1.25rem;
      border-radius: 12px;
      border: 1.5px solid var(--restrun-orange);
      background: var(--pico-background-color);
    }
    .editor-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.9rem; }
    .editor-head h3 { margin: 0; font-size: 1.05rem; }
    .form-grid-3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.75rem; }
    .form-grid-4 { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 0.75rem; }
    @media (max-width: 720px) { .form-grid-3, .form-grid-4 { grid-template-columns: 1fr; } }
    .check-row { display: flex; gap: 1.25rem; flex-wrap: wrap; margin: 0.5rem 0 1rem; }
    .inline-check { display: inline-flex; align-items: center; gap: 0.45rem; font-size: 0.88rem; cursor: pointer; margin: 0; }
    .inline-check input { width: auto; margin: 0; }
    .align-end { align-self: end; padding-bottom: 0.65rem; }
    .feature-matrix { margin-top: 0.5rem; padding-top: 0.9rem; border-top: 1px solid var(--restrun-border); }
    .feature-matrix h4 { margin: 0 0 0.25rem; font-size: 0.96rem; }
    .fm-group { margin-top: 0.75rem; }
    .fm-cat { font-size: 0.75rem; font-weight: 800; text-transform: uppercase; letter-spacing: 0.05em; color: var(--restrun-orange); margin-bottom: 0.4rem; }
    .fm-list { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.45rem; }
    @media (max-width: 720px) { .fm-list { grid-template-columns: 1fr; } }
    .fm-item {
      display: flex; align-items: flex-start; gap: 0.5rem;
      padding: 0.5rem 0.65rem; border-radius: 8px;
      border: 1px solid var(--restrun-border); cursor: pointer; margin: 0;
    }
    .fm-item input { width: auto; margin: 0.2rem 0 0; }
    .fm-item strong { display: block; font-size: 0.84rem; }
    .fm-item small { display: block; font-size: 0.74rem; color: var(--pico-muted-color); }
    .editor-footer { display: flex; justify-content: flex-end; gap: 0.6rem; margin-top: 1rem; }
    .addon-table-wrap { overflow-x: auto; }
    .addon-table { width: 100%; border-collapse: collapse; font-size: 0.86rem; }
    .addon-table th, .addon-table td { padding: 0.6rem 0.55rem; border-bottom: 1px solid var(--restrun-border); text-align: left; vertical-align: top; }
    .addon-table th { font-size: 0.74rem; text-transform: uppercase; letter-spacing: 0.04em; color: var(--pico-muted-color); }
    .row-inactive { opacity: 0.6; }
    .small-cell { font-size: 0.76rem; margin-top: 0.15rem; }
    .cell-actions { white-space: nowrap; display: flex; gap: 0.35rem; }
  `]
})
export class AdminSettingsComponent implements OnInit {
  readonly activeSection = signal<SettingsSection>('plans');
  readonly loading = signal(true);
  readonly gateways = signal<PaymentGatewaysStatus | null>(null);
  readonly savingGateway = signal(false);
  readonly gatewayMessage = signal<string | null>(null);
  readonly error = signal<string | null>(null);

  // Catalog management state
  readonly loadingCatalog = signal(true);
  readonly savingCatalog = signal(false);
  readonly catalogMessage = signal<string | null>(null);
  readonly catalogError = signal<string | null>(null);
  readonly plans = signal<AdminPlan[]>([]);
  readonly addons = signal<AdminAddon[]>([]);
  readonly features = signal<AdminFeatureDescriptor[]>([]);
  readonly editingPlan = signal<(AdminUpsertPlanPayload & { id: number }) | null>(null);
  readonly editingAddon = signal<(AdminUpsertAddonPayload & { id: number }) | null>(null);

  readonly featureGroups = computed(() => {
    const order = ['Core', 'Operations', 'Payments', 'Integrations', 'Mobile Apps'];
    const map = new Map<string, AdminFeatureDescriptor[]>();
    for (const f of this.features()) {
      const list = map.get(f.category) ?? [];
      list.push(f);
      map.set(f.category, list);
    }
    return order
      .filter(c => map.has(c))
      .map(category => ({ category, items: map.get(category)! }));
  });

  constructor(private api: PlatformApiService, public auth: AuthService) {}

  get canEditGateways(): boolean {
    return this.auth.hasPermission('Settings.PaymentGateways');
  }

  get canEditCatalog(): boolean {
    return this.auth.hasPermission('Settings.Edit');
  }

  ngOnInit(): void {
    this.loadCatalog();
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

  loadCatalog(): void {
    this.loadingCatalog.set(true);
    this.api.getAdminCatalog().subscribe({
      next: res => {
        this.plans.set(res.plans);
        this.addons.set(res.addons);
        this.features.set(res.features);
        this.loadingCatalog.set(false);
      },
      error: () => {
        this.catalogError.set('Unable to load subscription catalog.');
        this.loadingCatalog.set(false);
      }
    });
  }

  featureLabel(key: string): string {
    return this.features().find(f => f.key.toLowerCase() === key.toLowerCase())?.name ?? key;
  }

  openNewPlan(): void {
    this.catalogError.set(null);
    this.catalogMessage.set(null);
    this.editingPlan.set({
      id: 0,
      name: '',
      slug: '',
      description: '',
      monthlyPrice: 399,
      annualPrice: 3990,
      domainHostingSetupFee: 1500,
      currency: 'ZAR',
      includedFeatures: ['core.pos', 'core.menu', 'core.reports'],
      defaultMaxBranches: 1,
      extraBranchMonthlyPrice: 199,
      gracePeriodDays: 5,
      isFeatured: false,
      isActive: true,
      displayOrder: this.plans().length + 1
    });
  }

  openEditPlan(p: AdminPlan): void {
    this.catalogError.set(null);
    this.catalogMessage.set(null);
    this.editingPlan.set({
      id: p.id,
      name: p.name,
      slug: p.slug,
      description: p.description,
      monthlyPrice: p.monthlyPrice,
      annualPrice: p.annualPrice,
      domainHostingSetupFee: p.domainHostingSetupFee,
      currency: p.currency,
      includedFeatures: [...p.includedFeatures],
      defaultMaxBranches: p.defaultMaxBranches,
      extraBranchMonthlyPrice: p.extraBranchMonthlyPrice,
      gracePeriodDays: p.gracePeriodDays,
      isFeatured: p.isFeatured,
      isActive: p.isActive,
      displayOrder: p.displayOrder
    });
  }

  isPlanFeatureSelected(key: string): boolean {
    const ep = this.editingPlan();
    if (!ep) return false;
    return ep.includedFeatures.some(k => k.toLowerCase() === key.toLowerCase());
  }

  togglePlanFeature(key: string): void {
    const ep = this.editingPlan();
    if (!ep) return;
    const lower = key.toLowerCase();
    const exists = ep.includedFeatures.some(k => k.toLowerCase() === lower);
    ep.includedFeatures = exists
      ? ep.includedFeatures.filter(k => k.toLowerCase() !== lower)
      : [...ep.includedFeatures, key];
  }

  savePlan(): void {
    const ep = this.editingPlan();
    if (!ep) return;
    this.savingCatalog.set(true);
    this.catalogError.set(null);
    this.catalogMessage.set(null);
    const { id, ...payload } = ep;
    const obs = id === 0 ? this.api.createPlan(payload) : this.api.updatePlan(id, payload);
    obs.subscribe({
      next: saved => {
        this.savingCatalog.set(false);
        this.editingPlan.set(null);
        this.catalogMessage.set(`Saved plan "${saved.name}". Pricing & Subscribe pages updated immediately.`);
        this.loadCatalog();
      },
      error: err => {
        this.savingCatalog.set(false);
        this.catalogError.set(typeof err?.error === 'string' ? err.error : 'Failed to save plan.');
      }
    });
  }

  deletePlan(p: AdminPlan): void {
    if (!confirm(`Delete plan "${p.name}"?`)) return;
    this.catalogError.set(null);
    this.api.deletePlan(p.id).subscribe({
      next: () => {
        this.catalogMessage.set(`Deleted plan "${p.name}".`);
        this.loadCatalog();
      },
      error: err => {
        this.catalogError.set(typeof err?.error === 'string' ? err.error : 'Failed to delete plan.');
      }
    });
  }

  openNewAddon(): void {
    this.catalogError.set(null);
    this.catalogMessage.set(null);
    this.editingAddon.set({
      id: 0,
      featureKey: '',
      name: '',
      category: 'Operations',
      description: '',
      monthlyPrice: 149,
      annualPrice: 1490,
      oneTimeSetupFee: 0,
      currency: 'ZAR',
      isActive: true,
      displayOrder: this.addons().length + 1
    });
  }

  openEditAddon(a: AdminAddon): void {
    this.catalogError.set(null);
    this.catalogMessage.set(null);
    this.editingAddon.set({
      id: a.id,
      featureKey: a.featureKey,
      name: a.name,
      category: a.category,
      description: a.description,
      monthlyPrice: a.monthlyPrice,
      annualPrice: a.annualPrice,
      oneTimeSetupFee: a.oneTimeSetupFee,
      currency: a.currency,
      isActive: a.isActive,
      displayOrder: a.displayOrder
    });
  }

  saveAddon(): void {
    const ea = this.editingAddon();
    if (!ea) return;
    this.savingCatalog.set(true);
    this.catalogError.set(null);
    this.catalogMessage.set(null);
    const { id, ...payload } = ea;
    const obs = id === 0 ? this.api.createAddon(payload) : this.api.updateAddon(id, payload);
    obs.subscribe({
      next: saved => {
        this.savingCatalog.set(false);
        this.editingAddon.set(null);
        this.catalogMessage.set(`Saved add-on "${saved.name}". Pricing & Subscribe pages updated immediately.`);
        this.loadCatalog();
      },
      error: err => {
        this.savingCatalog.set(false);
        this.catalogError.set(typeof err?.error === 'string' ? err.error : 'Failed to save add-on.');
      }
    });
  }

  deleteAddon(a: AdminAddon): void {
    if (!confirm(`Delete add-on "${a.name}"?`)) return;
    this.catalogError.set(null);
    this.api.deleteAddon(a.id).subscribe({
      next: () => {
        this.catalogMessage.set(`Deleted add-on "${a.name}".`);
        this.loadCatalog();
      },
      error: err => {
        this.catalogError.set(typeof err?.error === 'string' ? err.error : 'Failed to delete add-on.');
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
