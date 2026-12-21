import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

export interface PublicPlan {
  id: number;
  name: string;
  slug: string;
  description: string;
  monthlyPrice: number;
  annualPrice: number;
  domainHostingSetupFee: number;
  currency: string;
  includedFeatures: string[];
  defaultMaxBranches: number;
  extraBranchMonthlyPrice: number;
  gracePeriodDays: number;
  isFeatured: boolean;
}

export interface PublicAddon {
  id: number;
  featureKey: string;
  name: string;
  category: string;
  description: string;
  monthlyPrice: number;
  annualPrice: number;
  oneTimeSetupFee: number;
  currency: string;
}

export interface AdminFeatureDescriptor {
  key: string;
  name: string;
  category: string;
  description: string;
}

export interface AdminPlan {
  id: number;
  name: string;
  slug: string;
  description: string;
  monthlyPrice: number;
  annualPrice: number;
  domainHostingSetupFee: number;
  currency: string;
  includedFeatures: string[];
  defaultMaxBranches: number;
  extraBranchMonthlyPrice: number;
  gracePeriodDays: number;
  isFeatured: boolean;
  isActive: boolean;
  displayOrder: number;
  subscriptionCount: number;
}

export interface AdminAddon {
  id: number;
  featureKey: string;
  name: string;
  category: string;
  description: string;
  monthlyPrice: number;
  annualPrice: number;
  oneTimeSetupFee: number;
  currency: string;
  isActive: boolean;
  displayOrder: number;
}

export interface AdminCatalogResponse {
  plans: AdminPlan[];
  addons: AdminAddon[];
  features: AdminFeatureDescriptor[];
}

export interface AdminUpsertPlanPayload {
  name: string;
  slug: string;
  description: string;
  monthlyPrice: number;
  annualPrice: number;
  domainHostingSetupFee: number;
  currency: string;
  includedFeatures: string[];
  defaultMaxBranches: number;
  extraBranchMonthlyPrice: number;
  gracePeriodDays: number;
  isFeatured: boolean;
  isActive: boolean;
  displayOrder: number;
}

export interface AdminUpsertAddonPayload {
  featureKey: string;
  name: string;
  category: string;
  description: string;
  monthlyPrice: number;
  annualPrice: number;
  oneTimeSetupFee: number;
  currency: string;
  isActive: boolean;
  displayOrder: number;
}

export interface PublicCatalog {
  plans: PublicPlan[];
  addons: PublicAddon[];
  yocoEnabled: boolean;
  payFastEnabled: boolean;
  demoCheckoutEnabled: boolean;
}

export interface SubscriptionQuote {
  planAmount: number;
  addonsAmount: number;
  extraBranchesAmount: number;
  recurringTotal: number;
  oneTimeSetupTotal: number;
  dueTodayTotal: number;
  currency: string;
  totalBranches: number;
  includedFeatures: string[];
}

export interface HostedCheckoutResult {
  mode: 'yoco' | 'payfast' | 'demo';
  redirectUrl?: string | null;
  externalCheckoutId?: string | null;
  payFastActionUrl?: string | null;
  payFastFields?: Record<string, string> | null;
}

export interface ApplySubscriptionResponse {
  subscriptionId: number;
  tenantKey: string;
  paymentId: number;
  amountDue: number;
  currency: string;
  checkout: HostedCheckoutResult;
}

export interface TenantPortalSummary {
  tenantKey: string;
  restaurantName: string;
  domain: string;
  planName: string;
  planSlug: string;
  billingCycle: string;
  status: string;
  startDateUtc: string;
  endDateUtc: string;
  gracePeriodDays: number;
  agreedAmount: number;
  currency: string;
  maxBranches: number;
  extraBranchMonthlyPrice: number;
  effectiveFeatures: string[];
  activeAddonKeys: string[];
}

export interface AdminSubscription {
  id: number;
  tenantKey: string;
  restaurantName: string;
  ownerName: string;
  ownerEmail: string;
  ownerPhone: string;
  domain: string;
  planId: number;
  planName: string;
  billingCycle: string;
  startDateUtc: string;
  endDateUtc: string;
  gracePeriodDays: number;
  agreedAmount: number;
  currency: string;
  maxBranches: number;
  activeAddonKeys: string[];
  effectiveFeatures: string[];
  status: string;
  manualSuspendReason?: string | null;
  logoPath?: string | null;
  faviconPath?: string | null;
  primaryColor?: string | null;
  accentColor?: string | null;
  notes?: string | null;
}

export interface ProvisioningSnippet {
  tenantKey: string;
  signedLicenseToken: string;
  publicKeyPem: string;
  appSettingsJson: string;
}

