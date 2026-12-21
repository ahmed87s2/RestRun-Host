import { Component, OnInit, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Observable } from 'rxjs';
import {
  DemoBooking,
  DemoBookingStatus,
  DemoWeeklyRange,
  MyDemoCalendar,
  PlatformApiService,
  apiErrorMessage
} from '../../platform-api.service';

interface DayEditor {
  dayOfWeek: number;
  label: string;
  ranges: { start: string; end: string }[];
}

// Monday-first display order; values match .NET DayOfWeek (Sunday = 0).
const DAYS: { dayOfWeek: number; label: string }[] = [
  { dayOfWeek: 1, label: 'Monday' },
  { dayOfWeek: 2, label: 'Tuesday' },
  { dayOfWeek: 3, label: 'Wednesday' },
  { dayOfWeek: 4, label: 'Thursday' },
  { dayOfWeek: 5, label: 'Friday' },
  { dayOfWeek: 6, label: 'Saturday' },
  { dayOfWeek: 0, label: 'Sunday' }
];

function startOfWeek(d: Date): Date {
  const offset = (d.getDay() + 6) % 7;
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - offset);
}

function sameLocalDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule],
  selector: 'app-staff-calendar',
  styleUrl: '../demo-shared.scss',
  template: `
    <div class="demo-wrap">
      <header class="demo-header">
        <div>
          <h1>My Demo Calendar</h1>
          <p class="muted">Set the hours you can host demos, block time off, and manage the demos assigned to you.</p>
        </div>
      </header>

      @if (error()) {
        <div class="demo-alert error">{{ error() }}</div>
      }
      @if (success()) {
        <div class="demo-alert success">{{ success() }}</div>
      }

      @if (loading()) {
        <p aria-busy="true">Loading your calendar…</p>
      } @else if (notHost()) {
        <div class="demo-alert info">You are not registered as a demo host yet. Ask an administrator to add you to the demo team.</div>
      } @else if (calendar(); as cal) {
        @if (!cal.isActive) {
          <div class="demo-alert info">Your demo host profile is currently <strong>inactive</strong>, so visitors cannot book you. An administrator can re-activate it.</div>
        }

        <div class="demo-tabs" role="tablist">
          <button type="button" [class.active]="tab() === 'bookings'" (click)="tab.set('bookings')">My Demos ({{ upcomingCount() }})</button>
          <button type="button" [class.active]="tab() === 'hours'" (click)="tab.set('hours')">Weekly Hours</button>
          <button type="button" [class.active]="tab() === 'timeoff'" (click)="tab.set('timeoff')">Time Off ({{ cal.timeOff.length }})</button>
          <button type="button" [class.active]="tab() === 'profile'" (click)="tab.set('profile')">Profile</button>
        </div>

        <!-- BOOKINGS (week view) -->
        @if (tab() === 'bookings') {
          <article class="demo-card">
            <div class="week-nav">
              <button type="button" class="surface-btn sm" (click)="shiftWeek(-1)">‹ Prev</button>
              <strong>{{ weekStart() | date: 'd MMM' }} – {{ weekEnd() | date: 'd MMM y' }}</strong>
              <div class="row-actions">
                <button type="button" class="surface-btn sm" (click)="goToday()">Today</button>
                <button type="button" class="surface-btn sm" (click)="shiftWeek(1)">Next ›</button>
              </div>
            </div>
            <div class="week-grid">
              @for (day of weekDays(); track day.date.getTime()) {
                <div class="week-col" [class.today]="day.isToday">
                  <div class="week-col-head">
                    <span>{{ day.date | date: 'EEE' }}</span>
                    <strong>{{ day.date | date: 'd' }}</strong>
                  </div>
                  @for (b of day.bookings; track b.id) {
                    <button type="button" class="booking-chip" [class]="'booking-chip ' + b.status" (click)="selected.set(b)">
                      <span>{{ b.startUtc | date: 'HH:mm' }}</span>
                      <small>{{ b.businessName || b.visitorName }}</small>
                    </button>
                  } @empty {
                    <small class="muted">—</small>
                  }
                </div>
              }
            </div>
          </article>
        }

        <!-- WEEKLY HOURS -->
        @if (tab() === 'hours') {
          <article class="demo-card">
            <h3>Weekly availability</h3>
            <p class="muted small">Hours are in <strong>{{ cal.timeZoneId }}</strong>. Visitors see {{ cal.slotMinutes }}-minute slots inside these ranges, minus your time off and existing demos.</p>
            @for (day of editor; track day.dayOfWeek) {
              <div class="day-row">
                <label class="day-toggle">
                  <input type="checkbox" role="switch" [checked]="day.ranges.length > 0" (change)="toggleDay(day)" />
                  {{ day.label }}
                </label>
                <div class="day-ranges">
                  @for (r of day.ranges; track $index; let i = $index) {
                    <div class="range">
                      <input type="time" [(ngModel)]="r.start" [name]="'s' + day.dayOfWeek + i" step="900" />
                      <span>–</span>
                      <input type="time" [(ngModel)]="r.end" [name]="'e' + day.dayOfWeek + i" step="900" />
                      <button type="button" class="surface-btn sm" (click)="day.ranges.splice(i, 1)" aria-label="Remove range">✕</button>
                    </div>
                  } @empty {
                    <span class="muted small">Unavailable</span>
                  }
                  @if (day.ranges.length > 0) {
                    <button type="button" class="surface-btn sm add-range" (click)="addRange(day)">+ Add range</button>
                  }
                </div>
              </div>
            }
            <div class="modal-actions">
              <button type="button" class="surface-btn" (click)="resetEditor()">Reset</button>
              <button type="button" [disabled]="saving()" (click)="saveHours()">Save weekly hours</button>
            </div>
          </article>
        }

        <!-- TIME OFF -->
        @if (tab() === 'timeoff') {
          <article class="demo-card">
            <h3>Add time off</h3>
            <form class="form-grid" (ngSubmit)="addTimeOff()">
              <label>From
                <input type="datetime-local" name="toStart" [(ngModel)]="timeOffForm.start" required />
              </label>
              <label>To
                <input type="datetime-local" name="toEnd" [(ngModel)]="timeOffForm.end" required />
              </label>
              <label class="full">Reason (optional)
                <input name="toReason" [(ngModel)]="timeOffForm.reason" maxlength="300" placeholder="Leave, public holiday, training…" />
              </label>
              <div class="full"><button type="submit" [disabled]="saving() || !timeOffForm.start || !timeOffForm.end">Block this time</button></div>
            </form>
          </article>
          <article class="demo-card">
            <h3>Upcoming time off</h3>
            <div class="table-wrap">
              <table>
                <thead><tr><th>From</th><th>To</th><th>Reason</th><th></th></tr></thead>
                <tbody>
                  @for (t of cal.timeOff; track t.id) {
                    <tr>
                      <td>{{ t.startUtc | date: 'EEE d MMM y, HH:mm' }}</td>
                      <td>{{ t.endUtc | date: 'EEE d MMM y, HH:mm' }}</td>
                      <td>{{ t.reason || '—' }}</td>
                      <td><button type="button" class="danger-btn sm" (click)="removeTimeOff(t.id)">Remove</button></td>
                    </tr>
                  } @empty {
                    <tr><td colspan="4" class="muted empty-row">No upcoming time off.</td></tr>
                  }
                </tbody>
              </table>
            </div>
          </article>
        }

        <!-- PROFILE -->
        @if (tab() === 'profile') {
          <article class="demo-card">
            <h3>Host profile</h3>
            <form class="form-grid" (ngSubmit)="saveProfile()">
              <label>Display name
                <input name="displayName" [(ngModel)]="profileForm.displayName" maxlength="150" />
              </label>
              <label>Email
                <input [value]="cal.email" disabled />
              </label>
              <label class="full">Default meeting link
                <input type="url" name="meetingLink" [(ngModel)]="profileForm.defaultMeetingLink" maxlength="500" placeholder="https://meet.google.com/…" />
                <small class="muted">Included in confirmation emails and calendar invites for demos assigned to you.</small>
              </label>
              <div class="full"><button type="submit" [disabled]="saving()">Save profile</button></div>
            </form>
          </article>
        }
      }

      <!-- BOOKING DETAIL MODAL -->
      @if (selected(); as b) {
        <div class="modal-backdrop" (click)="selected.set(null)">
          <article class="modal-box" (click)="$event.stopPropagation()">
            <header class="modal-head">
              <h3>{{ b.businessName || b.visitorName }}</h3>
              <button type="button" class="surface-btn sm" (click)="selected.set(null)">✕</button>
            </header>
            <p>
              <span class="status-pill" [class]="'status-pill ' + b.status">{{ statusLabel(b.status) }}</span>
              <span class="muted small"> · {{ b.reference }}</span>
            </p>
            <p><strong>{{ b.startUtc | date: 'EEEE d MMMM y, HH:mm' }} – {{ b.endUtc | date: 'HH:mm' }}</strong></p>
            <dl class="details">
              <dt>Name</dt><dd>{{ b.visitorName }}</dd>
              <dt>Email</dt><dd><a [href]="'mailto:' + b.visitorEmail">{{ b.visitorEmail }}</a></dd>
              <dt>Phone</dt><dd>{{ b.visitorPhone || '—' }}</dd>
              <dt>Business</dt><dd>{{ b.businessName || '—' }} {{ b.businessType ? '(' + b.businessType + ')' : '' }}</dd>
              <dt>Branches</dt><dd>{{ b.branches ?? '—' }}</dd>
              <dt>Notes</dt><dd>{{ b.notes || '—' }}</dd>
              @if (b.meetingLink) {
                <dt>Meeting</dt><dd><a [href]="b.meetingLink" target="_blank" rel="noopener">{{ b.meetingLink }}</a></dd>
              }
              @if (b.cancellationReason) {
                <dt>Cancelled</dt><dd>{{ b.cancellationReason }}</dd>
              }
            </dl>
            @if (b.status === 'Scheduled') {
              <div class="modal-actions">
                <button type="button" class="danger-btn" [disabled]="saving()" (click)="setStatus(b, 'Cancelled')">Cancel demo</button>
                <button type="button" class="surface-btn" [disabled]="saving()" (click)="setStatus(b, 'NoShow')">No-show</button>
                <button type="button" [disabled]="saving()" (click)="setStatus(b, 'Completed')">Completed</button>
              </div>
            }
          </article>
        </div>
      }
    </div>
  `,
  styles: [`
    .week-nav { display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; flex-wrap: wrap; margin-bottom: 0.85rem; }
    .week-grid { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 0.45rem; }
    @media (max-width: 820px) { .week-grid { grid-template-columns: 1fr; } }
    .week-col { border: 1px solid var(--restrun-border); border-radius: 10px; padding: 0.5rem; min-height: 140px; display: flex; flex-direction: column; gap: 0.35rem; }
    .week-col.today { border-color: var(--restrun-orange); box-shadow: 0 0 0 1px var(--restrun-orange-border); }
    .week-col-head { display: flex; justify-content: space-between; font-size: 0.82rem; color: var(--pico-muted-color); }
    .booking-chip {
      margin: 0; padding: 0.35rem 0.45rem; border-radius: 8px; text-align: left; font-size: 0.8rem;
      display: flex; flex-direction: column; border: 1px solid var(--restrun-border);
      background: var(--restrun-surface-subtle); color: var(--restrun-text);
    }
    .booking-chip span { font-weight: 700; }
    .booking-chip small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .booking-chip.Scheduled { border-left: 4px solid #2563eb; }
    .booking-chip.Completed { border-left: 4px solid #16a34a; }
    .booking-chip.Cancelled { border-left: 4px solid #dc2626; opacity: 0.65; text-decoration: line-through; }
    .booking-chip.NoShow { border-left: 4px solid #ca8a04; }
    .day-row { display: grid; grid-template-columns: 160px 1fr; gap: 0.75rem; align-items: start; padding: 0.6rem 0; border-bottom: 1px solid var(--restrun-border); }
    @media (max-width: 640px) { .day-row { grid-template-columns: 1fr; } }
    .day-toggle { display: flex; align-items: center; gap: 0.5rem; margin: 0; font-weight: 600; }
    .day-ranges { display: flex; flex-direction: column; gap: 0.4rem; }
    .range { display: flex; align-items: center; gap: 0.4rem; }
    .range input { margin: 0; width: 130px; padding: 0.35rem 0.5rem; }
    .add-range { align-self: flex-start; }
    .details { display: grid; grid-template-columns: 100px 1fr; gap: 0.3rem 0.75rem; font-size: 0.9rem; }
    .details dt { color: var(--pico-muted-color); }
    .details dd { margin: 0; word-break: break-word; }
  `]
})
export class StaffCalendarComponent implements OnInit {
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly notHost = signal(false);
  readonly error = signal<string | null>(null);
  readonly success = signal<string | null>(null);
  readonly calendar = signal<MyDemoCalendar | null>(null);
  readonly tab = signal<'bookings' | 'hours' | 'timeoff' | 'profile'>('bookings');
  readonly weekStart = signal(startOfWeek(new Date()));
  readonly selected = signal<DemoBooking | null>(null);

