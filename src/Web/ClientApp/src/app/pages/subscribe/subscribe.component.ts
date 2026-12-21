import { Component, OnInit, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { ApplySubscriptionResponse, PlatformApiService, PublicCatalog } from '../../platform-api.service';

interface PricingDraft {
  plan?: string;
  cycle?: 'Monthly' | 'Annual';
  addons?: string[];
  extraBranches?: number;
}

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  selector: 'app-subscribe',
  template: `
    <div class="sub-wrap">
      <header class="sub-header">
        <span class="eyebrow">Fast Self-Serve Onboarding</span>
        <h1>Launch Your Business on RestRun</h1>
        <p class="muted">
          @if (hasPreselectedPlan()) {
            Complete 3 quick steps — your selected plan and add-ons are ready to confirm.
          } @else {
            Complete 3 quick steps to configure your business, branding, plan, and payment.
          }
        </p>
      </header>

      @if (confirmedTenant()) {
        <article class="state-card success">
          <div class="state-icon">✓</div>
          <h2>Subscription Activated!</h2>
          <p>
            Welcome to RestRun! Your tenant key is <code>{{ confirmedTenant()?.tenantKey }}</code>
            ({{ confirmedTenant()?.planName }} · Active until {{ confirmedTenant()?.endDateUtc | date:'mediumDate' }}).
          </p>
          <p class="muted">Your brand assets have been saved and your signed license is now live on the RestRun license server.</p>
          <div class="state-actions">
            <a [routerLink]="['/manage', confirmedTenant()?.tenantKey]" role="button">Manage Add-ons</a>
            <a [routerLink]="['/renew', confirmedTenant()?.tenantKey]" role="button" class="secondary">View Billing / Renewal</a>
          </div>
        </article>
      } @else if (pendingResult()) {
        <article class="state-card">
          <span class="eyebrow">Payment Pending</span>
          <h2>Complete Payment · {{ pendingResult()?.currency }} {{ pendingResult()?.amountDue | number:'1.2-2' }}</h2>
          <p>Tenant key reserved: <code>{{ pendingResult()?.tenantKey }}</code></p>
          @if (pendingResult()?.checkout?.mode === 'demo') {
            <p class="muted">Development demo checkout is enabled while live Yoco/PayFast keys are not yet configured.</p>
            <button type="button" [attr.aria-busy]="submitting()" (click)="completeDemo()">
              Simulate Successful Payment &amp; Activate Now
            </button>
          }
        </article>
      } @else {
        <!-- STEP PROGRESS BAR -->
        <nav class="stepper-bar" aria-label="Onboarding steps">
          <button type="button" class="step-pill surface-btn" [class.active]="step() === 1" [class.done]="step() > 1" (click)="goToStep(1)">
            <span class="num">{{ step() > 1 ? '✓' : '1' }}</span>
            <span>Business Details</span>
          </button>
          <button type="button" class="step-pill surface-btn" [class.active]="step() === 2" [class.done]="step() > 2" (click)="goToStep(2)">
            <span class="num">{{ step() > 2 ? '✓' : '2' }}</span>
            <span>Brand &amp; Assets</span>
          </button>
          <button type="button" class="step-pill surface-btn" [class.active]="step() === 3" (click)="goToStep(3)">
            <span class="num">3</span>
            <span>Plan &amp; Payment</span>
          </button>
        </nav>

        <div class="sub-layout">
          <!-- LEFT: WIZARD FORM -->
          <div class="wizard-col">
            <!-- STEP 1: BUSINESS DETAILS -->
            @if (step() === 1) {
              <article class="wizard-card">
                <div class="card-head">
                  <h2>1. Tell Us About Your Business</h2>
                  <p class="muted">We use these details to provision your tenant, domain, and license notifications.</p>
                </div>

                <div class="field-grid two">
                  <label>Business Name *
                    <input name="restaurantName" [ngModel]="restaurantName()" (ngModelChange)="restaurantName.set($event)" required placeholder="e.g. Pando Studio, Bean &amp; Co., The Sear House" />
                  </label>
                  <label>Preferred Domain
                    <input name="domain" [ngModel]="domain()" (ngModelChange)="domain.set($event)" placeholder="e.g. yourbusiness.com" />
                    <small class="hint">Preview: <code>https://{{ domainPreview() }}</code></small>
                  </label>
                </div>

                <div class="field-grid two">
                  <label>Owner / Contact Name *
                    <input name="ownerName" [ngModel]="ownerName()" (ngModelChange)="ownerName.set($event)" required placeholder="Full name" />
                  </label>
                  <label>Owner Email *
                    <input name="ownerEmail" type="email" [ngModel]="ownerEmail()" (ngModelChange)="ownerEmail.set($event)" required placeholder="owner@yourbusiness.com" />
                  </label>
                </div>

                <div class="field-grid two">
                  <label>Phone / WhatsApp
                    <input name="ownerPhone" [ngModel]="ownerPhone()" (ngModelChange)="ownerPhone.set($event)" placeholder="+27 82 000 0000" />
                  </label>
                  <label>Country
                    <input name="country" [ngModel]="country()" (ngModelChange)="country.set($event)" placeholder="South Africa" />
                  </label>
                </div>

                @if (stepError()) {
                  <p class="error">{{ stepError() }}</p>
                }

                <div class="wizard-nav">
                  <a routerLink="/pricing" class="back-link">← Back to Pricing Calculator</a>
                  <button type="button" (click)="nextStep()">Continue to Brand &amp; Assets →</button>
                </div>
              </article>
            }

            <!-- STEP 2: BRAND IDENTITY & UPLOADS -->
            @if (step() === 2) {
              <article class="wizard-card">
                <div class="card-head">
                  <h2>2. Customize Your Brand Identity</h2>
                  <p class="muted">Optional now — upload your logo &amp; favicon and pick brand colors for your white-label POS.</p>
                </div>

                <div class="palette-row">
                  <span class="palette-label">Quick Brand Presets:</span>
                  <div class="swatches">
                    @for (preset of colorPresets; track preset.name) {
                      <button
                        type="button"
                        class="swatch-btn surface-btn"
                        [class.active]="primaryColor() === preset.primary"
                        (click)="applyColorPreset(preset.primary, preset.accent)"
                      >
                        <span class="swatch-dot" [style.background]="preset.primary"></span>
                        {{ preset.name }}
                      </button>
                    }
                  </div>
                </div>

                <div class="field-grid two">
                  <label>Primary Brand Color
                    <div class="color-input-row">
                      <input type="color" [ngModel]="primaryColor()" (ngModelChange)="primaryColor.set($event)" />
                      <code>{{ primaryColor() }}</code>
                    </div>
                  </label>
                  <label>Accent Color
                    <div class="color-input-row">
                      <input type="color" [ngModel]="accentColor()" (ngModelChange)="accentColor.set($event)" />
                      <code>{{ accentColor() }}</code>
                    </div>
                  </label>
                </div>

                <div class="upload-grid">
                  <label class="upload-drop">
                    <input type="file" accept=".png,.jpg,.jpeg,.webp" (change)="onFileSelected($event, 'logo')" />
                    @if (logoPreviewUrl()) {
                      <img [src]="logoPreviewUrl()" alt="Logo preview" class="upload-preview" />
                      <strong>{{ logoFile()?.name }}</strong>
                      <small class="muted">Click to replace logo</small>
                    } @else {
                      <div class="upload-icon">Logo</div>
                      <strong>Upload Business Logo</strong>
                      <small class="muted">PNG, JPG or WebP · Max 2 MB</small>
                    }
                  </label>

                  <label class="upload-drop">
                    <input type="file" accept=".png,.ico,.webp" (change)="onFileSelected($event, 'favicon')" />
                    @if (faviconPreviewUrl()) {
                      <img [src]="faviconPreviewUrl()" alt="Favicon preview" class="upload-preview small" />
                      <strong>{{ faviconFile()?.name }}</strong>
                      <small class="muted">Click to replace favicon</small>
                    } @else {
                      <div class="upload-icon">Icon</div>
                      <strong>Upload Browser Favicon</strong>
                      <small class="muted">PNG, ICO or WebP · Max 2 MB</small>
                    }
                  </label>
                </div>

                <div class="wizard-nav">
                  <button type="button" class="surface-btn" (click)="goToStep(1)">← Back</button>
                  <button type="button" (click)="goToStep(3)">Continue to Plan &amp; Payment →</button>
                </div>
              </article>
            }

            <!-- STEP 3: PRE-SELECTED PLAN, ADD-ONS & PAYMENT -->
            @if (step() === 3) {
              <article class="wizard-card">
                <div class="card-head">
                  @if (!editingPlan()) {
                    <h2>3. Confirm Your Plan &amp; Complete Payment</h2>
                    <p class="muted">Your plan and add-ons are already selected — confirm below or click Edit to adjust.</p>
                  } @else {
                    <h2>3. Choose Your Plan, Add-ons &amp; Payment</h2>
                    <p class="muted">Select your base plan, billing cycle, branches, and optional add-ons below.</p>
                  }
                </div>

                @if (!editingPlan()) {
                  <!-- CONFIRM-ONLY PLAN SUMMARY -->
                  <div class="confirm-plan-box">
                    <div class="confirm-plan-top">
                      <div>
                        <span class="confirm-badge">{{ billingCycle() }} Billing</span>
                        <h3>{{ selectedPlan()?.name ?? planSlug() }} Plan</h3>
                        <small class="muted">
                          {{ totalBranches() }} branch(es) total
                          @if (extraBranches() > 0) {
                            ({{ selectedPlan()?.defaultMaxBranches ?? 1 }} included + {{ extraBranches() }} extra)
                          }
                        </small>
                      </div>
                      <button type="button" class="surface-btn edit-inline-btn" (click)="editingPlan.set(true)">
                        Edit Plan
                      </button>
                    </div>

                    <div class="confirm-plan-details">
                      <div class="confirm-line">
                        <span>Base Plan</span>
                        <strong>{{ currency() }} {{ planPrice() | number:'1.2-2' }} / {{ billingCycle() === 'Annual' ? 'yr' : 'mo' }}</strong>
                      </div>

                      @if (extraBranches() > 0) {
                        <div class="confirm-line">
                          <span>Extra Branches ({{ extraBranches() }})</span>
                          <strong>{{ currency() }} {{ branchesTotal() | number:'1.2-2' }}</strong>
                        </div>
                      }

                      <div class="confirm-line">
                        <span>Modular Add-ons</span>
                        @if (billableAddons().length > 0) {
                          <strong>{{ billableAddons().length }} selected ({{ currency() }} {{ addonsTotal() | number:'1.2-2' }})</strong>
                        } @else {
                          <span class="muted">None added ({{ selectedPlan()?.includedFeatures?.length ?? 0 }} core modules included)</span>
                        }
                      </div>

                      @if (billableAddons().length > 0) {
                        <div class="confirm-addon-chips">
                          @for (a of billableAddons(); track a.featureKey) {
                            <span class="confirm-chip">{{ a.name }}</span>
                          }
                        </div>
                      }

                      @if (setupTotal() > 0) {
                        <div class="confirm-line">
                          <span>One-time Mobile Setup</span>
                          <strong>{{ currency() }} {{ setupTotal() | number:'1.2-2' }}</strong>
                        </div>
                      }
                    </div>
                  </div>
                } @else {
                  @if (hasPreselectedPlan()) {
                    <div class="editor-banner">
                      <span>Editing your plan &amp; add-ons</span>
                      <button type="button" class="surface-btn done-edit-btn" (click)="editingPlan.set(false)">
                        Done Editing
                      </button>
                    </div>
                  }

                  <!-- CYCLE TOGGLE -->
                  <div class="cycle-row" role="tablist">
                    <button type="button" role="tab" class="tab-btn" [class.active]="billingCycle() === 'Monthly'" (click)="billingCycle.set('Monthly')">
                      Monthly Billing
                    </button>
                    <button type="button" role="tab" class="tab-btn" [class.active]="billingCycle() === 'Annual'" (click)="billingCycle.set('Annual')">
                      Annual Billing (2 Months Free)
                    </button>
                  </div>

                  <!-- PLAN CARDS -->
                  <div class="mini-plans">
                    @for (p of catalog()?.plans ?? []; track p.slug) {
                      <button
                        type="button"
                        class="mini-plan surface-btn"
                        [class.active]="planSlug() === p.slug"
                        (click)="planSlug.set(p.slug)"
                      >
                        <div class="mini-plan-top">
                          <strong>{{ p.name }}</strong>
                          @if (planSlug() === p.slug) { <span class="check-tag">✓</span> }
                        </div>
                        <div class="mini-plan-price">
                          {{ p.currency }} {{ (billingCycle() === 'Annual' ? p.annualPrice : p.monthlyPrice) | number:'1.0-0' }}/{{ billingCycle() === 'Annual' ? 'yr' : 'mo' }}
                        </div>
                        <small>{{ p.defaultMaxBranches }} branch(es) · {{ p.includedFeatures.length }} modules</small>
                      </button>
                    }
                  </div>

                  <!-- EXTRA BRANCHES -->
                  <div class="inline-branch-bar">
                    <div>
                      <strong>Additional Branches</strong>
                      <small class="muted">Total branches: {{ totalBranches() }}</small>
                    </div>
                    <div class="stepper">
                      <button type="button" class="surface-btn step-btn" (click)="changeBranches(-1)" [disabled]="extraBranches() === 0">−</button>
                      <strong>{{ extraBranches() }}</strong>
                      <button type="button" class="surface-btn step-btn" (click)="changeBranches(1)">+</button>
                    </div>
                  </div>

                  <!-- ADD-ONS GRID -->
                  <div class="sub-addons-head">
                    <strong>Modular Add-ons</strong>
                    <small class="muted">{{ billableAddons().length }} selected</small>
                  </div>
                  <div class="addon-toggle-grid">
                    @for (a of catalog()?.addons ?? []; track a.featureKey) {
                      <button
                        type="button"
                        class="addon-pill surface-btn"
                        [class.active]="!isIncludedInPlan(a.featureKey) && selectedAddons().includes(a.featureKey)"
                        [class.included]="isIncludedInPlan(a.featureKey)"
                        [disabled]="isIncludedInPlan(a.featureKey)"
                        (click)="toggleAddon(a.featureKey)"
                      >
                        <span class="pill-name">{{ a.name }}</span>
                        @if (isIncludedInPlan(a.featureKey)) {
                          <span class="pill-price inc">Included</span>
                        } @else {
                          <span class="pill-price">
                            +{{ a.currency }} {{ (billingCycle() === 'Annual' ? a.annualPrice : a.monthlyPrice) | number:'1.0-0' }}
                          </span>
                        }
                      </button>
                    }
                  </div>
                }

                <!-- PAYMENT PROVIDER -->
                <div class="sub-addons-head">
                  <strong>Payment Gateway (ZAR)</strong>
                </div>
                <div class="gateway-grid">
                  <button type="button" class="gateway-card surface-btn" [class.active]="paymentProvider() === 'Yoco'" (click)="paymentProvider.set('Yoco')">
                    <strong>Yoco Hosted Checkout</strong>
                    <small>Instant Visa &amp; Mastercard card payment</small>
                  </button>
                  <button type="button" class="gateway-card surface-btn" [class.active]="paymentProvider() === 'PayFast'" (click)="paymentProvider.set('PayFast')">
                    <strong>PayFast Checkout</strong>
                    <small>Instant EFT, Card &amp; South African payment methods</small>
                  </button>
                </div>

                <label class="notes-label">Optional Onboarding Notes
                  <input name="notes" [ngModel]="notes()" (ngModelChange)="notes.set($event)" placeholder="Branch hours, migration notes, or special requests" />
                </label>

                @if (error()) {
                  <p class="error">{{ error() }}</p>
                }

                <div class="wizard-nav">
                  <button type="button" class="surface-btn" (click)="goToStep(2)">← Back</button>
                  <button type="button" class="pay-btn" [attr.aria-busy]="submitting()" (click)="submit()">
                    Complete &amp; Pay {{ currency() }} {{ dueToday() | number:'1.2-2' }}
                  </button>
                </div>
              </article>
            }
          </div>

          <!-- RIGHT: STICKY LIVE BRAND & ORDER SUMMARY -->
          <aside class="summary-col">
            <article class="summary-card">
              <!-- LIVE MINI BRAND PREVIEW -->
              <div class="brand-preview-bar" [style.borderTopColor]="primaryColor()">
                <div class="brand-preview-left">
                  @if (logoPreviewUrl()) {
                    <img [src]="logoPreviewUrl()" alt="Your logo" class="mini-logo" />
                  } @else {
                    <div class="mini-logo-placeholder" [style.background]="primaryColor()">
                      {{ (restaurantName() || 'B').charAt(0).toUpperCase() }}
                    </div>
                  }
                  <div>
                    <strong>{{ restaurantName() || 'Your Business' }}</strong>
                    <small class="muted">{{ domainPreview() }}</small>
                  </div>
                </div>
                <span class="color-dot" [style.background]="primaryColor()"></span>
              </div>

              <div class="summary-section">
                <div class="sum-row">
                  <span>Plan ({{ selectedPlan()?.name ?? planSlug() }})</span>
                  <strong>{{ currency() }} {{ planPrice() | number:'1.2-2' }}</strong>
                </div>
                <div class="sum-row">
                  <span>Billing Cycle</span>
                  <span>{{ billingCycle() }}</span>
                </div>
                <div class="sum-row">
                  <span>Branches</span>
                  <span>{{ totalBranches() }} ({{ extraBranches() }} extra)</span>
                </div>

                @if (billableAddons().length > 0) {
                  <div class="sum-addons">
                    <small class="sum-subhead">Selected Add-ons ({{ billableAddons().length }})</small>
                    @for (a of billableAddons(); track a.featureKey) {
                      <div class="sum-row compact">
                        <span>+ {{ a.name }}</span>
                        <span>{{ currency() }} {{ (billingCycle() === 'Annual' ? a.annualPrice : a.monthlyPrice) | number:'1.0-0' }}</span>
                      </div>
                    }
                  </div>
                }

                @if (extraBranches() > 0) {
                  <div class="sum-row">
                    <span>Extra Branches ({{ extraBranches() }})</span>
                    <strong>{{ currency() }} {{ branchesTotal() | number:'1.2-2' }}</strong>
                  </div>
                }

                @if (domainHostingSetupFee() > 0) {
                  <div class="sum-row">
                    <span>Domain &amp; Hosting Setup (one-time)</span>
                    <strong>{{ currency() }} {{ domainHostingSetupFee() | number:'1.2-2' }}</strong>
                  </div>
                }

                @if (addonSetupTotal() > 0) {
                  <div class="sum-row">
                    <span>Mobile App Setup (one-time)</span>
                    <strong>{{ currency() }} {{ addonSetupTotal() | number:'1.2-2' }}</strong>
                  </div>
                }

                <div class="sum-total">
                  <div>
                    <strong>Total Due Today</strong>
                    <small class="muted">Recurring {{ billingCycle().toLowerCase() }}: {{ currency() }} {{ recurringTotal() | number:'1.2-2' }}</small>
                  </div>
                  <div class="sum-total-val">{{ currency() }} {{ dueToday() | number:'1.2-2' }}</div>
                </div>
              </div>

              <button type="button" class="surface-btn edit-sel-btn" (click)="openPlanEditor()">
                Modify Plan or Add-ons
              </button>
            </article>
          </aside>
        </div>
      }
    </div>
  `,
  styles: [`
    .sub-wrap { max-width: 1160px; margin: 0 auto; padding: 2rem 1rem 4.5rem; }
    .sub-header { text-align: center; max-width: 720px; margin: 0 auto 2rem; }
    .eyebrow {
      display: inline-block;
      padding: 0.28rem 0.85rem;
      border-radius: 999px;
      font-size: 0.8rem;
      font-weight: 700;
      background: var(--restrun-orange-soft);
      color: var(--restrun-orange);
      border: 1px solid var(--restrun-orange-border);
      margin-bottom: 0.7rem;
    }
    .sub-header h1 { margin-bottom: 0.45rem; font-size: clamp(1.8rem, 3.2vw, 2.5rem); }
    .muted { color: var(--pico-muted-color); font-size: 0.9rem; margin: 0; }

    .stepper-bar {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 0.75rem;
      max-width: 760px;
      margin: 0 auto 2rem;
    }
    @media (max-width: 640px) { .stepper-bar { grid-template-columns: 1fr; } }
    .step-pill {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 0.55rem;
      padding: 0.65rem 1rem;
      border-radius: 10px;
      font-weight: 600;
      font-size: 0.9rem;
      margin: 0;
    }
    .step-pill .num {
      width: 24px;
      height: 24px;
      border-radius: 50%;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 0.78rem;
      font-weight: 800;
      background: var(--restrun-orange-soft);
      color: var(--restrun-orange);
    }
    .step-pill.active .num { background: rgba(255, 255, 255, 0.25); color: #fff; }
    .step-pill.done .num { background: #16a34a; color: #fff; }

    .sub-layout {
      display: grid;
      grid-template-columns: minmax(0, 1.55fr) minmax(300px, 0.85fr);
      gap: 1.75rem;
      align-items: start;
    }
    @media (max-width: 960px) { .sub-layout { grid-template-columns: 1fr; } }

    .wizard-card { margin: 0; padding: 1.75rem; border-radius: 14px; border: 1px solid var(--restrun-border); background: var(--restrun-surface); }
    .card-head { margin-bottom: 1.35rem; }
    .card-head h2 { margin: 0 0 0.25rem; font-size: 1.35rem; }

    .field-grid.two { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1rem; }
    @media (max-width: 640px) { .field-grid.two { grid-template-columns: 1fr; } }
    .hint { display: block; margin-top: -0.5rem; margin-bottom: 0.75rem; font-size: 0.8rem; color: var(--pico-muted-color); }

    .palette-row { margin-bottom: 1.25rem; }
    .palette-label { display: block; font-size: 0.85rem; font-weight: 600; margin-bottom: 0.5rem; }
    .swatches { display: flex; flex-wrap: wrap; gap: 0.45rem; }
    .swatch-btn { display: inline-flex; align-items: center; gap: 0.4rem; padding: 0.35rem 0.75rem; border-radius: 999px; font-size: 0.82rem; font-weight: 600; margin: 0; }
    .swatch-dot { width: 12px; height: 12px; border-radius: 50%; display: inline-block; }
    .color-input-row { display: flex; align-items: center; gap: 0.65rem; }
    .color-input-row input[type="color"] { width: 52px; height: 40px; padding: 0.2rem; margin: 0; }

    .upload-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1rem; margin: 1.25rem 0 1.5rem; }
    @media (max-width: 640px) { .upload-grid { grid-template-columns: 1fr; } }
    .upload-drop {
      border: 2px dashed var(--restrun-border);
      border-radius: 12px;
      padding: 1.25rem;
      text-align: center;
      cursor: pointer;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 0.35rem;
      background: var(--restrun-surface-subtle);
      margin: 0;
    }
    .upload-drop:hover { border-color: var(--restrun-orange); background: var(--restrun-surface-hover); }
    .upload-drop input[type="file"] { display: none; }
    .upload-icon {
      padding: 0.35rem 0.75rem;
      border-radius: 999px;
      font-size: 0.78rem;
      font-weight: 700;
      background: var(--restrun-orange-soft);
      color: var(--restrun-orange);
    }
    .upload-preview { max-height: 64px; max-width: 140px; object-fit: contain; border-radius: 6px; }
    .upload-preview.small { max-height: 44px; }

    .cycle-row { display: grid; grid-template-columns: 1fr 1fr; gap: 0.6rem; margin-bottom: 1.15rem; }
    .cycle-row button { margin: 0; padding: 0.55rem; font-size: 0.88rem; font-weight: 600; }

    .confirm-plan-box {
      border: 1px solid var(--restrun-border);
      border-radius: 12px;
      padding: 1.15rem 1.25rem;
      background: var(--restrun-surface-subtle);
      margin-bottom: 1.25rem;
    }
    .confirm-plan-top {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 1rem;
      padding-bottom: 0.9rem;
      border-bottom: 1px solid var(--restrun-border);
      margin-bottom: 0.85rem;
    }
    .confirm-plan-top h3 { margin: 0.2rem 0 0.15rem; font-size: 1.15rem; }
    .confirm-badge {
      display: inline-block;
      padding: 0.18rem 0.6rem;
      border-radius: 999px;
      font-size: 0.74rem;
      font-weight: 700;
      background: var(--restrun-orange-soft);
      color: var(--restrun-orange);
      border: 1px solid var(--restrun-orange-border);
    }
    .edit-inline-btn, .done-edit-btn {
      padding: 0.42rem 0.9rem;
      font-size: 0.84rem;
      font-weight: 600;
      margin: 0;
      white-space: nowrap;
    }
    .confirm-plan-details { display: flex; flex-direction: column; gap: 0.5rem; }
    .confirm-line {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 0.75rem;
      font-size: 0.9rem;
    }
    .confirm-addon-chips {
      display: flex;
      flex-wrap: wrap;
      gap: 0.4rem;
      padding: 0.25rem 0 0.35rem;
    }
    .confirm-chip {
      font-size: 0.78rem;
      font-weight: 600;
      padding: 0.24rem 0.65rem;
      border-radius: 999px;
      background: var(--restrun-surface);
      border: 1px solid var(--restrun-border);
      color: var(--restrun-text);
    }
    .editor-banner {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 0.75rem;
      padding: 0.65rem 0.95rem;
      border-radius: 10px;
      background: var(--restrun-orange-soft);
      border: 1px solid var(--restrun-orange-border);
      margin-bottom: 1rem;
      font-size: 0.88rem;
      font-weight: 600;
      color: var(--restrun-orange);
    }

    .mini-plans { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.7rem; margin-bottom: 1.2rem; }
    @media (max-width: 700px) { .mini-plans { grid-template-columns: 1fr; } }
    .mini-plan { text-align: left; padding: 0.85rem; border-radius: 10px; margin: 0; display: flex; flex-direction: column; gap: 0.2rem; }
    .mini-plan-top { display: flex; justify-content: space-between; align-items: center; }
    .mini-plan-price { font-weight: 700; font-size: 0.95rem; }
    .check-tag { font-weight: 800; }

    .inline-branch-bar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 0.85rem 1rem;
      border-radius: 10px;
      border: 1px solid var(--restrun-border);
      background: var(--restrun-surface-subtle);
      margin-bottom: 1.2rem;
    }
    .inline-branch-bar small { display: block; }
    .stepper { display: flex; align-items: center; gap: 0.75rem; }
    .step-btn { width: 36px; height: 36px; padding: 0; margin: 0; font-size: 1.1rem; font-weight: 700; }

    .sub-addons-head { display: flex; justify-content: space-between; align-items: center; margin: 1rem 0 0.55rem; }
    .addon-toggle-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.55rem; margin-bottom: 1.2rem; }
    @media (max-width: 640px) { .addon-toggle-grid { grid-template-columns: 1fr; } }
    .addon-pill {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 0.5rem;
      padding: 0.6rem 0.85rem;
      border-radius: 9px;
      font-size: 0.84rem;
      font-weight: 600;
      text-align: left;
      margin: 0;
    }
    .addon-pill.included { opacity: 0.72; cursor: default; }
    .pill-price { white-space: nowrap; font-size: 0.8rem; }
    .pill-price.inc { color: #16a34a; }

    .gateway-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.7rem; margin-bottom: 1.1rem; }
    @media (max-width: 640px) { .gateway-grid { grid-template-columns: 1fr; } }
    .gateway-card { text-align: left; padding: 0.9rem 1rem; border-radius: 10px; margin: 0; display: flex; flex-direction: column; gap: 0.15rem; }
    .gateway-card small { opacity: 0.85; font-weight: 400; }

    .notes-label { margin-top: 0.25rem; }
    .wizard-nav { display: flex; justify-content: space-between; align-items: center; gap: 1rem; margin-top: 1.5rem; flex-wrap: wrap; }
    .wizard-nav button { margin: 0; font-weight: 700; }
    .back-link { text-decoration: none; font-weight: 600; color: var(--pico-muted-color); }
    .back-link:hover { color: var(--restrun-orange); }
    .pay-btn { padding-inline: 1.5rem; }

    /* STICKY SUMMARY CARD */
    .summary-col { position: sticky; top: 5.75rem; }
    .summary-card { margin: 0; padding: 0; border-radius: 14px; border: 1px solid var(--restrun-border); overflow: hidden; background: var(--restrun-surface); }
    .brand-preview-bar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 1rem 1.25rem;
      border-top: 4px solid var(--restrun-orange);
      border-bottom: 1px solid var(--restrun-border);
      background: var(--restrun-surface-subtle);
    }
    .brand-preview-left { display: flex; align-items: center; gap: 0.75rem; }
    .brand-preview-left small { display: block; }
    .mini-logo { width: 40px; height: 40px; object-fit: contain; border-radius: 8px; background: #fff; padding: 2px; border: 1px solid var(--restrun-border); }
    .mini-logo-placeholder {
      width: 40px;
      height: 40px;
      border-radius: 10px;
      color: #fff;
      font-weight: 800;
      font-size: 1.15rem;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .color-dot { width: 14px; height: 14px; border-radius: 50%; flex-shrink: 0; }

    .summary-section { padding: 1.15rem 1.25rem; }
    .sum-row { display: flex; justify-content: space-between; gap: 0.75rem; padding: 0.42rem 0; font-size: 0.9rem; border-bottom: 1px solid var(--restrun-border); }
    .sum-row.compact { border-bottom: none; padding: 0.2rem 0; font-size: 0.83rem; color: var(--pico-muted-color); }
    .sum-addons { padding: 0.45rem 0; border-bottom: 1px solid var(--restrun-border); }
    .sum-subhead { display: block; font-size: 0.75rem; font-weight: 700; text-transform: uppercase; color: var(--restrun-orange); margin-bottom: 0.25rem; }
    .sum-total { display: flex; justify-content: space-between; align-items: baseline; padding-top: 0.85rem; gap: 0.75rem; }
    .sum-total small { display: block; font-size: 0.76rem; }
    .sum-total-val { font-size: 1.45rem; font-weight: 800; color: var(--restrun-orange); font-family: var(--pico-font-family-headings); white-space: nowrap; }
    .edit-sel-btn { width: calc(100% - 2.5rem); margin: 0 1.25rem 1.25rem; font-size: 0.85rem; font-weight: 600; }

    .state-card { max-width: 680px; margin: 1.5rem auto; text-align: center; padding: 2.25rem; border-radius: 14px; }
    .state-card.success { border-top: 4px solid #16a34a; }
    .state-icon { width: 52px; height: 52px; border-radius: 50%; background: #16a34a; color: #fff; font-size: 1.5rem; font-weight: 800; display: inline-flex; align-items: center; justify-content: center; margin-bottom: 0.75rem; }
    .state-actions { display: flex; justify-content: center; gap: 0.75rem; flex-wrap: wrap; margin-top: 1.25rem; }
    .error { color: #dc2626; font-weight: 600; margin-top: 0.75rem; }
  `]
})
export class SubscribeComponent implements OnInit {
  readonly colorPresets = [
    { name: 'RestRun Orange', primary: '#ea580c', accent: '#1f2937' },
    { name: 'Ember Red', primary: '#dc2626', accent: '#18181b' },
    { name: 'Bistro Gold', primary: '#d97706', accent: '#1c1917' },
    { name: 'Fresh Basil', primary: '#16a34a', accent: '#0f172a' },
    { name: 'Midnight Navy', primary: '#2563eb', accent: '#0f172a' }
  ];

