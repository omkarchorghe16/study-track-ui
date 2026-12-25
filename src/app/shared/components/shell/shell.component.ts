import { Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { FocusTimerService } from '../../../core/services/focus-timer.service';
import { LayoutPreferencesService } from '../../../core/services/layout-preferences.service';
import { UsersService } from '../../../core/services/users.service';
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
  template: `
    <a class="skip-link" href="#main-content">Skip to content</a>
    <div class="layout" [class.minimised]="layout.navMinimised()">
      <aside class="sidebar">
        <a class="brand" routerLink="/dashboard" aria-label="StudyTrack dashboard"
          ><span class="brand-mark" aria-hidden="true">✓</span><span class="name">Study<b>Track</b></span></a
        >
        <button
          type="button"
          class="jump minimise"
          [attr.aria-expanded]="!layout.navMinimised()"
          [attr.aria-label]="layout.navMinimised() ? 'Maximise main menu' : 'Minimise main menu'"
          [title]="layout.navMinimised() ? 'Maximise menu' : 'Minimise menu'"
          (click)="layout.toggleNav()"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path [attr.d]="layout.navMinimised() ? 'M9 6l6 6-6 6' : 'M15 6l-6 6 6 6'" /></svg
          ><span>Minimise</span>
        </button>
        <button type="button" class="jump" aria-label="Search… ⌘K" (click)="palette.open()">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14zM20 20l-4-4" /></svg><span>Search…</span
          ><kbd>⌘K</kbd>
        </button>
        <app-notifications [admin]="isAdmin()" />
        <nav aria-label="Main navigation">
          @for (link of links(); track link.path) {
            <a
              [routerLink]="link.path"
              routerLinkActive="active"
              ariaCurrentWhenActive="page"
              [attr.aria-label]="link.label"
              [title]="link.label"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="link.icon" /></svg><span>{{ link.label }}</span>
            </a>
          }
        </nav>
        <div class="timer">
          <button
            type="button"
            class="btn btn-small"
            [attr.aria-label]="
              (timer.running() ? 'Pause' : 'Start') + (timer.onBreak() ? ' break timer ' : ' study timer ') + timer.label()
            "
            (click)="timer.toggle()"
          >
            {{ timer.running() ? '❚❚' : '▶' }} {{ timer.label() }}
          </button>
          <button type="button" class="btn btn-small" aria-label="Reset timer" (click)="timer.reset()">↺</button>
          <small>{{ timer.onBreak() ? 'Break' : 'Focus' }}</small>
        </div>
      </aside>
      <main id="main-content" class="main-panel" tabindex="-1"><ng-content></ng-content></main>
    </div>
    <app-command-palette #palette></app-command-palette>
    <app-toast-host></app-toast-host>
  `,
  styles: [
    `
      :host {
        display: block;
        min-height: 100vh;
        color: var(--text);
      }
      .layout {
        display: grid;
        grid-template-columns: 224px minmax(0, 1fr);
        min-height: 100vh;
      }
      .sidebar {
        position: sticky;
        top: 0;
        height: 100vh;
        overflow: auto;
        display: flex;
        flex-direction: column;
        gap: 22px;
        padding: 18px 12px;
        background: var(--panel);
        border-right: 1px solid var(--border);
        z-index: 5;
      }
      .brand {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 0 10px;
        font-weight: 700;
        font-size: var(--text-lg);
        letter-spacing: -0.02em;
      }
      .brand b {
        color: var(--primary);
      }
      .brand-mark {
        display: grid;
        place-items: center;
        width: 28px;
        height: 28px;
        border-radius: 10px;
        background: var(--primary-solid);
        color: #fff;
      }
      nav {
        display: flex;
        flex-direction: column;
        gap: 4px;
      }
      .jump {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 8px 12px;
        border: 1px solid var(--border);
        border-radius: 10px;
        background: var(--sunken);
        color: var(--muted);
        font-size: var(--text-sm);
      }
      kbd {
        margin-left: auto;
        font: inherit;
        font-size: var(--text-xs);
      }
      .timer {
        margin-top: auto;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 6px;
        font-variant-numeric: tabular-nums;
      }
      .timer small {
        width: 100%;
        color: var(--muted);
        font-size: var(--text-xs);
        padding-left: 4px;
      }
      :host(.focus) .layout {
        display: block;
      }
      :host(.focus) .sidebar {
        display: none;
      }
      nav a {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 9px 12px;
        border-radius: 10px;
        color: var(--muted);
        font-size: var(--text-md);
        font-weight: 500;
        white-space: nowrap;
      }
      nav a:hover {
        color: var(--text);
        background: var(--overlay-1);
      }
      nav a.active {
        color: var(--text);
        font-weight: 600;
        background: color-mix(in srgb, var(--primary) 18%, transparent);
      }
      nav a.active svg {
        stroke: var(--primary);
      }
      svg {
        flex: none;
        width: 18px;
        height: 18px;
        fill: none;
        stroke: currentColor;
        stroke-width: 1.8;
        stroke-linecap: round;
        stroke-linejoin: round;
      }
      .main-panel {
        min-width: 0;
        padding: 28px clamp(18px, 3.5vw, 56px);
        outline: none;
      }
      .layout.minimised {
        grid-template-columns: 64px minmax(0, 1fr);
      }
      .minimised .sidebar {
        padding: 14px 8px;
      }
      .minimised .brand,
      .minimised nav a,
      .minimised .jump {
        justify-content: center;
        padding-inline: 0;
      }
      .minimised .name,
      .minimised nav span,
      .minimised .jump span,
      .minimised kbd,
      .minimised .timer {
        display: none;
      }
      @media (max-width: 900px) {
        /* Narrow screens are always compact. */
        .minimise {
          display: none;
        }
        .layout {
          grid-template-columns: 64px minmax(0, 1fr);
        }
        .sidebar {
          padding: 14px 8px;
        }
        .brand {
          justify-content: center;
          padding: 0;
        }
        .name,
        nav span,
        .jump span,
        kbd,
        .timer {
          display: none;
        }
        nav a,
        .jump {
          justify-content: center;
        }
      }
      @media (max-width: 620px) {
        .layout.minimised,
        .layout {
          display: block;
        }
        .sidebar {
          height: auto;
          flex-direction: row;
          align-items: center;
          gap: 8px;
          padding: 8px 10px;
          border-right: 0;
          border-bottom: 1px solid var(--border);
        }
        nav {
          flex-direction: row;
          overflow: auto;
        }
        .main-panel {
          padding: 18px;
        }
      }
    `,
  ],
})
export class ShellComponent {
  /** Focus mode: the page without the sidebar. */
  readonly focus = input(false);
  protected readonly timer = inject(FocusTimerService);
  protected readonly layout = inject(LayoutPreferencesService);
  protected readonly isAdmin = signal(false);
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
    inject(UsersService)
      .getCurrentUser()
      .subscribe({ next: (user) => this.isAdmin.set(user.admin), error: () => this.isAdmin.set(false) });
  }
}