  editor: DayEditor[] = [];
  timeOffForm = { start: '', end: '', reason: '' };
  profileForm = { displayName: '', defaultMeetingLink: '' };

  readonly weekEnd = computed(() => {
    const s = this.weekStart();
    return new Date(s.getFullYear(), s.getMonth(), s.getDate() + 6);
  });

  readonly weekDays = computed(() => {
    const s = this.weekStart();
    const bookings = this.calendar()?.bookings ?? [];
    const today = new Date();
    return Array.from({ length: 7 }, (_, i) => {
      const date = new Date(s.getFullYear(), s.getMonth(), s.getDate() + i);
      return {
        date,
        isToday: sameLocalDay(date, today),
        bookings: bookings.filter(b => sameLocalDay(new Date(b.startUtc), date))
      };
    });
  });

  readonly upcomingCount = computed(() => {
    const now = Date.now();
    return (this.calendar()?.bookings ?? []).filter(b => b.status === 'Scheduled' && new Date(b.startUtc).getTime() >= now).length;
  });

  constructor(private api: PlatformApiService) {}

  ngOnInit(): void {
    this.load();
  }

  shiftWeek(delta: number): void {
    const s = this.weekStart();
    this.weekStart.set(new Date(s.getFullYear(), s.getMonth(), s.getDate() + delta * 7));
  }

