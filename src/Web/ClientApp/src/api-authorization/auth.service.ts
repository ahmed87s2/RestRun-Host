import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, Observable, of } from 'rxjs';
import { tap, catchError, map, switchMap } from 'rxjs/operators';
import { LoginRequest, RegisterRequest, UsersClient } from '../app/web-api-client';

export interface UserProfile {
  id: string;
  userName: string;
  email: string;
  fullName: string;
  roles: string[];
  permissions: string[];
}

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private _isAuthenticated = new BehaviorSubject<boolean>(false);
  private _profile = new BehaviorSubject<UserProfile | null>(null);

  isAuthenticated$ = this._isAuthenticated.asObservable();
  profile$ = this._profile.asObservable();

  constructor(private usersClient: UsersClient, private http: HttpClient) {}

  get profileSnapshot(): UserProfile | null {
    return this._profile.value;
  }

  get isAdmin(): boolean {
    return this._profile.value?.roles?.some(r => r.toLowerCase() === 'administrator') ?? false;
  }

  hasPermission(permission: string): boolean {
    if (this.isAdmin) return true;
    return this._profile.value?.permissions?.includes(permission) ?? false;
  }

  hasAnyPermission(...permissions: string[]): boolean {
    if (this.isAdmin) return true;
    const set = this._profile.value?.permissions ?? [];
    return permissions.some(p => set.includes(p));
  }

  loadProfile(): Observable<UserProfile | null> {
    return this.http.get<UserProfile>('/api/Users/me').pipe(
      tap(profile => {
        this._profile.next(profile);
        this._isAuthenticated.next(true);
      }),
      catchError(() => {
        this._profile.next(null);
        this._isAuthenticated.next(false);
        return of(null);
      })
    );
  }

  initialize(): Observable<boolean> {
    return this.loadProfile().pipe(map(profile => !!profile));
  }

  login(email: string, password: string): Observable<void> {
    return this.usersClient.login(true, undefined, new LoginRequest({ email, password })).pipe(
      switchMap(() => this.loadProfile()),
      map(() => void 0)
    );
  }

  register(email: string, password: string): Observable<void> {
    return this.usersClient.register(new RegisterRequest({ email, password }));
  }

  logout(): Observable<void> {
    return this.usersClient.logout({}).pipe(
      tap(() => {
        this._isAuthenticated.next(false);
        this._profile.next(null);
      })
    );
  }
}
