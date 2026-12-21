import { Component, OnInit, computed, effect, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { PlatformApiService, PublicAddon, PublicPlan } from '../../platform-api.service';

interface FeatureMeta {
  label: string;
  detail: string;
}

const FEATURE_CATALOG: Record<string, FeatureMeta> = {
  'core.pos': { label: 'POS Terminal & Checkout', detail: 'Counter ordering, split payments & thermal printing' },
  'core.menu': { label: 'Menu & Modifiers', detail: 'Categories, variants, combos & scheduled availability' },
  'core.reports': { label: 'Sales Reports', detail: 'Executive dashboard, daily sales & item velocity' },
  'module.kds': { label: 'Kitchen Display (KDS) & Tables', detail: 'Live Kanban tickets, prep timers, forecast & dine-in floor tables' },
  'module.qr_ordering': { label: 'Online Ordering, Customers & Map', detail: 'QR & web ordering, customers directory, feedback, location heatmap & TV boards' },
  'module.inventory': { label: 'Inventory & Purchasing', detail: 'Stock tracking, stock counts, suppliers & purchase orders' },
  'module.accounting': { label: 'Accounting, Financial Reports & Day Closure', detail: 'Chart of accounts, journals, banks, trial balance, revenue P&L & day closure' },
  'module.driver_deliveries': { label: 'In-House Driver Deliveries', detail: 'Assign own drivers and track delivery fulfillment' },
  'payment.yoco': { label: 'Yoco Online Payments', detail: 'Accept card payments into your business Yoco account' },
  'payment.payfast': { label: 'PayFast + Saved Cards', detail: 'Instant EFT, cards & tokenized returning-customer checkout' },
  'integration.uber_eats': { label: 'Uber Eats Integration', detail: 'Auto menu/stock sync & live orders straight to POS/KDS' },
  'integration.uber_direct': { label: 'Uber Direct Couriers', detail: 'On-demand courier dispatch for direct online orders' },
  'mobile.android': { label: 'Branded Android App & Notifications', detail: 'Your own Google Play ordering app + customer push notifications' },
  'mobile.ios': { label: 'Branded iOS App & Notifications', detail: 'Your own Apple App Store ordering app + customer push notifications' }
};

const PLAN_AUDIENCE: Record<string, { badge: string; audience: string }> = {
  starter: {
    badge: 'Best Entry Point',
    audience: 'Ideal for takeaways, cafés, retail counters, and single-branch businesses starting lean.'
  },
  growth: {
    badge: 'Most Popular',
    audience: 'Built for busy venues and food businesses running live order screens and QR ordering.'
  },
  enterprise: {
    badge: 'Complete Suite',
    audience: 'Designed for multi-branch groups needing inventory, accounting & delivery control.'
  }
};

@Component({
  standalone: true,
  imports: [CommonModule, RouterModule],
  selector: 'app-pricing',
  template: `
    <div class="pricing-wrap">
      <!-- HEADER -->
      <header class="pricing-header">
        <span class="eyebrow">Modular Business &amp; POS Pricing · ZAR</span>
        <h1>Pick Your Base Plan, Then Add Only What You Need</h1>
        <p class="lead">
          Start affordably and expand anytime without switching systems or redeploying your business site.
        </p>

        <div class="cycle-switch" role="tablist" aria-label="Billing cycle">
          <button
            type="button"
            role="tab"
            class="cycle-btn"
            [class.active]="cycle() === 'Monthly'"
            (click)="cycle.set('Monthly')"
          >
            Monthly Billing
          </button>
          <button
            type="button"
            role="tab"
            class="cycle-btn"
            [class.active]="cycle() === 'Annual'"
            (click)="cycle.set('Annual')"
          >
            Annual Billing <span class="save-chip">2 Months Free</span>
          </button>
        </div>
      </header>

      @if (loading()) {
        <p aria-busy="true" class="loading-state">Loading plans and modular add-ons...</p>
      } @else {
        <!-- STEP 1: BASE PLANS -->
        <section class="step-section">
          <div class="step-heading">
            <span class="step-badge">Step 1</span>
            <div>
              <h2>Choose Your Base Plan</h2>
              <p class="muted">Click any plan card to compare what's included and update your live estimate below.</p>
            </div>
          </div>

          <div class="plans-grid">
            @for (plan of plans(); track plan.slug) {
              <article
                class="plan-card"
                [class.selected]="selectedPlanSlug() === plan.slug"
                [class.featured]="plan.isFeatured"
                (click)="selectedPlanSlug.set(plan.slug)"
              >
                <div class="plan-head">
                  <div class="plan-badges">
                    <span class="plan-tier-badge" [class.hot]="plan.isFeatured">
                      {{ planAudience(plan.slug).badge }}
                    </span>
                    @if (selectedPlanSlug() === plan.slug) {
                      <span class="selected-pill">✓ Selected</span>
                    }
                  </div>

                  <h3>{{ plan.name }}</h3>
                  <p class="plan-desc">{{ plan.description }}</p>
                  <p class="plan-audience">{{ planAudience(plan.slug).audience }}</p>

                  <div class="price-block">
                    <div class="price-main">
                      <span class="curr">{{ plan.currency }}</span>
                      <strong>{{ (cycle() === 'Annual' ? plan.annualPrice : plan.monthlyPrice) | number:'1.0-0' }}</strong>
                      <span class="per">/{{ cycle() === 'Annual' ? 'year' : 'month' }}</span>
                    </div>
                    @if (cycle() === 'Annual') {
                      <small class="effective-rate">
                        Equals {{ plan.currency }} {{ (plan.annualPrice / 12) | number:'1.0-0' }}/mo · Save {{ plan.currency }} {{ (plan.monthlyPrice * 12 - plan.annualPrice) | number:'1.0-0' }}/yr
                      </small>
                    } @else {
                      <small class="effective-rate">
                        Or {{ plan.currency }} {{ plan.annualPrice | number:'1.0-0' }}/yr on annual billing
                      </small>
                    }
                    @if (plan.domainHostingSetupFee > 0) {
                      <small class="setup-tag">+{{ plan.currency }} {{ plan.domainHostingSetupFee | number:'1.0-0' }} one-time domain &amp; hosting setup</small>
                    }
                  </div>

                  <div class="quota-strip">
                    <span><strong>{{ plan.defaultMaxBranches }}</strong> {{ plan.defaultMaxBranches === 1 ? 'Branch' : 'Branches' }} Included</span>
                    <span><strong>{{ plan.gracePeriodDays }}-Day</strong> Renewal Grace</span>
                  </div>
                </div>

                <div class="plan-features">
                  <div class="features-label">What's Included ({{ plan.includedFeatures.length }} modules)</div>
                  <ul>
                    @for (feat of plan.includedFeatures; track feat) {
                      <li>
                        <strong>{{ featureInfo(feat).label }}</strong>
                        <span>{{ featureInfo(feat).detail }}</span>
                      </li>
                    }
                  </ul>
                </div>

                <div class="plan-footer">
                  <button
                    type="button"
                    class="plan-select-btn"
                    [class.tab-btn]="selectedPlanSlug() !== plan.slug"
                  >
                    {{ selectedPlanSlug() === plan.slug ? '✓ Selected Plan' : 'Choose ' + plan.name }}
                  </button>
                </div>
              </article>
            }
          </div>
        </section>

        <!-- STEP 2: FULL-WIDTH MODULAR ADD-ONS & EXTRA BRANCHES -->
        <section class="step-section addons-full">
          <div class="step-heading">
            <span class="step-badge">Step 2</span>
            <div>
              <h2>Customize with Full-Width Modular Add-ons &amp; Branches</h2>
              <p class="muted">
                Toggle optional modules below. Anything already included in <strong>{{ selectedPlan()?.name }}</strong> is automatically marked free.
              </p>
            </div>
          </div>

          <!-- FULL-WIDTH EXTRA BRANCHES CARD -->
          <div class="branch-banner">
            <div class="branch-copy">
              <span class="cat-chip">Scale Multi-Branch</span>
              <h3>Additional Branches</h3>
              <p class="muted">
                Your <strong>{{ selectedPlan()?.name }}</strong> plan includes {{ selectedPlan()?.defaultMaxBranches ?? 1 }} branch(es).
                Add extra branches at <strong>{{ currency() }} {{ selectedPlan()?.extraBranchMonthlyPrice ?? 199 }}/mo</strong>
                (or {{ currency() }} {{ (selectedPlan()?.extraBranchMonthlyPrice ?? 199) * 10 }}/yr) per branch.
              </p>
            </div>
            <div class="branch-controls">
              <div class="stepper">
                <button type="button" class="surface-btn step-btn" (click)="changeBranches(-1)" [disabled]="extraBranches() === 0">−</button>
                <div class="branch-count">
                  <strong>{{ extraBranches() }}</strong>
                  <small>extra</small>
                </div>
                <button type="button" class="surface-btn step-btn" (click)="changeBranches(1)">+</button>
              </div>
              <div class="branch-total">
                <span>Total Branches: <strong>{{ (selectedPlan()?.defaultMaxBranches ?? 1) + extraBranches() }}</strong></span>
                <small>+{{ currency() }} {{ branchesTotal() | number:'1.0-0' }}/{{ cycle() === 'Annual' ? 'yr' : 'mo' }}</small>
              </div>
            </div>
          </div>

          <!-- CATEGORY FILTER TABS -->
          <div class="filter-bar" role="tablist" aria-label="Filter add-ons by category">
            <button
              type="button"
              role="tab"
              class="filter-pill"
              [class.active]="activeCategory() === 'All'"
              (click)="activeCategory.set('All')"
            >
              All Add-ons ({{ addons().length }})
            </button>
            @for (cat of addonCategories(); track cat) {
              <button
                type="button"
                role="tab"
                class="filter-pill"
                [class.active]="activeCategory() === cat"
                (click)="activeCategory.set(cat)"
              >
                {{ cat }}
              </button>
            }
          </div>

          <!-- FULL-WIDTH ADD-ON ROWS -->
          <div class="addons-full-list">
            @for (addon of filteredAddons(); track addon.featureKey) {
              <div
                class="addon-card"
                [class.included]="isIncludedInPlan(addon.featureKey)"
                [class.selected]="!isIncludedInPlan(addon.featureKey) && isAddonSelected(addon.featureKey)"
                (click)="!isIncludedInPlan(addon.featureKey) && toggleAddon(addon.featureKey)"
              >
                <div class="addon-check-col">
                  <div class="check-circle" [class.on]="isIncludedInPlan(addon.featureKey) || isAddonSelected(addon.featureKey)" [class.free]="isIncludedInPlan(addon.featureKey)">
                    @if (isIncludedInPlan(addon.featureKey) || isAddonSelected(addon.featureKey)) { ✓ } @else { + }
                  </div>
                </div>

                <div class="addon-body">
                  <div class="addon-title-row">
                    <h4>{{ addon.name }}</h4>
                    <span class="cat-chip">{{ addon.category }}</span>
                  </div>
                  <p class="muted">{{ addon.description }}</p>
                </div>

                <div class="addon-price-col">
                  @if (isIncludedInPlan(addon.featureKey)) {
                    <span class="included-badge">✓ Included in {{ selectedPlan()?.name }}</span>
                  } @else {
                    <div class="addon-cost">
                      <strong>+{{ addon.currency }} {{ (cycle() === 'Annual' ? addon.annualPrice : addon.monthlyPrice) | number:'1.0-0' }}</strong>
                      <span>/{{ cycle() === 'Annual' ? 'year' : 'month' }}</span>
                    </div>
                    @if (addon.oneTimeSetupFee > 0) {
                      <small class="setup-tag">+{{ addon.currency }} {{ addon.oneTimeSetupFee | number:'1.0-0' }} one-time setup</small>
                    }
                    <span class="toggle-hint">
                      {{ isAddonSelected(addon.featureKey) ? 'Selected — click to remove' : 'Click to add' }}
                    </span>
                  }
                </div>
              </div>
            }
          </div>
        </section>

        <!-- FULL-WIDTH LIVE SELECTION SUMMARY & CHECKOUT DOCK -->
        <section class="summary-dock">
          <div class="summary-top">
            <div>
              <span class="eyebrow-sm">Your Live Configuration</span>
              <h3>
                {{ selectedPlan()?.name }} ({{ cycle() }}) ·
                {{ (selectedPlan()?.defaultMaxBranches ?? 1) + extraBranches() }}
                {{ ((selectedPlan()?.defaultMaxBranches ?? 1) + extraBranches()) === 1 ? 'Branch' : 'Branches' }}
              </h3>
              <div class="selected-chips">
                <span class="sel-chip base">{{ selectedPlan()?.includedFeatures?.length ?? 0 }} Base Modules</span>
                @for (a of billableAddons(); track a.featureKey) {
                  <span class="sel-chip">+ {{ a.name }}</span>
                }
                @if (extraBranches() > 0) {
                  <span class="sel-chip">+ {{ extraBranches() }} Extra Branch(es)</span>
                }
              </div>
            </div>

            <div class="summary-numbers">
              <div class="num-breakdown">
                <span>Plan: <strong>{{ currency() }} {{ planPrice() | number:'1.2-2' }}</strong></span>
                <span>Add-ons ({{ billableAddons().length }}): <strong>{{ currency() }} {{ addonsTotal() | number:'1.2-2' }}</strong></span>
                <span>Branches: <strong>{{ currency() }} {{ branchesTotal() | number:'1.2-2' }}</strong></span>
                @if (domainHostingSetupFee() > 0) {
                  <span>Domain &amp; Hosting Setup: <strong>{{ currency() }} {{ domainHostingSetupFee() | number:'1.2-2' }}</strong></span>
                }
                @if (addonSetupTotal() > 0) {
                  <span>Mobile App Setup: <strong>{{ currency() }} {{ addonSetupTotal() | number:'1.2-2' }}</strong></span>
                }
              </div>
              <div class="due-box">
                <div>
                  <small>Total Due Today</small>
                  <div class="due-amount">{{ currency() }} {{ dueToday() | number:'1.2-2' }}</div>
                  <small class="muted">Recurring {{ cycle().toLowerCase() }}: {{ currency() }} {{ recurringTotal() | number:'1.2-2' }}</small>
                </div>
                <button type="button" class="proceed-btn" (click)="proceedToSubscribe()">
                  Continue to Subscribe →
                </button>
              </div>
            </div>
          </div>
        </section>
      }
    </div>
  `,
  styles: [`
    .pricing-wrap { max-width: 1180px; margin: 0 auto; padding: 2rem 1rem 4.5rem; }
    .pricing-header { text-align: center; max-width: 760px; margin: 0 auto 2.75rem; }
    .eyebrow {
      display: inline-block;
      padding: 0.3rem 0.9rem;
      border-radius: 999px;
      font-size: 0.82rem;
      font-weight: 700;
      background: var(--restrun-orange-soft);
      color: var(--restrun-orange);
      border: 1px solid var(--restrun-orange-border);
      margin-bottom: 0.85rem;
    }
    .pricing-header h1 { font-size: clamp(1.9rem, 3.6vw, 2.8rem); margin-bottom: 0.65rem; line-height: 1.15; }
    .lead { color: var(--pico-muted-color); font-size: 1.05rem; margin-bottom: 1.5rem; }

    .cycle-switch {
      display: inline-flex;
      gap: 0.45rem;
      padding: 0.35rem;
      border-radius: 999px;
      border: 1px solid var(--restrun-border);
      background: var(--restrun-surface-subtle);
    }
    .cycle-btn {
      border-radius: 999px;
      padding: 0.5rem 1.15rem;
      font-size: 0.9rem;
      font-weight: 600;
      margin: 0;
      display: inline-flex;
      align-items: center;
      gap: 0.45rem;
      border-color: transparent !important;
    }
    .save-chip {
      font-size: 0.72rem;
      font-weight: 700;
      padding: 0.15rem 0.5rem;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.22);
    }
    .cycle-btn:not(.active) .save-chip {
      background: var(--restrun-orange-soft);
      color: var(--restrun-orange);
    }

    .loading-state { text-align: center; padding: 3rem 0; }
    .muted { color: var(--pico-muted-color); font-size: 0.92rem; margin: 0; }

    .step-section { margin-bottom: 3rem; }
    .step-heading {
      display: flex;
      align-items: flex-start;
      gap: 0.9rem;
      margin-bottom: 1.5rem;
    }
    .step-heading h2 { margin: 0 0 0.2rem; font-size: 1.5rem; }
    .step-badge {
      padding: 0.3rem 0.75rem;
      border-radius: 8px;
      font-size: 0.78rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      background: var(--restrun-orange);
      color: #fff;
      white-space: nowrap;
      margin-top: 0.2rem;
    }

    .plans-grid {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 1.35rem;
      align-items: stretch;
    }
    @media (max-width: 960px) { .plans-grid { grid-template-columns: 1fr; } }

    .plan-card {
      margin: 0;
      padding: 1.5rem;
      border-radius: 14px;
      border: 2px solid var(--restrun-border);
      background: var(--restrun-surface);
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      cursor: pointer;
      transition: border-color 0.18s ease, box-shadow 0.18s ease, transform 0.15s ease;
    }
    .plan-card:hover {
      border-color: var(--restrun-orange-border);
      transform: translateY(-2px);
    }
    .plan-card.selected {
      border-color: var(--restrun-orange);
      box-shadow: 0 18px 40px -20px rgba(234, 88, 12, 0.45);
    }
    .plan-badges {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 0.5rem;
      margin-bottom: 0.75rem;
    }
    .plan-tier-badge {
      font-size: 0.74rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      padding: 0.22rem 0.65rem;
      border-radius: 999px;
      background: var(--restrun-surface-subtle);
      color: var(--restrun-text-muted);
      border: 1px solid var(--restrun-border);
    }
    .plan-tier-badge.hot {
      background: var(--restrun-orange-soft);
      color: var(--restrun-orange);
      border-color: var(--restrun-orange-border);
    }
    .selected-pill {
      font-size: 0.76rem;
      font-weight: 700;
      padding: 0.2rem 0.65rem;
      border-radius: 999px;
      background: var(--restrun-orange);
      color: #fff;
    }

    .plan-card h3 { margin: 0 0 0.35rem; font-size: 1.4rem; }
    .plan-desc { font-size: 0.92rem; color: var(--pico-color); margin: 0 0 0.35rem; font-weight: 500; }
    .plan-audience { font-size: 0.85rem; color: var(--pico-muted-color); margin: 0 0 1.15rem; }

    .price-block {
      padding: 0.9rem 1rem;
      border-radius: 10px;
      background: var(--restrun-surface-subtle);
      border: 1px solid var(--restrun-border);
      margin-bottom: 0.9rem;
    }
    .price-main { display: flex; align-items: baseline; gap: 0.25rem; }
    .price-main .curr { font-size: 0.95rem; font-weight: 700; color: var(--restrun-orange); }
    .price-main strong { font-size: 2rem; line-height: 1; font-family: var(--pico-font-family-headings); }
    .price-main .per { font-size: 0.9rem; color: var(--pico-muted-color); }
    .effective-rate { display: block; margin-top: 0.3rem; font-size: 0.78rem; color: var(--pico-muted-color); }

    .quota-strip {
      display: flex;
      justify-content: space-between;
      gap: 0.5rem;
      font-size: 0.82rem;
      padding: 0.55rem 0;
      border-bottom: 1px solid var(--restrun-border);
      margin-bottom: 1rem;
    }

    .plan-features { flex: 1; margin-bottom: 1.25rem; }
    .features-label {
      font-size: 0.76rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: var(--restrun-orange);
      margin-bottom: 0.65rem;
    }
    .plan-features ul { list-style: none; padding: 0; margin: 0; display: grid; gap: 0.6rem; }
    .plan-features li { padding-left: 1.3rem; position: relative; font-size: 0.86rem; line-height: 1.35; }
    .plan-features li::before {
      content: "✓";
      position: absolute;
      left: 0;
      top: 0;
      color: var(--restrun-orange);
      font-weight: 800;
    }
    .plan-features li strong { display: block; font-size: 0.88rem; }
    .plan-features li span { display: block; font-size: 0.8rem; color: var(--pico-muted-color); }
    .plan-select-btn { width: 100%; margin: 0; font-weight: 700; }

    /* FULL-WIDTH ADD-ONS */
    .branch-banner {
      width: 100%;
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 1.25rem;
      padding: 1.25rem 1.5rem;
      border-radius: 12px;
      border: 1px solid var(--restrun-border);
      background: var(--restrun-surface);
      margin-bottom: 1.5rem;
    }
    .branch-copy { flex: 1; min-width: 260px; }
    .branch-copy h3 { margin: 0.35rem 0 0.25rem; font-size: 1.15rem; }
    .branch-controls { display: flex; align-items: center; gap: 1.5rem; flex-wrap: wrap; }
    .stepper { display: flex; align-items: center; gap: 0.75rem; }
    .step-btn { width: 42px; height: 42px; padding: 0; border-radius: 10px; font-size: 1.25rem; font-weight: 700; margin: 0; }
    .branch-count { text-align: center; min-width: 44px; }
    .branch-count strong { display: block; font-size: 1.25rem; line-height: 1; }
    .branch-count small { font-size: 0.75rem; color: var(--pico-muted-color); }
    .branch-total { text-align: right; }
    .branch-total span { display: block; font-size: 0.9rem; }
    .branch-total small { color: var(--restrun-orange); font-weight: 700; }

    .filter-bar {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
      margin-bottom: 1.25rem;
    }
    .filter-pill {
      padding: 0.45rem 0.95rem;
      font-size: 0.86rem;
      font-weight: 600;
      border-radius: 999px;
      margin: 0;
    }

    .addons-full-list {
      display: flex;
      flex-direction: column;
      gap: 0.85rem;
      width: 100%;
    }
    .addon-card {
      width: 100%;
      display: grid;
      grid-template-columns: auto 1fr auto;
      gap: 1.15rem;
      align-items: center;
      padding: 1.15rem 1.4rem;
      border-radius: 12px;
      border: 2px solid var(--restrun-border);
      background: var(--restrun-surface);
      cursor: pointer;
      transition: border-color 0.16s ease, background-color 0.16s ease, transform 0.12s ease;
    }
    @media (max-width: 720px) {
      .addon-card { grid-template-columns: auto 1fr; }
      .addon-price-col { grid-column: 1 / -1; text-align: left !important; padding-top: 0.5rem; border-top: 1px solid var(--restrun-border); }
    }
    .addon-card:hover:not(.included) {
      border-color: var(--restrun-orange-border);
      background: var(--restrun-surface-hover);
    }
    .addon-card.selected {
      border-color: var(--restrun-orange);
      background: var(--restrun-surface-hover);
    }
    .addon-card.included {
      cursor: default;
      opacity: 0.86;
      background: var(--restrun-surface-subtle);
    }

    .check-circle {
      width: 34px;
      height: 34px;
      border-radius: 50%;
      border: 2px solid var(--restrun-border);
      display: flex;
      align-items: center;
      justify-content: center;
      font-weight: 800;
      font-size: 1rem;
      color: var(--restrun-text-muted);
      background: var(--restrun-surface);
    }
    .check-circle.on {
      border-color: var(--restrun-orange);
      background: var(--restrun-orange);
      color: #fff;
    }
    .check-circle.free {
      border-color: #16a34a;
      background: #16a34a;
      color: #fff;
    }

    .addon-title-row { display: flex; align-items: center; gap: 0.6rem; flex-wrap: wrap; margin-bottom: 0.2rem; }
    .addon-title-row h4 { margin: 0; font-size: 1.05rem; }
    .cat-chip {
      font-size: 0.72rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      padding: 0.16rem 0.55rem;
      border-radius: 999px;
      background: var(--restrun-orange-soft);
      color: var(--restrun-orange);
    }

    .addon-price-col { text-align: right; white-space: nowrap; }
    .addon-cost strong { font-size: 1.15rem; font-family: var(--pico-font-family-headings); }
    .addon-cost span { font-size: 0.84rem; color: var(--pico-muted-color); }
    .setup-tag { display: block; font-size: 0.78rem; color: var(--pico-muted-color); }
    .toggle-hint { display: block; font-size: 0.76rem; font-weight: 600; color: var(--restrun-orange); margin-top: 0.15rem; }
    .included-badge {
      display: inline-block;
      font-size: 0.82rem;
      font-weight: 700;
      padding: 0.3rem 0.75rem;
      border-radius: 999px;
      background: rgba(22, 163, 74, 0.12);
      color: #16a34a;
    }

    /* FULL-WIDTH SUMMARY DOCK */
    .summary-dock {
      width: 100%;
      padding: 1.6rem 1.75rem;
      border-radius: 16px;
      border: 2px solid var(--restrun-orange);
      background: var(--restrun-surface);
      box-shadow: 0 20px 48px -22px rgba(234, 88, 12, 0.4);
    }
    .summary-top {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 1.5rem;
    }
    .eyebrow-sm {
      font-size: 0.75rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: var(--restrun-orange);
    }
    .summary-dock h3 { margin: 0.25rem 0 0.65rem; font-size: 1.35rem; }
    .selected-chips { display: flex; flex-wrap: wrap; gap: 0.45rem; }
    .sel-chip {
      font-size: 0.78rem;
      font-weight: 600;
      padding: 0.22rem 0.65rem;
      border-radius: 999px;
      background: var(--restrun-orange-soft);
      color: var(--restrun-orange);
    }
    .sel-chip.base {
      background: var(--restrun-surface-subtle);
      color: var(--restrun-text);
      border: 1px solid var(--restrun-border);
    }
    .summary-numbers { display: flex; flex-direction: column; gap: 0.85rem; align-items: flex-end; }
    @media (max-width: 780px) { .summary-numbers { align-items: flex-start; width: 100%; } }
    .num-breakdown { display: flex; flex-wrap: wrap; gap: 0.5rem 1.25rem; font-size: 0.86rem; color: var(--pico-muted-color); }
    .due-box { display: flex; align-items: center; gap: 1.25rem; flex-wrap: wrap; }
    .due-amount { font-size: 1.85rem; font-weight: 800; line-height: 1.1; color: var(--restrun-orange); font-family: var(--pico-font-family-headings); }
    .proceed-btn { margin: 0; padding: 0.75rem 1.5rem; font-weight: 700; font-size: 1rem; }
  `]
})
export class PricingComponent implements OnInit {
  readonly loading = signal(true);
  readonly plans = signal<PublicPlan[]>([]);
  readonly addons = signal<PublicAddon[]>([]);
  readonly cycle = signal<'Monthly' | 'Annual'>('Monthly');
  readonly selectedPlanSlug = signal<string>('growth');
  readonly selectedAddons = signal<string[]>([]);
  readonly extraBranches = signal<number>(0);
  readonly activeCategory = signal<string>('All');

  readonly selectedPlan = computed(() =>
    this.plans().find(p => p.slug === this.selectedPlanSlug()) ?? this.plans()[0] ?? null
  );
  readonly currency = computed(() => this.selectedPlan()?.currency ?? 'ZAR');
  readonly addonCategories = computed(() =>
    Array.from(new Set(this.addons().map(a => a.category)))
  );
  readonly filteredAddons = computed(() => {
    const cat = this.activeCategory();
    return cat === 'All' ? this.addons() : this.addons().filter(a => a.category === cat);
  });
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
  readonly domainHostingSetupFee = computed(() =>
    Math.max(0, this.selectedPlan()?.domainHostingSetupFee ?? 0)
  );
  readonly addonSetupTotal = computed(() =>
    this.billableAddons().reduce((sum, a) => sum + a.oneTimeSetupFee, 0)
  );
  readonly setupTotal = computed(() => this.domainHostingSetupFee() + this.addonSetupTotal());
  readonly recurringTotal = computed(() => this.planPrice() + this.addonsTotal() + this.branchesTotal());
  readonly dueToday = computed(() => this.recurringTotal() + this.setupTotal());

  constructor(private api: PlatformApiService, private router: Router) {
    effect(() => {
      if (this.loading()) return;
      try {
        sessionStorage.setItem('restrun.pricingDraft', JSON.stringify({
          plan: this.selectedPlanSlug(),
          cycle: this.cycle(),
          addons: this.billableAddons().map(a => a.featureKey),
          extraBranches: this.extraBranches()
        }));
      } catch {
        // ignore storage errors
      }
    });
  }

  ngOnInit(): void {
    let draft: { plan?: string; cycle?: 'Monthly' | 'Annual'; addons?: string[]; extraBranches?: number } | null = null;
    try {
      const raw = sessionStorage.getItem('restrun.pricingDraft');
      if (raw) draft = JSON.parse(raw);
    } catch {
      draft = null;
    }

    this.api.getCatalog().subscribe({
      next: catalog => {
        this.plans.set(catalog.plans);
        this.addons.set(catalog.addons);
        const draftPlan = draft?.plan
          ? catalog.plans.find(p => p.slug.toLowerCase() === draft!.plan!.toLowerCase())
          : null;
        const featured = draftPlan ?? catalog.plans.find(p => p.isFeatured) ?? catalog.plans[0];
        if (featured) this.selectedPlanSlug.set(featured.slug);
        if (draft?.cycle === 'Monthly' || draft?.cycle === 'Annual') this.cycle.set(draft.cycle);
        if (Array.isArray(draft?.addons)) this.selectedAddons.set(draft.addons);
        if (typeof draft?.extraBranches === 'number') this.extraBranches.set(Math.max(0, draft.extraBranches));
        this.loading.set(false);
      },
      error: () => this.loading.set(false)
    });
  }

  featureInfo(key: string): FeatureMeta {
    return FEATURE_CATALOG[key.toLowerCase()] ?? { label: key, detail: 'Included platform capability' };
  }

  planAudience(slug: string): { badge: string; audience: string } {
    return PLAN_AUDIENCE[slug.toLowerCase()] ?? {
      badge: 'RestRun Plan',
      audience: 'Flexible business plan with modular add-on support.'
    };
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
    const addonKeys = this.billableAddons().map(a => a.featureKey);
    try {
      sessionStorage.setItem('restrun.pricingDraft', JSON.stringify({
        plan: this.selectedPlanSlug(),
        cycle: this.cycle(),
        addons: addonKeys,
        extraBranches: this.extraBranches()
      }));
    } catch {
      // ignore storage errors in restricted environments
    }

    this.router.navigate(['/subscribe'], {
      queryParams: {
        plan: this.selectedPlanSlug(),
        cycle: this.cycle(),
        addons: addonKeys.join(','),
        extraBranches: this.extraBranches()
      }
    });
  }
}