  goToday(): void {
    this.weekStart.set(startOfWeek(new Date()));
  }

  statusLabel(status: DemoBookingStatus): string {
    return status === 'NoShow' ? 'No-show' : status;
  }

  toggleDay(day: DayEditor): void {
    day.ranges = day.ranges.length ? [] : [{ start: '09:00', end: '17:00' }];
  }

  addRange(day: DayEditor): void {
    const last = day.ranges[day.ranges.length - 1];
    day.ranges.push({ start: last?.end ?? '09:00', end: '17:00' });
  }

  resetEditor(): void {
    this.buildEditor(this.calendar()?.weeklyAvailability ?? []);
  }

  saveHours(): void {
    const ranges: DemoWeeklyRange[] = this.editor.flatMap(d =>
      d.ranges.map(r => ({ dayOfWeek: d.dayOfWeek, start: r.start.slice(0, 5), end: r.end.slice(0, 5) })));
    this.run(this.api.setMyWeeklyAvailability(ranges), 'Weekly hours saved.');
  }

  addTimeOff(): void {
    const start = new Date(this.timeOffForm.start);
    const end = new Date(this.timeOffForm.end);
    if (!(end > start)) {
      this.error.set('Time off must end after it starts.');
      return;
    }
    this.run(
      this.api.addMyTimeOff({ startUtc: start.toISOString(), endUtc: end.toISOString(), reason: this.timeOffForm.reason || null }),
      'Time off added.',
      () => (this.timeOffForm = { start: '', end: '', reason: '' }));
  }

