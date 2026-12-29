import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Topic } from '../../core/models/topic.models';
import { apiErrorMessage } from '../../core/services/api-error';
import { TopicsService } from '../../core/services/topics.service';
import { ToastService } from '../../core/services/toast.service';
import { ProgressBarComponent } from '../../shared/components/progress-bar/progress-bar.component';
import { ShellComponent } from '../../shared/components/shell/shell.component';
import { ErrorBannerComponent } from '../../shared/ui/error-banner.component';
import { EmptyStateComponent } from '../../shared/ui/empty-state.component';

/** Topic cards with progress; a topic can be removed and added back. Admins edit and delete topics in the Catalog. */
@Component({
  selector: 'app-topics',
  standalone: true,
  imports: [EmptyStateComponent, ErrorBannerComponent, ShellComponent, RouterLink, ProgressBarComponent],
  template: `
    <app-shell>
      <section class="page-shell">
        <header class="page-header">
          <div>
            <h1>Topics</h1>
            <p>Courses and prep tracks. Open a topic to see its subtopics and track your progress.</p>
          </div>
          <div class="actions-row">
            <a class="btn" routerLink="/catalog">Browse catalog</a>
          </div>
        </header>

        @if (loadError()) {
          <app-error-banner [message]="loadError()" [retryable]="true" (retry)="loadTopics()" />
        }
        @if (loading()) {
          <p class="skeleton" role="status">Loading topics…</p>
        } @else if (!loadError() && topics().length === 0) {
          <app-empty-state>
            <p>No topics yet. Pick the ones you want to learn from the catalog.</p>
            <a class="btn btn-primary" routerLink="/catalog">Pick from the catalog</a>
          </app-empty-state>
        } @else {
          @for (group of roleGroups(); track group.role) {
            <section class="role-group" [attr.aria-label]="group.role">
              <h2>
                <span class="role-name">{{ group.role }}</span>
                <span class="role-count">{{ group.topics.length }} {{ group.topics.length === 1 ? 'topic' : 'topics' }}</span>
              </h2>
              <ul class="topic-grid">
                @for (topic of group.topics; track topic.id) {
                  <li class="card topic-card">
                    <a class="topic-link" [routerLink]="['/topics', topic.id]">
                      <span class="topic-icon" aria-hidden="true">{{ topic.icon || '📘' }}</span>
                      <span class="topic-name">{{ topic.name }}</span>
                    </a>
                    <button
                      type="button"
                      class="icon-btn delete-btn remove"
                      title="Remove from my topics"
                      [attr.aria-label]="'Remove ' + topic.name"
                      (click)="setRemoved(topic, true)"
                    >
                      ✕
                    </button>
                    @if (topic.description) {
                      <p class="topic-description">{{ topic.description }}</p>
                    }
                    <p class="topic-counts">
                      {{ topic.subtopicCount }} subtopics · {{ topic.itemCount }} items ·
                      {{ topic.itemCount && topic.percentDone === 100 ? '✓ Completed' : topic.percentDone + '% done' }}
                    </p>
                    <app-progress-bar [value]="topic.percentDone" [label]="topic.name + ' progress'"></app-progress-bar>
                  </li>
                }
              </ul>
            </section>
          }
          @if (removedTopics().length) {
            <h2 class="removed-heading">Removed</h2>
            <ul class="topic-grid removed">
              @for (topic of removedTopics(); track topic.id) {
                <li class="card topic-card">
                  <a class="topic-link" [routerLink]="['/topics', topic.id]"
                    ><span class="topic-name">{{ topic.name }}</span></a
                  >
                  <div class="actions-row">
                    <button
                      type="button"
                      class="btn btn-small btn-success"
                      [attr.aria-label]="'Add back ' + topic.name"
                      (click)="setRemoved(topic, false)"
                    >
                      ＋ Add back
                    </button>
                  </div>
                </li>
              }
            </ul>
          }
        }
      </section>
    </app-shell>
  `,
  styles: [
    `
      .topic-grid {
        list-style: none;
        margin: 0 0 24px;
        padding: 0;
        display: grid;
        gap: 12px;
        grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
      }
      .topic-card {
        position: relative;
        display: flex;
        flex-direction: column;
        gap: 6px;
        padding: 12px 14px;
        cursor: pointer;
      }
      .topic-card:hover {
        border-color: var(--accent);
      }
      /* The name link covers the card, so a click anywhere opens the topic; the buttons stay above it. */
      .topic-link::after {
        content: '';
        position: absolute;
        inset: 0;
        border-radius: inherit;
      }
      .topic-card .actions-row {
        position: relative;
        z-index: 1;
      }
      .topic-link {
        display: flex;
        align-items: center;
        gap: 10px;
        font-weight: 700;
        font-size: var(--text-lg);
      }
      .topic-link:hover .topic-name {
        color: var(--accent);
      }
      /* In the corner, above the link that covers the card. */
      .remove {
        position: absolute;
        top: var(--space-2);
        right: var(--space-2);
        z-index: 1;
      }
      .role-group .topic-link {
        padding-right: 28px;
      }
      .topic-icon {
        font-size: var(--text-xl);
      }
      .topic-description {
        margin: 0;
        color: var(--muted);
        font-size: var(--text-sm);
      }
      .topic-counts {
        margin: 0;
        color: var(--muted);
        font-size: var(--text-xs);
      }
      /* The whole card opens the topic; its buttons stay above the link. */
      .topic-card {
        position: relative;
      }
      .topic-link::after {
        content: '';
        position: absolute;
        inset: 0;
      }
      .actions-row {
        position: relative;
        z-index: 1;
      }
      .role-group {
        margin-bottom: 18px;
        padding: 12px 14px 0;
        border: 1px solid var(--border);
        border-left: 4px solid var(--primary);
        border-radius: 12px;
        background: color-mix(in srgb, var(--primary) 6%, transparent);
      }
      .role-group h2 {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 10px;
        margin: 0 0 12px;
      }
      .role-group .topic-grid {
        margin-bottom: 14px;
      }
      .role-count {
        color: var(--muted);
        font-size: var(--text-xs);
        font-weight: 500;
      }
      .removed-heading {
        font-size: var(--text-md);
        color: var(--muted);
      }
      .removed .topic-card {
        opacity: 0.7;
      }
    `,
  ],
})
export class TopicsComponent {
  private readonly topicsService = inject(TopicsService);
  private readonly toastService = inject(ToastService);

