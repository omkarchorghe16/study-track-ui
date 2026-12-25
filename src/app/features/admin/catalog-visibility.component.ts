import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { Observable, Subscription, timer } from 'rxjs';
import { AdminCatalogTopic, AdminCatalogTrack, RoleWriting, TopicWriting } from '../../core/models/catalog.models';
import { apiErrorMessage } from '../../core/services/api-error';
import { CatalogService } from '../../core/services/catalog.service';
import { ToastService } from '../../core/services/toast.service';
import { ErrorBannerComponent } from '../../shared/ui/error-banner.component';
import { AddRolesDialogComponent } from './add-roles-dialog.component';
import { WritingProgressComponent } from './writing-progress.component';

const POLL_MS = 3000;

/** Approve (show) or hide catalog roles and topics, newest role first, and add roles with AI. */
@Component({
  selector: 'app-catalog-visibility',
  imports: [AddRolesDialogComponent, ErrorBannerComponent, WritingProgressComponent],
  standalone: true,
  template: `
    <div class="title">
      <h2>Approve roles and topics</h2>
      <button type="button" class="btn btn-small btn-primary" (click)="addingRoles.set(true)">Add roles</button>
      @if (pendingRoles().length) {
        <button type="button" class="btn btn-small" (click)="writeAll()">Write all pending ({{ pendingRoles().length }} roles)</button>
      }
    </div>
    <app-add-roles-dialog [open]="addingRoles()" (closed)="addingRoles.set(false)" (added)="refresh()" />
    <p class="text-muted">
      New roles and topics arrive unticked, newest first. Tick one and press Approve. Unticked ones are hidden from the catalog; unticking
      hides at once, and topics people already added stay. Writing runs in the background and saves as it goes, so it can be stopped or
      left, and started again for what is pending.
    </p>
    @if (loadError()) {
      <app-error-banner [message]="loadError()" [retryable]="true" (retry)="load()" />
    }
    @if (loading()) {
      <p class="skeleton" role="status">Loading…</p>
    }
    @for (track of tracks(); track track.id) {
      <section class="card role">
        <div class="head">
          <input
            type="checkbox"
            [attr.aria-label]="'Approve ' + track.name"
            [checked]="track.visible || ticked().has('track-' + track.id)"
            [disabled]="!!track.topicsStatus"
            (change)="toggleTrack(track, $event)"
          />
          <button
            type="button"
            [attr.aria-expanded]="open().has(track.id)"
            [attr.aria-controls]="'role-' + track.id"
            (click)="toggle(track.id)"
          >
            <span aria-hidden="true">{{ open().has(track.id) ? '▾' : '▸' }}</span>
            <strong>{{ track.name }}</strong>
            @if (track.department) {
              <span class="department">{{ track.department }}</span>
            }
            <span class="text-muted">{{ summary(track) }}</span>
          </button>
          @if (ticked().has('track-' + track.id)) {
            <button
              type="button"
              class="btn btn-small btn-primary"
              [attr.aria-label]="'Approve role ' + track.name"
              (click)="approveTrack(track)"
            >
              Approve
            </button>
          }
        </div>
        @if (writing().get(track.id); as state) {
          <app-writing-progress
            [name]="track.name"
            [subtopics]="subtopicsOf(state)"
            [running]="isRunning(state)"
            [stoppable]="true"
            (started)="write(track.id)"
            (stopped)="stopWriting(track.id)"
          />
          @if (state.message && !isRunning(state)) {
            <p class="stopped">Stopped: {{ state.message }}</p>
          }
        }
        <ul [id]="'role-' + track.id" [hidden]="!open().has(track.id)">
          @for (topic of track.topics; track topic.id) {
            <li>
              <label
                ><input
                  type="checkbox"
                  [checked]="topic.visible || ticked().has('topic-' + topic.id)"
                  [disabled]="!track.visible"
                  (change)="toggleTopic(topic, $event)"
                />
                {{ topic.name }} <span class="text-muted">({{ topic.questionCount }} questions)</span></label
              >
              @if (ticked().has('topic-' + topic.id)) {
                <button
                  type="button"
                  class="btn btn-small btn-primary"
                  [attr.aria-label]="'Approve topic ' + topic.name"
                  (click)="approveTopic(topic)"
                >
                  Approve
                </button>
              }
              @if (topicWriting(track.id, topic.id); as state) {
                @if (state.subtopics.length) {
                  <app-writing-progress
                    class="wide"
                    [name]="topic.name"
                    [subtopics]="state.subtopics"
                    [running]="state.running || !!writing().get(track.id)?.running"
                    [listed]="true"
                    (started)="write(track.id, topic.id)"
                  />
                }
              }
            </li>
          }
        </ul>
      </section>
    }
  `,
  styles: [
    `
      h2 {
        font-size: 1rem;
      }
      .department {
        border: 1px solid var(--border);
        border-radius: 999px;
        padding: 0 8px;
        font-size: 0.72rem;
      }
      .title {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 12px;
      }
      li {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px;
      }
      .role {
        margin-bottom: 10px;
        padding: 10px 16px;
      }
      .head,
      label {
        display: flex;
        gap: 8px;
        align-items: center;
        cursor: pointer;
      }
      .head button[aria-expanded] {
        flex: 1;
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        padding: 4px 0;
        border: 0;
        background: none;
        color: inherit;
        font: inherit;
        text-align: left;
        cursor: pointer;
      }
      ul {
        list-style: none;
        margin: 8px 0 4px;
        padding: 0;
        display: grid;
        gap: 8px;
        grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
        font-size: 0.84rem;
      }
      .wide {
        flex-basis: 100%;
      }
      .stopped {
        color: var(--negative-text);
        font-size: 0.8rem;
        margin: 4px 0;
      }
      ul[hidden] {
        display: none;
      }
    `,
  ],
})
export class CatalogVisibilityComponent {
  private readonly catalogService = inject(CatalogService);
  private readonly toastService = inject(ToastService);

