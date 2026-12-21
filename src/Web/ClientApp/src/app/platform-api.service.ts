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

// Demo bookings
export type DemoBookingStatus = 'Scheduled' | 'Completed' | 'Cancelled' | 'NoShow';

/** Numeric values of the server-side DemoBookingStatus enum (used in request bodies / query strings). */
export const DemoBookingStatusValue: Record<DemoBookingStatus, number> = {
  Scheduled: 0,
  Completed: 1,
  Cancelled: 2,
  NoShow: 3
};

export interface DemoAvailability {
  isEnabled: boolean;
  slotMinutes: number;
  timeZoneId: string;
  bookingWindowDays: number;
  slots: string[];
}

export interface BookDemoPayload {
  startUtc: string;
  visitorName: string;
  visitorEmail: string;
  visitorPhone?: string | null;
  businessName?: string | null;
  businessType?: string | null;
  branches?: number | null;
  notes?: string | null;
  website?: string | null;
}

export interface DemoBookingConfirmation {
  reference: string;
  cancelToken: string;
  startUtc: string;
  endUtc: string;
  hostName: string;
  meetingLink?: string | null;
  timeZoneId: string;
}

/** dayOfWeek: 0 = Sunday … 6 = Saturday; times are HH:mm in the booking time zone. */
export interface DemoWeeklyRange {
  dayOfWeek: number;
  start: string;
  end: string;
}

export interface DemoTimeOff {
  id: number;
  startUtc: string;
  endUtc: string;
  reason?: string | null;
}

export interface DemoBooking {
  id: number;
  reference: string;
  startUtc: string;
  endUtc: string;
  status: DemoBookingStatus;
  staffProfileId: number;
  hostName: string;
  visitorName: string;
  visitorEmail: string;
  visitorPhone?: string | null;
  businessName?: string | null;
  businessType?: string | null;
  branches?: number | null;
  notes?: string | null;
  meetingLink?: string | null;
  cancellationReason?: string | null;
}

export interface MyDemoCalendar {
  profileId: number;
  displayName: string;
  email: string;
  isActive: boolean;
  defaultMeetingLink?: string | null;
  timeZoneId: string;
  slotMinutes: number;
  weeklyAvailability: DemoWeeklyRange[];
  timeOff: DemoTimeOff[];
  bookings: DemoBooking[];
}

export interface DemoStaff {
  id: number;
  userId: string;
  displayName: string;
  email: string;
  isActive: boolean;
  defaultMeetingLink?: string | null;
  weeklyAvailability: DemoWeeklyRange[];
  upcomingBookings: number;
}

export interface DemoBookingSettings {
  isEnabled: boolean;
  slotMinutes: number;
  bufferMinutes: number;
  minNoticeHours: number;
  bookingWindowDays: number;
  timeZoneId: string;
}

export interface GoogleCalendarStatus {
  isConfigured: boolean;
  isConnected: boolean;
  accountEmail?: string | null;
  connectedUtc?: string | null;
  lastError?: string | null;
  calendarId: string;
}