  protected readonly topics = signal<Topic[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly activeTopics = computed(() => this.topics().filter((topic) => !topic.archived));
  /** The topics under the role they were added from, in the order the roles first appear. */
  protected readonly roleGroups = computed(() => {
    const groups = new Map<string, Topic[]>();
    for (const topic of this.activeTopics()) {
      const role = topic.role || 'Your own topics';
      groups.set(role, [...(groups.get(role) ?? []), topic]);
    }
    return [...groups].map(([role, topics]) => ({ role, topics }));
  });
  protected readonly removedTopics = computed(() => this.topics().filter((topic) => topic.archived));

  constructor() {
    this.loadTopics();
  }

  protected loadTopics(): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.topicsService.listTopics().subscribe({
      next: (topics) => {
        this.topics.set(topics);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.loadError.set(apiErrorMessage(error, 'Could not load your topics.'));
      },
    });
  }

  protected setRemoved(topic: Topic, removed: boolean): void {
    this.topicsService.setRemoved(topic.id, removed).subscribe({
      next: (saved) => {
        this.topics.update((topics) => topics.map((each) => (each.id === saved.id ? saved : each)));
        this.toastService.showSuccess(removed ? `“${topic.name}” removed. Your progress is kept.` : `“${topic.name}” added back.`);
      },
      error: (error: unknown) => this.toastService.showError(apiErrorMessage(error, `Could not change “${topic.name}”.`)),
    });
  }
}