  protected readonly tracks = signal<AdminCatalogTrack[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly addingRoles = signal(false);
  /** Ticked but not approved yet, as "track-3" or "topic-7". */
  protected readonly ticked = signal<ReadonlySet<string>>(new Set());
  /** Expanded roles: at first those with something left to approve. */
  protected readonly open = signal<ReadonlySet<number>>(new Set());

  /** What is saved and being written, by role id. */
  protected readonly writing = signal<ReadonlyMap<number, RoleWriting>>(new Map());
  protected readonly pendingRoles = computed(() =>
    [...this.writing().values()].filter((state) => {
      const subtopics = this.subtopicsOf(state);
      return !this.isRunning(state) && (!subtopics.length || subtopics.some((subtopic) => !subtopic.questions));
    }),
  );
  private poll?: Subscription;
  private request?: Subscription;

  constructor() {
    this.load();
    this.loadWriting();
    // The writing carries on in the API; only the following of it stops with the page.
    inject(DestroyRef).onDestroy(() => this.stopFollowing());
  }

  protected refresh(): void {
    this.load();
    this.loadWriting();
  }

  protected subtopicsOf(state: RoleWriting) {
    return state.topics.flatMap((topic) => topic.subtopics);
  }

  protected isRunning(state: RoleWriting): boolean {
    return state.running || state.topics.some((topic) => topic.running);
  }

  protected topicWriting(trackId: number, topicId: number): TopicWriting | undefined {
    return this.writing()
      .get(trackId)
      ?.topics.find((topic) => topic.topicId === topicId);
  }

  /** Each press is its own job in the API, so several run side by side. */
  protected write(trackId: number, topicId?: number): void {
    this.follow(this.catalogService.startWriting(trackId, topicId), 'Could not start writing.');
  }

  protected writeAll(): void {
    for (const state of this.pendingRoles()) {
      this.write(state.trackId);
    }
  }

  protected stopWriting(trackId: number): void {
    this.follow(this.catalogService.stopWriting(trackId), 'Could not stop the writing.');
  }

  private follow(request: Observable<void>, failure: string): void {
    request.subscribe({
      next: () => this.loadWriting(),
      error: (error: unknown) => this.toastService.showError(apiErrorMessage(error, failure)),
    });
  }

  private loadWriting(): void {
    this.stopFollowing();
    this.request = this.catalogService.listWriting().subscribe({
      next: (states) => this.applyWriting(states),
      error: (error: unknown) => this.toastService.showError(apiErrorMessage(error, 'Could not read the writing progress.')),
    });
  }

  private applyWriting(states: RoleWriting[]): void {
    const before = this.writing();
    this.writing.set(new Map(states.map((state) => [state.trackId, state])));
    // New topics or new questions change the topic lists and their counts.
    const saved = (state: RoleWriting) =>
      `${state.topics.length}:${this.subtopicsOf(state).filter((subtopic) => subtopic.questions).length}`;
    if (states.some((state) => before.has(state.trackId) && saved(before.get(state.trackId)!) !== saved(state))) {
      this.load();
    }
    if (states.some((state) => this.isRunning(state))) {
      this.poll = timer(POLL_MS).subscribe(() => this.loadWriting());
    }
  }

  private stopFollowing(): void {
    this.poll?.unsubscribe();
    this.request?.unsubscribe();
  }

  protected load(): void {
    this.loading.set(this.tracks().length === 0);
    this.loadError.set(null);
    this.catalogService.listCatalogVisibility().subscribe({
      next: (tracks) => {
        // Newest first, so a role that was just added is at the top.
        const newestFirst = [...tracks].sort((a, b) => b.id - a.id);
        this.expandUnapproved(newestFirst);
        this.tracks.set(newestFirst);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.loadError.set(apiErrorMessage(error, 'Could not load the catalog settings.'));
      },
    });
  }

  protected toggle(trackId: number): void {
    const open = new Set(this.open());
    if (!open.delete(trackId)) {
      open.add(trackId);
    }
    this.open.set(open);
  }

  protected approved(track: AdminCatalogTrack): number {
    return track.topics.filter((topic) => topic.visible).length;
  }

  protected summary(track: AdminCatalogTrack): string {
    if (track.topicsStatus) {
      return track.topicsStatus === 'PENDING' ? 'saved · no topics yet' : 'saved · topics failed';
    }
    return track.visible
      ? `${this.approved(track)} of ${track.topics.length} topics approved`
      : `waiting for approval · ${track.topics.length} ${track.topics.length === 1 ? 'topic' : 'topics'}`;
  }

  /** Opens a role that has something unapproved and closes it once everything is; otherwise it stays as the admin left it. */
  private expandUnapproved(tracks: AdminCatalogTrack[]): void {
    const complete = (track: AdminCatalogTrack) => track.visible && this.approved(track) === track.topics.length;
    const before = new Map(this.tracks().map((track) => [track.id, complete(track)]));
    const open = new Set(this.open());
    for (const track of tracks) {
      if (!complete(track) && before.get(track.id) !== false) {
        open.add(track.id);
      } else if (complete(track) && before.get(track.id) === false) {
        open.delete(track.id);
      }
    }
    this.open.set(open);
  }

  protected toggleTrack(track: AdminCatalogTrack, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.toggled(`track-${track.id}`, checked, track.visible, () =>
      this.hide(track.name, this.catalogService.setTrackVisible(track.id, false)),
    );
  }

  protected toggleTopic(topic: AdminCatalogTopic, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.toggled(`topic-${topic.id}`, checked, topic.visible, () =>
      this.hide(topic.name, this.catalogService.setTopicVisible(topic.id, false)),
    );
  }

  protected approveTrack(track: AdminCatalogTrack): void {
    this.save(`track-${track.id}`, track.name, true, this.catalogService.setTrackVisible(track.id, true));
  }

  protected approveTopic(topic: AdminCatalogTopic): void {
    this.save(`topic-${topic.id}`, topic.name, true, this.catalogService.setTopicVisible(topic.id, true));
  }

  /** Ticking only offers Approve; unticking something approved hides it at once. */
  private toggled(key: string, checked: boolean, visible: boolean, hide: () => void): void {
    this.tick(key, checked && !visible);
    if (!checked && visible) {
      hide();
    }
  }

  private hide(name: string, request: Observable<void>): void {
    this.save(null, name, false, request);
  }

  private tick(key: string, on: boolean): void {
    const next = new Set(this.ticked());
    if (on) {
      next.add(key);
    } else {
      next.delete(key);
    }
    this.ticked.set(next);
  }

  private save(key: string | null, name: string, visible: boolean, request: Observable<void>): void {
    request.subscribe({
      next: () => {
        if (key) {
          this.tick(key, false);
        }
        this.saved(name, visible);
      },
      error: (error: unknown) => this.failed(error),
    });
  }

  private saved(name: string, visible: boolean): void {
    this.toastService.showSuccess(`${name} is now ${visible ? 'shown' : 'hidden'}.`);
    this.load();
  }

  private failed(error: unknown): void {
    this.toastService.showError(apiErrorMessage(error, 'Could not save the change.'));
    this.load();
  }
}
