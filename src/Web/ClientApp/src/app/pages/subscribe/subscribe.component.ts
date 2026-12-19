import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { ApplySubscriptionResponse, PlatformApiService, PublicCatalog } from '../../platform-api.service';

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  selector: 'app-subscribe',
  template: `
    <div class="sub-wrap">
      <h1>Subscribe &amp; Onboard Your Restaurant</h1>
      <p class="muted">Enter your restaurant details, upload your logo &amp; favicon, and complete online payment to activate your license.</p>

      @if (confirmedTenant()) {
        <article class="success-box">
          <h2>Subscription Activated!</h2>
          <p>
            Welcome to RestRun! Your tenant key is <code>{{ confirmedTenant()?.tenantKey }}</code>
            ({{ confirmedTenant()?.planName }} · Active until {{ confirmedTenant()?.endDateUtc | date:'mediumDate' }}).
          </p>
          <p class="muted">Your brand assets have been saved and your signed license is now live on the RestRun license server.</p>
          <div class="actions">
            <a [routerLink]="['/manage', confirmedTenant()?.tenantKey]" role="button">Manage Add-ons</a>
            <a [routerLink]="['/renew', confirmedTenant()?.tenantKey]" role="button" class="secondary outline">View Billing / Renewal</a>
          </div>
        </article>
      } @else if (pendingResult()) {
        <article class="checkout-box">
          <h3>Complete Payment ({{ pendingResult()?.currency }} {{ pendingResult()?.amountDue | number:'1.2-2' }})</h3>
          <p>Tenant key reserved: <code>{{ pendingResult()?.tenantKey }}</code></p>
          @if (pendingResult()?.checkout?.mode === 'demo') {
            <p class="muted">Development demo checkout is enabled because live Yoco/PayFast keys are not yet configured in appsettings.</p>
            <button type="button" [attr.aria-busy]="submitting()" (click)="completeDemo()">
              Simulate Successful Payment &amp; Activate
            </button>
          }
        </article>
      } @else {
        <form (ngSubmit)="submit()">
          <div class="grid">
            <label>Restaurant Name *
              <input name="restaurantName" [(ngModel)]="restaurantName" required placeholder="e.g. The Sear House" />
            </label>
            <label>Preferred Domain
              <input name="domain" [(ngModel)]="domain" placeholder="e.g. thesearhouse.com" />
            </label>
          </div>

          <div class="grid">
            <label>Owner / Contact Name *
              <input name="ownerName" [(ngModel)]="ownerName" required />
            </label>
            <label>Owner Email *
              <input name="ownerEmail" type="email" [(ngModel)]="ownerEmail" required />
            </label>
            <label>Phone / WhatsApp
              <input name="ownerPhone" [(ngModel)]="ownerPhone" placeholder="+27 ..." />
            </label>
          </div>

          <div class="grid">
            <label>Plan
              <select name="planSlug" [(ngModel)]="planSlug">
                @for (p of catalog()?.plans ?? []; track p.slug) {
                  <option [value]="p.slug">{{ p.name }} ({{ p.currency }} {{ p.monthlyPrice }}/mo)</option>
                }
              </select>
            </label>
            <label>Billing Cycle
              <select name="billingCycle" [(ngModel)]="billingCycle">
                <option value="Monthly">Monthly</option>
                <option value="Annual">Annual (2 Months Free)</option>
              </select>
            </label>
            <label>Extra Branches
              <input name="extraBranches" type="number" min="0" [(ngModel)]="extraBranches" />
            </label>
          </div>

          <fieldset>
            <legend>Optional Add-ons</legend>
            <div class="addon-chips">
              @for (a of catalog()?.addons ?? []; track a.featureKey) {
                <label class="chip">
                  <input type="checkbox" [checked]="selectedAddons.includes(a.featureKey)" (change)="toggleAddon(a.featureKey)" />
                  {{ a.name }} (+{{ a.currency }} {{ billingCycle === 'Annual' ? a.annualPrice : a.monthlyPrice }})
                </label>
              }
            </div>
          </fieldset>

          <fieldset>
            <legend>Branding Assets (Logo &amp; Favicon)</legend>
            <div class="grid">
              <label>Restaurant Logo (PNG/JPG/WebP, max 2 MB)
                <input type="file" accept=".png,.jpg,.jpeg,.webp" (change)="onFileSelected($event, 'logo')" />
              </label>
              <label>Favicon (PNG/ICO, max 2 MB)
                <input type="file" accept=".png,.ico,.webp" (change)="onFileSelected($event, 'favicon')" />
              </label>
            </div>
            <div class="grid">
              <label>Primary Brand Color
                <input type="color" name="primaryColor" [(ngModel)]="primaryColor" />
              </label>
              <label>Accent Color
                <input type="color" name="accentColor" [(ngModel)]="accentColor" />
              </label>
            </div>
          </fieldset>

          <div class="grid">
            <label>Payment Gateway (ZAR)
              <select name="paymentProvider" [(ngModel)]="paymentProvider">
                <option value="Yoco">Yoco Hosted Checkout (Card)</option>
                <option value="PayFast">PayFast (Card / Instant EFT)</option>
              </select>
            </label>
            <label>Notes / Special Requirements
              <input name="notes" [(ngModel)]="notes" placeholder="Optional onboarding notes" />
            </label>
          </div>

          @if (error()) {
            <p class="error">{{ error() }}</p>
          }

          <button type="submit" [attr.aria-busy]="submitting()">
            Submit &amp; Proceed to Payment
          </button>
        </form>
      }
    </div>
  `,
  styles: [`
    .sub-wrap { max-width: 880px; margin: 0 auto; padding: 2rem 1rem 4rem; }
    .muted { color: var(--pico-muted-color); }
    .addon-chips { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 0.5rem; }
    .chip { display: flex; align-items: center; gap: 0.5rem; font-size: 0.9rem; margin: 0; }
    .error { color: #dc2626; font-weight: 600; }
    .actions { display: flex; gap: 0.75rem; flex-wrap: wrap; margin-top: 1rem; }
    .success-box { border-left: 4px solid #16a34a; }
  `]
})
export class SubscribeComponent implements OnInit {
  readonly catalog = signal<PublicCatalog | null>(null);
  readonly submitting = signal(false);
  readonly error = signal<string | null>(null);
  readonly pendingResult = signal<ApplySubscriptionResponse | null>(null);
  readonly confirmedTenant = signal<{ tenantKey: string; status: string; endDateUtc: string; planName: string } | null>(null);

