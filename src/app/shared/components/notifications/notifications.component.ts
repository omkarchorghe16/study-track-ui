import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TopicProgress } from '../../../core/models/stats.models';
import { StatsService } from '../../../core/services/stats.service';
import { WritingStatusService, isWriting, subtopicsOf } from '../../../core/services/writing-status.service';
import { DialogComponent } from '../dialog/dialog.component';

const DUE_TOPICS = 5;

/**
 * The sidebar's notifications: due flashcards for everyone and, for an admin, the roles being written. Their window opens
 * from here and minimising it puts it back.
 */
@Component({
  selector: 'app-notifications',
  imports: [RouterLink, DialogComponent],
  host: { '(document:keydown.escape)': 'open.set(false)' },
  template: `
    <button type="button" class="bell" [attr.aria-expanded]="open()" title="Notifications" (click)="toggle()">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4zM10 21h4" /></svg>
      <span class="label">Notifications</span>
      @if (count()) {
        <span class="count">{{ count() }}</span>
      }
    </button>
    @if (open()) {
      <ul class="card menu">
        @if (admin() && status.noteworthy().length) {
          <li>
            <button type="button" class="menu-row" (click)="showRoles()">
              <strong>Roles and topics</strong>
              <span class="text-muted">{{ rolesSummary() }}</span>
            </button>
          </li>
        }
        @for (topic of due(); track topic.id) {
          <li>
            <a [routerLink]="['/study', topic.id]" (click)="open.set(false)">
              <strong>{{ topic.name }}</strong>
              <span class="text-muted">{{ topic.dueCount }} flashcards due</span>
            </a>
          </li>
        }
        @if (!count()) {
          <li class="text-muted empty">Nothing new.</li>
        }
      </ul>
    }
    <app-dialog [open]="roles()" [wide]="true" heading="Roles and topics" (closed)="roles.set(false)">
      @if (roles()) {
        <div class="roles">
          @for (role of status.noteworthy(); track role.trackId) {
            <section>
              <h3>{{ role.name }}</h3>
              <span class="text-muted">{{ saved(role) }}</span>
              @if (running(role)) {
                <span role="status">Writing, or waiting its turn…</span>
                <button
                  type="button"
                  class="btn btn-small btn-danger"
                  [attr.aria-label]="'Stop ' + role.name"
                  (click)="status.stop(role.trackId)"
                >
                  Stop
                </button>
              } @else {
                <span class="stopped">Stopped: {{ role.message }}</span>
                <button
                  type="button"
                  class="btn btn-small"
                  [attr.aria-label]="'Write pending for ' + role.name"
                  (click)="status.start(role.trackId)"
                >
                  Write pending
                </button>
              }
            </section>
          } @empty {
            <p class="text-muted">Nothing is being written.</p>
          }
        </div>
        <button type="button" class="btn" (click)="roles.set(false)">Minimise</button>
      }
    </app-dialog>
  `,
  styleUrl: './notifications.component.scss',
})
export class NotificationsComponent {
  private readonly statsService = inject(StatsService);
  protected readonly status = inject(WritingStatusService);

  readonly admin = input(false);

  protected readonly open = signal(false);
  protected readonly roles = signal(false);
  private readonly topics = signal<TopicProgress[]>([]);
  protected readonly due = computed(() =>
    this.topics()
      .filter((topic) => !topic.archived && topic.dueCount > 0)
      .slice(0, DUE_TOPICS),
  );
  protected readonly count = computed(() => this.due().length + (this.admin() && this.status.noteworthy().length ? 1 : 0));
  protected readonly rolesSummary = computed(() => {
    const writing = this.status.writing();
    const stopped = this.status.noteworthy().length - writing;
    return [writing ? `${writing} being written` : '', stopped ? `${stopped} stopped` : ''].filter(Boolean).join(', ');
  });

  constructor() {
    this.loadDue();
    effect(() => {
      if (this.admin()) {
        untracked(() => this.status.refresh());
      }
    });
  }

  protected toggle(): void {
    this.open.update((open) => !open);
    if (this.open()) {
      this.loadDue();
      if (this.admin()) {
        this.status.refresh();
      }
    }
  }

  protected showRoles(): void {
    this.open.set(false);
    this.roles.set(true);
  }

  protected running = isWriting;

  protected saved(role: Parameters<typeof subtopicsOf>[0]): string {
    const subtopics = subtopicsOf(role);
    return `${subtopics.filter((subtopic) => subtopic.questions).length} of ${subtopics.length} subtopics saved`;
  }

  // Notifications are extra: when they cannot be read, the page works without them.
  private loadDue(): void {
    this.statsService.getOverview().subscribe({ next: (stats) => this.topics.set(stats.topics ?? []), error: () => this.topics.set([]) });
  }
}
