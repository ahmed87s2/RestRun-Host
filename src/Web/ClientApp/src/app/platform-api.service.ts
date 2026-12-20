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
