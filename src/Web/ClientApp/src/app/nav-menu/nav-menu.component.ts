import { Component, ChangeDetectionStrategy } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../api-authorization/auth.service';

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

  constructor(public authService: AuthService, private router: Router) {}

  toggleMobile(): void {
    this.mobileOpen = !this.mobileOpen;
  }

  closeMobile(): void {
    this.mobileOpen = false;
  }

  logout(event: Event): void {
    event.preventDefault();
    this.mobileOpen = false;
    this.authService.logout().subscribe({
      next: () => this.router.navigate(['/login'])
    });
  }
}
