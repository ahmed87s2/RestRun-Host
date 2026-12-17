import { Component, OnInit, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { PlatformApiService, PublicAddon, PublicPlan } from '../../platform-api.service';

@Component({
  standalone: true,
  imports: [CommonModule, RouterModule],
  selector: 'app-pricing',
  template: `
    <div class="pricing-wrap">
      <header class="pricing-header">
        <h1>Transparent, Modular Pricing</h1>
        <p>Start with an affordable base plan and toggle only the add-ons your restaurant needs.</p>
        <div class="cycle-toggle" role="group">
          <button type="button" [class.outline]="cycle() !== 'Monthly'" (click)="cycle.set('Monthly')">Monthly</button>
          <button type="button" [class.outline]="cycle() !== 'Annual'" (click)="cycle.set('Annual')">Annual (2 Months Free)</button>
        </div>
      </header>

      @if (loading()) {
        <p aria-busy="true">Loading plans and add-ons...</p>
      } @else {
        <div class="plans-grid">
          @for (plan of plans(); track plan.slug) {
            <article class="plan-card" [class.selected]="selectedPlanSlug() === plan.slug" (click)="selectedPlanSlug.set(plan.slug)">
              <div class="plan-top">
                <div class="plan-title-row">
                  <h3>{{ plan.name }}</h3>
                  @if (plan.isFeatured) { <span class="badge">Popular</span> }
                </div>
                <p class="muted">{{ plan.description }}</p>
                <div class="price">
                  <strong>{{ plan.currency }} {{ (cycle() === 'Annual' ? plan.annualPrice : plan.monthlyPrice) | number:'1.0-0' }}</strong>
                  <span>/ {{ cycle() === 'Annual' ? 'year' : 'month' }}</span>
                </div>
                <small>Includes {{ plan.defaultMaxBranches }} branch(es) · {{ plan.includedFeatures.length }} core modules</small>
              </div>
              <button type="button" [class.outline]="selectedPlanSlug() !== plan.slug">
                {{ selectedPlanSlug() === plan.slug ? 'Selected Plan' : 'Select ' + plan.name }}
              </button>
            </article>
          }
        </div>

        <div class="calculator-layout">
          <section class="addons-panel">
            <h2>Optional Add-ons &amp; Integrations</h2>
            <p class="muted">Add or remove features anytime. Modules already included in your selected plan are automatically free.</p>

            <div class="branch-box">
              <div>
                <strong>Additional Branches</strong>
                <div class="muted">
                  {{ selectedPlan()?.currency ?? 'ZAR' }}
                  {{ selectedPlan()?.extraBranchMonthlyPrice ?? 199 }}/mo per extra branch
                </div>
              </div>
              <div class="stepper">
                <button type="button" class="outline" (click)="changeBranches(-1)">−</button>
                <span>{{ extraBranches() }}</span>
                <button type="button" class="outline" (click)="changeBranches(1)">+</button>
              </div>
            </div>

            @for (cat of addonCategories(); track cat) {
              <h4 class="cat-title">{{ cat }}</h4>
              <div class="addon-list">
                @for (addon of addonsByCategory(cat); track addon.featureKey) {
                  <label class="addon-row" [class.included]="isIncludedInPlan(addon.featureKey)">
                    <input
                      type="checkbox"
                      [checked]="isIncludedInPlan(addon.featureKey) || isAddonSelected(addon.featureKey)"
                      [disabled]="isIncludedInPlan(addon.featureKey)"
                      (change)="toggleAddon(addon.featureKey)"
                    />
                    <div class="addon-info">
                      <strong>{{ addon.name }}</strong>
                      <small class="muted">{{ addon.description }}</small>
                    </div>
                    <div class="addon-price">
                      @if (isIncludedInPlan(addon.featureKey)) {
                        <span class="included-pill">Included</span>
                      } @else {
                        <strong>+{{ addon.currency }} {{ (cycle() === 'Annual' ? addon.annualPrice : addon.monthlyPrice) | number:'1.0-0' }}</strong>
                        <small>/{{ cycle() === 'Annual' ? 'yr' : 'mo' }}</small>
                        @if (addon.oneTimeSetupFee > 0) {
                          <div class="setup-fee">+{{ addon.currency }} {{ addon.oneTimeSetupFee | number:'1.0-0' }} setup</div>
                        }
                      }
                    </div>
                  </label>
                }
              </div>
            }
          </section>

          <aside class="summary-card">
            <article>
              <h3>Your Estimate</h3>
              <dl class="summary-list">
                <div><dt>Plan ({{ selectedPlan()?.name }})</dt><dd>{{ currency() }} {{ planPrice() | number:'1.2-2' }}</dd></div>
                <div><dt>Selected Add-ons ({{ billableAddons().length }})</dt><dd>{{ currency() }} {{ addonsTotal() | number:'1.2-2' }}</dd></div>
                <div><dt>Extra Branches ({{ extraBranches() }})</dt><dd>{{ currency() }} {{ branchesTotal() | number:'1.2-2' }}</dd></div>
                @if (setupTotal() > 0) {
                  <div><dt>One-time Mobile Setup</dt><dd>{{ currency() }} {{ setupTotal() | number:'1.2-2' }}</dd></div>
                }
                <div class="total-row">
                  <dt>Total Due Today</dt>
                  <dd>{{ currency() }} {{ dueToday() | number:'1.2-2' }}</dd>
                </div>
              </dl>
              <button type="button" class="full-btn" (click)="proceedToSubscribe()">
                Continue to Subscribe →
              </button>
              <small class="muted">Recurring {{ cycle().toLowerCase() }}: {{ currency() }} {{ recurringTotal() | number:'1.2-2' }}</small>
            </article>
          </aside>
        </div>
      }
    </div>
  `,
  styles: [`
    .pricing-wrap { max-width: 1140px; margin: 0 auto; padding: 2rem 1rem 4rem; }
    .pricing-header { text-align: center; margin-bottom: 2rem; }
    .cycle-toggle { display: inline-flex; max-width: 420px; margin-top: 0.75rem; }
    .plans-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 1.25rem; margin-bottom: 2.5rem; }
    .plan-card { cursor: pointer; display: flex; flex-direction: column; justify-content: space-between; border: 2px solid transparent; transition: border-color 0.15s; margin: 0; }
    .plan-card.selected { border-color: var(--pico-primary); }
    .plan-title-row { display: flex; justify-content: space-between; align-items: center; }
    .badge { font-size: 0.75rem; font-weight: 700; padding: 0.2rem 0.6rem; border-radius: 999px; background: var(--pico-primary); color: #fff; }
    .price { margin: 1rem 0 0.35rem; font-size: 1.6rem; }
    .price span { font-size: 0.9rem; color: var(--pico-muted-color); margin-left: 0.25rem; }
    .muted { color: var(--pico-muted-color); font-size: 0.9rem; }
    .calculator-layout { display: grid; grid-template-columns: 1fr 340px; gap: 2rem; align-items: start; }
    @media (max-width: 900px) { .calculator-layout { grid-template-columns: 1fr; } }
    .branch-box { display: flex; justify-content: space-between; align-items: center; padding: 1rem; border: 1px solid var(--pico-muted-border-color); border-radius: 8px; margin-bottom: 1.5rem; }
    .stepper { display: flex; align-items: center; gap: 0.75rem; }
    .stepper button { width: 38px; padding: 0.25rem; margin: 0; }
    .cat-title { margin: 1.25rem 0 0.5rem; font-size: 0.95rem; text-transform: uppercase; letter-spacing: 0.04em; color: var(--pico-primary); }
    .addon-list { display: flex; flex-direction: column; gap: 0.65rem; }
    .addon-row { display: grid; grid-template-columns: auto 1fr auto; gap: 0.85rem; align-items: center; padding: 0.85rem 1rem; border: 1px solid var(--pico-muted-border-color); border-radius: 8px; cursor: pointer; margin: 0; }
    .addon-row.included { opacity: 0.75; }
    .addon-info { display: flex; flex-direction: column; }
    .addon-price { text-align: right; white-space: nowrap; }
    .setup-fee { font-size: 0.75rem; color: var(--pico-muted-color); }
    .included-pill { font-size: 0.8rem; font-weight: 600; color: #16a34a; }
    .summary-card { position: sticky; top: 1.5rem; }
    .summary-list { margin: 1rem 0; }
    .summary-list > div { display: flex; justify-content: space-between; padding: 0.45rem 0; border-bottom: 1px solid var(--pico-muted-border-color); }
    .summary-list dd { margin: 0; font-weight: 600; }
    .total-row { font-size: 1.15rem; font-weight: 700; border-bottom: none !important; padding-top: 0.75rem !important; }
    .full-btn { width: 100%; }
  `]
})
export class PricingComponent implements OnInit {
  readonly loading = signal(true);
  readonly plans = signal<PublicPlan[]>([]);
  readonly addons = signal<PublicAddon[]>([]);
  readonly cycle = signal<'Monthly' | 'Annual'>('Annual');
  readonly selectedPlanSlug = signal<string>('starter');
  readonly selectedAddons = signal<string[]>([]);
  readonly extraBranches = signal<number>(0);

  readonly selectedPlan = computed(() =>
    this.plans().find(p => p.slug === this.selectedPlanSlug()) ?? this.plans()[0] ?? null
  );
  readonly currency = computed(() => this.selectedPlan()?.currency ?? 'ZAR');
  readonly addonCategories = computed(() =>
    Array.from(new Set(this.addons().map(a => a.category)))
  );
  readonly billableAddons = computed(() => {
    const included = new Set((this.selectedPlan()?.includedFeatures ?? []).map(f => f.toLowerCase()));
    const chosen = new Set(this.selectedAddons().map(f => f.toLowerCase()));
    return this.addons().filter(a => chosen.has(a.featureKey.toLowerCase()) && !included.has(a.featureKey.toLowerCase()));
  });
  readonly planPrice = computed(() => {
    const p = this.selectedPlan();
    if (!p) return 0;
    return this.cycle() === 'Annual' ? p.annualPrice : p.monthlyPrice;
  });
  readonly addonsTotal = computed(() =>
    this.billableAddons().reduce((sum, a) => sum + (this.cycle() === 'Annual' ? a.annualPrice : a.monthlyPrice), 0)
  );
  readonly branchesTotal = computed(() => {
    const unit = this.selectedPlan()?.extraBranchMonthlyPrice ?? 199;
    return this.extraBranches() * (this.cycle() === 'Annual' ? unit * 10 : unit);
  });
  readonly setupTotal = computed(() =>
    this.billableAddons().reduce((sum, a) => sum + a.oneTimeSetupFee, 0)
  );
  readonly recurringTotal = computed(() => this.planPrice() + this.addonsTotal() + this.branchesTotal());
  readonly dueToday = computed(() => this.recurringTotal() + this.setupTotal());

  constructor(private api: PlatformApiService, private router: Router) {}

  ngOnInit(): void {
    this.api.getCatalog().subscribe({
      next: catalog => {
        this.plans.set(catalog.plans);
        this.addons.set(catalog.addons);
        const featured = catalog.plans.find(p => p.isFeatured) ?? catalog.plans[0];
        if (featured) this.selectedPlanSlug.set(featured.slug);
        this.loading.set(false);
      },
      error: () => this.loading.set(false)
    });
  }

  addonsByCategory(category: string): PublicAddon[] {
    return this.addons().filter(a => a.category === category);
  }

  isIncludedInPlan(key: string): boolean {
    return (this.selectedPlan()?.includedFeatures ?? []).some(f => f.toLowerCase() === key.toLowerCase());
  }

  isAddonSelected(key: string): boolean {
    return this.selectedAddons().includes(key);
  }

  toggleAddon(key: string): void {
    const current = this.selectedAddons();
    this.selectedAddons.set(
      current.includes(key) ? current.filter(k => k !== key) : [...current, key]
    );
  }

  changeBranches(delta: number): void {
    this.extraBranches.set(Math.max(0, this.extraBranches() + delta));
  }

  proceedToSubscribe(): void {
    this.router.navigate(['/subscribe'], {
      queryParams: {
        plan: this.selectedPlanSlug(),
        cycle: this.cycle(),
        addons: this.billableAddons().map(a => a.featureKey).join(','),
        extraBranches: this.extraBranches()
      }
    });
  }
}
