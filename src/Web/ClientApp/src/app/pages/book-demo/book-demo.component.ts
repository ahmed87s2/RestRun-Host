import { Component, OnInit, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import {
  DemoBookingConfirmation,
  PlatformApiService,
  apiErrorMessage
} from '../../platform-api.service';

interface CalendarCell {
  key: string;
  day: number;
  inMonth: boolean;
  slotCount: number;
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** YYYY-MM-DD for a date in the visitor's local time zone. */
function localKey(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  selector: 'app-book-demo',
  styleUrl: '../demo-shared.scss',
  template: `
    <div class="demo-wrap">
      <header class="demo-header">
        <div>
          <h1>Book a Live RestRun Demo</h1>
          <p class="muted">
            Pick a time that suits you and one of our product specialists will walk you through POS, KDS, online ordering,
            and the add-ons that fit your business.
          </p>
        </div>
      </header>

      @if (error()) {
        <div class="demo-alert error">{{ error() }}</div>
      }

      @if (confirmation(); as c) {
        <article class="demo-card confirm">
          @if (cancelled()) {
            <h3>Your demo was cancelled</h3>
            <p class="muted">No problem — you can pick a new time whenever you're ready.</p>
            <button type="button" (click)="startOver()">Book another time</button>
          } @else {
            <span class="check">✓</span>
            <h3>You're booked!</h3>
            <p>
              <strong>{{ c.startUtc | date: 'EEEE, d MMMM y' }}</strong> at
              <strong>{{ c.startUtc | date: 'HH:mm' }} – {{ c.endUtc | date: 'HH:mm' }}</strong>
              <span class="muted small">({{ visitorTimeZone }})</span>
            </p>
            <p>Your host: <strong>{{ c.hostName }}</strong></p>
            @if (c.meetingLink) {
              <p>Join link: <a [href]="c.meetingLink" target="_blank" rel="noopener">{{ c.meetingLink }}</a></p>
            } @else {
              <p class="muted">We'll email you the meeting link before the session.</p>
            }
            <p>Reference: <code>{{ c.reference }}</code></p>
            <p class="muted small">A confirmation email with a calendar invite is on its way to {{ form.visitorEmail }}.</p>
            <div class="row-actions">
              <a role="button" [href]="icsUrl(c)" download>Add to calendar (.ics)</a>
              <button type="button" class="danger-btn" [disabled]="submitting()" (click)="cancelBooking(c)">Cancel this demo</button>
            </div>
          }
        </article>
      } @else {
        @if (loading()) {
          <p aria-busy="true">Loading available times…</p>
        } @else if (!enabled()) {
          <div class="demo-alert info">Online demo booking is temporarily unavailable. Please contact us and we'll arrange a time.</div>
        } @else {
          <div class="booking-grid">
            <!-- STEP 1: date -->
            <article class="demo-card">
              <div class="step-head"><span class="step-num">1</span><h3>Choose a day</h3></div>
              <div class="cal-nav">
                <button type="button" class="surface-btn sm" [disabled]="!canPrev()" (click)="shiftMonth(-1)" aria-label="Previous month">‹</button>
                <strong>{{ monthStart() | date: 'MMMM y' }}</strong>
                <button type="button" class="surface-btn sm" [disabled]="!canNext()" (click)="shiftMonth(1)" aria-label="Next month">›</button>
              </div>
              <div class="cal-grid">
                @for (w of weekdays; track w) {
                  <span class="cal-weekday">{{ w }}</span>
                }
                @for (cell of cells(); track cell.key) {
                  <button
                    type="button"
                    class="cal-day"
                    [class.out]="!cell.inMonth"
                    [class.available]="cell.slotCount > 0"
                    [class.selected]="selectedDay() === cell.key"
                    [disabled]="cell.slotCount === 0"
                    [attr.aria-label]="cell.key + (cell.slotCount ? ', ' + cell.slotCount + ' times available' : ', unavailable')"
                    (click)="selectDay(cell.key)"
                  >
                    {{ cell.day }}
                  </button>
                }
              </div>
              @if (totalSlots() === 0) {
                <p class="muted small">No demo times are open right now. Please check back soon.</p>
              }
            </article>

            <!-- STEP 2: time -->
            <article class="demo-card">
              <div class="step-head"><span class="step-num">2</span><h3>Choose a time</h3></div>
              <p class="muted small">Times shown in <strong>{{ visitorTimeZone }}</strong> · {{ slotMinutes() }}-minute session</p>
              @if (selectedDay()) {
                <div class="slot-list">
                  @for (slot of daySlots(); track slot) {
                    <button
                      type="button"
                      class="slot"
                      [class.selected]="selectedSlot() === slot"
                      (click)="selectedSlot.set(slot)"
                    >
                      {{ slot | date: 'HH:mm' }}
                    </button>
                  }
                </div>
              } @else {
                <p class="muted">Select a highlighted day to see open times.</p>
              }
            </article>
          </div>

          <!-- STEP 3: details -->
          @if (selectedSlot(); as slot) {
            <article class="demo-card">
              <div class="step-head"><span class="step-num">3</span><h3>Your details</h3></div>
              <p>
                Booking <strong>{{ slot | date: 'EEEE, d MMMM y, HH:mm' }}</strong>
                <span class="muted small">({{ visitorTimeZone }})</span>
              </p>
              <form (ngSubmit)="submit()" #f="ngForm">
                <div class="form-grid">
                  <label>Full name *
                    <input name="visitorName" [(ngModel)]="form.visitorName" required maxlength="150" autocomplete="name" />
                  </label>
                  <label>Email *
                    <input type="email" name="visitorEmail" [(ngModel)]="form.visitorEmail" required email maxlength="200" autocomplete="email" />
                  </label>
                  <label>Phone
                    <input type="tel" name="visitorPhone" [(ngModel)]="form.visitorPhone" maxlength="50" autocomplete="tel" />
                  </label>
                  <label>Business name
                    <input name="businessName" [(ngModel)]="form.businessName" maxlength="200" autocomplete="organization" />
                  </label>
                  <label>Business type
                    <select name="businessType" [(ngModel)]="form.businessType">
                      <option value="">Select…</option>
                      @for (t of businessTypes; track t) {
                        <option [value]="t">{{ t }}</option>
                      }
                    </select>
                  </label>
                  <label>Number of branches
                    <input type="number" name="branches" [(ngModel)]="form.branches" min="1" max="1000" />
                  </label>
                  <label class="full">What would you like to see?
                    <textarea name="notes" rows="3" [(ngModel)]="form.notes" maxlength="1000"></textarea>
                  </label>
                  <div class="honeypot" aria-hidden="true">
                    <label>Website <input name="website" tabindex="-1" autocomplete="off" [(ngModel)]="form.website" /></label>
                  </div>
                </div>
                <button type="submit" [disabled]="submitting() || f.invalid" [attr.aria-busy]="submitting()">Confirm demo booking</button>
              </form>
            </article>
          }
        }
      }
    </div>
  `,
  styles: [`
    .booking-grid { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr); gap: 1rem; }
    @media (max-width: 820px) { .booking-grid { grid-template-columns: 1fr; } }
    .step-head { display: flex; align-items: center; gap: 0.6rem; margin-bottom: 0.5rem; }
    .step-head h3 { margin: 0; }
    .step-num {
      display: inline-grid; place-items: center; width: 1.8rem; height: 1.8rem; border-radius: 50%;
      background: var(--restrun-orange); color: #fff; font-weight: 700; font-size: 0.9rem;
    }
    .cal-nav { display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.6rem; }
    .cal-grid { display: grid; grid-template-columns: repeat(7, 1fr); gap: 0.3rem; }
    .cal-weekday { text-align: center; font-size: 0.75rem; font-weight: 700; color: var(--pico-muted-color); padding-bottom: 0.25rem; }
    .cal-day {
      margin: 0; padding: 0.55rem 0; border-radius: 10px; font-weight: 600; font-size: 0.92rem;
      background: transparent; color: var(--pico-muted-color); border: 1px solid transparent;
    }
    .cal-day.out { visibility: hidden; }
    .cal-day.available { color: var(--restrun-orange); background: var(--restrun-orange-soft); border-color: var(--restrun-orange-border); cursor: pointer; }
    .cal-day.available:hover { background: var(--restrun-surface-hover); }
    .cal-day.selected { background: var(--restrun-orange); color: #fff; }
    .cal-day:disabled { opacity: 0.45; cursor: default; }
    .slot-list { display: grid; grid-template-columns: repeat(auto-fill, minmax(88px, 1fr)); gap: 0.45rem; max-height: 360px; overflow-y: auto; }
    .slot {
      margin: 0; padding: 0.5rem; border-radius: 10px; font-weight: 600;
      background: var(--restrun-surface); color: var(--restrun-orange); border: 1px solid var(--restrun-orange-border);
    }
    .slot:hover { background: var(--restrun-orange-soft); }
    .slot.selected { background: var(--restrun-orange); color: #fff; }
    .confirm { text-align: center; max-width: 620px; margin: 0 auto; }
    .confirm .row-actions { justify-content: center; }
    .confirm .row-actions > * { width: auto; margin: 0; }
    .check {
      display: inline-grid; place-items: center; width: 3rem; height: 3rem; border-radius: 50%;
      background: rgba(22, 163, 74, 0.14); color: #15803d; font-size: 1.5rem; font-weight: 700; margin-bottom: 0.5rem;
    }
  `]
})
export class BookDemoComponent implements OnInit {
  readonly weekdays = WEEKDAYS;
  readonly businessTypes = ['Restaurant', 'Café / Coffee shop', 'Bakery', 'Takeaway / Quick service', 'Retail shop', 'Multi-branch brand', 'Other'];
  readonly visitorTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

  readonly loading = signal(true);
  readonly submitting = signal(false);
  readonly error = signal<string | null>(null);
  readonly enabled = signal(true);
  readonly slotMinutes = signal(30);
  readonly slots = signal<string[]>([]);
  readonly monthStart = signal(this.firstOfMonth(new Date()));
  readonly selectedDay = signal<string | null>(null);
  readonly selectedSlot = signal<string | null>(null);
  readonly confirmation = signal<DemoBookingConfirmation | null>(null);
  readonly cancelled = signal(false);

  form = this.emptyForm();

  readonly slotsByDay = computed(() => {
    const map = new Map<string, string[]>();
    for (const s of this.slots()) {
      const key = localKey(new Date(s));
      const list = map.get(key) ?? [];
      list.push(s);
      map.set(key, list);
    }
    return map;
  });

  readonly totalSlots = computed(() => this.slots().length);
  readonly daySlots = computed(() => this.slotsByDay().get(this.selectedDay() ?? '') ?? []);

  readonly lastSlotMonth = computed(() => {
    const all = this.slots();
    return all.length ? this.firstOfMonth(new Date(all[all.length - 1])) : this.firstOfMonth(new Date());
  });

  readonly cells = computed<CalendarCell[]>(() => {
    const start = this.monthStart();
    const offset = (start.getDay() + 6) % 7; // Monday-first grid
    const gridStart = new Date(start.getFullYear(), start.getMonth(), 1 - offset);
    const byDay = this.slotsByDay();
    const cells: CalendarCell[] = [];
    for (let i = 0; i < 42; i++) {
      const d = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
      const key = localKey(d);
      cells.push({
        key,
        day: d.getDate(),
        inMonth: d.getMonth() === start.getMonth(),
        slotCount: byDay.get(key)?.length ?? 0
      });
    }
    // Drop a trailing week that's entirely outside the month.
    return cells.slice(35).every(c => !c.inMonth) ? cells.slice(0, 35) : cells;
  });

  constructor(private api: PlatformApiService) {}

  ngOnInit(): void {
    this.loadAvailability();
  }

  canPrev(): boolean {
    return this.monthStart() > this.firstOfMonth(new Date());
  }

  canNext(): boolean {
    return this.monthStart() < this.lastSlotMonth();
  }

  shiftMonth(delta: number): void {
    const m = this.monthStart();
    this.monthStart.set(new Date(m.getFullYear(), m.getMonth() + delta, 1));
  }

  selectDay(key: string): void {
    this.selectedDay.set(key);
    this.selectedSlot.set(null);
  }

  submit(): void {
    const slot = this.selectedSlot();
    if (!slot) return;
    this.error.set(null);
    this.submitting.set(true);
    this.api.bookDemo({
      startUtc: slot,
      visitorName: this.form.visitorName.trim(),
      visitorEmail: this.form.visitorEmail.trim(),
      visitorPhone: this.form.visitorPhone || null,
      businessName: this.form.businessName || null,
      businessType: this.form.businessType || null,
      branches: this.form.branches || null,
      notes: this.form.notes || null,
      website: this.form.website || null
    }).subscribe({
      next: c => {
        this.submitting.set(false);
        this.cancelled.set(false);
        this.confirmation.set(c);
      },
      error: err => {
        this.submitting.set(false);
        this.error.set(apiErrorMessage(err, 'We could not book that time. Please try again.'));
        if (err?.status === 409) {
          this.selectedSlot.set(null);
          this.loadAvailability();
        }
      }
    });
  }

  cancelBooking(c: DemoBookingConfirmation): void {
    if (!confirm('Cancel this demo booking?')) return;
    this.submitting.set(true);
    this.api.cancelDemoBooking(c.reference, c.cancelToken).subscribe({
      next: () => {
        this.submitting.set(false);
        this.cancelled.set(true);
      },
      error: err => {
        this.submitting.set(false);
        this.error.set(apiErrorMessage(err, 'Could not cancel the booking.'));
      }
    });
  }

  startOver(): void {
    this.confirmation.set(null);
    this.cancelled.set(false);
    this.selectedDay.set(null);
    this.selectedSlot.set(null);
    this.form = this.emptyForm();
    this.loadAvailability();
  }

  icsUrl(c: DemoBookingConfirmation): string {
    return this.api.demoIcsUrl(c.reference, c.cancelToken);
  }

  private loadAvailability(): void {
    this.loading.set(true);
    this.api.getDemoAvailability().subscribe({
      next: a => {
        this.enabled.set(a.isEnabled);
        this.slotMinutes.set(a.slotMinutes);
        this.slots.set(a.slots);
        const day = this.selectedDay();
        if (day && !this.slotsByDay().has(day)) {
          this.selectedDay.set(null);
        }
        if (!this.selectedDay() && a.slots.length) {
          const first = new Date(a.slots[0]);
          this.monthStart.set(this.firstOfMonth(first));
          this.selectedDay.set(localKey(first));
        }
        this.loading.set(false);
      },
      error: err => {
        this.loading.set(false);
        this.error.set(apiErrorMessage(err, 'Could not load available demo times.'));
      }
    });
  }

  private firstOfMonth(d: Date): Date {
    return new Date(d.getFullYear(), d.getMonth(), 1);
  }

  private emptyForm() {
    return { visitorName: '', visitorEmail: '', visitorPhone: '', businessName: '', businessType: '', branches: null as number | null, notes: '', website: '' };
  }
}