  restaurantName = '';
  domain = '';
  ownerName = '';
  ownerEmail = '';
  ownerPhone = '';
  country = 'South Africa';
  planSlug = 'starter';
  billingCycle = 'Annual';
  extraBranches = 0;
  selectedAddons: string[] = [];
  paymentProvider = 'Yoco';
  primaryColor = '#ea580c';
  accentColor = '#1f2937';
  notes = '';
  logoFile: File | null = null;
  faviconFile: File | null = null;

  constructor(private api: PlatformApiService, private route: ActivatedRoute) {}

  ngOnInit(): void {
    const qp = this.route.snapshot.queryParamMap;
    if (qp.get('plan')) this.planSlug = qp.get('plan')!;
    if (qp.get('cycle')) this.billingCycle = qp.get('cycle')!;
    if (qp.get('addons')) this.selectedAddons = qp.get('addons')!.split(',').filter(Boolean);
    if (qp.get('extraBranches')) this.extraBranches = Number(qp.get('extraBranches')) || 0;

    // Handle return from Yoco hosted checkout
    const paymentId = Number(qp.get('paymentId'));
    if (paymentId && qp.get('status') === 'success') {
      this.api.confirmYocoPayment(paymentId).subscribe({
        next: res => this.confirmedTenant.set(res),
        error: err => this.error.set(err?.error ?? 'Could not confirm payment yet.')
      });
    }

    this.api.getCatalog().subscribe(cat => this.catalog.set(cat));
  }

  toggleAddon(key: string): void {
    this.selectedAddons = this.selectedAddons.includes(key)
      ? this.selectedAddons.filter(k => k !== key)
      : [...this.selectedAddons, key];
  }

  onFileSelected(event: Event, kind: 'logo' | 'favicon'): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    if (kind === 'logo') this.logoFile = file;
    else this.faviconFile = file;
  }

  submit(): void {
    this.error.set(null);
    this.submitting.set(true);

    this.api.applySubscription({
      restaurantName: this.restaurantName,
      ownerName: this.ownerName,
      ownerEmail: this.ownerEmail,
      ownerPhone: this.ownerPhone,
      domain: this.domain,
      country: this.country,
      planSlug: this.planSlug,
      billingCycle: this.billingCycle,
      addonKeys: this.selectedAddons,
      extraBranches: this.extraBranches,
      paymentProvider: this.paymentProvider,
      primaryColor: this.primaryColor,
      accentColor: this.accentColor,
      notes: this.notes
    }).subscribe({
      next: res => {
        const afterAssets = () => {
          this.submitting.set(false);
          if (res.checkout.mode === 'yoco' && res.checkout.redirectUrl) {
            window.location.href = res.checkout.redirectUrl;
          } else if (res.checkout.mode === 'payfast' && res.checkout.payFastActionUrl && res.checkout.payFastFields) {
            this.api.submitPayFastForm(res.checkout.payFastActionUrl, res.checkout.payFastFields);
          } else {
            this.pendingResult.set(res);
          }
        };

        if (this.logoFile || this.faviconFile) {
          this.api.uploadAssets(res.tenantKey, this.logoFile, this.faviconFile).subscribe({
            next: () => afterAssets(),
            error: () => afterAssets()
          });
        } else {
          afterAssets();
        }
      },
      error: err => {
        this.submitting.set(false);
        this.error.set(typeof err?.error === 'string' ? err.error : 'Failed to create subscription.');
      }
    });
  }

  completeDemo(): void {
    const p = this.pendingResult();
    if (!p) return;
    this.submitting.set(true);
    this.api.completeDemoPayment(p.paymentId).subscribe({
      next: res => {
        this.submitting.set(false);
        this.confirmedTenant.set(res);
      },
      error: err => {
        this.submitting.set(false);
        this.error.set(err?.error ?? 'Demo payment failed.');
      }
    });
  }
}
