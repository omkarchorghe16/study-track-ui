import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { EMPTY, catchError, concatMap, from } from 'rxjs';
import { CatalogRoleSummary, CatalogTopic, CatalogTrack } from '../../core/models/catalog.models';
import { AdminAccessService } from '../../core/services/admin-access.service';
import { apiErrorMessage } from '../../core/services/api-error';
import { CatalogService } from '../../core/services/catalog.service';
import { ToastService } from '../../core/services/toast.service';
import { ShellComponent } from '../../shared/components/shell/shell.component';
import { AddTopicDialogComponent } from './add-topic-dialog.component';
import { NameDialogComponent } from './name-dialog.component';
import { RoleGroup, RoleSelectComponent } from './role-select.component';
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
    RoleSelectComponent,
    ShellComponent,
    SubtopicPanelComponent,
    RouterLink,
  ],
  templateUrl: './catalog.component.html',
  styleUrl: './catalog.component.scss',
})
export class CatalogComponent {
  private readonly catalogService = inject(CatalogService);
  private readonly toastService = inject(ToastService);
  private readonly topicsService = inject(TopicsService);

  protected readonly tracks = signal<CatalogTrack[]>([]);
  protected readonly preferred = signal<number[]>([]);
  protected readonly selectedTrackId = signal<number | null>(null);
  private readonly myTracks = computed(() => this.tracks().filter((track) => this.preferred().includes(track.id)));
  private readonly otherTracks = computed(() => this.tracks().filter((track) => !this.preferred().includes(track.id)));
  private readonly roles = signal<CatalogRoleSummary[]>([]);
  /** Picked roles the catalog does not show yet, named so that they are not missed. */
  private readonly waitingRoles = computed(() => this.roles().filter((role) => !role.ready && this.preferred().includes(role.id)));
  /** What the role dropdown lists: the user's own roles first. */
  protected readonly roleGroups = computed<RoleGroup[]>(() => {
    const option = (track: CatalogTrack) => ({ id: track.id, label: `${track.name} (${track.topicCount} topics)` });
    const mine = [
      ...this.myTracks().map(option),
      ...this.waitingRoles().map((role) => ({ id: role.id, label: `${role.name} (awaiting approval)`, disabled: true })),
    ];
    const others = { label: mine.length ? 'Other roles' : 'Roles', options: this.otherTracks().map(option) };
    return mine.length ? [{ label: 'Your roles', options: mine }, others] : [others];
  });
  protected readonly topics = signal<CatalogTopic[]>([]);
  protected readonly isAdmin = inject(AdminAccessService).isAdmin;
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

  protected selectTrack(trackId: number): void {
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
