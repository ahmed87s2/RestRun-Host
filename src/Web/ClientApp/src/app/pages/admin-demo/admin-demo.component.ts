import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Observable } from 'rxjs';
import {
  DemoBooking,
  DemoBookingSettings,
  DemoBookingStatus,
  DemoStaff,
  DemoWeeklyRange,
  GoogleCalendarStatus,
  PlatformApiService,
  apiErrorMessage
} from '../../platform-api.service';
import { AuthService } from '../../../api-authorization/auth.service';

type DemoTab = 'team' | 'bookings' | 'settings';

const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function toDateInput(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule],
  selector: 'app-admin-demo',
  styleUrl: '../demo-shared.scss',
  template: `
    <div class="demo-wrap">
      <header class="demo-header">
        <div>
          <h1>Demo Team &amp; Bookings</h1>
          <p class="muted">Register the staff who host product demos, review booked demos, and configure the public booking calendar.</p>
        </div>
        @if (tab() === 'team' && canManage) {
          <div class="row-actions">
            <button type="button" class="surface-btn" (click)="openModal('link')">Link existing user</button>
            <button type="button" (click)="openModal('register')">+ Register demo host</button>
          </div>
        }
      </header>

      @if (error()) {
        <div class="demo-alert error">{{ error() }}</div>
      }
      @if (success()) {
        <div class="demo-alert success">{{ success() }}</div>
      }

      <div class="demo-tabs" role="tablist">
        <button type="button" [class.active]="tab() === 'team'" (click)="selectTab('team')">Team ({{ team().length }})</button>
        <button type="button" [class.active]="tab() === 'bookings'" (click)="selectTab('bookings')">Bookings</button>
        <button type="button" [class.active]="tab() === 'settings'" (click)="selectTab('settings')">Settings</button>
      </div>

      <!-- TEAM -->
      @if (tab() === 'team') {
        <article class="demo-card">
          <div class="table-wrap">
            <table>
              <thead>
                <tr><th>Host</th><th>Weekly hours</th><th>Meeting link</th><th>Upcoming</th><th>Status</th><th></th></tr>
              </thead>
              <tbody>
                @for (s of team(); track s.id) {
                  <tr>
                    <td><strong>{{ s.displayName }}</strong><br /><small class="muted">{{ s.email }}</small></td>
                    <td><small>{{ hoursSummary(s.weeklyAvailability) }}</small></td>
                    <td>
                      @if (s.defaultMeetingLink) {
                        <a [href]="s.defaultMeetingLink" target="_blank" rel="noopener" class="small">Open ↗</a>
                      } @else {
                        <small class="muted">—</small>
                      }
                    </td>
                    <td>{{ s.upcomingBookings }}</td>
                    <td><span class="status-pill" [class.active]="s.isActive" [class.inactive]="!s.isActive">{{ s.isActive ? 'Active' : 'Inactive' }}</span></td>
                    <td>
                      @if (canManage) {
                        <button type="button" class="surface-btn sm" (click)="toggleActive(s)">{{ s.isActive ? 'Deactivate' : 'Activate' }}</button>
                      }
                    </td>
                  </tr>
                } @empty {
                  <tr><td colspan="6" class="muted empty-row">No demo hosts yet. Register your first host so visitors can book demos.</td></tr>
                }
              </tbody>
            </table>
          </div>
          <p class="muted small">Hosts sign in and manage their own hours and time off under <strong>My Demo Calendar</strong>. New hosts start with Mon–Fri 09:00–17:00.</p>
        </article>
      }

      <!-- BOOKINGS -->
      @if (tab() === 'bookings') {
        <article class="demo-card">
          <form class="filters" (ngSubmit)="loadBookings()">
            <label>From <input type="date" name="from" [(ngModel)]="filter.from" /></label>
            <label>To <input type="date" name="to" [(ngModel)]="filter.to" /></label>
            <label>Host
              <select name="host" [(ngModel)]="filter.staffProfileId">
                <option [ngValue]="null">All hosts</option>
                @for (s of team(); track s.id) {
                  <option [ngValue]="s.id">{{ s.displayName }}</option>
                }
              </select>
            </label>
            <label>Status
              <select name="status" [(ngModel)]="filter.status">
                <option value="">All</option>
                @for (st of statuses; track st) {
                  <option [value]="st">{{ st === 'NoShow' ? 'No-show' : st }}</option>
                }
              </select>
            </label>
            <button type="submit" class="sm">Apply</button>
          </form>
          <div class="table-wrap">
            <table>
              <thead>
                <tr><th>When</th><th>Visitor</th><th>Business</th><th>Host</th><th>Status</th><th>Ref</th></tr>
              </thead>
              <tbody>
                @for (b of bookings(); track b.id) {
                  <tr>
                    <td>{{ b.startUtc | date: 'EEE d MMM y' }}<br /><small class="muted">{{ b.startUtc | date: 'HH:mm' }}–{{ b.endUtc | date: 'HH:mm' }}</small></td>
                    <td>{{ b.visitorName }}<br /><small class="muted">{{ b.visitorEmail }}{{ b.visitorPhone ? ' · ' + b.visitorPhone : '' }}</small></td>
                    <td>{{ b.businessName || '—' }}<br /><small class="muted">{{ b.businessType || '' }}{{ b.branches ? ' · ' + b.branches + ' branch(es)' : '' }}</small></td>
                    <td>{{ b.hostName }}</td>
                    <td><span class="status-pill" [class]="'status-pill ' + b.status">{{ b.status === 'NoShow' ? 'No-show' : b.status }}</span></td>
                    <td><code class="small">{{ b.reference }}</code></td>
                  </tr>
                } @empty {
                  <tr><td colspan="6" class="muted empty-row">No demo bookings match these filters.</td></tr>
                }
              </tbody>
            </table>
          </div>
        </article>
      }

      <!-- SETTINGS: GOOGLE CALENDAR & MEET -->
      @if (tab() === 'settings' && google(); as g) {
        <article class="demo-card">
          <h3>Google Calendar &amp; Google Meet</h3>
          @if (!g.isConfigured) {
            <div class="demo-alert info">
              Google integration is not configured on the server. Set <code>GoogleCalendar:ClientId</code> and
              <code>GoogleCalendar:ClientSecret</code> (user-secrets or environment variables), then reload this page.
            </div>
          } @else if (g.isConnected) {
            <p>
              <span class="status-pill active">Connected</span>
              as <strong>{{ g.accountEmail }}</strong>
              <span class="muted small"> · since {{ g.connectedUtc | date: 'd MMM y, HH:mm' }} · calendar "{{ g.calendarId }}"</span>
            </p>
            <p class="muted small">
              Every new demo creates an event in this account's calendar with a Google Meet link, invites the visitor and the assigned host,
              and Google sends the invitations. Cancelling a demo removes the event and notifies attendees.
            </p>
            @if (g.lastError) {
              <div class="demo-alert error">Last Google error: {{ g.lastError }}</div>
            }
            @if (canManage) {
              <div class="row-actions">
                <button type="button" class="surface-btn sm" [disabled]="saving()" (click)="connectGoogle()">Reconnect</button>
                <button type="button" class="danger-btn sm" [disabled]="saving()" (click)="disconnectGoogle()">Disconnect</button>
              </div>
            }
          } @else {
            <p class="muted">
              Connect the demo team's Gmail account so each booked demo is automatically added to its Google Calendar with a Google Meet link.
              Sign in with the demo team account (not your personal account) and allow calendar access.
            </p>
            @if (canManage) {
              <button type="button" [disabled]="saving()" (click)="connectGoogle()">Connect Google account</button>
            }
          }
        </article>
      }

      <!-- SETTINGS -->
      @if (tab() === 'settings' && settings) {
        <article class="demo-card">
          <h3>Public booking settings</h3>
          <form class="form-grid" (ngSubmit)="saveSettings()">
            <label class="full">
              <input type="checkbox" role="switch" name="enabled" [(ngModel)]="settings.isEnabled" [disabled]="!canManage" />
              Allow visitors to book demos online
            </label>
            <label>Demo length (minutes)
              <input type="number" name="slot" min="15" max="240" step="5" [(ngModel)]="settings.slotMinutes" [disabled]="!canManage" />
            </label>
            <label>Buffer between demos (minutes)
              <input type="number" name="buffer" min="0" max="120" step="5" [(ngModel)]="settings.bufferMinutes" [disabled]="!canManage" />
            </label>
            <label>Minimum notice (hours)
              <input type="number" name="notice" min="0" max="168" [(ngModel)]="settings.minNoticeHours" [disabled]="!canManage" />
            </label>
            <label>Booking window (days ahead)
              <input type="number" name="window" min="1" max="180" [(ngModel)]="settings.bookingWindowDays" [disabled]="!canManage" />
            </label>
            <label class="full">Staff hours time zone (IANA id)
              <input name="tz" [(ngModel)]="settings.timeZoneId" maxlength="100" [disabled]="!canManage" />
              <small class="muted">Weekly hours are interpreted in this zone. Visitors always see times in their own browser time zone.</small>
            </label>
            @if (canManage) {
              <div class="full"><button type="submit" [disabled]="saving()">Save settings</button></div>
            }
          </form>
        </article>
      }

      <!-- REGISTER / LINK MODAL -->
      @if (modal(); as mode) {
        <div class="modal-backdrop" (click)="modal.set(null)">
          <article class="modal-box" (click)="$event.stopPropagation()">
            <header class="modal-head">
              <h3>{{ mode === 'register' ? 'Register demo host' : 'Link existing user' }}</h3>
              <button type="button" class="surface-btn sm" (click)="modal.set(null)">✕</button>
            </header>
            <form (ngSubmit)="submitModal(mode)">
              @if (mode === 'register') {
                <label>Full name
                  <input name="fullName" [(ngModel)]="staffForm.fullName" required maxlength="150" />
                </label>
              }
              <label>Email
                <input type="email" name="email" [(ngModel)]="staffForm.email" required maxlength="200" />
              </label>
              @if (mode === 'register') {
                <label>Temporary password
                  <input type="password" name="password" [(ngModel)]="staffForm.password" required minlength="6" autocomplete="new-password" />
                  <small class="muted">Must meet the platform password rules (upper, lower, digit, symbol).</small>
                </label>
              } @else {
                <p class="muted small">The user will get the <strong>DemoHost</strong> role in addition to their current role.</p>
              }
              <label>Default meeting link (optional)
                <input type="url" name="link" [(ngModel)]="staffForm.defaultMeetingLink" maxlength="500" placeholder="https://meet.google.com/…" />
              </label>
              <div class="modal-actions">
                <button type="button" class="surface-btn" (click)="modal.set(null)">Cancel</button>
                <button type="submit" [disabled]="saving()">{{ mode === 'register' ? 'Register host' : 'Link user' }}</button>
              </div>
            </form>
          </article>
        </div>
      }
    </div>
  `,
  styles: [`
    .filters { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: flex-end; margin-bottom: 0.75rem; }
    .filters label { margin: 0; font-size: 0.85rem; }
    .filters input, .filters select { margin: 0; padding: 0.35rem 0.5rem; }
    .filters button { margin: 0; }
  `]
})
export class AdminDemoComponent implements OnInit {
  readonly statuses: DemoBookingStatus[] = ['Scheduled', 'Completed', 'Cancelled', 'NoShow'];
  readonly tab = signal<DemoTab>('team');
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly success = signal<string | null>(null);
  readonly team = signal<DemoStaff[]>([]);
  readonly bookings = signal<DemoBooking[]>([]);
  readonly modal = signal<'register' | 'link' | null>(null);

