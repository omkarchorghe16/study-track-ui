import { Component, ElementRef, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TopicProgress } from '../../../core/models/stats.models';
import { StatsService } from '../../../core/services/stats.service';
import { WritingStatusService, subtopicsOf } from '../../../core/services/writing-status.service';
import { DialogComponent } from '../dialog/dialog.component';

const DUE_TOPICS = 5;

/**
 * The sidebar's notifications, a bell with a count that opens a panel: due flashcards for everyone and, for an admin, the roles being written. Their window opens
 * from here and minimising it puts it back.
 */
@Component({
  selector: 'app-notifications',
  imports: [RouterLink, DialogComponent],
  host: { '(document:keydown.escape)': 'open.set(false)', '(document:click)': 'closeFromOutside($event)' },
  template: `
    <button type="button" class="icon-btn bell" title="Notifications" [attr.aria-expanded]="open()" (click)="toggle()">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4zM10 21h4" /></svg>
      <span class="sr-only">Notifications</span>
      @if (count()) {
        <span class="count">{{ count() }}</span>
      }
    </button>
    @if (open()) {
      <section class="card menu" aria-labelledby="notifications-heading">
        <header>
          <h2 id="notifications-heading">Notifications</h2>
          <button type="button" class="icon-btn" aria-label="Close notifications" title="Close" (click)="open.set(false)">✕</button>
        </header>
        @if (count()) {
          <ul>
            @if (admin() && status.noteworthy().length) {
              <li>
                <button type="button" class="menu-row" (click)="showRoles()">
                  <span class="mark" aria-hidden="true">✍️</span>
                  <span class="words">
                    <strong>Roles and topics</strong>
                    <span class="text-muted">{{ rolesSummary() }}</span>
                  </span>
                </button>
              </li>
            }
            @for (topic of due(); track topic.id) {
              <li>
                <a class="menu-row" [routerLink]="['/study', topic.id]" (click)="open.set(false)">
                  <span class="mark" aria-hidden="true">{{ topic.icon || '📘' }}</span>
                  <span class="words">
                    <strong>{{ topic.name }}</strong>
                    <span class="text-muted">{{ topic.dueCount }} {{ topic.dueCount === 1 ? 'flashcard' : 'flashcards' }} due</span>
                  </span>
                </a>
              </li>
            }
          </ul>
        } @else {
          <p class="text-muted empty">Nothing new.</p>
        }
      </section>
    }
    <app-dialog [open]="roles()" [wide]="true" heading="Roles and topics" (closed)="roles.set(false)">
      @if (roles()) {
        <div class="roles">
          @for (role of status.noteworthy(); track role.trackId) {
            <section>
              <h3>{{ role.name }}</h3>
              <span class="text-muted">{{ saved(role) }}</span>
              <span role="status">Writing, or waiting its turn…</span>
              <button type="button" class="btn btn-small" [attr.aria-label]="'Stop ' + role.name" (click)="status.stop(role.trackId)">
                Stop
              </button>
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
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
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
  protected readonly rolesSummary = computed(() => `${this.status.writing()} being written`);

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

  protected closeFromOutside(event: Event): void {
    // By the path of the click, as what was clicked may already be gone from the page.
    if (!event.composedPath().includes(this.host.nativeElement)) {
      this.open.set(false);
    }
  }

  protected showRoles(): void {
    this.open.set(false);
    this.roles.set(true);
  }

  protected saved(role: Parameters<typeof subtopicsOf>[0]): string {
    const subtopics = subtopicsOf(role);
    return `${subtopics.filter((subtopic) => subtopic.questions).length} of ${subtopics.length} subtopics saved`;
  }

  // Notifications are extra: when they cannot be read, the page works without them.
  private loadDue(): void {
    this.statsService.getOverview().subscribe({ next: (stats) => this.topics.set(stats.topics ?? []), error: () => this.topics.set([]) });
  }
}
