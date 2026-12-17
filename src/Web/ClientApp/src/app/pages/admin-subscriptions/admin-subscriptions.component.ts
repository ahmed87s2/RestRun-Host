import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { AdminSubscription, PlatformApiService, ProvisioningSnippet } from '../../platform-api.service';

@Component({
  standalone: true,
  imports: [CommonModule, RouterModule],
  selector: 'app-admin-subscriptions',
  template: `
    <div class="admin-wrap">
      <header class="head">
        <div>
          <h1>Client Subscriptions &amp; License Control Plane</h1>
          <p class="muted">Manage restaurant deals, inspect uploaded brand assets, suspend/extend plans, and copy signed POS config.</p>
        </div>
        <a routerLink="/subscribe" role="button">+ New Client Subscription</a>
      </header>

      @if (loading()) {
        <p aria-busy="true">Loading client subscriptions...</p>
      } @else if (error()) {
        <article><p class="error">{{ error() }}</p></article>
      } @else {
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Restaurant</th>
                <th>Plan &amp; Cycle</th>
                <th>Expiry</th>
                <th>Amount</th>
                <th>Add-ons</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              @for (s of subscriptions(); track s.id) {
                <tr>
                  <td>
                    <strong>{{ s.restaurantName }}</strong><br />
                    <small class="muted"><code>{{ s.tenantKey }}</code> · {{ s.domain || 'No domain' }}</small>
                  </td>
                  <td>{{ s.planName }}<br /><small class="muted">{{ s.billingCycle }} · {{ s.maxBranches }} br</small></td>
                  <td>{{ s.endDateUtc | date:'mediumDate' }}</td>
                  <td>{{ s.currency }} {{ s.agreedAmount | number:'1.2-2' }}</td>
                  <td><small>{{ s.activeAddonKeys.length }} add-on(s)</small></td>
                  <td><span class="status" [class.active]="s.status === 'Active'">{{ s.status }}</span></td>
                  <td class="actions">
                    <button type="button" class="outline" (click)="openProvisioning(s.id)">POS Config</button>
                    <a [routerLink]="['/renew', s.tenantKey]" role="button" class="secondary outline">Renew</a>
                    <a [routerLink]="['/manage', s.tenantKey]" role="button" class="secondary outline">Add-ons</a>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }

      @if (snippet()) {
        <article class="snippet-box">
          <header class="head">
            <h3>POS Provisioning Config — <code>{{ snippet()!.tenantKey }}</code></h3>
            <div class="actions">
              <button type="button" (click)="copySnippet()">{{ copied() ? 'Copied!' : 'Copy JSON' }}</button>
              <button type="button" class="secondary outline" (click)="snippet.set(null)">Close</button>
            </div>
          </header>
          <p class="muted">Paste this into the client's <code>appsettings.Production.json</code> on their RestRun POS deployment:</p>
          <pre><code>{{ snippet()!.appSettingsJson }}</code></pre>
        </article>
      }
    </div>
  `,
  styles: [`
    .admin-wrap { max-width: 1180px; margin: 2rem auto; padding: 0 1rem 4rem; }
    .head { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 1rem; margin-bottom: 1.5rem; }
    .muted { color: var(--pico-muted-color); }
    .table-wrap { overflow-x: auto; }
    .actions { display: flex; gap: 0.4rem; flex-wrap: wrap; }
    .actions button, .actions a { padding: 0.3rem 0.65rem; font-size: 0.85rem; margin: 0; }
    .status { font-weight: 700; font-size: 0.85rem; }
    .status.active { color: #16a34a; }
    .snippet-box pre { max-height: 360px; overflow: auto; font-size: 0.82rem; }
    .error { color: #dc2626; font-weight: 600; }
  `]
})
export class AdminSubscriptionsComponent implements OnInit {
  readonly loading = signal(true);
  readonly subscriptions = signal<AdminSubscription[]>([]);
  readonly snippet = signal<ProvisioningSnippet | null>(null);
  readonly copied = signal(false);
  readonly error = signal<string | null>(null);

  constructor(private api: PlatformApiService) {}

  ngOnInit(): void {
    this.api.getAdminSubscriptions().subscribe({
      next: list => {
        this.subscriptions.set(list);
        this.loading.set(false);
      },
      error: () => {
        this.error.set('Administrator access required. Please log in with an Administrator account.');
        this.loading.set(false);
      }
    });
  }

  openProvisioning(id: number): void {
    this.copied.set(false);
    this.api.getProvisioningSnippet(id).subscribe({
      next: s => this.snippet.set(s)
    });
  }

  copySnippet(): void {
    const json = this.snippet()?.appSettingsJson;
    if (!json) return;
    navigator.clipboard?.writeText(json);
    this.copied.set(true);
  }
}