  readonly catalog = signal<PublicCatalog | null>(null);
  readonly step = signal<1 | 2 | 3>(1);
  readonly hasPreselectedPlan = signal(false);
  readonly editingPlan = signal(true);
  readonly submitting = signal(false);
  readonly stepError = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  readonly pendingResult = signal<ApplySubscriptionResponse | null>(null);
  readonly confirmedTenant = signal<{ tenantKey: string; status: string; endDateUtc: string; planName: string } | null>(null);

  // Reactive form state
  readonly restaurantName = signal('');
  readonly domain = signal('');
  readonly ownerName = signal('');
  readonly ownerEmail = signal('');
  readonly ownerPhone = signal('');
  readonly country = signal('South Africa');
  readonly planSlug = signal('growth');
  readonly billingCycle = signal<'Monthly' | 'Annual'>('Monthly');
  readonly extraBranches = signal(0);
  readonly selectedAddons = signal<string[]>([]);
  readonly paymentProvider = signal<'Yoco' | 'PayFast'>('Yoco');
  readonly primaryColor = signal('#ea580c');
  readonly accentColor = signal('#1f2937');
  readonly notes = signal('');

  readonly logoFile = signal<File | null>(null);
  readonly faviconFile = signal<File | null>(null);
  readonly logoPreviewUrl = signal<string | null>(null);
  readonly faviconPreviewUrl = signal<string | null>(null);

