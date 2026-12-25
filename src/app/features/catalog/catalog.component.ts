import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { EMPTY, catchError, concatMap, from } from 'rxjs';
import { CatalogRoleSummary, CatalogTopic, CatalogTrack } from '../../core/models/catalog.models';
import { apiErrorMessage } from '../../core/services/api-error';
import { CatalogService } from '../../core/services/catalog.service';
import { ToastService } from '../../core/services/toast.service';
import { UsersService } from '../../core/services/users.service';
import { ShellComponent } from '../../shared/components/shell/shell.component';
import { AddTopicDialogComponent } from './add-topic-dialog.component';
import { NameDialogComponent } from './name-dialog.component';
import { SubtopicPanelComponent } from './subtopic-panel.component';
import { ConfirmDialogComponent } from '../../shared/components/confirm-dialog/confirm-dialog.component';
import { TopicsService } from '../../core/services/topics.service';
import { ErrorBannerComponent } from '../../shared/ui/error-banner.component';
import { EmptyStateComponent } from '../../shared/ui/empty-state.component';

/** Browse the shared catalog (track, topic) and add a topic, with its subtopics, to your own. */
@Component({
  selector: 'app-catalog',
  standalone: true,
  imports: [
    AddTopicDialogComponent,
    ConfirmDialogComponent,
    EmptyStateComponent,
    ErrorBannerComponent,
    NameDialogComponent,
    ShellComponent,
    SubtopicPanelComponent,
    RouterLink,
  ],
  template: `
    <app-shell>
      <section class="page-shell">
        <header class="page-header">
          <div>
            <h1>Catalog</h1>
            <p><a class="btn btn-small btn-success" routerLink="/start">Add a role</a></p>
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
                @if (myTracks().length || waitingRoles().length) {
                  <optgroup label="Your roles">
                    @for (track of myTracks(); track track.id) {
                      <option [value]="track.id" [selected]="track.id === selectedTrackId()">
                        {{ track.name }} ({{ track.topicCount }} topics)
                      </option>
                    }
                    @for (role of waitingRoles(); track role.id) {
                      <option disabled>{{ role.name }} (awaiting approval)</option>
                    }
                  </optgroup>
                }
                <optgroup [label]="myTracks().length || waitingRoles().length ? 'Other roles' : 'Roles'">
                  @for (track of otherTracks(); track track.id) {
                    <option [value]="track.id" [selected]="track.id === selectedTrackId()">
                      {{ track.name }} ({{ track.topicCount }} topics)
                    </option>
                  }
                </optgroup>
              </select>
            </label>
            @if (isAdmin()) {
              <button type="button" class="btn btn-success" (click)="addingTopic.set(true)">Add topic</button>
            }
            @if (topics().length && !loadingTopics()) {
              <button
                type="button"
                class="btn"
                [class.btn-success]="!allAdded()"
                [class.btn-danger]="allAdded()"
                [disabled]="bulkBusy() || enrollingId() !== null"
                (click)="toggleAll()"
              >
                {{ bulkBusy() ? 'Working…' : allAdded() ? '− Remove all' : '＋ Add all' }}
              </button>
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
                    @if (topic.copiedTopicId) {
                      <!-- The link covers the card, so a click anywhere opens the topic. -->
                      <a class="topic-name topic-link" [routerLink]="['/topics', topic.copiedTopicId]"
                        ><span aria-hidden="true">{{ topic.icon || '📘' }}</span> {{ topic.name }}</a
                      >
                    } @else {
                      <span class="topic-name"
                        ><span aria-hidden="true">{{ topic.icon || '📘' }}</span> {{ topic.name }}</span
                      >
                    }
                    @if (!topic.copiedTopicId) {
                      <button
                        type="button"
                        class="btn btn-small btn-success add"
                        title="Add to my topics"
                        [disabled]="bulkBusy() || enrollingId() === topic.id"
                        [attr.aria-label]="(enrollingId() === topic.id ? 'Adding… ' : 'Add to my topics: ') + topic.name"
                        (click)="enroll(topic)"
                      >
                        {{ enrollingId() === topic.id ? '…' : '+' }}
                      </button>
                    } @else {
                      <button
                        type="button"
                        class="btn btn-small btn-danger add"
                        title="Remove from my topics"
                        [disabled]="bulkBusy() || enrollingId() === topic.id"
                        [attr.aria-label]="'Remove from my topics: ' + topic.name"
                        (click)="remove(topic)"
                      >
                        −
                      </button>
                    }
                  </div>
                  <p class="topic-counts">{{ topic.subtopicCount }} subtopics · {{ topic.questionCount }} questions</p>
                  <div class="actions-row">
                    <button
                      type="button"
                      class="btn btn-small"
                      [class.btn-primary]="openTopic()?.id === topic.id"
                      [attr.aria-expanded]="openTopic()?.id === topic.id"
                      [attr.aria-label]="'Subtopics of ' + topic.name"
                      (click)="toggleSubtopics(topic)"
                    >
                      Subtopics
                    </button>
                    @if (isAdmin()) {
                      <button
                        type="button"
                        class="btn btn-small btn-edit"
                        [attr.aria-label]="'Edit ' + topic.name"
                        (click)="renaming.set(topic)"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        class="btn btn-small btn-danger"
                        [attr.aria-label]="'Delete ' + topic.name"
                        (click)="deleting.set(topic)"
                      >
                        Delete
                      </button>
                    }
                    @if (topic.copiedTopicId) {
                      <button
                        type="button"
                        class="btn btn-small"
                        [attr.aria-label]="'Get new questions for ' + topic.name"
                        (click)="getNewQuestions(topic)"
                      >
                        Get new questions
                      </button>
                    }
                  </div>
                </li>
              } @empty {
                <li class="text-muted">This role has no topics yet.</li>
              }
            </ul>
            @if (openTopic(); as open) {
              <app-subtopic-panel [topic]="open" [isAdmin]="isAdmin()" (added)="reload()" (closed)="openId.set(null)" />
            }
          }
        }
      </section>
      <app-name-dialog
        [open]="!!renaming()"
        heading="Edit topic name"
        label="Topic name"
        [initial]="renaming()?.name ?? ''"
        [save]="rename"
        (saved)="renamed()"
        (closed)="renaming.set(null)"
      />
      <app-confirm-dialog
        [open]="!!deleting()"
        heading="Delete from the catalog?"
        [message]="
          '“' +
          (deleting()?.name ?? '') +
          '”, its subtopics and catalog questions will be deleted. Copies already added to Topics are kept.'
        "
        (confirmed)="deleteTopic()"
        (cancelled)="deleting.set(null)"
      />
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
        position: relative;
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
        font-size: var(--text-lg);
        line-height: 1;
      }
      .topic-link::after {
        content: '';
        position: absolute;
        inset: 0;
        border-radius: inherit;
      }
      .topic-link:hover {
        color: var(--accent);
      }
      .topic-card .add,
      .topic-card .actions-row {
        position: relative;
        z-index: 1;
      }
      .topic-name {
        font-weight: 700;
      }
      .topic-counts {
        margin: 0;
        color: var(--muted);
        font-size: var(--text-xs);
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
  protected readonly myTracks = computed(() => this.tracks().filter((track) => this.preferred().includes(track.id)));
  protected readonly otherTracks = computed(() => this.tracks().filter((track) => !this.preferred().includes(track.id)));
  private readonly roles = signal<CatalogRoleSummary[]>([]);
  /** Picked roles the catalog does not show yet, named so that they are not missed. */
  protected readonly waitingRoles = computed(() => this.roles().filter((role) => !role.ready && this.preferred().includes(role.id)));
  protected readonly topics = signal<CatalogTopic[]>([]);
  protected readonly isAdmin = signal(false);
  protected readonly enrollingId = signal<number | null>(null);
  protected readonly addingTopic = signal(false);
  protected readonly bulkBusy = signal(false);
  protected readonly allAdded = computed(() => this.topics().every((topic) => topic.copiedTopicId));
  /** The one topic whose subtopics are shown below the cards. */
  protected readonly openId = signal<number | null>(null);
  protected readonly openTopic = computed(() => this.topics().find((topic) => topic.id === this.openId()));
  protected readonly renaming = signal<CatalogTopic | null>(null);
  protected readonly deleting = signal<CatalogTopic | null>(null);
  protected readonly rename = (name: string) => this.catalogService.renameTopic(this.renaming()!.id, name);
  protected readonly roleName = computed(() => this.tracks().find((track) => track.id === this.selectedTrackId())?.name ?? '');

  protected readonly loadingTracks = signal(true);
  protected readonly loadingTopics = signal(false);
  protected readonly loadError = signal<string | null>(null);
  protected readonly topicsError = signal<string | null>(null);

  constructor() {
    this.loadTracks();
    // Only used to name picked roles awaiting approval, so a failure leaves the dropdown without them.
    this.catalogService.listRoles().subscribe({ next: (roles) => this.roles.set(roles), error: () => this.roles.set([]) });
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

  protected toggleSubtopics(topic: CatalogTopic): void {
    this.openId.set(this.openId() === topic.id ? null : topic.id);
  }

  protected renamed(): void {
    this.renaming.set(null);
    this.toastService.showSuccess('Topic name saved.');
    this.reload();
  }

  protected deleteTopic(): void {
    const topic = this.deleting();
    if (!topic) {
      return;
    }
    this.deleting.set(null);
    this.catalogService.deleteTopic(topic.id).subscribe({
      next: () => {
        this.toastService.showSuccess(`“${topic.name}” deleted from the catalog.`);
        this.reload();
      },
      error: (error: unknown) => this.toastService.showError(apiErrorMessage(error, `Could not delete “${topic.name}”.`)),
    });
  }

  /** Reads the role's topics again without the loading placeholder, so the page does not jump. */
  protected reload(): void {
    const trackId = this.selectedTrackId();
    if (trackId !== null) {
      this.catalogService.listTrackTopics(trackId).subscribe({
        next: (topics) => this.selectedTrackId() === trackId && this.topics.set(topics),
        error: (error: unknown) => this.topicsError.set(apiErrorMessage(error, 'Could not load the topics.')),
      });
    }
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

  /** Adds every topic of the role that is not in the user's list, or removes them all when all are. */
  protected toggleAll(): void {
    const remove = this.allAdded();
    const wanted = this.topics().filter((topic) => !!topic.copiedTopicId === remove);
    const trackId = this.selectedTrackId()!;
    this.bulkBusy.set(true);
    let failed = 0;
    // One at a time: each new topic takes the next place in the user's list.
    from(wanted)
      .pipe(
        concatMap((topic) =>
          (remove ? this.topicsService.setRemoved(topic.copiedTopicId!, true) : this.catalogService.enrollInTopic(topic.id)).pipe(
            catchError(() => {
              failed++;
              return EMPTY;
            }),
          ),
        ),
      )
      .subscribe({
        complete: () => {
          this.bulkBusy.set(false);
          const done = wanted.length - failed;
          this.toastService.showSuccess(remove ? `${done} topics removed. Your progress is kept.` : `${done} topics added.`);
          if (failed) {
            this.toastService.showError(
              `${failed} could not be ${remove ? 'removed' : 'added; you may already have a topic of that name'}.`,
            );
          }
          this.loadTopics(trackId);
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
