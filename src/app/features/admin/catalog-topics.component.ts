import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { Observable } from 'rxjs';
import { AdminCatalogTopic, AdminCatalogTrack, TopicWriting } from '../../core/models/catalog.models';
import { AdminService } from '../../core/services/admin.service';
import { apiErrorMessage } from '../../core/services/api-error';
import { CatalogDraftsService } from '../../core/services/catalog-drafts.service';
import { CatalogService } from '../../core/services/catalog.service';
import { ToastService } from '../../core/services/toast.service';
import { WritingStatusService, isWriting } from '../../core/services/writing-status.service';
import { ErrorBannerComponent } from '../../shared/ui/error-banner.component';
import { NameDialogComponent } from '../catalog/name-dialog.component';
import { PagerComponent, pageOf } from '../../shared/ui/pager.component';
import { matchesWords } from '../../shared/util/matches-words';
import { ApprovalToolbarComponent } from './approval-toolbar.component';
import { createSelection } from './selection';

/** Topics under their role: roles with topics waiting for approval first, then newest first. */
@Component({
  selector: 'app-catalog-topics',
  imports: [ApprovalToolbarComponent, ErrorBannerComponent, NameDialogComponent, PagerComponent],
  templateUrl: './catalog-topics.component.html',
  styleUrl: './catalog-topics.component.scss',
})
export class CatalogTopicsComponent {
  private readonly adminService = inject(AdminService);
  private readonly catalogService = inject(CatalogService);
  private readonly draftsService = inject(CatalogDraftsService);
  private readonly toastService = inject(ToastService);
  private readonly status = inject(WritingStatusService);

  protected readonly tracks = signal<AdminCatalogTrack[] | null>(null);
  protected readonly search = signal('');
  /** The role a topic is being added to. */
  protected readonly addingTo = signal<AdminCatalogTrack | null>(null);
  protected readonly page = signal(0);
  /** Each role with the topics whose name, together with the role's, has every word typed. */
  protected readonly matching = computed(() => {
    const words = this.search();
    return (this.tracks() ?? []).flatMap((track) => {
      const topics = track.topics.filter((topic) => matchesWords(`${track.name} ${topic.name}`, words));
      return topics.length || matchesWords(track.name, words) ? [{ ...track, topics }] : [];
    });
  });
  protected readonly shown = computed(() => pageOf(this.matching(), this.page()));
  protected readonly waitingIds = computed(() =>
    (this.tracks() ?? []).flatMap((track) => track.topics.filter((topic) => !topic.visible).map((topic) => topic.id)),
  );
  protected readonly selection = createSelection();
  protected readonly selected = computed(() => [...this.selection.ids()]);
  protected readonly busy = signal(false);
  /** The topic whose subtopics the AI is being asked for. */
  protected readonly asking = signal<number | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly writing = this.status.states;
  protected readonly isRunning = isWriting;
  protected readonly stopping = this.status.stopping;
  /** Stop was pressed while the AI was writing subtopics. */
  protected readonly stoppingSubtopics = signal(false);

  constructor() {
    this.load();
    this.status.refresh();
    effect(() => {
      if (this.status.saved()) {
        untracked(() => this.load());
      }
    });
  }

  protected load(): void {
    this.error.set(null);
    this.catalogService.listCatalogVisibility().subscribe({
      next: (tracks) => {
        const waits = (track: AdminCatalogTrack) => Number(track.topics.some((topic) => !topic.visible));
        this.tracks.set(
          tracks
            .map((track) => ({ ...track, topics: [...track.topics].sort((a, b) => Number(a.visible) - Number(b.visible) || b.id - a.id) }))
            .sort((a, b) => waits(b) - waits(a) || b.id - a.id),
        );
      },
      error: (error: unknown) => this.error.set(apiErrorMessage(error, 'Could not load the topics.')),
    });
  }

  protected find(words: string): void {
    this.search.set(words);
    this.page.set(0);
  }

  protected topicWriting(trackId: number, topicId: number): TopicWriting | undefined {
    return this.writing()
      .get(trackId)
      ?.topics.find((topic) => topic.topicId === topicId);
  }

  protected selectAll(all: boolean): void {
    this.selection.set(all ? this.waitingIds() : []);
  }

  protected approve(ids: number[]): void {
    this.save(this.adminService.approveTopics(ids), ids.length === 1 ? 'Topic approved.' : `${ids.length} topics approved.`);
  }

  protected hide(topic: AdminCatalogTopic): void {
    this.save(this.catalogService.setTopicVisible(topic.id, false), `${topic.name} is now hidden.`);
  }

  /** The popup stays open and shows the API's reason, such as a name the role already has. */
  protected readonly saveTopic = (name: string) => this.catalogService.addTopic(this.addingTo()!.id, name, null);

  protected topicAdded(name: string): void {
    this.addingTo.set(null);
    this.toastService.showSuccess(`${name} added.`);
    this.load();
  }

  protected generateTopics(trackId: number): void {
    this.status.start(trackId, undefined, true);
  }

  protected write(trackId: number, topicId: number): void {
    this.status.start(trackId, topicId);
  }

  protected pending(state: TopicWriting): number {
    return state.subtopics.filter((subtopic) => !subtopic.questions).length;
  }

  protected stop(trackId: number, topicId?: number): void {
    this.status.stop(trackId, topicId);
  }

  protected generateSubtopics(topic: AdminCatalogTopic): void {
    this.stoppingSubtopics.set(false);
    this.asking.set(topic.id);
    this.draftsService.addMissingSubtopics(topic.id).subscribe({
      next: (names) => {
        this.asking.set(null);
        const found = names.length === 1 ? 'new subtopic waits' : 'new subtopics wait';
        this.toastService.showSuccess(`${topic.name}: ${names.length} ${found} for approval on the Subtopics tab.`);
        this.status.refresh();
      },
      error: (error: unknown) => {
        this.asking.set(null);
        this.toastService.showError(apiErrorMessage(error, 'Could not write subtopics.'));
      },
    });
  }

  private save(change: Observable<void>, done: string): void {
    this.busy.set(true);
    change.subscribe({
      next: () => {
        this.busy.set(false);
        this.selection.set([]);
        this.toastService.showSuccess(done);
        this.load();
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.toastService.showError(apiErrorMessage(error, 'Could not save the change.'));
        this.load();
      },
    });
  }
}
