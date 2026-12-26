import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { inject, isDevMode, provideAppInitializer } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { provideServiceWorker } from '@angular/service-worker';
import { AppComponent } from './app/app.component';
import { routes } from './app/app.routes';
import { httpPolicyInterceptor } from './app/core/http/http-policy.interceptor';
import { ThemeService } from './app/core/services/theme.service';

bootstrapApplication(AppComponent, {
  providers: [
    provideHttpClient(withInterceptors([httpPolicyInterceptor])),
    // Route params and route data are bound to component inputs of the same name.
    provideRouter(routes, withComponentInputBinding()),
    provideAppInitializer(() => inject(ThemeService).applyStoredTheme()),
    // Offline reading: the built app and what was already read are kept. Not in `ng serve`.
    provideServiceWorker('ngsw-worker.js', { enabled: !isDevMode(), registrationStrategy: 'registerWhenStable:30000' }),
  ],
}).catch((err) => console.error(err));