  readonly google = signal<GoogleCalendarStatus | null>(null);
  settings: DemoBookingSettings | null = null;
  staffForm = { fullName: '', email: '', password: '', defaultMeetingLink: '' };
  filter: { from: string; to: string; staffProfileId: number | null; status: DemoBookingStatus | '' } = {
    from: toDateInput(new Date(Date.now() - 7 * 86400000)),
    to: toDateInput(new Date(Date.now() + 60 * 86400000)),
    staffProfileId: null,
    status: ''
  };

  constructor(private api: PlatformApiService, private auth: AuthService, private route: ActivatedRoute, private router: Router) {}

  get canManage(): boolean {
    return this.auth.hasPermission('DemoBookings.Manage');
  }

  ngOnInit(): void {
    this.loadTeam();

    // Tabs are deep-linkable (/admin/demo?tab=bookings). The Google OAuth callback also returns here with
    // ?tab=settings&google=connected|error&account|message=...
    let initialized = false;
    this.route.queryParamMap.subscribe(params => {
      const tab = params.get('tab');
      const next: DemoTab = tab === 'bookings' || tab === 'settings' ? tab : 'team';
      if (!initialized || next !== this.tab()) {
        initialized = true;
        this.setTab(next);
      }

      const result = params.get('google');
      if (result) {
        if (result === 'connected') {
          this.success.set(`Google Calendar connected as ${params.get('account') ?? 'the demo team account'}.`);
        } else {
          this.error.set(`Google connection failed: ${params.get('message') ?? 'unknown error'}`);
        }
        this.router.navigate([], { relativeTo: this.route, queryParams: { tab: next }, replaceUrl: true });
      }
    });
  }

