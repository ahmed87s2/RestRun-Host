import { Injectable } from '@angular/core';
import { HttpInterceptor, HttpRequest, HttpHandler, HttpEvent, HttpErrorResponse } from '@angular/common/http';
import { Observable, throwError } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { Router } from '@angular/router';

@Injectable({
  providedIn: 'root'
})
export class AuthorizeInterceptor implements HttpInterceptor {
  constructor(private router: Router) {}

  intercept(req: HttpRequest<any>, next: HttpHandler): Observable<HttpEvent<any>> {
    const authReq = req.clone({ withCredentials: true });
    return next.handle(authReq).pipe(
      catchError(error => {
        const url = error instanceof HttpErrorResponse ? (error.url ?? '') : '';
        const isPassiveAuthCheck = url.includes('/api/Users/me') || url.includes('/manage/info');
        const isProtectedRoute = window.location.pathname.startsWith('/admin');

        if (error instanceof HttpErrorResponse
          && error.status === 401
          && !isPassiveAuthCheck
          && isProtectedRoute
          && !this.router.url.startsWith('/login')) {
          this.router.navigate(['/login'], { queryParams: { returnUrl: window.location.pathname } });
        }
        return throwError(() => error);
      })
    );
  }
}