import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { PlatformApiService, TenantPortalSummary } from '../../platform-api.service';

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  selector: 'app-renew',
  template: `
    <div class="portal-wrap">
      @if (loading()) {
        <p aria-busy="true">Loading subscription details...</p>
      } @else if (!summary()) {
        <article>
          <h2>Subscription Not Found</h2>
          <p class="muted">We could not find a subscription matching <code>{{ tenantKey }}</code>.</p>
          <a routerLink="/pricing" role="button">View Plans</a>
        </article>
      } @else {
        <article>
          <header>
            <small class="muted">RestRun Self-Serve Renewal</small>
            <h2>{{ summary()!.restaurantName }}</h2>
            <p class="muted">Tenant: <code>{{ summary()!.tenantKey }}</code> · {{ summary()!.domain || 'Custom domain pending' }}</p>
          </header>

          @if (renewedMessage()) {
            <p class="success">{{ renewedMessage() }}</p>
          }

          <dl class="meta">
            <div><dt>Plan</dt><dd>{{ summary()!.planName }}</dd></div>
            <div><dt>Status</dt><dd><strong>{{ summary()!.status }}</strong></dd></div>
            <div><dt>Current Expiry</dt><dd>{{ summary()!.endDateUtc | date:'mediumDate' }}</dd></div>
            <div><dt>Branches Allowed</dt><dd>{{ summary()!.maxBranches }}</dd></div>
            <div><dt>Active Features</dt><dd>{{ summary()!.effectiveFeatures.length }} modules</dd></div>
          </dl>

          <div class="grid">
            <label>Renewal Cycle
              <select [(ngModel)]="billingCycle">
                <option value="Monthly">Monthly (+1 month)</option>
                <option value="Annual">Annual (+12 months · Save 2 months)</option>
              </select>
            </label>
            <label>Payment Gateway
              <select [(ngModel)]="paymentProvider">
                <option value="Yoco">Yoco Hosted Checkout</option>
                <option value="PayFast">PayFast</option>
              </select>
            </label>
          </div>

          @if (demoPaymentId()) {
            <button type="button" [attr.aria-busy]="busy()" (click)="completeDemo()">
              Simulate Successful Renewal Payment
            </button>
          } @else {
            <button type="button" [attr.aria-busy]="busy()" (click)="startRenewal()">
              Pay &amp; Reactivate Now
            </button>
          }

          @if (error()) { <p class="error">{{ error() }}</p> }

          <footer>
            <a [routerLink]="['/manage', summary()!.tenantKey]">Want to unlock add-ons instead? Manage Add-ons →</a>
          </footer>
        </article>
      }
    </div>
  `,
  styles: [`
    .portal-wrap { max-width: 680px; margin: 2.5rem auto; padding: 0 1rem; }
    .muted { color: var(--pico-muted-color); }
    .meta > div { display: flex; justify-content: space-between; padding: 0.45rem 0; border-bottom: 1px solid var(--pico-muted-border-color); }
    .meta dd { margin: 0; }
    .success { color: #16a34a; font-weight: 600; }
    .error { color: #dc2626; font-weight: 600; }
  `]
})
export class RenewComponent implements OnInit {
  tenantKey = '';
  billingCycle = 'Annual';
  paymentProvider = 'Yoco';

  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly summary = signal<TenantPortalSummary | null>(null);
  readonly demoPaymentId = signal<number | null>(null);
  readonly renewedMessage = signal<string | null>(null);
  readonly error = signal<string | null>(null);

  constructor(private route: ActivatedRoute, private api: PlatformApiService) {}

  ngOnInit(): void {
    this.tenantKey = this.route.snapshot.paramMap.get('tenantKey') ?? '';
    const paymentId = Number(this.route.snapshot.queryParamMap.get('paymentId'));
    if (paymentId && this.route.snapshot.queryParamMap.get('status') === 'success') {
      this.api.confirmYocoPayment(paymentId).subscribe({
        next: res => {
          this.renewedMessage.set(`Renewal confirmed! Active until ${new Date(res.endDateUtc).toLocaleDateString()}. Return to your POS and click Refresh Status.`);
          this.loadSummary();
        }
      });
    } else {
      this.loadSummary();
    }
  }

  private loadSummary(): void {
    this.api.getTenantSummary(this.tenantKey).subscribe({
      next: s => {
        this.summary.set(s);
        this.billingCycle = s.billingCycle === 'Monthly' ? 'Monthly' : 'Annual';
        this.loading.set(false);
      },
      error: () => this.loading.set(false)
    });
  }

  startRenewal(): void {
    this.error.set(null);
    this.busy.set(true);
    this.api.createRenewalCheckout(this.tenantKey, this.billingCycle, this.paymentProvider).subscribe({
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
        this.error.set(err?.error ?? 'Could not start renewal checkout.');
      }
    });
  }

  completeDemo(): void {
    const id = this.demoPaymentId();
    if (!id) return;
    this.busy.set(true);
    this.api.completeDemoPayment(id).subscribe({
      next: res => {
        this.busy.set(false);
        this.demoPaymentId.set(null);
        this.renewedMessage.set(`Subscription renewed! Active until ${new Date(res.endDateUtc).toLocaleDateString()}. Click "Refresh Status" on your POS to unlock immediately.`);
        this.loadSummary();
      },
      error: err => {
        this.busy.set(false);
        this.error.set(err?.error ?? 'Demo renewal failed.');
      }
    });
  }
}
