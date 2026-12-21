import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterModule } from '@angular/router';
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

/** Each section is routed as its own page (see app.module routes with data.section). */
const SECTION_PAGES: Record<SettingsSection, { title: string; subtitle: string }> = {
  plans: {
    title: 'Plans & Pricing',
    subtitle: 'Design your subscription tiers, bundled features, and setup fees.'
  },
  addons: {
    title: 'Modular Add-ons',
    subtitle: 'Configure optional modules, their monthly/annual prices, and one-time setup fees.'
  },
  payments: {
    title: 'Payment Gateways',
    subtitle: 'Manage Yoco and PayFast configuration and switch between Test and Live modes.'
  },
  security: {
    title: 'Platform Settings',
    subtitle: 'Checkout fallback, license signing, and access control overview.'
  }
};

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  selector: 'app-admin-settings',
  templateUrl: './admin-settings.component.html',
  styleUrls: ['./admin-settings.component.scss']
})
export class AdminSettingsComponent implements OnInit {
  readonly activeSection = signal<SettingsSection>(
    (inject(ActivatedRoute).snapshot.data['section'] as SettingsSection | undefined) ?? 'security');

  readonly pageInfo = computed(() => SECTION_PAGES[this.activeSection()]);
  readonly previewCycle = signal<'monthly' | 'annual'>('monthly');
  readonly loading = signal(true);
  readonly gateways = signal<PaymentGatewaysStatus | null>(null);
  readonly savingGateway = signal(false);
  readonly gatewayMessage = signal<string | null>(null);
  readonly error = signal<string | null>(null);

  // Catalog Studio state
  readonly loadingCatalog = signal(true);
  readonly savingCatalog = signal(false);
  readonly busyId = signal<string | null>(null);
  readonly catalogMessage = signal<string | null>(null);
  readonly catalogError = signal<string | null>(null);
  readonly plans = signal<AdminPlan[]>([]);
  readonly addons = signal<AdminAddon[]>([]);
  readonly features = signal<AdminFeatureDescriptor[]>([]);
  readonly editingPlan = signal<(AdminUpsertPlanPayload & { id: number }) | null>(null);
  readonly editingAddon = signal<(AdminUpsertAddonPayload & { id: number }) | null>(null);

  // Add-on filtering
  readonly addonCategoryFilter = signal<string>('All');
  readonly addonSearch = signal<string>('');

  readonly activePlansCount = computed(() => this.plans().filter(p => p.isActive).length);
  readonly activeAddonsCount = computed(() => this.addons().filter(a => a.isActive).length);
  readonly totalSubscribers = computed(() => this.plans().reduce((sum, p) => sum + p.subscriptionCount, 0));

  readonly setupFeeRangeLabel = computed(() => {
    const active = this.plans().filter(p => p.isActive);
    if (active.length === 0) return '—';
    const currency = active[0].currency || 'ZAR';
    const fees = active.map(p => p.domainHostingSetupFee);
    const min = Math.min(...fees);
    const max = Math.max(...fees);
    if (min === max) return min === 0 ? 'Free' : `${currency} ${min.toLocaleString()}`;
    return `${currency} ${min.toLocaleString()} – ${max.toLocaleString()}`;
  });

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

  readonly addonCategories = computed(() => {
    const cats = new Set<string>(['All']);
    for (const a of this.addons()) {
      if (a.category) cats.add(a.category);
    }
    return Array.from(cats);
  });

  readonly filteredAddons = computed(() => {
    const cat = this.addonCategoryFilter();
    const q = this.addonSearch().trim().toLowerCase();
    return this.addons().filter(a => {
      if (cat !== 'All' && a.category !== cat) return false;
      if (!q) return true;
      return (
        a.name.toLowerCase().includes(q) ||
        a.featureKey.toLowerCase().includes(q) ||
        a.description.toLowerCase().includes(q)
      );
    });
  });

  constructor(private api: PlatformApiService, public auth: AuthService) {}

  get canEditGateways(): boolean {
    return this.auth.hasPermission('Settings.PaymentGateways');
  }

  get canEditCatalog(): boolean {
    return this.auth.hasPermission('Settings.Edit');
  }

