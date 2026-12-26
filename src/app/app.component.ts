import { Component, inject, signal } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { StudyTimeService } from './core/services/study-time.service';

@Component({
  selector: 'app-root',
  standalone: true,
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