  readonly selectedPlan = computed(() => {
    const plans = this.catalog()?.plans ?? [];
    return plans.find(p => p.slug.toLowerCase() === this.planSlug().toLowerCase()) ?? plans[0] ?? null;
  });

  readonly currency = computed(() => this.selectedPlan()?.currency ?? 'ZAR');

  readonly totalBranches = computed(() => (this.selectedPlan()?.defaultMaxBranches ?? 1) + this.extraBranches());

  readonly billableAddons = computed(() => {
    const included = new Set((this.selectedPlan()?.includedFeatures ?? []).map(f => f.toLowerCase()));
    const chosen = new Set(this.selectedAddons().map(f => f.toLowerCase()));
    return (this.catalog()?.addons ?? []).filter(
      a => chosen.has(a.featureKey.toLowerCase()) && !included.has(a.featureKey.toLowerCase())
    );
  });

  readonly planPrice = computed(() => {
    const p = this.selectedPlan();
    if (!p) return 0;
    return this.billingCycle() === 'Annual' ? p.annualPrice : p.monthlyPrice;
  });

  readonly addonsTotal = computed(() =>
    this.billableAddons().reduce((sum, a) => sum + (this.billingCycle() === 'Annual' ? a.annualPrice : a.monthlyPrice), 0)
  );

