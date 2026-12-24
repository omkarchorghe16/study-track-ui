import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CatalogTopic, CatalogTrack } from '../../core/models/catalog.models';
import { apiErrorMessage } from '../../core/services/api-error';
import { CatalogService } from '../../core/services/catalog.service';
import { ToastService } from '../../core/services/toast.service';
import { UsersService } from '../../core/services/users.service';
import { ShellComponent } from '../../shared/components/shell/shell.component';
import { AddTopicDialogComponent } from './add-topic-dialog.component';
import { TopicsService } from '../../core/services/topics.service';
import { ErrorBannerComponent } from '../../shared/ui/error-banner.component';
import { EmptyStateComponent } from '../../shared/ui/empty-state.component';

/** Browse the shared catalog (track, topic) and add a topic, with its subtopics, to your own. */
@Component({
  selector: 'app-catalog',
  standalone: true,
  imports: [AddTopicDialogComponent, EmptyStateComponent, ErrorBannerComponent, ShellComponent, RouterLink],
  template: `
    <app-shell>
      <section class="page-shell">
        <header class="page-header">
          <div>
            <h1>Catalog</h1>
            <p><a class="btn btn-small" routerLink="/start">Set up for a role</a></p>
            <p>Pick a role and press + on a topic to add it to your topics, or − to remove it. Removing keeps your progress.</p>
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
                Use the Admin page to add roles, topics and subtopics.
              }
            </p></app-empty-state
          >
        } @else if (tracks().length) {
          <div class="role-row">
            <label class="field track-field"
              ><span>Role</span>
              <select [value]="selectedTrackId()" (change)="selectTrack($event)">
                @for (track of tracks(); track track.id) {
                  <option [value]="track.id" [selected]="track.id === selectedTrackId()">
                    {{ preferred().includes(track.id) ? '★ ' : '' }}{{ track.name }} ({{ track.topicCount }} topics)
                  </option>
                }
              </select>
            </label>
            @if (isAdmin()) {
              <button type="button" class="btn" (click)="addingTopic.set(true)">Add topic</button>
            }
          </div>

          @if (topicsError()) {
            <app-error-banner [message]="topicsError()" />
          }
          @if (loadingTopics()) {
            <p class="skeleton" role="status">Loading topics…</p>
          } @else {
            <ul class="topic-grid">
              @for (topic of topics(); track topic.id) {
                <li class="card topic-card">
                  <div class="topic-head">
                    <span class="topic-name"
                      ><span aria-hidden="true">{{ topic.icon || '📘' }}</span> {{ topic.name }}</span
                    >
                    @if (!topic.copiedTopicId) {
                      <button
                        type="button"
                        class="btn btn-small btn-primary add"
                        title="Add to my topics"
                        [disabled]="enrollingId() === topic.id"
                        [attr.aria-label]="(enrollingId() === topic.id ? 'Adding… ' : 'Add to my topics: ') + topic.name"
                        (click)="enroll(topic)"
                      >
                        {{ enrollingId() === topic.id ? '…' : '+' }}
                      </button>
                    } @else {
                      <button
                        type="button"
                        class="btn btn-small add"
                        title="Remove from my topics"
                        [disabled]="enrollingId() === topic.id"
                        [attr.aria-label]="'Remove from my topics: ' + topic.name"
                        (click)="remove(topic)"
                      >
                        −
                      </button>
                    }
                  </div>
                  <p class="topic-counts">{{ topic.subtopicCount }} subtopics · {{ topic.questionCount }} questions</p>
                  @if (topic.copiedTopicId) {
                    <div class="actions-row">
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
                    </div>
                  }
                </li>
              } @empty {
                <li class="text-muted">This role has no topics yet.</li>
              }
            </ul>
          }
        }
      </section>
      <app-add-topic-dialog
        [open]="addingTopic()"
        [roleId]="selectedTrackId()"
        [roleName]="roleName()"
        (added)="topicAdded($event)"
        (closed)="addingTopic.set(false)"
      />
    </app-shell>
  `,
  styles: [
    `
      .role-row {
        display: flex;
        flex-wrap: wrap;
        align-items: flex-end;
        gap: 12px;
      }
      .role-row .btn {
        margin-bottom: 14px;
      }
      .track-field {
        flex: 0 1 420px;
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
      .topic-head {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: 8px;
      }
      .add {
        min-width: 32px;
        justify-content: center;
        font-size: 1.1rem;
        line-height: 1;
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
    `,
  ],
})
export class CatalogComponent {
  private readonly catalogService = inject(CatalogService);
  private readonly usersService = inject(UsersService);
  private readonly toastService = inject(ToastService);
  private readonly topicsService = inject(TopicsService);

  protected readonly tracks = signal<CatalogTrack[]>([]);
  protected readonly preferred = signal<number[]>([]);
  protected readonly selectedTrackId = signal<number | null>(null);
  protected readonly topics = signal<CatalogTopic[]>([]);
  protected readonly isAdmin = signal(false);
  protected readonly enrollingId = signal<number | null>(null);
  protected readonly addingTopic = signal(false);
  protected readonly roleName = computed(() => this.tracks().find((track) => track.id === this.selectedTrackId())?.name ?? '');

  protected readonly loadingTracks = signal(true);
  protected readonly loadingTopics = signal(false);
  protected readonly loadError = signal<string | null>(null);
  protected readonly topicsError = signal<string | null>(null);

  constructor() {
    this.loadTracks();
    // The admin panel is optional: if this fails the page simply stays read-only.
    this.usersService.getCurrentUser().subscribe({ next: (user) => this.isAdmin.set(user.admin), error: () => this.isAdmin.set(false) });
  }

  protected loadTracks(): void {
    this.loadingTracks.set(true);
    this.loadError.set(null);
    this.catalogService.listTracksPreferredFirst().subscribe({
      next: ({ tracks, preferred }) => {
        this.preferred.set(preferred);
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
    this.loadTopics(trackId);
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

  protected remove(topic: CatalogTopic): void {
    const id = topic.copiedTopicId!;
    this.enrollingId.set(topic.id);
    this.topicsService.setRemoved(id, true).subscribe({
      next: () => {
        this.enrollingId.set(null);
        this.toastService.showSuccess(`“${topic.name}” removed from your topics. Your progress is kept.`);
        this.topics.update((topics) => topics.map((each) => (each.id === topic.id ? { ...each, copiedTopicId: undefined } : each)));
      },
      error: (error: unknown) => {
        this.enrollingId.set(null);
        this.toastService.showError(apiErrorMessage(error, `Could not remove “${topic.name}”.`));
      },
    });
  }

  protected topicAdded(name: string): void {
    this.addingTopic.set(false);
    this.toastService.showSuccess(`Topic “${name}” added to ${this.roleName()}.`);
    this.loadTracks();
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
