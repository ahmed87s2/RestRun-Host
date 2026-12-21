import { APP_ID, NgModule, inject, provideAppInitializer } from '@angular/core';
import { BrowserModule } from '@angular/platform-browser';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { LucideAngularModule, Sun, Moon, Laptop, Plus, Settings, MoreHorizontal } from 'lucide-angular';
import { HTTP_INTERCEPTORS, provideHttpClient, withInterceptorsFromDi, withXhr } from '@angular/common/http';

import { AppComponent } from './app.component';
import { NavMenuComponent } from './nav-menu/nav-menu.component';
import { HomeComponent } from './home/home.component';
import { CounterComponent } from './counter/counter.component';
import { WeatherComponent } from './weather/weather.component';
import { TasksComponent } from './todo/todo.component';
import { ThemeToggleComponent } from './theme-toggle/theme-toggle.component';
import { API_BASE_URL } from './web-api-client';
import { AuthorizeInterceptor } from '../api-authorization/authorize.interceptor';
import { LoginComponent } from '../api-authorization/login/login.component';
import { AuthGuard } from '../api-authorization/auth.guard';
import { PermissionGuard } from '../api-authorization/permission.guard';
import { AuthService } from '../api-authorization/auth.service';

export function getApiBaseUrl(): string {
  const url = document.getElementsByTagName('base')[0].href;
  return url.endsWith('/') ? url.slice(0, -1) : url;
}

@NgModule({
    declarations: [
        AppComponent,
        NavMenuComponent,
        HomeComponent,
        CounterComponent,
        WeatherComponent,
        TasksComponent,
        ThemeToggleComponent,
        LoginComponent
    ],
    bootstrap: [AppComponent],
    imports: [
        BrowserModule,
        FormsModule,
        LucideAngularModule.pick({ Sun, Moon, Laptop, Plus, Settings, MoreHorizontal }),
        RouterModule.forRoot([
            { path: '', loadComponent: () => import('./pages/marketing-home/marketing-home.component').then(m => m.MarketingHomeComponent), pathMatch: 'full' },
            { path: 'pricing', loadComponent: () => import('./pages/pricing/pricing.component').then(m => m.PricingComponent) },
            { path: 'subscribe', loadComponent: () => import('./pages/subscribe/subscribe.component').then(m => m.SubscribeComponent) },
            { path: 'renew/:tenantKey', loadComponent: () => import('./pages/renew/renew.component').then(m => m.RenewComponent) },
            { path: 'manage/:tenantKey', loadComponent: () => import('./pages/manage-addons/manage-addons.component').then(m => m.ManageAddonsComponent) },
            { path: 'admin/subscriptions', loadComponent: () => import('./pages/admin-subscriptions/admin-subscriptions.component').then(m => m.AdminSubscriptionsComponent), canActivate: [PermissionGuard], data: { permissions: ['Subscriptions.View'] } },
            { path: 'admin/users', loadComponent: () => import('./pages/admin-users/admin-users.component').then(m => m.AdminUsersComponent), canActivate: [PermissionGuard], data: { permissions: ['Users.View', 'Roles.View'] } },
            { path: 'admin/plans', loadComponent: () => import('./pages/admin-settings/admin-settings.component').then(m => m.AdminSettingsComponent), canActivate: [PermissionGuard], data: { section: 'plans', permissions: ['Settings.View', 'Settings.Edit'] } },
            { path: 'admin/addons', loadComponent: () => import('./pages/admin-settings/admin-settings.component').then(m => m.AdminSettingsComponent), canActivate: [PermissionGuard], data: { section: 'addons', permissions: ['Settings.View', 'Settings.Edit'] } },
            { path: 'admin/payment-gateways', loadComponent: () => import('./pages/admin-settings/admin-settings.component').then(m => m.AdminSettingsComponent), canActivate: [PermissionGuard], data: { section: 'payments', permissions: ['Settings.View', 'Settings.PaymentGateways'] } },
            { path: 'admin/settings', loadComponent: () => import('./pages/admin-settings/admin-settings.component').then(m => m.AdminSettingsComponent), canActivate: [PermissionGuard], data: { section: 'security', permissions: ['Settings.View', 'Settings.PaymentGateways'] } },
            { path: 'book-demo', loadComponent: () => import('./pages/book-demo/book-demo.component').then(m => m.BookDemoComponent) },
            { path: 'staff/calendar', loadComponent: () => import('./pages/staff-calendar/staff-calendar.component').then(m => m.StaffCalendarComponent), canActivate: [PermissionGuard], data: { permissions: ['DemoCalendar.ManageOwn'] } },
            { path: 'admin/demo', loadComponent: () => import('./pages/admin-demo/admin-demo.component').then(m => m.AdminDemoComponent), canActivate: [PermissionGuard], data: { permissions: ['DemoBookings.View', 'DemoBookings.Manage'] } },
            { path: 'login', component: LoginComponent },
            { path: 'register', redirectTo: 'login', pathMatch: 'full' }
        ])
    ],
    providers: [
        { provide: APP_ID, useValue: 'ng-cli-universal' },
        { provide: HTTP_INTERCEPTORS, useClass: AuthorizeInterceptor, multi: true },
        { provide: API_BASE_URL, useFactory: getApiBaseUrl, deps: [] },
        provideAppInitializer(() => inject(AuthService).initialize()),
        provideHttpClient(withXhr(), withInterceptorsFromDi())
    ]
})
export class AppModule { }
