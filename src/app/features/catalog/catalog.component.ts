import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CatalogTopic, CatalogSubtopicNode, CatalogTrack } from '../../core/models/catalog.models';
import { apiErrorMessage } from '../../core/services/api-error';
import { CatalogService } from '../../core/services/catalog.service';
import { ToastService } from '../../core/services/toast.service';
import { UsersService } from '../../core/services/users.service';
import { ShellComponent } from '../../shared/components/shell/shell.component';
import { ErrorBannerComponent } from '../../shared/ui/error-banner.component';
import { EmptyStateComponent } from '../../shared/ui/empty-state.component';

/** Browse the shared catalog (track, topic, subtopics) and add a topic, with its subtopics, to your own. */
@Component({
  selector: 'app-catalog',
  standalone: true,
  imports: [EmptyStateComponent, ErrorBannerComponent, ShellComponent, RouterLink, NgTemplateOutlet],
  template: `
    <app-shell>
      <section class="page-shell">
        <header class="page-header">
          <div>
            <h1>Catalog</h1>
            <p><a class="btn btn-small" routerLink="/start">Set up for a role</a></p>
            <p>
              Pick a track, preview its topics and subtopics, and add the ones you want to study to your topics. Starter questions and
              answers come with them.
            </p>
          </div>
        </header>

        @if (loadError()) {
          <app-error-banner [message]="loadError()" [retryable]="true" (retry)="loadTracks()" />
        }
        @if (loadingTracks()) {
          <p class="skeleton" role="status">Loading the catalog…</p>
        } @else if (!loadError() && tracks().length === 0) {
          <app-empty-state
            ><p>
              The catalog is empty.
              @if (isAdmin()) {
                Use the Admin page to import tracks, topics and subtopics.
              }
            </p></app-empty-state
          >
        } @else if (tracks().length) {
          <label class="field track-field"
            ><span>Track</span>
            <select [value]="selectedTrackId()" (change)="selectTrack($event)">
              @for (track of tracks(); track track.id) {
                <option [value]="track.id" [selected]="track.id === selectedTrackId()">
                  {{ track.name }} ({{ track.topicCount }} topics)
                </option>
              }
            </select>
          </label>

          @if (topicsError()) {
            <app-error-banner [message]="topicsError()" />
          }
          @if (loadingTopics()) {
            <p class="skeleton" role="status">Loading topics…</p>
          } @else {
            <ul class="topic-grid">
              @for (topic of topics(); track topic.id) {
                <li class="card topic-card" [class.previewing]="topic.id === previewId()">
                  <span class="topic-name"
                    ><span aria-hidden="true">{{ topic.icon || '📘' }}</span> {{ topic.name }}</span
                  >
                  <p class="topic-counts">{{ topic.subtopicCount }} subtopics · {{ topic.questionCount }} questions</p>
                  <div class="actions-row">
                    <button
                      type="button"
                      class="btn btn-small"
                      [attr.aria-expanded]="topic.id === previewId()"
                      [attr.aria-label]="(topic.id === previewId() ? 'Hide subtopics of ' : 'Preview subtopics of ') + topic.name"
                      (click)="togglePreview(topic)"
                    >
                      {{ topic.id === previewId() ? 'Hide subtopics' : 'Preview subtopics' }}
                    </button>
                    @if (topic.copiedTopicId) {
                      <a
                        class="btn btn-small btn-primary"
                        [routerLink]="['/topics', topic.copiedTopicId]"
                        [attr.aria-label]="'Open your ' + topic.name"
                        >Open</a
                      >
                      <button
                        type="button"
                        class="btn btn-small"
                        [attr.aria-label]="'Get new questions for ' + topic.name"
                        (click)="getNewQuestions(topic)"
                      >
                        Get new questions
                      </button>
                      <span class="added">✓ Added</span>
                    } @else {
                      <button
                        type="button"
                        class="btn btn-small btn-primary"
                        [disabled]="enrollingId() === topic.id"
                        [attr.aria-label]="(enrollingId() === topic.id ? 'Adding… ' : 'Add to my topics: ') + topic.name"
                        (click)="enroll(topic)"
                      >
                        {{ enrollingId() === topic.id ? 'Adding…' : 'Add to my topics' }}
                      </button>
                    }
                  </div>
                </li>
              } @empty {
                <li class="text-muted">This track has no topics yet.</li>
              }
            </ul>
          }

          @if (previewTopic(); as topic) {
            <section class="card preview" aria-labelledby="preview-heading">
              <h2 id="preview-heading">{{ topic.name }}: subtopics</h2>
              @if (loadingSubtopics()) {
                <p class="skeleton" role="status">Loading subtopics…</p>
              } @else if (subtopicsError()) {
                <app-error-banner [message]="subtopicsError()" />
              } @else {
                <ng-template #branch let-nodes>
                  <ul class="subtopic-list">
                    @for (node of nodes; track node.id) {
                      <li>
                        @if (node.children.length) {
                          <details>
                            <summary>
                              {{ node.name }} <span class="text-muted">({{ node.children.length }})</span>
                            </summary>
                            <ng-container *ngTemplateOutlet="branch; context: { $implicit: node.children }"></ng-container>
                          </details>
                        } @else {
                          <span class="leaf">{{ node.name }}</span>
                        }
                      </li>
                    }
                  </ul>
                </ng-template>
                @if (subtopics().length) {
                  <ng-container *ngTemplateOutlet="branch; context: { $implicit: subtopics() }"></ng-container>
                } @else {
                  <p class="text-muted">—</p>
                }
              }
            </section>
          }
        }
      </section>
    </app-shell>
  `,
  styles: [
    `
      .track-field {
        max-width: 420px;
      }
      .topic-grid {
        list-style: none;
        margin: 0 0 20px;
        padding: 0;
        display: grid;
        gap: 16px;
        grid-template-columns: repeat(auto-fill, minmax(250px, 1fr));
      }
      .topic-card {
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding: 18px;
      }
      .topic-card.previewing {
        border-color: var(--accent);
      }
      .topic-name {
        font-weight: 700;
      }
      .added {
        align-self: center;
        color: var(--muted);
        font-size: 0.75rem;
      }
      .topic-counts {
        margin: 0;
        color: var(--muted);
        font-size: 0.75rem;
      }
      .preview {
        padding: 18px;
      }
      .preview h2 {
        margin: 0 0 10px;
        font-size: 1rem;
      }
      .subtopic-list {
        list-style: none;
        margin: 0;
        padding-left: 18px;
        font-size: 0.84rem;
      }
      .subtopic-list li {
        margin: 4px 0;
      }
      .preview > .subtopic-list {
        padding-left: 0;
      }
      .subtopic-list summary {
        cursor: pointer;
      }
      .leaf::before {
        content: '• ';
        color: var(--muted);
      }
    `,
  ],
})
export class CatalogComponent {
  private readonly catalogService = inject(CatalogService);
  private readonly usersService = inject(UsersService);
  private readonly toastService = inject(ToastService);

