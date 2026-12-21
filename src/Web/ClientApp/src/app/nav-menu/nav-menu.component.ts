import { Component, ChangeDetectionStrategy, ElementRef, HostListener } from '@angular/core';
import { IsActiveMatchOptions, NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs/operators';
import { AuthService } from '../../api-authorization/auth.service';

interface NavItem {
  label: string;
  description: string;
  route: string;
  queryParams?: Record<string, string>;
  /** Shown when the user has any of these permissions. */
  permissions?: string[];
  /** Extra visibility rule evaluated in addition to permissions. */
  visible?: (nav: NavMenuComponent) => boolean;
}

interface NavGroup {
  id: string;
  label: string;
  items: NavItem[];
}

/** Signed-in navigation, grouped into dropdowns. Items (and empty groups) are hidden by permission. */
const NAV_GROUPS: NavGroup[] = [
  {
    id: 'demos',
    label: 'Demos',
    items: [
      {
        label: 'My Demo Calendar',
        description: 'Your hours, time off and assigned demos',
        route: '/staff/calendar',
        visible: nav => nav.isDemoHost
      },
      {
        label: 'Demo Team',
        description: 'Register and manage demo hosts',
        route: '/admin/demo',
        queryParams: { tab: 'team' },
        permissions: ['DemoBookings.View', 'DemoBookings.Manage']
      },
      {
        label: 'Demo Bookings',
        description: 'All booked demos across the team',
        route: '/admin/demo',
        queryParams: { tab: 'bookings' },
        permissions: ['DemoBookings.View', 'DemoBookings.Manage']
      },
      {
        label: 'Booking & Google Meet Settings',
        description: 'Slot rules and Google Calendar connection',
        route: '/admin/demo',
        queryParams: { tab: 'settings' },
        permissions: ['DemoBookings.View', 'DemoBookings.Manage']
      }
    ]
  },
  {
    id: 'manage',
    label: 'Manage',
    items: [
      {
        label: 'Subscriptions',
        description: 'Client subscriptions and licenses',
        route: '/admin/subscriptions',
        permissions: ['Subscriptions.View']
      },
      {
        label: 'Plans & Pricing',
        description: 'Subscription tiers, features and setup fees',
        route: '/admin/plans',
        permissions: ['Settings.View', 'Settings.Edit']
      },
      {
        label: 'Add-ons',
        description: 'Optional modules and their prices',
        route: '/admin/addons',
        permissions: ['Settings.View', 'Settings.Edit']
      },
      {
        label: 'Payment Gateways',
        description: 'Yoco and PayFast Test / Live modes',
        route: '/admin/payment-gateways',
        permissions: ['Settings.View', 'Settings.PaymentGateways']
      },
      {
        label: 'Users, Roles & Permissions',
        description: 'Accounts, roles and the permission matrix',
        route: '/admin/users',
        permissions: ['Users.View', 'Roles.View']
      },
      {
        label: 'Settings',
        description: 'Platform, licensing and security overview',
        route: '/admin/settings',
        permissions: ['Settings.View', 'Settings.PaymentGateways']
      }
    ]
  }
];

@Component({
  standalone: false,
  selector: 'app-nav-menu',
  templateUrl: './nav-menu.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrls: ['./nav-menu.component.scss']
})
export class NavMenuComponent {
  isAuthenticated$ = this.authService.isAuthenticated$;
  profile$ = this.authService.profile$;
  mobileOpen = false;
  openGroup: string | null = null;
  currentPath = '';

  readonly itemActiveOptions: IsActiveMatchOptions = {
    paths: 'exact',
    queryParams: 'subset',
    matrixParams: 'ignored',
    fragment: 'ignored'
  };

  constructor(public authService: AuthService, private router: Router, private host: ElementRef<HTMLElement>) {
    this.currentPath = this.pathOf(router.url);
    router.events.pipe(filter(e => e instanceof NavigationEnd)).subscribe(e => {
      this.currentPath = this.pathOf((e as NavigationEnd).urlAfterRedirects);
      this.openGroup = null;
    });
  }

  /** Demo hosts (by role or explicit permission) get a link to their own demo calendar; admins only if they are hosts too. */
  get isDemoHost(): boolean {
    const profile = this.authService.profileSnapshot;
    return (profile?.roles ?? []).includes('DemoHost')
      || (!this.authService.isAdmin && (profile?.permissions ?? []).includes('DemoCalendar.ManageOwn'));
  }

  visibleGroups(): NavGroup[] {
    return NAV_GROUPS
      .map(group => ({
        ...group,
        items: group.items.filter(item =>
          (!item.permissions || this.authService.hasAnyPermission(...item.permissions)) &&
          (!item.visible || item.visible(this)))
      }))
      .filter(group => group.items.length > 0);
  }

  isGroupActive(group: NavGroup): boolean {
    return group.items.some(item => item.route === this.currentPath);
  }

  toggleGroup(id: string, event: Event): void {
    event.stopPropagation();
    this.openGroup = this.openGroup === id ? null : id;
  }

  toggleMobile(): void {
    this.mobileOpen = !this.mobileOpen;
    this.openGroup = null;
  }

  closeMobile(): void {
    this.mobileOpen = false;
    this.openGroup = null;
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (this.openGroup && !(event.target as HTMLElement)?.closest?.('.rr-dropdown')) {
      this.openGroup = null;
    }
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (!this.openGroup) return;
    const trigger = this.host.nativeElement.querySelector<HTMLElement>(`#rr-trigger-${this.openGroup}`);
    this.openGroup = null;
    trigger?.focus();
  }

  logout(event: Event): void {
    event.preventDefault();
    this.closeMobile();
    this.authService.logout().subscribe({
      next: () => this.router.navigate(['/login'])
    });
  }

  private pathOf(url: string): string {
    return url.split(/[?#]/)[0] || '/';
  }
}