  ngOnInit(): void {
    const section = this.activeSection();
    if (section === 'plans' || section === 'addons') {
      this.loadCatalog();
      this.loading.set(false);
      return;
    }

    this.loadingCatalog.set(false);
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

  annualSavingsPct(monthly: number, annual: number): number {
    if (!monthly || monthly <= 0 || !annual || annual <= 0) return 0;
    const fullYear = monthly * 12;
    if (annual >= fullYear) return 0;
    return Math.round(((fullYear - annual) / fullYear) * 100);
  }

  planHasFeature(plan: AdminPlan, key: string): boolean {
    return plan.includedFeatures.some(k => k.toLowerCase() === key.toLowerCase());
  }

  plansBundlingFeature(featureKey: string): string[] {
    const lower = featureKey.toLowerCase();
    return this.plans()
      .filter(p => p.includedFeatures.some(k => k.toLowerCase() === lower))
      .map(p => p.name);
  }

  addonCategoryCount(cat: string): number {
    if (cat === 'All') return this.addons().length;
    return this.addons().filter(a => a.category === cat).length;
  }

  categoryIcon(category: string): string {
    switch (category) {
      case 'Operations': return '⚡';
      case 'Payments': return '💳';
      case 'Integrations': return '🔗';
      case 'Mobile Apps': return '📱';
      default: return '✦';
    }
  }

  private toPlanPayload(p: AdminPlan): AdminUpsertPlanPayload {
    return {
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
    };
  }

  private toAddonPayload(a: AdminAddon): AdminUpsertAddonPayload {
    return {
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
    };
  }

  quickTogglePlanFlag(plan: AdminPlan, flag: 'isActive' | 'isFeatured'): void {
    if (!this.canEditCatalog) return;
    const payload = this.toPlanPayload(plan);
    payload[flag] = !payload[flag];
    this.busyId.set(`plan-${plan.id}`);
    this.catalogError.set(null);
    this.api.updatePlan(plan.id, payload).subscribe({
      next: saved => {
        this.busyId.set(null);
        this.plans.update(list => list.map(item => (item.id === saved.id ? saved : item)));
        const label = flag === 'isActive'
          ? (saved.isActive ? 'published on Pricing' : 'hidden from Pricing')
          : (saved.isFeatured ? 'marked as Featured' : 'removed from Featured');
        this.catalogMessage.set(`"${saved.name}" ${label}.`);
      },
      error: err => {
        this.busyId.set(null);
        this.catalogError.set(typeof err?.error === 'string' ? err.error : 'Failed to update plan.');
      }
    });
  }

  quickToggleMatrixFeature(plan: AdminPlan, featureKey: string): void {
    if (!this.canEditCatalog) return;
    const payload = this.toPlanPayload(plan);
    const lower = featureKey.toLowerCase();
    const exists = payload.includedFeatures.some(k => k.toLowerCase() === lower);
    payload.includedFeatures = exists
      ? payload.includedFeatures.filter(k => k.toLowerCase() !== lower)
      : [...payload.includedFeatures, featureKey];

    const keyId = `matrix-${plan.id}-${featureKey}`;
    this.busyId.set(keyId);
    this.catalogError.set(null);
    this.api.updatePlan(plan.id, payload).subscribe({
      next: saved => {
        this.busyId.set(null);
        this.plans.update(list => list.map(item => (item.id === saved.id ? saved : item)));
        this.catalogMessage.set(
          `${exists ? 'Removed' : 'Included'} "${this.featureLabel(featureKey)}" ${exists ? 'from' : 'in'} ${saved.name}.`
        );
      },
      error: err => {
        this.busyId.set(null);
        this.catalogError.set(typeof err?.error === 'string' ? err.error : 'Failed to update plan features.');
      }
    });
  }

  quickToggleAddonActive(addon: AdminAddon): void {
    if (!this.canEditCatalog) return;
    const payload = this.toAddonPayload(addon);
    payload.isActive = !payload.isActive;
    this.busyId.set(`addon-${addon.id}`);
    this.catalogError.set(null);
    this.api.updateAddon(addon.id, payload).subscribe({
      next: saved => {
        this.busyId.set(null);
        this.addons.update(list => list.map(item => (item.id === saved.id ? saved : item)));
        this.catalogMessage.set(`"${saved.name}" ${saved.isActive ? 'activated' : 'hidden'}.`);
      },
      error: err => {
        this.busyId.set(null);
        this.catalogError.set(typeof err?.error === 'string' ? err.error : 'Failed to update add-on.');
      }
    });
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

  duplicatePlan(p: AdminPlan): void {
    this.catalogError.set(null);
    this.catalogMessage.set(null);
    this.editingPlan.set({
      id: 0,
      name: `${p.name} Copy`,
      slug: `${p.slug}-copy`,
      description: p.description,
      monthlyPrice: p.monthlyPrice,
      annualPrice: p.annualPrice,
      domainHostingSetupFee: p.domainHostingSetupFee,
      currency: p.currency,
      includedFeatures: [...p.includedFeatures],
      defaultMaxBranches: p.defaultMaxBranches,
      extraBranchMonthlyPrice: p.extraBranchMonthlyPrice,
      gracePeriodDays: p.gracePeriodDays,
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
      ...this.toPlanPayload(p)
    });
  }

  autoSlugIfNew(ep: AdminUpsertPlanPayload & { id: number }): void {
    if (ep.id !== 0) return;
    ep.slug = ep.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }

  autoCalcPlanAnnual(ep: AdminUpsertPlanPayload): void {
    ep.annualPrice = Math.round((ep.monthlyPrice || 0) * 10);
  }

  autoCalcAddonAnnual(ea: AdminUpsertAddonPayload): void {
    ea.annualPrice = Math.round((ea.monthlyPrice || 0) * 10);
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
      ...this.toAddonPayload(a)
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