  removeTimeOff(id: number): void {
    if (!confirm('Remove this time off?')) return;
    this.run(this.api.removeMyTimeOff(id), 'Time off removed.');
  }

  saveProfile(): void {
    this.run(
      this.api.updateMyDemoProfile({
        displayName: this.profileForm.displayName || null,
        defaultMeetingLink: this.profileForm.defaultMeetingLink || null
      }),
      'Profile saved.');
  }

  setStatus(b: DemoBooking, status: DemoBookingStatus): void {
    let reason: string | null = null;
    if (status === 'Cancelled') {
      reason = prompt('Reason for cancelling (sent to the visitor):', '');
      if (reason === null) return;
    }
    this.run(this.api.updateMyDemoBookingStatus(b.id, status, reason), `Demo marked as ${this.statusLabel(status)}.`, () => this.selected.set(null));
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
        this.load(false);
      },
      error: err => {
        this.saving.set(false);
        this.error.set(apiErrorMessage(err, 'Something went wrong. Please try again.'));
      }
    });
  }

  private load(showSpinner = true): void {
    if (showSpinner) this.loading.set(true);
    this.api.getMyDemoCalendar().subscribe({
      next: cal => {
        this.calendar.set(cal);
        this.buildEditor(cal.weeklyAvailability);
        this.profileForm = { displayName: cal.displayName, defaultMeetingLink: cal.defaultMeetingLink ?? '' };
        this.loading.set(false);
      },
      error: err => {
        this.loading.set(false);
        if (err?.status === 404) {
          this.notHost.set(true);
        } else {
          this.error.set(apiErrorMessage(err, 'Failed to load your demo calendar.'));
        }
      }
    });
  }

  private buildEditor(ranges: DemoWeeklyRange[]): void {
    this.editor = DAYS.map(d => ({
      ...d,
      ranges: ranges.filter(r => r.dayOfWeek === d.dayOfWeek).map(r => ({ start: r.start, end: r.end }))
    }));
  }
}