export interface YocoGatewayStatus {
  activeMode: 'Test' | 'Live';
  activeModeConfigured: boolean;
  testConfigured: boolean;
  liveConfigured: boolean;
  testPublicKeyPreview?: string | null;
  testSecretKeyPreview?: string | null;
  livePublicKeyPreview?: string | null;
  liveSecretKeyPreview?: string | null;
}

export interface PayFastGatewayStatus {
  activeMode: 'Test' | 'Live';
  activeModeConfigured: boolean;
  testConfigured: boolean;
  liveConfigured: boolean;
  testMerchantIdPreview?: string | null;
  liveMerchantIdPreview?: string | null;
}

export interface PaymentGatewaysStatus {
  yoco: YocoGatewayStatus;
  payFast: PayFastGatewayStatus;
  allowDemoCheckout: boolean;
}

export interface UserManagementItem {
  id: string;
  userName: string;
  email: string;
  fullName: string;
  emailConfirmed: boolean;
  isActive: boolean;
  roles: string[];
}

export interface RoleItem {
  id: string;
  name: string;
  normalizedName: string;
  permissionCount: number;
  permissions: string[];
  isBuiltIn: boolean;
}

export interface PermissionDef {
  value: string;
  label: string;
  description: string;
}

export interface PermissionModule {
  key: string;
  name: string;
  description: string;
  permissions: PermissionDef[];
}

@Injectable({ providedIn: 'root' })
export class PlatformApiService {
  constructor(private http: HttpClient) {}

  getCatalog(): Observable<PublicCatalog> {
    return this.http.get<PublicCatalog>('/api/public/catalog');
  }

  calculateQuote(payload: {
    planSlug: string;
    billingCycle: string;
    addonKeys: string[];
    extraBranches: number;
  }): Observable<SubscriptionQuote> {
    return this.http.post<SubscriptionQuote>('/api/public/quote', payload);
  }

  applySubscription(payload: Record<string, unknown>): Observable<ApplySubscriptionResponse> {
    return this.http.post<ApplySubscriptionResponse>('/api/public/subscriptions/apply', payload);
  }

  uploadAssets(tenantKey: string, logoFile?: File | null, faviconFile?: File | null): Observable<{ logoUrl?: string; faviconUrl?: string }> {
    const form = new FormData();
    if (logoFile) form.append('logo', logoFile);
    if (faviconFile) form.append('favicon', faviconFile);
    return this.http.post<{ logoUrl?: string; faviconUrl?: string }>(
      `/api/public/subscriptions/${encodeURIComponent(tenantKey)}/assets`,
      form
    );
  }

  completeDemoPayment(paymentId: number): Observable<{ tenantKey: string; status: string; endDateUtc: string; planName: string }> {
    return this.http.post<{ tenantKey: string; status: string; endDateUtc: string; planName: string }>(
      `/api/public/payments/${paymentId}/complete-demo`,
      {}
    );
  }

  confirmYocoPayment(paymentId: number): Observable<{ tenantKey: string; status: string; endDateUtc: string; planName: string }> {
    return this.http.post<{ tenantKey: string; status: string; endDateUtc: string; planName: string }>(
      `/api/public/payments/${paymentId}/confirm-yoco`,
      {}
    );
  }

  getTenantSummary(tenantKey: string): Observable<TenantPortalSummary> {
    return this.http.get<TenantPortalSummary>(`/api/licenses/tenants/${encodeURIComponent(tenantKey)}/summary`);
  }

  createRenewalCheckout(tenantKey: string, billingCycle: string, paymentProvider: string): Observable<{
    paymentId: number;
    amountDue: number;
    currency: string;
    checkout: HostedCheckoutResult;
  }> {
    return this.http.post<{ paymentId: number; amountDue: number; currency: string; checkout: HostedCheckoutResult }>(
      `/api/licenses/tenants/${encodeURIComponent(tenantKey)}/renew`,
      { billingCycle, paymentProvider }
    );
  }

  createAddonUpgradeCheckout(tenantKey: string, newAddonKeys: string[], additionalBranches: number, paymentProvider: string): Observable<{
    paymentId: number;
    amountDue: number;
    currency: string;
    checkout: HostedCheckoutResult;
  }> {
    return this.http.post<{ paymentId: number; amountDue: number; currency: string; checkout: HostedCheckoutResult }>(
      `/api/licenses/tenants/${encodeURIComponent(tenantKey)}/addons`,
      { newAddonKeys, additionalBranches, paymentProvider }
    );
  }

  getAdminSubscriptions(): Observable<AdminSubscription[]> {
    return this.http.get<AdminSubscription[]>('/api/admin/subscriptions');
  }

  createAdminSubscription(payload: Record<string, unknown>): Observable<AdminSubscription> {
    return this.http.post<AdminSubscription>('/api/admin/subscriptions', payload);
  }

