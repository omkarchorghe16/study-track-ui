import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { StudyTimeService } from './core/services/study-time.service';

@Component({
  selector: 'app-root',
  standalone: true,
  // Angular 22 defaults to OnPush; an OnPush root that is never marked dirty stops change detection
  // from reaching routed pages, so the root stays Eager (as in Folio Pro).
  // Project rule: the root stays Eager for pages that update plain fields in HTTP callbacks.
  // eslint-disable-next-line @angular-eslint/prefer-on-push-component-change-detection
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [RouterOutlet],
  host: { '(window:online)': 'offline.set(false)', '(window:offline)': 'offline.set(true)' },
  template: `
    @if (offline()) {
      <p class="offline" role="status">You are offline. You can read what you opened before; changes cannot be saved.</p>
    }
    <router-outlet></router-outlet>
  `,
  styles: `
    .offline {
      margin: 0;
      padding: 8px 16px;
      text-align: center;
      font-size: var(--text-sm);
      border-bottom: 1px solid var(--border);
    }
  `,
})
export class AppComponent {
  protected readonly offline = signal(!navigator.onLine);

  constructor() {
    // Starts counting study time, whichever page the app opens on.
    inject(StudyTimeService);
  }
}