/** Extracts a readable message from ProblemDetails / ValidationProblemDetails / plain error bodies. */
export function apiErrorMessage(err: { error?: unknown; status?: number } | null | undefined, fallback: string): string {
  const body = err?.error as { detail?: string; title?: string; errors?: Record<string, string[]> } | string | string[] | undefined;
  if (Array.isArray(body)) return body.join(' ');
  if (typeof body === 'string' && body.trim()) return body;
  if (body && typeof body === 'object') {
    if (body.errors) return Object.values(body.errors).flat().join(' ');
    if (body.detail) return body.detail;
  }
  if (err?.status === 429) return 'Too many requests. Please wait a few minutes and try again.';
  return fallback;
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

  // Public demo booking
  getDemoAvailability(fromUtc?: string, toUtc?: string): Observable<DemoAvailability> {
    const params: Record<string, string> = {};
    if (fromUtc) params['fromUtc'] = fromUtc;
    if (toUtc) params['toUtc'] = toUtc;
    return this.http.get<DemoAvailability>('/api/public/demo/availability', { params });
  }

  bookDemo(payload: BookDemoPayload): Observable<DemoBookingConfirmation> {
    return this.http.post<DemoBookingConfirmation>('/api/public/demo/bookings', payload);
  }

  cancelDemoBooking(reference: string, token: string, reason?: string): Observable<void> {
    return this.http.post<void>(`/api/public/demo/bookings/${encodeURIComponent(reference)}/cancel`, { token, reason });
  }

  demoIcsUrl(reference: string, token: string): string {
    return `/api/public/demo/bookings/${encodeURIComponent(reference)}/ics?token=${encodeURIComponent(token)}`;
  }

  // Staff demo calendar
  getMyDemoCalendar(): Observable<MyDemoCalendar> {
    return this.http.get<MyDemoCalendar>('/api/staff/calendar');
  }

  updateMyDemoProfile(payload: { displayName?: string | null; defaultMeetingLink?: string | null }): Observable<void> {
    return this.http.put<void>('/api/staff/calendar/profile', payload);
  }

  setMyWeeklyAvailability(ranges: DemoWeeklyRange[]): Observable<void> {
    return this.http.put<void>('/api/staff/calendar/availability', { ranges });
  }

  addMyTimeOff(payload: { startUtc: string; endUtc: string; reason?: string | null }): Observable<number> {
    return this.http.post<number>('/api/staff/calendar/time-off', payload);
  }

  removeMyTimeOff(id: number): Observable<void> {
    return this.http.delete<void>(`/api/staff/calendar/time-off/${id}`);
  }

  updateMyDemoBookingStatus(id: number, status: DemoBookingStatus, reason?: string | null): Observable<void> {
    return this.http.put<void>(`/api/staff/calendar/bookings/${id}/status`, { status: DemoBookingStatusValue[status], reason });
  }

  // Admin demo team & bookings
  getDemoTeam(): Observable<DemoStaff[]> {
    return this.http.get<DemoStaff[]>('/api/admin/demo/team');
  }

  registerDemoStaff(payload: { fullName: string; email: string; password: string; defaultMeetingLink?: string | null }): Observable<number> {
    return this.http.post<number>('/api/admin/demo/team', payload);
  }

  linkExistingDemoStaff(payload: { email: string; defaultMeetingLink?: string | null }): Observable<number> {
    return this.http.post<number>('/api/admin/demo/team/link', payload);
  }

  setDemoStaffActive(id: number, isActive: boolean): Observable<void> {
    return this.http.put<void>(`/api/admin/demo/team/${id}/active`, { isActive });
  }

  getDemoBookings(filter: { fromUtc?: string; toUtc?: string; staffProfileId?: number | null; status?: DemoBookingStatus | '' }): Observable<DemoBooking[]> {
    const params: Record<string, string> = {};
    if (filter.fromUtc) params['fromUtc'] = filter.fromUtc;
    if (filter.toUtc) params['toUtc'] = filter.toUtc;
    if (filter.staffProfileId) params['staffProfileId'] = String(filter.staffProfileId);
    if (filter.status) params['status'] = filter.status;
    return this.http.get<DemoBooking[]>('/api/admin/demo/bookings', { params });
  }

  getDemoBookingSettings(): Observable<DemoBookingSettings> {
    return this.http.get<DemoBookingSettings>('/api/admin/demo/settings');
  }

  updateDemoBookingSettings(payload: DemoBookingSettings): Observable<DemoBookingSettings> {
    return this.http.put<DemoBookingSettings>('/api/admin/demo/settings', payload);
  }

  getGoogleCalendarStatus(): Observable<GoogleCalendarStatus> {
    return this.http.get<GoogleCalendarStatus>('/api/admin/demo/google/status');
  }

  startGoogleCalendarConnection(origin: string): Observable<{ authorizationUrl: string; redirectUri: string }> {
    return this.http.post<{ authorizationUrl: string; redirectUri: string }>('/api/admin/demo/google/connect', { origin });
  }

  disconnectGoogleCalendar(): Observable<void> {
    return this.http.post<void>('/api/admin/demo/google/disconnect', {});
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
