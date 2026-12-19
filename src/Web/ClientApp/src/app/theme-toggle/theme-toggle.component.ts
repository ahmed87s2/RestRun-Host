import { Component, computed, ChangeDetectionStrategy } from '@angular/core';
import { ThemeService } from '../theme.service';

@Component({
  standalone: false,
  selector: 'app-theme-toggle',
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './theme-toggle.component.html'
})
export class ThemeToggleComponent {
  constructor(public themeService: ThemeService) {}

  icon = computed(() => (this.themeService.theme() === 'dark' ? 'sun' : 'moon'));

  label = computed(() =>
    this.themeService.theme() === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'
  );

  cycle(): void {
    this.themeService.toggle();
  }
}