  selectTab(tab: DemoTab): void {
    this.router.navigate([], { relativeTo: this.route, queryParams: { tab }, replaceUrl: true });
  }

  connectGoogle(): void {
    this.error.set(null);
    this.saving.set(true);
    this.api.startGoogleCalendarConnection(window.location.origin).subscribe({
      next: r => (window.location.href = r.authorizationUrl),
      error: err => {
        this.saving.set(false);
        this.error.set(apiErrorMessage(err, 'Could not start the Google connection.'));
      }
    });
  }

  disconnectGoogle(): void {
    if (!confirm('Disconnect Google Calendar? New demos will no longer get Google Meet links or calendar events.')) return;
    this.run(this.api.disconnectGoogleCalendar(), 'Google Calendar disconnected.', () => this.loadGoogle());
  }

  setTab(tab: DemoTab): void {
    this.tab.set(tab);
    this.error.set(null);
    this.success.set(null);
    if (tab === 'bookings') this.loadBookings();
    if (tab === 'settings') {
      this.loadSettings();
      this.loadGoogle();
    }
  }

  hoursSummary(ranges: DemoWeeklyRange[]): string {
    if (!ranges.length) return 'No hours set';
    const byDay = new Map<number, string[]>();
    for (const r of ranges) {
      byDay.set(r.dayOfWeek, [...(byDay.get(r.dayOfWeek) ?? []), `${r.start}–${r.end}`]);
    }
    return [1, 2, 3, 4, 5, 6, 0]
      .filter(d => byDay.has(d))
      .map(d => `${DAY_SHORT[d]} ${byDay.get(d)!.join(', ')}`)
      .join(' · ');
  }

