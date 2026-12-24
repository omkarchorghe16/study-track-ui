import { Component, inject } from '@angular/core';
import { RoleProgressService } from '../../../core/services/role-progress.service';

/** A panel that can be minimized, showing the topics being written for new roles. */
@Component({
  selector: 'app-role-progress',
  template: `
    @if (progress.roles().length) {
      @if (progress.minimized()) {
        <button type="button" class="btn btn-primary pill" (click)="progress.minimized.set(false)">
          Role topics {{ progress.done() }}/{{ progress.roles().length }} · Show
        </button>
      } @else {
        <section class="card panel" aria-labelledby="role-progress-title">
          <header>
            <h2 id="role-progress-title">Role topics: {{ progress.done() }} of {{ progress.roles().length }} done</h2>
            <button type="button" class="icon-btn" aria-label="Minimize" (click)="progress.minimized.set(true)">—</button>
            @if (!progress.writing()) {
              <button type="button" class="icon-btn" aria-label="Close" (click)="progress.dismiss()">✕</button>
            }
          </header>
          <progress [max]="progress.roles().length" [value]="progress.done()" aria-labelledby="role-progress-title"></progress>
          @if (progress.writing()) {
            <p class="text-muted">The roles are saved. Their topics are written in the background, so you can keep working.</p>
          }
          @if (progress.error()) {
            <p role="alert">{{ progress.error() }}</p>
          }
          <ul>
            @for (role of progress.roles(); track role.id) {
              <li>
                <span>{{ role.name }}</span>
                @switch (role.state) {
                  @case ('done') {
                    <span>✓ Done</span>
                  }
                  @case ('writing') {
                    <span class="text-muted">Waiting for topics…</span>
                  }
                  @default {
                    <button type="button" class="btn btn-small" [attr.aria-label]="'Retry ' + role.name" (click)="progress.retry(role.id)">
                      Retry
                    </button>
                    <small>{{ role.state === 'failed' ? role.message : 'Not being written now.' }}</small>
                  }
                }
              </li>
            }
          </ul>
        </section>
      }
    }
  `,
  styles: `
    :host {
      position: fixed;
      top: 16px;
      right: 16px;
      z-index: 19;
    }
    .panel {
      width: min(380px, calc(100vw - 32px));
      padding: 12px 16px;
      box-shadow: var(--shadow);
    }
    header {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    h2 {
      flex: 1;
      margin: 0;
      font-size: 0.9rem;
    }
    progress {
      width: 100%;
    }
    ul {
      max-height: 40vh;
      overflow: auto;
      margin: 0;
      padding: 0;
      list-style: none;
      font-size: 0.82rem;
    }
    li {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: 4px 8px;
      padding: 4px 0;
    }
    small {
      flex-basis: 100%;
      color: var(--negative-text);
    }
  `,
})
export class RoleProgressComponent {
  protected readonly progress = inject(RoleProgressService);
}
