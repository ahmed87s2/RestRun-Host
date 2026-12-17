import { Component, OnInit, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { PlatformApiService, PublicAddon, TenantPortalSummary } from '../../platform-api.service';

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  selector: 'app-manage-addons',
  template: `
    <div class="portal-wrap">
      @if (loading()) {
        <p aria-busy="true">Loading add-ons...</p>
      } @else if (!summary()) {
        <article>
          <h2>Subscription Not Found</h2>
          <p class="muted">No tenant found for <code>{{ tenantKey }}</code>.</p>
        </article>
      } @else {
        <header class="head">
          <div>
            <small class="muted">Manage Modular Add-ons</small>
            <h1>{{ summary()!.restaurantName }}</h1>
            <p class="muted">{{ summary()!.planName }} ({{ summary()!.billingCycle }}) · {{ summary()!.maxBranches }} branch(es)</p>
          </div>
          <a [routerLink]="['/renew', summary()!.tenantKey]" role="button" class="secondary outline">Renew Plan</a>
        </header>

        @if (successMsg()) {
          <article class="success-box">{{ successMsg() }}</article>
        }

        <section class="addon-grid">
          @for (addon of addons(); track addon.featureKey) {
            <article class="addon-card" [class.active]="hasFeature(addon.featureKey)">
              <div>
                <div class="row">
                  <strong>{{ addon.name }}</strong>
                  @if (hasFeature(addon.featureKey)) {
                    <span class="badge-on">Active</span>
                  }
                </div>
                <p class="muted">{{ addon.description }}</p>
              </div>
              <div class="row">
                <span>
                  {{ addon.currency }} {{ (summary()!.billingCycle === 'Annual' ? addon.annualPrice : addon.monthlyPrice) | number:'1.0-0' }}/{{ summary()!.billingCycle === 'Annual' ? 'yr' : 'mo' }}
                  @if (addon.oneTimeSetupFee > 0) {
                    <small class="muted">(+{{ addon.oneTimeSetupFee | number:'1.0-0' }} setup)</small>
                  }
                </span>
                @if (!hasFeature(addon.featureKey)) {
                  <label class="toggle">
                    <input type="checkbox" [checked]="selectedNew().includes(addon.featureKey)" (change)="toggle(addon.featureKey)" />
                    Add
                  </label>
                }
              </div>
            </article>
          }
        </section>

        <article class="checkout-bar">
          <div class="grid">
            <label>Add Extra Branches
              <input type="number" min="0" [(ngModel)]="additionalBranches" />
            </label>
            <label>Payment Gateway
              <select [(ngModel)]="paymentProvider">
                <option value="Yoco">Yoco</option>
                <option value="PayFast">PayFast</option>
              </select>
            </label>
          </div>

          @if (demoPaymentId()) {
            <button type="button" [attr.aria-busy]="busy()" (click)="completeDemo()">
              Simulate Successful Upgrade Payment &amp; Unlock Now
            </button>
          } @else {
            <button type="button" [disabled]="selectedNew().length === 0 && additionalBranches <= 0" [attr.aria-busy]="busy()" (click)="upgrade()">
              Unlock Selected Add-ons ({{ selectedNew().length }})
            </button>
          }
          @if (error()) { <p class="error">{{ error() }}</p> }
        </article>
      }
    </div>
  `,
  styles: [`
    .portal-wrap { max-width: 1000px; margin: 2rem auto; padding: 0 1rem 4rem; }
    .head { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 1rem; margin-bottom: 1.5rem; }
    .muted { color: var(--pico-muted-color); font-size: 0.9rem; }
    .addon-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(290px, 1fr)); gap: 1rem; margin-bottom: 1.5rem; }
    .addon-card { margin: 0; display: flex; flex-direction: column; justify-content: space-between; }
    .addon-card.active { border-left: 4px solid #16a34a; }
    .row { display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; }
    .badge-on { font-size: 0.75rem; font-weight: 700; color: #16a34a; }
    .toggle { margin: 0; display: flex; align-items: center; gap: 0.35rem; }
    .success-box { border-left: 4px solid #16a34a; color: #15803d; font-weight: 600; }
    .error { color: #dc2626; font-weight: 600; }
  `]
})
export class ManageAddonsComponent implements OnInit {
  tenantKey = '';
  additionalBranches = 0;
  paymentProvider = 'Yoco';

  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly summary = signal<TenantPortalSummary | null>(null);
  readonly addons = signal<PublicAddon[]>([]);
  readonly selectedNew = signal<string[]>([]);
  readonly demoPaymentId = signal<number | null>(null);
  readonly successMsg = signal<string | null>(null);
  readonly error = signal<string | null>(null);

  private readonly featureSet = computed(() =>
    new Set((this.summary()?.effectiveFeatures ?? []).map(f => f.toLowerCase()))
  );

  constructor(private route: ActivatedRoute, private api: PlatformApiService) {}

  ngOnInit(): void {
    this.tenantKey = this.route.snapshot.paramMap.get('tenantKey') ?? '';
    this.api.getCatalog().subscribe(cat => this.addons.set(cat.addons));
    this.loadSummary();
  }

  private loadSummary(): void {
    this.api.getTenantSummary(this.tenantKey).subscribe({
      next: s => {
        this.summary.set(s);
        this.loading.set(false);
      },
      error: () => this.loading.set(false)
    });
  }

  hasFeature(key: string): boolean {
    return this.featureSet().has(key.toLowerCase());
  }

  toggle(key: string): void {
    const cur = this.selectedNew();
    this.selectedNew.set(cur.includes(key) ? cur.filter(k => k !== key) : [...cur, key]);
  }

  upgrade(): void {
    this.error.set(null);
    this.busy.set(true);
    this.api.createAddonUpgradeCheckout(this.tenantKey, this.selectedNew(), this.additionalBranches, this.paymentProvider).subscribe({
      next: res => {
        this.busy.set(false);
        if (res.checkout.mode === 'yoco' && res.checkout.redirectUrl) {
          window.location.href = res.checkout.redirectUrl;
        } else if (res.checkout.mode === 'payfast' && res.checkout.payFastActionUrl && res.checkout.payFastFields) {
          this.api.submitPayFastForm(res.checkout.payFastActionUrl, res.checkout.payFastFields);
        } else {
          this.demoPaymentId.set(res.paymentId);
        }
      },
      error: err => {
        this.busy.set(false);
        this.error.set(err?.error ?? 'Could not initiate upgrade.');
      }
    });
  }

  completeDemo(): void {
    const id = this.demoPaymentId();
    if (!id) return;
    this.busy.set(true);
    this.api.completeDemoPayment(id).subscribe({
      next: () => {
        this.busy.set(false);
        this.demoPaymentId.set(null);
        this.selectedNew.set([]);
        this.additionalBranches = 0;
        this.successMsg.set('Add-ons unlocked! Click "Refresh License" in your restaurant POS to activate immediately.');
        this.loadSummary();
      },
      error: err => {
        this.busy.set(false);
        this.error.set(err?.error ?? 'Demo upgrade failed.');
      }
    });
  }
}