  openModal(mode: 'register' | 'link'): void {
    this.staffForm = { fullName: '', email: '', password: '', defaultMeetingLink: '' };
    this.modal.set(mode);
  }

  submitModal(mode: 'register' | 'link'): void {
    const link = this.staffForm.defaultMeetingLink || null;
    const request = mode === 'register'
      ? this.api.registerDemoStaff({ fullName: this.staffForm.fullName, email: this.staffForm.email, password: this.staffForm.password, defaultMeetingLink: link })
      : this.api.linkExistingDemoStaff({ email: this.staffForm.email, defaultMeetingLink: link });
    this.run(request, mode === 'register' ? 'Demo host registered.' : 'User linked as demo host.', () => {
      this.modal.set(null);
      this.loadTeam();
    });
  }

  toggleActive(s: DemoStaff): void {
    this.run(this.api.setDemoStaffActive(s.id, !s.isActive), `${s.displayName} ${s.isActive ? 'deactivated' : 'activated'}.`, () => this.loadTeam());
  }

  loadBookings(): void {
    this.api.getDemoBookings({
      fromUtc: this.filter.from ? new Date(this.filter.from + 'T00:00:00').toISOString() : undefined,
      toUtc: this.filter.to ? new Date(this.filter.to + 'T23:59:59').toISOString() : undefined,
      staffProfileId: this.filter.staffProfileId,
      status: this.filter.status
    }).subscribe({
      next: list => this.bookings.set(list),
      error: err => this.error.set(apiErrorMessage(err, 'Failed to load demo bookings.'))
    });
  }

  saveSettings(): void {
    if (!this.settings) return;
    this.run(this.api.updateDemoBookingSettings(this.settings), 'Settings saved.', () => this.loadSettings());
  }

  private loadTeam(): void {
    this.api.getDemoTeam().subscribe({
      next: list => this.team.set(list),
      error: err => this.error.set(apiErrorMessage(err, 'Failed to load the demo team.'))
    });
  }

  private loadGoogle(): void {
    this.api.getGoogleCalendarStatus().subscribe({
      next: s => this.google.set(s),
      error: err => this.error.set(apiErrorMessage(err, 'Failed to load Google Calendar status.'))
    });
  }

  private loadSettings(): void {
    this.api.getDemoBookingSettings().subscribe({
      next: s => (this.settings = { ...s }),
      error: err => this.error.set(apiErrorMessage(err, 'Failed to load settings.'))
    });
  }

  private run(obs: Observable<unknown>, message: string, after?: () => void): void {
    this.error.set(null);
    this.success.set(null);
    this.saving.set(true);
    obs.subscribe({
      next: () => {
        this.saving.set(false);
        this.success.set(message);
        after?.();
      },
      error: err => {
        this.saving.set(false);
        this.error.set(apiErrorMessage(err, 'Something went wrong. Please try again.'));
      }
    });
  }
}