  updateAdminSubscription(id: number, payload: Record<string, unknown>): Observable<AdminSubscription> {
    return this.http.put<AdminSubscription>(`/api/admin/subscriptions/${id}`, payload);
  }

  getProvisioningSnippet(id: number): Observable<ProvisioningSnippet> {
    return this.http.get<ProvisioningSnippet>(`/api/admin/subscriptions/${id}/provisioning`);
  }

  getPaymentGateways(): Observable<PaymentGatewaysStatus> {
    return this.http.get<PaymentGatewaysStatus>('/api/admin/subscriptions/payment-gateways');
  }

  updatePaymentGateways(payload: { yocoMode?: 'Test' | 'Live'; payFastMode?: 'Test' | 'Live' }): Observable<PaymentGatewaysStatus> {
    return this.http.put<PaymentGatewaysStatus>('/api/admin/subscriptions/payment-gateways', payload);
  }

  // Users Management
  getUsers(): Observable<UserManagementItem[]> {
    return this.http.get<UserManagementItem[]>('/api/user-management');
  }

  createUser(payload: { userName: string; email: string; fullName: string; password: string; role: string }): Observable<UserManagementItem> {
    return this.http.post<UserManagementItem>('/api/user-management', payload);
  }

  updateUser(id: string, payload: { fullName?: string; email?: string; role?: string }): Observable<void> {
    return this.http.put<void>(`/api/user-management/${encodeURIComponent(id)}`, payload);
  }

  deleteUser(id: string): Observable<void> {
    return this.http.delete<void>(`/api/user-management/${encodeURIComponent(id)}`);
  }

  resetUserPassword(id: string, newPassword: string): Observable<void> {
    return this.http.post<void>(`/api/user-management/${encodeURIComponent(id)}/reset-password`, { newPassword });
  }

  toggleUserActive(id: string): Observable<void> {
    return this.http.put<void>(`/api/user-management/${encodeURIComponent(id)}/toggle-active`, {});
  }

  // Admin Catalog (Plans, Pricing & Add-ons)
  getAdminCatalog(): Observable<AdminCatalogResponse> {
    return this.http.get<AdminCatalogResponse>('/api/admin/catalog');
  }

  createPlan(payload: AdminUpsertPlanPayload): Observable<AdminPlan> {
    return this.http.post<AdminPlan>('/api/admin/catalog/plans', payload);
  }

  updatePlan(id: number, payload: AdminUpsertPlanPayload): Observable<AdminPlan> {
    return this.http.put<AdminPlan>(`/api/admin/catalog/plans/${id}`, payload);
  }

  deletePlan(id: number): Observable<void> {
    return this.http.delete<void>(`/api/admin/catalog/plans/${id}`);
  }

  createAddon(payload: AdminUpsertAddonPayload): Observable<AdminAddon> {
    return this.http.post<AdminAddon>('/api/admin/catalog/addons', payload);
  }

  updateAddon(id: number, payload: AdminUpsertAddonPayload): Observable<AdminAddon> {
    return this.http.put<AdminAddon>(`/api/admin/catalog/addons/${id}`, payload);
  }

  deleteAddon(id: number): Observable<void> {
    return this.http.delete<void>(`/api/admin/catalog/addons/${id}`);
  }

  // Roles & Permissions Management
  getRoles(): Observable<RoleItem[]> {
    return this.http.get<RoleItem[]>('/api/roles');
  }

  createRole(payload: { name: string; permissions: string[] }): Observable<RoleItem> {
    return this.http.post<RoleItem>('/api/roles', payload);
  }

  updateRole(id: string, name: string): Observable<void> {
    return this.http.put<void>(`/api/roles/${encodeURIComponent(id)}`, { name });
  }

  deleteRole(id: string): Observable<void> {
    return this.http.delete<void>(`/api/roles/${encodeURIComponent(id)}`);
  }

  updateRolePermissions(id: string, permissions: string[]): Observable<void> {
    return this.http.put<void>(`/api/roles/${encodeURIComponent(id)}/permissions`, { permissions });
  }

  getPermissionCatalog(): Observable<PermissionModule[]> {
    return this.http.get<PermissionModule[]>('/api/roles/permissions');
  }

  submitPayFastForm(actionUrl: string, fields: Record<string, string>): void {
    const form = document.createElement('form');
    form.method = 'POST';
    form.action = actionUrl;
    for (const [key, value] of Object.entries(fields)) {
      const input = document.createElement('input');
      input.type = 'hidden';
      input.name = key;
      input.value = value;
      form.appendChild(input);
    }
    document.body.appendChild(form);
    form.submit();
  }
}