  protected readonly tracks = signal<CatalogTrack[]>([]);
  protected readonly selectedTrackId = signal<number | null>(null);
  protected readonly topics = signal<CatalogTopic[]>([]);
  protected readonly previewId = signal<number | null>(null);
  protected readonly subtopics = signal<CatalogSubtopicNode[]>([]);
  protected readonly isAdmin = signal(false);
  protected readonly enrollingId = signal<number | null>(null);

  protected readonly loadingTracks = signal(true);
  protected readonly loadingTopics = signal(false);
  protected readonly loadingSubtopics = signal(false);
  protected readonly loadError = signal<string | null>(null);
  protected readonly topicsError = signal<string | null>(null);
  protected readonly subtopicsError = signal<string | null>(null);
  protected readonly previewTopic = computed(() => this.topics().find((topic) => topic.id === this.previewId()) ?? null);

  constructor() {
    this.loadTracks();
    // The admin panel is optional: if this fails the page simply stays read-only.
    this.usersService.getCurrentUser().subscribe({ next: (user) => this.isAdmin.set(user.admin), error: () => this.isAdmin.set(false) });
  }

  protected loadTracks(): void {
    this.loadingTracks.set(true);
    this.loadError.set(null);
    this.catalogService.listTracks().subscribe({
      next: (tracks) => {
        this.tracks.set(tracks);
        this.loadingTracks.set(false);
        const current = this.selectedTrackId();
        const keep = tracks.find((track) => track.id === current) ?? tracks[0];
        if (keep) {
          this.selectedTrackId.set(keep.id);
          this.loadTopics(keep.id);
        } else {
          this.selectedTrackId.set(null);
          this.topics.set([]);
        }
      },
      error: (error: unknown) => {
        this.loadingTracks.set(false);
        this.loadError.set(apiErrorMessage(error, 'Could not load the catalog.'));
      },
    });
  }

  protected selectTrack(event: Event): void {
    const trackId = Number((event.target as HTMLSelectElement).value);
    this.selectedTrackId.set(trackId);
    this.previewId.set(null);
    this.loadTopics(trackId);
  }

  protected togglePreview(topic: CatalogTopic): void {
    if (this.previewId() === topic.id) {
      this.previewId.set(null);
      return;
    }
    this.previewId.set(topic.id);
    this.subtopics.set([]);
    this.subtopicsError.set(null);
    this.loadingSubtopics.set(true);
    this.catalogService.listTopicSubtopics(topic.id).subscribe({
      next: (subtopics) => {
        if (this.previewId() === topic.id) {
          this.subtopics.set(subtopics);
          this.loadingSubtopics.set(false);
        }
      },
      error: (error: unknown) => {
        this.loadingSubtopics.set(false);
        this.subtopicsError.set(apiErrorMessage(error, 'Could not load the subtopics.'));
      },
    });
  }

  protected getNewQuestions(topic: CatalogTopic): void {
    this.catalogService.syncTopic(topic.id).subscribe({
      next: ({ added, skipped }) =>
        this.toastService.showSuccess(
          `${added} new questions added to “${topic.name}”${skipped ? `; ${skipped} have no matching subtopic` : ''}.`,
        ),
      error: (error: unknown) => this.toastService.showError(apiErrorMessage(error, 'Could not get new questions.')),
    });
  }

  protected enroll(topic: CatalogTopic): void {
    this.enrollingId.set(topic.id);
    this.catalogService.enrollInTopic(topic.id).subscribe({
      next: (added) => {
        this.enrollingId.set(null);
        this.toastService.showSuccess(`“${added.name}” added with ${added.subtopicCount} subtopics and ${added.itemCount} questions.`);
        this.topics.update((topics) => topics.map((each) => (each.id === topic.id ? { ...each, copiedTopicId: added.id } : each)));
      },
      error: (error: unknown) => {
        this.enrollingId.set(null);
        this.toastService.showError(apiErrorMessage(error, `Could not add “${topic.name}”.`));
      },
    });
  }

  private loadTopics(trackId: number): void {
    this.loadingTopics.set(true);
    this.topicsError.set(null);
    this.catalogService.listTrackTopics(trackId).subscribe({
      next: (topics) => {
        if (this.selectedTrackId() === trackId) {
          this.topics.set(topics);
          this.loadingTopics.set(false);
        }
      },
      error: (error: unknown) => {
        this.loadingTopics.set(false);
        this.topicsError.set(apiErrorMessage(error, 'Could not load the topics of this track.'));
      },
    });
  }
}
