import { Injectable, signal } from '@angular/core';

export type Theme = 'light' | 'dark';

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly STORAGE_KEY = 'picoColorScheme';

  theme = signal<Theme>('light');

  constructor() {
    const stored = localStorage.getItem(this.STORAGE_KEY);
    const initial: Theme = stored === 'dark' ? 'dark' : 'light';
    this.theme.set(initial);
    if (stored !== initial) {
      localStorage.setItem(this.STORAGE_KEY, initial);
    }
    this.applyTheme(initial);
  }

  setTheme(value: Theme): void {
    this.theme.set(value);
    localStorage.setItem(this.STORAGE_KEY, value);
    this.applyTheme(value);
  }

  toggle(): void {
    this.setTheme(this.theme() === 'dark' ? 'light' : 'dark');
  }

  private applyTheme(theme: Theme): void {
    document.documentElement.setAttribute('data-theme', theme);
  }
}