  readonly branchesTotal = computed(() => {
    const unit = this.selectedPlan()?.extraBranchMonthlyPrice ?? 199;
    return this.extraBranches() * (this.billingCycle() === 'Annual' ? unit * 10 : unit);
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

  readonly domainPreview = computed(() => {
    const d = this.domain().trim();
    if (d) return d.replace(/^https?:\/\//i, '');
    const slug = this.restaurantName().trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    return slug ? `${slug}.com` : 'your-business.com';
  });

  constructor(private api: PlatformApiService, private route: ActivatedRoute) {}

  ngOnInit(): void {
    // 1) Load fallback draft from sessionStorage first
    let draft: PricingDraft = {};
    try {
      const raw = sessionStorage.getItem('restrun.pricingDraft');
      if (raw) draft = JSON.parse(raw) as PricingDraft;
    } catch {
      draft = {};
    }

    // 2) Override with explicit query params whenever present
    const qp = this.route.snapshot.queryParamMap;
    const planParam = qp.get('plan') ?? draft.plan;
    const cycleParam = qp.get('cycle') ?? draft.cycle;
    const addonsParam = qp.has('addons')
      ? (qp.get('addons') ?? '').split(',').map(s => s.trim()).filter(Boolean)
      : (draft.addons ?? []);
    const branchesParam = qp.has('extraBranches')
      ? Number(qp.get('extraBranches')) || 0
      : (Number(draft.extraBranches) || 0);

    const hasPreselection = Boolean(qp.get('plan') || draft.plan);
    this.hasPreselectedPlan.set(hasPreselection);
    this.editingPlan.set(!hasPreselection);

    if (planParam) this.planSlug.set(planParam);
    if (cycleParam === 'Monthly' || cycleParam === 'Annual') this.billingCycle.set(cycleParam);
    this.selectedAddons.set(addonsParam);
    this.extraBranches.set(Math.max(0, branchesParam));

    // Handle return from Yoco hosted checkout
    const paymentId = Number(qp.get('paymentId'));
    if (paymentId && qp.get('status') === 'success') {
      this.api.confirmYocoPayment(paymentId).subscribe({
        next: res => this.confirmedTenant.set(res),
        error: err => this.error.set(err?.error ?? 'Could not confirm payment yet.')
      });
    }

    this.api.getCatalog().subscribe(cat => {
      this.catalog.set(cat);
      // Ensure planSlug matches an existing plan slug cleanly
      const match = cat.plans.find(p => p.slug.toLowerCase() === this.planSlug().toLowerCase());
      if (match) {
        this.planSlug.set(match.slug);
      } else if (cat.plans.length > 0) {
        this.planSlug.set(cat.plans[0].slug);
      }
    });
  }

  isIncludedInPlan(key: string): boolean {
    return (this.selectedPlan()?.includedFeatures ?? []).some(f => f.toLowerCase() === key.toLowerCase());
  }

  toggleAddon(key: string): void {
    const cur = this.selectedAddons();
    this.selectedAddons.set(cur.includes(key) ? cur.filter(k => k !== key) : [...cur, key]);
  }

  changeBranches(delta: number): void {
    this.extraBranches.set(Math.max(0, this.extraBranches() + delta));
  }

  applyColorPreset(primary: string, accent: string): void {
    this.primaryColor.set(primary);
    this.accentColor.set(accent);
  }

  nextStep(): void {
    this.stepError.set(null);
    if (this.step() === 1) {
      if (!this.restaurantName().trim() || !this.ownerName().trim() || !this.ownerEmail().trim()) {
        this.stepError.set('Please enter your business name, owner name, and email address to continue.');
        return;
      }
      this.step.set(2);
    } else if (this.step() === 2) {
      this.step.set(3);
    }
  }

  goToStep(target: 1 | 2 | 3): void {
    this.stepError.set(null);
    if (target > 1 && (!this.restaurantName().trim() || !this.ownerName().trim() || !this.ownerEmail().trim())) {
      this.step.set(1);
      this.stepError.set('Please complete your business name, owner name, and email first.');
      return;
    }
    this.step.set(target);
  }

  openPlanEditor(): void {
    this.editingPlan.set(true);
    this.goToStep(3);
  }

  onFileSelected(event: Event, kind: 'logo' | 'favicon'): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : null;
      if (kind === 'logo') {
        this.logoFile.set(file);
        this.logoPreviewUrl.set(result);
      } else {
        this.faviconFile.set(file);
        this.faviconPreviewUrl.set(result);
      }
    };
    reader.readAsDataURL(file);
  }

  submit(): void {
    this.error.set(null);
    if (!this.restaurantName().trim() || !this.ownerName().trim() || !this.ownerEmail().trim()) {
      this.step.set(1);
      this.stepError.set('Please enter your business name, owner name, and email address.');
      return;
    }

    this.submitting.set(true);

    this.api.applySubscription({
      restaurantName: this.restaurantName().trim(),
      ownerName: this.ownerName().trim(),
      ownerEmail: this.ownerEmail().trim(),
      ownerPhone: this.ownerPhone().trim(),
      domain: this.domain().trim(),
      country: this.country().trim(),
      planSlug: this.planSlug(),
      billingCycle: this.billingCycle(),
      addonKeys: this.billableAddons().map(a => a.featureKey),
      extraBranches: this.extraBranches(),
      paymentProvider: this.paymentProvider(),
      primaryColor: this.primaryColor(),
      accentColor: this.accentColor(),
      notes: this.notes().trim()
    }).subscribe({
      next: res => {
        try {
          sessionStorage.removeItem('restrun.pricingDraft');
        } catch {
          // ignore
        }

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

        if (this.logoFile() || this.faviconFile()) {
          this.api.uploadAssets(res.tenantKey, this.logoFile(), this.faviconFile()).subscribe({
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
