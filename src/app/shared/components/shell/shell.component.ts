import { Component, computed, inject, input } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { AdminAccessService } from '../../../core/services/admin-access.service';
import { FocusTimerService } from '../../../core/services/focus-timer.service';
import { LayoutPreferencesService } from '../../../core/services/layout-preferences.service';
import { ThemeService } from '../../../core/services/theme.service';
import { CommandPaletteComponent } from '../command-palette/command-palette.component';
import { NotificationsComponent } from '../notifications/notifications.component';
import { ToastHostComponent } from '../toast-host/toast-host.component';

interface NavLink {
  path: string;
  label: string;
  icon: string;
}

/** Page frame for every product page: the main navigation in a sidebar (a scrolling top bar on phones). */
@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, ToastHostComponent, CommandPaletteComponent, NotificationsComponent],
  host: { '[class.focus]': 'focus()' },
  templateUrl: './shell.component.html',
  styleUrl: './shell.component.scss',
})
export class ShellComponent {
  /** Focus mode: the page without the sidebar. */
  readonly focus = input(false);
  protected readonly timer = inject(FocusTimerService);
  protected readonly layout = inject(LayoutPreferencesService);
  protected readonly theme = inject(ThemeService);
  private readonly access = inject(AdminAccessService);
  protected readonly isAdmin = this.access.isAdmin;
  protected readonly sunIcon =
    'M12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6L19 19M5 19l1.4-1.4M17.6 6.4L19 5';
  protected readonly moonIcon = 'M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z';
  private readonly allLinks: readonly NavLink[] = [
    { path: '/dashboard', label: 'Dashboard', icon: 'M3 3h8v10H3zM13 3h8v6h-8zM13 11h8v10h-8zM3 15h8v6H3z' },
    { path: '/catalog', label: 'Catalog', icon: 'M4 19V5a2 2 0 0 1 2-2h13v18H6a2 2 0 0 1-2-2zm0 0a2 2 0 0 1 2-2h13' },
    { path: '/topics', label: 'Topics', icon: 'M12 3l9 5-9 5-9-5zM3 13l9 5 9-5' },
    { path: '/practice', label: 'Practice', icon: 'M12 8v5l3 2M9 2h6M12 5a8 8 0 1 1 0 16 8 8 0 0 1 0-16z' },
    { path: '/saved', label: 'Saved', icon: 'M6 3h12v18l-6-4-6 4z' },
    { path: '/notes', label: 'Notes', icon: 'M6 3h9l4 4v14H6zM15 3v4h4M9 12h7M9 16h7' },
    { path: '/documents', label: 'Documents', icon: 'M3 6a2 2 0 0 1 2-2h4l2 3h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z' },
    { path: '/import', label: 'Import', icon: 'M12 15V4m0 0L8 8m4-4l4 4M4 15v5h16v-5' },
    { path: '/settings', label: 'Settings', icon: 'M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0M16 4v4M10 10v4M18 16v4' },
  ];
  protected readonly links = computed(() =>
    this.isAdmin()
      ? [...this.allLinks, { path: '/admin', label: 'Admin', icon: 'M12 3l8 3v6c0 5-3.500 8-8 9-4.5-1-8-4-8-9V6z' }]
      : this.allLinks,
  );

  constructor() {
    // Asks again on the next page when an earlier request failed.
    this.access.check().subscribe();
  }
}
