import { Component, ChangeDetectorRef, ChangeDetectionStrategy } from '@angular/core';
import { Router, ActivatedRoute } from '@angular/router';
import { AuthService } from '../auth.service';
import { firstValueFrom } from 'rxjs';

@Component({
  standalone: false,
  selector: 'app-login',
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './login.component.html',
  styleUrls: ['./login.component.scss']
})
export class LoginComponent {
  email = '';
  password = '';
  showPassword = false;
  submitting = false;
  invalid = false;

  constructor(
    private authService: AuthService,
    private router: Router,
    private route: ActivatedRoute,
    private cdr: ChangeDetectorRef
  ) {}

  togglePassword(): void {
    this.showPassword = !this.showPassword;
  }

  async login(): Promise<void> {
    if (this.submitting) return;
    this.invalid = false;
    this.submitting = true;
    this.cdr.detectChanges();

    try {
      await firstValueFrom(this.authService.login(this.email.trim(), this.password));
      const returnUrl = this.route.snapshot.queryParams['returnUrl'] || '/admin/subscriptions';
      await this.router.navigateByUrl(returnUrl);
    } catch {
      this.invalid = true;
    } finally {
      this.submitting = false;
      this.cdr.detectChanges();
    }
  }
}
